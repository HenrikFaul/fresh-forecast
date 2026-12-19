/**
 * Fresh Forecast — shared domain core for the REST API and the MCP provider.
 * Self-contained, dependency-free, deterministic (seeded RNG).
 * Product ids/prices mirror game/engine.js so the UI, API and MCP agree.
 * Money: HUF integers. Weekday: 0 = Monday ... 6 = Sunday.
 */

export const DEPARTMENTS = [
  { id: 'produce', name: 'Fresh produce', nameHu: 'Zöldség és gyümölcs', color: '#00A651' },
  { id: 'bakery', name: 'Bakery', nameHu: 'Pékáru', color: '#F2A93B' },
  { id: 'dairy', name: 'Dairy', nameHu: 'Tejtermék', color: '#0050AA' },
  { id: 'meat', name: 'Meat & cold cuts', nameHu: 'Hús és felvágott', color: '#E30613' },
  { id: 'frozen', name: 'Frozen', nameHu: 'Fagyasztott', color: '#35B6E8' },
  { id: 'drinks', name: 'Drinks & snacks', nameHu: 'Ital és snack', color: '#7C4DBE' },
];

export const PRODUCTS = [
  { id: 'banana', name: 'Bananas', nameHu: 'Banán', dept: 'produce', baseDemand: 160, priceHuf: 649, costHuf: 430, shelfLifeDays: 4, capacity: 340, elasticity: -0.8, weatherSensitivity: 0.05, promoSensitivity: 0.55, unit: 'kg' },
  { id: 'tomato', name: 'Vine tomatoes', nameHu: 'Fürtös paradicsom', dept: 'produce', baseDemand: 95, priceHuf: 1199, costHuf: 780, shelfLifeDays: 5, capacity: 210, elasticity: -1.0, weatherSensitivity: 0.12, promoSensitivity: 0.7, unit: 'kg' },
  { id: 'croissant', name: 'Butter croissant', nameHu: 'Vajas croissant', dept: 'bakery', baseDemand: 150, priceHuf: 449, costHuf: 260, shelfLifeDays: 1, capacity: 320, elasticity: -1.1, weatherSensitivity: -0.08, promoSensitivity: 0.8, unit: 'pc' },
  { id: 'bread', name: 'Sourdough loaf 500 g', nameHu: 'Kovászos kenyér 500 g', dept: 'bakery', baseDemand: 120, priceHuf: 699, costHuf: 420, shelfLifeDays: 2, capacity: 250, elasticity: -0.7, weatherSensitivity: -0.12, promoSensitivity: 0.5, unit: 'pc' },
  { id: 'milk', name: 'Fresh milk 1 l', nameHu: 'Friss tej 1 l', dept: 'dairy', baseDemand: 210, priceHuf: 449, costHuf: 340, shelfLifeDays: 6, capacity: 440, elasticity: -0.6, weatherSensitivity: 0.08, promoSensitivity: 0.45, unit: 'l' },
  { id: 'yogurt', name: 'Greek yogurt', nameHu: 'Görög joghurt', dept: 'dairy', baseDemand: 130, priceHuf: 549, costHuf: 360, shelfLifeDays: 10, capacity: 290, elasticity: -1.0, weatherSensitivity: 0.15, promoSensitivity: 0.75, unit: 'pc' },
  { id: 'chicken', name: 'Chicken breast fillet', nameHu: 'Csirkemellfilé', dept: 'meat', baseDemand: 80, priceHuf: 2199, costHuf: 1650, shelfLifeDays: 2, capacity: 180, elasticity: -0.9, weatherSensitivity: -0.02, promoSensitivity: 0.65, unit: 'kg' },
  { id: 'ham', name: 'Smoked ham slices', nameHu: 'Füstölt sonka', dept: 'meat', baseDemand: 75, priceHuf: 999, costHuf: 700, shelfLifeDays: 7, capacity: 170, elasticity: -1.2, weatherSensitivity: 0.0, promoSensitivity: 0.85, unit: 'pc' },
  { id: 'icecream', name: 'Vanilla ice cream', nameHu: 'Vanília fagylalt', dept: 'frozen', baseDemand: 85, priceHuf: 1499, costHuf: 900, shelfLifeDays: 60, capacity: 240, elasticity: -1.3, weatherSensitivity: 0.48, promoSensitivity: 0.9, unit: 'pc' },
  { id: 'pizza', name: 'Frozen pizza', nameHu: 'Fagyasztott pizza', dept: 'frozen', baseDemand: 60, priceHuf: 1799, costHuf: 1150, shelfLifeDays: 45, capacity: 160, elasticity: -1.25, weatherSensitivity: -0.15, promoSensitivity: 0.95, unit: 'pc' },
  { id: 'water', name: 'Mineral water 1.5 l', nameHu: 'Ásványvíz 1,5 l', dept: 'drinks', baseDemand: 230, priceHuf: 249, costHuf: 140, shelfLifeDays: 180, capacity: 540, elasticity: -0.75, weatherSensitivity: 0.42, promoSensitivity: 0.6, unit: 'pc' },
  { id: 'cola', name: 'Cola 1.75 l', nameHu: 'Cola üdítő 1,75 l', dept: 'drinks', baseDemand: 140, priceHuf: 649, costHuf: 430, shelfLifeDays: 90, capacity: 340, elasticity: -1.15, weatherSensitivity: 0.3, promoSensitivity: 0.9, unit: 'pc' },
];

