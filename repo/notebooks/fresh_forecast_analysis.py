"""
Fresh Forecast — notebook-equivalent analysis
=============================================

Runnable companion to the Fresh Forecast retail Data & AI simulation
(unofficial portfolio demo; all data is synthetic).

Run as a script:
    python3 fresh_forecast_analysis.py

Or open in VS Code / Jupyter and run the `# %%` cells interactively.

Contents
--------
1. Synthetic FMCG data generation (seeded, reproducible)
2. Demand forecast: naive vs moving average vs OLS regression, backtest MAPE
3. Price elasticity: log-log regression per category
4. Stockout risk: logistic regression (AUC, accuracy)
5. A/B test: two-proportion z-test, p-value, lift, 95% CI
6. Drift: Population Stability Index (PSI)

Dependencies: numpy + pandas (required). scikit-learn is used when available;
otherwise the script falls back to NumPy implementations and says so.
scipy is NOT required — the normal CDF uses math.erf.
"""

# %% [markdown]
# # Fresh Forecast — analysis notebook (equivalent)
# Synthetic FMCG demand with weekday, weather, promotion, price-elasticity,
# payday, event and competitor effects — the same data model as the game.

# %%
import math

import numpy as np
import pandas as pd

try:
    from sklearn.linear_model import LinearRegression, LogisticRegression
    from sklearn.metrics import roc_auc_score

    HAS_SKLEARN = True
except ImportError:  # graceful fallback, see ols_fit / logistic_fit below
    HAS_SKLEARN = False

SEED = 42
rng = np.random.default_rng(SEED)

print("=" * 72)
print("FRESH FORECAST — notebook-equivalent analysis (synthetic data)")
print("=" * 72)
if HAS_SKLEARN:
    print("scikit-learn: available -> using sklearn models")
else:
    print("scikit-learn: NOT available -> falling back to NumPy OLS /")
    print("              gradient-descent logistic regression (same methods)")
print("scipy: not required (normal CDF via math.erf)")

# %% [markdown]
# ## 1. Synthetic FMCG data generation
# 6 categories x 12 products x 180 days, one store. Demand is multiplicative:
# base x weekday x weather x promotion x price-elasticity x payday x event
# x competitor, plus noise — mirroring the game's demand generator.

# %%
CATEGORIES = {
    # category: (base units/day per product, true elasticity, weather sensitivity)
    "Produce": (120, -0.8, 0.4),
    "Bakery": (90, -0.6, -0.2),
    "Dairy": (110, -0.5, 0.1),
    "Meat": (60, -1.1, 0.0),
    "Frozen": (70, -1.3, 0.9),
    "Drinks & Snacks": (100, -1.5, 1.2),
}
PRODUCTS_PER_CATEGORY = 2
N_DAYS = 180

dates = pd.date_range("2026-01-05", periods=N_DAYS, freq="D")  # a Monday
weekday = dates.dayofweek.to_numpy()  # 0=Mon .. 6=Sun
temperature = 14 + 9 * np.sin(2 * np.pi * np.arange(N_DAYS) / 365) + rng.normal(0, 3, N_DAYS)
precipitation = np.clip(rng.gamma(1.2, 2.0, N_DAYS) - 1.0, 0, None)
payday = (dates.day.to_numpy() <= 3).astype(int)  # salary lands ~month start
local_event = (rng.random(N_DAYS) < 0.06).astype(int)
competitor_promo = (rng.random(N_DAYS) < 0.15).astype(int)

WEEKDAY_EFFECT = np.array([0.92, 0.90, 0.95, 1.00, 1.18, 1.35, 0.78])

def simulate_inventory(demand, planning_baseline, coverage_multipliers):
    """Opening stock uses an ex-ante product plan, not realized demand.

    The synthetic latent demand is used after stock is fixed, to produce
    observable sales and the oracle label. This is not a replenishment model.
    """
    demand = np.asarray(demand, dtype=int)
    stock = np.maximum(0, np.rint(planning_baseline * coverage_multipliers)).astype(int)
    return stock, np.minimum(demand, stock), (demand > stock).astype(int)


def stockout_features(frame):
    """Trailing observable sales only. Input panel is dense per product."""
    result = frame.sort_values(["product", "date"]).copy()
    result["sales_lag7_mean"] = (
        result.groupby("product")["units_sold"].transform(lambda s: s.shift(1).rolling(7).mean())
    )
    result["stock_cover"] = result["stock_units"] / result["sales_lag7_mean"].clip(lower=1)
    return result


