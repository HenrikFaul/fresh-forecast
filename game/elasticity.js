/*
 * Fresh Forecast / LÉDA — price elasticity + catalogue price linking
 * ===================================================================
 * Single source of truth for shelf prices and price response.
 *
 *   <script src="catalog-data.js"></script>
 *   <script src="elasticity.js"></script>   <!-- before catalog-ui/app -->
 *   <script src="catalog-ui.js"></script>
 *
 * window.FF_PRICE = {
 *   levelPct,                  // live getter: uniform store price level, %
 *   overrides,                 // live object {productId: absolute Ft price}
 *   effectivePrice(product),   // override ?? round(base * (1+levelPct/100))
 *   categoryElasticity,        // callable map: FF_PRICE.categoryElasticity('dairy')
 *                              //   === FF_PRICE.categoryElasticity.dairy === -0.59
 *   demandChangePct(product, pct, opts),  // expected demand change, %
 *   setLevelPct(pct), setOverride(id, ftOrNull), clearOverrides(), reset(),
 *   onChange(fn) -> unsubscribe, priceChangePct(product),
 *   productElasticity(product), categoryDemandChangePct(cat, pct),
 *   footfallChangePct(levelPct, promo), promoDecomposition(product, discPct),
 *   substitutionEffects(product, pct), demandForecast(product, pct, opts),
 *   SOURCES, PARAMS, CATEGORY_ELASTICITY, DEPT_ELASTICITY
 * }
 * State persists in localStorage ('ff-price-v1'); every change fires
 * onChange listeners and a window 'ff-price-change' CustomEvent, so the
 * Live Store slider, the catalogue and the brain all read the same prices.
 *
 * SCIENCE (full citations in SOURCES / PRICE_ELASTICITY.md)
 * ----------------------------------------------------------
 * Two different elasticities must not be conflated:
 *  1. CATEGORY (primary) elasticity — whole category/store gets dearer,
 *     shoppers can only consume less or leave. Food is inelastic:
 *     Andreyeva et al. (2010, 160 US studies) mean |eps| 0.27–0.81
 *     (eggs .27, cheese .44, milk .59, cereals .60, dairy .65,
 *     fruit .70, meats .68–.75, soft drinks .79); Green et al. (2013,
 *     BMJ meta-regression, 136 studies/162 countries) high-income
 *     cereals -0.43, meat -0.60, with larger responses in poorer
 *     countries/households — Hungary is calibrated slightly above the
 *     high-income means (KSH: food CPI +27.6% in 2022, +25.6% in 2023;
 *     food-store sales volume -10.3% y/y in Mar 2023 — price salience
 *     is high, cf. Éliás 2024 on KSH data).
 *  2. SKU/BRAND (secondary) elasticity — one product gets dearer while
 *     substitutes do not, so switching adds to the response: Bijmolt,
 *     van Heerde & Pieters (2005) meta-analysis of 1,851 elasticities:
 *     mean -2.62, median -2.22 (Tellis 1988: -1.76). A discounter's
 *     own-label shelf has fewer close brand substitutes than the
 *     branded categories in that literature, so SKU eps here =
 *     category eps x 2.0 (relative product factor from the catalogue),
 *     capped at the Bijmolt mean -2.62.
 * Reference-price asymmetry: demand reacts more to increases above the
 * reference price than to equal decreases (Putler 1992 eggs: -0.78 vs
 * -0.33; Hardie, Johnson & Fader 1993 loss-aversion ratio ~2), but
 * Bell & Lattin find little general asymmetry once heterogeneity is
 * controlled, and stockpiling works the other way — so a moderated
 * asymmetry is used: x1.25 on increases, x0.85 on decreases.
 * Promotions: van Heerde, Gupta & Wittink (2003) — only ~33% of the
 * unit-sales bump is brand switching; ~67% is primary demand split
 * between purchase acceleration/stockpiling and extra consumption.
 * Nijs et al. (2001, 560 Dutch supermarket categories): short-run
 * category promo elasticity mean 2.21 / median 1.75, dissipating over
 * ~10 weeks, long-run effect ~zero (post-promo dip / borrowed volume).
 * Footfall: no single canonical estimate; trips respond to the store
 * price image, which shoppers form from a narrow set of known-value
 * items (milk, bread, eggs, bananas). Modelled as eps = -0.55 on the
 * uniform level (between category demand ~-0.6 and a pure trip
 * response), asymmetric, +12% for a promoted week. This replaces the
 * old ad-hoc -1.8 footfall elasticity (1 - 0.018*pct), which implied
 * a -20% price level would raise footfall 36% — far outside the
 * literature for a whole-store level change.
 */
