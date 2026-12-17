// Zkouška hotové hry v nainstalovaném Chromu:  npm run test:browser
// Hlídá to, na co pravidla sama nestačí: menu, klikání, kreslení, ukládání a okna mezi vlnami.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { chromium } from 'playwright-core';
import type { Browser, BrowserContextOptions, Locator, Page } from 'playwright-core';
import { build, preview } from 'vite';
import type { PreviewServer } from 'vite';
import { BOTS, Bot, STEP } from '../../src/sim/bot.ts';
import { CHALLENGES, challengeSetup } from '../../src/sim/challenges.ts';
import { WAVE_COUNT } from '../../src/sim/encounters.ts';
import { Game } from '../../src/sim/game.ts';

const outDir = mkdtempSync(join(tmpdir(), 'tlapkov-'));
let server: PreviewServer | undefined;
let browser: Browser | undefined;
let url = '';

before(async () => {
  await build({ logLevel: 'warn', build: { outDir, emptyOutDir: true } });
  server = await preview({ logLevel: 'warn', build: { outDir }, preview: { port: 5280, strictPort: false } });
  url = server.resolvedUrls!.local[0];
  browser = await chromium.launch({ channel: 'chrome' });
});
after(async () => {
  await browser?.close();
  await server?.close();
  rmSync(outDir, { recursive: true, force: true });
});

/** Zkoušky běží po několika naráz, každá ve vlastním čistém okně. */
const AT_ONCE = Number(process.env.AT_ONCE ?? 3);
const tests: [string, () => Promise<void>][] = [];
const test = (name: string, run: () => Promise<void>) => tests.push([name, run]);

/** Zrychlí hodiny stránky, ať se nečeká na herní čas. Animace okna a karet běží dál normálně. */
function hurry(rate: number): void {
  const real = performance.now.bind(performance);
  const frame = window.requestAnimationFrame.bind(window);
  const later = window.setTimeout.bind(window);
  performance.now = () => real() * rate;
  window.requestAnimationFrame = (f) => frame(() => f(performance.now()));
  window.setTimeout = ((f: () => void, ms = 0) => later(f, ms / rate)) as typeof setTimeout;
}

interface Options extends BrowserContextOptions { rate?: number }

/** Otevře hru v čistém prohlížeči, případně s uloženými daty, a nakonec ověří, že nikde nevznikla chyba. */
async function play(saved: Record<string, unknown>, run: (page: Page) => Promise<void>, query = '', { rate = 1, ...options }: Options = {}): Promise<void> {
  const context = await browser!.newContext({ locale: 'cs-CZ', viewport: { width: 1366, height: 768 }, ...options });
  try {
    const page = await context.newPage();
    if (rate !== 1) await page.addInitScript(hurry, rate);
    page.setDefaultTimeout(20_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e.stack ?? e)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(url + query);
    if (Object.keys(saved).length) {
      await page.evaluate((data) => {
        for (const [k, v] of Object.entries(data)) localStorage.setItem(`tlapkov.${k}`, JSON.stringify(v));
      }, saved);
      await page.reload();
    }
    await page.locator('.menu').waitFor();
    await run(page);
    assert.deepEqual(errors, []);
    assert.equal(await page.evaluate(() => localStorage.getItem('tlapkov.errors')), null);
  } finally {
    await context.close();
  }
}

const click = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const menu = (page: Page, name: string) => page.locator('.menu button', { hasText: name }).click();
const gold = async (page: Page) => Number(await page.locator('#gold').textContent());
const stored = (page: Page, key: string) => page.evaluate((k) => JSON.parse(localStorage.getItem(`tlapkov.${k}`) ?? 'null'), key);
/** Počká, až to ze stránky zmizí. Překresluje se až v dalším snímku, hned po kliknutí tam ještě být může. */
const gone = (page: Page, what: string) => page.locator(what).waitFor({ state: 'detached' });
/** Počká, až se po kliknutí všechno překreslí. */
const drawn = (page: Page) => page.evaluate(() => new Promise<void>((done) => { requestAnimationFrame(() => requestAnimationFrame(() => done())); }));
/** Počká, až uložená hra dojde za tenhle čas. */
const later = (page: Page, time: number) =>
  page.waitForFunction((t) => JSON.parse(localStorage.getItem('tlapkov.game')!).state.time > t, time);
const playing = (page: Page) => page.locator('#modal').waitFor({ state: 'hidden' });

/** Počká, až bude v ruce tolik karet. */
const hand = (page: Page, n: number) =>
  page.waitForFunction((want) => document.querySelectorAll('#hand .card').length === want, n);

/** Počká, až karty doletí do ruky. Do té doby jsou jinde, než kde nakonec zůstanou. */
const dealt = (page: Page) => page.waitForFunction(() =>
  document.querySelector('#hand')!.getAnimations({ subtree: true }).every((a) => a.playState === 'finished'));

