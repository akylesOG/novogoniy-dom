/**
 * Ice-sculpture art — baked ONCE at 1× (keys prefixed 'icesculpt.' are freed on exit by main.ts hygiene).
 *   scene: dusk pond backdrop · block/in/out.<design>: the ice block, the carved sculpture, the outside rest (for the crumble)
 *   stand / lantern / chisel / flake / sheen (dynamic canvas)
 */
import { canvasTex, circ, css, ell, fir, rngFrom, type Ctx } from '../../scenes/map/canvas';

export type Design = 'swan' | 'fish' | 'star' | 'bunny' | 'tree' | 'heart' | 'moon';
export interface Pt { x: number; y: number }
/** unlock: number of finished runs (timesDone) needed */
export const DESIGNS: { id: Design; unlock: number }[] = [
  { id: 'swan', unlock: 0 }, { id: 'fish', unlock: 0 }, { id: 'star', unlock: 0 }, { id: 'bunny', unlock: 0 },
  { id: 'tree', unlock: 1 }, { id: 'heart', unlock: 3 }, { id: 'moon', unlock: 5 },
];
export const BW = 540, BH = 560, S = 200; // block size, design scale (design coords −1..1 → px from the block centre)
export const STAND_W = 340, STAND_H = 150, STAND_TOP = 40;
export const KEYS = { block: 'icesculpt.block', stand: 'icesculpt.stand', lantern: 'icesculpt.lantern', chisel: 'icesculpt.chisel', flake: 'icesculpt.flake', sheen: 'icesculpt.sheen' };
export const inKey = (d: Design) => `icesculpt.in.${d}`;
export const outKey = (d: Design) => `icesculpt.out.${d}`;
export const sceneKey = (H: number) => `icesculpt.scene.${H}`;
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
/** equal-spaced closed outline in px, relative to the block centre */
const cache = new Map<Design, Pt[]>();
export function outline(d: Design, step = 7): Pt[] {
  const hit = cache.get(d); if (hit) return hit;
  const raw = RAW[d](), base: Pt[] = raw.smooth ? catmull(raw.pts) : raw.pts.map(([x, y]) => ({ x, y }));
  const poly = base.map((p) => ({ x: p.x * S, y: p.y * S }));
  const segs: number[] = []; let total = 0;
  for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length], l = Math.hypot(b.x - a.x, b.y - a.y); segs.push(l); total += l; }
  const n = Math.round(total / step), out: Pt[] = [];
  let i = 0, acc = 0;
  for (let k = 0; k < n; k++) {
    const want = (k / n) * total;
    while (acc + segs[i] < want && i < poly.length - 1) { acc += segs[i]; i++; }
    const a = poly[i], b = poly[(i + 1) % poly.length], u = segs[i] ? (want - acc) / segs[i] : 0;
    out.push({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u });
  }
  cache.set(d, out); return out;
}
export function inside(poly: Pt[], x: number, y: number): boolean {
  let r = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) r = !r;
  }
  return r;
}
export function bounds(d: Design): { minY: number; maxY: number; minX: number; maxX: number } {
  const o = outline(d); return { minX: Math.min(...o.map((p) => p.x)), maxX: Math.max(...o.map((p) => p.x)), minY: Math.min(...o.map((p) => p.y)), maxY: Math.max(...o.map((p) => p.y)) };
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

/** crystal-clear translucent blue ice block (shared by block / in / out) */
function drawBlock(c: Ctx): void {
  const rnd = rngFrom('iceblk');
  c.save(); rrPath(c, 0, 0, BW, BH, 44); c.clip();
  c.fillStyle = grad(c, 0, 0, BW * 0.35, BH, [[0, 'rgba(214,246,255,0.82)'], [0.4, 'rgba(120,200,240,0.78)'], [0.78, 'rgba(58,138,205,0.82)'], [1, 'rgba(34,92,170,0.88)']]); c.fillRect(0, 0, BW, BH);
  // depth sheets (refraction layers)
  for (let k = 0; k < 5; k++) {
    c.fillStyle = css(k % 2 ? 0xc8f0ff : 0x2a78c0, 0.1 + k * 0.012); c.beginPath(); const y0 = 30 + k * 108; c.moveTo(-10, y0);
    for (let x = 0; x <= BW + 60; x += 70) c.lineTo(x, y0 + (rnd() - 0.4) * 60);
    c.lineTo(BW + 10, y0 + 130); c.lineTo(-10, y0 + 140); c.closePath(); c.fill();
  }
  // warm dusk light on the upper-left, cool bounce at the bottom
  const w = c.createRadialGradient(100, 60, 10, 100, 60, 400); w.addColorStop(0, 'rgba(255,204,160,0.4)'); w.addColorStop(1, 'rgba(255,204,160,0)'); c.fillStyle = w; c.fillRect(0, 0, BW, BH);
  const b = c.createRadialGradient(BW * 0.7, BH, 10, BW * 0.7, BH, 330); b.addColorStop(0, 'rgba(150,230,255,0.4)'); b.addColorStop(1, 'rgba(150,230,255,0)'); c.fillStyle = b; c.fillRect(0, 0, BW, BH);
  // inner cracks / facets
  c.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    let x = rnd() * BW, y = rnd() * BH, a = rnd() * 6.28; const pts: number[][] = [[x, y]];
    for (let k = 0; k < 5; k++) { a += (rnd() - 0.5) * 1; x += Math.cos(a) * 30; y += Math.sin(a) * 30; pts.push([x, y]); }
    for (const [dx, col, lw] of [[2, 'rgba(10,50,110,0.28)', 3], [0, 'rgba(235,252,255,0.5)', 1.6]] as [number, string, number][]) {
      c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); pts.forEach(([px, py], j) => (j ? c.lineTo(px + dx, py + dx) : c.moveTo(px + dx, py + dx))); c.stroke();
    }
  }
  // bubbles
  for (let i = 0; i < 40; i++) {
    const x = rnd() * BW, y = rnd() * BH, r = 2 + rnd() * rnd() * 11;
    c.strokeStyle = 'rgba(232,250,255,0.6)'; c.lineWidth = 1.5; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); c.fillStyle = 'rgba(190,236,252,0.14)'; c.fill();
    ell(c, x - r * 0.35, y - r * 0.4, r * 0.3, r * 0.18, 0xffffff, 0.85, -0.6);
  }
  // diagonal refraction glints
  c.fillStyle = grad(c, 0, 0, BW, BH * 0.7, [[0, 'rgba(255,255,255,0)'], [0.38, 'rgba(255,255,255,0.26)'], [0.46, 'rgba(255,255,255,0.04)'], [0.58, 'rgba(255,255,255,0.2)'], [1, 'rgba(255,255,255,0)']]);
  c.beginPath(); c.moveTo(0, 0); c.lineTo(BW * 0.85, 0); c.lineTo(0, BH * 0.85); c.closePath(); c.fill();
  // thick-glass double rim
  c.strokeStyle = 'rgba(255,255,255,0.4)'; c.lineWidth = 3; rrPath(c, 16, 16, BW - 32, BH - 32, 32); c.stroke();
  c.strokeStyle = 'rgba(20,70,140,0.25)'; c.lineWidth = 6; rrPath(c, 22, 24, BW - 44, BH - 44, 30); c.stroke();
  c.restore();
  c.strokeStyle = 'rgba(236,252,255,0.95)'; c.lineWidth = 4; rrPath(c, 2, 2, BW - 4, BH - 4, 42); c.stroke(); // rim light
}

