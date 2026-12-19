# Fresh Forecast — Model Cards

> Unofficial portfolio demo; all data synthetic (seeded generator,
> `notebooks/fresh_forecast_analysis.py`). Metrics below are from that
> synthetic backtest — they demonstrate method, not real-world performance.
> Each card states purpose, features, metric and limits in plain language,
> the way it should be explainable to a store manager or a board.

---

## 1. Demand Forecast

- **Purpose:** predict tomorrow's unit demand (daily total in the notebook;
  per category/product in the game) to set order quantities for fresh goods.
- **Label:** Implemented (game Forecast Lab + notebook §2).
- **Models compared:** naive (yesterday = today), 7-day moving average,
  OLS linear regression. Baselines are always shown — the regression must
  earn its complexity.
- **Features (regression):** weekday dummies, average price, promo share,
  temperature, precipitation, payday window, local event, competitor promo.
- **Validation:** time-based split, backtest on the last 28 days; no
  shuffling (shuffling time series leaks the future into training).
- **Metrics (synthetic backtest):** MAPE ≈ 3.0% (regression) vs ≈ 16%
  (7-day MA) vs ≈ 21% (naive); MAE and bias reported alongside. The
  regression's advantage is flattered by synthetic data generated from
  similar effects — expect materially worse MAPE on real demand.
- **Decision rule:** forecast is an input to ordering, not the order itself.
  Fresh goods use the prediction interval: order toward the upper bound
  where margin is high and waste cost low, toward the lower bound where
  expiry waste dominates.
- **Limits:**
  - Linear effects; no interactions (e.g. heatwave × weekend) unless added.
  - MAPE alone is the wrong objective for fresh goods: over-forecasting
    becomes waste, under-forecasting becomes stockouts. Judge on waste
    rate + availability + margin together (see `sql/02`).
  - No cannibalisation/substitution between products; no assortment changes.
  - Degrades under regime change (competitor shock, new store format) —
    monitored via bias + PSI, see architecture doc.

## 2. Price Elasticity

- **Purpose:** estimate how demand responds to price per category, to decide
  whether a promotion pays for itself in volume or just burns margin.
- **Label:** Implemented (notebook §3; simplified in-game).
- **Method:** log-log OLS per category —
  `log(demand) = a + b·log(price / base_price) + controls`.
  The coefficient `b` **is** the elasticity: b = −1.5 ⇒ a 10% price cut
  lifts demand ≈ 15%, before margin effects.
- **Controls:** weekday, temperature, precipitation, payday, local event,
  competitor promo. Deliberately **no promo dummy**: price variation is
  promo-driven, so a promo control would absorb the price effect
  (collinearity / bad control). `price / base_price` removes product
  price-level differences when pooling products in a category.
- **Metrics (synthetic):** estimated vs true elasticity recovers well, e.g.
  Frozen −1.30 vs −1.3 true, Meat −1.03 vs −1.1, Produce −0.84 vs −0.8,
  Drinks & Snacks −1.76 vs −1.5; R² of log-demand 0.50–0.89 by category.
- **Reading:** |b| > 1 elastic (promo can pay off on volume); |b| < 1
  inelastic (discount mostly transfers margin to customers who would have
  bought anyway). Always combine with unit margin: volume lift must cover
  the margin given up on *all* units sold at the lower price.
- **Limits:**
  - Observational, not experimental: promo timing may correlate with demand
    shocks (endogeneity). A/B price tests are the causal gold standard.
  - Constant-elasticity assumption; real response is asymmetric (price rises
    hurt more than cuts help) and saturates at deep discounts.
  - Category-level average hides product-level heterogeneity.
  - Competitor reaction is a flag, not a strategic model.

## 3. Stockout Risk

- **Purpose:** rank tomorrow's store × product combinations by probability
  of selling out, so top-up effort and safety stock go where expected lost
  margin is highest.
