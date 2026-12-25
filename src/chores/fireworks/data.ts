import { store } from '../../core/save';
import { MAX, type FairShell, type ShellKind } from '../../fair/living';
import { FIGS, figureOf, type FigId } from './figures';

/** Salts, pellets, designs, wishes and the save. No Phaser here: unit-testable. */
export const SALTS = [0xff3d3a, 0xffbe35, 0x45ff86, 0x4a86ff, 0xfff0d6, 0xff842a, 0xb25eff, 0xff5cab] as const;
export const SALT_IDS = ['sr', 'na', 'ba', 'cu', 'mg', 'ca', 'k', 'li'] as const;
export const KINDS = ['star', 'willow', 'snow', 'crackle', 'split', 'comet', 'sleep', 'bee'] as const;
export type Kind = (typeof KINDS)[number];
export const K = { star: 0, willow: 1, snow: 2, crackle: 3, split: 4, comet: 5, sleep: 6, bee: 7 } as const;

/** One pellet: x, y −100…100 inside the paper shell, salt, kind, second salt it is coated with (−1 = none) */
export interface Pellet { x: number; y: number; c: number; k: number; c2: number }
/** A finished shell. `p` = pellets packed 4 characters each */
export interface Design { id: number; p: string; w: 1 | 2 | 3; f: FigId; st: number; who?: string }

const chr = (v: number): string => { const q = 35 + v; return String.fromCharCode(q >= 92 ? q + 1 : q); }, ord = (s: string, i: number): number => { const q = s.charCodeAt(i); return (q > 92 ? q - 1 : q) - 35; };
export const pack = (ps: Pellet[]): string => ps.map((p) => chr(Math.round(((Math.max(-100, Math.min(100, p.x)) + 100) / 200) * 90)) + chr(Math.round(((Math.max(-100, Math.min(100, p.y)) + 100) / 200) * 90)) + chr(p.c + p.k * 8) + chr(p.c2 + 1)).join('');
export function unpack(s: string): Pellet[] { const out: Pellet[] = []; for (let i = 0; i + 3 < s.length; i += 4) { const ck = ord(s, i + 2), c2 = ord(s, i + 3) - 1, p = { x: (ord(s, i) / 90) * 200 - 100, y: (ord(s, i + 1) / 90) * 200 - 100, c: ck & 7, k: ck >> 3, c2: c2 > 7 ? -1 : c2 }; if (ck >= 0 && ck < 64 && Math.abs(p.x) <= 100 && Math.abs(p.y) <= 100) out.push(p); } return out; }

// ───────────── reading a shell ─────────────
export interface Look { n: number; w: number; f: FigId; conf: number; /** share of each kind */ kind: number[]; /** share of each salt */ salt: number[]; cols: number; /** how lopsided, 0…1 */ off: number; coated: number; /** 0…1: core and rim of different colours */ sep: number; /** 0…1: left and right halves differ */ halves: number }
export function read(ps: Pellet[], w: number, known?: FigId): Look {
  const n = ps.length, kind = new Array<number>(8).fill(0), salt = new Array<number>(8).fill(0); let cx = 0, cy = 0, coated = 0; for (const p of ps) { kind[p.k] += 1 / n; salt[p.c] += 1 / n; cx += p.x / n; cy += p.y / n; if (p.c2 >= 0) coated += 1 / n; }
  const dist = (f: (p: Pellet) => boolean): number[] => { const a = new Array<number>(8).fill(0); let m = 0; for (const p of ps) if (f(p)) { a[p.c]++; m++; } return a.map((v) => v / Math.max(1, m)); }, diff = (f: (p: Pellet) => boolean): number => { const a = dist(f), b = dist((p) => !f(p)); return ps.some(f) && ps.some((p) => !f(p)) ? a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / 2 : 0; };
  let rm = 0; for (const p of ps) rm = Math.max(rm, Math.hypot(p.x, p.y)); const sep = Math.max(diff((p) => Math.hypot(p.x, p.y) < rm * 0.42), diff((p) => Math.hypot(p.x, p.y) < rm * 0.62)), g = known ? { f: known, conf: 1 } : figureOf(ps, kind, sep);
  return { n, w, f: g.f, conf: g.conf, kind, salt, cols: salt.filter((v) => v > 0.06).length, off: Math.hypot(cx, cy) / 100, coated, sep, halves: diff((p) => p.x < 0) };
}
export const topSalts = (l: Look, m = 3): number[] => l.salt.map((v, i) => [v, i]).filter((q) => q[0] > 0.05).sort((a, b) => b[0] - a[0]).slice(0, m).map((q) => q[1]);
/** what the square can show of it */
export function toFair(ps: Pellet[], w: number): FairShell { const l = read(ps, w), map: Partial<Record<FigId, ShellKind>> = { ring: 'ring', double: 'ring', saturn: 'ring', balloon: 'ring', smile: 'ring', gift: 'ring', moon: 'ring', star: 'star', tree: 'star', heart: 'heart', snowflake: 'snowflake', snowfall: 'snowflake', mandala: 'snowflake', willow: 'willow', palm: 'willow', bird: 'willow' }; const k = map[l.f] ?? (l.kind[K.willow] > 0.4 ? 'willow' : 'peony'); return { k, c: topSalts(l).map((i) => SALTS[i]), z: [0.75, 1, 1.35][w - 1] ?? 1 }; }

