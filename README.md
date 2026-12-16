# Tlapkov

Karetní obrana města v reálném čase, prototyp. Pravidla a záměr popisuje [NAVRH.md](NAVRH.md).

Hrát můžeš rovnou na https://tomasbruckner.github.io/tlapkov/. Postup se ukládá v prohlížeči, na jiném zařízení tedy začneš od začátku.

## Spuštění

Potřebuješ Node 24.

```powershell
npm install
npm run dev
```

Hra pak běží na http://localhost:5273. Konkrétní hru spustíš přes `?seed=7` v adrese.

Postup (hvězdičky, rekordy, odemčené věci) se ukládá v prohlížeči pod klíčem `tlapkov.progress`. Rozehraná hra se neukládá: obnovení stránky ji ukončí, hvězdičky za odražené vlny ti ale zůstanou.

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
- `npm run balance -- 400` přehraje 400 her za každý typ hráče, způsob volby cesty, vůdkyni a stupeň obtížnosti a vypíše výhry. Trvá asi 6 minut, s menším číslem méně.
- `npm run build` připraví verzi do složky `dist`.

| Kde | Co |
|---|---|
| `src/sim/data.ts` | Čísla: pravidla, karty, slizy, odemykání a stupně obtížnosti |
| `src/sim/encounters.ts` | Vlny, cesty na výběr, jejich odměny a události |
| `src/sim/game.ts` | Pravidla hry, bez obrazu |
| `src/sim/progress.ts` | Postup mezi hrami: hvězdičky, rekordy, načtení uloženého stavu |
| `src/sim/bot.ts` | Automatický hráč |
| `src/ui/art.ts` | Kresba postav, slizů, budov a karet |
| `src/ui/scene.ts` | Bojiště a efekty |
| `src/ui/main.ts` | Ovládání, ukazatele a okna |
