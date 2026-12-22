import { W } from '../../core/style';
import { distTo, type Yard } from './geometry';

/** Cell counts as clear below this amount (a light dusting is fine). */
export const CLEAR = 0.3;

/**
 * CPU mirror of the snow: a coarse grid over the whole yard. Cells on a route count toward its goal through running
 * counters, so progress is O(1) to read and there is never a GPU read-back. Snow can come back (storm, spills, the dog).
 */
export class SnowGrid {
  static readonly CW = 12;
  static readonly CH = 10;
  readonly cols = Math.ceil(W / SnowGrid.CW);
  readonly rows: number;
  readonly y0: number;
  /** 0 = wild snow, else route index + 1 */
  readonly route: Uint8Array;
  readonly amount: Float32Array;
  /** signed distance to the nearest path edge (< 0 = on a path) */
  readonly edge: Float32Array;
  readonly pathCells: number[] = [];
  readonly total = [0, 0, 0, 0];
  readonly clear = [0, 0, 0, 0];

  constructor(yard: Yard) {
    this.y0 = yard.yTop + 24;
    this.rows = Math.ceil((yard.yS + 6 - this.y0) / SnowGrid.CH);
    const n = this.cols * this.rows;
    this.route = new Uint8Array(n);
    this.amount = new Float32Array(n).fill(1);
    this.edge = new Float32Array(n).fill(999);
    for (let i = 0; i < n; i++) {
      const { x, y } = this.center(i);
      for (let k = 0; k < yard.routes.length; k++) {
        const r = yard.routes[k], d = distTo(r.pts, x, y) - r.hw * yard.s(y);
        this.edge[i] = Math.min(this.edge[i], d);
        if (d < -3 && !this.route[i]) { this.route[i] = k + 1; this.total[k]++; this.pathCells.push(i); }
      }
    }
  }

  center(i: number): { x: number; y: number } {
    return { x: ((i % this.cols) + 0.5) * SnowGrid.CW, y: this.y0 + (Math.floor(i / this.cols) + 0.5) * SnowGrid.CH };
  }

  at(x: number, y: number): number {
    const c = Math.floor(x / SnowGrid.CW), r = Math.floor((y - this.y0) / SnowGrid.CH);
    return c < 0 || r < 0 || c >= this.cols || r >= this.rows ? -1 : r * this.cols + c;
  }

  private set(i: number, v: number): void {
    const k = this.route[i] - 1;
    if (k >= 0) this.clear[k] += (v < CLEAR ? 1 : 0) - (this.amount[i] < CLEAR ? 1 : 0);
    this.amount[i] = v;
  }

  /** Visit cells within radius r of (x, y); f gets (cell, dx, dy, distance). */
  each(x: number, y: number, r: number, f: (i: number, dx: number, dy: number, d: number) => void): void {
    const c0 = Math.max(0, Math.floor((x - r) / SnowGrid.CW)), c1 = Math.min(this.cols - 1, Math.floor((x + r) / SnowGrid.CW));
    const r0 = Math.max(0, Math.floor((y - r - this.y0) / SnowGrid.CH)), r1 = Math.min(this.rows - 1, Math.floor((y + r - this.y0) / SnowGrid.CH));
    for (let q = r0; q <= r1; q++) {
      for (let c = c0; c <= c1; c++) {
        const dx = (c + 0.5) * SnowGrid.CW - x, dy = this.y0 + (q + 0.5) * SnowGrid.CH - y, d = Math.hypot(dx, dy);
        if (d <= r) f(q * this.cols + c, dx, dy, d);
      }
    }
  }

  /**
   * Clear the blade footprint (push direction u, ±hw across, ±hd along); `only` limits it to cells thinner than that.
   * Returns what was taken: `got` in snow units, `wild` = the part from beside the path.
   */
  blade(x: number, y: number, ux: number, uy: number, hw: number, hd: number, only = 9): { got: number; wild: number } {
    let got = 0, wild = 0;
    this.each(x, y, hw + hd, (i, dx, dy) => {
      if (Math.abs(dx * ux + dy * uy) > hd || Math.abs(-dx * uy + dy * ux) > hw) return;
      const a = this.amount[i];
      if (a <= 0 || a > only) return;
      const v = this.route[i] ? a : a * 0.5;
      got += v;
      if (!this.route[i]) wild += v;
      this.set(i, 0);
    });
    return { got, wild };
  }

  /** Snow lands at (x, y), densest in the middle. Returns how many path cells it touched. */
  drop(x: number, y: number, r: number, amt: number): number {
    let n = 0;
    this.each(x, y, r, (i, _dx, _dy, d) => {
      this.set(i, Math.min(1, this.amount[i] + amt * (1 - 0.7 * (d / r))));
      if (this.route[i]) n++;
    });
    return n;
  }

  /** Fraction (0..1) of path cells within r that are bare. */
  bare(x: number, y: number, r: number): number {
    let n = 0, c = 0;
    this.each(x, y, r, (i) => { if (this.route[i]) { n++; if (this.amount[i] < CLEAR) c++; } });
    return n ? c / n : 0;
  }

  pct(k: number): number { return this.total[k] ? this.clear[k] / this.total[k] : 1; }

  get allPct(): number {
    let c = 0, t = 0;
    for (let k = 0; k < 4; k++) { c += this.clear[k]; t += this.total[k]; }
    return c / t;
  }

  /** Centres of path cells still under snow (tests / hints). */
  remaining(k: number, max = 500): { x: number; y: number }[] {
    const out: { x: number; y: number }[] = [];
    for (const i of this.pathCells) if (this.route[i] === k + 1 && this.amount[i] >= CLEAR && out.length < max) out.push(this.center(i));
    return out;
  }
}
