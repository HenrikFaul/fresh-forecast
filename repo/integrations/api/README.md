# Fresh Forecast REST API

We also **provide** data over an API, not only consume it.

| Route | Description |
|---|---|
| `GET /api/health` | Liveness, version, route catalogue |
| `GET /api/products?dept=dairy` | Filter the 12 hero model SKUs |
| `POST /api/forecast` | Demand forecast (model, features, interval, MAPE) |
| `POST /api/simulate` | Simulate one model trading day for the 12 hero SKUs |
| `POST /api/ab-test` | A/B evaluation (z-test, CI, verdict) |
| `POST /api/data-quality` | Bronze→Silver checks |
| `GET /api/observability` | Traces, service map, logs, lineage |
| `POST /api/observability/incident` | Incident simulation (demo) |

Contract: `../openapi.yaml` (OpenAPI 3.0.3, with examples).
Envelope: `{ ok, requestId, traceId, data }` / `{ ok:false, error:{code,message,details} }`.
CORS restricted to configured allowlisted origins; `x-request-id` propagated, validation with 400/404/405 semantics.

## Scope and compatibility

The HTTP catalogue and the forecast/trading-day model cover 12 synthetic hero
SKUs. The separate 501-item assortment catalogue and its browser analytics are
not served by these model endpoints. The catalogue response exposes the model
scope and unfiltered model count even when a department filter is used.

`POST /api/simulate` accepts per-hero-SKU order and discount decisions. It does
not run shoppers, checkout capacity, or experiment assignment. Older handlers
accepted and silently ignored `checkouts` and `abTestEnabled`; clients must now
omit them, as either field returns HTTP 400 (`unsupported_policy_fields`). Use
the browser store simulation for checkout, and `POST /api/ab-test` to evaluate
aggregated visitor/conversion counts (fixed alpha 0.05).

## Layout

- `lib/handlers.mjs` — pure, testable handler logic (`handle({method,path,query,body,headers})`)
- `api/*.mjs` — thin Vercel serverless adapters (`export default vercelHandler('/api/...')`)

## Deploying on Vercel (for the main builder)

1. Copy `integrations/api/` to the project root as `api/`, and
   `integrations/lib/` + `integrations/external-apis/` alongside it
   (relative imports `../lib/...` keep working if the folder shape is kept:
   root `api/`, root `lib/`, root `external-apis/`).
2. Ensure root `package.json` has `"type": "module"` (Node ≥ 18 runtime).
   If Vercel does not pick up `.mjs` functions in your setup, rename
   `api/*.mjs` → `api/*.js` — content unchanged.
3. No environment variables or API keys are required.
4. Smoke after deploy: `GET /api/health`, then `POST /api/forecast`
   with `{"productId":"water","temperatureC":34}`.

Note: observability state is per serverless instance (in-memory ring
buffers) — perfect for a demo, documented as such; production would export
spans via OTLP to a real backend.
