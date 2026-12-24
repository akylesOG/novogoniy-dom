import { ALL_DRUMS, KEYS, LOST, ownDrum, DRUMS, newTune, SCALES, START, toFair, type Drum, type OwnTune, type Pin } from './music';
import type { Stop } from './voice';
import type { FairTune } from '../../fair';

/** What the organ remembers. Every field may be missing or broken in an old save. */
export const GOODS = [{ id: 'dancer', price: 15 }, { id: 'piccolo', price: 25 }, { id: 'bear', price: 30 }, { id: 'bells', price: 40 }, { id: 'lights', price: 45 }, { id: 'hussar', price: 50 }, { id: 'goose', price: 60 }, { id: 'ringer', price: 70 }] as const;
export type Good = (typeof GOODS)[number]['id'];
export const FIGURES = ['dancer', 'bear', 'hussar', 'goose', 'ringer'] as const;
export type FigureId = (typeof FIGURES)[number];
export interface OrganSave { v: 1; runs: number; kop: number; total: number; best: number; drums: string[]; goods: Good[]; friends: Record<string, number>; own: OwnTune[]; last: string; /** which drum plays in the square */ square: string; seen: Record<string, number>; fair: { tune: FairTune | null } }
type Any = Record<string, unknown>;
const obj = (v: unknown): Any => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Any) : {}), num = (v: unknown, d = 0, hi = 1e6): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(0, v)) : d), list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
function tune(v: unknown): OwnTune {
  const o = obj(v), t = newTune(Math.floor(num(o.scale, 0, SCALES.length - 1)), o.bar === 8 ? 8 : 6); t.bars = o.bars === 8 ? 8 : 4; if (!Array.isArray(o.pins)) return t; const n = t.bar * t.bars;
  t.pins = list(o.pins).flatMap((p): Pin[] => { const [s, k, l] = list(p).map(Number); return Number.isInteger(s) && s >= 0 && s < n && Number.isInteger(k) && k >= 0 && k < KEYS && l > 0 && l <= 8 ? [{ s, k, l }] : []; }).slice(0, 400); return t;
}
export function readSave(raw: unknown): OrganSave {
  const o = obj(raw), friends: Record<string, number> = {}, seen: Record<string, number> = {}; for (const [k, v] of Object.entries(obj(o.friends))) if (num(v)) friends[k] = Math.floor(num(v)); for (const [k, v] of Object.entries(obj(o.seen))) if (num(v)) seen[k] = num(v);
  const drums = [...new Set([...START, ...list(o.drums).filter((d): d is string => typeof d === 'string' && ALL_DRUMS.includes(d))])], own = [0, 1, 2].map((i) => tune(list(o.own)[i])), good = (v: unknown): v is string => typeof v === 'string' && (drums.includes(v) || /^own[0-2]$/.test(v)), f = obj(obj(o.fair).tune);
  return { v: 1, runs: num(o.runs), kop: Math.floor(num(o.kop)), total: Math.floor(num(o.total)), best: num(o.best, 0, 1), drums, goods: GOODS.map((g) => g.id).filter((g) => list(o.goods).includes(g)), friends, own, last: good(o.last) ? o.last : START[0], square: good(o.square) ? o.square : '', seen, fair: { tune: Array.isArray(f.n) ? (f as unknown as FairTune) : null } };
}
/** pins as short triples, so three long tunes stay small */
export const pack = (s: OrganSave): unknown => ({ ...s, own: s.own.map((t) => ({ ...t, pins: t.pins.map((p) => [p.s, p.k, p.l]) })) });
export const drumOf = (s: OrganSave, id: string): Drum => (id.startsWith('own') ? ownDrum(Number(id[3]), s.own[Number(id[3])]) : DRUMS[id] ?? DRUMS.augustin);
export const setSquare = (s: OrganSave, id: string): boolean => { const t = toFair(drumOf(s, id)); if (!t) return false; s.square = id; s.fair = { tune: t }; return true; };
export const lostDrum = (s: OrganSave) => LOST.find((q) => !s.drums.includes(q.id));
export const hasStop = (s: OrganSave, q: Stop): boolean => q === 'piccolo' || q === 'bells' ? s.goods.includes(q) : true;
export const starsOf = (q: number): 1 | 2 | 3 => (q >= 0.78 ? 3 : q >= 0.45 ? 2 : 1);
