/** Who comes, what they want, the places of the hut, the nights, the save. Pure: no Phaser here. */
export type Room = 'attic' | 'up' | 'hall' | 'cellar';
export type Up = 'bunk' | 'stove2' | 'sky' | 'phone' | 'pot' | 'plaid' | 'lamp';
export const UPS: readonly Up[] = ['bunk', 'plaid', 'pot', 'stove2', 'sky', 'phone', 'lamp'];
export interface Spot { id: string; room: Room; x: number; y: number; kind: 'lie' | 'sit'; /** warmth 0…3 with 1, 2, 3 logs in the stove */ t: [number, number, number]; need?: Up; /** where the feet point */ dir: 1 | -1 }
/** House coordinates: 720 × 1100. (x, y) = middle of the mattress / seat. */
export const SPOTS: readonly Spot[] = ([
  { id: 'hay', room: 'attic', x: 205, y: 312, kind: 'lie', t: [0, 0, 1] },
  { id: 'trunk', room: 'attic', x: 392, y: 292, kind: 'sit', t: [1, 2, 2] },
  { id: 'top', room: 'up', x: 156, y: 458, kind: 'lie', t: [1, 2, 2] },
  { id: 'low', room: 'up', x: 156, y: 584, kind: 'lie', t: [0, 1, 1] },
  { id: 'chair', room: 'up', x: 372, y: 572, kind: 'sit', t: [0, 1, 1] },
  { id: 'top2', room: 'up', x: 582, y: 458, kind: 'lie', t: [1, 2, 2], need: 'bunk' },
  { id: 'low2', room: 'up', x: 582, y: 584, kind: 'lie', t: [0, 1, 1], need: 'bunk' },
  { id: 'stove', room: 'hall', x: 345, y: 742, kind: 'lie', t: [2, 3, 3] },
  { id: 'bench', room: 'hall', x: 96, y: 852, kind: 'sit', t: [1, 1, 2] },
  { id: 'warm', room: 'hall', x: 192, y: 852, kind: 'sit', t: [1, 2, 3] },
  { id: 'straw', room: 'cellar', x: 180, y: 1064, kind: 'lie', t: [0, 0, 0] },
  { id: 'barrel', room: 'cellar', x: 392, y: 1036, kind: 'sit', t: [0, 0, 0] },
] as Omit<Spot, 'dir'>[]).map((s) => ({ ...s, dir: s.need ? -1 : 1 }));
export const spotOf = (id: string): Spot => SPOTS.find((s) => s.id === id)!;
export const FLOOR: Record<Room, number> = { attic: 330, up: 612, hall: 900, cellar: 1082 };
export const roomAt = (y: number): Room => (y < 338 ? 'attic' : y < 622 ? 'up' : y < 912 ? 'hall' : 'cellar');

export type Wish = 'warm' | 'cool' | 'quiet' | 'low' | 'high' | 'lie' | 'story' | 'lull' | 'company' | 'chair' | `not:${string}`;
export type Id = 'pasha' | 'granny' | 'timka' | 'potap' | 'dog' | 'gosha' | 'olya' | 'goat' | 'arkady' | 'zina' | 'lev' | 'semyon' | 'valera' | 'nastya' | 'seva' | 'aida' | 'makar' | 'moroz';
export interface GuestDef { id: Id; wish: Wish[]; /** 2 = can hold a door alone */ arm: number; voice: number }
const g = (id: Id, voice: number, arm: number, ...wish: Wish[]): GuestDef => ({ id, wish, arm, voice });
export const GUESTS: readonly GuestDef[] = [
  g('pasha', 0.8, 2, 'warm', 'lie'), g('granny', 1.25, 1, 'warm'), g('timka', 1.8, 1, 'story'), g('potap', 0.55, 2, 'lie'), g('dog', 0.9, 1, 'company'),
  g('gosha', 1.05, 1, 'company'), g('olya', 1.45, 1, 'warm', 'lull'), g('goat', 1.6, 1, 'cool'), g('arkady', 0.85, 1, 'low', 'warm'), g('zina', 1.35, 1, 'high', 'quiet'),
  g('lev', 0.95, 1, 'warm', 'not:semyon'), g('semyon', 0.75, 1, 'lie', 'not:lev'), g('valera', 0.7, 2, 'cool'), g('nastya', 1.6, 1, 'high', 'company'), g('seva', 1.15, 1, 'company'),
  g('aida', 1.3, 1, 'warm', 'quiet'), g('makar', 0.65, 1, 'chair'), g('moroz', 0.5, 2, 'cool', 'company'),
];
export const guest = (id: string): GuestDef => GUESTS.find((q) => q.id === id)!;
export const RARE: readonly Id[] = ['makar', 'moroz'];