/** Počká, až okno přiletí na místo. */
const landed = (page: Page) => page.waitForFunction(() => document.querySelector('#modal')!.getAnimations({ subtree: true }).every((a) => a.playState === 'finished'));

/** Kolik různých barev je na bojišti. Prázdné plátno má jednu. */
const colors = (page: Page) => page.evaluate(() => {
  const cv = document.querySelector<HTMLCanvasElement>('#stage')!;
  const { data } = cv.getContext('2d')!.getImageData(0, 0, cv.width, cv.height);
  const seen = new Set<number>();
  for (let i = 0; i < data.length; i += 4 * 97) seen.add((data[i] << 16) | (data[i + 1] << 8) | data[i + 2]);
  return seen.size;
});

const version = readdirSync('test/saves').sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).at(-1)!;
const samples = JSON.parse(readFileSync(`test/saves/${version}`, 'utf8')) as Record<string, any>;
/** Hráč s rozehranou hrou z ukázky. */
const inGame = (name: string) => ({
  progress: { stars: 300, games: 3, wins: 1, bestWave: 10, beaten: 1 },
  settings: { speed: 3, muted: true },
  game: { starsBefore: 300, credited: samples[name].cleared, log: [], state: samples[name] },
});

test('nový hráč přeskočí průvodce, zahraje karty a po obnovení stránky pokračuje', async () => {
  await play({}, async (page) => {
    await menu(page, 'Nová hra');
    await click(page, 'Přeskočit průvodce');
    await playing(page);
    await hand(page, 5);
    assert.ok(await colors(page) > 50, 'bojiště je nakreslené');

    const job = page.locator('#hand .card', { hasText: 'Brigáda' });
    const before = await gold(page);
    const jobs = await job.count();
    await job.first().click();
    await hand(page, 4);
    assert.ok(await gold(page) >= before + 4, 'Brigáda přidala rybky');
    assert.equal(await job.count(), jobs - 1);

    // Jedna obránkyně kliknutím vlevo, pak pauza, která hru uloží.
    await page.locator('#hand .card', { hasText: 'Drápalka' }).first().click();
    await page.locator('#hand .card.sel').waitFor();
    await page.mouse.click(300, 400);
    await hand(page, 3);
    await page.keyboard.press('Space');
    await page.locator('#banner.stay').waitFor();
    const { state } = await stored(page, 'game');
    assert.deepEqual(state.units.map((u: any) => [u.key, u.wall[0]]), [['drapalka', 0]]);

    await page.reload();
    await menu(page, 'Pokračovat');
    await playing(page);
    await hand(page, 3);
    await page.locator('#banner.stay').waitFor();
    await page.keyboard.press('Space');
    await later(page, state.time);
  }, '?seed=7', { rate: 4 });
});

test('klik na skrytý vtípek ukáže bublinu, ale s vybranou kartou ji zahraje', async () => {
  const saved = inGame('battle');
  saved.game.state = { ...saved.game.state, gold: 200 };
  saved.settings = { speed: 1, muted: true };
  await play(saved, async (page) => {
    // Spící kočka na kopci vlevo, viz SPOTS v jokes.ts. Země je 26 bodů nad spodním panelem.
    const cat = await page.evaluate(() => ({
      x: innerWidth / 2 - 340 * (innerWidth / 1500), y: innerHeight - document.querySelector<HTMLElement>('#bottom')!.offsetHeight - 26 - 125 * (innerWidth / 1500),
    }));
    /** Počká, až má nad kočkou dost bodů barvu bubliny. */
    const bubble = () => page.waitForFunction(({ x, y }) => {
      const cv = document.querySelector<HTMLCanvasElement>('#stage')!;
      const { data } = cv.getContext('2d')!.getImageData(x - 20, y - 70, 160, 60);
      let n = 0;
      for (let i = 0; i < data.length; i += 4) if (data[i] === 255 && data[i + 1] === 246 && data[i + 2] === 224) n++;
      return n > 1500;
    }, cat);
    await menu(page, 'Pokračovat');
    await playing(page);
    await page.keyboard.press('Space');
    await page.locator('#banner.stay').waitFor({ state: 'hidden' });
    const cards = await page.locator('#hand .card').count();

    await page.locator('#hand .card', { hasText: 'Drápalka' }).first().click();
    await page.locator('#hand .card.sel').waitFor();
    await page.mouse.click(cat.x, cat.y);
    await hand(page, cards - 1);

    await page.mouse.click(cat.x, cat.y);
    await bubble();
    assert.equal(await page.locator('#hand .card').count(), cards - 1);

    // Vypnuté hlášky: bublina zmizí a nastavení vydrží.
    await page.keyboard.press('Escape');
    await menu(page, 'Nastavení');
    await click(page, 'Vypnuté');
    assert.equal((await stored(page, 'settings')).quips, false);
  });
});

