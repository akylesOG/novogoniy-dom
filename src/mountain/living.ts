import { store } from '../core/save';
import { MOODS, type Mood } from './palette';
import type { BalloonPattern } from './props';

/**
 * THE LIVING MOUNTAIN — what the games leave behind up here.
 *
 * Contract: a mountain chore keeps these fields in its own saved state, under the key `mountain`:
 *     store.chore('<id>').state = { ...anything of your own, mountain: <the shape below> }
 * Save it through `this.complete(result, state)` or `store.setChoreState(id, state)`. Keep the old `mountain` data when you add to it.
 * The lobby only reads it through readLiving(), which drops everything malformed: a missing field simply shows nothing.
 * Colours are plain numbers (0xrrggbb). Keep it small: it lives in localStorage. Newest items LAST; only the last MAX are shown.
 */
export interface LivingState {
  /** aurora: the curtains the player painted; they hang in the sky of the lobby */
  aurora: { ribbons: SkyRibbon[] };
  /** icecave: how much of the cave is awake (0…1) and which creatures glow at its mouth */
  icecave: { light: number; creatures: IceCreature[] };
  /** balloon: the player's own balloon, and how many huts have received a present */
  balloon: { look: BalloonLook | null; huts: number };
  /** hut: guests at the window and by the wall (0…6), notes of the guestbook */
  hut: { guests: number; book: BookNote[] };
  /** leopard: trust 0…1 and the colour of a scarf, if he was given one */
  leopard: { trust: number; scarf: number | null };
  /** cablecar: cabins that run again, and garlands on the station (0…1) */
  cablecar: { cabins: CabinLook[]; lights: number };
}
/** p = x,y pairs of the hem from left to right, x and y 0…1 of the sky you painted on; m = mood; h = height of the rays, 1 = usual */
export interface SkyRibbon { p: number[]; m: Mood; h?: number }
export const CREATURES = ['hare', 'fox', 'owl', 'deer', 'bear', 'fish', 'bird'] as const;
export type IceCreature = (typeof CREATURES)[number];
/** c = envelope, d = second colour, p = pattern */
export interface BalloonLook { c: number; d?: number; p?: BalloonPattern }
/** a line in the guestbook, in both languages, at most 90 characters each */
export interface BookNote { ru: string; en: string }
/** c = lacquer, dress = garland 0…1, gifts = presents on the roof, folk = passengers 0…3 */
export interface CabinLook { c: number; dress?: number; gifts?: boolean; folk?: number }
export type MountainChoreId = keyof LivingState;

export const MAX = { ribbons: 5, points: 24, creatures: 7, huts: 8, guests: 6, notes: 12, cabins: 3 } as const;
const PATS: readonly string[] = ['gores', 'stars', 'zigzag', 'snow', 'plain'];

type Any = Record<string, unknown>;
const obj = (v: unknown): Any => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Any) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const ok = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const col = (v: unknown): number | undefined => (ok(v) && v >= 0 && v <= 0xffffff ? Math.floor(v) : undefined);
const num = (v: unknown, a: number, b: number, d: number): number => (ok(v) ? Math.min(b, Math.max(a, v)) : d);
const str = (v: unknown): string => (typeof v === 'string' ? v.trim().slice(0, 90) : '');

/** Checks one chore's `mountain` data field by field. Never throws. */
export function parseLiving(raw: Partial<Record<MountainChoreId, unknown>>): LivingState {
  const a = obj(raw.aurora), i = obj(raw.icecave), b = obj(raw.balloon), h = obj(raw.hut), l = obj(raw.leopard), c = obj(raw.cablecar), lk = obj(b.look), bc = col(lk.c);
  const ribbons = arr(a.ribbons).flatMap((v): SkyRibbon[] => { const q = obj(v), p = arr(q.p), m = typeof q.m === 'string' && Object.hasOwn(MOODS, q.m) ? (q.m as Mood) : undefined; if (!m || p.length < 4 || !p.every(ok)) return []; return [{ p: p.slice(0, (p.length >> 1) * 2).slice(0, MAX.points * 2).map((z) => num(z, 0, 1, 0)), m, h: num(q.h, 0.3, 1.6, 1) }]; }).slice(-MAX.ribbons);
  return {
    aurora: { ribbons },
    icecave: { light: num(i.light, 0, 1, 0), creatures: [...new Set(arr(i.creatures).filter((q): q is IceCreature => (CREATURES as readonly unknown[]).includes(q)))] },
    balloon: { look: bc === undefined ? null : { c: bc, d: col(lk.d), p: PATS.includes(lk.p as string) ? (lk.p as BalloonPattern) : undefined }, huts: Math.floor(num(b.huts, 0, MAX.huts, 0)) },
    hut: { guests: Math.floor(num(h.guests, 0, MAX.guests, 0)), book: arr(h.book).flatMap((v): BookNote[] => { const q = obj(v), ru = str(q.ru), en = str(q.en); return ru || en ? [{ ru: ru || en, en: en || ru }] : []; }).slice(-MAX.notes) },
    leopard: { trust: num(l.trust, 0, 1, 0), scarf: col(l.scarf) ?? null },
    cablecar: { cabins: arr(c.cabins).flatMap((v): CabinLook[] => { const q = obj(v), k = col(q.c); return k === undefined ? [] : [{ c: k, dress: num(q.dress, 0, 1, 0), gifts: q.gifts === true, folk: Math.floor(num(q.folk, 0, 3, 0)) }]; }).slice(-MAX.cabins), lights: num(c.lights, 0, 1, 0) },
  };
}

/** Sample data for ?mountainDemo=1: the mountain after many good evenings. */
export const DEMO: LivingState = {
  aurora: { ribbons: [{ p: [0.02, 0.5, 0.14, 0.34, 0.3, 0.42, 0.44, 0.58, 0.6, 0.5, 0.78, 0.32, 0.98, 0.4], m: 'rose', h: 1 }, { p: [0.1, 0.78, 0.3, 0.7, 0.5, 0.8, 0.72, 0.7, 0.94, 0.76], m: 'gold', h: 0.7 }] },
  icecave: { light: 1, creatures: ['hare', 'owl', 'deer', 'fish'] }, balloon: { look: { c: 0x2a4aa8, d: 0xffd270, p: 'stars' }, huts: 8 },
  hut: { guests: 5, book: [{ ru: 'Чай здесь пахнет чабрецом и дымом. Вернёмся!', en: 'The tea smells of thyme and smoke. We’ll be back!' }, { ru: 'Видел барса. Он видел меня первым.', en: 'I saw the leopard. He saw me first.' }, { ru: 'На вершине так тихо, что слышно звёзды.', en: 'It is so quiet on top, you can hear the stars.' }] },
  leopard: { trust: 1, scarf: 0xc8322e }, cablecar: { cabins: [{ c: 0xc8322e, dress: 1, gifts: true, folk: 2 }, { c: 0x1f7a78, dress: 1, gifts: true, folk: 3 }, { c: 0xe0a030, dress: 0.6, folk: 1 }], lights: 1 },
};
export const mountainDemo = (): boolean => typeof location !== 'undefined' && new URLSearchParams(location.search).get('mountainDemo') === '1';
/** What the lobby shows now. */
export function readLiving(): LivingState {
  if (mountainDemo()) return DEMO;
  const raw: Partial<Record<MountainChoreId, unknown>> = {}; for (const id of ['aurora', 'icecave', 'balloon', 'hut', 'leopard', 'cablecar'] as const) raw[id] = obj(store.chore(id).state).mountain;
  return parseLiving(raw);
}
