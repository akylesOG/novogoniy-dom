/**
 * Ice-sculpture art — baked ONCE at 1× (keys prefixed 'icesculpt.' are freed on exit by main.ts hygiene).
 *   scene.<H>.<phase>: pond backdrop for the time of day · block / in.<design>: the ice block and the clean carved sculpture
 *   rough.<design> (chisel marks the rasp removes) · haze.<design> (matte frost the cloth / torch polishes off)
 *   tools: saw / chisel / mallet / rasp / engraver / cloth / torch · judge + score board · mould frame + bucket
 *   shard / chip brushes / soft brush / flake / lantern · sheen (dynamic canvas)
 */
import type { DayPhase } from '../../core/clock';
import { canvasTex, circ, css, ell, fir, rngFrom, type Ctx } from '../../scenes/map/canvas';

export type Design = 'swan' | 'fish' | 'star' | 'bunny' | 'tree' | 'heart' | 'moon';
export interface Pt { x: number; y: number }
/** unlock: number of finished runs (timesDone) needed */
export const DESIGNS: { id: Design; unlock: number }[] = [
  { id: 'swan', unlock: 0 }, { id: 'fish', unlock: 0 }, { id: 'star', unlock: 0 }, { id: 'bunny', unlock: 0 },
  { id: 'tree', unlock: 1 }, { id: 'heart', unlock: 3 }, { id: 'moon', unlock: 5 },
];
/** tools: the engraver (details stage) unlocks after the first sculpture, the blow-torch (alt. polish) after 3, free carving after 1 */
export const UNLOCK = { engraver: 1, torch: 3, free: 1 } as const;
export const BW = 540, BH = 560, S = 200; // block size, design scale (design coords −1..1 → px from the block centre)
export const G = 12, GX = Math.ceil(BW / G), GY = Math.ceil(BH / G); // carving grid
export const KEYS = {
  block: 'icesculpt.block', lantern: 'icesculpt.lantern', chisel: 'icesculpt.chisel', flake: 'icesculpt.flake', sheen: 'icesculpt.sheen',
  saw: 'icesculpt.saw', mallet: 'icesculpt.mallet', rasp: 'icesculpt.rasp', engraver: 'icesculpt.engraver', cloth: 'icesculpt.cloth', torch: 'icesculpt.torch',
  shard: 'icesculpt.shard', brush: 'icesculpt.brush', judge: 'icesculpt.judge', board: 'icesculpt.board', mould: 'icesculpt.mould', bucket: 'icesculpt.bucket',
  hazeFree: 'icesculpt.haze.free',
};
export const chipKey = (i: number) => `icesculpt.chip${i}`;
export const inKey = (d: Design) => `icesculpt.in.${d}`;
export const roughKey = (d: Design) => `icesculpt.rough.${d}`;
export const hazeKey = (d: Design) => `icesculpt.haze.${d}`;
export const sceneKey = (H: number, ph: DayPhase) => `icesculpt.scene.${H}.${ph}`;
export const previewKey = (d: Design) => `icesculpt.prev.${d}`;

// ── outlines (design coords, y down) ────────────────────────────────────────────────────────────
type Raw = { pts: [number, number][]; smooth: boolean };
const arc = (cx: number, cy: number, r: number, a0: number, a1: number, n: number): [number, number][] =>
  Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });
const RAW: Record<Design, () => Raw> = {
  swan: () => ({ smooth: true, pts: [[-0.82, -0.78], [-0.6, -0.84], [-0.55, -1], [-0.4, -0.98], [-0.34, -0.82], [-0.3, -0.5], [-0.2, -0.2], [0.1, -0.08], [0.5, -0.08], [0.9, -0.4], [0.8, 0.05], [0.65, 0.35], [0.3, 0.6], [-0.15, 0.65], [-0.5, 0.5], [-0.62, 0.22], [-0.6, -0.1], [-0.55, -0.4], [-0.6, -0.65]] }),
  fish: () => ({ smooth: true, pts: [[-1, 0], [-0.7, -0.36], [-0.2, -0.52], [0.3, -0.32], [0.58, -0.06], [0.95, -0.5], [0.84, 0], [0.95, 0.5], [0.58, 0.06], [0.3, 0.32], [-0.2, 0.52], [-0.7, 0.36]] }),
  star: () => ({ smooth: false, pts: Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.46 : 1; return [Math.cos(a) * r, Math.sin(a) * r + 0.05] as [number, number]; }) }),
  bunny: () => ({ smooth: true, pts: [[-0.3, -1], [-0.5, -0.75], [-0.42, -0.45], [-0.56, -0.3], [-0.5, -0.05], [-0.7, 0.2], [-0.8, 0.6], [-0.6, 0.92], [0, 0.97], [0.6, 0.92], [0.8, 0.6], [0.7, 0.2], [0.5, -0.05], [0.56, -0.3], [0.42, -0.45], [0.5, -0.75], [0.3, -1], [0.15, -0.72], [0, -0.46], [-0.15, -0.72]] }),
  tree: () => ({ smooth: false, pts: [[0, -1], [0.45, -0.45], [0.22, -0.45], [0.6, 0.05], [0.3, 0.05], [0.78, 0.6], [0.15, 0.6], [0.15, 0.95], [-0.15, 0.95], [-0.15, 0.6], [-0.78, 0.6], [-0.3, 0.05], [-0.6, 0.05], [-0.22, -0.45], [-0.45, -0.45]] }),
  heart: () => ({ smooth: false, pts: Array.from({ length: 72 }, (_, i) => { const t = (i / 72) * Math.PI * 2; return [(16 * Math.sin(t) ** 3) / 17, -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 17 + 0.05] as [number, number]; }) }),
  moon: () => ({ smooth: false, pts: [...arc(0, 0, 1, -0.875, -5.41, 48), ...arc(0.5, 0, 0.78, 1.387, 4.896, 40)] }),
};

