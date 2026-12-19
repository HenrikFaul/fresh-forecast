# Fresh Forecast — 200+ termékes katalógus (D sáv)

**Állapot:** kész, integrációra vár (ez a sáv nem módosította az
`app.js` / `styles.css` / `index.html` fájlokat).

## Darabszám: 255 termék, 11 kategória

| Kategória | id | Darab |
|---|---|---:|
| Frissáru | `fresh` | 26 |
| Pékség | `bakery` | 20 |
| Tejtermék | `dairy` | 22 |
| Hús és felvágott | `meat` | 22 |
| Fagyasztott | `frozen` | 20 |
| Ital | `drinks` | 20 |
| Szárazáru | `dry` | 24 |
| Édesség és snack | `sweets` | 18 |
| Háztartás | `household` | 20 |
| Non-food | `nonfood` | 19 |
| **Parkside barkács** | `parkside` | **44** |
| **Összesen** | | **255** |

A 12 hős SKU (`banana, tomato, croissant, bread, milk, yogurt, chicken,
ham, icecream, pizza, water, cola`) `hero: true` jelöléssel szerepel,
képük a párhuzamos sáv Meshy assetjeire mutat:
`assets/sprites/v14/products/<id>.png`. A többi 243 termék képe itt készült.

## Fájlok

- `catalog-data.js` — `window.FF_CATALOG` (255 termék) + `window.FF_CATEGORIES`
  (11 kategória), classic script, `file://`-ról is működik, Node-ban
  `module.exports`. Mezők: `id, name (HU), nameEn, category, price (HUF),
  unit, stock, baseDemand (db/nap), elasticity (negatív), shelfLifeDays,
  hero, parkside, image, form, color`.
- `catalog-ui.js` — önálló `FFCatalogUI.renderCatalog(container, opts)`:
  keresés (ékezet-érzéketlen), kategória chipek darabszámmal (+ Hős SKU-k),
  rendezés név/ár/készlet/kereslet szerint, termékkártyák képpel, árral,
  készlettel, forecast mini adattal (≈db/nap, ε, eltarthatóság),
  HERO/PARKSIDE badge, alacsony készlet jelzés, `onSelect(product)`
  callback, lapozás „Továbbiak" gombbal (alap 60), mobil rács.
  Saját `.ffc-` CSS a meglévő design tokenekre építve. Integrációs
  útmutató a fájl fejlécében.
- `assets/sprites/v14/catalog/<id>.png` — 243 packshot, 512×512 PNG.
- `assets/sprites/v14/catalog-contact-sheet.jpg` — minta contact sheet
  (kategóriánként 4 + 10 Parkside).
- `tools/generate_catalog.py` — a katalógus + képek generátora
  (újrafuttatható; a `catalog-data.js`-t ne kézzel szerkeszd).

## Asset módszer

Részletes procedurális csomagolás-render PIL-lel, 2× supersampling
(1024 → 512, Lanczos), egységes világos háttér kategória-színárnyalattal,
lágy talajárnyék. Forma szerinti 3D-s árnyékolás: palack (kupak, váll,
fénycsík), karton (oromtető + oldallap), doboz (előlap/tető/oldallap),
zacskó (krimpelt tető, hajtások), üveg (bordázott fedél), konzerv
(fémtető, perem), tégely (fedél-ellipszis), tálca (tartalom + fóliafény),
frissáru (rekesz + árnyékolt termények), kenyérféle (domború tető,
bevágások), ruházat. Minden csomagoláson kategória-színes címke olvasható
terméknévvel és egységgel; frissárunál/szerszámnál árcédula-tábla.
Parkside: sötétzöld/fekete (Performance: fekete) szerszámforma
részletekkel — tokmány, tárcsa védőburkolattal, fűrészlap fogakkal,
kard/sövényvágó rúd, markolat bordázattal, akku töltöttségjelző LED-ekkel,
szellőzők, kioldó, PARKSIDE felirat. Nem fotorealisztikus: konzisztens,
vállalható stilizált packshot-szett; a hős SKU-k Meshy 3D assetjei adják
a fotós réteget.

