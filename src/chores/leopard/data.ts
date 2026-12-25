import type { DayPhase } from '../../core/clock';
import type { Mood } from '../../mountain';

/** What grows on the wall between two shelves. */
export type LineKind = 'knobs' | 'tiny' | 'crack' | 'ice' | 'icicles' | 'chimney' | 'nest' | 'blank';
export type MomentId = 'blink' | 'fish' | 'cub' | 'paws' | 'pompom' | 'storm' | 'summit';
export interface WallDef {
  id: string; time: DayPhase; mood: Mood; stone: 'rock' | 'ice'; snow: number;
  /** pairs of lines, bottom to top */
  lines: [LineKind, LineKind][];
  /** 0 = still air; strength of the breaths */
  wind: number; snowfall: number; seed: number;
  moment: MomentId;
  /** after which section the camp with the moment is (default: at the very top) */
  camp?: number;
  /** she shows the way with her tail */
  guide?: boolean; cold?: number;
}
export const WALLS: WallDef[] = [
  { id: 'print', time: 'dusk', mood: 'rose', stone: 'rock', snow: 0.46, seed: 5, wind: 0, snowfall: 0.35, moment: 'blink', lines: [['knobs', 'knobs'], ['crack', 'knobs'], ['knobs', 'nest'], ['crack', 'icicles']] },
  { id: 'ice', time: 'day', mood: 'ice', stone: 'rock', snow: 0.62, seed: 11, wind: 0, snowfall: 0.4, moment: 'fish', lines: [['knobs', 'ice'], ['ice', 'tiny'], ['chimney', 'icicles'], ['ice', 'knobs'], ['crack', 'ice']] },
  { id: 'cub', time: 'dawn', mood: 'gold', stone: 'rock', snow: 0.5, seed: 23, wind: 0.6, snowfall: 0.4, moment: 'cub', camp: 3, lines: [['knobs', 'chimney'], ['icicles', 'crack'], ['nest', 'ice'], ['tiny', 'chimney'], ['knobs', 'icicles']] },
  { id: 'tail', time: 'dusk', mood: 'violet', stone: 'rock', snow: 0.55, seed: 31, wind: 1, snowfall: 0.6, moment: 'paws', guide: true, lines: [['knobs', 'crack'], ['ice', 'knobs'], ['tiny', 'icicles'], ['chimney', 'nest'], ['crack', 'ice']] },
  { id: 'pompom', time: 'night', mood: 'emerald', stone: 'ice', snow: 0.5, seed: 47, wind: 0.5, snowfall: 0.3, moment: 'pompom', lines: [['ice', 'crack'], ['icicles', 'ice'], ['nest', 'chimney'], ['ice', 'tiny'], ['icicles', 'knobs']] },
  { id: 'storm', time: 'night', mood: 'ice', stone: 'rock', snow: 0.8, seed: 58, wind: 1.5, snowfall: 1, moment: 'storm', camp: 3, cold: 1.35, lines: [['knobs', 'chimney'], ['crack', 'ice'], ['chimney', 'icicles'], ['blank', 'blank'], ['ice', 'knobs']] },
  { id: 'summit', time: 'night', mood: 'violet', stone: 'rock', snow: 0.55, seed: 71, wind: 0.8, snowfall: 0.5, moment: 'summit', guide: true, lines: [['knobs', 'ice'], ['crack', 'chimney'], ['icicles', 'nest'], ['ice', 'crack'], ['tiny', 'knobs'], ['ice', 'icicles']] },
];
export const GEAR = ['mittens', 'crampons', 'thermos', 'scarf', 'boots'] as const;
export type Gear = (typeof GEAR)[number];
/** gear comes one piece after each of the first walls */
export const gearAfter = (n: number): Gear | undefined => GEAR[n];
export const FINDS = ['feather', 'crystal', 'ring', 'cone', 'button', 'coin', 'bell', 'star', 'horn', 'compass', 'tin', 'whistle', 'acorn', 'key'] as const;
export type Find = (typeof FINDS)[number];

