# Fresh Forecast — Architecture

> Unofficial portfolio demo. All data is synthetic.
> Labels: **Implemented** (runs in the game/repo) · **Simulated** (modelled
> in-game) · **Notebook equivalent** (runnable Python/SQL here) ·
> **Production design** (how it would be built for real).
>
> Nothing in this document claims production Databricks operation. The
> platform layer is a design, demonstrated as a simulation in the game and
> as Spark SQL / Python in this repo.

## 1. Overview

```text
POS / Inventory / Weather / Promotions        synthetic generator (Implemented)
                |
        Bronze Delta tables                    raw, append-only, as-received
                |                              (Production design; sql/01)
   Data quality + deduplication                (Notebook equivalent; sql/01)
                |
        Silver curated tables                  typed, validated, conformed
                |
 Feature build + Gold aggregates               (Notebook equivalent; sql/02, sql/03)
                |
 Forecast / Elasticity / Stockout models       (Implemented; notebooks/)
                |
 MLflow tracking + drift monitoring            (Simulated in game;
                |                               Production design below)
 Dashboard + Store Manager App + Alerts        (Implemented as game UI;
                                                Simulated as a platform)
```

The game compresses this into one playable day loop: morning briefing
(ingestion + data incident) → Forecast Lab (models) → decision board
(ordering/pricing) → live store (operations) → evening dashboard (Gold KPIs)
→ boardroom (communication). The architecture below is the same loop at
production scale.

## 2. Lakehouse layers (Bronze / Silver / Gold)

### Bronze — raw landing
- **Purpose:** immutable record of what each source sent, exactly as sent.
- **Tables:** `bronze.pos_transactions`, `bronze.inventory_snapshots`
  (see `sql/01_bronze_to_silver.sql`), plus weather/promo feeds in production.
- **Rules:** append-only; no casting or filtering; ingestion metadata
  (`ingested_at`, `source_file`) on every row; partitioned by arrival time so
  late files never silently rewrite a business date.
- **Production:** Databricks Auto Loader / structured streaming into Delta;
  schema evolution in `addNewColumns` mode with alerts on unexpected drift.
- **Label:** Production design. In the demo, the synthetic generator plays
  the role of the source systems.

### Silver — trusted, conformed
- **Purpose:** one clean, typed, deduplicated version of each entity that
  every downstream consumer can trust.
- **Transformations** (`sql/01`): `TRY_CAST` typing, promo-flag normalisation
  across feed versions, deduplication on `transaction_id` keeping the
  earliest-ingested copy, hard DQ rules (missing IDs, non-positive quantity,
  negative price, invalid dates), soft warnings kept as `dq_flags`.
- **Quarantine:** rejected rows land in `silver.pos_quarantine` with a
  machine-readable `reject_reason` and the raw payload. Nothing is silently
  dropped; quarantine rate is a monitored KPI (alert above ~1%).
- **Dimensions:** `silver.dim_product` (6 categories, cost, shelf life),
  `silver.dim_store`. Forecasts land in `silver.demand_forecast` **as
  issued**, with `forecasted_at`, so backtests are point-in-time correct.
- **Label:** Notebook/SQL equivalent (Spark SQL provided, not run on a live
  workspace); the data-incident gameplay is Implemented.

### Gold — business-ready aggregates & features
- **Purpose:** the exact grains decisions are made at, pre-aggregated so the
  dashboard, backtest and boardroom all reconcile to the same numbers.
- **Tables:**
  - `gold.daily_sales_by_category` (`sql/02`) — store × category × day:
    revenue, margin, promo share, forecast error, waste rate, availability.
  - `gold.stockout_risk_features` (`sql/03`) — store × product × day model
    features with a point-in-time-correct stockout label.
- **Label:** Notebook/SQL equivalent; the evening dashboard reading the same
  KPI definitions is Implemented in the game.

## 3. Modelling layer

| Model | Method | Where |
|---|---|---|
| Demand forecast | Naive / 7-day MA baselines vs OLS regression on weekday, weather, promo, price, payday, event, competitor features; 28-day backtest (MAPE/MAE/bias) | Implemented — notebook §2, game Forecast Lab |
| Price elasticity | Log-log regression per category; coefficient = elasticity | Implemented — notebook §3 |
| Stockout risk | Logistic regression on stock cover, promo, weekend, weather, competitor | Implemented — notebook §4; features in `sql/03` |
| A/B evaluation | Two-proportion z-test, lift, 95% CI | Implemented — notebook §5, game A/B scene |
| Drift detection | PSI on feature distributions + forecast-error monitoring | Implemented — notebook §6; drift event Simulated in game |

