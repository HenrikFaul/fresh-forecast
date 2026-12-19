#!/usr/bin/env python3
"""Fresh Forecast v1.3 sprite pass. No Meshy spend, no brand logos.
1) Enhanced drop-in copies of existing atlases + Meshy sprites
   (alpha de-fringe curve, unsharp mask, mild contrast/colour).
2) Procedural FX / decor / prop sprites, drawn at 3x supersampling.
3) products_hd.png: richer 2x redraw of the 12 packs, Hungarian labels.
Writes manifest.json + metrics.json next to itself.
"""
import json, math, os, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageEnhance, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.dirname(HERE)                     # assets/sprites
S = 3                                           # supersampling
FB = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
FR = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
random.seed(13)

def C(hexa, a=255):
    hexa = hexa.lstrip('#')
    return tuple(int(hexa[i:i+2], 16) for i in (0, 2, 4)) + (a,)

def shade(c, f):
    return tuple(max(0, min(255, int(v * f))) for v in c[:3]) + (c[3] if len(c) > 3 else 255,)

def font(size, bold=True):
    return ImageFont.truetype(FB if bold else FR, int(size * S))

class Pen:
    """Draw in logical units on a supersampled canvas."""
    def __init__(self, w, h):
        self.w, self.h = w, h
        self.img = Image.new("RGBA", (w * S, h * S), (0, 0, 0, 0))
        self.d = ImageDraw.Draw(self.img, "RGBA")
    def _b(self, box): return [v * S for v in box]
    def ellipse(self, box, fill=None, outline=None, width=1):
        self.d.ellipse(self._b(box), fill=fill, outline=outline, width=int(width * S))
    def rrect(self, box, r, fill=None, outline=None, width=1):
        self.d.rounded_rectangle(self._b(box), radius=r * S, fill=fill,
                                 outline=outline, width=int(width * S))
    def rect(self, box, fill=None, outline=None, width=1):
        self.d.rectangle(self._b(box), fill=fill, outline=outline, width=int(width * S))
    def poly(self, pts, fill=None, outline=None, width=1):
        self.d.polygon([(x * S, y * S) for x, y in pts], fill=fill,
                       outline=outline, width=int(width * S))
    def line(self, pts, fill, width=1):
        self.d.line([(x * S, y * S) for x, y in pts], fill=fill,
                    width=max(1, int(width * S)), joint="curve")
    def arc(self, box, a0, a1, fill, width=1):
        self.d.arc(self._b(box), a0, a1, fill=fill, width=max(1, int(width * S)))
    def text(self, xy, s, size, fill, bold=True, anchor="mm", spacing=2):
        self.d.text((xy[0] * S, xy[1] * S), s, font=font(size, bold), fill=fill,
                    anchor=anchor, align="center", spacing=spacing * S)
    def paste(self, layer, xy=(0, 0)):
        self.img.alpha_composite(layer, (int(xy[0] * S), int(xy[1] * S)))
        self.d = ImageDraw.Draw(self.img, "RGBA")
    def finish(self):
        return self.img.resize((self.w, self.h), Image.LANCZOS)

def vgrad(w, h, top, bottom):
    t = np.linspace(0, 1, h * S)[:, None, None]
    a = np.array(top, float)[None, None, :]; b = np.array(bottom, float)[None, None, :]
    arr = np.repeat(a * (1 - t) + b * t, w * S, axis=1).astype(np.uint8)
    return Image.fromarray(arr, "RGBA")

def soft_blob(w, h, color, peak=200):
    """Radial-gradient ellipse layer (supersampled size)."""
    y, x = np.mgrid[0:h * S, 0:w * S]
    r = ((x - w * S / 2) / (w * S / 2)) ** 2 + ((y - h * S / 2) / (h * S / 2)) ** 2
    alpha = np.clip(1 - r, 0, 1) ** 1.6 * peak
    arr = np.zeros((h * S, w * S, 4), np.uint8)
    arr[..., :3] = color[:3]; arr[..., 3] = alpha.astype(np.uint8)
    return Image.fromarray(arr, "RGBA")

def masked(base_img, mask_draw_fn):
    """Return layer clipped by a mask drawn by mask_draw_fn(draw, S)."""
    m = Image.new("L", base_img.size, 0)
    mask_draw_fn(ImageDraw.Draw(m))
    out = base_img.copy(); out.putalpha(m)
    return out

# ---------------------------------------------------------- 1. enhancement
def metrics(im):
    a = np.asarray(im.convert("RGBA")).astype(float)
    alpha, g = a[..., 3], a[..., :3].mean(2)
    mask = alpha > 10
    lap = np.zeros_like(g)
    lap[1:-1, 1:-1] = (g[:-2, 1:-1] + g[2:, 1:-1] + g[1:-1, :-2] +
                       g[1:-1, 2:] - 4 * g[1:-1, 1:-1])
    inner = np.zeros_like(mask); inner[1:-1, 1:-1] = mask[1:-1, 1:-1]
    return {"laplacian_var": round(float(lap[inner].var()), 1) if inner.any() else 0,
            "fringe_pct": round(float(((alpha > 10) & (alpha < 240)).sum()
                                      / max(mask.sum(), 1) * 100), 2),
            "opaque_pct": round(float(mask.mean() * 100), 1)}

