# Sprite asset pass v1.3 (`assets/sprites/v13/`)

Sharper, richer sprites built **only from existing assets** — zero Meshy
credits spent, no Lidl logo, no real brand packaging (generic Hungarian
labels only). `app.js` / `styles.css` were not touched; this folder is a
drop-in asset pack for the renderer lane to wire up.
Regenerate everything with `python3 generate_v13.py` (Pillow + NumPy,
3× supersampling for all procedural art). Visual index: `contact_sheet.jpg`.
Machine-readable index with per-file size/anchor/usage: `manifest.json`;
before/after measurements: `metrics.json`.

## Anchor convention (all files)

`anchor.x/y` in `manifest.json` are fractions of width/height. Draw with:

```js
ctx.drawImage(img, cx - anchor.x * w, groundY - anchor.y * h, w, h);
```

Ground-contact sprites use `y ≈ 0.9–1.0`, centred FX `0.5/0.5`,
hanging items (garland, price tags) `y = 0`.

## 1. Enhanced drop-in atlases (identical layout, same filenames)

| File | Size | Cells | Anchor |
|---|---|---|---|
| `characters.png` | 2280×1920 | 120×160, 19 cols × 12 rows (unchanged) | 0.5 / 1.0 |
| `products.png` | 1152×128 | 96×128 × 12 (unchanged order) | 0.5 / 1.0 |
| `props.png` | 1408×160 | 176×160 × 8 (unchanged order) | 0.5 / 1.0 |
| `meshy/*.webp` (37) | unchanged per file | walk atlases 1920×1280 = 8×4 frames of 240×320; chars 360×480; props as before | chars 0.5/0.985, props 0.5/1.0 |

Processing: alpha de-fringe curve (kills the near-zero halo, steepens the
edge), unsharp mask (r=1.6, 92%), contrast +7%, colour +6%, RGB zeroed in
fully transparent pixels. Integration is a path swap only:
`assets/sprites/` → `assets/sprites/v13/` (and `.../v13/meshy/`).

### Before/after (Laplacian variance = sharpness, higher is crisper;
fringe = % of visible pixels with semi-transparent alpha 10–240)

| Group | Sharpness | Fringe | Bytes |
|---|---|---|---|
| `characters.png` | 3286 → **6967** (2.1×) | 18.0% → **14.5%** | 746 → 810 KB |
| `products.png` | 4563 → **8695** (1.9×) | 27.0% → **21.2%** | 70 → 64 KB |
| `props.png` | 1606 → **3146** (2.0×) | 26.3% → **22.6%** | 79 → 82 KB |
| Meshy chars/props (37) | mean **4.0×** (e.g. young-woman walk 2202 → ~9800) | unchanged* | 1358 → 1685 KB (+24%) |

\* Meshy alpha is already quantised to ~5 levels with zero halo pixels
(α<12 count = 0), so there is no fringe to remove; the de-fringe curve is
a no-op there and only the sharpening applies. The remaining semi-alpha
in the procedural atlases is mostly the baked contact shadows and
anti-aliased curves, not edge halo. Trade-off: +24% bytes on Meshy WebP
(q90) for the crisper edges; drop to q85 if bundle size matters more.

## 2. HD product packs (`products_hd.png` + `products/<id>.png`)

Redrawn at **2× cell size: 192×256**, atlas 2304×256, same order as
`PRODUCT_ORDER` (banana, tomato, croissant, bread, milk, yogurt, chicken,
ham, icecream, pizza, water, cola). Richer detail per pack: gradients,
film sheen on the chicken tray, foil lids, barcodes, weight/flavour
sub-labels, FRISS/ÚJ badges — Hungarian text, no brands
(„VAJAS CROISSANT · helyben sütött”, „KOVÁSZOS KENYÉR · 500 g”,
„GÖRÖG JOGHURT 400 g”, „CSIRKEMELL 600 g”, „SONKA szeletelt · 200 g”,
„VANÍLIA FAGYI 1 l”, „ÁSVÁNYVÍZ” as „VÍZ 1,5 l”, „COLA 1,75 l” …).
Individual cells are also exported as `products/<id>.png` (192×256,
anchor 0.5/1.0) for HUD/dashboard use.
Renderer change: `sprite(SPRITES.products, 192, 256, idx, 0, …)` instead
of `96, 128` — draw width stays the same, so packs render at 2× texel
density. (Per-pixel Laplacian variance is lower than the old atlas
because edges are spread over 4× the pixels; legibility at shelf size
is what improves.) Atlas is 231 KB vs 70 KB for the old one.

## 3. New procedural FX / decor / props (transparent PNG, 3× supersampled)

| File | Size | Anchor | Suggested use |
|---|---|---|---|
| `fx/shadow_blob.png` | 256×128 | 0.5/0.5 | contact shadow under agents/props (w ≈ 0.9× agent height) |
| `fx/sparkle.png`, `fx/sparkle_gold.png` | 128×128 | 0.5/0.5 | pick/promo sparkle, pulse scale+alpha |
| `fx/steam_puff.png` | 256×192 | 0.5/0.85 | bakery steam, rise+fade; `globalCompositeOperation='screen'` |
| `fx/cold_mist.png` | 256×192 | 0.5/0.85 | fridge/freezer vapour spilling down |
| `fx/dust_mote.png` | 256×192 | 0.5/0.85 | ambient dust in light shafts, slow drift |
| `fx/starburst_akcio.png` | 256×256 | 0.5/0.5 | „AKCIÓ −30%” burst, slow rotation |
| `fx/coupon_icon.png` | 256×160 | 0.5/0.5 | loyalty coupon „−500 Ft hűségkupon” HUD/pickup |
| `fx/phone_marker.png` | 160×192 | 0.5/1.0 | pin above phone-checking customer (anchor = pin tip) |
| `fx/alert_bubble.png` | 128×160 | 0.5/1.0 | low-stock / incident „!” marker |
| `decor/garland.png` | 512×160 | 0.5/0 | seasonal bunting, tile horizontally |
| `decor/snowflake.png` | 192×192 | 0.5/0.5 | winter decor / falling snow, rotate |
| `decor/spring_flower.png` | 192×224 | 0.5/1.0 | spring decor, anchor at stem base |
| `props/price_tag_yellow.png` | 256×160 | 0.5/0 | shelf-edge tag template „ÁR 899 Ft/db” |
| `props/price_tag_red.png` | 256×160 | 0.5/0 | promo tag „AKCIÓS ÁR 899 Ft/db” |
| `props/pallet_empty.png` | 384×300 | 0.5/0.92 | warehouse pallet |
| `props/pallet_boxes_wrap.png` | 384×300 | 0.5/0.92 | shrink-wrapped box pallet |
| `props/box_closed.png` | 288×256 | 0.5/0.9 | delivery box „FRISS” |
| `props/box_open_produce.png` | 288×256 | 0.5/0.9 | open produce box |
| `props/crate_blue_produce.png` | 320×240 | 0.5/0.9 | blue crate „ZÖLDSÉG” |

Price tags are templates with a sample price baked in; for dynamic
prices either overdraw the number area in canvas or keep the existing
canvas `priceTag()` and use these as static shelf dressing.

## Verification

All 73 manifest entries re-opened with Pillow (`verify()` + size/byte
match against `manifest.json`): **73/73 OK**, 3.64 MB total.
Contact sheet visually inspected (labels fit, no clipping after fixes).
Originals in `assets/sprites/` and `assets/sprites/meshy/` untouched.
