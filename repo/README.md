# Fresh Forecast — Retail Data & AI Simulation

### Friss előrejelzés — kiskereskedelmi Data & AI szimulátor (portfóliódemó)

> **Seven days. One store. Every decision is data.**
>
> An unofficial, playable portfolio demo built for a Data & AI Specialist
> application (Budapest, ref. 768968). You run a discount grocery store for
> seven simulated days: forecast demand, set prices and promotions, order
> fresh stock, react to data incidents and model drift, run an A/B test,
> and present the results to management.

This repository is the **companion material** to the browser game: a runnable
Python analysis, Databricks/Spark SQL examples, and architecture / model
documentation. The game itself lives in the sibling `../game/` folder.

---

## Honesty labels used everywhere

This project deliberately separates what is real from what is illustrative.
The same four labels appear in the game, this README, and the docs:

| Label | Meaning |
|---|---|
| **Implemented** | Actually runs — in the browser game and/or in this repo. |
| **Simulated** | The process is modelled in-game (e.g. a Databricks job, MLflow run, drift alert), but no real platform is behind it. |
| **Notebook equivalent** | The same method is available as runnable Python/SQL in this repo. |
| **Production design** | How it would be built in a real environment. A design, not a claim of production experience. |

> **Disclaimer:** Fresh Forecast is an **unofficial portfolio concept**. It is
> not affiliated with, endorsed by, or produced for Lidl. All data is
> synthetic, all products are generic, and no real Lidl systems, data, or
> internal processes are represented. Databricks, MLflow, Delta Lake and
> similar platform elements are **simulated / production-design** material —
> this project does **not** claim production Databricks experience.

---

## Run the game

The game is a static site in `../game/` (no build step, no registration):

```bash
cd ../game
python3 -m http.server 8000
# open http://localhost:8000  (index.html)
```

Opening `../game/index.html` directly from disk also works in most browsers,
but a local server is recommended so relative asset paths behave identically
to the deployed version.

- **Recruiter Mode (~3 min):** guided path — briefing → forecast decision →
  live store → A/B test → executive dashboard → competency map.
- **Full Week (12–18 min):** seven days with a data incident, a drift event,
  and a closing boardroom presentation.

## Run the Python example

```bash
cd notebooks
pip install -r requirements.txt   # numpy + pandas required; scikit-learn optional
python3 fresh_forecast_analysis.py
```

The script is a notebook-equivalent file (`# %%` cells — open it in VS Code
or Jupyter with the Python extension to run cell by cell). It generates
seeded synthetic FMCG data and prints a tabular summary of:

1. **Demand forecast** — naive vs 7-day moving average vs OLS regression with
   calendar/weather/promo features, backtested with MAPE / MAE / bias.
2. **Price elasticity** — log-log regression; the price coefficient is the
   elasticity, reported per category with R².
3. **Stockout risk** — logistic regression on stock cover, forecast demand,
   lead time, promotion and weekend flags; reported with AUC and accuracy.
4. **A/B test** — two-proportion z-test with p-value, lift and 95% CI
   (normal CDF via `math.erf`, so **scipy is not required**).
5. **Drift** — Population Stability Index (PSI) between a baseline window and
   a shifted window, with the usual 0.1 / 0.25 interpretation bands.

If **scikit-learn** is installed it is used for the regression/classification
models; otherwise the script falls back to NumPy OLS / gradient-descent
logistic regression and prints that it did so. Either way it runs end-to-end
with only NumPy + pandas.

## SQL examples

Databricks / Spark SQL dialect, commented, in `sql/`:

| File | What it shows |
|---|---|
| `01_bronze_to_silver.sql` | Bronze → Silver: deduplication (`ROW_NUMBER`), type casting, data-quality filters, quarantine of rejected rows. |
| `02_daily_sales_gold.sql` | Silver → Gold: daily store × category aggregates, forecast-vs-actual, waste and availability KPIs. |
| `03_stockout_risk.sql` | Feature build for the stockout classifier: stock cover, lead time, promo/weekend flags, labelled outcome. |