def enhance(im):
    """Alpha de-fringe (steepen curve, kill near-zero halo), unsharp, punch."""
    im = im.convert("RGBA")
    r, g, b, a = im.split()
    arr = np.asarray(a).astype(np.float32) / 255.0
    arr = np.clip((arr - 0.045) / (1 - 0.09), 0, 1) ** 1.12   # de-fringe curve
    a2 = Image.fromarray((arr * 255).astype(np.uint8), "L")
    rgb = Image.merge("RGB", (r, g, b))
    rgb = ImageEnhance.Contrast(rgb).enhance(1.07)
    rgb = ImageEnhance.Color(rgb).enhance(1.06)
    rgb = rgb.filter(ImageFilter.UnsharpMask(radius=1.6, percent=92, threshold=2))
    out = rgb.convert("RGBA"); out.putalpha(a2)
    # zero RGB in fully transparent pixels (cleaner compression, no halo bleed)
    px = np.asarray(out).copy(); px[px[..., 3] == 0, :3] = 0
    return Image.fromarray(px, "RGBA")

manifest, report = [], {}
def register(rel, im, anchor, category, usage, src=None, before=None):
    path = os.path.join(HERE, rel)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    if rel.endswith(".webp"):
        im.save(path, "WEBP", quality=90, method=4, alpha_quality=100)
    else:
        im.save(path, "PNG", optimize=True)
    entry = {"file": rel, "width": im.width, "height": im.height,
             "anchor": {"x": anchor[0], "y": anchor[1]},
             "bytes": os.path.getsize(path), "category": category, "usage": usage}
    if src: entry["source"] = src
    manifest.append(entry)
    if before is not None:
        report[rel] = {"before": before, "after": metrics(im),
                       "bytes_before": os.path.getsize(os.path.join(SRC, src)),
                       "bytes_after": entry["bytes"]}
    return entry

for name in ("characters", "products", "props"):
    src = Image.open(os.path.join(SRC, name + ".png"))
    register(name + ".png", enhance(src), (0.5, 1.0), "atlas-enhanced",
             "drop-in replacement, identical cell layout", name + ".png", metrics(src))

meshy_dir = os.path.join(SRC, "meshy")
for fn in sorted(os.listdir(meshy_dir)):
    if not fn.endswith(".webp"): continue
    src = Image.open(os.path.join(meshy_dir, fn))
    anchor = (0.5, 0.985) if fn.startswith("char_") else (0.5, 1.0)
    register("meshy/" + fn, enhance(src), anchor, "meshy-enhanced",
             "drop-in replacement, same frame/azimuth layout", "meshy/" + fn, metrics(src))

# ---------------------------------------------------------- 2. procedural FX
def save_pen(rel, pen, anchor, category, usage):
    return register(rel, pen.finish(), anchor, category, usage)

# contact shadow blob (soft, layered)
p = Pen(256, 128); p.paste(soft_blob(256, 128, C("#041a3d"), 150))
p.paste(soft_blob(150, 70, C("#041a3d"), 90), (53, 29))
save_pen("fx/shadow_blob.png", p, (0.5, 0.5), "fx", "under agents/props; scale x/y freely")

def sparkle(rel, core, glow, size=128):
    p = Pen(size, size); c = size / 2
    p.paste(soft_blob(size, size, glow, 130))
    for rot, ln, wd, col in [(0, .48, .085, core), (45, .30, .05, glow)]:
        pts = []
        for i in range(8):
            ang = math.radians(rot + i * 45)
            rad = size * (ln if i % 2 == 0 else wd)
            pts.append((c + rad * math.cos(ang), c + rad * math.sin(ang)))
        p.poly(pts, fill=col)
    p.ellipse([c - 7, c - 7, c + 7, c + 7], fill=C("#ffffff"))
    save_pen(rel, p, (0.5, 0.5), "fx", "pick/promo sparkle; pulse scale+alpha")
sparkle("fx/sparkle.png", C("#ffffff"), C("#9fd0ff"))
sparkle("fx/sparkle_gold.png", C("#fff3b0"), C("#f5c518"))

def puff(rel, tint, peak, wisps, usage):
    p = Pen(256, 192)
    for (x, y, w, h, pk) in wisps:
        p.paste(soft_blob(w, h, tint, pk), (x, y))
    img = p.img.filter(ImageFilter.GaussianBlur(2.2 * S))
    p.img = img
    save_pen(rel, p, (0.5, 0.85), "fx", usage)
puff("fx/steam_puff.png", C("#ffffff"), 170,
     [(30, 90, 120, 80, 200), (90, 55, 130, 90, 220), (60, 15, 110, 80, 175),
      (130, 95, 100, 70, 165)], "bakery steam; rise+fade loop, anchor at base")
puff("fx/cold_mist.png", C("#cfeaff"), 150,
     [(10, 110, 150, 70, 190), (90, 85, 150, 80, 200), (50, 45, 130, 70, 145),
      (140, 120, 110, 60, 155)], "fridge/freezer cold vapour spilling down")
puff("fx/dust_mote.png", C("#ffe9b8"), 120,
     [(70, 60, 90, 70, 110), (30, 95, 70, 50, 80), (130, 90, 80, 55, 85)],
     "ambient dust in light shafts; slow drift")

