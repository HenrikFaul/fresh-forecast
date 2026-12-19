-- ============================================================================
-- Fresh Forecast — 01_bronze_to_silver.sql
-- Bronze -> Silver: deduplication, typing, data-quality filters, quarantine
-- Dialect: Databricks SQL / Spark SQL (Delta Lake)
--
-- Honesty label: NOTEBOOK/SQL EQUIVALENT + PRODUCTION DESIGN.
-- Written to run on Databricks against Delta tables; not executed against a
-- real workspace in this portfolio demo. All source data in the demo is
-- synthetic (see notebooks/fresh_forecast_analysis.py).
--
-- Design principles
--   * Bronze is append-only and never mutated: raw POS/inventory feeds land
--     as-received with ingestion metadata, so any Silver bug is replayable.
--   * Silver is the first trusted layer: typed, deduplicated, validated.
--   * Bad rows are QUARANTINED with a reason code, never silently dropped —
--     the game’s "data incident" day is this decision made playable.
--   * Idempotent: re-running for the same business_date replaces that
--     partition (MERGE / INSERT OVERWRITE), it does not double-count.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 0. Bronze landing tables (created once by the ingestion job / Auto Loader)
--    In production these are fed by POS, inventory, weather and promo feeds.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS bronze.pos_transactions (
    transaction_id   STRING,          -- source system id (may repeat on retry)
    store_id         STRING,
    product_id       STRING,
    business_date    STRING,          -- raw, unvalidated: 'yyyy-MM-dd' expected
    event_ts         STRING,          -- raw timestamp string from POS
    quantity         STRING,          -- raw numeric as text (yes, really)
    unit_price       STRING,
    promo_flag       STRING,          -- 'Y'/'N'/'1'/'0' depending on feed version
    source_file      STRING,
    ingested_at      TIMESTAMP        -- when WE received it (lineage)
)
USING DELTA
PARTITIONED BY (ingested_at)          -- partition by arrival, not business date:
                                      -- late files must not rewrite history silently
COMMENT 'Raw POS feed, as-received. Append-only. Do not query for reporting.';

CREATE TABLE IF NOT EXISTS bronze.inventory_snapshots (
    store_id         STRING,
    product_id       STRING,
    business_date    STRING,
    stock_units      STRING,
    lead_time_days   STRING,
    ingested_at      TIMESTAMP
)
USING DELTA
COMMENT 'Raw daily inventory snapshot feed, as-received.';

-- ----------------------------------------------------------------------------
-- 1. Silver POS: cast, normalise, deduplicate, validate
--    Deduplication key: transaction_id. POS retries and file replays create
--    exact duplicates; keep the earliest-ingested copy (first truth wins).
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS silver.pos_transactions (
    transaction_id   STRING,
    store_id         STRING,
    product_id       STRING,
    business_date    DATE,
    event_ts         TIMESTAMP,
    quantity         INT,
    unit_price       DECIMAL(10, 2),
    revenue          DECIMAL(12, 2),
    promo_flag       BOOLEAN,
    dq_flags         ARRAY<STRING>,   -- soft warnings kept with the row
    ingested_at      TIMESTAMP,
    silver_loaded_at TIMESTAMP
)
USING DELTA
PARTITIONED BY (business_date)
COMMENT 'Cleaned, deduplicated POS transactions. One row per transaction_id.';

-- Quarantine: every rejected row with WHY, for ops follow-up and DQ metrics.
CREATE TABLE IF NOT EXISTS silver.pos_quarantine (
    transaction_id   STRING,
    store_id         STRING,
    product_id       STRING,
    business_date    STRING,
    reject_reason    STRING,          -- machine-readable reason code
    raw_payload      STRING,          -- JSON of the original Bronze row
    ingested_at      TIMESTAMP,
    quarantined_at   TIMESTAMP
)
USING DELTA
COMMENT 'Rows rejected by Silver DQ rules, with reason codes. Never auto-deleted.';

