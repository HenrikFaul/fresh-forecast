# Fresh Forecast — Meshy asset-előkészítés (ASSET_UPGRADE)

> Cél: a jelenlegi részletes 2D sprite-atlasz (12 karakter: 8 vásárló + 4 dolgozó, termékek, berendezés) kiegészítése/kiváltása Meshy-vel generált 3D modellekből renderelt izometrikus sprite-okkal — kreditkímélően, bizonyított pipeline-nal, a meglévő canvas játékba illeszkedve.

> **API-kulcs:** ebben a dokumentumban nincs és nem is kérünk. László később, biztonságos felületen adja meg. Kulcsot soha ne írjunk fájlba, repóba, promptba vagy logba; környezeti változóból / secure vaultból olvassuk.

Géppel olvasható párja: [`meshy-prompts.json`](meshy-prompts.json) — ugyanaz a tartalom strukturált formában, generáló/renderelő script közvetlenül fogyaszthatja.

## 1. Mit érdemes Meshy-vel generálni — és mit nem

**Érdemes** (nagy, jól látható, animált vagy térbeli formák): riggelt/animált karakterek (8 vásárló + 4 dolgozó), bevásárlókocsi, targonca, szállító teherautó, hűtőpult, kassza, pékségi állvány, zöldséges láda. Ezek adják a jelenet térbeliségét, és sprite-ként renderelve a canvas teljesítménye nem változik.

**Nem érdemes:**

- **kis termékek (banán, tej, croissant stb.)** — Meglévő SVG ikonok jobbak kis méretben; 3D-ben olvashatatlanok és drágák.
- **ártábla, polccímke, kijelzőfelirat** — Szöveget a játék rajzol 2D-ben; AI-szöveg hibás lenne.
- **padló, fal, polcsor alapteste, akciósziget** — Canvas box() rajzolással skálázható és állapotfüggő (készletfogyás); sprite-tal merev lenne.
- **növény, láda-rakat, kartondoboz** — Egyszerű 2D/canvas forma elég; a produce_crate újrahasználható.

Stílusirány minden promptban azonos: játékos, stilizált félig realisztikus, nagy olvasható sziluett, retail kék / mély navy kis sárga akcentussal (`#0050AA`, `#003B7A`, `#FCE300`), generikus, márkajelzés nélküli. **Nincs Lidl-logó, márkanév, védett csomagolás és nincs olvasható szöveg a modellen** — feliratot, árat és kijelzőtartalmat a játék rajzol 2D-ben, így nem kerül hibás AI-szöveg a képre.

## 2. Kreditkímélő prioritási sorrend

| # | Asset | Szint | Stratégia |
|---|---|---|---|
| 1 | `customer_01` — Vásárló 01 – fiatal nő, piros kabát | P0-pilot | generate-first |
| 2 | `staff_cashier` — Dolgozó 01 – pénztáros | P1-core | generate |
| 3 | `shopping_cart` — Bevásárlókocsi | P1-core | generate |
| 4 | `checkout_counter` — Kassza / pénztárpult | P1-core | generate |
| 5 | `customer_02` — Vásárló 02 – középkorú férfi, zöld pulóver | P1-core | generate |
| 6 | `staff_restocker` — Dolgozó 02 – árufeltöltő | P1-core | generate |
| 7 | `produce_crate` — Zöldséges láda | P1-core | generate |
| 8 | `bakery_stand` — Pékségi állvány | P1-core | generate |
| 9 | `refrigerated_counter` — Hűtőpult | P1-core | generate |
| 10 | `delivery_truck` — Szállító teherautó | P2-variety | generate |
| 11 | `forklift` — Targonca | P2-variety | generate |
| 12 | `customer_03` — Vásárló 03 – idős nő, lila kardigán | P2-variety | generate-or-retexture |
| 13 | `staff_bakery` — Dolgozó 03 – pékségi eladó | P2-variety | generate-or-retexture |
| 14 | `customer_04` — Vásárló 04 – fiatal férfi, kapucnis pulóver | P2-variety | generate-or-retexture |
| 15 | `staff_manager` — Dolgozó 04 – üzletvezető | P2-variety | generate-or-retexture |
| 16 | `customer_05` — Vásárló 05 – nő, üzleti öltözet | P2-variety | generate-or-retexture |
| 17 | `customer_06` — Vásárló 06 – férfi, kockás ing | P3-variety | retexture-preferred |
| 18 | `customer_07` — Vásárló 07 – fiatal nő, sportos | P3-variety | retexture-preferred |
| 19 | `customer_08` — Vásárló 08 – férfi, nyári öltözet | P3-variety | retexture-preferred |

- **P0-pilot** (`customer_01`, `shopping_cart`): Teljes pipeline bizonyítása (generálás → rig → animáció → GLB → sprite → canvas) minimális kredittel, mielőtt a többit elindítanánk.
- **P1-core** (`staff_cashier`, `checkout_counter`, `customer_02`, `staff_restocker`, `produce_crate`, `bakery_stand`, `refrigerated_counter`): A fő játékhurok vizuális magja: vásárló, dolgozó, kocsi, kassza, három kiemelt osztály-berendezés.
- **P2-variety** (`delivery_truck`, `forklift`, `customer_03`, `staff_bakery`, `customer_04`, `staff_manager`, `customer_05`): Raktári jelenet és karakterváltozatosság.
- **P3-variety** (`customer_06`, `customer_07`, `customer_08`): További vásárlók, elsősorban átfestéssel/újratextúrázással, nem új generálással.

Kreditkímélő szabályok:

- Preview először minden assetre, refine csak a kiválasztott változatra.
- Egy rig + egy animációs könyvtár minden karakterre (retarget), nem karakterenként új animáció.
- customer_06–08 és a staff-variánsok átfestéssel készülnek, ha a pilot minősége ezt megengedi.
- Prop-variánsok (üres/teli láda, kassza nyitva/zárva) textúra- vagy 2D overlay-váltással, nem új generálással.
- Pick/pay csak 2 irányban renderelendő (renderidő és atlaszméret, nem kredit, de ugyanaz a fegyelem).

## 3. Közös technikai specifikáció

