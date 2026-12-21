# Fresh Forecast · Péntek, 16:00

Unofficial portfolio demonstration. No retailer system, workforce record, or live store result is connected. The embedded example is part of the existing pilot screens; it is not a second application.

## Run it

From a clean checkout with Python 3 and a current browser:

    python3 game/tools/unpack_assets.py
    python3 -m http.server 8792 --bind 127.0.0.1 --directory game

Open http://127.0.0.1:8792/ → **Play Recruiter Mode** → Morning briefing → **Forecast Lab** (shop, catchment and quarter-hour load) → **Decision board** (staffing alternatives, baskets and JSON evidence). The static server exercises the site and client-side fallback, not Vercel functions. Existing Recruiter Mode and the full pilot remain available. On a static server the external signals can use seeded fallback; the decision lab does not require network data.

## Included in this release

- The 3D checkout only records a served basket after staffed scans and payment complete. The shown-day simulation does not write into the separate sandbox ledger. A till that closes with a waiting customer does not automatically reroute that customer in this change.
- The homepage no longer displays decorative random sales as a live KPI. A source badge distinguishes the external feeds and their seeded fallbacks.
- The server's daily 12-SKU model rejects unsupported checkout and A/B switches instead of accepting and ignoring them. The 501-row browser catalogue and standalone A/B model remain separate.
- A decision lab compares three alternatives with the same seed and exogenous arrivals, shows P90 wait, requested shelf availability and contribution, and exposes basket grain, small-cell-suppressed co-occurrence and one local JSON receipt. Stale data and unavailable staffing qualifications can yield HOLD, not a null KPI rendered as zero.
- The companion POS warehouse sample preserves receipt and line identities, separates category spend from full-basket aggregates, and hardens time boundaries in the stockout analysis. Spark/Delta migration and a genuine Databricks run are not included. Read the migration prerequisites in the SQL source.

## Verification

    node --test game/tests/*.test.mjs
    node repo/integrations/tests/run-tests.mjs
    python3 -m unittest discover -s repo/notebooks -p test_data_integrity.py

The browser QA uses Playwright and a Chromium executable, installed only in the QA environment:

    CHROMIUM_PATH=/path/to/chromium FF_TEST_ORIGIN=http://127.0.0.1:8792/ node game/tests/decision-lab-browser.mjs

The browser QA starts the existing pilot on two viewport sizes, chooses a store in Forecast Lab, compares policies in Decision board, exports a receipt, verifies blocked states and returns to Forecast Lab. The shop selection is shared between those panels until page reload; it does not change the main pilot state. It blocks external requests to keep the rehearsal reproducible. It is not a claim about all browsers, CDN caches or production routing.

## Deliberate limits

The catchments and schedules are illustrative inputs, not EarthSynapse/Effectime connections. The product substitutions are fixture rules, not Macrovia personal data. The JSON is model provenance inspired by DataTrail, not a hosted lineage service. No real-world ROI, deployed geographic model, operational promotion experiment, real workforce integration or production Databricks job is claimed. The multi-store estimation work, premium rollout, month-end study and remaining master-plan modules are subsequent work.

## Boltok egymás mellett és prémiumválaszték-pilot

- **Forecast Lab:** válassz két mintaboltot. A negyedórás P90 oszlopok közös, nulláról induló látogatószám-skálát használnak. A két kártya ugyanazt a kasszabeavatkozást hasonlítja az adott bolt saját alapműszakához. Az egyetlen szimulációból kapott soridő nem mért lokációhatás. Elégtelen készlet vagy jogosultság esetén csak a kijelölt példaforgalom látható, nincs operatív javaslat.
- **Decision board → Prémiumtermék-pilot:** futtasd le a standard és a kibővített választék összehasonlítását, vagy a placebót. Változtasd a profil feltételezéseit; a rossz adatfedettséget és a szűk polckapacitást a program eltérő indokkal állítja meg. Csak az utoljára lefuttatott próba jelenik meg a **Boardroom review** meglévő képernyőjén; az eredeti játékdöntések, mentések és pontozás változatlanok.
- **Módszertan:** a visszajátszható szintetikus modell két hipotetikus boltot párosít naponként, közös napi kategória-keresleti alappal. A napi teszt–kontroll hozzájáruláskülönbségek átlaga Ft/látogató. Ez a nevező a nem vásárlókat is megtartja. A sáv a napi páros különbségek standard hibájának 2,45-szerese; illusztráció, nem valós vagy formálisan kalibrált konfidenciaintervallum. A kihelyezési költség, az átváltás és a selejt külön szerepel; valódi bővítés előtt párosítási, randomizációs, készlet- és driftellenőrzés kell.
- **Adatbizonyíték:** a JSON neve tartalmazza a mintaboltot, a műszaktervet, a magot és a forgatókönyv verzióját. A warehouse SQL-ben a részlegesen hibás nyugta megmaradt valid sorai termékszintű számláláshoz elérhetők, de jelöltek és nem kerülnek a teljes kosárérték aggregátumba. A portábilis SQLite teszt ezt és az eltérő bolti nyugtaazonosítók szeparációját ellenőrzi; Spark/Delta éles futás nincs igazolva.

## Hó végi kosárérték és promóció

A Forecast Lab három determinisztikus mintaboltja a teljes, fizetett nyugták
átlagos kosárértékét hasonlítja össze. A budapesti naptár szerint az utolsó
három nap a hó végétől számolt 0–2 nap (a referenciához a 4–14. nap, azaz
3–13 napos eltérés tartozik). A nyers átlag a nyugták arányát követi; a másik
nézet ugyanazt az 50–50%-os hétköznap/hétvége súlyt használja mindkét ablakra.
FF-07: 3700 → 3300 Ft nyersen, 3500 → 3500 Ft egységesített összetétellel.
FF-12: az összevethető eltérés is −200 Ft. FF-19: hiányzik egy réteg, ezért
nincs átlag vagy javaslat. A hiányzó belépésszám nem nulla konverzió.
Az illusztratív rétegezés nem helyettesíti a valós dátum-, ünnepnap-,
nyitvatartás-, promóció-, készlethiány- és nyugtalefedettség-kontrollokat.

A Decision board külön mutatja a promóció gazdasági következményét, a
Boardroom pedig a munkamenetben lefuttatott próba eredményét és JSON-ját.
Csak az összevethető mintában megmaradt jelzéshez érhető el a számpélda:
100 × 300 Ft kontra 120 × 220 Ft − 500 Ft = 30 000 Ft kontra 25 900 Ft,
azonos modellezett kitettséggel. Az egységfedezet már nettó a kedvezmény
után. A fedezeti pont 139 darab. Ez nem igazolja vagy méri a promóció
okozati hatását. Valós bevezetés előtt boltonként vagy előre kiosztott
bolti idősávok szerint randomizált, no-offer kontrollos pilot szükséges;
a statisztikai bizonytalanságot a kiosztás egységén kell kezelni, és az
áthúzódó hatásokra, készletre és más promóciókra is figyelni kell.
Lokációból sem életkort, sem jövedelmet, sem bérnapot nem következtetünk.

A prémiumtermék-pilot elérhetősége az igényelt és teljesített szintetikus
egységek aránya, nem a polcon töltött idő százaléka. A szűk profilban
216/278 egység teljesül (10/21 napon volt hiány); a HOLD változatlan.
