/**
 * MOLTEN GLASS. A thin-walled body of revolution on a pipe, cut into N slices along its axis (0 = pipe, N-1 = tip). Pure code.
 *   q  = radius² (surface tension on r² with a constant volume settles into perfect ellipsoids by itself)
 *   dz = thickness of a slice · T = heat 0…1.2 · m = glass in the slice (wall = m / surface, so a blown bubble really gets thin)
 *   kx, ky = bend of the axis in the frame that turns with the glass: gravity bends it, turning averages gravity out
 * Heat decides everything: fluidity f(T) multiplies every movement, so cold glass simply keeps the shape it has.
 */
export const N = 40, PIPE = 15, clamp = (v: number, a = 0, b = 1): number => (v < a ? a : v > b ? b : v);
const smooth = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const fluid = (T: number): number => smooth(0.3, 0.95, T) * (1 + Math.max(0, T - 0.95) * 1.5);

export type MouldId = 'ribs' | 'onion' | 'cone' | 'bell' | 'snow';
/** r(t) = inner radius along the cavity (t 0…1), len = its length; n ribs, tw = twist over the length, dia = diamonds instead of ribs */
export interface Mould { len: number; r: (t: number) => number; n: number; tw: number; dia: number }
const hump = (t: number, c: number, w: number): number => Math.sqrt(Math.max(0, 1 - ((t - c) / w) ** 2)), wide = (...v: number[]): number => Math.max(PIPE, ...v);
export const MOULDS: Record<MouldId, Mould> = {
  ribs: { len: 215, r: (t) => wide(108 * hump(t, 0.52, 0.49)), n: 12, tw: 0, dia: 0 },
  onion: { len: 262, r: (t) => wide(108 * hump(t, 0.38, 0.35), t > 0.5 ? 74 * Math.pow(clamp((1 - t) / 0.42), 1.5) : 0), n: 14, tw: 3.2, dia: 0 },
  cone: { len: 270, r: (t) => wide(88 * Math.pow(Math.sin(Math.PI * Math.pow(clamp(t), 0.62)), 0.75)), n: 11, tw: 0, dia: 1 },
  bell: { len: 205, r: (t) => wide(t < 0.86 ? 40 + 72 * Math.pow(t / 0.86, 2.2) + 14 * hump(t, 0.12, 0.2) : 112 * Math.sqrt(clamp((1 - t) / 0.14))), n: 8, tw: 0, dia: 0 },
  snow: { len: 285, r: (t) => wide(54 * hump(t, 0.22, 0.19), 90 * hump(t, 0.68, 0.32)), n: 0, tw: 0, dia: 0 },
};

export interface Control { flame: { s: number; power: number } | null; breath: number; /** px/s the tip is asked to move */ pull: number; pinch: { s: number; k: number } | null; mould: Mould | null }
export interface Out { popped: number | null; full: number; swell: number }

export class Glass {
  q = new Float32Array(N); dz = new Float32Array(N); T = new Float32Array(N); m = new Float32Array(N); wall = new Float32Array(N); rib = new Float32Array(N); kx = new Float32Array(N); ky = new Float32Array(N); ox = new Float32Array(N); oy = new Float32Array(N); s = new Float32Array(N); /** where cold steel has bitten: the waist stays until the flame melts it again */ set = new Float32Array(N);
  theta = 0; omega = 0; L = 0; pinched = 0; ribs = { n: 0, tw: 0, dia: 0 }; private a = new Float32Array(N); private b = new Float32Array(N);
  /** rich = how much glass there is behind the same size: more of it blows bigger before it gets thin */
  constructor(size = 1.15, rich = 1.7) {
    const L = 118 * size, R = 47 * size;
    for (let i = 0; i < N; i++) { const t = (i + 0.5) / N; this.dz[i] = L / N; this.q[i] = Math.max(PIPE * PIPE * (1 - t), R * R * (1 - ((t - 0.55) / 0.47) ** 2)); this.T[i] = 0.55 + 0.5 * smooth(0, 0.3, t); this.m[i] = (Math.sqrt(this.q[i]) * this.dz[i] + 40) * rich; }
    this.measure();
  }
  /** one more dip into the furnace: a new hot coat over whatever is on the pipe */
  gather(): void { let M = 0; for (const v of this.m) M += v; for (let i = 0; i < N; i++) { const t = smooth(0, 0.2, (i + 0.5) / N); this.m[i] += (M / N) * 0.6 * t; this.q[i] *= 1 + 0.3 * t; this.dz[i] *= 1 + 0.1 * t; this.T[i] = Math.max(this.T[i], 0.55 + 0.4 * t); } this.measure(); }
  /** pressed glass sets: wood takes the heat out, and the shape stays until the flame melts it again */
  chill(): void { for (let i = 0; i < N; i++) { this.T[i] = Math.min(this.T[i], 0.4); this.set[i] = 1; } }
  /** positions, walls, the bent axis */
  measure(): void {
    let s = 0, ax = 0, ay = 0, x = 0, y = 0;
    for (let i = 0; i < N; i++) { const d = this.dz[i]; this.s[i] = s + d / 2; s += d; ax += this.kx[i] * d; ay += this.ky[i] * d; x += ax * d; y += ay * d; this.ox[i] = x; this.oy[i] = y; this.wall[i] = this.m[i] / ((Math.sqrt(this.q[i]) + 4) * d); }
    this.L = s;
  }
  get maxR(): number { let v = 0; for (const q of this.q) if (q > v) v = q; return Math.sqrt(v); }
  get heat(): number { let a = 0, w = 0; for (let i = 0; i < N; i++) { a += this.T[i] * this.m[i]; w += this.m[i]; } return a / w; }
  /** how far the axis hangs off, px */
  get bent(): number { let v = 0; for (let i = 0; i < N; i++) v = Math.max(v, Math.hypot(this.ox[i], this.oy[i])); return v; }
  get thin(): number { let v = 9; for (let i = 4; i < N - 1; i++) if (this.T[i] > 0.42 && this.wall[i] < v) v = this.wall[i]; return v; }
  radiusAt(s: number): number { if (s <= this.s[0]) return Math.sqrt(this.q[0]); for (let i = 1; i < N; i++) if (this.s[i] >= s) { const t = (s - this.s[i - 1]) / (this.s[i] - this.s[i - 1]); return Math.sqrt(this.q[i - 1] + (this.q[i] - this.q[i - 1]) * t); } return 0; }
  heatAt(s: number): number { for (let i = 0; i < N; i++) if (this.s[i] >= s) return this.T[i]; return this.T[N - 1]; }

