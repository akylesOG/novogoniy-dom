import { rng } from '../../world/rng';
import { CHAPTERS, REGIONS, type Cargo, type RegionId, type Stop, type Who } from './data';

/**
 * A ROUTE — pure data. Metres: `s` runs along the trail, `x` is sideways (0 = middle, + = right), height is up.
 * Laid piece by piece ahead of the dog, so the endless night post is the same machine with no last stop.
 * Piece lengths are tuned to the rope: one free swing there and back is ≈ 30 m of trail.
 */
export type Kind = 'cone' | 'stump' | 'log' | 'sapling' | 'rock' | 'snowman' | 'hole' | 'ramp' | 'drift' | 'can' | 'lantern' | 'chest' | 'gust' | 'hare' | 'sign' | 'stop' | 'pole';
export interface Thing { kind: Kind; s: number; x: number; /** half-width that hits, metres */ w: number; /** height above the snow */ y: number; done?: boolean; v?: number; who?: Who; cargo?: Cargo; last?: boolean; again?: boolean; im?: unknown }
interface Win { a: number; b: number; k: number }
export interface Fork { a: number; b: number; rough: -1 | 1 }

/** things that knock you over; `hop` = low enough to jump */
export const SOLID: Partial<Record<Kind, { w: number; hop: number }>> = { stump: { w: 0.55, hop: 0.55 }, log: { w: 1.5, hop: 0.35 }, sapling: { w: 0.45, hop: 9 }, rock: { w: 0.75, hop: 0.8 }, snowman: { w: 0.55, hop: 9 }, hole: { w: 1.05, hop: 0.12 }, pole: { w: 0.4, hop: 9 } };
const PERIOD = 30;
const win = (l: Win[], s: number) => { let v = 0; for (const q of l) if (s > q.a && s < q.b) v += q.k * Math.sin((Math.PI * (s - q.a)) / (q.b - q.a)); return v; };
const smooth = (t: number) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };

export interface RouteOpts { region: RegionId; n: number; seed: number; endless?: boolean; fast?: boolean }
export class Route {
  things: Thing[] = []; forks: Fork[] = []; stops: Thing[] = []; len: number;
  private bends: Win[] = []; private r: () => number; private at = 26; private bendAt = 60; readonly plan: Stop[]; private si = 0; private last = ''; private sideWas = 0; conesLaid = 0;
  readonly amp: number; readonly level: number;
  constructor(readonly o: RouteOpts) {
    const ch = CHAPTERS[o.region][o.n], ri = REGIONS.indexOf(o.region); this.r = rng(o.seed * 7919 + ri * 131 + o.n * 17 + 3);
    this.plan = o.fast ? [ch.stops[0], ch.stops[ch.stops.length - 1]] : ch.stops; this.len = o.endless ? Infinity : o.fast ? 330 : ch.len;
    this.amp = { birch: 1.1, ravine: 1.5, river: 0.35, pines: 1, ridge: 2 }[o.region]; this.level = Math.min(1, ri * 0.13 + o.n * 0.13);
    this.extend(340);
  }
  curve(s: number): number { return win(this.bends, s); }
  hill(s: number): number { const k = smooth(s / 90) * this.amp; return k * (Math.sin(s / 31) * 0.55 + Math.sin(s / 73 + 1) * 1.5 + Math.sin(s / 17 + 2) * 0.12); }
  /** ground across the trail: a low bank by default, two tall walls in the ravine, flat ice on the river */
  cross(x: number, s: number): number {
    const a = Math.abs(x), g = this.o.region, bump = Math.sin(x * 0.9 + s * 0.13) * 0.12 + Math.sin(x * 0.37 - s * 0.071) * 0.22;
    if (g === 'ravine' && !this.o.endless) { const k = 1 - 0.75 * this.lane(s) / 5; return a < 10 ? 0.092 * a * a * k : 0.092 * k * 100 + (a - 10) * 0.4; }
    if (g === 'river') return a < 8.5 ? 0 : Math.min(1.5, (a - 8.5) * 0.5) + bump * 1.4 * Math.min(1, (a - 8.5) / 3);
    return a < 3.3 ? 0 : (0.42 * smooth((a - 3.3) / 2.6) + bump * smooth((a - 4) / 6)) * (1 - smooth(this.lane(s) / 3) * 0.8);
  }
  /** at a fork both trails run at ± this offset */
  lane(s: number): number { for (const f of this.forks) if (s > f.a && s < f.b) return 5.2 * Math.min(smooth((s - f.a) / 34), smooth((f.b - s) / 34)); return 0; }
  forkAt(s: number): Fork | undefined { return this.forks.find((f) => s > f.a && s < f.b); }
  /** no tree this close to the trail (metres from the middle) */
  clear(s: number, side: number): number {
    let c = this.o.region === 'river' ? 9.6 : this.o.region === 'ravine' ? 7 : 5.8; const l = this.lane(s); if (l > 0.2) c = Math.max(c, l + 4.4);
    for (const q of this.stops) if (q.x * side > 0 && s > q.s - 16 && s < q.s + 9) c = Math.max(c, q.last ? 15 : 8.6); if (this.len - s < 6 && this.len - s > -22) c = Math.max(c, 9); return c;
  }

