# Fresh Forecast MVP — Build Report

**Version:** 1.4.1 (agent physics + occlusion fix on top of v1.4.0 visual redesign + 255-product catalogue; security flagship + intelligence core unchanged) · **Built:** 2026-12-19 · **Status:** playable MVP, QA-passed,
not deployed (deploy/push needs separate approval for this project).

Unofficial portfolio concept for László's Lidl Data & AI Specialist
application (Budapest, ref. 768968). Not affiliated with or endorsed by Lidl;
no Lidl logo is used. English UI with Hungarian product names, HUF prices,
"Heti akció" promo island and a generic loyalty-coupon mechanic.

## What was built

### Game (`game/`, static, zero dependencies)
- Landing with key art, live-signal cards (seeded values pre-filled, then
  updated live), Recruiter Mode (3 min) and Full Pilot entry points.
- 3 accelerated days × 6 phases: Morning Briefing (live Budapest signals via
  `getBriefingSignals()` with live/cache/fallback source badges) → Forecast
  Lab → Decision Board → live isometric Canvas store → Evening Dashboard →
  Boardroom question → final S–D evaluation.
- 6 departments, 12 SKUs, order/price/promotion/checkout/A-B/coupon decisions.
- Real JS calculations (`game/engine.js`): seeded demand generator, naive /
  moving-average / OLS-regression forecasting with 7-day backtest MAPE,
  feature toggles, log-log price elasticity, logistic stockout risk,
  two-proportion A/B z-test with p-value + 95% CI, Bronze/Silver/Gold data
  incident, model drift (PSI) with retrain/rollback, weighted scoring.
- Live store: isometric Canvas diorama, 42 moving customers/staff, shelf
  states thinning through the day, checkout queues, delivery truck,
  warehouse, Heti akció non-food island, HUD, interventions (extra checkout,
  restock, near-expiry markdown), pause/1×/2.5×/skip.
- Dashboard: KPI cards, forecast-vs-actual and department charts, category
  heatmap, A/B panel, AI insight, drift card.
- Help/Guide: searchable topics, step-by-step Recruiter Mode guide, glossary
  (MAPE, drift, A/B, Bronze/Silver/Gold), API/MCP/observability explainers,
  controls, accessibility, troubleshooting. Context "?" help on every
  screen; skippable 4-step onboarding tour on first launch.
- PWA: `manifest.webmanifest` + `sw.js` (offline shell), ops log persisted
  in localStorage. Deep links: `?screen=forecast&day=3` etc.

### Live APIs + observability (`game/` + `repo/integrations/`)
- Keyless live APIs: Open-Meteo (Budapest weather), Nager.Date (HU holidays),
  Frankfurter (EUR/HUF), Open Food Facts. Timeout, TTL cache, retry/backoff,
  circuit breaker, seeded fallback; game finishes offline.
- API Explorer + Dynatrace-style observability screen: service map
  (External APIs → Ingestion → Bronze → Silver → Feature Store → Forecast →
  Decision API → Store Simulation → Dashboard), trace waterfall, structured
  request log (request ID, timestamp, endpoint, status, latency, bytes,
  retry, error), incident simulation with recovery. Real fetch
  instrumentation, not a static drawing.
- Own REST API: 8 Vercel serverless endpoints in `game/api/` (health,
  products, forecast, simulate, ab-test, data-quality, observability,
  observability/incident) + `game/openapi.yaml`. Canonical package:
  `repo/integrations/` (34/34 tests, MCP stdio smoke OK). API Explorer tries
  live HTTP when hosted, identical-engine local mock otherwise.
- MCP provider: `repo/integrations/mcp-server/server.mjs` (stdio JSON-RPC,
  6 tools, 3 resources, client config in its README).
- Data Room: lakehouse architecture, model cards, SQL, live
  `renderObservabilityPanel` from `GET /api/observability` (local fallback
  payload with identical shape), OpenAPI/TECH_STACK links,
  implemented-vs-simulated-vs-roadmap matrix.
- Assets: 26 original SVG icons/characters + key-art/boardroom WebP,
  `game/assets/manifest.json` (28 assets, licence notes). No hotlinks,
  no real brand packaging.

### Companion repo (`repo/`)
- `notebooks/fresh_forecast_analysis.py` — runnable pandas/NumPy analysis
  (scikit-learn used when present, graceful fallback otherwise):
  forecast backtest, elasticity, stockout logistic, A/B z-test, drift PSI.
- `sql/` — Bronze→Silver dedupe/DQ, Gold aggregates, stockout-risk features
  (Databricks/Spark dialect).
- `docs/` — architecture, model cards, data dictionary.
- `integrations/` — canonical API/MCP/observability package + tests +
  `INTEGRATION_REPORT.md` + `TECH_STACK.md`.

