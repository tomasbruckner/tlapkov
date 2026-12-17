# Tlapkov

Karetní obrana města v reálném čase, prototyp. Pravidla a záměr popisuje [NAVRH.md](NAVRH.md).

Hrát můžeš rovnou na https://tomasbruckner.github.io/tlapkov/. Postup se ukládá v prohlížeči. Na jiné zařízení ho přeneseš zálohou: Menu → Nastavení → Záloha postupu.

## Spuštění

Potřebuješ Node 24.

```powershell
npm install
npm run dev
```

Hra pak běží na http://localhost:5273. Konkrétní hru spustíš přes `?seed=7` v adrese.

V prohlížeči se ukládá postup (`tlapkov.progress`), rozehraná hra (`tlapkov.game`), nastavení (`tlapkov.settings`), jazyk (`tlapkov.lang`), odehrané hry (`tlapkov.history`), chyby (`tlapkov.errors`), naposledy přečtené novinky (`tlapkov.seen`) a jestli hráč přeskočil průvodce (`tlapkov.guide`). Každá adresa má vlastní úložiště, postup z localhostu tedy na webu neuvidíš, dokud ho nepřeneseš zálohou.

## Ovládání

| Akce | Myš | Prst | Klávesa |
|---|---|---|---|
| Vybrat nebo zahrát kartu | klik, nebo přetažení na bojiště | klepnutí, nebo přetažení | 1–8 |
| Přečíst si kartu zblízka | | podržet | |
| Zvolit stranu | klik na bojiště | klepnutí na bojiště | A / D nebo šipky |
| Postavit budovu | klik na zvýrazněné místo ve městě | klepnutí na zvýrazněné místo | A / D postaví na první volné místo na straně |
| Vylepšit budovu | klik na ni, pak na Vylepšit | klepnutí na ni, pak na Vylepšit | |
| Nová ruka | tlačítko vpravo dole | tlačítko vpravo dole | R |
| Výprodej Starostky | tlačítko vlevo dole | tlačítko vlevo dole | Q |
| Zavolat vlnu dřív | tlačítko nahoře | tlačítko nahoře | N |
| Přesunout obránkyni | klik na ni, pak na cílovou hradbu, i když u ní někdo stojí | klepnutí na ni, pak na cílovou hradbu | A / D |
| Vybrat víc obránkyň | tažením rámeček přes ně | tažením rámeček přes ně | |
| Přidat k výběru nebo odebrat | Shift a klik, Shift a rámeček jen přidává | | |
| Vybrat všechny stejné u hradby | dvojklik | dvojité klepnutí | |
| Přesunout celou hradbu | šipka nad hradbou | šipka nad hradbou | |
| Co která věc znamená | najet myší | podržet, u ukazatelů stačí klepnout | |
| Pauza | tlačítko | tlačítko | mezerník |
| Rychlost 0,5×, 1×, 2×, 3× | tlačítko | tlačítko | F |
| Zrušit výběr | pravé tlačítko | klepnout znovu na kartu nebo obránkyni | Esc |
| Menu | tlačítko | tlačítko | Esc, když nic není vybrané |
| Vypnout zvuk | Menu → Nastavení | Menu → Nastavení | M |

Telefon se drží na šířku, tablet jde i na výšku.

## Vývoj

- `npm test` ověří pravidla.
- `npm run test:browser` hru sestaví a zahraje v nainstalovaném Chromu: menu, karty, okna mezi vlnami, uložení i konec hry. Trvá asi 40 s, zkoušky běží po třech naráz (počet změní `AT_ONCE`). Nová zkouška ať nečeká pevný čas, ale na to, co má nastat. Když čeká hlavně na herní čas, zrychlí jí hodiny stránky `rate`.
- `npm run balance -- 400` přehraje 400 her za každý typ hráče, způsob volby cesty, styl balíčku, vůdkyni a stupeň obtížnosti a vypíše výhry. Běží na polovině jader s nízkou prioritou a trvá několik minut, s menším číslem méně. K vydání potřeba není, pouští se jen při ladění obtížnosti. V závorce je rozdíl proti základu v `tools/balance.json`, vykřičník znamená víc, než dělá náhoda. Když jsou nová čísla v pořádku, ulož je jako základ přes `npm run balance -- 400 --save`.
- `npm run build` připraví verzi do složky `dist`.

