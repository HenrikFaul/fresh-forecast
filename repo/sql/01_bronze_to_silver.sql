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
-- Fresh schemas only. For existing Delta tables, create versioned replacements
-- and re-ingest authoritative receipt line IDs before switching consumers.
-- Never invent line IDs from product IDs or row numbers: previous Silver
-- rows cannot recover overwritten receipt lines.
-- A receipt ID must be unique within a store and business date; if the
-- source is register-scoped, namespace it with register at ingestion.
-- Replay a business date with a fixed exclusive ingestion cutoff; never
-- use arrival date alone to overwrite the business partition.
CREATE TABLE IF NOT EXISTS bronze.pos_transactions (
    transaction_id STRING,
    line_id STRING,
    store_id STRING,
    product_id STRING,
    business_date STRING,
    event_ts STRING,
    quantity STRING,
    unit_price STRING,
    promo_flag STRING,
    source_file STRING,
    ingested_at TIMESTAMP
) USING DELTA
COMMENT 'Append-only raw POS receipt lines.';

CREATE TABLE IF NOT EXISTS bronze.inventory_snapshots (
    store_id STRING, product_id STRING, business_date STRING,
    stock_units STRING, lead_time_days STRING, ingested_at TIMESTAMP
) USING DELTA;

CREATE TABLE IF NOT EXISTS silver.pos_transactions (
    transaction_id STRING, line_id STRING, store_id STRING, product_id STRING,
    event_ts TIMESTAMP, quantity INT, unit_price DECIMAL(10, 2),
    revenue DECIMAL(18, 2), promo_flag BOOLEAN,
    dq_flags ARRAY<STRING>, ingested_at TIMESTAMP, silver_loaded_at TIMESTAMP,
    business_date DATE
) USING DELTA PARTITIONED BY (business_date)
COMMENT 'One row per store, business date, receipt ID and source line ID.';

CREATE TABLE IF NOT EXISTS silver.pos_quarantine (
    transaction_id STRING, line_id STRING, store_id STRING, product_id STRING,
    raw_business_date STRING, reject_reason STRING, raw_payload STRING,
    ingested_at TIMESTAMP, quarantined_at TIMESTAMP, ingestion_date DATE
) USING DELTA PARTITIONED BY (ingestion_date);

-- Substitute the business/ingestion dates and fixed snapshot cutoff in job
-- orchestration. Raw rejected rows are rebuilt per ingestion date rather than
-- appended each run. Conflicting valid lines are flagged in a separate view.
CREATE OR REPLACE TEMP VIEW ff_typed_pos AS
WITH parsed AS (
    SELECT transaction_id, line_id, store_id, product_id,
        business_date AS raw_business_date,
        TRY_CAST(business_date AS DATE) AS business_date,
        TRY_CAST(event_ts AS TIMESTAMP) AS event_ts,
        TRY_CAST(quantity AS INT) AS quantity,
        TRY_CAST(unit_price AS DECIMAL(10, 2)) AS unit_price,
        CASE WHEN UPPER(TRIM(promo_flag)) IN ('Y', '1', 'TRUE') THEN TRUE
             WHEN UPPER(TRIM(promo_flag)) IN ('N', '0', 'FALSE') THEN FALSE END AS promo_flag,
        source_file, ingested_at, TO_JSON(STRUCT(*)) AS raw_payload
    FROM bronze.pos_transactions
    WHERE ingested_at < TIMESTAMP '2026-12-20 00:00:00'
)
SELECT *, CASE
    WHEN NULLIF(TRIM(transaction_id), '') IS NULL THEN 'MISSING_TRANSACTION_ID'
    WHEN NULLIF(TRIM(line_id), '') IS NULL THEN 'MISSING_LINE_ID'
    WHEN business_date IS NULL THEN 'INVALID_BUSINESS_DATE'
    WHEN event_ts IS NULL THEN 'INVALID_EVENT_TS'
    WHEN NULLIF(TRIM(store_id), '') IS NULL OR NULLIF(TRIM(product_id), '') IS NULL
        THEN 'MISSING_STORE_OR_PRODUCT'
    WHEN quantity IS NULL THEN 'INVALID_QUANTITY'
    WHEN quantity <= 0 THEN 'NON_POSITIVE_QUANTITY'
    WHEN unit_price IS NULL THEN 'INVALID_UNIT_PRICE'
    WHEN unit_price < 0 THEN 'NEGATIVE_UNIT_PRICE'
END AS reject_reason
FROM parsed;

