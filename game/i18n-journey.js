/* Journey, forecast, decision board, store operations and results. Source keys are presentation strings, never simulation IDs. */
(function () {
  'use strict';
  var copy = `
Briefing|Napi eligazítás|Tagesbriefing
Forecast Lab|Előrejelzés|Absatzprognose
Decisions|Döntések|Entscheidungen
LÉDA Live Store|LÉDA üzletszimuláció|LÉDA-Marktsimulation
Dashboard|Eredmények|Ergebnisse
Boardroom|Vezetői értékelés|Auswertung mit der Geschäftsleitung
Monday|hétfő|Montag
Tuesday|kedd|Dienstag
Wednesday|szerda|Mittwoch
Thursday|csütörtök|Donnerstag
Friday|péntek|Freitag
Saturday|szombat|Samstag
Sunday|vasárnap|Sonntag
Baseline & promotion launch|Az akció első napja|Vergleichstag und Aktionsstart
Data quality incident|Adatminőségi incidens|Störung der Datenqualität
Heatwave, competitor, drift|Hőhullám, versenytársi akció és romló előrejelzés|Hitzewelle, Konkurrenzaktion und Modelldrift
Sunny|napos|sonnig
Rain|eső|Regen
Heatwave|hőhullám|Hitzewelle
Forecast|Előrejelzés|Prognose
Promotion|Akció|Aktion
Data pipeline|Adatfeldolgozás|Datenpipeline
Weather|Időjárás|Wetter
Incident|Incidens|Störung
Decision|Döntés|Entscheidung
Competitor|Versenytárs|Wettbewerber
Drift|A modell eltérése|Modelldrift
Baseline Monday|Hétfői kiinduló helyzet|Ausgangslage am Montag
Promotion week opens|Indul az akciós hét|Die Aktionswoche beginnt
Pipeline healthy|Az adatfeldolgozás rendben lefutott|Die Datenpipeline lief fehlerfrei
Rainy Thursday|Esős csütörtök|Regnerischer Donnerstag
POS incident in Bronze|Hibás pénztári adatok|Kassendatenfehler in der Bronze-Schicht
Your call|Döntsd el, melyik megoldást választod|Du entscheidest über das Vorgehen
Friday heatwave|Pénteki hőhullám|Hitzewelle am Freitag
Competitor promotion|Versenytársi akció|Aktion eines Wettbewerbers
Model drift alert|Riasztás: megváltozott a kereslet mintázata|Alarm: Die Nachfragemuster haben sich verändert
Monday baseline: the pilot starts as promotion week opens.|Hétfőn indul a próba és vele együtt az akciós hét.|Der Pilot startet am Montag, zeitgleich mit der Aktionswoche.
Missing and duplicated POS data in the morning pipeline.|A reggeli adatfeldolgozás során hiányzó és ismétlődő pénztári tételeket találtunk.|In der morgendlichen Datenverarbeitung fehlen Kassendaten; andere liegen doppelt vor.
34°C, payday, a competitor promotion — and the model is drifting.|34 °C-os hőhullám, fizetésnap és versenytársi akció: a korábbi modell egyre pontatlanabb.|34 °C, Zahltag und eine Konkurrenzaktion: Das Modell bildet die Nachfrage immer schlechter ab.
21°C and sunny. Monday footfall sits below the weekly average — a naive “yesterday = today” model over-forecasts after Sunday.|Napos idő, 21 °C. Hétfőn a heti átlagnál kevesebben jönnek. A vasárnapi értéket változatlanul továbbvivő modell ezért túlbecsüli a keresletet.|Sonnig bei 21 °C. Am Montag kommen weniger Menschen als im Wochenschnitt. Wer den Sonntagswert unverändert übernimmt, überschätzt die Nachfrage.
Several categories go on offer. Price elasticity and promo visibility move demand together — keep both features on in the Forecast Lab.|Több termékkategóriában indul akció. A kedvezmény és a termékek kihelyezése egyaránt hat a keresletre; az előrejelzésben mindkettővel számolj.|Mehrere Warengruppen sind im Angebot. Preis und Sichtbarkeit der Aktion wirken zusammen. Berücksichtige beides in der Prognose.
Bronze → Silver → Gold completed cleanly; data freshness 05:40. Today the model takes centre stage.|A Bronze, Silver és Gold réteg feldolgozása hibátlanul lefutott. Az adatok 05:40-kor frissültek; ma az előrejelzésen van a hangsúly.|Bronze, Silver und Gold wurden fehlerfrei verarbeitet. Die Daten sind von 05:40 Uhr; heute steht die Prognose im Mittelpunkt.
17°C and rain: fewer impulse trips, cold-drinks demand softens. The weather feature earns its keep today.|Eső, 17 °C: kevesebb a spontán bevásárlás, és visszaesik a hideg italok kereslete. Ma számít az időjárás az előrejelzésben.|Regen bei 17 °C: Es gibt weniger spontane Einkäufe, und die Nachfrage nach Kaltgetränken sinkt. Das Wetter ist heute für die Prognose relevant.
About 18% of yesterday’s transactions are missing and ~6% arrived duplicated from one checkout. Train on this and the forecast is biased.|A tegnapi tranzakciók mintegy 18%-a hiányzik, és az egyik pénztárból körülbelül 6% duplán érkezett be. Ha így tanítod a modellt, torzul az előrejelzés.|Rund 18 % der gestrigen Transaktionen fehlen, und etwa 6 % sind aus einer Kasse doppelt eingegangen. Ein Training auf diesen Daten verzerrt die Prognose.
Quarantine and dedupe, impute, roll back, or use raw data? The choice shows up in forecast accuracy and in your score.|Különítsd el a hibás adatokat és szűrd ki a duplikációkat, pótold a hiányokat, állj vissza egy korábbi verzióra, vagy használd a nyers adatokat. A döntés hat a pontosságra és a pontszámra is.|Fehlerhafte Daten isolieren und Dubletten entfernen, Lücken auffüllen, zur Vorversion zurückkehren oder Rohdaten verwenden? Die Wahl beeinflusst Prognosegüte und Punktzahl.
34°C expected. Water, cola and ice cream surge; bakery and frozen pizza soften. Payday and a running race add footfall.|34 °C várható. A víz, a kóla és a fagylalt kereslete megugrik, a pékárué és a fagyasztott pizzáé visszaesik. A fizetésnap és a futóverseny is növeli a látogatószámot.|Es werden 34 °C erwartet. Wasser, Cola und Speiseeis sind stärker gefragt, Backwaren und Tiefkühlpizza weniger. Zahltag und Laufveranstaltung bringen mehr Kundschaft.
A nearby rival launched a major offer today. Price-sensitive categories will leak volume unless you respond.|Egy közeli versenytárs ma nagy akciót indított. Ha nem reagálsz, az árérzékeny kategóriákban visszaeshet az eladott mennyiség.|Ein Wettbewerber in der Nähe startet heute eine große Aktion. Ohne Gegenmaßnahme kann der Absatz in preissensiblen Warengruppen sinken.
Feature distribution shifted (PSI ≈ 0.32): shopper behaviour no longer matches the training data. Retrain, roll back, or add safety stock?|A PSI 0,32 körül jár: a kereslet eltér attól, amire a modellt betanítottuk. Mit tennél: kipróbálnád az újratanítást, visszaállnál egy korábbi verzióra, vagy növelnéd a biztonsági készletet?|Die Verteilung der Eingangsmerkmale hat sich verschoben (PSI ≈ 0,32). Das Kaufverhalten weicht von den Trainingsdaten ab. Neu trainieren, zur Vorversion zurückkehren oder Sicherheitsbestand aufbauen?
City running race nearby|városi futóverseny a közelben|Stadtlauf in der Nähe
Quarantine + dedupe + rerun|Hibás adatok elkülönítése, ismétlődések kiszűrése, újrafeldolgozás|Isolieren, Dubletten entfernen und erneut verarbeiten
Impute missing values with medians|Hiányzó értékek pótlása mediánnal|Fehlende Werte durch Mediane ersetzen
Roll back to previous data version|Visszaállás az előző adatverzióra|Auf die vorherige Datenversion zurückgehen
Drop the faulty day entirely|A hibás nap teljes kihagyása|Den fehlerhaften Tag vollständig ausschließen
Use raw data unchanged|Nyers adatok használata változtatás nélkül|Rohdaten unverändert verwenden
Retrain on recent data|Újratanítás friss adatokon|Mit aktuellen Daten neu trainieren
Safety stock + manual override|Biztonsági készlet és kézi módosítás|Sicherheitsbestand und manuelle Anpassung
Roll back to previous model version|Visszaállás az előző modellverzióra|Auf die vorherige Modellversion zurückgehen
Wait for more data|Várakozás további adatokra|Auf weitere Daten warten
Ignore the alert|A riasztás figyelmen kívül hagyása|Alarm ignorieren
Isolate the faulty load, deduplicate on transaction ID, backfill the gap from checkout journals, rerun Silver→Gold. Slowest, cleanest.|Különítsd el a hibás betöltést, szűrd a duplikációkat tranzakcióazonosító szerint, pótold a hiányt a pénztárnaplókból, majd futtasd újra a Silver és Gold réteget. Ez a leglassabb, de a legtisztább megoldás.|Fehlerhaften Import isolieren, anhand der Transaktions-ID bereinigen, Lücken aus den Kassenjournalen auffüllen und Silver und Gold erneut verarbeiten. Das dauert am längsten, liefert aber die saubersten Daten.
Fast, but it fabricates demand patterns and hides the root cause from the store team.|Gyors, de mesterséges keresleti mintázatot hoz létre, és elfedi az üzleti csapat elől a hiba okát.|Geht schnell, erzeugt aber künstliche Nachfragemuster und verdeckt die Ursache für das Marktteam.
Safe and auditable, but yesterday’s real signal is lost for today’s forecast.|Biztonságos és visszakövethető, de a mai előrejelzésből kimaradnak a tegnapi adatok.|Sicher und nachvollziehbar, aber der gestrige Absatz fließt nicht in die heutige Prognose ein.
Simple, yet throws away a full day of training signal before a promotion week.|Egyszerű, de az akciós hét előtt egy teljes nap adata kiesik a tanításból.|Einfach, aber unmittelbar vor der Aktionswoche fällt ein voller Trainingstag weg.
Duplicates inflate demand; the order proposal will over-order fresh lines.|A duplikációk feljebb húzzák a keresletet, így a modell túl sok frissárut rendelne.|Dubletten blähen die Nachfrage auf. Der Bestellvorschlag fällt bei Frischeartikeln zu hoch aus.
Refit with the last 14 days weighted up, validate on yesterday, promote via MLflow if MAPE improves.|Tanítsd újra a modellt az utolsó 14 nap nagyobb súlyával. Ellenőrizd a tegnapi adatokon, és ha csökken a MAPE, léptesd elő az MLflow-ban.|Bei der Neuschätzung die letzten 14 Tage stärker gewichten und mit den gestrigen Daten validieren. Bei niedrigerem MAPE das Modell über MLflow freigeben.
Raise cover on chilled and drinks and override the proposal by hand. Protects availability, costs waste.|Növeld a hűtött termékek és az italok készletfedezetét, és módosítsd kézzel a javaslatot. Javulhat az elérhetőség, de nőhet a selejt.|Erhöhe die Reichweite für Kühlware und Getränke und passe den Vorschlag manuell an. Das schützt die Verfügbarkeit, kann aber die Abschriften erhöhen.
Known behaviour, but the old model knows even less about heatwave demand.|A korábbi modell működését ismerjük, de a hőhullám okozta keresletváltozásra még kevésbé felkészült.|Bekanntes Verhalten, aber das ältere Modell bildet die Nachfrage bei Hitze noch schlechter ab.
Drift rarely heals itself during a heatwave; bias keeps compounding.|Hőhullám idején az eltérés ritkán szűnik meg magától, a torzítás tovább nőhet.|Bei einer Hitzewelle verschwindet Drift selten von selbst. Die systematische Abweichung kann sich verstärken.
The dashboard stays green until shelves empty. Leadership will ask why.|A kijelző zöld maradhat, miközben a polcok kiürülnek. Ezt később meg kell magyarázni a vezetésnek.|Die Anzeige kann grün bleiben, während die Regale leer werden. Spätestens dann fragt die Geschäftsleitung nach.
Nothing to undo.|Nincs visszavonható módosítás.|Keine Änderung zum Rückgängigmachen.
Dismiss notification|Értesítés bezárása|Hinweis schließen
Daily missions|Napi célok|Tagesziele
Difficulty:|Nehézség:|Schwierigkeitsgrad:
Read today's signals and resolve the incident|Nézd át a napi körülményeket, és dönts az esetleges adat- vagy biztonsági hibáról|Lies die Tagesinformationen und bearbeite die Störung
Compare models and pick the forecast|Hasonlítsd össze a modelleket és válassz előrejelzést|Vergleiche die Modelle und wähle eine Prognose
Set orders, prices and checkouts|Állítsd be a rendelést, az árakat és a pénztárakat|Lege Bestellungen, Preise und Kassenbesetzung fest
Watch the day play out in the 3D store|Kövesd a műszak alakulását a 3D üzletben|Verfolge den Tag im 3D-Markt
Profit, availability, waste and A/B result|Nyereség, áruelérhetőség, selejt és az A/B teszt eredménye|Gewinn, Warenverfügbarkeit, Abschriften und Ergebnis des A/B-Tests
Present the headline to leadership|Foglald össze a fő tanulságot a vezetésnek|Fasse die wichtigste Erkenntnis für die Geschäftsleitung zusammen
Pilot steps — completed steps are clickable|A próba lépései. A kész lépésekre visszaléphetsz.|Pilotschritte: Abgeschlossene Schritte lassen sich wieder öffnen.
Morning briefing · LÉDA Budapest pilot store|Reggeli eligazítás · budapesti LÉDA-üzlet|Morgenbriefing · Budapester LÉDA-Testmarkt
Checkout slowdown expected|Lassulás várható a pénztárnál|Mit längeren Wartezeiten an der Kasse rechnen
One till is running degraded today: queues will be longer and satisfaction harder to protect. Consider an extra checkout on the Decision Board.|Az egyik pénztár ma lassabban működik. Hosszabb sorok és elégedetlenebb vásárlók várhatók. Fontold meg egy további pénztár megnyitását a döntési oldalon.|Eine Kasse arbeitet heute langsamer. Das verlängert die Wartezeit und belastet die Kundenzufriedenheit. Prüfe im Entscheidungsbereich, ob du eine weitere Kasse öffnest.
✦ Not sure? The AI Copilot can diagnose this with real tool calls.|✦ Bizonytalan vagy? A döntéstámogató a próba adataiból segít feltárni az okot.|✦ Noch unsicher? Der Entscheidungsassistent untersucht die Ursache anhand der Simulationsdaten.
Ask the Copilot|Kérdezd a döntéstámogatót|Entscheidungsassistenten fragen
Live signals · Budapest|Külső adatok · Budapest|Externe Signale · Budapest
Loading Open-Meteo weather, HU holidays and EUR/HUF (keyless APIs)…|Időjárás, magyar munkaszüneti napok és EUR/HUF árfolyam betöltése…|Wetter, ungarische Feiertage und EUR/HUF-Wechselkurs werden geladen…
Today’s objective|A mai cél|Tagesziel
Protect availability on fresh lines, keep waste under control, and beat the forecast baseline. Scoring: operations 85% (profit, availability, waste, satisfaction, forecast, presentation) + security incidents 15%.|Legyen elég frissáru a polcon, maradjon alacsony a selejt, és teljesíts jobban az alap-előrejelzésnél. Pontozás: üzletmenet 85% (nyereség, elérhetőség, selejt, elégedettség, előrejelzés, bemutatás), biztonsági incidensek 15%.|Sorge für verfügbare Frischeware und wenig Abschriften, und übertriff die Vergleichsprognose. Bewertung: Marktleistung 85 % (Gewinn, Verfügbarkeit, Abschriften, Zufriedenheit, Prognose, Präsentation), Sicherheitsvorfälle 15 %.
Conditions:|Körülmények:|Rahmenbedingungen:
Step 1 of 6 — understand the day before you model it.|1. lépés a 6-ból: nézd át a körülményeket, mielőtt előrejelzést készítesz.|Schritt 1 von 6: Prüfe die Ausgangslage, bevor du die Prognose erstellst.
A decision is required above before the Forecast Lab unlocks.|Az előrejelzéshez előbb válassz a fenti lehetőségek közül.|Wähle oben eine Option, um die Absatzprognose zu öffnen.
Open Forecast Lab →|Tovább az előrejelzéshez →|Zur Absatzprognose →
🛡 Handle the security alert first|🛡 Először kezeld a biztonsági riasztást|🛡 Zuerst den Sicherheitsalarm bearbeiten
Weekday|A hét napja|Wochentag
Day of week, seasonality|Heti keresleti mintázat|Wöchentliche Nachfragemuster
Temperature, heatwave|Hőmérséklet, hőhullám|Temperatur und Hitzewelle
Price & flyer offers|Árak és akciós újság|Preise und Prospektangebote
Price level|Árszint|Preisniveau
Shelf price vs baseline|Polci ár a kiinduló árhoz képest|Regalpreis im Vergleich zum Ausgangspreis
Payday|Fizetésnap|Zahltag
Month-end effect|Hó végi hatás|Monatsendeffekt
Local event|Helyi esemény|Lokale Veranstaltung
Budapest events & footfall|Budapesti rendezvények és látogatószám|Veranstaltungen und Kundenfrequenz in Budapest
Naive|Naiv modell|Naives Modell
Last observed value|Az utolsó megfigyelt érték|Letzter beobachteter Wert
Moving average|Mozgóátlag|Gleitender Durchschnitt
Last 7 days|Az utolsó 7 nap|Letzte 7 Tage
Regression|Regresszió|Regression
OLS with selected features|Lineáris regresszió a kiválasztott változókkal|Lineare Regression mit ausgewählten Merkmalen
Demand|Keresleti|Erwartete
forecast|előrejelzés|Nachfrage
Three real models, backtested on the last 7 days. Toggle features and watch MAPE respond — the lowest-MAPE model is not always the most profitable one for fresh lines.|Válassz három modell közül, és hasonlítsd össze a hibájukat az utolsó hét nap alapján. Kapcsold ki vagy be a bemeneti változókat: jól látszik, mi javít az előrejelzésen. A legkisebb hiba nem mindig jelenti a legjobb eredményt a frissárunál.|Vergleiche drei Modelle anhand der letzten sieben Tage. Schalte Eingangsmerkmale ein oder aus und prüfe, welche die Prognose verbessern. Der kleinste Fehler liefert bei Frischeartikeln nicht immer das beste wirtschaftliche Ergebnis.
Products · 12 SKUs|Termékek · 12 cikkszám|Artikel · 12 SKUs
Actual|Tényleges|Ist-Wert
Confidence band|Bizonytalansági sáv|Unsicherheitsband
Model|Modell|Modell
Backtest MAPE|MAPE a tesztidőszakon|MAPE im Rücktest
Bias|Szisztematikus eltérés|Systematische Abweichung
Best MAPE|Legalacsonyabb MAPE|Niedrigster MAPE
Model comparison|Modellek összehasonlítása|Modellvergleich
Selected|Kiválasztva|Ausgewählt
Stockout risk|Készlethiány kockázata|Risiko eines Fehlbestands
Feature inputs|Bemeneti változók|Eingangsmerkmale
Features affect the regression model. Switch weather off on a heatwave day and compare MAPE — that is feature value, made visible.|A bemeneti változók a regressziós modellre hatnak. Hőhullám idején kapcsold ki az időjárást, majd nézd meg, hogyan változik a MAPE.|Die Merkmale wirken auf das Regressionsmodell. Schalte während der Hitzewelle das Wetter aus und vergleiche den MAPE.
28 days ago|28 nappal ezelőtt|Vor 28 Tagen
yesterday|tegnap|gestern
Recommendation: order|Javasolt rendelés:|Bestellvorschlag:
✦ Explain with Copilot|✦ Kérj magyarázatot|✦ Prognose erklären lassen
Apply & open decision board →|Javaslat átvétele és tovább a döntésekhez →|Vorschlag übernehmen und weiter →
Orders, prices|Rendelés, árak|Bestellungen, Preise
& staffing|és létszám|und Personal
AI proposes, you decide. Overrides are logged — tonight we compare your call against the model baseline.|A modell rendelést javasol, de te állítod be a végleges mennyiségeket, akciókat és kasszaszámot. Este összehasonlíthatod az eredményt az eredeti tervvel.|Das Modell liefert einen Vorschlag; du entscheidest. Änderungen werden festgehalten. Am Tagesende vergleichst du deine Entscheidung mit dem ursprünglichen Vorschlag.
✦ AI Copilot — prescriptive optimizer|✦ Döntéstámogató · készlet és akció optimalizálása|✦ Entscheidungsassistent · Bestand und Aktionen optimieren
Run optimizer|Optimalizálás indítása|Optimierung starten
↩ Undo|↩ Visszavonás|↩ Rückgängig
⚠ Over budget — the optimizer can rebalance under the cap.|⚠ A terv túllépi a keretet. Az optimalizálás újraszámolhatja a rendelést a kereten belül.|⚠ Das Budget ist überschritten. Die Optimierung kann die Bestellung an das Budget anpassen.
Within budget. The optimizer respects this cap by default.|A rendelés belefér a keretbe. Az optimalizáló is ebből a költségkeretből dolgozik.|Die Bestellung liegt im Budget. Die Optimierung hält diese Grenze standardmäßig ein.
Order qty|Rendelendő mennyiség|Bestellmenge
None|Nincs|Keine
Checkouts open|Nyitott pénztárak|Geöffnete Kassen
More tills shorten queues and lift satisfaction, at staffing cost.|Több nyitott pénztár rövidebb sort és elégedettebb vásárlókat jelenthet, de növeli a személyzeti költséget.|Mehr geöffnete Kassen können Wartezeiten verkürzen und die Kundenzufriedenheit steigern, erhöhen aber die Personalkosten.
A/B test — promo mechanic|A/B teszt · az akció hatása|A/B-Test · Wirkung der Aktion
Split shoppers: control sees standard shelf price, treatment sees your promotion. Result tonight with p-value and 95% CI. Guardrail: no peeking, no early stopping.|A kontrollcsoport normál polci árat lát, a tesztcsoport akciós árat. Az eredmény a nap végén jelenik meg p-értékkel és 95%-os konfidenciaintervallummal. Nincs köztes értékelés vagy idő előtti leállítás.|Die Kontrollgruppe sieht den regulären Regalpreis, die Testgruppe den Aktionspreis. Das Ergebnis erscheint am Tagesende mit p-Wert und 95-%-Konfidenzintervall. Es gibt keine Zwischenauswertung und keinen vorzeitigen Abbruch.
A/B test toggle|A/B teszt beállítása|A/B-Test ein- oder ausschalten
Run test|Teszt bekapcsolása|Test aktivieren
Off|Ki|Aus
Plan summary|A terv összesítése|Bestellplan im Überblick
Units ordered:|Rendelt mennyiség:|Bestellte Stückzahl:
Order cost:|Beszerzési költség:|Bestellkosten:
Expected margin:|Várható fedezet:|Erwarteter Deckungsbeitrag:
Reset to AI proposal|Vissza a modelljavaslathoz|Modellvorschlag wiederherstellen
🎟 Loyalty coupon — fresh & bakery −10%|🎟 Hűségkupon · zöldség-gyümölcs és pékáru −10%|🎟 Treuecoupon · Obst, Gemüse und Backwaren −10 %
Generic loyalty-program mechanic (no real brand): app coupon on produce and bakery lines. Stacks with shelf promotion up to −30%. Watch elasticity vs margin tonight.|Szimulált hűségkupon a zöldség-gyümölcs és pékáru kategóriában. A polci akcióval együtt legfeljebb 30% kedvezmény. A nap végén nézd meg, hogyan változott az eladott mennyiség és a fedezet.|Simulierter Treuecoupon für Obst, Gemüse und Backwaren. Mit dem Regalangebot sind bis zu 30 % Rabatt möglich. Vergleiche am Tagesende Absatz und Deckungsbeitrag.
Loyalty coupon toggle|Hűségkupon beállítása|Treuecoupon ein- oder ausschalten
Coupon on|Kupon be|Coupon an
← Forecast Lab|← Előrejelzés|← Absatzprognose
The store opens when you confirm. Interventions stay available live.|Jóváhagyás után nyit az üzlet. A műszak közben is beavatkozhatsz.|Nach der Bestätigung öffnet der Markt. Du kannst auch während des Tages eingreifen.
Open the store →|Üzlet megnyitása →|Markt öffnen →
🏪 LÉDA Live Store · interactive simulation|🏪 LÉDA · interaktív üzletszimuláció|🏪 LÉDA · interaktive Marktsimulation
The store,|Így működik|So läuft
alive|az üzlet|der Markt
Not a picture: customers walk the aisles with real walk cycles, pick from shelves that visibly empty, queue at tills where the cashier scans every item into the bag, and restockers refill from the dock. Move the controls — footfall, queues, stock and sales react immediately.|Próbáld ki, mi történik, ha változtatod az árakat, akciót indítasz, vagy több pénztárost állítasz be. A látogatószám, a sorok, a készlet és a forgalom a beállításaid szerint alakul.|Probiere aus, was passiert, wenn du Preise änderst, eine Aktion startest oder mehr Kassen besetzt. Kundenfrequenz, Wartezeiten, Warenbestand und Umsatz reagieren auf deine Einstellungen.
▶ Play the 3-day pilot|▶ Háromnapos próba indítása|▶ Dreitägigen Pilot starten
🛒 Catalogue · 501|🛒 Termékkatalógus · 501|🛒 Sortiment · 501 Artikel
Live store controls|Üzletszimuláció beállításai|Einstellungen der Marktsimulation
Lower prices → more customers enter|Alacsonyabb ár → több látogató|Niedrigere Preise → mehr Kundschaft
AKCIÓ promo −30%|Akció −30%|Aktion −30 %
Promo island stock drains fast, footfall rises|Az akció több vásárlót vonz, az akciós készlet gyorsabban fogy.|Die Aktion zieht mehr Kundschaft an; der Aktionsbestand sinkt schneller.
Cashiers|Pénztárosok|Kassenpersonal
Cashiers walk to tills; queues grow or shrink|Ha több pénztár működik, általában rövidebb a sor.|Die Anzahl besetzter Kassen beeinflusst die Warteschlange.
Restockers|Árufeltöltők|Warenverräumung
0 = shelves empty and sales are lost|Árufeltöltő nélkül kiürülhetnek a polcok, így vásárlásokat veszíthet az üzlet.|Ohne Warenverräumung bleiben Regale leer und Verkäufe können ausfallen.
Customer patience|Vásárlók türelme|Geduld beim Warten
Low patience → queue abandonment, reputation falls|Ha a vásárlók kevésbé türelmesek, többen távozhatnak fizetés nélkül.|Bei kürzerer Wartebereitschaft brechen mehr Kundinnen und Kunden ab. Das schadet dem Ruf des Markts.
Footfall|Látogatószám|Kundenfrequenz
Demand multiplier — queues, stock and staff react|A látogatószám hat a sorokra, készletre és személyzeti terhelésre.|Die Kundenfrequenz beeinflusst Warteschlangen, Warenbestand und Personalauslastung.
Speed|Sebesség|Tempo
Simulation speed|Szimuláció sebessége|Simulationstempo
Simulation running…|A szimuláció fut…|Simulation läuft…
Paused.|Szünetel.|Pausiert.
Sales|Forgalom|Umsatz
scanned at tills|Pénztárnál elszámolva|An der Kasse erfasst
Customers in store|Vásárlók az üzletben|Kundschaft im Markt
footfall target —|Beállított látogatószám: —|Angestrebte Kundenfrequenz: —
Queue|Sorban állók|Warteschlange
wait ≈ —|Becsült várakozás: —|Geschätzte Wartezeit: —
Shelf availability|Polci elérhetőség|Regalverfügbarkeit
lost sales 0|Elmaradt eladások: 0|Ausgefallene Verkäufe: 0
Live store simulation with walking customers, scanning checkouts and restockers|Üzletszimuláció vásárlókkal, pénztárakkal és árufeltöltéssel|Marktsimulation mit Kundschaft, Kassen und Warenverräumung
LÉDA Live Store · open|LÉDA · az üzlet nyitva|LÉDA · Markt geöffnet
Rotate camera left|Kamera forgatása balra|Kamera nach links drehen
Camera angle|Kamera nézete|Kameraperspektive
📷 Overview|📷 Áttekintés|📷 Übersicht
Rotate camera right|Kamera forgatása jobbra|Kamera nach rechts drehen
🏷 Labels|🏷 Feliratok|🏷 Beschriftungen
Collision polygons|Ütközési határok|Kollisionsgrenzen
🧠 Polygons|🧠 Ütközési határok|🧠 Kollisionsgrenzen
Smooth zoom|Nagyítás|Zoom
Zoom out|Kicsinyítés|Verkleinern
Zoom level|Nagyítás mértéke|Zoomstufe
Zoom in|Nagyítás|Vergrößern
Live metrics|A szimuláció aktuális mutatói|Live-Kennzahlen
● LIVE|● ÉLŐ|● LIVE
Sales and footfall sparkline|Forgalom és látogatószám alakulása|Verlauf von Umsatz und Kundenfrequenz
Shelf stock by department|Polci készlet részlegenként|Regalbestand nach Abteilung
Event ticker|Legutóbbi események|Letzte Ereignisse
Test a store decision|Próbáld ki, hogyan változik a bolt működése|Eine Marktentscheidung ausprobieren
Change prices, run a promotion, or adjust the number of open checkouts and restockers. Watch how queues, shelf stock and sales respond, then compare the trade-offs in the live metrics. The store uses simulated shoppers and stock, not live retail data.|Változtass az árakon vagy az akción, nyiss több kasszát, állíts be árufeltöltőket. Figyeld a sorokat, az üresedő polcokat és a fizetett forgalmat. A vásárlókat és készleteket a program szimulálja.|Ändere die Preise, starte eine Aktion oder passe die Besetzung an Kassen und Regalen an. Die Live-Kennzahlen zeigen dir, was das für Warteschlangen, Regalbestand und Umsatz bedeutet. Kundschaft und Bestände sind simuliert; es werden keine echten Marktdaten gezeigt.
Live|Élő|Live
operations|üzletmenet|Marktbetrieb
Your plan meets reality. Intervene when queues or shelves demand it — every action is logged for tonight’s review.|Itt fut le a terved. Ha hosszúak a sorok vagy fogynak a készletek, közbeavatkozhatsz. A módosítások megjelennek a nap végi értékelésben.|Hier läuft dein Plan. Greife ein, wenn Kassen überlastet sind oder Regale leer werden. Deine Maßnahmen fließen in die Tagesauswertung ein.
LÉDA store visualization: produce, bakery, dairy, frozen and drinks departments, checkouts and delivery truck|A LÉDA üzlet látványterve: zöldség-gyümölcs, pékáru, tejtermék, fagyasztott áru, italok, pénztárak és szállítójármű|Visualisierung des LÉDA-Markts: Obst und Gemüse, Backwaren, Milchprodukte, Tiefkühlware, Getränke, Kassen und Lieferfahrzeug
LÉDA Budapest pilot store — visualization|Budapesti LÉDA-üzlet · látványterv|Budapester LÉDA-Testmarkt · Visualisierung
Isometric live store simulation|Üzletszimuláció térbeli nézetben|Marktsimulation in räumlicher Ansicht
Event log|Eseménynapló|Ereignisprotokoll
Department status|Részlegek állapota|Status der Abteilungen
Open extra checkout|További pénztár megnyitása|Zusätzliche Kasse öffnen
Restock priority|Árufeltöltés előrehozása|Warenverräumung priorisieren
Near-expiry markdown|Leárazás lejárat előtt|Preisnachlass vor Ablauf
⏸ Pause|⏸ Szünet|⏸ Pause
Skip to results →|Ugrás az eredményekhez →|Zu den Ergebnissen →
Action|Beavatkozás|Maßnahme
Paused — Space to resume.|Szünetel. Folytatás a szóközzel.|Pausiert. Mit der Leertaste fortsetzen.
Unpaid baskets|Még ki nem fizetett kosarak|Unbezahlte Warenkörbe
Picked but not yet paid|Kosárban, fizetés előtt|Im Korb, noch nicht bezahlt
Day revenue forecast|Napi bevétel előrejelzése|Tagesumsatzprognose
Pilot plan · 12 modelled SKUs · HUF|A napi terv becslése · 12 termék · Ft|Pilotplan · 12 modellierte Artikel · HUF
Active basket values|Aktív kosarak értéke|Wert aktiver Warenkörbe
Basket artwork represents the department; live prices are simulated in euros. The separate HUF pilot projection is not an extrapolation of live sales.|A kosárban látható képek az egyes termékkategóriákat szemléltetik. A szimulátor euróban számolja a vásárlást; a külön, forintban megadott napi bevételi terv más számításon alapul.|Die Korbbilder zeigen typische Artikel der Abteilung; die Live-Preise sind simulierte Eurobeträge. Die separate HUF-Pilotprognose ist keine Hochrechnung der Live-Umsätze.
Waiting for payment|Fizetésre vár|Wartet auf Zahlung
Shopping|Vásárol|Beim Einkauf
No unpaid baskets yet|Még nincs fizetésre váró kosár|Noch keine unbezahlten Warenkörbe
Store network analyses|Üzlethálózati elemzések|Filialnetzanalysen
Store network analyses →|Üzlethálózati elemzések →|Filialnetzanalysen →
Searchable guide to simulation and analysis.|Kereshető útmutató a szimulációhoz és az elemzésekhez.|Durchsuchbare Anleitung zu Simulation und Analyse.
Guide|Útmutató|Anleitung
Open the store network analyses from the overview or More tools. The independent examples do not change your saved pilot.|Az üzlethálózati elemzések az Áttekintésről és a További eszközök menüből is megnyithatók. Nem változtatják meg a mentett háromnapos próbát.|Öffne die Filialnetzanalysen über die Übersicht oder Weitere Werkzeuge. Die eigenständigen Beispiele ändern deinen gespeicherten Pilot nicht.
Sales rate|Forgalom percenként|Umsatz pro Minute
Conversion|Vásárlási arány|Kaufquote
Items picked|Kosárba tett tételek|In den Korb gelegte Artikel
Cashier utilisation|Pénztárak kihasználtsága|Kassenauslastung
Restockers active|Dolgozó árufeltöltők|Aktive Mitarbeitende in der Warenverräumung
Physics overlaps|Ütköző objektumok|Objektüberschneidungen
Reputation|Üzlet megítélése|Ruf des Markts
Satisfaction|Elégedettség|Zufriedenheit
Avg basket|Átlagos kosárérték|Durchschnittlicher Warenkorbwert
Margin|Fedezet|Deckungsbeitrag
Abandoned queues|A sorból kilépők|Abgebrochene Wartevorgänge
Substitutions|Helyettesítő vásárlások|Ersatzkäufe
Price rejects|Ár miatt elutasított termékek|Preisbedingte Kaufverzichte
Conversations|Beszélgetések|Gespräche
Executive|Vezetői|Ergebnisse
results|eredmények|im Überblick
What the data says about today — before leadership asks.|Nézd meg, mennyit adott el az üzlet, hol fogyott el az áru, és mekkora selejt keletkezett.|Sieh dir an, was die Zahlen über den heutigen Marktbetrieb aussagen.
Gold layer refreshed 20:05|Gold réteg frissítve: 20:05|Gold-Schicht aktualisiert: 20:05 Uhr
Forecast vs actual|Előrejelzés és tényadat|Prognose und Ist-Werte
Units by SKU · dashed = forecast, solid = actual demand|Mennyiség cikkszámonként · szaggatott: előrejelzés, folytonos: tényleges kereslet|Stückzahl je Artikel · gestrichelt: Prognose, durchgezogen: tatsächliche Nachfrage
Revenue by department|Forgalom részlegenként|Umsatz nach Abteilung
Ft thousand · six departments, 12 SKUs|Ezer Ft · hat részleg, 12 cikkszám|Tsd. HUF · sechs Abteilungen, 12 Artikel
A/B test|A/B teszt|A/B-Test
Not run today.|Ma nem futott.|Heute nicht durchgeführt.
Without a control group, promo uplift is an opinion. Tomorrow, run the test.|Kontrollcsoport nélkül nem különíthető el az akció hatása. Holnap indíthatsz tesztet.|Ohne Kontrollgruppe lässt sich der Effekt der Aktion nicht abgrenzen. Starte morgen einen Test.
AI insight|Mit mutatnak az adatok?|Was zeigen die Daten?
Generated from Gold aggregates + model diagnostics. Human review required before rollout.|A Gold réteg összesítéseiből és a modellvizsgálatból készült. Bevezetés előtt ellenőrizd az eredményt.|Aus den Aggregaten der Gold-Schicht und der Modelldiagnose abgeleitet. Vor der Einführung fachlich prüfen.
Category detail|Részletek kategóriánként|Details nach Warengruppe
Availability and waste by department|Áruelérhetőség és selejt részlegenként|Warenverfügbarkeit und Abschriften nach Abteilung
Events|Események|Ereignisse
Logged during trading|A nyitvatartás alatt rögzítve|Während des Betriebstags erfasst
🛡 Security today|🛡 Mai biztonsági események|🛡 Heutige Sicherheitsereignisse
unresolved|megoldatlan|offen
Open Security Center|Biztonsági központ megnyitása|Sicherheitszentrale öffnen
Posture snapshot|Biztonsági állapotkép|Sicherheitsstatus im Überblick
Simulated posture model|Szimulált biztonsági állapot|Simulierter Sicherheitsstatus
✦ Copilot debrief|✦ Értékelés a döntéstámogatóval|✦ Auswertung mit dem Entscheidungsassistenten
Ask why today landed here, or generate the executive summary.|Kérdezz rá az eltérések okára, vagy készíts vezetői összefoglalót.|Frage nach den Gründen für Abweichungen oder erstelle eine Zusammenfassung für die Geschäftsleitung.
Executive summary|Vezetői összefoglaló|Zusammenfassung für die Geschäftsleitung
MLOps Control Tower|Modellüzemeltetés|Modellbetrieb
Open Data Room|Adatfolyam és modellek megnyitása|Datenbereich öffnen
Boardroom review →|Tovább a vezetői értékeléshez →|Zur Auswertung mit der Geschäftsleitung →
Score transparency — where today’s points came from|Pontozás · miből állt össze a mai eredmény?|Bewertung · wie setzt sich die heutige Punktzahl zusammen?
Day score|Napi pontszám|Tagespunktzahl
Significant|Szignifikáns|Signifikant
Not significant|Nem szignifikáns|Nicht signifikant
A · Control|A · Kontrollcsoport|A · Kontrollgruppe
B · Promo|B · Akciós csoport|B · Aktionsgruppe
Forecast tracked demand closely across SKUs; the model choice is holding.|Az előrejelzés a legtöbb terméknél jól követte a keresletet. A választott modell egyelőre megfelelő.|Die Prognose lag bei den meisten Artikeln nahe an der tatsächlichen Nachfrage. Das gewählte Modell ist vorerst geeignet.
Defend the|Mutasd be|Ergebnisse
numbers|az eredményeket|erklären
Analysis only creates value when leadership understands it. Choose the headline you would present.|Válaszd ki, melyik fő következtetést mutatnád be a vezetésnek.|Wähle die wichtigste Schlussfolgerung für die Geschäftsleitung.
Boardroom answer|Válasz a vezetői értékeléshez|Antwort für die Geschäftsleitung
Communication is scored — it is in the job ad.|A pontszám azt is tükrözi, mennyire érthetően indoklod a döntést.|Die Bewertung berücksichtigt auch, wie verständlich du die Entscheidung begründest.
See final evaluation →|Tovább a végeredményhez →|Zur Gesamtbewertung →
Leadership review meeting with an analyst presenting results|Elemző mutatja be az eredményeket a vezetőségnek|Ein Analyst stellt der Geschäftsleitung die Ergebnisse vor
What leadership is testing|Mit vár a vezetés?|Worauf achtet die Geschäftsleitung?
Can you translate MAPE, PSI and p-values into decisions about money, availability and waste — without hiding uncertainty? That translation is the Data & AI Specialist job.|Mit jelent a MAPE, a PSI és a p-érték a nyereség, az áruelérhetőség és a selejt szempontjából? Mondd el azt is, mely következtetések bizonytalanok.|Was bedeuten MAPE, PSI und p-Wert für Gewinn, Warenverfügbarkeit und Abschriften? Mach auch deutlich, welche Schlussfolgerungen unsicher sind.
Revenue rose on promotion lines, but profit barely moved. What is the correct headline for leadership?|Az akciós termékek forgalma nőtt, a nyereség viszont alig változott. Mit emelnél ki a vezetésnek?|Der Umsatz der Aktionsartikel stieg, der Gewinn blieb nahezu unverändert. Was hebst du gegenüber der Geschäftsleitung hervor?
Promotions always pay off — deepen every discount tomorrow.|Az akció mindig megtérül. Holnap adjunk nagyobb kedvezményt minden termékre.|Aktionen lohnen sich immer. Morgen erhöhen wir alle Rabatte.
Volume uplift did not fully offset margin loss: elasticity was too low at this discount depth.|A többleteladás nem ellensúlyozta teljesen a fedezetcsökkenést: ekkora engedmény mellett a kereslet nem nőtt eléggé.|Der Mehrabsatz hat den Rückgang des Deckungsbeitrags pro Stück nicht vollständig ausgeglichen. Die Nachfrage reagierte bei diesem Rabatt zu schwach.
The forecast model is broken and should be switched off.|Hibás az előrejelző modell, kapcsoljuk ki.|Das Prognosemodell ist defekt und sollte abgeschaltet werden.
Correct. Elasticity tells you whether volume compensates margin. The dashboard separates revenue theatre from profit reality.|Helyes. Az árérzékenység segít megítélni, hogy a többleteladás ellensúlyozza-e az egységenként kisebb fedezetet. Ezért kell külön nézni a forgalmat és a nyereséget.|Richtig. Die Preiselastizität hilft einzuschätzen, ob Mehrabsatz die geringere Stückmarge ausgleicht. Deshalb werden Umsatz und Gewinn getrennt betrachtet.
The POS feed arrived with duplicates and a 3-hour gap. Leadership asks why today’s forecast changed after your fix. Best answer?|A pénztáradatokban duplikációk és háromórás adathiány volt. Hogyan magyaráznád el a vezetésnek, hogy a javítás után miért változott az előrejelzés?|In den Kassendaten gab es Dubletten und eine dreistündige Lücke. Wie erklärst du, warum sich die Prognose nach der Korrektur geändert hat?
The model is unstable; forecasts are basically random.|A modell megbízhatatlan, az előrejelzései véletlenszerűek.|Das Modell ist instabil; die Prognosen sind im Grunde Zufall.
We quarantined and deduplicated in Silver, so features now reflect real demand instead of double-counted transactions.|A Silver rétegben elkülönítettük a hibás adatokat és kiszűrtük a duplikációkat. A modell most nem számolja kétszer ugyanazokat a tranzakciókat.|In der Silver-Schicht wurden fehlerhafte Daten isoliert und Dubletten entfernt. Das Modell zählt dieselben Transaktionen nicht mehr doppelt.
We deleted the problem and hoped nobody would notice.|Töröltük a hibás adatokat, abban bízva, hogy senki sem veszi észre.|Wir haben die fehlerhaften Daten gelöscht und gehofft, dass es niemand bemerkt.
Correct. Data quality is not housekeeping — it is forecast accuracy. Bronze keeps raw truth, Silver enforces trust.|Helyes. Az adatminőség közvetlenül hat az előrejelzés pontosságára. A Bronze réteg megőrzi a nyers adatot, a Silver már ellenőrzött adatot ad tovább.|Richtig. Datenqualität wirkt sich direkt auf die Prognosegüte aus. Bronze bewahrt die Rohdaten auf, Silver verarbeitet sie zu geprüften Daten weiter.
Heatwave demand surged, drift PSI hit 0.32 and chilled lines stocked out. What do you propose for the next cycle?|A hőhullám alatt megugrott a kereslet, a PSI elérte a 0,32-t, a hűtött áruk pedig elfogytak. Mit javasolsz a következő időszakra?|Während der Hitzewelle stieg die Nachfrage stark, der PSI erreichte 0,32 und Kühlartikel waren ausverkauft. Was empfiehlst du für den nächsten Durchlauf?
Retrain on recent data, add weather/event features to the feature store, and monitor drift weekly with an alert threshold.|Tanítsd újra a modellt friss adatokon, vedd fel az időjárást és az eseményeket a modellváltozók tárába, majd hetente ellenőrizd az eltérést riasztási küszöbbel.|Trainiere mit aktuellen Daten nach, ergänze Wetter und Veranstaltungen im Feature Store und überwache den Drift wöchentlich mit einem Alarmschwellenwert.
Order double of everything forever, just in case.|Biztos, ami biztos, mostantól rendelj mindenből kétszer annyit.|Bestelle von jetzt an vorsichtshalber von allem die doppelte Menge.
Wait a month and see whether shoppers calm down.|Várj egy hónapot, hátha magától visszaáll a kereslet.|Warte einen Monat ab, ob sich die Nachfrage von selbst normalisiert.
Correct. Retrain, enrich features, monitor. That is ML operations — not a one-off model, a managed system.|Helyes. Az újratanítás, a bemeneti változók javítása és a rendszeres ellenőrzés együtt tartja üzemben a modellt.|Richtig. Nachtraining, bessere Merkmale und regelmäßige Überwachung gehören zusammen. So bleibt das Modell im Betrieb verlässlich.
Data & AI Pilot Champion|Kiemelkedő próbaeredmény|Hervorragendes Pilotergebnis
Retail Analytics Pro|Erős kiskereskedelmi elemzés|Starke Handelsanalyse
Promising Specialist|Ígéretes eredmény|Vielversprechendes Ergebnis
Spreadsheet Survivor|Van még mit javítani|Ergebnis mit Verbesserungspotenzial
Empty shelves, red dashboard|Készlethiány és gyenge eredmény|Leere Regale und schwaches Ergebnis
Pilot evaluation · Budapest store · 3 days|Háromnapos üzleti próba – eredmények|Pilotbewertung · Budapester Markt · 3 Tage
Score|Pontszám|Punktzahl
Profit (ops 30%)|Nyereség (üzletmenet: 30%)|Gewinn (Marktleistung: 30 %)
Availability (ops 20%)|Áruelérhetőség (üzletmenet: 20%)|Warenverfügbarkeit (Marktleistung: 20 %)
Waste control (ops 15%)|Selejt csökkentése (üzletmenet: 15%)|Abschriften senken (Marktleistung: 15 %)
Satisfaction (ops 15%)|Elégedettség (üzletmenet: 15%)|Zufriedenheit (Marktleistung: 15 %)
Forecast accuracy (ops 10%)|Előrejelzés pontossága (üzletmenet: 10%)|Prognosegüte (Marktleistung: 10 %)
Data quality & presentation (ops 10%)|Adatminőség és bemutatás (üzletmenet: 10%)|Datenqualität und Präsentation (Marktleistung: 10 %)
🛡 Security incidents (15% of total)|🛡 Biztonsági incidensek (az összpontszám 15%-a)|🛡 Sicherheitsvorfälle (15 % der Gesamtwertung)
You forecast, decided, operated, handled a data incident and model drift, and defended the story to leadership. That is the end-to-end loop this role runs every week.|Elkészült az előrejelzés, a rendelés és a műszakterv. Közben adathibákról és a modell pontosságáról is döntöttél. A pontszám ezeknek a döntéseknek a következményeit összesíti.|Du hast prognostiziert, Entscheidungen getroffen, auf Datenfehler und Modelldrift reagiert und die Ergebnisse der Geschäftsleitung vorgestellt. Der Pilot zeigt diesen vollständigen Analysezyklus.
Run the pilot again|Próba újraindítása|Pilot erneut starten
Inspect the Data Room|Adatfolyam és modellek megnyitása|Datenbereich ansehen
🛡 Security Center|🛡 Biztonsági központ|🛡 Sicherheitszentrale
Competency map|Bemutatott szakmai készségek|Gezeigte Fachkompetenzen
For the hiring team|A kiválasztást végző csapatnak|Für das Recruiting-Team
GitHub repo →|Forráskód a GitHubon →|Quellcode auf GitHub →
Python + SQL in GitHub repo →|Python- és SQL-kód a GitHubon →|Python- und SQL-Code auf GitHub →
SQL Gold layer in repo →|A Gold adatréteg SQL-kódja →|SQL-Code der Gold-Schicht →
LÉDA · Simulated store|LÉDA · Üzletszimuláció|LÉDA · Marktsimulation
Keep the store moving|Tartsd mozgásban az üzletet|Halte den Markt am Laufen
Start with one change: open another checkout and watch the queue. Then try moving staff to shelf replenishment and compare stock and sales.|Nyiss meg egy újabb pénztárat, és figyeld, hogyan változik a sor. Próbáld ki több vagy kevesebb árufeltöltővel is, és hasonlítsd össze a készletet és a forgalmat.|Öffne zunächst eine weitere Kasse und beobachte die Warteschlange. Verändere dann die Personalbesetzung bei der Warenverräumung und vergleiche Bestand und Umsatz.
Start the three-day pilot →|Háromnapos próba indítása →|Dreitägigen Pilot starten →
Catalogue & pricing|Termékkatalógus és árak|Sortiment und Preise
30% off on the promotion display|30% kedvezmény az akciós kihelyezésnél|30 % Rabatt auf der Aktionsfläche
completed purchases|Befejezett vásárlásokból|Aus abgeschlossenen Einkäufen
Collision polygons ON|Ütközési határok bekapcsolva|Kollisionsgrenzen eingeblendet
Collision polygons OFF|Ütközési határok kikapcsolva|Kollisionsgrenzen ausgeblendet
Red polygons = shelf/wall boundaries no agent may cross.|A piros körvonal a polcok és falak bejárhatatlan határát jelöli.|Rote Umrisse markieren die Grenzen von Regalen und Wänden, die Figuren nicht überschreiten können.
Debug overlay hidden.|A hibakeresési nézet kikapcsolva.|Diagnoseansicht ausgeblendet.
Cheaper shelves — more customers heading in.|Alacsonyabb árak: több vásárló érkezik.|Niedrigere Preise: Mehr Kundschaft kommt in den Markt.
Higher prices — footfall cooling.|Magasabb árak: kevesebb vásárló érkezik.|Höhere Preise: Die Kundenfrequenz sinkt.
Prices back to baseline.|Visszaálltak a kiinduló árak.|Die Ausgangspreise sind wiederhergestellt.
AKCIÓ −30% live|Elindult a −30%-os akció|Die Aktion mit 30 % Rabatt läuft
Promo ended|Az akció véget ért|Aktion beendet
Promo island is pulling extra footfall — watch its stock.|Az akciós kihelyezés több vásárlót vonz. Figyeld, milyen gyorsan fogy a készlete.|Die Aktionsfläche zieht mehr Kundschaft an. Beobachte, wie schnell der Bestand sinkt.
Promo island back to normal demand.|Az akciós kihelyezésnél visszaállt a kereslet alapértéke.|Die Nachfrage auf der Aktionsfläche ist wieder auf dem Ausgangsniveau.
Staff walk to their tills; queue length will react.|A pénztárosok elfoglalják a helyüket, majd a sor hossza is változik.|Das Kassenpersonal übernimmt die Kassen. Anschließend passt sich die Warteschlange an.
Nobody refills shelves — stockouts and lost sales ahead.|Nincs árufeltöltés: készlethiány és elmaradt eladások várhatók.|Niemand räumt Ware nach. Fehlbestände und ausbleibende Verkäufe sind zu erwarten.
Emptiest departments get refilled first.|Először a legalacsonyabb készletű részleget töltik fel.|Abteilungen mit dem niedrigsten Bestand werden zuerst aufgefüllt.
Store opened|Az üzlet kinyitott|Markt geöffnet
True 3D store live — drag to orbit, scroll to zoom, WASD pan, Q/E rotate.|Húzással forgathatod a nézetet, görgővel közelíthetsz. Billentyűzeten: WASD az eltoláshoz, Q/E a forgatáshoz.|Ziehen dreht die Ansicht, das Mausrad zoomt. Mit WASD verschiebst du die Ansicht, mit Q/E drehst du sie.
Delivery arrived|Áru érkezett|Lieferung eingetroffen
Morning replenishment checked in; restockers work from the back room.|A reggeli szállítmányt átvették; az árufeltöltők a raktárból hozzák az árut.|Die Morgenlieferung wurde angenommen. Die Warenverräumung holt Nachschub aus dem Lager.
Morning replenishment checked in at the dock.|A reggeli szállítmányt az áruátvételnél átvették.|Die Morgenlieferung wurde an der Warenannahme eingebucht.
Mini-incident|Kisebb fennakadás|Kleine Störung
One checkout is degraded — queues will build faster. Extra checkout recommended.|Az egyik pénztár lassabb. Hamarabb alakulnak ki sorok; érdemes újabb pénztárat nyitni.|Eine Kasse arbeitet langsamer. Warteschlangen bilden sich schneller; eine weitere Kasse ist sinnvoll.
Heatwave warning|Hőhullámra figyelmeztetés|Hitzewarnung
Chilled and drinks demand running hot.|Erős a hűtött termékek és az italok kereslete.|Kühlartikel und Getränke sind besonders gefragt.
Lost sale|Elmaradt eladás|Ausgefallener Verkauf
Queue building|Nő a sor|Warteschlange wächst
Peak footfall|Csúcsforgalom|Spitzenfrequenz
Lunch peak building at checkouts.|Az ebédidős csúcs miatt nő a sor a pénztáraknál.|Zur Mittagszeit werden die Warteschlangen länger.
Shelf check|Polckészlet ellenőrzése|Regalcheck
Forecast tracking|Előrejelzés követése|Prognosekontrolle
Actual demand vs forecast updated in Gold layer.|A tényleges kereslet és az előrejelzés összevetése frissült a Gold rétegben.|Der Vergleich von Ist-Nachfrage und Prognose wurde in der Gold-Schicht aktualisiert.
Evening markdown window|Esti leárazási időszak|Zeitfenster für den Abendrabatt
Near-expiry lines flagged for review.|Ellenőrizd a hamarosan lejáró termékeket.|Artikel mit kurzer Restlaufzeit wurden zur Prüfung markiert.
Extra checkout opened — queue draining faster.|Újabb pénztár nyílt, gyorsabban rövidül a sor.|Eine weitere Kasse ist offen. Die Schlange wird schneller kürzer.
Restock priority set — warehouse team moving fresh lines to shelves.|Az árufeltöltés elsőbbséget kapott: frissáru érkezik a polcokra.|Die Warenverräumung hat Vorrang: Frischeware wird aus dem Lager ins Regal gebracht.
Near-expiry markdown live — waste risk falling, margin under pressure.|Elindult a közeli lejáratú termékek leárazása. Csökkenhet a selejt, de az egységenkénti fedezet is alacsonyabb.|Der Rabatt für Artikel nahe am Ablauf gilt. Abschriften können sinken, aber auch der Deckungsbeitrag pro Stück fällt.
Retry 3D|3D újbóli betöltése|3D erneut laden
Revenue|Forgalom|Umsatz
Availability|Áruelérhetőség|Warenverfügbarkeit
projected today|Mai becslés|Für heute geschätzt
on-shelf rate|Polci elérhetőség|Regalverfügbarkeit
Waste risk|Selejtkockázat|Abschriftenrisiko
Low|Alacsony|Niedrig
Medium|Közepes|Mittel
High|Magas|Hoch
near-expiry lines|Hamarosan lejáró áruk|Artikel nahe am Ablauf
Promo|Akciós kihelyezés|Aktionsfläche
Promo island|Akciós kihelyezés|Aktionsfläche
Produce|Zöldség-gyümölcs|Obst und Gemüse
Fresh produce|Zöldség-gyümölcs|Obst und Gemüse
Bakery|Pékáru|Backwaren
Dairy|Tejtermék|Milchprodukte
Meat & cold cuts|Hús és felvágott|Fleisch und Aufschnitt
Frozen|Fagyasztott áru|Tiefkühlware
Drinks & snacks|Italok és rágcsálnivalók|Getränke und Snacks
Bananas|Banán|Bananen
Vine tomatoes|Fürtös paradicsom|Rispentomaten
Butter croissant|Vajas croissant|Buttercroissant
Sourdough loaf 500 g|Kovászos kenyér, 500 g|Sauerteigbrot, 500 g
Fresh milk 1 l|Friss tej, 1 l|Frischmilch, 1 l
Greek yogurt|Görög joghurt|Griechischer Joghurt
Chicken breast fillet|Csirkemellfilé|Hähnchenbrustfilet
Smoked ham slices|Szeletelt füstölt sonka|Geräucherter Schinken in Scheiben
Vanilla ice cream|Vaníliafagylalt|Vanilleeis
Frozen pizza|Fagyasztott pizza|Tiefkühlpizza
Mineral water 1.5 l|Ásványvíz, 1,5 l|Mineralwasser, 1,5 l
Cola 1.75 l|Kóla, 1,75 l|Cola, 1,75 l
Data pipeline — this morning|Reggeli adatfeldolgozás|Datenverarbeitung am Morgen
Bronze — raw ingestion|Bronze · nyers adatok fogadása|Bronze · Rohdatenimport
POS, inventory, weather and promo feeds landed as-is.|A pénztár-, készlet-, időjárási és akciós adatok változtatás nélkül érkeztek be.|Kassen-, Bestands-, Wetter- und Aktionsdaten wurden unverändert übernommen.
Silver — curated|Silver · ellenőrzött adatok|Silver · geprüfte Daten
Quality gate flagged duplicates and missing POS rows. Your call below decides the fix.|Az adatminőségi ellenőrzés duplikációt és hiányzó pénztársorokat talált. Lent választhatsz javítási módot.|Die Datenprüfung hat Dubletten und fehlende Kassendatensätze erkannt. Wähle unten eine Maßnahme.
Deduplication and quality checks passed. Keys conformed.|A duplikációszűrés és az adatminőségi ellenőrzés rendben lefutott. Az adatkulcsok egyeznek.|Dublettenprüfung und Qualitätskontrollen waren erfolgreich. Die Schlüssel sind einheitlich.
Gold — business-ready|Gold · üzleti felhasználásra kész|Gold · für die Fachbereiche aufbereitet
Daily sales, availability and waste aggregates for BI and ML features.|Napi forgalom, elérhetőség és selejt összesítése a riportokhoz és a modellhez.|Tagesaggregate zu Umsatz, Verfügbarkeit und Abschriften für Berichte und Modellmerkmale.
Model serving|Az előrejelző modell futtatása|Prognosemodell im Einsatz
Drift monitor is amber: input distribution shifted since the competitor move.|A modellfigyelés figyelmeztetést jelez: a versenytársi akció óta megváltozott a bemeneti adatok eloszlása.|Die Drift-Überwachung meldet eine Warnung: Seit der Konkurrenzaktion hat sich die Verteilung der Eingangsdaten verändert.
Forecast model v2.3 scoring tonight’s order proposal.|A 2.3-as előrejelző modell értékeli az esti rendelési javaslatot.|Prognosemodell v2.3 bewertet den Bestellvorschlag für heute Abend.
Data incident — decision required|Adathiba · döntés szükséges|Datenstörung · Entscheidung erforderlich
The 06:10 POS load contains|A 06:10-kor beérkezett pénztáradatokban|Die um 06:10 Uhr geladenen Kassendaten enthalten
1,284 duplicate transactions|1 284 duplikált tranzakció van|1.284 doppelte Transaktionen
and a|és|und eine
3-hour gap|3 órányi adathiány|dreistündige Datenlücke
from two checkouts. Forecast features built on this data would overstate yesterday’s demand. How do you handle it in Silver?|érint két pénztárat. Ha így számolunk, túlbecsüljük a tegnapi keresletet. Hogyan kezelnéd ezt a Silver rétegben?|aus zwei Kassen. Die darauf basierenden Eingangsmerkmale würden die gestrige Nachfrage überschätzen. Wie behandelst du das in der Silver-Schicht?
Data quality decision|Adatminőségi döntés|Entscheidung zur Datenqualität
Model drift — decision required|Megváltozott a kereslet mintázata · döntés szükséges|Modelldrift · Entscheidung erforderlich
The drift monitor reports|A modellfigyelés jelzése:|Die Drift-Überwachung meldet
PSI 0.31|PSI 0,31|PSI 0,31
(threshold 0.25) and rising forecast bias on chilled and drinks since the competitor promotion launched. The model was trained on pre-heatwave behaviour.|(küszöb: 0,25). A versenytársi akció kezdete óta nő a hűtött termékek és az italok előrejelzési eltérése. A modellt még a hőhullám előtti adatokon tanítottuk.|(Schwellenwert: 0,25). Seit Beginn der Konkurrenzaktion nimmt die systematische Prognoseabweichung bei Kühlware und Getränken zu. Das Modell wurde mit Daten vor der Hitzewelle trainiert.
Drift decision|Mit tegyünk a pontatlanabbá váló modellel?|Entscheidung zum Umgang mit Modelldrift
Finish the day profit-positive|Zárd a napot nyereséggel|Schließe den Tag mit Gewinn ab
Stay within the order budget|Tartsd be a rendelési keretet|Halte das Bestellbudget ein
Ask the AI Copilot or apply an optimized plan|Kérdezd a döntéstámogatót, vagy alkalmazd az optimalizált tervet|Frage den Entscheidungsassistenten oder übernimm einen optimierten Plan
🛡 Handle today’s security incident well (score ≥ 70)|🛡 Kezeld a mai biztonsági incidenst legalább 70 ponttal|🛡 Bearbeite den heutigen Sicherheitsvorfall mit mindestens 70 Punkten
Run the A/B test with a control group|Futtasd le az A/B tesztet kontrollcsoporttal|Führe den A/B-Test mit einer Kontrollgruppe durch
Resolve the POS incident with best practice (quarantine + dedupe)|Kezeld a pénztáradat-hibát elkülönítéssel és duplikációszűréssel|Behebe die Kassendatenstörung durch Isolierung und Dublettenbereinigung
Act on drift: retrain or safety-stock override|Kezeld a modell eltérését: tanítsd újra, vagy állíts be biztonsági készletet|Reagiere auf Modelldrift: neu trainieren oder Sicherheitsbestand anpassen
Recruiter|Gyors bemutató|Kurzdemo
Standard|Normál|Standard
Expert|Haladó|Fortgeschritten
Calmer demand, generous budget, no surprise incidents. Built for a 3-minute review.|Rövid bemutató, kiegyenlítettebb kereslettel, nagyobb rendelési kerettel és váratlan fennakadások nélkül.|Ruhigere Nachfrage, großzügiges Budget und keine unerwarteten Störungen. Für einen kurzen Einblick gedacht.
Realistic volatility and budget; occasional mini-incidents during trading.|Reálisabb ingadozás és keret, időnként kisebb fennakadás nyitvatartás közben.|Realistischere Schwankungen und ein realistisches Budget; gelegentlich kleinere Störungen im Betrieb.
Volatile demand, tight budget, frequent mini-incidents. Every forint of waste hurts.|Ingadozó kereslet, szűk keret és gyakoribb fennakadások. A selejt minden forintja számít.|Volatile Nachfrage, knappes Budget und häufige Störungen. Jede Abschrift zählt.
Profit|Nyereség|Gewinn
▲ positive contribution|▲ Pozitív eredmény|▲ Positiver Ergebnisbeitrag
▼ below break-even|▼ Veszteséges|▼ Unter der Gewinnschwelle
after waste & staffing|A selejt és a munkaerőköltség levonása után|Nach Abschriften und Personalkosten
▲ on target|▲ A célt eléri|▲ Ziel erreicht
▼ below 95% target|▼ A 95%-os cél alatt|▼ Unter dem Ziel von 95 %
Waste|Selejt|Abschriften
▼ within target|▼ A célértéken belül|▼ Im Zielbereich
▲ above 7% target|▲ A 7%-os cél fölött|▲ Über dem Ziel von 7 %
availability + queue driven|Az elérhetőség és a várakozás alapján|Nach Verfügbarkeit und Wartezeit
Forecast MAPE|Előrejelzés MAPE-értéke|Prognose-MAPE
▼ strong|▼ Alacsony hiba|▼ Geringer Fehler
▲ review features|▲ Ellenőrizd a bemeneti változókat|▲ Eingangsmerkmale prüfen
forecast vs actual demand|Előrejelzés és tényleges kereslet alapján|Prognose im Vergleich zur tatsächlichen Nachfrage
Retraining recommended before the next planning cycle. Your decision this morning is reflected in today’s forecast.|A következő napra érdemes megvizsgálni az újratanítást. A mai előrejelzést még a reggel kiválasztott modellel számoltuk.|Vor der nächsten Planung sollte das Modell neu trainiert werden. Deine Entscheidung von heute Morgen ist in die heutige Prognose eingeflossen.
Monitor tomorrow; no retrain triggered yet.|Holnap ellenőrizd újra. Egyelőre nem indult újratanítás.|Morgen erneut prüfen. Ein Nachtraining wurde noch nicht ausgelöst.
Extra checkout opened — queues and waiting time fell.|További pénztár nyílt: rövidültek a sorok és a várakozás.|Eine weitere Kasse wurde geöffnet. Warteschlangen und Wartezeit gingen zurück.
Warehouse restock moved fresh lines to shelves during trading.|Az árufeltöltők nyitvatartás közben vitték ki a frissárut a raktárból.|Die Warenverräumung brachte während der Öffnungszeit Frischeware aus dem Lager ins Regal.
Near-expiry markdown ran: less waste, thinner margin.|A közeli lejáratú áruk leárazása csökkentette a selejtet és az egységfedezetet.|Der Rabatt vor Ablauf senkte die Abschriften, aber auch den Stückdeckungsbeitrag.
Data quality incident: missing and duplicated POS rows reached Bronze.|Adatminőségi incidens: hiányos és duplikált pénztáradatok érkeztek a Bronze rétegbe.|Datenqualitätsvorfall: Unvollständige und doppelte Kassendatensätze erreichten die Bronze-Schicht.
Heatwave (34°C) plus competitor promotion: chilled demand surged.|Hőhullám (34 °C) és versenytársi akció: megugrott a hűtött áru kereslete.|Hitzewelle (34 °C) und Konkurrenzaktion: Die Nachfrage nach Kühlware stieg stark.
A/B test: significant improvement — the new promo mechanic measurably lifts conversion.|A/B teszt: szignifikáns javulás, az akció mérhetően növelte a vásárlási arányt.|A/B-Test: Die Aktion hat die Kaufquote signifikant erhöht.
A/B test: no significant difference yet — collect more data before rollout.|A/B teszt: még nincs szignifikáns eltérés. Bevezetés előtt gyűjts több adatot.|A/B-Test: Noch kein signifikanter Unterschied. Sammle vor der Einführung weitere Daten.
A/B test: significant deterioration — stop the treatment.|A/B teszt: szignifikáns romlás. Állítsd le az akciós változatot.|A/B-Test: Signifikante Verschlechterung. Beende die Testvariante.
Evidence supports rollout — with margin guardrails.|Az eredmény támogatja a bevezetést, ha a fedezetet is figyelembe vesszük.|Die Ergebnisse sprechen für eine Einführung, wenn der Deckungsbeitrag im Blick bleibt.
Do not roll out on this evidence; extend the test or increase sample.|Ennyi bizonyíték alapján ne vezesd be. Folytasd a tesztet, vagy növeld a mintát.|Auf dieser Grundlage nicht einführen. Verlängere den Test oder vergrößere die Stichprobe.
Today: profit|Mai nyereség:|Heutiger Gewinn:
· availability|· áruelérhetőség|· Warenverfügbarkeit
· forecast MAPE|· előrejelzés MAPE|· Prognose-MAPE
🧠 Ensemble forecast (implemented)|🧠 Kombinált előrejelzés|🧠 Kombinierte Prognose
Ensemble weight|A modell súlya|Modellgewicht
Seasonal naive|Szezonális naiv modell|Saisonales naives Modell
Log-target ridge|Ridge-regresszió (logaritmikus célváltozó)|Ridge-Regression (logarithmierte Zielgröße)
Gradient boosting|Gradiensalapú boosting|Gradient Boosting
This demo was built as a portfolio piece for the Data & AI Specialist role: real forecasting, elasticity, stockout-risk, A/B testing, data-quality and drift mechanics in the browser, mirrored by Python and SQL in the companion repo. Implemented vs simulated is labelled honestly in the Data Room — the same standard applies to every claim behind it.|A program összekapcsolja az előrejelzést, az árazást, a készlettervezést, az A/B tesztet, az adatminőséget és a modellfigyelést. Az Adatfolyam és modellek nézetben elkülönítjük a működő számításokat és a vállalati rendszerek szemléltető példáit.|Die Portfolio-Demo verbindet Prognosen, Preiselastizität, Fehlbestandsrisiken, A/B-Tests, Datenqualität und Modellüberwachung. Die Berechnungen laufen im Browser; zugehöriger Python- und SQL-Code liegt auf GitHub. Der Datenbereich kennzeichnet, was implementiert und was simuliert ist.
Price elasticity (log-log OLS):|Árrugalmasság (log–log lineáris regresszió):|Preiselastizität (Log-Log-Regression):
Seasonal naive + naive + moving average + log-target ridge + gradient-boosting stumps, weights optimised on blocked out-of-fold CV (shrunk toward inverse MAPE²). Prediction|A kombinált előrejelzés öt modell becslését súlyozza. A súlyokat korábbi napokon hangoljuk, a sávot külön időszakon állítjuk be, a hibát pedig az utolsó, ettől elkülönített tesztidőszakon mérjük. Becsült mennyiség:|Die kombinierte Prognose vereint fünf Modelle. Die Gewichte werden mit zeitlich geblockter Kreuzvalidierung und unter Berücksichtigung des Prognosefehlers bestimmt. Geschätzte Menge:
Naive (yesterday)|Naiv modell (tegnapi érték)|Naives Modell (Vortageswert)
Seasonal naive (same weekday last week)|Szezonális naiv modell (az előző hét azonos napja)|Saisonales naives Modell (gleicher Wochentag der Vorwoche)
Moving average 7d|7 napos mozgóátlag|Gleitender 7-Tage-Durchschnitt
Ridge regression (log demand)|Ridge-regresszió (logaritmikus kereslet)|Ridge-Regression (logarithmierte Nachfrage)
Gradient boosting stumps (log demand)|Gradient boosting egyszerű döntési fákkal (logaritmikus kereslet)|Gradient Boosting mit einfachen Entscheidungsbäumen (logarithmierte Nachfrage)
Search order × promotion combinations under budget, capacity, waste and availability constraints. See the Pareto front, apply the recommended plan in one click, undo any time. Expected now: profit|Hasonlítsd össze a rendelési és akciós terveket a költségkeret, a polckapacitás, a selejt és az elérhetőség alapján. A javaslatot alkalmazhatod, majd vissza is vonhatod. Jelenlegi várható nyereség:|Vergleiche Bestell- und Aktionspläne nach Budget, Kapazität, Abschriften und Verfügbarkeit. Du kannst einen Vorschlag übernehmen und wieder rückgängig machen. Derzeit erwarteter Gewinn:
Expected vs AI proposal: profit|A modelljavaslathoz képest várható nyereség:|Erwarteter Gewinn gegenüber dem Modellvorschlag:
· waste|· selejt|· Abschriften
LÉDA pilot store live — customers, queues and shelves are simulated in real time.|Elindult az üzletszimuláció: a vásárlók, a sorok és a készletek alakulását követheted.|Die Marktsimulation läuft. Verfolge Kundschaft, Warteschlangen und Bestände.
A/B test — promotion mechanic|A/B teszt · az akció hatása|A/B-Test · Wirkung der Aktion
Largest forecast miss:|A legnagyobb előrejelzési eltérés:|Größte Prognoseabweichung:
· Day score renormalises the 90 operational points; presentation (10) is scored across the pilot.|· A napi pontszám a 90 üzletmeneti pontból készül. A bemutatás 10 pontja a próba végén számít.|· Die Tageswertung basiert auf 90 Punkten für den Marktbetrieb. Die 10 Präsentationspunkte werden erst zum Pilotende vergeben.
Waste control|Selejt csökkentése|Abschriften senken
Forecast accuracy|Előrejelzés pontossága|Prognosegüte
(15% of final grade).|(az összpontszám 15%-a).|(15 % der Gesamtwertung).
(operations 85% + security 15%:|(üzletmenet 85%, biztonság 15%:|(Marktleistung 85 %, Sicherheit 15 %:
Fürtös paradicsom|Fürtös paradicsom|Rispentomaten
Vajas croissant|Vajas croissant|Buttercroissant
Kovászos kenyér 500 g|Kovászos kenyér, 500 g|Sauerteigbrot, 500 g
Friss tej 1 l|Friss tej, 1 l|Frischmilch, 1 l
Görög joghurt|Görög joghurt|Griechischer Joghurt
Csirkemellfilé|Csirkemellfilé|Hähnchenbrustfilet
Füstölt sonka|Füstölt sonka|Geräucherter Schinken
Vanília fagylalt|Vaníliafagylalt|Vanilleeis
Fagyasztott pizza|Fagyasztott pizza|Tiefkühlpizza
Ásványvíz 1,5 l|Ásványvíz, 1,5 l|Mineralwasser, 1,5 l
Cola üdítő 1,75 l|Kóla, 1,75 l|Cola, 1,75 l
Banán|Banán|Bananen
Vine|Paradicsom|Tomaten
Butter|Croissant|Croissant
Sourdough|Kenyér|Brot
Fresh|Tej|Milch
Greek|Joghurt|Joghurt
Chicken|Csirkemell|Hähnchenbrust
Smoked|Sonka|Schinken
Vanilla|Fagylalt|Speiseeis
Mineral|Ásványvíz|Mineralwasser
Cola|Kóla|Cola
Meat|Hús|Fleisch
Drinks|Italok|Getränke
temp · increases demand|Hőmérséklet · növeli a keresletet|Temperatur · erhöht die Nachfrage
weekdaySun · decreases demand|Vasárnap · csökkenti a keresletet|Sonntag · senkt die Nachfrage
weekdaySat · increases demand|Szombat · növeli a keresletet|Samstag · erhöht die Nachfrage
(yes)|(igen)|(ja)
(no)|(nem)|(nein)
Forecast versus actual demand by product|Előrejelzés és tényleges kereslet termékenként|Prognose und Ist-Nachfrage je Artikel
Revenue by department chart|Forgalom részlegenként, diagram|Umsatz nach Abteilung als Diagramm
Flagship layer: timed incident decisions. Your security score is|Dönts a biztonsági incidensről a megadott időn belül. A biztonsági pontszám súlya:|Entscheide innerhalb der Frist über die Reaktion. Gewicht der Sicherheitswertung:
; response costs hit today’s profit and heavy-handed responses lengthen queues.|; az intézkedések költsége csökkenti a mai nyereséget, a túl szigorú válasz pedig hosszabb sorokat okozhat.|; Reaktionskosten belasten den Tagesgewinn; unverhältnismäßige Maßnahmen können Warteschlangen verlängern.
1. Force password reset + MFA enrolment, hunt for mailbox rules, block sender domain|1. Jelszócsere előírása, többtényezős hitelesítés bekapcsolása, a postafiókszabályok ellenőrzése és a feladó tartományának tiltása|1. Passwortwechsel und Mehrfaktor-Authentifizierung erzwingen, Postfachregeln prüfen und Absenderdomain sperren
2. Block the sender domain and warn staff|2. A feladó tartományának tiltása és a munkatársak figyelmeztetése|2. Absenderdomain sperren und Mitarbeitende warnen
3. Wait for the next security awareness training|3. Várakozás a következő biztonságtudatossági képzésig|3. Auf die nächste Sicherheitsschulung warten
AI Attack · LLM01 Prompt Injection (OWASP) — unlocks after the current alert.|MI-támadás · LLM01 Prompt Injection (OWASP). A mostani riasztás kezelése után nyílik meg.|KI-Angriff · LLM01 Prompt Injection (OWASP). Wird nach Bearbeitung des aktuellen Alarms freigeschaltet.
Phishing wave against store staff:|Adathalászat az üzleti dolgozók ellen:|Phishing-Welle gegen Marktmitarbeitende:
Prompt injection against the AI Copilot:|Utasításbefecskendezés a döntéstámogató ellen:|Prompt Injection gegen den Entscheidungsassistenten:
Managed|Szabályozott|Gesteuert
Largest waste: Vajas croissant (25 units expired). lejárt).|A legtöbb selejt: vajas croissant (25 darab lejárt).|Die höchsten Abschriften: Buttercroissant (25 Stück abgelaufen).
A/B test: no significant difference yet — collect more data before rollout. különbség: a megfigyelt eltérés véletlen is lehet, gyűjts több adatot.|A/B teszt: az eltérés még nem szignifikáns. Bevezetés előtt gyűjts több adatot.|A/B-Test: Die Abweichung ist noch nicht signifikant. Sammle vor der Einführung weitere Daten.
Model drift — high|A modell eltérése · magas|Modelldrift · hoch
Model drift — medium|A modell eltérése · közepes|Modelldrift · mittel
Model drift — low|A modell eltérése · alacsony|Modelldrift · niedrig
Privilege escalation attempt in the dashboard:|Jogosultságbővítési kísérlet az irányítópulton:|Versuch einer Rechteausweitung im Dashboard:
Data exfiltration attempt from Gold layer:|Adatkiviteli kísérlet a Gold rétegből:|Versuch einer Datenexfiltration aus der Gold-Schicht:
Model poisoning / drift attack:|A modell bemeneti adatainak manipulálása:|Manipulation der Modelleingangsdaten:
Promo ended|Az akció véget ért|Aktion beendet
13:10 · lunch peak|13:10 · ebédidős csúcs|13:10 · Mittagsandrang
`;
  var entries = Object.create(null);
  copy.trim().split('\n').forEach(function (line) {
    var p = line.split('|');
    if (p.length === 3) entries[p[0]] = { hu: p[1], de: p[2] };
  });
  // The stepper and mission list emit their symbols inside the text node.
  var stepLabels = ['Briefing','Forecast Lab','Decisions','LÉDA Live Store','Dashboard','Boardroom'];
  stepLabels.forEach(function (name) {
    ['✓ ', '🔒 '].forEach(function (prefix) {
      entries[prefix + name] = {hu:prefix + entries[name].hu, de:prefix + entries[name].de};
    });
  });
  Object.keys(entries).filter(function (name) {
    return /^(Finish the day|Stay within the order|Ask the AI Copilot|🛡 Handle today|Run the A\/B test with|Resolve the POS incident|Act on drift)/.test(name);
  }).forEach(function (name) {
    ['✅ ', '⬜ ', '❌ ', '✓ ', '✗ ', '○ '].forEach(function (prefix) {
      entries[prefix + name] = {hu:prefix + entries[name].hu, de:prefix + entries[name].de};
    });
  });
  var terms = ['Banán','Fürtös paradicsom','Vajas croissant','Kovászos kenyér 500 g','Friss tej 1 l','Görög joghurt','Csirkemellfilé','Füstölt sonka','Vanília fagylalt','Fagyasztott pizza','Ásványvíz 1,5 l','Cola üdítő 1,75 l'];
  var englishNames = ['Bananas','Vine tomatoes','Butter croissant','Sourdough loaf 500 g','Fresh milk 1 l','Greek yogurt','Chicken breast fillet','Smoked ham slices','Vanilla ice cream','Frozen pizza','Mineral water 1.5 l','Cola 1.75 l'];
  var escapeRx = function (s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); };
  terms.forEach(function (term, i) {
    window.FFL10n.pattern([
      ['^'+escapeRx(term)+' · forecast (.+)$', 'Előrejelzés: $1', 'Prognose: $1', 'Forecast: $1'],
      ['^(.+) × '+escapeRx(englishNames[i])+'$', '$1 × '+entries[term].hu, '$1 × '+entries[term].de]
    ]);
  });
  ['Fresh produce','Bakery','Dairy','Meat & cold cuts','Frozen','Drinks & snacks','Promo'].forEach(function (name) {
    window.FFL10n.pattern([
      ['^'+escapeRx(name)+' · daily demand \\(units\\) · LÉDA Budapest pilot store · updated 07:42$', entries[name].hu+' · napi kereslet (db) · budapesti LÉDA-üzlet · frissítve: 07:42', entries[name].de+' · Tagesnachfrage (Stk.) · Budapester LÉDA-Testmarkt · Stand: 07:42 Uhr'],
      ['^'+escapeRx(name)+' stock low$', entries[name].hu+' · alacsony készlet', entries[name].de+' · niedriger Bestand'],
      ['^Restocked '+escapeRx(name)+'$', 'Feltöltve: '+entries[name].hu, 'Aufgefüllt: '+entries[name].de]
    ]);
  });
  ['Read today\'s signals and resolve the incident','Compare models and pick the forecast','Set orders, prices and checkouts','Watch the day play out in the 3D store','Profit, availability, waste and A/B result','Present the headline to leadership'].forEach(function (name) {
    entries[name+' (locked — finish the previous step)'] = {
      hu:entries[name].hu+' (előbb fejezd be az előző lépést)',
      de:entries[name].de+' (zuerst den vorherigen Schritt abschließen)'
    };
  });
  var weekdays = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
  var weather = ['Sunny','Rain','Heatwave'];
  weekdays.forEach(function (day) {
    weather.forEach(function (kind) {

      var labels = {
        '': ['',''],
        ' · payday effect': [' · fizetésnapi hatás',' · Zahltagseffekt'],
        ' · City running race nearby': [' · városi futóverseny a közelben',' · Stadtlauf in der Nähe'],
        ' · payday effect · City running race nearby': [' · fizetésnapi hatás · városi futóverseny a közelben',' · Zahltagseffekt · Stadtlauf in der Nähe']
      };
      Object.keys(labels).forEach(function (suffix) {
        window.FFL10n.pattern([
          ['^'+day+' · (.+)°C · '+kind+suffix+'$', entries[day].hu+' · $1 °C · '+entries[kind].hu+labels[suffix][0], entries[day].de+' · $1 °C · '+entries[kind].de+labels[suffix][1]]
        ]);
      });
    });
    ['Naive','Moving average','Regression'].forEach(function (model) {
      entries['LÉDA Budapest pilot store · '+day+' · model '+model] = {
        hu:'budapesti LÉDA-üzlet · '+entries[day].hu+' · modell: '+entries[model].hu,
        de:'Budapester LÉDA-Testmarkt · '+entries[day].de+' · Modell: '+entries[model].de
      };
    });
  });
  ['Monday baseline: the pilot starts as promotion week opens.','Missing and duplicated POS data in the morning pipeline.','34°C, payday, a competitor promotion — and the model is drifting.'].forEach(function (headline) {
    window.FFL10n.pattern([
      ['^'+escapeRx(headline)+' Confidence reflects backtest MAPE of (.+)%\\.$',
        entries[headline].hu+' A visszateszt MAPE-értéke $1%.',
        entries[headline].de+' Der MAPE im Rücktest beträgt $1 %.']
    ]);
  });
  window.FFL10n.add(entries);
  window.FFL10n.pattern([
    ["^Day (\\d+) / 3 · (.+) · (.+)$", "$1. nap / 3 · $2 · $3", "Tag $1 / 3 · $2 · $3"],
    ["^Day (\\d+) · (\\d\\d:\\d\\d)$", "$1. nap · $2", "Tag $1 · $2"],
    ["^Day (\\d+) —$", "$1. nap ·", "Tag $1 ·"],
    ["^Day (\\d+) ·$", "$1. nap ·", "Tag $1 ·"],
    ["^Mini-incident · (.+) difficulty$", "Kisebb incidens · $1 nehézség", "Kleiner Vorfall · Schwierigkeit: $1"],
    ["^Forecast Lab · Day (\\d+) demand planning$", "Kereslettervezés · $1. nap", "Absatzplanung · Tag $1"],
    ["^Decision board · Day (\\d+)$", "Döntések · $1. nap", "Entscheidungen · Tag $1"],
    ["^Store operations · Day (\\d+) · LÉDA Budapest pilot store$", "Üzletmenet · $1. nap · budapesti LÉDA-üzlet", "Marktbetrieb · Tag $1 · Budapester LÉDA-Testmarkt"],
    ["^Evening dashboard · Day (\\d+) results$", "Nap végi eredmények · $1. nap", "Tagesauswertung · Tag $1"],
    ["^Boardroom review · Day (\\d+)$", "Vezetői értékelés · $1. nap", "Auswertung mit der Geschäftsleitung · Tag $1"],
    ["^Start Day (\\d+) →$", "Tovább: $1. nap →", "Weiter zu Tag $1 →"],
    ["^Option ([ABC])$", "$1 válasz", "Antwort $1"],
    ["^Demand history and forecast chart for (.+)$", "Korábbi és előre jelzett kereslet: $1", "Bisherige und prognostizierte Nachfrage: $1"],
    ["^Order quantity for (.+)$", "Rendelendő mennyiség: $1", "Bestellmenge: $1"],
    ["^Discount for (.+)$", "Kedvezmény: $1", "Rabatt: $1"],
    ["^(\\d+) tills$", "$1 pénztár", "$1 Kassen"],
    ["^Shelf life (\\d+)d$", "Eltarthatóság: $1 nap", "Haltbarkeit: $1 Tage"],
    ["^Margin (.+%)$", "Fedezeti hányad: $1", "Deckungsbeitragsquote: $1"],
    ["^High stockout risk · (\\d+%)$", "Magas készlethiány-kockázat · $1", "Hohes Fehlbestandsrisiko · $1"],
    ["^Medium stockout risk · (\\d+%)$", "Közepes készlethiány-kockázat · $1", "Mittleres Fehlbestandsrisiko · $1"],
    ["^Low stockout risk · (\\d+%)$", "Alacsony készlethiány-kockázat · $1", "Niedriges Fehlbestandsrisiko · $1"],
    ["^footfall target (\\d+)(.*)$", "Célzott látogatószám: $1$2", "Angestrebte Kundenfrequenz: $1$2"],
    ["^wait ≈ (.+) min · (\\d+) till\\(s\\)$", "Becsült várakozás: $1 perc · $2 pénztár", "Geschätzte Wartezeit: $1 Min. · $2 Kassen"],
    ["^lost sales (\\d+) · promo (\\d+)%$", "Elmaradt eladások: $1 · akciós készlet: $2%", "Ausgefallene Verkäufe: $1 · Aktionsbestand: $2 %"],
    ["^Forecast \\(Naive\\)$", "Előrejelzés (naiv modell)", "Prognose (naives Modell)"],
    ["^Forecast \\(Moving average\\)$", "Előrejelzés (mozgóátlag)", "Prognose (gleitender Durchschnitt)"],
    ["^Forecast \\(Regression\\)$", "Előrejelzés (regresszió)", "Prognose (Regression)"],
    ["^(\\d[\\d ,.  ]*) units$", "$1 db", "$1 Stk."],
    ["^🎯 Daily missions · (\\d+/\\d+) done$", "🎯 Napi célok · $1 teljesült", "🎯 Tagesziele · $1 erreicht"],
    ["^🎯 Missions (\\d+/\\d+)$", "🎯 Napi célok: $1", "🎯 Tagesziele: $1"],
    ["^weight (\\d+)%$", "súly: $1%", "Gewichtung: $1 %"],
    ["^Conversion · n=([\\d ,]+) shoppers$", "Vásárlási arány · $1 vásárló", "Kaufquote · $1 Personen"],
    ["^Toggle Weekday feature$", "A hét napja: be- vagy kikapcsolás", "Wochentag ein- oder ausschalten"],
    ["^Toggle Weather feature$", "Időjárás: be- vagy kikapcsolás", "Wetter ein- oder ausschalten"],
    ["^Toggle Promotion feature$", "Akció: be- vagy kikapcsolás", "Aktion ein- oder ausschalten"],
    ["^Toggle Price level feature$", "Árszint: be- vagy kikapcsolás", "Preisniveau ein- oder ausschalten"],
    ["^Toggle Payday feature$", "Fizetésnap: be- vagy kikapcsolás", "Zahltag ein- oder ausschalten"],
    ["^Toggle Local event feature$", "Helyi esemény: be- vagy kikapcsolás", "Lokale Veranstaltung ein- oder ausschalten"]
    ,["^(✅|⬜|❌|✓|✗|○) Keep availability ≥ (\\d+)%$", "$1 Tartsd az áruelérhetőséget legalább $2%-on", "$1 Halte die Warenverfügbarkeit bei mindestens $2 %"],
    ["^(✅|⬜|❌|✓|✗|○) Keep waste ≤ (\\d+)% of handled units$", "$1 A kezelt áru legfeljebb $2%-a legyen selejt", "$1 Schreibe höchstens $2 % der umgeschlagenen Einheiten ab"],
    ["^— Calmer demand, generous budget, no surprise incidents\\. Built for a 3-minute review\\.$", "— Kiegyenlített kereslet, nagyobb rendelési keret és váratlan fennakadás nélküli, rövid bemutató.", "— Ruhigere Nachfrage, großzügiges Budget und keine unerwarteten Störungen. Für einen kurzen Einblick gedacht."],
    ["^\\.?(?:· )?R² (.+) · n=(\\d+)\\. A 10% price cut implies roughly (\\d+)% volume uplift before margin effects\\.$", "· R² $1 · n=$2. A becslés szerint 10%-os árcsökkentés mintegy $3%-kal növelné a mennyiséget, a fedezet változását nem számítva.", "· R² $1 · n=$2. Eine Preissenkung um 10 % erhöht die Menge demnach um etwa $3 %, ohne Berücksichtigung der Margenwirkung."],
    ["^units, 80% conformal interval ([\\d –.,]+) \\(backtest coverage (\\d+)% at 80% nominal\\), ensemble backtest MAPE (.+%) vs best single model (.+)\\.$", "db; 80%-os előrejelzési intervallum: $1 (visszateszt: $2% lefedettség), a kombinált modell visszatesztjének MAPE-értéke $3.", "Stk.; 80-%-Prognoseintervall: $1 (Abdeckung im Rücktest: $2 %), MAPE der kombinierten Prognose im Rücktest: $3."],
    ["^\\(([+−-]?[\\d.,]+%) vs yesterday\\)$", "($1 a tegnapihoz képest)", "($1 gegenüber gestern)"],
    ["^Order budget · Recruiter$", "Rendelési keret · gyors bemutató", "Bestellbudget · Kurzdemo"],
    ["^Order budget · Standard$", "Rendelési keret · normál", "Bestellbudget · Standard"],
    ["^Order budget · Expert$", "Rendelési keret · haladó", "Bestellbudget · Fortgeschritten"],
    ["^\\((.+) vs AI proposal\\) · availability$", "($1 a modelljavaslathoz képest) · áruelérhetőség", "($1 gegenüber dem Modellvorschlag) · Warenverfügbarkeit"],
    ["^\\((.+) pp\\) · waste$", "($1 százalékpont) · selejt", "($1 Prozentpunkte) · Abschriften"],
    ["^LÉDA Live Store · (\\d+) customers · (\\d+) served · (\\d+) entered$", "LÉDA · $1 vásárló bent · $2 fizetett · $3 érkezett", "LÉDA · $1 im Markt · $2 bedient · $3 eingetreten"],
    ["^FPS (.+) · Full HD plate · quality high$", "FPS $1 · Full HD 2D-nézet · magas minőség", "FPS $1 · Full-HD-2D-Ansicht · hohe Qualität"],
    ["^⚠ 3D failed: .+ — showing 2D plate fallback\\.$", "⚠ Nem sikerült betölteni a 3D nézetet. A szimuláció 2D-ben fut tovább.", "⚠ Die 3D-Ansicht konnte nicht geladen werden. Die Simulation läuft in 2D weiter."],
    ["^at (\\d+) checkouts$", "$1 pénztárnál", "an $1 Kassen"],
    ["^Price level ([+−-]?[\\d.,]+)%$", "Árszint: $1%", "Preisniveau: $1 %"],
    ["^(\\d+) cashiers? on tills$", "$1 pénztáros a kasszáknál", "Kassenpersonal im Einsatz: $1"],
    ["^(\\d+) restockers? on the floor$", "$1 árufeltöltő az eladótérben", "Warenverräumung auf der Fläche: $1"],
    ["^(\\d+) waiting at (\\d+) till\\(s\\) — add a cashier to drain it\\.$", "$1 vásárló vár $2 pénztárnál. Nyiss egy újabb pénztárat, hogy gyorsabban haladjon a sor.", "$1 Personen warten an $2 Kassen. Öffne eine weitere Kasse, um die Wartezeit zu verkürzen."],
    ["^queue ([\\d.,]+) min avg$", "átlagos várakozás: $1 perc", "Wartezeit im Mittel: $1 Min."],
    ["^([\\d.,]+%) avail\\.$", "$1 elérhetőség", "$1 verfügbar"],
    ["^(\\d+) waste$", "$1 db selejt", "$1 Stk. Abschriften"],
    ["^([\\d ,.]+) units · (.+)$", "$1 db · $2", "$1 Stk. · $2"],
    ["^at (.+%) vs actual — review its feature set before tomorrow\\.$", "$1 a tényleges értékhez képest. Holnapra ellenőrizd a modell bemeneti változóit.", "$1 gegenüber dem Ist-Wert. Prüfe vor morgen die Eingangsmerkmale des Modells."],
    ["^over (\\d+) incidents\\) · Profit (.+) on revenue (.+) · (\\d+) units wasted · (\\d+) units of lost sales\\.$", "$1 incidens) · Nyereség: $2 · Forgalom: $3 · Selejt: $4 db · Elmaradt eladás: $5 db.", "$1 Vorfälle) · Gewinn: $2 · Umsatz: $3 · Abschriften: $4 Stk. · Entgangene Verkäufe: $5 Stk."],
    ["^([\\d.,]+)% on-shelf \\(70% → 0, 98% → 100\\)$", "$1% polci elérhetőség (70%: 0 pont, 98%: 100 pont)", "$1 % Regalverfügbarkeit (70 %: 0 Punkte, 98 %: 100 Punkte)"],
    ["^([\\d.,]+)% of handled units wasted \\(20% → 0, 2% → 100\\)$", "A kezelt áru $1%-a selejt (20%: 0 pont, 2%: 100 pont)", "$1 % der umgeschlagenen Einheiten abgeschrieben (20 %: 0 Punkte, 2 %: 100 Punkte)"],
    ["^Queue (.+) min \\+ stockouts drive this$", "Várakozás: $1 perc; a készlethiány is számít", "Wartezeit: $1 Min.; Fehlbestände fließen ebenfalls ein"],
    ["^MAPE (.+)% \\(35% → 0, 5% → 100\\)$", "MAPE $1% (35%: 0 pont, 5%: 100 pont)", "MAPE $1 % (35 %: 0 Punkte, 5 %: 100 Punkte)"]
    ,["^Keep availability ≥ (\\d+)%$", "Tartsd az áruelérhetőséget legalább $1%-on", "Halte die Warenverfügbarkeit bei mindestens $1 %"],
    ["^Keep waste ≤ (\\d+)% of handled units$", "A kezelt áru legfeljebb $1%-a legyen selejt", "Schreibe höchstens $1 % der umgeschlagenen Einheiten ab"],
    ["^€([\\d.,]+)/min$", "$1 EUR/perc", "$1 €/Min."],
    ["^([\\d.,]+/[\\d.,]+) · ([+−-]?[\\d.,]+) pts$", "$1 · $2 pont", "$1 · $2 Pkt."],
    ["^Margin (.+)% \\(−5% → 0 pts, \\+28% → 100\\)$", "Fedezeti hányad: $1% (−5%: 0 pont, +28%: 100 pont)", "Deckungsbeitragsquote: $1 % (−5 %: 0 Punkte, +28 %: 100 Punkte)"],
    ["^Lift (.+)% · 95% CI \\[(.+)%, (.+)%\\] \\(percentage points\\)\\. Do not roll out on this evidence; extend the test or increase sample\\.$", "Változás: $1%; 95%-os konfidenciaintervallum: $2–$3 százalékpont. A bevezetéshez még nem elég az adat: folytasd a tesztet, vagy növeld a mintát.", "Veränderung: $1 %; 95-%-Konfidenzintervall: $2 bis $3 Prozentpunkte. Für die Einführung reicht die Datenlage nicht. Verlängere den Test oder vergrößere die Stichprobe."],
    ["^Lift (.+)% · 95% CI \\[(.+)%, (.+)%\\] \\(percentage points\\)\\. Evidence supports rollout — with margin guardrails\\.$", "Változás: $1%; 95%-os konfidenciaintervallum: $2–$3 százalékpont. Az eredmény támogatja a bevezetést, ha a fedezetet is figyelembe vesszük.", "Veränderung: $1 %; 95-%-Konfidenzintervall: $2 bis $3 Prozentpunkte. Die Ergebnisse sprechen für die Einführung, sofern der Deckungsbeitrag im Blick bleibt."],
    ["^Identity & Access (\\d+) · API Security (\\d+) · Data Protection (\\d+) · Application Security (\\d+) · Monitoring & Detection (\\d+) · Incident Readiness (\\d+)$", "Azonosítás és hozzáférés $1 · API-védelem $2 · Adatvédelem $3 · Alkalmazásbiztonság $4 · Megfigyelés és észlelés $5 · Incidensfelkészültség $6", "Identität und Zugriff $1 · API-Sicherheit $2 · Datenschutz $3 · Anwendungssicherheit $4 · Überwachung und Erkennung $5 · Vorfallbereitschaft $6"]
    ,["^([+−-][\\d ,.]+) units$", "$1 db", "$1 Stk."],
    ["^\\(([+−-][\\d.,]+) pp\\)$", "($1 százalékpont)", "($1 Prozentpunkte)"],
    ["^([+−-][\\d.,]+) pp$", "$1 százalékpont", "$1 Prozentpunkte"],
    ["^stocked out by (\\d+) units — availability, not demand, capped its revenue\\.$", "esetében $1 egységnyi eladás maradt el készlethiány miatt. A forgalmat nem a kereslet korlátozta.", "war um $1 Einheiten unterdeckt. Der Bestand hat den Umsatz begrenzt, nicht die Nachfrage."],
    ["^drove waste \\((\\d+) units\\)\\. Earlier markdown or a tighter order protects margin\\.$", "esetében $1 egység lett selejt. A korábbi leárazás vagy a pontosabb rendelés javíthatja a fedezetet.", "verursachte Abschriften von $1 Einheiten. Ein früherer Preisnachlass oder eine knappere Bestellung kann den Deckungsbeitrag schützen."],
    ["^PSI ([\\d.,]+) · threshold 0\\.25$", "PSI $1 · küszöb: 0,25", "PSI $1 · Schwellenwert: 0,25"],
    ["^\\(([+−-][\\d.,]+) vs yesterday\\) · Day score renormalises the 90 operational points; presentation \\(10\\) is scored across the pilot\\.$", "($1 a tegnapihoz képest) · A napi pontszám a 90 üzletmeneti pontból készül. A bemutatás 10 pontja a próba végén számít.", "($1 gegenüber gestern) · Die Tageswertung basiert auf 90 Punkten für den Marktbetrieb. Die 10 Präsentationspunkte werden erst zum Pilotende vergeben."],
    ["^Not quite\\. Correct\\. Elasticity tells you whether volume compensates margin\\. The dashboard separates revenue theatre from profit reality\\.$", "Nem ez a legjobb válasz. Az árérzékenység segít eldönteni, hogy a többleteladás ellensúlyozza-e az egységenként kisebb fedezetet. Nézd külön a forgalmat és a nyereséget.", "Das ist nicht die beste Antwort. Die Preiselastizität zeigt, ob Mehrabsatz die geringere Stückmarge ausgleicht. Betrachte Umsatz und Gewinn getrennt."],
    ["^Not quite\\. Correct\\. Data quality is not housekeeping — it is forecast accuracy\\. Bronze keeps raw truth, Silver enforces trust\\.$", "Nem ez a legjobb válasz. Az adatminőség közvetlenül hat az előrejelzésre. A Bronze réteg megőrzi a nyers adatot, a Silver már ellenőrzött adatot ad tovább.", "Das ist nicht die beste Antwort. Die Datenqualität wirkt sich direkt auf die Prognose aus. Bronze bewahrt die Rohdaten auf, Silver verarbeitet sie zu geprüften Daten weiter."],
    ["^Not quite\\. Correct\\. Retrain, enrich features, monitor\\. That is ML operations — not a one-off model, a managed system\\.$", "Nem ez a legjobb válasz. A modell üzemben tartásához az újratanítás, a bemeneti változók javítása és a rendszeres ellenőrzés együtt kell.", "Das ist nicht die beste Antwort. Nachtraining, bessere Merkmale und regelmäßige Überwachung gehören zum laufenden Modellbetrieb."]
  ]);
})();
