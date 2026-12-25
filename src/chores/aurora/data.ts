import type { Mood } from '../../mountain/palette';

/** Pure data of «Сияние»: colours, sleepers and what they dream of, nights, wonders, the save. No Phaser here. */
export const DYES = ['emerald', 'violet', 'rose', 'ice', 'gold'] as const;
export type Dye = (typeof DYES)[number];
/** 'prism' = all colours along one curtain (magnetic storm, and a gift of the last night) */
export type Brush = Dye | 'prism';
/** hem, body, upper fringe: the kit's moods, but the high red burns deeper */
export const COLS: Record<Dye, readonly [number, number, number]> = { emerald: [0xb4ffb0, 0x1ee07c, 0x5a3ae0], violet: [0xd8b8ff, 0x9a5cff, 0x2a4ae8], rose: [0xffb8a0, 0xff3048, 0xc02a90], ice: [0xd8fbff, 0x4ccfff, 0x3a56e8], gold: [0xfff2b0, 0xffb84a, 0xe0407a] };
export const moodOf = (b: Brush): Mood => (b === 'prism' ? 'violet' : b);

export const BEINGS = ['firs', 'lake', 'foxes', 'village', 'flock', 'whale', 'deer', 'bear'] as const;
export type BeingId = (typeof BEINGS)[number];
/** where in the world a being lives: two of one place never meet in a night */
export const PLACE: Record<BeingId, string> = { firs: 'left', deer: 'left', lake: 'middle', village: 'right', foxes: 'ridge', flock: 'air', bear: 'air', whale: 'clouds' };
export type Shape = 'over' | 'flat' | 'wave' | 'loop' | 'arch' | 'low' | 'path' | 'cross' | 'three';
export interface Wish { id: BeingId; shape: Shape; dye?: Dye }
export const LOVES: Record<BeingId, { shapes: Shape[]; dyes: Dye[] }> = {
  firs: { shapes: ['over', 'wave'], dyes: ['emerald', 'violet', 'gold'] },
  lake: { shapes: ['flat', 'arch'], dyes: ['ice', 'violet', 'emerald'] },
  foxes: { shapes: ['wave', 'loop'], dyes: ['violet', 'rose', 'gold'] },
  village: { shapes: ['low'], dyes: ['gold', 'emerald', 'violet'] },
  flock: { shapes: ['path'], dyes: ['ice', 'emerald', 'violet'] },
  whale: { shapes: ['arch', 'wave'], dyes: ['rose', 'violet', 'ice'] },
  deer: { shapes: ['cross', 'loop'], dyes: ['rose', 'ice', 'gold'] },
  bear: { shapes: ['three'], dyes: [] },
};
export const WONDERS = ['meteor', 'steve', 'seam', 'halo', 'corona'] as const;
export type WonderId = (typeof WONDERS)[number];

export interface NightDef {
  cast: Wish[];
  /** clouds that drift in (0…1 = how often), a moon, a magnetic storm */
  clouds: number; moon?: boolean; storm?: boolean;
  /** seconds till dawn */ long: number;
  /** transposition in semitones, major or minor */ key: number; major?: boolean; seed: number;
  gift?: Brush;
}
export const NIGHTS: NightDef[] = [
  { cast: [{ id: 'firs', shape: 'over' }, { id: 'lake', shape: 'flat' }, { id: 'foxes', shape: 'wave' }], clouds: 0, long: 190, key: 0, seed: 21, gift: 'violet' },
  { cast: [{ id: 'village', shape: 'low' }, { id: 'foxes', shape: 'loop', dye: 'violet' }, { id: 'flock', shape: 'path' }], clouds: 0.6, long: 200, key: 3, major: true, seed: 34, gift: 'rose' },
  { cast: [{ id: 'whale', shape: 'arch', dye: 'rose' }, { id: 'firs', shape: 'wave', dye: 'violet' }, { id: 'lake', shape: 'arch' }], clouds: 1, long: 210, key: -2, seed: 47, gift: 'ice' },
  { cast: [{ id: 'deer', shape: 'cross' }, { id: 'flock', shape: 'path', dye: 'ice' }, { id: 'village', shape: 'low', dye: 'violet' }], clouds: 0.7, moon: true, long: 210, key: 5, major: true, seed: 58, gift: 'gold' },
  { cast: [{ id: 'foxes', shape: 'wave', dye: 'gold' }, { id: 'whale', shape: 'wave', dye: 'ice' }, { id: 'deer', shape: 'loop', dye: 'rose' }], clouds: 0.6, storm: true, long: 210, key: -4, seed: 63 },
  { cast: [{ id: 'bear', shape: 'three' }, { id: 'village', shape: 'low', dye: 'gold' }, { id: 'firs', shape: 'over', dye: 'emerald' }], clouds: 0.8, moon: true, storm: true, long: 220, key: 2, major: true, seed: 76, gift: 'prism' },
];
export const FREE = 6;

