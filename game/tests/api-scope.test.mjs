import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import products from '../api/products.mjs';
import forecast from '../api/forecast.mjs';
import simulate from '../api/simulate.mjs';
import abTest from '../api/ab-test.mjs';

const require = createRequire(import.meta.url);
const { FF_CATALOG, FF_CATEGORIES } = require('../catalog-data.js');

async function request(handler, { method = 'GET', url = '/', body } = {}) {
  const response = { headers: {} };
  const res = {
    setHeader(key, value) { response.headers[key] = value; },
    status(code) { response.status = code; return this; },
    json(payload) { response.body = payload; },
    end() {},
  };
  await handler({ method, url, body: body === undefined ? undefined : JSON.stringify(body), headers: {} }, res);
  assert.equal(response.body.requestId, response.headers['x-request-id']);
  return response;
}
const post = (handler, body) => request(handler, { method: 'POST', body });

test('unfiltered and filtered HTTP catalogue expose model scope, not browser assortment', async () => {
  const full = await request(products, { url: '/api/products' });
  assert.equal(full.status, 200);
  assert.equal(full.body.data.scope, 'hero_model_skus');
  assert.equal(full.body.data.fullBrowserCatalog, false);
  assert.equal(full.body.data.totalModelSkuCount, 12);
  assert.equal(full.body.data.count, 12);
  assert.equal(full.body.data.departments.length, 6);
  assert.equal(FF_CATALOG.length, 501);
  assert.equal(FF_CATEGORIES.length, 13);
  assert.deepEqual(full.body.data.products.map(p => p.id).sort(), FF_CATALOG.filter(p => p.hero).map(p => p.id).sort());

  const dairy = await request(products, { url: '/api/products?dept=dairy' });
  assert.equal(dairy.status, 200);
  assert.deepEqual(dairy.body.data.products.map(p => p.id), ['milk', 'yogurt']);
  assert.equal(dairy.body.data.count, 2);
  assert.equal(dairy.body.data.totalModelSkuCount, 12);

  const invalid = await request(products, { url: '/api/products?dept=unknown' });
  assert.equal(invalid.status, 400);
});

test('forecast accepts hero IDs but does not claim coverage of non-model browser products', async () => {
  const model = await post(forecast, { productId: 'water', horizonDays: 3, temperatureC: 34 });
  assert.equal(model.status, 200);
  assert.ok(model.body.data.totalForecastUnits > 0);
  const nonHero = FF_CATALOG.find(p => !p.hero);
  const unsupported = await post(forecast, { productId: nonHero.id });
  assert.equal(unsupported.status, 400);
  assert.equal(unsupported.body.error.details.scope, 'hero_model_skus');
});

test('same-seed demand stays deterministic and valid stock/price decisions affect model output', async () => {
  const input = { seed: 42, weekday: 4, temperatureC: 34 };
  const baseline = await post(simulate, input);
  const replay = await post(simulate, input);
  assert.equal(baseline.status, 200);
  assert.equal(baseline.body.data.scope, 'hero_model_skus');
  assert.equal(baseline.body.data.products.length, 12);
  assert.deepEqual(replay.body.data, baseline.body.data);
  const lowStock = await post(simulate, { ...input, decisions: { water: { orderUnits: 1 } } });
  assert.equal(lowStock.status, 200);
  const water = state => state.body.data.products.find(p => p.productId === 'water');
  assert.equal(water(lowStock).orderUnits, 1);
  assert.equal(water(lowStock).soldUnits, 1);
  assert.equal(water(lowStock).actualDemand, water(baseline).actualDemand);
  assert.ok(water(lowStock).stockoutUnits > water(baseline).stockoutUnits);
  const promo = await post(simulate, { ...input, decisions: { water: { discountPct: 20 } } });
  assert.equal(promo.status, 200);
  assert.equal(water(promo).discountPct, 20);
  assert.ok(water(promo).actualDemand > water(baseline).actualDemand);
});

test('checkout 1 and 6, and every A/B switch presence, yield explicit HTTP 400', async () => {
  for (const body of [
    { checkouts: 1 }, { checkouts: 6 }, { abTestEnabled: true },
    { abTestEnabled: false }, { abTestEnabled: null }, { checkouts: 6, abTestEnabled: false },
  ]) {
    const response = await post(simulate, { seed: 42, ...body });
    assert.equal(response.status, 400);
    assert.equal(response.body.error.code, 'unsupported_policy_fields');
    assert.deepEqual(response.body.error.details.fields, Object.keys(body));
    assert.equal(response.body.data, undefined);
  }
  for (const decisions of [{ water: { orderQty: 4 } }, { water: { orderUnits: -1 } }, { water: null }, { unknown: { orderUnits: 5 } }, []]) {
    const invalid = await post(simulate, { decisions });
    assert.equal(invalid.status, 400);
    assert.equal(invalid.body.error.code, 'validation_error');
  }
});

test('standalone aggregate A/B remains available and rejects invalid arm counts', async () => {
  const sample = { controlVisitors: 1200, controlConversions: 384, variantVisitors: 1200, variantConversions: 442 };
  const valid = await post(abTest, sample);
  assert.equal(valid.status, 200);
  assert.equal(valid.body.data.alpha, 0.05);
  assert.equal(valid.body.data.significant, true);
  assert.equal((await post(abTest, { ...sample, variantVisitors: 0 })).status, 400);
  assert.equal((await post(abTest, { ...sample, variantConversions: 1201 })).status, 400);
});

test('companion API contract and handler match the deployed copies', async () => {
  for (const file of ['openapi.yaml', 'lib/handlers.mjs']) {
    assert.equal(await readFile(new URL('../' + file, import.meta.url), 'utf8'),
      await readFile(new URL('../../repo/integrations/' + file, import.meta.url), 'utf8'));
  }
});