export function bakeDesign(scene: Phaser.Scene, d: Design): void {
  const o = outline(d), ox = BW / 2, oy = BH / 2;
  canvasTex(scene, KEYS.block, BW, BH, drawBlock);
  canvasTex(scene, outKey(d), BW, BH, (c) => { drawBlock(c); c.globalCompositeOperation = 'destination-out'; polyPath(c, o, ox, oy); c.fillStyle = '#000'; c.fill(); c.globalCompositeOperation = 'source-over'; });
  canvasTex(scene, inKey(d), BW, BH, (c) => {
    c.save(); polyPath(c, o, ox, oy); c.clip(); drawBlock(c);
    // carved ice is clearer: brighter body, inner caustic glow, refracted shadow edge
    const g = c.createRadialGradient(ox - 40, oy - 60, 10, ox, oy, 280); g.addColorStop(0, 'rgba(255,255,255,0.4)'); g.addColorStop(1, 'rgba(120,210,255,0.05)'); c.fillStyle = g; c.fillRect(0, 0, BW, BH);
    c.lineJoin = 'round'; c.strokeStyle = 'rgba(20,80,160,0.3)'; c.lineWidth = 14; polyPath(c, o, ox + 4, oy + 7); c.stroke();
    c.strokeStyle = 'rgba(210,246,255,0.55)'; c.lineWidth = 10; polyPath(c, o, ox - 2, oy - 3); c.stroke();
    c.restore();
    c.lineJoin = 'round'; c.strokeStyle = 'rgba(240,253,255,0.95)'; c.lineWidth = 4; polyPath(c, o, ox, oy); c.stroke();
    c.strokeStyle = 'rgba(120,200,255,0.8)'; c.lineWidth = 1.5; polyPath(c, o, ox + 3, oy + 4); c.stroke();
  });
}