  extend(to: number): void {
    while (this.bendAt < to + 140) { const r = this.r, L = 60 + r() * 80, k = (r() < 0.5 ? -1 : 1) * (0.0035 + r() * 0.007) * (this.o.region === 'river' ? 0.7 : 1); this.bends.push({ a: this.bendAt, b: this.bendAt + L, k }); this.bendAt += L * (0.8 + r() * 0.5) + (r() < 0.35 ? 40 : 0); }
    let guard = 0;
    while (this.at < Math.min(to, this.len) && guard++ < 200) {
      const nx = this.nextStop();
      if (!nx) break; const room = nx.s - 24 - this.at;
      if (room < 26) { this.layStop(nx.s, nx.stop, nx.last); this.at = nx.s + 14; continue; }
      this.at += this.piece(room) + 5;
    }
    this.things.sort((a, b) => a.s - b.s);
  }
  private nextStop(): { s: number; stop: Stop; last: boolean } | null {
    const i = this.si;
    if (this.o.endless) { const all: Who[] = ['petrovna', 'vaska', 'hare', 'fox', 'owl', 'alyona', 'mikhalych', 'hedgehog', 'kolya'], cg: Cargo[] = ['letter', 'letter', 'letter', 'glass', 'pies', 'letter', 'kitten']; return { s: 120 + i * 112 + ((i * 37) % 24), stop: { who: all[(i * 4 + this.o.seed) % all.length], cargo: i < 3 ? 'letter' : cg[(i * 3 + this.o.seed) % cg.length] }, last: false }; }
    if (i >= this.plan.length) return null; const n = this.plan.length, first = Math.min(125, this.len * 0.38), last = i === n - 1;
    return { s: last ? this.len : first + ((this.len - first) * i) / (n - 1), stop: this.plan[i], last };
  }
  private put(kind: Kind, s: number, x: number, o: Partial<Thing> = {}): Thing { const t: Thing = { kind, s, x, w: SOLID[kind]?.w ?? 0.8, y: 0, ...o }; this.things.push(t); if (kind === 'cone') this.conesLaid++; return t; }
  private layStop(s: number, q: Stop, last: boolean): void {
    const r = this.r; let side = r() < 0.5 ? -1 : 1; if (this.sideWas === side * 2) side = -side; this.sideWas = Math.sign(this.sideWas) === side ? side * 2 : side; this.si++;
    const x = side * (last ? 2.6 : (this.si === 1 ? 3.2 : 3.4 + r() * (0.5 + this.level)));
    const t = this.put('stop', s, x, { who: q.who, cargo: q.cargo, last }); this.stops.push(t); if (last) return;
    for (let i = 0; i < 4; i++) this.put('cone', s - 13 + i * 3.4, side * (0.6 + i * 0.62), { y: 0.35 });
  }
  /** a missed letter: the addressee takes a short cut through the trees and waits for you once more */
  again(t: Thing, s: number): Thing { const q: Thing = { ...t, s, x: -Math.sign(t.x) * 3.1, done: false, again: true, im: undefined }; this.things = this.things.filter((o) => o.kind === 'cone' || o.done || Math.abs(o.s - s) > 9); this.things.push(q); this.things.sort((a, b) => a.s - b.s); this.stops.push(q); this.stops.sort((a, b) => a.s - b.s); return q; }