- **Célformátum:** GLB (bináris glTF 2.0), +Y felfelé, +Z nézési irány, méter egység, talppont/lábnyom-közép az origóban, talaj `y=0`.
- **Anyag:** PBR metallic-roughness; baseColor textúra kötelező, normal/roughness opcionális. Beégetett árnyék és talaj nincs.
- **Polycount:** karakter 8–15k, prop 3–16k, teherautó 12–25k háromszög (remesh/decimate után; a nyers generálás lehet sűrűbb).
- **Textúra:** karakter/prop 1024×1024, teherautó 2048×1024–2048. Sprite méretben ennél több nem látszik.
- **Rig:** minden karakter humanoid auto-rig, T-pose forrásból, üres kézzel, testre simuló ruhával. Egy közös animációs könyvtár, retarget minden karakterre.
- **Animációk:** `idle` (4 frame, loop), `walk` (8 frame, loop), `pick` (6 frame), `pay` (6 frame; vásárlónál fizetés, pénztárosnál szkennelés).

## 4. Izometrikus sprite-renderelési terv

A render a meglévő canvas vetítéséhez igazodik (`app.js` `iso()`): `screenX = ox + (x−y)·tw/2`, `screenY = oy + (x+y)·tw/4 − z·tw/2`, 10×7-es rács.

- **Vetítés:** ortografikus, 2:1 dimetrikus; kamera-eleváció **26,565°** (= atan 0,5).
- **4 irány:** SE (+x rácsirány, 45° azimut), SW (+y, 135°), NW (−x, 225°), NE (−y, 315°). Az előjel-konvenciót a pilot karakteren egyszer kalibráljuk a canvas mozgásirányához, utána minden asset ugyanazt használja.
- **Frame-ek:** karakterenként irányonként idle 4 + walk 8 mind a 4 irányban; pick 6 + pay 6 elsődlegesen a 2 kamera felé néző irányban (SE, SW) — hátulnézetben a mozdulat alig látszik, ez atlaszméretet és renderidőt spórol. Prop: 1 statikus frame irányonként.
- **Cellaméret:** karakter 192×256 px, prop 320×288 px, teherautó 384×320 px; 2× supersampling, Lanczos kicsinyítés.
- **Háttér:** átlátszó (RGBA master PNG), nincs talaj és nincs beégetett árnyék — árnyékot a játék rajzol ellipszisként, ahogy most is.
- **Világítás:** fix hárompontos stúdióvilág, minden asseten és irányban azonos; irányváltáskor a fény a kamerához képest marad.
- **Anchor:** talppont fix helyen a cellában; koordinátája az atlasz JSON-metadatába kerül, a canvas erre illeszti a sprite-ot.
- **Atlasz:** WebP (PNG fallback), max 2048×2048/sheet, 2 px padding, JSON metadat (frame rect, anchor, irány, animáció, frame-index). Cél: teljes készlet < 8 MB WebP. Tükrözéssel irányt spórolni csak szimmetrikus propnál szabad; karakternél és kocsinál nem, mert az aszimmetria (haj, táska, kocsi fogantyúja) elárulná.

## 5. Assetek: promptok és specifikáció

Közös negative prompt minden assethez (az egyes assetek ezt egészítik ki):

> logo, brand name, readable text, letters, watermark, trademark packaging, photorealistic skin pores, horror, deformed anatomy, extra limbs, extra fingers, fused fingers, blurry texture, low-poly faceting, background scenery, floor, shadow catcher, multiple objects, cropped object, duplicate object

### 1. `customer_01` — Vásárló 01 – fiatal nő, piros kabát (P0-pilot)

- **Stratégia:** generate-first · **Formátum:** GLB · **Méret:** 0.55×0.35×1.75 m (szé×mé×ma) · **Polycount:** 8–15k háromszög · **Textúra:** 1024 px
- **Rig/animáció:** humanoid auto-rig required (T-pose source); animációk: idle, walk, pick, pay
- **Sprite:** 4 irány, cella 192×256 px, frame/irány: idle 4, walk 8, pick 6, pay 6
- **Megjegyzés:** Alap testmodell: ezen validáljuk a riget, az animációt és a sprite-renderelést, mielőtt bármi másra kreditet költenénk.

**Meshy prompt (EN):**

> Full-body stylized 3D game character, a cheerful woman in her early 30s with a dark brown ponytail, red winter jacket, white top, blue jeans and white sneakers, small crossbody bag worn close to the torso, natural human proportions with slightly enlarged head and hands for readability at small sprite size, standing in a clean T-pose, arms straight out to the sides, legs straight, feet slightly apart, neutral friendly expression, empty hands, no held props, stylized semi-realistic game asset, chunky readable silhouette, clean smooth PBR surfaces, bright supermarket lighting baked into the albedo only lightly, saturated but harmonious colours, retail blue and deep navy with a small signal-yellow accent, generic unbranded design, no text, no logo, single isolated object, full object in frame, neutral studio presentation

**Negative prompt (EN):**

> logo, brand name, readable text, letters, watermark, trademark packaging, photorealistic skin pores, horror, deformed anatomy, extra limbs, extra fingers, fused fingers, blurry texture, low-poly faceting, background scenery, floor, shadow catcher, multiple objects, cropped object, duplicate object, sitting, crouching, action pose, crossed arms, arms down touching torso, holding shopping bag, holding phone, skirt covering legs, long coat covering legs, high heels

### 2. `staff_cashier` — Dolgozó 01 – pénztáros (P1-core)

- **Stratégia:** generate · **Formátum:** GLB · **Méret:** 0.55×0.35×1.75 m (szé×mé×ma) · **Polycount:** 8–15k háromszög · **Textúra:** 1024 px
- **Rig/animáció:** humanoid auto-rig required (T-pose source); animációk: idle, walk, pick, pay
- **Sprite:** 4 irány, cella 192×256 px, frame/irány: idle 4, walk 8, pick 6, pay 6
- **Megjegyzés:** A pay/scan animáció gazdája; a kasszával együtt mozog a képernyőn, ezért korai prioritás.

**Meshy prompt (EN):**

> Full-body stylized 3D game character, a supermarket cashier woman in her 30s with brown hair in a neat bun, generic navy-blue polo shirt with a small yellow chest stripe and no logo, dark trousers and black flat shoes, blank name badge with no text, natural human proportions with slightly enlarged head and hands for readability at small sprite size, standing in a clean T-pose, arms straight out to the sides, legs straight, feet slightly apart, neutral friendly expression, empty hands, no held props, stylized semi-realistic game asset, chunky readable silhouette, clean smooth PBR surfaces, bright supermarket lighting baked into the albedo only lightly, saturated but harmonious colours, retail blue and deep navy with a small signal-yellow accent, generic unbranded design, no text, no logo, single isolated object, full object in frame, neutral studio presentation

