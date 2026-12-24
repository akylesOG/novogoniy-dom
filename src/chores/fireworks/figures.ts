import type { Pellet } from './data';

/** Shapes the crowd recognises. A figure is a cloud of points; a shell is compared with all of them (both ways, scale and place do not matter). */
export const FIGS = ['ring', 'disc', 'willow', 'heart', 'star', 'double', 'flower', 'snowflake', 'snowfall', 'mandala', 'tree', 'smile', 'moon', 'spiral', 'fish', 'letter', 'saturn', 'bird', 'cat', 'balloon', 'gift', 'palm', 'dream', 'swarm', 'scribble', 'puff'] as const;
export type FigId = (typeof FIGS)[number];
/** `puff` is a mishap, not a page of the album */
export const ALBUM_FIGS: FigId[] = FIGS.filter((f) => f !== 'puff');
export type Pt = [number, number];
const TAU = Math.PI * 2, STEP = 0.105;
const seg = (...q: Pt[]): Pt[] => { const o: Pt[] = []; for (let i = 0; i < q.length - 1; i++) { const [ax, ay] = q[i], [bx, by] = q[i + 1], n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / STEP)); for (let k = 0; k < n; k++) o.push([ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n]); } o.push(q[q.length - 1]); return o; };
const arc = (x: number, y: number, r: number, a = 0, b = TAU, ry = r): Pt[] => { const n = Math.max(3, Math.round((Math.abs(b - a) * r) / STEP)), full = Math.abs(b - a) > 6.28; return Array.from({ length: full ? n : n + 1 }, (_, i): Pt => { const q = a + ((b - a) * i) / n; return [x + Math.cos(q) * r, y + Math.sin(q) * ry]; }); };
const grid = (f: (x: number, y: number) => boolean, s = 0.17): Pt[] => { const o: Pt[] = []; for (let y = -1, j = 0; y <= 1.01; y += s * 0.87, j++) for (let x = -1 + (j % 2) * s * 0.5; x <= 1.01; x += s) if (f(x, y)) o.push([x, y]); return o; };
const star = (R: number, r: number, n = 5): Pt[] => { const q: Pt[] = []; for (let i = 0; i <= n * 2; i++) { const a = -Math.PI / 2 + (i / (n * 2)) * TAU, k = i % 2 ? r : R; q.push([Math.cos(a) * k, Math.sin(a) * k]); } return seg(...q); };
const inHeart = (x: number, y: number): boolean => { const X = x * 1.15, Y = -y * 1.15 + 0.12; return (X * X + Y * Y - 1) ** 3 - X * X * Y ** 3 <= 0; };
const heart: Pt[] = Array.from({ length: 56 }, (_, i): Pt => { const t = (i / 56) * TAU; return [(16 * Math.sin(t) ** 3) / 17, -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 17]; });
const snow = (branch: boolean): Pt[] => { const o: Pt[] = []; for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU - Math.PI / 2, c = Math.cos(a), s = Math.sin(a), R = (x: number, y: number): Pt => [x * c - y * s, x * s + y * c]; o.push(...seg(R(0.1, 0), R(1, 0))); if (branch) for (const d of [-1, 1]) o.push(...seg(R(0.55, 0), R(0.8, d * 0.27))); } return o; };
const spiral = (turn: number): Pt[] => Array.from({ length: 60 }, (_, i): Pt => { const t = i / 59, a = Math.pow(t, 0.65) * turn * TAU - 1.6; return [Math.cos(a) * t, Math.sin(a) * t]; });
type Tpl = { f: FigId; pts: Pt[]; rots?: number[]; tol?: number };
const D = Math.PI / 180;
/** the first variant of a figure is the one the master chalks */
export const TPL: Tpl[] = [
  { f: 'ring', pts: arc(0, 0, 1) }, { f: 'double', pts: [...arc(0, 0, 1), ...arc(0, 0, 0.55)] }, { f: 'double', pts: [...arc(0, 0, 1), ...arc(0, 0, 0.32)] }, { f: 'double', pts: [...arc(0, 0, 1), ...arc(0, 0, 0.72)] }, { f: 'disc', pts: grid((x, y) => x * x + y * y <= 1), tol: 0.85 },
  { f: 'heart', pts: heart }, { f: 'heart', pts: grid(inHeart), tol: 0.8 },
  { f: 'star', pts: star(1, 0.42), rots: [0, 36 * D] }, { f: 'star', pts: seg(...[0, 2, 4, 1, 3, 0].map((i): Pt => [Math.cos(-Math.PI / 2 + (i / 5) * TAU), Math.sin(-Math.PI / 2 + (i / 5) * TAU)])), rots: [0, 36 * D] },
  { f: 'snowflake', tol: 0.72, pts: snow(true), rots: [0, 15 * D, 30 * D, 45 * D] }, { f: 'snowflake', tol: 0.72, pts: snow(false), rots: [0, 15 * D, 30 * D, 45 * D] },
  { f: 'tree', pts: seg([0, -1], [0.34, -0.42], [0.18, -0.42], [0.52, 0.12], [0.3, 0.12], [0.7, 0.72], [-0.7, 0.72], [-0.3, 0.12], [-0.52, 0.12], [-0.18, -0.42], [-0.34, -0.42], [0, -1]).concat(seg([0, 0.72], [0, 1])) }, { f: 'tree', pts: seg([0, -1], [0.68, 0.75], [-0.68, 0.75], [0, -1]).concat(seg([0, 0.75], [0, 1])) }, { f: 'tree', pts: seg([0, -1], [0.75, 0.8], [-0.75, 0.8], [0, -1]) }, { f: 'tree', pts: grid((x, y) => y > -0.95 && y < 0.8 && Math.abs(x) < (y + 1) * 0.4) },
  { f: 'smile', pts: [...arc(0, 0, 1), ...arc(-0.35, -0.3, 0.05, 0, 3), ...arc(0.35, -0.3, 0.05, 0, 3), ...arc(0, 0.05, 0.55, 0.4, Math.PI - 0.4)] }, { f: 'smile', pts: [...arc(-0.5, -0.6, 0.08, 0, 3), ...arc(0.5, -0.6, 0.08, 0, 3), ...arc(0, -0.2, 1, 0.3, Math.PI - 0.3, 0.8)] },
  { f: 'moon', pts: [...arc(0, 0, 1, 50 * D, 310 * D), ...arc(0.42, 0, 0.8, 74 * D, 286 * D)] }, { f: 'moon', pts: [...arc(0, 0, 1, -130 * D, 130 * D), ...arc(-0.42, 0, 0.8, -106 * D, 106 * D)] },
  { f: 'spiral', pts: spiral(2.4), rots: [0, 90 * D, 180 * D, 270 * D] }, { f: 'spiral', pts: spiral(2.4).map(([x, y]): Pt => [-x, y]), rots: [0, 90 * D, 180 * D, 270 * D] }, { f: 'spiral', pts: spiral(1.7), rots: [0, 90 * D, 180 * D, 270 * D] }, { f: 'spiral', pts: spiral(1.7).map(([x, y]): Pt => [-x, y]), rots: [0, 90 * D, 180 * D, 270 * D] },
  { f: 'fish', pts: [...arc(-0.2, 0, 0.78, 0.35, TAU - 0.35, 0.5), ...seg([0.53, 0.17], [1, 0.48], [1, -0.48], [0.53, -0.17]), [-0.62, -0.1]] }, { f: 'fish', pts: [...arc(0.2, 0, 0.78, Math.PI + 0.35, Math.PI * 3 - 0.35, 0.5), ...seg([-0.53, 0.17], [-1, 0.48], [-1, -0.48], [-0.53, -0.17]), [0.62, -0.1]] },
  { f: 'letter', pts: seg([-0.85, 1], [-0.85, -1], [0, 0.2], [0.85, -1], [0.85, 1]) }, { f: 'letter', pts: seg([-1, 1], [-0.62, -1], [0, 0.6], [0.62, -1], [1, 1]) },
  { f: 'saturn', pts: [...arc(0, 0, 0.5), ...arc(0, 0, 1, 0, TAU, 0.26)] }, { f: 'saturn', pts: [...grid((x, y) => x * x + y * y < 0.26), ...arc(0, 0, 1, 0, TAU, 0.26)] }, { f: 'saturn', pts: [...arc(0, 0, 0.55), ...seg([-1, 0], [1, 0])], rots: [0, -25 * D, 25 * D] },
  { f: 'bird', pts: [...arc(-0.5, 0.2, 0.52, Math.PI + 0.25, TAU - 0.05), ...arc(0.5, 0.2, 0.52, Math.PI + 0.05, TAU - 0.25)] }, { f: 'bird', pts: seg([-1, -0.4], [0, 0.35], [1, -0.4]) }, { f: 'bird', pts: [...seg([-1, -0.45], [0, 0.2], [1, -0.45]), ...seg([-1, 0.5], [0, 0.2], [1, 0.5])] },
  { f: 'cat', pts: [...arc(0, 0.18, 0.82), ...seg([-0.72, -0.25], [-0.72, -1], [-0.26, -0.6]), ...seg([0.72, -0.25], [0.72, -1], [0.26, -0.6]), [-0.3, 0.05], [0.3, 0.05], [0, 0.35], ...seg([-0.4, 0.4], [-0.75, 0.32]), ...seg([0.4, 0.4], [0.75, 0.32])] }, { f: 'cat', pts: [...arc(0, 0.18, 0.82), ...seg([-0.72, -0.25], [-0.72, -1], [-0.26, -0.6]), ...seg([0.72, -0.25], [0.72, -1], [0.26, -0.6])] },
  { f: 'balloon', pts: [...arc(0, -0.38, 0.6), ...seg([0, 0.24], [0.06, 0.5], [-0.05, 0.75], [0.03, 1])] },
  { f: 'gift', pts: [...seg([-0.8, -0.8], [0.8, -0.8], [0.8, 0.8], [-0.8, 0.8], [-0.8, -0.8]), ...seg([0, -0.8], [0, 0.8]), ...seg([-0.8, 0], [0.8, 0])] }, { f: 'gift', pts: seg([-0.8, -0.8], [0.8, -0.8], [0.8, 0.8], [-0.8, 0.8], [-0.8, -0.8]) },
];
export const outline = (f: FigId): Pt[] | undefined => TPL.find((t) => t.f === f)?.pts;
const norm = (q: Pt[]): Pt[] => { let a = 9e9, b = -9e9, c = 9e9, d = -9e9; for (const [x, y] of q) { a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); d = Math.max(d, y); } const s = Math.max(b - a, d - c, 1e-6) / 2, X = (a + b) / 2, Y = (c + d) / 2; return q.map(([x, y]): Pt => [(x - X) / s, (y - Y) / s]); };
const READY = TPL.flatMap((t) => (t.rots ?? [0]).map((r) => ({ f: t.f, tol: t.tol ?? 1, pts: norm(t.pts.map(([x, y]): Pt => [x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r)])) })));
/** mean distance both ways, in half-sizes of the figure; stray pellets and gaps count, wobbly fingers are forgiven */
function apart(a: Pt[], b: Pt[], cut: number): number { const one = (p: Pt[], q: Pt[], left: number): number => { const n = p.length, stop = left * n; let s = 0; for (let i = 0; i < n && s < stop; i++) { const [X, y] = p[i]; let m = 9; for (const [u, v] of q) { const d = (X - u) * (X - u) + (y - v) * (y - v); if (d < m) m = d; } s += Math.max(0, Math.sqrt(m) - 0.035); } return s / n; }; const e = one(a, b, cut); return e >= cut ? 9 : e + one(b, a, cut - e); }
/** share of the mass that repeats m times around the middle */
function order(ps: Pellet[]): number { let best = 0; for (let m = 3; m <= 12; m++) { let c = 0, s = 0, w = 0; for (const p of ps) { const r = Math.hypot(p.x, p.y), a = Math.atan2(p.y, p.x) * m; if (r < 18) continue; c += Math.cos(a) * r; s += Math.sin(a) * r; w += r; } if (w) best = Math.max(best, Math.hypot(c, s) / w); } return best; }
const LIMIT = 0.25;
export function figureOf(ps: Pellet[], kind: number[], sep: number): { f: FigId; conf: number } {
  if (ps.length < 6) return { f: 'puff', conf: 0 }; if (lean(ps) > 46) return { f: 'scribble', conf: 0 }; const q = norm(ps.map((p): Pt => [p.x, p.y])); let f: FigId = 'scribble', d = 9; for (const t of READY) { const e = apart(q, t.pts, Math.min(d, LIMIT + 0.01) * t.tol) / t.tol; if (e < d) { d = e; f = t.f; } }
  let conf = Math.min(1, Math.max(0, 1 - (d - 0.05) / (LIMIT - 0.05))); if (d > LIMIT) { f = 'scribble'; conf = 0; }
  const plain = f === 'disc' || f === 'ring' || f === 'double' || f === 'scribble', even = balance(ps);
  if (f === 'scribble' && even && order(ps) > 0.3) { f = 'mandala'; conf = 0.9; } if (f === 'scribble' && even && ps.length > 40) { f = 'disc'; conf = 0.5; }
  if (plain) { const [, wil, sno, , , com, slp, bee] = kind; const m: [number, number, FigId][] = [[wil, 0.5, 'willow'], [sno, 0.5, 'snowfall'], [bee, 0.4, 'swarm'], [com, ps.length < 40 ? 0.5 : 0.75, 'palm'], [slp, 0.28, 'dream']]; const hit = m.find((v) => v[0] >= v[1]); if (hit) return { f: hit[2], conf: Math.max(conf, 0.8) }; if (sep > 0.6 && (f === 'disc' || f === 'mandala' || f === 'double')) return { f: 'flower', conf: Math.max(conf, 0.85) }; }
  return { f, conf };
}
/** heavy on one side = it will not fly straight */
const lean = (ps: Pellet[]): number => { let x = 0, y = 0; for (const p of ps) { x += p.x; y += p.y; } return Math.hypot(x, y) / ps.length; };
export const balance = (ps: Pellet[]): boolean => lean(ps) < 26;
