#!/usr/bin/env node
/**
 * Fresh Forecast MCP provider (stdio transport).
 *
 * Dependency-free JSON-RPC 2.0 implementation of the Model Context Protocol
 * surface this demo needs: initialize, ping, tools/list, tools/call,
 * resources/list, resources/read. It speaks newline-delimited JSON on
 * stdin/stdout exactly like an SDK-based stdio server, so MCP clients
 * (Claude Desktop, Cursor, VS Code, MCP Inspector) can connect unchanged.
 *
 * Why not the official SDK? Zero-install reproducibility for a portfolio
 * repo: `node server.mjs` just works, no npm install, no version drift.
 * The tool/resource contracts below are SDK-shaped; swapping in
 * @modelcontextprotocol/sdk later is a transport-only change (see README).
 *
 * IMPORTANT: stdout is the protocol channel — all logging goes to stderr.
 */
import readline from 'node:readline';
import {
  DEPARTMENTS, PRODUCTS, MODEL_CARD, listProducts, forecastDemand,
  simulateDay, evaluateABTest, checkDataQuality,
} from '../lib/core.mjs';
import { store, startTrace, withSpan, newId } from '../lib/observability.mjs';
import { getBriefingSignals } from '../external-apis/clients.mjs';

const SERVER_INFO = { name: 'fresh-forecast', version: '1.0.0' };
const PROTOCOL_VERSION = '2024-11-05';

const TOOLS = [
  {
    name: 'list_products',
    description: 'List the Fresh Forecast product catalogue (12 SKUs, 6 departments), optionally filtered by department.',
    inputSchema: { type: 'object', properties: { dept: { type: 'string', enum: DEPARTMENTS.map((d) => d.id), description: 'Department id filter' } } },
  },
  {
    name: 'forecast_demand',
    description: 'Forecast daily demand for one product with model choice, weather/promo/payday/holiday features, 80% interval and backtest MAPE.',
    inputSchema: {
      type: 'object', required: ['productId'],
      properties: {
        productId: { type: 'string', enum: PRODUCTS.map((p) => p.id) },
        horizonDays: { type: 'integer', minimum: 1, maximum: 28, default: 7 },
        startWeekday: { type: 'integer', minimum: 0, maximum: 6, description: '0=Monday' },
        temperatureC: { type: 'number', minimum: -20, maximum: 45 },
        discountPct: { type: 'number', minimum: 0, maximum: 90 },
        payday: { type: 'boolean' }, holiday: { type: 'boolean' },
        model: { type: 'string', enum: ['naive', 'moving_average', 'regression'], default: 'regression' },
        seed: { type: 'integer', default: 42 },
      },
    },
  },
  {
    name: 'simulate_day',
    description: 'Simulate one trading day across all products; optional per-product order/discount decisions. Returns revenue, margin, availability, waste.',
    inputSchema: {
      type: 'object',
      properties: {
        seed: { type: 'integer', default: 42 },
        weekday: { type: 'integer', minimum: 0, maximum: 6, description: '0=Monday' },
        temperatureC: { type: 'number' }, payday: { type: 'boolean' }, holiday: { type: 'boolean' },
        decisions: { type: 'object', description: '{ productId: { orderUnits, discountPct } }', additionalProperties: { type: 'object', properties: { orderUnits: { type: 'integer' }, discountPct: { type: 'number' } } } },
      },
    },
  },
  {
    name: 'evaluate_ab_test',
    description: 'Evaluate an A/B test with a two-proportion z-test: lift, p-value, 95% CI and a plain-language verdict.',
    inputSchema: {
      type: 'object', required: ['controlVisitors', 'controlConversions', 'variantVisitors', 'variantConversions'],
      properties: {
        controlVisitors: { type: 'integer', minimum: 1 }, controlConversions: { type: 'integer', minimum: 0 },
        variantVisitors: { type: 'integer', minimum: 1 }, variantConversions: { type: 'integer', minimum: 0 },
        alpha: { type: 'number', default: 0.05 },
      },
    },
  },
  {
    name: 'check_data_quality',
    description: 'Run Bronze->Silver data-quality checks (missing, duplicates, unknown product, outliers) on sales records.',
    inputSchema: {
      type: 'object', required: ['records'],
      properties: { records: { type: 'array', items: { type: 'object', properties: { productId: { type: 'string' }, date: { type: 'string' }, demand: { type: 'number' } } } } },
    },
  },
  {
    name: 'get_observability_status',
    description: 'Dynatrace-style observability snapshot: trace/span counts, error rate, p95, service map, lineage, incidents. Optionally fetch live briefing signals (weather/holiday/FX from key-free APIs).',
    inputSchema: { type: 'object', properties: { includeLiveSignals: { type: 'boolean', default: false } } },
  },
];

