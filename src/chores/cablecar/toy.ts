/**
 * A tiny rigid-body toy box: convex polygons, impulses, friction. Pure numbers (no Phaser), fixed step, a dozen bodies at most.
 * It lives in the frame of the cabin: the cabin never moves here, only the direction of "down" does.
 */
export type Poly = number[]; // x, y pairs, clockwise on the screen
export interface Contact { a: Body; b: Body | null; hit: number; x: number; y: number }
export class Body {
  x = 0; y = 0; r = 0; vx = 0; vy = 0; w = 0; im: number; ii: number; rad = 0; held = false; ground = 0; air = 0; readonly wv: Poly[];
  constructor(readonly id: string, readonly shapes: Poly[], readonly m: number, public fr = 0.4, readonly bounce = 0.12, com = 0) {
    this.im = m > 0 ? 1 / m : 0; let I = 0; for (const p of shapes) for (let i = 0; i < p.length; i += 2) { p[i + 1] -= com; const d = p[i] ** 2 + p[i + 1] ** 2; this.rad = Math.max(this.rad, Math.sqrt(d)); I += d / (p.length / 2) / shapes.length; }
    this.ii = m > 0 ? 1 / (m * I * 0.55) : 0; this.wv = shapes.map((p) => p.slice()); this.pose();
  }
  pose(): void { const c = Math.cos(this.r), s = Math.sin(this.r); for (let k = 0; k < this.shapes.length; k++) { const p = this.shapes[k], q = this.wv[k]; for (let i = 0; i < p.length; i += 2) { q[i] = this.x + p[i] * c - p[i + 1] * s; q[i + 1] = this.y + p[i] * s + p[i + 1] * c; } } }
  put(x: number, y: number, r = 0): this { this.x = x; this.y = y; this.r = r; this.vx = this.vy = this.w = 0; this.pose(); return this; }
}
export const box = (w: number, h: number, c = 0): Poly => { const x = w / 2, y = h / 2; return c ? [-x + c, -y, x - c, -y, x, -y + c, x, y - c, x - c, y, -x + c, y, -x, y - c, -x, -y + c] : [-x, -y, x, -y, x, y, -x, y]; };
export const disc = (r: number, n = 14): Poly => Array.from({ length: n * 2 }, (_, i) => (i % 2 ? Math.sin(((i >> 1) / n) * Math.PI * 2) : Math.cos(((i >> 1) / n) * Math.PI * 2)) * r);

