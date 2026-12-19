# FRESH FORECAST
## Lidl Data & AI áruházszimulátor – részletes designterv

**Státusz:** nem hivatalos portfóliókoncepció László Lidl Data & AI Specialist jelentkezéséhez  
**Pozíció:** Data & AI Specialist, Budapest, referencia: 768968  
**Alapötlet egy mondatban:** Hét napon át egy Lidl-áruház készletét, árazását, akcióit és működését irányítod adatokkal – miközben a játék minden mechanikája a hirdetésben kért Data & AI kompetenciák egyikét mutatja be játszható formában.

> **Tagline:** Hét nap. Egy áruház. Minden döntésed adat.

---

# 1. Miért ez a játék működik jelentkezési demóként?

A legtöbb jelentkező azt állítja magáról, hogy ért a Pythonhoz, SQL-hez, modellezéshez és prezentációhoz. Ez a demó ezzel szemben **megmutatja**:

1. hogyan gondolkodsz end-to-end adatfolyamatban;
2. hogyan fordítasz üzleti problémát mérhető modellé;
3. hogyan kommunikálsz nem technikai döntéshozóval;
4. hogyan építesz működő, szép, használható terméket;
5. hogyan kezeled a bizonytalanságot, a modellhibát és az adatminőségi problémákat.

A játék nem „Lidl-skin egy generikus tycoon játékon”. A magja egy valódi, determinisztikusan reprodukálható szimulációs és modellezési motor:

- szintetikus, de valósághű FMCG-adatgenerálás;
- idősoros kereslet-előrejelzés;
- ár-elasticitás regresszió;
- készlethiány-kockázat klasszifikáció;
- vásárlói szegmentáció;
- A/B-teszt statisztikai kiértékeléssel;
- modelldrift és újratanítás;
- adatminőség-ellenőrzés;
- pipeline-monitorozás;
- vezetői dashboard és prezentációs döntés.

A böngészős játék mellé Python-notebook és SQL-példák is tartoznak, hogy a technikai interjúztató lássa: nem csak felületet építettél, hanem a mögötte lévő módszertant is érted.

---

# 2. A hirdetés követelményeinek leképezése játékmechanikákra

| Hirdetésben kért terület | Játékmechanika | Amit a toborzó/interjúztató lát |
|---|---|---|
| End-to-end projekt adatbetöltéstől monitorozásig | Bronze → Silver → Gold adatfolyam minden játéknap elején | Pipeline-gondolkodás, nem csak modell |
| Databricks | Databricks-stílusú Lakehouse-architektúra, jobok, MLflow-kísérletek, feature store | Platformismeret és architektúraszemlélet |
| ML-modellek és pipeline-ok üzemeltetése | Driftriasztás, hibás job, újratanítás, rollback | MLOps és üzemeltetési érettség |
| Riportok és analízisek AI-eszközökkel | Esti vezetői dashboard, automatikus insight-kártyák | Üzleti analitika |
| Eredmények prezentálása vezetőségnek | „Boardroom” jelenet: headline, grafikon és javaslat kiválasztása | Kommunikáció és storytelling |
| Értékteremtési lehetőségek azonosítása | Opportunity Map: pazarlás, készlethiány, sorban állás, akcióhatékonyság | Proaktivitás, üzleti érzék |
| Társosztályok oktatása | Store Manager App és magyarázható AI-javaslatok | Change management, citizen development |
| Python: NumPy, pandas, PySpark, scikit-learn | Kísérő notebook ugyanazzal az adatmodellel | Ellenőrizhető technikai tudás |
| SQL | Játékon belüli „Query Lab” és repo SQL-fájlok | Lekérdezési és adatmodellezési készség |
| Git / Azure DevOps | Nyilvános vagy megosztható repo, commitok, CI, tesztek | Professzionális fejlesztési folyamat |
| GCP / Apps Script előny | Citizen Development mini-app: riasztási szabályépítő | Automatizálási szemlélet |
| Regresszió | Ár-elasticitás és keresletmodell | Kvantitatív modellezés |
| Klasszifikáció | Készlethiány- és vásárlólemorzsolódás-kockázat | Osztályozási modellek |
| Idősoros modellezés | Napi kereslet-előrejelzés konfidenciaintervallummal | Forecasting |
| A/B-teszt, hipotézisvizsgálat | Két áruház / két akciómechanika összehasonlítása p-értékkel | Kísérlettervezés |
| FMCG-tapasztalat előny | Frissáru, lejárat, akció, készlet, kosárérték, sorban állás | Iparági kontextus |
| Angol tárgyalóképesség | Angol felület, magyar/angol nyelvváltó, angol narráció a demóvideóban | Nemzetközi munkakörnyezet |
| Strukturált, önálló munkavégzés | Dokumentált terv, backlog, tesztek, mérhető célok | Munkamódszer |

