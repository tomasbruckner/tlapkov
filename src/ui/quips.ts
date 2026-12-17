// Hlášky obránkyň a vůdkyň: texty, výběr a jak často se smí ozvat. Bez stránky, ať jde ověřit testy.
// Náhodu si bere vlastní, do generátoru hry nesahá. Stejné číslo hry tak dá pořád stejnou hru.
import { tr } from '../i18n.ts';
import type { LeaderKey, UnitKey } from '../sim/data.ts';

/** Obránkyně: došla k hradbě, utíká domů, vlna je odražená. Text musí sedět i na její druhou větev. */
export type UnitMoment = 'arrive' | 'flee' | 'win';
/** Vůdkyně: použila schopnost, vlna je odražená, výhra a prohra celé hry (ty říká okno na konci). */
export type LeaderMoment = 'skill' | 'win' | 'won' | 'lost';

export const UNIT_QUIPS: Record<UnitKey, Record<UnitMoment, string[]>> = {
  drapalka: {
    arrive: [tr('Škrábu zadarmo. Tvořte frontu!'), tr('Gauč už nestačil, jdu na slizy.')],
    flee: [tr('Zlomil se mi dráp!'), tr('Tohle ze srsti nevymyju!')],
    win: [tr('Stačila na to jedna packa.'), tr('Kdo tu dělá manikúru?')],
  },
  lucistnice: {
    arrive: [tr('Odsud jim vidím až do žaludku.'), tr('Miluju práci na dálku.')],
    flee: [tr('Došly mi šípy! A odvaha!'), tr('Na blízké vztahy nejsem!')],
    win: [tr('Minula jsem jen jednou. Schválně.'), tr('Nehýbat se, sbírám šípy.')],
  },
  stitonoska: {
    arrive: [tr('Stojím. A hodlám v tom pokračovat.'), tr('Tudy ne, mám čerstvě vytřeno.')],
    flee: [tr('Štít má pauzu a já taky!'), tr('Ani se nehnu! Teda, až od zítřka!')],
    win: [tr('Klepali na štít. Nikdo nebyl doma.'), tr('Ani jsem se nehnula. Spí mi packa.')],
  },
  lecitelka: {
    arrive: [tr('Kdo bude hodný, dostane rybičku.'), tr('Další, prosím! A neolizovat!')],
    flee: [tr('Předepisuju si čerstvý vzduch!'), tr('Ordinace se stěhuje! Rychle!')],
    win: [tr('Všem předepisuju šlofík.'), tr('Pofoukáno, zahojeno.')],
  },
  bomberka: {
    arrive: [tr('Klid, je to jen klubíčko. Skoro.'), tr('Dneska bude buch. Buchty má kdo?')],
    flee: [tr('Ten knot byl nějak krátký!'), tr('Před slizy ne, před klubíčkem utíkejte!')],
    win: [tr('Už je ticho? Mně hučí v uších.'), tr('Ještě jedno na oslavu? Ne? Škoda.')],
  },
  sermirka: {
    arrive: [tr('Umím sedm výpadů. Šest je na parádu.'), tr('Jmenuji se… počkat, měla jsem řeč.')],
    flee: [tr('To není útěk, to je výpad dozadu!'), tr('Pokračování příště!')],
    win: [tr('Potlesk si nechte na konec. Teď.'), tr('Nakrájeno na kostičky.')],
  },
  trubacka: {
    arrive: [tr('Zacpěte si ouška, začínáme!'), tr('Písničky na přání! Umím jednu.')],
    flee: [tr('Koncert se ruší! Vstupné nevracíme!'), tr('Falešný tón! Falešný tón!')],
    win: [tr('Přídavek? Nikdo? Tak přídavek!'), tr('Sousedé si zase budou stěžovat.')],
  },
  ulicnice: {
    arrive: [tr('Já tu nejsem. Nikdo mě nezapsal.'), tr('Prý se tu rozdává jídlo?')],
    flee: [tr('Já nic, já muzikant!'), tr('Znám zkratku! Nashle!')],
    win: [tr('Z téhle pánve už radši nejezte.'), tr('Hlídala jsem. Hlavně svačinu.')],
  },
  partacka: {
    arrive: [tr('Parta dorazila! Zatím jsem to já.'), tr('Kdo se mnou bude ve dvojici?')],
    flee: [tr('Holky, počkejte! Nebo ne, jdu první!'), tr('Běžím pro posily! Nečekejte!')],
    win: [tr('Skupinové objetí! Drápky schovat.'), tr('Týmová práce. Hlavně ta moje.')],
  },
  carodejka: {
    arrive: [tr('Abraka… jak to bylo dál?'), tr('Klobouk sedí, kouzla snad taky.')],
    flee: [tr('A teď zmizím! Postaru, po svých!'), tr('Hůlka nemá signál!')],
    win: [tr('Přesně tak jsem to kouzlila. Asi.'), tr('Myš z klobouku? Je jen plyšová.')],
  },
  zoldnerka: {
    arrive: [tr('Účtuji každý započatý sliz.'), tr('Rybky předem, hrdinství potom.')],
    flee: [tr('Tohle ve smlouvě nebylo!'), tr('Storno poplatek pošlu poštou!')],
    win: [tr('Fakturu máte na radnici.'), tr('Úsměv byl v ceně. Výjimečně.')],
  },
  kopinice: {
    arrive: [tr('Držte si odstup. Já ho mám s sebou.'), tr('Ano, dosáhnu i na horní poličku.')],
    flee: [tr('Dlouhá zbraň, rychlé nohy!'), tr('Uhněte, nevejdu se do dveří!')],
    win: [tr('Dá si někdo sliz na špejli?'), tr('Ani botky jsem si neušpinila.')],
  },
  kapitanka: {
    arrive: [tr('Loď nemám, tak velím hradbě.'), tr('Všechny za mě! Ať líp vidím.')],
    flee: [tr('Kapitánka odchází poslední! Až na dnešek!'), tr('Nový kurz! Přesně opačný!')],
    win: [tr('Lodní deník: moře klidné, trochu lepí.'), tr('Pohov! Příst povoleno.')],
  },
};

