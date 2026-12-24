import type { FairOrnament } from '../../fair/living';
import { GU, GV, PU, PV, type Body, type Lathe } from './lathe';
import { clamp } from './sim';

/** ORNAMENT — a finished piece as it is saved (≈ 1–3 KB), how strokes are painted on the unrolled wall, and what can be said about it. */
export const LACQ = [0xc41c38, 0x1f4fd0, 0xf0a01c, 0x0f8c50, 0x7c2cc0, 0x14aab4, 0xf2689c, 0x9ab6ff] as const;
export const ENAMEL = [0xfff6e4, 0xf4b52e, 0xd8242c, 0x2c60d8, 0x2f9c58, 0x2c1c48, 0xf47ea8, 0x2cc0c4] as const;
export const GLIT = [0xffd060, 0xe8f0ff, 0xff6a7a, 0x8ab4ff] as const;
export type Fam = 'red' | 'blue' | 'gold' | 'green' | 'violet' | 'teal' | 'pink' | 'moon' | 'white' | 'dark';
const LF: Fam[] = ['red', 'blue', 'gold', 'green', 'violet', 'teal', 'pink', 'moon'], EF: Fam[] = ['white', 'gold', 'red', 'blue', 'green', 'dark', 'pink', 'teal'];
/** brush: thin, broad, dots, comb, rag, varnish, glitter */
export type Brush = 'thin' | 'broad' | 'dots' | 'comb' | 'rag' | 'varn' | 'glit';
const BR: Brush[] = ['thin', 'broad', 'dots', 'comb', 'rag'];
/** b brush, c colour, k repeats around, p = u, v, u, v … (1/PU, 1/PV; u is not wrapped, so a ring is u running over PU) */
export interface Op { b: number; c: number; k: number; p: number[] }
export interface Orn { id: number; /** name: adjective, noun */ n: [number, string]; L: number; r: number[]; o: number[]; rb: number[]; sil: string; ti: string; gl?: string; gc?: number; sh?: number; ops: Op[]; who?: string; st: number; f?: FairOrnament }

const css = (c: number): string => `rgb(${c >> 16},${(c >> 8) & 255},${c & 255})`;
export const RHO = { thin: 4, broad: 11, dots: 6.5, comb: 2.8, rag: 24, varn: 17 } as const;
/** paints points i ≥ from of a stroke; carries the leftover distance between dots in `st` */
export function paintOp(c: CanvasRenderingContext2D, b: { L: number; radius(t: number): number }, op: Op, from: number, st: { d: number }): void {
  const kind = BR[op.b], rho = RHO[kind as 'thin'], p = op.p, comb = kind === 'comb' ? [-10, 0, 10] : [0]; c.fillStyle = css(ENAMEL[op.c] ?? ENAMEL[0]); c.globalCompositeOperation = kind === 'rag' ? 'destination-out' : 'source-over'; c.beginPath();
  const dab = (u: number, v: number): void => { for (const g of comb) { const t = clamp((v + (g / b.L) * PV) / PV, 0.012, 0.99), R = Math.max(5, b.radius(t)), sl = (b.radius(t + 0.01) - b.radius(t - 0.01)) / (0.02 * b.L), rx = Math.min(PU / 2, (rho / (6.283 * R)) * PU), ry = Math.max(0.9, (rho / b.L) * PV / Math.sqrt(1 + Math.min(12, sl * sl))); for (let k = 0; k < op.k; k++) { const x = (((u + (k * PU) / op.k) % PU) + PU) % PU; for (const q of x < rx ? [x, x + PU] : x > PU - rx ? [x, x - PU] : [x]) { c.moveTo(q + rx, t * PV); c.ellipse(q, t * PV, rx, ry, 0, 0, 7); } } } };
  if (!from) dab(p[0], p[1]);
  for (let i = Math.max(1, from); i < p.length / 2; i++) { const u0 = p[i * 2 - 2], v0 = p[i * 2 - 1], du = p[i * 2] - u0, dv = p[i * 2 + 1] - v0, R = b.radius(v0 / PV), len = Math.hypot((du / PU) * 6.283 * R, (dv / PV) * b.L), step = kind === 'dots' ? 27 : rho * 0.45; let d = step - st.d; for (; d <= len; d += step) dab(u0 + (du * d) / len, v0 + (dv * d) / len); st.d = len - (d - step); }
  c.fill(); c.globalCompositeOperation = 'source-over';
}
/** drops points that change nothing */
export function thinOut(p: number[]): number[] {
  const n = p.length / 2; if (n < 3) return p.map(Math.round); const keep = new Uint8Array(n); keep[0] = keep[n - 1] = 1; const go = (a: number, b: number): void => { let m = 0, k = -1; const ax = p[a * 2], ay = p[a * 2 + 1], dx = p[b * 2] - ax, dy = p[b * 2 + 1] - ay, l = Math.hypot(dx, dy) || 1; for (let i = a + 1; i < b; i++) { const e = Math.abs((p[i * 2] - ax) * dy - (p[i * 2 + 1] - ay) * dx) / l; if (e > m) { m = e; k = i; } } if (m > 0.9 && k > 0) { keep[k] = 1; go(a, k); go(k, b); } }; go(0, n - 1);
  const o: number[] = []; for (let i = 0; i < n; i++) if (keep[i]) o.push(Math.round(p[i * 2]), Math.round(p[i * 2 + 1])); return o;
}

