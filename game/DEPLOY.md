# Fresh Forecast — deploy process (atomic, no failure-email spam)

Live: https://fresh-forecast.vercel.app · Repo: HenrikFaul/fresh-forecast
Vercel Root Directory: `game/` — **push only `game/` paths**; repo-root files
are not served.

## Why ~20 "Production deployment failed" emails arrived (2026-12-20)

Binary assets ship as `game/assets-pack/assets-*.b64`: base64 chunks of one
zip (~19 MB, 29 chunks), reconstructed at build time by
`python3 tools/unpack_assets.py` (vercel.json `buildCommand`).

The GitHub connector snapshot limit is 16 MiB of UTF-8 per commit, so a pack
update cannot land atomically through the connector — it arrives as several
chunk commits (e.g. `Asset pack s chunks 0`, `… 2`, …, `… 28`). Every
intermediate commit contains a truncated zip, unpack correctly refused it,
and Vercel emailed a production failure per commit. Production itself was
never broken: it stayed on the last good deployment, and the final complete
pack + trigger commit deployed fine (verified live: version `20261220t`,
`/api/health` ok, assets 200).

## Prevention (in place since cache `20261220u`)

`vercel.json` sets:

```json
"ignoreCommand": "sh tools/vercel-ignore-build.sh"
```

Vercel Ignored Build Step: exit 0 = skip build, exit 1 = build.
The script skips only partial-pack commits:

- message contains `[asset-pack-partial]` or `[skip deploy]`, or
- legacy whole-message pattern `Asset pack <x> chunks <n>`.

Everything else (including empty/unknown messages) builds. A skipped build
sends no failure email and leaves production untouched.

## Required push order for asset-pack updates

1. Push all chunk commits first, each message ending `[asset-pack-partial]`
   (e.g. `Asset pack v chunks 0 [asset-pack-partial]`). These are skipped.
2. Push ONE final trigger commit with code + version bump and a normal
   message (no marker). This builds once, with the complete pack.
3. Verify live: `version.json`, `/api/health`, a sample `/assets/*` file.

Never push the code/version commit before the chunks: it would build against
the old pack (or fail), and never rely on a chunk commit to deploy — chunk
commits are always skipped, so without the trigger commit nothing ships.

## Integrity (unchanged, strict)

`tools/unpack_assets.py` refuses broken deploys: chunk sequence contiguous
from `assets-00`, base64 validated, zip CRCs checked (`testzip`), and at
least 100 assets unpacked. If the final pack is genuinely corrupt, that one
trigger build fails loudly — by design. Do not make unpack tolerant.

## If a single atomic commit is ever possible

A local `git push` (not the connector) can commit code + all chunks at once;
then no markers are needed. Through the connector, the marker + trigger
process above is the atomic equivalent: exactly one build, on the complete
state.
