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

V prohlížeči se ukládá postup (`tlapkov.progress`), rozehraná hra (`tlapkov.game`), nastavení (`tlapkov.settings`) a jazyk (`tlapkov.lang`). Každá adresa má vlastní úložiště, postup z localhostu tedy na webu neuvidíš.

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
| Rychlost 1×, 2×, 3× | tlačítko | F |
| Zrušit výběr | pravé tlačítko | Esc |
| Menu | tlačítko | Esc, když nic není vybrané |
| Vypnout zvuk | Menu → Nastavení | M |

## Vývoj

- `npm test` ověří pravidla.
- `npm run balance -- 400` přehraje 400 her za každý typ hráče, způsob volby cesty, styl balíčku, vůdkyni a stupeň obtížnosti a vypíše výhry. Trvá několik minut, s menším číslem méně.
- `npm run build` připraví verzi do složky `dist`.

| Kde | Co |
|---|---|
| `src/sim/data.ts` | Čísla: pravidla, karty, styly, rádkyně, slizy, odemykání a stupně obtížnosti |
| `src/sim/encounters.ts` | Vlny, cesty na výběr, jejich odměny a události |
| `src/sim/game.ts` | Pravidla hry, bez obrazu. Umí se uložit a načíst |
| `src/sim/progress.ts` | Postup mezi hrami: hvězdičky, rekordy, načtení uloženého stavu |
| `src/sim/bot.ts` | Automatický hráč |
| `src/ui/art.ts` | Kresba postav, slizů, budov a karet |
| `src/ui/scene.ts` | Bojiště a efekty |
| `src/ui/main.ts` | Ovládání, ukazatele, menu a okna |
| `src/ui/glossary.ts` | Přehled „Kdo je kdo“ |
| `src/ui/settings.ts` | Nastavení hráče |
| `src/i18n.ts`, `src/i18n/` | Jazyky a slovníky |

### Texty a překlady

Texty se píšou česky rovnou v kódu jako `tr('Vlna {0}', n)`. Český text je zároveň klíč do slovníku `src/i18n/en.ts`. Když překlad chybí nebo přebývá, `npm test` ho vypíše. Další jazyk přidáš jako nový slovník a zapíšeš ho do `LANGS` a `DICTS` v `src/i18n.ts`.