// ───────────── the save ─────────────
export const ALBUM = 30;
export interface Save { v: 1; made: number; shows: number; /** best applause of a show, 0…100 */ best: number; night: number; shells: Design[]; /** which shell stands for a figure in the album */ figs: Partial<Record<FigId, number>>; done: Record<string, number>; seen: Record<string, number>; fair: { shells: FairShell[] } }
type Any = Record<string, unknown>;
const obj = (v: unknown): Any => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Any) : {}), int = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0), nums = (v: unknown): Record<string, number> => Object.fromEntries(Object.entries(obj(v)).filter(([, q]) => typeof q === 'number')) as Record<string, number>;
export function readSave(raw: unknown): Save {
  const o = obj(raw), f = obj(o.fair).shells, shells = (Array.isArray(o.shells) ? o.shells : []).filter((q): q is Design => { const d = obj(q); return typeof d.id === 'number' && typeof d.p === 'string' && d.p.length >= 4 && unpack(d.p).length > 0 && [1, 2, 3].includes(d.w as number) && FIGS.includes(d.f as FigId); }).slice(-ALBUM);
  return { v: 1, made: int(o.made), shows: int(o.shows), best: Math.min(100, int(o.best)), night: int(o.night), shells, figs: nums(o.figs) as Save['figs'], done: nums(o.done), seen: nums(o.seen), fair: { shells: (Array.isArray(f) ? (f as FairShell[]) : []).slice(-MAX.shells) } };
}
export const load = (): Save => readSave(store.chore('fireworks').state);
export const figures = (s: Save): FigId[] => FIGS.filter((f) => s.figs[f] !== undefined);
/** Keep a new shell: the album shows the best of each figure, the oldest spare goes first when the chest is full */
export function keep(s: Save, d: Design): boolean {
  const old = s.shells.find((q) => q.id === s.figs[d.f]), fresh = s.figs[d.f] === undefined; s.shells.push(d); if (!old || d.st >= old.st) s.figs[d.f] = d.id;
  const face = new Set(Object.values(s.figs)); while (s.shells.length > ALBUM) { const i = s.shells.findIndex((q) => !face.has(q.id) && q !== d); s.shells.splice(i < 0 ? 0 : i, 1); }
  s.fair = { shells: s.shells.slice(-MAX.shells).map((q) => toFair(unpack(q.p), q.w)) }; return fresh;
}

// ───────────── the master hands things over, one after almost every shell ─────────────
export type Gift = { at: number; k: string };
export const GIFTS: Gift[] = [{ at: 1, k: 'k2' }, { at: 2, k: 'c4' }, { at: 3, k: 'k3' }, { at: 4, k: 's5' }, { at: 5, k: 'c5' }, { at: 6, k: 'k4' }, { at: 7, k: 's8' }, { at: 8, k: 'c6' }, { at: 9, k: 'k5' }, { at: 10, k: 'big' }, { at: 12, k: 'k6' }, { at: 14, k: 'c7' }, { at: 16, k: 'k7' }, { at: 18, k: 's12' }];
export const has = (s: Save, k: string): boolean => s.made >= (GIFTS.find((g) => g.k === k)?.at ?? 0);
export const gift = (made: number): string | undefined => GIFTS.find((g) => g.at === made)?.k;
export const salts = (s: Save): number[] => SALTS.map((_, i) => i).filter((i) => has(s, 'c' + i));
export const kinds = (s: Save): number[] => KINDS.map((_, i) => i).filter((i) => has(s, 'k' + i));
export const turns = (s: Save): number[] => [6, 1, 2, ...(has(s, 's5') ? [5] : []), ...(has(s, 's8') ? [8] : []), ...(has(s, 's12') ? [12] : [])];
export const capacity = (s: Save): number => (has(s, 'big') ? 180 : 126);
export const NIGHT_AT = 3;