# action starburst badge (blank centre for renderer text, e.g. -30%)
p = Pen(256, 256); c = 128
for rad, col in [(122, C("#b4232a")), (112, C("#e30613")), (88, C("#fce300"))]:
    pts = []
    for i in range(32):
        ang = math.radians(i * 11.25 - 90)
        r = rad if i % 2 == 0 else rad * 0.82
        pts.append((c + r * math.cos(ang), c + r * math.sin(ang)))
    p.poly(pts, fill=col)
p.ellipse([c - 62, c - 62, c + 62, c + 62], fill=C("#fff8d6"), outline=C("#e30613"), width=3)
p.text((c, c - 22), "AKCIÓ", 30, C("#b4232a"))
p.text((c, c + 20), "-30%", 40, C("#06265c"))
save_pen("fx/starburst_akcio.png", p, (0.5, 0.5), "fx", "promo burst; rotate slowly")

# coupon icon (perforated ticket, generic - no brand)
p = Pen(256, 160)
p.paste(soft_blob(220, 60, C("#041a3d"), 70), (18, 105))
body = masked(vgrad(224, 112, C("#ffffff"), C("#e8f4fc")),
              lambda d: d.rounded_rectangle([16 * S, 16 * S, 240 * S, 128 * S], 14 * S, fill=255))
p.paste(body)
p.rrect([16, 16, 240, 128], 14, outline=C("#0b4ea2"), width=3)
p.rect([16, 16, 86, 128], fill=C("#0b4ea2"))
p.text((51, 58), "%", 44, C("#fce300")); p.text((51, 98), "KUPON", 15, C("#ffffff"))
for y in range(26, 122, 12): p.ellipse([92, y, 98, y + 6], fill=C("#b9c9dc"))
p.text((168, 50), "-500 Ft", 30, C("#b4232a"))
p.text((168, 84), "hűségkupon", 16, C("#5d6f87"), bold=False)
for i, wbar in enumerate([3, 1, 2, 1, 4, 2, 1, 3, 2, 1]):
    x = 128 + i * 8; p.rect([x, 102, x + wbar * 1.6, 118], fill=C("#26313f"))
save_pen("fx/coupon_icon.png", p, (0.5, 0.5), "fx", "loyalty coupon HUD/pickup")

# phone-checking marker: pin bubble with phone + check (pose indicator)
p = Pen(160, 192)
p.paste(soft_blob(110, 40, C("#041a3d"), 80), (25, 148))
p.poly([(62, 118), (98, 118), (80, 156)], fill=C("#0b4ea2"))
p.ellipse([14, 8, 146, 140], fill=C("#0b4ea2"))
p.ellipse([22, 16, 138, 132], fill=C("#ffffff"))
p.rrect([58, 34, 102, 112], 9, fill=C("#26313f"))
p.rrect([63, 44, 97, 98], 4, fill=C("#bfe0ff"))
p.line([(68, 84), (78, 66), (86, 74), (94, 54)], C("#0b7a55"), 4)
p.ellipse([76, 102, 84, 110], fill=C("#5d6f87"))
p.ellipse([98, 88, 136, 126], fill=C("#1d9e57"), outline=C("#ffffff"), width=3)
p.line([(107, 107), (114, 115), (128, 98)], C("#ffffff"), 6)
save_pen("fx/phone_marker.png", p, (0.5, 1.0), "fx",
         "above phone-checking customer; anchor at pin tip")

# exclamation / low-stock bubble
p = Pen(128, 160)
p.poly([(48, 100), (80, 100), (64, 134)], fill=C("#e30613"))
p.ellipse([10, 6, 118, 114], fill=C("#e30613"))
p.ellipse([18, 14, 110, 106], fill=C("#fce300"))
p.text((64, 58), "!", 62, C("#b4232a"))
save_pen("fx/alert_bubble.png", p, (0.5, 1.0), "fx", "low-stock / incident marker")

# ---------------------------------------------------------- decor
# garland: sagging string, pennants, bulbs
p = Pen(512, 160)
pts = [(8 + i * 8, 18 + 62 * math.sin(math.pi * i / 62)) for i in range(63)]
p.line(pts, C("#2e6b4f"), 3)
cols = ["#e30613", "#fce300", "#0b4ea2", "#1d9e57", "#f28c28"]
for i in range(13):
    t = (i + 0.5) / 13; x = 8 + t * 496; y = 18 + 62 * math.sin(math.pi * t)
    p.poly([(x - 17, y), (x + 17, y), (x, y + 42)], fill=C(cols[i % 5]),
           outline=shade(C(cols[i % 5]), 0.7), width=1.5)
    p.line([(x - 8, y + 6), (x, y + 30)], shade(C(cols[i % 5]), 1.25), 3)
for i in range(17):
    t = i / 16; x = 8 + t * 496; y = 18 + 62 * math.sin(math.pi * t)
    p.paste(soft_blob(34, 34, C(cols[i % 5]), 120), (x - 17, y - 6))
    p.ellipse([x - 5, y + 4, x + 5, y + 16], fill=C("#fff6c9"), outline=C("#c79a00"), width=1)
save_pen("decor/garland.png", p, (0.5, 0.0), "decor", "seasonal bunting; tile horizontally, anchor top-centre")