| Kde | Co |
|---|---|
| `src/sim/data.ts` | Čísla: pravidla, karty, styly, rádkyně, slizy, odemykání a stupně obtížnosti |
| `src/sim/branches.ts` | Druhá větev vylepšení obránkyň a výcviky, které ji odemykají |
| `src/sim/encounters.ts` | Vlny, cesty na výběr a jejich odměny |
| `src/sim/events.ts` | Události a jejich pokračování |
| `src/sim/endless.ts` | Nekonečný režim: skládání vln po desáté a jejich síla |
| `src/sim/game.ts` | Pravidla hry, bez obrazu. Umí se uložit a načíst |
| `src/sim/ledger.ts` | Účet hry pro souhrn: kdo kolik zranil a co vzala městu která vlna |
| `src/sim/progress.ts` | Postup mezi hrami: hvězdičky, rekordy, načtení uloženého stavu |
| `src/sim/feats.ts` | Úspěchy: názvy a podmínky |
| `src/sim/challenges.ts` | Výzvy: balíček, vlny a pravidla každé z nich |
| `src/sim/bot.ts` | Automatický hráč |
| `src/ui/art.ts` | Kresba postav, slizů, budov a karet |
| `src/ui/event-art.ts` | Obrázky k událostem |
| `src/ui/scene.ts` | Bojiště |
| `src/ui/bosses.ts` | Představení finálních bossů: příchod, varování, kousky a konce |
| `src/ui/attacks.ts`, `src/ui/effects.ts` | Útok každé obránkyně, rozplácnutí, suť, stavba a další efekty v boji |
| `src/ui/quips.ts`, `src/ui/talk.ts` | Hlášky: texty, výběr a časování bez stránky, kdo mluví a kresba bublin |
| `src/ui/jokes.ts` | Skryté vtípky na bojišti: místa, texty, co se stane po kliknutí |
| `src/ui/townsfolk.ts`, `src/ui/coins.ts` | Obyvatelky na náměstí, rybky letící k počítadlu |
| `src/ui/card-fx.ts`, `src/ui/celebrate.ts`, `src/ui/motion.css` | Pohyb karet a oken, výhra, prohra a odemčení |
| `src/ui/motion.ts` | Pozná omezený pohyb v systému. Třesení a velké efekty se pak vynechají |
| `src/ui/sprites.ts` | Předkreslené obrázky, aby plné bojiště běželo plynule |
| `src/ui/main.ts` | Spuštění a smyčka hry |
| `src/ui/app.ts` | Stav společný pro celou obrazovku, ukládání |
| `src/ui/session.ts` | Začátek, pauza a pokračování hry |
| `src/ui/controls.ts`, `src/ui/hand.ts` | Myš a klávesy, karty v ruce |
| `src/ui/pick.ts` | Výběr obránkyň: kdo je v rámečku a kam klik vybrané pošle |
| `src/ui/touch.css`, `src/ui/touch.ts`, `src/ui/device.ts` | Vzhled pro telefon a tablet, výzva k otočení, celá obrazovka |
| `src/ui/explain.ts` | Vysvětlivky po podržení prstu. Berou text z `title`, u skupin z `data-tip` |
| `src/ui/hud.ts`, `src/ui/wave.ts`, `src/ui/feedback.ts` | Ukazatele kolem bojiště, číslo vlny, krátké zprávy |
| `src/ui/windows.ts`, `src/ui/end.ts` | Okna během hry a po ní |
| `src/ui/guide-steps.ts`, `src/ui/guide.ts` | Průvodce první hrou: kroky a texty bez stránky, bublina a zvýraznění |
| `src/ui/summary.ts` | Souhrn hry ze záznamu v deníku, po hře i v Odehraných hrách |
| `src/ui/menu.ts`, `src/ui/setup.ts`, `src/ui/stars.ts` | Menu, okno před novou hrou, hvězdičky |
| `src/ui/feats.ts`, `src/ui/prizes.ts` | Úspěchy ve hře a v menu, obrázky výzdoby za ně |
| `src/ui/challenges.ts` | Výzvy v menu a okno po nich |
| `src/ui/panel.ts`, `src/ui/crash.ts` | Základ všech oken, zachycení chyb |
| `src/ui/glossary.ts` | Přehled „Kdo je kdo“ |
| `src/ui/pool.ts` | Vypínání odemčených karet před hrou |
| `src/ui/settings.ts` | Nastavení hráče a zápis do prohlížeče |
| `src/ui/backup.ts`, `src/ui/backup-ui.ts` | Záloha postupu: obsah a ověření, okna pro uložení a nahrání |
| `src/ui/journal.ts`, `src/ui/about.ts` | Deník her a chyb, okna s novinkami, hrami a hlášením |
| `src/changelog.ts` | Novinky ukázané ve hře |
| `src/i18n.ts`, `src/i18n/` | Jazyky a slovníky |

