import type { SpeciesId } from './animals';

/** The nature notebook. 18 moments to catch; each keeps its best sketch (1–3). */
export type PageId = SpeciesId;
export const MOMENTS: Record<PageId, string[]> = {
  hare: ['drum', 'wash', 'moon'], fox: ['dive', 'stuck'], squirrel: ['hide', 'forgot'], elk: ['rub', 'cap', 'antler'],
  lynx: ['stretch', 'flake'], wolf: ['howl', 'scratch'], badger: ['yawn', 'belly'], grouse: ['boom'], leshy: ['wink'],
};
export const PAGES = Object.keys(MOMENTS) as PageId[];
export const PAGE_TOTAL = PAGES.reduce((n, p) => n + MOMENTS[p].length, 0);
export interface Book {
  /** '<species>.<moment>' → best sketch, 1..3 */
  sk: Record<string, number>;
  /** met at least once (even if it ran) */
  seen: Partial<Record<PageId, number>>;
  /** sketches of a vanishing tail */
  tails: number;
  /** closest approach ever, in steps */
  near?: number;
}
export function readBook(state: unknown): Book {
  const s = (state && typeof state === 'object' ? state : {}) as Partial<Book>, o = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? { ...(v as object) } : {});
  return { sk: o(s.sk) as Book['sk'], seen: o(s.seen) as Book['seen'], tails: Number(s.tails) || 0, near: Number.isFinite(s.near) ? s.near : undefined };
}
export const pagesDone = (state: unknown): number => { const b = readBook(state); return PAGES.reduce((n, p) => n + MOMENTS[p].filter((m) => Number(b.sk[`${p}.${m}`]) > 0).length, 0); };
