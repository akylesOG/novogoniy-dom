import { store } from '../core/save';
import { FIGURES, type FigureKind } from './places';
import type { OrnamentPattern, OrnamentShape } from './fir';

/**
 * THE LIVING FAIR — what the games leave behind in the square.
 *
 * Contract: a fair chore keeps these fields in its own saved state, under the key `fair`:
 *     store.chore('<id>').state = { ...anything of your own, fair: <the shape below> }
 * Save it through `this.complete(result, state)` or `store.setChoreState(id, state)`. Keep the old `fair` data when you add to it.
 * The lobby only ever reads it through readLiving(), which drops everything malformed: a missing field simply shows nothing.
 * Colours are plain numbers (0xrrggbb). Keep it small: it lives in localStorage. Newest items LAST; only the last MAX are shown.
 */
export interface LivingState {
  /** glass: the player's ornaments, hung on the great fir at eye height */
  glass: { ornaments: FairOrnament[] };
  /** carousel: figures the player restored and which strings of bulbs burn again (0…1) */
  carousel: { figures: FairFigure[]; lights: number };
  /** organ: the player's tune, played by the organ when you stand near it */
  organ: { tune: FairTune | null };
  /** fireworks: shells of the player's own design, they burst over the square now and then */
  fireworks: { shells: FairShell[] };
  /** puppets: ids 0…3 of the plays that have a poster, and how big the audience has grown (0…1) */
  puppets: { posters: number[]; crowd: number };
  /** moroz: windows that have received a present. Count is enough: the lobby picks the windows, always the same ones */
  moroz: { windows: number };
}
/** s = shape, c = glass colour, d = colour of the painted pattern, p = pattern */
export interface FairOrnament { s: OrnamentShape; c: number; d?: number; p?: OrnamentPattern }
/** k = kind, c = body colour, d = saddle colour */
export interface FairFigure { k: FigureKind; c: number; d?: number }
/** n = [midi (null = rest), beats][] , 4…64 notes between 48 and 96 */
export interface FairTune { bpm: number; n: [number | null, number][] }
export type ShellKind = 'peony' | 'willow' | 'ring' | 'star' | 'heart' | 'snowflake';
/** k = figure, c = one to three colours, z = size 0.5…1.5 */
export interface FairShell { k: ShellKind; c: number[]; z?: number }
export type FairChoreId = keyof LivingState;

export const MAX = { ornaments: 24, figures: 8, shells: 8, notes: 64, windows: 24 } as const;
const SHAPES: readonly string[] = ['ball', 'drop', 'onion', 'icicle', 'cone', 'star', 'house', 'bird'], PATS: readonly string[] = ['plain', 'stripes', 'zigzag', 'dots', 'snow', 'flowers'];
export const SHELLS: readonly ShellKind[] = ['peony', 'willow', 'ring', 'star', 'heart', 'snowflake'];

type Any = Record<string, unknown>;
const obj = (v: unknown): Any => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Any) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const col = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 0xffffff ? Math.floor(v) : undefined);
const num = (v: unknown, a: number, b: number, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d);
const one = <T extends string>(v: unknown, of: readonly string[]): T | undefined => (typeof v === 'string' && of.includes(v) ? (v as T) : undefined);