export const LEADER_QUIPS: Record<LeaderKey, Record<LeaderMoment, string[]>> = {
  micka: {
    skill: [tr('Výprodej! Všechno musí z pelechu!'), tr('Ceny jsou dole na všech čtyřech!')],
    win: [tr('Zapište to do kroniky. Úhledně.'), tr('Návrh na šlofík se schvaluje.')],
    won: [tr('Dnešek vyhlašuji svátkem. A zítřek radši taky.'), tr('Tlapkov stojí! A teď k tomu papírování…')],
    lost: [tr('Radnici postavíme znovu. Tentokrát s gaučem.'), tr('Úřaduji dál. Z krabice, ale úřaduji.')],
  },
  liza: {
    skill: [tr('Poplach! Tohle není cvičení! Ptala jsem se!'), tr('Drápky ven! To je rozkaz i dobrá rada!')],
    win: [tr('Nepřítel je na kaši. Doslova.'), tr('Medaile budou. Čokoládové.')],
    won: [tr('Vítězství! Povoluji jedno podrbání za uchem.'), tr('Slizy se vzdaly. Tím bílým praporkem je vytřeme.')],
    lost: [tr('To nebyla prohra. To byl nácvik úklidu.'), tr('Ústup! Směr miska!')],
  },
  roza: {
    skill: [tr('Stavební povolení? Razítkuju za běhu!'), tr('Rovné to není, ale drží to!')],
    win: [tr('Hradba stojí. Přesně podle plánu B.'), tr('Slizová omítka? Zajímavý nápad.')],
    won: [tr('Město stojí! Jdu kreslit větší.'), tr('Nespadlo nic, co spadnout nemělo. Skoro.')],
    lost: [tr('Aspoň vím, která zeď byla slabá. Všechny.'), tr('Vždyť říkám, že ta zeď byla jen na ozdobu.')],
  },
};

/** Stejná věta se vrátí nejdřív za tolik sekund hraní. */
export const REST = 150;
/** Kolik sekund ticha musí být po poslední bublině. Útěk a schopnost jsou vzácnější a patří k chvíli, čekají míň. */
export const GAP: Record<UnitMoment | LeaderMoment, number> = { arrive: 10, flee: 4, win: 1, skill: 1, won: 0, lost: 0 };

/** Jak dlouho bublina zůstane, aby se dala v klidu přečíst. */
export const readTime = (text: string): number => 1.8 + text.length * 0.05;

/**
 * Vybírá, co kdo řekne. Čas se počítá ve skutečných sekundách hraní: na rychlosti hry nezáleží a v pauze stojí.
 * Mluví vždycky nejvýš jedna.
 */
export class Chatter {
  private now = 0;
  private quietAt = -Infinity; // kdy poslední bublina zmizela nebo zmizí
  private said = new Map<string, number>();
  private rnd: () => number;

  constructor(rnd: () => number = Math.random) { this.rnd = rnd; }

  step(dt: number): void { this.now += dt; }

  /** Jednu z vět, nebo null, když má být ticho nebo všechny zazněly nedávno. */
  pick(lines: string[], moment: UnitMoment | LeaderMoment): string | null {
    if (this.now < this.quietAt + GAP[moment]) return null;
    const fresh = lines.filter((s) => this.now - (this.said.get(s) ?? -Infinity) >= REST);
    if (!fresh.length) return null;
    const text = fresh[Math.min(fresh.length - 1, Math.floor(this.rnd() * fresh.length))];
    this.said.set(text, this.now);
    this.hold(text);
    return text;
  }

  /** Na obrazovce je bublina s tímhle textem, ostatní počkají, až zmizí. */
  hold(text: string): void { this.quietAt = this.now + readTime(text); }
}
