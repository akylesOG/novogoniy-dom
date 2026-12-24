/**
 * The hunt, no Phaser here (scripts/e2e/leshy.mjs --bots plays thousands of these).
 *
 * Every thing on the glade looks right. One of them is the Leshy. A trick (a shout, snow, the coat inside out, gingerbread) is played
 * on whatever stands in the light, and each thing answers honestly or oddly. The whole law:
 *   · the Leshy answers EVERY trick oddly — except the one he has learnt by heart (`learnt`, he brags about it);
 *   · an innocent is odd about at most ONE kind of trick, because somebody small sleeps inside it.
 * On sly nights he can keep a straight face ONCE (`poker`): then it takes two honest answers to clear anybody.
 * So: honest = not him, one oddity = maybe, two different oddities = him.
 * Who is an innocent with a lodger is settled only when it helps him: he hides behind a neighbour whenever he can.
 */
export type Trick = 'au' | 'snow' | 'coat' | 'ginger' | 'count';
export const PROBES: Trick[] = ['au', 'snow', 'coat', 'ginger'];
export type Tool = Trick | 'yarn' | 'whistle';
export type Rng = () => number;
export interface Spot { x: number; y: number }
export const shuffle = <T>(a: T[], r: Rng): T[] => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

export interface CaseCfg { n: number; goats: number; bluff: number; learnt?: Trick; poker?: boolean }
export class Case {
  readonly n: number; readonly him: number; readonly learnt?: Trick; readonly poker: boolean; private held?: Trick; readonly voice: number; heard = false;
  /** seen[i][trick] = true when thing i was odd about it */
  readonly seen: Partial<Record<Trick, boolean>>[]; readonly goat: (Trick | undefined)[]; readonly out = new Set<number>(); movers?: number[]; readonly across = new Set<number>();
  private goats: number; private bluff: number; private r: Rng; private at: Spot[];
  constructor(r: Rng, at: Spot[], o: CaseCfg) {
    this.r = r; this.at = at; this.n = o.n; this.goats = o.goats; this.bluff = o.bluff; this.learnt = o.learnt; this.poker = !!o.poker;
    this.him = Math.floor(r() * o.n); this.seen = Array.from({ length: o.n }, () => ({})); this.goat = Array.from({ length: o.n }, () => undefined);
    this.voice = (this.him + 1 + Math.floor(r() * (o.n - 1))) % o.n; // he throws his giggle: never from where he sits
  }
  /** Play a trick on a group; the answers are remembered, the same question always gets the same answer. */
  probe(k: Trick, group: number[]): boolean[] {
    const fresh = group.filter((i) => i !== this.him && this.seen[i][k] === undefined && !this.goat[i] && !this.cleared(i) && !this.out.has(i));
    if (this.poker && !this.held && group.includes(this.him) && this.seen[this.him][k] === undefined && (this.odd(this.him) > 0 || this.r() < 0.6)) this.held = k; // grits his teeth
    const near = group.includes(this.him) && k !== this.learnt && k !== this.held;
    if (this.goats > 0 && fresh.length && !group.some((i) => this.goat[i] === k) && this.r() < (near ? this.bluff : this.bluff * 0.55)) { this.goat[fresh[Math.floor(this.r() * fresh.length)]] = k; this.goats--; }
    return group.map((i) => (this.seen[i][k] ??= i === this.him ? k !== this.learnt && k !== this.held : this.goat[i] === k));
  }
  /** Eyes shut: four things have changed places, he is one of them. */
  swap(): number[] {
    if (!this.movers) { const mates = shuffle(Array.from({ length: this.n }, (_, i) => i).filter((i) => i !== this.him && !this.goat[i]), this.r).sort((a, b) => Number(this.cleared(a)) - Number(this.cleared(b))).slice(0, 3); mates.forEach((i) => { this.goat[i] = 'count'; }); this.movers = shuffle([this.him, ...mates], this.r); }
    for (let i = 0; i < this.n; i++) this.seen[i].count = this.movers.includes(i); return this.movers;
  }
  /** The ball of yarn runs up the glade at x and leans to his side: everyone on the other side is out. */
  yarn(x: number): boolean { const right = this.at[this.him].x > x; this.at.forEach((p, i) => { if (p.x > x !== right) this.across.add(i); }); return right; }
  /** the spots change hands after a swap, the things keep their numbers */
  settle(at: Spot[]): void { this.at = at; }
  odd = (i: number): number => (Object.values(this.seen[i]) as boolean[]).filter(Boolean).length;
  /** proven innocent by the player's own evidence */
  cleared(i: number): boolean { const s = this.seen[i]; return this.out.has(i) || this.across.has(i) || (this.heard && i === this.voice) || s.count === false || (Object.keys(s) as Trick[]).filter((k) => k !== 'count' && s[k] === (k === this.learnt)).length > (this.poker ? 1 : 0); }
  /** whom a careful player still suspects */
  suspects(): number[] { const all = Array.from({ length: this.n }, (_, i) => i), sure = all.filter((i) => this.odd(i) > 1); return sure.length ? sure : all.filter((i) => !this.cleared(i)); }
}

