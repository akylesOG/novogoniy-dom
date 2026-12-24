import type { FairOrnament } from '../../fair/living';
import { store } from '../../core/save';
import { MAX } from '../../fair/living';
import type { Brush, Fam, Look, Orn } from './orn';
import { okOrn } from './orn';
import { clamp, type MouldId } from './sim';

/** Orders, what the workshop owns, and the save. */
export interface GlassSave { v: 1; made: number; broken: number; /** jars of broken glass */ shards: number; orn: Orn[]; fav: number | null; done: Record<string, number>; set: { ref: Look | null; n: number; id: number }; seen: Record<string, number>; best: number; fair: { ornaments: FairOrnament[] } }
export const CAB = 24, SET = 3;
type Any = Record<string, unknown>;
const obj = (v: unknown): Any => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Any) : {}), int = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
export function readSave(raw: unknown): GlassSave {
  const o = obj(raw), s = obj(o.set), orn = (Array.isArray(o.orn) ? o.orn : []).filter(okOrn).slice(-CAB), f = obj(o.fair).ornaments;
  return { v: 1, made: int(o.made), broken: int(o.broken), shards: int(o.shards), orn, fav: typeof o.fav === 'number' ? o.fav : null, done: { ...(obj(o.done) as Record<string, number>) }, set: { ref: s.ref && typeof (s.ref as Look).asp === 'number' ? (s.ref as Look) : null, n: int(s.n), id: int(s.id) }, seen: { ...(obj(o.seen) as Record<string, number>) }, best: typeof o.best === 'number' ? o.best : 0, fair: { ornaments: (Array.isArray(f) ? (f as FairOrnament[]) : []).slice(-MAX.ornaments) } };
}
export const load = (): GlassSave => readSave(store.chore('glass').state);
export const save = (s: GlassSave): void => store.setChoreState('glass', s);

// ───────────── what is on the bench after n finished pieces ─────────────
export type Gift = { at: number; k: string };
/** one new thing after almost every piece */
export const GIFTS: Gift[] = [{ at: 1, k: 'tongs' }, { at: 2, k: 'glit' }, { at: 3, k: 'ribs' }, { at: 4, k: 'comb' }, { at: 5, k: 'violet' }, { at: 6, k: 'wheel' }, { at: 7, k: 'onion' }, { at: 8, k: 'night' }, { at: 9, k: 'dark' }, { at: 10, k: 'snow' }, { at: 11, k: 'teal' }, { at: 13, k: 'cone' }, { at: 15, k: 'pink' }, { at: 17, k: 'bell' }, { at: 20, k: 'star' }];
export const has = (s: GlassSave, k: string): boolean => s.made >= (GIFTS.find((g) => g.k === k)?.at ?? 0);
export const gift = (made: number): string | undefined => GIFTS.find((g) => g.at === made)?.k;
export const moulds = (s: GlassSave): MouldId[] => (['ribs', 'onion', 'snow', 'cone', 'bell'] as MouldId[]).filter((k) => has(s, k));
export const lacquers = (s: GlassSave): number[] => [0, 1, 2, 3, ...(has(s, 'violet') ? [4] : []), ...(has(s, 'teal') ? [5] : []), ...(has(s, 'pink') ? [6] : []), ...(s.done.lunar ? [7] : [])];
export const enamels = (s: GlassSave): number[] => [0, 1, 2, 3, 4, ...(has(s, 'dark') ? [5] : []), ...(has(s, 'pink') ? [6] : []), ...(has(s, 'teal') ? [7] : [])];
export const brushes = (s: GlassSave): Brush[] => ['thin', 'broad', 'dots', ...(has(s, 'comb') ? ['comb' as Brush] : []), ...(has(s, 'glit') ? ['varn' as Brush, 'glit' as Brush] : []), 'rag'];
export const wheels = (s: GlassSave): number[] => [1, ...(has(s, 'wheel') ? [6] : []), ...(has(s, 'star') ? [12] : [])];

