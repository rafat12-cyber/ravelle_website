// Checks the live "sample data" switch: owner only, demo orders only in staff reads, never saved,
// stock untouched, API keys see real data only, sample orders can be changed (kept while off), off hides them.
// Run with: npm run test:sample
"use strict";
var http = require("http");
var fs = require("fs");
var os = require("os");
var path = require("path");
var spawn = require("child_process").spawn;
var assert = require("assert");

var dir = fs.mkdtempSync(path.join(os.tmpdir(), "ravelle-sample-"));
var PORT = 4500 + Math.floor(Math.random() * 90);
var child = spawn(process.execPath, [path.join(__dirname, "server.js")], {
  env: Object.assign({}, process.env, { PORT: PORT, DATA_DIR: dir, ADMIN_EMAIL: "owner@test.com", ADMIN_PASSWORD: "test-password-1", PUBLIC_URL: "https://shop.example", ADMIN_LOCK: "0" }),
  stdio: ["ignore", "pipe", "inherit"]
});
function call(method, p, body, token, headers) {
  return new Promise(function (resolve, reject) {
    var data = body ? JSON.stringify(body) : "";
    var req = http.request({ host: "127.0.0.1", port: PORT, path: p, method: method,
      headers: Object.assign({ "Content-Type": "application/json", "Content-Length": Buffer.byteLength(data) }, token ? { Authorization: "Bearer " + token } : {}, headers || {}) }, function (res) {
      var b = [];
      res.on("data", function (c) { b.push(c); });
      res.on("end", function () { var t = Buffer.concat(b).toString(), j; try { j = JSON.parse(t); } catch (e) { j = t; } resolve({ status: res.statusCode, body: j }); });
    });
    req.on("error", reject);
    req.end(data);
  });
}
var wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

