# Friday shift comparison: reproducible evidence

Open **Decisions → Friday at 16:00 → Calculation and evidence**. The <em>run</em> identifies the exact synthetic fixture, selected store, numeric seed and shift policy. Two runs use the same generated shoppers and desired baskets; only the chosen shift changes. The signed difference on screen is the alternative minus the baseline. The JSON snapshot includes the arrival profile, opening stock, capacities and schedules, catalog costs and prices, two complete ledgers when computed, the same KPI values, and the app build marker. The export can include an operational HOLD instead of inventing zero KPIs.

Use **Check a downloaded run**. Play the same fixture in the browser, compare its input fields and every result field, and classify the outcome:

- **PASS:** an actual local replay reproduced the file's inputs, calculations and outcomes within this build.
- **FAIL:** malformed file, invalid selector, or changed inputs / results / identifiers.
- **HOLD:** missing provenance, an unsupported fixture/build, or the simulation still cannot run the selected shift. Older schema 1 exports only contained an explanatory source map and lack the necessary provenance.
- **NOT_RUN:** release certification field. This UI does not start GitHub Actions, attest the deployment, or certify eligibility for a real deployment.

No upload, clipboard read, or app changes occur when selecting a file. Object ordering is ignored; array ordering and computed values are exact. Matching a synthetic fixture is not authenticity: anyone can generate a reproducible file. The build identifier is a release marker, not a signed commit identity. The deployment's commit is verified separately during release; the broader commitment to signed provenance and multi-scenario unified receipts remains open.