def snowflake(rel, size=192):
    p = Pen(size, size); c = size / 2
    p.paste(soft_blob(size, size, C("#bfe0ff"), 70))
    for k in range(6):
        ang = math.radians(k * 60 - 90)
        dx, dy = math.cos(ang), math.sin(ang)
        p.line([(c, c), (c + dx * 82, c + dy * 82)], C("#ffffff"), 7)
        for f, ln in [(0.45, 30), (0.72, 22)]:
            bx, by = c + dx * 82 * f, c + dy * 82 * f
            for sgn in (-1, 1):
                a2 = ang + sgn * math.radians(42)
                p.line([(bx, by), (bx + math.cos(a2) * ln, by + math.sin(a2) * ln)],
                       C("#e8f4fc"), 5)
        p.ellipse([c + dx * 82 - 6, c + dy * 82 - 6, c + dx * 82 + 6, c + dy * 82 + 6],
                  fill=C("#ffffff"))
    p.poly([(c + 16 * math.cos(math.radians(i * 60 - 90)),
             c + 16 * math.sin(math.radians(i * 60 - 90))) for i in range(6)],
           fill=C("#bfe0ff"), outline=C("#ffffff"), width=3)
    save_pen(rel, p, (0.5, 0.5), "decor", "winter decor / falling snow; rotate slowly")
snowflake("decor/snowflake.png")

# spring flower sprig
p = Pen(192, 224)
p.line([(96, 216), (92, 120), (96, 84)], C("#1d7a3a"), 7)
for (x, y, flip) in [(92, 168, -1), (94, 138, 1)]:
    p.poly([(x, y), (x + flip * 52, y - 26), (x + flip * 58, y + 4), (x + flip * 14, y + 12)],
           fill=C("#35b06a"), outline=C("#1d7a3a"), width=2)
    p.line([(x, y), (x + flip * 50, y - 12)], C("#1d7a3a"), 2.5)
for k in range(8):
    ang = math.radians(k * 45)
    x, y = 96 + 38 * math.cos(ang), 62 + 38 * math.sin(ang)
    p.ellipse([x - 24, y - 24, x + 24, y + 24], fill=C("#f6a8c9"), outline=C("#d96a9e"), width=2)
    p.ellipse([x - 13, y - 13, x + 13, y + 13], fill=C("#fbd3e4"))
p.ellipse([74, 40, 118, 84], fill=C("#fce300"), outline=C("#c79a00"), width=2)
for _ in range(26):
    x, y = 96 + random.uniform(-15, 15), 62 + random.uniform(-15, 15)
    p.ellipse([x - 2.5, y - 2.5, x + 2.5, y + 2.5], fill=C("#e8a13a"))
save_pen("decor/spring_flower.png", p, (0.5, 1.0), "decor", "spring decor; anchor at stem base")

# ---------------------------------------------------------- price tags
def price_tag(rel, bg, fg, label):
    p = Pen(256, 160)
    p.paste(soft_blob(210, 46, C("#041a3d"), 80), (23, 112))
    p.rrect([58, 2, 70, 26], 4, fill=C("#8a97a8"))          # shelf clip
    p.rrect([186, 2, 198, 26], 4, fill=C("#8a97a8"))
    body = masked(vgrad(232, 116, shade(C(bg), 1.12), C(bg)),
                  lambda d: d.rounded_rectangle([12 * S, 22 * S, 244 * S, 138 * S], 12 * S, fill=255))
    p.paste(body)
    p.rrect([12, 22, 244, 138], 12, outline=shade(C(bg), 0.62), width=3)
    p.rrect([12, 22, 244, 52], 12, fill=shade(C(bg), 0.8))
    p.text((128, 37), label, 17, fg)
    p.text((104, 96), "899", 52, fg)
    p.text((188, 84), "Ft", 26, fg); p.text((188, 112), "/db", 16, fg, bold=False)
    p.line([(24, 126), (90, 126)], shade(C(bg), 0.75), 3)
    save_pen(rel, p, (0.5, 0.0), "prop", "shelf-edge tag template; redraw price text in renderer if dynamic")
price_tag("props/price_tag_yellow.png", "#fce300", C("#06265c"), "ÁR")
price_tag("props/price_tag_red.png", "#e30613", C("#ffffff"), "AKCIÓS ÁR")

# ---------------------------------------------------------- pallet / box variants
def pallet(rel, load):
    p = Pen(384, 300)
    p.paste(soft_blob(340, 80, C("#041a3d"), 110), (22, 216))
    top = [(192, 146), (356, 228), (192, 254), (28, 228)]
    p.poly(top, fill=C("#c9a06a"), outline=C("#8a6a3c"), width=2.5)
    for t in (0.2, 0.4, 0.6, 0.8):   # deck board seams (iso)
        p.line([(28 + 164 * t, 228 - 82 * t), (192 + 164 * t, 254 - 26 * t)], C("#a37f4c"), 2)
    if load == "boxes":
        for (x, y, w, h, col) in [(74, 112, 112, 96, "#d9b98a"), (198, 112, 112, 96, "#cda878"),
                                  (136, 30, 112, 96, "#e5c99e")]:
            p.rrect([x, y, x + w, y + h], 4, fill=C(col), outline=C("#a37f4c"), width=2.5)
            p.line([(x + w / 2, y), (x + w / 2, y + h)], C("#a37f4c"), 3)
            p.line([(x, y + 15), (x + w, y + 15)], shade(C(col), 0.85), 3)
            p.rrect([x + 10, y + h - 32, x + 54, y + h - 10], 2, fill=C("#ffffff"))
            for i in range(6):
                p.rect([x + 14 + i * 6, y + h - 28, x + 16 + i * 6, y + h - 14], fill=C("#26313f"))
        p.poly([(92, 30), (150, 30), (112, 208), (66, 208)], fill=(255, 255, 255, 18))
        p.poly([(252, 30), (282, 30), (244, 208), (218, 208)], fill=(255, 255, 255, 13))
    p.poly([(28, 228), (192, 254), (192, 276), (28, 250)], fill=C("#a37f4c"), outline=C("#7d5c2e"), width=2)
    p.poly([(192, 254), (356, 228), (356, 250), (192, 276)], fill=C("#8f6c3a"), outline=C("#7d5c2e"), width=2)
    for x in (52, 150, 248):
        p.rect([x, 252, x + 34, 272], fill=C("#6e4f24"))
    save_pen(rel, p, (0.5, 0.92), "prop", "warehouse pallet; anchor near ground contact")