## How to run

1. **Fastest:** open `game/index.html` in a browser (works from `file://`,
   seeded fallbacks).
2. **One-click server:** `start.bat` (Windows), `start.command`/`start.sh`
   (macOS/Linux) → http://localhost:8765/game/
3. **Deploy (needs approval):** Vercel project, Root Directory = `game`.
   Static game + `/api/*` serverless functions deploy together
   (`game/vercel.json` included). No env vars, no API keys.

## QA evidence (actually run, 2026-12-19)

| Check | Result |
|---|---|
| Engine unit tests `node --test game/tests/engine.test.mjs` | 13/13 pass |
| Integrations tests `node repo/integrations/tests/run-tests.mjs` | 34/34 pass |
| MCP smoke (real stdio subprocess) | OK — 6 tools, forecast + A/B calls |
| Live external APIs (Node + curl) | Open-Meteo 200 (Budapest 6.3°C), Nager.Date 200 (14 HU holidays), Frankfurter 200 (EUR/HUF 365.7), Open Food Facts 200 |
| Briefing signals via copied game modules | sources all `live`, temp 6.3°C, EUR/HUF 365.7 |
| Own API handlers (all 8 routes, local) | 200s with request/trace IDs; validation 400s correct |
| Python notebook | exit 0; OLS MAPE 3.01% vs naive 21.13%; stockout AUC 0.774; A/B p=0.0064 |
| Browser QA `game/tests/qa.mjs` (headless Chromium) | full 3-day Recruiter playthrough, grade A; help search, context help, onboarding skip, ops log + incident fallback; desktop+mobile screenshots, no horizontal overflow |
| Screenshots | `game/screenshots/` — 13 desktop + 12 mobile, every main screen |
| Clean-unzip test | `fresh-forecast-mvp.zip` rebuilt 2026-12-19 with the asset-upgraded game and refreshed manual screenshots: 24.13 MB, 214 files (243 zip entries incl. directories), 0 raw GLB; unzipped clean into `/tmp/ff-clean`: zip integrity OK, local server HTTP 200 for `/`, `/game/`, `game/index.html` and the manual PDF; engine tests re-run from the unzipped copy 13/13 pass |

Known QA caveat: in this sandbox, headless Chromium cannot reach external
APIs (proxy tunnel) or localhost (local-network checks), so browser QA runs
from `file://` and external calls fall back there; the same calls succeed
live from Node/curl (above) and will in a normal browser. Console errors in
QA are limited to those sandbox network blocks.


- User Manual redesigned 2026-12-19 to editorial magazine quality (34 pages, A4, ~3.9 MB (incl. new Ch. 05 security)): full-bleed cover, chapter openers, spine/running heads/footers, two-column text, annotated screenshots, scoring/MAPE bar charts, Bronze→Silver→Gold and service-map flows, honesty matrix. Source: `manual/manual.html` + `manual/build.sh` (WeasyPrint). Screenshots (`manual/img/shot-*.jpg`) were swapped to the asset-upgraded game captures on 2026-12-19, including the new Live Store on the chapter opener and Live Store page.

## Known limitations

- Canvas store is a stylised diorama, not key-art fidelity; labels and
  agents are readable, shelves thin through the day.
- Observability state is in-memory per serverless instance (demo-grade).
- MCP is stdio-only, dependency-free JSON-RPC (no official SDK/HTTP yet).
- API has no auth (synthetic demo data; OAuth/API keys are roadmap). Rate limiting is in-memory per instance (demo-grade).
- Databricks/Dynatrace are simulated architecture / style — never claimed
  as production use. CV claims must match László's real experience
  (still to confirm: Python/SQL/Databricks depth, degree, languages).

## Next steps

1. László reviews screenshots + plays Recruiter Mode; confirm CV claims.
2. Approve Vercel deploy (Root Directory = `game`) and GitHub push.
3. Record 90-second demo video; add live link + QR to CV/cover letter.
4. Optional: 7-day campaign, more SKUs, sound, leaderboard.

## Asset-upgrade pass (2026-12-19)

László's requirement: not only the concept screens, the game software itself
must be graphically detailed — people must not be puppets/primitives.

Delivered in the live store (`game/app.js` canvas renderer):

- **Procedural sprite atlases** (`game/assets/sprites/`, generated by
  `assets/generate_assets.py`, Pillow 3x supersampling): 12 characters
  (8 customer archetypes + cashier/restocker/manager/warehouse), 4 directions,
  4-frame walk, idle/pick/pay poses, detailed faces/hair/clothing/shoes;
  12 product packs with Hungarian labels; 8 props (cart, basket, crate,
  pallet jack, forklift, plant, pallet boxes, promo sign).
