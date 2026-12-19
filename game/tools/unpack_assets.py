#!/usr/bin/env python3
"""Reconstruct binary game assets from base64 chunks (GitHub connector is text-only).

The packed zip was created with absolute local paths
(home/hatch/workspace/.../game/assets/...), so extraction must strip
everything up to the game root and keep only paths under assets/.
Extracting verbatim created a nested home/hatch/... tree in the
deployment and every /assets/* URL 404'd (verified live 2026-12-19).
"""
import base64, io, pathlib, shutil, zipfile
root = pathlib.Path(__file__).resolve().parent.parent
chunks = sorted((root / "assets-pack").glob("assets-*.b64"))
if not chunks:
    raise SystemExit("no asset chunks found")
data = base64.b64decode(b"".join(c.read_bytes() for c in chunks))
written = 0
with zipfile.ZipFile(io.BytesIO(data)) as z:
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
# Code references .png paths; optimized WebP payloads are served under those
# names (browsers decode by content sniffing for img/canvas).
for webp in (root / "assets").rglob("*.webp"):
    shutil.copyfile(webp, webp.with_suffix(".png"))
print(f"unpacked {len(chunks)} chunks, {written} asset files")
if written < 100:
    raise SystemExit(f"only {written} assets unpacked - refusing broken deploy")