test('karta jde přetáhnout na bojiště', async () => {
  await play({}, async (page) => {
    await menu(page, 'Nová hra');
    await page.locator('#guide-ring').waitFor(); // přetahovat jde i s průvodcem
    await hand(page, 5);
    await dealt(page);
    const box = (await page.locator('#hand .card', { hasText: 'Drápalka' }).first().boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + 60);
    await page.mouse.down();
    await page.mouse.move(1000, 420, { steps: 6 });
    await page.mouse.up();
    await hand(page, 4);
    await page.keyboard.press('Space');
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('tlapkov.game')!).state.units[0]?.wall[0] === 1);
  }, '?seed=7');
});

/** Udělá, co průvodce chce: odklepne vysvětlení, nebo klepne doprostřed toho, co zvýraznil. */
async function follow(page: Page, until: RegExp, tap: (x: number, y: number) => Promise<void>): Promise<void> {
  for (let i = 0; i < 1000; i++) {
    const title = await page.locator('#guide > b').textContent() ?? '';
    if (until.test(title)) return;
    await dealt(page); // karta, která teprve letí do ruky, by utekla zpod prstu
    const spot = await page.evaluate(() => {
      const ok = document.querySelector<HTMLElement>('#guide .ok:not([hidden])');
      const ring = document.querySelector('#guide-ring.hold');
      const call = document.querySelector('#guide > .count')?.textContent?.startsWith('8/') ? document.querySelector('#call') : null;
      const r = (ok ?? ring ?? call)?.getBoundingClientRect();
      return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2, call: !ok && !ring } : null;
    });
    if (spot) await tap(spot.x, spot.y);
    // Vlna se volá jen jednou, druhé klepnutí by přivolalo i další.
    if (spot?.call) await page.waitForFunction(() => !document.querySelector('#guide > .count')?.textContent?.startsWith('8/'));
    else if (spot) await drawn(page); // jinak by další klepnutí mířilo tam, kde už je něco jiného, třeba Přeskočit
    else await page.waitForTimeout(50);
  }
  assert.fail(`průvodce nedošel k ${until}`);
}

const third = { settings: { speed: 3, muted: true } };

test('průvodce dovede nového hráče až k odměně, i po zavření stránky, a pak už se neukáže', async () => {
  await play(third, async (page) => {
    const tap = (x: number, y: number) => page.mouse.click(x, y);
    await menu(page, 'Nová hra');
    await page.locator('#guide', { hasText: 'Zahraj kartu' }).waitFor();
    await page.waitForTimeout(500);
    await page.keyboard.press('Escape');
    await page.locator('.menu').waitFor();
    await gone(page, '#guide'); // v menu průvodce není
    assert.equal((await stored(page, 'game')).state.time, 0, 'čas stojí');
    await menu(page, 'Pokračovat');

    await follow(page, /Přesuň obránkyni/, tap);
    const { state } = await stored(page, 'game');
    assert.deepEqual(state.units.map((u: any) => u.wall[0]), [0]);
    await page.reload();
    await menu(page, 'Pokračovat');
    await page.locator('#guide', { hasText: 'Přesuň obránkyni' }).waitFor();
    assert.equal(await page.locator('#banner.stay').count(), 0, 'hráč nemusí nejdřív hru pouštět');

    await follow(page, /Vyber si odměnu/, tap);
    await page.locator('#modal > #guide').waitFor();
    await page.locator('#modal .pick').first().click();
    await page.locator('#modal .path').first().waitFor();
    await gone(page, '#guide');
    const after = await stored(page, 'game');
    assert.deepEqual([after.guide, after.state.cleared, (await stored(page, 'progress')).stars], [null, 1, 1]);

    // Kdo už má postup, dostane běžné okno před hrou, průvodce si pustí z Jak se hraje.
    await page.reload();
    await menu(page, 'Nová hra');
    await page.locator('.leaders').waitFor();
    await page.keyboard.press('Escape');
    await menu(page, 'Jak se hraje');
    await click(page, 'Hrát s průvodcem');
    await page.locator('#guide').waitFor();
  }, '?seed=7', { rate: 6 });
});

test('průvodce funguje i dotykem, v malém okně a anglicky', async () => {
  await play(third, async (page) => {
    await menu(page, 'New game');
    await page.locator('#guide').waitFor();
    await follow(page, /Choose your reward/, (x, y) => page.touchscreen.tap(x, y));
    // Nic se nevejde na úkor výběru: bublina ani okno z obrazovky nelezou.
    await landed(page);
    for (const what of ['#guide', '#modal .panel']) {
      const b = (await page.locator(what).boundingBox())!;
      assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.width <= 800 && b.y + b.height <= 600, `${what} ${JSON.stringify(b)}`);
    }
  }, '?seed=3', { locale: 'en-US', viewport: { width: 800, height: 600 }, hasTouch: true, rate: 6 });
});