  private piece(room: number): number {
    const g = this.o.region, n = this.o.n, d = this.o.endless ? Math.min(1, 0.2 + this.si * 0.05) : this.level, r = this.r, a0 = this.at, first = this.o.region === 'birch' && n === 0 && !this.o.endless, prog = this.si;
    const w: Record<string, number> = { arc: 3, slalom: 2.6, logs: 2, ramp: 2.2, cans: 1.6, chest: 0.9, hare: 1.3, snowmen: 1.1, drift: 1.2, fork: 1.5 };
    if (g === 'ravine') Object.assign(w, { wall: 6, drift: 0.4, snowmen: 0.4, fork: 0.7, ramp: 1 });
    if (g === 'river') Object.assign(w, { holes: 5, logs: 0.7, drift: 1.4, snowmen: 1.4, ramp: 1.2 });
    if (g === 'pines') Object.assign(w, { lanterns: 5, hare: 1.6, snowmen: 0.5 });
    if (g === 'ridge') Object.assign(w, { gust: 5, poles: 3, snowmen: 0.6, drift: 2 });
    if (this.o.endless) Object.assign(w, { holes: 1.4, lanterns: 2.5, gust: prog > 5 ? 1.6 : 0, poles: prog > 4 ? 1 : 0 });
    if (first && prog < 2) { for (const k of Object.keys(w)) w[k] = 0; w.arc = 3; if (prog === 1) { w.slalom = 2; w.logs = 2; w.ramp = 2; } }
    if (a0 < 30) { for (const k of Object.keys(w)) w[k] = 0; w.arc = 1; } if (first) { w.fork = 0; w.drift = 0; } if (this.o.fast) w.fork = 0; w[this.last] = 0; if (room < 105) w.fork = 0; if (room < 62) w.holes = w.lanterns = w.wall = w.cans = 0; if (room < 44) { w.slalom = 0; w.hare = 0; w.gust = 0; }
    let q = r() * Object.values(w).reduce((a, b) => a + b, 0), pick = 'arc'; for (const [k, v] of Object.entries(w)) { q -= v; if (v > 0 && q <= 0) { pick = k; break; } } this.last = pick;
    const sd = r() < 0.5 ? -1 : 1, P = PERIOD, cones = (from: number, len: number, f: (t: number) => number, y = 0.35, step = 3) => { for (let u = 0; u < len; u += step) this.put('cone', from + u, f(u), { y }); };
    switch (pick) {
      case 'slalom': { const k = Math.max(3, Math.min(5, Math.floor((room - 4) / (P / 2)))), amp = 1.1 + d * 0.5; for (let i = 0; i < k; i++) { const e = i % 2 ? -sd : sd; this.put(r() < 0.5 ? 'sapling' : 'stump', a0 + i * (P / 2), e * amp * 0.5); if (d > 0.35) this.put('sapling', a0 + i * (P / 2) + 1, e * 3.4); this.put('cone', a0 + i * (P / 2), -e * 1.9, { y: 0.35 }); this.put('cone', a0 + i * (P / 2) + 2.4, -e * 1.7, { y: 0.35 }); } return k * (P / 2) - 6; }
      case 'logs': { this.put('log', a0 + 6, sd * 1.7); cones(a0 + 4, 7, () => -sd * 2.1); if (room > 40) { this.put('log', a0 + 32, 0, { w: 2.6, v: 1 }); for (let i = 0; i < 4; i++) this.put('cone', a0 + 28.5 + i * 2.3, 0, { y: 0.5 + Math.sin(((i + 0.5) / 4) * Math.PI) * 0.9 }); return 38; } return 14; }
      case 'ramp': { const x = sd * (1.7 + r() * 0.6); this.put('ramp', a0 + 10, x, { w: 1.35 }); for (let i = 0; i < 6; i++) this.put('cone', a0 + 14 + i * 2.5, x * (1 - i * 0.07), { y: 0.8 + Math.sin(((i + 0.8) / 7) * Math.PI) * 1.9 }); if (d > 0.2) this.put('rock', a0 + 13, -sd * 1.5); return 34; }
      case 'cans': { const k = 5; for (let i = 0; i < k; i++) this.put('can', a0 + 4 + i * (P / 2) * 0.9, (i % 2 ? -sd : sd) * (2.7 + d * 0.5), { w: 1.15, v: i }); return k * (P / 2) * 0.9; }
      case 'chest': { const x = sd * (4 + d * 0.4); this.put('chest', a0 + 18, x, { w: 1.15 }); this.put(r() < 0.5 ? 'stump' : 'rock', a0 + 7, sd * 1.6); return 24; }
      case 'hare': { this.put('hare', a0, sd, { w: 0 }); for (let i = 0; i < 2; i++) this.put('sapling', a0 + 17 + i * 13, sd * (i ? 3.4 : 1.5)); cones(a0 + 14, 22, (u) => sd * (2.3 - Math.cos(u / 5) * 0.8)); return 40; }
      case 'snowmen': { this.put('snowman', a0 + 4, sd * 2.3); this.put('snowman', a0 + 8, 0); this.put('snowman', a0 + 12, -sd * 2.4); this.put('cone', a0 + 8, sd * 1.25, { y: 0.35 }); this.put('cone', a0 + 11, sd * 1.4, { y: 0.35 }); return 18; }
      case 'drift': { this.put('drift', a0 + 12, sd * 0.4, { w: 1.9 }); cones(a0 + 5, 14, () => -sd * 2.6); return 26; }
      case 'fork': { const L = Math.min(room - 4, 124), rough = sd as -1 | 1; this.forks.push({ a: a0, b: a0 + L, rough }); this.put('sign', a0 + 16, 0, { v: rough, w: 0 });
        const R = rough * 5.2, C = -R; this.put('ramp', a0 + 46, R, { w: 1.35 }); for (let i = 0; i < 6; i++) this.put('cone', a0 + 50 + i * 2.5, R, { y: 0.8 + Math.sin(((i + 0.8) / 7) * Math.PI) * 1.9 }); this.put('stump', a0 + 72, R + rough * 0.9); this.put('cone', a0 + 72, R - rough * 1.2, { y: 0.35 }); if (L > 100) this.put('log', a0 + 84, R, { w: 2.6, v: 1 }); this.put('chest', a0 + 88, R + rough * 2.6, { w: 1.2 });
        for (let u = 44; u < L - 30; u += 4) this.put('cone', a0 + u, C + Math.sin((u / P) * 6.283) * 1.2, { y: 0.35 }); return L; }
      case 'wall': { const A = 3.9 + d * 0.5, L = Math.min(room - 2, P * 2.2); cones(a0 + 4, L - 4, (u) => sd * A * Math.sin((u / P) * 6.283), 0.35, 2.8); if (d > 0.3) { this.put('rock', a0 + P * 0.5, 0); this.put('rock', a0 + P * 1.5, 0); } return L; }
      case 'holes': { const L = Math.min(room - 2, 62), k = Math.floor(L / 12); for (let i = 0; i < k; i++) { const x = (i % 2 ? -sd : sd) * (0.7 + r() * 1.1); this.put('hole', a0 + 5 + i * 12, x); this.put('cone', a0 + 5 + i * 12, x - Math.sign(x) * 2.5, { y: 0.35 }); } return L; }
      case 'lanterns': { const k = 4; for (let i = 0; i < k; i++) { this.put('lantern', a0 + 5 + i * P * 0.52, (i % 2 ? -sd : sd) * (3 + d * 0.5), { w: 1.6, v: i }); if (i && d > 0.3) this.put('stump', a0 + 5 + (i - 0.5) * P * 0.52, (r() - 0.5) * 1.6); } return k * P * 0.52; }
      case 'gust': { this.put('gust', a0, sd, { w: 0 }); this.put('rock', a0 + 16, sd * 2.6); this.put('sapling', a0 + 24, sd * 1.5); cones(a0 + 13, 20, () => -sd * 1.9); return 38; }
      case 'poles': { const k = Math.min(3, Math.floor(room / 13)); for (let i = 0; i < k; i++) { const c = (i % 2 ? -1 : 1) * sd * 1.5; this.put('pole', a0 + 5 + i * 13, c - 1.8); this.put('pole', a0 + 5 + i * 13, c + 1.8); this.put('cone', a0 + 5 + i * 13, c, { y: 0.35 }); } return k * 13; }
      default: { const L = Math.min(room - 2, P * (first && !prog ? 2 : 1.5)), A = 1.9 + d * 0.9 + (first ? 0 : r() * 0.5); cones(a0, L, (u) => sd * A * Math.sin((u / P) * 6.283)); return L; }
    }
  }
}