/** Checks one chore's `fair` data field by field. Never throws. */
export function parseLiving(raw: Partial<Record<FairChoreId, unknown>>): LivingState {
  const g = obj(raw.glass), c = obj(raw.carousel), o = obj(obj(raw.organ).tune), f = obj(raw.fireworks), p = obj(raw.puppets), m = obj(raw.moroz);
  const ornaments = arr(g.ornaments).flatMap((v): FairOrnament[] => { const q = obj(v), s = one<OrnamentShape>(q.s, SHAPES), k = col(q.c); return s && k !== undefined ? [{ s, c: k, d: col(q.d), p: one<OrnamentPattern>(q.p, PATS) }] : []; }).slice(-MAX.ornaments);
  const figures = arr(c.figures).flatMap((v): FairFigure[] => { const q = obj(v), k = one<FigureKind>(q.k, FIGURES), a = col(q.c); return k && a !== undefined ? [{ k, c: a, d: col(q.d) }] : []; }).slice(-MAX.figures);
  const n = arr(o.n).flatMap((v): [number | null, number][] => { const [a, b] = arr(v); if (typeof b !== 'number' || !(b > 0) || b > 16) return []; return a === null ? [[null, b]] : typeof a === 'number' && a >= 48 && a <= 96 ? [[Math.round(a), b]] : []; }).slice(0, MAX.notes);
  const shells = arr(f.shells).flatMap((v): FairShell[] => { const q = obj(v), k = one<ShellKind>(q.k, SHELLS), cs = arr(q.c).map(col).filter((z): z is number => z !== undefined).slice(0, 3); return k && cs.length ? [{ k, c: cs, z: num(q.z, 0.5, 1.5, 1) }] : []; }).slice(-MAX.shells);
  return {
    glass: { ornaments }, carousel: { figures, lights: num(c.lights, 0, 1, 0) }, organ: { tune: n.filter((q) => q[0] !== null).length >= 4 ? { bpm: num(o.bpm, 50, 200, 110), n } : null }, fireworks: { shells },
    puppets: { posters: [...new Set(arr(p.posters).filter((q): q is number => Number.isInteger(q) && (q as number) >= 0 && (q as number) < 4))], crowd: num(p.crowd, 0, 1, 0) }, moroz: { windows: Math.floor(num(m.windows, 0, MAX.windows, 0)) },
  };
}

/** Sample data for ?fairDemo=1: the square after many happy evenings. */
export const DEMO: LivingState = {
  glass: { ornaments: ([['house', 0xd8342e, 0xfff0c8, 'stripes'], ['ball', 0x1f8fb0, 0xffffff, 'snow'], ['bird', 0xf2a83c, 0xd8342e, 'plain'], ['star', 0xffd24a, 0xffffff, 'dots'], ['drop', 0xb03a8e, 0xffe08a, 'zigzag'], ['ball', 0xe84a5a, 0xffffff, 'flowers'], ['onion', 0x3aa06a, 0xffe9b0, 'stripes'], ['icicle', 0xbfe6ff, 0xffffff, 'stripes'], ['ball', 0x6a4ac0, 0xffd24a, 'dots'], ['house', 0x2f6ab0, 0xffffff, 'snow'], ['cone', 0xc88a3a, 0xffffff, 'dots'], ['ball', 0xff7a3a, 0xfff2c0, 'zigzag']] as const).map(([s, c, d, p]) => ({ s, c, d, p })) },
  carousel: { figures: [{ k: 'horse', c: 0xf6efe6, d: 0xc8322e }, { k: 'firebird', c: 0xff7a2a, d: 0xf0b44a }, { k: 'deer', c: 0xc98a50, d: 0x2f7a5a }, { k: 'bear', c: 0x9a5c3a, d: 0x2f5fb0 }, { k: 'swan', c: 0xf8f6ff, d: 0xe8a0b8 }, { k: 'sleigh', c: 0x2f5fb0, d: 0xc8322e }], lights: 1 },
  organ: { tune: { bpm: 150, n: [[67, 1], [72, 1], [76, 1], [79, 2], [76, 1], [77, 1], [76, 1], [74, 1], [72, 3], [71, 1], [74, 1], [77, 1], [81, 2], [79, 1], [76, 1], [74, 1], [71, 1], [72, 3]] } },
  fireworks: { shells: [{ k: 'peony', c: [0xffc850, 0xff5a4a], z: 1.2 }, { k: 'snowflake', c: [0x9fe0ff, 0xffffff], z: 1.2 }, { k: 'willow', c: [0xffd890], z: 1.3 }, { k: 'heart', c: [0xff5a7a, 0xffc0c8], z: 1 }] },
  puppets: { posters: [0, 1, 2], crowd: 1 }, moroz: { windows: 14 },
};
export const fairDemo = (): boolean => typeof location !== 'undefined' && new URLSearchParams(location.search).get('fairDemo') === '1';
/** What the lobby shows now. */
export function readLiving(): LivingState {
  if (fairDemo()) return DEMO;
  const raw: Partial<Record<FairChoreId, unknown>> = {}; for (const id of ['glass', 'carousel', 'organ', 'fireworks', 'puppets', 'moroz'] as const) raw[id] = obj(store.chore(id).state).fair;
  return parseLiving(raw);
}
