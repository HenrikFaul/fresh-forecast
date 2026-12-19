// Fresh Forecast engine tests — run with: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const E = require('../engine.js');

const ALL_FEATURES = { weekday: true, temp: true, promo: true, price: true, payday: true, event: true };
const NO_FEATURES = { weekday: false, temp: false, promo: false, price: false, payday: false, event: false };

function forecastsFor(dayIndex, seed = 42) {
  const forecasts = {};
  const products = {};
  for (const p of E.PRODUCTS) {
    const history = E.generateHistory(seed, p, 28);
    const f = E.forecastAll(history, p, E.DAYS[dayIndex], ALL_FEATURES).regression.forecast;
    forecasts[p.id] = f;
    products[p.id] = { orderQty: Math.round(f * 1.05), discountPct: 0 };
  }
  return { forecasts, products };
}

test('catalogue: 6 departments, 12 products, 2 per department', () => {
  assert.equal(E.DEPARTMENTS.length, 6);
  assert.equal(E.PRODUCTS.length, 12);
  const deptIds = new Set(E.DEPARTMENTS.map((d) => d.id));
  for (const dept of E.DEPARTMENTS) {
    assert.ok(dept.id && dept.name && dept.color && dept.icon);
    assert.equal(E.PRODUCTS.filter((p) => p.dept === dept.id).length, 2, dept.id);
  }
  const ids = new Set();
  for (const p of E.PRODUCTS) {
    assert.ok(deptIds.has(p.dept), p.id);
    assert.ok(!ids.has(p.id), `duplicate product id ${p.id}`);
    ids.add(p.id);
    for (const key of ['name', 'icon', 'color', 'unit']) assert.ok(p[key], `${p.id}.${key}`);
    for (const key of ['baseDemand', 'price', 'cost', 'shelfLifeDays', 'capacity']) {
      assert.ok(Number.isFinite(p[key]) && p[key] > 0, `${p.id}.${key}`);
    }
    assert.ok(p.cost < p.price, `${p.id} margin`);
    assert.ok(p.elasticity < 0, `${p.id} elasticity sign`);
    assert.ok(Number.isFinite(p.weatherSensitivity));
    assert.ok(p.promoSensitivity > 0);
  }
});

test('scenario: 3 days with incident on day 2 and drift on day 3', () => {
  assert.equal(E.DAYS.length, 3);
  for (const day of E.DAYS) {
    for (const key of ['id', 'name', 'weekday', 'tempC', 'weather', 'headline']) {
      assert.ok(day[key] !== undefined && day[key] !== null, `${day.id}.${key}`);
    }
    assert.ok(Array.isArray(day.briefing) && day.briefing.length >= 2);
    for (const card of day.briefing) assert.ok(card.title && card.body && card.tag);
  }
  assert.equal(E.DAYS[0].incident, null);
  assert.equal(E.DAYS[0].drift, null);
  assert.ok(E.DAYS[1].incident, 'day 2 must carry the data-quality incident');
  assert.match(JSON.stringify(E.DAYS[1].incident), /Bronze/);
  assert.match(JSON.stringify(E.DAYS[1].incident), /Silver/);
  assert.match(JSON.stringify(E.DAYS[1].incident), /Gold/);
  assert.ok(E.DAYS[2].drift, 'day 3 must carry model drift');
  assert.ok(E.DAYS[2].tempC >= 32, 'day 3 is a heatwave');
  assert.equal(E.DAYS[2].competitorPromo, true);
});

test('decision options carry scores and explanations', () => {
  for (const options of [E.dataQualityOptions, E.driftOptions]) {
    assert.ok(Array.isArray(options) && options.length >= 3);
    assert.equal(options.filter((o) => o.correct).length, 1);
    for (const o of options) {
      assert.ok(o.id && o.title && o.description && o.explanation);
      assert.ok(o.score >= 0 && o.score <= 100);
    }
    const best = options.reduce((a, b) => (b.score > a.score ? b : a));
    assert.equal(best.correct, true);
  }
});

