-- ============================================================================
-- Fresh Forecast — 03_stockout_risk.sql
-- Feature build for the stockout-risk classifier (logistic regression in
-- notebooks/fresh_forecast_analysis.py, section 4).
-- Dialect: Databricks SQL / Spark SQL (Delta Lake)
--
-- Honesty label: NOTEBOOK/SQL EQUIVALENT + PRODUCTION DESIGN.
--
-- Point-in-time rule (the one that matters): every feature must be knowable
-- BEFORE the business day starts. Same-day sales, same-day waste and the
-- realised demand are the LABEL's territory — using them as features is
-- leakage and produces a model that is brilliant in backtest and useless
-- at 06:00 when the order decision is made.
-- ============================================================================

-- External signals (Silver): weather forecast as issued the evening before,
-- promotion calendar, competitor activity flag.
CREATE TABLE IF NOT EXISTS silver.daily_signals (
    business_date     DATE,
    store_id          STRING,
    temperature_c     DOUBLE,     -- forecast value known at decision time
    precipitation_mm  DOUBLE,
    is_payday_window  BOOLEAN,
    local_event       BOOLEAN,
    competitor_promo  BOOLEAN
)
USING DELTA
PARTITIONED BY (business_date)
COMMENT 'Daily external signals, as known before open (point-in-time).';

CREATE TABLE IF NOT EXISTS silver.promotion_calendar (
    store_id       STRING,
    product_id     STRING,
    business_date  DATE,
    promo_flag     BOOLEAN,
    promo_price    DECIMAL(10, 2),
    discount_pct   DOUBLE
)
USING DELTA
PARTITIONED BY (business_date)
COMMENT 'Planned promotions per store x product x day.';

-- ----------------------------------------------------------------------------
-- Training / scoring feature table: one row per store x product x day
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS gold.stockout_risk_features (
    business_date       DATE,
    store_id            STRING,
    product_id          STRING,
    category            STRING,
    -- Features (all known before open) --------------------------------------
    stock_units         INT,      -- units available at open
    forecast_units      DOUBLE,   -- demand forecast as issued (see 02_*.sql)
    stock_cover         DOUBLE,   -- stock / trailing-7d mean demand
    cover_vs_forecast   DOUBLE,   -- stock / forecast: <1 means plan to sell out
    demand_lag1         BIGINT,   -- yesterday's units sold
    demand_lag7_mean    DOUBLE,   -- trailing 7-day mean demand (excl. today)
    demand_trend_7d     DOUBLE,   -- lag7 mean vs prior 7d mean - 1
    promo_flag          BOOLEAN,
    discount_pct        DOUBLE,
    is_weekend          BOOLEAN,
    weekday             INT,      -- 1=Mon .. 7=Sun (Spark DAYOFWEEK shifted)
    temperature_c       DOUBLE,
    precipitation_mm    DOUBLE,
    is_payday_window    BOOLEAN,
    local_event         BOOLEAN,
    competitor_promo    BOOLEAN,
    lead_time_days      INT,      -- replenishment lead time: longer = riskier
    shelf_life_days     INT,      -- fresh + long lead time = hardest trade-off
    -- Label (training only; NULL when scoring tomorrow) ----------------------
    stockout_label      INT       -- 1 if demand exceeded stock that day
)
USING DELTA
PARTITIONED BY (business_date)
COMMENT 'Stockout classifier features. Point-in-time correct; see header.';