rows = []
for cat, (base, true_elast, weather_sens) in CATEGORIES.items():
    for p in range(PRODUCTS_PER_CATEGORY):
        product = f"{cat} #{p + 1}"
        base_price = round(float(rng.uniform(1.2, 6.0)), 2)
        product_base = base * float(rng.uniform(0.7, 1.3))
        promo = (rng.random(N_DAYS) < 0.18).astype(int)
        discount = np.where(promo == 1, rng.uniform(0.10, 0.30, N_DAYS), 0.0)
        price = base_price * (1 - discount) * rng.normal(1.0, 0.01, N_DAYS)

        demand = (
            product_base
            * WEEKDAY_EFFECT[weekday]
            * (1 + weather_sens * (temperature - 14) / 100)
            * (1 - 0.04 * precipitation)
            * (price / base_price) ** true_elast
            * (1 + 0.10 * payday)
            * (1 + 0.15 * local_event)
            * (1 - 0.08 * competitor_promo)
        )
        demand = np.maximum(1, np.round(demand * rng.normal(1.0, 0.08, N_DAYS)))

        # Baseline is sampled with the product master data, before any outcomes.
        # Coverage draws stand for ex-ante ordering variation, not actual sales.
        stock, units_sold, stockout = simulate_inventory(
            demand, product_base, rng.normal(1.22, 0.16, N_DAYS)
        )
        waste = np.maximum(0, stock - demand) * rng.uniform(0.1, 0.4)  # fresh expiry share

        rows.append(
            pd.DataFrame(
                {
                    "date": dates,
                    "weekday": weekday,
                    "is_weekend": (weekday >= 5).astype(int),
                    "category": cat,
                    "product": product,
                    "base_price": base_price,
                    "price": np.round(price, 2),
                    "promo": promo,
                    "temperature_c": np.round(temperature, 1),
                    "precipitation_mm": np.round(precipitation, 1),
                    "payday": payday,
                    "local_event": local_event,
                    "competitor_promo": competitor_promo,
                    "demand_units": demand.astype(int),
                    "stock_units": stock.astype(int),
                    "units_sold": units_sold.astype(int),
                    "stockout": stockout,
                    "waste_units": np.round(waste, 1),
                    "revenue": np.round(units_sold * price, 2),
                }
            )
        )

df = pd.concat(rows, ignore_index=True).sort_values(["date", "product"]).reset_index(drop=True)

print(f"\n[1] Synthetic dataset: {len(df):,} rows "
      f"({df['product'].nunique()} products x {N_DAYS} days, seed={SEED})")
print(df.groupby("category").agg(
    rows=("demand_units", "size"),
    avg_daily_demand=("demand_units", "mean"),
    stockout_rate=("stockout", "mean"),
    promo_share=("promo", "mean"),
).round(3).to_string())


# %% [markdown]
# ## Helpers: OLS (sklearn or NumPy) and metrics

# %%
def ols_fit(X, y):
    """Return (intercept, coef, predict_fn). sklearn if present, else lstsq."""
    X = np.asarray(X, dtype=float)
    y = np.asarray(y, dtype=float)
    if HAS_SKLEARN:
        model = LinearRegression().fit(X, y)
        return float(model.intercept_), model.coef_, lambda Xnew: model.predict(np.asarray(Xnew, dtype=float))
    X_aug = np.column_stack([np.ones(len(X)), X])
    beta, *_ = np.linalg.lstsq(X_aug, y, rcond=None)
    return float(beta[0]), beta[1:], lambda Xnew: np.column_stack(
        [np.ones(len(Xnew)), np.asarray(Xnew, dtype=float)]) @ beta


def mape(actual, pred):
    actual, pred = np.asarray(actual, float), np.asarray(pred, float)
    return float(np.mean(np.abs(actual - pred) / np.maximum(actual, 1)) * 100)


def mae(actual, pred):
    return float(np.mean(np.abs(np.asarray(actual, float) - np.asarray(pred, float))))


def bias_pct(actual, pred):
    actual, pred = np.asarray(actual, float), np.asarray(pred, float)
    return float(np.mean(pred - actual) / np.mean(actual) * 100)


def r2(actual, pred):
    actual, pred = np.asarray(actual, float), np.asarray(pred, float)
    ss_res = np.sum((actual - pred) ** 2)
    ss_tot = np.sum((actual - actual.mean()) ** 2)
    return float(1 - ss_res / ss_tot) if ss_tot > 0 else float("nan")


