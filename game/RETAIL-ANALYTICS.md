# Store network analytics / Üzlethálózati elemzés

This portfolio case uses the synthetic dataset `leda-retail-2026-autumn-v1`, independent of the three-day retail game and of the existing short Friday shift, assortment pilot and month-end examples. Four fictional shops labelled with real geographic place names in Budapest and its surrounding area represent different settings: a transit hub, residential district, office park and suburban location. No observations, private data, individual age estimates or commercial recommendations about any real retailer are implied.

## Entry points

- **Forecast:** 15-minute shopper arrivals by store and weekday/weekend; set a planning threshold and preparation time. Compare basket incidence of organic, free-from and premium items by age group and store, and inspect adjusted month-end changes.
- **Decisions:** compare basket-value distribution, size, product incidence and co-purchases; estimate shelf pressure and time replenishment. Screen candidate stores for a controlled premium assortment trial. Use a separate pricing scenario to explore how much uplift is needed for a discount to break even.
- **Data Room:** daily CSV rollups coded by store and date. Detailed synthetic receipts and counts are reproducible locally with `makeRetailData()`; no network, accounts or personal data needed.

## Source and metrics

- Seed 20260901. Budapest business calendar, 2026-09-01 to 2026-11-30, 08:00–21:00, four stores × 91 days × 52 quarter-hours = **18,928** door-counter rows. The model generates **83,631** paid receipts and **28** products; each bin can include visitors without any receipt and bins with zero visits. Times are local wall-clock minutes, not UTC timestamps.
- Basket line values multiply quantity by unit price; product contribution is net modeled product price less direct product cost, not store profit. Simulated price, category tag and product cost are fixture values, and categories are not medical or inferred demographic labels. No customer ID or event linking survives the code; a receipt supplies a fictional age cohort only.
- Store differences are modeled scenarios, not causal estimates. Each location type has only one store; site, product mix, prices, demographics and timing can co-vary. Traffic quantiles use the observed simulated distribution. Shelf estimates project demand against assumed shelf capacity and reserve, not actual on-hand inventory; the replenish list is a planning check, not an order.
- Premium basket share is an eligibility signal for testing, not willingness to try. Use comparable days, consistent prices and display, and predeclared contribution, availability, shrink and substitution measures.
- Month-end analysis compares civil calendar windows on common support by month and weekday/weekend with sample notes. Recent demand pressure is deliberately seeded for some store/cohort combinations; results do not prove a payday effect. Promo upside is an editable assumption. A discount applies to both baseline and assumed extra eligible units, and a setup cost is separate. This does not model a population response or actual cannibalization.

## Verification

Run the normal Node suite and the retail sample, demand, segments, and browser workspace tests. The browser workspace uses the actual Forecast, Decisions and Data Room entry points, changes language and export controls, and checks that the existing landing artwork and saved in-session settings stay intact. These are desktop/emulated-phone browser checks, not physical handset testing.

Split rushes are shown as separate preparation windows. Preparation subtracts the chosen lead time from each window start, not from the day's largest peak; the end is the end of the last above-threshold 15-minute bin. Promo break-even distinguishes an unattainable contribution from an otherwise feasible uplift greater than the control's +50 percentage point limit. Separate age-cohort intervals are not tests of differences between cohorts.

### Display labels and stable store identifiers

The real names below identify illustrative geographic areas only. The shops, stock, receipts, visitors, prices, staffing, age groups, demand patterns and transport network are fictional. No actual storefront, coordinates, street address, retailer or measured local effect is asserted. The schematic catchment grid is not a map of Budapest. Stable identifiers remain unchanged in CSV/JSON; separate fixtures remain independent even if they reuse an identifier.

| Model ID | Display label | Official place-name reference |
| --- | --- | --- |
| FF-07 | Budapest – Örs vezér tere | [BKK network map](https://bkk.hu/downloads/map/178.pdf) |
| FF-12 | Budapest – Gazdagrét | [Budapest municipality](https://budapest.hu/hirek/2025/04/03/elindult-a-xi-keruletben-a-gazdagreti-kozossegi-kert-kivitelezese) |
| FF-19 | Budapest – Váci út | [BKK Váci út](https://bkk.hu/hirek/2025/04/megujul-a-vaci-ut-egy-szakasza-elkezdodott-a-tarsadalmi-egyeztetes.14117/) |
| FF-23 | Dunakeszi – Fóti út | [Dunakeszi municipality](https://fejlesztesek.dunakeszi.hu/fejlesztesek/foti-uton-a-janek-geza-becsatlakozasanal-gyalogatkelohely/) |
| FF-25 | Budapest – Kelenföld | [BKK network map](https://bkk.hu/downloads/map/178.pdf) |
| FF-26 | Budapest – Újpest-központ | [BKK network map](https://bkk.hu/downloads/map/178.pdf) |
