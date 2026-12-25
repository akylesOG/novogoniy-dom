import type { LineKind, WallDef } from './data';

/** THE WALL, pure data: shelves of snow every ~480 units and two different ways up between each pair. World y grows downwards. */
export type HoldKind = 'knob' | 'tiny' | 'shelf' | 'crack' | 'icicle' | 'axe' | 'piton' | 'rim' | 'nest' | 'chain' | 'find' | 'chock';
export interface Hold { id: number; kind: HoldKind; x: number; y: number; /** how well it holds, 0…1 */ q: number; /** long holds: a broken line of points */ seg?: number[]; sec: number; line: number; gone?: boolean; /** seconds an icicle has carried weight */ load?: number; r?: number }
export interface IceField { x0: number; x1: number; y0: number; y1: number; sec: number; line: number; glints: { x: number; y: number; r: number }[] }
export interface Shelf { i: number; x0: number; x1: number; y: number; hold: Hold; camp?: boolean }
export interface Section { i: number; yb: number; yt: number; xl: number; xr: number; kinds: [LineKind, LineKind]; cx: [number, number]; /** her spot half way up */ nub: { x: number; y: number; x0: number; x1: number } }
export interface Wall { h: number; ground: number; holds: Hold[]; ice: IceField[]; shelves: Shelf[]; sections: Section[]; chimneys: { x: number; y0: number; y1: number }[]; finds: Hold[]; edge(y: number): [number, number]; top: Shelf; camp: Shelf }