/** Two who have something to tell each other. Both must be content in one room; `soup`: both must have eaten */
export interface Secret { id: string; a: Id; b: Id; soup?: boolean }
export const SECRETS: readonly Secret[] = [
  { id: 'dogboy', a: 'timka', b: 'dog' }, { id: 'song', a: 'gosha', b: 'goat' }, { id: 'height', a: 'arkady', b: 'pasha' }, { id: 'map', a: 'lev', b: 'semyon', soup: true }, { id: 'duet', a: 'aida', b: 'gosha' },
  { id: 'snore', a: 'olya', b: 'potap' }, { id: 'star', a: 'zina', b: 'nastya' }, { id: 'walk', a: 'seva', b: 'granny' }, { id: 'pipe', a: 'makar', b: 'granny' }, { id: 'ice', a: 'moroz', b: 'valera' },
];

export type Step = { k: 'come' | 'lost'; who: Id[] } | { k: 'wind' | 'door' | 'feast' };
const come = (...who: Id[]): Step => ({ k: 'come', who }), lost = (...who: Id[]): Step => ({ k: 'lost', who }), wind: Step = { k: 'wind' }, door: Step = { k: 'door' };
export interface NightDef { id: string; steps: Step[] }
/** told once in this order; then `anyNight` */
export const NIGHTS: readonly NightDef[] = [
  { id: 'first', steps: [come('pasha'), come('granny'), come('timka'), wind, lost('potap', 'dog')] },
  { id: 'song', steps: [come('gosha'), come('olya'), come('goat'), wind, lost('arkady', 'zina'), door] },
  { id: 'quarrel', steps: [come('lev'), come('semyon'), come('granny'), wind, come('valera'), lost('nastya', 'seva'), door] },
  { id: 'opera', steps: [come('aida'), come('gosha', 'pasha'), wind, come('potap'), lost('olya', 'goat'), door, come('zina')] },
  { id: 'eve', steps: [come('makar'), come('lev', 'semyon'), wind, come('granny'), lost('timka', 'dog'), come('seva'), { k: 'feast' }] },
  { id: 'sledge', steps: [come('valera'), come('arkady'), come('olya'), wind, lost('nastya', 'zina'), door, come('moroz')] },
];
export const everyone = (n: NightDef): Id[] => n.steps.flatMap((s) => ('who' in s ? s.who : []));

export interface Save { n: number; met: Record<string, number>; sec: string[]; up: Up[]; inv: Id | null; best: Record<string, number>; mountain: { guests: number; book: { ru: string; en: string }[] } }
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
export function readSave(raw: unknown): Save {
  const o = obj(raw), m = obj(o.mountain), met: Record<string, number> = {}, best: Record<string, number> = {};
  for (const q of GUESTS) { const v = num(obj(o.met)[q.id]); if (v) met[q.id] = v; }
  for (const [k, v] of Object.entries(obj(o.best))) best[k] = Math.min(3, num(v));
  return {
    n: num(o.n), met, best, sec: SECRETS.map((s) => s.id).filter((s) => arr(o.sec).includes(s)), up: UPS.filter((u) => arr(o.up).includes(u)), inv: GUESTS.some((q) => q.id === o.inv) ? (o.inv as Id) : null,
    mountain: { guests: Math.min(6, num(m.guests)), book: arr(m.book).map(obj).filter((q) => typeof q.ru === 'string' && typeof q.en === 'string').map((q) => ({ ru: String(q.ru), en: String(q.en) })).slice(-12) },
  };
}
export const starsOf = (q: number): 1 | 2 | 3 => (q >= 0.95 ? 3 : q >= 0.6 ? 2 : 1);
