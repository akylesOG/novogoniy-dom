import { rng } from '../../world/rng';

/**
 * SKI COURSE — pure data, no Phaser. World units = px at zoom 1, x grows forward, y grows DOWN (uphill = y falls).
 * A route is a list of pieces; every piece has its own random stream, so choosing the shortcut at a fork only re-lays
 * what comes after it. Same seed + same choices = same trail (ghost races).
 */
export const PPM = 45;
export type RouteId = 'birch' | 'evening' | 'ridge';
export const ROUTES: readonly RouteId[] = ['birch', 'evening', 'ridge'];
export type ThingKind = 'bough' | 'log' | 'kicker' | 'walker' | 'sign' | 'range' | 'tea' | 'gust' | 'finish' | 'post' | 'meet';
export interface Thing { kind: ThingKind; x: number; v: number; done?: boolean; seen?: boolean; hit?: boolean; [k: string]: unknown }
interface Node { x: number; y: number }
interface Piece { t: 'flat' | 'up' | 'down' | 'fork' | 'range' | 'tea' | 'climb' | 'finish'; k: number; put?: ThingKind[] }

const smooth = (t: number) => t * t * (3 - 2 * t);
const LIP = 170, FALL = 30;

/** the bones of each route: shuffled a little by the seed, never the same twice */
function plan(route: RouteId, r: () => number, fast: boolean): Piece[] {
  const p = (t: Piece['t'], k = 1, ...put: ThingKind[]): Piece => ({ t, k, put });
  const pick = <T,>(...a: T[]): T => a[Math.floor(r() * a.length)];
  if (fast) return [p('flat', 0.8), p('up', 0.5), p('down', 0.7, 'kicker'), p('fork', 0.35), p('range'), p('tea'), p('climb', 0.35), p('finish', 0.7)];
  if (route === 'birch') return [
    p('flat', 1.35), p('up', 0.7), p('down', 0.85, 'kicker'), p('flat', 1.1, 'walker'), ...(r() < 0.5 ? [p('up', 0.8), p('down', 1, 'kicker', pick('bough', 'log'))] : [p('down', 0.8, 'log'), p('up', 0.9)]),
    p('flat', 1.1, 'bough', 'walker'), p('fork', 1), p('flat', 0.6, 'walker'), p('up', 0.8), p('down', 0.8, 'kicker', 'bough'), p('range'), p('down', 1, 'kicker', 'kicker'), p('flat', 1.2, pick('bough', 'log'), 'walker'), p('up', 1), p('down', 0.9, pick('kicker', 'bough')), p('tea'), p('climb', 0.75), p('finish', 1)];
  if (route === 'evening') return [
    p('flat', 1.2), p('down', 0.8, 'bough'), p('up', 0.8), p('flat', 1, 'bough', 'walker'), p('fork', 0.9), p('down', 1.1, 'kicker', pick('log', 'bough')), p('up', 1), p('flat', 1, 'log', 'bough'),
    p('range'), p('down', 0.9, 'bough', 'kicker'), p('flat', 1, 'walker', 'bough'), p('fork', 1), p('up', 0.9), p('down', 0.9, 'log'), p('tea'), p('climb', 0.9), p('finish', 1.1)];
  return [
    p('flat', 1), p('up', 1.1), p('flat', 0.9, 'gust', 'log'), p('down', 1.3, 'kicker', 'kicker'), p('up', 1.1), p('flat', 0.9, 'gust', 'walker'), p('range'), p('down', 1.2, 'kicker', 'bough', 'kicker'), p('fork', 1.1),
    p('up', 1), p('flat', 1, 'gust', pick('bough', 'log')), p('down', 1.2, 'log', 'kicker'), p('tea'), p('flat', 0.8, 'gust', 'walker'), p('climb', 1.15), p('finish', 1.2, 'kicker')];
}

export class Course {
  nodes: Node[] = [];
  lips: { x: number; h: number }[] = [];
  things: Thing[] = [];
  end = 0;
  /** px saved by every shortcut taken */
  saved = 0;
  private pieces: Piece[];
  private choice: boolean[] = [];
  private at = 0;
  readonly mainLength: number;