- **Meshy 3D assets rendered to isometric sprites**
  (`game/assets/sprites/meshy/*.webp`, 1.4 MB total): 5 rigged characters
  with real walk cycles (8 frames x 4 azimuths; `Walking_Woman` clip for the
  young woman, `walking_man` for the rest) and 8 props (cart, basket, pallet
  jack, fridge, bakery shelf, vegetable crate, checkout counter, delivery
  truck). Raw GLBs (31–243 MB, 1.4 GB source in `assets-src/meshy/`, outside
  the bundle) were locally simplified (gltf-transform weld + meshoptimizer
  decimate) and rendered headless with three.js (orthographic, 26.565°
  elevation), then WebP-optimized (4.8 MB PNG -> 0.6 MB WebP for static
  sprites). **No raw GLB is in the zip.** Meshy credits: 446/450 spent,
  balance 654; no further Meshy spend in this pass. Provenance:
  `assets-src/meshy/manifest.json` + `MESHY_REPORT.md`; plan/status:
  `game/ASSET_UPGRADE.md`; licence/source notes: `game/assets/manifest.json`.
- **Store detail**: department fixtures (produce crates, bakery rack, glass
  fridges, meat counter, chest freezers, drinks shelf), product packs on
  3 shelf levels thinning through the day with empty-slot outlines, yellow/red
  price tags with real Ft prices, promo island with "HETI AKCIÓ -30%" sign,
  checkouts with belts/screens/scanner flash, warehouse with roller door,
  forklift, pallet boxes, arriving delivery truck, floor tiles/aisle arrows,
  walls/windows/posters, shadows, depth sorting, pick sparkle and low-stock
  pulse effects. Labels render on top, clamped inside the canvas.
- **Animation**: customer routes (enter -> shop/pick -> queue/pay -> exit),
  staff roles (cashiers at tills, restockers, manager, warehouse), cart/basket
  pushing, restocking, truck arrival. Fixture layer is cached offscreen and
  HUD DOM writes throttled for performance; headless software-render FPS in
  this sandbox is not representative of a real GPU (blank page ~39 FPS here).
- **Fallbacks**: any missing Meshy sprite falls back to the procedural atlas;
  missing atlas falls back to simple shapes. Service worker cache bumped to
  `fresh-forecast-v2` including sprite atlases.
- Before/after evidence: `game/screenshots/before-after/`
  (before/after desktop + mobile store).

## Demo video (2026-12-19)

- `demo-video/fresh-forecast-demo-90s.mp4` — 89.7 s, 1920×1080, H.264 + AAC,
  9.3 MB. Real headless-Chromium gameplay recording (Playwright video) of the
  Recruiter Mode flow: landing → briefing → Forecast Lab model switch →
  Decision Board → live store with moving customers → dashboard → boardroom →
  API/observability + Data Room, with opening/closing title cards.
- English TTS narration (210 words, professional voice, loudness-normalised
  to about −17 LUFS integrated, −1.3 dBTP), burned-in English subtitles,
  plus `fresh-forecast-demo-90s.srt`, `fresh-forecast-narration.txt` and
  `fresh-forecast-demo-poster.jpg` in the same folder.
- Narration stays honest: unofficial portfolio demo; Databricks/Dynatrace
  patterns labelled simulated.
- QA: 9 extracted frames reviewed (title, briefing, forecast, decision,
  store, dashboard, boardroom, observability, end card) — subtitles readable
  and in sync with scenes; ffprobe verified duration/codecs.


## Security & playability flagship upgrade (2026-12-19, 40-specialist pass)

Integrated from `security-40/` (39 specialist deliverables + integrator).
**Honesty: no live SOC/SIEM/WAF is claimed anywhere** — simulated parts are
labelled Simulated in UI, manual and docs; implemented controls run in code.

### Security & Trust Center (new screen, nav + key S)
- Posture score by 6 areas (identity/API/data/appsec/monitoring/readiness)
  with 14-day trend, driven by the player's incident decisions (simulated model).
- SIEM-style event stream with severity filter + MITRE ATT&CK / OWASP labels
  (simulated SOC), STRIDE threat-model table (5 components), RBAC matrix
  (simulated IdP), GDPR/privacy register, ISO 27001/NIS2 mapping (roadmap,
  no certification claimed), controls matrix implemented/simulated/roadmap.
- Incident simulator: all 7 scenarios as timed drills with explanations.
- AI guardrail tester + hash-chained audit log viewer with one-click
  integrity verification and tamper simulation on a copy.

### Incident response in the 3-day pilot
- Day 1 phishing + prompt injection; Day 2 credential stuffing + API abuse;
  Day 3 privilege escalation + data exfiltration + model poisoning.
