// Starting data for a new store: settings, categories, variations, the 41
// products from the October 2026 shoot, 17 winter jackets and sweatshirts,
// 9 oversized hoodies, page content and menus.
// The server copies this into data/db.json on first run; the demo copies it
// into the browser. Edit the live data from the admin panel, not here.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.RAVELLE_SEED = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // Product photos: front, front close-up, side, back (assets/img/products/<name>-1..4.webp)
  var photos = function (name, count) { var out = []; for (var i = 1; i <= count; i++) out.push("assets/img/products/" + name + "-" + i + ".webp"); return out; };
  var T0 = Date.UTC(2026, 9, 20);

  // ---------------------------------------------------------------------------
  // Categories (from the ravellebd.com menu)
  // ---------------------------------------------------------------------------
  var CATS = [
    ["men", "Men", null, 1, "assets/img/home/h-look-3.webp", "Oversized tees, shirts and trousers."],
    ["t-shirt", "T-shirt", "men", 4, "assets/img/home/h-hero.webp", "Heavyweight oversized tees."],
    ["polo", "Polo", "men", 5, "", ""],
    ["half-shirt", "Half shirt", "men", 6, "", ""],
    ["full-shirt", "Full shirt", "men", 7, "", ""],
    ["trouser", "Trouser", "men", 8, "", ""],
    ["denim-pant", "Denim pant", "men", 9, "", ""],
    ["jacket", "Jacket", "men", 1, "", "Suede leather and old money check jackets."],
    ["sweat-shirt", "Sweat shirt", "men", 2, "", "Crew neck and half-zip sweatshirts, warm and easy to wear."],
    ["hoodie", "Hoodie", "men", 3, "", "Oversized hoodies in one-side brushed fabric."],
    ["women", "Women", null, 2, "assets/img/c-blue.webp", "The women's line is on its way."],
    ["the-house", "The House", null, 3, "assets/img/home/h-collage-b.webp", "Five collections from Ravelle, each with its own mood."],
    ["nior-division", "Nior Division", "the-house", 1, "assets/img/home/h-house-1.webp", "Dark washes for the after hours."],
    ["saint-sinners", "Saint & Sinners Hype", "the-house", 2, "assets/img/home/h-house-2.webp", "Loud graphics, quiet confidence."],
    ["essential", "Essential Collection", "the-house", 3, "assets/img/home/h-look-4.webp", "The everyday blanks, cut heavy."],
    ["obsedian", "Obsedian Virtue", "the-house", 4, "assets/img/home/h-look-1.webp", "Black on black, built to last."],
    ["monarch-drop", "Monarch Drop", "the-house", 5, "assets/img/home/h-look-2.webp", "Regal details on everyday shapes."]
  ];
  // A short paragraph under each category's products, written for search engines (Admin › Categories)
  var SEO_TEXT = {
    "men": "Oversized hoodies, sweatshirts, jackets, T-shirts, boxy shirts and baggy trousers for men, designed in Dhaka. Cash on delivery all over Bangladesh and exchange within 7 days.",
    "t-shirt": "Ravelle oversized T-shirts are cut heavy, with a dropped shoulder and a boxy, relaxed fit. Choose printed graphic tees or acid-washed tees, made in Bangladesh and delivered across the country with cash on delivery.",
    "polo": "Oversized polo shirts for men with a relaxed collar and a boxy fit. Cash on delivery all over Bangladesh.",
    "half-shirt": "Boxy fitted half-sleeve shirts with a straight hem and a relaxed shoulder. Wear one open over a tee or buttoned up on its own.",
    "full-shirt": "Full-sleeve shirts for men with a relaxed, boxy fit, made to wear open over a tee or buttoned up. Cash on delivery all over Bangladesh.",
    "trouser": "Baggy trousers with a wide, straight leg and an easy waist. They sit right with an oversized tee, a hoodie or a sweatshirt. Cash on delivery all over Bangladesh.",
    "denim-pant": "Baggy denim pants for men with a wide, straight leg. Cash on delivery all over Bangladesh.",
    "jacket": "Winter jackets for men in Bangladesh: suede leather jackets and old money check jackets with a full zip and a relaxed fit, made to layer over a tee or a hoodie. Cash on delivery all over Bangladesh and exchange within 7 days.",
    "sweat-shirt": "Sweatshirts for men in Bangladesh: oversized crew neck sweatshirts with bold back prints and half-zip sweatshirts in solid colours, in soft fleece-back fabric for the cold months. Cash on delivery all over Bangladesh.",
    "hoodie": "Oversized hoodies for men in Bangladesh, in one-side brushed fabric with a dropped shoulder and a roomy hood. Printed Knight Slayer, Fearless and RVCHL Dual Strike designs in solid and acid-washed colours. Cash on delivery all over Bangladesh and exchange within 7 days.",
    "women": "Oversized clothing for women from Ravelle, coming soon. Cash on delivery all over Bangladesh."
  };
  var SEO_TITLE = {
    "men": "Men's Oversized Clothing in Bangladesh", "t-shirt": "Oversized T-shirts in Bangladesh", "polo": "Oversized Polo Shirts for Men in Bangladesh",
    "half-shirt": "Boxy Half Shirts in Bangladesh", "full-shirt": "Full Sleeve Shirts for Men in Bangladesh", "trouser": "Baggy Trousers in Bangladesh",
    "denim-pant": "Baggy Denim Pants for Men in Bangladesh", "jacket": "Winter Jackets for Men in Bangladesh", "sweat-shirt": "Sweatshirts for Men in Bangladesh",
    "hoodie": "Oversized Hoodies for Men in Bangladesh", "women": "Women's Oversized Clothing in Bangladesh"
  };
  var categories = CATS.map(function (c) {
    return { id: "cat_" + c[0].replace(/-/g, "_"), slug: c[0], name: c[1], parentId: c[2] ? "cat_" + c[2].replace(/-/g, "_") : null,
      order: c[3], image: c[4], description: c[5], seoText: SEO_TEXT[c[0]] || "", seoTitle: SEO_TITLE[c[0]] || "", createdAt: T0 };
  });
  // Category numbers for SKUs (RVL-<no.>-…), the same as on the live store
  var CODES = ["men", "t-shirt", "polo", "half-shirt", "full-shirt", "trouser", "denim-pant", "jacket", "sweat-shirt", "women",
    "the-house", "nior-division", "saint-sinners", "essential", "obsedian", "monarch-drop", "hoodie"];
  categories.forEach(function (c) { c.code = CODES.indexOf(c.slug) + 1; });

  var attributes = [
    { id: "att_size", name: "Size", type: "button", values: ["S", "M", "L", "XL", "2XL", "3XL"].map(function (v) { return { label: v }; }), createdAt: T0 },
    { id: "att_color", name: "Color", type: "color", values: [
      { label: "Black", hex: "#1f2022" }, { label: "Ocean Blue", hex: "#3e6577" }, { label: "Yellow", hex: "#b4a679" },
      { label: "Brick Red", hex: "#8e3b2c" }, { label: "Blue", hex: "#3b5677" }, { label: "Cream", hex: "#c9bda3" }, { label: "Coffee", hex: "#5b4335" },
      { label: "Green", hex: "#2f8f6b" }, { label: "Red", hex: "#b52a45" }, { label: "Pink", hex: "#c93f5f" }, { label: "Charcoal", hex: "#45474b" }
    ], createdAt: T0 }
  ];

  // ---------------------------------------------------------------------------
  // Products. One colour is one product; sizes are its variations. A line's
  // type sets how its products are named and which category they sit in.
  // ---------------------------------------------------------------------------
  var TYPE = {
    tee: { name: function (line, color) { return line + " Oversized T-shirt – " + color; }, cat: "cat_t_shirt" },
    shirt: { name: function (line, color) { return "Boxy Fitted Shirt – " + color; }, cat: "cat_half_shirt" },
    trouser: { name: function (line, color) { return (/Trouser$/.test(line) ? line : line + " Baggy Trouser") + " – " + color; }, cat: "cat_trouser" }
  };
  var LINE = {
    "Fearless": { code: "FRL", about: "Cracked Fearless chest print on a dip-dyed, sun-faded body. Oversized fit with a dropped shoulder." },
    "RVCHL": { code: "RVC", about: "A small RVCHL wordmark on a boxy oversized blank. Easy to wear with anything." },
    "Stride Out": { code: "STO", about: "Stride Out graphic on an oversized, dropped-shoulder body." },
    "Paradox": { code: "PDX", about: "Paradox graphic on an oversized, dropped-shoulder body." },
    "574 Acid Washed": { code: "574", about: "Acid-washed oversized tee with the 574 graphic." },
    "Brand New Day": { code: "BND", about: "Brand New Day spider graphic on an acid-washed, oversized body." },
    "After Hours": { code: "AFH", about: "After Hours city-at-night print on a sun-faded, dip-dyed oversized body." },
    "Trust Broken": { code: "TRB", about: "Small chest mark up front, Trust Broken chain print across the back. Faded, dip-dyed oversized body." },
    "Starlight": { code: "STL", about: "Small chest logo up front, a big star-burst script print across the back. Faded oversized body." },
    "Santa Rosa": { code: "SRS", about: "Small chest patch up front, a Santa Rosa newspaper-and-roses collage across the back." },
    "Talking Rubbish": { code: "TRS", about: "\"Why do you think you're talking rubbish?\" printed at the chest, photo print on the back." },
    "Cloud Nine": { code: "CL9", about: "Small chest logo up front, a black-and-white cloud photo collage across the back." },
    "Halo": { code: "HAL", about: "Round Halo graphic on an acid-washed, oversized body." },
    "Boxy Fitted Shirt": { code: "BXS", type: "shirt", about: "Short-sleeve shirt with a boxy, relaxed fit, an open collar and an all-over print." },
    "Baggy Trouser": { code: "BGT", type: "trouser", about: "Wide, baggy-fit trouser with a relaxed, full-length leg." },
    "Rising Sight Trouser": { code: "RST", type: "trouser", about: "Wide, baggy-fit trouser with an elastic drawstring waist and pairs of gothic crosses printed down the legs." },
    "Velocity": { code: "VLC", type: "trouser", about: "Wide, baggy-fit trouser with an elastic drawstring waist. Three bold stripes and an RVCHL panel run down the legs." },
    "Claw": { code: "CLW", type: "trouser", about: "Wide, baggy-fit trouser with an elastic drawstring waist. Sharp claw stripes at the hem and an RVCHL mark at the hip." }
  };
  var COLOR = { "Black": "BLK", "Ocean Blue": "OBL", "Yellow": "YLW", "Brick Red": "BRD", "Blue": "BLU", "Cream": "CRM", "Coffee": "COF",
    "Green": "GRN", "Red": "RED", "White": "WHT", "Pink": "PNK", "Charcoal": "CHR",
    "Mosaic": "MOS", "Line Art": "LNA", "Coral Wave": "CRW", "Sage Garden": "SGG", "Mono Bloom": "MNB" };
  var FIT = ["Model usually wears size L top and 32 waist bottoms. Model is wearing size L.", "Fits true to size.",
    "Model height: 6 ft 2 in (183 cm). Chest: 38 in (97 cm). Shoulder: 18.5 in (47 cm)."];
  var P = [
    ["Fearless", "Black", "#2b2c2e", 890, 1190, "oversized-t-shirt-fearless-black", photos("fearless-black", 4), true, true],
    ["Fearless", "Ocean Blue", "#3e6577", 890, 1190, "fearless-oversized-t-shirt-ocean-blue", photos("fearless-ocean-blue", 4), true, true],
    ["Fearless", "Yellow", "#b4a679", 890, 1190, "fearless-oversized-t-shirt-yellow", photos("fearless-yellow", 4), true, true],
    ["Fearless", "Brick Red", "#8e3b2c", 890, 1190, "oversized-t-shirt-fearless-bricks-red", photos("fearless-brick-red", 4), false, false],
    ["RVCHL", "Yellow", "#b3a578", 890, 1190, "rvchl-oversized-t-shirt-yellow", photos("rvchl-yellow", 4), false, true],
    ["RVCHL", "Ocean Blue", "#335a6c", 890, 1190, "rvchl-oversized-t-shirt-ocean-blue", photos("rvchl-ocean-blue", 4), false, false],
    ["RVCHL", "Black", "#1f2022", 890, 1190, "rvchl-oversized-t-shirt-black", photos("rvchl-black", 4), false, false],
    ["Stride Out", "Brick Red", "#8e3b2c", 890, 1190, "stride-out-oversized-t-shirt-brick-red", photos("stride-out-brick-red", 2), true, false],
    ["Stride Out", "Black", "#232426", 890, 1190, "stride-out-oversized-t-shirt-black", photos("stride-out-black", 4), true, false],
    ["Stride Out", "Blue", "#3b5677", 890, 1190, "stride-out-oversized-t-shirt-blue", photos("stride-out-blue", 4), true, false],
    ["Paradox", "Cream", "#c9bda3", 890, 1190, "paradox-oversized-t-shirt-cream", photos("paradox-cream", 4), false, false],
    ["Paradox", "Black", "#1f2022", 890, 1190, "paradox-oversized-t-shirt-black", photos("paradox-black", 4), false, false],
    ["574 Acid Washed", "Coffee", "#5b4335", 680, 990, "574-acid-washed-oversized-t-shirt-coffee", photos("574-coffee", 3), false, false],
    ["574 Acid Washed", "Yellow", "#a3904f", 680, 990, "574-acid-washed-oversized-t-shirt-yellow", photos("574-yellow", 4), false, false],
    ["574 Acid Washed", "Brick Red", "#8e3b2c", 680, 990, "574-oversized-t-shirt-brick-red", photos("574-brick-red", 4), false, false],
    ["Brand New Day", "Black", "#2e2f31", 680, 990, "brand-new-day-acid-washed-oversized-t-shirt-black", photos("brand-new-day-black", 4), true, false],
    ["Brand New Day", "Green", "#2f8f6b", 680, 990, "brand-new-day-acid-washed-oversized-t-shirt-green", photos("brand-new-day-green", 2), true, false],
    ["After Hours", "Black", "#2b2c2e", 890, 1190, "after-hours-oversized-t-shirt-black", photos("after-hours-black", 4), true, false],
    ["After Hours", "Ocean Blue", "#3e6577", 890, 1190, "after-hours-oversized-t-shirt-ocean-blue", photos("after-hours-blue", 4), true, false],
    ["Trust Broken", "Ocean Blue", "#3e6577", 890, 1190, "trust-broken-oversized-t-shirt-ocean-blue", photos("trust-broken-blue", 4), true, false],
    ["Trust Broken", "Black", "#2b2c2e", 890, 1190, "trust-broken-oversized-t-shirt-black", photos("trust-broken-black", 4), true, false],
    ["Starlight", "Ocean Blue", "#3e6577", 890, 1190, "starlight-oversized-t-shirt-ocean-blue", photos("starlight-blue", 4), true, false],
    ["Starlight", "Black", "#2b2c2e", 890, 1190, "starlight-oversized-t-shirt-black", photos("starlight-black", 4), true, false],
    ["Starlight", "Cream", "#c9bda3", 890, 1190, "starlight-oversized-t-shirt-cream", photos("starlight-cream", 4), true, false],
    ["Santa Rosa", "Ocean Blue", "#3e6577", 890, 1190, "santa-rosa-oversized-t-shirt-ocean-blue", photos("santa-rosa-blue", 4), true, false],
    ["Santa Rosa", "Red", "#b52a45", 890, 1190, "santa-rosa-oversized-t-shirt-red", photos("santa-rosa-red", 4), true, false],
    ["Santa Rosa", "Black", "#1f2022", 890, 1190, "santa-rosa-oversized-t-shirt-black", photos("santa-rosa-black", 4), true, false],
    ["Talking Rubbish", "Black", "#1f2022", 890, 1190, "talking-rubbish-oversized-t-shirt-black", photos("talking-rubbish-black", 4), true, false],
    ["Cloud Nine", "Brick Red", "#8e4a3c", 680, 990, "cloud-nine-acid-washed-oversized-t-shirt-brick-red", photos("cloud-nine-brick-red", 4), true, false],
    ["Cloud Nine", "Black", "#1f2022", 890, 1190, "cloud-nine-oversized-t-shirt-black", photos("cloud-nine-black", 4), true, false],
    ["Cloud Nine", "Charcoal", "#45474b", 680, 990, "cloud-nine-acid-washed-oversized-t-shirt-charcoal", photos("cloud-nine-charcoal", 4), true, false],
    ["Halo", "Yellow", "#a3904f", 680, 990, "halo-acid-washed-oversized-t-shirt-yellow", photos("halo-yellow", 4), true, false],
    ["Halo", "Green", "#2f8f6b", 680, 990, "halo-acid-washed-oversized-t-shirt-green", photos("halo-green", 4), true, false],
    ["Halo", "Pink", "#c93f5f", 680, 990, "halo-acid-washed-oversized-t-shirt-pink", photos("halo-pink", 4), true, false],
    ["Boxy Fitted Shirt", "Mosaic", "#7a4a36", 850, 1290, "boxy-fitted-shirt-mosaic", photos("shirt-mosaic", 4), true, true],
    ["Boxy Fitted Shirt", "Line Art", "#d4a184", 850, 1290, "boxy-fitted-shirt-line-art", photos("shirt-line-art", 4), true, false],
    ["Boxy Fitted Shirt", "Coral Wave", "#c98a7c", 850, 1290, "boxy-fitted-shirt-coral-wave", photos("shirt-coral-wave", 3), true, false],
    ["Boxy Fitted Shirt", "Sage Garden", "#8d958c", 850, 1290, "boxy-fitted-shirt-sage-garden", photos("shirt-sage-garden", 4), true, true],
    ["Boxy Fitted Shirt", "Mono Bloom", "#e9e6df", 850, 1290, "boxy-fitted-shirt-mono-bloom", photos("shirt-mono-bloom", 4), true, false],
    ["Rising Sight Trouser", "Black", "#1f2022", 990, 1390, "rising-sight-trouser-black", photos("rising-sight-trouser-black", 5), true, true, 10],
    ["Rising Sight Trouser", "White", "#ecebe6", 990, 1390, "rising-sight-trouser-white", photos("rising-sight-trouser-white", 4), true, true, 10],
    ["Baggy Trouser", "White", "#ecebe6", 990, 1390, "baggy-trouser-white", photos("baggy-trouser-white", 5), true, true, 10],
    ["Velocity", "Black", "#1f2022", 990, 1390, "velocity-baggy-trouser-black", photos("velocity-baggy-trouser-black", 5), true, true, 10],
    ["Claw", "Black", "#1f2022", 990, 1390, "claw-baggy-trouser-black", photos("claw-baggy-trouser-black", 4), true, true, 10],
    ["Baggy Trouser", "Black", "#1f2022", 990, 1390, "baggy-trouser-black", photos("baggy-trouser-black-c", 3), true, true, [12, 18, 14, 6]],
    ["Baggy Trouser", "Charcoal", "#45474b", 990, 1390, "baggy-trouser-charcoal", photos("baggy-trouser-charcoal-c", 4), true, false, [18, 24, 20, 12]]
  ];
  var SIZES = ["M", "L", "XL", "2XL"];
  var STOCK = { M: 18, L: 24, XL: 20, "2XL": 12 };
  var products = P.map(function (r, i) {
    var line = r[0], color = r[1], sku = "RV-" + LINE[line].code + "-" + COLOR[color], type = TYPE[LINE[line].type || "tee"];
    return {
      id: "prd_" + r[5].replace(/-/g, "_").slice(0, 60), slug: r[5], sku: sku, status: "published",
      name: type.name(line, color), line: line, color: color, hex: r[2],
      price: r[3], comparePrice: r[4], description: LINE[line].about, details: FIT.slice(),
      images: r[6], sizeGuide: "assets/img/size-guide-sample.webp",
      categoryIds: ["cat_men", type.cat], isNew: r[7], featured: r[8], trackStock: true, stock: 0,
      attributes: [{ name: "Size", values: SIZES.slice() }],
      variants: SIZES.map(function (s) { return { id: "var_" + i + "_" + s.toLowerCase(), sku: sku + "-" + s, options: { Size: s }, price: null, stock: Array.isArray(r[9]) ? r[9][SIZES.indexOf(s)] : r[9] != null ? r[9] : STOCK[s] - (i % 4) * 2 }; }),
      createdAt: T0 - i * 36e5, updatedAt: T0
    };
  });

  // Winter 26/27 jackets and sweatshirts (same pieces, prices and stock as the
  // Ravari shop, November 2026). Ravari's XXL is Ravelle's 2XL. Live stores
  // that started before these existed get them once through core upgradeDb
  // ("winter-jackets").
  var WINTER = [
    ["suede-leather-jacket-black", "Suede Leather Jacket – Black", "Black", "#1f2022", 3299, "jacket", "RV-SLJ-BLK", 6, "A clean suede leather jacket with a soft touch and a full zip. Easy to dress up or down, from a casual day out to a winter evening.", ["Soft suede leather finish", "Full front zip", "Shirt collar", "Side pockets", "Relaxed fit, made to layer over a tee"], [["M", 5], ["L", 6], ["XL", 6], ["2XL", 4]]],
    ["suede-leather-jacket-navy", "Suede Leather Jacket – Navy", "Navy", "#26355a", 3299, "jacket", "RV-SLJ-NVY", 6, "A clean suede leather jacket with a soft touch and a full zip. Easy to dress up or down, from a casual day out to a winter evening.", ["Soft suede leather finish", "Full front zip", "Shirt collar", "Side pockets", "Relaxed fit, made to layer over a tee"], [["M", 5], ["L", 6], ["XL", 6], ["2XL", 4]]],
    ["suede-leather-jacket-maroon", "Suede Leather Jacket – Maroon", "Maroon", "#7a1f2e", 3299, "jacket", "RV-SLJ-MRN", 5, "A clean suede leather jacket with a soft touch and a full zip. Easy to dress up or down, from a casual day out to a winter evening.", ["Soft suede leather finish", "Full front zip", "Shirt collar", "Side pockets", "Relaxed fit, made to layer over a tee"], [["M", 5], ["L", 6], ["XL", 6], ["2XL", 4]]],
    ["suede-leather-jacket-stone", "Suede Leather Jacket – Stone", "Stone", "#bdb6a8", 3299, "jacket", "RV-SLJ-STN", 7, "A clean suede leather jacket with a soft touch and a full zip. Easy to dress up or down, from a casual day out to a winter evening.", ["Soft suede leather finish", "Full front zip", "Shirt collar", "Side pockets", "Relaxed fit, made to layer over a tee"], [["M", 5], ["L", 6], ["XL", 6], ["2XL", 4]]],
    ["suede-leather-jacket-tan", "Suede Leather Jacket – Tan", "Tan", "#a8743f", 3299, "jacket", "RV-SLJ-TAN", 5, "A clean suede leather jacket with a soft touch and a full zip. Easy to dress up or down, from a casual day out to a winter evening.", ["Soft suede leather finish", "Full front zip", "Shirt collar", "Side pockets", "Relaxed fit, made to layer over a tee"], [["M", 5], ["L", 6], ["XL", 6], ["2XL", 4]]],
    ["old-money-check-jacket-blue", "Old Money Check Jacket – Blue", "Blue", "#5b7fae", 2299, "jacket", "RV-OMJ-BLU", 6, "An old money check jacket with two chest pockets and a full zip. Throw it over a white tee and loose trousers for an easy winter look.", ["Checked fabric with a soft brushed feel", "Full front zip", "Two flap chest pockets", "Shirt collar and buttoned cuffs", "Relaxed fit, made to layer over a tee"], [["M", 5], ["L", 6], ["XL", 6], ["2XL", 4]]],
    ["old-money-check-jacket-grey", "Old Money Check Jacket – Grey", "Grey", "#8d8f93", 2299, "jacket", "RV-OMJ-GRY", 6, "An old money check jacket with two chest pockets and a full zip. Throw it over a white tee and loose trousers for an easy winter look.", ["Checked fabric with a soft brushed feel", "Full front zip", "Two flap chest pockets", "Shirt collar and buttoned cuffs", "Relaxed fit, made to layer over a tee"], [["M", 5], ["L", 6], ["XL", 6], ["2XL", 4]]],
    ["old-money-check-jacket-black", "Old Money Check Jacket – Black", "Black", "#1f2022", 2299, "jacket", "RV-OMJ-BLK", 6, "An old money check jacket with two chest pockets and a full zip. Throw it over a white tee and loose trousers for an easy winter look.", ["Checked fabric with a soft brushed feel", "Full front zip", "Two flap chest pockets", "Shirt collar and buttoned cuffs", "Relaxed fit, made to layer over a tee"], [["M", 5], ["L", 6], ["XL", 6], ["2XL", 4]]],
    ["old-money-check-jacket-beige", "Old Money Check Jacket – Beige", "Beige", "#b9a58c", 2299, "jacket", "RV-OMJ-BGE", 5, "An old money check jacket with two chest pockets and a full zip. Throw it over a white tee and loose trousers for an easy winter look.", ["Checked fabric with a soft brushed feel", "Full front zip", "Two flap chest pockets", "Shirt collar and buttoned cuffs", "Relaxed fit, made to layer over a tee"], [["M", 5], ["L", 6], ["XL", 6], ["2XL", 4]]],
    ["old-money-check-jacket-charcoal", "Old Money Check Jacket – Charcoal", "Charcoal", "#45474b", 2299, "jacket", "RV-OMJ-CHR", 6, "An old money check jacket with two chest pockets and a full zip. Throw it over a white tee and loose trousers for an easy winter look.", ["Checked fabric with a soft brushed feel", "Full front zip", "Two flap chest pockets", "Shirt collar and buttoned cuffs", "Relaxed fit, made to layer over a tee"], [["M", 5], ["L", 6], ["XL", 6], ["2XL", 4]]],
    ["zipper-sweatshirt-black", "Zipper Sweatshirt – Black", "Black", "#1f2022", 1299, "sweat-shirt", "RV-ZSW-BLK", 4, "A half-zip zipper sweatshirt in a solid colour with a high collar. Soft, warm and easy to wear every day through the cooler months.", ["Soft, warm fleece-back fabric", "Half zip with a high collar", "Ribbed cuffs and hem", "Regular fit"], [["M", 5], ["L", 6], ["XL", 6], ["2XL", 4]]],
    ["zipper-sweatshirt-beige", "Zipper Sweatshirt – Beige", "Beige", "#b9a58c", 1299, "sweat-shirt", "RV-ZSW-BGE", 6, "A half-zip zipper sweatshirt in a solid colour with a high collar. Soft, warm and easy to wear every day through the cooler months.", ["Soft, warm fleece-back fabric", "Half zip with a high collar", "Ribbed cuffs and hem", "Regular fit"], [["M", 5], ["L", 6], ["XL", 6], ["2XL", 4]]],
    ["zipper-sweatshirt-olive", "Zipper Sweatshirt – Olive", "Olive", "#4b5230", 1299, "sweat-shirt", "RV-ZSW-OLV", 6, "A half-zip zipper sweatshirt in a solid colour with a high collar. Soft, warm and easy to wear every day through the cooler months.", ["Soft, warm fleece-back fabric", "Half zip with a high collar", "Ribbed cuffs and hem", "Regular fit"], [["M", 5], ["L", 6], ["XL", 6], ["2XL", 4]]],
    ["zipper-sweatshirt-brown", "Zipper Sweatshirt – Brown", "Brown", "#4a3426", 1299, "sweat-shirt", "RV-ZSW-BRN", 6, "A half-zip zipper sweatshirt in a solid colour with a high collar. Soft, warm and easy to wear every day through the cooler months.", ["Soft, warm fleece-back fabric", "Half zip with a high collar", "Ribbed cuffs and hem", "Regular fit"], [["M", 5], ["L", 6], ["XL", 6], ["2XL", 4]]],
    ["zipper-sweatshirt-maroon", "Zipper Sweatshirt – Maroon", "Maroon", "#7a1f2e", 1299, "sweat-shirt", "RV-ZSW-MRN", 6, "A half-zip zipper sweatshirt in a solid colour with a high collar. Soft, warm and easy to wear every day through the cooler months.", ["Soft, warm fleece-back fabric", "Half zip with a high collar", "Ribbed cuffs and hem", "Regular fit"], [["M", 5], ["L", 6], ["XL", 6], ["2XL", 4]]],
    ["zipper-sweatshirt-red", "Zipper Sweatshirt – Red", "Red", "#b51f2e", 1299, "sweat-shirt", "RV-ZSW-RED", 7, "A half-zip zipper sweatshirt in a solid colour with a high collar. Soft, warm and easy to wear every day through the cooler months.", ["Soft, warm fleece-back fabric", "Half zip with a high collar", "Ribbed cuffs and hem", "Regular fit"], [["M", 5], ["L", 6], ["XL", 6], ["2XL", 4]]],
    ["zipper-sweatshirt-coffee", "Zipper Sweatshirt – Coffee", "Coffee", "#6a3c30", 1299, "sweat-shirt", "RV-ZSW-COF", 6, "A half-zip zipper sweatshirt in a solid colour with a high collar. Soft, warm and easy to wear every day through the cooler months.", ["Soft, warm fleece-back fabric", "Half zip with a high collar", "Ribbed cuffs and hem", "Regular fit"], [["M", 5], ["L", 6], ["XL", 6], ["2XL", 4]]]
  ];
  WINTER.forEach(function (r, i) {
    products.push({
      id: "prd_" + r[0].replace(/-/g, "_"), slug: r[0], sku: r[6], status: "published",
      name: r[1], color: r[2], hex: r[3], price: r[4], comparePrice: null, description: r[8], details: r[9].slice(),
      images: photos(r[0], r[7]), sizeGuide: "",
      categoryIds: ["cat_men", "cat_" + r[5].replace(/-/g, "_")], isNew: true, featured: false, trackStock: true, stock: 0,
      attributes: [{ name: "Size", values: r[10].map(function (v) { return v[0]; }) }],
      variants: r[10].map(function (v) { return { id: "var_w" + i + "_" + v[0].toLowerCase(), sku: r[6] + "-" + v[0], options: { Size: v[0] }, price: null, stock: v[1] }; }),
      createdAt: Date.UTC(2026, 10, 12) - i * 36e5, updatedAt: Date.UTC(2026, 10, 12)
    });
  });
  // RVCHL Dual Strike sweatshirt (Rafat, 2026-12-21): M and XL only, ৳1050 marked down to ৳850.
  // It goes first in Sweat shirt; live stores get it once through core upgradeDb ("sweat-26").
  products.splice(Math.max(0, products.map(function (p) { return p.categoryIds.indexOf("cat_sweat_shirt") > -1; }).indexOf(true)), 0, {
    id: "prd_rvchl_dual_strike_oversized_sweatshirt_black", slug: "rvchl-dual-strike-oversized-sweatshirt-black", sku: "RV-DSS-BLK", status: "published",
    name: "RVCHL Dual Strike Oversized Sweatshirt – Black", color: "Black", hex: "#1f2022", price: 850, comparePrice: 1050,
    description: "A black oversized crew neck sweatshirt with the RVCHL Dual Strike back: two red panels with a white line, the white strike mark between them, red piping along the raglan seams and down the sleeves, and RVCHL on the cuffs. Small Ravelle mark on the chest.",
    details: ["Soft, warm fleece-back fabric", "Crew neck with ribbed cuffs and hem", "Red raglan piping and sleeve stripes", "Oversized fit with a dropped shoulder", "Model usually wears size L"],
    images: photos("rvchl-dual-strike-oversized-sweatshirt-black", 4), sizeGuide: "",
    categoryIds: ["cat_men", "cat_sweat_shirt"], isNew: true, featured: false, trackStock: true, stock: 0,
    attributes: [{ name: "Size", values: ["M", "XL"] }],
    variants: [["M", 10], ["XL", 10]].map(function (v) { return { id: "var_dss_" + v[0].toLowerCase(), sku: "RV-DSS-BLK-" + v[0], options: { Size: v[0] }, price: null, stock: v[1] }; }),
    createdAt: Date.UTC(2026, 11, 21), updatedAt: Date.UTC(2026, 11, 21)
  });

  // Oversized hoodies (December 2026), copied from the live ravellebd.com
  // store where they were added in the admin: names, text, photos, stock and
  // the "Oversized Hoodie" size chart as they are there. Live stores that
  // started before them get any that are missing once through core upgradeDb
  // ("hoodies"); a store that already has a slug keeps its own.
  var HOODIE_CHART = { id: "sc_5fcf7ec54882", name: "Oversized Hoodie", title: "Oversized Hoodie", unit: "inch", note: "",
    columns: ["Size", "Chest", "Length", "Sleeve"], rows: [["M", "42", "27", "9.5"], ["L", "44", "28", "10"], ["XL", "46", "29", "10.5"], ["XXL", "48", "30", "11"]],
    createdAt: Date.UTC(2026, 11, 1), updatedAt: Date.UTC(2026, 11, 1) };
  var HOODIES = [
    ["knight-slayer-overized-hoodie-solid-black", "Knight Slayer Overized Hoodie - Solid Black", 6, "Knight Slayer Overized Hoodie combines bold streetwear aesthetics with premium one side brush fabric's.", ["Model usually wears size L", "Fits true to size.", "Model height: 6 ft 2 in (183 cm).", "Chest: 40 in (97 cm).", "Shoulder: 18.5 in (47 cm)."], ["men", "hoodie"], [["M", 10], ["L", 10], ["XL", 10], ["2XL", 10]]],
    ["knight-slayer-overized-hoodie-solid-white", "Knight Slayer Overized Hoodie - Solid White", 4, "Knight Slayer Overized Hoodie combines bold streetwear aesthetics with premium one side brush fabric's.", ["Model usually wears size L", "Fits true to size.", "Model height: 6 ft 2 in (183 cm).", "Chest: 40 in (97 cm).", "Shoulder: 18.5 in (47 cm)."], ["men", "hoodie"], [["M", 10], ["L", 10], ["XL", 10], ["2XL", 10]]],
    ["knight-slayer-overized-hoodie-solid-deep-maroon", "Knight Slayer Overized Hoodie - Solid Deep Maroon", 4, "Knight Slayer Overized Hoodie combines bold streetwear aesthetics with premium one side brush fabric's.", ["Model usually wears size L", "Fits true to size.", "Model height: 6 ft 2 in (183 cm).", "Chest: 40 in (97 cm).", "Shoulder: 18.5 in (47 cm)."], ["men", "hoodie"], [["M", 10], ["L", 10], ["XL", 10], ["2XL", 10]]],
    ["knight-slayer-overized-hoodie-solid-coffee", "Knight Slayer Overized Hoodie - Solid Coffee", 5, "Knight Slayer Overized Hoodie combines bold streetwear aesthetics with premium one side brush fabric's.", ["Model usually wears size L", "Fits true to size.", "Model height: 6 ft 2 in (183 cm).", "Chest: 40 in (97 cm).", "Shoulder: 18.5 in (47 cm)."], ["men", "hoodie"], [["M", 10], ["L", 10], ["XL", 10], ["2XL", 10]]],
    ["fearless-oversized-hoodie-black-acid-washed", "Fearless Oversized Hoodie – Black Acid Washed", 5, "Cracked Fearless chest print on a acid washed one side brashed fabric's body. Oversized fit with a dropped shoulder.", ["Model usually wears size L", "Fits true to size.", "Model height: 6 ft 2 in (183 cm).", "Chest: 40 in (97 cm).", "Shoulder: 18.5 in (47 cm)."], ["men", "hoodie"], [["M", 10], ["L", 10], ["XL", 10], ["2XL", 10]]],
    ["fearless-oversized-hoodie-marron-acid-washed", "Fearless Oversized Hoodie – Marron Acid Washed", 5, "Cracked Fearless chest print on a acid washed one side brashed fabric's body. Oversized fit with a dropped shoulder.", ["Model usually wears size L", "Fits true to size.", "Model height: 6 ft 2 in (183 cm).", "Chest: 40 in (97 cm).", "Shoulder: 18.5 in (47 cm)."], ["men", "hoodie"], [["M", 10], ["L", 10], ["XL", 10], ["2XL", 10]]],
    ["fearless-oversized-hoodie-washed-emerald-green", "Fearless Oversized Hoodie – Washed Emerald Green", 5, "Cracked Fearless chest print on a acid washed one side brashed fabric's body. Oversized fit with a dropped shoulder.", ["Model usually wears size L", "Fits true to size.", "Model height: 6 ft 2 in (183 cm).", "Chest: 40 in (97 cm).", "Shoulder: 18.5 in (47 cm)."], ["men", "hoodie"], [["M", 10], ["L", 10], ["XL", 10], ["2XL", 10]]],
    ["fearless-oversized-hoodie-washed-emerald-green-copy", "Fearless Oversized Hoodie – Solid Black", 4, "Cracked Fearless chest print on a acid washed one side brashed fabric's body. Oversized fit with a dropped shoulder.", ["Model usually wears size L", "Fits true to size.", "Model height: 6 ft 2 in (183 cm).", "Chest: 40 in (97 cm).", "Shoulder: 18.5 in (47 cm)."], ["men", "hoodie"], [["M", 10], ["L", 10], ["XL", 10], ["2XL", 10]]],
    ["fearless-oversized-hoodie-white", "Fearless Oversized Hoodie – White", 4, "Cracked Fearless by nature print on a white one side brushed fabric body, front and back. Oversized fit with a dropped shoulder.", ["Model usually wears size L", "Fits true to size.", "Model height: 6 ft 2 in (183 cm).", "Chest: 40 in (97 cm).", "Shoulder: 18.5 in (47 cm)."], ["men", "hoodie"], [["M", 10], ["L", 10], ["XL", 10], ["2XL", 10]]],
    ["fearless-oversized-hoodie-solid-black-copy", "RVCHL Dual Strike Overized Hoodie - Solid White", 6, "The RVCHL Dual Strike Oversized Hoodie combines bold streetwear aesthetics with premium one side brush fabric's.", ["Model usually wears size L", "Fits true to size.", "Model height: 6 ft 2 in (183 cm).", "Chest: 40 in (97 cm).", "Shoulder: 18.5 in (47 cm)."], ["men", "hoodie"], [["M", 10], ["L", 10], ["XL", 10], ["2XL", 10]]],
    ["rvchl-dual-strike-overized-hoodie-solid-black", "RVCHL Dual Strike Overized Hoodie - Solid Black", 5, "The RVCHL Dual Strike Oversized Hoodie combines bold streetwear aesthetics with premium one side brush fabric's.", ["Model usually wears size L", "Fits true to size.", "Model height: 6 ft 2 in (183 cm).", "Chest: 40 in (97 cm).", "Shoulder: 18.5 in (47 cm)."], ["men", "hoodie"], [["M", 9], ["L", 10], ["XL", 10], ["2XL", 10]]],
    ["rvchl-dual-strike-overized-hoodie-solid-coffee", "RVCHL Dual Strike Overized Hoodie - Solid Coffee", 6, "The RVCHL Dual Strike Oversized Hoodie combines bold streetwear aesthetics with premium one side brush fabric's.", ["Model usually wears size L", "Fits true to size.", "Model height: 6 ft 2 in (183 cm).", "Chest: 40 in (97 cm).", "Shoulder: 18.5 in (47 cm)."], ["men", "hoodie"], [["M", 10], ["L", 10], ["XL", 10], ["2XL", 10]]],
    ["rvchl-dual-strike-overized-hoodie-solid-burgundy", "RVCHL Dual Strike Overized Hoodie - Solid Burgundy", 5, "The RVCHL Dual Strike Oversized Hoodie combines bold streetwear aesthetics with premium one side brush fabric's.", ["Model usually wears size L", "Fits true to size.", "Model height: 6 ft 2 in (183 cm).", "Chest: 40 in (97 cm).", "Shoulder: 18.5 in (47 cm)."], ["men", "hoodie", "the-house"], [["M", 10], ["L", 10], ["XL", 10], ["2XL", 10]]]
  ];
  // Photo file names when they differ from the slug (front first, back second)
  var HOODIE_PHOTOS = { "knight-slayer-overized-hoodie-solid-white": "ks-hoodie-white", "knight-slayer-overized-hoodie-solid-deep-maroon": "ks-hoodie-deep-maroon", "knight-slayer-overized-hoodie-solid-coffee": "ks-hoodie-coffee" };
  HOODIES.forEach(function (r, i) {
    products.push({
      id: "prd_" + r[0].replace(/-/g, "_"), slug: r[0], sku: "RV-HOD-" + (i + 1), status: "published",
      name: r[1], color: "", hex: "#2b2c2e", price: 1450, comparePrice: null, description: r[3], details: r[4].slice(),
      images: photos(HOODIE_PHOTOS[r[0]] || r[0], r[2]), sizeGuide: "", sizeChartId: HOODIE_CHART.id,
      categoryIds: r[5].map(function (s) { return "cat_" + s.replace(/-/g, "_"); }), isNew: true, featured: true, trackStock: true, stock: 0,
      attributes: [{ name: "Size", values: r[6].map(function (v) { return v[0]; }) }],
      variants: r[6].map(function (v) { return { id: "var_h" + i + "_" + v[0].toLowerCase(), sku: "RV-HOD-" + (i + 1) + "-" + v[0], options: { Size: v[0] }, price: null, stock: v[1] }; }),
      createdAt: Date.UTC(2026, 11, 1) + i * 36e5, updatedAt: Date.UTC(2026, 11, 1) + i * 36e5
    });
  });

  // ---------------------------------------------------------------------------
  // Settings
  // ---------------------------------------------------------------------------
  var settings = {
    store: {
      name: "Ravelle", legalName: "Ravelle – A Life Style Brand", tagline: "Designed for presence, not attention.",
      email: "ravelleclothingbd@gmail.com", phone: "+880 1XXX-XXXXXX", whatsapp: "",
      address: "Dhaka, Bangladesh", hours: "Saturday to Thursday, 10am to 8pm",
      tradeLicense: "TRAD/DNCC/XXXXXX/2026", tin: "XXXXXXXXXXXX", dbid: "XXXXXXXXXX", bin: "", website: "https://ravellebd.com"
    },
    social: { facebook: "https://www.facebook.com/profile.php?id=61590338530147", instagram: "https://www.instagram.com/ravellebd/", tiktok: "", youtube: "" },
    seo: { title: "Oversized Hoodies, T-shirts & Baggy Trousers in Bangladesh | Ravelle", description: "Shop Ravelle oversized hoodies, sweatshirts, jackets, T-shirts and baggy trousers, designed in Dhaka. Cash on delivery all over Bangladesh." },
    shipping: {
      zones: [
        { id: "inside-dhaka", name: "Inside Dhaka", fee: 70, days: "1–3 days" },
        { id: "dhaka-sub", name: "Dhaka Sub Area", fee: 100, days: "2–4 days" },
        { id: "outside-dhaka", name: "Outside Dhaka", fee: 130, days: "3–5 days" }
      ],
      freeOver: 0, processing: "Orders are confirmed by phone and packed within 24 hours."
    },
    payments: { cod: true, sslcommerz: { enabled: true, sandbox: true, storeId: "" } },
    chat: { enabled: true, title: "Ravelle", greeting: "Hi! Ask us anything about sizes, delivery or your order.",
      autoReply: true, autoReplyText: "Thanks for your message. We usually reply within a few minutes during store hours." },
    lowStock: 5,
    announcement: "Cash on delivery all over Bangladesh"
  };

  // ---------------------------------------------------------------------------
  // Pages. Text uses a light Markdown: "## " headings, "- " lists, **bold**.
  // ---------------------------------------------------------------------------
  var pages = {
    home: {
      hero: {
        line1: "Designed for presence,", lead: "not", accent: "attention!",
        cta1: "Shop now", cta1Link: "#shop", cta2: "Explore the House", cta2Link: "#category/men",
        image: "assets/img/home/h-hero-hoodie.webp", imageAlt: "Model in the white Fearless oversized hoodie and a grey beanie"
      },
      tryLook: {
        title: "Try the Look.", sub: "Eleven looks, styled head to toe. Tap a look to see the pieces.", panelTitle: "In this look", totalTitle: "Complete the look", cta: "Add full look to bag",
        looks: [
          { name: "Knight Slayer Maroon", image: "assets/img/home/look-20.webp", imageAlt: "Model in the Knight Slayer oversized hoodie in deep maroon, seen from the back with the black Claw baggy trouser", products: "knight-slayer-overized-hoodie-solid-deep-maroon, claw-baggy-trouser-black" },
          { name: "Duel Sttrike Hoodie", image: "assets/img/home/look-15.webp", imageAlt: "Model in the RVCHL Dual Strike oversized hoodie in burgundy, seen from the back with blue baggy jeans", products: "rvchl-dual-strike-overized-hoodie-solid-burgundy, baggy-trouser-black" },
          { name: "Fearless", image: "assets/img/home/look-16.webp", imageAlt: "Model in the Fearless oversized hoodie in washed emerald green with the black baggy trouser", products: "fearless-oversized-hoodie-washed-emerald-green, baggy-trouser-black" },
          { name: "Knight Slayer White", image: "assets/img/home/look-21.webp", imageAlt: "Model walking in the Knight Slayer oversized hoodie in white with black baggy trousers", products: "knight-slayer-overized-hoodie-solid-white" },
          { name: "Duel Sttrike Hoodie", image: "assets/img/home/look-18.webp", imageAlt: "Model in the RVCHL Dual Strike oversized hoodie in coffee, seen from the back with blue baggy jeans", products: "rvchl-dual-strike-overized-hoodie-solid-coffee, baggy-trouser-black" },
          { name: "Paradox", image: "assets/img/home/look-8.webp", imageAlt: "Model in the Paradox oversized T-shirt in cream with the black baggy trouser", products: "paradox-oversized-t-shirt-cream, baggy-trouser-black" },
          { name: "Dual Strike Sweatshirt", image: "assets/img/home/look-22.webp", imageAlt: "Model in the black RVCHL Dual Strike oversized sweatshirt, seen from the back with black jeans", products: "rvchl-dual-strike-oversized-sweatshirt-black" },
          { name: "Knight Slayer", image: "assets/img/home/look-17.webp", imageAlt: "Model in the Knight Slayer oversized hoodie in black with black track trousers", products: "knight-slayer-overized-hoodie-solid-black" },
          { name: "RVCHL Blue", image: "assets/img/home/look-11.webp", imageAlt: "Model in the RVCHL oversized T-shirt in ocean blue, seen from the back with the black baggy trouser", products: "rvchl-oversized-t-shirt-ocean-blue, baggy-trouser-black" },
          { name: "Dual Strike Black", image: "assets/img/home/look-19.webp", imageAlt: "Model in the RVCHL Dual Strike oversized hoodie in black, seen from the back with blue baggy jeans", products: "rvchl-dual-strike-overized-hoodie-solid-black, baggy-trouser-black" },
          { name: "Fearless Blue", image: "assets/img/home/look-12.webp", imageAlt: "Model in the Fearless oversized T-shirt in ocean blue with the black baggy trouser", products: "fearless-oversized-t-shirt-ocean-blue, baggy-trouser-black" }
        ]
      },
      house: {
        eyebrow: "New in", titleStart: "Trendy", accent: "oversized", titleEnd: "items.", linkLabel: "Shop all →", link: "#category/men",
        card1: { image: "assets/img/home/h-hoodie-cat-full.webp", meta: "Shop hoodies →", title: "Oversized\nHoodie", link: "#category/hoodie" },
        card2: { image: "assets/img/home/h-trouser-cat-full.webp", meta: "Shop trousers →", title: "Baggy\nTrouser", link: "#category/trouser" }
      },
      poster: {
        kicker: "Up to 31% off", title: "Winter deals\non every fit", cta: "Shop the sale", ctaLink: "#on-sale",
        image: "assets/img/home/h-poster-street.webp", imageAlt: "Two models in Fearless oversized T-shirts, black and ocean blue, with black star baggy trousers on a city street",
        marqueeTop: "WINTER DEALS ON EVERY FIT", marqueeBottom: "OWN THE STREET"
      },
      arrivals: {
        titleStart: "Fresh fits for your", accent: "next", titleEnd: "move!",
        // Tabs under the heading. Category is a category slug (t-shirt, half-shirt, full-shirt, trouser,
        // polo...) or top-selling; join several slugs with commas. Clear a label to hide its tab.
        tabs: [
          { label: "Hoodie", category: "hoodie" },
          { label: "Sweat Shirt", category: "sweat-shirt" },
          { label: "Jacket", category: "jacket" },
          { label: "T-Shirt", category: "t-shirt" },
          { label: "Top Selling", category: "top-selling" }
        ]
      },
      lookbook: {
        marqueeBack: "WINTER 26/27 · LAYER UP", marqueeFront: "STAY WARM",
        looks: [
          { image: "assets/img/home/lb-4.webp", name: "Fearless hoodie\nBlack" },
          { image: "assets/img/home/lb-5.webp", name: "Experimental hoodie\nDrop 3" },
          { image: "assets/img/home/lb-6.webp", name: "Dual Strike hoodie\nBlack" }
        ]
      },
      categories: { eyebrow: "Shop men" },
      footer: { tagline: "Designed for presence,\nnot attention.", newsletter: "Your email for drop alerts" }
    },
    about: {
      eyebrow: "About us", title: "Own your style.", accent: "Define", titleEnd: "your identity.",
      intro: "Ravelle is a lifestyle brand from Dhaka, built for people who dress for themselves.",
      image: "assets/img/about.webp", imageAlt: "Two models in Fearless oversized T-shirts, black and blue, with black star baggy trousers",
      storyTitle: "Our story",
      story: "Ravelle blends modern streetwear with classic polish. We make everyday staples and bolder statement pieces that feel good, last long and look like you.\n\nEvery piece starts with fabric. We cut heavyweight cotton into relaxed, oversized shapes, then finish them with washes and prints that age well. The result works for a long day in the city and still looks considered at night.\n\nOur goal is simple: make contemporary fashion more expressive, more accessible and more meaningful for people who want to stand out on their own terms.",
      values: [
        { title: "Quality first", text: "Heavyweight fabrics, reinforced seams and washes tested to hold their colour." },
        { title: "Made to be worn", text: "Relaxed fits for real days in Dhaka heat, not just photos." },
        { title: "Honest service", text: "Cash on delivery, easy exchanges and real people on the other end of the chat." }
      ],
      companyTitle: "Company details",
      companyText: "Ravelle is a registered business in Bangladesh. These are our official details.",
      closing: "Welcome to Ravelle."
    },
    contact: {
      eyebrow: "Contact us", title: "Talk to", accent: "us",
      intro: "Questions about sizes, an order or a collaboration? Send a message, chat with us or call during store hours.",
      formTitle: "Send a message", formNote: "We reply within one working day.",
      image: "assets/img/c-blue.webp"
    },
    // Home page popup banner (Admin › Popup banner): shows 2 seconds after the home page opens, once per visit
    popup: {
      enabled: true, delay: 2, image: "assets/img/home/h-popup-winter.webp", mobileImage: "", imageAlt: "Three models from the back in the Fearless hoodie in grey, the RVCHL hoodie in maroon and a black RVCHL sweatshirt",
      eyebrow: "Winter 26/27", title: "Winter\nhoodie sale", text: "Oversized hoodies for the cold days. Cash on delivery all over Bangladesh.",
      buttonText: "Shop hoodies", buttonLink: "#category/hoodie", version: 2
    },
    // Store locations: shops are grouped by district, in the order set in districtOrder (Admin › Pages › Store locations)
    stores: {
      eyebrow: "Store locations", title: "Find a", accent: "Ravelle", titleEnd: "store.",
      intro: "Try the fit in person. Every store carries the latest drops.",
      emptyText: "We have no shops yet, you can order online.",
      districtOrder: [],
      shops: []
    },
    franchise: {
      eyebrow: "Franchise", title: "Open a", accent: "Ravelle", titleEnd: "store.",
      intro: "Bring Ravelle to your city. We give you the brand, the stock and the support. You run the store.",
      points: [
        { title: "Proven products", text: "Our best-selling oversized tees, shirts and trousers, restocked every month." },
        { title: "Full support", text: "Store design, staff training, launch marketing and our order system from day one." },
        { title: "Shared growth", text: "Online orders from your area can be picked up and exchanged at your store." }
      ],
      pdfTitle: "Franchise guide", pdfText: "Rules, investment, store requirements and how the franchise system works.", pdf: "",
      formTitle: "Request a franchise", formNote: "Tell us about you and your location, and pick a time to meet. We reply within two working days.",
      storiesTitle: "From our franchise partners",
      stories: []
    },
    terms: {
      title: "Terms & conditions", updated: "28 October 2026",
      intro: "Please read these terms carefully before using ravellebd.com. By using the website or placing an order, you agree to them.",
      body: "## 1. Definitions\n- **\"Ravelle\", \"we\", \"us\"** means Ravelle – A Life Style Brand, Dhaka, Bangladesh, which operates this website.\n- **\"Customer\", \"you\"** means anyone who visits the website or places an order.\n- **\"Products\"** means the clothing and accessories sold on this website.\n\n## 2. Using the website\n- You must be at least 18 years old, or use the website with a parent or guardian's permission.\n- You agree to give true and complete information when you place an order.\n- You must not misuse the website, try to break its security, or copy its content for commercial use.\n\n## 3. Products and prices\n- We show product colours as accurately as we can. Screens differ, so the actual colour may vary slightly.\n- All prices are in Bangladeshi Taka (৳) and include VAT where it applies. Delivery charges are shown at checkout.\n- We may change prices or end offers at any time. The price you pay is the price shown when you place the order.\n\n## 4. Orders\n- After you place an order, we call or message you to confirm it. An order is accepted once we confirm it.\n- We may cancel an order if a product is out of stock, the price was shown wrongly, or we can't verify the order. If you paid online, we refund you in full.\n\n## 5. Payment\n- You can pay cash on delivery, or online by card, mobile banking or internet banking through SSLCOMMERZ.\n- Online payments are processed by SSLCOMMERZ. We never see or store your card details.\n\n## 6. Delivery\nDelivery times and charges are explained in our [Delivery policy](#delivery).\n\n## 7. Returns, exchanges and refunds\nYou can exchange or return products as explained in our [Return & refund policy](#refund).\n\n## 8. Intellectual property\nAll content on this website, including designs, logos, photos and text, belongs to Ravelle. You may not use it without our written permission.\n\n## 9. Limitation of liability\nWe are not responsible for indirect losses arising from the use of this website. Nothing in these terms limits your rights under the Consumer Rights Protection Act, 2009.\n\n## 10. Governing law\nThese terms are governed by the laws of Bangladesh. Disputes are handled by the courts of Dhaka.\n\n## 11. Changes\nWe may update these terms. The date at the top shows the latest version.\n\n## 12. Contact\nQuestions about these terms? Visit our [Contact page](#contact)."
    },
    privacy: {
      title: "Privacy policy", updated: "28 October 2026",
      intro: "Your privacy matters to us. This policy explains what we collect when you use ravellebd.com, how we use it and how we keep it safe.",
      body: "## 1. Information we collect\n- **Order details:** your name, phone number, email, delivery address and the products you buy.\n- **Messages:** what you send through the contact form or chat.\n- **Usage data:** pages you visit and products you view, collected without your name.\n\n## 2. How we use it\n- To confirm, deliver and support your orders.\n- To reply to your messages and chats.\n- To improve the website and our products.\n- To send offers, only if you sign up for them. You can unsubscribe at any time.\n\n## 3. Payment security\n- Online payments are processed by **SSLCOMMERZ**, a payment gateway licensed by Bangladesh Bank and certified to PCI DSS.\n- Card numbers, PINs and mobile banking passwords are entered on SSLCOMMERZ's secure page, not on our website. We never see or store them.\n- Our website uses HTTPS encryption, so everything you send to us is encrypted on the way.\n- We only receive the payment result and a transaction reference, which we keep with your order.\n\n## 4. Cookies\n- **Essential cookies and storage** keep your bag, saved items and checkout working. The website can't work without them.\n- **Analytics** counts visits and product views so we know what people like. It does not identify you.\n- You can delete or block cookies in your browser settings. If you block essential storage, your bag may not be saved.\n- We do not use cookies for third-party advertising.\n\n## 5. Sharing your information\n- We share your name, phone and address with our delivery partners so they can deliver your order.\n- We share payment details with SSLCOMMERZ to process online payments.\n- We never sell your personal information.\n\n## 6. How long we keep it\nWe keep order records for as long as the law requires for tax and accounting. You can ask us to delete other information at any time.\n\n## 7. Your rights\nYou can ask to see, correct or delete your personal information. Contact us through the [Contact page](#contact).\n\n## 8. Children\nOur website is not meant for children under 13, and we don't knowingly collect their information.\n\n## 9. Changes\nWe may update this policy. The date at the top shows the latest version."
    },
    refund: {
      title: "Return & refund policy", updated: "28 October 2026",
      intro: "Not the right fit? You can exchange or return your order. Here is how it works and how long each step takes.",
      body: "## Timeline at a glance\n- **Within 3 days of delivery:** report a damaged, defective or wrong item.\n- **Within 7 days of delivery:** request an exchange or return.\n- **Within 3 working days:** we check the returned item.\n- **Within 7–10 working days:** we send your refund after approval.\n\n## How to request a return or exchange\n1. Contact us through chat, the [Contact page](#contact) or by phone with your order number.\n2. Tell us the item, the reason and, for damaged items, send a photo.\n3. We confirm the request and arrange a pickup, or give you the return address.\n4. Pack the item unused, unwashed, with its tags and original packaging.\n5. Once we receive and check it, we send the exchange or refund.\n\n## Exchanges\n- You can exchange for another size or colour of the same price once per order, if it is in stock.\n- Exchange delivery is free if the mistake was ours. Otherwise the normal delivery charge applies.\n\n## Refunds\n- **Online payments** are refunded to the same card, mobile wallet or bank account through SSLCOMMERZ.\n- **Cash on delivery** orders are refunded by bKash, Nagad or bank transfer.\n- Your bank or wallet may take a few extra days to show the money.\n- Delivery charges are not refundable unless the item was damaged, defective or wrong.\n\n## You may not get a refund if\n- The request is made more than 7 days after delivery.\n- The item has been worn, washed, altered or damaged after delivery.\n- Tags or original packaging are missing.\n- The item was bought on clearance or marked final sale.\n\n## Cancelling an order\nYou can cancel any time before the order is shipped. Online payments for cancelled orders are refunded in full within 7–10 working days."
    },
    delivery: {
      title: "Delivery policy", updated: "28 October 2026",
      intro: "We deliver all over Bangladesh through trusted courier partners. Here are the charges, times and steps.",
      body: "## Delivery times and charges\n- **Inside Dhaka:** 1–3 days · ৳70\n- **Dhaka Sub Area** (Savar, Gazipur, Narayanganj, Keraniganj): 2–4 days · ৳100\n- **Outside Dhaka:** 3–5 days · ৳130\n\nTimes are counted from when we confirm your order and may be longer during holidays, strikes or bad weather.\n\n## How delivery works\n1. **Order placed:** you get an order number on screen.\n2. **Confirmation:** we call or message you within 24 hours to confirm.\n3. **Packed and shipped:** we hand your parcel to the courier and share the tracking details.\n4. **Delivered:** the courier calls you before arriving. For cash on delivery, pay the rider when you receive the parcel.\n\n## Checking your parcel\nPlease check your parcel in front of the rider. If anything is damaged or wrong, tell the rider and contact us within 3 days.\n\n## If delivery fails\nIf we can't reach you after three tries, the parcel comes back to us and the order is cancelled. Online payments are refunded minus the delivery charge.\n\n## Tracking your order\nUse [Track order](#track) with your order number and phone number to see the latest status."
    }
  };

  // ---------------------------------------------------------------------------
  // Menus
  // ---------------------------------------------------------------------------
  var catLink = function (slug, label) { return { id: "mi_" + slug, label: label, url: "#category/" + slug, children: [] }; };
  var menus = {
    header: [
      { id: "mi_shop", label: "Shop", url: "#shop", image: "assets/img/menu-shop.webp", children: [
        { id: "mi_all", label: "All products", url: "#shop", children: [] },
        { id: "mi_new", label: "New in", url: "#new-in", children: [] },
        { id: "mi_sale2", label: "On sale", url: "#on-sale", children: [] }
      ] },
      { id: "mi_men", label: "Men", url: "#category/men", image: "assets/img/menu-men.webp", children: [
        catLink("jacket", "Jacket"), catLink("sweat-shirt", "Sweat shirt"), catLink("hoodie", "Hoodie"),
        catLink("t-shirt", "T-shirt"), catLink("polo", "Polo"), catLink("half-shirt", "Half shirt"),
        catLink("full-shirt", "Full shirt"), catLink("trouser", "Trouser"), catLink("denim-pant", "Denim pant")
      ] },
      { id: "mi_women", label: "Women", url: "#category/women", children: [] },
      { id: "mi_newin", label: "New in", url: "#new-in", children: [] },
      { id: "mi_sale", label: "On sale", url: "#on-sale", children: [] }
    ],
    footer: [
      { id: "fc_shop", title: "Shop", items: [
        { id: "f1", label: "Men", url: "#category/men", children: [] }, { id: "f2", label: "Women", url: "#category/women", children: [] },
        { id: "f3", label: "The House", url: "#category/the-house", children: [] }, { id: "f4", label: "New in", url: "#new-in", children: [] },
        { id: "f5", label: "On sale", url: "#on-sale", children: [] }
      ] },
      { id: "fc_company", title: "Company", items: [
        { id: "f6", label: "About us", url: "#about", children: [] }, { id: "f7", label: "Contact us", url: "#contact", children: [] },
        { id: "f8", label: "Track order", url: "#track", children: [] }, { id: "f9", label: "Saved items", url: "#saved", children: [] },
        { id: "f_stores", label: "Store locations", url: "#store-locations", children: [] }, { id: "f_franchise", label: "Franchise", url: "#franchise", children: [] }
      ] },
      { id: "fc_policies", title: "Policies", items: [
        { id: "f10", label: "Terms & conditions", url: "#terms", children: [] }, { id: "f11", label: "Privacy policy", url: "#privacy", children: [] },
        { id: "f12", label: "Return & refund policy", url: "#refund", children: [] }, { id: "f13", label: "Delivery policy", url: "#delivery", children: [] }
      ] }
    ]
  };

  var coupons = [
    { id: "cpn_welcome", code: "WELCOME10", type: "percent", value: 10, minOrder: 1000, maxUses: 0, maxDiscount: 300, used: 0,
      startsAt: null, endsAt: null, active: true, description: "10% off your first order", createdAt: T0 }
  ];

  return {
    version: 2, settings: settings, categories: categories, attributes: attributes, products: products, sizeCharts: [HOODIE_CHART],
    pages: pages, menus: menus, coupons: coupons, counters: { order: 1000 }
  };
});
