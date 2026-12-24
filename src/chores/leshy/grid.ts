/**
 * The thicket as a 5 × 5 board, no Phaser here. One rule: a mover the light has just left takes one step —
 * firs (curious) towards the light, birches (shy) away from it. Moves are reversible, so no position is ever lost.
 */
export const COLS = 5, ROWS = 5, CELLS = COLS * ROWS;
export type Dir = 0 | 1 | 2 | 3; // right, down, left, up
export const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
export const cell = (c: number, r: number) => r * COLS + c;
export const colOf = (i: number) => i % COLS, rowOf = (i: number) => Math.floor(i / COLS);
export const step = (i: number, d: Dir): number => { const c = colOf(i) + DX[d], r = rowOf(i) + DY[d]; return c < 0 || c >= COLS || r < 0 || r >= ROWS ? -1 : cell(c, r); };
export type Mover = 'fir' | 'birch';
export interface Level { walls: number[]; movers: { kind: Mover; cell: number }[]; start: number; exit: number; item: number; moves: number }
export interface Move { i: number; d: Dir }

/** Shortest walk over free cells; null = no way. */
export function route(blocked: (i: number) => boolean, from: number, to: number): number[] | null {
  const prev = new Int8Array(CELLS).fill(-1), q = [from]; prev[from] = from;
  for (let h = 0; h < q.length; h++) {
    const a = q[h]; if (a === to) { const out = [a]; let k = a; while (k !== from) { k = prev[k]; out.unshift(k); } return out; }
    for (let d = 0; d < 4; d++) { const b = step(a, d as Dir); if (b >= 0 && prev[b] < 0 && !blocked(b)) { prev[b] = a; q.push(b); } }
  }
  return null;
}

/** Fewest single-tree steps that open a way start → exit while the kid stands still. [] = already open, null = deeper than `max`. */
export function solve(walls: readonly number[], movers: readonly number[], start: number, exit: number, max = 3, budget = 26000): Move[] | null {
  const W = new Uint8Array(CELLS); for (const w of walls) W[w] = 1;
  const open = (m: readonly number[]) => { for (const x of m) W[x] += 2; const ok = !W[exit] && !!route((i) => W[i] > 0, start, exit); for (const x of m) W[x] -= 2; return ok; };
  if (open(movers)) return [];
  const key = (m: readonly number[]) => [...m].sort((a, b) => a - b).join();
  const seen = new Set([key(movers)]); let layer: { m: number[]; way: Move[] }[] = [{ m: [...movers], way: [] }], n = 0;
  for (let depth = 0; depth < max; depth++) {
    const next: typeof layer = [];
    for (const s of layer) for (let i = 0; i < s.m.length; i++) for (let d = 0; d < 4; d++) {
      const b = step(s.m[i], d as Dir); if (b < 0 || W[b] || b === start || s.m.includes(b)) continue;
      const m = [...s.m]; m[i] = b; const k = key(m); if (seen.has(k)) continue; seen.add(k);
      const way = [...s.way, { i, d: d as Dir }]; if (open(m)) return way; if (++n > budget) return null; next.push({ m, way });
    }
    layer = next;
  }
  return null;
}

