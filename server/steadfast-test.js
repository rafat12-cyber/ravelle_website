// Checks the Steadfast courier link against a stand-in for Steadfast's API: keys, sending a parcel, the
// webhook (token, status, tracking, cash collected) and the balance/payouts in Courier payments.
// Run with: npm run test:steadfast
"use strict";
var http = require("http");
var fs = require("fs");
var os = require("os");
var path = require("path");
var spawn = require("child_process").spawn;
var assert = require("assert");

var dir = fs.mkdtempSync(path.join(os.tmpdir(), "ravelle-sf-"));
var PORT = 4300 + Math.floor(Math.random() * 90);
var SF_PORT = PORT + 200, sfCalls = [];
// Stand-in Steadfast API (portal.packzy.com/api/v1)
var sf = http.createServer(function (req, res) {
  var b = [];
  req.on("data", function (c) { b.push(c); });
  req.on("end", function () {
    var body = JSON.parse(Buffer.concat(b).toString() || "{}");
    sfCalls.push({ method: req.method, url: req.url, headers: req.headers, body: body });
    var send = function (code, j) { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(j)); };
    if (req.headers["api-key"] !== "KEY1" || req.headers["secret-key"] !== "SECRET1") return send(401, { status: 401, message: "Unauthorized" });
    if (req.url === "/get_balance") return send(200, { status: 200, current_balance: 45210 });
    if (/^\/payments/.test(req.url)) return send(200, { status: 200, data: [
      { payment_id: "SFC-2", amount: 23550, method: "bKash", status_label: "ready", created_at: "2026-12-20T05:00:00Z" },
      { payment_id: "SFC-1", amount: 100000, method: "Cash", status_label: "Paid", paid_at: "2026-12-18T05:00:00Z" }] });
    if (req.url === "/create_order") return send(200, { status: 200, message: "Consignment has been created successfully.",
      consignment: { consignment_id: 9001, invoice: body.invoice, tracking_code: "TRK9001", cod_amount: body.cod_amount, status: "in_review" } });
    if (/^\/status_by_cid\//.test(req.url)) return send(200, { status: 200, delivery_status: "pending" });
    send(404, { status: 404, message: "Not found" });
  });
}).listen(SF_PORT);
var child = spawn(process.execPath, [path.join(__dirname, "server.js")], {
  env: Object.assign({}, process.env, { PORT: PORT, DATA_DIR: dir, ADMIN_EMAIL: "owner@test.com", ADMIN_PASSWORD: "test-password-1", PUBLIC_URL: "https://shop.example", ADMIN_LOCK: "0",
    STEADFAST_URL: "http://127.0.0.1:" + SF_PORT }),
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
  var store = (await call("GET", "/api/store")).body;
  var p = store.products.filter(function (x) { return x.variants.some(function (v) { return v.stock > 0; }); })[0];
  var v = p.variants.filter(function (x) { return x.stock > 0; })[0];

  // Not set up yet: a clear message
  var r = await call("POST", "/api/steadfast/test", {}, token);
  assert.equal(r.status, 400, "no keys yet");
  r = await call("PUT", "/api/settings", { settings: { steadfast: { enabled: true, apiKey: "KEY1", secretKey: "SECRET1", webhookToken: "tok_abc123" } } }, token);
  assert.equal(r.status, 200);
  r = await call("GET", "/api/settings", null, token);
  assert.ok(r.body.settings.steadfast.apiKeySet && !r.body.settings.steadfast.apiKey && r.body.settings.steadfast.webhookToken === "tok_abc123", "keys hidden, token shown to the owner");
  assert.ok(!JSON.stringify((await call("GET", "/api/store")).body).includes("SECRET1"), "keys never in the public store data");
  r = await call("POST", "/api/steadfast/test", {}, token);
  assert.equal(r.status, 200); assert.ok(/45,210/.test(r.body.message), "connection check shows the balance");
  console.log("✓ Steadfast keys: owner-only, hidden, connection check");

  // An order goes to Steadfast
  r = await call("POST", "/api/orders", { customer: { name: "Rahim Uddin", phone: "01712345678", address: "House 5, Road 3, Mirpur 10, Dhaka", city: "Dhaka" }, items: [{ productId: p.id, variantId: v.id, qty: 1 }], zone: "inside-dhaka", paymentMethod: "cod", agree: true });
  assert.equal(r.status, 201);
  var order = r.body.order;
  r = await call("POST", "/api/orders/" + order.number + "/steadfast", { note: "Call first" }, token);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  var sent = sfCalls.filter(function (c) { return c.url === "/create_order"; })[0];
  assert.equal(sent.body.invoice, order.number); assert.equal(sent.body.recipient_phone, "01712345678"); assert.equal(sent.body.cod_amount, order.total); assert.equal(sent.body.note, "Call first");
  assert.equal(r.body.order.steadfast.consignmentId, "9001"); assert.equal(r.body.order.courier.trackingUrl, "https://steadfast.com.bd/t/TRK9001");
  r = await call("POST", "/api/orders/" + order.number + "/steadfast", {}, token);
  assert.equal(r.status, 409, "not sent twice by mistake");
  console.log("✓ order sent to Steadfast: invoice, phone, cash to collect, tracking link");

  // Webhook: token checked, tracking steps and delivery update the order
  r = await call("POST", "/api/steadfast/webhook", { notification_type: "delivery_status", consignment_id: 9001, invoice: order.number, status: "delivered", cod_amount: order.total, updated_at: "x" });
  assert.equal(r.status, 401, "no token");
  r = await call("POST", "/api/steadfast/webhook", { notification_type: "delivery_status", consignment_id: 9001, status: "delivered" }, "wrong");
  assert.equal(r.status, 401, "wrong token");
  r = await call("POST", "/api/steadfast/webhook", { notification_type: "tracking_update", consignment_id: 9001, invoice: order.number, tracking_message: "Parcel reached Mirpur hub", updated_at: "2026-12-21 10:00:00" }, "tok_abc123");
  assert.equal(r.status, 200);
  r = await call("GET", "/api/orders/" + order.number, null, token);
  assert.equal(r.body.order.status, "shipped", "a tracking step moves a processing order to shipped");
  // By hand: any status, also while the courier has the parcel
  r = await call("PATCH", "/api/orders/" + order.number, { status: "processing", note: "Set by hand" }, token);
  assert.equal(r.status, 200); assert.equal(r.body.order.status, "processing");
  r = await call("PATCH", "/api/orders/" + order.number, { status: "shipped" }, token);
  assert.equal(r.body.order.status, "shipped");
  r = await call("POST", "/api/steadfast/webhook", { notification_type: "delivery_status", consignment_id: 9001, invoice: order.number, status: "delivered", cod_amount: order.total - 50, delivery_charge: 60, tracking_message: "Delivered", updated_at: "2026-12-21 15:00:00" }, "tok_abc123");
  assert.equal(r.status, 200);
  r = await call("GET", "/api/orders/" + order.number, null, token);
  var o = r.body.order;
  assert.equal(o.status, "delivered"); assert.equal(o.paymentStatus, "paid"); assert.equal(o.collected, order.total - 50); assert.equal(o.steadfast.fee, 60);
  assert.ok(o.history.some(function (h) { return /Mirpur hub/.test(h.note) && h.public === "Parcel reached Mirpur hub"; }), "tracking step on the order and on Track order");
  r = await call("POST", "/api/steadfast/webhook", { notification_type: "delivery_status", consignment_id: 9001, invoice: order.number, status: "delivered", cod_amount: order.total - 50, delivery_charge: 60, updated_at: "2026-12-21 15:00:00" }, "tok_abc123");
  assert.ok(r.status === 200, "a repeat is accepted");
  console.log("✓ Steadfast webhook: token required, tracking step → shipped, status by hand, delivered with the cash collected");

  // Courier payments: Steadfast's own balance and payouts
  r = await call("GET", "/api/analytics?days=30", null, token);
  assert.ok(r.body.money.courier.steadfast, "Analytics knows Steadfast is connected");
  r = await call("GET", "/api/steadfast/money", null, token);
  assert.equal(r.status, 200); assert.equal(r.body.balance, 45210); assert.equal(r.body.paidOut, 100000); assert.equal(r.body.payouts.length, 2);
  console.log("✓ Courier payments: Steadfast balance and payouts");
}
main().then(function () { child.kill(); sf.close(); console.log("\nAll Steadfast checks passed."); }, function (e) { console.error("✗", e.message); child.kill(); sf.close(); process.exit(1); });
