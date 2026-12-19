# Fresh Forecast REST API

We also **provide** data over an API, not only consume it.

| Route | Description |
|---|---|
| `GET /api/health` | Liveness, version, route catalogue |
| `GET /api/products?dept=dairy` | 12-SKU catalogue |
| `POST /api/forecast` | Demand forecast (model, features, interval, MAPE) |
| `POST /api/simulate` | Simulate one trading day |
| `POST /api/ab-test` | A/B evaluation (z-test, CI, verdict) |
| `POST /api/data-quality` | Bronze→Silver checks |
| `GET /api/observability` | Traces, service map, logs, lineage |
| `POST /api/observability/incident` | Incident simulation (demo) |

Contract: `../openapi.yaml` (OpenAPI 3.0.3, with examples).
Envelope: `{ ok, requestId, traceId, data }` / `{ ok:false, error:{code,message,details} }`.
CORS open, `x-request-id` propagated, validation with 400/404/405 semantics.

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