const RESOURCES = [
  { uri: 'fresh-forecast://catalog/products', name: 'Product catalogue', description: '12 SKUs with prices, costs, elasticity and weather sensitivity (HUF).', mimeType: 'application/json' },
  { uri: 'fresh-forecast://model-card', name: 'Model card', description: 'Demand model card: features, metric, limitations.', mimeType: 'application/json' },
  { uri: 'fresh-forecast://architecture', name: 'Architecture', description: 'End-to-end architecture: ingestion, Bronze/Silver/Gold, models, API, MCP, observability.', mimeType: 'text/markdown' },
];

const ARCHITECTURE_MD = `# Fresh Forecast architecture (portfolio demo)

\`\`\`
Key-free external APIs                Game UI (browser)
 Open-Meteo (weather)                  isometric store, Forecast Lab,
 Nager.Date (HU holidays)      ---->   dashboard, Data Room
 Frankfurter (EUR/HUF)                      |  fetch (x-request-id)
 Open Food Facts (products)                 v
                                      REST API (Vercel functions)
MCP clients (Claude/Cursor)           /api/health /products /forecast
        | stdio JSON-RPC              /simulate /ab-test /data-quality
        v                             /observability
MCP provider (this server)                 |
  tools + resources                        v
        +------------->  Shared core (lib/core.mjs)
                         catalogue, forecast, simulation,
                         A/B z-test, data-quality checks
                                  |
                         Observability (lib/observability.mjs)
                         traces/spans, structured logs,
                         service map, lineage, incidents
                         (Dynatrace-STYLE, in-process)

Data platform story (simulated, documented honestly):
 POS/inventory/weather -> Bronze -> Silver (DQ checks) -> Gold
 -> feature store -> forecast/elasticity/stockout models
 -> MLflow-style tracking -> drift monitoring -> dashboard/alerts
\`\`\`
`;

async function callTool(name, args = {}) {
  const trace = startTrace(newId('req'), `mcp:tools/call ${name}`);
  return withSpan(trace, { service: 'mcp-provider', operation: `tool:${name}` }, async () => {
    switch (name) {
      case 'list_products': return { departments: DEPARTMENTS, products: listProducts({ dept: args.dept || null }) };
      case 'forecast_demand': return forecastDemand(args);
      case 'simulate_day': return simulateDay(args);
      case 'evaluate_ab_test': return evaluateABTest(args);
      case 'check_data_quality': return checkDataQuality(args.records);
      case 'get_observability_status': {
        const out = { status: store.status(), serviceMap: store.serviceMap() };
        if (args.includeLiveSignals) out.liveSignals = await getBriefingSignals({ trace });
        return out;
      }
      default: throw new Error(`unknown tool: ${name}`);
    }
  });
}

function readResource(uri) {
  switch (uri) {
    case 'fresh-forecast://catalog/products':
      return { uri, mimeType: 'application/json', text: JSON.stringify({ departments: DEPARTMENTS, products: PRODUCTS }, null, 2) };
    case 'fresh-forecast://model-card':
      return { uri, mimeType: 'application/json', text: JSON.stringify(MODEL_CARD, null, 2) };
    case 'fresh-forecast://architecture':
      return { uri, mimeType: 'text/markdown', text: ARCHITECTURE_MD };
    default: throw new Error(`unknown resource: ${uri}`);
  }
}

export async function handleRpc(msg) {
  const { id, method, params = {} } = msg;
  const reply = (result) => ({ jsonrpc: '2.0', id, result });
  const fail = (code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });
  try {
    switch (method) {
      case 'initialize':
        return reply({
          protocolVersion: params.protocolVersion || PROTOCOL_VERSION,
          capabilities: { tools: { listChanged: false }, resources: { listChanged: false } },
          serverInfo: SERVER_INFO,
        });
      case 'notifications/initialized':
      case 'notifications/cancelled':
        return null; // notifications get no response
      case 'ping': return reply({});
      case 'tools/list': return reply({ tools: TOOLS });
      case 'tools/call': {
        const result = await callTool(params.name, params.arguments || {});
        return reply({ content: [{ type: 'text', text: JSON.stringify(result, null, 2) }], structuredContent: result, isError: false });
      }
      case 'resources/list': return reply({ resources: RESOURCES });
      case 'resources/read': return reply({ contents: [readResource(params.uri)] });
      case 'prompts/list': return reply({ prompts: [] });
      default: return fail(-32601, `method not found: ${method}`);
    }
  } catch (err) {
    if (method === 'tools/call') {
      return reply({ content: [{ type: 'text', text: `Error: ${err.message}` }], isError: true });
    }
    return fail(-32603, err.message);
  }
}

const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  console.error(`[fresh-forecast-mcp] stdio server ready (${TOOLS.length} tools, ${RESOURCES.length} resources)`);
  const rl = readline.createInterface({ input: process.stdin, terminal: false });
  rl.on('line', async (line) => {
    if (!line.trim()) return;
    let msg;
    try { msg = JSON.parse(line); } catch { console.error('[fresh-forecast-mcp] invalid JSON line ignored'); return; }
    const out = await handleRpc(msg);
    if (out) process.stdout.write(`${JSON.stringify(out)}\n`);
  });
}
