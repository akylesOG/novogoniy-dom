import { store } from '../../core/save';
import { FIGURES, MAX, type FairFigure, type FigureKind } from '../../fair';
import { defaults, KINDS, ZONES, type Painted, type Stamp } from './figures';
import { LEVELS } from './levels';
import { isCam, isCog, type CamId, type CogId } from './sim';

/** The save. `done[id].w` = the different ways a mechanism was solved. */
export interface FreeSave { ax: { x: number; y: number; g?: CogId; m?: CamId }[]; belts: [number, number, number][]; riders: FigureKind[] }
export interface CarouselSave { v: 1; done: Record<string, { s: number; w: string[] }>; figs: Partial<Record<FigureKind, Painted>>; order: FigureKind[]; boxes: number[]; rides: number; flew: number; tune: number; free: FreeSave | null; fair: { figures: FairFigure[]; lights: number } }
type Any = Record<string, unknown>;
const obj = (v: unknown): Any => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Any) : {}), arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []), num = (v: unknown, d = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : d), kind = (v: unknown): v is FigureKind => typeof v === 'string' && (FIGURES as readonly string[]).includes(v);
export const MAXST = 40;
function painted(k: FigureKind, v: unknown): Painted | null { const o = obj(v); if (!Array.isArray(o.z)) return null; const z = Array.from({ length: ZONES }, (_, i) => { const c = num((o.z as unknown[])[i], -1); return c >= 0 && c <= 0xffffff ? Math.floor(c) : -1; }); return { k, z, st: arr(o.st).slice(0, MAXST).map((q): Stamp => { const s = obj(q); return { x: num(s.x), y: num(s.y), s: Math.min(5, Math.max(0, Math.floor(num(s.s)))), c: Math.max(0, Math.floor(num(s.c))) }; }) }; }
export function readSave(raw: unknown): CarouselSave {
  const o = obj(raw), done: CarouselSave['done'] = {}, figs: CarouselSave['figs'] = {}, ids = new Set(LEVELS.map((l) => l.id)); for (const [k, v] of Object.entries(obj(o.done))) if (ids.has(k)) done[k] = { s: Math.min(3, Math.max(1, num(obj(v).s, 1))), w: arr(obj(v).w).filter((q): q is string => typeof q === 'string').slice(0, 12) };
  for (const [k, v] of Object.entries(obj(o.figs))) if (kind(k)) { const p = painted(k, v); if (p) figs[k] = p; }
  const order = [...new Set(arr(o.order).filter(kind))].filter((k) => figs[k]); for (const k of KINDS) if (figs[k] && !order.includes(k)) order.push(k); const f = obj(o.free);
  const free: FreeSave | null = Array.isArray(f.ax) ? { ax: f.ax.slice(0, 30).map((q) => { const a = obj(q); return { x: num(a.x), y: num(a.y), g: typeof a.g === 'string' && isCog(a.g) ? a.g : undefined, m: typeof a.m === 'string' && isCam(a.m) ? a.m : undefined }; }), belts: arr(f.belts).slice(0, 6).flatMap((q): [number, number, number][] => { const a = arr(q).map((e) => num(e, -1)); return a.length === 3 ? [[a[0], a[1], a[2]]] : []; }), riders: arr(f.riders).filter(kind).slice(0, 3) } : null;
  const s: CarouselSave = { v: 1, done, figs, order, boxes: [...new Set(arr(o.boxes).map((q) => num(q, -1)).filter((q) => q >= 0 && q < 8))], rides: num(o.rides), flew: num(o.flew), tune: Math.min(2, Math.max(0, Math.floor(num(o.tune)))), free, fair: { figures: [], lights: 0 } }; s.fair = fairOf(s); return s;
}
/** what the square shows: the player's figures and as many lights as there are repaired mechanisms */
const fairOf = (s: CarouselSave): CarouselSave['fair'] => ({ figures: s.order.slice(-MAX.figures).map((k) => { const p = s.figs[k]!, d = defaults(k); return { k, c: p.z[0] < 0 ? 0xb88654 : p.z[0], d: p.z[2] < 0 ? d[2] : p.z[2] }; }), lights: Math.min(1, Object.keys(s.done).length / LEVELS.length) });
export const load = (): CarouselSave => readSave(store.chore('carousel').state);
export const save = (s: CarouselSave): void => { s.fair = fairOf(s); store.setChoreState('carousel', s); };
export const starsOf = (q: number): 1 | 2 | 3 => (q >= 0.8 ? 3 : q >= 0.5 ? 2 : 1);

/** the figure that waits in the store: found under the floor, not painted yet */
export const waiting = (s: CarouselSave): FigureKind | null => { for (const l of LEVELS) if (l.gives && s.done[l.id] && !s.figs[l.gives]) return l.gives; return null; };
/** a mechanism opens when the one before is done; the last one needs all eight figures as well */
export const open = (s: CarouselSave, i: number): boolean => i === 0 || (!!s.done[LEVELS[i - 1].id] && (LEVELS[i].id !== 'moon' || s.order.length >= 8));
export const nextLevel = (s: CarouselSave): number => { const i = LEVELS.findIndex((l, j) => !s.done[l.id] && open(s, j)); return i; };
export const canFly = (s: CarouselSave): boolean => !!s.done.moon;
export const canBuild = (s: CarouselSave): boolean => !!s.done.sleigh;
/** figures the level needs but that are not painted yet */
export const missing = (s: CarouselSave, i: number): FigureKind | null => { for (const r of Object.values(LEVELS[i].riders)) if (r && !s.figs[r.k]) return r.k; return null; };
/** pots: six at first, two more after every second figure */
export const PAINTS: readonly number[] = [0xd0342c, 0xf6ead2, 0xf2b33d, 0x2c62b8, 0x2f8458, 0x4a2a30, 0xe8722a, 0xe88aa0, 0x33a0a4, 0x7a3a9a, 0xa8d0f0, 0x9a5a34, 0x9acb52, 0x7a1f38, 0x22284e, 0xc9ccd8];
export const paints = (s: CarouselSave): number[] => PAINTS.slice(0, Math.min(PAINTS.length, 8 + s.order.length * 2)) as number[];
export const stamps = (s: CarouselSave): number => Math.min(6, 2 + s.order.length);