test('přeskočený průvodce se sám znovu nespustí, dokud hráč nesmaže postup', async () => {
  await play({}, async (page) => {
    await menu(page, 'Nová hra');
    await click(page, 'Přeskočit průvodce');
    await gone(page, '#guide');
    await page.keyboard.press('Escape');
    await menu(page, 'Nová hra');
    await playing(page);
    await hand(page, 5);
    await gone(page, '#guide');
    await page.keyboard.press('Escape');
    await menu(page, 'Nastavení');
    await click(page, 'Smazat postup');
    await click(page, 'Opravdu smazat všechno?');
    await menu(page, 'Nová hra');
    await page.locator('#guide').waitFor();
  });
});

test('všechna okna v menu jdou otevřít a zavřít, i anglicky', async () => {
  await play({ progress: { stars: 60, games: 2, bestWave: 6, beaten: 0 } }, async (page) => {
    for (const [name, inside] of [['Nová hra', '.leaders'], ['Výzvy', '.challenges'], ['Úspěchy', '.feats'], ['Kdo je kdo', '.entry'], ['Jak se hraje', '.how'], ['Nastavení', '.settings']]) {
      await menu(page, name);
      await page.locator(inside).first().waitFor();
      await page.keyboard.press('Escape');
      if (name === 'Nová hra' && !await page.locator('.menu').isVisible()) await click(page, 'Zpět');
      await page.locator('.menu').waitFor();
    }
    await page.locator('.version').click();
    await page.locator('.releases h3').first().waitFor();
    await click(page, 'Zpět');

    await menu(page, 'Nastavení');
    await click(page, 'Nahlásit chybu');
    assert.match(await page.locator('textarea.report').inputValue(), /^Tlapkov \d/);
    await click(page, 'Zpět');

    await menu(page, 'Nastavení');
    await click(page, 'English');
    await page.locator('.menu button', { hasText: 'New game' }).waitFor();
    assert.equal(await page.getAttribute('html', 'lang'), 'en');
  });
});

test('úspěch se ohlásí během hry, uloží se a je vidět v menu', async () => {
  const saved = inGame('battle');
  saved.game.state = { ...saved.game.state, gold: 200 };
  await play(saved, async (page) => {
    await menu(page, 'Pokračovat');
    await page.locator('#feat', { hasText: 'Zásoby na zimu' }).waitFor();
    // Zpráva nesmí sahat až k boji: končí nad střechou radnice.
    const low = await page.locator('#feat').evaluate((e) => e.getBoundingClientRect().bottom);
    assert.ok(low < 768 * 0.45, `zpráva končí na ${low}`);
    assert.deepEqual((await stored(page, 'progress')).feats, ['zasoby']);
    assert.deepEqual((await stored(page, 'game')).gained, ['zasoby']);
    await page.keyboard.press('Escape');
    await menu(page, 'Úspěchy');
    await page.locator('.feat.done', { hasText: 'Zásoby na zimu' }).waitFor();
    assert.ok(await page.locator('.feat:not(.done)').count() >= 14);
  });
});

test('výzva nechá rozehranou hru počkat, nedá za sebe hvězdičky a po prohře se hra vrátí', async () => {
  const saved = inGame('battle');
  await play(saved, async (page) => {
    await menu(page, 'Výzvy');
    await page.locator('.challenge', { hasText: 'Radnice ze skla' }).click();
    await click(page, 'Začít výzvu');
    await playing(page);
    await hand(page, 5);
    await page.keyboard.press('Escape');
    await page.locator('.menu button', { hasText: 'Radnice ze skla' }).waitFor();
    // Novou hru teď začít nejde, ani s průvodcem, odložená by se ztratila.
    assert.equal(await page.locator('.menu button', { hasText: 'Nová hra' }).count(), 0);
    await menu(page, 'Jak se hraje');
    assert.equal(await page.getByRole('button', { name: 'Hrát s průvodcem' }).count(), 0);
    await page.keyboard.press('Escape');
    const kept = await stored(page, 'game');
    assert.deepEqual([kept.state.setup.challenge, kept.aside.state.time], ['sklo', samples.battle.time]);

    // Po obnovení stránky výzva pokračuje. Nikdo nebrání, takže ji hned první vlna prohraje.
    await page.reload();
    await menu(page, 'Pokračovat');
    await playing(page);
    await page.keyboard.press('Space');
    await page.keyboard.press('KeyN'); // ať se nečeká
    await page.locator('#modal h1', { hasText: 'Radnice padla' }).waitFor({ timeout: 60_000 });
    const { stars, games, wins } = await stored(page, 'progress');
    assert.deepEqual([stars, games, wins], [300, 3, 1]);
    assert.equal((await stored(page, 'history'))[0].challenge, 'sklo');
    assert.equal((await stored(page, 'game')).state.setup.challenge, undefined, 'uložená je zase odložená hra');

    await click(page, 'Do menu');
    await menu(page, 'Pokračovat');
    await playing(page);
    await page.locator('#wave-title', { hasText: 'z 10' }).waitFor();
    await page.keyboard.press('Space');
    await later(page, samples.battle.time);
  }, '', { rate: 8 });
});