- 45 s decision clock per alert (pausable for accessibility, keys 1–3;
  timeout = delay, score 5 + highest cost). Each option: quality score,
  HUF response cost into the day's profit, optional queue/availability hit.
- Security average = **15% of final grade** (operations 85%); daily security
  mission (≥70); dashboard security + posture cards; save/continue persists
  incident state; every resolution audit-logged.

### Real hardening (implemented + tested)
- `game/vercel.json`: CSP (self + 4 keyless API origins, object-src none,
  frame-ancestors none), HSTS, nosniff, Referrer-Policy, Permissions-Policy,
  COOP/CORP, API + sw.js overrides, asset caching.
- API (`game/lib/security.mjs` wired into `handlers.mjs`, mirrored to
  `repo/integrations/`): field allowlists, type/range validation,
  sanitisation, prototype-pollution guard, 64 KiB body cap (413),
  token-bucket rate limiting (60/min, incident 5/min, 429 + Retry-After),
  narrowed CORS (allowlist echo, no wildcard), security headers on every
  response, safe errors (generic 500, malformed JSON 400), new
  `GET /api/security` (9th endpoint, OpenAPI updated both copies).
- SHA-256 hash-chained audit log in browser (localStorage, checkpointed)
  and API (in-process); UI verification + tamper demo.
- Copilot prompt-injection screening (EN+HU) before answering + output
  validation; blocked attempts audit-logged and counted.
- Supply chain: `game/tools/security-audit.mjs` generates
  `game/security/sbom.cdx.json` (CycloneDX, file hashes),
  `secret-scan-report.json` (clean), `dependency-audit.json` (zero deps).

### Playability / accessibility
- Existing missions/score transparency/decision preview/undo/save-continue/
  difficulty verified in playthrough; added S shortcut + 1–3 incident keys,
  security help topics + context help + tour step, WCAG patch (visible
  focus, contrast repairs, 44 px targets, iOS input size, copilot drawer
  styles, sticky mobile CTA, reduced-motion, forced-colors), mobile
  decision-grid overflow fix.

### QA evidence (security pass, actually run 2026-12-19)
- Engine + security tests `node --test game/tests/engine.test.mjs
  game/tests/security.test.mjs`: **25/25 pass** (7-scenario schedule, 15%
  grade swing, cost/queue consequences, audit tamper, injection guardrail,
  API validation/CORS/headers/rate-limit, vercel.json header set, secret scan).
- Integrations `node repo/integrations/tests/run-tests.mjs`: **40/40 pass**
  (incl. narrowed CORS, unknown-field/proto rejection, /api/security, 429).