export interface Diary {
  v: 1;
  /** how many walls of the story are climbed (0…7) */
  done: number;
  /** wall id → bits: 1 = no falls, 2 = she was never scared, 4 = both finds taken on it */
  marks: Record<string, number>;
  finds: Partial<Record<Find, number>>;
  runs: number; free: number; best: number; taught: Record<string, 1>;
  /** small kindnesses beyond the story, 0…0.12 */
  kind: number; scarf?: number;
  mountain: { trust: number; scarf?: number };
}
const num = (v: unknown, a: number, b: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : a);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
export function readDiary(raw: unknown): Diary {
  const s = obj(raw), marks: Record<string, number> = {}, finds: Diary['finds'] = {}, taught: Record<string, 1> = {}, m = obj(s.marks), f = obj(s.finds);
  for (const w of WALLS) if (m[w.id]) marks[w.id] = Math.floor(num(m[w.id], 0, 7));
  for (const k of FINDS) if (f[k]) finds[k] = Math.floor(num(f[k], 0, 999));
  for (const k of Object.keys(obj(s.taught))) taught[k] = 1;
  const d: Diary = { v: 1, done: Math.floor(num(s.done, 0, WALLS.length)), marks, finds, taught, runs: Math.floor(num(s.runs, 0, 1e6)), free: Math.floor(num(s.free, 0, 1e6)), best: num(s.best, 0, 1), kind: num(s.kind, 0, 0.12), mountain: { trust: 0 } };
  if (typeof s.scarf === 'number') d.scarf = Math.floor(num(s.scarf, 0, 0xffffff));
  d.mountain = { trust: trustOf(d) }; if (d.scarf !== undefined) d.mountain.scarf = d.scarf;
  return d;
}
/** the lobby shows her eyes below 0.2, head and tail below 0.6, all of her after; she purrs from 0.7 */
const STORY = [0, 0.14, 0.26, 0.45, 0.6, 0.72, 0.84, 1];
export const trustOf = (d: Pick<Diary, 'done' | 'kind'>): number => Math.min(1, STORY[d.done] + (d.done < WALLS.length ? d.kind * 0.5 : 0));
export const hasGear = (d: Diary, g: Gear): boolean => d.done > GEAR.indexOf(g);
export interface RunStats { falls: number; scares: number; finds: Find[]; followed: number; holds: number; kind: number }
export const qualityOf = (r: RunStats): number => Math.max(0.3, Math.min(1, 1 - Math.max(0, r.falls - 1) * 0.12 - r.scares * 0.1 + r.finds.length * 0.06 + r.kind * 0.05));
export const starsOf = (q: number): 1 | 2 | 3 => (q >= 0.8 ? 3 : q >= 0.5 ? 2 : 1);
/** the wall of the day: its own seed, weather and mix of lines */
export function freeWall(day: number, n: number): WallDef {
  let s = (day * 7919 + n * 104729 + 17) >>> 0; const r = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296), pick = <T>(a: readonly T[]): T => a[Math.floor(r() * a.length)];
  const kinds: LineKind[] = ['knobs', 'crack', 'ice', 'icicles', 'chimney', 'nest', 'tiny'], safe: LineKind[] = ['knobs', 'crack', 'chimney', 'nest'], lines: [LineKind, LineKind][] = [];
  for (let i = 0; i < 5; i++) { const a = pick(safe); let b = pick(kinds); if (b === a) b = a === 'knobs' ? 'ice' : 'knobs'; lines.push(r() < 0.5 ? [a, b] : [b, a]); }
  return { id: 'free', time: pick(['night', 'dusk', 'dawn', 'day'] as const), mood: pick(['emerald', 'rose', 'violet', 'gold', 'ice'] as const), stone: r() < 0.3 ? 'ice' : 'rock', snow: 0.45 + r() * 0.3, lines, wind: r() < 0.4 ? 0 : 0.5 + r(), snowfall: 0.2 + r() * 0.6, seed: 100 + Math.floor(r() * 900), moment: pick(['blink', 'fish', 'paws', 'pompom'] as const), guide: r() < 0.5 };
}
