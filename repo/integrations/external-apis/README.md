# Key-free external APIs

No API keys, no registration, no accounts — verified live on 2026-12-19.
Every client: timeout (AbortController), TTL cache, retry with backoff,
circuit breaker, structured logging, deterministic fallback.

| Provider | Used for | Endpoint | Auth | Live status 2026-12-19 |
|---|---|---|---|---|
| Open-Meteo | Budapest weather → demand feature | `api.open-meteo.com/v1/forecast` | none | ✅ live, ~1.5 s, 6.3°C, 7 days |
| Nager.Date | HU public holidays → calendar feature | `date.nager.at/api/v3/PublicHolidays/{year}/HU` | none | ✅ live, ~1.0 s, 14 holidays |
| Frankfurter | EUR/HUF (ECB reference) → import-cost scenario | `api.frankfurter.dev/v1/latest?base=EUR&symbols=HUF` | none | ✅ live, ~1.5 s, 365.7 HUF |
| Open Food Facts | Product search / assortment enrichment | `world.openfoodfacts.org/cgi/search.pl` | none (User-Agent requested) | ✅ live, ~2.8 s; "tej" even returns Lidl brands (Freshona, Milbona, Pilos) |

## Rate-limit / fair-use notes

- **Open-Meteo**: free tier is generous (≈10k calls/day non-commercial);
  we cache 10 min and call once per briefing.
- **Nager.Date**: free public API; holidays cached 24 h.
- **Frankfurter**: free, ECB daily rates; cached 1 h. Not for trading.
- **Open Food Facts**: asks for a descriptive User-Agent (we send one) and
  modest request rates; search is the slowest call (~3 s), so it is
  on-demand only, never in the game loop. Data is community-contributed
  (ODbL) — fine for a demo, validate before production use.

## Fallbacks (demo never breaks offline)

- Weather → 21°C seasonal default, `source: "fallback"` is reported honestly
- Holidays → empty list (treated as non-holiday)
- EUR/HUF → 400 planning rate
- Food search → empty result list

The briefing payload always reports `sources: {weather, holidays, fx}` as
`live | cache | fallback`, so the UI can show data freshness instead of
pretending.

## Run the live test

```bash
node external-apis/test-live.mjs
```
