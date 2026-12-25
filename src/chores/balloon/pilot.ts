import { HUTS, LAYERS, ring, wrap, WW } from './data';
import { type Flight, STEP } from './sim';

/** A patient pilot for tests: imagines a few flights ahead, keeps the best. Decides every second or so. */
export class Pilot {
  want = 3000; private then = 3000; private at = 0; private next = 0;
  /** where the hands of the person are */
  constructor(private to: { x: number; y: number; land?: boolean }) {}
  static hut(i: number): Pilot { const p = HUTS[i].pad; return new Pilot({ x: p.fx, y: p.y - 50 }); }
  /** hold / cord to keep a height */
  static keep(f: Flight, want: number): [boolean, boolean] { if (f.pad) return [true, false]; const pred = f.y + f.vy * 1.5 - (f.T - 0.5) * 230; return [pred > want + 8, pred < want - 240 && f.T > 0.44]; }
  private low(f: Flight): number { return this.to.land ? this.to.y + 52 : this.to.y - f.rope - 4; }
  private score(f0: Flight, A: number, t1: number): number {
    const f = f0.clone(), end = this.low(f), N = 30; let best = 1e9;
    for (let i = 0; i < N / STEP; i++) { const t = i * STEP, [h, c] = Pilot.keep(f, t < t1 ? A : end); f.tick(h, c); f.ev.length = 0; if (i % 6 === 0) { const hit = this.hit(f); if (hit) return t + (f0.gas - f.gas) * 0.5; if (f.snag) return 300; if (f.pad && t > 3) break; const [gx, gy] = f.gift(); best = Math.min(best, Math.hypot(ring(gx, this.to.x), gy - this.to.y) / 14); } }
    let far = 1e9; for (let i = 2; i < 5; i++) { const d = f.wind[i] > 0 ? wrap(this.to.x - f.x) : WW - wrap(this.to.x - f.x); far = Math.min(far, d / Math.abs(f.wind[i]) + Math.abs(f.y - (LAYERS[i] + LAYERS[i + 1]) / 2) / 130); }
    return 32 + Math.min(best + 12, far) + (f0.gas - f.gas) * 0.5 + (f.gas < 1 ? 30 : 0) + (Math.abs(f.vx) < 25 ? 25 : 0);
  }
  hit(f: Flight): boolean { if (this.to.land) return !!f.pad && Math.abs(ring(f.x, this.to.x)) < 300 && Math.abs(f.y - this.to.y) < 80; const [x, y] = f.gift(); return Math.hypot(ring(x, this.to.x), y - this.to.y) < 84; }
  act(f: Flight): [boolean, boolean] {
    if (f.snag) return [true, false]; if (f.pad && f.gas < f.cap * 0.95) return [false, false];
    if (f.t >= this.next) { this.next = f.t + 2; let b = this.at > f.t + 1 ? this.score(f, this.want, this.at - f.t) - 5 : 1e9; for (const t1 of [0, 6, 14, 28]) for (const A of t1 ? [600, 900, 1300, 1700, 2200, 2700, 3150] : [0]) { const s = this.score(f, A, t1); if (s < b) { b = s; this.want = A; this.at = f.t + t1; } } }
    this.then = this.low(f); return Pilot.keep(f, f.t < this.at ? this.want : this.then);
  }
}
