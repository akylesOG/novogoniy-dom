import { DISTRICTS, LEVELS, type District } from './levels';
import type { Kind, LevelDef } from './sim';

/** Saved state. Every field may be missing: old or damaged saves load as a fresh night. m[level id] = bit 1 delivered, 2 thrifty, 4 star or quiet, 8 the hidden window */
export interface Save { v: 1; m: Record<string, number>; flights: number; best: number; fair: { windows: number } }
export const BIT = { gift: 1, thrift: 2, wish: 4, secret: 8 } as const;
const num = (v: unknown, hi: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(0, Math.floor(v))) : 0);
export function load(raw: unknown): Save {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof Save, unknown>>, src = (r.m && typeof r.m === 'object' ? r.m : {}) as Record<string, unknown>, m: Save['m'] = {};
  for (const l of LEVELS) { const b = num(src[l.id], 15); if (b) m[l.id] = b; }
  const s: Save = { v: 1, m, flights: num(r.flights, 9999), best: num(r.best, 99999), fair: { windows: 0 } }; s.fair.windows = lit(s); return s;
}
export const has = (s: Save, id: string, b: number): boolean => !!((s.m[id] ?? 0) & b);
export const lit = (s: Save): number => LEVELS.filter((l) => has(s, l.id, BIT.gift)).length;
export const medals = (s: Save): number => LEVELS.reduce((n, l) => n + [1, 2, 4].filter((b) => has(s, l.id, b)).length, 0);
export const cleared = (s: Save, d: District): boolean => d.levels.every((l) => has(s, l.id, BIT.gift));
export const unlocked = (s: Save, i: number): boolean => i === 0 || cleared(s, DISTRICTS[i - 1]);
export const allLit = (s: Save): boolean => lit(s) === LEVELS.length;
/** frost the player may use: a district brings its own kind along */
export function kindsFor(s: Save, district: number): Kind[] { return DISTRICTS.flatMap((d, i) => (d.kind && (i <= district || unlocked(s, i)) ? [d.kind] : [])); }
export const firstOpen = (s: Save): number => { const i = DISTRICTS.findIndex((d) => !cleared(s, d)); return i < 0 ? DISTRICTS.length - 1 : i; };
/** how good a crossing was, 0…1 */
export const worth = (bits: number): number => (bits & 1 ? 0.5 : 0) + (bits & 2 ? 0.25 : 0) + (bits & 4 ? 0.25 : 0);
export const seedOf = (l: LevelDef): number => LEVELS.indexOf(l) + 1;
