# Árrugalmasság és katalógusár-kapcsolás — tudományos háttér

LÉDA / Fresh Forecast. Cél: a Live Store árszintje ne lebegjen külön, hanem
**a katalógus termékárait mozgassa**, termékenként szerkeszthetően, és a
vásárlói viselkedés (footfall, kategóriaválasztás, vásárlási döntés,
mennyiség/készletezés, helyettesítés) tanulmányokon alapuló paraméterekkel
működjön. Implementáció: `elasticity.js` (`window.FF_PRICE`), `brain.js`
(department-rugalmasság), `catalog-ui.js` (árszint-csúszka, kártyánkénti
árszerkesztés, várható keresletváltozás, források). Tesztek:
`tests/elasticity.test.mjs` (46 ellenőrzés).

## A legfontosabb különbség: kategória- vs SKU-rugalmasság

Két különböző számot nem szabad összemosni:

1. **Kategória- (elsődleges) rugalmasság** — az egész kategória/bolt
   drágul, a vásárló csak kevesebbet fogyaszthat vagy elmehet. Az
   élelmiszer **rugalmatlan**: Andreyeva, Long & Brownell (2010) 160
   tanulmány alapján |ε| = 0,27–0,81. Green et al. (2013, BMJ)
   meta-regressziója (136 tanulmány, 162 ország) magas jövedelmű
   országokra gabonafélékre −0,43-at, húsra −0,60-at ad, és kimutatja,
   hogy **a szegényebb háztartások/országok erősebben reagálnak** —
   Magyarországot ezért a magas jövedelmű átlagok fölé kalibráltuk.
2. **SKU-/márka- (másodlagos) rugalmasság** — egyetlen termék drágul a
   változatlan helyettesítőkkel szemben, a márkaváltás hozzáadódik:
   Bijmolt, van Heerde & Pieters (2005) 1 851 rugalmasság
   meta-elemzésében az átlag **−2,62**, a medián −2,22 (Tellis 1988:
   −1,76). Diszkont sajátmárkás polcon kevesebb a közeli márka-
   helyettesítő, mint a vizsgált márkázott kategóriákban, ezért itt
   SKU ε = kategória ε × 2,0 (a katalógus kategórián belüli relatív
   sorrendjével), −2,62-nél sapkázva.

## Paramétertábla (kategória-ε, egységes árszintre)

| Kategória | ε | Alap | Kereslet +10% árnál | Kereslet −10% árnál |
|---|---:|---|---:|---:|
| Frissáru (fresh) | −0,64 | gyümölcs 0,70 / zöldség 0,58 (Andreyeva) | −7,3% | +5,9% |
| Pékség (bakery) | −0,50 | gabonafélék 0,60 (USA) / 0,43 (magas jöv., Green) | −5,8% | +4,6% |
| Tejtermék (dairy) | −0,59 | tej 0,59, tejtermék 0,65, sajt 0,44 | −6,8% | +5,4% |
| Hús és felvágott (meat) | −0,72 | marha 0,75, sertés 0,72, baromfi 0,68; Green 0,60 | −8,2% | +6,7% |
| Fagyasztott (frozen) | −0,85 | kényelmi + tárolható: hús és üdítő között | −9,6% | +7,9% |
| Feldolgozott (processed) | −0,62 | vegyes élelmiszer | −7,1% | +5,7% |
| Hűtött (chilled) | −0,68 | kényelmi étel; házon kívüli étkezés 0,81 diszkontálva | −7,8% | +6,3% |
| Ital (drinks) | −0,79 | üdítő 0,79, gyümölcslé 0,76 | −9,0% | +7,3% |
| Szárazáru (dry) | −0,48 | kamra-alapélelmiszer; gabona/zsiradék 0,48–0,60 | −5,6% | +4,4% |
| Édesség/snack (sweets) | −0,45 | cukor/édesség kategóriaszinten 0,34 (Andreyeva); SKU-szinten váltás miatt jóval rugalmasabb | −5,2% | +4,1% |
| Háztartás (household) | −0,55 | non-food szükséglet | −6,3% | +5,0% |
| Non-food | −1,10 | diszkrecionális, halasztható | −12,3% | +10,4% |
| Parkside barkács | −1,45 | DIY tartós cikk: a leghalaszthatóbb sor | −15,9% | +13,9% |
| Akciós végfal (promo dept) | −1,75 | Nijs et al. (2001) medián rövid távú akciós kategória-ε (átlag 2,21) | — | −30% árnál ≈ +70% igény |

