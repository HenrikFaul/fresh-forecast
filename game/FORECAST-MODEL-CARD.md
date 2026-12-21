# Demand ensemble model card: ff-ensemble-temporal/v2

**Scope:** browser-side demonstration with seeded synthetic daily SKU demand. No real store data, no calibration by store or category, and no evidence of rare-SKU or live service-level performance. The Forecast Lab's feature switches are a separate interactive forecast; this comparison is a fixed-model reference for the selected SKU.

## Time ordering

The 28-day demo trains on days 1–7 for the first forecast origin, tunes weights on days 8–14, estimates the residual range on days 15–21 and independently measures performance on days 22–28. Longer histories can use additional chronological seven-day tuning and calibration blocks; the final test remains one seven-day block. Within each block, neither the statistical fits nor baseline predictions incorporate realized demand from that block. Prospective next-day forecasting refits the components on the full now-observed history; it does not rewrite the recorded test score. The synthetic review uses known daily scenario features, not real forecasts of weather, price or promotions.

Five nonnegative component weights sum to one. The seasonal reference is demand on the same weekday of the preceding week. The calibration uses absolute relative residuals, ranks them by target coverage and caps the rank at the number available. With only seven calibration days both nominal ranges use the largest residual. These are exploratory empirical bands, not distribution-free coverage guarantees for dependent daily data. Report observed hits as a count divided by test days. MAE and signed bias are in units; positive signed bias is overforecasting. MAPE excludes zero-demand days, with an explicit positive-day count; if all are zero MAPE is not available.

**Acceptance:** a shock to all final test labels changes the scores and prospective fit, but does not change any fixed-origin prediction, weight or calibration width. A calibration-only shock cannot change weights. The test suite also checks the seasonal baseline against the source sequence, 10-day/zero cases, out-of-order rejection, and prior synthetic accuracy limits.
