/** MCP stdio smoke test: spawns the real server, speaks JSON-RPC over pipes. */
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const serverPath = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'mcp-server', 'server.mjs');
const child = spawn(process.execPath, [serverPath], { stdio: ['pipe', 'pipe', 'pipe'] });
child.stderr.on('data', (d) => process.stderr.write(`[server] ${d}`));

const pending = new Map();
let buffer = '';
child.stdout.on('data', (chunk) => {
  buffer += chunk;
  let idx;
  while ((idx = buffer.indexOf('\n')) >= 0) {
    const line = buffer.slice(0, idx); buffer = buffer.slice(idx + 1);
    if (!line.trim()) continue;
    const msg = JSON.parse(line);
    if (pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
  }
});
let nextId = 1;
const rpc = (method, params) => new Promise((resolve, reject) => {
  const id = nextId++;
  pending.set(id, resolve);
  child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`);
  setTimeout(() => reject(new Error(`timeout: ${method}`)), 10000);
});

const init = await rpc('initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'smoke', version: '1.0' } });
console.log('initialize ->', init.result.serverInfo, init.result.protocolVersion);
child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' })}\n`);
const tools = await rpc('tools/list');
console.log('tools/list ->', tools.result.tools.map((t) => t.name).join(', '));
const fc = await rpc('tools/call', { name: 'forecast_demand', arguments: { productId: 'water', temperatureC: 34, startWeekday: 4 } });
console.log('forecast_demand -> total', fc.result.structuredContent.totalForecastUnits, 'MAPE', fc.result.structuredContent.backtestMapePct);
const ab = await rpc('tools/call', { name: 'evaluate_ab_test', arguments: { controlVisitors: 4200, controlConversions: 1344, variantVisitors: 4150, variantConversions: 1458 } });
console.log('evaluate_ab_test -> p', ab.result.structuredContent.pValue, '|', ab.result.structuredContent.verdict);
const res = await rpc('resources/read', { uri: 'fresh-forecast://architecture' });
console.log('resources/read architecture ->', res.result.contents[0].text.split('\n')[0]);
child.kill();
console.log('MCP SMOKE OK');
