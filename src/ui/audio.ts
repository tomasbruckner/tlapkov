// Jednoduché zvuky syntetizované za běhu, bez zvukových souborů.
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

  click(): void { this.tone(700, 900, 0.05, 0.05, 'triangle'); }
  /** Nový úspěch. */
  feat(): void { [659, 880, 1319].forEach((f, i) => this.tone(f, f, 0.26, 0.05, 'triangle', 0.4 + i * 0.11)); }
  deny(): void { this.tone(220, 150, 0.14, 0.06, 'square'); }

  consume(events: GameEvent[]): void {
    const now = performance.now();
    for (const e of events) {
      // Stejný zvuk nejvýš jednou za 70 ms, ať se bitva neslije v hluk.
      if (now - (this.last.get(e.k) ?? 0) < 70) continue;
      this.last.set(e.k, now);
      switch (e.k) {
        case 'shot': this.tone(900, 320, 0.08, 0.018, 'triangle'); break;
        case 'hit': this.tone(260, 160, 0.06, 0.025); break;
        case 'splat': this.tone(420, 70, 0.2, 0.08); break;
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