-- BEGIN PORTABLE RECEIPT LINE RECONCILIATION
CREATE OR REPLACE TEMP VIEW ff_reconciled_pos AS
WITH variants AS (
    SELECT business_date, store_id, transaction_id, line_id, product_id,
           event_ts, quantity, unit_price, promo_flag,
           MIN(ingested_at) AS ingested_at, COUNT(*) AS variant_arrivals
    FROM ff_typed_pos
    WHERE reject_reason IS NULL
    GROUP BY business_date, store_id, transaction_id, line_id, product_id,
             event_ts, quantity, unit_price, promo_flag
)
SELECT *, COUNT(*) OVER (
    PARTITION BY business_date, store_id, transaction_id, line_id
) AS variant_count
FROM variants;
-- END PORTABLE RECEIPT LINE RECONCILIATION

-- BEGIN PORTABLE INCOMPLETE RECEIPT GATE
CREATE OR REPLACE TEMP VIEW ff_incomplete_receipts AS
    SELECT business_date, store_id, transaction_id
    FROM ff_reconciled_pos WHERE variant_count > 1
UNION
    SELECT business_date, store_id, transaction_id
    FROM ff_typed_pos
    WHERE reject_reason IS NOT NULL AND business_date IS NOT NULL
      AND NULLIF(TRIM(store_id), '') IS NOT NULL
      AND NULLIF(TRIM(transaction_id), '') IS NOT NULL;
-- END PORTABLE INCOMPLETE RECEIPT GATE

-- Reject ambiguous keys from KPIs instead of picking an arbitrary winner;
-- corrections need an explicit source version/reversal contract.
INSERT OVERWRITE TABLE silver.pos_transactions PARTITION (business_date = '2026-12-18')
SELECT p.transaction_id, line_id, p.store_id, product_id, event_ts, quantity, unit_price,
       CAST(quantity * unit_price AS DECIMAL(18, 2)),
       COALESCE(promo_flag, FALSE),
       FILTER(ARRAY(
           CASE WHEN promo_flag IS NULL THEN 'PROMO_FLAG_UNKNOWN_DEFAULTED_FALSE' END,
           CASE WHEN unit_price = 0 THEN 'ZERO_PRICE_CHECK_FREEBIE_OR_ERROR' END,
           CASE WHEN quantity > 500 THEN 'QUANTITY_OUTLIER_REVIEW' END,
           CASE WHEN x.transaction_id IS NOT NULL THEN 'INCOMPLETE_RECEIPT' END
       ), x -> x IS NOT NULL),
       ingested_at, CURRENT_TIMESTAMP()
FROM ff_reconciled_pos p
LEFT JOIN ff_incomplete_receipts x
  ON x.business_date = p.business_date AND x.store_id = p.store_id
 AND x.transaction_id = p.transaction_id
WHERE p.business_date = DATE '2026-12-18' AND p.variant_count = 1;

CREATE OR REPLACE TEMP VIEW ff_pos_rejections AS
SELECT t.*, COALESCE(t.reject_reason,
       CASE WHEN c.variant_count > 1 THEN 'CONFLICTING_RECEIPT_LINE' END) AS effective_reason
FROM ff_typed_pos t
LEFT JOIN (
    SELECT DISTINCT business_date, store_id, transaction_id, line_id, variant_count
    FROM ff_reconciled_pos WHERE variant_count > 1
) c ON c.business_date = t.business_date AND c.store_id = t.store_id
   AND c.transaction_id = t.transaction_id AND c.line_id = t.line_id;

INSERT OVERWRITE TABLE silver.pos_quarantine PARTITION (ingestion_date = '2026-12-18')
SELECT transaction_id, line_id, store_id, product_id, raw_business_date,
       effective_reason, raw_payload, ingested_at, CURRENT_TIMESTAMP()
FROM ff_pos_rejections
WHERE effective_reason IS NOT NULL AND CAST(ingested_at AS DATE) = DATE '2026-12-18';

-- Replay diagnostics: exclude rejected raw rows and report conflicts separately.
SELECT COALESCE(SUM(variant_arrivals - 1), 0) AS identical_replay_rows,
       COALESCE(SUM(CASE WHEN variant_count > 1 THEN variant_arrivals ELSE 0 END), 0)
           AS conflicting_arrivals
FROM ff_reconciled_pos WHERE business_date = DATE '2026-12-18';

-- Complete basket sums; never sum category-level receipt counts.
-- Downstream should publish only after source coverage / quarantine gates.
CREATE OR REPLACE VIEW silver.receipt_totals AS
WITH line_quality AS (
    SELECT business_date, store_id, transaction_id,
           SUM(revenue) AS receipt_revenue, COUNT(*) AS receipt_lines
    FROM silver.pos_transactions
    WHERE NOT COALESCE(ARRAY_CONTAINS(dq_flags, 'INCOMPLETE_RECEIPT'), FALSE)
    GROUP BY business_date, store_id, transaction_id
)
SELECT * FROM line_quality;