-- The transform itself. Parameterised by :business_date in a Databricks job;
-- shown here with a literal for readability.
WITH typed AS (
    SELECT
        transaction_id,
        store_id,
        product_id,
        TRY_CAST(business_date AS DATE)                    AS business_date,
        TRY_CAST(event_ts AS TIMESTAMP)                    AS event_ts,
        TRY_CAST(quantity AS INT)                          AS quantity,
        TRY_CAST(unit_price AS DECIMAL(10, 2))             AS unit_price,
        CASE
            WHEN UPPER(promo_flag) IN ('Y', '1', 'TRUE')  THEN TRUE
            WHEN UPPER(promo_flag) IN ('N', '0', 'FALSE') THEN FALSE
            ELSE NULL                                       -- unknown encoding
        END                                                AS promo_flag,
        ingested_at,
        -- DQ reason: first failing hard rule wins, evaluated in severity order
        CASE
            WHEN transaction_id IS NULL OR TRIM(transaction_id) = ''
                THEN 'MISSING_TRANSACTION_ID'
            WHEN TRY_CAST(business_date AS DATE) IS NULL
                THEN 'INVALID_BUSINESS_DATE'
            WHEN TRY_CAST(quantity AS INT) IS NULL
                THEN 'INVALID_QUANTITY'
            WHEN TRY_CAST(quantity AS INT) <= 0
                THEN 'NON_POSITIVE_QUANTITY'      -- returns go via a returns feed
            WHEN TRY_CAST(unit_price AS DECIMAL(10, 2)) IS NULL
                THEN 'INVALID_UNIT_PRICE'
            WHEN TRY_CAST(unit_price AS DECIMAL(10, 2)) < 0
                THEN 'NEGATIVE_UNIT_PRICE'
            WHEN store_id IS NULL OR product_id IS NULL
                THEN 'MISSING_STORE_OR_PRODUCT'
            ELSE NULL                              -- passed all hard rules
        END AS reject_reason
    FROM bronze.pos_transactions
    WHERE DATE(ingested_at) = DATE '2026-12-18'    -- :run_date in the job
),
deduped AS (
    -- Exact-replay duplicates: same transaction_id arriving more than once.
    -- Keep earliest ingested_at; ties broken deterministically.
    SELECT *,
           ROW_NUMBER() OVER (
               PARTITION BY transaction_id
               ORDER BY ingested_at ASC, event_ts ASC
           ) AS rn
    FROM typed
    WHERE reject_reason IS NULL
)
INSERT OVERWRITE silver.pos_transactions PARTITION (business_date = DATE '2026-12-18')
SELECT
    transaction_id,
    store_id,
    product_id,
    business_date,
    event_ts,
    quantity,
    unit_price,
    CAST(quantity * unit_price AS DECIMAL(12, 2)) AS revenue,
    COALESCE(promo_flag, FALSE)                   AS promo_flag,
    -- Soft warnings: row is usable, but downstream should know.
    FILTER(ARRAY(
        CASE WHEN promo_flag IS NULL THEN 'PROMO_FLAG_UNKNOWN_DEFAULTED_FALSE' END,
        CASE WHEN unit_price = 0 THEN 'ZERO_PRICE_CHECK_FREEBIE_OR_ERROR' END,
        CASE WHEN quantity > 500 THEN 'QUANTITY_OUTLIER_REVIEW' END
    ), x -> x IS NOT NULL)                        AS dq_flags,
    ingested_at,
    CURRENT_TIMESTAMP()                           AS silver_loaded_at
FROM deduped
WHERE rn = 1
  AND business_date = DATE '2026-12-18';

-- Rejected rows -> quarantine (same typed CTE logic; in the job this is one
-- multi-target write, split here for readability).
INSERT INTO silver.pos_quarantine
SELECT
    transaction_id,
    store_id,
    product_id,
    business_date,
    reject_reason,
    TO_JSON(STRUCT(*)) AS raw_payload,
    ingested_at,
    CURRENT_TIMESTAMP() AS quarantined_at
FROM (
    SELECT *,
           CASE
               WHEN transaction_id IS NULL OR TRIM(transaction_id) = ''
                   THEN 'MISSING_TRANSACTION_ID'
               WHEN TRY_CAST(business_date AS DATE) IS NULL
                   THEN 'INVALID_BUSINESS_DATE'
               WHEN TRY_CAST(quantity AS INT) IS NULL
                   THEN 'INVALID_QUANTITY'
               WHEN TRY_CAST(quantity AS INT) <= 0
                   THEN 'NON_POSITIVE_QUANTITY'
               WHEN TRY_CAST(unit_price AS DECIMAL(10, 2)) IS NULL
                   THEN 'INVALID_UNIT_PRICE'
               WHEN TRY_CAST(unit_price AS DECIMAL(10, 2)) < 0
                   THEN 'NEGATIVE_UNIT_PRICE'
               WHEN store_id IS NULL OR product_id IS NULL
                   THEN 'MISSING_STORE_OR_PRODUCT'
           END AS reject_reason
    FROM bronze.pos_transactions
    WHERE DATE(ingested_at) = DATE '2026-12-18'
)
WHERE reject_reason IS NOT NULL;

-- ----------------------------------------------------------------------------
-- 2. Data-quality summary for the run (feeds the pipeline monitor / alerting)
--    Production rule of thumb: quarantine rate > 1% or any
--    MISSING_TRANSACTION_ID spike pages the on-call; the game surfaces the
--    same signal as the morning-briefing data incident.
-- ----------------------------------------------------------------------------
SELECT
    reject_reason,
    COUNT(*) AS rejected_rows
FROM silver.pos_quarantine
WHERE DATE(quarantined_at) = DATE '2026-12-18'
GROUP BY reject_reason
ORDER BY rejected_rows DESC;

-- Duplicate rate check: how much replay did dedupe absorb today?
SELECT
    COUNT(*)                                   AS bronze_rows,
    COUNT(DISTINCT transaction_id)             AS distinct_transactions,
    COUNT(*) - COUNT(DISTINCT transaction_id)  AS duplicate_rows_absorbed
FROM bronze.pos_transactions
WHERE DATE(ingested_at) = DATE '2026-12-18';
