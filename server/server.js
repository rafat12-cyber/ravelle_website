#!/usr/bin/env node
// Ravelle store server. No dependencies: Node 18 or newer.
//
//   node server/server.js
//
// Serves the storefront (/), the admin panel (/admin), uploaded media
// (/uploads) and the REST API (/api). Data lives in DATA_DIR/db.json.
// Settings come from environment variables; see .env.example.
"use strict";

var http = require("http");
var https = require("https");
var tls = require("tls");
var net = require("net");
var fs = require("fs");
var path = require("path");
var crypto = require("crypto");
var querystring = require("querystring");
var zlib = require("zlib");

var ROOT = path.resolve(__dirname, "..");
loadEnv(path.join(ROOT, ".env"));

var PORT = +process.env.PORT || 3000;
var DATA_DIR = path.resolve(ROOT, process.env.DATA_DIR || "data");
var UPLOADS = path.join(DATA_DIR, "uploads");
var ASSETS = path.join(ROOT, "assets");
var DB_FILE = path.join(DATA_DIR, "db.json");
var PUBLIC_URL = (process.env.PUBLIC_URL || "http://localhost:" + PORT).replace(/\/+$/, "");
var SSLC_ID = process.env.SSLC_STORE_ID || "";
var SSLC_PASS = process.env.SSLC_STORE_PASSWORD || "";
var HTTPS_SITE = /^https:/.test(PUBLIC_URL);
// Only trust X-Forwarded-For when the store runs behind your own proxy (nginx, Caddy, cPanel's Node app, Cloudflare).
// Otherwise anyone can send a fake address in that header and skip every rate limit.
var TRUST_PROXY = /^(1|true|yes)$/i.test(process.env.TRUST_PROXY || "");
// On the live site (PUBLIC_URL starts with https) the admin sign-in only works at exactly PUBLIC_URL/admin:
// www., the server IP, a hosting preview address or /admin.html all send you there or refuse,
// and the sign-in API refuses requests made from any other page.
var SITE = new URL(PUBLIC_URL);
var ADMIN_LOCK = HTTPS_SITE && process.env.ADMIN_LOCK !== "0";

var Core = require(path.join(ROOT, "assets/js/core.js"));
var SEED = require(path.join(ROOT, "assets/js/seed.js"));
var Seo = require("./seo.js");

fs.mkdirSync(UPLOADS, { recursive: true });
fs.mkdirSync(path.join(DATA_DIR, "backups"), { recursive: true });

// ---------------------------------------------------------------------------
// Database: one JSON file, written atomically, with a daily backup
// ---------------------------------------------------------------------------
var db;
var LOCK_DIR = DB_FILE + ".lock";
var diskStamp = "";
var sleeper = new Int32Array(new SharedArrayBuffer(4));
var BACKUP_DIR = path.join(DATA_DIR, "backups");
function backupFiles() { try { return fs.readdirSync(BACKUP_DIR).filter(function (f) { return /^db-.*\.json$/.test(f); }).sort(); } catch (e) { return []; } }
if (fs.existsSync(DB_FILE)) db = readDbFile();
else if (backupFiles().length) {
  // db.json is missing but backups exist: never start an empty store over real data, start from the newest backup
  var newest = backupFiles().pop();
  fs.copyFileSync(path.join(BACKUP_DIR, newest), DB_FILE);
  db = readDbFile();
  console.error("db.json was missing, so the store started from the backup " + newest + ". Check Admin › Orders › Recover lost orders.");
} else {
  db = Core.freshDb(SEED);
  console.log("Created a new store database at " + DB_FILE);
}
// Everywhere a lost order could still be: the daily backups, copies left by an interrupted save,
// the order log, and any old db.json you put in DATA_DIR/recover/
function orderSources() {
  var out = [];
  function add(name, file) {
    try { var d = JSON.parse(fs.readFileSync(file, "utf8")); if (d && Array.isArray(d.orders)) out.push({ name: name, orders: d.orders }); }
    catch (e) { console.warn("Recovery: couldn't read " + name + ": " + e.message); }
  }
  backupFiles().forEach(function (f) { add("backup " + f, path.join(BACKUP_DIR, f)); });
  try { fs.readdirSync(DATA_DIR).filter(function (f) { return /^db\.json\..*tmp$/.test(f); }).forEach(function (f) { add(f, path.join(DATA_DIR, f)); }); } catch (e) {}
  var rec = path.join(DATA_DIR, "recover");
  try { fs.readdirSync(rec).filter(function (f) { return /\.json$/.test(f); }).forEach(function (f) { add("recover/" + f, path.join(rec, f)); }); } catch (e) {}
  try {
    var logged = fs.readFileSync(path.join(DATA_DIR, "orders-log.jsonl"), "utf8").split("\n").map(function (line) {
      try { return JSON.parse(line).order; } catch (e) { return null; }
    }).filter(Boolean);
    out.push({ name: "order log", orders: logged });
  } catch (e) {}
  return out;
}
// First start or new version: upgrade the database and make the owner account, under the shared lock
mutate(function (db) {
  var upgraded = Core.upgradeDb(db, SEED);
  if (!db.users.length) {
    var email = (process.env.ADMIN_EMAIL || "admin@ravellebd.com").toLowerCase();
    var pw = process.env.ADMIN_PASSWORD || crypto.randomBytes(9).toString("base64url");
    var salt = random(8);
    db.users.push({ id: "usr_" + random(6), name: "Owner", email: email, role: "owner", salt: salt, passwordHash: hashPassword(pw, salt), createdAt: Date.now() });
    console.log("\n  Admin login: " + email + " / " + pw + "\n  Change this password after you sign in.\n");
    return true;
  }
  return !!upgraded || !fs.existsSync(DB_FILE);
});

// Hosting such as cPanel (LiteSpeed / Passenger) may start more than one copy of the app when traffic is high.
// Each copy holds the database in memory, so a copy that wrote its own older list over db.json would wipe
// orders the other copy had taken. To stop that, every change happens under a lock file shared by all copies:
// take the lock, reload db.json if another copy changed it, make the change, write it straight away.
function stampOf() { try { var st = fs.statSync(DB_FILE); return st.mtimeMs + ":" + st.size + ":" + st.ino; } catch (e) { return ""; } }
function readDbFile() {
  var text = fs.readFileSync(DB_FILE, "utf8");
  diskStamp = stampOf();
  return JSON.parse(text);
}
function withLock(fn) {
  var start = Date.now();
  for (;;) {
    try { fs.mkdirSync(LOCK_DIR); break; } catch (e) {
      if (e.code !== "EEXIST") throw e;
      // A copy that crashed while holding the lock leaves it behind: after 15 seconds it's taken over
      try { if (Date.now() - fs.statSync(LOCK_DIR).mtimeMs > 15e3) { fs.rmdirSync(LOCK_DIR); continue; } } catch (_) { continue; }
      if (Date.now() - start > 10e3) throw new Error("The database is busy. Try again in a moment.");
      Atomics.wait(sleeper, 0, 0, 15);
    }
  }
  try { return fn(); } finally { try { fs.rmdirSync(LOCK_DIR); } catch (e) {} }
}
// Another copy of the app saved since we last read or wrote db.json: load its version
function refreshDb() {
  var now = stampOf();
  if (!now || now === diskStamp) return;
  try {
    var fresh = readDbFile();
    Core.upgradeDb(fresh, SEED);
    db = fresh;
  } catch (e) { console.error("Couldn't reload the database another app copy saved:", e.message); }
}
// Change the database safely: fn changes `db`; return true from fn (or nothing) to save
function mutate(fn) {
  return withLock(function () {
    refreshDb();
    var out = fn(db);
    if (out !== false) writeDb();
    return out;
  });
}
// Every new or changed order is also added to orders-log.jsonl (one line per change, never rewritten),
// so orders can always be rebuilt from it if db.json is ever lost or overwritten.
var JOURNAL = path.join(DATA_DIR, "orders-log.jsonl");
function journal(list) {
  if (!list.length) return;
  try { fs.appendFileSync(JOURNAL, list.map(function (o) { return JSON.stringify({ at: Date.now(), order: o }); }).join("\n") + "\n"); }
  catch (e) { console.error("Couldn't write the order log:", e.message); }
}
function save() { saveNow(); }
function saveNow() {
  try { withLock(writeDb); } catch (e) { console.error("Couldn't save the database:", e.message); }
}
function writeDb() {
  var tmp = DB_FILE + "." + process.pid + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(db));
  fs.renameSync(tmp, DB_FILE);
  diskStamp = stampOf();
  var day = new Date().toISOString().slice(0, 10);
  var backup = path.join(BACKUP_DIR, "db-" + day + ".json");
  if (!fs.existsSync(backup)) {
    fs.copyFileSync(DB_FILE, backup);
    var old = backupFiles();
    old.slice(0, Math.max(0, old.length - 30)).forEach(function (f) { fs.unlinkSync(path.join(BACKUP_DIR, f)); });
  }
}
// Every change is already on disk, so stopping needs no last save (a last save could write an old copy over a newer one)
process.on("SIGINT", function () { process.exit(0); });
process.on("SIGTERM", function () { process.exit(0); });

function random(bytes) { return crypto.randomBytes(bytes).toString("hex"); }
function hashPassword(pw, salt) { return "scrypt$" + crypto.scryptSync(String(pw), String(salt), 32).toString("hex"); }

