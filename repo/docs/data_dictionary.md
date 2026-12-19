# Fresh Forecast — Data Dictionary

> Unofficial portfolio demo; all data synthetic. This dictionary covers the
> tables in `sql/01–03` and the notebook dataset
> (`notebooks/fresh_forecast_analysis.py`), which share one data model.
> Types are Databricks/Spark SQL types; the notebook uses pandas equivalents.

## Conventions

- **Grain** is stated per table; every metric definition assumes that grain.
- Dates are store-local business dates. `business_date` is the trading day a
  row belongs to; `ingested_at` / `forecasted_at` / `scored_at` are
  point-in-time stamps used to prevent leakage in backtests.
- Money is in EUR in the demo (generic discount-grocery context); prices are
  shelf prices including VAT unless stated otherwise.
- `*_flag` booleans are `TRUE/FALSE` in Silver/Gold; Bronze keeps raw strings.

---

## Bronze layer (`sql/01`)

### `bronze.pos_transactions` — grain: one row per received POS record (duplicates possible)
| Column | Type | Definition |
|---|---|---|
| `transaction_id` | STRING | Source-system transaction identifier. May repeat on POS retry/file replay — deduplicated in Silver. |
| `store_id` | STRING | Store identifier. |
| `product_id` | STRING | Product identifier (joins to `silver.dim_product`). |
| `business_date` | STRING | Raw trading date as sent, expected `yyyy-MM-dd`, unvalidated. |
| `event_ts` | STRING | Raw transaction timestamp as sent. |
| `quantity` | STRING | Units in the transaction line, as text (raw feed reality). |
| `unit_price` | STRING | Shelf price per unit, as text. |
| `promo_flag` | STRING | Promotion indicator, encoding varies by feed version (`Y/N`, `1/0`, …). Normalised in Silver. |
| `source_file` | STRING | Landing file/object the row arrived in (lineage). |
| `ingested_at` | TIMESTAMP | When the platform received the row. Partition key. |

### `bronze.inventory_snapshots` — grain: store × product × day (as received)
| Column | Type | Definition |
|---|---|---|
| `store_id`, `product_id`, `business_date` | STRING | Keys, raw/unvalidated. |
| `stock_units` | STRING | Units available at open, as text. |
| `lead_time_days` | STRING | Replenishment lead time in days, as text. |
| `ingested_at` | TIMESTAMP | Arrival timestamp (lineage). |

## Silver layer (`sql/01`, `sql/02`, `sql/03`)

### `silver.pos_transactions` — grain: one row per `transaction_id` (deduplicated)
| Column | Type | Definition |
|---|---|---|
| `transaction_id` | STRING | Deduplication key; earliest-ingested copy kept. |
| `store_id`, `product_id` | STRING | Conformed keys. |
| `business_date` | DATE | Trading day. Partition key. |
| `event_ts` | TIMESTAMP | Transaction timestamp. |
| `quantity` | INT | Units sold in the line. Hard DQ rule: must be > 0 (returns use a separate feed). |
| `unit_price` | DECIMAL(10,2) | Shelf price per unit. Hard DQ rule: ≥ 0. |
| `revenue` | DECIMAL(12,2) | `quantity × unit_price`. |
| `promo_flag` | BOOLEAN | Normalised promotion indicator; unknown encodings default `FALSE` with a `dq_flags` warning. |
| `dq_flags` | ARRAY\<STRING\> | Soft data-quality warnings kept with the row (e.g. `ZERO_PRICE_CHECK_FREEBIE_OR_ERROR`). |
| `ingested_at` | TIMESTAMP | Bronze arrival time of the kept copy. |
| `silver_loaded_at` | TIMESTAMP | When the Silver transform wrote the row. |

### `silver.pos_quarantine` — grain: one row per rejected Bronze record
| Column | Type | Definition |
|---|---|---|
| `transaction_id`, `store_id`, `product_id`, `business_date` | STRING | Raw key values as received (may be NULL/invalid — that is often why the row is here). |
| `reject_reason` | STRING | Machine-readable reason code: `MISSING_TRANSACTION_ID`, `INVALID_BUSINESS_DATE`, `INVALID_QUANTITY`, `NON_POSITIVE_QUANTITY`, `INVALID_UNIT_PRICE`, `NEGATIVE_UNIT_PRICE`, `MISSING_STORE_OR_PRODUCT`. |
| `raw_payload` | STRING | JSON of the original Bronze row, for replay after a fix. |
| `ingested_at`, `quarantined_at` | TIMESTAMP | Arrival and rejection timestamps. |