// ───────────── wishes for one shell ─────────────
const clamp = (v: number, a = 0, b = 1): number => Math.min(b, Math.max(a, v)), up = (v: number, a: number): number => clamp(v / a);
const S = (l: Look, ...i: number[]): number => i.reduce((s, q) => s + l.salt[q], 0), fig = (l: Look, ...f: FigId[]): number => (f.includes(l.f) ? 0.62 + 0.38 * l.conf : 0);
export interface Wish { id: string; from: number; /** figure the master can chalk on the paper */ chalk?: FigId; like: (l: Look) => [number, number][] }
export const WISHES: Wish[] = [
  { id: 'dunya', from: 0, like: (l) => [[3, l.w === 1 ? 1 : l.w === 2 ? 0.45 : 0], [3, 1 - clamp((l.kind[K.crackle] + l.kind[K.split]) * 6)], [1, up(l.n, 24)]] },
  { id: 'baker', from: 0, chalk: 'ring', like: (l) => [[4, fig(l, 'ring', 'double')], [2, up(S(l, 1, 5), 0.6)]] },
  { id: 'poet', from: 0, like: (l) => [[4, up(l.kind[K.willow], 0.5)], [2, Math.max(up(l.coated, 0.25), up(l.cols, 2))]] },
  { id: 'granny', from: 1, chalk: 'heart', like: (l) => [[4, fig(l, 'heart')], [2, up(S(l, 0, 7), 0.6)]] },
  { id: 'sneg', from: 2, like: (l) => [[4, up(l.kind[K.snow], 0.55)], [2, up(S(l, 3, 4), 0.7)]] },
  { id: 'twins', from: 2, like: (l) => [[4, up(l.halves, 0.75)], [1, up(l.n, 40)]] },
  { id: 'boy', from: 3, like: (l) => [[3, up(l.kind[K.crackle], 0.35)], [3, l.w === 3 ? 1 : l.w === 2 ? 0.4 : 0]] },
  { id: 'mayor', from: 3, chalk: 'letter', like: (l) => [[4, fig(l, 'letter')], [1, up(S(l, 0, 1), 0.5)]] },
  { id: 'gardener', from: 3, like: (l) => [[3, up(l.sep, 0.7)], [2, up(l.coated, 0.2)], [1, up(l.n, 50)]] },
  { id: 'forester', from: 4, chalk: 'tree', like: (l) => [[4, fig(l, 'tree')], [2, up(S(l, 2), 0.45)], [1, up(l.cols, 2)]] },
  { id: 'fisher', from: 4, chalk: 'fish', like: (l) => [[4, fig(l, 'fish')], [1, up(S(l, 3, 4, 1), 0.4)]] },
  { id: 'painter', from: 5, like: (l) => [[4, up(l.cols, 5)], [1, up(l.n, 60)]] },
  { id: 'astronomer', from: 6, chalk: 'saturn', like: (l) => [[4, fig(l, 'saturn')], [1, up(l.cols, 2)]] },
  { id: 'catlady', from: 7, chalk: 'cat', like: (l) => [[4, fig(l, 'cat')], [1, up(S(l, 5, 1), 0.4)]] },
  { id: 'timosha', from: 8, chalk: 'balloon', like: (l) => [[4, fig(l, 'balloon')], [1, up(S(l, 0), 0.4)]] },
  { id: 'postman', from: 9, chalk: 'gift', like: (l) => [[4, fig(l, 'gift')], [1, up(l.cols, 2)]] },
  { id: 'watchman', from: 12, like: (l) => [[4, up(l.kind[K.sleep], 0.35)], [1, up(l.n, 40)]] },
  { id: 'birdman', from: 12, chalk: 'bird', like: (l) => [[4, fig(l, 'bird')], [3, up(l.kind[K.sleep], 0.3)]] },
];
export const wishScore = (w: Wish, l: Look): number => { let a = 0, b = 0; for (const [q, v] of w.like(l)) { a += q * clamp(v); b += q; } return a / b; };
/** what any pyrotechnician looks at: enough pellets, some order, something that happens on the way */
export const craft = (l: Look): number => clamp(0.2 + 0.32 * up(l.n, 60) + 0.26 * (l.f === 'puff' ? 0 : l.f === 'scribble' ? 0.35 : 0.7 + 0.3 * l.conf) + 0.12 * up(l.cols, 2) + 0.16 * up(l.kind.filter((v) => v > 0.08).length - 1 + l.coated * 4 + l.sep, 1));
/** a wish counts fully only for a shell with some care in it: a hurried handful of the right pellets is two stars, not three */
export const quality = (l: Look, w: Wish | null): number => (l.n < 6 ? 0.1 : w ? wished(l, wishScore(w, l)) : craft(l));
const wished = (l: Look, v: number): number => { const q = 0.45 * craft(l) + 0.55 * v * (0.8 + 0.2 * up(l.n, 40)); return v < 0.5 ? Math.min(q, 0.47) : q; };
export const starsOf = (q: number): 1 | 2 | 3 => (q >= 0.76 ? 3 : q >= 0.48 ? 2 : 1);
export function wishers(s: Save, seed: number, force?: string): Wish[] {
  let x = (seed * 9301 + 49297) % 233280; const rnd = (): number => (x = (x * 9301 + 49297) % 233280) / 233280; for (let i = 0; i < 5; i++) rnd();
  const out = s.made === 0 ? ['baker', 'dunya', 'poet'].map((id) => WISHES.find((w) => w.id === id)!) : WISHES.filter((w) => w.from <= s.made).map((w) => ({ w, v: (s.done[w.id] ? 0.4 / s.done[w.id] : 1) * (0.3 + rnd()) })).sort((a, b) => b.v - a.v).slice(0, 3).map((q) => q.w), f = WISHES.find((w) => w.id === force); if (f && !out.includes(f)) out[0] = f; return out;
}
