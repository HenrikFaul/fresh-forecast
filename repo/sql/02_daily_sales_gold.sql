-- ============================================================================
-- Fresh Forecast — 02_daily_sales_gold.sql
-- Silver -> Gold: daily store x category sales, forecast-vs-actual, waste
-- and availability KPIs for the executive dashboard.
-- Dialect: Databricks SQL / Spark SQL (Delta Lake)
--
-- Honesty label: NOTEBOOK/SQL EQUIVALENT + PRODUCTION DESIGN.
-- Gold = business-ready aggregates. One row per store x category x day is
-- the grain the dashboard, the forecast backtest and the boardroom view all
-- share, so every number in the room reconciles to the same table.
-- ============================================================================

-- Existing Delta targets need a versioned schema migration for the renamed metric.
-- Reference dimensions (Silver, conformed). In production these come from
-- master data; in the demo they mirror the game's 6 categories / 12 products.
CREATE TABLE IF NOT EXISTS silver.dim_product (
    product_id     STRING,
    product_name   STRING,
    category       STRING,        -- Produce / Bakery / Dairy / Meat / Frozen / Drinks & Snacks
    base_price     DECIMAL(10, 2),
    cost_price     DECIMAL(10, 2),
    shelf_life_days INT,
    is_fresh       BOOLEAN
)
USING DELTA
COMMENT 'Product dimension, conformed category hierarchy.';

CREATE TABLE IF NOT EXISTS silver.dim_store (
    store_id       STRING,
    store_name     STRING,
    city           STRING,
    region         STRING
)
USING DELTA
COMMENT 'Store dimension.';

-- Model output landing zone: one row per store x product x forecast date,
-- written by the forecasting job (MLflow-registered model, see architecture.md).
CREATE TABLE IF NOT EXISTS silver.demand_forecast (
    store_id        STRING,
    product_id      STRING,
    forecast_date   DATE,
    forecast_units  DOUBLE,
    forecast_lower  DOUBLE,       -- prediction interval, not decoration:
    forecast_upper  DOUBLE,       -- ordering decisions need the uncertainty
    model_name      STRING,
    model_version   STRING,
    forecasted_at   TIMESTAMP     -- point-in-time correctness for backtests
)
USING DELTA
PARTITIONED BY (forecast_date)
COMMENT 'Demand forecasts as issued (never overwritten by later re-runs).';

-- Daily inventory outcome (Silver): what was on the shelf, what expired.
CREATE TABLE IF NOT EXISTS silver.daily_inventory (
    store_id       STRING,
    product_id     STRING,
    business_date  DATE,
    stock_units    INT,           -- units available at open
    waste_units    INT,           -- units expired / written off that day
    lead_time_days INT
)
USING DELTA
PARTITIONED BY (business_date)
COMMENT 'Daily stock and waste per store x product.';

-- ----------------------------------------------------------------------------
-- Gold: daily sales by store x category
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS gold.daily_sales_by_category (
    store_id            STRING,
    category            STRING,
    units_sold          BIGINT,
    revenue             DECIMAL(14, 2),
    gross_margin        DECIMAL(14, 2),
    promo_units         BIGINT,
    promo_revenue_share DOUBLE,   -- 0..1, how promo-driven was the day?
    transactions        BIGINT,
    avg_category_spend_per_purchasing_receipt DECIMAL(14, 2),
    forecast_units      DOUBLE,   -- summed product forecasts, as issued
    forecast_error_pct  DOUBLE,   -- (actual - forecast) / forecast * 100
    waste_units         BIGINT,
    waste_rate          DOUBLE,   -- waste / (sold + waste): fresh-goods KPI
    stockout_products   BIGINT,   -- zero at open or opening units exhausted (proxy)
    products_tracked    BIGINT,
    availability_rate   DOUBLE,   -- 1 - stockout_products / products_tracked
    business_date       DATE
)
USING DELTA
PARTITIONED BY (business_date)
COMMENT 'Gold daily KPIs per store x category. Dashboard + backtest source.';