/** For tangles deeper than `solve` looks: always heads for the state with the fewest trees left on the best route. A good way, not the shortest. */
export function solveFar(walls: readonly number[], movers: readonly number[], start: number, exit: number, budget = 5000): Move[] | null {
  const W = new Uint8Array(CELLS), T = new Uint8Array(CELLS); for (const w of walls) W[w] = 1;
  const inWay = (m: readonly number[]): number => {
    T.fill(0); for (const x of m) T[x] = 1; const cost = new Array<number>(CELLS).fill(99); cost[start] = 0; let ring = [start];
    while (ring.length) { const next: number[] = []; for (const a of ring) for (let d = 0; d < 4; d++) { const b = step(a, d as Dir); if (b < 0 || W[b] || cost[a] + T[b] >= cost[b]) continue; cost[b] = cost[a] + T[b]; next.push(b); } ring = next; }
    return cost[exit];
  };
  type Node = { m: number[]; way: Move[] }; const h0 = inWay(movers); if (h0 >= 99) return null; if (!h0) return [];
  const key = (m: readonly number[]) => [...m].sort((a, b) => a - b).join(), seen = new Set([key(movers)]), shelf: Node[][] = []; const put = (f: number, n: Node) => { (shelf[f] ??= []).push(n); }; put(h0 * 3, { m: [...movers], way: [] });
  for (let n = 0; n < budget; n++) {
    const s = shelf.find((q) => q?.length)?.shift(); if (!s) return null;
    for (let i = 0; i < s.m.length; i++) for (let d = 0; d < 4; d++) {
      const b = step(s.m[i], d as Dir); if (b < 0 || W[b] || b === start || s.m.includes(b)) continue;
      const m = [...s.m]; m[i] = b; const k = key(m); if (seen.has(k)) continue; seen.add(k); const way = [...s.way, { i, d: d as Dir }], h = inWay(m); if (!h) return way; put(way.length * 2 + h * 3, { m, way });
    }
  }
  return null;
}

type Rng = () => number;
const shuffle = <T>(a: T[], r: Rng) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export { shuffle };

export interface PathCfg { barriers: number; trees: number; birch: number; lo: number; hi: number }
/** A glade whose way out opens after lo…hi steps. */
export function makePath(r: Rng, o: PathCfg): Level {
  let best: Level | null = null;
  for (let t = 0; t < 500; t++) {
    const start = cell(1 + Math.floor(r() * 3), ROWS - 1), exit = cell(Math.floor(r() * COLS), 0), walls: number[] = [], plugs: number[] = [];
    for (const row of o.barriers === 1 ? [2] : [1, 3]) {
      const cols = shuffle([0, 1, 2, 3, 4], r), gaps = cols.slice(0, o.barriers === 1 && o.trees < 3 ? 1 : 2);
      for (const c of cols.slice(gaps.length)) walls.push(cell(c, row));
      for (const c of gaps) plugs.push(r() < 0.6 ? cell(c, row) : cell(c, row - 1));
    }
    const taken = new Set([...walls, start, exit]), mv: number[] = [];
    for (const p of plugs) if (!taken.has(p)) { taken.add(p); mv.push(p); }
    const rest = shuffle(Array.from({ length: CELLS }, (_, i) => i).filter((i) => !taken.has(i) && i !== start - COLS), r); while (mv.length < o.trees && rest.length) mv.push(rest.pop()!);
    if (mv.length > o.trees + 1) continue;
    const way = solve(walls, mv, start, exit, o.hi); if (!way || way.length < Math.min(1, o.lo)) continue;
    const kinds = shuffle(mv.map((_, i): Mover => (i < Math.round(mv.length * o.birch) ? 'birch' : 'fir')), r), used = new Set(way.map((m) => m.i)), idle = mv.map((_, i) => i).filter((i) => !used.has(i));
    const lv: Level = { walls, movers: mv.map((c, i) => ({ cell: c, kind: kinds[i] })), start, exit, item: mv[idle.length ? idle[Math.floor(r() * idle.length)] : 0], moves: way.length };
    if (way.length >= o.lo) return lv;
    if (!best || lv.moves > best.moves) best = lv;
  }
  return best ?? { walls: [10, 11, 13, 14], movers: [{ kind: 'fir', cell: 7 }, { kind: 'fir', cell: 15 }], start: 22, exit: 2, item: 15, moves: 1 };
}
/** First lesson: one hole in the windfall, one fir standing in the way. */
export const lesson = (): Level => ({ walls: [10, 11, 13, 14], movers: [{ kind: 'fir', cell: 7 }], start: 22, exit: 2, item: -1, moves: 1 });