  constructor(readonly route: RouteId, readonly seed: number, readonly hard = false, readonly fast = false) {
    this.pieces = plan(route, rng(seed * 7 + 1), fast);
    this.lay();
    this.mainLength = this.end;
  }

  /** Answer the fork whose sign is `s`. Everything beyond it is laid again; things already on the map keep their state. */
  choose(s: Thing, short: boolean): number {
    const was = this.end, keep = this.things.filter((t) => t.x <= s.x + 1);
    this.choice[s.v] = short;
    this.lay();
    this.things = [...keep, ...this.things.filter((t) => t.x > s.x + 1)];
    const d = was - this.end; this.saved += d; return d;
  }

  private lay(): void {
    this.nodes = [{ x: -4000, y: 0 }, { x: 0, y: 0 }]; this.lips = []; this.things = []; this.at = 0;
    let x = 0, y = 0, fork = 0;
    const go = (dx: number, dy: number) => { x += dx; y += dy; this.nodes.push({ x, y }); };
    const kick = (kx: number, h: number) => { this.lips.push({ x: kx, h }); this.things.push({ kind: 'kicker', x: kx, v: h }); };
    this.pieces.forEach((p, i) => {
      const r = rng(this.seed * 131 + i * 977 + 5), x0 = x, big = this.route === 'ridge' ? 1.2 : this.route === 'birch' ? 0.85 : 1;
      const spread = (len: number, from = 0.3, to = 0.9) => {
        const list = p.put ?? [], n = list.length;
        list.forEach((k, j) => {
          const q = x0 + len * (from + ((to - from) * (j + 0.5 + (r() - 0.5) * 0.35)) / n);
          if (k === 'kicker') kick(q, 40 + r() * 14); else this.things.push({ kind: k, x: q, v: r() });
        });
      };
      switch (p.t) {
        case 'flat': { const L = 3000 * p.k; go(L * 0.36, -10 - r() * 26); go(L * 0.3, 20 + r() * 30); go(L * 0.34, -r() * 24); spread(L, i ? 0.12 : 0.6, 0.94); break; }
        case 'up': { const L = 1950 * p.k; go(L, -L * (0.23 + r() * 0.04) * (0.9 + big * 0.1)); break; }
        case 'down': { const L = 2700 * p.k, d = 0.2 + r() * 0.04; go(260, 6); go(L * 0.5, L * 0.5 * (d + 0.03)); go(L * 0.5, L * 0.5 * d * big); go(320, 14); spread(L, 0.16, 0.95); break; }
        case 'fork': {
          const id = fork++; go(1500, -10); this.things.push({ kind: 'sign', x: x - 60, v: id });
          if (this.choice[id]) { // the ravine: steep, short, full of surprises
            go(200, 10); const s = x; go(1700 * p.k + 300, (1700 * p.k + 300) * 0.3); const L = x - s;
            kick(s + L * 0.3, 52); this.things.push({ kind: 'bough', x: s + L * 0.62, v: r() }, { kind: r() < 0.5 ? 'log' : 'bough', x: s + L * 0.94, v: r() });
            go(260, 6); go(700, -190); go(300, 0);
          } else { go(1100 * p.k, -200 * p.k); go(2400 * p.k, 30); go(1500 * p.k, 230 * p.k); this.things.push({ kind: 'walker', x: x - 2600 * p.k, v: r() }); go(300, 6); }
          break;
        }
        case 'range': go(1300, -8); this.things.push({ kind: 'range', x: x - 250, v: 0 }); go(700, 4); break;
        case 'tea': go(900, -6); this.things.push({ kind: 'tea', x: x - 200, v: 0 }); go(300, 0); break;
        case 'climb': { const L = 2500 * p.k; go(L * 0.45, -L * 0.45 * 0.25); go(L * 0.14, -6); go(L * 0.41, -L * 0.41 * 0.29); go(260, -4); this.at = x0; break; }
        case 'finish': { const L = 1700 * p.k; go(L, L * 0.21); spread(L, 0.4, 0.8); go(1500, 0); this.end = x - 120; this.things.push({ kind: 'finish', x: this.end, v: 0 }); go(4000, 10); break; }
      }
    });
    if (this.hard) { const r = rng(this.seed + 99); for (const t of [...this.things]) if (t.kind === 'walker' && r() < 0.6) t.kind = 'log'; }
    // keep-out: nothing within reach of the range / tea / sign, and no two obstacles on top of each other
    const fixed = this.things.filter((t) => ['range', 'tea', 'finish'].includes(t.kind)), lane: Thing[] = [];
    this.things = this.things.sort((a, b) => a.x - b.x).filter((t) => {
      if (['range', 'tea', 'finish', 'sign', 'kicker', 'gust'].includes(t.kind)) { if (t.kind === 'kicker') lane.push(t); return true; }
      if (t.x < 1500 || fixed.some((f) => Math.abs(f.x - t.x) < 700)) return false;
      if (lane.some((o) => Math.abs(o.x - t.x) < 640)) return false;
      lane.push(t); return true;
    });
    if (this.route === 'evening') for (let q = 500; q < this.end; q += 1500) this.things.push({ kind: 'post', x: q, v: 0 });
    this.things.sort((a, b) => a.x - b.x);
  }

