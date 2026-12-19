# Fresh Forecast — Retail Data & AI Simulation

**Version 1.0.0** · Unofficial portfolio concept for a Lidl Data & AI Specialist
application. Not affiliated with or endorsed by Lidl. All data is synthetic;
live signals come from free, keyless public APIs with seeded fallbacks.

Három nap. Egy budapesti áruház. Minden döntésed adat.

## Try it in 10 seconds (no install)

Open **`game/index.html`** in any current browser (Chrome, Edge, Firefox,
Safari). The full game runs from the file directly — models, store
simulation, dashboard, help/guide and onboarding tour included.
Live API signals and the `/api/*` endpoints need http(s) hosting; offline
or on `file://` the game automatically uses seeded fallbacks and a local
mock of the same engine, and stays fully playable.

## One-click local server (recommended)

| OS | Command |
|---|---|
| Windows | double-click `start.bat` |
| macOS | double-click `start.command` (or `./start.sh`) |
| Linux | `./start.sh` |

These start a static server on <http://localhost:8765/game/> and open your
browser. Requires Python 3 (preinstalled on macOS/Linux; on Windows get it
from python.org or use `npx serve .` with Node). No dependencies to install.

Manual equivalent:

```bash
python3 -m http.server 8765   # then open http://localhost:8765/game/
```

## What's inside

- `game/` — playable MVP: landing, Recruiter Mode (3 min), 3-day pilot
  (briefing → Forecast Lab → decisions → live isometric store → dashboard →
  boardroom), How it works, Data Room, API & Observability, Help/Guide,
  context help (? button), onboarding tour, PWA (manifest + service worker).
- `game/api/`, `game/lib/`, `game/external-apis/` — deployable copies of the
  integration package: 8 REST endpoints + OpenAPI (`game/openapi.yaml`).
  Deploy `game/` to Vercel (Root Directory = `game`) and `/api/*` goes live
  with the game. See `game/vercel.json`.
- `repo/` — companion evidence: Python analysis (pandas/NumPy/scikit-learn
  with graceful fallback), SQL Bronze→Silver→Gold, architecture/model-card
  docs, and `repo/integrations/` (canonical API + MCP + observability
  package with tests).
- `manual/` — magazine-style user manual
  (`fresh-forecast-user-manual.pdf`, 16 pages), 2-minute quick start
  (`TRY_IT.md`) and the manual source (`manual.html` + `img/` + `build.sh`).
- `design-terv.md` — full design document (Hungarian).
- `BUILD_REPORT.md` — build/QA report with test evidence.

## Optional parts (Node / Python)

Only needed for the evidence layer, not to play:

```bash
node --test game/tests/engine.test.mjs                 # engine unit tests (13)
node repo/integrations/tests/run-tests.mjs             # API/MCP/observability/security (40)
node repo/integrations/tests/mcp-smoke.mjs             # MCP stdio smoke test
node repo/integrations/external-apis/test-live.mjs     # live keyless APIs
python3 repo/notebooks/fresh_forecast_analysis.py      # forecast/elasticity/A-B/drift
```

Browser QA (needs playwright-core + Chromium):
`node game/tests/qa.mjs "file://$PWD/game/index.html"` — full playthrough,
screenshots into `game/screenshots/`, desktop + mobile overflow checks.

## System requirements

Any device with a current browser; ~10 MB disk. Node ≥ 18 and Python ≥ 3.10
only for the optional tests/notebook. Internet only for live API signals —
everything else works offline after first load (PWA cache).

## Honesty labels

Implemented vs simulated vs roadmap is documented in
`repo/integrations/TECH_STACK.md` and in the in-game Data Room.
"Databricks-ready architecture" and "Dynatrace-style observability" are the
accurate phrases — no production Databricks/Dynatrace tenant is claimed.