INSERT OVERWRITE gold.stockout_risk_features
PARTITION (business_date = DATE '2026-12-18')   -- :business_date in the job
WITH daily_product_sales AS (
    SELECT
        business_date,
        store_id,
        product_id,
        SUM(quantity) AS units_sold
    FROM silver.pos_transactions
    WHERE business_date BETWEEN DATE '2026-12-18' - INTERVAL 21 DAYS
                            AND DATE '2026-12-18'
    GROUP BY business_date, store_id, product_id
),
history AS (
    -- Trailing windows EXCLUDE the current day (ROWS BETWEEN ... AND 1 PRECEDING)
    SELECT
        business_date,
        store_id,
        product_id,
        units_sold,
        LAG(units_sold) OVER w                        AS demand_lag1,
        AVG(units_sold) OVER (
            PARTITION BY store_id, product_id
            ORDER BY business_date
            ROWS BETWEEN 7 PRECEDING AND 1 PRECEDING
        )                                             AS demand_lag7_mean,
        AVG(units_sold) OVER (
            PARTITION BY store_id, product_id
            ORDER BY business_date
            ROWS BETWEEN 14 PRECEDING AND 8 PRECEDING
        )                                             AS demand_prior7_mean
    FROM daily_product_sales
    WINDOW w AS (PARTITION BY store_id, product_id ORDER BY business_date)
),
forecast_latest AS (
    SELECT store_id, product_id, forecast_units
    FROM (
        SELECT
            store_id, product_id, forecast_units,
            ROW_NUMBER() OVER (
                PARTITION BY store_id, product_id
                ORDER BY forecasted_at DESC
            ) AS rn
        FROM silver.demand_forecast
        WHERE forecast_date = DATE '2026-12-18'
          AND forecasted_at < TIMESTAMP '2026-12-18 00:00:00'  -- no leakage
    )
    WHERE rn = 1
)
SELECT
    inv.business_date,
    inv.store_id,
    inv.product_id,
    d.category,
    inv.stock_units,
    f.forecast_units,
    inv.stock_units / NULLIF(h.demand_lag7_mean, 0)        AS stock_cover,
    inv.stock_units / NULLIF(f.forecast_units, 0)          AS cover_vs_forecast,
    h.demand_lag1,
    h.demand_lag7_mean,
    h.demand_lag7_mean / NULLIF(h.demand_prior7_mean, 0) - 1 AS demand_trend_7d,
    COALESCE(p.promo_flag, FALSE)                          AS promo_flag,
    COALESCE(p.discount_pct, 0)                            AS discount_pct,
    DAYOFWEEK(inv.business_date) IN (1, 7)                 AS is_weekend,  -- Sun=1, Sat=7
    ((DAYOFWEEK(inv.business_date) + 5) % 7) + 1           AS weekday,     -- 1=Mon..7=Sun
    s.temperature_c,
    s.precipitation_mm,
    COALESCE(s.is_payday_window, FALSE)                    AS is_payday_window,
    COALESCE(s.local_event, FALSE)                         AS local_event,
    COALESCE(s.competitor_promo, FALSE)                    AS competitor_promo,
    inv.lead_time_days,
    d.shelf_life_days,
    -- Label: sold everything stocked (daily-grain proxy for a stockout).
    -- NULL-safe: unknown stock -> unknown label, excluded from training.
    CASE
        WHEN inv.stock_units IS NULL OR h.units_sold IS NULL THEN NULL
        WHEN h.units_sold >= inv.stock_units AND inv.stock_units > 0 THEN 1
        ELSE 0
    END                                                    AS stockout_label
FROM silver.daily_inventory inv
JOIN silver.dim_product d
  ON inv.product_id = d.product_id
LEFT JOIN history h
  ON h.store_id = inv.store_id
 AND h.product_id = inv.product_id
 AND h.business_date = inv.business_date
LEFT JOIN forecast_latest f
  ON f.store_id = inv.store_id AND f.product_id = inv.product_id
LEFT JOIN silver.promotion_calendar p
  ON p.store_id = inv.store_id
 AND p.product_id = inv.product_id
 AND p.business_date = inv.business_date
LEFT JOIN silver.daily_signals s
  ON s.store_id = inv.store_id
 AND s.business_date = inv.business_date
WHERE inv.business_date = DATE '2026-12-18';

-- ----------------------------------------------------------------------------
-- Sanity checks before training / scoring
-- ----------------------------------------------------------------------------

-- 1) Label balance + feature completeness for the training window.
--    A stockout base rate near 0% or 50%+ means the label or the stock
--    feed is broken, not that the model will be great.
SELECT
    COUNT(*)                                        AS rows_total,
    AVG(stockout_label)                             AS stockout_base_rate,
    AVG(CASE WHEN stock_cover IS NULL THEN 1 ELSE 0 END) AS stock_cover_null_rate,
    AVG(CASE WHEN forecast_units IS NULL THEN 1 ELSE 0 END) AS forecast_null_rate
FROM gold.stockout_risk_features
WHERE business_date >= CURRENT_DATE() - INTERVAL 90 DAYS
  AND stockout_label IS NOT NULL;

-- 2) Leakage tripwire: cover_vs_forecast should predict risk, but if a
--    feature correlates ~perfectly with the label, suspect same-day data
--    sneaking in. (Checked in the notebook; this is the SQL-side glance.)
SELECT
    stockout_label,
    AVG(stock_cover)       AS avg_stock_cover,
    AVG(cover_vs_forecast) AS avg_cover_vs_forecast,
    AVG(CAST(promo_flag AS INT)) AS promo_share
FROM gold.stockout_risk_features
WHERE business_date >= CURRENT_DATE() - INTERVAL 90 DAYS
  AND stockout_label IS NOT NULL
GROUP BY stockout_label;

-- 3) Scoring output shape (written by the model job, read by the dashboard /
--    Store Manager App): rank tomorrow's top-up priorities by expected value,
--    not raw probability alone.
-- CREATE TABLE gold.stockout_risk_scores (
--     business_date DATE, store_id STRING, product_id STRING,
--     stockout_probability DOUBLE, model_name STRING, model_version STRING,
--     scored_at TIMESTAMP
-- ) USING DELTA PARTITIONED BY (business_date);
