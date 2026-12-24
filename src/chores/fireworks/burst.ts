import { quality } from '../../core/quality';
import { K, SALTS, unpack, type Design, type Pellet } from './data';
import type { Spark, Sparks } from './sparks';

/** From the paper shell to the sky: where a pellet lay is where its light flies. */
interface Spec { drag: number; fall: number; life: number; tail: number; w: number; mode: number; reach: number; wob: number; halo: number }
const SPEC: Spec[] = [
  { drag: 2.5, fall: 44, life: 2.1, tail: 0.34, w: 3.3, mode: 0, reach: 1, wob: 0, halo: 7 }, // star
  { drag: 1.75, fall: 96, life: 3.9, tail: 1.15, w: 3.0, mode: 1, reach: 1.04, wob: 0, halo: 6 }, // willow
  { drag: 3.1, fall: 24, life: 4.6, tail: 0.1, w: 3.4, mode: 2, reach: 1, wob: 5, halo: 8.5 }, // snow
  { drag: 2.6, fall: 40, life: 1.45, tail: 0.24, w: 3.0, mode: 0, reach: 1, wob: 0, halo: 6 }, // crackle
  { drag: 2.8, fall: 34, life: 1.02, tail: 0.3, w: 3.4, mode: 0, reach: 0.94, wob: 0, halo: 6 }, // split
  { drag: 2.0, fall: 62, life: 2.5, tail: 0.85, w: 5.2, mode: 1, reach: 1.16, wob: 0, halo: 6 }, // comet
  { drag: 2.5, fall: 40, life: 2.6, tail: 0.22, w: 3.5, mode: 0, reach: 1, wob: 0, halo: 8 }, // sleeper
  { drag: 2.5, fall: 34, life: 2.6, tail: 0.42, w: 2.7, mode: 0, reach: 1, wob: 9, halo: 6 }, // bee
];
/** radius of an opened shell for one, two or three measures of powder */
export const RAD = [118, 176, 246] as const;
export const SLEEP = 1.05;
export const mixc = (a: number, b: number, t: number): number => { let o = 0; for (const q of [16, 8, 0]) o |= Math.round(((a >> q) & 255) * (1 - t) + ((b >> q) & 255) * t) << q; return o; };
/** same formula as in the shader */
const fly = (v: number, wind: number, k: number, t: number): number => { const e = (1 - Math.exp(-k * t)) / k; return v * e + wind * (t - e); };
const Z: Spark = { x: 0, y: 0, t0: 0, life: 1, vx: 0, vy: 0, drag: 1, fall: 0, c1: 0, c2: 0, turn: 2, tail: 0.1, w: 2, mode: 0, seed: 0, wob: 0, wind: 0, lum: 1, halo: 0 };
export interface Opened { /** s until the last spark is out */ life: number; color: number; /** pops to be heard, s after the opening */ cracks: number[] }
/** Opens a shell at (x, y): writes all its sparks at once, also those that wake up later. */
export function open(S: Sparks, ps: Pellet[], x: number, y: number, R: number, o: { t0?: number; rot?: number; wind?: number; lum?: number; rich?: number; flap?: boolean } = {}): Opened {
  const L = quality.level, t0 = o.t0 ?? S.now, wind = o.wind ?? 0, lum = o.lum ?? 1, room = 1 - S.load, rich = (o.rich ?? 1) * (room < 0.3 ? 0.4 : 1), cr = Math.cos(o.rot ?? 0), sr = Math.sin(o.rot ?? 0), n = ps.length, z = Math.pow(R / 176, 0.45);
  // sparks beside the pellets themselves: they make the burst full; what is left of the budget decides how many
  const extra = L === 2 ? 0 : Math.min(3, Math.floor((([340, 170, 0][L] * rich) / n) + 0.4)), kids = L === 2 ? 3 : L === 1 ? 4 : 6; let life = 0, R1 = 0, G1 = 0, B1 = 0; const cracks: number[] = []; let kidBudget = [560, 280, 130][L] * rich;
  for (let i = 0; i < n; i++) {
    const p = ps[i], q = SPEC[p.k], px = (p.x * cr - p.y * sr) / 100, py = (p.x * sr + p.y * cr) / 100, c1 = SALTS[p.c], c2 = p.c2 >= 0 ? SALTS[p.c2] : c1, seed = (i * 0.618034 + p.x * 0.013) % 1, sl = p.k === K.sleep; R1 += (c1 >> 16) & 255; G1 += (c1 >> 8) & 255; B1 += c1 & 255;
    const j = 1 + (Math.random() - 0.5) * 0.035, V = R * q.reach * q.drag * j, vx = px * V, vy = py * V;
    Z.x = x; Z.y = y; Z.t0 = t0; Z.life = q.life * (0.92 + seed * 0.16); Z.vx = vx; Z.vy = vy; Z.drag = q.drag; Z.fall = q.fall; Z.c1 = c1; Z.c2 = c2; Z.turn = p.c2 >= 0 ? 0.4 : 2; Z.tail = q.tail; Z.w = q.w * z; Z.mode = q.mode; Z.seed = Math.abs(seed); Z.wob = q.wob; Z.wind = wind; Z.lum = lum; Z.halo = q.halo;
    if (p.k === K.willow) { Z.c2 = mixc(c2, 0xffb35a, 0.55); Z.turn = p.c2 >= 0 ? 0.4 : 0.5; }
    if (sl) { Z.x = x + fly(vx, wind, q.drag, SLEEP); Z.y = y + fly(vy, q.fall, q.drag, SLEEP); Z.t0 = t0 + SLEEP + seed * 0.08; const e = Math.exp(-q.drag * SLEEP); Z.vx = vx * e; Z.vy = vy * e; Z.life = 1.9; }
    if (o.flap) Z.life = Math.min(Z.life, 1.35);
    const end = Z.life; S.add(Z); life = Math.max(life, Z.t0 - t0 + Z.life);
    if (p.k === K.crackle || p.k === K.split) {
      const T = end * (p.k === K.split ? 0.86 : 0.8), X = x + fly(vx, wind, q.drag, T), Y = y + fly(vy, q.fall, q.drag, T), many = Math.min(kids, Math.floor(kidBudget)); kidBudget -= many; if (many > 0 && (p.k === K.split || i % 3 === 0)) cracks.push(T);
      for (let k = 0; k < many; k++) { const a = (k / many) * 6.283 + seed * 6, sp = p.k === K.split; Z.x = X; Z.y = Y; Z.drag = sp ? 3.2 : 5; const v = (sp ? 48 * z : 14 + Math.random() * 26) * Z.drag; Z.vx = Math.cos(a) * v; Z.vy = Math.sin(a) * v; Z.fall = sp ? 40 : 26; Z.t0 = t0 + T + (sp ? 0 : Math.random() * 0.5); Z.life = sp ? 1.15 : 0.16 + Math.random() * 0.2; Z.c1 = sp ? c2 : mixc(c2, 0xfff2d8, 0.7); Z.c2 = Z.c1; Z.turn = 2; Z.tail = sp ? 0.2 : 0.05; Z.w = (sp ? 2.3 : 2.7) * z; Z.mode = 0; Z.wob = 0; Z.halo = sp ? 5 : 8; Z.lum = lum * (sp ? 0.85 : 1); S.add(Z); life = Math.max(life, Z.t0 - t0 + Z.life); }
    } else if (!sl) for (let k = 0; k < extra; k++) { // the same light again: thinner, a little behind, so lines look like light and not like beads
      const f = 1 - (k + 1) * 0.045 - Math.random() * 0.05, a = (Math.random() - 0.5) * 0.09, ca = Math.cos(a), sa = Math.sin(a); Z.vx = (vx * ca - vy * sa) * f; Z.vy = (vx * sa + vy * ca) * f; Z.life = q.life * (0.55 + Math.random() * 0.4); Z.w = q.w * z * 0.55; Z.lum = lum * 0.5; Z.halo = 0; Z.seed = Math.random(); Z.c1 = c1; S.add(Z); }
  }
  // a bird beats its wings: every beat is a new coat of the same light that rides from one pose to the next, and the bird climbs on it
  if (o.flap) { const B = 0.4, D = 3.4, e = (1 - Math.exp(-D * B)) / D, pose = (b: number, u: number): number => (b === 0 ? 0 : b % 2 ? 0.62 : -0.5) * Math.pow(Math.abs(u), 1.25) * R; for (let b = 0; b < 6; b++) for (const p of ps) { const u = p.x / 100, ax = u * R * 0.94, ay = (p.y / 100) * R * 0.94 + 12, y0 = pose(b, u), y1 = pose(b + 1, u); Z.x = x + ax + wind * 0.4 + b * 9; Z.y = y + ay + y0 - b * 13; Z.t0 = t0 + 0.85 + b * B; Z.life = B * 1.55; Z.drag = D; Z.vx = 9 / e; Z.vy = (y1 - y0 - 13) / e; Z.fall = 0; Z.wind = 0; Z.c1 = Z.c2 = p.c2 >= 0 ? SALTS[p.c2] : SALTS[p.c]; Z.turn = 2; Z.tail = 0.16; Z.w = 3.2 * z; Z.mode = 0; Z.seed = Math.random(); Z.wob = 0; Z.lum = lum * 0.8; Z.halo = 7; S.add(Z); } life = Math.max(life, 0.85 + 6.5 * B); }
  return { life, color: (Math.round(R1 / n) << 16) | (Math.round(G1 / n) << 8) | Math.round(B1 / n), cracks: cracks.slice(0, 14) };
}
/** The way up: a climbing comet that sheds gold. Arrives at (x1, y1) after T seconds, slowing down. */
export function climb(S: Sparks, x0: number, y0: number, x1: number, y1: number, T: number, c = 0xffd894): void {
  const k = 1.5, e = (1 - Math.exp(-k * T)) / k, vx = (x1 - x0) / e, vy = (y1 - y0) / e; Object.assign(Z, { x: x0, y: y0, t0: S.now, life: T + 0.01, vx, vy, drag: k, fall: 0, c1: c, c2: c, turn: 2, tail: 0.42, w: 3.8, mode: 1, seed: Math.random(), wob: 0, wind: 0, lum: 0.9, halo: 9 }); S.add(Z);
  const n = [26, 16, 8][quality.level]; for (let i = 0; i < n; i++) { const t = ((i + Math.random()) / n) * T * 0.94, q = (1 - Math.exp(-k * t)) / k; Object.assign(Z, { x: x0 + vx * q, y: y0 + vy * q, t0: S.now + t, life: 0.45 + Math.random() * 0.5, vx: (Math.random() - 0.5) * 46, vy: 20 + Math.random() * 40, drag: 2, fall: 60, c1: 0xffc870, c2: 0xff7a30, turn: 0.5, tail: 0.1, w: 1.7, mode: 3, seed: Math.random(), lum: 0.7, halo: 4 }); S.add(Z); }
}
/** A pinch of sparks from a point: fuses, tapers, a shell that runs away */
export function spit(S: Sparks, x: number, y: number, n: number, v = 90, c = 0xffc870, up = 30): void { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, q = v * (0.3 + Math.random()); Object.assign(Z, { x, y, t0: S.now, life: 0.25 + Math.random() * 0.45, vx: Math.cos(a) * q, vy: Math.sin(a) * q - up, drag: 2.4, fall: 90, c1: c, c2: 0xff7a30, turn: 0.55, tail: 0.09, w: 1.8, mode: 0, seed: Math.random(), wob: 0, wind: 0, lum: 0.9, halo: 5 }); S.add(Z); } }