WITH sales AS (
    SELECT
        p.business_date,
        p.store_id,
        d.category,
        SUM(p.quantity)                                        AS units_sold,
        SUM(p.revenue)                                         AS revenue,
        SUM(p.quantity * (p.unit_price - d.cost_price))        AS gross_margin,
        SUM(CASE WHEN p.promo_flag THEN p.quantity ELSE 0 END) AS promo_units,
        SUM(CASE WHEN p.promo_flag THEN p.revenue ELSE 0 END)
            / NULLIF(SUM(p.revenue), 0)                        AS promo_revenue_share,
        COUNT(DISTINCT p.transaction_id)                       AS transactions
    FROM silver.pos_transactions p
    JOIN silver.dim_product d
      ON p.product_id = d.product_id
    WHERE p.business_date = DATE '2026-12-18'
    GROUP BY p.business_date, p.store_id, d.category
),
forecast AS (
    -- Latest forecast issued BEFORE the business date (no leakage from
    -- re-runs that already saw the day's sales).
    SELECT store_id, category, SUM(forecast_units) AS forecast_units
    FROM (
        SELECT
            f.store_id,
            d.category,
            f.forecast_units,
            ROW_NUMBER() OVER (
                PARTITION BY f.store_id, f.product_id
                ORDER BY f.forecasted_at DESC
            ) AS rn
        FROM silver.demand_forecast f
        JOIN silver.dim_product d ON f.product_id = d.product_id
        WHERE f.forecast_date = DATE '2026-12-18'
          AND f.forecasted_at < TIMESTAMP '2026-12-18 00:00:00'
    )
    WHERE rn = 1
    GROUP BY store_id, category
),
inventory AS (
    SELECT
        i.business_date,
        i.store_id,
        d.category,
        SUM(i.waste_units)        AS waste_units,
        COUNT(*)                  AS products_tracked,
        -- Sold-out proxy at daily grain: sold everything that was stocked.
        -- (Intraday shelf sensors would refine this in production.)
        SUM(CASE WHEN i.stock_units = 0 OR
                  (i.stock_units > 0 AND sold.units_sold >= i.stock_units) THEN 1 ELSE 0 END) AS stockout_products
    FROM silver.daily_inventory i
    JOIN silver.dim_product d ON i.product_id = d.product_id
    LEFT JOIN (
        SELECT store_id, product_id, SUM(quantity) AS units_sold
        FROM silver.pos_transactions
        WHERE business_date = DATE '2026-12-18'
        GROUP BY store_id, product_id
    ) sold
      ON sold.store_id = i.store_id AND sold.product_id = i.product_id
    WHERE i.business_date = DATE '2026-12-18' AND i.stock_units >= 0
    GROUP BY i.business_date, i.store_id, d.category
),
category_keys AS (
    SELECT store_id, category FROM sales
    UNION SELECT store_id, category FROM forecast
    UNION SELECT store_id, category FROM inventory
)
INSERT OVERWRITE TABLE gold.daily_sales_by_category PARTITION (business_date = '2026-12-18')
SELECT
    k.store_id,
    k.category,
    COALESCE(s.units_sold, 0),
    COALESCE(s.revenue, 0),
    COALESCE(s.gross_margin, 0),
    COALESCE(s.promo_units, 0),
    s.promo_revenue_share,
    COALESCE(s.transactions, 0),
    s.revenue / NULLIF(s.transactions, 0),
    f.forecast_units,
    (COALESCE(s.units_sold, 0) - f.forecast_units)
        / NULLIF(f.forecast_units, 0) * 100,
    inv.waste_units,
    inv.waste_units
        / NULLIF(COALESCE(s.units_sold, 0) + inv.waste_units, 0),
    inv.stockout_products,
    COALESCE(inv.products_tracked, 0),
    1 - inv.stockout_products / NULLIF(inv.products_tracked, 0)
FROM category_keys k
LEFT JOIN sales s ON s.store_id = k.store_id AND s.category = k.category
LEFT JOIN forecast f ON f.store_id = k.store_id AND f.category = k.category
LEFT JOIN inventory inv ON inv.store_id = k.store_id AND inv.category = k.category;

-- ----------------------------------------------------------------------------
-- Dashboard queries on Gold (the evening report in the game)
-- ----------------------------------------------------------------------------

-- 1) Headline KPIs, last 7 days vs previous 7 days
SELECT
    CASE WHEN business_date >= CURRENT_DATE() - INTERVAL 7 DAYS
         THEN 'last_7d' ELSE 'prev_7d' END   AS period,
    SUM(revenue)                             AS revenue,
    SUM(gross_margin)                        AS gross_margin,
    SUM(units_sold)                          AS units_sold,
    AVG(availability_rate)                   AS avg_availability,
    AVG(waste_rate)                          AS avg_waste_rate,
    AVG(ABS(forecast_error_pct))             AS mean_abs_forecast_error_pct
FROM gold.daily_sales_by_category
WHERE business_date >= CURRENT_DATE() - INTERVAL 14 DAYS
GROUP BY period;

-- 2) Forecast accuracy by category (rolling 28-day MAPE-style view).
--    Fresh categories are judged on waste + availability too, not MAPE alone:
--    over-forecasting fresh goods becomes waste, under-forecasting stockouts.
SELECT
    category,
    COUNT(*)                                AS category_days,
    AVG(ABS(forecast_error_pct))            AS mape_pct,
    AVG(forecast_error_pct)                 AS bias_pct,  -- + = under-forecast
    AVG(waste_rate)                         AS avg_waste_rate,
    AVG(availability_rate)                  AS avg_availability
FROM gold.daily_sales_by_category
WHERE business_date >= CURRENT_DATE() - INTERVAL 28 DAYS
  AND forecast_units IS NOT NULL
GROUP BY category
ORDER BY mape_pct DESC;

-- 3) Opportunity map: where is money leaking? (waste cost + stockout signal)
SELECT
    category,
    SUM(waste_units)                        AS waste_units_28d,
    SUM(stockout_products)                  AS stockout_product_days_28d,
    AVG(promo_revenue_share)                AS avg_promo_revenue_share
FROM gold.daily_sales_by_category
WHERE business_date >= CURRENT_DATE() - INTERVAL 28 DAYS
GROUP BY category
ORDER BY waste_units_28d DESC;