// ───────────── packing ─────────────
const HEX = '0123456789abcdef', at = (s: string, i: number): number => Math.max(0, HEX.indexOf(s[i] ?? '0')) / 15;
const packGrid = (src: ArrayLike<number>, w: number, h: number, ch: number, k = 0): string => { let o = ''; for (let v = 0; v < h; v++) for (let u = 0; u < w; u++) for (let c = 0; c < ch; c++) o += HEX[Math.round(clamp(src[(Math.floor(((v + 0.5) / h) * GV) * GU + Math.floor(((u + 0.5) / w) * GU)) * ch + c + k]) * 15)]; return o; };
const unpack = (s: string, w: number, h: number, ch: number, dst: Float32Array): void => { for (let v = 0; v < GV; v++) for (let u = 0; u < GU; u++) { const x = ((u + 0.5) / GU) * w - 0.5, y = clamp(((v + 0.5) / GV) * h - 0.5, 0, h - 1), x0 = Math.floor(x), y0 = Math.min(h - 2, Math.floor(y)), fx = x - x0, fy = y - y0, a = (x0 + w) % w, b = (x0 + 1) % w; for (let c = 0; c < ch; c++) { const g = (i: number, j: number): number => at(s, (j * w + i) * ch + c); dst[(v * GU + u) * ch + c] = (g(a, y0) * (1 - fx) + g(b, y0) * fx) * (1 - fy) + (g(a, y0 + 1) * (1 - fx) + g(b, y0 + 1) * fx) * fy; } } };
export function pack(l: Lathe, ops: Op[]): Omit<Orn, 'id' | 'n' | 'st'> {
  const b = l.body, M = 24, r: number[] = [], o: number[] = [], n = b.q.length; let rb = 0; for (let i = 0; i < n; i++) rb = Math.max(rb, b.rib[i]);
  for (let i = 0; i < M; i++) { const f = (i / (M - 1)) * (n - 1), k = Math.min(n - 2, Math.floor(f)), t = f - k, e = (a: ArrayLike<number>): number => a[k] + (a[k + 1] - a[k]) * t; r.push(Math.round(Math.sqrt(Math.max(0, e(b.q))))); o.push(Math.round(e(b.ox)), Math.round(e(b.oy))); }
  let any = 0; for (const g of l.glit) if (g > 0.2) any++;
  const bits = (): string => { let s = ''; for (let i = 0; i < 64 * 32; i += 4) { let v = 0; for (let k = 0; k < 4; k++) { const j = i + k, c = Math.floor(j / 64) * 2 * GU + (j % 64) * 2; if (Math.max(l.glit[c], l.glit[c + 1], l.glit[c + GU]) > 0.25) v |= 1 << k; } s += HEX[v]; } return s; };
  return { L: Math.round(b.L), r, o: o.some((v) => Math.abs(v) > 1) ? o : [], rb: rb > 0.05 ? [b.ribs.n, b.ribs.tw, b.ribs.dia, Math.round(rb * 100) / 100] : [], sil: packGrid(l.silver, 16, 16, 1), ti: packGrid(l.tint, 8, 32, 3), ...(any > 6 ? { gl: bits(), gc: (l.gcol[0] << 16) | (l.gcol[1] << 8) | l.gcol[2], sh: l.shard } : {}), ops: ops.map((q) => ({ ...q, p: thinOut(q.p) })) };
}
export function restore(l: Lathe, o: Orn): void {
  l.clean(); const M = o.r.length, q = new Float32Array(M), ox = new Float32Array(M), oy = new Float32Array(M), rib = new Float32Array(M); for (let i = 0; i < M; i++) { q[i] = o.r[i] ** 2; ox[i] = o.o[i * 2] ?? 0; oy[i] = o.o[i * 2 + 1] ?? 0; rib[i] = o.rb[3] ?? 0; } l.setBody({ L: o.L, q, ox, oy, rib, ribs: { n: o.rb[0] ?? 0, tw: o.rb[1] ?? 0, dia: o.rb[2] ?? 0 } });
  unpack(o.sil, 16, 16, 1, l.silver); unpack(o.ti, 8, 32, 3, l.tint);
  if (o.gl) { for (let v = 0; v < GV; v++) for (let u = 0; u < GU; u++) { const j = (v >> 1) * 64 + (u >> 1); l.glit[v * GU + u] = parseInt(o.gl[j >> 2] ?? '0', 16) & (1 << (j & 3)) ? 0.62 : 0; } const c = o.gc ?? 0xffffff; for (let i = 0; i < GU * GV; i++) { l.gcol[i * 3] = c >> 16; l.gcol[i * 3 + 1] = (c >> 8) & 255; l.gcol[i * 3 + 2] = c & 255; } l.shard = o.sh ?? 0; }
  const b = { L: o.L, radius: (t: number) => l.radius(t) }; for (const op of o.ops) paintOp(l.paint, b, op, 0, { d: 0 }); l.touchPaint(); l.touchData();
}
/** Drops anything malformed (old or broken saves). */
export const okOrn = (v: unknown): v is Orn => { const o = v as Orn; return !!o && typeof o === 'object' && Array.isArray(o.r) && o.r.length > 3 && o.r.every((q) => Number.isFinite(q)) && Number.isFinite(o.L) && o.L > 20 && typeof o.sil === 'string' && typeof o.ti === 'string' && Array.isArray(o.ops) && o.ops.every((q) => Array.isArray(q?.p)) && Array.isArray(o.o) && Array.isArray(o.rb) && Array.isArray(o.n); };