/** The same burst as a photograph with a long exposure: for the album, the mortars and the wishes in the sky. */
export function photo(c: CanvasRenderingContext2D, d: Design | { p: string; w: number }, x: number, y: number, R: number, o: { faint?: boolean } = {}): void {
  const ps = unpack(d.p), z = R / 100; c.save(); c.globalCompositeOperation = 'lighter'; c.lineCap = 'round'; const css = (q: number, a: number): string => `rgba(${(q >> 16) & 255},${(q >> 8) & 255},${q & 255},${a})`;
  for (const p of ps) {
    const q = SPEC[p.k], k = q.drag, T = Math.min(q.life * 0.6, 1.5), V = 0.9 * R * q.reach * k, vx = (p.x / 100) * V, vy = (p.y / 100) * V, f = (q.fall * R) / 176, c1 = SALTS[p.c], c2 = p.c2 >= 0 ? SALTS[p.c2] : c1, n = o.faint ? 4 : 7; let X = x + fly(vx, 0, k, T - Math.min(T * 0.9, q.tail * 1.5)), Y = y + fly(vy, f, k, T - Math.min(T * 0.9, q.tail * 1.5));
    for (let i = 1; i <= n; i++) { const t = T - Math.min(T * 0.9, q.tail * 1.5) * (1 - i / n), nx = x + fly(vx, 0, k, t), ny = y + fly(vy, f, k, t); c.strokeStyle = css(i > n * 0.6 ? c2 : c1, (i / n) * (o.faint ? 0.5 : 0.85)); c.lineWidth = Math.max(0.7, z * (0.6 + (1.5 * i) / n) * (p.k === K.comet ? 1.6 : 1)); c.beginPath(); c.moveTo(X, Y); c.lineTo(nx, ny); c.stroke(); X = nx; Y = ny; }
    if (p.k === K.split || p.k === K.crackle) for (let a = 0; a < 5; a++) { const A = a * 1.257 + p.x, r = z * (p.k === K.split ? 11 : 5); c.strokeStyle = css(c2, 0.6); c.lineWidth = Math.max(0.6, z * 0.9); c.beginPath(); c.moveTo(X + Math.cos(A) * r * 0.5, Y + Math.sin(A) * r * 0.5); c.lineTo(X + Math.cos(A) * r, Y + Math.sin(A) * r); c.stroke(); }
    const r = Math.max(2.5, z * (p.k === K.snow ? 7 : 5.5)), g = c.createRadialGradient(X, Y, 0, X, Y, r); g.addColorStop(0, `rgba(255,250,240,${o.faint ? 0.5 : 0.95})`); g.addColorStop(0.25, css(c2, 0.6)); g.addColorStop(1, css(c2, 0)); c.fillStyle = g; c.fillRect(X - r, Y - r, r * 2, r * 2);
  }
  c.restore();
}
