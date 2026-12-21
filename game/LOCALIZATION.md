# Fresh Forecast: three-language web app

The start page offers two clear entry points: the short hiring demo and the standalone store simulator. The tools below the start section answer one question each. Each existing working view opens with what to do there and what to read in the result. No new route, backend or business model is required.

## Languages and state

- Hungarian (`hu`), German (`de`), English (`en`). The language control remains reachable when the navigation row scrolls on a phone. An explicit `?lang=de` wins over the saved preference; without either, the browser's first supported language is used (English fallback).
- Switching the presentation language does not restart a pilot, reload the 3D scene, reset prices, update a model, or change selections in the case studies. Deep links retain the requested screen and day. Raw JSON, API fields, SQL, event identifiers, logs and other integration contracts keep their original values.
- `i18n.js` covers the existing app's text and accessibility labels, including labels that appear after a control changes. It stores original text separately from rendered text. Curated page-family dictionaries cover legacy UI; case-study components use their own explicit strings and `Intl` formatters. Catalogue filtering can search product names in all displayed languages; German has 501 authored names keyed on immutable product IDs.
- The decision assistant remains deterministic, not a live LLM. German keywords route supported topics after the same validation used for the other languages. Unsupported questions get the existing overview, not an invented analysis. The leadership summary shown/copied in the UI is localizable; machine-readable evidence is not translated.

## Editorial conventions

Use the terms a shop team would use: *kassza*, *polcfeltöltés*, *készlethiány*, *forgalom*, and *fedezet* for contribution, not for net profit. Distinguish visitors, paid receipts, sales value, quantities and avoided waste. Describe a metric before giving its abbreviation. The German wording uses standard German retail terms (*Kasse*, *Warenverfügbarkeit*, *Umsatz*, *Absatz*) and formal address; English is retail English rather than translation word-for-word. Reference terminology: [KSH kiskereskedelmi módszertan](https://www.ksh.hu/gyorstajekoztatok/modszertan/kismodsz21.html), [Destatis Einzelhandel](https://www.destatis.de/DE/Themen/Wirtschaft/Grosshandel-Einzelhandel/Glossar/einzelhandel.html). These inform terminology; the app's copy is original and not an official translation.

Budapest store signage, brand names, citations, repository and API identifiers, and linked external files are not changed by the language selector. The existing downloadable PDF manuals remain available in Hungarian and English; the on-page help also supports German.

## Verification

Run the Node tests and serve the `game/` root for Playwright. The browser suite covers both viewport sizes and asserts that live language switching preserves selected items, order decisions, case parameters, evidence, and store configuration:

```sh
node --test game/tests/*.test.mjs
node game/tests/localization-browser.mjs
node game/tests/decision-lab-browser.mjs
node game/tests/live-store-carry-browser.mjs
```