test('RNG and history are deterministic and product-specific', () => {
  const rngA = E.mulberry32(123);
  const rngB = E.createRng(123);
  const seqA = Array.from({ length: 10 }, () => rngA());
  const seqB = Array.from({ length: 10 }, () => rngB());
  assert.deepEqual(seqA, seqB);
  assert.ok(seqA.every((v) => v >= 0 && v < 1));

  const banana = E.getProduct('banana');
  const h1 = E.generateHistory(42, banana, 28);
  const h2 = E.generateHistory(42, 'banana', 28);
  assert.deepEqual(h1, h2);
  assert.equal(h1.length, 28);
  for (const row of h1) {
    assert.ok(row.dayIndex >= 0 && row.weekday >= 0 && row.weekday <= 6);
    assert.ok(Number.isFinite(row.tempC) && row.price > 0 && row.demand >= 0);
    assert.ok(row.promo === 0 || row.promo === 1);
  }
  const otherSeed = E.generateHistory(43, banana, 28);
  assert.notDeepEqual(h1.map((r) => r.demand), otherSeed.map((r) => r.demand));
  const otherProduct = E.generateHistory(42, 'milk', 28);
  assert.notDeepEqual(h1.map((r) => r.demand), otherProduct.map((r) => r.demand));
});

test('forecastAll returns three models with backtest metrics', () => {
  const product = E.getProduct('icecream');
  const history = E.generateHistory(42, product, 28);
  const result = E.forecastAll(history, product, E.DAYS[2], ALL_FEATURES);
  for (const model of ['naive', 'movingAverage', 'regression']) {
    const m = result[model];
    assert.ok(Number.isFinite(m.forecast) && m.forecast >= 0, model);
    assert.ok(Number.isFinite(m.mape) && m.mape >= 0, model);
    assert.ok(Number.isFinite(m.mae) && m.mae >= 0, model);
    assert.ok(Number.isFinite(m.bias), model);
    assert.equal(m.backtest.length, 7, `${model} backtests on last 7 days`);
  }
  // Deterministic: same inputs, same outputs.
  assert.deepEqual(E.forecastAll(history, product, E.DAYS[2], ALL_FEATURES), result);
});

test('feature toggles measurably change the regression forecast', () => {
  const product = E.getProduct('icecream');
  const history = E.generateHistory(42, product, 28);
  const withAll = E.forecastAll(history, product, E.DAYS[2], ALL_FEATURES).regression;
  const withNone = E.forecastAll(history, product, E.DAYS[2], NO_FEATURES).regression;
  const withoutTemp = E.forecastAll(history, product, E.DAYS[2], { ...ALL_FEATURES, temp: false }).regression;

  // Heatwave day: temperature-aware model must forecast far more ice cream
  // than the intercept-only model, and dropping temp must move the forecast.
  assert.ok(withAll.forecast > withNone.forecast * 1.25,
    `all=${withAll.forecast} none=${withNone.forecast}`);
  assert.ok(Math.abs(withAll.forecast - withoutTemp.forecast) > 10,
    `all=${withAll.forecast} noTemp=${withoutTemp.forecast}`);
  assert.ok(withAll.mape < withNone.mape, 'features improve backtest MAPE');
  assert.deepEqual(withNone.featuresUsed, []);
});

test('regression beats naive on backtest MAPE across the catalogue', () => {
  let regTotal = 0;
  let naiveTotal = 0;
  for (const p of E.PRODUCTS) {
    const history = E.generateHistory(42, p, 28);
    const r = E.forecastAll(history, p, E.DAYS[0], ALL_FEATURES);
    regTotal += r.regression.mape;
    naiveTotal += r.naive.mape;
  }
  assert.ok(regTotal < naiveTotal, `regression ${regTotal} vs naive ${naiveTotal}`);
});

test('priceElasticity is negative with a sane R²', () => {
  for (const p of E.PRODUCTS) {
    const history = E.generateHistory(42, p, 28);
    const { elasticity, r2, n } = E.priceElasticity(history);
    assert.equal(n, 28);
    assert.ok(elasticity < 0, `${p.id} elasticity ${elasticity}`);
    assert.ok(r2 >= 0 && r2 <= 1, `${p.id} r2 ${r2}`);
  }
});

test('stockoutRisk is a probability and monotone in coverage', () => {
  const low = E.stockoutRisk({ inventory: 20, forecast: 100 });
  const mid = E.stockoutRisk({ inventory: 100, forecast: 100 });
  const high = E.stockoutRisk({ inventory: 250, forecast: 100 });
  for (const v of [low, mid, high]) assert.ok(v >= 0 && v <= 1);
  assert.ok(low > mid && mid > high, `${low} > ${mid} > ${high}`);
  // Higher forecast / promo / lead time all raise the risk.
  assert.ok(E.stockoutRisk({ inventory: 100, forecast: 200 }) > mid);
  assert.ok(E.stockoutRisk({ inventory: 100, forecast: 100, promo: 1 }) > mid);
  assert.ok(E.stockoutRisk({ inventory: 100, forecast: 100, leadTimeDays: 3 }) > mid);
});