// ───────────── reading a piece ─────────────
export interface Look { /** length : width */ asp: number; R: number; L: number; bulges: number; /** 0 = wide top … 1 = wide bottom */ low: number; crook: number; ribs: boolean; silver: number; /** share of the wall dyed each family */ dye: Partial<Record<Fam, number>>; dyed: number; ombre: number; rings: number; ringCols: number; waves: number; dots: number; petals: number; strokes: number; paint: Partial<Record<Fam, number>>; glit: number }
const near = (r: number, g: number, b: number): number => { let k = 0, m = 9; LACQ.forEach((c, i) => { const d = Math.hypot(r - (c >> 16) / 255, g - ((c >> 8) & 255) / 255, b - (c & 255) / 255); if (d < m) { m = d; k = i; } }); return k; };
export function read(l: { body: Body; silver: Float32Array; tint: Float32Array; glit: Float32Array }, ops: Op[]): Look {
  const b = l.body, n = b.q.length, r = Array.from(b.q, (q) => Math.sqrt(Math.max(0, q))); let R = 0, A = 0, Mz = 0, bul = 0, crook = 0, rib = 0; for (let i = 0; i < n; i++) { R = Math.max(R, r[i]); A += b.q[i]; Mz += (b.q[i] * i) / (n - 1); crook = Math.max(crook, Math.hypot(b.ox[i], b.oy[i])); rib = Math.max(rib, b.rib[i]); }
  // a bulge counts when the glass gets clearly narrower on both sides of it
  { let lo = r[0], hi = 0, up = true; for (let i = 1; i < n; i++) { if (up) { hi = Math.max(hi, r[i]); if (r[i] < hi * 0.8 && hi > lo * 1.25 && hi > 20) { bul++; up = false; lo = r[i]; } } else { lo = Math.min(lo, r[i]); if (r[i] > lo * 1.25) { up = true; hi = r[i]; } } } }
  let sil = 0, dyed = 0, gl = 0; const dye: Look['dye'] = {}, C = GU * GV, top = [0, 0], bot = [0, 0]; for (let i = 0; i < C; i += 3) { sil += l.silver[i] > 0.5 ? 1 : 0; gl += l.glit[i] > 0.2 ? 1 : 0; const a = l.tint[i * 3], g = l.tint[i * 3 + 1], q = l.tint[i * 3 + 2], d = clamp(3 - a - g - q); if (d > 0.25) { dyed++; const f = LF[near(a, g, q)]; dye[f] = (dye[f] ?? 0) + 1; } const t = i / C; if (t > 0.1 && t < 0.35) { top[0] += d; top[1]++; } if (t > 0.7) { bot[0] += d; bot[1]++; } } const m = C / 3; for (const k of Object.keys(dye) as Fam[]) dye[k]! /= m;
  let rings = 0, waves = 0, dots = 0, petals = 0, strokes = 0; const paint: Look['paint'] = {}, rc = new Set<number>();
  for (const o of ops) { if (BR[o.b] === 'rag') continue; strokes++; const us = o.p.filter((_, i) => i % 2 === 0), vs = o.p.filter((_, i) => i % 2 === 1), U = Math.max(...us) - Math.min(...us), V = Math.max(...vs) - Math.min(...vs), f = EF[o.c]; paint[f] = (paint[f] ?? 0) + Math.min(1, (U * o.k + V) / PU) * (BR[o.b] === 'broad' ? 2 : 1); let turns = 0, dir = 0, last = vs[0]; for (const v of vs) { if (Math.abs(v - last) < 7) continue; const d = v > last ? 1 : -1; if (dir && d !== dir) turns++; dir = d; last = v; } if (BR[o.b] === 'dots') dots++; if (U * o.k > PU * 0.88 && V < 13 && o.k === 1) { rings++; rc.add(o.c); } else if (o.k > 1) petals++; else if (turns >= 2) waves++; }
  return { asp: b.L / (2 * R), R, L: b.L, bulges: Math.max(1, bul), low: Mz / A, crook: crook / R, ribs: rib > 0.25, silver: sil / m, dye, dyed: dyed / m, ombre: bot[0] / Math.max(1, bot[1]) - top[0] / Math.max(1, top[1]), rings, ringCols: rc.size, waves, dots, petals, strokes, paint, glit: gl / m };
}
/** the nearest thing the great fir knows how to wear */
export function toFair(k: Look, l: { tint: Float32Array }, ops: Op[]): FairOrnament {
  const s: FairOrnament['s'] = k.bulges > 1 ? 'onion' : k.asp > 2.3 ? 'icicle' : k.asp > 1.5 ? (k.ribs ? 'cone' : 'drop') : 'ball'; let r = 0, g = 0, b = 0, n = 0; for (let i = 0; i < GU * GV; i += 5) if (3 - l.tint[i * 3] - l.tint[i * 3 + 1] - l.tint[i * 3 + 2] > 0.25) { r += l.tint[i * 3]; g += l.tint[i * 3 + 1]; b += l.tint[i * 3 + 2]; n++; }
  const c = k.dyed > 0.25 && n ? (Math.round((r / n) * 255) << 16) | (Math.round((g / n) * 255) << 8) | Math.round((b / n) * 255) : k.silver > 0.4 ? 0xdde6f2 : 0xaed4de, p = k.petals ? 'flowers' : k.waves ? 'zigzag' : k.rings ? 'stripes' : k.dots ? 'dots' : k.glit > 0.12 ? 'snow' : k.strokes ? 'stripes' : 'plain', last = ops.filter((o) => BR[o.b] !== 'rag').pop(); return { s, c, d: last ? ENAMEL[last.c] : 0xfff0c8, p };
}
/** adjective number and a noun with its gender: what the old master calls it */
export function nameOf(k: Look, seed: number): [number, string] {
  const noun = k.crook > 0.42 ? ['pretzel', 'shrug', 'kink'] : k.bulges > 2 ? ['bead', 'worm'] : k.bulges === 2 ? (k.low > 0.5 ? ['matr', 'nick'] : ['mush', 'topper']) : k.ribs && k.asp < 2.1 ? ['onion', 'garlic', 'pump'] : k.asp > 3 ? ['needle', 'nose'] : k.asp > 2.1 ? ['icic', 'carrot'] : k.asp > 1.5 ? ['drop', 'pear', 'cucum'] : k.asp < 0.86 ? ['lentil', 'bun', 'ufo'] : k.R > 128 ? ['whale', 'moon', 'belly'] : k.R < 62 ? ['pea', 'berry'] : k.low > 0.56 ? ['pear', 'bell'] : ['ball', 'apple', 'bun'];
  return [seed % 12, noun[Math.floor(seed / 12) % noun.length]];
}