Képlet: állandó rugalmasságú kereslet, referenciaár-aszimmetriával:
`keresletváltozás = (1 + Δp/100)^(ε·m) − 1`, ahol m = 1,25 áremelésre,
0,85 árcsökkentésre (lásd lent).

## Egyéb mechanizmusok

- **Referenciaár / veszteségkerülés.** A vásárló a megszokott
  (referencia) árhoz mér: Putler (1992) tojásnál −0,78 (emelés) vs
  −0,33 (csökkentés), Hardie, Johnson & Fader (1993) veszteségkerülési
  aránya ≈2. Ugyanakkor Bell & Lattin a heterogenitás kontrollálása
  után gyenge általános aszimmetriát talál, a készletezés pedig
  ellenkező irányba hat — ezért **mérsékelt** aszimmetria: ×1,25 /
  ×0,85 (arány ≈1,47). Nakamura & Steinsson (2008): az akciós ár
  átmeneti, visszatér a ragadós normál (referencia) árhoz.
- **Akció és készletezés.** Van Heerde, Gupta & Wittink (2003): az
  akciós egységugrásnak csak **~33%-a márkaváltás**; ~67% elsődleges
  igény, vásárlás-előrehozás/készletezés és többletfogyasztás között
  megosztva (tárolható terméknél a készletezés aránya itt 12–54%,
  eltarthatóság szerint). Nijs et al. (2001, 560 holland szupermarket-
  kategória): a rövid távú akciós hatás erős (ε medián 1,75), **~10 hét
  alatt elhal, hosszú távon ≈0** — az akció utáni visszaesés
  (post-promo dip) a kölcsönvett volumen. A modell ezt
  `promoDecomposition()`-nel bontja szét, és a brain
  `buyDecision().qtyMultiplier` mezője a készletezési mennyiséget adja.
  Akciós láthatóság (kihelyezés/feature) az árcsökkentésen felül ×1,15.
- **Helyettesítés (kereszt-rugalmasság).** Cornelsen et al. (2015)
  globális áttekintése szerint a kereszt-hatások változatosak és
  gyakran szerények a sajátár-hatáshoz képest: itt +0,03…+0,16
  (pl. hús +10% → fagyasztott igény +1,6%). A bolton belüli,
  látogatás-szintű kannibalizáció erősebb (brain: akciókor a többi
  részleg súlya ×0,90), mint a fogyasztási kereszt-rugalmasság (~0,95).
- **Footfall (vásárlószám).** Nincs egyetlen kanonikus becslés: az
  utazási döntés a bolt árimázsára reagál, amit a vásárlók szűk
  ismert-értékű (KVI) körből (tej, kenyér, tojás, banán) képeznek.
  Modell: ε = **−0,55** az egységes árszintre, aszimmetrikusan,
  akciós héten +12% utazás. Ez váltja a régi ad-hoc −1,8-as szabályt
  (`1 − 0,018·Δp`), amely −20% árszintre +36% footfallt adott —
  egész boltra vonatkozó szintváltozásra a szakirodalom alapján
  irreálisan nagy. Új értékek: −20% → **+11%**, +20% → **−12%** utazás.
- **Szegmensek.** Az egyéni árérzékenység skálázza a kategória-ε-t
  (család = referencia; akcióvadász ×1,67, prémium ×0,39) — a
  szegényebb/árfókuszú háztartások erősebb reakciójával összhangban
  (Green et al. 2013; Éliás 2024 magyar adatokon).

## Magyar kalibráció (KSH)

- KSH: élelmiszer és alkoholmentes ital fogyasztói árindexe **+27,6%
  (2022), +25,6% (2023)**, +0,8% (2024); 2024-ben az élelmiszerárak
  +2,8%-kal nőttek (liszt, tojás, tej továbbra is a leggyorsabban).
- Éliás (2024, Gazdálkodás, KSH-adatokon): 2022–23-ban az
  élelmiszerárak **+59%**, a jövedelmek +33,2%; az alacsonyabb
  jövedelmű háztartások vágtak vissza először mennyiségben/minőségben.
- 2023 márciusában az élelmiszer-kiskereskedelem volumene −10,3% volt
  éves alapon (KSH) — ez jövedelmi sokk is volt, nem tiszta
  árrugalmasság, de az árszenzitivitás magas szintjét jelzi. Ezért a
  kategória-ε értékek a magas jövedelmű meta-átlagok fölött vannak.

## API (integrátornak)

Betöltési sorrend `index.html`-ben: `catalog-data.js` → **`elasticity.js`**
→ `catalog-ui.js` → `app.js`. A brain (`brain.js`) önállóan is működik
beépített, azonos paraméterekkel; ha `window.FF_PRICE` elérhető, azt
használja (teszt assertálja az egyezést).

