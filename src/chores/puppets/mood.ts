import { GESTS, type Gest } from './gest';
/**
 * THE HOUSE — pure. Comic timing, surprise and variety win it; the same joke again goes stale, unless it comes back after a rest (a running gag).
 */
export interface Gag { g: Gest; /** seconds since the partner's last line */ after: number; hit?: boolean; prop?: string; mishap?: boolean }
export interface Verdict { power: number; level: 0 | 1 | 2 | 3; stale: boolean; callback: boolean; timing: boolean; grump: 0 | 1 | 2 }
const cl = (v: number): number => Math.max(0, Math.min(1, v));

export class House {
  fresh: Record<Gest, number> = Object.fromEntries(GESTS.map((g) => [g, 1])) as Record<Gest, number>; bored = 0; warm = 0.35; sum = 0; n = 0; rains = 0; grumpLaughed = false; grumpK = 0; used = new Map<string, number>(); count: Partial<Record<Gest, number>> = {}; private seen = new Map<string, number>(); private idle = 0; best = 0; clock = 0;
  /** taste = what makes the grumpy man laugh tonight. He is told by his moustache */
  constructor(public taste: Gest) {}
  gag(q: Gag): Verdict {
    const f = this.fresh[q.g]; this.clock++; this.count[q.g] = (this.count[q.g] ?? 0) + 1; const key = q.g + (q.prop ?? ''), last = this.seen.get(key), callback = last !== undefined && this.clock - last >= 3, timing = q.after > 0.12 && q.after < 2.4, brandNew = last === undefined; this.seen.set(key, this.clock);
    const power = cl(0.2 + f * 0.42 + (timing ? 0.05 + 0.11 * f : 0) + (callback ? 0.2 : 0) + (brandNew ? 0.1 : 0) + (q.hit ? 0.08 : 0) + (q.mishap ? 0.12 : 0) + this.warm * 0.1);
    for (const g of GESTS) this.fresh[g] = cl(this.fresh[g] + 0.24); this.fresh[q.g] = f * 0.3; const level = power < 0.38 ? 0 : power < 0.62 ? 1 : power < 0.86 ? 2 : 3;
    this.idle = 0; this.sum += power; this.n++; this.best = Math.max(this.best, power); this.warm = cl(this.warm + (power - 0.42) * 0.42); this.bored = cl(this.bored + (level === 0 ? 0.52 : -0.1 - level * 0.12)); let grump: 0 | 1 | 2 = 0;
    if (q.g === this.taste && level > 0 && !this.grumpLaughed) { this.grumpK++; grump = this.grumpK >= 2 ? 2 : 1; if (grump === 2) this.grumpLaughed = true; } return { power, level: level as 0, stale: level === 0, callback, timing, grump };
  }
  /** a laugh that did not come from a movement: bublik on the nose, dog, falling scenery */
  bonus(k: number): void { this.warm = cl(this.warm + k * 0.3); this.bored = cl(this.bored - k * 0.1); this.idle = 0; }
  /** true = it rains bubliki */
  tick(dt: number, live: boolean): boolean { if (!live) return false; this.idle += dt; this.warm += (0.35 - this.warm) * dt * 0.02; if (this.idle > 9) this.bored = cl(this.bored + dt * 0.04); if (this.bored >= 1) { this.bored = 0.3; this.rains++; return true; } return false; }
  get quality(): number { if (!this.n) return 0.3; const mean = this.sum / this.n, kinds = Object.keys(this.count).length; return cl((mean - 0.25) * 1.05 + Math.min(6, kinds) * 0.045 + (this.grumpLaughed ? 0.14 : 0) - Math.min(3, this.rains) * 0.05); }
}
export const starsOf = (q: number): 1 | 2 | 3 => (q >= 0.76 ? 3 : q >= 0.52 ? 2 : 1);
