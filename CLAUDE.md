# Tlapkov: pravidla pro práci v repozitáři

Hra je prototyp, postup má být rychlý a jednoduchý. Co je kde, popisuje [README.md](README.md), pravidla hry a záměr [NAVRH.md](NAVRH.md). Uživatel je Čech, piš mu česky a stručně.

## Víc sessions najednou

- Každá session pracuje ve vlastním worktree a na vlastní větvi. Hlavní složka a větev `main` slouží jen ke slučování, nic v nich rozdělaného nenechávej.
- Commituj po hotových celcích. Necommitnuté soubory blokují ostatní.
- Cizí necommitnuté změny nemaž, neodkládej (`git stash`) ani necommituj.
- Před sloučením si stáhni `origin/main` a slučuj jeho aktuální stav. Mezitím se mohl posunout.
- Vývojový server: záznam `tlapkov` je port 5273, `tlapkov-2` port 5274 pro druhou session. Port v souborech neměň. Po novém spuštění serveru stránku načti znovu, v panelu může být stará.

## Testy

- Před commitem a vydáním stačí `npx tsc` a `npm test`, dohromady do 40 s. Zkoušku v Chromu (`npm run test:browser`) pouští GitHub před každým nasazením.
- `npm run balance` ani jiná dlouhá měření nepouštěj. Jen když si o to uživatel výslovně řekne. Ani vydání na ně nečeká.

## Vydání

- Vydává vždycky jen jedna session, ta, které to uživatel zadal. Postup je v README.
- Ostatní nemění verzi, `package.json`, `src/changelog.ts` ani nedělají značky. Věty do novinek (česky a anglicky) předají té, která vydává.
- Push do `main` hru rovnou nasadí na web, dělej ho jen na pokyn uživatele.
- Na GitHub se píše pod účtem `tomasbruckner`: `GH_TOKEN=$(gh auth token --user tomasbruckner) gh ...`

## Kód

- Nové okno nebo obrazovka má vlastní modul v `src/ui/`, `main.ts` a `menu.ts` ho jen zavolají.
- Pravidla hry (`src/sim/`) nesahají na stránku. Co jde oddělit od stránky, odděl, ať to ověří `node --test`.
- Importy mají příponu `.ts`. Český text v kódu je klíč překladu: `tr('Text {0}', n)`, překlad patří do `src/i18n/en.ts`.
- Nový údaj ve stavu hry nesmí rozbít uložené hry, viz README.
