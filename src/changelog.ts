// Co je nového, od nejnovější verze. První záznam musí odpovídat verzi v package.json, hlídá to test.
import { tr } from './i18n.ts';

export interface Release { version: string; date: string; items: string[] }

export const CHANGELOG: Release[] = [
  {
    version: '0.11.1', date: '2026-12-17',
    items: [
      tr('Opravené české texty a popisky karet, které se nevešly a byly useknuté.'),
    ],
  },
  {
    version: '0.11.0', date: '2026-12-17',
    items: [
      tr('Hra jde hrát i na telefonu na šířku a na tabletu. Podrž prst na kartě nebo tlačítku a uvidíš, co dělá.'),
      tr('Nového hráče provede první hrou průvodce. Znovu ho pustíš v menu pod Jak se hraje.'),
      tr('Finální bossové mají vlastní příchod, konec a v půlce životů i nový útok. Když jim včas ubereš dost životů, nevyjde jim.'),
      tr('Šest výzev: krátké hry s vlastními pravidly. Za každou splněnou přibude městu ozdoba.'),
      tr('Obránkyně mají druhou větev vylepšení. Odemkneš ji výcvikem za hvězdičky a při vylepšování si pak vybereš: třeba Lučištnice +, nebo Odstřelovačka, která míří na největší sliz.'),
      tr('Nekonečný režim: po poražení bosse můžeš bránit dál, dokud radnice nepadne. Výhra platí, ať to dopadne jakkoli, a nejlepší vlnu najdeš v rekordech.'),
      tr('Pět nových stupňů obtížnosti, které mění pravidla. Na 10. stupni přijdou dva bossové. Za výhru na nich je víc hvězdiček.'),
      tr('9 nových událostí. Některá rozhodnutí se ti navíc o pár vln později vrátí: odmítnutá kočka přivede pomoc, nebo slizy.'),
      tr('Přibylo 20 úspěchů, které tě přimějí hrát jinak, třeba vyhrát bez věží. Zdobí město květinami v oknech, kotětem na střeše i duhou.'),
      tr('Po hře si otevřeš souhrn: která vlna a strana ti nejvíc ublížila, kdo dal nejvíc zranění a s jakým balíčkem jsi skončil.'),
      tr('Živější boj i město: každá obránkyně má vlastní útok, karty létají a na náměstí chodí obyvatelky.'),
      tr('Obránkyně a vůdkyně občas něco prohodí, vypnout to jde v nastavení. Na bojišti se navíc schovává 8 vtípků.'),
      tr('Hru jde i zpomalit na polovinu, klávesou F nebo tlačítkem rychlosti.'),
    ],
  },
  {
    version: '0.10.0', date: '2026-12-16',
    items: [
      tr('Budovu postavíš tam, kam klikneš. Věž blíž hradbě dostřelí dál.'),
      tr('Na každou stranu jdou dvě palisády. Budovy za padlou hradbou se do konce vlny zavřou.'),
      tr('Postavenou budovu jde kliknutím dvakrát vylepšit.'),
      tr('7 nových budov: Knihovna, Kovárna, Sběrna slizu, Stodola, Balista, Tržiště a Ošetřovna.'),
      tr('Pruh nahoře ukazuje, kolik vln zbývá a kdy přijde boss.'),
    ],
  },
  {
    version: '0.9.0', date: '2026-12-16',
    items: [
      tr('Po rozpláclém slizu zbude na chvíli loužička. Ostatní slizy v ní lezou i útočí pomaleji, jen skokani ji přeskočí.'),
      tr('Slizy s každou vlnou sílí o něco rychleji, aby hra nebyla kvůli loužičkám lehčí.'),
    ],
  },
  {
    version: '0.8.0', date: '2026-12-16',
    items: [
      tr('Od 5. vlny potkáš Hltouna, Slizí chůvu a Šamanku. Na každý sliz platí něco jiného, poradí ti to předpověď vlny.'),
      tr('Ve 4. a 7. vlně se střídá Velký sliz se Slizem v hrnci.'),
      tr('Odemčené karty, které nechceš potkávat, můžeš před hrou vypnout.'),
      tr('Postup si můžeš zálohovat a přenést na jiné zařízení. Najdeš to v nastavení.'),
    ],
  },
  {
    version: '0.7.0', date: '2026-12-16',
    items: [
      tr('Delší postup: po Generálce Líze odemkneš ještě 5 karet, 2 rádkyně a Architektku Rózu.'),
      tr('Když máš odemčené všechno, zdobí další hvězdičky město.'),
      tr('Na vyšších stupních obtížnosti je za výhru víc hvězdiček.'),
    ],
  },
  {
    version: '0.6.0', date: '2026-12-16',
    items: [
      tr('V poslední vlně čeká jeden ze tří bossů. Který to bude, vidíš od začátku hry.'),
      tr('Kyselá královna plive na hradbu z dálky, Slizí dvojčata přijdou z obou stran naráz.'),
    ],
  },
  {
    version: '0.5.0', date: '2026-12-16',
    items: [
      tr('V menu je číslo verze a seznam novinek.'),
      tr('Odehrané hry: výsledek, vlna, styl a délka posledních 50 her.'),
      tr('Když se něco pokazí, hra to řekne a nabídne hlášení, které můžeš zkopírovat a poslat.'),
    ],
  },
  {
    version: '0.4.0', date: '2026-12-16',
    items: [
      tr('Čtyři styly balíčku, 9 nových karet a 4 nové rádkyně.'),
      tr('Hlavní menu, nastavení a přehled Kdo je kdo.'),
      tr('Rozehraná hra se ukládá a jde v ní pokračovat.'),
      tr('Zrychlení času na 2× a 3×.'),
      tr('Hra běží dál, i když přepneš na jiné okno.'),
      tr('Angličtina.'),
    ],
  },
  { version: '0.3.0', date: '2026-12-16', items: [tr('Volba cesty mezi vlnami a 9 událostí.')] },
  { version: '0.2.0', date: '2026-12-16', items: [tr('Hvězdičky, odemykání karet, 5 stupňů obtížnosti a Generálka Líza.')] },
  { version: '0.1.0', date: '2026-12-16', items: [tr('První hratelná verze.')] },
];
