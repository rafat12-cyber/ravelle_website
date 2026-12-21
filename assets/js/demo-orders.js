// Sample orders for the browser demo only (never loaded by the live Node store).
// Rafat's brief, 2026-12-21: 344 orders from 7 to 20 December 2026. Under 20 a day up to the 18th
// (167 orders), then 3/5 of the rest on the 19th and 2/5 on the 20th. Hoodie, jacket, sweat shirt and
// trouser pieces only. Up to the 15th everything sells at its normal price; from the 16th hoodies are
// ৳1090 and jackets show ৳1890, but jackets and sweat shirts have sold out by then, so after the
// 15th only hoodies (and a few trousers) sell. Trousers never get a discount. The first 167 orders were
// confirmed and shipped; 10% came back as returns. The rest add up to just under ৳3.1 lakh: the older
// ones delivered (cash collected, under ৳2.91 lakh), the newest still with the courier. The rest are pending. Jackets and sweat shirts end up sold out,
// and each hoodie has a size or two sold out. Pieces added on or after 21 December (the RVCHL
// sweatshirt) are new arrivals: no sample orders, full stock. Every customer has their own name and number.
(function (root) {
  var DAYS = { 7: 1, 8: 7, 9: 9, 10: 7, 11: 14, 12: 16, 13: 18, 14: 19, 15: 17, 16: 20, 17: 19, 18: 20 };
  var TOTAL = 344, SHIPPED = 167, CAP = 310000;
  var FIRST = ["Rahim", "Karim", "Tanvir", "Sakib", "Rakib", "Nayeem", "Arif", "Fahim", "Imran", "Hasan", "Mehedi", "Shuvo", "Rafi", "Sabbir", "Tamim",
    "Jubayer", "Asif", "Nahid", "Sohel", "Riyad", "Ashik", "Tarek", "Mahmud", "Shakil", "Rasel", "Sajid", "Ehsan", "Tahmid", "Raihan", "Minhaz",
    "Fardin", "Zahid", "Shafin", "Rifat", "Anik", "Shihab", "Nafis", "Mushfiq", "Siam", "Kawsar", "Nusrat", "Farzana", "Sadia", "Tasnim", "Mim",
    "Jannat", "Sumaiya", "Afrin", "Nabila", "Lamia", "Tania", "Rumana", "Sharmin", "Ishrat", "Fariha", "Raisa", "Maliha", "Anika", "Tahsin", "Sanjida"];
  var LAST = ["Hossain", "Rahman", "Islam", "Ahmed", "Chowdhury", "Uddin", "Sarker", "Mia", "Khan", "Alam", "Haque", "Karim", "Biswas", "Sikder",
    "Talukder", "Mollah", "Bhuiyan", "Akter", "Sultana", "Kabir", "Hasan", "Majumder", "Howlader", "Siddique", "Mahmud", "Begum", "Ali", "Faruk"];
  var DHAKA = ["Mirpur 10", "Mirpur 2", "Dhanmondi 27", "Uttara Sector 7", "Uttara Sector 11", "Mohammadpur", "Banani", "Gulshan 1", "Bashundhara R/A",
    "Badda", "Rampura", "Khilgaon", "Malibagh", "Shantinagar", "Farmgate", "Tejgaon", "Jatrabari", "Wari", "Lalbagh", "Mohakhali", "Banasree", "Shyamoli"];
  var SUB = ["Savar", "Ashulia", "Tongi", "Keraniganj", "Narayanganj Sadar", "Gazipur Chowrasta"];
  var OUT = [["Chattogram", "Agrabad"], ["Chattogram", "GEC Circle"], ["Chattogram", "Halishahar"], ["Sylhet", "Zindabazar"], ["Sylhet", "Ambarkhana"],
    ["Rajshahi", "Shaheb Bazar"], ["Khulna", "Sonadanga"], ["Barishal", "Band Road"], ["Rangpur", "Jahaj Company Mor"], ["Mymensingh", "Ganginarpar"],
    ["Cumilla", "Kandirpar"], ["Bogura", "Satmatha"], ["Jashore", "Doratana"], ["Cox's Bazar", "Kolatoli"], ["Feni", "Trunk Road"], ["Noakhali", "Maijdee"],
    ["Dinajpur", "Balubari"], ["Tangail", "New Town"], ["Gazipur", "Joydebpur"], ["Narayanganj", "Chashara"], ["Narsingdi", "Velanagar"], ["Kishoreganj", "Gourango Bazar"],
    ["Faridpur", "Jhiltuli"], ["Pabna", "Shalgaria"], ["Kushtia", "NS Road"], ["Brahmanbaria", "Kawtoli"], ["Chandpur", "Puran Bazar"], ["Lakshmipur", "Uttor Tegharia"],
    ["Habiganj", "Shayestaganj"], ["Moulvibazar", "Shamsher Nagar Road"], ["Sunamganj", "Station Road"], ["Jamalpur", "Shahid Minar Road"], ["Netrokona", "Choto Bazar"],
    ["Sirajganj", "SS Road"], ["Naogaon", "Main Road"], ["Natore", "Kanaikhali"], ["Chapainawabganj", "Balubagan"], ["Thakurgaon", "Collegepara"],
    ["Patuakhali", "Sadar Road"], ["Bhola", "Sadar Road"], ["Satkhira", "Palash Pole"], ["Bagerhat", "Sadar Road"], ["Gopalganj", "Bankpara"],
    ["Madaripur", "Puran Bazar"], ["Rangamati", "Reserve Bazar"], ["Gaibandha", "DB Road"], ["Kurigram", "Jail Road"], ["Lalmonirhat", "Mission Mor"],
    ["Nilphamari", "Saidpur"], ["Manikganj", "Bus Stand"], ["Munshiganj", "Sadar"], ["Jhenaidah", "Hamdah"], ["Magura", "Bhayna"], ["Sherpur", "Newmarket"]];
  var ROADS = ["Road 3", "Road 5", "Road 7", "Road 12", "Lane 4", "Block C", "Block D", "Avenue 2", "Main Road", "College Road"];

  function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  function addDemoOrders(db) {
    var r = rng(20261221), pick = function (a) { return a[Math.floor(r() * a.length)]; };
    var catId = function (slug) { return ((db.categories || []).filter(function (c) { return c.slug === slug; })[0] || {}).id; };
    var cats = { hoodie: catId("hoodie"), jacket: catId("jacket"), sweat: catId("sweat-shirt"), trouser: catId("trouser") };
    var kindOf = function (p) {
      var ids = p.categoryIds || [];
      if (ids.indexOf(cats.hoodie) > -1) return "hoodie";
      if (ids.indexOf(cats.jacket) > -1) return "jacket";
      if (ids.indexOf(cats.sweat) > -1) return "sweat";
      if (ids.indexOf(cats.trouser) > -1) return "trouser";
      return "";
    };
    var pool = { hoodie: [], jacket: [], sweat: [], trouser: [] };
    (db.products || []).forEach(function (p) { var k = kindOf(p); if (k && p.status === "published" && (p.variants || []).length && !(p.createdAt >= Date.UTC(2026, 11, 21))) pool[k].push(p); });
    if (!pool.hoodie.length || !pool.trouser.length) return;
    var normal = {};
    (db.products || []).forEach(function (p) { normal[p.id] = p.price; });
    var priceOn = function (p, day) {
      var k = kindOf(p);
      if (day >= 16 && k === "hoodie") return 1090;
      if (day >= 16 && k === "jacket") return 1890;
      return normal[p.id];
    };
    var KINDS = ["hoodie", "hoodie", "hoodie", "jacket", "jacket", "sweat", "sweat", "trouser", "trouser", "trouser"];
    var LATE = ["hoodie", "hoodie", "hoodie", "hoodie", "trouser"];
    var line = function (kind, day) {
      var list = pool[kind].length ? pool[kind] : pool.trouser, p = pick(list), v = pick(p.variants), price = priceOn(p, day);
      return { productId: p.id, variantId: v.id, name: p.name, sku: v.sku, options: v.options, color: p.color || "", image: (p.images || [])[0] || "",
        price: price, comparePrice: p.comparePrice || 0, qty: 1, lineTotal: price };
    };

    // Who ordered: one name and one number each
    var used = {}, phones = {};
    var person = function () {
      var name;
      do { name = pick(FIRST) + " " + pick(LAST); } while (used[name]);
      used[name] = 1;
      var ph;
      do { ph = "01" + pick(["3", "4", "5", "6", "7", "8", "9"]) + String(Math.floor(r() * 1e8) + 1e8).slice(1); } while (phones[ph]);
      phones[ph] = 1;
      var z = r(), zone, city, area, address;
      if (z < 0.3) { zone = db.settings.shipping.zones[0]; city = "Dhaka"; area = pick(DHAKA); }
      else if (z < 0.4) { zone = db.settings.shipping.zones[1] || db.settings.shipping.zones[0]; city = "Dhaka"; area = pick(SUB); }
      // 40% Dhaka, the rest from districts all over the country
      else { zone = db.settings.shipping.zones[2] || db.settings.shipping.zones[0]; var o = pick(OUT); city = o[0]; area = o[1]; }
      address = "House " + (Math.floor(r() * 120) + 1) + ", " + pick(ROADS) + ", " + area;
      return { name: name, phone: ph, address: address, area: area, city: city, zone: zone };
    };

    // How many orders on each day
    var plan = [];
    Object.keys(DAYS).forEach(function (d) { for (var i = 0; i < DAYS[d]; i++) plan.push(+d); });
    var rest = TOTAL - plan.length, d19 = Math.round(rest * 3 / 5);
    for (var i = 0; i < rest; i++) plan.push(i < d19 ? 19 : 20);

    var times = plan.map(function (day) {
      var mins = 9 * 60 + Math.floor(r() * (14.5 * 60)); // 9:00 to 23:30 in Dhaka
      return Date.UTC(2026, 11, day, 0, 0) - 6 * 36e5 + mins * 6e4 + Math.floor(r() * 6e4);
    }).sort(function (a, b) { return a - b; });

    var orders = times.map(function (t, n) {
      var day = new Date(t + 6 * 36e5).getUTCDate(), who = person();
      // From the 16th jackets and sweat shirts are sold out: hoodies (and a few trousers) only
      var items = [line(pick(day >= 16 ? LATE : KINDS), day)];
      if (r() < 0.22) items.push(line(pick(day >= 16 ? ["trouser", "hoodie"] : ["trouser", "trouser", "hoodie", "sweat"]), day));
      return { t: t, day: day, who: who, items: items };
    });

    // 10% of the shipped orders came back
    var returned = {};
    while (Object.keys(returned).length < Math.round(SHIPPED / 10)) returned[Math.floor(r() * SHIPPED)] = 1;
    var sumOf = function (o) { return o.items.reduce(function (s, it) { return s + it.lineTotal; }, 0) + o.who.zone.fee; };
    var kept = function () { var s = 0; for (var k = 0; k < SHIPPED; k++) if (!returned[k]) s += sumOf(orders[k]); return s; };
    // Shipped sales that stayed sold: just under ৳3.1 lakh
    for (var k = SHIPPED - 1; kept() > CAP && k >= 0; k--) if (!returned[k] && orders[k].items.length > 1) orders[k].items.pop();
    for (k = 0; kept() > CAP && k < SHIPPED; k++) if (!returned[k] && orders[k].items[0].price > 1500) orders[k].items[0] = line("trouser", orders[k].day);
    for (k = 0; kept() < CAP - 2200 && k < SHIPPED; k++) if (!returned[k] && orders[k].items.length === 1) orders[k].items.push(line("trouser", orders[k].day));

    // Delivered (cash collected) stays under ৳2.91 lakh, oldest first; the newest shipped parcels are
    // still with the courier, so delivered + on the way stays under ৳3.1 lakh
    var deliveredSum = 0, DELIVERED_CAP = 291000;
    db.counters = db.counters || {};
    var num = Math.max(1000, parseInt(db.counters.order, 10) || 1000);
    orders.forEach(function (o, n) {
      var LAST_T = Date.UTC(2026, 11, 20, 14, 0); // 20 Dec, 8 pm in Dhaka
      var w0 = function (x) { return x.who.city === "Dhaka"; };
      var t = o.t, h = [{ at: t, status: "pending", note: "Order placed · cash on delivery", by: "Customer" }], status = "pending";
      if (n < SHIPPED) {
        h.push({ at: t + 3 * 36e5, status: "confirmed", note: "Confirmed by phone", by: "Rafat" });
        h.push({ at: t + 20 * 36e5, status: "shipped", note: "Handed to Pathao", by: "Rafat" });
        if (returned[n]) { h.push({ at: Math.min(t + 3 * 864e5, LAST_T), status: "returned", note: "Customer refused the parcel", by: "Rafat" }); status = "returned"; }
        else if (deliveredSum + sumOf(o) <= DELIVERED_CAP) {
          deliveredSum += sumOf(o);
          h.push({ at: Math.min(t + (w0(o) ? 2 : 3) * 864e5, LAST_T), status: "delivered", note: "Delivered · cash collected", by: "Pathao" }); status = "delivered";
        } else status = "shipped"; // with the courier, not received yet
      }
      var subtotal = o.items.reduce(function (s, it) { return s + it.lineTotal; }, 0), w = o.who;
      var cust = { id: "cus_demo_" + (n + 1), phone: w.phone, name: w.name, email: "", address: w.address, city: w.city, createdAt: t, updatedAt: t };
      db.customers.push(cust);
      num += 1;
      db.orders.push({
        id: "ord_demo_" + (n + 1), number: "RV" + num, createdAt: t, updatedAt: h[h.length - 1].at,
        status: status, paymentStatus: status === "delivered" ? "paid" : "unpaid", paymentMethod: "cod",
        customer: { name: w.name, phone: w.phone, email: "", address: w.address, area: w.area, city: w.city },
        place: null, shippingZone: { id: w.zone.id, name: w.zone.name, days: w.zone.days },
        items: o.items, subtotal: subtotal, discount: 0, coupon: "", shipping: w.zone.fee, total: subtotal + w.zone.fee,
        note: "", source: "website", history: h, customerId: cust.id, restocked: status === "returned", demoSample: true
      });
    });
    db.counters.order = num;
    // The courier has paid out ৳1,23,550 of the delivered cash so far (Rafat); the rest is still pending with it
    db.payouts = [{ id: "pay_demo_1", amount: 123550, date: Date.UTC(2026, 11, 19, 6), courier: "Pathao", note: "Courier payment", by: "Demo", createdAt: Date.UTC(2026, 11, 19, 6) }];

    // Today's prices and stock to match: the sale prices from the 16th, jackets and sweat shirts sold out,
    // a size or two of every hoodie sold out
    pool.hoodie.forEach(function (p) {
      if (p.price > 1090) { p.comparePrice = Math.max(p.comparePrice || 0, p.price); p.price = 1090; }
      var vs = p.variants.slice(), out = 1 + Math.floor(r() * 2);
      for (var j = 0; j < out && vs.length > 1; j++) vs.splice(Math.floor(r() * vs.length), 1)[0].stock = 0;
    });
    pool.jacket.forEach(function (p) {
      if (p.price > 1890) { p.comparePrice = Math.max(p.comparePrice || 0, p.price); p.price = 1890; }
      p.variants.forEach(function (v) { v.stock = 0; });
    });
    pool.sweat.forEach(function (p) { p.variants.forEach(function (v) { v.stock = 0; }); });
  }

  root.RavelleDemoOrders = addDemoOrders;
  if (typeof module === "object" && module.exports) module.exports = addDemoOrders;
})(typeof window !== "undefined" ? window : this);
