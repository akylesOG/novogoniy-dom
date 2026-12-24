/**
 * THE CLOCKWORK, pure (no Phaser): cogs that mesh when their distance is the sum of the radii, stacked double cogs, belts (twisted = reversed),
 * cams that lift rods, a differential that averages two shafts. Each connected train has one freedom; masses share momentum when they meet.
 */
export type CogId = 's' | 'm' | 'l' | 'x' | 'c';
export type CamId = 'egg' | 'clover' | 'snail';
export type PartId = CogId | CamId | 'belt';
export type OutId = 'floor' | 'roof' | 'music' | 'r0' | 'r1' | 'r2';
export const COGS: readonly CogId[] = ['s', 'm', 'l', 'x', 'c'], CAMS: readonly CamId[] = ['egg', 'clover', 'snail'];
export const isCog = (p: string): p is CogId => (COGS as readonly string[]).includes(p), isCam = (p: string): p is CamId => (CAMS as readonly string[]).includes(p);
/** pitch radii; the double cog carries a small one on the back of a large one */
export const RAD: Record<CogId, readonly number[]> = { s: [40], m: [60], l: [80], x: [120], c: [80, 40] };
export const PITCH = 8, teeth = (r: number): number => r / 4, big = (c: CogId): number => RAD[c][0];
const TAU = Math.PI * 2, TOL = 2.5, frac = (v: number): number => v - Math.floor(v), smooth = (t: number): number => t * t * (3 - 2 * t);
/** 0…1: how high a cam turned by `a` holds the roller above it */
export function lift(cam: CamId, a: number): number {
  if (cam === 'egg') return Math.pow((1 + Math.cos(a)) / 2, 1.9); if (cam === 'clover') return (1 + Math.cos(a * 3)) / 2;
  const t = frac(a / TAU); return t < 0.86 ? smooth(t / 0.86) : 1 - smooth((t - 0.86) / 0.14);
}
export interface Axle { x: number; y: number; out?: OutId; motor?: boolean; /** the cog cannot be taken off */ fixed?: boolean; cog?: CogId; cam?: CamId; a: number; w: number }
export interface Belt { a: number; b: number; tw: boolean }
export interface Diff { a: number; b: number; c: number }
type Link = { i: number; j: number; k: number; ri?: number; rj?: number };
/** pitch radii with which two cogs mesh at this distance, or null */
export function meshAt(p: CogId, q: CogId, d: number): [number, number] | null { for (const a of RAD[p]) for (const b of RAD[q]) if (Math.abs(a + b - d) < TOL && !(p === 'c' && q === 'c' && a === b)) return [a, b]; return null; }
/** two cogs that cannot sit together: teeth would run into teeth. A double cog lets others pass over its large wheel */
export function clash(p: CogId, q: CogId, d: number): boolean { if (meshAt(p, q, d)) return false; const small = (c: CogId): number => RAD[c][RAD[c].length - 1]; return d < Math.min(big(p) + small(q), small(p) + big(q)) - TOL; }

