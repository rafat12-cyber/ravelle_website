// Checks Admin › Live visitors: pings, place from IP, stages (browsing, bag, checkout, ordered), leaving,
// daily numbers by division/district/area, staff-only report. Run with: npm run test:live
"use strict";
var http = require("http");
var fs = require("fs");
var os = require("os");
var path = require("path");
var spawn = require("child_process").spawn;
var assert = require("assert");

var dir = fs.mkdtempSync(path.join(os.tmpdir(), "ravelle-live-"));
var PORT = 4600 + Math.floor(Math.random() * 90);
var child = spawn(process.execPath, [path.join(__dirname, "server.js")], {
  env: Object.assign({}, process.env, { PORT: PORT, DATA_DIR: dir, ADMIN_EMAIL: "owner@test.com", ADMIN_PASSWORD: "test-password-1", PUBLIC_URL: "https://shop.example", ADMIN_LOCK: "0", TRUST_PROXY: "1" }),
  stdio: ["ignore", "pipe", "inherit"]
});
function call(method, p, body, token, headers, raw) {
  return new Promise(function (resolve, reject) {
    var data = raw != null ? raw : body ? JSON.stringify(body) : "";
    var req = http.request({ host: "127.0.0.1", port: PORT, path: p, method: method,
      headers: Object.assign({ "Content-Type": raw != null ? "text/plain" : "application/json", "Content-Length": Buffer.byteLength(data) }, token ? { Authorization: "Bearer " + token } : {}, headers || {}) }, function (res) {
      var b = [];
      res.on("data", function (c) { b.push(c); });
      res.on("end", function () { var t = Buffer.concat(b).toString(), j; try { j = JSON.parse(t); } catch (e) { j = t; } resolve({ status: res.statusCode, body: j }); });
    });
    req.on("error", reject);
    req.end(data);
  });
}
var wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
var from = function (ip) { return { "X-Forwarded-For": ip }; };
var DHAKA = "103.4.145.1", CUMILLA = "58.145.184.1", ABROAD = "8.8.8.8";

async function main() {
  for (var i = 0; i < 50; i++) { try { await call("GET", "/api/health"); break; } catch (e) { await wait(100); } }
  var token = (await call("POST", "/api/auth/login", { email: "owner@test.com", password: "test-password-1" })).body.token;
  assert.strictEqual((await call("GET", "/api/live")).status, 401, "report needs sign-in");

  // three visitors: Dhaka browsing, Cumilla with a bag then checkout then order, one abroad
  await call("POST", "/api/track", { type: "visit", sid: "s-dhaka", path: "home", src: "Facebook", dev: "Mobile" }, null, from(DHAKA));
  await call("POST", "/api/live", { sid: "s-dhaka", path: "home", bag: 0, src: "Facebook", dev: "Mobile" }, null, from(DHAKA));
  await call("POST", "/api/track", { type: "visit", sid: "s-cum", path: "home" }, null, from(CUMILLA));
  await call("POST", "/api/live", { sid: "s-cum", path: "category/hoodie", bag: 0 }, null, from(CUMILLA));
  await call("POST", "/api/track", { type: "visit", sid: "s-abroad", path: "home" }, null, from(ABROAD));
  await call("POST", "/api/live", { sid: "s-abroad", path: "home" }, null, from(ABROAD));

  var r = (await call("GET", "/api/live", null, token)).body;
  assert.strictEqual(r.visitors.length, 3);
  var cum = r.visitors.filter(function (x) { return x.district === "Cumilla"; })[0];
  assert.ok(cum && cum.division === "Chattogram" && cum.stage === "browsing", JSON.stringify(r.visitors));
  assert.ok(r.visitors.some(function (x) { return x.division === "Outside Bangladesh"; }));

  var store = (await call("GET", "/api/store")).body;
  var p = store.products.filter(function (x) { return x.variants.some(function (v) { return v.stock > 0; }); })[0];
  var v = p.variants.filter(function (x) { return x.stock > 0; })[0];
  await call("POST", "/api/track", { type: "cart", sid: "s-cum", productId: p.id }, null, from(CUMILLA));
  await call("POST", "/api/live", { sid: "s-cum", path: "product/" + p.slug, bag: 1 }, null, from(CUMILLA));
  r = (await call("GET", "/api/live", null, token)).body;
  assert.strictEqual(r.visitors.filter(function (x) { return x.sid === undefined && x.district === "Cumilla"; })[0].stage, "bag");
  await call("POST", "/api/track", { type: "checkout", sid: "s-cum" }, null, from(CUMILLA));
  await call("POST", "/api/live", { sid: "s-cum", path: "checkout", bag: 1 }, null, from(CUMILLA));
  r = (await call("GET", "/api/live", null, token)).body;
  assert.strictEqual(r.visitors.filter(function (x) { return x.district === "Cumilla"; })[0].stage, "checkout");
  var o = await call("POST", "/api/orders", { customer: { name: "Rahim Uddin", phone: "01712345678", address: "House 5, Kandirpar", city: "Cumilla" }, items: [{ productId: p.id, variantId: v.id, qty: 1 }], zone: "outside-dhaka", paymentMethod: "cod", agree: true, meta: { sid: "s-cum" } }, null, from(CUMILLA));
  assert.strictEqual(o.status, 201, JSON.stringify(o.body));
  r = (await call("GET", "/api/live", null, token)).body;
  assert.strictEqual(r.visitors.filter(function (x) { return x.district === "Cumilla"; })[0].stage, "ordered");

  // Dhaka visitor adds to bag and leaves (closes the tab)
  await call("POST", "/api/track", { type: "cart", sid: "s-dhaka", productId: p.id }, null, from(DHAKA));
  await call("POST", "/api/live", null, null, from(DHAKA), JSON.stringify({ sid: "s-dhaka", gone: 1 }));
  r = (await call("GET", "/api/live", null, token)).body;
  assert.strictEqual(r.visitors.length, 2, "the visitor who closed the tab is gone");
  assert.ok(fs.readdirSync(path.join(dir, "live")).some(function (f) { return /^\d+\.json$/.test(f); }), "live list on disk for other app copies");

  // today's numbers by place
  var g = (await call("GET", "/api/geo?days=1", null, token)).body.places;
  var gc = g.filter(function (x) { return x.district === "Cumilla"; }).reduce(function (a, x) { a.visits += x.visits; a.carts += x.carts; a.checkouts += x.checkouts; a.orders += x.orders; return a; }, { visits: 0, carts: 0, checkouts: 0, orders: 0 });
  assert.deepStrictEqual(gc, { visits: 1, carts: 1, checkouts: 1, orders: 1 });
  var gd = g.filter(function (x) { return x.district === "Dhaka"; }).reduce(function (a, x) { a.visits += x.visits; a.carts += x.carts; a.orders += x.orders; return a; }, { visits: 0, carts: 0, orders: 0 });
  assert.deepStrictEqual(gd, { visits: 1, carts: 1, orders: 0 }, "Dhaka: added to bag, dropped");
  // staff without the dashboard can't see it
  await call("POST", "/api/users", { name: "Packer", email: "pack@test.com", role: "custom", areas: ["orders"], password: "pack-password-1" }, token);
  var pk = (await call("POST", "/api/auth/login", { email: "pack@test.com", password: "pack-password-1" })).body.token;
  assert.strictEqual((await call("GET", "/api/live", null, pk)).status, 403);
  console.log("live visitors: all checks passed");
}
main().then(function () { child.kill(); process.exit(0); }, function (e) { console.error(e); child.kill(); process.exit(1); });
