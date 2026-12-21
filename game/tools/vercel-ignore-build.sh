#!/bin/sh
# Vercel Ignored Build Step (ignoreCommand in vercel.json).
# Exit 0 = SKIP build, exit 1 = BUILD. (Vercel's convention is inverted.)
#
# Why: binary assets ship as game/assets-pack/assets-*.b64 chunks of one zip.
# The GitHub connector snapshot limit (16 MiB UTF-8) is smaller than the pack
# (~19 MB), so a pack update lands as several chunk commits. Every
# intermediate commit holds a truncated zip, so tools/unpack_assets.py
# correctly fails -- and Vercel sent a "Production deployment failed" email
# for each one (~20 on 2026-12-20), even though production stayed on the
# last good deployment.
#
# Rule: chunk/partial commits are skipped; the FINAL trigger commit (code +
# version bump, normal message) builds once, with the complete pack, and
# unpack_assets.py stays strict (chunk sequence + base64 + zip CRC + asset
# count), so a genuinely broken pack still fails that one build loudly.
#
# Partial-commit markers (use the first for all new chunk pushes):
#   [asset-pack-partial]  or  [skip deploy]
# Legacy pattern also skipped: "Asset pack <x> chunks <n>"
# Anything else -- including an empty/unknown message -- builds.
msg="${VERCEL_GIT_COMMIT_MESSAGE:-}"
case "$msg" in
  *"[asset-pack-partial]"*|*"[skip deploy]"*)
    echo "Partial asset-pack commit: skipping Vercel build (final trigger commit will build)."
    exit 0
    ;;
esac
# Legacy chunk commits, e.g. "Asset pack s chunks 26" (whole message match).
if printf '%s' "$msg" | grep -Eq '^Asset pack [A-Za-z0-9._-]+ chunks [0-9]+[[:space:]]*$'; then
  echo "Legacy asset-pack chunk commit: skipping Vercel build."
  exit 0
fi
echo "Building."
exit 1