**Negative prompt (EN):**

> logo, brand name, readable text, letters, watermark, trademark packaging, photorealistic skin pores, horror, deformed anatomy, extra limbs, extra fingers, fused fingers, blurry texture, low-poly faceting, background scenery, floor, shadow catcher, multiple objects, cropped object, duplicate object, sitting, crouching, action pose, crossed arms, arms down touching torso, holding shopping bag, holding phone, skirt covering legs, long coat covering legs, high heels

### 3. `shopping_cart` — Bevásárlókocsi (P1-core)

- **Stratégia:** generate · **Formátum:** GLB · **Méret:** 1.05×0.6×1.05 m (szé×mé×ma) · **Polycount:** 4–9k háromszög · **Textúra:** 1024 px
- **Rig/animáció:** none (static); optional separate wheel/fork nodes; statikus
- **Sprite:** 4 irány, cella 320×288 px, frame/irány: static 1
- **Megjegyzés:** Üres kosárral generálandó; a termékek külön 2D overlay-ként kerülnek bele játék közben. Vékony drótszálak miatt a polycount alsó határa nem csökkenthető agresszíven, különben sprite méretben eltűnik a rács.

**Meshy prompt (EN):**

> Stylized 3D game prop, a European supermarket shopping cart with a shiny galvanised wire basket, blue plastic handle grip and corner bumpers, a small fold-down child seat flap, four swivel caster wheels, empty basket, clean product-design look, stylized semi-realistic game asset, chunky readable silhouette, clean smooth PBR surfaces, bright supermarket lighting baked into the albedo only lightly, saturated but harmonious colours, retail blue and deep navy with a small signal-yellow accent, generic unbranded design, no text, no logo, single isolated object, full object in frame, neutral studio presentation

**Negative prompt (EN):**

> logo, brand name, readable text, letters, watermark, trademark packaging, photorealistic skin pores, horror, deformed anatomy, extra limbs, extra fingers, fused fingers, blurry texture, low-poly faceting, background scenery, floor, shadow catcher, multiple objects, cropped object, duplicate object, people, hands, clutter, scattered items, open doors, transparent glass artefacts, thin fragile wires

### 4. `checkout_counter` — Kassza / pénztárpult (P1-core)

- **Stratégia:** generate · **Formátum:** GLB · **Méret:** 2.2×0.95×0.95 m (szé×mé×ma) · **Polycount:** 6–12k háromszög · **Textúra:** 1024 px
- **Rig/animáció:** none (static); optional separate wheel/fork nodes; statikus
- **Sprite:** 4 irány, cella 320×288 px, frame/irány: static 1
- **Megjegyzés:** A kijelző üresen világítson: a számokat/árakat a játék rajzolja rá 2D-ben, így nem lesz olvashatatlan AI-szöveg a modellen.

**Meshy prompt (EN):**

> Stylized 3D game prop, a modern European supermarket checkout counter with a dark conveyor belt, stainless-steel packing area, a small card payment terminal on a stand, a blank glowing checkout display screen with no text, retail-blue side panels with a thin yellow stripe, no logo, stylized semi-realistic game asset, chunky readable silhouette, clean smooth PBR surfaces, bright supermarket lighting baked into the albedo only lightly, saturated but harmonious colours, retail blue and deep navy with a small signal-yellow accent, generic unbranded design, no text, no logo, single isolated object, full object in frame, neutral studio presentation

**Negative prompt (EN):**

> logo, brand name, readable text, letters, watermark, trademark packaging, photorealistic skin pores, horror, deformed anatomy, extra limbs, extra fingers, fused fingers, blurry texture, low-poly faceting, background scenery, floor, shadow catcher, multiple objects, cropped object, duplicate object, people, hands, clutter, scattered items, open doors, transparent glass artefacts, thin fragile wires

### 5. `customer_02` — Vásárló 02 – középkorú férfi, zöld pulóver (P1-core)

- **Stratégia:** generate · **Formátum:** GLB · **Méret:** 0.55×0.35×1.75 m (szé×mé×ma) · **Polycount:** 8–15k háromszög · **Textúra:** 1024 px
- **Rig/animáció:** humanoid auto-rig required (T-pose source); animációk: idle, walk, pick, pay
- **Sprite:** 4 irány, cella 192×256 px, frame/irány: idle 4, walk 8, pick 6, pay 6
- **Megjegyzés:** Második testalkat/korosztály; a bevásárlókocsis jelenetek fő szereplője.

**Meshy prompt (EN):**

> Full-body stylized 3D game character, a friendly man in his mid 40s with short greying hair and glasses, green knit sweater, beige chinos and brown shoes, natural human proportions with slightly enlarged head and hands for readability at small sprite size, standing in a clean T-pose, arms straight out to the sides, legs straight, feet slightly apart, neutral friendly expression, empty hands, no held props, stylized semi-realistic game asset, chunky readable silhouette, clean smooth PBR surfaces, bright supermarket lighting baked into the albedo only lightly, saturated but harmonious colours, retail blue and deep navy with a small signal-yellow accent, generic unbranded design, no text, no logo, single isolated object, full object in frame, neutral studio presentation

**Negative prompt (EN):**

> logo, brand name, readable text, letters, watermark, trademark packaging, photorealistic skin pores, horror, deformed anatomy, extra limbs, extra fingers, fused fingers, blurry texture, low-poly faceting, background scenery, floor, shadow catcher, multiple objects, cropped object, duplicate object, sitting, crouching, action pose, crossed arms, arms down touching torso, holding shopping bag, holding phone, skirt covering legs, long coat covering legs, high heels

### 6. `staff_restocker` — Dolgozó 02 – árufeltöltő (P1-core)

