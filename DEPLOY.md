# Fresh Forecast — deploy és GitHub (állapot 2026-12-19, frissítve)

László létrehozta a GitHub repót (HenrikFaul/fresh-forecast, üres, publikus),
de a Muse GitHub App még nincs kijelölve rá: a feltöltés 403
"Resource not accessible by integration". Teendő: a GitHub App
beállításaiban (https://github.com/apps/meta-muse-ai/installations/new)
ki kell jelölni a fresh-forecast repót.

A Vercel fresh-forecast projekt a henrik-fauls-projects team-ben továbbra
sem látszik (csak az apex), létrehozása 403 forbidden. Valószínűleg
személyes fiókban jött létre, vagy nem fejeződött be az import.
Teendő: a henrik-fauls-projects team-ben Add New → Project → importáld a
HenrikFaul/fresh-forecast repót, Deployment Protection: None.


László jóváhagyta a Vercel deployt és GitHub feltöltést. A connectorok
kapcsolata él (Vercel team: henrik-fauls-projects, GitHub: HenrikFaul),
de mindkét integráció csak olvasásra és meglévő projektekre jogosult:

- Vercel `create_project` és `create_deployment` (új projekt):
  **403 forbidden — "You don't have permission to create the project."**
  A team-ben csak az `apex` projekt látszik; azt nem írjuk felül.
- GitHub `create_repository`:
  **403 — "Resource not accessible by integration."**

## Amit Lászlónak kell tennie (2 perc)

1. Vercel: hozz létre egy üres projektet **fresh-forecast** néven a
   henrik-fauls-projects team-ben (Add New → Project, Git repo nélkül is jó),
   és kapcsold ki a Deployment Protectiont (Settings → Deployment Protection
   → None), hogy az interjúztatók bejelentkezés nélkül elérjék.
2. GitHub: hozz létre egy publikus repót **fresh-forecast** néven
   (github.com/new), majd a Muse GitHub App beállításában jelöld ki
   ezt a repót is, hogy Muse feltölthesse.

Utána Muse azonnal: deployolja a `game/` mappát productionként
(API endpointokkal és biztonsági fejlécekkel), ellenőrzi az éles URL-t,
a CSP/HSTS fejléceket és az API-t, feltölti a kódot GitHubra,
QR-kódot készít, és beírja a linkeket a jelentkezési csomagba.

## Alternatíva saját gépről (ha gyorsabb)

```bash
cd game
npx vercel deploy --prod        # projekt: fresh-forecast
```

GitHubra a teljes csomag (bináris assetekkel együtt) helyi git push-sal
megy fel a leggyorsabban; a connector snapshot-push csak UTF-8 fájlokat
tud (max 16 MiB), az assetekhez helyi push vagy egyenkénti feltöltés kell.