export const WEEKDAY_EFFECTS = [0.92, 0.95, 1.0, 1.05, 1.18, 1.32, 0.78];
export const WEEKDAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export function getProduct(id) { return PRODUCTS.find((p) => p.id === id) || null; }
export function listProducts({ dept = null } = {}) {
  return dept ? PRODUCTS.filter((p) => p.dept === dept) : [...PRODUCTS];
}

/* ---------------- deterministic RNG (mulberry32) ---------------- */
export function hashSeed(seed) {
  if (typeof seed === 'number' && Number.isFinite(seed)) return seed >>> 0;
  const s = String(seed ?? 'fresh-forecast');
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}
export function createRng(seed) {
  let a = hashSeed(seed);
  const rng = () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  rng.gaussian = (mu = 0, sigma = 1) => {
    const u1 = Math.max(rng(), 1e-12), u2 = rng();
    return mu + Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2) * sigma;
  };
  return rng;
}

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const round = (x, d = 2) => { const f = 10 ** d; return Math.round(x * f) / f; };

/** Expected (noise-free) demand for a product under a scenario. */
export function demandMean(product, { weekday = 2, temperatureC = 20, discountPct = 0, payday = false, holiday = false, eventLift = 0 } = {}) {
  const p = typeof product === 'string' ? getProduct(product) : product;
  if (!p) throw new Error(`unknown product: ${product}`);
  const weather = 1 + p.weatherSensitivity * ((temperatureC - 20) / 10);
  const priceRatio = 1 - clamp(discountPct, 0, 90) / 100;
  const price = Math.pow(Math.max(priceRatio, 0.05), p.elasticity);
  const promo = discountPct > 0 ? 1 + p.promoSensitivity * (discountPct / 100) : 1;
  const calendar = (payday ? 1.12 : 1) * (holiday ? 0.55 : 1) * (1 + eventLift);
  return p.baseDemand * WEEKDAY_EFFECTS[clamp(Math.floor(weekday), 0, 6)] * weather * price * promo * calendar;
}

/**
 * Forecast demand for one product over `horizonDays`.
 * Models: naive | moving_average | regression (feature-aware expected value).
 * Returns point forecast + 80% interval + backtest-style MAPE estimate.
 */
export function forecastDemand({ productId, horizonDays = 7, startWeekday = 2, temperatureC = 20, discountPct = 0, payday = false, holiday = false, model = 'regression', seed = 42 } = {}) {
  const p = getProduct(productId);
  if (!p) throw new Error(`unknown product: ${productId}`);
  const horizon = clamp(Math.floor(horizonDays) || 7, 1, 28);
  const rng = createRng(`${seed}:${productId}:history`);
  // Synthetic 28-day history around the demand mean (for naive/MA baselines + MAPE).
  const history = Array.from({ length: 28 }, (_, i) => {
    const wd = (startWeekday - 28 + i % 7 + 70) % 7;
    const mean = demandMean(p, { weekday: wd, temperatureC: temperatureC + rng.gaussian(0, 3) });
    return Math.max(0, Math.round(mean * (1 + rng.gaussian(0, 0.09))));
  });
  const naive = history[history.length - 1];
  const ma7 = history.slice(-7).reduce((a, b) => a + b, 0) / 7;
  const days = [];
  for (let d = 0; d < horizon; d++) {
    const weekday = (startWeekday + d) % 7;
    const regression = demandMean(p, { weekday, temperatureC, discountPct, payday, holiday });
    const point = model === 'naive' ? naive : model === 'moving_average' ? ma7 : regression;
    const sigma = point * (model === 'regression' ? 0.09 : model === 'moving_average' ? 0.13 : 0.17);
    days.push({
      dayOffset: d, weekday, weekdayName: WEEKDAY_NAMES[weekday],
      forecastUnits: Math.round(point),
      lower80: Math.max(0, Math.round(point - 1.28 * sigma)),
      upper80: Math.round(point + 1.28 * sigma),
    });
  }
  // Backtest MAPE of the chosen model on the synthetic history (last 7 days).
  let ape = 0;
  for (let i = 21; i < 28; i++) {
    const pred = model === 'naive' ? history[i - 1]
      : model === 'moving_average' ? history.slice(i - 7, i).reduce((a, b) => a + b, 0) / 7
      : demandMean(p, { weekday: (startWeekday - 28 + i % 7 + 70) % 7, temperatureC });
    ape += Math.abs(history[i] - pred) / Math.max(history[i], 1);
  }
  const total = days.reduce((a, d) => a + d.forecastUnits, 0);
  return {
    product: { id: p.id, name: p.name, dept: p.dept, unit: p.unit },
    model, horizonDays: horizon,
    scenario: { startWeekday, temperatureC, discountPct, payday, holiday },
    days, totalForecastUnits: total,
    recommendedOrderUnits: Math.min(p.capacity, Math.round(days[0].forecastUnits * 1.08)),
    backtestMapePct: round((ape / 7) * 100, 1),
    explanation: buildExplanation(p, { temperatureC, discountPct, payday, holiday, startWeekday }),
  };
}

