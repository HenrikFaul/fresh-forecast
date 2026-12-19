# Fresh Forecast — API + MCP + Observability integration report

Built 2026-12-19, in parallel with the game MVP, separate file ownership:
everything lives under `repo/integrations/`, `game/` was not modified.
Zero dependencies, Node ≥ 18, **no API keys anywhere** (only optional
commented slots in `.env.example`).

## What was built

1. **REST API we provide** (`api/`, `lib/handlers.mjs`, `openapi.yaml`)
   8 routes: health, products, forecast, simulate, ab-test, data-quality,
   observability, observability/incident. Vercel serverless adapters +
   pure testable handler core, validation (400/404/405), CORS,
   `x-request-id` propagation, `x-trace-id` on every response,
   structured logging, OpenAPI 3.0.3 spec with examples.
2. **MCP provider** (`mcp-server/server.mjs`)
   stdio JSON-RPC: initialize / tools/list / tools/call / resources/list /
   resources/read / ping. 6 tools (list_products, forecast_demand,
   simulate_day, evaluate_ab_test, check_data_quality,
   get_observability_status), 3 resources (catalogue, model card,
   architecture). Dependency-free MCP implementation (documented honestly;
   SDK migration is transport-only). Client config in `mcp-server/README.md`.
3. **Key-free external APIs** (`external-apis/clients.mjs`)
   Open-Meteo (Budapest weather), Nager.Date (HU holidays), Frankfurter
   (EUR/HUF), Open Food Facts (product search). Timeout + TTL cache +
   retry/backoff + circuit breaker + honest fallbacks with
   `source: live|cache|fallback` reporting.
4. **Observability, Dynatrace-style** (`lib/observability.mjs`,
   `observability/ui.mjs`)
   Traces/spans, structured logs correlated by traceId, service map with
   RED metrics, Bronze→Silver→Gold lineage ("where did the data stop?"),
   incident simulation with root cause, retry + circuit breaker.
   UI = pure HTML/SVG renderers for the game's Data Room
   (`renderObservabilityPanel`). Not Dynatrace itself — production mapping
   documented in `observability/README.md`.
5. **Shared core** (`lib/core.mjs`) — catalogue mirroring `game/engine.js`
   product ids/prices, deterministic seeded forecast/simulation, A/B
   z-test, data-quality checks, model card.
6. **TECH_STACK.md** — implemented / simulated / roadmap matrix with
   honest wording for interviews.

## Test evidence (actually run)

```
$ node tests/run-tests.mjs
core ✓ forecast/interval/determinism, simulate, ab-test, data-quality
api  ✓ health, products filter, 400/404/405, CORS, request-id propagation
observability ✓ traces+service map, log correlation, lineage,
                incident root cause, circuit breaker, retry
mcp  ✓ initialize, tools/list=6, 2 tools/call, resources/list=3,
       resources/read, notification no-reply, -32601, tool isError
ALL 34 TESTS PASSED

$ node tests/mcp-smoke.mjs        # real stdio subprocess
initialize -> { name: 'fresh-forecast', version: '1.0.0' } 2024-11-05
tools/list -> list_products, forecast_demand, simulate_day,
              evaluate_ab_test, check_data_quality, get_observability_status
forecast_demand -> total 2630 MAPE 7.2
evaluate_ab_test -> p 0.0024 | Variant wins
MCP SMOKE OK

$ node external-apis/test-live.mjs   # live, 2026-12-19
Open-Meteo Budapest:   ok=true source=live  6.3°C, 7 forecast days
Nager.Date HU:         ok=true source=live  14 holidays (Újév …)
Frankfurter EUR/HUF:   ok=true source=live  365.7 HUF (2026-12-18)
Open Food Facts "tej": ok=true source=live  Freshona / dmBio / Milbona+Pilos
Briefing signals: sources all cache on 2nd call; breakers closed
```

OpenAPI YAML parsed OK (8 paths). Observability panel renderer verified
against a real `/api/observability` payload (SVG service map + lineage).

## Integration guide for the main builder

1. **Deploy**: copy `integrations/api/` → project root `api/`, keep
   `lib/` and `external-apis/` as siblings at root so relative imports hold;
   root `package.json` needs `"type": "module"`. If `.mjs` functions are not
   picked up, rename `api/*.mjs` → `api/*.js` (content unchanged).
   Details: `api/README.md`. No env vars needed.
2. **Game Data Room**: `import { renderObservabilityPanel } from
   '.../observability/ui.mjs'`, fetch `GET /api/observability`, inject HTML.
   Add buttons: "Simulate incident" → `POST /api/observability/incident`.
3. **Briefing screen**: call the API or import
   `getBriefingSignals()` from `external-apis/clients.mjs` for live
   Budapest weather + holiday flag + EUR/HUF; display the `sources` badges
   (live/cache/fallback) — that honesty is a feature.
4. **Forecast Lab**: optionally call `POST /api/forecast` so the network
   tab shows real request/response + request IDs during the demo.
5. **MCP demo**: config snippet in `mcp-server/README.md`; screenshot or
   30-second clip of an MCP client calling `forecast_demand` is strong
   application material.
6. **Claims discipline**: use `TECH_STACK.md` wording. Databricks/Dynatrace
   are *simulated architecture*, MCP/API/external integrations are *real*.

## Known limitations

- Observability state is in-memory per serverless instance (demo-grade).
- MCP is stdio-only, hand-rolled JSON-RPC (no official SDK, no HTTP transport yet).
- Open Food Facts search is slow (~3 s) and community data — on-demand only.
- API has no auth/rate limiting (roadmap in TECH_STACK.md).

## Files (23, ~1,700 lines)

```
.env.example  package.json  openapi.yaml  TECH_STACK.md  INTEGRATION_REPORT.md
api/            README.md + 8 endpoint adapters (+ observability/incident.mjs)
lib/            core.mjs  handlers.mjs  observability.mjs
mcp-server/     server.mjs  README.md
external-apis/  clients.mjs  test-live.mjs  README.md
observability/  ui.mjs  README.md
tests/          run-tests.mjs  mcp-smoke.mjs
```