### Vydání nové verze

1. Zvyš číslo: `npm version minor --no-git-tag-version` pro nový obsah, `patch` pro opravy.
2. Přidej záznam na začátek `src/changelog.ts` a jeho překlad. Že sedí s `package.json`, hlídá test.
3. Spusť `npm run samples`. Uloží rozehrané hry z téhle verze do `test/saves` a testy pak hlídají, že je každá další verze umí dohrát.
4. Commitni a označ: `git tag v0.5.0`. Nahrání do `main` novou verzi samo nasadí na web.

Vedle čísla verze je v hlášení i zkratka commitu, takže jde poznat přesné sestavení.

### Rozehraná hra a nová verze

Hráč nesmí aktualizací přijít o rozehranou hru. Nový údaj ve stavu hry proto dostane při načtení výchozí hodnotu. U obránkyň, slizů, budov a hradeb patří do `FRESH` v `src/sim/game.ts`. Když údaj přejmenuješ nebo zrušíš, převeď starší hru v `Game.load`. Na obojí upozorní `test/save.test.ts`.

Když by výchozí hodnota o starší hře tvrdila něco, co se neví, použij `null`. Třeba `cardsPlayed`: prázdný záznam by znamenal, že hráč zatím nic nezahrál, a dostal by úspěch, který si nezasloužil.

### Nový úspěch nebo výzdoba

Úspěch přidáš do `FEATS` v `src/sim/feats.ts` a jeho zkoušku do `test/feats.test.ts`. Výzdoba, která se nedá získat za hvězdičky, patří do `PRIZES` v `src/sim/data.ts`, její kresba do `DECOR_ART` v `src/ui/art.ts` a výřez pro obrázek do `src/ui/prizes.ts`. Když se má dávat za něco jiného než za úspěchy, přidej druh do `Prize.for` a jeho počítání do `prizeCount` v `src/sim/progress.ts`.

### Nová výzva

Přidej klíč a záznam do `src/sim/challenges.ts` a další ozdobu do `PRIZES` (`need` o jednu víc). Pravidla, která výzva mění, jsou v `Mods`. Když tam potřebné chybí, přidej ho s výchozí hodnotou do `modsFor`. Test `test/challenges.test.ts` ověří, že jde vyhrát. Když ji nevyhraje žádný automatický hráč, zkus jiné `seed` nebo slabší vlny.

### Nová hláška nebo vtípek

Hlášku přidáš do `UNIT_QUIPS` nebo `LEADER_QUIPS` v `src/ui/quips.ts`. Musí sedět i na druhou větev vylepšení (Trubačka v ní bubnuje, Kopinice stojí vzadu) a vejít se do 52 znaků, česky i anglicky. Vtípek patří do `JOKES` v `src/ui/jokes.ts` a jeho místo do `SPOTS`. Nesmí ležet tam, kde se staví, bojuje nebo mačká šipka, to hlídá `test/jokes.test.ts`.

### Hlášení a deník hry

*Nastavení → Nahlásit chybu* připraví text s verzí, prohlížečem, posledními chybami, 5 posledními hrami a stavem rozehrané hry. Nikam se neodesílá, hráč ho zkopíruje sám.

Každá hra má `log`, kde jsou časy vln a všechny volby i s tím, z čeho se vybíralo. Hodí se i pro vyvážení:

```text
2:16 cleared 2 hall 100 gold 47 units 8
2:16 card svacinka < svacinka,kasicka,vez
2:16 path easy Zelené kleště
```

### Texty a překlady

Texty se píšou česky rovnou v kódu jako `tr('Vlna {0}', n)`. Český text je zároveň klíč do slovníku `src/i18n/en.ts`. Když překlad chybí nebo přebývá, `npm test` ho vypíše. Další jazyk přidáš jako nový slovník a zapíšeš ho do `LANGS` a `DICTS` v `src/i18n.ts`.