test('runABTest: valid p-value, CI brackets the lift, deterministic', () => {
  const ab = E.runABTest(7, { lift: 0.08, visitorsPerArm: 900, baseConversion: 0.32 });
  assert.equal(ab.control.visitors, 900);
  assert.equal(ab.treatment.visitors, 900);
  assert.ok(ab.control.conversions >= 0 && ab.control.conversions <= 900);
  assert.ok(ab.treatment.conversions >= 0 && ab.treatment.conversions <= 900);
  assert.ok(Math.abs(ab.control.rate - ab.control.conversions / 900) < 0.001);
  assert.ok(ab.pValue >= 0 && ab.pValue <= 1);
  assert.ok(ab.ciLow <= ab.lift && ab.lift <= ab.ciHigh, 'CI brackets observed lift');
  assert.equal(ab.significant, ab.pValue < 0.05);
  assert.ok(typeof ab.verdict === 'string' && ab.verdict.length > 0);
  assert.deepEqual(E.runABTest(7, { lift: 0.08, visitorsPerArm: 900, baseConversion: 0.32 }), ab);
  assert.deepEqual(E.runABTest(7), E.runABTest(7, {}));
});

test('simulateDay respects stock limits and totals are consistent', () => {
  const { forecasts, products } = forecastsFor(2);
  const result = E.simulateDay({
    seed: 42,
    dayIndex: 2,
    decisions: { products, checkouts: 4, abTestEnabled: true },
    forecasts,
    interventions: { extraCheckout: true, restock: true, flashSale: false }
  });

  assert.equal(result.dayIndex, 2);
  assert.equal(result.perProduct.length, 12);
  assert.equal(result.byDepartment.length, 6);
  assert.ok(result.abTest && result.abTest.pValue >= 0 && result.abTest.pValue <= 1);
  assert.ok(Array.isArray(result.events) && result.events.length > 0);
  assert.ok(result.drift.psi >= 0.25 && result.drift.needsRetrain, 'day 3 drift alert');

  const sum = (key) => result.perProduct.reduce((s, r) => s + r[key], 0);
  for (const row of result.perProduct) {
    assert.ok(row.sales <= row.inventoryStart + row.ordered, `${row.id} stock limit`);
    assert.ok(row.sales <= row.demand, `${row.id} cannot sell more than demand`);
    assert.equal(row.stockout, row.demand - row.sales, row.id);
    assert.ok(row.waste >= 0 && row.availability >= 0 && row.availability <= 1);
    assert.ok(Number.isFinite(row.revenue) && Number.isFinite(row.profit));
    assert.ok(Number.isFinite(row.forecastErrorPct));
  }
  assert.equal(result.totals.demand, sum('demand'));
  assert.equal(result.totals.sales, sum('sales'));
  assert.equal(result.totals.stockoutUnits, sum('stockout'));
  assert.equal(result.totals.wasteUnits, sum('waste'));
  assert.equal(result.totals.revenue, sum('revenue'));
  assert.equal(result.totals.profit, sum('profit'));
  assert.ok(result.totals.availability >= 0 && result.totals.availability <= 1);
  assert.ok(result.totals.satisfaction >= 0 && result.totals.satisfaction <= 100);
  assert.ok(result.totals.queueMinutes > 0);
  assert.ok(Number.isFinite(result.totals.forecastMape));

  const deptRevenue = result.byDepartment.reduce((s, d) => s + d.revenue, 0);
  assert.equal(deptRevenue, result.totals.revenue);

  // Deterministic replay.
  const replay = E.simulateDay({
    seed: 42, dayIndex: 2,
    decisions: { products, checkouts: 4, abTestEnabled: true },
    forecasts,
    interventions: { extraCheckout: true, restock: true, flashSale: false }
  });
  assert.deepEqual(replay, result);
});

