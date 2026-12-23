// Where in Bangladesh a visitor is, from their IP address: division, district and area.
// Data: server/geo-bd.json, the Bangladesh rows of "IP to City Lite" by DB-IP (https://db-ip.com, CC BY 4.0),
// with each row's map point matched to the nearest of the 64 district towns. IP location is a good guess,
// not exact: mobile data often shows the operator's hub (often Dhaka) instead of the phone's real district.
"use strict";
var path = require("path");
var GEO = require(path.join(__dirname, "geo-bd.json"));

function v4int(ip) {
  var p = ip.split(".");
  if (p.length !== 4) return -1;
  var n = 0;
  for (var i = 0; i < 4; i++) { var x = +p[i]; if (!(x >= 0 && x <= 255) || p[i] === "") return -1; n = n * 256 + x; }
  return n;
}
function v6hex(ip) {
  if (ip.indexOf("%") > -1) ip = ip.split("%")[0];
  var halves = ip.split("::");
  if (halves.length > 2) return "";
  var a = halves[0] ? halves[0].split(":") : [], b = halves.length > 1 && halves[1] ? halves[1].split(":") : [];
  if (b.length && b[b.length - 1].indexOf(".") > -1 || a.length && a[a.length - 1].indexOf(".") > -1) return ""; // mapped v4 handled before
  var fill = halves.length > 1 ? 8 - a.length - b.length : 0;
  if (fill < 0 || (halves.length === 1 && a.length !== 8)) return "";
  var all = a.concat(new Array(fill).fill("0"), b);
  if (all.some(function (h) { return !/^[0-9a-f]{1,4}$/i.test(h); })) return "";
  return all.map(function (h) { return ("0000" + h.toLowerCase()).slice(-4); }).join("");
}
function find(rows, key, cmp) {
  var lo = 0, hi = rows.length - 1;
  while (lo <= hi) {
    var mid = (lo + hi) >> 1, r = rows[mid];
    if (cmp(key, r[0]) < 0) hi = mid - 1;
    else if (cmp(key, r[1]) > 0) lo = mid + 1;
    else return r;
  }
  return null;
}
var num = function (a, b) { return a - b; }, str = function (a, b) { return a < b ? -1 : a > b ? 1 : 0; };
var PRIVATE = /^(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1$|f[cd]|fe80:)/i;

// { division, district, area } or { division: "Outside Bangladesh" } / { division: "Unknown" }
function lookup(ip) {
  ip = String(ip || "").trim().replace(/^::ffff:/i, "");
  if (!ip || PRIVATE.test(ip)) return { division: "Unknown", district: "", area: "" };
  var r = ip.indexOf(":") > -1 ? (function () { var h = v6hex(ip); return h ? find(GEO.v6, h, str) : null; })() : (function () { var n = v4int(ip); return n < 0 ? null : find(GEO.v4, n, num); })();
  if (!r) return { division: "Outside Bangladesh", district: "", area: "" };
  var d = GEO.districts[r[2]];
  var area = r[3] > -1 ? GEO.areas[r[3]] : "";
  if (area === d[0] || area === "Dhaka" || area === "Chittagong" && d[0] === "Chattogram") area = "";
  return { division: d[1], district: d[0], area: area };
}

module.exports = { lookup: lookup, districts: GEO.districts.map(function (d) { return { district: d[0], division: d[1] }; }), source: GEO.source };