**Fontos őszinteségi szabály:** amit nem használtál élesben, azt nem állítjuk éles tapasztalatnak. A demóban külön jelöljük:

- **Implemented:** ténylegesen működik a játékban;
- **Simulated:** a folyamatot modellezi, például Databricks job;
- **Notebook equivalent:** Python/SQL formában is elérhető;
- **Production design:** így nézne ki éles környezetben.

Ez erősebb, mint túlclaimelni.

---

# 3. Játékfantázia és cél

## Szerep

Te vagy a Lidl Magyarország központjának Data & AI Specialistje. Egy budapesti áruház hét napos pilotprojektet kap: bizonyítanod kell, hogy az adatalapú döntések egyszerre növelik a nyereséget, csökkentik a pazarlást és javítják a vásárlói élményt.

## Győzelmi feltételek

A hetedik nap végén a vezetőség értékeli a pilotot.

**Pontozás:**

- **Nyereség:** 30%
- **Termék-elérhetőség:** 20%
- **Pazarlás csökkentése:** 15%
- **Vásárlói elégedettség:** 15%
- **Előrejelzési pontosság:** 10%
- **Adatminőség és prezentáció:** 10%

**Minősítések:**

- **S – Data & AI Pilot Champion**
- **A – Retail Analytics Pro**
- **B – Promising Specialist**
- **C – Spreadsheet Survivor**
- **D – A polcok üresek, a dashboard piros**

A végeredmény megosztható eredménykártyát ad, de a jelentkezés szempontjából fontosabb a „How it works” és a „Recruiter Mode”.

## Két játékmód

### Recruiter Mode – 3 perc

Vezetett, gyorsított változat:

1. egy reggeli briefing;
2. egy előrejelzési döntés;
3. egy élő áruházi szimuláció;
4. egy A/B-teszt;
5. egy vezetői dashboard;
6. kompetenciatérkép.

Ez azoknak szól, akiknek nincs idejük végigjátszani a teljes hetet.

### Full Week – 12–18 perc

Teljes kampány hét nappal, fejlődési fával, drift eseménnyel, adatminőségi incidenssel és záró prezentációval.

---

# 4. Alap gameplay loop

Minden nap öt fázisból áll:

## 4.1 Reggeli briefing – „Mi történt az adatokkal?”

A játék bemutatja:

- időjárás;
- hét napja;
- fizetésnap / hónap vége;
- helyi esemény;
- versenytárs akciója;
- közösségi trend;
- beszállítói késés;
- adatminőségi probléma.

Példa eseménykártya:

> **Hőhullám Budapesten**  
> 34°C várható. A hideg italok és fagylalt kereslete várhatóan nő, a pékárué csökkenhet.  
> Adatforrás: időjárás-feed, frissítve 05:40.

Időnként adatincidens történik:

- hiányzó POS-tranzakciók;
- duplikált rendelések;
- rossz termékkód;
- későn érkező készletadat;
- kiugró érték egy áruházból.

A játékos választ:

- kizárja a hibás rekordokat;
- imputálja az értékeket;
- visszagörgeti az előző adatverziót;
- kézi ellenőrzést kér, ami időbe kerül.

Ez a Bronze → Silver réteg játszható formája.

## 4.2 Forecast Lab – „Mit jósol a modell?”

A játékos termékkategóriánként látja:

- elmúlt 28 nap keresletét;
- előrejelzést;
- konfidenciaintervallumot;
- várható készlethiány-kockázatot;
- lejárati pazarlási kockázatot;
- modellmagyarázatot.

Választható modellek:

1. **Naive baseline** – tegnap = ma;
2. **Moving Average** – 7 napos mozgóátlag;
3. **Regression** – hét napja, időjárás, akció, ár;
4. **Gradient Boosting jellegű modell** – több feature, jobb pontosság, nagyobb overfitting-kockázat;
5. később: **AutoML / Databricks optimalizált modell**.

A játékos feature-öket kapcsolhat be és ki:

- weekday;
- temperature;
- precipitation;
- promotion;
- price;
- payday;
- local event;
- competitor price.

A backtest azonnal mutatja:

- MAPE;
- MAE;
- bias;
- készlethiányos napok aránya;
- pazarlásra gyakorolt hatás.

A lényeg: nem mindig a legpontosabb modell a legjövedelmezőbb. Frissárunál a túlbecslés pazarlást, az alulbecslés készlethiányt okoz.

## 4.3 Döntési tábla – „Mit rendelsz, mennyiért adod?”

Kategóriánként állítható:

- rendelési mennyiség;
- akciós ár / kedvezmény;
- polcfeltöltési prioritás;
- kasszák száma;
- dolgozói beosztás;
- A/B-teszt beállítása.

Az AI javaslatot ad, de nem dönt helyetted:

> **AI-javaslat:** rendelj 18%-kal több ásványvizet.  
> **Miért?** 34°C, péntek, helyi futóverseny.  
> **Kockázat:** ha az időjárás-előrejelzés téved, 6% többletkészlet marad.  
> **Bizonyosság:** közepes.

A játékos elfogadhatja, módosíthatja vagy felülírhatja. A rendszer naplózza a döntést, így a nap végén visszanézhető, az AI vagy az emberi felülírás volt-e jobb.

## 4.4 Élő áruház – „Most történik”

60–90 másodperces, gyorsítható szimuláció izometrikus áruházban.

Látható:

- vásárlók érkeznek;
- kosarat/kocsit vesznek;
- termékeket keresnek;
- polcok ürülnek;
- sor alakul ki a kasszánál;
- dolgozók töltenek;
- teherautó érkezik a raktárhoz;
- közel lejáró termékek villognak;
- készlethiány esetén vásárló távozik.

Beavatkozások:

- új kassza nyitása;
- raktári készlet polcra mozgatása;
- flash akció közel lejáró termékre;
- dolgozó átirányítása;
- önkiszolgáló kassza megnyitása;
- A/B akció leállítása, ha rosszul teljesít.

A HUD csak a lényeget mutatja:

- bevétel;
- elérhetőség;
- sorhossz;
- pazarlási kockázat;
- elégedettség;
- hátralévő idő.

## 4.5 Esti dashboard – „Mit tanultunk?”

A nap végén vezetői riport készül:

- bevétel és árrés;
- forecast vs actual grafikon;
- kategóriánkénti teljesítmény;
- készlethiányok;
- pazarlás kilogrammban és forintban;
- vásárlói elégedettség;
- A/B-teszt eredmény;
- modelldrift;
- adatminőségi incidensek;
- AI által generált insight.

Példa insight:

> A fagylalt-előrejelzés 4%-kal alulbecsülte a keresletet, de a készlethiányt a raktári utántöltés ellensúlyozta. A pékárunál a 20% kedvezmény növelte az eladást, viszont az árréscsökkenést nem kompenzálta teljesen.

## 4.6 Boardroom – „Mondd el közérthetően”

A vezetőség kérdést tesz fel. A játékos kiválasztja:

1. a helyes headline-t;
2. a megfelelő grafikont;
3. a következő lépést.

Példa:

> **Kérdés:** Miért nőtt a bevétel, miközben csökkent a nyereség?  
> **Helyes válasz:** Az akció növelte a volument, de az ár-elasticitás nem volt elég nagy az árrésveszteség ellensúlyozására.

Ez közvetlenül a prezentációs és kommunikációs készséget mutatja.

## 4.7 Fejlesztési fa – „Építsd ki a Data & AI platformot”

A napok között Data Pointok költhetők:

- **Data Quality Checks** – kevesebb hibás adat;
- **Feature Store** – jobb modellfeature-ök;
- **MLflow Tracking** – kísérletek összehasonlítása;
- **Drift Monitoring** – korábbi riasztás;
- **Auto Retraining** – automatikus újratanítás;
- **Store Manager App** – citizen development riasztások;
- **Real-time Inventory** – gyorsabb készletjel;
- **Executive Dashboard** – jobb prezentációs pont;
- **A/B Testing Platform** – megbízhatóbb kísérletek;
- **Demand Sensing** – időjárás és eseményjelek.

A fejlesztések nem csak számokat növelnek: új felületet, animációt és döntési lehetőséget nyitnak.

---

# 5. Hét napos kampányív

## 1. nap – Baseline Monday

Cél: megismerni az áruházat, az alapmodellt és a rendelést.  
Tanítás: forecast, készlet, elérhetőség.

## 2. nap – Rainy Tuesday

Eső, kevesebb vásárló, több online jellegű nagybevásárlás.  
Tanítás: időjárási feature, bizonytalanság.

## 3. nap – Promotion Wednesday

Akciós nap, ár-elasticitás, A/B-teszt indítása.  
Tanítás: regresszió, kísérlettervezés.

## 4. nap – Data Incident Thursday

Hiányzó és duplikált adatok, késő pipeline.  
Tanítás: adatminőség, Bronze/Silver/Gold, incidenskezelés.

## 5. nap – Heatwave Friday

Hőhullám, ital- és fagylaltkereslet-ugrás.  
Tanítás: külső feature-ök, készletallokáció.

## 6. nap – Competitor Saturday

Versenytárs akciója, modelldrift, vásárlói szegmensek eltérő viselkedése.  
Tanítás: drift, újratanítás, szegmentáció.

## 7. nap – Board Presentation Sunday

Záró nap és vezetői prezentáció.  
Tanítás: storytelling, üzleti hatás, következő pilot javaslata.

---

# 6. Szimulációs és ML-rendszer