const W = 720;
export const rngOf = (seed: number): (() => number) => { let a = (seed * 2654435761) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

export function buildWall(def: WallDef, screenH = 1560, salt = 0): Wall {
  const r = rngOf(def.seed + salt * 131), R = (a: number, b: number) => a + r() * (b - a), n = def.lines.length, hs = def.lines.map((l) => (l.includes('chimney') || l.includes('ice') ? R(490, 540) : R(440, 500)));
  const topRoom = Math.round(screenH * 0.62), footRoom = Math.round(Math.max(210, screenH * 0.2)), climb = 250 + hs.reduce((a, b) => a + b, 0), h = Math.round(topRoom + climb + footRoom), ground = h - footRoom;
  const holds: Hold[] = [], ice: IceField[] = [], shelves: Shelf[] = [], sections: Section[] = [], chimneys: Wall['chimneys'] = [], finds: Hold[] = []; let id = 0;
  const put = (kind: HoldKind, x: number, y: number, q: number, sec: number, line: number, o: Partial<Hold> = {}): Hold => { const k: Hold = { id: id++, kind, x, y, q, sec, line, ...o }; holds.push(k); return k; };
  // open sky now on the left, now on the right
  let side = r() < 0.5 ? -1 : 1; const open = Array.from({ length: n + 1 }, () => { if (r() < 0.72) side = -side; return { l: side < 0 ? R(84, 130) : -40, r: side > 0 ? W - R(84, 130) : W + 40 }; });
  let y = ground - 250;
  const edges: { y: number; l: number; r: number }[] = [{ y: h + 60, l: -60, r: W + 60 }, { y: ground - 40, l: -60, r: W + 60 }];
  for (let i = 0; i < n; i++) {
    const o = open[i], yb = i ? y : ground - 185, yt = (i ? y : ground - 250) - hs[i]; y = yt;
    const xl = Math.max(o.l, 0) + 40, xr = Math.min(o.r, W) - 40, w = xr - xl, cx: [number, number] = [xl + w * 0.21, xl + w * 0.79], mid = (yb + yt) / 2 + R(-30, 30);
    edges.push({ y: yb - 60, l: o.l, r: o.r }, { y: yt + 60, l: o.l, r: o.r });
    const nx = xl + w / 2 + R(-14, 14), nub = { x: nx, y: mid, x0: nx - 62, x1: nx + 62 };
    sections.push({ i, yb, yt, xl, xr, kinds: def.lines[i], cx, nub }); put('shelf', nub.x, nub.y, 1, i, 2, { seg: [nub.x0 + 8, nub.y, nub.x1 - 8, nub.y] });
    for (const k of [0, 1] as const) lineOf(def.lines[i][k], i, k, cx[k], yb - 100, yt + 96, xl, xr);
    // a find sits in a niche off the line: a stretch or a swing away
    if (i > 0 && finds.length < 2 && (r() < 0.5 || n - i <= 2 - finds.length)) { const L = r() < 0.5 ? 0 : 1, kind = def.lines[i][L]; if (kind !== 'ice' && kind !== 'blank') { const fx = L ? cx[1] - 118 : cx[0] + 118, fy = mid + (r() < 0.5 ? -128 : 132); const f = put('find', fx, fy, 0, i, L); finds.push(f); } }
    const camp = def.camp === i + 1, last = i === n - 1, x0 = last || camp ? xl - 30 : xl + R(0, 26), x1 = last || camp ? xr + 30 : xr - R(0, 26), hold = put('shelf', (x0 + x1) / 2, yt, 1, i, 3, { seg: [x0 + 14, yt, x1 - 14, yt] });
    shelves.push({ i, x0, x1, y: yt, hold, camp: camp || (last && def.camp === undefined) });
    if (!last) put('piton', (x0 + x1) / 2 + R(-70, 70), yt - 62, 0.9, i, 3);
  }
  edges.push({ y: y - 40, l: open[n - 1].l - 10, r: open[n - 1].r + 10 });

  function lineOf(kind: LineKind, sec: number, li: 0 | 1, x: number, y0: number, y1: number, xl: number, xr: number): void {
    const span = y0 - y1, rows = Math.max(2, Math.ceil(span / (kind === 'icicles' ? 100 : kind === 'tiny' ? 92 : 102))), at = (i: number) => y0 - (span * i) / rows, clampX = (v: number) => Math.max(xl + 14, Math.min(xr - 14, v)), sway = R(-0.6, 0.6);
    if (kind === 'blank') return;
    if (kind === 'crack') {
      const seg: number[] = [], m = Math.round((span + 40) / 34); let dx = 0; for (let i = 0; i <= m; i++) { seg.push(clampX(x + dx + Math.sin(i * 0.8 + sway * 5) * 9), y0 + 24 - ((span + 34) * i) / m); dx += R(-13, 13) + sway * 4; dx *= 0.93; }
      const c = put('crack', x, (y0 + y1) / 2, 0.82, sec, li, { seg }); void c; for (let i = 1; i < rows; i += 2) put('chock', clampX(x + (i % 4 === 1 ? 1 : -1) * R(52, 70)), at(i) + R(-10, 20), 0.6, sec, li); return;
    }
    if (kind === 'ice') {
      const f: IceField = { x0: x - 118, x1: x + 118, y0: y1 - 40, y1: y0 + 62, sec, line: li, glints: [] }; f.x0 = Math.max(xl - 10, f.x0); f.x1 = Math.min(xr + 10, f.x1);
      const m = Math.round((f.y1 - f.y0) / 84); for (let i = 0; i < m; i++) for (const s of [-1, 1]) f.glints.push({ x: (f.x0 + f.x1) / 2 + s * R(30, 74), y: f.y1 - 46 - i * ((f.y1 - f.y0 - 70) / Math.max(1, m - 1)) + R(-15, 15) + (s > 0 ? 34 : 0), r: 30 }); ice.push(f); return;
    }
    if (kind === 'chimney') { for (let i = 0; i <= rows; i++) put('rim', x + (i % 2 ? 1 : -1) * 63, at(i), 0.95, sec, li); chimneys.push({ x, y0: y1 - 24, y1: y0 + 56 }); return; }
    for (let i = 0; i <= rows; i++) {
      const s = i % 2 ? 1 : -1, xx = clampX(x + s * (kind === 'icicles' ? R(22, 38) : R(26, 48)) + Math.sin(i * 1.1 + sway * 4) * 12), yy = at(i) + R(-7, 7);
      if (kind === 'icicles' && i > 0 && i < rows && i % 3 !== 0) put('icicle', xx, yy, 0.62, sec, li);
      else if (kind === 'tiny') put('tiny', xx, yy, i % 3 === 1 ? 0.72 : 0.42, sec, li);
      else if (kind === 'nest' && i === Math.round(rows / 2)) put('nest', xx, yy, 0.95, sec, li);
      else put('knob', xx, yy, R(0.74, 0.92), sec, li);
    }
  }
  edges.sort((a, b) => b.y - a.y);
  const edge = (yy: number): [number, number] => { let i = 0; while (i < edges.length - 2 && edges[i + 1].y > yy) i++; const a = edges[i], b = edges[i + 1], t = Math.max(0, Math.min(1, (a.y - yy) / (a.y - b.y || 1))), e = t * t * (3 - 2 * t); return [a.l + (b.l - a.l) * e, a.r + (b.r - a.r) * e]; };
  const top = shelves[n - 1], camp = shelves.find((s) => s.camp) ?? top;
  return { h, ground, holds, ice, shelves, sections, chimneys, finds, edge, top, camp };
}
/** the nearest point of a hold to (x, y) */
export function pointOn(k: Hold, x: number, y: number, out: { x: number; y: number }): { x: number; y: number } {
  const s = k.seg; if (!s) { out.x = k.x; out.y = k.y; return out; }
  let best = 1e12; for (let i = 0; i < s.length - 2; i += 2) { const ax = s[i], ay = s[i + 1], dx = s[i + 2] - ax, dy = s[i + 3] - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))), px = ax + dx * t, py = ay + dy * t, d = (px - x) ** 2 + (py - y) ** 2; if (d < best) { best = d; out.x = px; out.y = py; } }
  return out;
}
export const inIce = (w: Wall, x: number, y: number): IceField | undefined => w.ice.find((f) => x > f.x0 && x < f.x1 && y > f.y0 && y < f.y1);
