# Fresh Forecast 2.0 implementation checkpoints

Status records what has actually been exercised, not release-wide certification. The illustrated landing and established three-language routes remain the baseline.

| Plan item | Completed or available | Still separate |
|---|---|---|
| FF-101, FF-103, FF-104 | Unbacked live sales counter removed; simulator API rejects unsupported checkout/A-B arguments and labels the 12 modeled SKUs separately from the browser catalogue. | Old printed illustration annotations are not live KPIs. |
| FF-102, FF-111 | 3D and simplified 2D charge once after staffed scan and payment; verified recovery and till closure. | An immutable auditable finance ledger and returns are not implemented. |
| FF-105, FF-403 | The existing Data Room runs a small synthetic POS Bronze → Silver fixture, with explicit counts, row reasons, late-arrival backfill, and a downloadable receipt. The pipeline diagram and target percentages remain labelled examples. | The fixture is local JavaScript, not a Databricks run or an external data-quality benchmark. |
| FF-112 | Guided pilot traverses all three days and preserves scored boardroom answers in the browser, including a representative older save. Deep-linked examples do not change the stored pilot. The live-store fallback and separately tested 3D paths remain available. | The full three-day automated test intentionally uses 2D fallback; live animation was verified in separate software-WebGL runs, not on all physical devices. |
| FF-201, FF-203, FF-207 | Same-input Friday scenario comparisons and synthetic footfall, baskets, shelf-pressure and date-window views in Forecast/Decisions. | Not a measurement from a real store or a workforce optimiser. |
| FF-224, FF-225, FF-226, FF-301, FF-306 | Basket and category summaries, mix by store/cohort, premium screening, matched descriptive month-end windows, basic promotion contribution and break-even. | Controlled real pilot, full cannibalisation/after-effect estimation, and geographic and retail-context standardisation are not established. |
| FF-205, FF-410 (Friday slice) | Decisions shows the Friday run and build with input snapshots. Export/import performs [same-build deterministic replay](FRIDAY-REPLAY.md), including exact comparison of KPIs and all receipt lines. | This is local comparison, not a signed build attestation or CI approval. Assortment and month-end evidence and daily sample CSV still use separate contracts. Unified production replay and commit attestation remain open. |
| FF-106, FF-302 (synthetic SKU scope) | Forecast and Intelligence show a chronological final test, seasonal baseline, MAPE/MAE/bias, and measured days inside the empirical band. [Model card](FORECAST-MODEL-CARD.md) | No physical-store data, store/category generalisation, or service-level guarantee. |
| FF-221/222 (bounded synthetic slice) | Decisions → store decisions → bundle from stock. Two store snapshots, one four-serving recipe, sealed packs, same-dimension conversion, explicit exclusions and earliest-expiry allocation; JSON evidence. | No live SKU/lot or dietary catalogue; no order, automatic stock write or generalized mixed-pack optimizer. FF-223 geography remains separate. |

No confidential source, real shopper profile or commercial dataset is used by these additions.

- **FF-202 (partial, Friday fixture)**: one synthetic reassignment budget now validates role eligibility, interval bounds, overlap, breaks and availability before simulating. FF-26 demonstrates a blocked third checkout and a feasible split plan in the existing Decisions view. Replay includes staffing inputs. No actual roster, observation, approval workflow, UTC/DST or time-tracking service is validated.