  step(dt: number, c: Control): Out {
    const out: Out = { popped: null, full: 0, swell: 0 }; dt = Math.min(dt, 0.034);
    const { q, dz, T, m, wall, a, b } = this, sp = Math.abs(this.omega);
    this.theta += this.omega * dt; this.omega *= Math.exp(-dt * 0.36);
    // heat: flame in, air out (thin walls lose it sooner: blisters stop growing by themselves), a little creeps along
    for (let i = 0; i < N; i++) {
      const th = 0.55 + 0.5 / (wall[i] + 0.35); let d = -T[i] * (c.mould ? 0.03 : 0.078 + c.breath * 0.02) * th;
      if (c.flame) { const e = (this.s[i] - c.flame.s) / 46; d += c.flame.power * Math.exp(-e * e) * 0.5 * (1.24 - T[i]); }
      d += (((i ? T[i - 1] : T[0]) + (i < N - 1 ? T[i + 1] : T[i])) / 2 - T[i]) * 0.5; a[i] = T[i] + d * dt;
    }
    for (let i = 0; i < N; i++) T[i] = clamp(a[i], 0, 1.2);
    // breath: every soft slice swells, the thin and hot ones first
    let fSum = 0; for (let i = 0; i < N; i++) fSum += fluid(T[i]); const { set } = this, f = (i: number): number => fluid(T[i]) * (i < 3 ? i * 0.12 : 1) * (1 - 0.985 * set[i]); for (let i = 0; i < N; i++) if (set[i] > 0 && T[i] > 0.98) set[i] = Math.max(0, set[i] - dt * 2.4 * (T[i] - 0.94));
    if (c.breath > 0) for (let i = 1; i < N; i++) {
      const k = f(i) * c.breath, r = Math.sqrt(q[i]), g = k * (0.75 + 0.22 / (wall[i] + 0.25)); let dq = (2 * (r * 0.16 + 15) * r + 420) * g * dt; if (i > N - 3) dq *= 0.4; q[i] += dq; dz[i] *= 1 + g * 0.44 * dt * (c.mould ? 0.8 : 1); out.swell += k / N;
    }
    // a fast spin throws soft glass outwards: the ball becomes a lentil
    if (sp > 6) for (let i = 3; i < N; i++) { const k = f(i) * Math.min(1.4, (sp - 6) / 9) * dt * 0.3; q[i] *= 1 + k * 1.5; dz[i] *= 1 - k * 0.75; }
    // pull and push
    if (c.pull && fSum > 1) { const v = clamp(c.pull, -150, 260) * Math.min(1, fSum / 9) * dt; let w = 0; for (let i = 2; i < N; i++) w += f(i) * dz[i]; for (let i = 2; i < N; i++) { const e = Math.max(-0.08, (v * f(i)) / w); if (dz[i] * (1 + e) < 0.9) continue; dz[i] *= 1 + e; q[i] /= Math.pow(1 + e, c.pull > 0 ? 0.92 : 1.1); } }
    // tongs
    this.pinched = 0; if (c.pinch) for (let i = 1; i < N - 1; i++) { const e = (this.s[i] - c.pinch.s) / 15, near = Math.exp(-e * e) * c.pinch.k, k = fluid(T[i]) * near; set[i] = Math.min(1, set[i] + Math.exp((-e * e) / 3.6) * c.pinch.k * dt * 1.1); if (k < 0.01) continue; const to = 13 * 13; if (q[i] > to) { const d = (q[i] - to) * Math.min(1, k * 3.4 * dt); q[i] -= d; this.pinched = Math.max(this.pinched, d / dt / 9000); } dz[i] *= 1 + k * 0.14 * dt; }
    // surface tension: implicit diffusion of r², then the lost air volume is given back to the soft slices
    let V0 = 0, V1 = 0, W = 0; for (let i = 0; i < N; i++) V0 += q[i] * dz[i];
    const K = 780 * dt; { let pc = 0, pd = 0; for (let i = 0; i < N; i++) { const fi = f(i) * (c.pinch ? 0.45 : 1), hl = i ? (dz[i] + dz[i - 1]) / 2 : dz[0] / 2, hr = i < N - 1 ? (dz[i] + dz[i + 1]) / 2 : dz[i] / 2, l = (K * fi) / (dz[i] * hl), r = (K * fi) / (dz[i] * hr), B = 1 + l + r; let D = q[i]; if (!i) D += l * PIPE * PIPE; const lo = i ? -l : 0, den = B - lo * pc; pc = i < N - 1 ? -r / den : 0; pd = (D - lo * pd) / den; a[i] = pc; b[i] = pd; } for (let i = N - 2; i >= 0; i--) b[i] -= a[i] * b[i + 1]; }
    for (let i = 0; i < N; i++) { const lim = i < 2 ? PIPE * PIPE : 60; q[i] = Math.max(i > N - 3 ? 4 : lim, b[i]); V1 += q[i] * dz[i]; W += f(i) * q[i] * dz[i]; }
    if (W > 1) { const k = clamp((V0 - V1) / W, -0.2, 0.2); for (let i = 0; i < N; i++) q[i] *= 1 + k * f(i); }
    // … and pulls a long hot body short, slowly
    if (!c.pull && !c.mould) { const R = this.maxR, long = this.L - R * 2.4, short = this.L - R * 1.95, e = (long > 0 ? Math.min(0.6, long / this.L) * 0.1 : short < 0 && sp < 8 ? Math.max(-0.5, short / this.L) * 1.5 : 0) * dt; for (let i = 3; i < N; i++) { dz[i] *= 1 - e * f(i); q[i] *= 1 + e * f(i); } }
    // wooden mould: the walls stop it, and the pattern goes in where glass touches wood
    if (c.mould) { const M = c.mould; let fill = 0, n = 0; this.measure(); const over = this.L > M.len ? M.len / this.L : 1; for (let i = 0; i < N; i++) { dz[i] *= over; const t = clamp((this.s[i] * over) / M.len), r = M.r(t), lim = r * r; if (T[i] < 0.62) T[i] += dt * 0.5; if (q[i] < lim) q[i] += (lim - q[i]) * Math.min(1, c.breath * fluid(T[i]) * clamp(this.L / M.len - 0.5) * 6 * dt); /* breath presses glass into the corners */ if (q[i] >= lim * 0.93) { q[i] = Math.min(q[i], lim); this.rib[i] = Math.min(1, this.rib[i] + dt * 1.6); fill++; } n++; } this.ribs = { n: M.n, tw: M.tw, dia: M.dia }; out.full = (fill / n) * Math.min(1, this.L / M.len + 0.02); }
    else for (let i = 0; i < N; i++) if (this.rib[i] > 0) this.rib[i] = Math.max(0, this.rib[i] - dt * 0.22 * Math.max(0, fluid(T[i]) - 0.35));
    // gravity bends the soft axis; turning straightens it
    this.measure(); const gx = -Math.cos(this.theta), gy = Math.sin(this.theta); let M0 = 0, M1 = 0, Mt = 0; for (let i = 0; i < N; i++) Mt += m[i];
    for (let i = N - 1; i > 0; i--) { M0 += m[i]; M1 += m[i] * this.s[i]; const lever = (M1 / M0 - this.s[i]) * (M0 / Mt), k = f(i) * dt, st = (0.12 + Math.min(1.9, sp * 0.42)) * k; if (c.mould) { this.kx[i] *= 1 - dt * 3; this.ky[i] *= 1 - dt * 3; continue; } this.kx[i] += gx * lever * k * 2.1e-5 * 1.5 - this.kx[i] * st; this.ky[i] += gy * lever * k * 2.1e-5 * 1.5 - this.ky[i] * st; const h = Math.hypot(this.kx[i], this.ky[i]); if (h > 0.0045) { this.kx[i] *= 0.0045 / h; this.ky[i] *= 0.0045 / h; } }
    this.measure();
    for (let i = 4; i < N - 1; i++) if (!c.mould && wall[i] < 0.13 && T[i] > 0.42 && c.breath > 0.2) { out.popped = this.s[i]; break; }
    if (!c.mould && out.popped === null && c.breath > 0.1 && this.maxR > 212) { let k = 0; for (let i = 1; i < N; i++) if (q[i] > q[k]) k = i; out.popped = this.s[k]; } // nothing is endless: greed goes bang
    return out;
  }
}