export const COLS = 5, ROWS = 5;
export interface Board { cells: number[]; spots: Spot[] }
/** Things on rows 0…3 (the kid keeps row 4), hardly ever more than three in one pool of light, nobody right behind another. */
export function board(r: Rng, n: number, colX: (c: number) => number, top: number, rs: number, light: number): Board {
  let best: Board | undefined, score = 1e9;
  for (let t = 0; t < 90; t++) {
    const cells = shuffle(Array.from({ length: COLS * (ROWS - 1) }, (_, i) => i), r).slice(0, n), spots = cells.map((c) => ({ x: colX(c % COLS) + (r() - 0.5) * 26, y: top + Math.floor(c / COLS) * rs + (r() - 0.5) * 22 }));
    let most = 0, pairs = 0; for (const g of pools(spots, light, 40)) { most = Math.max(most, g.length); if (g.length > 1) pairs++; }
    const rows = new Set(cells.map((c) => Math.floor(c / COLS))).size, stacked = cells.filter((c) => cells.includes(c + COLS)).length, s = Math.max(0, most - 3) * 25 + stacked * 60 + (4 - rows) * 12 - Math.min(40, pairs) * 0.1; if (s < score) { score = s; best = { cells, spots }; } if (s < 0) break;
  }
  return best!;
}
/** every group a round light can hold */
export function pools(at: Spot[], light: number, grid = 30): number[][] {
  const out = new Map<string, number[]>(), xs = at.map((p) => p.x), ys = at.map((p) => p.y);
  for (let x = Math.min(...xs) - light; x <= Math.max(...xs) + light; x += grid) for (let y = Math.min(...ys) - light; y <= Math.max(...ys) + light; y += grid) { const g = inLight(at, { x, y }, light); if (g.length) out.set(g.join(), g); }
  return [...out.values()];
}
export const inLight = (at: Spot[], L: Spot, light: number): number[] => at.flatMap((p, i) => (Math.hypot(p.x - L.x, (p.y - 30 - L.y) / 0.9) < light * 0.94 ? [i] : []));

/** What is in the pocket on this visit, and how sly he is. `level` = nights spent here, `hunt` = 0, 1 … within the visit. */
export function deal(r: Rng, level: number, hunt: number, habits: Partial<Record<Tool, number>>, whistle: boolean): { cfg: CaseCfg; tools: Partial<Record<Tool, number>> } {
  const tools: Partial<Record<Tool, number>> = level === 0 ? { au: 3, snow: 3 } : level === 1 ? { au: 2, snow: 2, coat: 2 } : level === 2 ? { au: 2, snow: 2, coat: 1, count: 1 } : {};
  if (level >= 3) { // three tricks out of four, and one helper
    const left = shuffle([...PROBES], r)[0], skip = level === 3 && left === 'ginger' ? 'au' : left; for (const k of PROBES) if (k !== skip) tools[k] = 2;
    tools[shuffle(PROBES.filter((k) => tools[k]), r)[0]] = 1;
    if (level > 3) tools[level === 4 || r() < 0.5 ? 'yarn' : 'count'] = 1;
  }
  let learnt: Trick | undefined; const poker = level >= 6 && (level + hunt) % 2 === 0;
  if (level >= 5 && !poker) { const mine = PROBES.filter((k) => tools[k]).sort((a, b) => (habits[b] ?? 0) - (habits[a] ?? 0)); learnt = mine[0]; tools[learnt] = 1; }
  if (level >= 2 && whistle) tools.whistle = 1;
  const n = level === 0 ? 5 + Math.min(1, hunt) : level < 3 ? 6 + Math.min(1, hunt) : level < 5 ? 7 : 7 + Math.min(1, hunt);
  return { cfg: { n, goats: level === 0 ? 1 + Math.min(1, hunt) : level < 4 ? 2 : 3, bluff: level === 0 && hunt === 0 ? 1 : 0.85, learnt, poker }, tools };
}
