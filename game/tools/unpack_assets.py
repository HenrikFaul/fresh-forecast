#!/usr/bin/env python3
"""Reconstruct binary game assets from base64 chunks (GitHub connector is text-only)."""
import base64, io, pathlib, zipfile
root = pathlib.Path(__file__).resolve().parent.parent
chunks = sorted((root / "assets-pack").glob("assets-*.b64"))
if not chunks:
    raise SystemExit("no asset chunks found")
data = base64.b64decode(b"".join(c.read_bytes() for c in chunks))
with zipfile.ZipFile(io.BytesIO(data)) as z:
    z.extractall(root)
# Code references .png paths; optimized WebP payloads are served under those
# names (browsers decode by content sniffing for img/canvas).
import shutil
for webp in (root / "assets").rglob("*.webp"):
    shutil.copyfile(webp, webp.with_suffix(".png"))
print(f"unpacked {len(chunks)} chunks")