- **Stratégia:** generate · **Formátum:** GLB · **Méret:** 0.55×0.35×1.75 m (szé×mé×ma) · **Polycount:** 8–15k háromszög · **Textúra:** 1024 px
- **Rig/animáció:** humanoid auto-rig required (T-pose source); animációk: idle, walk, pick, pay
- **Sprite:** 4 irány, cella 192×256 px, frame/irány: idle 4, walk 8, pick 6, pay 6
- **Megjegyzés:** A pick/carry animáció gazdája; ládával a kezében külön prop-csatolás kell (lásd integráció).

**Meshy prompt (EN):**

> Full-body stylized 3D game character, a supermarket shelf restocker man in his 20s with short black hair, generic retail-blue polo shirt with a small yellow chest stripe and no logo, grey work trousers, safety shoes and a blank name badge with no text, natural human proportions with slightly enlarged head and hands for readability at small sprite size, standing in a clean T-pose, arms straight out to the sides, legs straight, feet slightly apart, neutral friendly expression, empty hands, no held props, stylized semi-realistic game asset, chunky readable silhouette, clean smooth PBR surfaces, bright supermarket lighting baked into the albedo only lightly, saturated but harmonious colours, retail blue and deep navy with a small signal-yellow accent, generic unbranded design, no text, no logo, single isolated object, full object in frame, neutral studio presentation

**Negative prompt (EN):**

> logo, brand name, readable text, letters, watermark, trademark packaging, photorealistic skin pores, horror, deformed anatomy, extra limbs, extra fingers, fused fingers, blurry texture, low-poly faceting, background scenery, floor, shadow catcher, multiple objects, cropped object, duplicate object, sitting, crouching, action pose, crossed arms, arms down touching torso, holding shopping bag, holding phone, skirt covering legs, long coat covering legs, high heels

### 7. `produce_crate` — Zöldséges láda (P1-core)

- **Stratégia:** generate · **Formátum:** GLB · **Méret:** 0.6×0.4×0.32 m (szé×mé×ma) · **Polycount:** 3–7k háromszög · **Textúra:** 1024 px
- **Rig/animáció:** none (static); optional separate wheel/fork nodes; statikus
- **Sprite:** 4 irány, cella 320×288 px, frame/irány: static 1
- **Megjegyzés:** Egyetlen láda elég: játékban egymásra rakva, elforgatva és színvariánsban (paradicsom / leveles / üres) újrahasználható. Az üres változat textúraváltással készüljön, ne új generálással.

**Meshy prompt (EN):**

> Stylized 3D game prop, a stackable grey-blue plastic produce crate with ventilation slots and reinforced rim, filled with glossy red tomatoes and green leafy vegetables, generic unbranded crate with no text, stylized semi-realistic game asset, chunky readable silhouette, clean smooth PBR surfaces, bright supermarket lighting baked into the albedo only lightly, saturated but harmonious colours, retail blue and deep navy with a small signal-yellow accent, generic unbranded design, no text, no logo, single isolated object, full object in frame, neutral studio presentation

**Negative prompt (EN):**

> logo, brand name, readable text, letters, watermark, trademark packaging, photorealistic skin pores, horror, deformed anatomy, extra limbs, extra fingers, fused fingers, blurry texture, low-poly faceting, background scenery, floor, shadow catcher, multiple objects, cropped object, duplicate object, people, hands, clutter, scattered items, open doors, transparent glass artefacts, thin fragile wires

### 8. `bakery_stand` — Pékségi állvány (P1-core)

- **Stratégia:** generate · **Formátum:** GLB · **Méret:** 1.6×0.8×1.5 m (szé×mé×ma) · **Polycount:** 7–14k háromszög · **Textúra:** 1024 px
- **Rig/animáció:** none (static); optional separate wheel/fork nodes; statikus
- **Sprite:** 4 irány, cella 320×288 px, frame/irány: static 1
- **Megjegyzés:** A péksütemények a modell részei; fogyásuk állapotát a játék fényerő/overlay jelzi, nem külön modell.

**Meshy prompt (EN):**

> Stylized 3D game prop, a warm wooden supermarket bakery display stand with three slanted shelves, wicker baskets filled with golden croissants, bread rolls and round loaves, a small blank yellow price sign with no text, cosy artisan bakery look, stylized semi-realistic game asset, chunky readable silhouette, clean smooth PBR surfaces, bright supermarket lighting baked into the albedo only lightly, saturated but harmonious colours, retail blue and deep navy with a small signal-yellow accent, generic unbranded design, no text, no logo, single isolated object, full object in frame, neutral studio presentation

**Negative prompt (EN):**

> logo, brand name, readable text, letters, watermark, trademark packaging, photorealistic skin pores, horror, deformed anatomy, extra limbs, extra fingers, fused fingers, blurry texture, low-poly faceting, background scenery, floor, shadow catcher, multiple objects, cropped object, duplicate object, people, hands, clutter, scattered items, open doors, transparent glass artefacts, thin fragile wires

### 9. `refrigerated_counter` — Hűtőpult (P1-core)

- **Stratégia:** generate · **Formátum:** GLB · **Méret:** 2.4×0.9×1.9 m (szé×mé×ma) · **Polycount:** 8–16k háromszög · **Textúra:** 1024 px
- **Rig/animáció:** none (static); optional separate wheel/fork nodes; statikus
- **Sprite:** 4 irány, cella 320×288 px, frame/irány: static 1
- **Megjegyzés:** Nyitott front, üvegajtó nélkül: az üveg átlátszósága sprite-renderen gyakran hibás. A csomagolásokon ne legyen szöveg.

**Meshy prompt (EN):**

> Stylized 3D game prop, an open-front supermarket refrigerated display counter with a curved glass top edge, bright cool-white interior lighting, three shelves stocked with generic unbranded milk cartons, yogurt pots and cheese blocks in plain blue-white-yellow packaging with no text, retail-blue base panel, stylized semi-realistic game asset, chunky readable silhouette, clean smooth PBR surfaces, bright supermarket lighting baked into the albedo only lightly, saturated but harmonious colours, retail blue and deep navy with a small signal-yellow accent, generic unbranded design, no text, no logo, single isolated object, full object in frame, neutral studio presentation

**Negative prompt (EN):**

> logo, brand name, readable text, letters, watermark, trademark packaging, photorealistic skin pores, horror, deformed anatomy, extra limbs, extra fingers, fused fingers, blurry texture, low-poly faceting, background scenery, floor, shadow catcher, multiple objects, cropped object, duplicate object, people, hands, clutter, scattered items, open doors, transparent glass artefacts, thin fragile wires

