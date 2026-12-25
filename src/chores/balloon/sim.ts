import { COLD, FIRS, FLOOR, LAYERS, PADS, ring, ROCKS, WARM, wrap, WW, type Pad } from './data';

/** The flight itself, pure numbers: warm air, five winds, stone, a parcel on a rope. (x, y) = the bottom of the basket; x is never wrapped. */
export const S = 0.72, ENV = { y: -258 * S, r: 80 } as const, HANG = 104, STEP = 1 / 60;
export interface Gear { burner: number; tank: number; warm: number; rope: number }
export type Ev = { e: 'bump' | 'land' | 'off' | 'snag' | 'free' | 'empty' | 'layer' | 'fir' | 'spare'; v: number; pad?: Pad };
const ss = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const near = ROCKS.map((r) => { let a = 1e9, b = -1e9, t = 1e9; for (let i = 0; i < r.p.length; i += 2) { a = Math.min(a, r.p[i]); b = Math.max(b, r.p[i]); t = Math.min(t, r.p[i + 1]); } return { a, b, t, p: r.p.map((v, i) => (i % 2 && v === 3700 ? 4600 : v)) }; });
/** push a circle out of the stone: [dx, dy] or null */
export function push(x: number, y: number, r: number): [number, number] | null {
  x = wrap(x);
  for (const q of near) {
    if (y > 3660 && q !== near[0]) continue; if (x < q.a - r || x > q.b + r || y < q.t - r) continue; const p = q.p; let best = 1e9, bx = 0, by = 0, inside = false;
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
      const ax = p[j], ay = p[j + 1], cx = p[i], cy = p[i + 1]; if (ay > y !== cy > y && x < ((cx - ax) * (y - ay)) / (cy - ay) + ax) inside = !inside;
      const dx = cx - ax, dy = cy - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))), X = ax + dx * t, Y = ay + dy * t, d = Math.hypot(x - X, y - Y); if (d < best) { best = d; bx = X; by = Y; }
    }
    if (inside || best < r) { const k = inside ? -(r + best) / (best || 1) : (r - best) / (best || 1); return [(x - bx) * k, (y - by) * k]; }
  }
  return null;
}
export class Flight {
  x: number; y: number; vx = 0; vy = 0; /** warmth 0…1, 0.5 hangs still */ T = 0.4; gas: number; fire = 0; vent = 0; t = 0; /** swing of the basket and of the parcel, radians */ a = 0; va = 0; g = 0; vg = 0;
  pad: Pad | null; snag = 0; layer = 0; dist = 0; high = 0; ev: Ev[] = []; wind: number[]; turn = 0; ax = 0; squash = 0; /** bumped by the front: 0…1 */ gust = 0; private said = false; private hop = 0; private calmFir = 0; /** wedged between stones with an empty bottle? */ private stuckT = 0; private sx = 0; private sy = 0;
  readonly cap: number; readonly rope: number; readonly x0: number; heavy = 0;
  constructor(wind: number[], readonly gear: Gear, start: Pad = PADS[0], x?: number) { this.wind = [...wind]; this.cap = 34 + gear.tank * 10; this.gas = this.cap; this.rope = HANG + gear.rope * 34; this.x = this.x0 = x ?? 690; this.y = start.y; this.pad = start; this.layer = 0; }
  /** the wind at a height, blended where two winds rub */
  windAt(y: number): number { let w = this.wind[0]; for (let i = 1; i < 5; i++) w += (this.wind[i] - w) * ss(LAYERS[i] + 85, LAYERS[i] - 85, y); return w; }
  /** ledges hold the air: over them everything is slower */
  lee(x: number, y: number): number { const X = wrap(x); let k = 1; for (const p of PADS) if (y < p.y + 40 && y > p.y - 260 && X > p.x0 - 160 && X < p.x1 + 160) k = Math.min(k, 0.36 + 0.64 * ss(120, 260, p.y - y) + 0.64 * ss(20, 160, Math.max(p.x0 - X, X - p.x1))); return Math.min(1, k); }
  air(x: number, y: number): number { const X = wrap(x), gorge = X > 2890 && X < 3230 && y > 1900 && y < 3300 ? 1.45 : 1; return this.windAt(y) * this.lee(x, y) * gorge * (1 + this.gust * 0.7); }
  /** warm column + , cold fall − (px/s) */
  column(x: number, y: number): number { const X = wrap(x); let v = 0; for (const [c, k] of [[WARM, 120], [COLD, -78]] as const) { const d = Math.abs(X - c.x) / c.r; if (d < 1 && y > c.y0 && y < c.y1) v += k * (1 - d * d) * ss(c.y0, c.y0 + 240, y) * ss(c.y1, c.y1 - 160, y); } return v; }
  /** the parcel lies on a ledge and drags on it like an anchor rope: the wind pushes much less */
  drag(): boolean { return this.gift()[1] < this.y + 4 + Math.cos(this.g) * this.rope; }
  gift(): [number, number] { const bx = this.x + Math.sin(this.a) * 26, L = this.rope; let gy = this.y + 6 + Math.cos(this.g) * L; const X = wrap(this.x); for (const p of PADS) if (X > p.x0 - 20 && X < p.x1 + 20 && this.y <= p.y + 8 && gy > p.y - 6) gy = p.y - 6; if (gy > FLOOR) gy = FLOOR; return [bx + Math.sin(this.g) * L, gy]; }
  tick(hold: boolean, cord: boolean): void {
    const d = STEP, G = this.gear; this.t += d; this.gust *= 0.995; const full = this.gas > 0;
    this.fire += ((hold ? (full ? 1 : 0.34) : 0) - this.fire) * d * (hold ? 9 : 6); this.vent += ((cord ? 1 : 0) - this.vent) * d * 8;
    if (hold && full) { this.gas = Math.max(0, this.gas - d); if (!this.gas) this.ev.push({ e: 'empty', v: 0 }); }
    const heat = 0.22 + G.burner * 0.045, cool = 0.078 - G.warm * 0.014;
    if (hold) { if (full) this.T += heat * d * (1.25 - this.T * 0.75); else if (this.T < 0.36) this.T += 0.1 * d; }
    this.T -= cool * d * (this.T - 0.16) + (hold ? 0 : 0.45 * d * Math.max(0, this.T - 0.55)) + this.vent * d * 0.27; this.T = Math.max(0.14, Math.min(1, this.T));
    const ox = this.vx, lift = (this.T - 0.5 - this.heavy * 0.03) * 335 * (this.T > 0.5 ? 1 + G.burner * 0.08 : 1);
    if (this.pad) { // tied to a ledge: warm enough = off we go
      this.gas = Math.min(this.cap, this.gas + d * this.cap * 0.34); this.vx = 0; this.vy = 0; if (!hold) this.T += (0.4 - this.T) * d * 0.7;
      if (this.T > 0.56 && hold) { this.ev.push({ e: 'off', v: 0, pad: this.pad }); this.pad = null; this.vy = -14; this.hop = 1.2; this.said = false; }
    } else if (this.snag > 0) {
      this.vx *= 0.9; this.vy *= 0.9; if (this.T > 0.7) { this.snag = 0; this.calmFir = 6; this.vy = -110; this.ev.push({ e: 'free', v: 1 }); } else if (!full && (this.snag += d) > 3) { this.snag = 0; this.calmFir = 6; this.vy = 30; this.ev.push({ e: 'free', v: 0 }); } // no gas to burn free: after a while she slides down the branches
    } else {
      const w = this.air(this.x, this.y - 120), c = this.column(this.x, this.y - 120); this.hop -= d; this.calmFir -= d;
      this.vx += (w * (this.drag() ? 0.45 : 1) - this.vx) * d * 0.62; this.vy += (-lift * 1.0 - c - this.vy) * d * 0.95 - this.fire * (full ? 16 : 5) * d;
      this.x += this.vx * d; this.y += this.vy * d; this.dist += Math.abs(this.vx) * d;
      if (this.y < 300) { this.vy += (300 - this.y) * d * 1.2; }
      const X = wrap(this.x);
      if (this.hop <= 0 && this.vy > -4) for (const p of PADS) if (X > p.x0 + 6 && X < p.x1 - 6 && this.y >= p.y - 5 && this.y < p.y + 40) { this.touch(p, p.y); break; }
      if (!this.pad && this.y >= FLOOR && this.vy > -4) this.touch({ id: 'valley', x0: 0, x1: WW, y: FLOOR, fx: X + 90, hx: 0 }, FLOOR);
      if (!this.pad) {
        for (const [ox2, oy, r] of [[0, ENV.y, ENV.r], [0, ENV.y + 72, 52], [0, -22, 15]] as const) { const q = push(this.x + ox2, this.y + oy, r); if (q) { this.x += q[0]; this.y += q[1]; const L = Math.hypot(q[0], q[1]) || 1, nx = q[0] / L, ny = q[1] / L, vn = this.vx * nx + this.vy * ny; if (vn < 0) { this.vx -= vn * nx * 1.3; this.vy -= vn * ny * 1.3; this.va += nx * Math.min(1.2, -vn * 0.009); if (-vn > 26) { this.ev.push({ e: 'bump', v: -vn }); this.squash = Math.min(1, -vn / 110); } } } }
        if (this.calmFir <= 0) for (const f of FIRS) if (Math.abs(ring(X, f.x)) < 46 && this.y > f.y - 200 * f.s && this.y < f.y - 40) { this.snag = 1; this.vx *= 0.2; this.vy = 0; this.T = Math.min(this.T, 0.5); this.va += 1.4; this.ev.push({ e: 'fir', v: 1 }); break; }
      }
    }
    if (!this.pad && !this.snag && !full) { this.stuckT += d; if (this.stuckT > 2.5) { if (Math.hypot(this.x - this.sx, this.y - this.sy) < 14) { this.gas = Math.min(this.cap, 4); this.ev.push({ e: 'spare', v: 0 }); } this.stuckT = 0; this.sx = this.x; this.sy = this.y; } } else this.stuckT = 0; // a last sip so nobody is stuck for good
    this.squash *= 0.965; this.high = Math.max(this.high, FLOOR - this.y); const l = this.y > LAYERS[1] ? 0 : this.y > LAYERS[2] ? 1 : this.y > LAYERS[3] ? 2 : this.y > LAYERS[4] ? 3 : 4; if (l !== this.layer && !this.pad) { this.ev.push({ e: 'layer', v: l }); this.layer = l; }
    // the basket lags behind the silk, the parcel behind the basket
    const acc = (this.vx - ox) / d; this.ax += (acc - this.ax) * d * 6; const push2 = Math.sin(this.t * 0.9) * 0.04 + Math.sin(this.t * 2.3) * 0.015;
    this.va += (-9 * this.a - 0.75 * this.va - this.ax * 0.011 + push2 * (this.pad ? 0.3 : 1)) * d; this.a += this.va * d; this.vg += (-(620 / this.rope) * Math.sin(this.g) - 0.55 * this.vg - this.ax * 0.012 + this.va * 0.35) * d; this.g += this.vg * d;
    this.a = Math.max(-0.7, Math.min(0.7, this.a)); this.g = Math.max(-1.1, Math.min(1.1, this.g));
  }
  private touch(p: Pad, y: number): void {
    const v = this.vy, side = Math.abs(this.vx); this.y = y;
    if (v > 82) { this.vy = -v * 0.36; this.T = Math.max(this.T, 0.47); this.va += this.vx * 0.012 + 0.5; this.squash = Math.min(1, v / 130); this.ev.push({ e: 'bump', v }); this.said = true; return; }
    this.pad = p; this.vx = this.vy = 0; this.va += Math.max(-1, Math.min(1, side * 0.01)); this.T = Math.min(this.T, 0.46); this.ev.push({ e: 'land', v: this.said ? 100 : v, pad: p }); this.said = false;
  }
  clone(): Flight { const f = Object.assign(Object.create(Flight.prototype) as Flight, this); f.ev = []; return f; }
  /** a front passes: every wind turns round */
  front(): void { this.wind = this.wind.map((w) => -w); this.gust = 1; this.va += 0.8 * Math.sign(this.wind[Math.max(1, this.layer)]); }
}