# %% [markdown]
# ## 2. Demand forecast — backtest on the last 28 days
# Daily total demand across all products. Models: naive (yesterday),
# 7-day moving average, OLS regression on calendar/weather/promo features.
# Time-based split only — no shuffling, no leakage from the future.

# %%
daily = (
    df.groupby("date")
    .agg(demand=("demand_units", "sum"), avg_price=("price", "mean"),
         promo_share=("promo", "mean"), temperature_c=("temperature_c", "first"),
         precipitation_mm=("precipitation_mm", "first"), payday=("payday", "first"),
         local_event=("local_event", "first"), competitor_promo=("competitor_promo", "first"),
         weekday=("weekday", "first"))
    .reset_index()
)
for d in range(7):
    daily[f"wd_{d}"] = (daily["weekday"] == d).astype(int)

FEATURES = ["avg_price", "promo_share", "temperature_c", "precipitation_mm",
            "payday", "local_event", "competitor_promo"] + [f"wd_{d}" for d in range(1, 7)]

TEST_DAYS = 28
train, test = daily.iloc[:-TEST_DAYS], daily.iloc[-TEST_DAYS:]
y_test = test["demand"].to_numpy(dtype=float)

pred_naive = daily["demand"].shift(1).iloc[-TEST_DAYS:].to_numpy(dtype=float)
pred_ma7 = daily["demand"].shift(1).rolling(7).mean().iloc[-TEST_DAYS:].to_numpy(dtype=float)
_, _, predict = ols_fit(train[FEATURES], train["demand"])
pred_reg = predict(test[FEATURES])

forecast_table = pd.DataFrame(
    [
        {"model": "Naive (yesterday)", "MAPE %": mape(y_test, pred_naive),
         "MAE units": mae(y_test, pred_naive), "Bias %": bias_pct(y_test, pred_naive)},
        {"model": "Moving average (7d)", "MAPE %": mape(y_test, pred_ma7),
         "MAE units": mae(y_test, pred_ma7), "Bias %": bias_pct(y_test, pred_ma7)},
        {"model": "OLS regression (features)", "MAPE %": mape(y_test, pred_reg),
         "MAE units": mae(y_test, pred_reg), "Bias %": bias_pct(y_test, pred_reg)},
    ]
).round(2)

print(f"\n[2] Forecast backtest — daily total demand, last {TEST_DAYS} days "
      f"(train {len(train)} days)")
print(forecast_table.to_string(index=False))
print("Note: lowest MAPE is not automatically most profitable for fresh goods —")
print("      over-forecasting becomes waste, under-forecasting becomes stockouts.")

# %% [markdown]
# ## 3. Price elasticity — log-log regression per category
# log(demand) = a + b * log(price) + controls. Coefficient b IS the elasticity:
# b = -1.5 means a 10% price cut lifts demand ~15% (before margin effects).

# %%
elasticity_rows = []
for cat, sub in df.groupby("category"):
    # NOTE: no promo dummy here — price variation is promo-driven, so a promo
    # control would absorb the price effect (collinearity / bad control).
    # log(price / base_price) removes product price-level differences within
    # the category (a cheap and an expensive product must not be pooled raw).
    weekday_dummies = np.column_stack(
        [(sub["weekday"] == d).astype(float) for d in range(1, 7)])
    X = np.column_stack([
        np.log(sub["price"] / sub["base_price"]), weekday_dummies,
        sub["temperature_c"], sub["precipitation_mm"], sub["payday"],
        sub["local_event"], sub["competitor_promo"],
    ])
    y = np.log(sub["demand_units"])
    _, coef, predict_cat = ols_fit(X, y)
    elasticity_rows.append({
        "category": cat,
        "true elasticity": CATEGORIES[cat][1],
        "estimated elasticity": round(float(coef[0]), 2),
        "R2 (log demand)": round(r2(y, predict_cat(X)), 3),
        "n": len(sub),
    })

print("\n[3] Price elasticity (log-log OLS on log(price/base_price),")
print("    weekday/weather/payday/event/competitor controls)")
print(pd.DataFrame(elasticity_rows).to_string(index=False))
print("Reading: |elasticity| > 1 = elastic (promo can pay off on volume);")
print("         |elasticity| < 1 = inelastic (discount mostly burns margin).")

# %% [markdown]
# ## 4. Stockout risk — logistic regression
# Features known at opening: stock versus prior observed sales, planned
# promo, weekend, and synthetic as-if-known temperature/competitor signals.
# The oracle label (latent demand > opening stock) is available only in the
# simulation; historical POS sales are censored by stock and cannot reveal it.

# %%
clf = stockout_features(df).dropna(subset=["sales_lag7_mean"]).copy()