## 6.1 Termékek

Induló MVP: 12 termék, 6 kategória.  
Teljes változat: 24 termék.

Kategóriák:

1. Friss zöldség és gyümölcs;
2. Pékáru;
3. Tejtermék;
4. Hús és felvágott;
5. Fagyasztott termékek;
6. Italok és snackek.

Minden termék attribútumai:

- alapkereslet;
- beszerzési ár;
- eladási ár;
- árrés;
- eltarthatóság;
- polckapacitás;
- rendelési átfutási idő;
- időjárás-érzékenység;
- akcióérzékenység;
- hétvégi hatás;
- helyettesítő termék;
- pazarlási költség.

## 6.2 Vásárlói szegmensek

- **Árérzékeny akcióvadász** – kuponra és kedvezményre reagál;
- **Családi nagybevásárló** – nagy kosár, hétvége;
- **Gyors bevásárló** – kevés termék, sorérzékeny;
- **Frissáru-rajongó** – minőség és elérhetőség fontos;
- **Kényelmi vásárló** – snack, ital, készétel;
- **Hűséges törzsvásárló** – stabil kosár, Lidl Plus jellegű viselkedés.

A szegmensek mögött klaszterezési nézet is van: a játékos látja, hogyan különülnek el kosárérték, látogatási gyakoriság és akcióérzékenység alapján.

## 6.3 Keresletgenerálás

A rejtett kereslet több tényezőből áll:

```text
demand =
  base_demand
  × weekday_effect
  × weather_effect
  × promotion_effect
  × price_elasticity_effect
  × payday_effect
  × event_effect
  × competitor_effect
  + noise
```

A játékos modellje ezt próbálja visszafejteni a rendelkezésre álló feature-ökből.

## 6.4 Modellek a játékban

### Idősoros előrejelzés

- naive;
- mozgóátlag;
- exponenciális simítás;
- lineáris regresszió feature-ökkel;
- fa-alapú modell szimulált/implementált változata.

### Regresszió

Ár-elasticitás becslése log-log modellben.

### Klasszifikáció

Készlethiány-kockázat logisztikus regresszióval:

- készletszint;
- előrejelzett kereslet;
- átfutási idő;
- akció;
- hét napja.

### Klaszterezés

Vásárlói szegmensek K-means jellegű csoportosítással.

### A/B-teszt

- kontroll és kezelt csoport;
- konverzió / kosárérték / árrés;
- mintaelemszám;
- p-érték;
- konfidenciaintervallum;
- figyelmeztetés, ha túl korai következtetést vonnál le.

### Drift

- előrejelzési hiba növekedése;
- feature-eloszlás változása;
- PSI jellegű indikátor;
- újratanítás vagy rollback döntése.

## 6.5 Determinisztikus működés

Seedelt véletlenszám-generátorral minden futás reprodukálható. Ez fontos:

- teszteléshez;
- hibakereséshez;
- interjún történő bemutatáshoz;
- A/B eredmények ellenőrizhetőségéhez.

---

# 7. Vizuális design

## 7.1 Art direction

**Stílus:** prémium izometrikus retail dioráma, tiszta vektoros formák, puha árnyékok, élénk, de nem gyerekes színek.

Nem fotorealisztikus. A cél az, hogy:

- mobilon is olvasható legyen;
- gyorsan betöltsön;
- minden asset egységes legyen;
- a dashboard és az áruház ugyanannak a terméknek tűnjön;
- a toborzó 5 másodperc alatt értse, mit lát.

## 7.2 Színpaletta

- **Lidl Blue:** `#0050AA`
- **Deep Navy:** `#003B7A`
- **Signal Yellow:** `#FFF200` / visszafogottabb felületi sárga: `#FCE300`
- **Lidl Red accent:** `#E30613`
- **Fresh Green:** `#00A651`
- **Warm Bakery:** `#F2A93B`
- **Frozen Cyan:** `#35B6E8`
- **Background:** `#F4F7FB`
- **Ink:** `#10233F`
- **Muted text:** `#5B6B82`
- **Success:** `#12805C`
- **Warning:** `#D97706`
- **Danger:** `#C81E1E`

Szabályok:

- sárga csak kiemelésre, árcédulára és CTA-ra;
- piros csak akcióra és kritikus riasztásra;
- kék a fő márka- és navigációs szín;
- zöld a frissesség és pozitív hatás jele;
- nem támaszkodunk kizárólag színre: ikon és felirat is jelzi az állapotot.

## 7.3 Tipográfia

- **Display:** Archivo Expanded / Inter Tight ExtraBold jellegű, tömör, magabiztos;
- **UI:** Inter vagy hasonló jól olvasható sans;
- **Számok:** tabular numbers, hogy a KPI-ok ne ugráljanak;
- **Árcédula:** extra bold, sárga háttér, sötétkék szöveg.

