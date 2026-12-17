// Jednoduché zvuky syntetizované za běhu, bez zvukových souborů.
import { BOSSES } from '../sim/data.ts';
import type { BossKey, EnemyKey } from '../sim/data.ts';
import type { GameEvent } from '../sim/game.ts';
import { settings } from './settings.ts';

type Wave = OscillatorType;

export class Audio {
  private ctx: AudioContext | null = null;
  private last = new Map<string, number>();

  /** Prohlížeč dovolí zvuk až po kliknutí. */
  unlock(): void {
    this.ctx ??= new AudioContext();
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  private tone(from: number, to: number, dur: number, vol: number, wave: Wave = 'sine', delay = 0): void {
    const loud = vol * settings.volume;
    if (!this.ctx || settings.muted || loud < 0.0005) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = wave;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(loud, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.ctx.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private meow(delay = 0): void {
    this.tone(520, 880, 0.12, 0.07, 'triangle', delay);
    this.tone(880, 430, 0.24, 0.07, 'triangle', delay + 0.11);
  }

  /** Každý boss má vlastní znělku, když vyrazí, a jiný konec. */
  private bossIn(key: BossKey, at: number): void {
    if (key === 'kral') [196, 262, 330, 392, 392].forEach((f, i) => this.tone(f, f, i === 4 ? 0.5 : 0.16, 0.06, 'square', at + i * 0.15));
    else if (key === 'kralovna') [330, 311, 294, 233].forEach((f, i) => this.tone(f, f * 0.94, 0.34, 0.07, 'sawtooth', at + i * 0.24));
    else [523, 659, 523, 659].forEach((f, i) => this.tone(f, f * 1.5, 0.12, 0.06, 'triangle', at + i * 0.16 + (i > 1 ? 0.2 : 0)));
  }

  private bossOut(key: EnemyKey): void {
    if (key === 'kral') [880, 660, 880, 1100, 990].forEach((f, i) => this.tone(f, f, 0.09, 0.05, 'triangle', 0.3 + i * 0.2));
    if (key === 'kralovna') { this.tone(1400, 180, 1.4, 0.05, 'sawtooth'); [0.5, 0.8, 1, 1.3].forEach((at) => this.tone(300, 900, 0.08, 0.05, 'sine', at)); }
    if (key === 'dvojce') [784, 659, 523].forEach((f, i) => this.tone(f, f * 0.9, 0.24, 0.06, 'triangle', 0.2 + i * 0.2));
  }

  click(): void { this.tone(700, 900, 0.05, 0.05, 'triangle'); }
  /** Nový úspěch. */
  feat(): void { [659, 880, 1319].forEach((f, i) => this.tone(f, f, 0.26, 0.05, 'triangle', 0.4 + i * 0.11)); }
  deny(): void { this.tone(220, 150, 0.14, 0.06, 'square'); }

  consume(events: GameEvent[]): void {
    const now = performance.now();
    let entries = 0; // když přijdou bossové dva, zazní jejich znělky po sobě
    for (const e of events) {
      // Stejný zvuk nejvýš jednou za 70 ms, ať se bitva neslije v hluk. Každý boss má svůj vlastní.
      const id = 'key' in e && e.key in BOSSES ? `${e.k} ${e.key}` : e.k;
      if (now - (this.last.get(id) ?? 0) < 70) continue;
      this.last.set(id, now);
      switch (e.k) {
        case 'shot': this.tone(900, 320, 0.08, 0.018, 'triangle'); break;
        case 'hit': this.tone(260, 160, 0.06, 0.025); break;
        case 'splat': this.tone(420, 70, 0.2, 0.08); this.bossOut(e.key); break;
        case 'boss': this.bossIn(e.key, 0.75 + entries++ * 1.1); break;
        case 'plot': [0, 0.22, 0.44].forEach((at) => this.tone(240, 300, 0.14, 0.07, 'square', at)); break;
        case 'foiled': this.tone(760, 180, 0.4, 0.08, 'triangle'); break;
        case 'stomp': this.tone(110, 32, 0.5, 0.16, 'sawtooth'); break;
        case 'rain': this.tone(1800, 500, 0.6, 0.03, 'sawtooth'); break;
        case 'share': this.tone(400, 800, 0.1, 0.06); this.tone(500, 1000, 0.12, 0.06, 'sine', 0.12); break;
        case 'flee': this.tone(700, 330, 0.28, 0.05, 'triangle'); break;
        case 'gold': this.tone(880, 1320, 0.09, 0.035, 'triangle'); break;
        case 'wallHit': this.tone(130, 70, 0.1, 0.06, 'square'); break;
        case 'wallFall': this.tone(160, 35, 0.6, 0.14, 'sawtooth'); break;
        case 'rage': this.tone(90, 240, 0.7, 0.12, 'sawtooth'); break;
        case 'gulp': this.tone(180, 620, 0.16, 0.08); this.tone(300, 90, 0.2, 0.08, 'sine', 0.15); break;
        case 'freed': this.meow(); break;
        case 'unload': [0, 0.07, 0.14].forEach((at) => this.tone(380, 760, 0.08, 0.04, 'triangle', at)); break;
        case 'mend': this.tone(620, 930, 0.3, 0.025); break;
        case 'hallHit': this.tone(110, 50, 0.22, 0.1, 'sawtooth'); break;
        case 'wave': this.tone(196, 196, 0.3, 0.07, 'square'); this.tone(262, 262, 0.45, 0.07, 'square', 0.28); break;
        case 'cleared': [523, 659, 784, 1047].forEach((f, i) => this.tone(f, f, 0.2, 0.06, 'triangle', i * 0.09)); break;
        case 'build': this.tone(180, 320, 0.12, 0.08, 'square'); break;
        case 'recruit': this.meow(); break;
        case 'meow': this.meow(); this.meow(0.16); this.meow(0.32); break;
        case 'yarn': this.tone(120, 480, 0.6, 0.08); break;
        case 'salt': this.tone(2400, 900, 0.5, 0.025, 'triangle'); break;
        case 'cream': this.tone(600, 140, 0.5, 0.06); break;
        case 'fireworks': [0, 0.12, 0.26].forEach((at) => this.tone(1500, 220, 0.3, 0.035, 'triangle', at)); break;
        case 'spell': this.tone(700, 1500, 0.16, 0.03, 'triangle'); break;
        case 'purse': this.tone(1200, 1900, 0.1, 0.05, 'triangle'); this.tone(150, 60, 0.18, 0.09); break;
        case 'snack':
        case 'repair': this.tone(330, 660, 0.2, 0.06, 'triangle'); break;
        case 'draw': this.tone(500, 760, 0.07, 0.04, 'triangle'); break;
        case 'heal': break;
      }
    }
  }
}