These are **notebook/SQL equivalents + production design**: written to run on
Databricks SQL / Spark against Delta tables, but not executed against a real
workspace as part of this demo.

## Repository layout

```text
repo/
  README.md                     <- you are here
  notebooks/
    fresh_forecast_analysis.py  <- runnable analysis (# %% cells)
    requirements.txt
  sql/
    01_bronze_to_silver.sql
    02_daily_sales_gold.sql
    03_stockout_risk.sql
  docs/
    architecture.md             <- Bronze/Silver/Gold, MLflow, monitoring
    model_cards.md              <- forecast / elasticity / stockout / A-B
    data_dictionary.md          <- tables, columns, definitions
../game/                        <- static browser game (separate folder)
  index.html
```

## Architecture (summary)

```text
POS / Inventory / Weather / Promotions        (synthetic in the demo)
                |
        Bronze Delta tables                    raw, append-only, as-received
                |
   Data quality + deduplication                sql/01_bronze_to_silver.sql
                |
        Silver curated tables                  typed, validated, conformed
                |
 Feature build + Gold aggregates               sql/02, sql/03
                |
 Forecast / Elasticity / Stockout models       notebooks/fresh_forecast_analysis.py
                |
 MLflow tracking + drift monitoring            simulated in-game, designed in docs/
                |
 Dashboard + Store Manager App + Alerts        game dashboard / boardroom
```

Full detail: [`docs/architecture.md`](docs/architecture.md).

## Competency map — job ad → where it is demonstrated

| Advertised requirement | In the game | In this repo | Label |
|---|---|---|---|
| End-to-end projects, ingestion → monitoring | Daily Bronze→Silver→Gold briefing, pipeline status, evening dashboard | `docs/architecture.md`, `sql/01–03` | Implemented (game) / Production design (platform) |
| Databricks | Data Room: Lakehouse pipeline, jobs, feature store | Spark SQL in `sql/`, architecture doc | Simulated + Notebook equivalent |
| Operating ML models & pipelines | Drift alert, failed job, retrain / rollback decision | PSI section in notebook, monitoring in architecture doc | Simulated + Notebook equivalent |
| Reports & analyses with AI tools | Evening dashboard, auto insight cards | Notebook summary tables | Implemented |
| Presenting to management | Boardroom scene: headline, chart, next step | `docs/model_cards.md` (plain-language limits) | Implemented |
| Identifying value opportunities | Opportunity Map: waste, stockouts, queues, promo efficiency | Gold KPIs in `sql/02` | Implemented |
| Training / enabling other departments | Store Manager App, explainable AI suggestions | Data dictionary, model cards | Simulated + Implemented (docs) |
| Python: NumPy, pandas, PySpark, scikit-learn | Same data model drives the game engine | `notebooks/fresh_forecast_analysis.py` | Implemented (NumPy/pandas; sklearn optional) |
| SQL | In-game Query Lab | `sql/01–03` (Databricks/Spark dialect) | Notebook equivalent |
| Git / Azure DevOps | — | This repo structure, documented deploy steps | Implemented (repo) |
| GCP / Apps Script (nice to have) | Citizen-development alert-rule builder | — | Simulated |
| Regression | Price-elasticity + demand model in Forecast Lab | Elasticity + forecast sections | Implemented |
| Classification | Stockout-risk score on the decision board | Logistic stockout model | Implemented |
| Time-series modelling | Daily forecast with confidence interval, backtest MAPE | Forecast backtest section | Implemented |
| A/B testing, hypothesis tests | Two promo mechanics, p-value + CI, early-stopping warning | A/B z-test section | Implemented |
| FMCG context (nice to have) | Fresh expiry, waste, promo, basket, queues | Synthetic FMCG generator | Implemented (synthetic) |
| Business English | English-first UI | This README and docs | Implemented |
| Structured, independent work | Design plan, seeded reproducibility, tests | Documented repo, runnable example | Implemented |

## Implemented vs simulated