pallet("props/pallet_empty.png", "empty")
pallet("props/pallet_boxes_wrap.png", "boxes")

def cardboard(rel, open_box):
    p = Pen(288, 256)
    p.paste(soft_blob(240, 60, C("#041a3d"), 100), (24, 192))
    if open_box:
        p.poly([(54, 84), (144, 52), (234, 84), (144, 116)], fill=C("#8a6a3c"))  # interior
        p.poly([(54, 84), (20, 58), (104, 34), (144, 52)], fill=C("#e5c99e"), outline=C("#a37f4c"), width=2)
        p.poly([(234, 84), (268, 58), (184, 34), (144, 52)], fill=C("#d9b98a"), outline=C("#a37f4c"), width=2)
        for (x, y, col) in [(104, 78, "#e30613"), (140, 70, "#fce300"), (172, 80, "#1d9e57")]:
            p.ellipse([x - 20, y - 18, x + 20, y + 18], fill=C(col))
            p.ellipse([x - 12, y - 13, x - 2, y - 4], fill=(255, 255, 255, 140))
    else:
        p.poly([(54, 84), (144, 52), (234, 84), (144, 116)], fill=C("#e5c99e"), outline=C("#a37f4c"), width=2)
        p.line([(99, 68), (189, 68)], C("#b98d54"), 8)
    p.poly([(54, 84), (144, 116), (144, 224), (54, 192)], fill=C("#d9b98a"), outline=C("#a37f4c"), width=2)
    p.poly([(144, 116), (234, 84), (234, 192), (144, 224)], fill=C("#c4a06e"), outline=C("#a37f4c"), width=2)
    p.rrect([72, 128, 128, 168], 3, fill=C("#ffffff"))
    p.text((100, 141), "FRISS", 15, C("#0b7a55"))
    for i in range(7): p.rect([80 + i * 6, 150, 82 + i * 6, 162], fill=C("#26313f"))
    p.line([(168, 150), (214, 134)], C("#8a6a3c"), 3); p.line([(168, 166), (206, 153)], C("#8a6a3c"), 3)
    save_pen(rel, p, (0.5, 0.9), "prop", "delivery/restock box; anchor near ground contact")
cardboard("props/box_closed.png", False)
cardboard("props/box_open_produce.png", True)

# blue produce crate variant
p = Pen(320, 240)
p.paste(soft_blob(280, 60, C("#041a3d"), 100), (20, 178))
for (x, y, col) in [(92, 66, "#e30613"), (150, 54, "#f28c28"), (208, 66, "#e8c400"), (122, 84, "#1d9e57"), (182, 84, "#e30613")]:
    p.ellipse([x - 30, y - 28, x + 30, y + 28], fill=C(col))
    p.ellipse([x - 18, y - 20, x - 4, y - 8], fill=(255, 255, 255, 130))
p.poly([(36, 92), (160, 124), (284, 92), (284, 176), (160, 208), (36, 176)],
       fill=C("#0b4ea2"), outline=C("#06265c"), width=3)
p.poly([(36, 92), (160, 124), (284, 92), (272, 78), (160, 108), (48, 78)], fill=C("#35b6e8"))
for i in range(6):
    x = 58 + i * 38
    p.rrect([x, 128 - abs(i - 2.5) * 4, x + 20, 168 - abs(i - 2.5) * 4], 6, fill=C("#06265c"))
p.rrect([114, 146, 206, 172], 4, fill=C("#ffffff")); p.text((160, 159), "ZÖLDSÉG", 13, C("#0b7a55"))
save_pen("props/crate_blue_produce.png", p, (0.5, 0.9), "prop", "produce crate variant")

# ---------------------------------------------------------- 3. products HD (2x cells)
ORDER = ['banana', 'tomato', 'croissant', 'bread', 'milk', 'yogurt',
         'chicken', 'ham', 'icecream', 'pizza', 'water', 'cola']
CW, CH = 192, 256

def barcode(p, x, y, w=44, h=20):
    p.rrect([x, y, x + w, y + h], 2, fill=C("#ffffff"))
    cx = x + 4
    while cx < x + w - 5:
        bw = random.choice([1.4, 2.2, 3.2])
        p.rect([cx, y + 3, cx + bw, y + h - 3], fill=C("#26313f")); cx += bw + 2.2