  /** x where the last climb begins (for the profile strip) */
  get climbAt(): number { return this.at; }

  private seg = 0;
  private find(x: number): number {
    const n = this.nodes; let i = Math.min(this.seg, n.length - 2);
    while (i > 0 && n[i].x > x) i--;
    while (i < n.length - 2 && n[i + 1].x <= x) i++;
    return (this.seg = i);
  }
  /** height of the hill without the jumps */
  base(x: number): number {
    const i = this.find(x), a = this.nodes[i], b = this.nodes[i + 1], t = Math.max(0, Math.min(1, (x - a.x) / (b.x - a.x)));
    return a.y + (b.y - a.y) * smooth(t) + Math.sin(x / 163) * 5 + Math.sin(x / 71 + 2) * 2;
  }
  y(x: number): number {
    let y = this.base(x);
    for (const l of this.lips) {
      const d = x - l.x; if (d < -LIP || d > FALL) continue;
      y -= d <= 0 ? l.h * Math.pow(1 + d / LIP, 2) : l.h * (1 - d / FALL);
    }
    return y;
  }
  slope(x: number): number { return (this.base(x + 24) - this.base(x - 24)) / 48; }
  surf(x: number): number { return (this.y(x + 10) - this.y(x - 14)) / 24; }
  lipAhead(x: number): { x: number; h: number } | undefined { let b: { x: number; h: number } | undefined; for (const l of this.lips) if (l.x >= x && (!b || l.x < b.x)) b = l; return b; }
}

export type Medal = 0 | 1 | 2 | 3 | 4;
/** finishing = bronze, beating Vaska's pace = silver, Semyonych's = gold, gold on «Master» = snowflake */
export interface RunSummary { route: RouteId; time: number; perfect: number; good: number; bad: number; shots: number; faults: number; clean: number; par: number }
export function quality(s: RunSummary): number {
  const n = s.perfect + s.good + s.bad, rhythm = n ? (s.perfect + s.good * 0.72) / n : 0;
  const q = 0.36 * rhythm + 0.18 * (s.shots / 5) + 0.22 * Math.max(0, 1 - s.faults * 0.2) + 0.24 * Math.max(0, Math.min(1, (s.par * 1.75 - s.time) / (s.par * 0.65)));
  return Math.max(0, Math.min(1, q));
}
export const starsOf = (q: number): 1 | 2 | 3 => (q >= 0.72 ? 3 : q >= 0.45 ? 2 : 1);

export interface Ghost { seed: number; temp: number; hard: boolean; short: number[]; t: number[] }
export interface SkiSave {
  medals: Partial<Record<RouteId, Medal>>; best: Partial<Record<RouteId, number>>; ghost: Partial<Record<RouteId, Ghost>>;
  met: Record<string, number>; rival?: string; runs: number; shout?: number; streak?: number;
}
export function readSave(raw: unknown): SkiSave {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Partial<SkiSave>;
  return { runs: 0, ...o, medals: { ...o.medals }, best: { ...o.best }, ghost: { ...o.ghost }, met: { ...o.met } };
}