## 7.4 Formanyelv

- 16–24 px lekerekítés a kártyákon;
- 2:1 arányú izometrikus csempék;
- puha, rövid árnyékok;
- vastag, de nem rajzfilmes kontúrok;
- sárga árcédulák és akciós táblák;
- kék polc- és navigációs elemek;
- fehér dashboard-kártyák világos háttéren;
- sötétkék „Data Room” felületek a technikai nézetekhez.

## 7.5 Mozgás

- vásárlók sima útvonalmozgása;
- polcról levételkor termék „pop” animáció;
- kasszánál scanner villanás;
- teherautó érkezése és rakodás;
- közel lejáró termék pulzálása;
- dashboard számok count-up animációja;
- grafikonok rajzolódó vonala;
- modelldrift esetén finom piros perem és riasztókártya;
- győzelemkor sárga-kék konfetti, visszafogottan.

Minden animáció kikapcsolható / csökkenthető `prefers-reduced-motion` esetén.

## 7.6 Hang

Alapból némítva indul, egy kattintással kapcsolható:

- áruházi alapzaj;
- scanner beep;
- kosár/kocsi hang;
- teherautó érkezés;
- sikerjel;
- riasztás;
- dashboard átmenet.

A hang nem hordozhat kizárólagos információt.

---

# 8. Képernyők és UI

## 8.1 Landing

Tartalom:

- nagy izometrikus áruház key art;
- cím: **FRESH FORECAST**;
- alcím: *A Lidl Data & AI retail simulation*;
- gombok:
  - **Play Recruiter Mode – 3 min**
  - **Start Full Week**
  - **How it works**
  - **View code & notebook**
- kompetencia-chipek: Forecasting, SQL, Python, A/B Testing, Databricks Architecture;
- apró betűs jelölés: nem hivatalos portfóliókoncepció.

## 8.2 How it works

Három kártya:

1. **Predict** – előrejelzés és modellválasztás;
2. **Decide** – rendelés, ár, akció, személyzet;
3. **Learn** – dashboard, A/B-teszt, drift, prezentáció.

Alatta kompetenciatérkép a hirdetés alapján.

## 8.3 Morning Briefing

Bal oldalon eseménykártyák, jobb oldalon mini térkép és adatpipeline állapot.

## 8.4 Forecast Lab

- kategóriaválasztó;
- idősor grafikon;
- modellkártyák;
- feature kapcsolók;
- backtest KPI-ok;
- magyarázhatósági panel.

## 8.5 Decision Board

Kategóriakártyák csúszkákkal:

- rendelés;
- ár;
- akció;
- várható árrés;
- készlethiány-kockázat;
- pazarlási kockázat.

## 8.6 Store Simulation

Középen az izometrikus áruház, felül HUD, oldalt beavatkozási gombok, alul eseménynapló.

Mobilon az oldalsáv alsó action bar-rá alakul.

## 8.7 Evening Dashboard

Vezetői riport:

- KPI-kártyák;
- forecast vs actual;
- P&L waterfall;
- kategória heatmap;
- A/B-teszt;
- insight;
- következő napi javaslat.

## 8.8 Data Room / Behind the Scenes

Technikai nézet interjúztatóknak:

- Bronze/Silver/Gold architektúra;
- adatmodell;
- SQL-példa;
- Python-notebook link;
- modellkártyák;
- kísérletnapló;
- tesztlefedettség;
- GitHub repo;
- „implemented vs simulated” jelölések.

## 8.9 Final Presentation

- végső pontszám;
- hét nap grafikonjai;
- legjobb és legrosszabb döntés;
- AI vs human override összehasonlítás;
- következő pilot javaslata;
- eredménykártya letöltése;
- CV és GitHub linkek.

---

# 9. Asset-terv

Az assetek nem utólagos díszek. A játék olvashatósága és prémium érzete rajtuk múlik.

## 9.1 Asset-stílusbiblia

- izometrikus nézet, 2:1 csempearány;
- egységes fényirány: bal-felülről;
- puha árnyék minden objektum alatt;
- lekerekített formák;
- kevés, nagy színfolt;
- termékikonok kis méretben is felismerhetők;
- nincs valós márkacsomagolás, generikus termékek;
- Lidl-logo nem kerül minden assetre; a márkaérzet színből, árcédulából és áruházhangulatból jön;
- minden polcnak van tele / fél / kevés / üres állapota;
- minden karakternek van idle, walk, interact állapota.

## 9.2 Környezeti assetek

- padlócsempék: világos, sötét, akciós zóna, raktár;
- falak és üvegfelületek;
- bejárat automata ajtóval;
- ablakok;
- mennyezeti lámpák fényfoltjai;
- parkoló részlet;
- bevásárlókocsi-tároló;
- növény és kültéri tábla;
- raktárkapu;
- rakodórámpa.