### 10. `delivery_truck` — Szállító teherautó (P2-variety)

- **Stratégia:** generate · **Formátum:** GLB · **Méret:** 6.5×2.5×3.2 m (szé×mé×ma) · **Polycount:** 12–25k háromszög · **Textúra:** 2048 px
- **Rig/animáció:** none (static); optional separate wheel/fork nodes; statikus
- **Sprite:** 4 irány, cella 384×320 px, frame/irány: static 1
- **Megjegyzés:** Az oldalpanel szándékosan üres: a 'Fresh Forecast' feliratot a játék teszi rá 2D-ben. Kerékforgás sprite-ban nem kell, csak érkezési mozgás.

**Meshy prompt (EN):**

> Stylized 3D game prop, a clean European supermarket delivery box truck with a white cargo box, plain retail-blue stripe along the side and a blank side panel with no logo and no text, blue cab, large windshield, black wheels with silver hubcaps, rear roller door closed, stylized semi-realistic game asset, chunky readable silhouette, clean smooth PBR surfaces, bright supermarket lighting baked into the albedo only lightly, saturated but harmonious colours, retail blue and deep navy with a small signal-yellow accent, generic unbranded design, no text, no logo, single isolated object, full object in frame, neutral studio presentation

**Negative prompt (EN):**

> logo, brand name, readable text, letters, watermark, trademark packaging, photorealistic skin pores, horror, deformed anatomy, extra limbs, extra fingers, fused fingers, blurry texture, low-poly faceting, background scenery, floor, shadow catcher, multiple objects, cropped object, duplicate object, people, hands, clutter, scattered items, open doors, transparent glass artefacts, thin fragile wires

### 11. `forklift` — Targonca (P2-variety)

- **Stratégia:** generate · **Formátum:** GLB · **Méret:** 2.3×1.1×2.1 m (szé×mé×ma) · **Polycount:** 8–15k háromszög · **Textúra:** 1024 px
- **Rig/animáció:** none (static); optional separate wheel/fork nodes; statikus
- **Sprite:** 4 irány, cella 320×288 px, frame/irány: static 1
- **Megjegyzés:** Vezető nélkül generálandó; a staff_restocker sprite ülő pózban külön animációt igényelne, ezért első körben a targonca üresen, raktári díszletként és ládaemelő animációval szerepel.

**Meshy prompt (EN):**

> Stylized 3D game prop, a compact electric warehouse forklift in signal yellow and dark grey, with a black overhead guard frame, two front forks lowered near the ground, a small operator seat and steering wheel, chunky black tyres, no driver, no logo, no text, stylized semi-realistic game asset, chunky readable silhouette, clean smooth PBR surfaces, bright supermarket lighting baked into the albedo only lightly, saturated but harmonious colours, retail blue and deep navy with a small signal-yellow accent, generic unbranded design, no text, no logo, single isolated object, full object in frame, neutral studio presentation

**Negative prompt (EN):**

> logo, brand name, readable text, letters, watermark, trademark packaging, photorealistic skin pores, horror, deformed anatomy, extra limbs, extra fingers, fused fingers, blurry texture, low-poly faceting, background scenery, floor, shadow catcher, multiple objects, cropped object, duplicate object, people, hands, clutter, scattered items, open doors, transparent glass artefacts, thin fragile wires, driver, person sitting

### 12. `customer_03` — Vásárló 03 – idős nő, lila kardigán (P2-variety)

- **Stratégia:** generate-or-retexture · **Formátum:** GLB · **Méret:** 0.55×0.35×1.75 m (szé×mé×ma) · **Polycount:** 8–15k háromszög · **Textúra:** 1024 px
- **Rig/animáció:** humanoid auto-rig required (T-pose source); animációk: idle, walk, pick, pay
- **Sprite:** 4 irány, cella 192×256 px, frame/irány: idle 4, walk 8, pick 6, pay 6
- **Megjegyzés:** Ha szűk a kredit: customer_01 átfestése ősz hajjal és más ruhaszínekkel is elfogadható pótlék.

**Meshy prompt (EN):**

> Full-body stylized 3D game character, a kind elderly woman in her 70s with a silver bun hairstyle, lilac cardigan, floral blouse, dark skirt above the knees with leggings and comfortable flat shoes, natural human proportions with slightly enlarged head and hands for readability at small sprite size, standing in a clean T-pose, arms straight out to the sides, legs straight, feet slightly apart, neutral friendly expression, empty hands, no held props, stylized semi-realistic game asset, chunky readable silhouette, clean smooth PBR surfaces, bright supermarket lighting baked into the albedo only lightly, saturated but harmonious colours, retail blue and deep navy with a small signal-yellow accent, generic unbranded design, no text, no logo, single isolated object, full object in frame, neutral studio presentation

**Negative prompt (EN):**

> logo, brand name, readable text, letters, watermark, trademark packaging, photorealistic skin pores, horror, deformed anatomy, extra limbs, extra fingers, fused fingers, blurry texture, low-poly faceting, background scenery, floor, shadow catcher, multiple objects, cropped object, duplicate object, sitting, crouching, action pose, crossed arms, arms down touching torso, holding shopping bag, holding phone, skirt covering legs, long coat covering legs, high heels

### 13. `staff_bakery` — Dolgozó 03 – pékségi eladó (P2-variety)

- **Stratégia:** generate-or-retexture · **Formátum:** GLB · **Méret:** 0.55×0.35×1.75 m (szé×mé×ma) · **Polycount:** 8–15k háromszög · **Textúra:** 1024 px
- **Rig/animáció:** humanoid auto-rig required (T-pose source); animációk: idle, walk, pick
- **Sprite:** 4 irány, cella 192×256 px, frame/irány: idle 4, walk 8, pick 6, pay 6
- **Megjegyzés:** Kötény a törzsre simuljon, ne lógjon szabadon a láb elé.

**Meshy prompt (EN):**

> Full-body stylized 3D game character, a supermarket bakery assistant woman in her 40s with auburn hair under a simple white baker cap, white shirt, generic navy apron with a yellow stripe and no logo, dark trousers and flat shoes, natural human proportions with slightly enlarged head and hands for readability at small sprite size, standing in a clean T-pose, arms straight out to the sides, legs straight, feet slightly apart, neutral friendly expression, empty hands, no held props, stylized semi-realistic game asset, chunky readable silhouette, clean smooth PBR surfaces, bright supermarket lighting baked into the albedo only lightly, saturated but harmonious colours, retail blue and deep navy with a small signal-yellow accent, generic unbranded design, no text, no logo, single isolated object, full object in frame, neutral studio presentation