interface Hit { a: Body; b: Body; nx: number; ny: number; x: number; y: number; pen: number; jn: number; jt: number; bias: number; mn: number; mt: number; fr: number }
/** deepest separating axis of p against q: [penetration (negative = overlap), edge index] */
function axis(p: Poly, q: Poly): [number, number] {
  let best = -1e9, bi = 0; for (let i = 0; i < p.length; i += 2) { const j = (i + 2) % p.length, ex = p[j] - p[i], ey = p[j + 1] - p[i + 1], l = Math.hypot(ex, ey) || 1, nx = ey / l, ny = -ex / l; let mn = 1e9; for (let k = 0; k < q.length; k += 2) { const d = (q[k] - p[i]) * nx + (q[k + 1] - p[i + 1]) * ny; if (d < mn) mn = d; } if (mn > best) { best = mn; bi = i; if (best > 0) return [best, bi]; } } return [best, bi];
}
export class ToyBox {
  readonly bodies: Body[] = []; readonly walls: Body[]; gx = 0; gy = 1500; readonly hits: Contact[] = []; private pool: Hit[] = []; private n = 0;
  /** inner size of the cabin; the origin is the middle of the floor */
  constructor(readonly w: number, readonly h: number) { const s = (x: number, y: number, a: number, b: number) => new Body('wall', [box(a, b)], 0, 0.5, 0.1).put(x, y); this.walls = [s(0, 100, w + 600, 200), s(-w / 2 - 100, -h / 2, 200, h + 400), s(w / 2 + 100, -h / 2, 200, h + 400), s(0, -h - 100, w + 600, 200)]; }
  add(b: Body): Body { this.bodies.push(b); return b; }
  remove(b: Body): void { const i = this.bodies.indexOf(b); if (i >= 0) this.bodies.splice(i, 1); }
  step(dt: number): void {
    const B = this.bodies, N = 3, h = dt / N; this.hits.length = 0; for (const b of B) { b.ground = 0; }
    for (let s = 0; s < N; s++) {
      for (const b of B) { if (!b.held) { b.vx += this.gx * h; b.vy += this.gy * h; } const f = 1 - 0.35 * h; b.vx *= f; b.vy *= f; b.w *= 1 - 1.6 * h; b.w = Math.max(-14, Math.min(14, b.w)); b.pose(); }
      this.n = 0; for (let i = 0; i < B.length; i++) { for (const w of this.walls) this.pair(w, B[i], h, s); for (let j = i + 1; j < B.length; j++) { const a = B[i], b = B[j], d = a.rad + b.rad; if (Math.abs(a.x - b.x) < d && Math.abs(a.y - b.y) < d) this.pair(a, b, h, s); } }
      for (let k = 0; k < 10; k++) for (let i = 0; i < this.n; i++) this.solve(this.pool[i]);
      for (const b of B) { b.x += b.vx * h; b.y += b.vy * h; b.r += b.w * h; }
    }
    for (const b of B) { b.pose(); b.air = b.ground || b.held ? 0 : b.air + dt; if (!Number.isFinite(b.x + b.y + b.r)) b.put(0, -80); const X = this.w / 2 - 8; if (b.x < -X || b.x > X || b.y > 6 || b.y < -this.h) { b.x = Math.max(-X + 10, Math.min(X - 10, b.x)); b.y = Math.max(-this.h + 40, Math.min(-20, b.y)); b.vx *= 0.3; b.vy *= 0.3; b.pose(); } }
  }
  private pair(a: Body, b: Body, h: number, sub: number): void { for (const p of a.wv) for (const q of b.wv) this.clip(a, b, p, q, h, sub); }
  private clip(a: Body, b: Body, p: Poly, q: Poly, h: number, sub: number): void {
    const [da, ia] = axis(p, q); if (da > 0) return; const [db, ib] = axis(q, p); if (db > 0) return;
    const flip = db > da + 0.4, R = flip ? q : p, I = flip ? p : q, i = flip ? ib : ia, j = (i + 2) % R.length; const ex = R[j] - R[i], ey = R[j + 1] - R[i + 1], l = Math.hypot(ex, ey) || 1, tx = ex / l, ty = ey / l, nx = ty, ny = -tx;
    let bi = 0, bd = 1e9; for (let k = 0; k < I.length; k += 2) { const m = (k + 2) % I.length, fx = I[m] - I[k], fy = I[m + 1] - I[k + 1], fl = Math.hypot(fx, fy) || 1, d = (fy * nx - fx * ny) / fl; if (d < bd) { bd = d; bi = k; } }
    const bj = (bi + 2) % I.length; let x0 = I[bi], y0 = I[bi + 1], x1 = I[bj], y1 = I[bj + 1]; const s0 = (x0 - R[i]) * tx + (y0 - R[i + 1]) * ty, s1 = (x1 - R[i]) * tx + (y1 - R[i + 1]) * ty, ds = s1 - s0; if (Math.abs(ds) > 1e-6) { const cl = (s: number) => Math.max(0, Math.min(1, (s - s0) / ds)), A = cl(0), B = cl(l), lo = Math.min(A, B), hi = Math.max(A, B), X = x0, Y = y0, DX = x1 - x0, DY = y1 - y0; if ((s0 < 0 && s1 < 0) || (s0 > l && s1 > l)) return; x0 = X + DX * lo; y0 = Y + DY * lo; x1 = X + DX * hi; y1 = Y + DY * hi; }
    const sg = flip ? -1 : 1, two = Math.hypot(x1 - x0, y1 - y0) > 1.5; for (let k = 0; k < (two ? 2 : 1); k++) { const x = k ? x1 : x0, y = k ? y1 : y0, d = (x - R[i]) * nx + (y - R[i + 1]) * ny; if (d < 0.05) this.contact(a, b, nx * sg, ny * sg, x, y, -d, h, sub); }
  }
  private contact(a: Body, b: Body, nx: number, ny: number, x: number, y: number, pen: number, h: number, sub: number): void {
    const H = (this.pool[this.n] ??= {} as Hit); this.n++; H.a = a; H.b = b; H.nx = nx; H.ny = ny; H.x = x; H.y = y; H.pen = pen; H.jn = H.jt = 0; H.fr = Math.sqrt(a.fr * b.fr); const ax = x - a.x, ay = y - a.y, bx = x - b.x, by = y - b.y, im = a.im + b.im, an = ax * ny - ay * nx, bn = bx * ny - by * nx, at = ax * nx + ay * ny, bt = bx * nx + by * ny; H.mn = 1 / (im + an * an * a.ii + bn * bn * b.ii); H.mt = 1 / (im + at * at * a.ii + bt * bt * b.ii);
    const vn = (b.vx - b.w * by - a.vx + a.w * ay) * nx + (b.vy + b.w * bx - a.vy - a.w * ax) * ny, e = vn < -90 ? Math.max(a.bounce, b.bounce) : 0; H.bias = -e * vn + Math.min(160, (Math.max(0, pen - 0.6) * 0.18) / h); if (ny < -0.5) b.ground = 1; if (ny > 0.5) a.ground = 1;
    if (vn < -80) { const v = -vn, wall = a.im === 0; let o: Contact | undefined; for (const q of this.hits) if (q.a === b && q.b === (wall ? null : a)) { o = q; break; } if (o) o.hit = Math.max(o.hit, v); else if (sub >= 0) this.hits.push({ a: b, b: wall ? null : a, hit: v, x, y }); }
  }
  private solve(H: Hit): void {
    const { a, b, nx, ny } = H, ax = H.x - a.x, ay = H.y - a.y, bx = H.x - b.x, by = H.y - b.y; let dx = b.vx - b.w * by - a.vx + a.w * ay, dy = b.vy + b.w * bx - a.vy - a.w * ax; const o = H.jn; H.jn = Math.max(0, o + (H.bias - (dx * nx + dy * ny)) * H.mn); this.push(H, nx * (H.jn - o), ny * (H.jn - o), ax, ay, bx, by);
    dx = b.vx - b.w * by - a.vx + a.w * ay; dy = b.vy + b.w * bx - a.vy - a.w * ax; const tx = -ny, ty = nx, q = H.jt, mx = H.fr * H.jn; H.jt = Math.max(-mx, Math.min(mx, q - (dx * tx + dy * ty) * H.mt)); this.push(H, tx * (H.jt - q), ty * (H.jt - q), ax, ay, bx, by);
  }
  private push(H: Hit, px: number, py: number, ax: number, ay: number, bx: number, by: number): void { const { a, b } = H; a.vx -= px * a.im; a.vy -= py * a.im; a.w -= (ax * py - ay * px) * a.ii; b.vx += px * b.im; b.vy += py * b.im; b.w += (bx * py - by * px) * b.ii; }
}
