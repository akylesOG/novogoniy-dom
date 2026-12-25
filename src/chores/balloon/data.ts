import type { PersonLook } from '../../fair/people';
import type { BalloonPattern } from '../../mountain/props';

/** The world is a ring: fly far enough and you are home again. y runs down; the cloud deck lies at DECK, the valley under it. */
export const WW = 7200, WH = 4300, DECK = 3480, FLOOR = 4236;
/** upper edges of the winds, from the valley (0) to the starlight (4) */
export const LAYERS = [WH, DECK, 2660, 1860, 1080, -400] as const;
export const layerOf = (y: number): number => { for (let i = 1; i < 5; i++) if (y > LAYERS[i]) return i - 1; return 4; };
export const wrap = (x: number): number => ((x % WW) + WW) % WW;
/** shortest way round from a to b, signed */
export const ring = (a: number, b: number): number => { const d = wrap(b - a); return d > WW / 2 ? d - WW : d; };

export interface Pad { id: string; x0: number; x1: number; y: number; hut?: number; /** where somebody stands */ fx: number; /** the hut itself */ hx: number }
export interface HutDef { id: string; pad: Pad; look: PersonLook; cloth: number; flip?: boolean }
const pad = (id: string, x0: number, x1: number, y: number, fx: number, hx: number, hut?: number): Pad => ({ id, x0, x1, y, fx, hx, hut });
export const HOME: Pad = pad('home', 500, 850, 3950, 575, 0);
export const HUTS: readonly HutDef[] = [
  { id: 'tea', pad: pad('tea', 975, 1360, 3150, 1165, 1285, 0), cloth: 0x1f6f78, look: { coat: 0x2f6a78, hat: 'shawl', hatCol: 0xd8434e, apron: 0xf4e6d0, hold: 'cup', skirt: true, seed: 201 } },
  { id: 'meteo', pad: pad('meteo', 1955, 2335, 2330, 2110, 2240, 1), cloth: 0x3f7fc8, look: { coat: 0xd8a83a, hat: 'cap', hatCol: 0x27507a, beard: 0xe8e0dc, glasses: true, seed: 202 } },
  { id: 'tuba', pad: pad('tuba', 3225, 3560, 2480, 3350, 3480, 2), cloth: 0xf2b43a, look: { coat: 0x7a2438, hat: 'papakha', hatCol: 0x2a2440, trim: 0xe8b85a, glasses: true, seed: 203 } },
  { id: 'goat', pad: pad('goat', 4400, 4745, 2900, 4625, 4490, 3), cloth: 0x4a9a5c, look: { coat: 0x5a6a3a, hat: 'papakha', hatCol: 0xe8e0dc, beard: 0xb8a8a0, seed: 204 } },
  { id: 'stars', pad: pad('stars', 4990, 5340, 1350, 5125, 5270, 4), cloth: 0x3a3a9a, look: { coat: 0x3a3a8a, hat: 'shawl', hatCol: 0xb8a0e8, trim: 0xf0d890, skirt: true, glasses: true, seed: 205 } },
  { id: 'twins', pad: pad('twins', 5900, 6250, 2700, 6030, 6165, 5), cloth: 0xe86a9a, look: { coat: 0xe0a03a, hat: 'bobble', hatCol: 0xc8322e, size: 0.74, skirt: true, seed: 206 } },
  { id: 'radio', pad: pad('radio', 70, 435, 2050, 210, 345, 6), cloth: 0x9fd8c8, look: { coat: 0x27507a, hat: 'ushanka', hatCol: 0x8a6448, beard: 0x8a5a3a, seed: 207 } },
  { id: 'hermit', pad: pad('hermit', 6872, 7175, 820, 7060, 6955, 7), cloth: 0x8a5ac8, look: { coat: 0x6a4a5a, hat: 'ushanka', hatCol: 0xb8a8a0, beard: 0xf4f0f4, seed: 208 } },
];
export const PADS: readonly Pad[] = [HOME, ...HUTS.map((h) => h.pad)];

