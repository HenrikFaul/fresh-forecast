/** Fresh Forecast integrations — offline test suite. Run: node tests/run-tests.mjs */
import assert from 'node:assert/strict';
import { handle } from '../lib/handlers.mjs';
import { forecastDemand, simulateDay, evaluateABTest, checkDataQuality } from '../lib/core.mjs';
import { store, simulateIncident, recordPipelineRun, CircuitBreaker, withRetry } from '../lib/observability.mjs';
import { handleRpc } from '../mcp-server/server.mjs';

let passed = 0;
const ok = (name, cond) => { assert.ok(cond, name); passed++; console.log(`  ✓ ${name}`); };

console.log('core');
const fc = forecastDemand({ productId: 'water', temperatureC: 34, discountPct: 20, startWeekday: 4 });
ok('forecast returns 7 days', fc.days.length === 7);
ok('heatwave water forecast > base demand', fc.days[0].forecastUnits > 230);
ok('interval ordered', fc.days[0].lower80 <= fc.days[0].forecastUnits && fc.days[0].forecastUnits <= fc.days[0].upper80);
ok('deterministic forecast', JSON.stringify(forecastDemand({ productId: 'water', temperatureC: 34, discountPct: 20, startWeekday: 4 })) === JSON.stringify(fc));
const sim = simulateDay({ seed: 7, weekday: 5, temperatureC: 26 });
ok('simulate totals sane', sim.totals.revenueHuf > 0 && sim.totals.availabilityPct > 50 && sim.products.length === 12);
ok('simulate deterministic', simulateDay({ seed: 7, weekday: 5, temperatureC: 26 }).totals.revenueHuf === sim.totals.revenueHuf);
const ab = evaluateABTest({ controlVisitors: 4200, controlConversions: 1344, variantVisitors: 4150, variantConversions: 1458 });
ok('ab-test lift positive', ab.absoluteLiftPp > 0 && ab.pValue >= 0 && ab.pValue <= 1);
const dq = checkDataQuality([
  { productId: 'milk', date: '2026-12-18', demand: 212 },
  { productId: 'milk', date: '2026-12-18', demand: 212 },
  { productId: 'nope', date: '2026-12-18', demand: 10 },
  { productId: 'bread', demand: 100 },
]);
ok('dq finds duplicate+unknown+missing', dq.counts.duplicates === 1 && dq.counts.invalid === 1 && dq.counts.missing === 1);

console.log('api handlers');
const health = await handle({ method: 'GET', path: '/api/health' });
ok('health 200 + request id', health.status === 200 && health.body.ok && health.headers['x-request-id']);
const products = await handle({ method: 'GET', path: '/api/products', query: { dept: 'dairy' } });
ok('products filter dairy = 2', products.body.data.count === 2);
const badDept = await handle({ method: 'GET', path: '/api/products', query: { dept: 'nope' } });
ok('bad dept 400', badDept.status === 400 && badDept.body.error.code === 'validation_error');
const fcApi = await handle({ method: 'POST', path: '/api/forecast', body: { productId: 'icecream', temperatureC: 33 } });
ok('forecast api 200', fcApi.status === 200 && fcApi.body.data.totalForecastUnits > 0);
const fcBad = await handle({ method: 'POST', path: '/api/forecast', body: {} });
ok('forecast missing field 400', fcBad.status === 400);
const simApi = await handle({ method: 'POST', path: '/api/simulate', body: { weekday: 4, payday: true } });
ok('simulate api 200', simApi.status === 200 && simApi.body.data.totals.marginHuf !== 0);
const abApi = await handle({ method: 'POST', path: '/api/ab-test', body: { controlVisitors: 1000, controlConversions: 300, variantVisitors: 1000, variantConversions: 340 } });
ok('ab api verdict present', abApi.status === 200 && typeof abApi.body.data.verdict === 'string');
const notFound = await handle({ method: 'GET', path: '/api/nope' });
ok('404 envelope', notFound.status === 404 && notFound.body.ok === false);
const wrongMethod = await handle({ method: 'DELETE', path: '/api/health' });
ok('405 on wrong method', wrongMethod.status === 405);
const cors = await handle({ method: 'OPTIONS', path: '/api/forecast', headers: { origin: 'http://localhost:8765' } });
ok('CORS preflight 204 (allowlisted origin echoed)', cors.status === 204 && cors.headers['access-control-allow-origin'] === 'http://localhost:8765');
const corsEvil = await handle({ method: 'GET', path: '/api/health', headers: { origin: 'https://evil.example' } });
ok('CORS narrowed: unknown origin gets no grant', !corsEvil.headers['access-control-allow-origin']);
ok('security headers present', corsEvil.headers['x-content-type-options'] === 'nosniff' && /frame-ancestors/.test(corsEvil.headers['content-security-policy']));
const unknownField = await handle({ method: 'POST', path: '/api/forecast', body: { productId: 'water', evil: 1 } });
ok('unknown field rejected 400', unknownField.status === 400);
const proto = await handle({ method: 'POST', path: '/api/forecast', body: JSON.parse('{"productId":"water","__proto__":{}}') });
ok('prototype pollution rejected 400', proto.status === 400);
const sec = await handle({ method: 'GET', path: '/api/security' });
ok('security endpoint + audit integrity', sec.status === 200 && sec.body.data.audit.integrity.ok === true);
let limited = null;
for (let i = 0; i < 70; i++) limited = await handle({ method: 'GET', path: '/api/health', headers: { 'x-forwarded-for': '203.0.113.7' } });
ok('rate limit 429 + Retry-After', limited.status === 429 && Number(limited.headers['retry-after']) >= 1);
const customReq = await handle({ method: 'GET', path: '/api/health', headers: { 'x-request-id': 'req_demo123' } });
ok('request id propagated', customReq.headers['x-request-id'] === 'req_demo123' && customReq.body.requestId === 'req_demo123');