// ---------------------------------------------------------------------------
// Webhooks: signed with HMAC-SHA256, retried three times
// ---------------------------------------------------------------------------
var outbox = [];
function emit(event, data, database, onlyHook) {
  if (!onlyHook) catalogWatch(event, data);
  (database.webhooks || []).forEach(function (w) {
    if (onlyHook ? w.id !== onlyHook : !w.active || !(w.events.indexOf("*") > -1 || w.events.indexOf(event) > -1)) return;
    outbox.push({ hook: w, event: event, data: data, id: "evt_" + random(8), at: Date.now() });
  });
}
function flushOutbox() {
  var jobs = outbox.splice(0);
  jobs.forEach(function (job) { deliver(job, 1); });
}
function deliver(job, attempt) {
  var body = JSON.stringify({ id: job.id, event: job.event, createdAt: job.at, data: job.data });
  var sig = crypto.createHmac("sha256", job.hook.secret).update(body).digest("hex");
  postJson(job.hook.url, body, {
    "X-Ravelle-Event": job.event, "X-Ravelle-Delivery": job.id, "X-Ravelle-Signature": "sha256=" + sig
  }, function (err, status) {
    var ok = !err && status >= 200 && status < 300;
    mutate(function (db) {
    db.webhookLog = (db.webhookLog || []).concat({ id: job.id + "_" + attempt, hookId: job.hook.id, url: job.hook.url, event: job.event, at: Date.now(),
      attempt: attempt, ok: ok, status: err ? String(err.message || err).slice(0, 120) : status }).slice(-300);
    var live = db.webhooks.filter(function (w) { return w.id === job.hook.id; })[0];
    if (live) live.lastStatus = { ok: ok, status: err ? "error" : status, at: Date.now() };
    });
    if (!ok && attempt < 3) setTimeout(function () { deliver(job, attempt + 1); }, attempt === 1 ? 5000 : 30000);
  });
}
// Meta catalog: every product change is pushed to the catalog in Commerce Manager a few seconds after it's saved,
// so catalog ads and the Shop show the new price, photos and stock without waiting for the feed to be re-read.
var catalogPending = {}, catalogTimer = null, catalogStatus = null;
function catalogConf() {
  var c = Core.siteCode(db.settings);
  return c.catalogId && (c.catalogToken || c.capiToken) ? { id: c.catalogId, token: c.catalogToken || c.capiToken } : null;
}
function catalogWatch(event, data) {
  if (!catalogConf() || !data) return;
  var mark = function (pid, sku) { if (pid) catalogPending[pid] = catalogPending[pid] || sku || true; };
  if (event === "product.created" || event === "product.updated") mark(data.id, data.sku);
  else if (event === "product.deleted") catalogPending["deleted:" + data.sku] = Seo.catalogIds(data);
  else if (event === "stock.updated") mark(data.productId, data.sku);
  // Orders take stock out (and cancelled or returned ones put it back)
  else if (event === "order.created" || event === "order.updated") (data.items || []).forEach(function (i) { mark(i.productId); });
  else return;
  clearTimeout(catalogTimer);
  catalogTimer = setTimeout(catalogFlush, 3000);
}
function catalogFlush() {
  var conf = catalogConf(), keys = Object.keys(catalogPending), base = PUBLIC_URL, catalogPending0 = catalogPending;
  catalogPending = {};
  if (!conf || !keys.length) return;
  var requests = [];
  keys.forEach(function (k) {
    if (k.indexOf("deleted:") === 0) {
      var gone = catalogPending0[k];
      return (Array.isArray(gone) ? gone : [k.slice(8)]).forEach(function (id) { requests.push({ method: "DELETE", data: { id: id } }); });
    }
    var p = db.products.filter(function (x) { return x.id === k; })[0];
    if (p) requests = requests.concat(catalogRequests(p, base));
  });
  catalogSend(conf, requests, "update");
}
// A product's catalog requests: one UPDATE per size, and a DELETE for every id it had before that is no
// longer an item (the old one-row-per-product id, an old SKU, a removed size). Drafts are removed.
function catalogRequests(p, base) {
  var items = p.status !== "draft" ? Seo.metaItems(db, base, p) : [], ids = items.map(function (d) { return d.id; });
  return Seo.catalogIds(p).filter(function (id) { return ids.indexOf(id) < 0; }).map(function (id) { return { method: "DELETE", data: { id: id } }; })
    .concat(items.map(function (d) { return { method: "UPDATE", data: d }; }));
}
function catalogSyncAll() {
  var conf = catalogConf(), list = Seo.catalogProducts(db), requests = [];
  list.forEach(function (p) { requests = requests.concat(catalogRequests(p, PUBLIC_URL)); });
  catalogSend(conf, requests, "sync");
  return { ok: true, sent: list.length, message: "Sending " + list.length + " products (one item per size) to the Meta catalog. The result shows here in a few seconds." };
}
function catalogSend(conf, requests, kind) {
  if (!requests.length) return;
  var chunks = [];
  for (var i = 0; i < requests.length; i += 1000) chunks.push(requests.slice(i, i + 1000));
  chunks.forEach(function (chunk) {
    var body = JSON.stringify({ access_token: conf.token, item_type: "PRODUCT_ITEM", allow_upsert: true, requests: chunk });
    var url = (process.env.META_GRAPH_URL || "https://graph.facebook.com/v21.0") + "/" + encodeURIComponent(conf.id) + "/items_batch";
    var req = (url.indexOf("https:") === 0 ? https : http).request(url, { method: "POST", timeout: 15000, headers: { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body) } }, function (res) {
      readAll(res, function (txt) {
        var msg;
        try { var j = JSON.parse(txt); msg = j.error ? j.error.message : (kind === "sync" ? "Sent all " : "Updated ") + chunk.length + " product" + (chunk.length === 1 ? "" : "s"); } catch (e) { msg = "HTTP " + res.statusCode; }
        catalogStatus = { at: Date.now(), ok: res.statusCode === 200, count: chunk.length, message: String(msg).slice(0, 300) };
        if (res.statusCode !== 200) console.warn("Meta catalog:", msg);
      });
    });
    req.on("timeout", function () { req.destroy(new Error("Timed out")); });
    req.on("error", function (e) { catalogStatus = { at: Date.now(), ok: false, count: chunk.length, message: e.message }; });
    req.end(body);
  });
}
// Meta Conversions API: send one event straight to Meta from this server (no Google Tag Manager or other app)
var capiStatus = null;
function metaEvent(job) {
  var body = JSON.stringify(Object.assign({ data: [job.event] }, job.testCode ? { test_event_code: job.testCode } : {}));
  var url = (process.env.META_GRAPH_URL || "https://graph.facebook.com/v21.0") + "/" + encodeURIComponent(job.pixelId) + "/events?access_token=" + encodeURIComponent(job.token);
  var req = (url.indexOf("https:") === 0 ? https : http).request(url, { method: "POST", timeout: 8000, headers: { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body) } }, function (res) {
    var chunks = "";
    res.on("data", function (d) { if (chunks.length < 2000) chunks += d; });
    res.on("end", function () {
      var msg = "";
      try { var j = JSON.parse(chunks); msg = j.error ? j.error.message : "Received " + (j.events_received || 0) + " event"; } catch (e) { msg = "HTTP " + res.statusCode; }
      capiStatus = { at: Date.now(), ok: res.statusCode === 200, event: job.event.event_name, message: String(msg).slice(0, 300) };
      if (res.statusCode !== 200) console.warn("Meta Conversions API:", msg);
    });
  });
  req.on("timeout", function () { req.destroy(new Error("Timed out")); });
  req.on("error", function (e) { capiStatus = { at: Date.now(), ok: false, event: job.event.event_name, message: e.message }; });
  req.end(body);
}
// Pathao courier (Merchant API): sign in with the store's details, keep the token in memory, send parcels, take status webhooks
var pathaoAuth = { key: "", token: "", exp: 0 }, pathaoLast = { send: null, webhook: null };
function pathaoBase(p) { return process.env.PATHAO_URL || (p.sandbox ? "https://courier-api-sandbox.pathao.com" : "https://api-hermes.pathao.com"); }
function pathaoHttp(p, method, pth, body, token, cb) {
  var url, data = body ? JSON.stringify(body) : "";
  try { url = new URL(pathaoBase(p) + pth); } catch (e) { return cb(e); }
  var headers = { Accept: "application/json", "Content-Type": "application/json" };
  if (data) headers["Content-Length"] = Buffer.byteLength(data);
  if (token) headers.Authorization = "Bearer " + token;
  var req = (url.protocol === "https:" ? https : http).request(url, { method: method, timeout: 15000, headers: headers }, function (res) {
    readAll(res, function (txt) {
      var j = {}; try { j = JSON.parse(txt); } catch (e) {}
      if (res.statusCode >= 400 || (j.type && j.type === "error")) {
        var errs = j.errors && typeof j.errors === "object" ? Object.keys(j.errors).map(function (k) { return [].concat(j.errors[k]).join(" "); }).join(" ") : "";
        var e = new Error(String((j.message || "Pathao answered " + res.statusCode) + (errs ? ": " + errs : "")).slice(0, 300)); e.status = res.statusCode; return cb(e, j);
      }
      cb(null, j);
    });
  });
  req.on("timeout", function () { req.destroy(new Error("Pathao didn't answer in time.")); });
  req.on("error", function (e) { cb(e); });
  req.end(data);
}
function pathaoToken(p, cb, fresh) {
  var key = [p.sandbox, p.clientId, p.username, crypto.createHash("sha256").update(p.clientSecret + "|" + p.password).digest("hex")].join("|");
  if (!fresh && pathaoAuth.key === key && pathaoAuth.token && Date.now() < pathaoAuth.exp) return cb(null, pathaoAuth.token);
  pathaoHttp(p, "POST", "/aladdin/api/v1/issue-token", { client_id: p.clientId, client_secret: p.clientSecret, grant_type: "password", username: p.username, password: p.password }, null, function (e, j) {
    if (e) return cb(new Error("Pathao sign-in failed: " + e.message));
    if (!j.access_token) return cb(new Error("Pathao didn't send a token. Check the Client ID, Secret, email and password."));
    pathaoAuth = { key: key, token: j.access_token, exp: Date.now() + Math.max(60, (+j.expires_in || 3600) - 300) * 1000 };
    cb(null, j.access_token);
  });
}
// One signed-in call; if the token has run out, sign in again once
function pathaoCall(p, method, pth, body, cb) {
  pathaoToken(p, function (e, t) {
    if (e) return cb(e);
    pathaoHttp(p, method, pth, body, t, function (e2, j) {
      if (e2 && e2.status === 401) return pathaoToken(p, function (e3, t2) { if (e3) return cb(e3); pathaoHttp(p, method, pth, body, t2, cb); }, true);
      cb(e2, j);
    });
  });
}
function pathaoConf() {
  var x = db.settings.pathao || {};
  return { sandbox: x.sandbox !== false, clientId: x.clientId || "", clientSecret: x.clientSecret || "", username: x.username || "", password: x.password || "", storeId: x.storeId || "" };
}
function pathaoList(j) { var d = (j && j.data) || {}; return Array.isArray(d) ? d : d.data || []; }
// The core route said what to do (out.body.pathao); do it and answer the admin
var pathaoCache = {};   // checkout's city/area lists: Pathao changes them rarely
function pathaoJob(job, req, res) {
  var p = pathaoConf(), done = function (status, body) { sendJson(res, status, body); };
  if (job.cache) {
    var ck = job.op + ":" + (job.city || ""), hit = pathaoCache[ck];
    if (hit && hit.until > Date.now()) return done(200, hit.body);
    var send = done;
    done = function (status, body) { if (status === 200) pathaoCache[ck] = { until: Date.now() + 12 * 3600e3, body: body }; send(status, status === 200 ? body : { items: [], error: body.error }); };
  }
  if (job.op === "stores") return pathaoCall(p, "GET", "/aladdin/api/v1/stores", null, function (e, j) {
    if (e) return done(502, { error: e.message });
    done(200, { ok: true, message: "Signed in to Pathao" + (p.sandbox ? " (sandbox)" : ""), stores: pathaoList(j).map(function (x) { return { id: x.store_id, name: x.store_name, address: x.store_address, active: x.is_active !== 0 }; }) });
  });
  if (job.op === "cities") return pathaoCall(p, "GET", "/aladdin/api/v1/city-list", null, function (e, j) {
    if (e) return done(502, { error: e.message });
    done(200, { items: pathaoList(j).map(function (x) { return { id: x.city_id, name: x.city_name }; }) });
  });
  if (job.op === "zones") return pathaoCall(p, "GET", "/aladdin/api/v1/cities/" + job.city + "/zone-list", null, function (e, j) {
    if (e) return done(502, { error: e.message });
    done(200, { items: pathaoList(j).map(function (x) { return { id: x.zone_id, name: x.zone_name }; }) });
  });
  if (job.op === "areas") return pathaoCall(p, "GET", "/aladdin/api/v1/zones/" + job.zone + "/area-list", null, function (e, j) {
    if (e) return done(502, { error: e.message });
    done(200, { items: pathaoList(j).map(function (x) { return { id: x.area_id, name: x.area_name }; }) });
  });
  if (job.op === "create") return pathaoCall(p, "POST", "/aladdin/api/v1/orders", job.payload, function (e, j) {
    pathaoLast.send = { at: Date.now(), ok: !e, message: job.payload.merchant_order_id + (e ? " · " + e.message : " · consignment " + ((j.data || {}).consignment_id || "?")) };
    if (e) return done(502, { error: e.message });
    var out = run({ method: "POST", path: "/api/internal/pathao-sent", internal: true, body: { orderId: job.orderId, data: j.data || {}, amount: job.payload.amount_to_collect } });
    done(out.status, out.body);
  });
  if (job.op === "info") return pathaoCall(p, "GET", "/aladdin/api/v1/orders/" + encodeURIComponent(job.consignmentId) + "/info", null, function (e, j) {
    if (e) return done(502, { error: e.message });
    var d = j.data || {}, ev = String(d.order_status_slug || d.order_status || "").toLowerCase();
    var out = run({ method: "POST", path: "/api/internal/pathao", internal: true, body: { event: ev, consignment_id: job.consignmentId, updated_at: d.updated_at || "", delivery_fee: d.delivery_fee } });
    done(200, { ok: true, status: d.order_status || ev, order: (db.orders.filter(function (o) { return o.id === job.orderId; })[0]) || null, result: out.body });
  });
  done(400, { error: "Unknown Pathao request." });
}
// Pathao webhook: it sends the secret saved in its panel in X-PATHAO-Signature. Its first call checks the URL and needs this exact answer.
var PATHAO_HOOK_REPLY = "f3992ecc-59da-4cbe-a049-a13da2018d51";
function pathaoWebhook(req, raw, body, res) {
  var secret = ((db.settings || {}).pathao || {}).webhookSecret || "";
  var sent = String(req.headers["x-pathao-signature"] || "");
  var hmac = secret ? crypto.createHmac("sha256", secret).update(raw || "").digest("hex") : "";
  var same = function (a, b) { var x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && x.length > 0 && crypto.timingSafeEqual(x, y); };
  if (!secret || !(same(sent, secret) || same(sent.replace(/^sha256=/, ""), hmac))) {
    pathaoLast.webhook = { at: Date.now(), ok: false, message: "Rejected: the signature didn't match the webhook secret." };
    return sendJson(res, 401, { error: "Bad signature." });
  }
  res.setHeader("X-Pathao-Merchant-Webhook-Integration-Secret", PATHAO_HOOK_REPLY);
  if (body.event === "webhook_integration") { pathaoLast.webhook = { at: Date.now(), ok: true, message: "Pathao checked the webhook URL" }; return sendJson(res, 202, { ok: true }); }
  var out;
  try { out = run({ method: "POST", path: "/api/internal/pathao", internal: true, body: body }); } catch (e) { console.error(e); return sendJson(res, 500, { error: "Something went wrong on the server." }); }
  pathaoLast.webhook = { at: Date.now(), ok: out.status < 400, message: (body.merchant_order_id || body.consignment_id || "?") + " · " + (body.event || "update") };
  sendJson(res, 202, out.body);
}