// ───────────── orders ─────────────
export interface Order { id: string; who: string; night?: boolean; /** after how many pieces they come */ from: number; like: (k: Look, s: GlassSave) => [number, number][] }
/** 1 inside a…b, falling to 0 over `soft` outside */
const inn = (v: number, a: number, b: number, soft: number): number => clamp(1 - Math.max(a - v, v - b, 0) / soft), min1 = (v: number, a: number): number => clamp(v / a);
const hue = (k: Look, ...f: Fam[]): number => clamp(f.reduce((s, q) => s + (k.dye[q] ?? 0) * 1.7 + Math.min(0.7, (k.paint[q] ?? 0) * 0.35), 0));
export const alike = (a: Look, b: Look): number => { const fam = (k: Look): string => Object.entries(k.dye).sort((x, y) => y[1] - x[1])[0]?.[0] ?? (k.silver > 0.5 ? 'silver' : 'clear'); return 0.34 * inn(b.asp / a.asp, 0.86, 1.16, 0.6) + 0.2 * inn(b.R / a.R, 0.82, 1.2, 0.6) + 0.26 * (fam(a) === fam(b) ? 1 : 0.15) + 0.1 * (a.bulges === b.bulges ? 1 : 0) + 0.1 * (Math.sign(a.rings) === Math.sign(b.rings) && Math.sign(a.waves) === Math.sign(b.waves) ? 1 : 0.3); };
export const ORDERS: Order[] = [
  { id: 'granny', who: 'granny', from: 0, like: (k) => [[3, inn(k.asp, 1.5, 3.6, 0.6)], [2, Math.max(hue(k, 'blue'), k.silver * 0.7)], [2, min1(k.rings, 1)]] },
  { id: 'cat', who: 'girl', from: 0, like: (k) => [[3, inn(k.asp, 0.75, 1.25, 0.5)], [2, hue(k, 'gold')], [2, min1(k.rings + k.waves + k.strokes * 0.3, 2)]] },
  { id: 'crooked', who: 'painter', from: 0, like: (k) => [[4, min1(k.crook, 0.32)], [1, min1(k.strokes, 2)]] },
  { id: 'horse', who: 'coachman', from: 1, like: (k) => [[3, min1(k.R, 122)], [3, hue(k, 'red')]] },
  { id: 'planet', who: 'student', from: 1, like: (k) => [[2, inn(k.asp, 0.7, 1.2, 0.4)], [4, min1(k.rings, 3)], [1, min1(k.ringCols, 2)]] },
  { id: 'waltz', who: 'organist', from: 2, like: (k) => [[4, min1(k.waves, 3)], [2, k.silver]] },
  { id: 'icicle', who: 'postman', from: 2, like: (k) => [[4, min1(k.asp - 1, 1.6)], [2, Math.max(clamp(1 - k.dyed), hue(k, 'blue', 'teal', 'moon'))]] },
  { id: 'float', who: 'fisher', from: 3, like: (k) => [[2, hue(k, 'red')], [2, min1((k.paint.white ?? 0) + (k.silver > 0.5 && k.dyed < 0.75 ? 1 : 0), 0.9)], [2, inn(k.asp, 1.15, 2.6, 0.5)]] },
  { id: 'dazzle', who: 'lady', from: 3, like: (k) => [[4, min1(k.glit, 0.3)], [2, k.silver]] },
  { id: 'bun', who: 'baker', from: 4, like: (k) => [[4, inn(k.asp, 0.3, 0.84, 0.35)], [2, hue(k, 'gold', 'white')]] },
  { id: 'snowman', who: 'boy', from: 4, like: (k) => [[4, k.bulges >= 2 ? 1 : 0.15], [2, clamp(k.silver * (1 - k.dyed) + hue(k, 'white'))]] },
  { id: 'theatre', who: 'director', from: 2, like: (k, s) => (s.set.ref ? [[1, alike(s.set.ref, k)]] : [[2, min1(k.strokes, 2)], [1, clamp(k.silver + k.dyed)], [2, 0.9]]) },
  { id: 'sunset', who: 'lady2', from: 5, like: (k) => [[3, min1(Object.values(k.dye).filter((v) => v > 0.12).length + Math.max(0, k.ombre) * 0.8, 2)], [2, k.silver]] },
  { id: 'domovoi', who: 'domovoi', night: true, from: 0, like: (k) => [[4, inn(k.R, 20, 62, 40)], [2, min1(k.glit + k.strokes * 0.06, 0.22)]] },
  { id: 'lamp', who: 'lamplighter', night: true, from: 0, like: (k) => [[3, clamp(1 - k.silver * 1.2)], [2, hue(k, 'gold')], [2, min1(k.R, 95)]] },
  { id: 'lunar', who: 'astronomer', night: true, from: 0, like: (k) => [[3, inn(k.asp, 0.8, 1.2, 0.4)], [3, k.silver * clamp(1.2 - k.dyed)], [2, min1(k.dots, 1)]] },
  { id: 'frost', who: 'stranger', night: true, from: 0, like: (k) => [[3, min1(k.asp, 1.9)], [2, hue(k, 'blue', 'teal')], [2, min1(k.ombre, 0.35)], [1, min1(k.glit, 0.1)]] },
];
export const orderScore = (o: Order, k: Look, s: GlassSave): number => { let a = 0, w = 0; for (const [q, v] of o.like(k, s)) { a += q * clamp(v); w += q; } return a / w; };
/** what any master looks at: is it a decent size, is there something on it */
export const craft = (k: Look): number => clamp(0.34 + 0.16 * clamp((k.R - 34) / 36) + 0.18 * Math.max(k.silver, k.dyed) + 0.2 * clamp((k.strokes + (k.glit > 0.04 ? 1.5 : 0) + (k.ribs ? 1 : 0)) / 3) + 0.14 * clamp((k.rings + k.waves + k.petals + k.dots + k.ombre + (k.glit > 0.1 ? 1 : 0)) / 2));
export const quality = (k: Look, o: Order | null, s: GlassSave): number => (o ? 0.32 * craft(k) + 0.68 * orderScore(o, k, s) : craft(k));
export const starsOf = (q: number): 1 | 2 | 3 => (q >= 0.74 ? 3 : q >= 0.46 ? 2 : 1);
/** three people at the counter; a night guest joins them now and then */
export function visitors(s: GlassSave, seed: number, force?: string): Order[] {
  let x = seed * 9301 + 49297; const rnd = (): number => (x = (x * 9301 + 49297) % 233280) / 233280; for (let i = 0; i < 5; i++) rnd();
  const pool = ORDERS.filter((o) => !o.night && o.from <= s.made).map((o) => ({ o, w: (s.done[o.id] ? 0.45 / s.done[o.id] : 1) * (o.id === 'theatre' && s.set.ref ? 3 : 1) * (0.35 + rnd()) })).sort((a, b) => b.w - a.w).map((q) => q.o), out = s.made === 0 ? ['cat', 'granny', 'crooked'].map((id) => ORDERS.find((o) => o.id === id)!) : pool.slice(0, 3);
  if (has(s, 'night') && s.made % 3 === 2) { const n = ORDERS.filter((o) => o.night).sort((a, b) => (s.done[a.id] ?? 0) - (s.done[b.id] ?? 0) + (rnd() - 0.5) * 0.5); out[1] = n[0]; } const f = ORDERS.find((o) => o.id === force); if (f && !out.includes(f)) out[0] = f; return out;
}