- **Label:** Implemented (notebook §4; features in `sql/03`; risk score on
  the game's decision board).
- **Method:** logistic regression. scikit-learn when available, NumPy
  gradient-descent fallback otherwise (the notebook prints which ran).
- **Features (all known before open — point-in-time rule):** stock cover
  (stock / trailing-7-day mean demand), promo flag, weekend, temperature,
  competitor promo. Production feature set in `sql/03` adds cover vs
  forecast, demand trend, discount depth, lead time, shelf life.
- **Label:** demand exceeded stock that day (daily-grain proxy: sold
  everything stocked).
- **Validation:** time-based split (train first 80% of days, test last 20%).
- **Metrics (synthetic):** AUC ≈ 0.77, accuracy ≈ 81% at 0.5 threshold,
  base rate ≈ 21%. Stock cover is the dominant protective factor
  (standardised coefficient ≈ −0.84); promo and weekend raise risk
  (≈ +0.5 each) — directionally what operations would expect.
- **Decision rule:** rank by probability × unit margin × expected shortfall,
  not probability alone; a 90% stockout risk on a low-margin line matters
  less than 40% on a high-margin fresh line.
- **Limits:**
  - Daily grain: a product that sells out at 19:00 and one empty from 09:00
    share a label but not a cost. Intraday data would refine this.
  - Trained on realised demand truncated by stock (censoring): true demand
    on stockout days is unobserved, biasing demand models trained naively
    on sales. Flagged, not solved, in this demo.
  - Probability calibration matters if thresholds drive automatic orders;
    check calibration curve before automating, keep human approval first.

## 4. A/B Test Evaluation

- **Purpose:** decide between two promotion mechanics (price discount vs
  bundle/multibuy) on evidence, not on who argues loudest.
- **Label:** Implemented (notebook §5; game A/B scene with early-stopping
  warning).
- **Method:** two-proportion z-test on basket conversion; pooled SE for the
  test statistic, unpooled SE for the 95% confidence interval; normal CDF
  via `math.erf` (no scipy dependency). Reports difference in percentage
  points, relative lift, CI and p-value together — never p alone.
- **Example (synthetic):** control 11.77% vs treatment 13.42% conversion,
  n = 6,000 baskets/arm; difference +1.65 pp, lift +14.0%,
  95% CI [+0.46, +2.84] pp, z = 2.72, p = 0.0064.
- **Design rules:**
  - Sample size / duration decided **before** launch from the minimum
    effect worth acting on; peeking and stopping at the first p < 0.05
    inflates false positives.
  - Primary metric pre-registered; guardrail metrics (margin per basket,
    waste, availability) checked before rollout — conversion up with margin
    down is a loss dressed as a win.
  - Randomisation unit matches the intervention (store-level mechanics need
    store-level randomisation and cluster-aware analysis; basket-level
    maths on store-level assignment understates uncertainty).
- **Limits:**
  - z-test assumes independent baskets and large samples; small store counts
    need cluster-robust or exact methods.
  - Novelty/Hawthorne effects and weekday composition can bias short tests;
    run full weeks.
  - A significant result is not automatically a profitable one — the CI
    lower bound must clear the break-even lift.

## 5. Drift Monitoring (supporting method)

- **Purpose:** detect when the world the model was trained on stops matching
  the world it scores.
- **Label:** Implemented PSI computation (notebook §6); scheduled monitoring
  and alerting are production design (architecture doc §5).
- **Method:** Population Stability Index on feature distributions
  (baseline vs recent window); PSI < 0.1 stable, 0.1–0.25 watch,
  > 0.25 investigate. Binary/low-cardinality features use proportion-based
  PSI; continuous features use quantile bins (5 bins on ~60–180 obs for
  stability). Forecast bias/MAPE tracked in parallel — input drift without
  error drift may need no action.
- **Example (synthetic):** adjacent 60-day temperature windows PSI ≈ 0.12
  (watch — normal seasonality); competitor-promo shock scenario PSI ≈ 0.63
  (act — regime change).
- **Limits:** PSI says *that* something changed, not *why*. A broken feed
  and a genuine market shift look identical to PSI; investigate before
  retraining, or the model learns the bug.