export class Clock {
  ax: Axle[]; belts: Belt[] = []; diff: Diff | null = null; w0 = 1.5; links: Link[] = []; comp: number[] = []; k: number[] = []; jam = false; /** strength of the engine: 0 = brake */ power = 1; private dirty = true;
  constructor(ax: Omit<Axle, 'a' | 'w'>[]) { this.ax = ax.map((q) => ({ ...q, a: 0, w: 0 })); }
  touch(): void { this.dirty = true; }
  dist(i: number, j: number): number { return Math.hypot(this.ax[i].x - this.ax[j].x, this.ax[i].y - this.ax[j].y); }
  /** which axle stands in the way of `cog` on axle i (−1 = fits) */
  blocker(i: number, cog: CogId): number { for (let j = 0; j < this.ax.length; j++) { const o = this.ax[j]; if (j !== i && o.cog && clash(cog, o.cog, this.dist(i, j))) return j; } return -1; }
  meshes(i: number, cog = this.ax[i].cog): { j: number; ri: number; rj: number }[] { const out: { j: number; ri: number; rj: number }[] = []; if (cog) this.ax.forEach((o, j) => { if (j === i || !o.cog) return; const m = meshAt(cog, o.cog, this.dist(i, j)); if (m) out.push({ j, ri: m[0], rj: m[1] }); }); return out; }
  /** who turns whom */
  build(): void {
    this.dirty = false; const n = this.ax.length, L: Link[] = []; this.links = L; this.jam = false; this.comp = Array(n).fill(-1); this.k = Array(n).fill(0);
    for (let i = 0; i < n; i++) for (const m of this.meshes(i)) if (m.j > i) L.push({ i, j: m.j, k: -m.ri / m.rj, ri: m.ri, rj: m.rj });
    for (const b of this.belts) if (this.ax[b.a]?.cog && this.ax[b.b]?.cog) L.push({ i: b.a, j: b.b, k: b.tw ? -1 : 1 });
    for (let s = 0; s < n; s++) { if (this.comp[s] >= 0 || !this.ax[s].cog) continue; this.comp[s] = s; this.k[s] = 1; const q = [s]; while (q.length) { const i = q.pop()!; for (const l of L) { const o = l.i === i ? l.j : l.j === i ? l.i : -1; if (o < 0) continue; const k = this.k[i] * (l.i === i ? l.k : 1 / l.k); if (this.comp[o] < 0) { this.comp[o] = s; this.k[o] = k; q.push(o); } else if (Math.abs(this.k[o] - k) > 0.004 * Math.abs(k)) this.bad.add(s); } } }
    const m = this.ax.findIndex((q) => q.motor), mc = m >= 0 ? this.comp[m] : -1; if (this.diff) { const d = this.diff, cc = this.comp[d.c]; if (cc >= 0 && (cc === mc || cc === this.comp[d.a] || cc === this.comp[d.b])) this.bad.add(cc); } this.jam = mc >= 0 && this.bad.has(mc); this.stuck = this.bad; this.bad = new Set();
  }
  private bad = new Set<number>(); stuck = new Set<number>();
  /** steady speeds as multiples of the engine (for puzzles) */
  steady(): number[] {
    if (this.dirty) this.build(); const m = this.ax.findIndex((q) => q.motor), mc = this.comp[m], out = this.ax.map((_, i) => (m >= 0 && mc >= 0 && this.comp[i] === mc && !this.stuck.has(mc) ? this.k[i] / this.k[m] : 0));
    if (this.diff) { const d = this.diff, cc = this.comp[d.c]; if (cc >= 0 && !this.stuck.has(cc) && cc !== mc) { const w = (out[d.a] + out[d.b]) / 2; this.ax.forEach((_, i) => { if (this.comp[i] === cc) out[i] = (w * this.k[i]) / this.k[d.c]; }); } } return out;
  }
  /** `grab`: a finger turning axle i at speed w */
  step(dt: number, grab: { i: number; w: number } | null = null): void {
    if (this.dirty) this.build(); const n = this.ax.length, m = this.ax.findIndex((q) => q.motor), seen = new Set<number>(), run = (c: number, drive: { i: number; w: number } | null): void => {
      if (c < 0 || seen.has(c)) return; seen.add(c); let P = 0, M = 0; for (let i = 0; i < n; i++) if (this.comp[i] === c) { const I = Math.pow(big(this.ax[i].cog!) / 60, 2); P += I * this.k[i] * this.ax[i].w; M += I * this.k[i] * this.k[i]; }
      let u = P / M; const at = (d: { i: number; w: number }): number => d.w / this.k[d.i]; if (this.stuck.has(c)) u *= Math.exp(-dt * 18); else if (grab && this.comp[grab.i] === c) u += (at(grab) - u) * (1 - Math.exp(-dt * 30)); else if (drive) u += (at(drive) - u) * (1 - Math.exp((-dt * 7) / (0.8 + 0.12 * Math.min(12, M)))); else u *= Math.exp(-dt * 0.55);
      for (let i = 0; i < n; i++) if (this.comp[i] === c) { this.ax[i].w = u * this.k[i]; this.ax[i].a += this.ax[i].w * dt; }
    };
    if (m >= 0 && this.ax[m].cog) run(this.comp[m], { i: m, w: this.w0 * this.power }); const d = this.diff;
    if (d) { for (const i of [d.a, d.b]) run(this.comp[i], null); if (this.ax[d.c].cog) run(this.comp[d.c], { i: d.c, w: (this.ax[d.a].w + this.ax[d.b].w) / 2 }); }
    for (let i = 0; i < n; i++) if (this.ax[i].cog) run(this.comp[i], null); else { this.ax[i].w = 0; }
  }
  /** turn axle i (and only it) by less than a tooth so that it falls between the teeth of j */
  settle(i: number, j: number, ri: number, rj: number): void { const A = this.ax[i], B = this.ax[j], f = Math.atan2(B.y - A.y, B.x - A.x), Ti = teeth(ri), Tj = teeth(rj), a = frac(((A.a - f) * Ti) / TAU), b = frac(((B.a - f - Math.PI) * Tj) / TAU); let e = frac(0.5 - a - b); if (e > 0.5) e -= 1; A.a += (e * TAU) / Ti; }
}

// ───────────── what a mechanism is asked to do ─────────────
/** `w` = speed as a multiple of the engine, or of axle `per` (sign matters without a cam and for the snail); `tol` = how generous; `any` = either way round; `apart` = must rise in turn with that axle */
export interface Goal { pin: number; cam?: CamId; w: number; per?: number; tol?: number; any?: boolean; apart?: number }
/** speed the goal wants right now, as a multiple of the engine */
export const wanted = (g: Goal, st: number[]): number => (g.per === undefined ? g.w : g.w * Math.abs(st[g.per]));
export function speedOk(g: Goal, st: number[]): boolean { const w = st[g.pin], z = wanted(g, st), t = (g.tol ?? 0.02) * Math.abs(z) + 0.002; if (g.per !== undefined && Math.abs(z) < 0.01) return false; return g.any || (g.cam && g.cam !== 'snail') ? Math.abs(Math.abs(w) - Math.abs(z)) < t : Math.abs(w - z) < t; }
export function meets(c: Clock, g: Goal, st = c.steady()): boolean { const p = c.ax[g.pin]; return !!p.cog && (p.cam ?? undefined) === g.cam && speedOk(g, st); }
/** how far a cam has come, whichever way it turns */
export const phaseOf = (c: Clock, i: number): number => c.ax[i].a * (c.ax[i].w < 0 ? -1 : 1);
/** the two rise in turn: roughly opposite is enough */
export const inTurn = (c: Clock, g: Goal): boolean => g.apart === undefined || Math.cos(phaseOf(c, g.pin) - phaseOf(c, g.apart)) < -0.55;