function buildExplanation(p, s) {
  const parts = [`Base demand ${p.baseDemand} ${p.unit}/day, ${WEEKDAY_NAMES[s.startWeekday]} effect ×${WEEKDAY_EFFECTS[s.startWeekday]}.`];
  if (Math.abs(s.temperatureC - 20) >= 5) parts.push(`Temperature ${s.temperatureC}°C shifts demand by ${round(p.weatherSensitivity * (s.temperatureC - 20) / 10 * 100, 0)}% (weather sensitivity ${p.weatherSensitivity}).`);
  if (s.discountPct > 0) parts.push(`${s.discountPct}% discount: price elasticity ${p.elasticity} plus promo visibility lift.`);
  if (s.payday) parts.push('Payday effect +12%.');
  if (s.holiday) parts.push('Public holiday: store traffic factor 0.55 applied.');
  return parts.join(' ');
}

/**
 * Simulate one trading day across the catalogue.
 * decisions: { [productId]: { orderUnits, discountPct } } — missing = AI recommendation.
 */
export function simulateDay({ seed = 42, weekday = 4, temperatureC = 24, payday = false, holiday = false, decisions = {} } = {}) {
  const rng = createRng(`${seed}:day:${weekday}`);
  const rows = PRODUCTS.map((p) => {
    const dec = decisions[p.id] || {};
    const discountPct = clamp(Number(dec.discountPct) || 0, 0, 90);
    const expected = demandMean(p, { weekday, temperatureC, discountPct, payday, holiday });
    const orderUnits = dec.orderUnits != null
      ? clamp(Math.floor(Number(dec.orderUnits) || 0), 0, p.capacity * 2)
      : Math.min(p.capacity, Math.round(expected * 1.05));
    const actualDemand = Math.max(0, Math.round(expected * (1 + rng.gaussian(0, 0.09))));
    const sold = Math.min(orderUnits, actualDemand);
    const stockout = Math.max(0, actualDemand - orderUnits);
    const leftover = Math.max(0, orderUnits - sold);
    const waste = p.shelfLifeDays <= 2 ? leftover : Math.round(leftover * 0.15);
    const effPrice = Math.round(p.priceHuf * (1 - discountPct / 100));
    return {
      productId: p.id, dept: p.dept, discountPct, orderUnits,
      expectedDemand: Math.round(expected), actualDemand, soldUnits: sold,
      stockoutUnits: stockout, wasteUnits: waste,
      revenueHuf: sold * effPrice,
      marginHuf: sold * (effPrice - p.costHuf) - waste * p.costHuf,
      availabilityPct: actualDemand === 0 ? 100 : round((sold / actualDemand) * 100, 1),
    };
  });
  const sum = (k) => rows.reduce((a, r) => a + r[k], 0);
  const totalDemand = sum('actualDemand'), totalSold = sum('soldUnits');
  return {
    seed, weekday, weekdayName: WEEKDAY_NAMES[clamp(Math.floor(weekday), 0, 6)],
    scenario: { temperatureC, payday, holiday },
    products: rows,
    totals: {
      revenueHuf: sum('revenueHuf'), marginHuf: sum('marginHuf'),
      soldUnits: totalSold, stockoutUnits: sum('stockoutUnits'), wasteUnits: sum('wasteUnits'),
      availabilityPct: totalDemand === 0 ? 100 : round((totalSold / totalDemand) * 100, 1),
      wastePct: sum('orderUnits') === 0 ? 0 : round((sum('wasteUnits') / sum('orderUnits')) * 100, 1),
    },
  };
}