test('vyhraná hra počká na výzvu, výhra se nezapočítá dvakrát a pak jde bránit dál', async () => {
  await play(inGame('nearWin'), async (page) => {
    await menu(page, 'Pokračovat');
    await playing(page);
    await page.keyboard.press('Space');
    await page.locator('#modal h1', { hasText: 'Tlapkov je zachráněný!' }).waitFor({ timeout: 30_000 });
    const { stars, games, wins } = await stored(page, 'progress');
    await click(page, 'Do menu');
    await menu(page, 'Výzvy');
    await page.locator('.challenge', { hasText: 'Radnice ze skla' }).click();
    await click(page, 'Začít výzvu');
    await playing(page);
    await page.keyboard.press('KeyN');
    await page.locator('#modal h1', { hasText: 'Radnice padla' }).waitFor({ timeout: 60_000 });
    assert.equal(await page.getByRole('button', { name: 'Bránit dál' }).count(), 0);
    await click(page, 'Do menu');
    await menu(page, 'Pokračovat');
    await page.locator('#modal h1', { hasText: 'Tlapkov je zachráněný!' }).waitFor();
    const now = await stored(page, 'progress');
    assert.deepEqual([now.stars, now.games, now.wins], [stars, games, wins]);
    assert.deepEqual((await stored(page, 'history')).map((g: { result: string }) => g.result).slice(0, 2), ['lost', 'won']);
    await click(page, 'Bránit dál');
    await page.locator('#modal .pick').first().waitFor();
  }, '', { rate: 8 });
});

test('hra s průvodcem počká na výzvu a průvodce v ní pokračuje', async () => {
  await play({}, async (page) => {
    await menu(page, 'Nová hra');
    await page.locator('#guide').waitFor();
    await page.keyboard.press('Escape');
    await menu(page, 'Výzvy');
    await page.locator('.challenge', { hasText: 'Samé triky' }).click();
    await click(page, 'Začít výzvu');
    await playing(page);
    await hand(page, 5);
    await gone(page, '#guide'); // ve výzvě průvodce není
    await page.keyboard.press('Escape');
    await menu(page, 'Zpět k odložené hře');
    await menu(page, 'Pokračovat');
    await page.locator('#guide').waitFor();
  });
});

/** Výzva chvilku před výhrou, jak ji dohraje některý automatický hráč. */
function nearlyDone(key: 'bossove'): unknown {
  for (const style of BOTS.filter((b) => b.pace !== Infinity)) {
    const g = new Game(CHALLENGES[key].seed, challengeSetup(key));
    const bot = new Bot(g, style);
    const last: string[] = [];
    while (g.phase === 'play') {
      last.push(JSON.stringify(g.save()));
      if (last.length > 10) last.shift();
      bot.step(STEP);
      g.step(STEP);
      g.events.length = 0;
    }
    if (g.phase === 'won') return JSON.parse(last[0]);
  }
  throw new Error('výzvu nikdo nevyhrál');
}

test('splněná výzva přidá městu ozdobu a vrátí odloženou hru', async () => {
  const { progress, settings, game } = inGame('battle');
  await play({ progress, settings, game: { log: [], state: nearlyDone('bossove'), aside: game } }, async (page) => {
    await menu(page, 'Pokračovat');
    await playing(page);
    await page.keyboard.press('Space');
    await page.locator('#modal h1', { hasText: 'Výzva splněná!' }).waitFor({ timeout: 30_000 });
    await page.locator('#modal .news', { hasText: 'novou výzdobu' }).waitFor();
    await page.locator('#finale').waitFor();
    const now = await stored(page, 'progress');
    assert.deepEqual([now.challenges, now.stars, now.wins], [['bossove'], 300, 1]);
    await click(page, 'Do menu');
    await page.locator('.menu button', { hasText: 'Pokračovat' }).filter({ hasText: 'z 10' }).waitFor();
  });
});

