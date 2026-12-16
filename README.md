# Tlapkov

Karetní obrana města v reálném čase, prototyp. Pravidla a záměr popisuje [NAVRH.md](NAVRH.md).

## Spuštění

Potřebuješ Node 24.

```powershell
npm install
npm run dev
```

Hra pak běží na http://localhost:5273. Konkrétní hru spustíš přes `?seed=7` v adrese.

## Ovládání

| Akce | Myš | Klávesa |
|---|---|---|
| Vybrat nebo zahrát kartu | klik, nebo přetažení na bojiště | 1–8 |
| Zvolit stranu | klik na bojiště | A / D nebo šipky |
| Nová ruka | tlačítko vpravo dole | R |
| Výprodej Starostky | tlačítko vlevo dole | Q |
| Zavolat vlnu dřív | tlačítko nahoře | N |
| Přesunout obránkyni | klik na ni, pak na cíl | A / D |
| Vybrat všechny stejné u hradby | dvojklik | |
| Přesunout celou hradbu | šipka nad hradbou | |
| Pauza | tlačítko | mezerník |
| Zrušit výběr | pravé tlačítko | Esc |
| Zvuk | tlačítko | M |

## Vývoj

- `npm test` ověří pravidla.
- `npm run balance -- 400` přehraje 400 her za každý typ hráče a vypíše obtížnost.
- `npm run build` připraví verzi do složky `dist`.

| Kde | Co |
|---|---|
| `src/sim/data.ts` | Všechna čísla, karty, slizy a vlny. Vyvážení se mění tady |
| `src/sim/game.ts` | Pravidla hry, bez obrazu |
| `src/sim/bot.ts` | Automatický hráč |
| `src/ui/art.ts` | Kresba postav, slizů, budov a karet |
| `src/ui/scene.ts` | Bojiště a efekty |
| `src/ui/main.ts` | Ovládání, ukazatele a okna |