export function bakePreview(scene: Phaser.Scene, d: Design): void {
  const o = outline(d);
  // small preview for the picker (outline + faint fill)
  canvasTex(scene, previewKey(d), 160, 160, (c) => {
    const k = 66 / S, p = o.map((q) => ({ x: q.x * k, y: q.y * k }));
    c.lineJoin = 'round'; polyPath(c, p, 80, 80); c.fillStyle = grad(c, 0, 20, 0, 140, [[0, 'rgba(226,250,255,0.95)'], [1, 'rgba(110,190,240,0.95)']]); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.95)'; c.lineWidth = 3; c.stroke(); c.strokeStyle = 'rgba(30,90,170,0.5)'; c.lineWidth = 1.5; polyPath(c, p, 82, 83); c.stroke();
    ell(c, 66, 58, 14, 5, 0xffffff, 0.7, -0.6);
  });
}

/** dynamic sheen canvas for one design; draw(t) sweeps a bright band across the carved shape (t 0→1) */
export function makeSheen(scene: Phaser.Scene, d: Design): (t: number) => void {
  if (scene.textures.exists(KEYS.sheen)) scene.textures.remove(KEYS.sheen);
  const ct = scene.textures.createCanvas(KEYS.sheen, BW, BH)!, c = ct.getContext(), o = outline(d);
  return (t: number) => {
    c.clearRect(0, 0, BW, BH); c.save(); polyPath(c, o, BW / 2, BH / 2); c.clip();
    const len = 1000, cx = -300 + t * (BW + 600), x0 = cx - len * 0.2, y0 = cx * 0 + 0;
    const g = c.createLinearGradient(x0, y0, x0 + len * 0.3, y0 + len * 0.18);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,0.95)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, BW, BH); c.restore(); ct.refresh();
  };
}