### `silver.dim_product` — grain: one row per product
| Column | Type | Definition |
|---|---|---|
| `product_id` | STRING | Product key. |
| `product_name` | STRING | Generic product name (no real brands in the demo). |
| `category` | STRING | One of: Produce, Bakery, Dairy, Meat, Frozen, Drinks & Snacks. |
| `base_price` | DECIMAL(10,2) | Regular (non-promo) shelf price; elasticity uses `price / base_price`. |
| `cost_price` | DECIMAL(10,2) | Unit purchase cost; margin = `unit_price − cost_price`. |
| `shelf_life_days` | INT | Days until expiry; drives waste risk for fresh lines. |
| `is_fresh` | BOOLEAN | Fresh/short-life assortment flag. |

### `silver.dim_store` — grain: one row per store
| Column | Type | Definition |
|---|---|---|
| `store_id` | STRING | Store key. |
| `store_name`, `city`, `region` | STRING | Store attributes for reporting hierarchy. |

### `silver.demand_forecast` — grain: store × product × forecast date × issuance
| Column | Type | Definition |
|---|---|---|
| `store_id`, `product_id` | STRING | Forecast target keys. |
| `forecast_date` | DATE | Day being forecast. Partition key. |
| `forecast_units` | DOUBLE | Point forecast of unit demand. |
| `forecast_lower`, `forecast_upper` | DOUBLE | Prediction-interval bounds; ordering decisions use the interval, not just the point. |
| `model_name`, `model_version` | STRING | MLflow-registered model identity that produced the row. |
| `forecasted_at` | TIMESTAMP | When the forecast was issued. Backtests must only use forecasts issued before the forecast date. |

### `silver.daily_inventory` — grain: store × product × day
| Column | Type | Definition |
|---|---|---|
| `store_id`, `product_id`, `business_date` | STRING/DATE | Keys; `business_date` is the partition key. |
| `stock_units` | INT | Units available at open. |
| `waste_units` | INT | Units expired/written off that day. |
| `lead_time_days` | INT | Replenishment lead time in days. |

### `silver.daily_signals` — grain: store × day
| Column | Type | Definition |
|---|---|---|
| `business_date`, `store_id` | DATE/STRING | Keys. |
| `temperature_c` | DOUBLE | Forecast temperature (°C) as known before open — point-in-time, not realised weather. |
| `precipitation_mm` | DOUBLE | Forecast precipitation (mm). |
| `is_payday_window` | BOOLEAN | Salary/payday period flag (demand uplift). |
| `local_event` | BOOLEAN | Local event near the store that day. |
| `competitor_promo` | BOOLEAN | Competitor running a notable promotion that day. |

### `silver.promotion_calendar` — grain: store × product × day
| Column | Type | Definition |
|---|---|---|
| `store_id`, `product_id`, `business_date` | STRING/DATE | Keys. |
| `promo_flag` | BOOLEAN | Product on promotion that day (planned, known in advance). |
| `promo_price` | DECIMAL(10,2) | Promotional shelf price. |
| `discount_pct` | DOUBLE | Discount vs `base_price`, 0–1. |

## Gold layer (`sql/02`, `sql/03`)

### `gold.daily_sales_by_category` — grain: store × category × day
| Column | Type | Definition |
|---|---|---|
| `business_date`, `store_id`, `category` | DATE/STRING | Keys; `business_date` is the partition key. |
| `units_sold` | BIGINT | Total units sold in the category that day. |
| `revenue` | DECIMAL(14,2) | Total sales revenue. |
| `gross_margin` | DECIMAL(14,2) | Σ `quantity × (unit_price − cost_price)`. |
| `promo_units` | BIGINT | Units sold on promotion. |
| `promo_revenue_share` | DOUBLE | Promo revenue / total revenue (0–1). |
| `transactions` | BIGINT | Distinct transactions touching the category. |
| `avg_basket_revenue` | DECIMAL(10,2) | `revenue / transactions` (category-attributed basket proxy). |
| `forecast_units` | DOUBLE | Sum of product forecasts as issued before the day. |
| `forecast_error_pct` | DOUBLE | `(units_sold − forecast_units) / forecast_units × 100`; positive = under-forecast. |
| `waste_units` | BIGINT | Expired/written-off units. |
| `waste_rate` | DOUBLE | `waste / (sold + waste)` — headline fresh-goods KPI. |
| `stockout_products` | BIGINT | Products that sold everything stocked (daily-grain stockout proxy). |
| `products_tracked` | BIGINT | Products with inventory records that day. |
| `availability_rate` | DOUBLE | `1 − stockout_products / products_tracked`. |