## 9.3 Osztályok és bútorok

Hat osztály, osztályonként legalább három polcvariáns:

1. zöldség-gyümölcs láda és hűtőpult;
2. pékség polc és sütő;
3. tejtermék hűtő;
4. hús- és felvágottpult;
5. fagyasztóláda;
6. ital- és snackpolc.

További bútorok:

- akciós sziget;
- kasszapult;
- önkiszolgáló kassza;
- sorban álló korlát;
- árcédula-tartók;
- promóciós táblák;
- raktári polc;
- raklap;
- kézi emelő;
- targonca;
- irodai Data Room asztal monitorokkal.

## 9.4 Termékassetek

MVP-ben 12, teljesben 24 termékikon:

- banán;
- alma;
- paradicsom;
- saláta;
- croissant;
- kenyér;
- tej;
- sajt;
- joghurt;
- csirkemell;
- felvágott;
- tojás;
- fagyasztott pizza;
- fagylalt;
- borsó;
- ásványvíz;
- üdítő;
- kávé;
- csokoládé;
- chips;
- tészta;
- rizs;
- mosószer;
- papírtörlő.

Minden termékhez:

- ikon;
- polcon ismétlődő csomagolás;
- láda/doboz változat;
- közel lejáró jelölés;
- akciós árcédula;
- készlethiány állapot.

## 9.5 Karakterek

Vásárlói archetípusok:

- akcióvadász;
- családos vásárló gyerekkel;
- gyors bevásárló;
- idős törzsvásárló;
- fiatal kényelmi vásárló;
- sportos vásárló;
- irodai ebédvásárló;
- hétvégi nagybevásárló.

Dolgozók:

- pénztáros;
- polcfeltöltő;
- áruházvezető;
- raktáros;
- Data & AI Specialist avatar;
- vezetői prezentáció szereplői.

Animációk:

- idle;
- walk 4 irányban;
- kosár/kocsi tolása;
- termék levétele;
- fizetés;
- elégedett / elégedetlen reakció;
- sorban állás.

## 9.6 Járművek és logisztika

- Lidl-hangulatú, de generikus szállító teherautó;
- kis furgon;
- targonca;
- raklapemelő;
- bevásárlókocsi;
- bevásárlókosár;
- hűtős láda;
- kartondobozok.

## 9.7 Effekt- és állapotassetek

- készlethiány ikon;
- közel lejáró villogás;
- akciós csillag;
- elégedettség szív / figyelmeztetés;
- sorhossz indikátor;
- adatpipeline állapotjelzők;
- modelldrift riasztás;
- siker pipa;
- pénznyereség / veszteség jel;
- időjárás overlay: eső, napsütés, hőhullám;
- nappal-éjszaka fényváltás.

## 9.8 UI- és data-viz assetek

- 40 egységes vonalikon;
- KPI-kártyák;
- modellkártyák;
- feature kapcsolók;
- grafikonstílus: vonal, oszlop, waterfall, heatmap, konfidenciaintervallum;
- badge-ek és minősítések;
- eredménykártya sablon;
- loading képernyő;
- favicon;
- social share / OG kép;
- CV-be illeszthető QR-kódos demókártya.

## 9.9 Asset-gyártási folyamat

1. **Moodboard:** Lidl-színvilág, izometrikus retail játékok, dashboardok.
2. **Style tile:** egy polc, egy karakter, egy UI-kártya, egy árcédula.
3. **Key art:** landing képernyő kompozíciója.
4. **Greybox:** játszható áruház egyszerű formákkal.
5. **Final asset pass:** osztályok, termékek, karakterek.
6. **Animation pass:** vásárlók, dolgozók, teherautó, effektek.
7. **UI pass:** dashboard, grafikonok, ikonok.
8. **Optimization:** sprite atlas, WebP/SVG, lazy loading.
9. **QA:** mobil, desktop, színkontraszt, teljesítmény, screenshot-regresszió.

## 9.10 Asset-manifest és elnevezés

Minden asset bekerül egy manifestbe:

```text
dept_produce_shelf_full
dept_produce_shelf_half
dept_produce_shelf_low
dept_produce_shelf_empty
product_banana_icon
product_banana_crate
customer_family_walk_ne
staff_cashier_idle
vehicle_truck_side
ui_icon_forecast
fx_stockout_alert
```

A manifest tartalmazza:

- fájlnevet;
- méretet;
- kategóriát;
- állapotokat;
- licenc/forrás megjegyzést;
- optimalizált változatot;
- hiányzó asset esetén hibajelzést.

**Szabály:** nincs néma placeholder doboz. Hiányzó kötelező asset esetén a build figyelmeztet, és a hiány listázva van.

---

# 10. Technikai architektúra

## 10.1 Böngészős játék