def badge(p, x, y, txt, bg):
    p.ellipse([x - 26, y - 26, x + 26, y + 26], fill=C(bg), outline=C("#ffffff"), width=3)
    p.text((x, y), txt, 15, C("#ffffff"))

def product_hd(pid):
    p = Pen(CW, CH)
    p.paste(soft_blob(150, 30, C("#041a3d"), 85), (21, 222))
    if pid == "banana":
        for dx, col in [(-34, "#e8c400"), (-12, "#fce300"), (12, "#f5d90a"), (34, "#e8c400")]:
            p.arc([34 + dx, 40, 158 + dx, 232], 295, 135, C(col), 25)
            p.arc([44 + dx, 52, 148 + dx, 220], 305, 125, C("#fff3a0"), 7)
            for _ in range(7):
                a = math.radians(random.uniform(300, 420))
                x, y = 96 + dx + 56 * math.cos(a), 136 + 92 * math.sin(a)
                p.ellipse([x - 3, y - 3, x + 3, y + 3], fill=(150, 110, 20, 130))
        p.rrect([82, 22, 110, 52], 7, fill=C("#6b4a1e")); p.line([(96, 24), (96, 50)], C("#4d340f"), 4)
        p.rrect([52, 122, 140, 158], 8, fill=C("#ffffff"), outline=C("#0b7a55"), width=2.5)
        p.text((96, 136), "BANÁN", 21, C("#0b7a55")); p.text((96, 150), "1 kg", 13, C("#5d6f87"), bold=False)
    elif pid == "tomato":
        for tx in (52, 96, 140):
            p.line([(96, 26), (tx, 78)], C("#1d7a3a"), 7)
        for (x, y, r) in [(56, 128, 42), (136, 128, 42), (96, 176, 46)]:
            p.ellipse([x - r, y - r, x + r, y + r], fill=C("#d90416"), outline=C("#a30310"), width=2)
            p.ellipse([x - r * .62, y - r * .72, x - r * .08, y - r * .22], fill=(255, 255, 255, 165))
            p.poly([(x - 18, y - r + 4), (x, y - r - 14), (x + 18, y - r + 4), (x, y - r + 14)], fill=C("#1d9e57"))
        badge(p, 152, 52, "FRISS", "#1d9e57")
        p.rrect([40, 214, 152, 240], 6, fill=C("#ffffff"), outline=C("#d90416"), width=2)
        p.text((96, 227), "PARADICSOM", 15, C("#b4232a"))
    elif pid == "croissant":
        p.rrect([18, 150, 174, 224], 10, fill=C("#f2e3c8"), outline=C("#c9a86a"), width=2.5)
        for i, (x, y, r) in enumerate([(44, 142, 34), (78, 116, 42), (114, 116, 42), (148, 142, 34)]):
            p.ellipse([x - r, y - r * .8, x + r, y + r * .8],
                      fill=C("#e8a13a") if i % 2 else C("#d98a24"), outline=C("#b96a14"), width=2)
            p.arc([x - r * .7, y - r * .62, x + r * .7, y + r * .55], 195, 345, C("#96601e"), 6)
            p.arc([x - r * .45, y - r * .45, x + r * .45, y + r * .3], 200, 340, C("#f7cd8a"), 5)
        p.ellipse([56, 66, 136, 104], fill=(255, 220, 160, 110))
        p.rrect([30, 178, 162, 214], 6, fill=C("#ffffff"))
        p.text((96, 190), "VAJAS CROISSANT", 16, C("#96601e"))
        p.text((96, 205), "helyben sütött", 12, C("#5d6f87"), bold=False)
    elif pid == "bread":
        p.rrect([70, 34, 122, 62], 6, fill=C("#f2e3c8"), outline=C("#c9a86a"), width=2)
        body = masked(vgrad(128, 150, C("#dda04e"), C("#b96a14")),
                      lambda d: d.rounded_rectangle([32 * S, 78 * S, 160 * S, 228 * S], 26 * S, fill=255))
        p.paste(body, (32, 78))
        p.rrect([32, 78, 160, 228], 26, outline=C("#96601e"), width=3)
        for i in range(3):
            p.line([(58 + i * 30, 96), (74 + i * 30, 120)], C("#96601e"), 7)
            p.line([(58 + i * 30, 96), (74 + i * 30, 120)], C("#f2e3c8"), 2.5)
        p.rrect([46, 148, 146, 198], 8, fill=C("#ffffff"))
        p.text((96, 164), "KOVÁSZOS", 16, C("#96601e"))
        p.text((96, 184), "KENYÉR · 500 g", 13, C("#5d6f87"), bold=False)
        barcode(p, 74, 204, 44, 18)
    elif pid == "milk":
        p.poly([(54, 66), (96, 30), (138, 66), (138, 226), (54, 226)], fill=C("#ffffff"), outline=C("#b9c9dc"), width=3)
        p.poly([(96, 30), (138, 66), (138, 226), (96, 226)], fill=C("#e3ecf6"))
        p.poly([(54, 66), (96, 30), (138, 66)], fill=C("#0050aa"))
        p.line([(96, 30), (96, 66)], C("#ffffff"), 3)
        for (x, y, r) in [(70, 92, 13), (122, 104, 10), (76, 204, 11)]:
            p.ellipse([x - r, y - r * .7, x + r, y + r * .7], fill=(11, 78, 162, 36))
        p.rrect([54, 116, 138, 186], 4, fill=C("#0050aa"))
        p.text((96, 138), "TEJ", 34, C("#ffffff")); p.text((96, 166), "friss · 1 l", 15, C("#bfe0ff"), bold=False)
        p.ellipse([80, 192, 112, 216], fill=C("#35b6e8")); p.text((96, 204), "2,8%", 13, C("#ffffff"))
    elif pid == "yogurt":
        p.poly([(50, 78), (142, 78), (132, 224), (60, 224)], fill=C("#ffffff"), outline=C("#b9c9dc"), width=3)
        p.poly([(96, 78), (142, 78), (132, 224), (96, 224)], fill=C("#eef5fb"))
        p.ellipse([44, 52, 148, 90], fill=C("#35b6e8"), outline=C("#1d8fc4"), width=2.5)
        p.ellipse([56, 58, 136, 84], fill=C("#bfe0ff"))
        p.text((96, 71), "FRISS", 14, C("#0050aa"))
        p.rrect([58, 116, 134, 182], 7, fill=C("#e8f4fc"))
        p.text((96, 134), "GÖRÖG", 19, C("#0050aa")); p.text((96, 156), "JOGHURT", 19, C("#0050aa"))
        p.text((96, 174), "400 g", 13, C("#5d6f87"), bold=False)
        p.ellipse([80, 188, 112, 214], fill=C("#f6c6d9"))
        p.ellipse([88, 192, 104, 206], fill=C("#e30613"))
    elif pid == "chicken":
        p.rrect([26, 104, 166, 222], 16, fill=C("#26313f"))
        p.rrect([34, 112, 158, 214], 12, fill=C("#f6d9cf"))
        for (x, y) in [(68, 150), (122, 150), (96, 188)]:
            p.ellipse([x - 32, y - 22, x + 32, y + 22], fill=C("#f0b8a4"), outline=C("#d99a82"), width=2)
            p.ellipse([x - 18, y - 16, x + 8, y - 2], fill=(255, 255, 255, 140))
            p.arc([x - 24, y - 12, x + 24, y + 16], 20, 160, C("#d99a82"), 3)
        p.poly([(40, 112), (86, 112), (52, 214), (34, 214)], fill=(255, 255, 255, 52))  # film sheen
        p.rrect([44, 62, 148, 100], 7, fill=C("#ffffff"), outline=C("#b4232a"), width=2.5)
        p.text((96, 77), "CSIRKEMELL", 15, C("#b4232a")); p.text((96, 92), "600 g", 12, C("#5d6f87"), bold=False)
    elif pid == "ham":
        p.rrect([32, 66, 160, 226], 14, fill=C("#ffffff"), outline=C("#b9c9dc"), width=3)
        for i in range(3):
            y = 118 + i * 32
            p.rrect([46, y, 146, y + 27], 13, fill=C("#d96a78") if i % 2 else C("#c44a5a"),
                    outline=C("#a83a48"), width=2)
            p.ellipse([62, y + 5, 92, y + 17], fill=(255, 220, 225, 170))
            p.ellipse([108, y + 8, 132, y + 21], fill=(255, 255, 255, 110))
        p.poly([(44, 66), (84, 66), (58, 226), (36, 226)], fill=(255, 255, 255, 46))
        p.rrect([32, 66, 160, 104], 12, fill=C("#b03a48"))
        p.text((96, 80), "SONKA", 23, C("#ffffff")); p.text((96, 97), "szeletelt · 200 g", 12, C("#ffd9d9"), bold=False)
    elif pid == "icecream":
        p.poly([(50, 92), (142, 92), (132, 226), (60, 226)], fill=C("#f6c6d9"), outline=C("#d99ab4"), width=3)
        p.poly([(96, 92), (142, 92), (132, 226), (96, 226)], fill=C("#efb3cb"))
        p.ellipse([42, 60, 150, 102], fill=C("#ffffff"), outline=C("#d99ab4"), width=2.5)
        p.ellipse([54, 66, 138, 96], fill=C("#fdeef4"))
        p.text((96, 81), "VANÍLIA", 15, C("#c44a7a"))
        p.rrect([58, 126, 134, 190], 8, fill=C("#ffffff"))
        p.text((96, 146), "FAGYI", 25, C("#c44a7a")); p.text((96, 170), "vanília · 1 l", 13, C("#5d6f87"), bold=False)
        for (x, y) in [(72, 204), (96, 210), (120, 204)]:
            p.ellipse([x - 9, y - 9, x + 9, y + 9], fill=C("#ffffff"))
    elif pid == "pizza":
        body = masked(vgrad(146, 150, C("#f0b45a"), C("#d98a24")),
                      lambda d: d.rounded_rectangle([23 * S, 58 * S, 169 * S, 208 * S], 12 * S, fill=255))
        p.paste(body, (23, 58)); p.rrect([23, 58, 169, 208], 12, outline=C("#b96a14"), width=3)
        p.ellipse([46, 76, 146, 176], fill=C("#f2c063"), outline=C("#c47b2b"), width=3)
        p.ellipse([54, 84, 138, 168], fill=C("#f7d98a"))
        for (x, y) in [(76, 104), (112, 96), (96, 132), (124, 138), (68, 142)]:
            p.ellipse([x - 13, y - 13, x + 13, y + 13], fill=C("#b4232a"), outline=C("#8a1a20"), width=2)
            p.ellipse([x - 7, y - 8, x + 1, y - 2], fill=(255, 255, 255, 120))
        for (x, y) in [(90, 114), (118, 120), (84, 152), (108, 156)]:
            p.rrect([x - 9, y - 4, x + 9, y + 4], 3, fill=C("#1d9e57"))
        p.rrect([46, 182, 146, 214], 7, fill=C("#b4232a"))
        p.text((96, 194), "PIZZA", 22, C("#ffffff")); p.text((96, 208), "350 g", 11, C("#ffd9d9"), bold=False)
        badge(p, 156, 52, "ÚJ", "#e30613")
    elif pid == "water":
        p.rrect([80, 22, 112, 46], 6, fill=C("#0050aa"))
        for i in range(4): p.line([(86 + i * 7, 25), (86 + i * 7, 43)], C("#35b6e8"), 3)
        p.poly([(80, 46), (112, 46), (128, 84), (128, 226), (64, 226), (64, 84)],
               fill=(160, 215, 250, 238), outline=C("#7fb8e8"), width=3)
        for i in range(5):
            p.line([(67, 100 + i * 26), (125, 100 + i * 26)], (255, 255, 255, 150), 5)
        p.poly([(77, 84), (85, 84), (85, 222), (77, 222)], fill=(255, 255, 255, 55))
        p.rrect([64, 130, 128, 184], 4, fill=C("#0050aa"))
        p.text((96, 149), "VÍZ", 27, C("#ffffff")); p.text((96, 171), "1,5 l", 15, C("#bfe0ff"), bold=False)
    elif pid == "cola":
        p.rrect([82, 20, 110, 44], 6, fill=C("#e30613"))
        for i in range(4): p.line([(88 + i * 6, 23), (88 + i * 6, 41)], C("#ff8a8a"), 3)
        p.poly([(82, 44), (110, 44), (126, 82), (126, 226), (66, 226), (66, 82)],
               fill=C("#3a1c14"), outline=C("#241009"), width=3)
        for (x, y, r) in [(84, 96, 5), (108, 110, 4), (90, 200, 5), (112, 206, 4), (80, 150, 3)]:
            p.ellipse([x - r, y - r, x + r, y + r], fill=(255, 255, 255, 90))
        p.poly([(77, 82), (85, 82), (85, 222), (77, 222)], fill=(255, 255, 255, 42))
        p.rrect([66, 118, 126, 184], 4, fill=C("#e30613"))
        p.text((96, 141), "COLA", 21, C("#ffffff")); p.text((96, 166), "1,75 l", 15, C("#ffd9d9"), bold=False)
    return p.finish()