/** Počká, až se volba uloží. Po sobě můžou jít i dvě stejná okna, proto i počet těch, která ještě čekají. */
const chosen = (page: Page, { choice, pending }: any) => page.waitForFunction((was) => {
  const { state } = JSON.parse(localStorage.getItem('tlapkov.game')!);
  return JSON.stringify([state.choice, state.pending.length]) !== was;
}, JSON.stringify([choice, pending.length]));

/** Čím se potvrdí vylepšení vybrané karty: druhou ze dvou větví, když je má odemčené, jinak tlačítkem. */
async function upgrade(page: Page): Promise<Locator> {
  const fork = page.locator('#modal .forks .option').last();
  return await fork.isVisible() ? fork : page.getByRole('button', { name: 'Vylepšit', exact: true });
}

for (const kind of ['card', 'path', 'shop', 'event', 'improve', 'advisor']) {
  test(`okno mezi vlnami: ${kind}`, async () => {
    await play(inGame(kind), async (page) => {
      await menu(page, 'Pokračovat');
      await page.locator('#modal .pick').first().waitFor();
      await page.keyboard.press('Digit1');
      if (kind === 'improve') await (await upgrade(page)).click();
      if (kind === 'event') await click(page, 'Jít dál');
      if (kind === 'shop') {
        await page.locator('#modal .pick:disabled').first().waitFor(); // koupená karta
        await click(page, 'Jít dál');
      }
      await chosen(page, samples[kind]);
    });
  });
}

for (const name of ['battle', 'fort', 'boss']) {
  test(`rozehraná bitva běží a kreslí se: ${name}`, async () => {
    await play(inGame(name), async (page) => {
      await menu(page, 'Pokračovat');
      await playing(page);
      await page.locator('#deck').click();
      await page.locator('#modal .grid .card').first().waitFor();
      await page.keyboard.press('Escape');
      if (name !== 'boss') { // v poslední vlně už tlačítko bosse není
        await page.locator('#boss').click();
        await page.locator('#modal .boss').waitFor();
        await page.keyboard.press('Escape');
      }
      await playing(page);
      await page.keyboard.press('Space');
      await later(page, samples[name].time + 4);
      assert.ok(await colors(page) > 50);
      await page.keyboard.press('Escape');
      await page.locator('.menu').waitFor();
    }, '', { rate: 4 });
  });
}

for (const [name, title, won] of [['nearWin', 'Tlapkov je zachráněný!', 1], ['nearLoss', 'Radnice padla', 0]] as const) {
  test(`konec hry: ${name}`, async () => {
    await play(inGame(name), async (page) => {
      await menu(page, 'Pokračovat');
      await playing(page);
      await page.keyboard.press('Space');
      if (won) {
        // Obojí v jednom snímku, okno čeká jen chvíli.
        const early = await page.waitForFunction(() => document.querySelector('#modal.wait') && { finale: !!document.querySelector('#finale') });
        assert.deepEqual(await early.jsonValue(), { finale: false }, 'konfety počkají na konec bosse');
      }
      await page.locator('#modal h1', { hasText: title }).waitFor();
      await page.locator('#finale').waitFor();
      const progress = await stored(page, 'progress');
      assert.deepEqual([progress.games, progress.wins], [4, 1 + won]);
      assert.equal((await stored(page, 'history'))[0].result, won ? 'won' : 'lost');
      if (won) assert.equal((await stored(page, 'game')).state.phase, 'won', 'po výhře jde hrát dál i po zavření okna');
      else assert.equal(await stored(page, 'game'), null, 'dohraná hra se už nenabízí');
      await click(page, 'Souhrn hry');
      await page.locator('#modal .summary .losses').waitFor();
      await page.keyboard.press('Escape');
      await page.locator('#modal h1', { hasText: title }).waitFor();
      await page.locator('#modal .btn.main').click();
      await playing(page);
      await hand(page, 5);
    });
  });
}

