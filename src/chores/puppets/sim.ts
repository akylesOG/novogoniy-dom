/**
 * THE GLOVE PUPPET — pure physics, no Phaser. A hand (hx, hy) hidden under the robe follows a target; everything above it is loose:
 * the neck hangs on a spring over the wrist, the head nods on the neck, two arms flap on their own springs, a cap tail is a little rope.
 * The player and all the other actors use the same body, so every NPC moves in the same language the player speaks.
 * Units: puppet units × z (screen scale). Hand home = just under the playboard; smaller y = higher.
 */
export interface Build { len: number; k: number; c: number; headK: number; headC: number; armK: number; armC: number; armA: number; tail?: { x: number; y: number; n: number; seg: number; g: number } }
export interface Arm { a: number; v: number; b: number; bv: number }
export interface Pose { dx: number; dy: number; lean: number; arms: number; arms2?: number; head: number; turn?: number; limp?: number; grow?: number }
export const REST: Pose = { dx: 0, dy: 0, lean: 0, arms: 0, head: 0 };

const spring = (x: number, v: number, to: number, k: number, c: number, dt: number): [number, number] => { v += ((to - x) * k - v * c) * dt; return [x + v * dt, v]; };
export const cl = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

export class Body {
  hx = 0; hy = 0; vx = 0; vy = 0; ax = 0; ay = 0; nx = 0; ny = 0; nvx = 0; nvy = 0; ha = 0; hav = 0; L: Arm; R: Arm; tail: { x: number; y: number; px: number; py: number }[] = [];
  /** which way it looks (−1…1, passes through 0 when it turns) and the side wanted */
  face = 1; dir = 1; limp = 0; swing = 0; sq = 0; private sqv = 0; private fv = 0;
  constructor(public b: Build, public z: number, x: number, y: number) {
    this.L = { a: b.armA, v: 0, b: b.armA, bv: 0 }; this.R = { ...this.L }; this.warp(x, y);
  }
  warp(x: number, y: number): void { this.hx = x; this.hy = y; this.vx = this.vy = this.nvx = this.nvy = 0; this.nx = x; this.ny = y - this.b.len * this.z; const t = this.b.tail; if (t) this.tail = Array.from({ length: t.n }, (_, i) => ({ x, y: this.ny - 100 + i * t.seg, px: x, py: this.ny - 100 + i * t.seg })); }
  /** the head's local point (puppet units, y up is negative) in the world */
  headAt(x: number, y: number): [number, number] { const c = Math.cos(this.ha), s = Math.sin(this.ha), X = x * this.z * (this.face < 0 ? -1 : 1), Y = y * this.z; return [this.nx + X * c - Y * s, this.ny + X * s + Y * c]; }
  shoulder(side: number): [number, number] { const k = 0.9, a = this.lean; return [this.hx + (this.nx - this.hx) * k + Math.cos(a) * side * 25 * this.z, this.hy + (this.ny - this.hy) * k + Math.sin(a) * side * 25 * this.z]; }
  get lean(): number { return Math.atan2(this.nx - this.hx, this.hy - this.ny); }
  /** hand of the side the puppet looks to */
  hand(side: number = this.face < 0 ? -1 : 1): [number, number] { const A = side < 0 ? this.L : this.R, [x, y] = this.shoulder(side), l = 78 * this.z, m = (A.a + A.b) / 2; return [x + side * Math.sin(m) * l, y + Math.cos(m) * l]; }
  hit(ix: number, iy: number): void { this.nvx += ix; this.nvy += iy; this.hav += ix * 0.018; this.L.v += 9; this.R.v += 9; }
  whack(): void { this.swing = 0.0001; }
  /** follow = how tightly the hand sits under the finger (1/s) */
  step(dt: number, tx: number, ty: number, follow: number, p: Pose, floor: number): void {
    const n = Math.max(1, Math.ceil(dt / 0.009)), h = dt / n, b = this.b, z = this.z; if (this.swing > 0) { this.swing += dt; if (this.swing > 0.42) this.swing = 0; }
    this.limp += ((p.limp ?? 0) - this.limp) * (1 - Math.exp(-14 * dt));
    for (let i = 0; i < n; i++) {
      const ox = this.vx, oy = this.vy, f = 1 - Math.exp(-follow * h), X = tx + p.dx * z, Y = ty + p.dy * z; const mx = (X - this.hx) * f, my = (Y - this.hy) * f; this.hx += mx; this.hy += my; const s = 1 - Math.exp(-60 * h); this.vx += (mx / h - this.vx) * s; this.vy += (my / h - this.vy) * s; this.ax = (this.vx - ox) / h; this.ay = (this.vy - oy) / h;
      // neck over the wrist: a soft inverted pendulum; limp = the glove without a finger in it
      const len = b.len * z, lim = this.limp, k = b.k * (1 - lim * 0.55), an = p.lean * (1 - lim), rx = this.hx + Math.sin(an) * len + lim * this.dir * 70 * z, ry = this.hy - Math.cos(an) * len * (1 - lim * 0.35);
      this.nvx += ((rx - this.nx) * k - (this.nvx - this.vx * 0.72) * b.c) * h; this.nvy += ((ry - this.ny) * k * 1.7 - (this.nvy - this.vy * 0.8) * b.c * 1.5) * h; this.nx += this.nvx * h; this.ny += this.nvy * h;
      const dx = this.nx - this.hx, dy = this.ny - this.hy, d = Math.hypot(dx, dy) || 1, q = cl(d, len * 0.55, len * 1.22) / d; if (q !== 1) { this.nx = this.hx + dx * q; this.ny = this.hy + dy * q; }
      // a fainted head stays on the playboard, chin on the plank
      if (lim > 0.35 && this.ny > floor - 16 * z) { this.ny = floor - 16 * z; this.nvy = Math.min(0, -this.nvy * 0.35); }
      const nax = cl(this.nvx - this.vx * 0.3, -1600, 1600); [this.ha, this.hav] = spring(this.ha, this.hav, this.lean * 0.7 + p.head * this.dir + lim * this.dir * 1.25 - nax * 0.00034, b.headK * (1 - lim * 0.4), b.headC, h); this.hav -= cl(this.ax, -9000, 9000) * 0.0009 * h * 60 * 0.12; this.ha = cl(this.ha, -1.7, 1.7);
      // arms: up when falling, back when rushing, wide when spinning
      const fall = cl(this.vy * 0.0013, -0.55, 1.35), base = b.armA + p.arms + fall; for (const side of [-1, 1]) {
        const A = side < 0 ? this.L : this.R, front = side === (this.face < 0 ? -1 : 1), back = cl(-this.vx * side * 0.0009, -0.7, 0.8); let to = base + back + (front ? (p.arms2 ?? 0) : 0) - lim * 0.9, K = b.armK, C = b.armC; if (front && this.swing > 0) { const w = this.swing; to = w < 0.1 ? 2.9 : w < 0.24 ? 0.95 : 1.5; K *= 5; C *= 2.1; }
        [A.a, A.v] = spring(A.a, A.v, to, K, C, h); A.a = cl(A.a, -0.5, 3.5); [A.b, A.bv] = spring(A.b, A.bv, A.a, b.armK * 1.6, b.armC * 0.7, h); A.b = cl(A.b, A.a - 1.3, A.a + 1.3);
      }
      [this.sq, this.sqv] = spring(this.sq, this.sqv, cl(-this.ay * 0.000012, -0.13, 0.13) + (p.grow ?? 0), 260, 15, h);
      [this.face, this.fv] = spring(this.face, this.fv, p.turn ?? this.dir, 210, 24, h); this.face = cl(this.face, -1.05, 1.05);
      const t = b.tail; if (t) { const [ax, ay] = this.headAt(t.x, t.y); let q0 = this.tail[0]; q0.x = ax; q0.y = ay; for (let j = 1; j < this.tail.length; j++) { const w = this.tail[j], vx = (w.x - w.px) * 0.985, vy = (w.y - w.py) * 0.985; w.px = w.x; w.py = w.y; w.x += vx; w.y += vy + t.g * z * h * h; } for (let it = 0; it < 3; it++) for (let j = 1; j < this.tail.length; j++) { q0 = this.tail[j - 1]; const w = this.tail[j], ex = w.x - q0.x, ey = w.y - q0.y, l = Math.hypot(ex, ey) || 1, e = (l - t.seg * z) / l; if (j === 1) { w.x -= ex * e; w.y -= ey * e; } else { w.x -= ex * e * 0.5; w.y -= ey * e * 0.5; q0.x += ex * e * 0.5; q0.y += ey * e * 0.5; } } }
    }
  }
  get speed(): number { return Math.hypot(this.vx, this.vy); }
  get ok(): boolean { return [this.nx, this.ny, this.ha, this.L.a, this.R.b, this.face].every(Number.isFinite); }
}