CLF_FEATURES = ["stock_cover", "promo", "is_weekend", "temperature_c", "competitor_promo"]
split_date = clf["date"].quantile(0.8)
clf_train, clf_test = clf[clf["date"] <= split_date], clf[clf["date"] > split_date]
Xtr, ytr = clf_train[CLF_FEATURES].to_numpy(float), clf_train["stockout"].to_numpy(float)
Xte, yte = clf_test[CLF_FEATURES].to_numpy(float), clf_test["stockout"].to_numpy(float)


def logistic_fit_predict(X_train, y_train, X_test):
    """sklearn LogisticRegression if available, else NumPy gradient descent."""
    mu, sd = X_train.mean(axis=0), X_train.std(axis=0) + 1e-9
    Xtr_s, Xte_s = (X_train - mu) / sd, (X_test - mu) / sd
    if HAS_SKLEARN:
        model = LogisticRegression(max_iter=1000).fit(Xtr_s, y_train)
        return model.predict_proba(Xte_s)[:, 1], model.coef_[0]
    # NumPy fallback: full-batch gradient descent with L2 regularisation
    X_aug = np.column_stack([np.ones(len(Xtr_s)), Xtr_s])
    w = np.zeros(X_aug.shape[1])
    for _ in range(2000):
        p = 1 / (1 + np.exp(-X_aug @ w))
        grad = X_aug.T @ (p - y_train) / len(y_train) + 1e-4 * np.r_[0, w[1:]]
        w -= 0.5 * grad
    Xte_aug = np.column_stack([np.ones(len(Xte_s)), Xte_s])
    return 1 / (1 + np.exp(-Xte_aug @ w)), w[1:]


def auc_score(y_true, y_score):
    """Rank-based AUC (Mann-Whitney), no sklearn needed."""
    order = np.argsort(y_score)
    ranks = np.empty(len(y_score), dtype=float)
    ranks[order] = np.arange(1, len(y_score) + 1)
    # average ranks for ties
    s = pd.Series(y_score)
    ranks = s.rank(method="average").to_numpy()
    pos, neg = y_true == 1, y_true == 0
    return float((ranks[pos].sum() - pos.sum() * (pos.sum() + 1) / 2) / (pos.sum() * neg.sum()))


proba, coef_std = logistic_fit_predict(Xtr, ytr, Xte)
pred_label = (proba >= 0.5).astype(int)
accuracy = float(np.mean(pred_label == yte))
auc = float(roc_auc_score(yte, proba)) if HAS_SKLEARN else auc_score(yte, proba)

print(f"\n[4] Stockout-risk logistic regression "
      f"(train {len(clf_train):,} / test {len(clf_test):,} product-days, "
      f"base rate {yte.mean():.1%})")
print(f"    AUC = {auc:.3f}   accuracy@0.5 = {accuracy:.1%}")
print("    Standardised coefficients (sign = direction of risk):")
for name, c in sorted(zip(CLF_FEATURES, coef_std), key=lambda t: -abs(t[1])):
    print(f"      {name:<18} {c:+.2f}")
print("    Use: rank tomorrow's product-days by risk, top up cover where the")
print("    expected margin saved beats the expected waste cost.")

# %% [markdown]
# ## 5. A/B test — two promotion mechanics
# Control: -10% price promo. Treatment: bundle / multibuy mechanic.
# Metric: basket conversion. Two-proportion z-test, pooled SE for the test,
# unpooled SE for the confidence interval. Normal CDF via math.erf (no scipy).

# %%
def norm_cdf(z):
    return 0.5 * (1 + math.erf(z / math.sqrt(2)))


def two_proportion_ztest(n_a, conv_a, n_b, conv_b):
    p_a, p_b = conv_a / n_a, conv_b / n_b
    p_pool = (conv_a + conv_b) / (n_a + n_b)
    se_test = math.sqrt(p_pool * (1 - p_pool) * (1 / n_a + 1 / n_b))
    z = (p_b - p_a) / se_test
    p_value = 2 * (1 - norm_cdf(abs(z)))
    se_ci = math.sqrt(p_a * (1 - p_a) / n_a + p_b * (1 - p_b) / n_b)
    diff = p_b - p_a
    return {
        "rate_a": p_a, "rate_b": p_b, "diff_pp": diff * 100,
        "lift_pct": diff / p_a * 100, "z": z, "p_value": p_value,
        "ci_low_pp": (diff - 1.96 * se_ci) * 100,
        "ci_high_pp": (diff + 1.96 * se_ci) * 100,
    }