**Negative prompt (EN):**

> logo, brand name, readable text, letters, watermark, trademark packaging, photorealistic skin pores, horror, deformed anatomy, extra limbs, extra fingers, fused fingers, blurry texture, low-poly faceting, background scenery, floor, shadow catcher, multiple objects, cropped object, duplicate object, sitting, crouching, action pose, crossed arms, arms down touching torso, holding shopping bag, holding phone, skirt covering legs, long coat covering legs, high heels

### 14. `customer_04` — Vásárló 04 – fiatal férfi, kapucnis pulóver (P2-variety)

- **Stratégia:** generate-or-retexture · **Formátum:** GLB · **Méret:** 0.55×0.35×1.75 m (szé×mé×ma) · **Polycount:** 8–15k háromszög · **Textúra:** 1024 px
- **Rig/animáció:** humanoid auto-rig required (T-pose source); animációk: idle, walk, pick, pay
- **Sprite:** 4 irány, cella 192×256 px, frame/irány: idle 4, walk 8, pick 6, pay 6
- **Megjegyzés:** Hátizsák csak szorosan a hátra simulva, különben rigeléskor torzul.

**Meshy prompt (EN):**

> Full-body stylized 3D game character, a young man in his 20s with curly black hair, mustard-yellow hoodie, black joggers and colourful sneakers, slim backpack worn on both shoulders, natural human proportions with slightly enlarged head and hands for readability at small sprite size, standing in a clean T-pose, arms straight out to the sides, legs straight, feet slightly apart, neutral friendly expression, empty hands, no held props, stylized semi-realistic game asset, chunky readable silhouette, clean smooth PBR surfaces, bright supermarket lighting baked into the albedo only lightly, saturated but harmonious colours, retail blue and deep navy with a small signal-yellow accent, generic unbranded design, no text, no logo, single isolated object, full object in frame, neutral studio presentation

**Negative prompt (EN):**

> logo, brand name, readable text, letters, watermark, trademark packaging, photorealistic skin pores, horror, deformed anatomy, extra limbs, extra fingers, fused fingers, blurry texture, low-poly faceting, background scenery, floor, shadow catcher, multiple objects, cropped object, duplicate object, sitting, crouching, action pose, crossed arms, arms down touching torso, holding shopping bag, holding phone, skirt covering legs, long coat covering legs, high heels

### 15. `staff_manager` — Dolgozó 04 – üzletvezető (P2-variety)

- **Stratégia:** generate-or-retexture · **Formátum:** GLB · **Méret:** 0.55×0.35×1.75 m (szé×mé×ma) · **Polycount:** 8–15k háromszög · **Textúra:** 1024 px
- **Rig/animáció:** humanoid auto-rig required (T-pose source); animációk: idle, walk, pick
- **Sprite:** 4 irány, cella 192×256 px, frame/irány: idle 4, walk 8, pick 6, pay 6
- **Megjegyzés:** Vezetői jelenetekhez és a dashboard/boardroom illusztrációk kiváltására is használható render.

**Meshy prompt (EN):**

> Full-body stylized 3D game character, a supermarket store manager man in his 40s with neatly combed dark hair, generic navy softshell jacket with a small yellow chest stripe and no logo over a light shirt, dark trousers and black shoes, blank name badge with no text, natural human proportions with slightly enlarged head and hands for readability at small sprite size, standing in a clean T-pose, arms straight out to the sides, legs straight, feet slightly apart, neutral friendly expression, empty hands, no held props, stylized semi-realistic game asset, chunky readable silhouette, clean smooth PBR surfaces, bright supermarket lighting baked into the albedo only lightly, saturated but harmonious colours, retail blue and deep navy with a small signal-yellow accent, generic unbranded design, no text, no logo, single isolated object, full object in frame, neutral studio presentation

**Negative prompt (EN):**

> logo, brand name, readable text, letters, watermark, trademark packaging, photorealistic skin pores, horror, deformed anatomy, extra limbs, extra fingers, fused fingers, blurry texture, low-poly faceting, background scenery, floor, shadow catcher, multiple objects, cropped object, duplicate object, sitting, crouching, action pose, crossed arms, arms down touching torso, holding shopping bag, holding phone, skirt covering legs, long coat covering legs, high heels

### 16. `customer_05` — Vásárló 05 – nő, üzleti öltözet (P2-variety)

- **Stratégia:** generate-or-retexture · **Formátum:** GLB · **Méret:** 0.55×0.35×1.75 m (szé×mé×ma) · **Polycount:** 8–15k háromszög · **Textúra:** 1024 px
- **Rig/animáció:** humanoid auto-rig required (T-pose source); animációk: idle, walk, pick, pay
- **Sprite:** 4 irány, cella 192×256 px, frame/irány: idle 4, walk 8, pick 6, pay 6
- **Megjegyzés:** Munka utáni gyorsbevásárló karakter; jól olvasható sötét sziluett.

**Meshy prompt (EN):**

> Full-body stylized 3D game character, a confident businesswoman in her late 30s with a black bob haircut, navy blazer, white blouse, grey tailored trousers and flat loafers, natural human proportions with slightly enlarged head and hands for readability at small sprite size, standing in a clean T-pose, arms straight out to the sides, legs straight, feet slightly apart, neutral friendly expression, empty hands, no held props, stylized semi-realistic game asset, chunky readable silhouette, clean smooth PBR surfaces, bright supermarket lighting baked into the albedo only lightly, saturated but harmonious colours, retail blue and deep navy with a small signal-yellow accent, generic unbranded design, no text, no logo, single isolated object, full object in frame, neutral studio presentation

**Negative prompt (EN):**

> logo, brand name, readable text, letters, watermark, trademark packaging, photorealistic skin pores, horror, deformed anatomy, extra limbs, extra fingers, fused fingers, blurry texture, low-poly faceting, background scenery, floor, shadow catcher, multiple objects, cropped object, duplicate object, sitting, crouching, action pose, crossed arms, arms down touching torso, holding shopping bag, holding phone, skirt covering legs, long coat covering legs, high heels