/** stone outlines: the same points carve the picture and stop the balloon */
export interface Rock { p: number[]; ice?: boolean }
export const ROCKS: readonly Rock[] = [
  { p: [470, 4320, 480, 4130, 505, 4010, 500, 3950, 850, 3950, 862, 4010, 840, 4120, 880, 4320] },
  { p: [955, 3700, 930, 3420, 965, 3230, 975, 3150, 1360, 3150, 1385, 3010, 1415, 2890, 1475, 2750, 1530, 2800, 1585, 2950, 1640, 3120, 1700, 3350, 1740, 3700] },
  { p: [2010, 3700, 2000, 3300, 2050, 2950, 2030, 2620, 1975, 2430, 1955, 2330, 2335, 2330, 2330, 2420, 2285, 2620, 2330, 2900, 2390, 3250, 2430, 3700] },
  { p: [2600, 3700, 2640, 3200, 2690, 2700, 2715, 2400, 2760, 2160, 2810, 2060, 2860, 2140, 2890, 2350, 2880, 2650, 2930, 3050, 2975, 3700] },
  { p: [3310, 3700, 3320, 3200, 3285, 2800, 3235, 2570, 3225, 2480, 3560, 2480, 3575, 2320, 3600, 2160, 3660, 2030, 3720, 1970, 3790, 2060, 3830, 2260, 3860, 2500, 3890, 3000, 3910, 3700] },
  { p: [4010, 3700, 4030, 3300, 4080, 3000, 4150, 2780, 4230, 2630, 4300, 2600, 4350, 2710, 4385, 2830, 4400, 2900, 4745, 2900, 4755, 2990, 4715, 3200, 4760, 3700], ice: true },
  { p: [5090, 3700, 5110, 3000, 5130, 2400, 5100, 1900, 5030, 1530, 4990, 1350, 5340, 1350, 5365, 1200, 5410, 1050, 5460, 960, 5510, 1060, 5535, 1400, 5530, 2000, 5570, 2600, 5600, 3200, 5630, 3700] },
  { p: [5930, 3700, 5950, 3100, 5925, 2830, 5900, 2700, 6250, 2700, 6270, 2560, 6310, 2450, 6360, 2390, 6410, 2510, 6440, 2800, 6470, 3200, 6500, 3700] },
  { p: [6600, 3700, 6640, 3000, 6680, 2300, 6680, 1600, 6710, 1100, 6750, 720, 6800, 540, 6838, 620, 6865, 750, 6872, 820, 7175, 820, 7165, 900, 7080, 1120, 7010, 1500, 6990, 2200, 7020, 3000, 7060, 3700] },
  { p: [120, 3700, 130, 3200, 165, 2780, 145, 2400, 95, 2190, 70, 2050, 435, 2050, 425, 2140, 385, 2350, 360, 2700, 395, 3100, 430, 3700] },
];
/** summits that wait for a light: bring the flame near */
export const LAMPS: readonly { x: number; y: number }[] = [{ x: 1475, y: 2742 }, { x: 2810, y: 2052 }, { x: 4290, y: 2594 }, { x: 5460, y: 952 }, { x: 6800, y: 532 }];
/** warm breath of a hot spring, and the cold that pours off the ice */
export const WARM = { x: 5765, r: 135, y0: 900, y1: 3420 } as const, COLD = { x: 4180, r: 210, y0: 1700, y1: 2700 } as const;
export const FIRS: readonly { x: number; y: number; s: number }[] = [{ x: 1650, y: 3150, s: 0.62 }, { x: 3885, y: 3080, s: 0.6 }, { x: 6455, y: 3040, s: 0.62 }];

export const FINDS = ['hat', 'kite', 'letter', 'umbrella', 'mitten', 'star', 'sock', 'plane'] as const;
export type Find = (typeof FINDS)[number];
export const HAPS = ['cloud', 'eagle', 'fir', 'sheep', 'feather', 'round', 'high', 'parade'] as const;
export type Hap = (typeof HAPS)[number];
export const UPS = ['burner', 'tank', 'warm', 'rope'] as const;
export type Up = (typeof UPS)[number];
export const COST = [4, 9, 16] as const;
export const PATS: readonly BalloonPattern[] = ['gores', 'plain', 'stars', 'zigzag', 'snow'];
export const PAT_COST = 5;
export const BASE_CLOTH = [0xd8452e, 0xfff0d0] as const;