(function (global) {
  'use strict';

  /* Category (primary) own-price elasticities. Negative = demand falls
   * when price rises. |eps| < 1 inelastic (staples), > 1 elastic
   * (discretionary / postponable). Basis per row in PRICE_ELASTICITY.md. */
  var CATEGORY_ELASTICITY = {
    fresh:     -0.64,  // fruit .70 / vegetables .58 (Andreyeva)
    bakery:    -0.50,  // cereals .60 US, .43 high-income (Green) -> HU mid
    dairy:     -0.59,  // milk .59, dairy .65, cheese .44 (Andreyeva)
    meat:      -0.72,  // beef .75 pork .72 poultry .68; Green high-inc .60
    frozen:    -0.85,  // convenience + storable: between meat and soft drinks
    processed: -0.62,  // mixed grocery, near dairy/cereals
    chilled:   -0.68,  // convenience meals; food-away-from-home .81 discounted
    drinks:    -0.79,  // soft drinks .79, juice .76 (Andreyeva)
    dry:       -0.48,  // pantry staples; cereals/fats-oils .48-.60
    sweets:    -0.45,  // sugars & sweets .34 category-level (Andreyeva);
                       // SKU-level is far more elastic via switching
    household: -0.55,  // non-food necessities
    nonfood:   -1.10,  // discretionary, postponable
    parkside:  -1.45   // DIY durables: most postponable line in the store
  };
  /* Live Store departments (brain.js) mapped onto catalogue categories.
   * 'promo' is the promoted endcap: Nijs et al. median category promo
   * elasticity 1.75. Keep in sync with DEPT_ELASTICITY in brain.js
   * (tests/elasticity.test.mjs asserts equality). */
  var DEPT_ELASTICITY = {
    produce: CATEGORY_ELASTICITY.fresh,
    bakery:  CATEGORY_ELASTICITY.bakery,
    dairy:   CATEGORY_ELASTICITY.dairy,
    meat:    CATEGORY_ELASTICITY.meat,
    frozen:  CATEGORY_ELASTICITY.frozen,
    drinks:  CATEGORY_ELASTICITY.drinks,
    promo:   -1.75
  };
  /* Mean catalogue product.elasticity per category (501 SKUs, measured
   * 2026-12-20). Used only as a RELATIVE factor: a SKU the catalogue
   * marks more elastic than its category peers keeps that ranking. */
  var CATALOG_MEAN_ELASTICITY = {
    fresh: -1.13, bakery: -1.24, dairy: -1.03, meat: -1.21, frozen: -1.32,
    processed: -1.13, chilled: -1.07, drinks: -1.19, dry: -0.98,
    sweets: -1.42, household: -0.92, nonfood: -1.29, parkside: -1.56
  };
  /* Cross-price (substitution) elasticities: demand change in the target
   * category per +1% price in the source category. Small positives —
   * Cornelsen et al. (2015) find cross effects varied and often modest
   * next to own-price effects. Visit-level cannibalisation in the brain
   * is stronger than consumption-level substitution. */
  var SUBSTITUTES = {
    fresh:     { frozen: 0.14, processed: 0.05 },
    bakery:    { dry: 0.08, dairy: 0.04 },
    dairy:     { chilled: 0.08, drinks: 0.05, bakery: 0.04 },
    meat:      { frozen: 0.16, processed: 0.12, chilled: 0.08 },
    frozen:    { fresh: 0.10, processed: 0.10, meat: 0.08 },
    processed: { dry: 0.10, frozen: 0.08, chilled: 0.06 },
    chilled:   { processed: 0.10, frozen: 0.08, dairy: 0.05 },
    drinks:    { dairy: 0.04, sweets: 0.03 },
    dry:       { processed: 0.08, bakery: 0.06 },
    sweets:    { drinks: 0.05, bakery: 0.04 },
    household: { nonfood: 0.05 },
    nonfood:   { household: 0.05, parkside: 0.06 },
    parkside:  { nonfood: 0.08 }
  };

  var PARAMS = {
    skuSwitchMultiplier: 2.0,     // category -> SKU (switching), see header
    skuElasticityCap: -2.62,      // Bijmolt et al. mean brand elasticity
    lossAversionUp: 1.25,         // eps multiplier, price above reference
    gainFactorDown: 0.85,         // eps multiplier, price below reference
    footfallElasticity: -0.55,    // trips vs uniform store price level
    promoFootfallLift: 0.12,      // +12% trips in a promoted week
    promoSalience: 1.15,          // display/feature beyond the price cut
    promoSwitchingShare: 0.33,    // van Heerde et al. unit-sales decomposition
    levelMinPct: -50, levelMaxPct: 50
  };

  var SOURCES = [
    { cite: 'Andreyeva, Long & Brownell (2010), Am J Public Health 100(2):216–222 — 160 studies; food category |ε| 0.27–0.81 (soft drinks .79, meats .68–.75, dairy .65, milk .59, cereals .60, cheese .44, sweets .34, eggs .27)',
      url: 'https://pmc.ncbi.nlm.nih.gov:443/articles/PMC2804646/' },
    { cite: 'Green et al. (2013), BMJ 346:f3703 — meta-regression, 136 studies / 162 countries; high-income cereals −0.43, meat −0.60; poorer households/countries respond more',
      url: 'https://pubmed.ncbi.nlm.nih.gov/23775799/' },
    { cite: 'Cornelsen et al. (2015), Health Economics 24(12):1548–1559 — global own- and cross-price elasticities; cross effects varied, often modest vs own-price',
      url: 'https://doi.org/10.1002/hec.3107' },
    { cite: 'Bijmolt, van Heerde & Pieters (2005), J Marketing Research 42(2):141–156 — 1,851 brand/SKU elasticities, mean −2.62, median −2.22 (switching included)',
      url: 'https://research.rug.nl/en/publications/new-empirical-generalizations-on-the-determinants-of-price-elasti' },
    { cite: 'van Heerde, Gupta & Wittink (2003), J Marketing Research 40(4):481–491 — ~33% of promo unit bump is brand switching; ~67% stockpiling/acceleration + extra consumption',
      url: 'https://research.rug.nl/en/publications/is-75-of-the-sales-promotion-bump-due-to-brand-switching-no-only-' },
    { cite: 'Nijs, Dekimpe, Steenkamp & Hanssens (2001), Marketing Science 20(1):1–22 — 560 categories; short-run promo category elasticity mean 2.21 / median 1.75, dissipates ~10 weeks, long-run ≈ 0',
      url: 'https://econpapers.repec.org/article/inmormksc/v_3a20_3ay_3a2001_3ai_3a1_3ap_3a1-22.htm' },
    { cite: 'Putler (1992) / Hardie, Johnson & Fader (1993), via Tversky & Kahneman (1991) — reference-price loss aversion: response to increases ~2–2.4× decreases (moderated here; Bell & Lattin find weaker general asymmetry)',
      url: 'https://isoglu.com/insights/exhibits/isoglu-2026-what-is-loss-aversion-fig04/' },
    { cite: 'KSH (Hungarian Central Statistical Office) — food & non-alcoholic beverage CPI +27.6% (2022), +25.6% (2023), +0.8% (2024); category detail table 1.1.1.5',
      url: 'https://www.ksh.hu/stadat_files/ara/en/ara0005.html' },
    { cite: 'KSH consumer prices, Dec 2024 release — food +2.8% in 2024 after the 2022–23 shock (flour, eggs, milk still rising fastest)',
      url: 'https://www.ksh.hu/en/first-releases/far/efar2412.html' },
    { cite: 'Éliás (2024), Gazdálkodás 68(2):103–125, on KSH data — HU food prices +59% in 2022–23 vs incomes +33.2%; lower-income households cut quality/quantity first',
      url: 'https://ageconsearch.umn.edu/record/369074' },
    { cite: 'Nakamura & Steinsson (2008), Q J Economics 123(4):1415–1464 — sale prices are transient and return to the regular (reference) price; regular prices are sticky',
      url: 'https://econpapers.repec.org/article/oupqjecon/v_3a123_3ay_3a2008_3ai_3a4_3ap_3a1415-1464..htm' }
  ];

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function isNum(v) { return typeof v === 'number' && isFinite(v); }

  /* Constant-elasticity demand factor with reference-price asymmetry.
   * demandFactor(-0.59, +10) = 1.10^(-0.59*1.25) ≈ 0.932 (-6.8%). */
  function demandFactor(eps, pct) {
    if (!isNum(eps) || !isNum(pct) || pct === 0) return 1;
    var ratio = Math.max(0.05, 1 + pct / 100);
    var e = eps * (pct > 0 ? PARAMS.lossAversionUp : PARAMS.gainFactorDown);
    return Math.pow(ratio, e);
  }
  function storability(product) {
    /* 0 = eat today, 1 = pantry/freezer/DIY. Drives stockpiling share. */
    if (!product) return 0.3;
    var days = isNum(product.shelfLifeDays) ? product.shelfLifeDays : null;
    if (days != null) return clamp(Math.log10(Math.max(1, days)) / 2.6, 0, 1);
    var byCat = { fresh: 0.1, bakery: 0.08, dairy: 0.25, meat: 0.3, frozen: 0.85,
      processed: 0.7, chilled: 0.3, drinks: 0.65, dry: 0.9, sweets: 0.7,
      household: 0.9, nonfood: 0.85, parkside: 0.95 };
    return byCat[product.category] != null ? byCat[product.category] : 0.3;
  }

  function categoryElasticityOf(cat) {
    if (cat && CATEGORY_ELASTICITY[cat] != null) return CATEGORY_ELASTICITY[cat];
    if (cat && DEPT_ELASTICITY[cat] != null) return DEPT_ELASTICITY[cat];
    return -0.6; /* unknown category: mid food value, never 0 */
  }
  /* SKU elasticity: category eps scaled by switching + the catalogue's
   * relative ranking inside its category, capped at the Bijmolt mean. */
  function productElasticity(product) {
    if (!product) return -0.6;
    var catEps = categoryElasticityOf(product.category);
    var rel = 1;
    if (isNum(product.elasticity) && CATALOG_MEAN_ELASTICITY[product.category]) {
      rel = clamp(Math.abs(product.elasticity) /
                  Math.abs(CATALOG_MEAN_ELASTICITY[product.category]), 0.6, 1.5);
    }
    return clamp(catEps * PARAMS.skuSwitchMultiplier * rel,
                 PARAMS.skuElasticityCap, -0.25);
  }

  /* Expected demand change (%) for a price change of pct%.
   * opts.scope: 'product' (default; substitutes unchanged -> switching,
   * SKU eps), 'category' (whole category moves -> category eps),
   * 'store' (uniform level -> category eps; footfall is separate).
   * opts.promo: display/feature salience on a cut. Short-run stockpiling
   * on storable lines is added for cuts (borrowed from future weeks —
   * see promoDecomposition for the split and the post-promo dip). */
  function demandChangePct(product, pct, opts) {
    opts = opts || {};
    if (pct == null) pct = product ? priceChangePct(product) : state.levelPct;
    if (!isNum(pct) || pct === 0) return 0;
    var scope = opts.scope || (product ? 'product' : 'store');
    var eps = scope === 'product' && product
      ? productElasticity(product)
      : categoryElasticityOf(product && product.category);
    var factor = demandFactor(eps, pct);
    if (pct < 0) {
      if (opts.promo) factor = 1 + (factor - 1) * PARAMS.promoSalience;
      /* stockpiling: storable lines pull future purchases forward.
       * +0.35 x storability x |cut| on top of the elasticity response,
       * capped so a -30% pantry cut cannot explode demand. */
      var stock = 0.35 * storability(product) * Math.min(30, -pct) / 100;
      factor *= 1 + stock;
    }
    return (factor - 1) * 100;
  }
  function categoryDemandChangePct(cat, pct) {
    return (demandFactor(categoryElasticityOf(cat), pct) - 1) * 100;
  }
  function footfallChangePct(levelPct, promo) {
    var pct = levelPct == null ? state.levelPct : levelPct;
    var f = demandFactor(PARAMS.footfallElasticity, pct);
    if (promo) f *= 1 + PARAMS.promoFootfallLift;
    return (f - 1) * 100;
  }
  /* Where a promo bump comes from (van Heerde et al. unit decomposition).
   * Shares sum to 1; postPromoDipPct is the borrowed volume returning as
   * a dip spread over the following weeks (Nijs: long-run ≈ 0). */
  function promoDecomposition(product, discountPct) {
    var disc = Math.abs(isNum(discountPct) ? discountPct : 20);
    var liftPct = demandChangePct(product, -disc, { scope: 'product', promo: true });
    var store = storability(product);
    var switching = PARAMS.promoSwitchingShare;
    var stockpiling = clamp(0.12 + 0.42 * store, 0.12, 0.54);
    var expansion = Math.max(0.05, 1 - switching - stockpiling);
    var tot = switching + stockpiling + expansion;
    switching /= tot; stockpiling /= tot; expansion /= tot;
    return {
      discountPct: disc, liftPct: liftPct,
      switchingShare: switching, stockpilingShare: stockpiling,
      expansionShare: expansion,
      postPromoDipPct: -liftPct * stockpiling,
      note: 'Short-run lift; stockpiled share is borrowed from future ' +
            'weeks (post-promo dip), long-run category effect ≈ 0 (Nijs et al. 2001).'
    };
  }
  /* Demand change (%) in substitute categories when this product's
   * category price moves pct%. Returns {categoryId: pctChange}. */
  function substitutionEffects(product, pct) {
    var out = {};
    if (!product || !isNum(pct)) return out;
    var subs = SUBSTITUTES[product.category] || {};
    for (var cat in subs) out[cat] = subs[cat] * pct;
    return out;
  }
  function demandForecast(product, pct, opts) {
    opts = opts || {};
    if (pct == null) pct = product ? priceChangePct(product) : state.levelPct;
    var scope = opts.scope || (product ? 'product' : 'store');
    var eps = scope === 'product' && product
      ? productElasticity(product)
      : categoryElasticityOf(product && product.category);
    var dPct = demandChangePct(product, pct, opts);
    var base = product && isNum(product.baseDemand) ? product.baseDemand : null;
    return {
      scope: scope, priceChangePct: pct, elasticity: eps,
      categoryElasticity: categoryElasticityOf(product && product.category),
      demandChangePct: dPct,
      expectedDailyDemand: base == null ? null : base * (1 + dPct / 100),
      revenueChangePct: ((1 + pct / 100) * (1 + dPct / 100) - 1) * 100,
      substitution: substitutionEffects(product, pct)
    };
  }

  /* ---------------- price state (persisted) ---------------- */
  var LS_KEY = 'ff-price-v1';
  var state = { levelPct: 0, overrides: {} };
  var listeners = [];
  function load() {
    try {
      var raw = global.localStorage && global.localStorage.getItem(LS_KEY);
      if (!raw) return;
      var saved = JSON.parse(raw);
      if (saved && isNum(saved.levelPct))
        state.levelPct = clamp(saved.levelPct, PARAMS.levelMinPct, PARAMS.levelMaxPct);
      if (saved && saved.overrides && typeof saved.overrides === 'object') {
        for (var id in saved.overrides) {
          var v = saved.overrides[id];
          if (isNum(v) && v > 0) state.overrides[id] = Math.round(v);
        }
      }
    } catch (e) { /* private mode / node: in-memory state */ }
  }
  function persist() {
    try {
      if (global.localStorage)
        global.localStorage.setItem(LS_KEY, JSON.stringify(state));
    } catch (e) { /* quota/private mode: state still works in-memory */ }
  }
  function emit(source) {
    persist();
    var snapshot = { levelPct: state.levelPct,
                     overrides: Object.assign({}, state.overrides), source: source };
    listeners.slice().forEach(function (fn) {
      try { fn(snapshot); } catch (e) { /* listener errors must not break pricing */ }
    });
    try {
      if (typeof global.dispatchEvent === 'function' &&
          typeof global.CustomEvent === 'function')
        global.dispatchEvent(new global.CustomEvent('ff-price-change',
          { detail: snapshot }));
    } catch (e) { /* non-browser host */ }
  }
  load();

  function effectivePrice(product) {
    if (!product || !isNum(product.price)) return 0;
    var ov = state.overrides[product.id];
    if (isNum(ov) && ov > 0) return Math.round(ov);
    return Math.max(1, Math.round(product.price * (1 + state.levelPct / 100)));
  }
  function priceChangePct(product) {
    if (!product || !isNum(product.price) || product.price <= 0) return 0;
    return (effectivePrice(product) / product.price - 1) * 100;
  }
  function setLevelPct(pct) {
    if (!isNum(pct)) return state.levelPct;
    var next = clamp(Math.round(pct * 10) / 10, PARAMS.levelMinPct, PARAMS.levelMaxPct);
    if (next !== state.levelPct) { state.levelPct = next; emit('level'); }
    return state.levelPct;
  }
  function setOverride(id, priceFt) {
    if (!id) return;
    if (priceFt == null || !isNum(priceFt) || priceFt <= 0) {
      if (state.overrides[id] != null) { delete state.overrides[id]; emit('override'); }
      return;
    }
    var v = Math.max(1, Math.round(priceFt));
    if (state.overrides[id] !== v) { state.overrides[id] = v; emit('override'); }
  }
  function clearOverrides() {
    if (Object.keys(state.overrides).length) { state.overrides = {}; emit('override'); }
  }
  function reset() {
    if (state.levelPct !== 0 || Object.keys(state.overrides).length) {
      state.levelPct = 0; state.overrides = {}; emit('reset');
    }
  }
  function onChange(fn) {
    if (typeof fn !== 'function') return function () {};
    listeners.push(fn);
    return function () {
      var i = listeners.indexOf(fn);
      if (i >= 0) listeners.splice(i, 1);
    };
  }

  /* categoryElasticity as a callable map (both access styles work). */
  function categoryElasticity(cat) { return categoryElasticityOf(cat); }
  Object.keys(CATEGORY_ELASTICITY).forEach(function (k) {
    categoryElasticity[k] = CATEGORY_ELASTICITY[k];
  });
  Object.keys(DEPT_ELASTICITY).forEach(function (k) {
    if (categoryElasticity[k] == null) categoryElasticity[k] = DEPT_ELASTICITY[k];
  });

  var api = {
    effectivePrice: effectivePrice,
    priceChangePct: priceChangePct,
    categoryElasticity: categoryElasticity,
    demandChangePct: demandChangePct,
    categoryDemandChangePct: categoryDemandChangePct,
    productElasticity: productElasticity,
    footfallChangePct: footfallChangePct,
    promoDecomposition: promoDecomposition,
    substitutionEffects: substitutionEffects,
    demandForecast: demandForecast,
    demandFactor: demandFactor,
    storability: storability,
    setLevelPct: setLevelPct,
    setOverride: setOverride,
    clearOverrides: clearOverrides,
    reset: reset,
    onChange: onChange,
    CATEGORY_ELASTICITY: CATEGORY_ELASTICITY,
    DEPT_ELASTICITY: DEPT_ELASTICITY,
    SUBSTITUTES: SUBSTITUTES,
    PARAMS: PARAMS,
    SOURCES: SOURCES,
    LS_KEY: LS_KEY
  };
  Object.defineProperty(api, 'levelPct', {
    enumerable: true, get: function () { return state.levelPct; }
  });
  Object.defineProperty(api, 'overrides', {
    enumerable: true, get: function () { return state.overrides; }
  });

  global.FF_PRICE = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