### 17. `customer_06` — Vásárló 06 – férfi, kockás ing (P3-variety)

- **Stratégia:** retexture-preferred · **Formátum:** GLB · **Méret:** 0.55×0.35×1.75 m (szé×mé×ma) · **Polycount:** 8–15k háromszög · **Textúra:** 1024 px
- **Rig/animáció:** humanoid auto-rig required (T-pose source); animációk: idle, walk, pick, pay
- **Sprite:** 4 irány, cella 192×256 px, frame/irány: idle 4, walk 8, pick 6, pay 6
- **Megjegyzés:** Elsősorban átfestés/újratextúrázás jelölt, nem feltétlenül új generálás.

**Meshy prompt (EN):**

> Full-body stylized 3D game character, a sturdy man in his 50s with a short beard, red-and-blue checked flannel shirt, dark jeans and work boots, natural human proportions with slightly enlarged head and hands for readability at small sprite size, standing in a clean T-pose, arms straight out to the sides, legs straight, feet slightly apart, neutral friendly expression, empty hands, no held props, stylized semi-realistic game asset, chunky readable silhouette, clean smooth PBR surfaces, bright supermarket lighting baked into the albedo only lightly, saturated but harmonious colours, retail blue and deep navy with a small signal-yellow accent, generic unbranded design, no text, no logo, single isolated object, full object in frame, neutral studio presentation

**Negative prompt (EN):**

> logo, brand name, readable text, letters, watermark, trademark packaging, photorealistic skin pores, horror, deformed anatomy, extra limbs, extra fingers, fused fingers, blurry texture, low-poly faceting, background scenery, floor, shadow catcher, multiple objects, cropped object, duplicate object, sitting, crouching, action pose, crossed arms, arms down touching torso, holding shopping bag, holding phone, skirt covering legs, long coat covering legs, high heels

### 18. `customer_07` — Vásárló 07 – fiatal nő, sportos (P3-variety)

- **Stratégia:** retexture-preferred · **Formátum:** GLB · **Méret:** 0.55×0.35×1.75 m (szé×mé×ma) · **Polycount:** 8–15k háromszög · **Textúra:** 1024 px
- **Rig/animáció:** humanoid auto-rig required (T-pose source); animációk: idle, walk, pick, pay
- **Sprite:** 4 irány, cella 192×256 px, frame/irány: idle 4, walk 8, pick 6, pay 6
- **Megjegyzés:** Sapka a fejre simuljon; a copf ne lógjon a vállba, mert animációnál átvághat a modellen.

**Meshy prompt (EN):**

> Full-body stylized 3D game character, an athletic young woman in her 20s with a high blonde ponytail and a sports cap, teal zip-up sports jacket, black leggings and running shoes, natural human proportions with slightly enlarged head and hands for readability at small sprite size, standing in a clean T-pose, arms straight out to the sides, legs straight, feet slightly apart, neutral friendly expression, empty hands, no held props, stylized semi-realistic game asset, chunky readable silhouette, clean smooth PBR surfaces, bright supermarket lighting baked into the albedo only lightly, saturated but harmonious colours, retail blue and deep navy with a small signal-yellow accent, generic unbranded design, no text, no logo, single isolated object, full object in frame, neutral studio presentation

**Negative prompt (EN):**

> logo, brand name, readable text, letters, watermark, trademark packaging, photorealistic skin pores, horror, deformed anatomy, extra limbs, extra fingers, fused fingers, blurry texture, low-poly faceting, background scenery, floor, shadow catcher, multiple objects, cropped object, duplicate object, sitting, crouching, action pose, crossed arms, arms down touching torso, holding shopping bag, holding phone, skirt covering legs, long coat covering legs, high heels

### 19. `customer_08` — Vásárló 08 – férfi, nyári öltözet (P3-variety)

- **Stratégia:** retexture-preferred · **Formátum:** GLB · **Méret:** 0.55×0.35×1.75 m (szé×mé×ma) · **Polycount:** 8–15k háromszög · **Textúra:** 1024 px
- **Rig/animáció:** humanoid auto-rig required (T-pose source); animációk: idle, walk, pick, pay
- **Sprite:** 4 irány, cella 192×256 px, frame/irány: idle 4, walk 8, pick 6, pay 6
- **Megjegyzés:** Rövidnadrág miatt a láb-rig hibái jobban látszanak: walk ciklusnál ellenőrizendő.

**Meshy prompt (EN):**

> Full-body stylized 3D game character, a relaxed man in his 30s with short dark hair and sunglasses pushed up on his head, light blue short-sleeve shirt, khaki shorts and sneakers, natural human proportions with slightly enlarged head and hands for readability at small sprite size, standing in a clean T-pose, arms straight out to the sides, legs straight, feet slightly apart, neutral friendly expression, empty hands, no held props, stylized semi-realistic game asset, chunky readable silhouette, clean smooth PBR surfaces, bright supermarket lighting baked into the albedo only lightly, saturated but harmonious colours, retail blue and deep navy with a small signal-yellow accent, generic unbranded design, no text, no logo, single isolated object, full object in frame, neutral studio presentation

**Negative prompt (EN):**

> logo, brand name, readable text, letters, watermark, trademark packaging, photorealistic skin pores, horror, deformed anatomy, extra limbs, extra fingers, fused fingers, blurry texture, low-poly faceting, background scenery, floor, shadow catcher, multiple objects, cropped object, duplicate object, sitting, crouching, action pose, crossed arms, arms down touching torso, holding shopping bag, holding phone, skirt covering legs, long coat covering legs, high heels

## 6. Licenc és eredet jelölése

- A Meshy aktuális felhasználási feltételeit a generálás napján ellenőrizni és a lényegét (kereskedelmi használat, tulajdonjog) a provenance-bejegyzésbe másolni; ez a dokumentum nem helyettesíti azt.
- Nincs Lidl-logó, márkanév, védett csomagolás vagy valós személy hasonmása egyetlen asseten sem.
- A játék felületén és a repóban maradjon a 'nem hivatalos portfóliódemó' jelölés, és a creditsben szerepeljen: egyes 3D assetek Meshy AI-val készültek, sprite-ként renderelve.
- A master GLB-k és a promptok együtt archiválandók (assets/meshy/ + provenance.json), hogy minden sprite eredete visszakereshető legyen.
- Assetenként rögzítendő (`assets/meshy/provenance.json`): asset id, prompt + negative prompt (ebből a fájlból), generálás dátuma, Meshy modellverzió és task ID, előfizetési szint a generáláskor, tényleges kreditköltség, GLB fájlnév és hash, utómunka (remesh, textúrajavítás) leírása.