export interface Save {
  v: 1; huts: number[]; lamps: number[]; finds: Partial<Record<Find, number>>; haps: Partial<Record<Hap, number>>; up: Record<Up, number>; cloth: number; pats: BalloonPattern[];
  look: { c: number; d: number; p: BalloonPattern }; rec: { dist: number; high: number }; flights: number; riders: number; seen: string[];
}
const o = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const n = (v: unknown, a = 0, b = 1e9, d = 0): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d);
export function readSave(raw: unknown): Save {
  const s = o(raw), up = o(s.up), look = o(s.look), rec = o(s.rec), counts = <K extends string>(v: unknown, keys: readonly K[]) => { const q = o(v), r: Partial<Record<K, number>> = {}; for (const k of keys) if (n(q[k]) > 0) r[k] = Math.floor(n(q[k])); return r; };
  const huts = Array.isArray(s.huts) ? s.huts : [], pats = Array.isArray(s.pats) ? PATS.filter((p) => (s.pats as unknown[]).includes(p)) : [];
  for (const p of ['plain', 'gores'] as const) if (!pats.includes(p)) pats.unshift(p);
  return {
    v: 1, huts: HUTS.map((_, i) => Math.floor(n(huts[i]))), lamps: Array.isArray(s.lamps) ? [...new Set(s.lamps.filter((q): q is number => Number.isInteger(q) && q >= 0 && q < LAMPS.length))] : [], finds: counts(s.finds, FINDS), haps: counts(s.haps, HAPS),
    up: { burner: n(up.burner, 0, 3), tank: n(up.tank, 0, 3), warm: n(up.warm, 0, 3), rope: n(up.rope, 0, 3) }, cloth: Math.floor(n(s.cloth)), pats,
    look: { c: n(look.c, 0, 0xffffff, BASE_CLOTH[0]), d: n(look.d, 0, 0xffffff, BASE_CLOTH[1]), p: pats.includes(look.p as BalloonPattern) ? (look.p as BalloonPattern) : 'gores' }, rec: { dist: n(rec.dist), high: n(rec.high) }, flights: Math.floor(n(s.flights)), riders: Math.floor(n(s.riders)), seen: Array.isArray(s.seen) ? s.seen.filter((q): q is string => typeof q === 'string').slice(0, 40) : [],
  };
}
export const known = (s: Save): number => s.huts.filter((q) => q > 0).length;
export const colours = (s: Save): number[] => [...BASE_CLOTH, ...HUTS.filter((_, i) => s.huts[i] > 0).map((h) => h.cloth)];
export const toState = (s: Save) => ({ ...s, mountain: { look: s.look, huts: known(s) } });
export const paradeOpen = (s: Save): boolean => known(s) >= 4;
export const capacity = (s: Save): number => (s.flights < 1 ? 1 : s.flights < 4 ? 2 : 3);

const rnd = (seed: number) => { let a = (seed * 2654435761) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
export { rnd };
/** Today's sky: five winds, px per second, + = to the right. Neighbours mostly disagree, so there is always a way there and a way back. */
export function forecast(seed: number): number[] {
  if (seed === 0) return [34, 105, -125, 150, -205];
  const r = rnd(seed), d = r() < 0.5 ? 1 : -1, odd = 1 + Math.floor(r() * 5), base = [38, 105, 130, 155, 210]; let s = d;
  return base.map((b, i) => { if (i && !(i === odd && i !== 2)) s = -s; return Math.round(s * b * (0.82 + r() * 0.36)); });
}
/** who waits for post: the first strangers always, then old friends in turn */
export function mail(s: Save): number[] {
  const order = [0, 1, 5, 2, 3, 6, 4, 7], fresh = order.filter((i) => !s.huts[i]), old = order.filter((i) => s.huts[i]), r = rnd(s.flights * 31 + 7);
  const out = fresh.slice(0, s.flights < 1 ? 1 : 2); old.sort((a, b) => s.huts[a] - s.huts[b] || a - b); if (r() < 0.5) old.push(old.shift() ?? 0);
  for (const i of old) if (out.length < (s.flights < 1 ? 1 : 4) && !out.includes(i)) out.push(i); return out;
}