Baselines are always reported next to the "real" model. A model that cannot
beat yesterday-equals-today or a 7-day moving average does not ship, however
sophisticated it looks.

## 4. MLflow & model lifecycle (production design)

Simulated in the game's Data Room; designed here as it would run on
Databricks:

1. **Experiment tracking:** every training run logs parameters, feature set,
   data window, backtest MAPE/MAE/bias (forecast), AUC (stockout), and the
   git commit. Runs are comparable because the data snapshot (Delta version)
   is logged too.
2. **Model registry:** champion/challenger aliases. Promotion to champion
   requires beating the incumbent on a held-out backtest window **and** on
   business guardrails (waste rate, availability), not MAPE alone.
3. **Batch scoring:** a scheduled job scores tomorrow's store × product grid
   into `gold.stockout_risk_scores` and `silver.demand_forecast`, stamped
   with model name/version for auditability.
4. **Rollback:** previous champion stays registered; one alias change rolls
   back. The game makes this a player decision after a drift alert.
5. **Feature store:** `gold.stockout_risk_features` is the offline feature
   table; point-in-time joins (as in `sql/03`) prevent leakage. An online
   store is unnecessary at daily ordering cadence — batch is the honest
   architecture here, and saying so is part of the design.

## 5. Monitoring & alerting (production design, partly implemented)

| Signal | Threshold (starting point) | Action |
|---|---|---|
| Quarantine rate (Silver DQ) | > 1% of Bronze rows/day | Page data on-call; hold Gold publish |
| Duplicate rate absorbed | spike vs 28-day baseline | Check POS retry / file replay |
| Forecast bias (28d, per category) | \|bias\| > 5% | Investigate; candidate retrain |
| Forecast MAPE degradation | +3 pp vs champion backtest | Challenger training run |
| Feature drift (PSI) | 0.1–0.25 watch; > 0.25 act | Investigate cause before retraining |
| Stockout model AUC (weekly labels) | drop > 0.03 vs validation | Recalibrate / retrain |
| Pipeline freshness | Gold not ready by 06:00 | Alert; dashboard shows staleness banner |

Principles: drift is a question, not an automatic retrain — a competitor
promotion shock (notebook §6) is a real regime change the model should learn
from, while a broken weather feed is a data bug to fix, and PSI alone cannot
tell them apart. Every alert links to the run, the data version, and the
quarantine/DQ summary that explains it.

Implemented today: PSI computation and forecast backtest metrics in the
notebook; drift alert + retrain/rollback choice as gameplay. The scheduled
jobs, paging and dashboards above are production design.

## 6. Serving & consumption

- **Executive dashboard:** Gold KPIs (`sql/02` queries) — revenue/margin,
  availability, waste, forecast accuracy, opportunity map. Implemented as
  the game's evening dashboard.
- **Store Manager App:** tomorrow's stockout-risk ranking with plain-language
  reasons ("promo + Saturday + low cover"), top-up suggestions a human
  approves. Simulated in-game; explainable-suggestion pattern Implemented.
- **Alerts:** DQ failures, drift, predicted stockouts on high-margin lines.
  Simulated.
- **Human-in-the-loop:** models recommend order quantities and prices;
  store/central teams approve. Overrides are logged so AI-vs-human decision
  quality can be compared — Implemented in the game, designed for production.

## 7. Engineering practices

- **Reproducibility:** seeded synthetic generator (notebook §1); same seed,
  same data, same metrics — in the game and the notebook.
- **Idempotent pipelines:** partition-overwrite / MERGE per business date;
  re-running a day never double-counts (`sql/01–03`).
- **Point-in-time correctness:** forecasts stored as issued; features use
  only pre-open information (`sql/03` header).
- **Version control:** game, notebook, SQL and docs in one repo; deploy is a
  static site (Vercel, root directory = `game/`), no build step to break.
- **Testing (production design):** DQ expectations on Silver (row counts,
  null rates, referential integrity to dimensions), unit tests on metric
  functions (MAPE, PSI, z-test), backtest regression tests before model
  promotion, dashboard screenshot QA.

## 8. What production would add (and this demo does not claim)

- Real POS/inventory/weather integrations and their failure modes.
- Unity Catalog governance, row/column security, PII handling for loyalty data.
- Multi-store hierarchy, regional assortment, supplier lead-time variability.
- Cost optimisation (cluster sizing, Photon, serverless SQL warehouses).
- Formal model risk management: approval workflow, documentation standards,
  periodic revalidation.

Listing these is deliberate: the demo shows the thinking and the working
core; it does not pretend the platform around it already exists.