### `gold.stockout_risk_features` — grain: store × product × day
All features are knowable **before open** (point-in-time rule, `sql/03` header).
| Column | Type | Definition |
|---|---|---|
| `business_date`, `store_id`, `product_id`, `category` | DATE/STRING | Keys. |
| `stock_units` | INT | Units available at open. |
| `forecast_units` | DOUBLE | Demand forecast as issued. |
| `stock_cover` | DOUBLE | `stock_units / demand_lag7_mean`; ≈1 means one average day of cover. |
| `cover_vs_forecast` | DOUBLE | `stock_units / forecast_units`; < 1 means the plan itself expects a sell-out. |
| `demand_lag1` | BIGINT | Yesterday's units sold. |
| `demand_lag7_mean` | DOUBLE | Trailing 7-day mean units sold, excluding today. |
| `demand_trend_7d` | DOUBLE | `demand_lag7_mean / prior-7-day mean − 1`. |
| `promo_flag`, `discount_pct` | BOOLEAN/DOUBLE | Planned promotion and its depth. |
| `is_weekend`, `weekday` | BOOLEAN/INT | Calendar features; `weekday` 1 = Monday … 7 = Sunday. |
| `temperature_c`, `precipitation_mm` | DOUBLE | Weather forecast features (see `silver.daily_signals`). |
| `is_payday_window`, `local_event`, `competitor_promo` | BOOLEAN | Demand-signal flags. |
| `lead_time_days` | INT | Replenishment lead time; longer = harder to recover from a stockout. |
| `shelf_life_days` | INT | Product shelf life; short life + long lead time is the hardest trade-off. |
| `stockout_label` | INT | Training label: 1 if demand exceeded stock, 0 otherwise, NULL if unknown (excluded from training; always NULL when scoring tomorrow). |

### `gold.stockout_risk_scores` — grain: store × product × day (model output, production design)
| Column | Type | Definition |
|---|---|---|
| `business_date`, `store_id`, `product_id` | DATE/STRING | Scoring keys. |
| `stockout_probability` | DOUBLE | Model probability of selling out that day (0–1). |
| `model_name`, `model_version` | STRING | Scoring model identity (MLflow registry). |
| `scored_at` | TIMESTAMP | When the score was produced. |

## Notebook dataset (`fresh_forecast_analysis.py`, §1)

Grain: product × day, 12 products × 180 days = 2,160 rows, seed 42.
Mirrors the Silver/Gold model above in pandas form.

| Column | Definition |
|---|---|
| `date`, `weekday` (0 = Mon … 6 = Sun, pandas convention), `is_weekend` | Calendar. Note: notebook weekday numbering differs from `gold.stockout_risk_features.weekday` (1 = Mon) — each follows its platform convention and is documented where defined. |
| `category`, `product` | 6 categories × 2 products; generic names. |
| `base_price`, `price`, `promo` | Regular price, realised shelf price, promotion flag. |
| `temperature_c`, `precipitation_mm`, `payday`, `local_event`, `competitor_promo` | Daily external signals (same for all products that day). |
| `demand_units` | True latent demand generated by the simulator (unobservable in real life — sales are censored by stock). |
| `stock_units`, `units_sold`, `stockout`, `waste_units` | Simulated inventory outcome: `units_sold = min(demand, stock)`, `stockout = demand > stock`, waste = expiry share of leftover fresh stock. |
| `revenue` | `units_sold × price`. |
| `demand_lag7_mean`, `stock_cover` | Derived classifier features (§4), trailing window excludes today. |

## Metric definitions (shared by game, notebook, SQL)

| Metric | Definition | Used for |
|---|---|---|
| MAPE | Mean \|actual − forecast\| / actual × 100 | Forecast accuracy (never alone for fresh goods) |
| MAE | Mean \|actual − forecast\| in units | Forecast accuracy in operational units |
| Bias % | Mean(forecast − actual) / mean(actual) × 100 | Systematic over/under-forecasting |
| Elasticity | Coefficient on `log(price/base_price)` in log-log regression | Promo depth decisions |
| AUC | P(random stockout day scores above random non-stockout day) | Stockout model ranking quality |
| Lift | (treatment rate − control rate) / control rate | A/B effect size, always with CI |
| PSI | Σ (actual% − expected%) · ln(actual% / expected%) over bins | Feature drift; <0.1 stable, 0.1–0.25 watch, >0.25 act |
| Waste rate | waste / (sold + waste) | Fresh-goods efficiency |
| Availability rate | 1 − stockout products / tracked products | Shelf availability KPI |