| Capability | Status |
|---|---|
| Browser game: forecast lab, decisions, live store, dashboard, A/B, drift, boardroom | **Implemented** (`../game/`) |
| Demand generator (seeded, reproducible) | **Implemented** (game + notebook) |
| Forecast: naive / moving average / regression + backtest MAPE | **Implemented** (game + notebook) |
| Log-log price elasticity | **Implemented** (notebook; simplified in game) |
| Logistic stockout-risk classifier | **Implemented** (notebook; scored in game) |
| A/B two-proportion z-test, p-value, CI | **Implemented** (game + notebook) |
| Drift detection (PSI) | **Implemented** (notebook); drift *event* **simulated** in game |
| Data-quality incident handling (dedupe, quarantine, rollback choice) | **Implemented** as gameplay; SQL equivalent in `sql/01` |
| Bronze/Silver/Gold Delta tables, Databricks jobs, Feature Store | **Simulated** in game; **production design** in `docs/architecture.md` |
| MLflow experiment tracking / model registry | **Simulated** in game; **production design** in docs |
| PySpark transformations | **Notebook equivalent** via Spark SQL (`sql/`); no live cluster |
| Store Manager App, alerting, executive dashboard platform | **Simulated** in game |
| Real Lidl data, systems, or production Databricks operation | **Not claimed** — synthetic data only |

## Deploy (Vercel)

The deployable unit is the **game folder**, not this repo folder. This repo
intentionally has **no `vercel.json` at its root** — the game carries its own
configuration in `../game/`, and a root config here would only invite
deploying the wrong directory.

1. Push the project (game + repo) to GitHub.
2. In Vercel: **Add New → Project**, import the repository.
3. Set **Root Directory** to `game` (the folder containing `index.html`).
4. Framework preset: **Other**; no build command; output directory: `.`
   (static files served as-is).
5. Deploy, then verify: landing loads, Recruiter Mode completes, mobile
   layout holds, and the "unofficial portfolio concept" notice is visible.
6. Optional: attach a custom domain and add the demo URL + QR code to the CV.

Local equivalent of the deployed site:

```bash
cd ../game && python3 -m http.server 8000
```

## Further reading

- [`docs/architecture.md`](docs/architecture.md) — Lakehouse layers, MLflow,
  monitoring, and what production would add.
- [`docs/model_cards.md`](docs/model_cards.md) — purpose, features, metrics
  and limits for each model.
- [`docs/data_dictionary.md`](docs/data_dictionary.md) — every table and
  column used by the SQL and notebook.

---

## API + MCP + Observability (Implemented)

The canonical integration package lives in [`integrations/`](integrations/)
— start with [`integrations/INTEGRATION_REPORT.md`](integrations/INTEGRATION_REPORT.md)
and the honest claims matrix in [`integrations/TECH_STACK.md`](integrations/TECH_STACK.md).

- **REST API** — 8 Vercel serverless routes in `integrations/api/`
  (health, products, forecast, simulate, ab-test, data-quality,
  observability, observability/incident), specified in
  [`integrations/openapi.yaml`](integrations/openapi.yaml).
  The deployable copies live in `../game/api/` (+ `../game/lib/`,
  `../game/external-apis/`) so one Vercel project with Root Directory =
  `game` serves the game and `/api/*` together.
- **MCP server** — stdio JSON-RPC provider in
  [`integrations/mcp-server/`](integrations/mcp-server/) with 6 tools
  (list_products, forecast_demand, simulate_day, evaluate_ab_test,
  check_data_quality, get_observability_status) and 3 resources.
- **Live keyless external APIs** — Open-Meteo, Nager.Date, Frankfurter,
  Open Food Facts via `integrations/external-apis/clients.mjs`
  (`getBriefingSignals()` powers the briefing screen, with
  live/cache/fallback source badges).
- **Observability** — Dynatrace-style traces, service map, lineage and
  incident simulation (`integrations/lib/observability.mjs`,
  `renderObservabilityPanel` in the Data Room). Not a Dynatrace tenant;
  the platform layer is a **Databricks-ready architecture**, not a live
  Databricks workspace.

```bash
node integrations/tests/run-tests.mjs   # 34 tests
node integrations/tests/mcp-smoke.mjs   # real stdio MCP smoke test
node integrations/external-apis/test-live.mjs  # live keyless APIs
```