/** engraving details (feathers, scales, eyes…) as open polylines in design coords; circles are closed loops */
const ring = (x: number, y: number, r: number): [number, number][] => arc(x, y, r, -Math.PI / 2, Math.PI * 1.5, 16);
const DETAILS: Record<Design, [number, number][][]> = {
  swan: [ring(-0.47, -0.88, 0.07), [[-0.1, 0.05], [0.2, -0.02], [0.5, 0.0], [0.7, -0.2]], [[-0.2, 0.22], [0.15, 0.18], [0.45, 0.2], [0.62, 0.1]], [[-0.3, 0.4], [0.0, 0.4], [0.3, 0.42], [0.48, 0.34]]],
  fish: [ring(-0.62, -0.08, 0.08), [[-0.36, -0.3], [-0.28, 0], [-0.36, 0.3]], [[-0.14, -0.18], [0.0, -0.04], [0.14, -0.18], [0.28, -0.04]], [[-0.14, 0.12], [0.0, 0.26], [0.14, 0.12], [0.28, 0.24]], [[0.64, 0], [0.84, -0.28]], [[0.64, 0], [0.84, 0.28]]],
  star: Array.from({ length: 5 }, (_, i) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5; return [[0, 0.05], [Math.cos(a) * 0.72, Math.sin(a) * 0.72 + 0.05]] as [number, number][]; }),
  bunny: [ring(-0.2, -0.05, 0.07), ring(0.2, -0.05, 0.07), [[-0.14, 0.18], [0, 0.27], [0.14, 0.18]], [[-0.3, -0.86], [-0.33, -0.66], [-0.27, -0.52]], [[0.3, -0.86], [0.33, -0.66], [0.27, -0.52]], [[-0.4, 0.55], [0, 0.66], [0.4, 0.55]]],
  tree: [ring(0, -0.62, 0.07), [[-0.32, -0.25], [0, -0.12], [0.36, -0.28]], [[-0.45, 0.3], [0, 0.46], [0.45, 0.3]], [[-0.15, 0.1], [0.12, 0.2]]],
  heart: [Array.from({ length: 25 }, (_, i) => { const t = (i / 24) * Math.PI * 2; return [(16 * Math.sin(t) ** 3) / 40, -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 40 + 0.02] as [number, number]; }), [[-0.62, -0.42], [-0.7, -0.15], [-0.55, 0.12]]],
  moon: [ring(-0.6, -0.28, 0.07), [[-0.74, 0.08], [-0.6, 0.22], [-0.46, 0.16]], ring(-0.74, -0.58, 0.07), ring(-0.62, 0.58, 0.09)],
};

function catmull(p: [number, number][]): Pt[] {
  const out: Pt[] = [], n = p.length;
  for (let i = 0; i < n; i++) {
    const a = p[(i + n - 1) % n], b = p[i], c = p[(i + 1) % n], d = p[(i + 2) % n];
    for (let k = 0; k < 12; k++) {
      const t = k / 12, t2 = t * t, t3 = t2 * t, f = (u: number, v: number, w: number, z: number) => 0.5 * (2 * v + (-u + w) * t + (2 * u - 5 * v + 4 * w - z) * t2 + (-u + 3 * v - 3 * w + z) * t3);
      out.push({ x: f(a[0], b[0], c[0], d[0]), y: f(a[1], b[1], c[1], d[1]) });
    }
  }
  return out;
}
/** resample a polyline (px) at equal spacing */
function resample(poly: Pt[], step: number, closed: boolean): Pt[] {
  const segs: number[] = []; let total = 0; const m = closed ? poly.length : poly.length - 1;
  for (let i = 0; i < m; i++) { const a = poly[i], b = poly[(i + 1) % poly.length], l = Math.hypot(b.x - a.x, b.y - a.y); segs.push(l); total += l; }
  const n = Math.max(2, Math.round(total / step)), out: Pt[] = [];
  let i = 0, acc = 0;
  for (let k = 0; k < (closed ? n : n + 1); k++) {
    const want = (k / n) * total;
    while (i < segs.length - 1 && acc + segs[i] < want) { acc += segs[i]; i++; }
    const a = poly[i], b = poly[(i + 1) % poly.length], u = segs[i] ? Math.min(1, (want - acc) / segs[i]) : 0;
    out.push({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u });
  }
  return out;
}
/** equal-spaced closed outline in px, relative to the block centre */
const cache = new Map<Design, Pt[]>();
export function outline(d: Design): Pt[] {
  const hit = cache.get(d); if (hit) return hit;
  const raw = RAW[d](), base: Pt[] = raw.smooth ? catmull(raw.pts) : raw.pts.map(([x, y]) => ({ x, y }));
  const out = resample(base.map((p) => ({ x: p.x * S, y: p.y * S })), 7, true);
  cache.set(d, out); return out;
}
/** engraving strokes in px relative to the block centre, sampled every 6 px */
export function details(d: Design): Pt[][] {
  return DETAILS[d].map((s) => resample(s.map(([x, y]) => ({ x: x * S, y: y * S })), 6, false));
}
export function inside(poly: Pt[], x: number, y: number): boolean {
  let r = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) r = !r;
  }
  return r;
}