test('nekonečný režim: odměna počká na konec bosse a naslepo ji vybrat nejde', async () => {
  const g = new Game(1);
  g.wave = g.cleared = WAVE_COUNT;
  g.phase = 'won';
  g.goOn();
  while (g.wave < 13) {
    while (g.choice) {
      if (g.choice.kind === 'card') g.pickCard(null);
      else if (g.choice.kind === 'path') g.pickPath(0);
      else if (g.choice.kind === 'improve') g.improve(null);
      else if (g.choice.kind === 'shop') g.leaveShop();
      else if (g.choice.kind === 'advisor') g.pickAdvisor(0);
      else if (g.choice.result === null) g.pickEvent(1);
      else g.leaveEvent();
    }
    g.callWave();
    if (g.wave < 13) g.enemies = [];
    g.step(0.05);
  }
  g.enemies = g.enemies.filter((e) => g.bossesAt(13).some((k) => k === e.key));
  for (const e of g.enemies) e.hp = 0;
  const saved = { ...inGame('nearWin'), game: { starsBefore: 300, credited: 12, log: [], state: g.save() } };
  await play(saved, async (page) => {
    await menu(page, 'Pokračovat');
    await playing(page);
    await page.keyboard.press('Space');
    // Klávesa přijde ve stejném snímku, ve kterém je okno ještě schované.
    const blind = await page.waitForFunction(() => {
      const modal = document.querySelector<HTMLElement>('#modal')!;
      if (!modal.textContent!.includes('Vlna 13 odražená')) return null;
      const seen = modal.getClientRects().length > 0;
      document.body.dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit1', key: '1', bubbles: true }));
      return { seen };
    });
    assert.deepEqual(await blind.jsonValue(), { seen: false });
    await page.locator('#modal h2', { hasText: 'Vlna 13 odražená' }).waitFor();
    await page.keyboard.press('Digit1');
    await page.waitForFunction(() => !document.querySelector('#modal')!.textContent!.includes('Vlna 13 odražená'));
  });
});

test('po výhře jde bránit dál a výhra se započítá jen jednou', async () => {
  await play(inGame('nearWin'), async (page) => {
    const won = page.locator('#modal h1', { hasText: 'Tlapkov je zachráněný!' });
    await menu(page, 'Pokračovat');
    await playing(page);
    await page.keyboard.press('Space');
    await won.waitFor();
    const progress = await stored(page, 'progress');

    // Zavřené okno ani návrat přes menu výhru nepřidají, ani o volbu nepřipraví.
    await page.reload();
    await menu(page, 'Pokračovat');
    await won.waitFor();
    await click(page, 'Do menu');
    await menu(page, 'Pokračovat');
    await won.waitFor();
    assert.deepEqual(await stored(page, 'progress'), progress);
    assert.equal((await stored(page, 'history')).length, 1);

    await click(page, 'Bránit dál');
    await page.locator('#modal .pick').first().waitFor(); // okno po výhře se vymění až v dalším snímku
    for (let i = 0; i < 6 && await page.locator('#modal').isVisible(); i++) {
      const { state } = await stored(page, 'game');
      await page.locator('#modal .pick').first().click();
      if (state.choice.kind === 'improve') await (await upgrade(page)).click();
      await chosen(page, state);
    }
    await playing(page);
    await page.locator('#wave-title', { hasText: /^Vlna.11$/ }).waitFor();
    await page.keyboard.press('n');
    await page.reload();
    await menu(page, 'Pokračovat');
    await page.locator('#wave-title', { hasText: /^Vlna.12$/ }).waitFor();

    // Radnice na jedné ráně: prohra nic z výhry nevezme a deník má hru jednou.
    await page.evaluate(() => {
      const raw = JSON.parse(localStorage.getItem('tlapkov.game')!);
      raw.state.hall = 0;
      sessionStorage.setItem('hra', JSON.stringify(raw));
    });
    await page.addInitScript(() => {
      const raw = sessionStorage.getItem('hra');
      if (raw) localStorage.setItem('tlapkov.game', raw);
      sessionStorage.removeItem('hra');
    });
    await page.reload();
    await menu(page, 'Pokračovat');
    await playing(page);
    await page.keyboard.press('Space');
    await page.locator('#modal h1', { hasText: 'Radnice padla' }).waitFor();
    const after = await stored(page, 'progress');
    assert.deepEqual([after.games, after.wins, after.stars], [progress.games, progress.wins, progress.stars]);
    assert.deepEqual((await stored(page, 'history')).map((g: any) => [g.result, g.wave]), [['won', 11]]);
    assert.equal(await stored(page, 'game'), null);
  });
});

// ---------- Telefon ----------