- Secret scan `--check`: 30 files, 0 findings; SBOM 30 components.
- Browser QA `game/tests/qa.mjs` (headless Chromium, file://): full 3-day
  Recruiter playthrough resolving all 7 incidents (security 100/100,
  grade A), Security Center checks (posture/SIEM label/STRIDE/no-live-SOC,
  drill timer + resolution, audit verify, injection tester), desktop+mobile
  screenshots incl. `desktop-security.png`, `desktop-security-incident.png`,
  `desktop-security-drill.png`, `mobile-security.png`,
  `mobile-security-incident.png`; console errors only sandbox proxy blocks
  for external APIs (18, excluded as before). Final run: **62/62 checks passed** (one mobile overflow, 3 px decision grid, found and fixed between runs).
- Manual: new Ch. 05 "Biztonság, nem díszlet" (pp. 25–30) with Security
  Center + incident screenshots; PDF rebuilt with WeasyPrint: **34 pages**.

### Honest caveats
- Posture/SIEM/RBAC/MFA are simulated models/designs, not connected systems.
- Rate limiter + API audit chain are in-memory per serverless instance.
- CSP/HSTS only take effect on Vercel deploy (not file://); deploy still
  needs separate approval. Secret scan is regex-pattern based.
- Demo video predates the security layer (does not show it).

- Zip rebuilt with security layer + security-40 package: `fresh-forecast-mvp.zip` ~36.7 MB, 398 files; clean-unzip verified (tests 25/25 + 40/40 from unzipped copy, HTTP 200 game + manual).


## Engine & intelligence upgrade (2026-12-19, v1.2.0)

New pure core `game/intelligence.js` (browser + Node, zero dependencies),
surfaced on a new **Intelligence** screen and as an ensemble card in the
Forecast Lab. Honesty labels unchanged: simulated telemetry is labelled;
no live LLM/Databricks/SOC claimed; Copilot remains local rule-based with
visible tool traces (now with a chained tool-plan generator).

### Game engine (implemented)
- Deterministic fixed-timestep store simulation separated from rendering:
  15 sim-second steps, binary-heap event queue (serialisable), seeded RNG
  with state save/restore, replay hash of the event log (same seed +
  decisions = identical hash, unit-tested).
- Customer AI: shopping lists, budgets, price sensitivity (skips overpriced
  items), substitution on stockout, shortest-queue choice, patience-based
  abandonment with basket return; A* pathfinding on the store grid with
  corner-cut prevention and spatial-hash collision avoidance; staff
  restock priorities by cover ratio and shelf life.
- Demand intelligence: intraday footfall curve, cross-price elasticity
  (substitutes/complements), expiry cohorts with FEFO spoilage,
  Erlang-C-flavoured queue wait + patience conversion.
- Performance: object pooling (agent reuse measured), spatial hash,
  FPS meter + adaptive quality controller in the live store (60 Hz fixed
  agent steps decoupled from render). Headless sandbox FPS measured 6.3
  (software rendering, quality auto-dropped to low) — not representative
  of a real GPU; reported honestly, not as a 60 FPS claim.

### Data & AI intelligence (implemented)
- Ensemble forecast: naive + MA7 + ridge regression (full weekday dummies)
  + gradient-boosting stumps, inverse-MAPE² weights from 7-day backtest,
  conformal residual intervals with coverage reporting, feature
  importance with direction. Average ensemble backtest MAPE **10.9%**
  across 12 SKUs (56-day history), vs naive ~28%.
- Pareto optimiser over order × discount with margin/availability
  constraints and demand-uncertainty integration (σ=12%): real
  profit/waste/availability frontier (12 points on the croissant case).
- Stockout classifier: logistic + Platt calibration (AUC 0.838 on seeded
  scenarios), threshold precision/recall analysis, driver contributions.
- Customer segmentation: seeded k-means++ on basket/frequency/promo/price
  features with profile-based segment names.
- Drift/anomaly: PSI + two-sample KS + CUSUM with alert recommendation.
- A/B: power/sample-size calculator + sequential-peeking alpha-spending
  warning. Adaptive difficulty + consequence event deck. Explainable
  security risk score + 7 MITRE-mapped detection rules (security flagship
  strengthened, telemetry still simulated and labelled).

### QA evidence (v1.2.0, actually run 2026-12-19)
- `node --test game/tests/engine.test.mjs game/tests/security.test.mjs
  game/tests/intelligence.test.mjs`: **41/41 pass** (incl. determinism /
  replay-hash, A*, pooling, ensemble-beats-naive, Pareto constraints,
  calibration, drift detection, performance budgets: agent sim 120
  customers/300 min ≈ 0.3 s, ensemble 12 SKUs ≈ 0.4 s in Node).
- Integrations: **40/40 pass**.
- Browser QA `game/tests/qa.mjs` (headless Chromium, file://): **72/72
  checks** — full 3-day playthrough with 7 security incidents, Security
  Center, new Intelligence screen + Forecast Lab ensemble card + store
  FPS meter, desktop+mobile screenshots (`desktop-intelligence.png`,
  `desktop-forecast-ensemble.png`, `desktop-store-fps.png`,
  `mobile-intelligence.png`), no overflow, console errors only sandbox
  proxy blocks (18).
- Manual: new Ch. 06 "Motor és intelligencia" (pp. 34–35) with
  Intelligence screenshot; PDF rebuilt: **36 pages, ~4.1 MB**.
- Zip rebuilt: `fresh-forecast-mvp.zip` 38.3 MB, 371 files, 0 raw GLB; clean-unzip verified (41/41 + 40/40 tests from unzipped copy, HTTP 200 game/intelligence.js/manual).


## Visuals, sprites, engine & intelligence upgrade (2026-12-19, v1.3.0)

No Meshy credits spent (existing assets only), no deploy/GitHub, security
flagship unchanged, honesty labels unchanged.

### Látvány / visuals (implemented)
- Live store: time-of-day light mood (warm morning -> bright midday -> amber
  evening wash), back-of-store haze (depth feel), polished-floor gloss
  streaks, pooled ambient particles (bakery steam, fridge cold mist, promo
  sparkles, dust; quality-gated, off on low), animated AKCIÓ starburst badge
  + promo glow pulse, seasonal garland on the back wall, gentle camera
  breathing (render transform only; simulation coordinates unchanged).
- Agents: two-layer soft contact shadows, speed-matched step frequency,
  idle breathing + weight shift, phone-checking pose (loyalty app) for some
  waiting shoppers.
- UI: unified `--ff-*` design tokens, micro-animations (screen fade, card
  entrance stagger, hover lift on fine pointers, press states), dashboard/
  landing/store-stage polish, measured contrast repairs (muted 6.53:1),
  44px+ targets, reduced-motion and forced-colors preserved.

### Sprites / assets (implemented, `game/assets/sprites/v13/`, 3.9 MB, 77 files)
- Sharpened drop-in atlases (alpha de-fringe, unsharp, contrast/colour):
  characters sharpness 2.1x, products 1.9x, props 2.0x, Meshy sprites 4.0x
  average (Laplacian variance); fringe share down (e.g. characters
  18.0% -> 14.5%). Renderer now loads v13 paths.
- HD product packs `products_hd.png` (192x256 cells, 2x) with richer
  packaging detail and Hungarian labels; 12 individual product PNGs.
- New procedural sprites: shadow blob, sparkles, steam puff, cold mist,
  dust mote, AKCIÓ starburst, coupon icon, phone marker, alert bubble,
  garland, snowflake, spring flower, price-tag templates, pallet/box/crate
  variants. Manifest with anchors (73 entries, verified 73/73),
  contact sheet, regenerable `generate_v13.py`. Zero Meshy spend.

### Intelligence (implemented, measured)
- Ensemble v1.3: seasonal naive (lag-7) added, log-target ridge/GBM,
  blocked out-of-fold CV weight optimisation (shrunk toward inverse
  MAPE²), relative conformal intervals, final models refit on full history.
  Honest rolling-origin (12 SKU, 56 d, 5 seeds): MAPE 10.78% -> **9.32%**,
  80% interval coverage 70% -> **85%**, 95% coverage 85.8% -> **96.7%**.
- Customer behaviour: impulse buying at promos, loyalty coupons (real
  revenue cost), households (pairs/families, shared list/budget);
  deterministic, legacy mode bit-exact. Balance: revenue +2.8..+6.1%.
- Copilot: structured `copilotExplain` (drivers/uncertainty/risks/next
  steps, numbers only from tools) wired into the Intelligence screen;
  EN+HU guardrail screen. Still rule-based, not a live LLM.

### QA evidence (v1.3.0, actually run 2026-12-19)
- `node --test` engine+security+intelligence: **47/47 pass** (incl. OOF
  calibration, honest rolling-origin, behaviour determinism/legacy hash,
  copilot explanation + guardrail EN+HU).
- Integrations: **40/40 pass**.
- Browser QA headless Chromium (file://): **72/72 checks**, full 3-day
  playthrough with 7 security incidents, desktop+mobile screenshots, no
  overflow, console errors only sandbox proxy blocks (18). Store FPS in
  sandbox software rendering ~4 (quality auto-dropped) — not a real-GPU
  figure, reported honestly.
- Before/after screenshots: `game/screenshots/before-after/v13/`
  (desktop+mobile store, landing, dashboard, intelligence).
- Manual screenshots refreshed (17), Ch. 06 updated, PDF rebuilt:
  **36 pages, ~4.0 MB**. TECH_STACK (both copies) and Help updated.
- Zip rebuilt with v13 sprites; clean-unzip verified, 0 raw GLB
  (see final numbers in the delivery report).

## Demo video refresh (2026-12-19, v1.2 security + intelligence)

- `demo-video/fresh-forecast-demo-90s.mp4` replaced with a new 97.0 s,
  1920×1080, H.264 + AAC recording (real headless-Chromium gameplay with
  visible cursor/clicks, English TTS narration, burned-in English subtitles
  plus updated `.srt`, narration txt and poster). Scene arc: landing →
  briefing + timed security-incident decision → Forecast Lab ensemble →
  decision board → live store interventions → dashboard/boardroom →
  Security & Trust Center (simulated SIEM stream, STRIDE, audit verify) →
  Intelligence (Pareto/segments/ensemble explanation) → API/observability →
  closing title. Narration names security as the flagship and the ensemble
  (10.9% MAPE) / deterministic agent engine; honesty labels kept (unofficial
  portfolio demo; SIEM/posture simulated; Copilot rule-based;
  Databricks/Dynatrace patterns simulated).
- Previous video preserved as `demo-video/fresh-forecast-demo-90s-v1.mp4`.
- Caveat: recording captured at 1280×720 and upscaled to 1920×1080; some
  scenes are time-compressed in edit (sandbox CPU contention made raw
  capture slower than real time). External APIs were blocked in the sandbox
  during capture, so briefing/ops show the labelled seeded fallback.
- Zip rebuilt with the new video + companions; integrity checked, 0 raw GLB.
  No deploy / GitHub push (still needs László's separate approval).

## Visual redesign, Meshy heroes & 255-product catalogue (2026-12-19, v1.4.0)

### Live store redesign (implemented, `game/app.js`)
- One painter's-algorithm pass: fixtures, props and people share a single
  depth-sorted list (depth = x + y of the ground footprint), so nobody is
  drawn over furniture in front of them; agents collide with fixture
  footprints, feet stay on open floor.
- Clean composition, few labels: one discreet department chip and one
  shelf-edge price tag per department, calm daylight backdrop, no colour
  patches or tag clouds.
- Catalogue lines dress the shelves as display cards (apple/baguette on
  produce/bakery tables, cheese-slices/orange-juice on gondola top shelves,
  salami/fries on meat/frozen counters); the promo island runs three rows —
  hero SKUs at the back, **Parkside tools in the middle row**, hero +
  catalogue mix at the front, AKCIÓ badge on the front-left corner.

### Hero products (Meshy, implemented)
- 12 hero SKUs as 768x768 transparent PNGs
  (`game/assets/sprites/v14/products/<id>.png`, contact sheet alongside),
  loaded with v13 PNG / atlas fallback. Meshy spend this round: **390 of the
  400-credit budget; balance 654 -> 264**. No further Meshy spend.

### Product catalogue (implemented calculation, simulated prices)
- **255 products, 11 categories**: fresh 26, bakery 20, dairy 22, meat 22,
  frozen 20, drinks 20, pantry 24, sweets & snacks 18, household 20,
  non-food 19, **Parkside DIY 44**. 12 hero SKUs flagged; 243 procedural
  512px packshots (`game/assets/sprites/v14/catalog/`), generator in
  `game/tools/generate_catalog.py`, details in `game/CATALOG_REPORT.md`.
- New Catalogue screen (top nav + landing card + `?screen=catalog` deep
  link): accent-insensitive search (HU+EN), category chips with counts,
  sort by name/price/stock/demand, product cards with price, stock,
  base demand, elasticity, shelf life, HERO/PARKSIDE badges, low-stock
  flag. Selecting any line runs a live elasticity forecast in the side
  panel: price slider (-30..+30%), promo-placement toggle (+25% uplift,
  labelled simulated assumption), demand = baseDemand x (price ratio)^eps,
  7-day weekday profile, revenue/day, stock cover, stockout risk and
  order advice. Labels kept: "Implemented calculation / Simulated prices".
- **Parkside source caveat:** the referenced Vercel `parkside-catalog`
  project was not reachable (404; only the `apex` project is visible in
  that team), so no data came from it. Model names are from public
  listings (lidl.de, toolie.hu, pepita.hu, multikisgep.hu, rankito.hu,
  ajanlatok.hu; checked 2026-12-19) and all prices are indicative /
  simulated HUF values, not live shelf prices. No Lidl logo anywhere;
  security flagship and implemented/simulated labelling unchanged.

### Mobile UI (implemented, `game/styles.css` + `index.html`)
- Compact brand row + horizontally scrollable nav/progress rows, wrapped
  readable mission chips, 2-col KPI grids, solid sticky action bar;
  overflow-free at 360/390/430 px incl. the new Catalogue screen.
- Mission chips now show the full label (no 34-character cut); the active
  progress/guided/topnav chip is scrolled into view on every render.

### QA evidence (v1.4.0, actually run 2026-12-19)
- `node --test game/tests/*.test.mjs`: **47/47 pass**.
- Integrations `repo/integrations/tests/run-tests.mjs`: **40/40 pass**.
- Browser QA headless Chromium via CDP on `file://` (localhost blocked in
  sandbox): **66/66 checks** — landing, catalogue (search "drill" = 7,
  Parkside filter = 44, price sort, select + slider recompute 12 -> 17/day),
  live store with v14 Meshy products, forecast, dashboard, full 3-day
  playthrough (grade A, 7/7 security incidents, 100 pts), mobile
  store/catalogue, catalogue overflow 360/390/430 = 0, active-chip
  visibility. Console errors: 70 total, all sandbox proxy / external-API /
  file://-manifest artefacts, **0 real errors**. Store FPS in sandbox
  software rendering ~4-17 (adaptive quality) — not a real-GPU figure.
- Final screenshots visually inspected (desktop + mobile store with v14
  products, catalogue desktop + mobile, landing, forecast, dashboard):
  `game/screenshots/v14-final-*.png`, `v14-catalog-*.png`. Iterations from
  inspection: Parkside chip count 88 -> 44 (double-count fix), floating
  shelf-end cards moved onto fixtures, nav fit at 1440 px.
- Manual: 19 screenshots refreshed to the new visuals, new catalogue page
  (Ch. 03, p.16), PDF rebuilt: **37 pages, ~5.2 MB** (Chrome printToPDF;
  `manual/build.sh` WeasyPrint path unchanged for normal environments).
- Service worker cache bumped (`fresh-forecast-v7-catalog`, catalogue
  scripts precached). Zip rebuilt without raw GLB (`assets-src/` excluded)
  and clean-unzip verified (see delivery report for size/file count).
- No deploy / GitHub push (still needs László's separate approval).

## Physics & occlusion fix (2026-12-19, v1.4.1)

László circled two defects on a phone screenshot: shoppers merged into
one blob at the entrance/checkouts, and assets behind the fridge showed
through / sorted wrongly, with a worker apparently standing on furniture.

Root causes found in code: every entrant spawned and respawned at one
shared door point; queue targets were the same point per till with no
slots; separation was a single positional pass at 0.55 tiles; movement
was straight-line into fixtures; fixture depth keys used the footprint
centre while people used their feet, so ordering flipped by position;
Meshy prop sprites are ~50% transparent silhouette with no solid body
behind them.

Fix — new deterministic physics core `game/physics.js` (browser +
Node, zero dependencies, no Math.random):
- Every agent is a circle (customer r=0.29, cart r=0.34, staff r=0.27)
  with velocity, acceleration (2.4 tiles/s^2) and speed limits.
- Steering: seek/arrive + separation with yield priority (settled
  agents hold their slot, travellers give way).
- Positional constraints iterated 10x: agent-agent non-overlap and
  circle-vs-AABB fixture collision with wall sliding (tangential
  velocity survives) plus committed wall-following around fixtures.
- Waypoint navigation: aisle graph (horizontal aisles, vertical gaps,
  queue-column entrances, door) with Dijkstra when the direct segment
  crosses a solid; deadlock detection by displacement, replanning
  around settled queue agents as obstacles, deterministic sidestep.
- Queue slots north of each till (cashiers moved behind the till),
  0.62-tile spacing, least-full till assignment, slot compaction as
  the head leaves. Entrance spawn spread over 5 door lanes, respawn
  only when the lane is clear. Unique shelf slots per shopper/visit.
- Rendering: one depth key family — fixtures sort by front-face
  centre, people by feet, cashiers just before their till; opaque
  backing bodies behind fridge/bakery/truck/checkout sprites; alpha
  de-fringe (white-matte un-premultiply) on all 37 Meshy sprites.

Measured (same 20-agent, 3-simulated-minute soak, overlap = centre
distance < sum of radii - 0.02):
- v1.4.0 algorithm replica: worst 32 overlapping pairs, overlap in
  100% of sampled steps, min distance 0.48 tiles.
- v1.4.1 physics: worst 0 overlapping pairs, min distance >= 0.50
  tiles in soak; live browser run worstOverlaps 0, minAgentDist 0.56
  (desktop and mobile), queue slots occupied [till,slot] distinct.
- New `game/tests/physics.test.mjs`: 9 tests — spawn spread, queue
  slot spacing/clearance, door crowd entry, staggered queue forming,
  fixture slide-around, head-on corridor, 20-agent 3-minute soak
  (zero overlaps, nobody inside a fixture), determinism (identical
  trajectories), depth-key ordering.
- Full suite: engine+security+intelligence+physics 56/56,
  integrations 40/40, browser QA full 3-day playthrough 72/72
  (0 real console errors; 18 sandbox proxy artefacts). Zip rebuilt:
  91.2 MB, 792 files, 0 raw GLB, integrity OK; clean-unzip retest
  physics+engine 22/22 and HTTP 200 on game/physics/manual. Screenshots: `game/screenshots/v141-store-
  desktop.png`, `v141-store-mobile.png`, zoom crops
  `v141-crop-fridge.png`, `v141-crop-entrance-queue.png`,
  `v141-crop-checkouts.png`. Manual store shots refreshed, service
  worker cache `fresh-forecast-v8-physics`.
- Caveats: overflow queue slot (4th in a column) settles within
  ~0.5 tile of its slot in a full queue; sandbox FPS remains a
  software-render figure, not real GPU. No deploy/GitHub, no Meshy
  credits spent, security flagship unchanged.

## Deploy attempt (2026-12-19, approved by László)

- Vercel connector connected (team henrik-fauls-projects, only project
  `apex` visible). `create_project` and `create_deployment` for a new
  `fresh-forecast` project both returned 403 forbidden ("You don't have
  permission to create the project"). The apex project was not touched.
- GitHub connector connected as HenrikFaul. `create_repository` returned
  403 "Resource not accessible by integration".
- Blocker: László must create the empty Vercel project `fresh-forecast`
  (Deployment Protection off) and the public GitHub repo `fresh-forecast`,
  and select the repo for the Muse GitHub App. Then deploy + push +
  QR + link insertion can proceed immediately. See DEPLOY.md.