// ── free-carving shapes: the grid of remaining ice, 6 bits per char ───────────────────────────────
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
export function encodeBits(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; i += 6) { let v = 0; for (let k = 0; k < 6; k++) v |= (b[i + k] ? 1 : 0) << k; s += ABC[v]; }
  return s;
}
export function decodeBits(s: string, n: number): Uint8Array {
  const b = new Uint8Array(n);
  for (let i = 0; i < s.length; i++) { const v = Math.max(0, ABC.indexOf(s[i])); for (let k = 0; k < 6 && i * 6 + k < n; k++) b[i * 6 + k] = (v >> k) & 1; }
  return b;
}

// ── helpers ─────────────────────────────────────────────────────────────────────────────────────
function grad(c: Ctx, x0: number, y0: number, x1: number, y1: number, stops: [number, string][]): CanvasGradient {
  const g = c.createLinearGradient(x0, y0, x1, y1); stops.forEach(([o, col]) => g.addColorStop(o, col)); return g;
}
function rrPath(c: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
function polyPath(c: Ctx, pts: Pt[], ox: number, oy: number): void {
  c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p.x + ox, p.y + oy) : c.moveTo(p.x + ox, p.y + oy))); c.closePath();
}

/** crystal-clear translucent blue ice block */
function drawBlock(c: Ctx): void {
  const rnd = rngFrom('iceblk');
  c.save(); rrPath(c, 0, 0, BW, BH, 44); c.clip();
  c.fillStyle = grad(c, 0, 0, BW * 0.35, BH, [[0, 'rgba(214,246,255,0.86)'], [0.4, 'rgba(120,200,240,0.82)'], [0.78, 'rgba(58,138,205,0.86)'], [1, 'rgba(34,92,170,0.9)']]); c.fillRect(0, 0, BW, BH);
  for (let k = 0; k < 5; k++) {
    c.fillStyle = css(k % 2 ? 0xc8f0ff : 0x2a78c0, 0.1 + k * 0.012); c.beginPath(); const y0 = 30 + k * 108; c.moveTo(-10, y0);
    for (let x = 0; x <= BW + 60; x += 70) c.lineTo(x, y0 + (rnd() - 0.4) * 60);
    c.lineTo(BW + 10, y0 + 130); c.lineTo(-10, y0 + 140); c.closePath(); c.fill();
  }
  const w = c.createRadialGradient(100, 60, 10, 100, 60, 400); w.addColorStop(0, 'rgba(255,204,160,0.4)'); w.addColorStop(1, 'rgba(255,204,160,0)'); c.fillStyle = w; c.fillRect(0, 0, BW, BH);
  const b = c.createRadialGradient(BW * 0.7, BH, 10, BW * 0.7, BH, 330); b.addColorStop(0, 'rgba(150,230,255,0.4)'); b.addColorStop(1, 'rgba(150,230,255,0)'); c.fillStyle = b; c.fillRect(0, 0, BW, BH);
  c.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    let x = rnd() * BW, y = rnd() * BH, a = rnd() * 6.28; const pts: number[][] = [[x, y]];
    for (let k = 0; k < 5; k++) { a += (rnd() - 0.5) * 1; x += Math.cos(a) * 30; y += Math.sin(a) * 30; pts.push([x, y]); }
    for (const [dx, col, lw] of [[2, 'rgba(10,50,110,0.28)', 3], [0, 'rgba(235,252,255,0.5)', 1.6]] as [number, string, number][]) {
      c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); pts.forEach(([px, py], j) => (j ? c.lineTo(px + dx, py + dx) : c.moveTo(px + dx, py + dx))); c.stroke();
    }
  }
  for (let i = 0; i < 40; i++) {
    const x = rnd() * BW, y = rnd() * BH, r = 2 + rnd() * rnd() * 11;
    c.strokeStyle = 'rgba(232,250,255,0.6)'; c.lineWidth = 1.5; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); c.fillStyle = 'rgba(190,236,252,0.14)'; c.fill();
    ell(c, x - r * 0.35, y - r * 0.4, r * 0.3, r * 0.18, 0xffffff, 0.85, -0.6);
  }
  c.fillStyle = grad(c, 0, 0, BW, BH * 0.7, [[0, 'rgba(255,255,255,0)'], [0.38, 'rgba(255,255,255,0.26)'], [0.46, 'rgba(255,255,255,0.04)'], [0.58, 'rgba(255,255,255,0.2)'], [1, 'rgba(255,255,255,0)']]);
  c.beginPath(); c.moveTo(0, 0); c.lineTo(BW * 0.85, 0); c.lineTo(0, BH * 0.85); c.closePath(); c.fill();
  c.strokeStyle = 'rgba(255,255,255,0.4)'; c.lineWidth = 3; rrPath(c, 16, 16, BW - 32, BH - 32, 32); c.stroke();
  c.strokeStyle = 'rgba(20,70,140,0.25)'; c.lineWidth = 6; rrPath(c, 22, 24, BW - 44, BH - 44, 30); c.stroke();
  c.restore();
  c.strokeStyle = 'rgba(236,252,255,0.95)'; c.lineWidth = 4; rrPath(c, 2, 2, BW - 4, BH - 4, 42); c.stroke();
}

