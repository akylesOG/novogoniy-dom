/** Ice treasures: collection data + the (pure, seeded) daily pond map. */
import { rngFrom } from '../../scenes/map/canvas';

export type Item =
  | 'coin' | 'mitten' | 'car' | 'ornament' | 'bubble' | 'leaf' | 'fish' | 'key' | 'cookie' | 'amber' // v1 ids: never rename (saves)
  | 'soldier' | 'horse' | 'dime' | 'ruble' | 'feather' | 'cone' | 'skate' | 'musicbox';
export type SetId = 'toys' | 'coins' | 'nature' | 'lost' | 'wonders' | 'legend';
export const SETS: { id: SetId; items: Item[] }[] = [
  { id: 'toys', items: ['soldier', 'horse', 'ornament', 'car'] },
  { id: 'coins', items: ['coin', 'dime', 'ruble'] },
  { id: 'nature', items: ['leaf', 'feather', 'cone', 'amber'] },
  { id: 'lost', items: ['mitten', 'key', 'skate'] },
  { id: 'wonders', items: ['bubble', 'fish', 'cookie'] },
  { id: 'legend', items: ['musicbox'] },
];
export const ITEMS: Item[] = SETS.flatMap((s) => s.items);
export const setOf = (i: Item) => SETS.find((s) => s.items.includes(i))!;
/** 0 common · 1 uncommon · 2 rare (heavier with replays); the legend is rolled separately */
const RARITY: Record<Item, number> = {
  coin: 0, leaf: 0, bubble: 0, mitten: 0, cone: 0, feather: 0, key: 1, dime: 1, ornament: 1, car: 1, cookie: 1, horse: 1, fish: 1,
  soldier: 2, skate: 2, ruble: 2, amber: 2, musicbox: 9,
};

/** Saved state. `found` / `last` are v1 fields (hub badge reads `found`); the rest is optional. */
export interface Book { found: Partial<Record<Item, number>>; last: Item[]; sets?: SetId[]; intact?: Partial<Record<Item, number>> }

// ── the pond (world units) ──
export const WW = 1440, WH = 2000, CX = 720, CY = 980, RX = 610, RY = 730, STEP = 80;
export const START = { x: 720, y: 1640 };
/** Inside the ice, at least about `m` units from the bank. */
export const inIce = (x: number, y: number, m = 0) => (Math.abs(x - CX) / (RX - m)) ** 2.6 + (Math.abs(y - CY) / (RY - m)) ** 2.6 < 1;
/** Bank point at angle `a` (rad), `out` units outside the ice. */
export function edge(a: number, out = 0): { x: number; y: number } {
  const c = Math.cos(a), s = Math.sin(a);
  const r = ((Math.abs(c) / (RX + out)) ** 2.6 + (Math.abs(s) / (RY + out)) ** 2.6) ** (-1 / 2.6);
  return { x: CX + c * r, y: CY + s * r };
}

export type Landmark = 'birch' | 'bench' | 'reeds' | 'lantern' | 'fir' | 'boat';
export const LANDMARKS: Landmark[] = ['birch', 'bench', 'reeds', 'lantern', 'fir', 'boat'];
export type Dir = 'up' | 'down' | 'left' | 'right';
const DIRS: [Dir, number, number][] = [['up', 0, -1], ['down', 0, 1], ['left', -1, 0], ['right', 1, 0]];

export interface P { x: number; y: number }
export interface Spot extends P { item: Item; lm: Landmark; dir: Dir; n: number }
export interface Thin extends P { r: number }
export interface Clear extends P { kind: number }
export interface PondMap { marks: (P & { id: Landmark })[]; spots: Spot[]; thin: Thin[]; clear: Clear[]; fisher: P }

const dist = (a: P, b: P) => Math.hypot(a.x - b.x, a.y - b.y);