atlas = Image.new("RGBA", (CW * len(ORDER), CH), (0, 0, 0, 0))
for i, pid in enumerate(ORDER):
    cell = product_hd(pid)
    atlas.paste(cell, (i * CW, 0))
    register(f"products/{pid}.png", cell, (0.5, 1.0), "product-hd",
             f"single pack, cell {i} of products_hd atlas")
old = Image.open(os.path.join(SRC, "products.png"))
register("products_hd.png", atlas, (0.5, 1.0), "product-hd-atlas",
         f"12 cells {CW}x{CH}, order {','.join(ORDER)}; renderer: frame 192x256",
         "products.png", metrics(old))

# ---------------------------------------------------------- contact sheet + manifest
tiles = [e for e in manifest if e["category"] not in ("meshy-enhanced", "atlas-enhanced", "product-hd-atlas")]
cols, tw, th = 6, 220, 200
rows = math.ceil(len(tiles) / cols)
sheet = Image.new("RGBA", (cols * tw, rows * th), (238, 242, 247, 255))
d = ImageDraw.Draw(sheet)
for i, e in enumerate(tiles):
    im = Image.open(os.path.join(HERE, e["file"]))
    im.thumbnail((tw - 16, th - 34), Image.LANCZOS)
    x, y = (i % cols) * tw, (i // cols) * th
    sheet.alpha_composite(im, (x + (tw - im.width) // 2, y + 6))
    d.text((x + tw / 2, y + th - 14), e["file"], font=ImageFont.truetype(FR, 13),
           fill=(6, 38, 92), anchor="mm")
sheet.convert("RGB").save(os.path.join(HERE, "contact_sheet.jpg"), quality=88)

with open(os.path.join(HERE, "manifest.json"), "w") as f:
    json.dump({"version": "1.3.0", "anchor_note": "anchor x/y are fractions of "
               "width/height; draw at (cx - anchor.x*w, groundY - anchor.y*h)",
               "sprites": manifest}, f, indent=1, ensure_ascii=False)
with open(os.path.join(HERE, "metrics.json"), "w") as f:
    json.dump(report, f, indent=1)
print(f"{len(manifest)} files registered; contact sheet {sheet.size}")
for rel, r in report.items():
    print(f"{rel:42s} lapVar {r['before']['laplacian_var']:8.0f} -> {r['after']['laplacian_var']:8.0f}"
          f"  fringe {r['before']['fringe_pct']:5.2f}% -> {r['after']['fringe_pct']:5.2f}%"
          f"  {r['bytes_before']//1024}KB -> {r['bytes_after']//1024}KB")