## 7. Költségbecslés kulcs nélkül

Konkrét kreditárat kulcs és aktuális árlista nélkül nem állítunk. Generálás előtt a Meshy felületén ellenőrizzük az akkori egységárakat, és ebbe a képletbe helyettesítjük:

```
total = retryFactor × [ Σ_assets(preview + refine) + Σ_characters(rig) + Σ_newClips(anim) ]
```

| Változó | Jelentés |
|---|---|
| `preview` | text-to-3D preview generálás egységára |
| `refine` | refine/textúrázás egységára |
| `remesh` | remesh/decimate egységára, ha külön fizetős |
| `rig` | auto-rig egységára karakterenként |
| `anim` | animációgenerálás egységára klipenként |
| `retryFactor` | 1.3–1.5 (elrontott generálások pótlása) |

- **Pilot:** 2 preview + legfeljebb 2 refine + 1 rig + 4 animációs klip. Döntési pont: Csak akkor lépünk tovább, ha a sprite a canvasban a meglévő rajzolt figuránál egyértelműen jobban néz ki.
- **Core (P0+P1):** 9 asset preview+refine, 4 rig, animáció csak az első karakteren. Döntési pont: Ez adja a játék vizuális magját; a többi már változatosság.
- **Full (P0–P3):** 19 asset, de ebből legalább 3–5 átfestés; rig minden karakteren, animáció továbbra is közös könyvtárból. Döntési pont: Csak a core kész és tesztelt állapota után.

Generáláskor minden assethez rögzítendő: dátum, modellverzió, preview/refine/rig/anim tényleges kreditköltség, task ID, kiválasztott változat. Ebből a második kör már pontosan becsülhető.

## 8. Integrációs lépések a meglévő canvas játékba

1. Kulcs átvétele biztonságos felületen; környezeti változóba, soha nem fájlba/repóba/logba.
2. Pilot: customer_01 + shopping_cart preview generálása a fenti promptokkal; a legjobb változat refine-ja.
3. Remesh a cél-polycountra, textúra ellenőrzése (nincs szöveg/logó), GLB export, eredet rögzítése.
4. Auto-rig a karakteren; idle/walk/pick/pay klip beszerzése vagy generálása; retarget-próba a második karakteren.
5. Blender (vagy azzal egyenértékű) render-script: ortografikus kamera, 26.565° eleváció, 4 azimut, átlátszó háttér, fix világítás, 2x supersampling.
6. Frame-ek csomagolása atlaszba (WebP + JSON metadat anchorral); master PNG-k és GLB-k archiválása.
7. Canvas-integráció: sprite-loader előtöltéssel; ha az atlasz hiányzik vagy hibás, marad a meglévő drawPerson/box rajzolás fallbackként.
8. Agent-állapotgép bekötése: mozgás → walk + irány a sebességvektorból; wait → idle; polcnál → pick; sor/kassza → pay. A mélységi rendezés (x+y) és a talppont-anchor változatlan.
9. Berendezés-sprite-ok a meglévő layout-koordinátákra (DEPT_LAYOUT, kasszasor, raktár); a készletfogyást és nyitva/zárva állapotot továbbra is 2D overlay jelzi.
10. Teljesítmény- és vizuális QA: 42 agenttel, mobil és desktop screenshot, atlaszméret-ellenőrzés, service worker cache-verzió emelése.
11. Csak ezután a P1, majd P2/P3 kör, minden kör után provenance- és költségnapló-frissítéssel.

Fontos illeszkedési pontok a jelenlegi kódhoz: a mélységi rendezés (`x+y`) és a talppont-anchor változatlan marad; az agentek állapota (`enter/shop/queue/exit`, `wait`, `staff`, `cart`) közvetlenül képezhető le walk/idle/pick/pay animációra és irányra; a berendezés a meglévő layout-koordinátákra kerül, a készletfogyást és a nyitva/zárva állapotot továbbra is 2D overlay jelzi. Ha az atlasz hiányzik, a jelenlegi rajzolt figurák maradnak fallbacknek — a játék Meshy nélkül is teljes értékűen fut.

---

## Megvalósult állapot (2026-12-19, asset-upgrade pass)

A Meshy API csatlakoztatva lett, és külön generáló körben elkészült **13 GLB**
(`assets-src/meshy/`, a játékcsomagon kívül): 5 karakter
(`char_young_woman`, `char_middle_aged_man`, `char_elderly_woman`,
`char_young_man_backpack`, `char_store_worker`) és 8 prop
(`prop_shopping_cart`, `prop_shopping_basket`, `prop_pallet_jack`,
`prop_fridge`, `prop_bakery_shelf`, `prop_vegetable_crate`,
`prop_checkout_counter`, `prop_delivery_truck`). Promptok, task ID-k és
kreditköltségek: `assets-src/meshy/state.json`.

A nyers GLB-k 30–235 MB-osak, ezért **nem kerülnek a zipbe**. Pipeline:

1. `@gltf-transform` weld + meshoptimizer simplify (ratio 0.03) — csak a
   renderelés gyorsítására, ideiglenes másolaton.
2. Headless three.js ortografikus render, 26,565° eleváció (a játék 2:1
   dimetrikus vetítéséhez igazítva), átlátszó háttér, ACES tone mapping.
   Karakterek 4 azimut (45/135/225/315), propok 1–2 azimut.
3. Eredmény: `game/assets/sprites/meshy/*.png` optimalizált sprite-ok,
   amelyeket a játék automatikusan használ; hiányzó sprite esetén a
   procedurális atlasz a fallback.

A karakterek nincsenek riggelve (statikus A-pose mesh), ezért a játékban
procedurális járás-bob/lean/sway animációt kapnak irányonkénti sprite-tal;
a teljes 4 frame-es járásciklus a procedurális atlaszon érhető el
fallbackként. Riggelés/animáció Meshy-ben külön körben kérhető, ha László
további kreditet szán rá.