# Simulated experiment: true conversion 12.0% vs 13.1%, 6,000 baskets per arm
N_ARM = 6000
conv_control = int(rng.binomial(N_ARM, 0.120))
conv_treatment = int(rng.binomial(N_ARM, 0.131))
ab = two_proportion_ztest(N_ARM, conv_control, N_ARM, conv_treatment)

print("\n[5] A/B test — price promo (control) vs bundle mechanic (treatment)")
print(f"    Control:   {conv_control:,}/{N_ARM:,} = {ab['rate_a']:.2%} conversion")
print(f"    Treatment: {conv_treatment:,}/{N_ARM:,} = {ab['rate_b']:.2%} conversion")
print(f"    Difference: {ab['diff_pp']:+.2f} pp  (lift {ab['lift_pct']:+.1f}%), "
      f"95% CI [{ab['ci_low_pp']:+.2f}, {ab['ci_high_pp']:+.2f}] pp")
print(f"    z = {ab['z']:.2f},  p-value = {ab['p_value']:.4f}  ->  "
      + ("significant at 5%" if ab["p_value"] < 0.05 else "NOT significant at 5%"))
print("    Guardrail: decide sample size up front; peeking and stopping early")
print("    inflates false positives. Check margin/basket value, not conversion alone.")

# %% [markdown]
# ## 6. Drift — Population Stability Index (PSI)
# Compare the temperature distribution (a demand driver) in the first 60 days
# vs the last 60 days. PSI < 0.1 stable, 0.1-0.25 watch, > 0.25 act
# (investigate / retrain). Same check applies to forecast residuals.

# %%
def psi(expected, actual, bins=10):
    expected, actual = np.asarray(expected, float), np.asarray(actual, float)
    if len(np.unique(expected)) <= 10:  # binary / low-cardinality: use proportions
        values = np.unique(np.concatenate([expected, actual]))
        e_counts = np.array([np.mean(expected == v) for v in values])
        a_counts = np.array([np.mean(actual == v) for v in values])
        e_counts = np.clip(e_counts, 1e-4, None)
        a_counts = np.clip(a_counts, 1e-4, None)
        return float(np.sum((a_counts - e_counts) * np.log(a_counts / e_counts)))
    breakpoints = np.unique(np.quantile(expected, np.linspace(0, 1, bins + 1)))
    breakpoints[0], breakpoints[-1] = -np.inf, np.inf
    e_counts = np.histogram(expected, breakpoints)[0] / len(expected)
    a_counts = np.histogram(actual, breakpoints)[0] / len(actual)
    e_counts = np.clip(e_counts, 1e-4, None)
    a_counts = np.clip(a_counts, 1e-4, None)
    return float(np.sum((a_counts - e_counts) * np.log(a_counts / e_counts)))


# Adjacent 30-day windows: a realistic monitoring comparison (seasonality
# alone should not trigger a retrain; a regime shift should).
baseline_temp = daily["temperature_c"].iloc[30:90].to_numpy()
recent_temp = daily["temperature_c"].iloc[90:150].to_numpy()
# Competitor shock scenario: promo frequency jumps in the recent window
baseline_comp = daily["competitor_promo"].to_numpy(dtype=float)
recent_comp = (rng.random(180) < 0.55).astype(float)  # competitor goes promo-heavy

for label, base, recent in [
    ("temperature_c (adjacent 60d windows)", baseline_temp, recent_temp),
    ("competitor_promo (shock scenario)", baseline_comp, recent_comp),
]:
    value = psi(base, recent, bins=5)  # 5 bins: stable PSI on ~60-180 obs
    verdict = "stable" if value < 0.1 else ("watch" if value < 0.25 else "ACT: investigate/retrain")
    print(f"\n[6] Drift PSI — {label}: PSI = {value:.3f} -> {verdict}")

print("\n" + "=" * 72)
print("SUMMARY")
print("=" * 72)
best = forecast_table.loc[forecast_table["MAPE %"].idxmin()]
print(f"Forecast: best backtest model = {best['model']} (MAPE {best['MAPE %']:.2f}%)")
print(f"Elasticity: most elastic category drives promo choice; inelastic")
print(f"            categories should rarely be discounted for volume alone.")
print(f"Stockout model: AUC {auc:.3f} — usable for ranking top-up priorities.")
print(f"A/B test: lift {ab['lift_pct']:+.1f}%, p = {ab['p_value']:.4f} "
      f"(decide on margin + CI, not p alone).")
print("All data synthetic, seed fixed -> fully reproducible.")