// ───────────────────────────── how each puppet is sewn ─────────────────────────────
const B = (o: Partial<Build>): Build => ({ len: 150, k: 210, c: 8.5, headK: 150, headC: 7, armK: 120, armC: 6.5, armA: 1.05, ...o });
export type Who = 'P' | 'M' | 'D' | 'G' | 'C' | 'X' | 'B' | 'S' | 'H';
export const BUILD: Record<Who, Build> = {
  P: B({ tail: { x: 20, y: -122, n: 5, seg: 15, g: 1500 } }), // the hero: light, springy, bell on a long cap
  M: B({ len: 146, k: 130, c: 7, headK: 105, headC: 6, armK: 80, armA: 0.85 }), // heavy: wobbles like jelly
  D: B({ len: 178, k: 250, c: 7, headK: 210, headC: 6, armK: 150, armA: 0.9 }), // long and brittle
  G: B({ len: 136, k: 230, c: 7.5, headK: 130, headC: 4.6, armK: 150, armA: 0.9 }), // the head never stops
  C: B({ len: 162, k: 330, c: 15, headK: 260, headC: 14, armK: 190, armC: 10, armA: 0.5 }), // stiff as a post
  X: B({ len: 122, k: 260, c: 6, headK: 190, headC: 5.4, armK: 180, armC: 5, armA: 1.2, tail: { x: -18, y: -10, n: 5, seg: 14, g: 1300 } }), // small, jittery, scarf
  B: B({ len: 152, k: 200, c: 10, headK: 170, headC: 9, armA: 0.8, tail: { x: -34, y: -26, n: 6, seg: 17, g: 2100 } }), // a braid like a rope
  S: B({ len: 128, k: 150, c: 9, headK: 90, headC: 5, armK: 140, armA: 1.35 }), // the head sits loosely
  H: B({ len: 128, k: 300, c: 12, headK: 200, headC: 10 }), // the puppeteer's own hand
};