Javasolt stack:

- **React + TypeScript + Vite** a felülethez;
- **PixiJS vagy Canvas** az izometrikus szimulációhoz;
- **SVG-alapú saját grafikonok** a könnyű, éles dashboardhoz;
- **Zustand vagy reducer-alapú state** a játékállapothoz;
- **Vitest** unit tesztekhez;
- **Playwright** smoke tesztekhez;
- **Vercel** deployhoz.

Teljesítménycél:

- első betöltés 3 MB alatt;
- 60 FPS desktopon, stabil 30+ FPS mobilon;
- 100 vásárlóagentig akadás nélkül;
- játék indítása regisztráció nélkül;
- Recruiter Mode egy kattintással.

## 10.2 Adat- és ML-réteg

A játék motorja külön modul:

```text
src/
  simulation/
    demandGenerator.ts
    customerAgents.ts
    inventory.ts
    pricing.ts
  models/
    forecast.ts
    elasticity.ts
    stockoutClassifier.ts
    segmentation.ts
    abTest.ts
    drift.ts
  data/
    products.ts
    events.ts
    scenarios.ts
  ui/
    briefing/
    forecastLab/
    store/
    dashboard/
    boardroom/
  assets/
    manifest.json
```

## 10.3 Python és SQL kísérőanyag

Repo külön mappában:

```text
notebooks/
  01_demand_forecasting.ipynb
  02_price_elasticity.ipynb
  03_ab_test_analysis.ipynb
sql/
  01_bronze_to_silver.sql
  02_daily_sales_gold.sql
  03_stockout_risk.sql
docs/
  architecture.md
  model_cards.md
  data_dictionary.md
```

A notebook bemutatja:

- pandas adatkezelést;
- NumPy számításokat;
- scikit-learn regressziót és klasszifikációt;
- idősoros validációt;
- A/B-tesztet;
- PySpark-ekvivalens átalakítást vagy Databricksre kész struktúrát.

## 10.4 Databricks-architektúra bemutatása

```text
POS / Inventory / Weather / Promotions
                ↓
        Bronze Delta tables
                ↓
   Data quality + deduplication
                ↓
        Silver curated tables
                ↓
 Feature Store + Gold aggregates
                ↓
 Forecast / Elasticity / Stockout models
                ↓
 MLflow tracking + drift monitoring
                ↓
 Dashboard + Store Manager App + Alerts
```

A játék Data Room képernyője ezt animált pipeline-ként mutatja, állapotokkal:

- queued;
- running;
- success;
- warning;
- failed;
- retry.

## 10.5 Tesztelés

- keresletgenerátor determinisztikus tesztje;
- forecast metrikák tesztje;
- A/B p-érték tesztje;
- készlet- és pazarlásszámítás tesztje;
- pontozási rendszer tesztje;
- asset-manifest validáció;
- mobil és desktop screenshot QA;
- accessibility ellenőrzés.

---

# 11. MVP a holnapi jelentkezéshez

A teljes hét napos játék szép cél, de a jelentkezéshez először egy hibátlan, gyors demó kell.

## Kötelező MVP

- landing oldal Recruiter Mode-dal;
- 1 áruház, izometrikus nézet;
- 6 osztály, 12 termék;
- 3 játéknap gyorsított kampány;
- reggeli briefing;
- forecast lab 3 modellel;
- rendelési és akciódöntés;
- élő vásárlószimuláció;
- esti dashboard;
- A/B-teszt eredmény;
- egy adatminőségi incidens;
- egy modelldrift esemény;
- záró prezentációs kérdés;
- How it works / kompetenciatérkép;
- GitHub repo és Python-notebook váz;
- Vercel deploy;
- mobilbarát felület.

## Halasztható

- teljes 7 nap;
- 24 termék;
- komplex karakteranimáció;
- hang;
- leaderboard;
- több áruház;
- teljes fejlesztési fa;
- mentés és folytatás;
- több nyelv.

## Minőségi kapu

Nem küldjük el a linket, amíg:

- a Recruiter Mode végigjátszható hiba nélkül;
- mobilon nem csúszik szét;
- minden grafikon feliratozott;
- nincs placeholder asset;
- a „nem hivatalos portfóliókoncepció” jelölés szerepel;
- a kód és a notebook megnyitható;
- a CV-ben szereplő állítások összhangban vannak a demóval.

---

# 12. Jelentkezési csomag

## 12.1 CV-be illeszthető bullet

> Built **Fresh Forecast**, an interactive retail Data & AI simulation demonstrating demand forecasting, price-elasticity modelling, stockout-risk classification, A/B testing, data-quality handling and executive dashboarding in an FMCG context. Includes a playable web demo, Python notebook and SQL data model.

Csak akkor használjuk, ha a demó és a notebook valóban elkészül.

