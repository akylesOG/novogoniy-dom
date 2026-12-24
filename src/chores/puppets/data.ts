import { store } from '../../core/save';
import { ALL_ENDS, PLAYS } from './plays';
import type { Who } from './sim';

export interface PupSave { v: 1; shows: number; ends: string[]; stars: Record<string, number>; who: Who; seen: string[]; fair: { posters: number[]; crowd: number } }
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const list = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
const KNOWN = new Set(ALL_ENDS.map(([p, e]) => `${p}.${e}`));
/** the puppets you may put on your hand, and how many endings they cost */
export const CAST: readonly [Who, number][] = [['P', 0], ['G', 3], ['X', 7], ['B', 12], ['M', 18]];
/** shows needed before a playbill is hung out */
export const NEED: Record<string, number> = { fir: 0, ded: 1, doc: 3, star: 5, gala: 7 };
/** which of the kit's four prints each play hangs out: fir, moon, flower, comet */
export const PRINT: Record<string, number> = { fir: 2, ded: 1, doc: 3, star: 0 };
export function readSave(raw: unknown): PupSave {
  const s = obj(raw), st = obj(s.stars), ends = [...new Set(list(s.ends))].filter((e) => KNOWN.has(e)), shows = typeof s.shows === 'number' && s.shows >= 0 ? Math.floor(s.shows) : 0, who = CAST.find(([w, n]) => w === s.who && ends.length >= n)?.[0] ?? 'P';
  const stars: Record<string, number> = {}; for (const k of Object.keys(NEED)) { const n = st[k]; if (typeof n === 'number' && n >= 1 && n <= 3) stars[k] = Math.floor(n); } const out: PupSave = { v: 1, shows, ends, stars, who, seen: list(s.seen), fair: { posters: [], crowd: 0 } }; refresh(out); return out;
}
export const load = (): PupSave => readSave(store.chore('puppets').state);
export const refresh = (s: PupSave): void => { s.fair = { posters: PLAYS.flatMap((p) => (s.ends.some((e) => e.startsWith(p.id + '.')) ? [PRINT[p.id]] : [])), crowd: Math.min(1, s.shows / 12) }; };
export const save = (s: PupSave): void => { refresh(s); store.setChoreState('puppets', s); };
export const open = (s: PupSave, id: string): boolean => s.shows >= (NEED[id] ?? 0);
export const has = (s: PupSave, w: Who): boolean => s.ends.length >= (CAST.find(([c]) => c === w)?.[1] ?? 99);
/** people in front of the booth */
export const audience = (s: PupSave): number => Math.min(12, 6 + s.shows);
/** what a finished show adds. Returns the news */
export function finish(s: PupSave, play: string, end: string, stars: number): { fresh: boolean; plays: string[]; who: Who[] } {
  const wasP = Object.keys(NEED).filter((p) => open(s, p)), wasW = CAST.filter(([w]) => has(s, w)).map(([w]) => w), k = `${play}.${end}`, fresh = !s.ends.includes(k); if (fresh) s.ends.push(k); s.shows++; s.stars[play] = Math.max(s.stars[play] ?? 0, stars); refresh(s);
  return { fresh, plays: Object.keys(NEED).filter((p) => open(s, p) && !wasP.includes(p)), who: CAST.map(([w]) => w).filter((w) => has(s, w) && !wasW.includes(w)) };
}
