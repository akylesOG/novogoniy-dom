import type { Geo } from './geometry';

/**
 * CPU mirror of the snow on the path: a coarse grid (default 24×40) over the path's bounding box.
 * Every brush stamp clears the cells whose centers fall inside the (rotated) blade footprint, so
 * progress is O(1) to read (running counters) — no GPU read-back ever.
 */
export class SnowGrid {
  readonly cols: number;
  readonly rows: number;
  readonly x0: number;
  readonly y0: number;
  readonly cw: number;
  readonly ch: number;
  /** 0 = not path, 1 = path interior, 2 = path edge band */
  readonly kind: Uint8Array;
  /** snow amount per cell (0 when cleared) */
  readonly amount: Float32Array;
  readonly total: number;
  readonly totalEdge: number;
  cleared = 0;
  clearedEdge = 0;

  constructor(geo: Geo, depth: number, noise: () => number, cols = 24, rows = 40) {
    this.cols = cols;
    this.rows = rows;
    const yA = geo.yGate, yB = geo.yBottom;
    let minX = Infinity, maxX = -Infinity;
    for (let y = yA; y <= yB; y += 4) {
      minX = Math.min(minX, geo.center(y) - geo.half(y));
      maxX = Math.max(maxX, geo.center(y) + geo.half(y));
    }
    this.x0 = minX;
    this.y0 = yA;
    this.cw = (maxX - minX) / cols;
    this.ch = (yB - yA) / rows;
    this.kind = new Uint8Array(cols * rows);
    this.amount = new Float32Array(cols * rows);
    let total = 0, edge = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const { x, y } = this.cellCenter(c, r);
        const off = Math.abs(x - geo.center(y)) / geo.half(y);
        if (off > 0.96) continue;
        const i = r * cols + c;
        const isEdge = off > 0.62;
        this.kind[i] = isEdge ? 2 : 1;
        // edges a touch shallower, a little per-cell variation; nearer cells hold more (bigger on screen)
        this.amount[i] = depth * (isEdge ? 0.8 : 1) * (0.85 + 0.3 * noise()) * (0.55 + 0.45 * geo.s(y));
        total++;
        if (isEdge) edge++;
      }
    }
    this.total = total;
    this.totalEdge = edge;
  }

  cellCenter(c: number, r: number): { x: number; y: number } {
    return { x: this.x0 + (c + 0.5) * this.cw, y: this.y0 + (r + 0.5) * this.ch };
  }

  cellAt(x: number, y: number): number {
    const c = Math.floor((x - this.x0) / this.cw), r = Math.floor((y - this.y0) / this.ch);
    if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) return -1;
    return r * this.cols + c;
  }

  isClear(i: number): boolean {
    return i < 0 || this.kind[i] === 0 || this.amount[i] === 0;
  }

  /**
   * Clear the blade footprint centered at (x, y). (ux, uy) = unit push direction; the blade spans
   * ±halfW across it and ±halfD along it. Returns the snow amount removed.
   */
  clearBlade(x: number, y: number, ux: number, uy: number, halfW: number, halfD: number): number {
    const reach = halfW + halfD;
    const c0 = Math.max(0, Math.floor((x - reach - this.x0) / this.cw));
    const c1 = Math.min(this.cols - 1, Math.floor((x + reach - this.x0) / this.cw));
    const r0 = Math.max(0, Math.floor((y - reach - this.y0) / this.ch));
    const r1 = Math.min(this.rows - 1, Math.floor((y + reach - this.y0) / this.ch));
    let got = 0;
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const i = r * this.cols + c;
        if (!this.kind[i] || this.amount[i] === 0) continue;
        const dx = this.x0 + (c + 0.5) * this.cw - x, dy = this.y0 + (r + 0.5) * this.ch - y;
        const along = dx * ux + dy * uy;
        const across = -dx * uy + dy * ux;
        if (Math.abs(across) > halfW || Math.abs(along) > halfD) continue;
        got += this.amount[i];
        this.amount[i] = 0;
        this.cleared++;
        if (this.kind[i] === 2) this.clearedEdge++;
      }
    }
    return got;
  }

  get pct(): number { return this.total ? this.cleared / this.total : 1; }
  get edgePct(): number { return this.totalEdge ? this.clearedEdge / this.totalEdge : 1; }

  /** Centers of cells still under snow (for tests / hints). */
  remaining(max = 400): { x: number; y: number }[] {
    const out: { x: number; y: number }[] = [];
    for (let i = 0; i < this.kind.length && out.length < max; i++) {
      if (this.kind[i] && this.amount[i] > 0) out.push(this.cellCenter(i % this.cols, Math.floor(i / this.cols)));
    }
    return out;
  }
}