## Parkside: forrás és caveat

- **A megadott Vercel projekt (`vercel.com/henrik-fauls-projects/parkside-catalog`)
  nem volt elérhető:** a csatlakoztatott Vercel team-ben
  (henrik-fauls-projects) csak az `apex` projekt látszik, a
  `parkside-catalog` 404. Ezért onnan adat nem került be — ha László
  hozzáférést ad vagy exportot küld, a katalógus Parkside része abból
  frissíthető.
- Helyette nyilvánosan ellenőrizhető Parkside kínálat (2026-12-19-i keresés):
  - lidl.de — PABS 20-Li I9 terméklap (20 V, 45 Nm, 2 Ah készlet)
  - toolie.hu / pepita.hu / multikisgep.hu Parkside listák — PASSK 20-Li C4,
    PSBSA 20-Li C3, PDSSA 20-Li B2, PABSP 20-Li C4, PSBSAP 20-Li D4,
    PAS 4 D7, PBSA 12 E4, PSSA 20-Li B2 modellnevek és árnagyságrendek
  - rankito.hu — PHKSA 20-Li B3 kézi körfűrész, PWSA 20-Li C3 sarokcsiszoló
  - ajanlatok.hu Lidl Parkside akciók — magyar akciós árak nagyságrendje
    (pl. sarokcsiszoló 7 999 Ft, dugókulcs-készlet 14 999 Ft,
    gérvágó 39 999 Ft, 2×4 Ah akku 13 998 Ft)
  - kerteszkedj.hu — 20 V akkus fúró-csavarozó készlet 11 111 Ft akcióban
- 44 Parkside termék: fúró/ütvefúró/ütvecsavarozó család, sarokcsiszoló,
  körfűrész, dekopírfűrész, kardfűrész, multiszerszám, kompresszor,
  magasnyomású mosó, láncfűrész, sövénynyíró, fűnyíró, fűszegélynyíró,
  szerszámkészletek, szintezőlézer/távolságmérő, csiszolók, hőlégfúvó,
  hegesztő, porszívó, gérvágó, munkalámpa, festékszóró, lombfúvó,
  ágfűrész, akkuk/töltő (X20V), munkaruházat.
- **Árak tájékoztató/szimulált HUF értékek** a fenti nyilvános
  árnagyságrendek alapján, nem élő Lidl árak. Ahol a pontos modellkód nem
  volt ellenőrizhető, a terméknév leíró (pl. „Parkside kompresszor 24 l"),
  nem kitalált kód.

## Forecast paraméterek

Kategória-alapértékekből determinisztikusan származtatva (id-hash variáció):
frissáru/pékség magas napi kereslet + rövid eltarthatóság, Parkside/non-food
alacsony napi kereslet (kb. 8–21 db/nap), hosszú eltarthatóság, erősebb
árrugalmasság (ε ≈ −1,35…−1,74, akciós non-food jelleg). A hős SKU-k
értékei nagyságrendileg az `engine.js` meglévő paramétereit követik, de a
mély szimuláció továbbra is az engine 12 termékén fut; a katalógus
elemzési/böngészési réteg.

## Teszt

- `node --check catalog-data.js && node --check catalog-ui.js` — OK
- Adat betöltés Node-ban: 255 termék, 11 kategória, 12 hero, 44 Parkside,
  hiányzó mező: 0, duplikált id: 0
- `filterCatalog`: „fúró" keresés 7 találat, Parkside ár szerinti rendezés OK
- Képek: mind a 243 nem-hős kép létezik, 512×512 PNG (ellenőrizve)
- Hős képek (`v14/products/`) a párhuzamos sávtól érkeznek; ha még
  hiányoznak, a kártyákon törött kép jelenik meg integrációkor — érdemes
  `onerror` fallbacket tenni vagy megvárni azt a sávot.