async function main() {
  for (var i = 0; i < 50; i++) { try { await call("GET", "/api/health"); break; } catch (e) { await wait(100); } }
  var token = (await call("POST", "/api/auth/login", { email: "owner@test.com", password: "test-password-1" })).body.token;
  // a real order first
  var store = (await call("GET", "/api/store")).body;
  var p = store.products.filter(function (x) { return x.variants.some(function (v) { return v.stock > 0; }); })[0];
  var v = p.variants.filter(function (x) { return x.stock > 0; })[0];
  var real = await call("POST", "/api/orders", { items: [{ productId: p.id, variantId: v.id, qty: 1 }], customer: { name: "Real Buyer", phone: "01711000111", address: "House 1, Road 2", city: "Dhaka" }, zone: "inside-dhaka", paymentMethod: "cod", agree: true });
  assert.strictEqual(real.status, 201, JSON.stringify(real.body));
  var stockBefore = JSON.stringify((await call("GET", "/api/products?limit=1000", null, token)).body.products.map(function (x) { return [x.id, x.price, x.variants.map(function (y) { return y.stock; })]; }));
  var dbBefore = fs.readFileSync(path.join(dir, "db.json"), "utf8");

  assert.strictEqual((await call("GET", "/api/sample-data", null, token)).body.on, false);
  assert.strictEqual((await call("GET", "/api/orders", null, token)).body.total, 1);
  assert.strictEqual((await call("POST", "/api/sample-data", { on: true })).status, 401);

  // a staff member (not owner) can't switch it
  var staff = await call("POST", "/api/users", { name: "Staff", email: "staff@test.com", password: "staff-password-1", role: "manager" }, token);
  assert.ok(staff.status < 300, JSON.stringify(staff.body));
  var sToken = (await call("POST", "/api/auth/login", { email: "staff@test.com", password: "staff-password-1" })).body.token;
  assert.strictEqual((await call("POST", "/api/sample-data", { on: true }, sToken)).status, 403);

  var on = await call("POST", "/api/sample-data", { on: true }, token);
  assert.strictEqual(on.status, 200, JSON.stringify(on.body));
  assert.ok(on.body.orders > 300, "about 344 sample orders, got " + on.body.orders);
  var list = (await call("GET", "/api/orders", null, token)).body;
  assert.strictEqual(list.total, on.body.orders + 1);
  var demo = list.orders.filter(function (o) { return /^RV8\d{3}$/.test(o.number); });
  assert.strictEqual(demo.length, on.body.orders);
  assert.ok(list.orders.some(function (o) { return o.customer && o.customer.name === "Real Buyer" || o.customerName === "Real Buyer"; }) || list.orders.filter(function (o) { return !/^RV8\d{3}$/.test(o.number); }).length === 1);
  assert.ok(!demo.some(function (o) { return JSON.stringify(o).indexOf("Pathao") > -1; }), "sample orders name Steadfast");
  var one = await call("GET", "/api/orders/" + demo[0].id, null, token);
  assert.strictEqual(one.status, 200);
  assert.ok(!/sample|demo/i.test(JSON.stringify(one.body.order)), "no sample marks on the order");
  assert.strictEqual((await call("GET", "/api/orders/" + demo[0].number, null, token)).status, 200);
  // staff see it too (banner + data)
  assert.strictEqual((await call("GET", "/api/sample-data", null, sToken)).body.on, true);
  var dash = (await call("GET", "/api/dashboard?days=30", null, token)).body;
  assert.ok(dash.totals.orders > 300, "dashboard counts sample orders");
  var an = await call("GET", "/api/analytics?days=30", null, token);
  assert.strictEqual(an.status, 200);
  var conv = an.body.traffic.visits ? an.body.totals.orders / an.body.traffic.visits : 0;
  assert.ok(conv > 0.015 && conv < 0.04, "visitors match the orders (conversion " + conv + ")");
  assert.ok(an.body.sources.length > 3 && an.body.devices.length > 1 && an.body.pages.length > 5, "sources, devices and pages filled");
  assert.ok(dash.totals.visits > 5000, "dashboard visitors");
  var geo = (await call("GET", "/api/geo?days=30", null, token)).body.places;
  assert.ok(geo.length > 10 && geo.some(function (x) { return x.district === "Chattogram"; }), "visitors by district");
  assert.strictEqual(geo.reduce(function (a, x) { return a + x.orders; }, 0), on.body.orders + 1, "sample orders plus the real one, by place: " + geo.reduce(function (a, x) { return a + x.orders; }, 0) + " vs " + on.body.orders);
  assert.ok((await call("GET", "/api/customers", null, token)).body.total > 300);

  // API keys (Acore) get the real orders only
  var key = await call("POST", "/api/keys", { name: "acore", scope: "read" }, token);
  assert.ok(key.status < 300, JSON.stringify(key.body));
  var apiList = (await call("GET", "/api/orders", null, null, { "X-API-Key": key.body.key || key.body.token })).body;
  assert.strictEqual(apiList.total, 1, "API key sees real orders only");

  // sample orders can be changed like real ones, but never sent to the courier
  var target = demo.filter(function (o) { return o.status === "pending"; })[0];
  var ch = await call("PATCH", "/api/orders/" + target.id, { status: "confirmed" }, token);
  assert.strictEqual(ch.status, 200, JSON.stringify(ch.body));
  assert.strictEqual((await call("GET", "/api/orders/" + target.id, null, token)).body.order.status, "confirmed");
  var pendBefore = (await call("GET", "/api/orders?status=pending", null, token)).body.total;
  var sf = await call("POST", "/api/orders/" + target.id + "/steadfast", {}, token);
  assert.strictEqual(sf.status, 400); assert.ok(/courier/i.test(sf.body.error));
  var cancelMe = demo.filter(function (o) { return o.status === "pending" && o.id !== target.id; })[0];
  assert.strictEqual((await call("PATCH", "/api/orders/" + cancelMe.id, { status: "cancelled" }, token)).status, 200);
  assert.strictEqual((await call("GET", "/api/orders?status=pending", null, token)).body.total, pendBefore - 1, "counts follow the change");
  // every status by hand on a sample order: processing → shipped → delivered → returned
  var walk = demo.filter(function (o) { return o.id !== target.id && o.id !== cancelMe.id && o.status !== "partial_return"; })[0];
  for (const st of ["processing", "shipped", "delivered", "returned", "shipped"]) {
    var w = await call("PATCH", "/api/orders/" + walk.id, { status: st }, token);
    assert.strictEqual(w.status, 200, st + " " + JSON.stringify(w.body)); assert.strictEqual(w.body.order.status, st);
  }
  assert.ok(fs.existsSync(path.join(dir, "sample-db.json")), "changes kept apart from the real database");

  // a real order still works while sample data is active
  var realId = list.orders.filter(function (o) { return !/^RV8\d{3}$/.test(o.number); })[0].id;
  assert.strictEqual((await call("PATCH", "/api/orders/" + realId, { status: "confirmed" }, token)).status, 200);
  // nothing saved, stock and prices untouched
  await wait(300);
  var dbNow = JSON.parse(fs.readFileSync(path.join(dir, "db.json"), "utf8"));
  assert.strictEqual(dbNow.orders.length, 1);
  assert.ok(!dbNow.orders.some(function (o) { return /demo/i.test(o.id); }));
  assert.ok(!(dbNow.customers || []).some(function (c) { return /demo/i.test(c.id); }));
  assert.ok(!(dbNow.payouts || []).length);
  assert.ok(!dbNow.orders.some(function (o) { return /^RV8\d{3}$/.test(o.number); }));
  assert.ok(!Object.keys((dbNow.stats || {}).days || {}).some(function (k) { return k >= "2026-12-07" && k <= "2026-12-20"; }), "sample visitors never saved");
  var stockNow = JSON.stringify((await call("GET", "/api/products?limit=1000", null, token)).body.products.map(function (x) { return [x.id, x.price, x.variants.map(function (y) { return y.stock; })]; }));
  assert.strictEqual(stockNow, stockBefore, "stock and prices untouched");
  // storefront has no sample data
  assert.strictEqual(JSON.stringify((await call("GET", "/api/store")).body).indexOf("RV8001"), -1);

  // off: gone
  assert.strictEqual((await call("POST", "/api/sample-data", { on: false }, sToken)).status, 403);
  var off = await call("POST", "/api/sample-data", { on: false }, token);
  assert.strictEqual(off.body.on, false);
  assert.strictEqual((await call("GET", "/api/orders", null, token)).body.total, 1);
  assert.ok(!fs.existsSync(path.join(dir, "sample-data.json")));
  // on again: the changes are still there
  assert.strictEqual((await call("POST", "/api/sample-data", { on: true }, token)).status, 200);
  assert.strictEqual((await call("GET", "/api/orders/" + target.id, null, token)).body.order.status, "confirmed", "change kept while inactive");
  assert.strictEqual((await call("GET", "/api/orders/" + cancelMe.id, null, token)).body.order.status, "cancelled");
  // reset puts the original sample orders back
  await call("POST", "/api/sample-data", { on: true, reset: true }, token);
  assert.strictEqual((await call("GET", "/api/orders/" + target.id, null, token)).body.order.status, "pending", "reset");
  await call("POST", "/api/sample-data", { on: false }, token);
  console.log("sample data: all checks passed");
}
main().then(function () { child.kill(); process.exit(0); }, function (e) { console.error(e); child.kill(); process.exit(1); });
