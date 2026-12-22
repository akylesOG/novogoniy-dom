/**
 * Sledding art: everything is drawn ONCE into canvas textures (guarded by textures.exists) and shown as images.
 *   - parallax silhouettes: pure white, seamless (periodic), tinted per phase at runtime
 *   - focal props (sled, rider, firs, birches, izba, fence, flag…): flat colours + 1 highlight + 1 shadow, 2× res
 *   - slope chunks: a small pool of canvases redrawn as the camera advances (see drawChunk)
 */
import { PROP_FINISH, finishOnce } from '../../scenes/map/canvas';
import type { Route } from './route';
import { mulberry } from './route';

export const RES = 2;
type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

export function canvasTex(scene: Phaser.Scene, key: string, w: number, h: number, res: number, draw: (c: Ctx) => void): void {
  if (scene.textures.exists(key)) return;
  const ct = scene.textures.createCanvas(key, Math.ceil(w * res), Math.ceil(h * res));
  if (!ct) return;
  const c = ct.getContext();
  c.save();
  c.scale(res, res);
  draw(c);
  c.restore();
  ct.refresh();
}

const css = (n: number, a = 1) => `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
function poly(c: Ctx, pts: number[], fill: string): void {
  c.fillStyle = fill;
  c.beginPath();
  c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.closePath();
  c.fill();
}
function rr(c: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string): void {
  c.fillStyle = fill;
  c.beginPath();
  c.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
  c.fill();
}
function circ(c: Ctx, x: number, y: number, r: number, fill: string): void {
  c.fillStyle = fill;
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.fill();
}
function ell(c: Ctx, x: number, y: number, rx: number, ry: number, fill: string, rot = 0): void {
  c.fillStyle = fill;
  c.beginPath();
  c.ellipse(x, y, rx, ry, rot, 0, TAU);
  c.fill();
}
function stroke(c: Ctx, pts: number[], color: string, w: number, curve = false): void {
  c.strokeStyle = color;
  c.lineWidth = w;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(pts[0], pts[1]);
  if (curve && pts.length === 6) c.quadraticCurveTo(pts[2], pts[3], pts[4], pts[5]);
  else for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.stroke();
}

const SNOW = '#f4f7fb', SNOW_SH = '#d6e0ec', INK = '#1d2333';
const WOOD = '#8a5a3c', WOOD_D = '#5e3b27', WOOD_L = '#a8714d';

// ════════════════════════════ parallax silhouettes (white) ════════════════════════════

export interface BgLayer { key: string; win?: string; glow?: string; w: number; h: number }
export const BG: BgLayer[] = [
  { key: 'sled.bg0', win: 'sled.bg0w', glow: 'sled.bg0g', w: 1600, h: 300 },
  { key: 'sled.bg1', w: 1600, h: 300 },
  { key: 'sled.bg2', win: 'sled.bg2w', glow: 'sled.bg2g', w: 2000, h: 340 },
  { key: 'sled.bg3', w: 1600, h: 300 },
];

/** Periodic contour: y(x) with integer harmonics so the texture tiles seamlessly. */
function contour(w: number, base: number, waves: [number, number, number][]): (x: number) => number {
  return (x) => base + waves.reduce((s, [k, a, p]) => s + a * Math.sin((x / w) * TAU * k + p), 0);
}
function fillBelow(c: Ctx, w: number, h: number, yAt: (x: number) => number): void {
  c.beginPath();
  c.moveTo(-4, h + 2);
  for (let x = -4; x <= w + 4; x += 4) c.lineTo(x, yAt(x));
  c.lineTo(w + 4, h + 2);
  c.closePath();
  c.fill();
}
/** draw fn at x and at its wrapped copies so objects across the seam stay whole */
function wrap(w: number, x: number, span: number, fn: (x: number) => void): void {
  fn(x);
  if (x - span < 0) fn(x + w);
  if (x + span > w) fn(x - w);
}
function firSil(c: Ctx, x: number, base: number, h: number, wd: number): void {
  const tiers = h > 60 ? 5 : 3;
  c.beginPath();
  c.moveTo(x, base - h);
  for (let i = 1; i <= tiers; i++) {
    const k = i / tiers;
    const y = base - h + h * 0.92 * k;
    const half = (wd / 2) * (0.3 + 0.7 * k);
    c.lineTo(x + half, y);
    if (i < tiers) c.lineTo(x + half * 0.45, y - h * 0.04);
  }
  c.lineTo(x + wd * 0.05, base + 2);
  c.lineTo(x - wd * 0.05, base + 2);
  for (let i = tiers; i >= 1; i--) {
    const k = i / tiers;
    const y = base - h + h * 0.92 * k;
    const half = (wd / 2) * (0.3 + 0.7 * k);
    if (i < tiers) c.lineTo(x - half * 0.45, y - h * 0.04);
    c.lineTo(x - half, y);
  }
  c.closePath();
  c.fill();
}
function birchSil(c: Ctx, x: number, base: number, h: number, r: () => number): void {
  c.fillRect(x - 1.2, base - h, 2.4, h + 2);
  c.globalAlpha = 0.55;
  for (let i = 0; i < 6; i++) {
    const y = base - h * (0.45 + r() * 0.5);
    ell(c, x + (r() - 0.5) * h * 0.3, y, h * (0.1 + r() * 0.08), h * (0.07 + r() * 0.06), '#fff');
  }
  c.globalAlpha = 1;
}
function houseSil(c: Ctx, win: Ctx | null, x: number, base: number, w: number, hb: number): void {
  const roof = w * 0.5;
  c.fillRect(x - w / 2, base - hb, w, hb + 3);
  c.beginPath();
  c.moveTo(x - w / 2 - 3, base - hb + 1);
  c.lineTo(x, base - hb - roof);
  c.lineTo(x + w / 2 + 3, base - hb + 1);
  c.closePath();
  c.fill();
  c.fillRect(x + w * 0.2 - 2, base - hb - roof * 0.7 - 6, 4, 12);
  if (win) {
    win.fillStyle = '#fff';
    const n = w > 30 ? 2 : 1;
    for (let k = 0; k < n; k++) {
      const wx = n === 1 ? x : x + (k ? 1 : -1) * w * 0.22;
      win.fillRect(wx - w * 0.07, base - hb * 0.66, w * 0.14, w * 0.15);
    }
  }
}
function onion(c: Ctx, cx: number, b: number, wd: number, hd: number): void {
  c.beginPath();
  c.moveTo(cx - wd * 0.28, b);
  c.bezierCurveTo(cx - wd * 0.8, b - hd * 0.3, cx - wd * 0.4, b - hd * 0.72, cx, b - hd);
  c.bezierCurveTo(cx + wd * 0.4, b - hd * 0.72, cx + wd * 0.8, b - hd * 0.3, cx + wd * 0.28, b);
  c.closePath();
  c.fill();
}
function churchSil(c: Ctx, win: Ctx | null, x: number, base: number, s: number): void {
  c.fillRect(x - 22 * s, base - 34 * s, 44 * s, 36 * s);
  c.beginPath(); c.moveTo(x - 25 * s, base - 33 * s); c.lineTo(x, base - 50 * s); c.lineTo(x + 25 * s, base - 33 * s); c.closePath(); c.fill();
  c.fillRect(x - 7 * s, base - 70 * s, 14 * s, 26 * s);
  onion(c, x, base - 68 * s, 24 * s, 27 * s);
  c.fillRect(x - 0.8 * s, base - 105 * s, 1.6 * s, 12 * s);
  c.fillRect(x - 4 * s, base - 101 * s, 8 * s, 1.4 * s);
  // bell tower with a tent roof
  const bx = x + 34 * s;
  c.fillRect(bx - 7 * s, base - 58 * s, 14 * s, 60 * s);
  c.beginPath(); c.moveTo(bx - 8 * s, base - 57 * s); c.lineTo(bx, base - 82 * s); c.lineTo(bx + 8 * s, base - 57 * s); c.closePath(); c.fill();
  c.fillRect(bx - 0.7 * s, base - 92 * s, 1.4 * s, 10 * s);
  if (win) {
    win.fillStyle = '#fff';
    win.fillRect(x - 12 * s, base - 22 * s, 5 * s, 9 * s);
    win.fillRect(x + 7 * s, base - 22 * s, 5 * s, 9 * s);
    win.fillRect(bx - 2 * s, base - 46 * s, 4 * s, 7 * s);
  }
}
/** tiny villager pulling a sled uphill (silhouette) */
function sledderSil(c: Ctx, x: number, base: number, dir: 1 | -1, s: number): void {
  circ(c, x, base - 15 * s, 2.6 * s, '#fff');
  c.beginPath();
  c.moveTo(x - 3 * s, base - 1);
  c.lineTo(x - 3.2 * s, base - 11 * s);
  c.quadraticCurveTo(x, base - 14 * s, x + 3.2 * s, base - 11 * s);
  c.lineTo(x + 3 * s, base - 1);
  c.closePath();
  c.fill();
  // rope + sled behind
  c.strokeStyle = '#fff'; c.lineWidth = 0.8;
  c.beginPath(); c.moveTo(x - dir * 2 * s, base - 8 * s); c.lineTo(x - dir * 12 * s, base - 2 * s); c.stroke();
  c.fillRect(x - dir * 12 * s - (dir > 0 ? 9 * s : 0), base - 3 * s, 9 * s, 2.2 * s);
}
function glowDot(c: Ctx, x: number, y: number, r: number): void {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, 'rgba(255,255,255,0.9)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.35)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}

export function bakeBackground(scene: Phaser.Scene): void {
  if (scene.textures.exists(BG[3].key)) return;
  const winCtx = (l: BgLayer) => {
    const ct = scene.textures.createCanvas(l.win!, l.w, l.h)!;
    return { ct, c: ct.getContext() };
  };
  // 0 — far ridge with the village and its church
  {
    const L = BG[0];
    const r = mulberry(101);
    const wc = winCtx(L);
    const top = contour(L.w, 205, [[1, 26, 0.4], [2, 14, 2.1], [5, 6, 1.3], [9, 2.5, 0.2]]);
    canvasTex(scene, L.key, L.w, L.h, 1, (c) => {
      c.fillStyle = '#fff';
      fillBelow(c, L.w, L.h, top);
      c.clearRect(0, L.h - 3, L.w, 3); // tile sprites wrap vertically: keep the edge rows empty (no seam line)
      for (let x = 10; x < L.w; x += 7 + r() * 16) {
        if (x > 900 && x < 1250) continue;
        wrap(L.w, x, 12, (xx) => firSil(c, xx, top(x) + 3, 14 + r() * 16, 8 + r() * 5));
      }
      // the village on the ridge
      const vx = 1060;
      churchSil(c, wc.c, vx, top(vx) + 4, 0.85);
      for (const [dx, w] of [[-120, 30], [-80, 24], [-150, 22], [100, 28], [140, 22], [180, 26], [-40, 0]] as const) {
        if (!w) continue;
        houseSil(c, wc.c, vx + dx, top(vx + dx) + 4, w, w * 0.55);
      }
      for (let x = 400; x < 640; x += 60 + r() * 40) houseSil(c, wc.c, x, top(x) + 4, 18 + r() * 8, 10 + r() * 3);
    });
    wc.ct.refresh();
    canvasTex(scene, L.glow!, L.w, L.h, 1, (c) => {
      const wd = wc.c.getImageData(0, 0, L.w, L.h).data;
      // a soft glow at each lit window (sampled sparsely)
      for (let y = 0; y < L.h; y += 3) for (let x = 0; x < L.w; x += 3) {
        if (wd[(y * L.w + x) * 4 + 3] > 0 && r() < 0.5) glowDot(c, x, y, 9);
      }
    });
  }
  // 1 — forest hills
  {
    const L = BG[1];
    const r = mulberry(202);
    const top = contour(L.w, 190, [[1, 30, 2.2], [3, 16, 0.6], [6, 7, 4.1], [11, 3, 1.7]]);
    canvasTex(scene, L.key, L.w, L.h, 1, (c) => {
      c.fillStyle = '#fff';
      fillBelow(c, L.w, L.h, top);
      c.clearRect(0, L.h - 3, L.w, 3); // tile sprites wrap vertically: keep the edge rows empty (no seam line)
      for (let x = 0; x < L.w; x += 5 + r() * 11) {
        const dense = Math.sin((x / L.w) * TAU * 3 + 1) > -0.3;
        if (!dense && r() < 0.75) continue;
        wrap(L.w, x, 16, (xx) => firSil(c, xx, top(x) + 4, 22 + r() * 30, 12 + r() * 8));
      }
    });
  }
  // 2 — near village hills: izbas, birches, fences, villagers with sleds
  {
    const L = BG[2];
    const r = mulberry(303);
    const wc = winCtx(L);
    const top = contour(L.w, 200, [[1, 34, 4.4], [2, 22, 1.1], [5, 9, 2.6], [8, 4, 0.3]]);
    canvasTex(scene, L.key, L.w, L.h, 1, (c) => {
      c.fillStyle = '#fff';
      fillBelow(c, L.w, L.h, top);
      c.clearRect(0, L.h - 3, L.w, 3); // tile sprites wrap vertically: keep the edge rows empty (no seam line)
      for (let x = 0; x < L.w; x += 26 + r() * 60) {
        const k = r();
        if (k < 0.45) wrap(L.w, x, 24, (xx) => firSil(c, xx, top(x) + 5, 34 + r() * 40, 18 + r() * 12));
        else if (k < 0.75) wrap(L.w, x, 20, (xx) => birchSil(c, xx, top(x) + 4, 40 + r() * 30, mulberry((x * 7) | 0)));
      }
      // two little hamlets
      for (const hx of [380, 1380]) {
        for (const [dx, w] of [[-70, 36], [0, 44], [76, 34]] as const) {
          const x = hx + dx;
          c.fillStyle = '#fff';
          houseSil(c, wc.c, x, top(x) + 6, w, w * 0.6);
        }
        // pole fence
        c.fillRect(hx - 120, top(hx - 100) - 1, 260, 2);
        for (let fx = hx - 120; fx < hx + 140; fx += 12) c.fillRect(fx, top(fx) - 7, 2, 9);
      }
      // villagers pulling sleds back up the hill
      for (const [x, d] of [[640, -1], [690, -1], [1720, 1], [1100, -1]] as const) sledderSil(c, x, top(x) + 3, d, 1.15);
    });
    wc.ct.refresh();
    canvasTex(scene, L.glow!, L.w, L.h, 1, (c) => {
      const wd = wc.c.getImageData(0, 0, L.w, L.h).data;
      for (let y = 0; y < L.h; y += 3) for (let x = 0; x < L.w; x += 3) {
        if (wd[(y * L.w + x) * 4 + 3] > 0 && r() < 0.4) glowDot(c, x, y, 12);
      }
    });
  }
  // 3 — the near rolling hill with a few big firs
  {
    const L = BG[3];
    const r = mulberry(404);
    const top = contour(L.w, 170, [[1, 40, 1.3], [2, 20, 3.3], [4, 10, 0.8], [7, 4, 2.2]]);
    canvasTex(scene, L.key, L.w, L.h, 1, (c) => {
      c.fillStyle = '#fff';
      fillBelow(c, L.w, L.h, top);
      c.clearRect(0, L.h - 3, L.w, 3); // tile sprites wrap vertically: keep the edge rows empty (no seam line)
      for (let x = 30; x < L.w; x += 60 + r() * 200) {
        const n = 1 + Math.floor(r() * 3);
        for (let i = 0; i < n; i++) {
          const xx0 = x + i * (14 + r() * 12);
          wrap(L.w, xx0, 30, (xx) => firSil(c, xx, top(xx0) + 6, 50 + r() * 50, 26 + r() * 14));
        }
      }
    });
  }
}

// ════════════════════════════ focal props (coloured, 2× res) ════════════════════════════

/** Prop meta: display size + origin (anchor = where it stands). */
export const PROP = {
  fir: { w: 130, h: 210, ox: 0.5, oy: 0.97 },
  birch: { w: 120, h: 260, ox: 0.5, oy: 0.98 },
  fence: { w: 260, h: 84, ox: 0.5, oy: 0.92 },
  flag: { w: 46, h: 110, ox: 0.3, oy: 0.95 },
  bush: { w: 130, h: 64, ox: 0.5, oy: 0.9 },
  izba: { w: 300, h: 260, ox: 0.5, oy: 0.96 },
  parked: { w: 140, h: 56, ox: 0.5, oy: 0.9 },
  snowman: { w: 120, h: 176, ox: 0.5, oy: 0.95 },
  reeds: { w: 90, h: 96, ox: 0.5, oy: 0.95 },
  sled: { w: 180, h: 72, ox: 90 / 180, oy: 62 / 72 },
} as const;

function fir(c: Ctx): void {
  const { w, h } = PROP.fir;
  const cx = w / 2, base = h * 0.97;
  rr(c, cx - 6, base - 26, 12, 28, 4, WOOD_D);
  const tiers = 5;
  for (let i = 0; i < tiers; i++) {
    const k = i / (tiers - 1);
    const ty = 8 + k * (base - 60);
    const by = ty + 48 + k * 18;
    const half = 16 + k * 46;
    poly(c, [cx, ty, cx + half, by, cx + half * 0.5, by - 6, cx, by + 2, cx - half * 0.5, by - 6, cx - half, by], '#2f6b4f');
    poly(c, [cx, ty, cx + half, by, cx + half * 0.5, by - 6, cx + 4, by - 2, cx + 2, ty + 8], '#24543e');
    // snow caps
    c.fillStyle = SNOW;
    c.beginPath();
    c.moveTo(cx - half * 0.7, by - 10);
    c.quadraticCurveTo(cx - half * 0.35, by - 22, cx - 4, ty + 22);
    c.lineTo(cx + 2, ty + 10);
    c.quadraticCurveTo(cx + half * 0.45, by - 22, cx + half * 0.82, by - 8);
    c.quadraticCurveTo(cx + half * 0.45, by - 14, cx, by - 10);
    c.quadraticCurveTo(cx - half * 0.35, by - 4, cx - half * 0.7, by - 10);
    c.fill();
    c.fillStyle = SNOW_SH;
    c.beginPath();
    c.moveTo(cx + 2, ty + 12);
    c.quadraticCurveTo(cx + half * 0.45, by - 22, cx + half * 0.82, by - 8);
    c.quadraticCurveTo(cx + half * 0.5, by - 15, cx + 6, by - 13);
    c.closePath();
    c.fill();
  }
  ell(c, cx, base - 1, 40, 6, SNOW_SH);
}

function birch(c: Ctx): void {
  const { w, h } = PROP.birch;
  const cx = w / 2, base = h * 0.98;
  const r = mulberry(77);
  // twigs (behind)
  const twig = (x: number, y: number, a: number, len: number, wd: number, depth: number) => {
    const x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len;
    stroke(c, [x, y, (x + x2) / 2 + 4, (y + y2) / 2 - 3, x2, y2], '#6b5446', wd, true);
    if (depth > 0) {
      twig(x2, y2, a - 0.4 - r() * 0.3, len * 0.6, wd * 0.6, depth - 1);
      twig(x2, y2, a + 0.4 + r() * 0.3, len * 0.55, wd * 0.6, depth - 1);
    }
  };
  for (let i = 0; i < 7; i++) {
    const y = 30 + i * 22;
    const side = i % 2 ? 1 : -1;
    twig(cx + side * 3, y, -Math.PI / 2 + side * (0.7 + r() * 0.4), 34 + r() * 16, 3, 2);
  }
  // trunk
  c.fillStyle = '#eef0f2';
  c.beginPath();
  c.moveTo(cx - 9, base);
  c.lineTo(cx - 4, 14);
  c.lineTo(cx + 3, 14);
  c.lineTo(cx + 9, base);
  c.closePath();
  c.fill();
  c.fillStyle = '#cfd6de';
  c.beginPath();
  c.moveTo(cx + 2, base);
  c.lineTo(cx + 1, 18);
  c.lineTo(cx + 3, 14);
  c.lineTo(cx + 9, base);
  c.closePath();
  c.fill();
  // dark lenticels
  for (let y = 30; y < base - 6; y += 12 + r() * 12) {
    const t = (y - 14) / (base - 14);
    const hw = 4 + t * 5;
    rr(c, cx - hw + r() * 3, y, hw * (0.6 + r() * 0.7), 2.6, 1.3, '#3a3d46');
  }
  // snow on a few forks
  for (let i = 0; i < 4; i++) ell(c, cx + (i % 2 ? 10 : -10), 40 + i * 36, 7, 2.6, SNOW);
  ell(c, cx, base - 1, 26, 5, SNOW_SH);
}

function fence(c: Ctx): void {
  const { w, h } = PROP.fence;
  const base = h * 0.92;
  // village pole fence: stakes + two slanted rails
  for (let x = 14; x < w; x += 46) {
    rr(c, x - 4, 20, 9, base - 18, 3, WOOD);
    rr(c, x + 1, 20, 4, base - 18, 2, WOOD_D);
    ell(c, x, 20, 7, 4, SNOW);
  }
  stroke(c, [4, 40, w - 4, 36], WOOD_L, 6);
  stroke(c, [4, 62, w - 4, 58], WOOD_L, 6);
  stroke(c, [4, 37, w - 4, 33], SNOW, 3);
  stroke(c, [4, 59, w - 4, 55], SNOW, 2.5);
  ell(c, w / 2, base, w / 2, 7, SNOW_SH);
}

function flag(c: Ctx): void {
  const { h } = PROP.flag;
  const x = 14, base = h * 0.95;
  rr(c, x - 3, 8, 6, base - 6, 3, WOOD);
  poly(c, [x + 2, 10, x + 36, 22, x + 2, 36], '#d8434e');
  poly(c, [x + 2, 10, x + 36, 22, x + 2, 18], '#e86a6f');
  circ(c, x, 8, 4, '#f2c14e');
  ell(c, x, base, 12, 4, SNOW);
}

function bush(c: Ctx): void {
  const { w, h } = PROP.bush;
  const base = h * 0.9;
  const r = mulberry(55);
  for (let i = 0; i < 9; i++) {
    const x = 20 + r() * (w - 40);
    stroke(c, [x, base - 10, x + (r() - 0.5) * 20, 4 + r() * 16], '#6b5446', 2.5);
  }
  c.fillStyle = SNOW;
  c.beginPath();
  c.moveTo(4, base);
  c.quadraticCurveTo(20, base - 34, 50, base - 32);
  c.quadraticCurveTo(70, base - 50, 96, base - 30);
  c.quadraticCurveTo(122, base - 24, w - 4, base);
  c.closePath();
  c.fill();
  c.fillStyle = SNOW_SH;
  c.beginPath();
  c.moveTo(60, base);
  c.quadraticCurveTo(96, base - 20, 110, base - 22);
  c.quadraticCurveTo(122, base - 18, w - 4, base);
  c.closePath();
  c.fill();
}

function izba(c: Ctx, lit: boolean): void {
  const { w, h } = PROP.izba;
  const cx = w / 2, base = h * 0.96;
  const ww = 200, wh = 104;
  const x0 = cx - ww / 2, wt = base - wh;
  // log walls
  for (let i = 0; i < 8; i++) {
    const y = wt + i * (wh / 8);
    rr(c, x0 - 6, y, ww + 12, wh / 8 + 1, 6, i % 2 ? '#8a5a3c' : '#9a6542');
    c.fillStyle = 'rgba(94,59,39,0.6)';
    c.fillRect(x0, y + wh / 8 - 2, ww, 2);
  }
  // log ends at the corners
  for (let i = 0; i < 8; i++) {
    const y = wt + i * (wh / 8) + wh / 16;
    circ(c, x0 - 4, y, 6, '#c08a5c');
    circ(c, x0 + ww + 4, y, 6, '#c08a5c');
  }
  // gable with boards
  const roofTop = wt - 96;
  poly(c, [x0 + 4, wt, cx, roofTop + 14, x0 + ww - 4, wt], '#7a4e33');
  for (let i = 1; i < 6; i++) stroke(c, [x0 + 4 + i * 32, wt, x0 + 4 + i * 32, wt - 8], 'rgba(60,38,25,0.4)', 2);
  // roof planks (barge boards) + thick snow
  stroke(c, [x0 - 18, wt + 6, cx, roofTop, x0 + ww + 18, wt + 6], WOOD_D, 12);
  c.fillStyle = SNOW;
  c.beginPath();
  c.moveTo(x0 - 26, wt + 2);
  c.lineTo(cx, roofTop - 16);
  c.lineTo(x0 + ww + 26, wt + 2);
  c.quadraticCurveTo(x0 + ww + 28, wt + 12, x0 + ww + 16, wt + 10);
  c.lineTo(cx, roofTop - 2);
  c.lineTo(x0 - 16, wt + 10);
  c.quadraticCurveTo(x0 - 28, wt + 12, x0 - 26, wt + 2);
  c.fill();
  // icicles
  c.fillStyle = '#dbe9f5';
  for (let x = x0 - 8; x < x0 + 30; x += 9) poly(c, [x, wt + 8, x + 5, wt + 8, x + 2.5, wt + 18 + ((x * 3) % 9)], '#dbe9f5');
  // chimney
  rr(c, cx + 44, roofTop + 4, 20, 42, 3, '#b0625a');
  rr(c, cx + 40, roofTop, 28, 9, 4, SNOW);
  // carved window frames (наличники) + windows
  const win = (x: number, y: number, ww2: number, wh2: number) => {
    poly(c, [x - 8, y - 6, x + ww2 / 2, y - 22, x + ww2 + 8, y - 6], '#eef2f7');
    poly(c, [x - 2, y - 8, x + ww2 / 2, y - 17, x + ww2 + 2, y - 8], '#5d8fc9');
    rr(c, x - 6, y - 6, ww2 + 12, wh2 + 12, 4, '#eef2f7');
    rr(c, x, y, ww2, wh2, 3, lit ? '#ffc76b' : '#3c5276');
    if (lit) rr(c, x + 2, y + 2, ww2 * 0.45, wh2 * 0.4, 2, '#ffe1a6');
    c.fillStyle = '#eef2f7';
    c.fillRect(x + ww2 / 2 - 1.5, y, 3, wh2);
    c.fillRect(x, y + wh2 * 0.42, ww2, 3);
    rr(c, x - 8, y + wh2 + 6, ww2 + 16, 6, 3, '#5d8fc9');
    ell(c, x + ww2 / 2, y + wh2 + 6, ww2 / 2 + 6, 3, SNOW);
  };
  win(cx - 70, wt + 30, 36, 40);
  win(cx + 34, wt + 30, 36, 40);
  // round attic window
  circ(c, cx, wt - 34, 15, '#eef2f7');
  circ(c, cx, wt - 34, 10, lit ? '#ffc76b' : '#3c5276');
  // snow drift at the base
  c.fillStyle = SNOW;
  c.beginPath();
  c.moveTo(x0 - 30, base + 2);
  c.quadraticCurveTo(x0 + 10, base - 22, x0 + 70, base - 10);
  c.quadraticCurveTo(cx + 30, base - 4, x0 + ww - 20, base - 16);
  c.quadraticCurveTo(x0 + ww + 30, base - 14, x0 + ww + 40, base + 2);
  c.fill();
}

function sledShape(c: Ctx, ox: number, oy: number, slats: [string, string], s = 1, backrest = true): void {
  c.save();
  c.translate(ox, oy);
  c.scale(s, s);
  const RUN = '#8a96a8', RUN_D = '#6c788c';
  // struts
  for (const x of [-56, -14, 30]) rr(c, x - 2.5, -20, 5, 20, 2, RUN_D);
  // runner: flat bottom, front curl, small tail curl
  c.strokeStyle = RUN;
  c.lineWidth = 5;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(-74, -7);
  c.quadraticCurveTo(-74, 0, -64, 0);
  c.lineTo(50, 0);
  c.quadraticCurveTo(76, 0, 76, -18);
  c.quadraticCurveTo(76, -32, 62, -30);
  c.stroke();
  c.strokeStyle = 'rgba(255,255,255,0.45)';
  c.lineWidth = 1.6;
  c.beginPath(); c.moveTo(-60, -1.4); c.lineTo(48, -1.4); c.stroke();
  // side bar under the slats
  rr(c, -72, -22, 130, 6, 3, WOOD_D);
  // slats
  for (let i = 0; i < 6; i++) {
    const x = -72 + i * 21.5;
    rr(c, x, -31, 18.5, 10, 3, i % 2 ? slats[1] : slats[0]);
    c.fillStyle = 'rgba(255,255,255,0.35)';
    c.fillRect(x + 2, -30, 13, 2);
  }
  if (backrest) {
    // bent tube backrest
    c.strokeStyle = RUN;
    c.lineWidth = 4.5;
    c.beginPath();
    c.moveTo(-66, -30);
    c.quadraticCurveTo(-72, -50, -60, -54);
    c.lineTo(-48, -54);
    c.stroke();
  }
  c.restore();
}

function parked(c: Ctx): void {
  const { w, h } = PROP.parked;
  sledShape(c, w / 2, h * 0.9 - 4, ['#2f7a55', '#3f8f66'], 0.82, false);
  ell(c, w / 2, h * 0.9, 62, 5, SNOW_SH);
  // a little snow on the slats
  ell(c, w / 2 - 20, h * 0.9 - 30, 22, 4, SNOW);
}

function snowman(c: Ctx): void {
  const { w, h } = PROP.snowman;
  const cx = w / 2, base = h * 0.95;
  const ball = (y: number, r: number) => { circ(c, cx, y, r, SNOW); ell(c, cx + r * 0.3, y + r * 0.2, r * 0.7, r * 0.75, SNOW_SH); circ(c, cx - r * 0.12, y - r * 0.1, r * 0.82, SNOW); };
  ball(base - 34, 36);
  ball(base - 92, 27);
  // twig arms
  stroke(c, [cx - 22, base - 94, cx - 50, base - 112, cx - 56, base - 124], '#6b5446', 3);
  stroke(c, [cx + 22, base - 94, cx + 48, base - 104, cx + 56, base - 118], '#6b5446', 3);
  ball(base - 136, 20);
  // bucket hat
  poly(c, [cx - 15, base - 150, cx + 15, base - 150, cx + 11, base - 172, cx - 11, base - 172], '#5d8fc9');
  poly(c, [cx + 4, base - 150, cx + 15, base - 150, cx + 11, base - 172, cx + 3, base - 172], '#4876ad');
  // coal eyes, carrot
  circ(c, cx - 6, base - 140, 2.6, INK);
  circ(c, cx + 7, base - 140, 2.6, INK);
  poly(c, [cx + 2, base - 135, cx + 2, base - 129, cx + 26, base - 131], '#f28c28');
  for (const y of [base - 100, base - 86, base - 52, base - 30]) circ(c, cx, y, 2.6, INK);
  ell(c, cx, base, 44, 6, SNOW_SH);
}

function reeds(c: Ctx): void {
  const { w, h } = PROP.reeds;
  const base = h * 0.95;
  const r = mulberry(9);
  for (let i = 0; i < 9; i++) {
    const x = 18 + r() * (w - 36);
    const top = 10 + r() * 40;
    const bend = (r() - 0.5) * 18;
    stroke(c, [x, base, x + bend * 0.4, (base + top) / 2, x + bend, top], '#9c8a62', 2.4, true);
    if (i % 2 === 0) rr(c, x + bend - 3.5, top + 6, 7, 20, 3.5, '#6b4a32');
  }
  ell(c, w / 2, base, w / 2 - 6, 5, SNOW);
}

export function bakeProps(scene: Phaser.Scene, lit: boolean): void {
  const P = PROP;
  canvasTex(scene, 'sled.fir', P.fir.w, P.fir.h, RES, fir);
  canvasTex(scene, 'sled.birch', P.birch.w, P.birch.h, RES, birch);
  canvasTex(scene, 'sled.fence', P.fence.w, P.fence.h, RES, fence);
  canvasTex(scene, 'sled.flag', P.flag.w, P.flag.h, RES, flag);
  canvasTex(scene, 'sled.bush', P.bush.w, P.bush.h, RES, bush);
  canvasTex(scene, `sled.izba.${lit ? 'lit' : 'dark'}`, P.izba.w, P.izba.h, RES, (c) => izba(c, lit));
  canvasTex(scene, 'sled.parked', P.parked.w, P.parked.h, RES, parked);
  canvasTex(scene, 'sled.snowman', P.snowman.w, P.snowman.h, RES, snowman);
  canvasTex(scene, 'sled.reeds', P.reeds.w, P.reeds.h, RES, reeds);
  canvasTex(scene, 'sled.sled', P.sled.w, P.sled.h, RES, (c) => sledShape(c, 90, 62, ['#d8434e', '#e86a5f']));
  finishOnce(scene, ['fir', 'birch', 'fence', 'flag', 'bush', `izba.${lit ? 'lit' : 'dark'}`, 'parked', 'snowman', 'reeds', 'sled'].map((k) => `sled.${k}`), PROP_FINISH);
}

// ════════════════════════════ the rider (side view, facing right) ════════════════════════════

export interface RiderLook { body: 'boy' | 'girl'; hat: string; scarf: string; mitten: string; coat: string; boot: string }

const HAT: Record<string, { c: string; kind: 'pompom' | 'ushanka' | 'earflap' | 'kokoshnik' }> = {
  'hat.pompom.red': { c: '#d8434e', kind: 'pompom' },
  'hat.pompom.blue': { c: '#3d6db3', kind: 'pompom' },
  'hat.pompom.green': { c: '#2f7a55', kind: 'pompom' },
  'hat.ushanka': { c: '#9c7457', kind: 'ushanka' },
  'hat.earflap': { c: '#f6ead2', kind: 'earflap' },
  'hat.kokoshnik': { c: '#79ade0', kind: 'kokoshnik' },
};
const SCARF: Record<string, string> = { 'scarf.stripe': '#d8434e', 'scarf.green': '#3f8a5c', 'scarf.blue': '#4f86c6', 'scarf.gold': '#e9b23e' };
const MITTEN: Record<string, string> = { 'mittens.red': '#d8434e', 'mittens.string': '#3d6db3', 'mittens.felt': '#9aa3ad' };
const COAT: Record<string, string> = {
  'coat.padded.red': '#d8434e', 'coat.padded.blue': '#3d6db3', 'coat.dublenka': '#b5794a', 'coat.puffer': '#f28c28', 'coat.furcollar': '#9c2f5a',
};
const BOOT: Record<string, string> = { 'boots.valenki.grey': '#8d939c', 'boots.valenki.white': '#eef1f5', 'boots.snow': '#3d6db3' };
const HAIR = { boy: '#6e4428', girl: '#b2603a' };

function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const t = k < 0 ? 0x1d2333 : 0xffffff, a = Math.abs(k);
  const m = (s: number) => Math.round(((n >> s) & 255) * (1 - a) + ((t >> s) & 255) * a);
  return `rgb(${m(16)},${m(8)},${m(0)})`;
}

/** Rider box in rider-local units: origin = seat point on the slats. */
export const RIDER = { x0: -52, y0: -140, w: 150, h: 150 };
export const SCARF_TAIL = { w: 64, h: 20 };

export function riderKey(l: RiderLook): string {
  return `sled.rider.${l.body}.${l.hat}.${l.scarf}.${l.mitten}.${l.coat}.${l.boot}`;
}

export function bakeRider(scene: Phaser.Scene, l: RiderLook): { rider: string; scarf: string } {
  const key = riderKey(l);
  const coat = COAT[l.coat] ?? '#3d6db3', coatD = shade(coat, -0.22), coatL = shade(coat, 0.2);
  const boot = BOOT[l.boot] ?? '#8d939c', mit = MITTEN[l.mitten] ?? '#d8434e', scarf = SCARF[l.scarf] ?? '#d8434e';
  const hat = HAT[l.hat] ?? HAT['hat.pompom.red'];
  const hair = HAIR[l.body];
  const SKIN = '#f8d8c2', SKIN_SH = '#ecb89c', PANTS = '#34405e';
  canvasTex(scene, key, RIDER.w, RIDER.h, RES, (c) => {
    c.translate(-RIDER.x0, -RIDER.y0);
    // legs forward along the sled, knees up a little
    stroke(c, [-4, -12, 28, -34, 54, -30], PANTS, 19);
    stroke(c, [-4, -12, 28, -34, 54, -30], shade(PANTS, 0.12), 6);
    // boots
    if (l.boot === 'boots.snow') {
      rr(c, 48, -28, 30, 26, 9, boot);
      rr(c, 48, -30, 26, 8, 4, '#efe6d6');
      rr(c, 50, -6, 30, 6, 3, '#dfe6ee');
    } else {
      // valenki: tall felt boot standing on the sled front, toe forward
      rr(c, 46, -40, 22, 40, 9, boot);
      rr(c, 46, -14, 34, 14, 7, boot);
      rr(c, 46, -6, 36, 7, 3.5, shade(boot, -0.45)); // galosh
      c.fillStyle = 'rgba(255,255,255,0.28)';
      c.fillRect(50, -36, 4, 22);
    }
    // torso (coat), leaning back a touch
    c.fillStyle = coat;
    c.beginPath();
    c.moveTo(-30, 0);
    c.quadraticCurveTo(-34, -40, -22, -70);
    c.quadraticCurveTo(-6, -80, 8, -70);
    c.quadraticCurveTo(18, -40, 16, 0);
    c.closePath();
    c.fill();
    c.fillStyle = coatD;
    c.beginPath();
    c.moveTo(-30, 0);
    c.quadraticCurveTo(-34, -40, -22, -70);
    c.quadraticCurveTo(-18, -40, -16, 0);
    c.closePath();
    c.fill();
    if (l.coat === 'coat.dublenka' || l.coat === 'coat.furcollar') {
      rr(c, -4, -70, 10, 70, 4, l.coat === 'coat.dublenka' ? '#f6ead6' : '#eef2f7');
    } else {
      c.fillStyle = coatL; c.fillRect(6, -62, 4, 58);
      for (const y of [-52, -36, -20]) circ(c, 8, y, 2.6, shade(coat, -0.4));
    }
    rr(c, -30, -26, 46, 6, 3, shade(coat, -0.32)); // belt
    // scarf around the neck
    rr(c, -24, -80, 36, 13, 6, scarf);
    if (l.scarf === 'scarf.stripe') { c.fillStyle = SNOW; c.fillRect(-12, -80, 5, 13); c.fillRect(0, -80, 5, 13); }
    // head
    const hx = -6, hy = -100;
    if (l.body === 'girl') stroke(c, [hx - 16, hy + 2, hx - 26, hy + 18, hx - 30, hy + 34], hair, 9); // braid
    circ(c, hx, hy, 23, SKIN);
    circ(c, hx + 22, hy + 3, 5, SKIN); // nose
    circ(c, hx + 9, hy + 9, 6, 'rgba(242,139,139,0.55)'); // rosy cheek
    // happy closed eye
    c.strokeStyle = INK; c.lineWidth = 2.6; c.lineCap = 'round';
    c.beginPath(); c.arc(hx + 10, hy - 3, 4.5, Math.PI * 1.1, Math.PI * 1.9); c.stroke();
    // smile
    c.strokeStyle = '#a8505a'; c.lineWidth = 2.2;
    c.beginPath(); c.arc(hx + 11, hy + 11, 3.6, Math.PI * 0.1, Math.PI * 0.85); c.stroke();
    circ(c, hx - 16, hy + 2, 7, SKIN_SH); // ear
    // hair at the back
    ell(c, hx - 15, hy - 6, 10, 13, hair);
    // hat
    const hc = hat.c, hcD = shade(hc, -0.25), hcL = shade(hc, 0.25);
    if (hat.kind === 'ushanka') {
      ell(c, hx - 2, hy - 14, 27, 20, hc);
      rr(c, hx - 24, hy - 14, 16, 34, 8, hcD); // ear flap
      rr(c, hx - 24, hy - 22, 46, 12, 6, hcL); // fur front band
      ell(c, hx + 2, hy - 26, 18, 8, shade(hc, 0.1));
    } else if (hat.kind === 'kokoshnik') {
      ell(c, hx - 2, hy - 12, 26, 18, '#f6ead6');
      c.fillStyle = hc;
      c.beginPath();
      c.moveTo(hx - 22, hy - 14);
      c.quadraticCurveTo(hx - 4, hy - 50, hx + 18, hy - 14);
      c.closePath();
      c.fill();
      circ(c, hx - 2, hy - 30, 4, '#f2c14e');
    } else {
      // knitted cap with a pompom flying back
      c.fillStyle = hc;
      c.beginPath();
      c.moveTo(hx - 25, hy - 6);
      c.quadraticCurveTo(hx - 22, hy - 40, hx + 4, hy - 38);
      c.quadraticCurveTo(hx + 22, hy - 34, hx + 22, hy - 10);
      c.closePath();
      c.fill();
      rr(c, hx - 26, hy - 14, 49, 11, 5, hat.kind === 'earflap' ? '#d8434e' : hcD);
      if (hat.kind === 'earflap') { rr(c, hx - 22, hy - 6, 12, 18, 6, hc); stroke(c, [hx - 16, hy + 12, hx - 18, hy + 26], '#d8434e', 2); }
      c.fillStyle = 'rgba(255,255,255,0.25)';
      c.fillRect(hx - 8, hy - 34, 3, 20);
      circ(c, hx - 19, hy - 34, 10, hat.kind === 'earflap' ? '#d8434e' : '#f4f7fb');
      circ(c, hx - 17, hy - 37, 5, 'rgba(255,255,255,0.35)');
    }
    // arm reaching forward to the rope
    stroke(c, [-8, -66, 20, -48, 46, -38], coat, 15);
    stroke(c, [-8, -66, 20, -48, 46, -38], coatD, 4);
    circ(c, 50, -38, 9, mit);
    circ(c, 47, -42, 3.4, 'rgba(255,255,255,0.35)');
  });
  const sk = `sled.scarf.${l.scarf}`;
  canvasTex(scene, sk, SCARF_TAIL.w, SCARF_TAIL.h, RES, (c) => {
    c.fillStyle = scarf;
    c.beginPath();
    c.moveTo(2, 4);
    c.quadraticCurveTo(30, 0, 54, 6);
    c.lineTo(60, 14);
    c.quadraticCurveTo(30, 10, 2, 16);
    c.closePath();
    c.fill();
    c.fillStyle = shade(scarf, -0.22);
    c.fillRect(50, 4, 3, 12);
    if (l.scarf === 'scarf.stripe') { c.fillStyle = SNOW; c.fillRect(18, 3, 5, 12); c.fillRect(34, 3, 5, 12); }
    if (l.scarf === 'scarf.gold') for (const x of [14, 28, 42]) circ(c, x, 9, 2, SNOW);
  });
  return { rider: key, scarf: sk };
}

// ════════════════════════════ slope chunks ════════════════════════════

export const CHUNK_W = 480;
export const CHUNK_H = 720;
/** how far the darker body of the hill starts below the surface */
const BAND = 96;

export interface SnowPal { top: number; body: number; rim: number; groove: number; glint: number; ice: number; iceHi: number; iceRim: number }

/** Draw the slope between x0 and x0 + CHUNK_W into ctx; the canvas' top-left is at world (x0, top). */
export function drawChunk(c: Ctx, route: Route, x0: number, top: number, pal: SnowPal, idx: number): void {
  const W = CHUNK_W, H = CHUNK_H;
  c.clearRect(0, 0, W, H);
  const ys = (x: number) => route.y(x0 + x) - top;
  const band = (x: number) => ys(x) + BAND + 22 * Math.sin((x0 + x) / 260) + 12 * Math.sin((x0 + x) / 97 + 1.3);
  const path = (f: (x: number) => number, close = true) => {
    c.beginPath();
    c.moveTo(-2, f(-2));
    for (let x = 2; x <= W + 2; x += 4) c.lineTo(x, f(x));
    if (close) { c.lineTo(W + 2, H + 2); c.lineTo(-2, H + 2); c.closePath(); }
  };
  // snow
  c.fillStyle = css(pal.top);
  path(ys);
  c.fill();
  // darker body of the hill (wavy layered drift)
  c.fillStyle = css(pal.body);
  path(band);
  c.fill();
  // soft in-between tone
  c.fillStyle = css(pal.body, 0.45);
  path((x) => band(x) - 16 - 6 * Math.sin((x0 + x) / 140));
  c.fill();
  // old sled grooves
  c.lineWidth = 2;
  c.strokeStyle = css(pal.groove, 0.5);
  path((x) => ys(x) + 7, false); c.stroke();
  c.strokeStyle = css(pal.groove, 0.35);
  path((x) => ys(x) + 13, false); c.stroke();
  // bright rim along the surface
  c.lineWidth = 3;
  c.strokeStyle = css(pal.rim, 0.9);
  path((x) => ys(x) + 1.5, false); c.stroke();
  // pond ice (top-down cheat: an ellipse lying on the snow in front of the run-out)
  const pa = route.pondA - x0, pb = route.pondB - x0;
  if (pb > -10 && pa < W + 10) {
    const cx = (pa + pb) / 2, rx = (pb - pa) / 2, py = ys(cx) + 46;
    ell(c, cx, py + 6, rx + 18, 46, css(pal.body));
    ell(c, cx, py, rx + 8, 38, css(pal.iceRim));
    ell(c, cx, py + 2, rx, 32, css(pal.ice));
    c.strokeStyle = css(pal.iceHi, 0.8);
    c.lineWidth = 4;
    for (const [dx, dy, l] of [[-0.5, -10, 0.25], [-0.1, 4, 0.18], [0.3, -4, 0.22]] as const) {
      c.beginPath(); c.moveTo(cx + rx * dx, py + dy); c.lineTo(cx + rx * (dx + l), py + dy - 4); c.stroke();
    }
    // snow lip on the near edge
    ell(c, cx, py + 36, rx * 0.9, 8, css(pal.top));
  }
  // glints
  const r = mulberry(idx * 7919 + 13);
  for (let i = 0; i < 26; i++) {
    const x = r() * W;
    const y = ys(x) + 18 + r() * 160;
    c.fillStyle = css(pal.glint, 0.35 + r() * 0.5);
    c.fillRect(x, y, 2, 2);
  }
  // packed snow on kicker ramps
  for (const k of route.kickers) {
    const a = k.start - x0, b = k.lip - x0;
    if (b < -2 || a > W + 2) continue;
    c.fillStyle = css(pal.groove, 0.28);
    c.beginPath();
    c.moveTo(a, ys(a) + 2);
    for (let x = a; x <= b; x += 4) c.lineTo(x, ys(x) + 2);
    for (let x = b; x >= a; x -= 4) c.lineTo(x, ys(x) + 2 + 16 * ((x - a) / (b - a)));
    c.closePath();
    c.fill();
  }
}

/** Outfit colours for the top-down rider of the downhill modes (downhill/art.ts). */
export function outfitColors(l: RiderLook): { coat: string; hat: string; hatKind: string; scarf: string; mitten: string; boot: string; hair: string } {
  const hat = HAT[l.hat] ?? HAT['hat.pompom.red'];
  return {
    coat: COAT[l.coat] ?? '#3d6db3', hat: hat.c, hatKind: hat.kind, scarf: SCARF[l.scarf] ?? '#d8434e',
    mitten: MITTEN[l.mitten] ?? '#d8434e', boot: BOOT[l.boot] ?? '#8d939c', hair: HAIR[l.body],
  };
}
