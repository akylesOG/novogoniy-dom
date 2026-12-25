import { clamp } from '../../forest/paint';
import type { Brush } from './data';

/**
 * One living curtain: a hem of N nodes. While a finger draws, the hem is laid along its path (a trembling hand still hangs a calm curtain);
 * afterwards every node hangs on a spring, holds on to its neighbours and can be pushed, plucked, pulled and shaken. Pure numbers, no allocation per frame.
 */
export const N = 56;
const CAP = 420, LONG = 1900;
export class Curtain {
  /** what the finger drew */ private px = new Float32Array(CAP); private py = new Float32Array(CAP); private pt = new Float32Array(CAP); private pl = new Float32Array(CAP); private n = 0;
  /** rest shape, offset, speed */
  rx = new Float32Array(N); ry = new Float32Array(N); dx = new Float32Array(N); dy = new Float32Array(N); vx = new Float32Array(N); vy = new Float32Array(N);
  /** where the hem is now */ x = new Float32Array(N); y = new Float32Array(N);
  /** when each node was drawn, how it flares after a note, how it shimmers where light meets light, what shades it (0…1) */
  born = new Float32Array(N); flare = new Float32Array(N); shim = new Float32Array(N); shade = new Float32Array(N); mixWith: (Curtain | null)[] = Array.from({ length: N }, () => null);
  live = false; drawing = false; brush: Brush = 'emerald'; power = 1; gain = 1; dying = 0; age = 0; id = 0; ph = 0; h = 300; grabbed = -1; /** pulled by a finger at least once */ pulled = false; steve = false; keep = false;
  lastDeg = -1; lastStep = -99; /** ms until it may be strummed again */ mute = 0;

  begin(x: number, y: number, brush: Brush, h: number, id: number): void {
    this.n = 0; this.live = true; this.drawing = true; this.brush = brush; this.power = 1; this.gain = 1; this.dying = 0; this.age = 0; this.id = id; this.ph = (id * 1.9) % 6.28; this.h = h; this.grabbed = -1; this.pulled = false; this.steve = false; this.keep = false; this.lastDeg = -1; this.lastStep = -99; this.mute = 0;
    for (const a of [this.dx, this.dy, this.vx, this.vy, this.flare, this.shim]) a.fill(0); this.shade.fill(1); this.mixWith.fill(null); this.add(x, y); this.lay(); this.pose(0);
  }
  get length(): number { return this.n ? this.pl[this.n - 1] - this.pl[0] : 0; }
  add(x: number, y: number): boolean {
    if (this.n) { const i = this.n - 1, d = Math.hypot(x - this.px[i], y - this.py[i]); if (d < 6) return false; this.push(x, y, this.pl[i] + d); } else this.push(x, y, 0);
    // a very long stroke: the light slides after the finger like a ribbon
    let cutN = 0; while (cutN < this.n - 2 && this.pl[this.n - 1] - this.pl[cutN] > LONG) cutN++; if (cutN) this.drop(cutN); return true;
  }
  private push(x: number, y: number, l: number): void { if (this.n >= CAP) this.drop(20); const i = this.n++; this.px[i] = x; this.py[i] = y; this.pl[i] = l; this.pt[i] = this.age; }
  private drop(k: number): void { for (const a of [this.px, this.py, this.pt, this.pl]) a.copyWithin(0, k, this.n); this.n -= k; }
  /** path → evenly spaced, smoothed rest shape */
  lay(): void {
    const n = this.n, { px, py, pl, pt, rx, ry } = this; if (!n) return; const L0 = pl[0], T = pl[n - 1] - L0; let k = 0;
    for (let i = 0; i < N; i++) {
      const d = L0 + (i / (N - 1)) * T; while (k < n - 2 && pl[k + 1] < d) k++; const c = Math.min(k + 1, n - 1), a = Math.max(0, k - 1), e = Math.min(n - 1, k + 2), t = clamp((d - pl[k]) / (pl[c] - pl[k] || 1)), t2 = t * t, t3 = t2 * t;
      rx[i] = 0.5 * (2 * px[k] + (px[c] - px[a]) * t + (2 * px[a] - 5 * px[k] + 4 * px[c] - px[e]) * t2 + (3 * px[k] - px[a] - 3 * px[c] + px[e]) * t3);
      ry[i] = 0.5 * (2 * py[k] + (py[c] - py[a]) * t + (2 * py[a] - 5 * py[k] + 4 * py[c] - py[e]) * t2 + (3 * py[k] - py[a] - 3 * py[c] + py[e]) * t3); this.born[i] = pt[k] + (pt[c] - pt[k]) * t;
    }
    for (let q = 0; q < 2; q++) for (const a of [rx, ry]) { let p = a[0]; for (let i = 1; i < N - 1; i++) { const c = a[i]; a[i] = c * 0.5 + (p + a[i + 1]) * 0.25; p = c; } }
  }
  release(): void { this.drawing = false; this.n = Math.min(this.n, CAP); }
  /** hang it at once along ready points (a night played back, wonders) */
  hang(p: ArrayLike<number>, brush: Brush, h: number, id: number): void { this.begin(p[0], p[1], brush, h, id); for (let i = 2; i < p.length; i += 2) { const a = this.n - 1, x0 = this.px[a], y0 = this.py[a]; for (let k = 1; k <= 3; k++) this.add(x0 + ((p[i] - x0) * k) / 3, y0 + ((p[i + 1] - y0) * k) / 3); } this.lay(); this.drawing = false; const T = 1.1; for (let i = 0; i < N; i++) this.born[i] = (i / N) * T; }