## 12.2 Motivációs levél / jelentkezési üzenet magja

> A pozícióban különösen az vonz, hogy a Data & AI nem öncélú modellezés, hanem mérhető üzleti hatás: elérhetőség, pazarláscsökkentés, árrés és vásárlói élmény. Ennek bemutatására készítettem egy rövid, játszható retail szimulációt, amelyben a kereslet-előrejelzés, az A/B-teszt, az adatminőség és a vezetői dashboard egy end-to-end folyamatként jelenik meg.

## 12.3 90 másodperces demóvideó forgatókönyve

- **0–10 mp:** probléma – üres polc vagy pazarlás;
- **10–25 mp:** forecast lab és modellválasztás;
- **25–45 mp:** döntés és élő áruház;
- **45–65 mp:** dashboard, A/B-teszt, drift;
- **65–80 mp:** Data Room, Python/SQL/Databricks architektúra;
- **80–90 mp:** záró üzenet és kompetenciatérkép.

## 12.4 Interjúbeszélgetési pontok

- Miért nem elég a MAPE optimalizálása frissárunál?
- Hogyan kezeled az adatminőségi hibát éles pipeline-ban?
- Mikor állítanál le egy A/B-tesztet?
- Hogyan magyarázod el a modell bizonytalanságát áruházvezetőnek?
- Hogyan monitoroznád a driftet Databricksben?
- Melyik döntést automatizálnád, és melyik maradjon emberi jóváhagyáshoz kötve?
- Hogyan mérnéd a pilot üzleti hatását kontrolláruházakkal?

---

# 13. Kockázatok és ellenszerek

## „Ez csak egy játék, nem komoly Data Science”

Ellenszer: valódi modellek, notebook, SQL, tesztek, modellkártyák, kompetenciatérkép.

## „Túl sokáig tart kipróbálni”

Ellenszer: 3 perces Recruiter Mode, nincs regisztráció, azonnali indítás.

## „A Lidl márkáját használja engedély nélkül”

Ellenszer: nem hivatalos portfóliójelölés, generikus termékek, visszafogott logo-használat, nincs megtévesztő állítás.

## „Databricks-tapasztalatot claimel, pedig nincs”

Ellenszer: implemented / simulated / production design jelölések, őszinte CV.

## „Szép, de nem játszható”

Ellenszer: greybox teszt assetek előtt, kevés döntés, világos cél, gyors visszajelzés.

## „Játszható, de csúnya”

Ellenszer: style tile, egységes assetbiblia, key art, screenshot QA.

---

# 14. Javasolt munkarend ma 19 órától

## 19:00–19:30 – Döntés és scope

- MVP véglegesítése;
- CV és tapasztalatok áttekintése;
- claim-térkép: mit tudunk őszintén állítani.

## 19:30–20:15 – Style tile és assetirány

- színpaletta;
- áruház kompozíció;
- polc, karakter, UI-kártya minták;
- landing key art iránya.

## 20:15–21:30 – Greybox gameplay

- áruház alaprajz;
- vásárlómozgás;
- polcállapotok;
- HUD;
- napfázisok.

## 21:30–22:30 – Adat- és ML-motor

- termékek;
- keresletgenerátor;
- forecast;
- A/B-teszt;
- pontozás.

## 22:30–23:15 – Dashboard és Data Room

- esti riport;
- grafikonok;
- kompetenciatérkép;
- architektúra nézet.

## 23:15–00:00 – Polish és deploy

- assetcsere;
- mobil QA;
- Vercel;
- GitHub;
- demólink ellenőrzése.

## Holnap reggel

- CV frissítése;
- motivációs üzenet;
- 90 másodperces videó vagy GIF;
- jelentkezés beküldése;
- interjú Q&A felkészülés.

---

# 15. Nyitott kérdések Lászlóhoz

1. Van friss CV-d, amit át tudunk nézni?
2. Melyik technológiákban van valódi tapasztalatod: Python, SQL, Databricks, GCP, PySpark, scikit-learn?
3. Van felsőfokú végzettséged, és milyen területen?
4. Angolul és németül milyen szinten beszélsz valójában?
5. Van FMCG / kereskedelmi tapasztalatod?
6. A játék felülete angol legyen elsődlegesen, magyar nyelvváltóval?
7. 19 órakor kezdjük az építést, vagy már most indítsam az MVP-t?

---

# 16. Végső ajánlás

A legerősebb irány a **Fresh Forecast**:

- Lidl-profilba illik;
- FMCG-specifikus;
- minden hirdetési követelményt mechanikává fordít;
- szép izometrikus assetekkel prémium portfóliódarab lehet;
- 3 perc alatt is érthető;
- technikai mélyfúrásra is lehetőséget ad;
- nem csak játék, hanem bizonyíték arra, hogyan gondolkodsz Data & AI Specialistként.