// ───────────────────────────── acting: what an NPC's hand does ─────────────────────────────
export type Mood = 'smile' | 'laugh' | 'o' | 'flat' | 'sad' | 'grit' | 'chew' | 'dizzy' | 'shy' | 'sleep' | 'proud';
export interface Act { d: number; f: (t: number, k: number) => Partial<Pose>; mood?: Mood; voice?: string }
const S = Math.sin, PI = Math.PI, bump = (k: number): number => S(PI * cl(k, 0, 1)), hold = (k: number, a = 0.2): number => cl(Math.min(k / a, (1 - k) / a), 0, 1);
export const ACTS: Record<string, Act> = {
  talk: { d: 0.9, f: (t) => ({ dy: -7 * Math.abs(S(t * 11)), head: 0.12 * S(t * 13), arms: 0.2 * S(t * 7), arms2: 0.5 }) },
  nod: { d: 0.95, mood: 'smile', voice: 'yes', f: (t, k) => ({ dy: 20 * S(t * 15) * hold(k), head: 0.38 * S(t * 15) * hold(k) }) },
  shake: { d: 1.0, mood: 'grit', voice: 'no', f: (t, k) => ({ dx: 22 * S(t * 25) * hold(k), head: 0.25 * S(t * 25 + 1), arms: 0.6 }) },
  bow: { d: 1.25, mood: 'smile', voice: 'yes', f: (_t, k) => ({ lean: 1.15 * hold(k, 0.3), dy: 26 * hold(k, 0.3), head: 0.5 * hold(k, 0.3), arms: 0.5 * hold(k) }) },
  laugh: { d: 1.35, mood: 'laugh', voice: 'laugh', f: (t, k) => ({ dy: -16 * Math.abs(S(t * 13)) * hold(k), lean: -0.22 * hold(k), head: -0.42 * hold(k) + 0.1 * S(t * 26), arms: 0.5 }) },
  jump: { d: 0.62, mood: 'o', voice: 'hey', f: (_t, k) => ({ dy: -120 * bump(k), arms: 1.3 }) },
  spin: { d: 1.2, mood: 'dizzy', voice: 'scream', f: (t, k) => ({ dx: 26 * S(t * 16) * hold(k), dy: -22 * bump(k), turn: S(t * 16), arms: 1.1 * hold(k), lean: 0.2 * S(t * 16 + 1) }) },
  faint: { d: 1.9, mood: 'dizzy', voice: 'sad', f: (_t, k) => { const q = k < 0.12 ? -k * 2 : k < 0.86 ? 1 : (1 - k) / 0.14; return { dy: q < 0 ? 60 * q : 112 * q, limp: Math.max(0, q), arms: q < 0 ? 1.6 : 0, lean: q < 0 ? -0.5 : 0 }; } },
  sleep: { d: 2.8, mood: 'sleep', voice: 'snore', f: (t, k) => ({ dy: 104 * hold(k, 0.12) + 4 * S(t * 3), limp: hold(k, 0.12) }) },
  tremble: { d: 1.0, mood: 'o', voice: 'scared', f: (t, k) => ({ dx: 6 * S(t * 62) * hold(k), dy: 10 * hold(k), arms: 0.35, head: 0.08 * S(t * 50) }) },
  swell: { d: 1.2, mood: 'proud', voice: 'hey', f: (_t, k) => ({ dy: -34 * hold(k, 0.35), lean: -0.2 * hold(k, 0.35), head: -0.3 * hold(k, 0.35), arms: 0.35, grow: 0.12 * hold(k, 0.35) }) },
  strut: { d: 1.5, mood: 'proud', voice: 'hum', f: (t, k) => ({ dx: 34 * S(t * 4.2) * hold(k), dy: -13 * Math.abs(S(t * 8.4)), lean: -0.16, head: -0.2, arms: 0.2 * S(t * 8) }) },
  dance: { d: 2.0, mood: 'laugh', voice: 'sing', f: (t, k) => ({ dx: 48 * S(t * 6.3) * hold(k), dy: -30 * Math.abs(S(t * 6.3)) * hold(k), lean: 0.3 * S(t * 6.3), arms: 0.8 + 0.8 * S(t * 12.6), turn: Math.sign(S(t * 3.15)) || 1 }) },
  look: { d: 1.0, mood: 'flat', f: (_t, k) => ({ turn: 0.35, head: 0.1 * hold(k), dy: 6 }) },
  search: { d: 1.5, mood: 'o', voice: 'hm', f: (t, k) => ({ dx: 46 * S(t * 4.2) * hold(k), lean: 0.55 * hold(k), dy: 30 * hold(k), turn: Math.sign(S(t * 4.2)) || 1, head: 0.35 }) },
  cry: { d: 1.5, mood: 'sad', voice: 'sad', f: (t, k) => ({ dy: 26 * hold(k) + 8 * S(t * 17), lean: 0.3 * hold(k), head: 0.45 * hold(k), arms: 1.1 * hold(k) }) },
  sneeze: { d: 1.2, mood: 'grit', voice: 'sneeze', f: (_t, k) => ({ lean: k < 0.5 ? -0.5 * bump(k) : 0.95 * bump((k - 0.45) * 2), dy: k < 0.5 ? -24 * bump(k) : 44 * bump((k - 0.45) * 2), head: k < 0.5 ? -0.6 : 0.5 }) },
  whack: { d: 0.5, mood: 'grit', voice: 'hey', f: (_t, k) => ({ dx: 0, lean: 0.5 * bump(k), arms2: k < 0.35 ? 1.9 : 0.2 }) },
  hug: { d: 1.5, mood: 'smile', voice: 'aww', f: (t, k) => ({ lean: 0.55 * hold(k, 0.3), arms: 0.45, dy: -6 * S(t * 6), head: 0.3 * hold(k) }) },
  sneak: { d: 1.2, mood: 'shy', voice: 'hm', f: (t, k) => ({ dy: 34 * hold(k) + 9 * S(t * 9), lean: 0.4 * hold(k), arms2: 0.7, arms: 0.4 }) },
  chew: { d: 1.4, mood: 'chew', voice: 'chew', f: (t, k) => ({ dy: 5 * S(t * 18) * hold(k), head: 0.1 * S(t * 9) }) },
  gulp: { d: 0.9, mood: 'o', voice: 'gulp', f: (_t, k) => ({ head: -0.75 * hold(k, 0.3), dy: -18 * bump(k), grow: 0.16 * bump(k * 1.3 - 0.3) }) },
  burp: { d: 0.9, mood: 'o', voice: 'burp', f: (_t, k) => ({ head: 0.4 * bump(k), grow: 0.14 * bump(k), dy: -26 * bump(k) }) },
  listen: { d: 1.3, mood: 'flat', voice: 'hm', f: (_t, k) => ({ lean: 0.75 * hold(k, 0.3), arms2: 0.5 * hold(k), head: 0.3 }) },
  still: { d: 1.2, mood: 'flat', f: () => ({ turn: 0.35 }) },
  fan: { d: 1.3, mood: 'o', voice: 'scared', f: (t, k) => ({ lean: 0.4 * hold(k), arms: 0.9 + 0.7 * S(t * 30), arms2: 0.3 * S(t * 30) }) },
  eat: { d: 1.0, mood: 'chew', voice: 'chew', f: (t, k) => ({ lean: 0.65 * bump(k), head: 0.6 * bump(k) + 0.14 * S(t * 24), dy: 16 * bump(k) }) },
  recoil: { d: 0.75, mood: 'dizzy', voice: 'ouch', f: (_t, k) => ({ lean: -0.85 * bump(k), head: -0.5 * bump(k), arms: 1.2 * bump(k), dy: 16 * bump(k) }) },
};