```js
window.FF_PRICE = {
  levelPct,                 // élő getter: egységes árszint, % (-50..+50)
  overrides,                // élő objektum {termékId: abszolút Ft ár}
  effectivePrice(product),  // override ?? round(alapár * (1+levelPct/100))
  priceChangePct(product),  // tényleges ár vs alapár, %
  categoryElasticity,       // hívható térkép: ('dairy') === .dairy === -0.59
  demandChangePct(product, pct, {scope:'product'|'category'|'store', promo}),
                            // pct elhagyva: a jelenlegi tényleges árváltozás
  categoryDemandChangePct(cat, pct),
  productElasticity(product),          // SKU-ε (váltással)
  footfallChangePct(levelPct, promo),  // utazásváltozás %
  promoDecomposition(product, discountPct), // {liftPct, switchingShare,
                            //  stockpilingShare, expansionShare, postPromoDipPct}
  substitutionEffects(product, pct),   // {kategória: igényváltozás %}
  demandForecast(product, pct, opts),  // {elasticity, demandChangePct,
                            //  expectedDailyDemand, revenueChangePct, ...}
  setLevelPct(pct), setOverride(id, ftOrNull), clearOverrides(), reset(),
  onChange(fn),             // -> leiratkozó függvény; + 'ff-price-change' esemény
  SOURCES, PARAMS, CATEGORY_ELASTICITY, DEPT_ELASTICITY
}
```

Állapot: `localStorage['ff-price-v1']` — a katalógusban állított árszint
és egyedi árak újratöltés után is megmaradnak, és a Live Store ugyanazt
olvassa. **Live Store csúszka bekötése (app.js):** a meglévő
`#lsPrice` csúszka `oninput`-ja hívja `FF_PRICE.setLevelPct(Number(value))`-t,
induláskor `LS.price = FF_PRICE.levelPct`, és
`FF_PRICE.onChange(s => { LS.price = s.levelPct; … })` szinkronizál vissza;
a polcárcímkék és a kosárérték `FF_PRICE.effectivePrice(termék)`-et
használjanak az alapár helyett. A brain `footfallTarget / deptWeights /
buyDecision` változatlan szignatúrával, opcionális utolsó
`elasticityOverride` paraméterrel hívható; `buyDecision` visszaadja az
`elasticity`, `demandChangePct`, `referencePrice`, `qtyMultiplier`
mezőket is.

## Források

- Andreyeva, Long & Brownell (2010), Am J Public Health 100(2):216–222 —
  https://pmc.ncbi.nlm.nih.gov:443/articles/PMC2804646/
- Green et al. (2013), BMJ 346:f3703 — https://pubmed.ncbi.nlm.nih.gov/23775799/
- Cornelsen et al. (2015), Health Economics 24(12):1548–1559 —
  https://doi.org/10.1002/hec.3107
- Bijmolt, van Heerde & Pieters (2005), J Marketing Research 42(2):141–156 —
  https://research.rug.nl/en/publications/new-empirical-generalizations-on-the-determinants-of-price-elasti
- van Heerde, Gupta & Wittink (2003), J Marketing Research 40(4):481–491 —
  https://research.rug.nl/en/publications/is-75-of-the-sales-promotion-bump-due-to-brand-switching-no-only-
- Nijs, Dekimpe, Steenkamp & Hanssens (2001), Marketing Science 20(1):1–22 —
  https://econpapers.repec.org/article/inmormksc/v_3a20_3ay_3a2001_3ai_3a1_3ap_3a1-22.htm
- Putler (1992) / Hardie, Johnson & Fader (1993), Tversky & Kahneman (1991)
  nyomán — https://isoglu.com/insights/exhibits/isoglu-2026-what-is-loss-aversion-fig04/
- KSH, fogyasztói árindexek COICOP szerint (1.1.1.5) —
  https://www.ksh.hu/stadat_files/ara/en/ara0005.html
- KSH, fogyasztói árak 2024. december —
  https://www.ksh.hu/en/first-releases/far/efar2412.html
- Éliás (2024), Gazdálkodás 68(2):103–125 (KSH-adatokon) —
  https://ageconsearch.umn.edu/record/369074
- Nakamura & Steinsson (2008), Q J Economics 123(4):1415–1464 —
  https://econpapers.repec.org/article/oupqjecon/v_3a123_3ay_3a2008_3ai_3a4_3ap_3a1415-1464..htm