// Steadfast courier (Packzy merchant API): Api-Key + Secret-Key headers on every call; status webhooks carry the
// merchant's Bearer token. Steadfast has no sandbox: every parcel made with live keys is a real parcel.
var steadfastLast = { send: null, webhook: null };
function steadfastConf() { var x = db.settings.steadfast || {}; return { apiKey: x.apiKey || "", secretKey: x.secretKey || "", webhookToken: x.webhookToken || "" }; }
function steadfastHttp(method, pth, body, cb) {
  var conf = steadfastConf(), url;
  try { url = new URL((process.env.STEADFAST_URL || "https://portal.packzy.com/api/v1") + pth); } catch (e) { return cb(e); }
  var data = body ? JSON.stringify(body) : "";
  var headers = { "Api-Key": conf.apiKey, "Secret-Key": conf.secretKey, "Accept": "application/json", "User-Agent": "Ravelle-Website/1.0" };
  if (data) { headers["Content-Type"] = "application/json"; headers["Content-Length"] = Buffer.byteLength(data); }
  var req = (url.protocol === "https:" ? https : http).request(url, { method: method, timeout: 15000, headers: headers }, function (res) {
    readAll(res, function (txt) {
      var j = {};
      try { j = JSON.parse(txt || "{}"); } catch (e) {}
      var st = +j.status || res.statusCode;
      if (res.statusCode >= 400 || st >= 400) {
        var errs = j.errors && typeof j.errors === "object" ? Object.keys(j.errors).map(function (k) { return [].concat(j.errors[k]).join(" "); }).join("; ") : "";
        var e = new Error(String((j.message || "Steadfast answered " + res.statusCode) + (errs ? ": " + errs : "")).slice(0, 300)); e.status = res.statusCode; return cb(e, j);
      }
      cb(null, j);
    });
  });
  req.on("timeout", function () { req.destroy(new Error("Steadfast didn't answer in time.")); });
  req.on("error", function (e) { cb(e); });
  req.end(data || undefined);
}
function steadfastJob(job, req, res) {
  var done = function (status, body) { sendJson(res, status, body); };
  if (job.op === "balance") return steadfastHttp("GET", "/get_balance", null, function (e, j) {
    if (e) return done(502, { error: "Steadfast: " + e.message });
    done(200, { ok: true, message: "Connected to Steadfast. Current balance ৳" + Math.round(+j.current_balance || 0).toLocaleString("en-IN"), balance: +j.current_balance || 0 });
  });
  if (job.op === "money") return steadfastHttp("GET", "/get_balance", null, function (e, j) {
    if (e) return done(502, { error: "Steadfast: " + e.message });
    var balance = +j.current_balance || 0, payouts = [], page = 1;
    (function more() {
      steadfastHttp("GET", "/payments?sort=desc&page=" + page, null, function (e2, p) {
        var list = !e2 && p ? (Array.isArray(p.data) ? p.data : p.data && Array.isArray(p.data.data) ? p.data.data : Array.isArray(p.payments) ? p.payments : []) : [];
        list.forEach(function (x) {
          payouts.push({ id: String(x.payment_id || x.id || ""), amount: +x.amount || +x.total || 0, method: x.method || "", status: String(x.status_label || x.status || ""),
            date: Date.parse(x.paid_at || x.ready_at || x.created_at || "") || 0 });
        });
        if (!e2 && list.length >= 10 && page < 20) { page++; return more(); }
        var paid = payouts.filter(function (x) { return /paid/i.test(x.status); });
        done(200, { balance: balance, payouts: payouts, paidOut: paid.reduce(function (s, x) { return s + x.amount; }, 0), error: e2 ? "Couldn't read the payout list: " + e2.message : "" });
      });
    })();
  });
  if (job.op === "create") return steadfastHttp("POST", "/create_order", job.payload, function (e, j) {
    var cons = (j && j.consignment) || {};
    steadfastLast.send = { at: Date.now(), ok: !e, message: job.payload.invoice + (e ? " · " + e.message : " · consignment " + (cons.consignment_id || "?")) };
    if (e) return done(502, { error: "Steadfast: " + e.message });
    if (!cons.consignment_id) return done(502, { error: "Steadfast didn't send a consignment ID. Check the order on the Steadfast panel before sending it again." });
    var out = run({ method: "POST", path: "/api/internal/steadfast-sent", internal: true, body: { orderId: job.orderId, data: cons, amount: job.payload.cod_amount } });
    done(out.status, out.body);
  });
  if (job.op === "status") return steadfastHttp("GET", "/status_by_cid/" + encodeURIComponent(job.consignmentId), null, function (e, j) {
    if (e) return done(502, { error: "Steadfast: " + e.message });
    var out = run({ method: "POST", path: "/api/internal/steadfast", internal: true, body: { notification_type: "delivery_status", consignment_id: job.consignmentId, status: j.delivery_status || "", updated_at: "check-" + Date.now() } });
    done(out.status, Object.assign({ status: j.delivery_status || "" }, out.body));
  });
  done(400, { error: "Unknown Steadfast request." });
}
function steadfastWebhook(req, raw, body, res) {
  var token = steadfastConf().webhookToken;
  var sent = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  var x = Buffer.from(sent), y = Buffer.from(token);
  if (!token || x.length !== y.length || !crypto.timingSafeEqual(x, y)) {
    steadfastLast.webhook = { at: Date.now(), ok: false, message: "Rejected: the Bearer token didn't match." };
    return sendJson(res, 401, { status: "error", message: "Unauthorized." });
  }
  var out;
  try { out = run({ method: "POST", path: "/api/internal/steadfast", internal: true, body: body }); } catch (e) { console.error(e); return sendJson(res, 500, { status: "error", message: "Server error." }); }
  steadfastLast.webhook = { at: Date.now(), ok: out.status < 400, message: (body.invoice || body.consignment_id || "?") + " · " + (body.notification_type || "delivery_status") + (body.status ? " · " + body.status : "") };
  sendJson(res, 200, { status: "success", message: "Webhook received successfully." });
}