test('simulateDay: discounts lift demand, checkouts cut the queue, fresh goods waste', () => {
  const base = forecastsFor(0);
  const noDiscount = E.simulateDay({
    seed: 42, dayIndex: 0,
    decisions: { products: base.products, checkouts: 4 },
    forecasts: base.forecasts, interventions: {}
  });
  const discountedProducts = {};
  for (const p of E.PRODUCTS) {
    discountedProducts[p.id] = { orderQty: p.capacity, discountPct: 25 };
  }
  const discounted = E.simulateDay({
    seed: 42, dayIndex: 0,
    decisions: { products: discountedProducts, checkouts: 4 },
    forecasts: base.forecasts, interventions: {}
  });
  assert.ok(discounted.totals.demand > noDiscount.totals.demand, 'elasticity + promo lift');

  const fewCheckouts = E.simulateDay({
    seed: 42, dayIndex: 2,
    decisions: { products: base.products, checkouts: 2 },
    forecasts: base.forecasts, interventions: {}
  });
  const manyCheckouts = E.simulateDay({
    seed: 42, dayIndex: 2,
    decisions: { products: base.products, checkouts: 2 },
    forecasts: base.forecasts, interventions: { extraCheckout: true }
  });
  assert.ok(manyCheckouts.totals.queueMinutes < fewCheckouts.totals.queueMinutes);
  assert.ok(manyCheckouts.totals.satisfaction >= fewCheckouts.totals.satisfaction);

  // Over-ordering 1-day-shelf-life croissants must create waste.
  const overOrder = {};
  for (const p of E.PRODUCTS) overOrder[p.id] = { orderQty: p.capacity, discountPct: 0 };
  const wasted = E.simulateDay({
    seed: 42, dayIndex: 0,
    decisions: { products: overOrder, checkouts: 6 },
    forecasts: {}, interventions: {}
  });
  const croissant = wasted.perProduct.find((r) => r.id === 'croissant');
  assert.ok(croissant.waste > 20, `croissant waste ${croissant.waste}`);
  assert.equal(wasted.totals.forecastMape, null, 'no forecasts => null MAPE');
  assert.equal(wasted.abTest, null, 'A/B disabled => null');
});

test('scoreGame stays in range and rewards good play', () => {
  const goodDays = [0, 1, 2].map((dayIndex) => {
    const { forecasts, products } = forecastsFor(dayIndex);
    return E.simulateDay({
      seed: 42, dayIndex,
      decisions: { products, checkouts: 4, abTestEnabled: true },
      forecasts,
      interventions: dayIndex === 2 ? { extraCheckout: true, restock: true } : {}
    });
  });
  const good = E.scoreGame({
    dayResults: goodDays, boardroomCorrect: 3, boardroomTotal: 3, dataQualityScore: 100
  });
  assert.ok(good.total >= 0 && good.total <= 100);
  assert.ok(['S', 'A', 'B', 'C', 'D'].includes(good.grade));
  assert.ok(typeof good.title === 'string' && good.title.length > 0);
  for (const key of ['profit', 'availability', 'waste', 'satisfaction', 'forecast', 'presentation']) {
    assert.ok(good.breakdown[key] >= 0 && good.breakdown[key] <= 100, key);
  }
  // Weighted total matches the documented 30/20/15/15/10/10 weights.
  const b = good.breakdown;
  const expected = b.profit * 0.3 + b.availability * 0.2 + b.waste * 0.15 +
    b.satisfaction * 0.15 + b.forecast * 0.1 + b.presentation * 0.1;
  assert.ok(Math.abs(good.total - expected) < 0.2);

  const badDays = [0, 1, 2].map((dayIndex) => {
    const products = {};
    for (const p of E.PRODUCTS) products[p.id] = { orderQty: Math.round(p.baseDemand * 0.4), discountPct: 30 };
    return E.simulateDay({
      seed: 42, dayIndex,
      decisions: { products, checkouts: 2 },
      forecasts: {}, interventions: {}
    });
  });
  const bad = E.scoreGame({
    dayResults: badDays, boardroomCorrect: 0, boardroomTotal: 3, dataQualityScore: 10
  });
  assert.ok(bad.total >= 0 && bad.total <= 100);
  assert.ok(good.total > bad.total + 25, `good ${good.total} vs bad ${bad.total}`);

  // Degenerate input must not produce NaN.
  const empty = E.scoreGame({ dayResults: [], boardroomCorrect: 0, boardroomTotal: 0 });
  assert.ok(Number.isFinite(empty.total) && empty.total >= 0 && empty.total <= 100);
});