console.log('observability');
const obs = await handle({ method: 'GET', path: '/api/observability' });
ok('observability has traces + service map', obs.body.data.status.traces > 0 && obs.body.data.serviceMap.nodes.length > 0);
ok('logs correlated by traceId', obs.body.data.recentLogs.some((l) => l.traceId));
const run = recordPipelineRun({ bronzeRows: 1000, silverRows: 970, goldRows: 12, quarantined: 30 });
ok('lineage 3 stages', run.stages.length === 3 && run.stages[1].status === 'warning');
const inc = await simulateIncident('stalled_stage');
ok('incident root cause + stoppedAt', inc.incident.status === 'active' && inc.incident.stoppedAt === 'silver.validate');
const breaker = new CircuitBreaker({ failureThreshold: 2, resetMs: 60000, name: 'test' });
await assert.rejects(() => breaker.exec(async () => { throw new Error('x'); }));
await assert.rejects(() => breaker.exec(async () => { throw new Error('x'); }));
await assert.rejects(() => breaker.exec(async () => 'never'), /circuit open/);
ok('circuit breaker opens', breaker.snapshot().state === 'open');
let attempts = 0;
const retried = await withRetry(async () => { attempts++; if (attempts < 3) throw new Error('flaky'); return 'ok'; }, { retries: 3, baseDelayMs: 1 });
ok('retry eventually succeeds', retried === 'ok' && attempts === 3);

console.log('mcp rpc');
const init = await handleRpc({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05' } });
ok('mcp initialize', init.result.serverInfo.name === 'fresh-forecast' && init.result.capabilities.tools);
const tools = await handleRpc({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
ok('mcp tools/list = 6', tools.result.tools.length === 6);
const call = await handleRpc({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'forecast_demand', arguments: { productId: 'water', temperatureC: 34 } } });
ok('mcp forecast_demand call', !call.result.isError && call.result.structuredContent.totalForecastUnits > 0);
const call2 = await handleRpc({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'evaluate_ab_test', arguments: { controlVisitors: 1000, controlConversions: 300, variantVisitors: 1000, variantConversions: 360 } } });
ok('mcp evaluate_ab_test call', !call2.result.isError && call2.result.structuredContent.pValue < 0.05);
const resources = await handleRpc({ jsonrpc: '2.0', id: 5, method: 'resources/list' });
ok('mcp resources/list = 3', resources.result.resources.length === 3);
const read = await handleRpc({ jsonrpc: '2.0', id: 6, method: 'resources/read', params: { uri: 'fresh-forecast://model-card' } });
ok('mcp resources/read model card', read.result.contents[0].text.includes('fresh-forecast-demand-v1'));
const notif = await handleRpc({ jsonrpc: '2.0', method: 'notifications/initialized' });
ok('notification gets no reply', notif === null);
const unknown = await handleRpc({ jsonrpc: '2.0', id: 7, method: 'nope/nope' });
ok('unknown method -32601', unknown.error.code === -32601);
const toolErr = await handleRpc({ jsonrpc: '2.0', id: 8, method: 'tools/call', params: { name: 'forecast_demand', arguments: { productId: 'nope' } } });
ok('tool error isError, not crash', toolErr.result.isError === true);

console.log(`\nALL ${passed} TESTS PASSED`);
