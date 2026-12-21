# Fresh Forecast — tech stack matrix

Honest labelling for interview use. **Implemented** = running code in this repo.
**Simulated** = the concept is modelled in the demo, the real platform is not connected.
**Roadmap** = designed, not built. Never claim Simulated/Roadmap as production experience.

## Implemented (running, tested)

| Area | Technology | Where |
|---|---|---|
| Game UI | Vanilla JS + Canvas/SVG, isometric store | `game/` |
| Simulation / ML logic | Deterministic seeded engine: forecast models, elasticity, stockout risk, A/B z-test, drift | `game/engine.js`, `integrations/lib/core.mjs` |
| REST API | Vercel serverless functions, OpenAPI 3 spec, validation, CORS, request IDs | `integrations/api/`, `integrations/openapi.yaml` |
| MCP provider | Model Context Protocol over stdio JSON-RPC: 6 tools, 3 resources | `integrations/mcp-server/` |
| External APIs (no key, no signup) | Open-Meteo weather, Nager.Date HU holidays, Frankfurter EUR/HUF, Open Food Facts | `integrations/external-apis/` |
| Resilience | Timeout, TTL cache, retry+backoff, circuit breaker, deterministic fallbacks | `integrations/external-apis/clients.mjs`, `lib/observability.mjs` |
| Observability | Traces/spans, structured logs, service map, lineage, incident simulation (Dynatrace-style) | `integrations/lib/observability.mjs`, `observability/ui.mjs` |
| Data analysis | Python (pandas/NumPy/scikit-learn style notebook script) | `repo/notebooks/` |
| SQL | Bronze→Silver→Gold transforms, stockout-risk query | `repo/sql/` |
| Security & Trust Center | Posture by area, SIEM-style MITRE stream, STRIDE, RBAC/GDPR views, timed incident drills | `game/app.js` (key S) |
| Incident response gameplay | 7 timed scenarios in the 3-day pilot, 15% of final grade, HUF + queue consequences | `game/engine.js`, Briefing |
| API hardening | CSP/HSTS/etc headers, validation + allowlists, token-bucket rate limit, narrowed CORS, safe errors | `game/vercel.json`, `game/lib/security.mjs`, `handlers.mjs` |
| Audit + AI guardrails | SHA-256 hash-chained audit log w/ UI verification; prompt-injection screening + output validation | `game/engine.js`, `game/lib/security.mjs` |
| Supply chain | CycloneDX SBOM, secret scan, dependency audit (zero deps) | `game/tools/security-audit.mjs`, `game/security/` |
| Intelligence core | Deterministic fixed-timestep agent sim (A*, event queue, pooling, spatial hash, replay hash), ensemble forecast (seasonal naive + log-target ridge/GBM, disjoint chronological tuning, calibration, final test; empirical residual bands), impulse/loyalty/household customer behaviour, structured Copilot explanations + EN/HU guardrail screen, Pareto optimiser, Platt-calibrated stockout, k-means segments, PSI/KS/CUSUM drift, A/B power, adaptive difficulty, explainable security risk score | `game/intelligence.js`, Intelligence screen |
| Tests | Node test suites (engine+security+intelligence 41, integrations 40), MCP stdio smoke, browser QA playthrough | `game/tests/`, `integrations/tests/` |
| Version control / CI-ready | Git repo layout, zero-dependency Node ≥18 | whole repo |

## Simulated (concept modelled, platform not connected)

| Area | What the demo shows | What production would use |
|---|---|---|
| Databricks Lakehouse | Bronze/Silver/Gold lineage, job states, data-quality quarantine | Delta Lake tables, Workflows, Unity Catalog |
| MLflow | Model cards, experiment/backtest comparison, drift score + retrain decision | MLflow Tracking/Registry on Databricks |
| Dynatrace | Service map, trace waterfall, RED metrics, root-cause incident view | OneAgent, Grail, Davis AI |
| Feature store | Feature toggles (weather/promo/weekday/payday) with MAPE impact | Databricks Feature Store / Feast |
| Citizen development | Store-manager alert rules concept in the design | Power Apps / Apps Script on governed data |
| A/B platform | Two-proportion z-test, CI, peek-and-stop warning | Experimentation platform with sequential testing |
| SOC / SIEM / WAF | SIEM-style event stream with MITRE labels, posture model, STRIDE/RBAC design | Real SIEM + WAF + IdP (MFA/SSO), EDR, WORM audit storage |
| Compliance | ISO 27001 / NIS2 control mapping in Security Center | Certification programme, DPO/DSAR operations |

## Roadmap (designed, not built)

- Official `@modelcontextprotocol/sdk` transport + Streamable HTTP MCP endpoint
- OpenTelemetry exporter (OTLP) so traces land in a real backend (Dynatrace/Grafana Tempo)
- AuthN/Z on the API (API keys / OAuth), gateway rate limiting (in-memory limiter is demo-grade), persistent storage (Postgres/KV)
- Real Databricks workspace job + Delta tables; scheduled retraining
- WebSocket live store telemetry; multi-store rollout simulation
- Hungarian/English i18n toggle; full WCAG 2.2 AA audit (focus/contrast/target-size fixes shipped)

## Why zero dependencies?

The whole integrations package runs on Node ≥18 built-ins (`fetch`,
`node:readline`, `node:assert`). `node tests/run-tests.mjs` works on a clean
checkout — no `npm install`, no API keys, no accounts. That is a deliberate
portfolio choice: everything shown can be verified in under a minute.

| Visuals v1.3 (implemented) | Time-of-day lighting, floor gloss, pooled particles (steam/mist/sparkle/dust, quality-gated), camera breathing, sharpened sprite atlases + HD product packs (`game/assets/sprites/v13/`), design-token UI polish with micro-animations | `game/app.js` renderer, `game/styles.css` |
| Catalogue v1.4 (implemented) | 255-product catalogue (11 categories, 44 Parkside), search/filter/sort, per-line elasticity forecast with stock cover + order advice; prices simulated and labelled, Parkside model names from public listings | `game/catalog-data.js`, `game/catalog-ui.js`, `game/app.js` Catalogue screen |