// Acore: send orders to Acore, retry the ones that failed, and take signed status updates back
var acoreLast = { send: null, webhook: null };
function acoreSend(job) {
  // Called from inside a request; send after it finishes so the order is saved first
  setImmediate(function () {
    var body = JSON.stringify(job.payload);
    var url = job.url + "/api/integrations/website/orders";
    var u;
    try { u = new URL(url); } catch (e) { return acoreDone(job, false, "", "The Acore address isn't valid."); }
    var req = (u.protocol === "https:" ? https : http).request(u, { method: "POST", timeout: 10000, headers: {
      "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body), "Authorization": "Bearer " + job.apiKey, "User-Agent": "Ravelle-Website/1.0" } }, function (res) {
      var text = "";
      res.on("data", function (d) { if (text.length < 4000) text += d; });
      res.on("end", function () {
        var j = {};
        try { j = JSON.parse(text || "{}"); } catch (e) {}
        var ok = res.statusCode >= 200 && res.statusCode < 300;
        var errText = j.error && typeof j.error === "object" ? j.error.message || JSON.stringify(j.error) : j.error;
        acoreDone(job, ok, ok ? String(j.id || j.acore_order_id || (j.order && j.order.id) || (j.data && j.data.id) || "") : "", ok ? "" : (errText || j.message || "Acore answered " + res.statusCode));
      });
    });
    req.on("timeout", function () { req.destroy(new Error("Acore didn't answer in time.")); });
    req.on("error", function (e) { acoreDone(job, false, "", e.message); });
    req.end(body);
  });
}
function acoreDone(job, ok, acoreId, error) {
  acoreLast.send = { at: Date.now(), ok: ok, order: job.payload.number, message: ok ? "Sent" + (acoreId ? " · Acore id " + acoreId : "") : String(error).slice(0, 200) };
  if (!ok) console.warn("Acore: order " + job.payload.number + " not sent: " + error);
  try { run({ method: "POST", path: "/api/internal/acore-sent", internal: true, body: { orderId: job.orderId, ok: ok, acoreId: acoreId, error: error } }); } catch (e) { console.error(e); }
}
setInterval(function () {
  var out = run({ method: "GET", path: "/api/internal/acore-due", internal: true, headers: {}, body: {}, query: {} });
  ((out.body || {}).orders || []).forEach(acoreSend);
}, 2 * 60e3).unref();
function acoreWebhook(req, raw, body, res) {
  var secret = ((db.settings || {}).acore || {}).webhookSecret || "";
  var sent = String(req.headers["x-acore-signature"] || "").replace(/^sha256=/, "");
  var want = secret ? crypto.createHmac("sha256", secret).update(raw || "").digest("hex") : "";
  var good = !!(secret && sent.length === want.length && crypto.timingSafeEqual(Buffer.from(sent), Buffer.from(want)));
  if (!good) {
    acoreLast.webhook = { at: Date.now(), ok: false, message: "Rejected: the signature didn't match the webhook secret." };
    return sendJson(res, 401, { error: "Bad signature." });
  }
  if (!((db.settings.acore || {}).enabled)) return sendJson(res, 409, { error: "The Acore connection is turned off on the website." });
  // A timestamp more than 10 minutes off is a replayed or delayed message
  var ts = req.headers["x-acore-timestamp"];
  if (ts) {
    var tms = /^\d+$/.test(ts) ? (+ts < 1e12 ? +ts * 1000 : +ts) : Date.parse(ts);
    if (!tms || Math.abs(Date.now() - tms) > 10 * 60e3) {
      acoreLast.webhook = { at: Date.now(), ok: false, message: "Rejected: the timestamp is too old. Check the clock on the Acore server." };
      return sendJson(res, 401, { error: "Stale timestamp." });
    }
  }
  if (!body.id) body.id = crypto.createHash("sha256").update(raw).digest("hex").slice(0, 40);
  var out;
  try { out = run({ method: "POST", path: "/api/internal/acore", internal: true, body: body }); } catch (e) { console.error(e); return sendJson(res, 500, { error: "Something went wrong on the server." }); }
  var d = body.data || {};
  acoreLast.webhook = { at: Date.now(), ok: out.status < 400, message: (d.number || d.externalId || "?") + " · " + (d.status || body.event || "update") + (out.status < 400 ? "" : " · " + ((out.body || {}).error || out.status)) };
  return sendJson(res, out.status, out.body);
}

// Google Analytics 4 Measurement Protocol, straight from this server
var gaStatus = null;
function gaEvent(job) {
  var body = JSON.stringify(job.body), base = process.env.GA_MP_URL || ("https://www.google-analytics.com/" + (job.debug ? "debug/" : "") + "mp/collect");
  var url = base + "?measurement_id=" + encodeURIComponent(job.measurementId) + "&api_secret=" + encodeURIComponent(job.secret);
  var name = job.body.events[0].name;
  var req = (url.indexOf("https:") === 0 ? https : http).request(url, { method: "POST", timeout: 8000, headers: { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body) } }, function (res) {
    var text = "";
    res.on("data", function (d) { if (text.length < 4000) text += d; });
    res.on("end", function () {
      var ok = res.statusCode >= 200 && res.statusCode < 300, msg = ok ? "Sent to Google Analytics" : "HTTP " + res.statusCode;
      // The debug endpoint (test button) explains what's wrong instead of silently accepting
      if (job.debug && ok) {
        try {
          var v = (JSON.parse(text || "{}").validationMessages || [])[0];
          if (v) { ok = false; msg = "Google says: " + v.description; } else msg = "Google accepted the test event. The ID and secret look right.";
        } catch (e) {}
      }
      gaStatus = { at: Date.now(), ok: ok, event: name, message: msg };
      if (!ok) console.warn("GA Measurement Protocol: HTTP " + res.statusCode);
    });
  });
  req.on("timeout", function () { req.destroy(new Error("Timed out")); });
  req.on("error", function (e) { gaStatus = { at: Date.now(), ok: false, event: name, message: e.message }; });
  req.end(body);
}
function postJson(url, body, headers, cb) {
  var u;
  try { u = new URL(url); } catch (e) { return cb(e); }
  var lib = u.protocol === "https:" ? https : http;
  var req = lib.request(u, { method: "POST", timeout: 8000, headers: Object.assign({ "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body), "User-Agent": "Ravelle-Webhooks/1.0" }, headers) }, function (res) {
    res.resume();
    res.on("end", function () { cb(null, res.statusCode); });
  });
  req.on("timeout", function () { req.destroy(new Error("Timed out")); });
  req.on("error", function (e) { cb(e); });
  req.end(body);
}

// ---------------------------------------------------------------------------
// Media: uploads are saved as files under DATA_DIR/uploads
// ---------------------------------------------------------------------------
var EXT = { "application/pdf": "pdf", "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif", "image/avif": "avif" };
// The first bytes of each allowed file type. A file that claims to be a photo but isn't one is refused.
function looksLike(buf, type) {
  var hex = buf.slice(0, 12).toString("hex"), asc = buf.slice(0, 12).toString("latin1");
  if (type === "image/png") return hex.indexOf("89504e470d0a1a0a") === 0;
  if (type === "image/jpeg") return hex.indexOf("ffd8ff") === 0;
  if (type === "image/gif") return /^GIF8[79]a/.test(asc);
  if (type === "image/webp") return asc.slice(0, 4) === "RIFF" && asc.slice(8, 12) === "WEBP";
  if (type === "image/avif") return asc.slice(4, 8) === "ftyp";
  if (type === "application/pdf") return asc.slice(0, 5) === "%PDF-";
  return false;
}
function saveMedia(name, dataUrl, type, opts) {
  if (!EXT[type]) throw Object.assign(new Error("That file type isn't allowed."), { status: 400 });
  var buf = Buffer.from(String(dataUrl).split(",")[1] || "", "base64");
  if (!buf.length || !looksLike(buf, type)) throw Object.assign(new Error("That file doesn't look like a real " + EXT[type].toUpperCase() + "."), { status: 400 });
  var d = new Date(), dir = path.join(UPLOADS, String(d.getFullYear()), String(d.getMonth() + 1).padStart(2, "0"));
  fs.mkdirSync(dir, { recursive: true });
  var base = Core.slugify(String(name).replace(/\.[a-z0-9]+$/i, "")) || "image";
  // "-o" marks a JPG that has a small copy (<name>-o-s.jpg): uploads from iPhone Safari, which can't make WebP
  var file = base + "-" + random(3) + (opts && opts.pair && type === "image/jpeg" ? "-o" : "") + "." + EXT[type];
  fs.writeFileSync(path.join(dir, file), buf);
  return { url: "/uploads/" + path.relative(UPLOADS, path.join(dir, file)).split(path.sep).join("/"), size: buf.length };
}
// The 600 px copy of an uploaded photo: <name>-s.webp next to it (phones and product cards load it),
// or <name>-o-s.jpg next to an iPhone JPG upload <name>-o.jpg
function saveSmall(url, dataUrl) {
  var p = mediaPaths(url); if (!p || !hasSmall(p.live)) return;
  var buf = Buffer.from(String(dataUrl).split(",")[1] || "", "base64");
  if (buf.length && looksLike(buf, /\.webp$/.test(p.live) ? "image/webp" : "image/jpeg")) fs.writeFileSync(smallPath(p.live), buf);
}
var TRASH_DIR = path.join(DATA_DIR, "trash");
function mediaPaths(url) {
  if (!/^\/uploads\/(\d{4}\/\d{2}\/)?[\w-]+\.\w+$/.test(url)) return null;
  var name = url.replace(/^\/uploads\//, "");
  return { live: path.join(UPLOADS, name), trash: path.join(TRASH_DIR, name) };
}
// Deleting an image moves the file to data/trash for 30 days; restoring moves it back
// the photo and its -s copy move together
var hasSmall = function (f) { return /\.webp$|-o\.jpg$/.test(f); };
var smallPath = function (f) { return f.replace(/\.(webp|jpg)$/, "-s.$1"); };
function trashMedia(url) {
  var p = mediaPaths(url); if (!p || !fs.existsSync(p.live)) return;
  fs.mkdirSync(path.dirname(p.trash), { recursive: true }); fs.renameSync(p.live, p.trash);
  if (hasSmall(p.live) && fs.existsSync(smallPath(p.live))) fs.renameSync(smallPath(p.live), smallPath(p.trash));
}
function restoreMedia(url) {
  var p = mediaPaths(url); if (!p || !fs.existsSync(p.trash)) return;
  fs.mkdirSync(path.dirname(p.live), { recursive: true }); fs.renameSync(p.trash, p.live);
  if (hasSmall(p.trash) && fs.existsSync(smallPath(p.trash))) fs.renameSync(smallPath(p.trash), smallPath(p.live));
}
function deleteMedia(url, fromTrash) {
  var p = mediaPaths(url); if (!p) return;
  var file = fromTrash ? p.trash : p.live;
  if (fs.existsSync(file)) fs.unlinkSync(file);
  if (hasSmall(file) && fs.existsSync(smallPath(file))) fs.unlinkSync(smallPath(file));
}

// ---------------------------------------------------------------------------
// Email: a small SMTP client (Gmail: smtp.gmail.com, port 465 with an app password)
// ---------------------------------------------------------------------------
function b64(s) { return Buffer.from(String(s), "utf8").toString("base64"); }
function wrap76(s) { return s.replace(/.{1,76}/g, "$&\r\n").trim(); }
function mimeWord(s) { return /^[\x20-\x7e]*$/.test(s) ? s : "=?UTF-8?B?" + b64(s) + "?="; }
function buildMessage(job) {
  var boundary = "rv_" + random(8), domain = String(job.from.email).split("@")[1] || "localhost";
  return [
    "From: " + mimeWord(String(job.from.name || "").replace(/["\r\n]/g, "")) + " <" + job.from.email + ">",
    "To: <" + job.to + ">",
    job.replyTo ? "Reply-To: <" + job.replyTo + ">" : null,
    "Subject: " + mimeWord(String(job.subject).replace(/[\r\n]/g, " ")),
    "Date: " + new Date().toUTCString(),
    "Message-ID: <" + random(12) + "@" + domain + ">",
    "MIME-Version: 1.0",
    'Content-Type: multipart/alternative; boundary="' + boundary + '"',
    "",
    "--" + boundary, "Content-Type: text/plain; charset=UTF-8", "Content-Transfer-Encoding: base64", "", wrap76(b64(job.text || "")),
    "--" + boundary, "Content-Type: text/html; charset=UTF-8", "Content-Transfer-Encoding: base64", "", wrap76(b64(job.html || "")),
    "--" + boundary + "--", ""
  ].filter(function (l) { return l !== null; }).join("\r\n");
}
function smtpSend(job, cb) {
  var cfg = job.smtp, port = +cfg.port || 465, done = false, buf = "", step = 0, sock;
  var finish = function (err) { if (done) return; done = true; try { sock.end(); } catch (e) {} cb(err); };
  var plainOk = /^(localhost|127\.0\.0\.1)$/.test(cfg.host) && process.env.SMTP_ALLOW_PLAIN === "1"; // tests only
  var steps;
  var send = function (line) { sock.write(line + "\r\n"); };
  var onLine = function (code, text, last) {
    if (!last) return;
    var want = steps[step];
    if (!want) return;
    if (want.expect.indexOf(code) < 0) return finish(new Error("SMTP " + code + " " + text.slice(0, 160)));
    step++;
    if (want.then) want.then(text);
  };
  var attach = function (s) {
    sock = s;
    s.setEncoding("utf8");
    s.setTimeout(20000, function () { finish(new Error("The mail server didn't answer in time.")); });
    s.on("error", function (e) { finish(e); });
    s.on("data", function (d) {
      buf += d;
      var i;
      while ((i = buf.indexOf("\r\n")) > -1) {
        var line = buf.slice(0, i); buf = buf.slice(i + 2);
        onLine(+line.slice(0, 3), line.slice(4), line.charAt(3) !== "-");
      }
    });
  };
  var ehloText = "";
  var auth = [
    { expect: [250], then: function () { send("AUTH LOGIN"); } },
    { expect: [334], then: function () { send(b64(cfg.user)); } },
    { expect: [334], then: function () { send(b64(cfg.password)); } },
    { expect: [235], then: function () { send("MAIL FROM:<" + job.from.email + ">"); } },
    { expect: [250], then: function () { send("RCPT TO:<" + job.to + ">"); } },
    { expect: [250, 251], then: function () { send("DATA"); } },
    { expect: [354], then: function () { sock.write(buildMessage(job) + "\r\n.\r\n"); } },
    { expect: [250], then: function () { send("QUIT"); finish(null); } }
  ];
  if (port === 465) {
    steps = [{ expect: [220], then: function () { send("EHLO ravelle"); } }].concat(auth);
    attach(tls.connect({ host: cfg.host, port: port, servername: cfg.host }));
  } else {
    // 587: start plain, then switch to TLS with STARTTLS
    steps = [
      { expect: [220], then: function () { send("EHLO ravelle"); } },
      { expect: [250], then: function (t) {
        if (plainOk) { step = 1; steps = [null].concat(auth); send("EHLO ravelle"); return; }
        send("STARTTLS");
      } },
      { expect: [220], then: function () {
        var raw = sock; raw.removeAllListeners("data");
        buf = ""; step = 0;
        steps = [null].concat(auth); step = 1;
        attach(tls.connect({ socket: raw, servername: cfg.host }, function () { send("EHLO ravelle"); }));
      } }
    ];
    attach(net.connect(port, cfg.host));
  }
}
var emailQueue = [], emailBusy = false;
function sendEmail(job) {
  emailQueue.push(job);
  if (!emailBusy) nextEmail();
}
function nextEmail() {
  var job = emailQueue.shift();
  if (!job) { emailBusy = false; return; }
  emailBusy = true;
  smtpSend(job, function (err) {
    mutate(function (db) {
      var e = (db.emailLog || []).filter(function (x) { return x.id === job.id; })[0];
      if (!e) return false;
      e.ok = !err;
      e.status = err ? "Failed: " + (/535|534|Username and Password/i.test(err.message) ? "Gmail refused the login. Check the address and the 16-letter app password. Gmail said: " + err.message.replace(/^SMTP /, "").replace(/\s*https?:\S+/g, "").slice(0, 200) : err.message) : "Sent";
      e.sentAt = Date.now();
    });
    if (err) console.error("Email to " + job.to + " failed:", err.message);
    setTimeout(nextEmail, 300);
  });
}
setInterval(function () { run({ method: "POST", path: "/api/internal/cart-reminders", internal: true, headers: {}, body: {}, query: {} }); }, +process.env.CART_SWEEP_MS || 60e3).unref();

var core = Core.create({
  now: Date.now, random: random, hashPassword: hashPassword, emit: emit, saveMedia: saveMedia, saveSmall: saveSmall, deleteMedia: deleteMedia, trashMedia: trashMedia, restoreMedia: restoreMedia,
  describeSettings: function (s) { s.payments.sslcommerz.serverReady = !!((SSLC_PASS || s.payments.sslcommerz.storePasswordSet) && (SSLC_ID || s.payments.sslcommerz.storeId)); s.payments.sslcommerz.envPassword = !!SSLC_PASS; s.payments.bkash.callbackUrl = PUBLIC_URL + "/api/payments/bkash/callback"; if (s.code) { s.code.capiStatus = capiStatus; s.code.gaStatus = gaStatus; s.code.catalogStatus = catalogStatus; } if (s.pathao) { s.pathao.lastSend = pathaoLast.send; s.pathao.lastWebhook = pathaoLast.webhook; s.pathao.webhookUrl = PUBLIC_URL + "/api/pathao/webhook"; } if (s.steadfast) { s.steadfast.lastSend = steadfastLast.send; s.steadfast.lastWebhook = steadfastLast.webhook; s.steadfast.webhookUrl = PUBLIC_URL + "/api/steadfast/webhook"; } if (s.acore) { s.acore.lastSend = acoreLast.send; s.acore.lastWebhook = acoreLast.webhook; s.acore.webhookUrl = PUBLIC_URL + "/api/acore/webhook"; } },
  orderSources: orderSources, metaEvent: metaEvent, gaEvent: gaEvent, catalogSync: catalogSyncAll, acoreSend: acoreSend, pathao: true, steadfast: true, sendEmail: sendEmail, publicUrl: PUBLIC_URL
});

// ---------------------------------------------------------------------------
// SSLCOMMERZ
// ---------------------------------------------------------------------------
function sslHost() { return db.settings.payments.sslcommerz.sandbox ? "sandbox.sslcommerz.com" : "securepay.sslcommerz.com"; }
function sslStoreId() { return SSLC_ID || db.settings.payments.sslcommerz.storeId; }
// The .env password wins; otherwise the one the owner saved in Admin › Payments
function sslPass() { return SSLC_PASS || db.settings.payments.sslcommerz.storePassword || ""; }
function startPayment(order, cb) {
  if (!sslStoreId() || !sslPass()) return cb(new Error("SSLCOMMERZ isn't set up on the server yet."));
  var form = querystring.stringify({
    store_id: sslStoreId(), store_passwd: sslPass(), total_amount: order.total.toFixed(2), currency: "BDT", tran_id: order.id,
    success_url: PUBLIC_URL + "/api/payments/sslcommerz/success", fail_url: PUBLIC_URL + "/api/payments/sslcommerz/fail",
    cancel_url: PUBLIC_URL + "/api/payments/sslcommerz/cancel", ipn_url: PUBLIC_URL + "/api/payments/sslcommerz/ipn",
    cus_name: order.customer.name, cus_email: order.customer.email || "no-email@ravellebd.com", cus_add1: order.customer.address,
    cus_city: order.customer.city || "Dhaka", cus_country: "Bangladesh", cus_phone: order.customer.phone,
    shipping_method: "Courier", num_of_item: order.items.length, ship_name: order.customer.name, ship_add1: order.customer.address,
    ship_city: order.customer.city || "Dhaka", ship_postcode: "1000", ship_country: "Bangladesh",
    product_name: order.items.map(function (i) { return i.name; }).join(", ").slice(0, 250), product_category: "Clothing", product_profile: "physical-goods",
    value_a: order.number
  });
  var req = https.request({ host: sslHost(), path: "/gwprocess/v4/api.php", method: "POST", timeout: 15000,
    headers: { "Content-Type": "application/x-www-form-urlencoded", "Content-Length": Buffer.byteLength(form) } }, function (res) {
    readAll(res, function (text) {
      try {
        var j = JSON.parse(text);
        if (j.status === "SUCCESS" && j.GatewayPageURL) cb(null, j.GatewayPageURL);
        else cb(new Error(j.failedreason || "SSLCOMMERZ didn't accept the payment."));
      } catch (e) { cb(new Error("SSLCOMMERZ sent an unexpected reply.")); }
    });
  });
  req.on("timeout", function () { req.destroy(new Error("SSLCOMMERZ timed out.")); });
  req.on("error", cb);
  req.end(form);
}
function validatePayment(valId, cb) {
  var q = querystring.stringify({ val_id: valId, store_id: sslStoreId(), store_passwd: sslPass(), format: "json" });
  https.get({ host: sslHost(), path: "/validator/api/validationserverAPI.php?" + q, timeout: 15000 }, function (res) {
    readAll(res, function (text) {
      try { cb(null, JSON.parse(text)); } catch (e) { cb(e); }
    });
  }).on("error", cb);
}
function paymentCallback(kind, body, res) {
  var orderId = body.tran_id;
  var order = db.orders.filter(function (o) { return o.id === orderId; })[0];
  var back = function (state) { redirect(res, "/order/" + (order ? order.number : "") + "?payment=" + state); };
  if (!order) return back("missing");
  // Only online-payment orders can be touched by these callbacks (a forged "fail" can't cancel a cash-on-delivery order)
  if (order.paymentMethod !== "sslcommerz") return kind === "ipn" ? sendJson(res, 200, { ok: false }) : back("missing");
  if (kind !== "success" && kind !== "ipn") {
    if (order.paymentStatus !== "paid" && order.status === "pending") run({ method: "POST", path: "/api/internal/payment", internal: true, body: { orderId: order.id, status: kind === "cancel" ? "cancelled" : "failed" } });
    return kind === "ipn" ? sendJson(res, 200, { ok: true }) : back(kind);
  }
  validatePayment(body.val_id, function (err, v) {
    var good = !err && v && (v.status === "VALID" || v.status === "VALIDATED") && v.tran_id === order.id && Math.abs(+v.amount - order.total) < 1 &&
      (!v.currency_type || v.currency_type === "BDT") && (!v.currency || v.currency === "BDT");
    if (good) run({ method: "POST", path: "/api/internal/payment", internal: true, body: { orderId: order.id, status: "paid", ref: v.bank_tran_id || body.val_id } });
    if (kind === "ipn") return sendJson(res, 200, { ok: good });
    back(good ? "paid" : "failed");
  });
}

// ---------------------------------------------------------------------------
// bKash tokenized checkout (Admin › Payments › bKash › API mode)
// ---------------------------------------------------------------------------
var bkTok = { key: "", token: "", until: 0 };
var bkPending = new Map();   // paymentID -> order id, so only our own payments can be cancelled
function bkCfg() { return db.settings.payments.bkash || {}; }
function bkPost(path, headers, body, cb) {
  var b = bkCfg(), data = JSON.stringify(body);
  var req = https.request({ host: b.sandbox ? "tokenized.sandbox.bka.sh" : "tokenized.pay.bka.sh", path: "/v1.2.0-beta/tokenized/checkout/" + path, method: "POST", timeout: 20000,
    headers: Object.assign({ "Content-Type": "application/json", Accept: "application/json", "Content-Length": Buffer.byteLength(data) }, headers) }, function (res) {
    readAll(res, function (text) { try { cb(null, JSON.parse(text)); } catch (e) { cb(new Error("bKash sent an unexpected reply.")); } });
  });
  req.on("timeout", function () { req.destroy(new Error("bKash timed out.")); });
  req.on("error", cb);
  req.end(data);
}
function bkToken(cb) {
  var b = bkCfg(), key = [b.sandbox, b.appKey, b.username].join("|");
  if (bkTok.key === key && bkTok.until > Date.now()) return cb(null, bkTok.token);
  if (!b.appKey || !b.appSecret || !b.username || !b.password) return cb(new Error("bKash isn't set up yet."));
  bkPost("token/grant", { username: b.username, password: b.password }, { app_key: b.appKey, app_secret: b.appSecret }, function (e, j) {
    if (e) return cb(e);
    if (!j.id_token) return cb(new Error(j.statusMessage || j.msg || "bKash didn't accept the API details."));
    bkTok = { key: key, token: j.id_token, until: Date.now() + 50 * 60e3 };   // tokens last an hour
    cb(null, j.id_token);
  });
}
function bkCall(path, body, cb) {
  bkToken(function (e, t) { if (e) return cb(e); bkPost(path, { Authorization: t, "X-APP-Key": bkCfg().appKey }, body, cb); });
}
function bkashStart(order, cb) {
  bkCall("create", { mode: "0011", payerReference: order.customer.phone, callbackURL: PUBLIC_URL + "/api/payments/bkash/callback/" + order.id,
    amount: order.total.toFixed(2), currency: "BDT", intent: "sale", merchantInvoiceNumber: order.number }, function (e, j) {
    if (e) return cb(e);
    if (!j.bkashURL || !j.paymentID) return cb(new Error(j.statusMessage || "bKash didn't start the payment."));
    bkPending.set(j.paymentID, order.id);
    cb(null, j.bkashURL);
  });
}
function bkashCallback(orderId, q, res) {
  var order = db.orders.filter(function (o) { return o.id === orderId; })[0];
  var back = function (state) { redirect(res, "/order/" + (order ? order.number : "") + "?payment=" + state); };
  if (!order || order.paymentMethod !== "bkash") return back("missing");
  if (order.paymentStatus === "paid") return back("paid");
  var pid = String(q.paymentID || "");
  if (q.status !== "success") {
    if (bkPending.get(pid) === order.id && order.status === "pending") run({ method: "POST", path: "/api/internal/payment", internal: true, body: { orderId: order.id, status: q.status === "cancel" ? "cancelled" : "failed", by: "bKash" } });
    bkPending.delete(pid);
    return back(q.status === "cancel" ? "cancel" : "fail");
  }
  var good = function (j) { return j && j.transactionStatus === "Completed" && j.paymentID === pid && j.merchantInvoiceNumber === order.number && Math.abs(+j.amount - order.total) < 1; };
  var done = function (j) {
    var ok = good(j);
    if (ok) { bkPending.delete(pid); run({ method: "POST", path: "/api/internal/payment", internal: true, body: { orderId: order.id, status: "paid", ref: j.trxID, by: "bKash" } }); }
    back(ok ? "paid" : "failed");
  };
  bkCall("execute", { paymentID: pid }, function (e, j) {
    if (!e && good(j)) return done(j);
    // Already executed (a page refresh) or a slow reply: ask bKash for the payment's status instead
    bkCall("payment/status", { paymentID: pid }, function (e2, j2) { done(e2 ? null : j2); });
  });
}

// ---------------------------------------------------------------------------
// HTTP
// ---------------------------------------------------------------------------
var LIMITS = { "/api/acore/webhook": [600, 60e3], "/api/pathao/webhook": [600, 60e3], "/api/steadfast/webhook": [600, 60e3], "/api/auth/login": [10, 60e3], "/api/auth/forgot": [5, 60e3], "/api/auth/reset": [10, 60e3], "/api/orders": [10, 60e3], "/api/contact": [5, 60e3], "/api/franchise": [5, 60e3], "/api/carts/capture": [30, 60e3], "/api/chat": [40, 60e3], "/api/track": [240, 60e3], "/api/live": [600, 60e3], "/api/coupons/validate": [30, 60e3], "/api/subscribe": [10, 60e3],
  "/api/orders/track": [15, 60e3], "/api/chat/start": [10, 60e3], "/api/payments": [60, 60e3], "/api/auth/reset/": [20, 60e3] };
var hits = {};
function limited(ip, p, method) {
  // Reset links are checked with GET, so that one counts too; other GETs are free
  var key = Object.keys(LIMITS).filter(function (k) { return p === k || p.indexOf(k + (k.slice(-1) === "/" ? "" : "/")) === 0; })
    .sort(function (a, b) { return b.length - a.length; })[0];
  if (method === "GET" && key !== "/api/auth/reset/") return false;
  if (!key || (key === "/api/orders" && p !== "/api/orders")) return false;
  var lim = LIMITS[key], id = ip + " " + key, t = Date.now();
  var h = hits[id] = (hits[id] || []).filter(function (x) { return x > t - lim[1]; });
  h.push(t);
  return h.length > lim[0];
}
setInterval(function () { hits = {}; }, 10 * 60e3).unref();

function clientIp(req) {
  var direct = req.socket.remoteAddress || "";
  if (!TRUST_PROXY) return direct;
  if (req.headers["cf-connecting-ip"]) return String(req.headers["cf-connecting-ip"]).trim();
  // The proxy adds the real visitor address at the end; anything before it can be made up by the visitor
  var list = String(req.headers["x-forwarded-for"] || "").split(",").map(function (x) { return x.trim(); }).filter(Boolean);
  return list[list.length - 1] || direct;
}
// Is this request for the real site address over https? (behind cPanel/Cloudflare the proxy tells us the scheme)
function onSite(req) {
  var host = String(req.headers.host || "").toLowerCase();
  if (host !== SITE.host) return false;
  var proto = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim().toLowerCase();
  return !(TRUST_PROXY && proto === "http");
}
// Sign-in calls must come from the admin page on the real site address
var SIGN_IN = /^\/api\/auth\/(login|forgot|reset)(\/|$)/;
function fromAdminPage(req) {
  var from = req.headers.origin || req.headers.referer || "";
  try { from = new URL(from); } catch (e) { return false; }
  return from.origin === SITE.origin && onSite(req);
}
// Sample data switch (Rafat, 2026-12-23): the owner can show the demo's December sample orders, customers and
// courier payout in the live admin, to show people how the store looks with sales. The samples are made in memory
// from assets/js/demo-orders.js and only mixed into what signed-in staff READ (orders, customers, dashboard,
// analytics). They are never saved to db.json, never change stock or prices, and nothing can be done to them,
// so no email, courier, Pixel/GA or Acore call ever sees them. API keys (Acore) always get the real data only.
// Settings › Sample data: Active writes DATA_DIR/sample-data.json, Inactive deletes it. On Rafat's request
// (2026-12-23) the samples look like ordinary orders (RV8001 and up), with no sample label.
var SAMPLE_FILE = path.join(DATA_DIR, "sample-data.json");
var DemoOrders = require(path.join(ROOT, "assets/js/demo-orders.js"));
var Geo = require("./geo.js");
var sampleCache = null;
function sampleState() {
  try { var j = JSON.parse(fs.readFileSync(SAMPLE_FILE, "utf8")); return j && j.on ? j : null; } catch (e) { return null; }
}
// The sample orders, customers and payout live in DATA_DIR/sample-db.json, apart from the real database.
// They are made once; after that the owner can change them like real orders (status, items, notes...) and the
// changes stay there while Sample data is Inactive, so they come back as they were when it is Active again.
var SAMPLE_DB = path.join(DATA_DIR, "sample-db.json");
function sampleMtime() { try { return fs.statSync(SAMPLE_DB).mtimeMs; } catch (e) { return 0; } }
function sampleFinish(set, base) {
  set.ids = {};
  set.orders.forEach(function (o) { set.ids[o.id] = 1; set.ids[o.number] = 1; });
  set.customers.forEach(function (c) { set.ids[c.id] = 1; });
  (set.payouts || []).forEach(function (x) { set.ids[x.id] = 1; });
  set.days = sampleVisits(set.orders, base);
  set.mtime = sampleMtime();
  return set;
}
function sampleSave(set) {
  var out = JSON.stringify({ made: set.made || Date.now(), orders: set.orders, customers: set.customers, payouts: set.payouts || [] });
  fs.writeFileSync(SAMPLE_DB + ".tmp", out);
  fs.renameSync(SAMPLE_DB + ".tmp", SAMPLE_DB);
}
function sampleMake(base) {
  var tmp = { categories: base.categories, products: JSON.parse(JSON.stringify(base.products || [])), settings: base.settings,
    customers: [], orders: [], payouts: [], counters: { order: 1000 } };
  DemoOrders(tmp);
  // Look like ordinary orders (Rafat: no sample marks), numbered RV8001 and up
  var idOf = function (kind, n) { return kind + "_" + crypto.createHash("sha1").update("ravelle-sample-" + kind + n).digest("hex").slice(0, 12); };
  var courier = function (x) { return String(x || "").replace(/Pathao/g, "Steadfast"); };
  var custIds = {};
  tmp.customers.forEach(function (c, i) { var id = idOf("cus", i); custIds[c.id] = id; c.id = id; });
  tmp.orders.forEach(function (o, i) {
    o.id = idOf("ord", i);
    o.number = "RV" + (8000 + i + 1);
    o.customerId = custIds[o.customerId] || o.customerId;
    delete o.demoSample;
    o.history.forEach(function (h) { h.note = courier(h.note); h.by = courier(h.by); });
  });
  (tmp.payouts || []).forEach(function (x) { x.id = idOf("pay", 1); x.courier = courier(x.courier); x.by = "Rafat"; });
  return { made: Date.now(), orders: tmp.orders, customers: tmp.customers, payouts: tmp.payouts || [] };
}
function sampleSet(base) {
  var mt = sampleMtime();
  if (sampleCache && sampleCache.mtime === mt && mt) return sampleCache;
  var set = null;
  if (mt) { try { set = JSON.parse(fs.readFileSync(SAMPLE_DB, "utf8")); } catch (e) { set = null; } }
  if (!set || !Array.isArray(set.orders)) { set = sampleMake(base); if (set.orders.length) sampleSave(set); }
  sampleCache = sampleFinish(set, base);
  return sampleCache;
}
// Visitors to go with the sample orders (Rafat, 2026-12-23): each day about 2.2-3.2% of visitors order, with
// the usual Bangladesh mix (mostly Facebook, phones, Android), the same shape the store's own tracking saves.
function sampleVisits(orders, base) {
  var seed = 9137, r = function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  var share = function (total, mix) {
    var out = {}, left = total, keys = Object.keys(mix);
    keys.forEach(function (k, i) { var n = i === keys.length - 1 ? left : Math.min(left, Math.round(total * mix[k] * (0.85 + r() * 0.3))); if (n > 0) out[k] = n; left -= n; });
    return out;
  };
  var slug = {}, cat = {};
  (base.products || []).forEach(function (p) { slug[p.id] = p.slug; });
  (base.categories || []).forEach(function (c) { cat[c.slug] = 1; });
  var byDay = {};
  orders.forEach(function (o) { var k = new Date(o.createdAt).toISOString().slice(0, 10); (byDay[k] = byDay[k] || []).push(o); });
  var days = {};
  Object.keys(byDay).forEach(function (k) {
    var list = byDay[k], n = list.length, visits = Math.round(n / (0.022 + r() * 0.01)) + Math.floor(r() * 25);
    var d = { visits: visits, newVisitors: Math.round(visits * (0.62 + r() * 0.12)), pageviews: Math.round(visits * (3.1 + r() * 0.9)),
      checkouts: Math.round(n * (1.5 + r() * 0.4)), views: {}, carts: {}, hours: [], funnel: {} };
    d.funnel = { view: Math.round(visits * (0.5 + r() * 0.1)), cart: Math.round(n * (3.4 + r() * 1.2)), checkout: Math.round(n * (1.4 + r() * 0.3)) };
    d.src = share(visits, { Facebook: 0.56, Instagram: 0.17, Direct: 0.13, Google: 0.08, Messenger: 0.03, TikTok: 0.03 });
    d.dev = share(visits, { Mobile: 0.86, Desktop: 0.11, Tablet: 0.03 });
    d.br = share(visits, { "Facebook app": 0.38, Chrome: 0.36, "Instagram app": 0.1, Safari: 0.1, "Samsung Internet": 0.06 });
    d.os = share(visits, { Android: 0.79, iOS: 0.14, Windows: 0.06, macOS: 0.01 });
    // Hours: quiet at night, busy in the evening (Bangladesh time)
    var w = [2, 1, 0.5, 0.3, 0.2, 0.3, 0.6, 1, 1.6, 2.2, 2.8, 3.2, 3.4, 3.4, 3.2, 3.4, 3.8, 4.2, 4.8, 5.4, 6.2, 6.6, 5.6, 3.8], ws = w.reduce(function (a, b) { return a + b; }, 0), hl = visits;
    w.forEach(function (x, i) { var v = i === 23 ? hl : Math.min(hl, Math.round(visits * x / ws * (0.85 + r() * 0.3))); d.hours.push(v); hl -= v; });
    var sold = {};
    list.forEach(function (o) { o.items.forEach(function (it) { sold[it.productId] = (sold[it.productId] || 0) + it.qty; }); });
    var pages = { home: 0 }, lands = {};
    Object.keys(sold).forEach(function (id) {
      d.views[id] = Math.round(sold[id] * (14 + r() * 10)); d.carts[id] = Math.round(sold[id] * (2.2 + r() * 1.2));
      if (slug[id]) pages["product/" + slug[id]] = d.views[id];
    });
    var pv = d.pageviews, used = Object.keys(pages).reduce(function (s, k) { return s + pages[k]; }, 0), rest = Math.max(0, pv - used);
    pages.home = Math.round(rest * 0.42); pages.shop = Math.round(rest * 0.18);
    ["hoodie", "jacket", "sweat-shirt", "trouser"].forEach(function (c, i) { if (cat[c]) pages["category/" + c] = Math.round(rest * [0.14, 0.07, 0.05, 0.06][i]); });
    pages.checkout = d.checkouts; pages.order = n;
    d.pages = pages;
    lands.home = Math.round(visits * 0.46); lands.shop = Math.round(visits * 0.08);
    if (cat.hoodie) lands["category/hoodie"] = Math.round(visits * 0.12);
    Object.keys(sold).sort(function (a, b) { return sold[b] - sold[a]; }).slice(0, 8).forEach(function (id) { if (slug[id]) lands["product/" + slug[id]] = Math.round(visits * 0.34 / 8 * (0.6 + r() * 0.8)); });
    d.lands = lands;
    d.searches = share(Math.round(visits * 0.03), { hoodie: 0.45, jacket: 0.2, trouser: 0.15, "sweat shirt": 0.12, "black hoodie": 0.08 });
    d.noResults = share(Math.round(visits * 0.004), { panjabi: 0.6, "polo shirt": 0.4 });
    // By place: orders from the customers' districts; visitors, bags and checkouts spread the same way
    var GEO_D = {}; Geo.districts.forEach(function (x) { GEO_D[x.district.toLowerCase()] = x; });
    var byPlace = {};
    list.forEach(function (o) {
      var c = String(o.customer.city || "").trim(), x = GEO_D[c.toLowerCase()];
      var key = x ? x.division + "|" + x.district + "|" + (x.district === "Dhaka" ? String(o.customer.area || "") : "") : "Unknown||";
      byPlace[key] = (byPlace[key] || 0) + 1;
    });
    d.geo = {};
    var keys = Object.keys(byPlace), vLeft = visits, cLeft = d.funnel.cart, kLeft = d.funnel.checkout;
    keys.forEach(function (key, i) {
      var f = byPlace[key] / n, last = i === keys.length - 1;
      var v = last ? vLeft : Math.min(vLeft, Math.round(visits * f * (0.8 + r() * 0.4)));
      var ca = last ? cLeft : Math.min(cLeft, Math.max(byPlace[key], Math.round(d.funnel.cart * f * (0.8 + r() * 0.4))));
      var ck = last ? kLeft : Math.min(kLeft, Math.max(byPlace[key], Math.round(d.funnel.checkout * f * (0.8 + r() * 0.4))));
      vLeft -= v; cLeft -= ca; kLeft -= ck;
      d.geo[key] = { visits: Math.max(v, byPlace[key]), carts: Math.max(ca, byPlace[key]), checkouts: Math.max(ck, byPlace[key]), orders: byPlace[key] };
    });
    days[k] = d;
  });
  return days;
}
// Real days plus the sample days, added together where both have numbers
function addUp(x, y) {
  if (y === undefined) return x;
  if (x === undefined) return y;
  if (typeof x === "number") return x + (+y || 0);
  if (Array.isArray(x)) return x.map(function (v, i) { return v + (y[i] || 0); });
  if (x && typeof x === "object") { var o = {}; Object.keys(x).concat(Object.keys(y || {})).forEach(function (q) { o[q] = addUp(x[q], (y || {})[q]); }); return o; }
  return x;
}
function mergeStats(real, add) {
  var out = {}, src = (real || {}).days || {};
  Object.keys(src).forEach(function (k) { out[k] = src[k]; });
  Object.keys(add).forEach(function (k) { out[k] = out[k] ? addUp(out[k], add[k]) : add[k]; });
  return Object.assign({}, real || {}, { days: out });
}
// Changes to sample orders run on a throwaway copy of the store with no email, courier, Pixel/GA, Acore or
// webhooks, so they never reach anyone and never move real stock. Only the sample orders, customers and payout
// that come out are kept (in sample-db.json).
var noop = function () {};
var sampleCore = null;
function sampleEngine() {
  return sampleCore = sampleCore || Core.create({ now: Date.now, random: random, hashPassword: hashPassword, emit: noop, metaEvent: noop, gaEvent: noop,
    catalogSync: noop, acoreSend: noop, sendEmail: noop, orderSources: orderSources, publicUrl: PUBLIC_URL });
}
var SAMPLE_REFUSE = /\/(steadfast|pathao|acore)\b|\/courier/i;
function sampleWrite(req) {
  if (!staffToken(req)) return { status: 401, body: { error: "Sign in first." } };
  var set = sampleSet(db), text = req.path + " " + JSON.stringify(req.body || {});
  if (SAMPLE_REFUSE.test(req.path)) return { status: 400, body: { error: "Sample orders can't be sent to the courier." } };
  // One action can't mix sample and real orders (they are kept in different places)
  var tokens = text.match(/\b(ord|cus|pay)_[0-9a-z]+\b/gi) || [];
  if (tokens.some(function (t) { return !set.ids[t] && (db.orders.some(function (o) { return o.id === t; }) || db.customers.some(function (c) { return c.id === t; }) || (db.payouts || []).some(function (x) { return x.id === t; })); }))
    return { status: 400, body: { error: "Tick only sample orders or only real orders for one action." } };
  var sb = JSON.parse(JSON.stringify(db));
  sb.orders = JSON.parse(JSON.stringify(set.orders));
  sb.customers = JSON.parse(JSON.stringify(set.customers));
  sb.payouts = JSON.parse(JSON.stringify(set.payouts || []));
  var out = sampleEngine().handle(req, sb);
  if (out.status < 400 && out.body && (out.body.steadfast || out.body.pathao)) return { status: 400, body: { error: "Sample orders can't be sent to the courier." } };
  if (out.status < 400) {
    set.orders = sb.orders; set.customers = sb.customers; set.payouts = sb.payouts || [];
    sampleSave(set);
    sampleCache = sampleFinish(set, db);
  }
  return out;
}
// Does this change name a sample order, customer or payout? (they don't exist in the real data)
function touchesSample(text) {
  var ids = sampleSet(db).ids, hits = String(text).match(/\b(ord|cus|pay)_[0-9a-f]{12}\b|\bRV8\d{3}\b/gi) || [];
  return hits.some(function (h) {
    var H = h.toUpperCase();
    return (ids[h] || ids[H]) && !db.orders.some(function (o) { return o.number === H; });
  });
}
var SAMPLE_READS = /^\/api\/(orders|customers)(\/[^/]+)?$|^\/api\/(dashboard|analytics|geo)$/;
function staffToken(req) {
  var a = String((req.headers || {}).authorization || "");
  return !(req.headers || {})["x-api-key"] && /^Bearer\s+\S/i.test(a) && !/^Bearer\s+rk_/i.test(a);
}
function withSample(base) {
  var s = sampleSet(base), v = Object.assign({}, base);
  v.orders = (base.orders || []).concat(s.orders);
  v.customers = (base.customers || []).concat(s.customers);
  v.payouts = (base.payouts || []).concat(s.payouts);
  v.stats = mergeStats(base.stats, s.days);
  return v;
}
function signedInUser(req) {
  var me = core.handle({ method: "GET", path: "/api/auth/me", query: {}, body: {}, headers: req.headers }, db);
  return me.status === 200 && me.body.user ? me.body.user : null;
}
// GET /api/sample-data: any signed-in staff (for the banner). POST { on: true|false }: owner only.
function sampleApi(req, body) {
  if (!staffToken(req)) return { status: 401, body: { error: "Sign in first." } };
  var user = signedInUser(req);
  if (!user) return { status: 401, body: { error: "Sign in first." } };
  var st = sampleState();
  if (req.method === "GET") return { status: 200, body: { on: !!st, since: st ? st.at : 0, by: st ? st.by : "", orders: st ? sampleSet(db).orders.length : 0 } };
  if (req.method !== "POST") return { status: 405, body: { error: "Method not allowed." } };
  if (user.role !== "owner") return { status: 403, body: { error: "Only the store owner can turn sample data on or off." } };
  if (body.reset && !body.on && !st) { try { fs.unlinkSync(SAMPLE_DB); } catch (e) {} sampleCache = null; return { status: 200, body: { on: false, since: 0, by: "", orders: 0 } }; }
  if (body.reset) { try { fs.unlinkSync(SAMPLE_DB); } catch (e) {} sampleCache = null; }
  if (body.on) {
    var n = sampleSet(db).orders.length;
    if (!n) return { status: 400, body: { error: "No sample orders could be made: the store needs published hoodie and trouser products." } };
    fs.writeFileSync(SAMPLE_FILE, JSON.stringify({ on: true, at: Date.now(), by: user.name }));
    return { status: 200, body: { on: true, since: Date.now(), by: user.name, orders: n } };
  }
  // Inactive: hidden, but sample-db.json (with the owner's changes) stays for next time
  try { fs.unlinkSync(SAMPLE_FILE); } catch (e) {}
  sampleCache = null;
  return { status: 200, body: { on: false, since: 0, by: "", orders: 0 } };
}

// Live visitors (Rafat, 2026-12-23): each open store tab pings /api/live every 20 seconds with its page and bag,
// and says goodbye when it closes. The server keeps who is on the site now, where they are (from the IP) and how
// far they got (browsing, bag, checkout, ordered). cPanel can run two copies of the app, so each copy writes its
// list to DATA_DIR/live/<pid>.json every few seconds and Admin › Live visitors reads all of them.
var LIVE_DIR = path.join(DATA_DIR, "live"), LIVE_MS = 75e3;
fs.mkdirSync(LIVE_DIR, { recursive: true });
var liveNow = {}, liveDirty = false, LIVE_FILE = path.join(LIVE_DIR, process.pid + ".json");
function liveTouch(sid, ip, patch) {
  sid = String(sid || "").slice(0, 40);
  if (!sid) return;
  var t = Date.now(), x = liveNow[sid];
  if (!x) {
    if (Object.keys(liveNow).length > 5000) return;
    var g = Geo.lookup(ip);
    x = liveNow[sid] = { sid: sid, first: t, division: g.division, district: g.district, area: g.area, path: "", bag: 0, cart: false, checkout: false, ordered: false };
  }
  x.seen = t;
  Object.keys(patch || {}).forEach(function (k) { if (patch[k] !== undefined) x[k] = patch[k]; });
  liveDirty = true;
}
function liveGone(sid) { var x = liveNow[String(sid || "")]; if (x) { x.seen = Date.now() - LIVE_MS; liveDirty = true; } }
function liveFlush() {
  var t = Date.now();
  Object.keys(liveNow).forEach(function (k) { if (liveNow[k].seen < t - LIVE_MS) delete liveNow[k]; });
  if (!liveDirty) return;
  liveDirty = false;
  try { fs.writeFileSync(LIVE_FILE + ".tmp", JSON.stringify(liveNow)); fs.renameSync(LIVE_FILE + ".tmp", LIVE_FILE); } catch (e) {}
}
setInterval(liveFlush, 3000).unref();
process.on("exit", function () { try { fs.unlinkSync(LIVE_FILE); } catch (e) {} });
function liveAll() {
  liveFlush();
  var t = Date.now(), all = {};
  try {
    fs.readdirSync(LIVE_DIR).forEach(function (f) {
      if (!/^\d+\.json$/.test(f)) return;
      var full = path.join(LIVE_DIR, f), st = fs.statSync(full);
      if (st.mtimeMs < t - 10 * 60e3) { if (f !== process.pid + ".json") try { fs.unlinkSync(full); } catch (e) {} return; }
      var list = {}; try { list = JSON.parse(fs.readFileSync(full, "utf8")); } catch (e) {}
      Object.keys(list).forEach(function (k) { if (!all[k] || all[k].seen < list[k].seen) all[k] = list[k]; });
    });
  } catch (e) {}
  Object.keys(liveNow).forEach(function (k) { if (!all[k] || all[k].seen < liveNow[k].seen) all[k] = liveNow[k]; });
  return Object.keys(all).map(function (k) { return all[k]; }).filter(function (x) { return x.seen >= t - LIVE_MS; });
}
function stageOf(x) { return x.ordered ? "ordered" : x.checkout || x.path === "checkout" ? "checkout" : x.bag > 0 ? "bag" : "browsing"; }
// POST /api/live from the store (JSON or a sendBeacon text body): { sid, path, bag, gone }
function liveApi(req, raw, ip, res) {
  var b = {};
  try { b = JSON.parse(raw || "{}") || {}; } catch (e) {}
  if (b.gone) liveGone(b.sid);
  else {
    var pth = String(b.path || "").slice(0, 80);
    liveTouch(b.sid, ip, { path: pth, bag: Math.max(0, Math.min(99, parseInt(b.bag, 10) || 0)), src: String(b.src || "").slice(0, 40) || undefined, dev: String(b.dev || "").slice(0, 20) || undefined });
    var x = liveNow[String(b.sid || "").slice(0, 40)];
    if (x && x.bag > 0) x.cart = true;
    if (x && pth === "checkout") x.checkout = true;
    if (x && pth === "order") x.ordered = true;
  }
  res.writeHead(204); res.end();
}
// GET /api/live: staff who can see the dashboard
function liveReport(req) {
  var me = core.handle({ method: "GET", path: "/api/auth/me", query: {}, body: {}, headers: req.headers }, db);
  if (me.status !== 200) return me;
  if ((me.body.areas || []).indexOf("dashboard") < 0) return { status: 403, body: { error: "Your role can't open this." } };
  var t = Date.now();
  var list = liveAll().map(function (x) {
    return { division: x.division, district: x.district, area: x.area, page: x.path, stage: stageOf(x), bag: x.bag, src: x.src || "", dev: x.dev || "", since: x.first, seen: x.seen };
  }).sort(function (a, b) { return a.since - b.since; });
  return { status: 200, body: { at: t, visitors: list, source: Geo.source } };
}

function run(req) {
  var out = withLock(function () {
    refreshDb();
    var before = {};
    if (req.method !== "GET") db.orders.forEach(function (x) { before[x.id] = x.updatedAt; });
    var showSample = req.method === "GET" && !req.internal && SAMPLE_READS.test(String(req.path || "")) && staffToken(req) && sampleState();
    var o = core.handle(req, showSample ? withSample(db) : db);
    if (o.changed && o.status < 400) {
      writeDb();
      journal(db.orders.filter(function (x) { return before[x.id] !== x.updatedAt; }));
    }
    return o;
  });
  if (out.changed && out.status < 400) chatChanged(req, out);
  setImmediate(flushOutbox);
  return out;
}

// Live chat without constant polling: when a chat window (or the admin inbox) asks for new messages with
// ?wait=1 and there are none yet, the server holds the request for up to 25 seconds and answers the moment
// a message arrives. Replies show instantly and an idle chat costs one request every 25 seconds, not every few.
var WAIT_MS = 25e3, MAX_WAITERS = 300, waiters = [];
function waitKey(p, query, out) {
  if (!query.wait || out.status !== 200) return "";
  var m = /^\/api\/chat\/([^/]+)$/.exec(p);
  if (m && out.body.messages && !out.body.messages.length) return "chat:" + m[1];
  if (p === "/api/chats" && query.since && out.body.chats && !out.body.chats.length) return "chats";
  return "";
}
function park(key, res, rerun, first) {
  if (waiters.length >= MAX_WAITERS) return sendJson(res, first.status, first.body);
  var w = { key: key, done: false };
  var stop = function () { if (w.done) return false; w.done = true; clearTimeout(w.timer); var i = waiters.indexOf(w); if (i > -1) waiters.splice(i, 1); return true; };
  w.fire = function () { if (!stop()) return; var out = rerun(); sendJson(res, out.status, out.body); };
  w.timer = setTimeout(w.fire, WAIT_MS);
  res.on("close", stop); // the visitor closed the window or left the page
  waiters.push(w);
}
function wake(keys) {
  waiters.filter(function (w) { return keys.indexOf(w.key) > -1; }).forEach(function (w) { setImmediate(w.fire); });
}
function chatChanged(req, out) {
  var m = /^\/api\/chats?\/([^/]+)/.exec(String(req.path || ""));
  if (!m || req.method === "GET") return;
  var id = m[1] === "start" ? out.body && out.body.id : m[1];
  wake(["chats", "chat:" + id]);
}

var server = http.createServer(function (req, res) {
  var u, p;
  // A broken address (like "/%E0%A4%A") used to throw here and stop the whole store
  try { u = new URL(req.url, "http://localhost"); p = decodeURIComponent(u.pathname); }
  catch (e) { return text(res, 400, "Bad request"); }
  // An encoded slash or backslash ("..%2f") would let a path climb out of /assets and read data/db.json or .env
  if (/[\\\0]/.test(p) || p.split("/").indexOf("..") > -1) return text(res, 400, "Bad request");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()");
  if (HTTPS_SITE) res.setHeader("Strict-Transport-Security", "max-age=31536000");
  try {
    if (ADMIN_LOCK && (p === "/admin" || ADMIN_PAGE.test(p)) && !onSite(req)) { res.writeHead(301, { Location: PUBLIC_URL + p.replace(/\/+$/, "") + u.search }); return res.end(); }
    if (p.indexOf("/api/") === 0 || p === "/api") return api(req, res, u, p);
    return serveStatic(req, res, p, u.search);
  } catch (e) {
    console.error(e);
    if (!res.headersSent) text(res, 500, "Something went wrong on the server.");
  }
});
// Last line of defence: log a bug instead of letting one bad request stop the store
process.on("uncaughtException", function (e) { console.error("Unexpected error:", e); });

function api(req, res, u, p) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type, X-API-Key");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }
  var ip = clientIp(req);
  if (limited(ip, p, req.method)) return sendJson(res, 429, { error: "Too many requests. Wait a minute and try again." });
  if (ADMIN_LOCK && SIGN_IN.test(p) && !fromAdminPage(req)) return sendJson(res, 403, { error: "Sign in at " + PUBLIC_URL + "/admin" });
  // Large bodies (photo uploads) only for signed-in staff, so nobody can tie up the server's memory with huge anonymous requests
  var signedIn = /^Bearer\s+\S/i.test(req.headers.authorization || "") || !!req.headers["x-api-key"];
  var max = signedIn && (p === "/api/media" || p === "/api/files" || /^\/api\/(pages|products|categories)/.test(p)) ? 16e6 : /^\/api\/chat\/[^/]+\/messages$/.test(p) ? 5e6 : 1e6;
  readBody(req, max, function (err, raw) {
    if (err) return sendJson(res, 413, { error: "That request is too large." });
    var body = {};
    var type = req.headers["content-type"] || "";
    try {
      if (/json/.test(type) && raw) body = JSON.parse(raw);
      else if (/urlencoded/.test(type)) body = querystring.parse(raw);
    } catch (e) { return sendJson(res, 400, { error: "The request body isn't valid JSON." }); }

    if (p === "/api/acore/webhook" && req.method === "POST") return acoreWebhook(req, raw, body, res);
    if (p === "/api/pathao/webhook" && req.method === "POST") return pathaoWebhook(req, raw, body, res);
    if (p === "/api/steadfast/webhook" && req.method === "POST") return steadfastWebhook(req, raw, body, res);
    var ssl = /^\/api\/payments\/sslcommerz\/(success|fail|cancel|ipn)$/.exec(p);
    if (ssl) return paymentCallback(ssl[1], Object.assign({}, Object.fromEntries(u.searchParams), body), res);
    var bk = /^\/api\/payments\/bkash\/callback\/([\w-]+)$/.exec(p);
    if (bk) return bkashCallback(bk[1], Object.fromEntries(u.searchParams), res);

    if (p === "/api/live" && req.method === "POST") return liveApi(req, raw, ip, res);
    if (p === "/api/live" && req.method === "GET") { var lr; try { lr = liveReport(req); } catch (e) { console.error(e); lr = { status: 500, body: { error: "Something went wrong on the server." } }; } return sendJson(res, lr.status, lr.body); }
    var geoOf = (p === "/api/track" || p === "/api/orders") && req.method === "POST" ? Geo.lookup(ip) : null;
    if (p === "/api/track" && req.method === "POST" && body && body.sid) {
      var tt = String(body.type || "");
      liveTouch(body.sid, ip, tt === "cart" ? { cart: true } : tt === "checkout" || tt === "payment" ? { checkout: true } : {});
    }
    if (p === "/api/sample-data") {
      var so;
      try { so = withLock(function () { refreshDb(); return sampleApi(req, body); }); } catch (e) { console.error(e); return sendJson(res, 500, { error: "Something went wrong on the server." }); }
      return sendJson(res, so.status, so.body);
    }
    if (req.method !== "GET" && sampleState() && touchesSample(p + " " + JSON.stringify(body || {}))) {
      var sw;
      try { sw = withLock(function () { refreshDb(); return sampleWrite({ method: req.method, path: p, query: Object.fromEntries(u.searchParams), body: body, headers: req.headers, ip: ip }); }); }
      catch (e) { console.error(e); return sendJson(res, 500, { error: "Something went wrong on the server." }); }
      return sendJson(res, sw.status, sw.body);
    }
    var query = Object.fromEntries(u.searchParams);
    var out, call = function () { return run({ method: req.method, path: p, query: query, body: body, headers: req.headers, ip: ip, geo: geoOf }); };
    try {
      out = call();
    } catch (e) {
      console.error(e);
      return sendJson(res, 500, { error: "Something went wrong on the server." });
    }
    if (p === "/api/orders" && req.method === "POST" && out.status === 201 && body.meta && body.meta.sid) liveTouch(body.meta.sid, ip, { ordered: true, checkout: true, cart: true });
    // Pathao: the core checked the request; the server now talks to Pathao and answers when it hears back
    if (out.status < 400 && out.body && out.body.pathao && out.body.pathao.op) return pathaoJob(out.body.pathao, req, res);
    if (out.status < 400 && out.body && out.body.steadfast && out.body.steadfast.op) return steadfastJob(out.body.steadfast, req, res);
    var hold = req.method === "GET" && waitKey(p, query, out);
    if (hold) return park(hold, res, function () { try { return call(); } catch (e) { console.error(e); return { status: 500, body: { error: "Something went wrong on the server." } }; } }, out);
    // Online payment: hand the customer to SSLCOMMERZ, or to bKash when its API is set up
    var bkApi = body.paymentMethod === "bkash" && bkCfg().mode === "api";
    if (p === "/api/orders" && req.method === "POST" && out.status === 201 && (body.paymentMethod === "sslcommerz" || bkApi)) {
      var order = db.orders.filter(function (o) { return o.number === out.body.order.number; })[0];
      return (bkApi ? bkashStart : startPayment)(order, function (e, url) {
        out.body.payment = e ? { error: e.message } : { url: url };
        sendJson(res, out.status, out.body);
      });
    }
    sendJson(res, out.status, out.body);
  });
}

var TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json",
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif", ".avif": "image/avif", ".svg": "image/svg+xml", ".pdf": "application/pdf",
  ".ico": "image/x-icon", ".txt": "text/plain; charset=utf-8", ".woff2": "font/woff2", ".md": "text/plain; charset=utf-8" };
// Cache busting: every CSS/JS link in the pages gets ?v=<fingerprint of the asset files>-<admin "Clear cache" version>,
// so after an update (or a click on Clear cache) browsers fetch the new files instead of an old saved copy.
var assetFp = { at: 0, v: "" };
function assetVersion() {
  if (Date.now() - assetFp.at > 5000) {
    var hash = crypto.createHash("sha1");
    ["assets/js", "assets/css", "assets/admin"].forEach(function (dir) {
      var d = path.join(ROOT, dir);
      (fs.existsSync(d) ? fs.readdirSync(d) : []).sort().forEach(function (n) {
        if (!/\.(js|css)$/.test(n)) return;
        var st = fs.statSync(path.join(d, n)); hash.update(dir + "/" + n + ":" + st.size + ":" + st.mtimeMs + ";");
      });
    });
    assetFp = { at: Date.now(), v: hash.digest("hex").slice(0, 10) };
  }
  return assetFp.v + (db.settings.cacheVersion ? "-" + db.settings.cacheVersion : "");
}
function versioned(html) {
  var v = assetVersion();
  return html.replace(/(assets\/[\w\/.-]+\.(?:js|css))\?v=[\w-]+/g, "$1?v=" + v)
    .replace("</head>", '<meta name="rv-v" content="' + v + '">\n</head>');
}
// The admin panel runs only its own files: an injected <script> can't run there or send the sign-in token anywhere
var ADMIN_CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; " +
  "img-src 'self' data: blob: https:; media-src 'self' data: blob: https:; connect-src 'self' data: blob: https:; frame-src 'self' https://www.google.com https://maps.google.com; " +
  "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'";
// Admin pages have clean addresses (/admin/orders/RV1001); they all load the same admin app
var ADMIN_PAGE = /^\/admin\/[a-z][\w.\/-]*$/;
function serveAdmin(req, res) {
  fs.readFile(path.join(ROOT, "admin.html"), "utf8", function (err, html) {
    if (err) return text(res, 500, "Could not read the page.");
    send(req, res, 200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Frame-Options": "DENY", "Content-Security-Policy": ADMIN_CSP }, versioned(html).replace("<head>", '<head>\n<base href="/">'));
  });
}
// Sends a reply, gzip-compressed when the browser accepts it (text files shrink by about 70%)
var COMPRESS = /^(text\/|application\/(json|javascript|xml|rss\+xml)|image\/svg)/;
function send(req, res, status, headers, body) {
  var buf = Buffer.isBuffer(body) ? body : Buffer.from(String(body == null ? "" : body), "utf8");
  if (buf.length > 1024 && COMPRESS.test(headers["Content-Type"] || "") && /\bgzip\b/.test(req.headers["accept-encoding"] || "")) {
    buf = zlib.gzipSync(buf, { level: 6 });
    headers["Content-Encoding"] = "gzip";
  }
  headers.Vary = "Accept-Encoding";
  headers["Content-Length"] = buf.length;
  res.writeHead(status, headers);
  res.end(req.method === "HEAD" ? undefined : buf);
}
// The public address used in links search engines see: PUBLIC_URL, or the address the visitor used
function siteBase(req) {
  if (process.env.PUBLIC_URL) return PUBLIC_URL;
  var host = String(req.headers.host || "localhost:" + PORT).replace(/[^\w.:-]/g, "");
  var proto = TRUST_PROXY && /^https$/i.test(String(req.headers["x-forwarded-proto"] || "")) ? "https" : "http";
  return proto + "://" + host;
}
// The store page, with this page's title, description, link-preview tags and structured data (server/seo.js),
// and the tracking code from Admin > Header & footer placed in <head> and before </body>
function serveIndex(req, res, p, search) {
  try { refreshDb(); } catch (e) {}
  var page = Seo.resolve(db, siteBase(req), p || "/");
  if (page.redirect) { res.writeHead(301, { Location: page.redirect + (search || "") }); return res.end(); }
  fs.readFile(path.join(ROOT, "index.html"), "utf8", function (err, html) {
    if (err) return text(res, 500, "Could not read the page.");
    var head = Core.headCode(db.settings), end = Core.siteCode(db.settings).bodyEnd;
    // The storefront data goes into the page itself, so the browser can draw the store without a second
    // trip to /api/store (and the server mark lets it skip the /api/health check)
    var boot = "";
    try {
      var sd = core.handle({ method: "GET", path: "/api/store", query: {}, headers: {} }, db);
      if (sd.status === 200) boot = '<script type="application/json" id="rvStore">' + JSON.stringify(sd.body).replace(/</g, "\\u003c") + "</script>\n";
    } catch (e) {}
    html = Seo.announce(Seo.render(Seo.heroFirst(versioned(html), db), page), db.settings).replace("</head>", '<meta name="rv-code" content="server">\n' + head + "\n</head>")
      .replace(/(<script src="assets\/js\/client\.js)/, function (m) { return boot + m; })
      .replace(/<\/body>(?![\s\S]*<\/body>)/, end + "\n</body>");
    send(req, res, page.status, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache", "X-Frame-Options": "SAMEORIGIN" }, html);
  });
}
// Static text files, compressed once and kept in memory until the file changes
var gzCache = {};
function sendFile(req, res, file, st, headers) {
  var ext = path.extname(file).toLowerCase();
  if (!COMPRESS.test(headers["Content-Type"]) || st.size < 1024 || st.size > 5e6 || !/\bgzip\b/.test(req.headers["accept-encoding"] || "")) {
    res.writeHead(200, Object.assign(headers, ext === ".webp" || COMPRESS.test(headers["Content-Type"]) ? { Vary: "Accept-Encoding" } : {}));
    if (req.method === "HEAD") return res.end();
    return fs.createReadStream(file).pipe(res);
  }
  var key = file + "|" + st.mtimeMs, hit = gzCache[file];
  var done = function (gz) {
    delete headers["Content-Length"];
    headers["Content-Encoding"] = "gzip"; headers["Content-Length"] = gz.length; headers.Vary = "Accept-Encoding";
    res.writeHead(200, headers);
    res.end(req.method === "HEAD" ? undefined : gz);
  };
  if (hit && hit.key === key) return done(hit.gz);
  fs.readFile(file, function (err, raw) {
    if (err) { res.writeHead(500); return res.end(); }
    zlib.gzip(raw, { level: 9 }, function (e2, gz) {
      if (e2) { res.writeHead(200, headers); return res.end(raw); }
      gzCache[file] = { key: key, gz: gz };
      done(gz);
    });
  });
}
function serveStatic(req, res, p, search) {
  if (req.method !== "GET" && req.method !== "HEAD") { res.writeHead(405); return res.end(); }
  var file;
  if (p === "/index.html") { res.writeHead(301, { Location: "/" }); return res.end(); }
  else if (p === "/admin/") { res.writeHead(301, { Location: "/admin" }); return res.end(); }
  else if (p === "/admin" || ADMIN_PAGE.test(p)) return serveAdmin(req, res);
  else if (p === "/robots.txt") return send(req, res, 200, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" }, Seo.robots(siteBase(req)));
  else if (p === "/sitemap.xml") return send(req, res, 200, { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600" }, Seo.sitemap(db, siteBase(req)));
  // Product feeds for Meta Commerce Manager and Google Merchant Center (they fetch these on a schedule)
  else if (p === "/feeds/google.xml") return send(req, res, 200, { "Content-Type": "application/rss+xml; charset=utf-8", "Cache-Control": "public, max-age=900" }, Seo.googleFeed(db, siteBase(req)));
  else if (p === "/feeds/meta.csv") return send(req, res, 200, { "Content-Type": "text/csv; charset=utf-8", "Cache-Control": "public, max-age=900" }, Seo.metaFeed(db, siteBase(req)));
  else if (p.indexOf("/assets/") === 0) file = path.join(ROOT, p);
  else if (p.indexOf("/uploads/") === 0) file = path.join(UPLOADS, p.slice(9));
  else if (p === "/docs/API.md") file = path.join(ROOT, "docs/API.md");
  // Everything else is a store page: /product/<slug>, /product-category/<slug>, /shop, /about...
  // (unknown addresses get the store's "not found" page with a 404 status)
  else if (!/\.[a-z0-9]{2,5}$/i.test(p)) return serveIndex(req, res, p, search);
  else return text(res, 404, "Not found");
  var base = p.indexOf("/uploads/") === 0 ? UPLOADS : ROOT;
  // Files must stay inside /assets (or the uploads folder): never the database, backups, .env or the server code
  var inside = p === "/docs/API.md" ? path.join(ROOT, "docs") : base === UPLOADS ? UPLOADS : ASSETS;
  if (path.resolve(file).indexOf(inside + path.sep) !== 0) return text(res, 403, "Forbidden");
  fs.stat(file, function (err, st) {
    // A small copy of a site photo ("-s" / "-m") that doesn't exist yet: send the full photo instead
    if ((err || !st.isFile()) && (base === ROOT ? /-[sm]\.webp$/i : /-s\.webp$/i).test(file)) {
      var full = file.replace(/-[sm]\.webp$/i, ".webp");
      return fs.stat(full, function (e2, st2) {
        if (e2 || !st2.isFile()) return text(res, 404, "Not found");
        sendFile(req, res, full, st2, { "Content-Type": "image/webp", "Content-Length": st2.size, "Last-Modified": st2.mtime.toUTCString(), "Cache-Control": "public, max-age=3600" });
      });
    }
    // Site images are WebP now; older saved data may still point at the .jpg/.png name
    if ((err || !st.isFile()) && base === ROOT && /\.(jpe?g|png)$/i.test(file)) {
      return fs.stat(file.replace(/\.(jpe?g|png)$/i, ".webp"), function (e2, st2) {
        if (e2 || !st2.isFile()) return text(res, 404, "Not found");
        res.writeHead(301, { Location: p.replace(/\.(jpe?g|png)$/i, ".webp") }); res.end();
      });
    }
    if (err || !st.isFile()) return text(res, 404, "Not found");
    var ext = path.extname(file).toLowerCase();
    var headers = { "Content-Type": TYPES[ext] || "application/octet-stream", "Content-Length": st.size, "Last-Modified": st.mtime.toUTCString() };
    // Uploads never change name; CSS/JS with ?v= are cached for a year (a new version = a new URL); anything else is re-checked each time
    var versionedAsset = /[?&]v=/.test(req.url) && /\.(js|css)$/.test(ext);
    // Fonts never change; site photos change only with an update: kept 30 days, then refreshed in the background
    // (to change a photo in /assets, save the new one under a new file name so browsers fetch it)
    var media = /\.(webp|jpe?g|png|gif|avif|svg|ico)$/.test(ext);
    headers["Cache-Control"] = ext === ".html" ? "no-cache" : p.indexOf("/uploads/") === 0 || versionedAsset || ext === ".woff2" ? "public, max-age=31536000, immutable" :
      media ? "public, max-age=2592000, stale-while-revalidate=604800" : "no-cache";
    if (ext === ".html") headers["X-Frame-Options"] = "SAMEORIGIN";
    if (base === UPLOADS) { headers["Content-Security-Policy"] = "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox"; if (ext === ".pdf") headers["Content-Disposition"] = "inline"; }
    if (req.headers["if-modified-since"] === headers["Last-Modified"]) { res.writeHead(304); return res.end(); }
    sendFile(req, res, file, st, headers);
  });
}

function readBody(req, max, cb) {
  var chunks = [], size = 0, done = false;
  req.on("data", function (c) {
    size += c.length;
    if (size > max && !done) { done = true; cb(new Error("too large")); req.destroy(); return; }
    chunks.push(c);
  });
  req.on("end", function () { if (!done) { done = true; cb(null, Buffer.concat(chunks).toString("utf8")); } });
  req.on("error", function (e) { if (!done) { done = true; cb(e); } });
}
function readAll(res, cb) { var b = []; res.on("data", function (c) { b.push(c); }); res.on("end", function () { cb(Buffer.concat(b).toString("utf8")); }); }
function sendJson(res, status, obj) {
  var body = JSON.stringify(obj);
  if (res.req) return send(res.req, res, status, { "Content-Type": "application/json; charset=utf-8" }, body);
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Content-Length": Buffer.byteLength(body) });
  res.end(body);
}
function text(res, status, s) { res.writeHead(status, { "Content-Type": "text/plain; charset=utf-8" }); res.end(s); }
function redirect(res, to) { res.writeHead(303, { Location: to }); res.end(); }
function loadEnv(file) {
  if (!fs.existsSync(file)) return;
  fs.readFileSync(file, "utf8").split(/\r?\n/).forEach(function (line) {
    var m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  });
}

server.listen(PORT, function () {
  console.log("Ravelle is running at " + PUBLIC_URL + "  (admin: " + PUBLIC_URL + "/admin)");
  var ssl = db.settings.payments.sslcommerz || {};
  if (ssl.enabled && ssl.sandbox && HTTPS_SITE) console.warn("\n  WARNING: SSLCOMMERZ is in sandbox (test) mode. Test cards will mark real orders as paid.\n  Turn sandbox off in Admin > Payments before taking real orders.\n");
  if (ADMIN_LOCK) console.log("  Admin sign-in only works at " + PUBLIC_URL + "/admin");
  if (!TRUST_PROXY && HTTPS_SITE) console.log("  Tip: behind nginx, Caddy, cPanel or Cloudflare, set TRUST_PROXY=1 so rate limits see each visitor's real address.");
});