export function bakeCommon(scene: Phaser.Scene, H: number): void {
  canvasTex(scene, sceneKey(H), 720, H, (c) => {
    const rnd = rngFrom('icesc' + H), hz = Math.round(H * 0.3);
    c.fillStyle = grad(c, 0, 0, 0, hz + 40, [[0, '#161d58'], [0.45, '#4d4a8c'], [0.82, '#d5847c'], [1, '#ffc08a']]); c.fillRect(0, 0, 720, hz + 60);
    for (let i = 0; i < 60; i++) circ(c, rnd() * 720, rnd() * (hz - 60), 0.8 + rnd() * 1.4, 0xfff3d6, 0.3 + rnd() * 0.5);
    circ(c, 560, hz * 0.45, 70, 0xffe9c4, 0.12); circ(c, 560, hz * 0.45, 34, 0xfff3dc, 0.9);
    c.fillStyle = css(0x4b4c86); c.beginPath(); c.moveTo(0, hz); c.bezierCurveTo(160, hz - 70, 300, hz - 10, 430, hz - 55); c.bezierCurveTo(560, hz - 90, 650, hz - 20, 720, hz - 50); c.lineTo(720, hz + 60); c.lineTo(0, hz + 60); c.fill();
    for (let i = 0; i < 13; i++) fir(c, 10 + i * 58 + rnd() * 20, hz - 6 + rnd() * 16, 0.55 + rnd() * 0.3, true);
    c.fillStyle = grad(c, 0, hz, 0, H, [[0, '#cddaf2'], [0.3, '#a5b9e2'], [1, '#6a82bd']]); c.fillRect(0, hz + 10, 720, H - hz);
    // the frozen pond: a big dark-glass ellipse reflecting the dusk
    const py = H * 0.58, pr = H * 0.34;
    c.save(); c.beginPath(); c.ellipse(360, py, 470, pr, 0, 0, 7); c.clip();
    c.fillStyle = grad(c, 0, py - pr, 0, py + pr, [[0, '#8a8cc4'], [0.4, '#3d5f9a'], [1, '#1c3a70']]); c.fillRect(0, 0, 720, H);
    for (let i = 0; i < 18; i++) { c.strokeStyle = `rgba(230,244,255,${0.06 + rnd() * 0.12})`; c.lineWidth = 1.5; c.beginPath(); const x = rnd() * 720, y = py - pr + rnd() * pr * 2; c.moveTo(x, y); c.lineTo(x + 60 + rnd() * 120, y + (rnd() - 0.5) * 18); c.stroke(); }
    c.restore();
    c.strokeStyle = 'rgba(244,248,255,0.8)'; c.lineWidth = 6; c.beginPath(); c.ellipse(360, py, 470, pr, 0, 0.1, Math.PI - 0.1); c.stroke();
    for (let i = 0; i < 40; i++) ell(c, rnd() * 720, hz + 20 + rnd() * (H - hz), 40 + rnd() * 70, 8 + rnd() * 12, rnd() < 0.5 ? 0xf2f6ff : 0x8ea4d8, 0.22);
  });
  canvasTex(scene, KEYS.flake, 16, 16, (c) => { circ(c, 8, 8, 6, 0xffffff, 0.95); circ(c, 8, 8, 8, 0xdcecff, 0.3); });
  canvasTex(scene, KEYS.chisel, 70, 170, (c) => {
    c.fillStyle = css(0x8a5a2c); c.beginPath(); c.roundRect(22, 4, 26, 84, 10); c.fill(); c.fillStyle = css(0xd0a070, 0.8); c.fillRect(26, 10, 5, 72);
    c.fillStyle = css(0x3a4666); c.fillRect(20, 84, 30, 8);
    c.fillStyle = grad(c, 26, 0, 44, 0, [[0, '#dce6f6'], [0.5, '#9fb2d4'], [1, '#6c80aa']]); c.beginPath(); c.moveTo(26, 92); c.lineTo(44, 92); c.lineTo(41, 164); c.lineTo(35, 168); c.lineTo(29, 164); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = 2; c.beginPath(); c.moveTo(30, 94); c.lineTo(32, 160); c.stroke();
  });
  canvasTex(scene, KEYS.stand, STAND_W, STAND_H, (c) => {
    ell(c, STAND_W / 2, 126, 168, 22, 0x1a2a5c, 0.35); ell(c, STAND_W / 2, 118, 160, 26, 0xe8f0ff, 1); ell(c, STAND_W / 2 - 20, 112, 110, 14, 0xffffff, 0.8);
    c.fillStyle = grad(c, 40, 0, 300, 0, [[0, '#a86a3a'], [0.35, '#d89858'], [0.7, '#9a5c30'], [1, '#6a3a22']]); c.beginPath(); c.moveTo(40, STAND_TOP); c.lineTo(300, STAND_TOP); c.lineTo(300, 100); c.bezierCurveTo(260, 116, 80, 116, 40, 100); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(70,36,20,0.35)'; c.lineWidth = 2; for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(70 + i * 50, STAND_TOP + 8); c.lineTo(66 + i * 52, 104); c.stroke(); }
    ell(c, STAND_W / 2, STAND_TOP, 130, 20, 0xe2a868, 1); ell(c, STAND_W / 2, STAND_TOP, 100, 13, 0xf6cc92, 0.9); ell(c, STAND_W / 2, STAND_TOP, 60, 7, 0xc08040, 0.5);
    ell(c, STAND_W / 2, STAND_TOP - 4, 120, 12, 0xffffff, 0.35); // snow dusting
    ell(c, 60, 112, 40, 10, 0xffffff, 0.9); ell(c, 280, 114, 44, 11, 0xffffff, 0.9);
  });
  canvasTex(scene, KEYS.lantern, 70, 100, (c) => {
    c.fillStyle = css(0x3a2a44); c.fillRect(20, 4, 30, 8); c.fillRect(20, 88, 30, 8); c.strokeStyle = css(0x3a2a44); c.lineWidth = 3; c.beginPath(); c.arc(35, 6, 8, 3.2, 6.2); c.stroke();
    const g = c.createRadialGradient(30, 44, 4, 35, 50, 38); g.addColorStop(0, '#ffffff'); g.addColorStop(0.7, '#f4ecdc'); g.addColorStop(1, '#c8bca8');
    c.fillStyle = g; c.beginPath(); c.moveTo(20, 12); c.bezierCurveTo(-4, 34, -4, 66, 20, 88); c.lineTo(50, 88); c.bezierCurveTo(74, 66, 74, 34, 50, 12); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(120,100,90,0.5)'; c.lineWidth = 2; for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(24 + i * 7.5, 12); c.quadraticCurveTo(35 + (i - 1.5) * 17, 50, 24 + i * 7.5, 88); c.stroke(); }
    ell(c, 24, 38, 6, 14, 0xffffff, 0.8, 0.2);
  });
}
