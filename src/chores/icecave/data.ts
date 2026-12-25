import type { GemKind } from './optics';
import { KITS, type SleeperKind } from './rooms';

/** What is remembered between visits. No Phaser here. */
export type IceCreature = 'hare' | 'fox' | 'owl' | 'deer' | 'bear' | 'fish' | 'bird';
export interface GrottoGem { k: GemKind; x: number; y: number; a: number; fog: number }
export interface CaveSave {
  /** best stars of the five halls */ halls: number[]; /** crystals found: 0…14 one in every room, 15…20 from the nameless grottoes */ gems: number[]; /** letters read, 0…4 */ notes: number[]; /** who woke, how often */ woke: Partial<Record<SleeperKind, number>>;
  /** nameless grottoes passed */ deep: number; plays: number; grotto?: { gems: GrottoGem[]; src: number; mood: number }; mountain: { light: number; creatures: IceCreature[] };
}
type Any = Record<string, unknown>;
const obj = (v: unknown): Any => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Any) : {}), fin = (v: unknown, a: number, b: number, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : d), int = (v: unknown, max: number): number => Math.floor(fin(v, 0, max, 0)), set = (v: unknown, max: number): number[] => (Array.isArray(v) ? [...new Set(v.filter((q): q is number => Number.isInteger(q) && q >= 0 && q < max))] : []);
export const CRYSTALS = 21, NOTES = 5, KINDS: SleeperKind[] = ['icefall', 'hare', 'dragonfly', 'fox', 'bird', 'owl', 'pipe', 'bat', 'deer', 'organ', 'fish', 'bear', 'mammoth', 'flower', 'star'];
const GK: readonly string[] = ['mirror', 'wedge', 'prism', 'heart', 'drop'];
export function readSave(raw: unknown): CaveSave {
  const s = obj(raw), h = Array.isArray(s.halls) ? s.halls : [], w = obj(s.woke), m = obj(s.mountain), g = obj(s.grotto), out: CaveSave = { halls: [0, 1, 2, 3, 4].map((i) => int(h[i], 3)), gems: set(s.gems, CRYSTALS), notes: set(s.notes, NOTES), woke: {}, deep: int(s.deep, 99999), plays: int(s.plays, 99999), mountain: { light: fin(m.light, 0, 1, 0), creatures: Array.isArray(m.creatures) ? KITS.filter((k) => (m.creatures as unknown[]).includes(k)) as IceCreature[] : [] } };
  for (const k of KINDS) if (int(w[k], 999)) out.woke[k] = int(w[k], 999);
  if (Array.isArray(g.gems)) out.grotto = { src: fin(g.src, 80, 640, 360), mood: int(g.mood, 4), gems: g.gems.map(obj).filter((q) => GK.includes(q.k as string)).slice(0, 9).map((q) => ({ k: q.k as GemKind, x: fin(q.x, 60, 660, 360), y: fin(q.y, 0, 1, 0.5), a: fin(q.a, -20, 20, 0), fog: int(q.fog, 1) })) };
  return out;
}
export const DEEP = 5, GROTTO = 6;
/** a hall opens after the one above it; the nameless grottoes after the second; the free grotto after the first */
export const isOpen = (s: CaveSave, i: number): boolean => (i === 0 ? true : i === DEEP ? s.halls[1] > 0 : i === GROTTO ? s.halls[0] > 0 : s.halls[i - 1] > 0);
export const starsOf = (q: number): 1 | 2 | 3 => (q >= 0.86 ? 3 : q >= 0.55 ? 2 : 1);
/** everybody wakes sooner or later; the crystals in the walls make the difference */
export const qualityOf = (found: number, rooms: number): number => Math.min(1, 0.6 + 0.4 * (found / Math.max(1, rooms - (rooms > 2 ? 1 : 0))));
/** how much of the mountain is awake */
export const lightOf = (s: CaveSave): number => Math.min(1, s.halls.filter((q) => q > 0).length * 0.17 + s.gems.length * 0.0072);
export const found = (s: CaveSave): number => s.gems.length + s.notes.length + Object.keys(s.woke).length;
export const ALL_FOUND = CRYSTALS + NOTES + KINDS.length;
/** crystals of the free grotto: what the hands have already learned */
export const gemsOf = (s: CaveSave): GemKind[] => ['mirror', ...(s.halls[1] ? ['wedge'] : []), ...(s.halls[2] ? ['drop'] : []), ...(s.halls[3] ? ['prism'] : []), ...(s.halls[4] ? ['heart'] : [])] as GemKind[];