/* ---------------- A/B test (two-proportion z-test) ---------------- */
export function normalCdf(z) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const poly = t * (0.319381530 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  const cdf = 1 - Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI) * poly;
  return z >= 0 ? cdf : 1 - cdf;
}

export function evaluateABTest({ controlVisitors, controlConversions, variantVisitors, variantConversions, alpha = 0.05 } = {}) {
  const n1 = Math.floor(controlVisitors), x1 = Math.floor(controlConversions);
  const n2 = Math.floor(variantVisitors), x2 = Math.floor(variantConversions);
  if (!(n1 > 0 && n2 > 0) || x1 < 0 || x2 < 0 || x1 > n1 || x2 > n2) {
    throw new Error('invalid A/B counts: need 0 <= conversions <= visitors and visitors > 0');
  }
  const p1 = x1 / n1, p2 = x2 / n2;
  const pooled = (x1 + x2) / (n1 + n2);
  const se = Math.sqrt(pooled * (1 - pooled) * (1 / n1 + 1 / n2));
  const z = se === 0 ? 0 : (p2 - p1) / se;
  const pValue = 2 * (1 - normalCdf(Math.abs(z)));
  const seDiff = Math.sqrt(p1 * (1 - p1) / n1 + p2 * (1 - p2) / n2);
  const zCrit = 1.959964; // 95%
  const diff = p2 - p1;
  return {
    control: { visitors: n1, conversions: x1, ratePct: round(p1 * 100, 2) },
    variant: { visitors: n2, conversions: x2, ratePct: round(p2 * 100, 2) },
    absoluteLiftPp: round(diff * 100, 2),
    relativeLiftPct: p1 === 0 ? null : round((diff / p1) * 100, 1),
    zScore: round(z, 3), pValue: round(pValue, 4),
    ci95Pp: [round((diff - zCrit * seDiff) * 100, 2), round((diff + zCrit * seDiff) * 100, 2)],
    alpha, significant: pValue < alpha,
    verdict: pValue < alpha
      ? (diff > 0 ? 'Variant wins — statistically significant uplift.' : 'Variant loses — statistically significant drop.')
      : 'Inconclusive — not significant; collect more data before deciding (do not peek-and-stop).',
  };
}

/* ---------------- data quality (Bronze -> Silver checks) ---------------- */
export function checkDataQuality(records) {
  const rows = Array.isArray(records) ? records : [];
  const issues = [];
  const seen = new Set();
  let duplicates = 0, missing = 0, invalid = 0, outliers = 0;
  const demands = rows.map((r) => Number(r?.demand)).filter(Number.isFinite).sort((a, b) => a - b);
  const median = demands.length ? demands[Math.floor(demands.length / 2)] : 0;
  rows.forEach((r, i) => {
    if (!r || r.productId == null || r.date == null || r.demand == null) { missing++; issues.push({ row: i, type: 'missing_field' }); return; }
    const key = `${r.productId}|${r.date}`;
    if (seen.has(key)) { duplicates++; issues.push({ row: i, type: 'duplicate', key }); }
    seen.add(key);
    if (!getProduct(r.productId)) { invalid++; issues.push({ row: i, type: 'unknown_product', productId: r.productId }); }
    if (!Number.isFinite(Number(r.demand)) || Number(r.demand) < 0) { invalid++; issues.push({ row: i, type: 'invalid_demand' }); }
    else if (median > 0 && Number(r.demand) > median * 4) { outliers++; issues.push({ row: i, type: 'outlier', demand: r.demand, median }); }
  });
  const clean = rows.length - missing - duplicates - invalid;
  return {
    layer: 'bronze->silver', totalRecords: rows.length,
    cleanRecords: Math.max(0, clean),
    qualityScorePct: rows.length ? round((Math.max(0, clean) / rows.length) * 100, 1) : 100,
    counts: { missing, duplicates, invalid, outliers },
    issues: issues.slice(0, 50),
    recommendation: duplicates + missing + invalid === 0
      ? 'Promote to Silver; keep outlier flags for review.'
      : 'Quarantine flagged rows, deduplicate on (productId,date), then re-run checks before Silver promotion.',
  };
}

export const MODEL_CARD = {
  name: 'fresh-forecast-demand-v1',
  task: 'Daily SKU demand forecasting for a single discount store (portfolio simulation)',
  models: ['naive', 'moving_average', 'regression'],
  features: ['weekday', 'temperatureC', 'discountPct', 'payday', 'holiday'],
  metric: 'MAPE on 7-day backtest; availability and waste tracked as business metrics',
  limitations: [
    'Synthetic data-generating process; not trained on real retailer data.',
    'Single store, no cannibalisation between SKUs, no lead-time variability.',
    'Databricks/MLflow in the demo are architecture simulations, not a live workspace.',
  ],
  owner: 'Fresh Forecast portfolio demo',
};