/** matte frost: rough = chisel marks hugging the edge (removed by the rasp), haze = dull film all over (removed by polishing) */
function drawRough(c: Ctx, o: Pt[], seed: string): void {
  const rnd = rngFrom(seed), ox = BW / 2, oy = BH / 2;
  c.save(); polyPath(c, o, ox, oy); c.lineWidth = 34; c.lineJoin = 'round'; c.strokeStyle = '#000'; c.stroke(); c.restore();
  c.save(); c.globalCompositeOperation = 'source-in'; c.fillStyle = 'rgba(236,246,255,0.62)'; c.fillRect(0, 0, BW, BH); c.restore();
  c.save(); polyPath(c, o, ox, oy); c.clip(); c.globalCompositeOperation = 'destination-over'; c.fillStyle = 'rgba(236,246,255,0.14)'; c.fillRect(0, 0, BW, BH); c.restore();
  // deeper frost on the rim, chisel scars across it
  c.save(); c.globalCompositeOperation = 'source-atop';
  c.lineJoin = 'round'; c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 18; polyPath(c, o, ox, oy); c.stroke();
  c.lineCap = 'round';
  for (let i = 0; i < o.length; i += 2) {
    const p = o[i], a = rnd() * 6.28, l = 6 + rnd() * 16;
    c.strokeStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.85)' : 'rgba(40,90,160,0.35)'; c.lineWidth = 1.5 + rnd() * 2.5;
    c.beginPath(); c.moveTo(p.x + ox - Math.cos(a) * l, p.y + oy - Math.sin(a) * l); c.lineTo(p.x + ox + Math.cos(a) * l, p.y + oy + Math.sin(a) * l); c.stroke();
  }
  for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(255,255,255,${0.25 + rnd() * 0.5})`; c.fillRect(rnd() * BW, rnd() * BH, 1 + rnd() * 3, 1 + rnd() * 2); }
  c.restore();
}
function drawHaze(c: Ctx, clip: (c: Ctx) => void, seed: string): void {
  const rnd = rngFrom(seed);
  c.save(); clip(c); c.clip();
  c.fillStyle = 'rgba(228,240,252,0.42)'; c.fillRect(0, 0, BW, BH);
  for (let i = 0; i < 1400; i++) { c.fillStyle = `rgba(255,255,255,${0.2 + rnd() * 0.4})`; c.fillRect(rnd() * BW, rnd() * BH, 1 + rnd() * 2.5, 1 + rnd() * 2.5); }
  for (let i = 0; i < 24; i++) { c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 1; c.beginPath(); const x = rnd() * BW, y = rnd() * BH; c.moveTo(x, y); c.quadraticCurveTo(x + 30, y + rnd() * 30 - 15, x + 50 + rnd() * 40, y + rnd() * 20 - 10); c.stroke(); }
  c.restore();
}

export function bakeDesign(scene: Phaser.Scene, d: Design): void {
  const o = outline(d), ox = BW / 2, oy = BH / 2;
  canvasTex(scene, KEYS.block, BW, BH, drawBlock);
  canvasTex(scene, KEYS.hazeFree, BW, BH, (c) => drawHaze(c, (cc) => rrPath(cc, 0, 0, BW, BH, 44), 'hzf'));
  canvasTex(scene, inKey(d), BW, BH, (c) => {
    c.save(); polyPath(c, o, ox, oy); c.clip(); drawBlock(c);
    const g = c.createRadialGradient(ox - 40, oy - 60, 10, ox, oy, 280); g.addColorStop(0, 'rgba(255,255,255,0.4)'); g.addColorStop(1, 'rgba(120,210,255,0.05)'); c.fillStyle = g; c.fillRect(0, 0, BW, BH);
    c.lineJoin = 'round'; c.strokeStyle = 'rgba(20,80,160,0.3)'; c.lineWidth = 14; polyPath(c, o, ox + 4, oy + 7); c.stroke();
    c.strokeStyle = 'rgba(210,246,255,0.55)'; c.lineWidth = 10; polyPath(c, o, ox - 2, oy - 3); c.stroke();
    c.restore();
    c.lineJoin = 'round'; c.strokeStyle = 'rgba(240,253,255,0.95)'; c.lineWidth = 4; polyPath(c, o, ox, oy); c.stroke();
    c.strokeStyle = 'rgba(120,200,255,0.8)'; c.lineWidth = 1.5; polyPath(c, o, ox + 3, oy + 4); c.stroke();
  });
  canvasTex(scene, roughKey(d), BW, BH, (c) => drawRough(c, o, 'rg' + d));
  canvasTex(scene, hazeKey(d), BW, BH, (c) => drawHaze(c, (cc) => polyPath(cc, o, ox, oy), 'hz' + d));
}

export function bakePreview(scene: Phaser.Scene, d: Design): void {
  const o = outline(d);
  canvasTex(scene, previewKey(d), 160, 160, (c) => {
    const k = 66 / S, p = o.map((q) => ({ x: q.x * k, y: q.y * k }));
    c.lineJoin = 'round'; polyPath(c, p, 80, 80); c.fillStyle = grad(c, 0, 20, 0, 140, [[0, 'rgba(226,250,255,0.95)'], [1, 'rgba(110,190,240,0.95)']]); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.95)'; c.lineWidth = 3; c.stroke(); c.strokeStyle = 'rgba(30,90,170,0.5)'; c.lineWidth = 1.5; polyPath(c, p, 82, 83); c.stroke();
    ell(c, 66, 58, 14, 5, 0xffffff, 0.7, -0.6);
  });
}
/** gallery thumbnail of a free-carved shape (ice grid bits) */
export function bakeFreeThumb(scene: Phaser.Scene, key: string, shape: string): void {
  canvasTex(scene, key, 160, 160, (c) => {
    const b = decodeBits(shape, GX * GY), k = 140 / BH, ox = 80 - (BW * k) / 2, oy = 10;
    c.fillStyle = grad(c, 0, 10, 0, 150, [[0, 'rgba(226,250,255,0.95)'], [1, 'rgba(110,190,240,0.95)']]);
    c.beginPath();
    for (let y = 0; y < GY; y++) for (let x = 0; x < GX; x++) if (b[y * GX + x]) { c.moveTo(ox + (x + 0.5) * G * k + G * k * 0.75, oy + (y + 0.5) * G * k); c.arc(ox + (x + 0.5) * G * k, oy + (y + 0.5) * G * k, G * k * 0.75, 0, 7); }
    c.fill(); ell(c, 60, 50, 14, 5, 0xffffff, 0.6, -0.6);
  });
}

/** dynamic sheen canvas for one design; draw(t) sweeps a bright band across the carved shape (t 0→1) */
export function makeSheen(scene: Phaser.Scene, d: Design): (t: number) => void {
  if (scene.textures.exists(KEYS.sheen)) scene.textures.remove(KEYS.sheen);
  const ct = scene.textures.createCanvas(KEYS.sheen, BW, BH)!, c = ct.getContext(), o = outline(d);
  return (t: number) => {
    c.clearRect(0, 0, BW, BH); c.save(); polyPath(c, o, BW / 2, BH / 2); c.clip();
    const x0 = -500 + t * (BW + 600);
    const g = c.createLinearGradient(x0, 0, x0 + 300, 180);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,0.95)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, BW, BH); c.restore(); ct.refresh();
  };
}

// ── backdrop per time of day ────────────────────────────────────────────────────────────────────
const SKY: Record<DayPhase, { sky: string[]; hill: number; snow: string[]; pond: string[]; stars: number; orb: [number, number] }> = {
  night: { sky: ['#060a24', '#121a4c', '#24306e', '#3a4688'], hill: 0x2a3166, snow: ['#7d8cc0', '#5d6ea6', '#36477e'], pond: ['#4a5c96', '#203a72', '#0e2250'], stars: 120, orb: [0xfff3dc, 0.95] },
  dawn: { sky: ['#232a66', '#6a5c9e', '#e8988e', '#ffd2a0'], hill: 0x5a568e, snow: ['#d8d6ee', '#aab4dc', '#7184bd'], pond: ['#9a90c4', '#4a64a0', '#203e74'], stars: 30, orb: [0xffe2b0, 0.85] },
  day: { sky: ['#5f93d8', '#8fbaee', '#cfe2f8', '#f6f0e6'], hill: 0x8fa6d6, snow: ['#f2f6ff', '#cfdcf4', '#9eb2e0'], pond: ['#b6cdf0', '#6f98d0', '#3e68a8'], stars: 0, orb: [0xfffbe8, 0.9] },
  dusk: { sky: ['#161d58', '#4d4a8c', '#d5847c', '#ffc08a'], hill: 0x4b4c86, snow: ['#cddaf2', '#a5b9e2', '#6a82bd'], pond: ['#8a8cc4', '#3d5f9a', '#1c3a70'], stars: 60, orb: [0xfff3dc, 0.9] },
};

export function bakeCommon(scene: Phaser.Scene, H: number, ph: DayPhase): void {
  const P = SKY[ph];
  canvasTex(scene, sceneKey(H, ph), 720, H, (c) => {
    const rnd = rngFrom('icesc' + H), hz = Math.round(H * 0.3);
    c.fillStyle = grad(c, 0, 0, 0, hz + 40, [[0, P.sky[0]], [0.45, P.sky[1]], [0.82, P.sky[2]], [1, P.sky[3]]]); c.fillRect(0, 0, 720, hz + 60);
    for (let i = 0; i < P.stars; i++) circ(c, rnd() * 720, rnd() * (hz - 60), 0.8 + rnd() * 1.4, 0xfff3d6, 0.3 + rnd() * 0.5);
    circ(c, 560, hz * 0.45, 70, P.orb[0], 0.12); circ(c, 560, hz * 0.45, 34, P.orb[0], P.orb[1]);
    c.fillStyle = css(P.hill); c.beginPath(); c.moveTo(0, hz); c.bezierCurveTo(160, hz - 70, 300, hz - 10, 430, hz - 55); c.bezierCurveTo(560, hz - 90, 650, hz - 20, 720, hz - 50); c.lineTo(720, hz + 60); c.lineTo(0, hz + 60); c.fill();
    for (let i = 0; i < 13; i++) fir(c, 10 + i * 58 + rnd() * 20, hz - 6 + rnd() * 16, 0.55 + rnd() * 0.3, ph !== 'day');
    c.fillStyle = grad(c, 0, hz, 0, H, [[0, P.snow[0]], [0.3, P.snow[1]], [1, P.snow[2]]]); c.fillRect(0, hz + 10, 720, H - hz);
    const py = H * 0.58, pr = H * 0.34;
    c.save(); c.beginPath(); c.ellipse(360, py, 470, pr, 0, 0, 7); c.clip();
    c.fillStyle = grad(c, 0, py - pr, 0, py + pr, [[0, P.pond[0]], [0.4, P.pond[1]], [1, P.pond[2]]]); c.fillRect(0, 0, 720, H);
    for (let i = 0; i < 18; i++) { c.strokeStyle = `rgba(230,244,255,${0.06 + rnd() * 0.12})`; c.lineWidth = 1.5; c.beginPath(); const x = rnd() * 720, y = py - pr + rnd() * pr * 2; c.moveTo(x, y); c.lineTo(x + 60 + rnd() * 120, y + (rnd() - 0.5) * 18); c.stroke(); }
    c.restore();
    c.strokeStyle = 'rgba(244,248,255,0.8)'; c.lineWidth = 6; c.beginPath(); c.ellipse(360, py, 470, pr, 0, 0.1, Math.PI - 0.1); c.stroke();
    for (let i = 0; i < 40; i++) ell(c, rnd() * 720, hz + 20 + rnd() * (H - hz), 40 + rnd() * 70, 8 + rnd() * 12, rnd() < 0.5 ? 0xf2f6ff : 0x8ea4d8, 0.22);
  });
  canvasTex(scene, KEYS.flake, 16, 16, (c) => { circ(c, 8, 8, 6, 0xffffff, 0.95); circ(c, 8, 8, 8, 0xdcecff, 0.3); });
  canvasTex(scene, KEYS.shard, 24, 18, (c) => {
    c.fillStyle = grad(c, 0, 0, 24, 18, [[0, '#f4fdff'], [0.5, '#a8e0fa'], [1, '#5aa6dc']]); c.beginPath(); c.moveTo(2, 9); c.lineTo(9, 1); c.lineTo(22, 4); c.lineTo(19, 15); c.lineTo(7, 17); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(9, 2); c.lineTo(12, 10); c.lineTo(21, 5); c.stroke();
  });
  for (let i = 0; i < 3; i++) canvasTex(scene, chipKey(i), 64, 64, (c) => {
    const rnd = rngFrom('chip' + i); c.fillStyle = '#000'; c.beginPath();
    for (let k = 0; k < 11; k++) { const a = (k / 11) * 6.283, r = 22 + rnd() * 10; k ? c.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r) : c.moveTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); }
    c.closePath(); c.fill();
  });
  canvasTex(scene, KEYS.brush, 64, 64, (c) => { const g = c.createRadialGradient(32, 32, 4, 32, 32, 32); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.6, 'rgba(0,0,0,0.7)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); });
  bakeTools(scene);
  canvasTex(scene, KEYS.lantern, 70, 100, (c) => {
    c.fillStyle = css(0x3a2a44); c.fillRect(20, 4, 30, 8); c.fillRect(20, 88, 30, 8); c.strokeStyle = css(0x3a2a44); c.lineWidth = 3; c.beginPath(); c.arc(35, 6, 8, 3.2, 6.2); c.stroke();
    const g = c.createRadialGradient(30, 44, 4, 35, 50, 38); g.addColorStop(0, '#ffffff'); g.addColorStop(0.7, '#f4ecdc'); g.addColorStop(1, '#c8bca8');
    c.fillStyle = g; c.beginPath(); c.moveTo(20, 12); c.bezierCurveTo(-4, 34, -4, 66, 20, 88); c.lineTo(50, 88); c.bezierCurveTo(74, 66, 74, 34, 50, 12); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(120,100,90,0.5)'; c.lineWidth = 2; for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(24 + i * 7.5, 12); c.quadraticCurveTo(35 + (i - 1.5) * 17, 50, 24 + i * 7.5, 88); c.stroke(); }
    ell(c, 24, 38, 6, 14, 0xffffff, 0.8, 0.2);
  });
}

const steel = (c: Ctx, x0: number, x1: number) => grad(c, x0, 0, x1, 0, [[0, '#e4ecf8'], [0.5, '#a3b4d2'], [1, '#6a7ea6']]);
const wood = (c: Ctx, x0: number, x1: number) => grad(c, x0, 0, x1, 0, [[0, '#6a3a1e'], [0.4, '#c4844a'], [1, '#7a4422']]);
function bakeTools(scene: Phaser.Scene): void {
  // ice saw: long toothed blade, wooden handle on the right. origin = middle of the tooth line
  canvasTex(scene, KEYS.saw, 230, 64, (c) => {
    c.fillStyle = grad(c, 0, 12, 0, 44, [[0, '#eef4fc'], [0.5, '#b4c2dc'], [1, '#7c8fb4']]); c.beginPath(); c.moveTo(6, 18); c.lineTo(176, 12); c.lineTo(176, 42); c.lineTo(6, 42); c.closePath(); c.fill();
    c.fillStyle = '#7c8fb4'; c.beginPath(); for (let x = 6; x < 176; x += 9) { c.moveTo(x, 42); c.lineTo(x + 4.5, 50); c.lineTo(x + 9, 42); } c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = 2; c.beginPath(); c.moveTo(10, 20); c.lineTo(172, 15); c.stroke();
    c.fillStyle = wood(c, 170, 226); c.beginPath(); c.roundRect(168, 4, 56, 52, 18); c.fill();
    c.fillStyle = 'rgba(40,20,10,0.75)'; c.beginPath(); c.roundRect(186, 18, 26, 22, 10); c.fill();
    c.fillStyle = '#d8dee8'; circ(c, 176, 18, 3, 0xd8dee8); circ(c, 176, 40, 3, 0xd8dee8);
  });
  canvasTex(scene, KEYS.chisel, 70, 170, (c) => {
    c.fillStyle = css(0x8a5a2c); c.beginPath(); c.roundRect(22, 4, 26, 84, 10); c.fill(); c.fillStyle = css(0xd0a070, 0.8); c.fillRect(26, 10, 5, 72);
    c.fillStyle = css(0x3a4666); c.fillRect(20, 84, 30, 8);
    c.fillStyle = steel(c, 26, 44); c.beginPath(); c.moveTo(26, 92); c.lineTo(44, 92); c.lineTo(41, 164); c.lineTo(35, 168); c.lineTo(29, 164); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = 2; c.beginPath(); c.moveTo(30, 94); c.lineTo(32, 160); c.stroke();
  });
  // wooden mallet: origin = bottom of the handle (the swing pivot)
  canvasTex(scene, KEYS.mallet, 110, 160, (c) => {
    c.fillStyle = wood(c, 48, 62); c.beginPath(); c.roundRect(48, 56, 14, 100, 6); c.fill();
    c.fillStyle = grad(c, 0, 6, 0, 62, [[0, '#d8a066'], [0.5, '#a8683a'], [1, '#6e3c1e']]); c.beginPath(); c.roundRect(8, 6, 94, 56, 16); c.fill();
    c.fillStyle = 'rgba(255,240,210,0.5)'; c.beginPath(); c.roundRect(14, 10, 82, 10, 5); c.fill();
    c.strokeStyle = 'rgba(60,30,14,0.45)'; c.lineWidth = 2; for (const x of [30, 80]) { c.beginPath(); c.moveTo(x, 8); c.lineTo(x, 60); c.stroke(); }
  });
  // rasp: handle on top, cross-hatched file blade. origin = mid-blade
  canvasTex(scene, KEYS.rasp, 60, 190, (c) => {
    c.fillStyle = wood(c, 16, 44); c.beginPath(); c.roundRect(16, 4, 28, 62, 12); c.fill(); c.fillStyle = css(0xb8892a); c.fillRect(14, 62, 32, 8);
    c.fillStyle = steel(c, 14, 46); c.beginPath(); c.moveTo(14, 70); c.lineTo(46, 70); c.lineTo(44, 182); c.quadraticCurveTo(30, 190, 16, 182); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(40,52,84,0.5)'; c.lineWidth = 1.2;
    for (let y = 74; y < 180; y += 6) { c.beginPath(); c.moveTo(16, y); c.lineTo(44, y + 5); c.stroke(); c.beginPath(); c.moveTo(44, y); c.lineTo(16, y + 5); c.stroke(); }
  });
  // engraver: slim pen with a steel point. origin = the point
  canvasTex(scene, KEYS.engraver, 36, 160, (c) => {
    c.fillStyle = grad(c, 8, 0, 28, 0, [[0, '#3a5a9a'], [0.5, '#6f95d8'], [1, '#2a447a']]); c.beginPath(); c.roundRect(9, 4, 18, 104, 8); c.fill();
    c.fillStyle = css(0xd0a840); c.fillRect(8, 100, 20, 10);
    c.fillStyle = steel(c, 12, 24); c.beginPath(); c.moveTo(11, 110); c.lineTo(25, 110); c.lineTo(19, 156); c.lineTo(17, 156); c.closePath(); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.6)'; c.fillRect(13, 10, 3, 88);
  });
  // polishing cloth: soft red felt with white folk dots
  canvasTex(scene, KEYS.cloth, 120, 90, (c) => {
    c.fillStyle = grad(c, 0, 0, 0, 90, [[0, '#f06a6a'], [1, '#a82c3c']]); c.beginPath(); c.moveTo(14, 30); c.bezierCurveTo(10, 4, 70, 0, 106, 18); c.bezierCurveTo(122, 40, 110, 80, 80, 84); c.bezierCurveTo(40, 92, 2, 70, 14, 30); c.fill();
    for (let i = 0; i < 9; i++) circ(c, 26 + (i % 3) * 30 + (Math.floor(i / 3) % 2) * 12, 26 + Math.floor(i / 3) * 20, 4, 0xfff4e4, 0.9);
    c.strokeStyle = 'rgba(255,255,255,0.4)'; c.lineWidth = 3; c.beginPath(); c.moveTo(24, 22); c.quadraticCurveTo(60, 8, 98, 22); c.stroke();
  });
  // blow-torch: red canister, brass nozzle pointing down. origin = nozzle tip
  canvasTex(scene, KEYS.torch, 80, 140, (c) => {
    c.fillStyle = grad(c, 14, 0, 66, 0, [[0, '#8a1c22'], [0.45, '#e8484a'], [1, '#7a1820']]); c.beginPath(); c.roundRect(14, 4, 52, 80, 14); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.35)'; c.fillRect(22, 10, 6, 66); c.fillStyle = '#f4e2b8'; c.fillRect(18, 34, 44, 16);
    c.fillStyle = grad(c, 32, 0, 48, 0, [[0, '#8a6a20'], [0.5, '#f0cc6a'], [1, '#8a6a20']]); c.fillRect(32, 84, 16, 14); c.fillRect(35, 98, 10, 40);
    c.fillStyle = '#3a3a48'; c.fillRect(46, 88, 16, 6);
  });
  // the judge: grandpa Mikhalych in an ushanka with a magnificent moustache
  canvasTex(scene, KEYS.judge, 190, 210, (c) => {
    c.fillStyle = grad(c, 0, 130, 0, 210, [[0, '#3c5c9c'], [1, '#22386a']]); c.beginPath(); c.moveTo(20, 210); c.bezierCurveTo(26, 150, 164, 150, 170, 210); c.fill(); // coat
    c.fillStyle = css(0xd8434e); c.beginPath(); c.roundRect(48, 140, 94, 24, 10); c.fill(); c.fillRect(110, 150, 18, 50); // scarf
    for (let i = 0; i < 4; i++) circ(c, 60 + i * 22, 152, 3, 0xfff4e4, 0.9);
    ell(c, 95, 100, 52, 56, 0xf4c4a2); // face
    ell(c, 44, 104, 10, 14, 0xeab08e); ell(c, 146, 104, 10, 14, 0xeab08e); // ears
    c.fillStyle = grad(c, 0, 20, 0, 70, [[0, '#9a6a44'], [1, '#6a4428']]); c.beginPath(); c.moveTo(36, 72); c.bezierCurveTo(30, 10, 160, 10, 154, 72); c.closePath(); c.fill(); // ushanka
    c.fillStyle = css(0xc8a880); c.beginPath(); c.roundRect(32, 58, 126, 22, 11); c.fill();
    c.fillStyle = css(0x8a5c38); c.beginPath(); c.roundRect(26, 70, 22, 50, 10); c.fill(); c.beginPath(); c.roundRect(142, 70, 22, 50, 10); c.fill();
    circ(c, 95, 34, 9, 0xd8434e); // star badge
    ell(c, 95, 140, 40, 26, 0xf4f6fb); // beard
    ell(c, 74, 122, 28, 11, 0xffffff, 1, 0.25); ell(c, 116, 122, 28, 11, 0xffffff, 1, -0.25); // moustache
    ell(c, 95, 108, 12, 10, 0xe06a6a); ell(c, 91, 104, 4, 3, 0xffffff, 0.7); // nose
    for (const x of [74, 116]) { c.strokeStyle = '#2a2a3a'; c.lineWidth = 3; c.beginPath(); c.arc(x, 92, 12, 0, 7); c.stroke(); circ(c, x, 93, 3.5, 0x2a2a3a); circ(c, x - 4, 88, 3, 0xffffff, 0.8); }
    c.strokeStyle = '#2a2a3a'; c.lineWidth = 3; c.beginPath(); c.moveTo(86, 92); c.lineTo(104, 92); c.stroke();
    c.strokeStyle = '#f4f6fb'; c.lineWidth = 5; c.lineCap = 'round'; for (const [x, d] of [[74, -1], [116, 1]] as [number, number][]) { c.beginPath(); c.moveTo(x - 12, 76 - d * 2); c.lineTo(x + 12, 76 + d * 2); c.stroke(); }
  });
  canvasTex(scene, KEYS.board, 130, 140, (c) => {
    c.fillStyle = wood(c, 58, 72); c.fillRect(58, 70, 14, 70);
    c.fillStyle = '#fffaf0'; c.beginPath(); c.roundRect(6, 6, 118, 80, 12); c.fill(); c.strokeStyle = '#c8a070'; c.lineWidth = 5; c.stroke();
  });
  // wooden mould frame around the block (transparent middle)
  canvasTex(scene, KEYS.mould, BW + 64, BH + 40, (c) => {
    const w = BW + 64, h = BH + 40;
    for (const [x, y, ww, hh] of [[0, 0, 32, h], [w - 32, 0, 32, h], [0, h - 34, w, 34]] as number[][]) {
      c.fillStyle = wood(c, x, x + ww); c.fillRect(x, y, ww, hh);
      c.strokeStyle = 'rgba(60,30,14,0.4)'; c.lineWidth = 2; c.strokeRect(x + 1, y + 1, ww - 2, hh - 2);
    }
    for (let y = 40; y < h - 40; y += 120) { circ(c, 16, y, 4, 0x3a3a48); circ(c, w - 16, y, 4, 0x3a3a48); }
    ell(c, 60, 6, 40, 8, 0xffffff, 0.9); ell(c, w - 50, 6, 36, 7, 0xffffff, 0.9);
  });
  canvasTex(scene, KEYS.bucket, 130, 120, (c) => {
    c.fillStyle = grad(c, 14, 0, 116, 0, [[0, '#5a6a8a'], [0.4, '#b8c6de'], [1, '#4a5878']]); c.beginPath(); c.moveTo(12, 24); c.lineTo(118, 24); c.lineTo(104, 116); c.lineTo(26, 116); c.closePath(); c.fill();
    ell(c, 65, 24, 53, 12, 0x2a5aa0); ell(c, 60, 22, 30, 5, 0x8fd0ff, 0.8);
    c.strokeStyle = '#3a4058'; c.lineWidth = 4; c.beginPath(); c.arc(65, 30, 56, Math.PI * 1.05, Math.PI * 1.95); c.stroke();
    c.strokeStyle = 'rgba(40,50,80,0.4)'; c.lineWidth = 3; for (const y of [50, 90]) { c.beginPath(); c.moveTo(16 + (y - 24) * 0.14, y); c.lineTo(114 - (y - 24) * 0.14, y); c.stroke(); }
  });
}
