#!/usr/bin/env python3
"""Reconstruct binary game assets from base64 chunks (GitHub connector is text-only).

The packed zip was created with absolute local paths
(home/hatch/workspace/.../game/assets/...), so extraction must strip
everything up to the game root and keep only paths under assets/.
Extracting verbatim created a nested home/hatch/... tree in the
deployment and every /assets/* URL 404'd (verified live 2026-12-19).

Integrity is strict on purpose: chunk sequence must be contiguous from 00,
base64 must validate, the zip CRCs must pass, and >=100 assets must unpack.
A truncated/intermediate pack therefore fails the build instead of shipping
broken assets. Intermediate chunk commits never reach this script: Vercel's
ignoreCommand (tools/vercel-ignore-build.sh) skips them, and only the final
trigger commit builds -- see game/DEPLOY.md.
"""
import base64, binascii, io, pathlib, re, shutil, zipfile
root = pathlib.Path(__file__).resolve().parent.parent
chunks = sorted((root / "assets-pack").glob("assets-*.b64"))
if not chunks:
    raise SystemExit("no asset chunks found")
nums = []
for c in chunks:
    m = re.fullmatch(r"assets-(\d+)\.b64", c.name)
    if not m:
        raise SystemExit(f"unexpected asset chunk name: {c.name}")
    nums.append(int(m.group(1)))
if nums != list(range(len(nums))):
    raise SystemExit(f"asset chunk sequence not contiguous from 00: {nums}")
try:
    raw = b"".join(c.read_bytes() for c in chunks)
    data = base64.b64decode(b"".join(raw.split()), validate=True)
except (binascii.Error, ValueError) as e:
    raise SystemExit(f"asset pack base64 invalid (truncated chunk?): {e}")
written = 0
try:
    zf = zipfile.ZipFile(io.BytesIO(data))
except zipfile.BadZipFile as e:
    raise SystemExit(f"asset pack zip invalid (incomplete pack?): {e}")
with zf as z:
    bad = z.testzip()
    if bad is not None:
        raise SystemExit(f"asset pack CRC failure in {bad}")
    for info in z.infolist():
        name = info.filename.replace("\\", "/")
        idx = name.find("assets/")
        if idx < 0 or name.endswith("/"):
            continue
        rel = name[idx:]
        if ".." in pathlib.PurePosixPath(rel).parts:
            continue
        dest = root / rel
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(z.read(info))
        written += 1
# Some legacy code references .png paths for WebP payloads; keep copies so
# those URLs resolve. (Catalogue references use real .webp + correct MIME.)
for webp in (root / "assets").rglob("*.webp"):
    shutil.copyfile(webp, webp.with_suffix(".png"))
print(f"unpacked {len(chunks)} chunks, {written} asset files")
if written < 100:
    raise SystemExit(f"only {written} assets unpacked - refusing broken deploy")

# Manual PDFs ship the same way (binary, text-only connector):
# game/manual-pack/manual-*.b64 -> zip of manual/*.pdf
mchunks = sorted((root / "manual-pack").glob("manual-*.b64")) if (root / "manual-pack").exists() else []
if mchunks:
    mnums = [int(re.fullmatch(r"manual-(\d+)\.b64", c.name).group(1)) for c in mchunks]
    if mnums != list(range(len(mnums))):
        raise SystemExit(f"manual pack chunk sequence not contiguous: {mnums}")
    mdata = base64.b64decode(b"".join(b"".join(c.read_bytes().split()) for c in mchunks), validate=True)
    mz = zipfile.ZipFile(io.BytesIO(mdata))
    if mz.testzip() is not None:
        raise SystemExit("manual pack CRC failure")
    mwritten = 0
    for info in mz.infolist():
        name = info.filename.replace("\\", "/")
        if not name.startswith("manual/") or name.endswith("/") or ".." in pathlib.PurePosixPath(name).parts:
            continue
        dest = root / name
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(mz.read(info)); mwritten += 1
    print(f"unpacked manual pack: {mwritten} PDFs")
    if mwritten < 2:
        raise SystemExit("manual pack incomplete")
