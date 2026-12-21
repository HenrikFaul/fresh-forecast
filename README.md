# Fresh Forecast — Retail Data & AI Simulation

**Version 1.0.0** · Unofficial portfolio concept for a Lidl Data & AI Specialist
application. Not affiliated with or endorsed by Lidl. All data is synthetic;
live signals come from free, keyless public APIs with seeded fallbacks.

Három nap. Egy budapesti áruház. Minden döntésed adat.

## Run the demo locally

From the repository root, unpack the checked-in assets and start a local static server:

    python3 game/tools/unpack_assets.py
    python3 -m http.server 8792 --bind 127.0.0.1 --directory game

Open http://127.0.0.1:8792/. On Windows, use the Python Launcher command py -3 if python3 is unavailable. Start Recruiter Mode and open Forecast Lab and Decision board to use Péntek, 16:00 inside the pilot. Production serverless API calls require the separate runtime; the local static server uses the labelled browser examples rather than promising parity.

See [Decision lab](game/DECISION_LAB.md) for what the integrated example implements, its test commands and boundaries.

## What's inside

- `game/` — playable MVP: landing, Recruiter Mode (3 min), 3-day pilot
  (briefing → Forecast Lab → decisions → live isometric store → dashboard →
  boardroom), How it works, Data Room, API & Observability, Help/Guide,
  context help (? button), optional onboarding tour.
- `game/api/`, `game/lib/`, `game/external-apis/` — deployable copies of the
  integration package: REST endpoints + OpenAPI (`game/openapi.yaml`).
  Deploy `game/` to Vercel (Root Directory = `game`) and `/api/*` goes live
  with the game. See `game/vercel.json`.
- `repo/` — companion evidence: Python analysis (pandas/NumPy/scikit-learn
  with graceful fallback), SQL Bronze→Silver→Gold, architecture/model-card
  docs, and `repo/integrations/` (canonical API + MCP + observability
  package with tests).
- The published manuals are unpacked from the checked-in game/manual-pack files into game/manual.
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

Browser QA needs Playwright and Chromium. Run against the local game HTTP server, not file://. The decision lab is independent of external feeds when served locally. The current app does not register an offline PWA cache.

## Honesty labels

Implemented vs simulated vs roadmap is documented in
`repo/integrations/TECH_STACK.md` and in the in-game Data Room.
"Databricks-ready architecture" and "Dynatrace-style observability" are the
accurate phrases — no production Databricks/Dynatrace tenant is claimed.
