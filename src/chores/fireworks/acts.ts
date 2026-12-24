import type { OpenEvent } from './sky';
import { SALTS, K, pack, read, unpack, type Design, type Look, type Pellet, type Save } from './data';
import { TPL, type FigId } from './figures';

/** What the crowd asks of a whole salvo. Pure: judged from what opened, where and when. */
export interface Ev extends OpenEvent { l: Look }
export interface Act { id: string; who: string; need?: (s: Save) => boolean; cloud?: boolean; score: (e: Ev[], sky: { firX: number; firY: number }) => number }
const clamp = (v: number): number => Math.min(1, Math.max(0, v)), soft = (v: number, ok: number, bad: number): number => clamp((bad - v) / (bad - ok)), best = (q: number[]): number => q.reduce((a, b) => Math.max(a, b), 0);
const pairs = (e: Ev[], f: (a: Ev, b: Ev) => number): number => best(e.flatMap((a, i) => e.map((b, j) => (i === j ? 0 : f(a, b)))));
export const ACTS: Act[] = [
  { id: 'nest', who: 'baker', score: (e) => pairs(e, (a, b) => soft(Math.hypot(a.x - b.x, a.y - b.y) / a.R, 0.25, 0.9) * soft(Math.abs(a.at - b.at), 0.9, 2.2) * (b.R < a.R * 0.85 || a.d.f !== b.d.f ? 1 : 0.5)) },
  { id: 'topper', who: 'forester', score: (e, s) => best(e.map((a) => (a.l.f === 'star' ? 1 : 0.55) * soft(Math.abs(a.x - s.firX), 45, 170) * soft(Math.abs(a.y - (s.firY - 50)), 80, 260))) },
  { id: 'ladder', who: 'postman', score: (e) => { const q = [...e].sort((a, b) => a.at - b.at); if (q.length < 3) return 0.1; let up = 0, rt = 0, lt = 0, gap = 0; for (let i = 1; i < q.length; i++) { up += q[i].y < q[i - 1].y - 20 ? 1 : 0; rt += q[i].x > q[i - 1].x + 20 ? 1 : 0; lt += q[i].x < q[i - 1].x - 20 ? 1 : 0; gap += soft(Math.abs(q[i].at - q[i - 1].at - 0.45), 0.4, 1.1); } const n = q.length - 1; return ((up / n) * 0.45 + (Math.max(rt, lt) / n) * 0.3 + (gap / n) * 0.25) * clamp(q.length / 4); } },
  { id: 'together', who: 'mayor', score: (e) => { const t = e.map((q) => q.at); return e.length < 2 ? 0.1 : soft(Math.max(...t) - Math.min(...t), 0.55, 1.8) * clamp(e.length / 4); } },
  { id: 'hush', who: 'dunya', score: (e) => { const q = [...e].sort((a, b) => a.at - b.at), z = q.at(-1); if (!z || q.length < 2) return 0.1; const quiet = q.slice(0, -1).filter((a) => a.d.w < z.d.w).length / (q.length - 1); return quiet * 0.6 + clamp((z.at - q[q.length - 2].at - 0.3) / 0.7) * 0.4; } },
  { id: 'wide', who: 'fisher', score: (e) => { const x = e.map((q) => q.x), y = e.map((q) => q.y); return e.length < 3 ? 0.15 : clamp((Math.max(...x) - Math.min(...x)) / 430) * 0.6 + clamp((Math.max(...y) - Math.min(...y)) / 260) * 0.4; } },
  { id: 'snow', who: 'sneg', score: (e) => clamp(e.reduce((s, q) => s + (q.l.kind[K.snow] > 0.4 ? 1 : 0) + (q.l.salt[3] + q.l.salt[4] > 0.6 ? 0.35 : 0), 0) / 2) },
  { id: 'cloud', who: 'watchman', cloud: true, score: (e) => (e.some((q) => q.pierced) ? 1 : e.some((q) => q.hidden > 0.6) ? 0.4 : 0.15) },
  { id: 'rainbow', who: 'painter', score: (e) => { const c = new Set<number>(); for (const q of e) q.l.salt.forEach((v, i) => { if (v > 0.08) c.add(i); }); return clamp(c.size / 5); } },
  { id: 'heart', who: 'granny', need: (s) => s.figs.heart !== undefined, score: (e) => best(e.map((a) => (a.l.f === 'heart' ? 0.7 + 0.3 * soft(a.hidden, 0.1, 0.6) : 0))) },
];
export function pickActs(s: Save, n: number, seed: number, force?: string): Act[] {
  let x = (seed * 7919 + 131) % 233280; const rnd = (): number => (x = (x * 9301 + 49297) % 233280) / 233280; const pool = ACTS.filter((a) => !a.need || a.need(s)).map((a) => ({ a, v: rnd() })).sort((p, q) => p.v - q.v).map((q) => q.a), out = s.shows === 0 ? ['nest', 'topper', 'rainbow'].map((id) => ACTS.find((a) => a.id === id)!) : pool.slice(0, n); while (out.length < n) out.push(pool.find((a) => !out.includes(a))!); const f = ACTS.find((a) => a.id === force); if (f && !out.includes(f)) out[0] = f; return out;
}
/** the salvo as a whole: how much opened, whether it met in the sky, whether you could see it */
export function salvo(e: Ev[], act: Act, sky: { firX: number; firY: number }): { task: number; all: number } { if (!e.length) return { task: 0, all: 0 }; const task = clamp(act.score(e, sky)), meet = clamp(pairs(e, (a, b) => soft(Math.abs(a.at - b.at), 1, 2.4))), seen = 1 - e.reduce((s, q) => s + q.hidden, 0) / e.length; return { task, all: clamp(0.66 * task + 0.12 * clamp(e.length / 3) + 0.11 * meet + 0.11 * seen) }; }

// ───────────── the master's own chest: always there, never saved ─────────────
const make = (id: number, f: FigId, w: 1 | 2 | 3, c: number, k: number, o: { c2?: number; i?: number; s?: number; mix?: [number, number] } = {}): Design => { const ps: Pellet[] = TPL.filter((t) => t.f === f)[o.i ?? 0].pts.map(([x, y], n) => ({ x: x * (o.s ?? 90), y: y * (o.s ?? 90), c: o.mix && n % 2 ? o.mix[0] : c, k: o.mix && n % 2 ? o.mix[1] : k, c2: o.c2 ?? -1 })); return { id, p: pack(ps), w, f, st: 2 }; };
export const STOCK: Design[] = [make(-1, 'ring', 3, 2, K.star, { c2: 6 }), make(-2, 'disc', 2, 1, K.willow), make(-3, 'star', 1, 4, K.star), make(-4, 'disc', 1, 3, K.crackle), make(-5, 'snowflake', 2, 3, K.snow, { mix: [4, K.snow] }), make(-6, 'disc', 2, 0, K.star, { c2: 5 })];
const looks = new Map<string, Look>();
export const lookOf = (d: Design): Look => { const k = d.id + d.p; let l = looks.get(k); if (!l) { if (looks.size > 80) looks.clear(); looks.set(k, (l = read(unpack(d.p), d.w, d.f))); } return l; };
void SALTS;
