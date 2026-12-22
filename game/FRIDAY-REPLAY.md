# Friday shift comparison: reproducible evidence

Open **Decisions → Friday at 16:00 → Calculation and evidence**. The <em>run</em> identifies the exact synthetic fixture, selected store, numeric seed and shift policy. Two runs use the same generated shoppers and desired baskets; only the chosen shift changes. The signed difference on screen is the alternative minus the baseline. The JSON snapshot includes the arrival profile, opening stock, capacities and schedules, catalog costs and prices, two complete ledgers when computed, the same KPI values, and the app build marker. The export can include an operational HOLD instead of inventing zero KPIs.

Use **Check a downloaded run**. Play the same fixture in the browser, compare its input fields and every result field, and classify the outcome:

- **PASS:** an actual local replay reproduced the file's inputs, calculations and outcomes within this build.
- **FAIL:** malformed file, invalid selector, or changed inputs / results / identifiers.
- **HOLD:** missing provenance, an unsupported fixture/build, or the simulation still cannot run the selected shift. Older schema 1 exports only contained an explanatory source map and lack the necessary provenance.
- **NOT_RUN:** release certification field. This UI does not start GitHub Actions, attest the deployment, or certify eligibility for a real deployment.

No upload, clipboard read, or app changes occur when selecting a file. Object ordering is ignored; array ordering and computed values are exact. Matching a synthetic fixture is not authenticity: anyone can generate a reproducible file. The build identifier is a release marker, not a signed commit identity. The deployment's commit is verified separately during release; the broader commitment to signed provenance and multi-scenario unified receipts remains open.

### Staffing constraints (FF-202, scoped fixture)

Receipt schema 2.1 / fixture 2 records the synthetic worker's allowed roles, available windows, breaks, shared minute limit, and the actual alternative and baseline task intervals. Intervals are half-open, in seconds since 15:15 on a single modeled day. They do not model DST, real presence, or employment rules. The two base tills are outside this worker's reassignment budget. A missing staffing snapshot is not the same as known zero staffing. In sample FF-26, the 16:20–16:30 break blocks the 16:00–16:30 proposal. The split proposal finishes checkout at 16:18 and can be evaluated. Prior fixture receipts are held rather than silently reinterpreted. Existing retail outcomes for the original scenarios have not changed.