  /** pull the light with the finger: neighbours follow */
  drag(mx: number, my: number, dt: number): void { const g = this.grabbed; if (g < 0) return; for (let i = 0; i < N; i++) { const q = (i - g) / 9, w = Math.exp(-q * q * 0.5); this.dx[i] += mx * w; this.dy[i] += my * w; if (dt > 0) { this.vx[i] += (clamp(mx / dt, -900, 900) * 0.4 - this.vx[i]) * w * 0.6; this.vy[i] += (clamp(my / dt, -900, 900) * 0.4 - this.vy[i]) * w * 0.6; } } this.pulled = true; }
  /** let go: most of the new shape stays, the rest swings back */
  drop2(): void { this.grabbed = -1; for (let i = 0; i < N; i++) { this.rx[i] += this.dx[i] * 0.82; this.ry[i] += this.dy[i] * 0.82; this.dx[i] *= 0.18; this.dy[i] *= 0.18; } }
  /** a finger, a creature or a gust runs through at (x, y) */
  brushBy(x: number, y: number, vx: number, vy: number, r: number): number { let hit = -1, best = r; for (let i = 0; i < N; i++) { const d = Math.hypot(this.x[i] - x, this.y[i] - y); if (d < r) { const w = 1 - d / r; this.vx[i] += vx * w; this.vy[i] += vy * w; if (d < best) { best = d; hit = i; } } } return hit; }
  near(x: number, y: number): { i: number; d: number } { let i0 = 0, b = 1e9; for (let i = 0; i < N; i++) { const d = Math.hypot(this.x[i] - x, this.y[i] - y); if (d < b) { b = d; i0 = i; } } NEAR.i = i0; NEAR.d = b; return NEAR; }

  step(dt: number, t: number, wind: number, top: number): void {
    this.age += dt; const { dx, dy, vx, vy } = this, held = this.grabbed >= 0, K = held ? 2 : 13, C = 90, D = Math.exp(-dt * (held ? 5 : 1.9));
    if (!this.drawing) {
      let lx = dx[0], ly = dy[0];
      for (let i = 0; i < N; i++) { const b = Math.min(N - 1, i + 1), cx = dx[i], cy = dy[i], g = wind * (70 + 60 * Math.sin(i * 0.33 + t * 2.4 + this.ph)); vx[i] += (-K * cx + C * ((lx + dx[b]) * 0.5 - cx) + g) * dt; vy[i] += (-K * cy + C * ((ly + dy[b]) * 0.5 - cy) + Math.abs(wind) * 40 * Math.sin(i * 0.5 - t * 3)) * dt; lx = cx; ly = cy; }
      for (let i = 0; i < N; i++) { vx[i] *= D; vy[i] *= D; dx[i] += vx[i] * dt; dy[i] += vy[i] * dt; }
      // red light only burns high up where the air is thin: painted low, it slowly floats there
      if (this.brush === 'rose' && !held && this.age > 1.5) { let m = 0; for (let i = 0; i < N; i++) m += this.ry[i]; m /= N; if (m > top + 210) for (let i = 0; i < N; i++) this.ry[i] -= dt * 9; }
    }
    this.pose(t); const F = Math.exp(-dt * 3.1), S = Math.exp(-dt * 1.6); for (let i = 0; i < N; i++) { this.flare[i] *= F; this.shim[i] *= S; if (this.shim[i] < 0.02) this.mixWith[i] = null; } if (this.mute > 0) this.mute -= dt * 1000;
  }
  private pose(t: number): void {
    const q = this.brush === 'violet' ? 2.6 : this.brush === 'ice' ? 1.5 : 0.8, sw = (this.drawing ? 0.35 : Math.min(1, 0.35 + this.age * 0.2)) * (this.brush === 'violet' ? 6 : 10);
    for (let i = 0; i < N; i++) { const s = i / (N - 1), e = this.drawing ? Math.min(1, (N - 1 - i) / 14) : 1; this.x[i] = this.rx[i] + this.dx[i] + Math.sin(s * 7 + t * q + this.ph) * sw * e; this.y[i] = this.ry[i] + this.dy[i] + Math.sin(s * 5.2 - t * q * 0.8 + this.ph) * sw * 0.7 * e; }
  }
}
const NEAR = { i: 0, d: 0 };