const phone = { viewport: { width: 780, height: 320 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

/** Prst na obrazovce: přiloží, podrží, posune přes další body a zvedne. Drží, dokud neplatí `hold`. */
async function finger(page: Page, path: [number, number][], hold?: () => Promise<unknown>): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', at?: [number, number]) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [{ x: at[0], y: at[1] }] : [] });
  await send('touchStart', path[0]);
  await hold?.();
  for (const at of path.slice(1)) {
    await send('touchMove', at);
    await page.waitForTimeout(40); // po okamžitém tahu by Chrome čekal setrvačnost a další klepnutí zahodil
  }
  await send('touchEnd');
  await cdp.detach();
}

const middle = async (page: Page, what: string, text = ''): Promise<[number, number]> => {
  const b = (await page.locator(what, text ? { hasText: text } : {}).first().boundingBox())!;
  return [b.x + b.width / 2, b.y + b.height / 2];
};

test('telefon: hra jde ovládat jen prstem a podržení vysvětluje', async () => {
  await play({}, async (page) => {
    await page.locator('.menu button', { hasText: 'Nová hra' }).tap();
    await page.getByRole('button', { name: 'Přeskočit průvodce', exact: true }).tap();
    await playing(page);
    await hand(page, 5);
    await dealt(page);

    // Nic nepřečnívá a na tlačítka se dá trefit.
    const wrong = await page.evaluate(() => [...document.querySelectorAll('body > header button, #bottom button')].flatMap((b) => {
      const r = b.getBoundingClientRect();
      if (!r.width) return [];
      const out = r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight;
      return out || Math.min(r.width, r.height) < 34 ? [`${b.id || b.className} ${r.x},${r.y} ${r.width}×${r.height}`] : [];
    }));
    assert.deepEqual(wrong, []);

    // Podržená karta se jen zvětší.
    const job = await middle(page, '#hand .card', 'Brigáda');
    const before = await gold(page);
    await finger(page, [job], () => page.locator('#tip.peek .card.big', { hasText: 'Brigáda' }).waitFor());
    await page.locator('#tip').waitFor({ state: 'hidden' });
    assert.equal(await page.locator('#hand .card').count(), 5);

    // Klepnutí na ukazatel ho vysvětlí, podržené tlačítko se nezmáčkne.
    await page.locator('.stat.gold').tap();
    await page.locator('#tip', { hasText: 'Rybky.' }).waitFor();
    await finger(page, [await middle(page, '#draw')], () => page.locator('#tip', { hasText: 'Odhodí ruku' }).waitFor());
    assert.equal(await page.locator('#hand .card').count(), 5);

    await page.locator('#hand .card', { hasText: 'Brigáda' }).first().tap();
    await hand(page, 4);
    assert.ok(await gold(page) >= before + 4);

    // Obránkyně přetažením doprava.
    await dealt(page);
    const from = await middle(page, '#hand .card', 'Drápalka');
    await finger(page, [from, [from[0] + 20, from[1] - 40], [600, 120], [640, 110]]);
    await hand(page, 3);
    await page.locator('#pause').tap();
    await page.locator('#banner.stay').waitFor();
    assert.equal((await stored(page, 'game')).state.units[0].wall[0], 1);

    // Na výšku hra požádá o otočení a čeká.
    await page.locator('#pause').tap();
    await page.setViewportSize({ width: 360, height: 740 });
    await page.locator('#turn').waitFor();
    await page.locator('#banner.stay').waitFor(); // dvě otočení v jednom snímku by stránka nepoznala
    await page.setViewportSize(phone.viewport);
    await page.locator('#turn').waitFor({ state: 'hidden' });
    await page.locator('#banner.stay').waitFor();
  }, '?seed=7', phone);
});

test('telefon: okna se vejdou na šířku a tlačítka jsou pořád vidět', async () => {
  for (const kind of ['card', 'improve', 'event', 'path', 'advisor']) {
    await play(inGame(kind), async (page) => {
      await page.locator('.menu button', { hasText: 'Pokračovat' }).tap();
      await page.locator('#modal .pick').first().waitFor();
      await landed(page);
      const view = await page.evaluate(() => {
        const panel = document.querySelector('#modal .panel')!;
        const foot = panel.querySelector('.foot')!.getBoundingClientRect();
        return { wide: panel.scrollWidth - panel.clientWidth, low: Math.max(panel.getBoundingClientRect().bottom, foot.bottom) - innerHeight };
      });
      assert.ok(view.wide <= 0 && view.low <= 0, `${kind}: ${JSON.stringify(view)}`);
      await page.locator('#modal .pick').first().tap();
      if (kind === 'improve') await (await upgrade(page)).tap();
      if (kind === 'event') await page.locator('#modal .btn', { hasText: 'Jít dál' }).tap();
      await chosen(page, samples[kind]);
    }, '', phone);
  }
});

test('telefon: průvodce dovede hráče k odměně a okno s ní se vejde', async () => {
  await play(third, async (page) => {
    await page.locator('.menu button', { hasText: 'Nová hra' }).tap();
    await page.locator('#guide').waitFor();
    await follow(page, /Vyber si odměnu/, (x, y) => page.touchscreen.tap(x, y));
    await landed(page);
    for (const what of ['#modal > #guide', '#modal .panel', '#modal .foot .btn']) {
      const b = (await page.locator(what).boundingBox())!;
      assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.width <= 780 && b.y + b.height <= 320, `${what} ${JSON.stringify(b)}`);
    }
    await page.locator('#modal .pick').first().tap();
    await page.locator('#modal .path').first().waitFor();
  }, '?seed=7', { ...phone, rate: 6 });
});

describe('hra v Chromu', { concurrency: AT_ONCE }, () => {
  for (const [name, run] of tests) it(name, run);
});