export function makeMap(seed: string, done: number, book: Book, o: { seq?: Item[]; legend?: boolean } = {}): PondMap {
  const rnd = rngFrom('pond' + seed);
  const shuffle = <T>(a: T[]) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const angles = shuffle([-152, -118, -62, -28, 14, 46, 134, 166]);
  const marks = LANDMARKS.map((id, i) => ({ id, ...edge((angles[i] * Math.PI) / 180, id === 'reeds' || id === 'boat' ? -22 : 14) }));
  const fisher = { x: CX + (rnd() - 0.5) * 420, y: 820 + (rnd() - 0.5) * 380 };

  // what is buried today
  const items: Item[] = [...(o.seq ?? [])].slice(0, 3);
  const n = Math.min(done, 10);
  while (items.length < 3) {
    const pool = ITEMS.filter((i) => i !== 'musicbox' && !items.includes(i));
    const w = pool.map((i) => [30 - n * 1.8, 14 + n * 0.8, 4 + n * 1.4][RARITY[i]] * (book.found[i] ? 1 : 2.2));
    let r = rnd() * w.reduce((a, b) => a + b, 0), k = 0;
    while (k < w.length - 1 && (r -= w[k]) > 0) k++;
    items.push(pool[k]);
  }
  const roll = rnd();
  if (o.legend ?? (done >= 1 && (roll < Math.min(0.35, 0.1 + done * 0.03) || (done >= 6 && !book.found.musicbox)))) if (!items.includes('musicbox')) items.push('musicbox');

  // every "N steps <dir> from <landmark>" that lands on good ice
  const cand: Omit<Spot, 'item'>[] = [];
  for (const m of marks) for (const [dir, dx, dy] of DIRS) for (let k = 3; k <= 6; k++) {
    const p = { x: m.x + dx * k * STEP, y: m.y + dy * k * STEP };
    if (inIce(p.x, p.y, 110) && dist(p, fisher) > 200 && dist(p, START) > 280 && marks.every((q) => dist(p, q) > 140)) cand.push({ ...p, lm: m.id, dir, n: k });
  }
  shuffle(cand);
  const spots: Spot[] = [];
  for (const item of items) {
    let c: Omit<Spot, 'item'> | undefined;
    for (let gap = 340; !c && gap >= 100; gap -= 40) c = cand.find((q) => spots.every((s) => s.lm !== q.lm && dist(s, q) > gap));
    c ??= cand.find((q) => spots.every((s) => dist(s, q) > 100))!;
    spots.push({ ...c, item });
  }

  // thin ice: mostly near the treasures, always with a gap wide enough to walk through
  const thin: Thin[] = [], want = 4 + Math.min(done, 6);
  for (let t = 0; t < 500 && thin.length < want; t++) {
    const s = spots[Math.floor(rnd() * spots.length)], a = rnd() * 7, d = 200 + rnd() * 130, r = 78 + rnd() * 34;
    const p = rnd() < 0.65 ? { x: s.x + Math.cos(a) * d, y: s.y + Math.sin(a) * d } : { x: rnd() * WW, y: rnd() * WH };
    if (inIce(p.x, p.y, r + 20) && dist(p, START) > 270 && dist(p, fisher) > 230 && spots.every((q) => dist(p, q) > r * 1.2 + 75) &&
      thin.every((q) => dist(p, q) > (r + q.r) * 1.2 + 60)) thin.push({ ...p, r });
  }
  // clear windows for the magnifier: over some treasures, and a few with only pond life below
  const clear: Clear[] = spots.filter((_, i) => i === 0 || rnd() < 0.5).map((s) => ({ x: s.x + (rnd() - 0.5) * 50, y: s.y + (rnd() - 0.5) * 30, kind: -1 }));
  const total = clear.length + 4;
  for (let t = 0; t < 300 && clear.length < total; t++) {
    const p = { x: rnd() * WW, y: rnd() * WH };
    if (inIce(p.x, p.y, 110) && dist(p, fisher) > 210 && spots.every((q) => dist(p, q) > 210) && clear.every((q) => dist(p, q) > 230) && thin.every((q) => dist(p, q) > q.r * 1.2 + 110))
      clear.push({ ...p, kind: clear.length % 3 });
  }
  return { marks, spots, thin, clear, fisher };
}