export interface SkySave {
  /** best stars of each night */ nights: number[];
  /** how often each being was woken; what was seen */ met: Partial<Record<BeingId, number>>; wonders: Partial<Record<WonderId, number>>;
  plays: number; mountain: { ribbons: { p: number[]; m: Mood; h?: number }[] };
}
type Any = Record<string, unknown>;
const obj = (v: unknown): Any => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Any) : {});
const int = (v: unknown, max = 999): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0);
export function readSave(raw: unknown): SkySave {
  const s = obj(raw), n = Array.isArray(s.nights) ? s.nights : [], m = obj(s.met), w = obj(s.wonders), mt = obj(s.mountain), out: SkySave = { nights: NIGHTS.map((_, i) => int(n[i], 3)), met: {}, wonders: {}, plays: int(s.plays, 99999), mountain: { ribbons: Array.isArray(mt.ribbons) ? (mt.ribbons as SkySave['mountain']['ribbons']) : [] } };
  for (const id of BEINGS) if (int(m[id])) out.met[id] = int(m[id]); for (const id of WONDERS) if (int(w[id])) out.wonders[id] = int(w[id]); return out;
}
export const isOpen = (s: SkySave, i: number): boolean => (i === 0 ? true : i === FREE ? s.nights[0] > 0 : s.nights[i - 1] > 0);
export const dyesOf = (s: SkySave): Brush[] => { const l: Brush[] = ['emerald']; NIGHTS.forEach((n, i) => { if (n.gift && s.nights[i] > 0) l.push(n.gift); }); return l; };
/** the brush of the last night joins the row last */
export const found = (s: SkySave): number => dyesOf(s).filter((d) => d !== 'prism').length + Object.keys(s.met).length + Object.keys(s.wonders).length;
export const ALL_FOUND = DYES.length + BEINGS.length + WONDERS.length;
export const starsOf = (q: number): 1 | 2 | 3 => (q >= 0.86 ? 3 : q >= 0.55 ? 2 : 1);

/** Who sleeps in this night. The first visit is written by hand; later the dreams are new every time. */
export function castFor(i: number, s: SkySave, r: () => number): Wish[] {
  const d = NIGHTS[i]; if (!d) return []; if (!s.nights[i]) return d.cast;
  const own = dyesOf(s).filter((b): b is Dye => b !== 'prism'), pool = BEINGS.filter((b) => s.met[b] && b !== d.cast[0].id && b !== 'bear').sort(() => r() - 0.5), out: Wish[] = [], used = new Set<string>();
  const add = (id: BeingId, k: number) => { if (used.has(PLACE[id]) || out.length > 2) return; used.add(PLACE[id]); const L = LOVES[id], cols = L.dyes.filter((q) => own.includes(q)); out.push({ id, shape: L.shapes[Math.floor(r() * L.shapes.length)], dye: cols.length && k > 0 ? cols[Math.floor(r() * cols.length)] : undefined }); };
  add(d.cast[0].id, 0); pool.forEach((b) => add(b, 1)); d.cast.forEach((w) => add(w.id, 1)); return out;
}

// ───────────── what a painted line looks like to those who dream of it ─────────────
export interface Look { x0: number; x1: number; y0: number; y1: number; len: number; turns: number; loop: boolean; apex: number; ends: number; top: number }
/** hem as x,y arrays of n nodes */
export function lookAt(x: ArrayLike<number>, y: ArrayLike<number>, n: number): Look {
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, len = 0, ai = 0; for (let i = 0; i < n; i++) { if (x[i] < x0) x0 = x[i]; if (x[i] > x1) x1 = x[i]; if (y[i] < y0) { y0 = y[i]; ai = i; } if (y[i] > y1) y1 = y[i]; if (i) len += Math.hypot(x[i] - x[i - 1], y[i] - y[i - 1]); }
  // turns: how often it changes between climbing and falling, trembling under 26 px does not count
  let turns = 0, dir = 0, ext = y[0]; for (let i = 1; i < n; i++) { const d = y[i] - ext; if (dir === 0) { if (Math.abs(d) > 26) { dir = Math.sign(d); ext = y[i]; } } else if (d * dir > 0) ext = y[i]; else if (Math.abs(d) > 26) { turns++; dir = -dir; ext = y[i]; } }
  let loop = false; for (let i = 0; i < n - 1 && !loop; i++) for (let j = i + 4; j < n - 1; j++) if (cut(x[i], y[i], x[i + 1], y[i + 1], x[j], y[j], x[j + 1], y[j + 1]) >= 0) { loop = true; break; }
  // a circle whose ends nearly meet is a loop as well
  if (!loop && len > 420 && Math.hypot(x[0] - x[n - 1], y[0] - y[n - 1]) < 80 && x1 - x0 > 90 && y1 - y0 > 90) loop = true;
  return { x0, x1, y0, y1, len, turns, loop, apex: ai / (n - 1), ends: Math.min(y[0], y[n - 1]) - y0, top: y0 };
}
/** where segment a-b meets c-d (0…1 along a-b), −1 = nowhere */
export function cut(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, dx: number, dy: number): number {
  const rx = bx - ax, ry = by - ay, sx = dx - cx, sy = dy - cy, k = rx * sy - ry * sx; if (Math.abs(k) < 1e-6) return -1; const t = ((cx - ax) * sy - (cy - ay) * sx) / k, u = ((cx - ax) * ry - (cy - ay) * rx) / k; return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : -1;
}
/** 1 = this is it, 0.4…0.9 = nearly, 0 = not at all. Shapes that need the world (over, low, path, cross, three) are judged in night.ts. */
export function shapeScore(s: Shape, l: Look): number {
  const w = l.x1 - l.x0, h = l.y1 - l.y0;
  if (s === 'flat') return w < 200 ? 0.2 : h < Math.max(70, w * 0.2) ? (w > 280 ? 1 : 0.6) : h < w * 0.4 ? 0.6 : 0.2;
  if (s === 'wave') return l.loop ? 0.5 : l.turns >= 3 ? 1 : l.turns === 2 ? 0.65 : 0.2;
  if (s === 'loop') return l.loop ? 1 : l.turns >= 2 ? 0.4 : 0.15;
  if (s === 'arch') return l.loop ? 0.4 : w > 230 && l.ends > 70 && l.apex > 0.2 && l.apex < 0.8 && l.turns <= 2 ? 1 : l.ends > 30 && l.turns <= 2 ? 0.6 : 0.2;
  return 0;
}
