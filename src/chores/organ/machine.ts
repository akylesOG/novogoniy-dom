import { MEL0, type Drum, type Pin } from './music';

/** THE MECHANISM (pure): the drum turns, pins come under the keys and lift them. Works forwards and backwards alike. */
export interface Lift { pin: Pin; /** seconds ago, inside this frame */ ago: number }
export class Machine {
  pos = 0; drum!: Drum; readonly down = new Set<Pin>(); onUp: (k: number, pin: Pin) => void = () => {}; onLift: (l: Lift) => void = () => {};
  /** a groove worn into the drum: the bar at `at` repeats until the drum is turned back a little */
  groove: { at: number; back: number; hits: number } | null = null; onGroove: (kind: 'skip' | 'free') => void = () => {};
  load(d: Drum): void { for (const p of this.down) this.onUp(p.k, p); this.down.clear(); this.drum = d; this.pos = 0; this.groove = null; }
  mod(v: number): number { const n = this.drum.n; return ((v % n) + n) % n; }
  static hold(p: Pin): number { return Math.max(0.42, p.l - 0.3); }
  /** pins were moved by hand: forget those that are gone */
  sync(): void { for (const p of [...this.down]) if (!this.drum.pins.includes(p)) { this.down.delete(p); this.onUp(p.k, p); } }
  advance(d: number, dt: number): void {
    this.pos += d; const g = this.groove;
    if (g) { if (d < 0) { g.back -= d; if (g.back > this.drum.bar * 0.4) { this.groove = null; this.onGroove('free'); } } else if (d > 0 && this.mod(this.pos - g.at) < 1 && this.mod(this.pos - d - g.at) > this.drum.n - 1) { this.pos -= this.drum.bar; g.hits++; g.back = 0; this.onGroove('skip'); } }
    const v = Math.abs(d) / Math.max(1e-4, dt), here = this.mod(this.pos);
    for (const p of this.drum.pins) {
      const h = Machine.hold(p), q = this.mod(here - p.s), on = q < h, was = this.down.has(p);
      if (on && !was && d !== 0) { this.down.add(p); const into = d > 0 ? q : h - q; this.onLift({ pin: p, ago: v > 0.05 ? Math.min(dt, into / v) : 0 }); } else if (!on && was) { this.down.delete(p); this.onUp(p.k, p); }
    }
  }
  /** beats since the start, for everything that dances */
  get beat(): number { return this.pos / 2; }
  static isMel = (p: Pin): boolean => p.k >= MEL0;
}
