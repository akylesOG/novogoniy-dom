/**
 * World textures, generated ONCE per game (guarded by textures.exists) with seeded randomness,
 * so every load looks identical. Silhouettes are pure white (tinted at runtime).
 */
import type { DayPhase } from '../core/clock';
import { W, H } from '../core/style';
import { lookFor } from './look';
import { rng, smooth, clamp01 } from './rng';

export const PHASES: DayPhase[] = ['night', 'dawn', 'day', 'dusk'];

export const TEX = {
  sky: (p: DayPhase) => `world.sky.${p}`,
  plain: (p: DayPhase) => `world.plain.${p}`,
  auroraA: 'world.aurora.a',
  auroraB: 'world.aurora.b',
  shaft: 'world.shaft',
  moon: 'world.moon',
  sunglow: 'world.sunglow',
  mist: 'world.mist',
  layer: (i: number) => `world.layer${i}`,
  windows: 'world.windows',
} as const;

/** Silhouette band meta. `base` = texture row that sits on the layer's baseline y. */
export interface LayerArt { key: string; h: number; base: number }
export const LAYERS: LayerArt[] = [
  { key: TEX.layer(0), h: 190, base: 150 },
  { key: TEX.layer(1), h: 210, base: 175 },
  { key: TEX.layer(2), h: 250, base: 215 },
  { key: TEX.layer(3), h: 400, base: 335 },
  { key: TEX.layer(4), h: 150, base: 100 },
];

/** Chimney tops in village-texture coordinates (filled during generation, deterministic). */
export const CHIMNEYS: { x: number; y: number }[] = [];
/** Lit window centres in village-texture coordinates (for soft glows). */
export const WINDOWS: { x: number; y: number }[] = [];

function lit(win: Ctx, x: number, y: number, w: number, h: number): void {
  win.fillRect(x, y, w, h);
  WINDOWS.push({ x: x + w / 2, y: y + h / 2 });
}

type Ctx = CanvasRenderingContext2D;

function canvasTex(scene: Phaser.Scene, key: string, w: number, h: number, draw: (c: Ctx) => void): void {
  if (scene.textures.exists(key)) return;
  const ct = scene.textures.createCanvas(key, w, h);
  if (!ct) return;
  draw(ct.getContext());
  ct.refresh();
}

const rgb = (n: number) => [(n >> 16) & 255, (n >> 8) & 255, n & 255];

/**
 * Vertical gradient with an eased curve + triangular dithering (breaks 8-bit banding).
 * Quarter-width / half-height; GPU linear filtering smooths it when stretched.
 */
function gradientTex(scene: Phaser.Scene, key: string, top: number, bottom: number, span: number, seed: number): void {
  const w = Math.ceil(W / 4), h = Math.ceil(H / 2);
  canvasTex(scene, key, w, h, (c) => {
    const img = c.createImageData(w, h);
    const a = rgb(top), b = rgb(bottom);
    const r = rng(seed);
    for (let y = 0; y < h; y++) {
      const t = Math.pow(smooth(clamp01(y / (h * span))), 0.85);
      const base = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const n = r() + r() - 1; // triangular noise, ±1 LSB
        img.data[i] = base[0] + n;
        img.data[i + 1] = base[1] + n;
        img.data[i + 2] = base[2] + n;
        img.data[i + 3] = 255;
      }
    }
    c.putImageData(img, 0, 0);
  });
}

/** Aurora curtain: bright lower hem, rays fading upward, soft ends. Additive-friendly. */
function auroraTex(scene: Phaser.Scene, key: string, seed: number, low: number[], high: number[]): void {
  const w = 512, h = 256;
  canvasTex(scene, key, w, h, (c) => {
    const img = c.createImageData(w, h);
    const r = rng(seed);
    const f = [r() * 6 + 3, r() * 14 + 9, r() * 31 + 22, r() * 60 + 45];
    const ph = [r() * 6.28, r() * 6.28, r() * 6.28, r() * 6.28];
    for (let x = 0; x < w; x++) {
      const u = x / (w - 1);
      const rays = 0.5 + 0.22 * Math.sin(u * f[0] + ph[0]) + 0.14 * Math.sin(u * f[1] + ph[1])
        + 0.09 * Math.sin(u * f[2] + ph[2]) + 0.05 * Math.sin(u * f[3] + ph[3]);
      const ends = Math.pow(Math.sin(Math.PI * u), 1.2);
      const hem = h * (0.8 + 0.05 * Math.sin(u * f[0] * 0.7 + ph[2]));
      const reach = h * (0.55 + 0.25 * rays);
      for (let y = 0; y < h; y++) {
        let a: number;
        let v: number;
        if (y > hem) { const d = (y - hem) / (h * 0.07); a = Math.exp(-d * d * 2.2); v = 0; }
        else { v = (hem - y) / reach; a = v >= 1 ? 0 : Math.pow(1 - v, 1.8) * (0.55 + 0.45 * Math.exp(-v * 9)); }
        a *= ends * Math.min(1.2, Math.pow(rays, 1.7) * 1.5);
        const m = smooth(clamp01(v * 1.4));
        const i = (y * w + x) * 4;
        img.data[i] = low[0] + (high[0] - low[0]) * m;
        img.data[i + 1] = low[1] + (high[1] - low[1]) * m;
        img.data[i + 2] = low[2] + (high[2] - low[2]) * m;
        img.data[i + 3] = clamp01(a) * 255;
      }
    }
    c.putImageData(img, 0, 0);
  });
}

function radialTex(scene: Phaser.Scene, key: string, size: number, fn: (r: number) => number): void {
  canvasTex(scene, key, size, size, (c) => {
    const img = c.createImageData(size, size);
    const m = size / 2;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const d = Math.hypot(x + 0.5 - m, y + 0.5 - m) / m;
      const i = (y * size + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
      img.data[i + 3] = clamp01(fn(d)) * 255;
    }
    c.putImageData(img, 0, 0);
  });
}

// ───────────────────────────── silhouettes ─────────────────────────────

/** Fill everything below a contour function. */
function ground(c: Ctx, w: number, h: number, yAt: (x: number) => number): void {
  c.beginPath();
  c.moveTo(-2, h + 2);
  for (let x = -2; x <= w + 2; x += 4) c.lineTo(x, yAt(x));
  c.lineTo(w + 2, h + 2);
  c.closePath();
  c.fill();
}

/** Tiered spruce: drooping tiers, narrow top, tiny trunk. Right side is built, left is mirrored. */
function fir(c: Ctx, x: number, base: number, h: number, w: number, r: () => number): void {
  const tiers = h > 140 ? 7 : h > 70 ? 5 : 4;
  const top = base - h;
  const crownBottom = base - h * 0.08;
  const tw = Math.max(1.4, w * 0.06);
  type Seg = { dx: number; y: number; cdx?: number; cy?: number };
  const nodes: { dx: number; y: number }[] = [{ dx: 0, y: top }];
  const segs: Seg[] = [];
  const push = (s: Seg) => { segs.push(s); nodes.push({ dx: s.dx, y: s.y }); };
  for (let i = 0; i < tiers; i++) {
    const k = (i + 1) / tiers;
    const oy = top + (crownBottom - top) * Math.pow(k, 0.9);
    const ox = (w / 2) * (0.2 + 0.8 * k) * (0.88 + r() * 0.24);
    const prev = nodes[nodes.length - 1];
    push({ dx: ox, y: oy, cdx: prev.dx + (ox - prev.dx) * 0.55, cy: prev.y + (oy - prev.y) * 0.9 });
    if (i < tiers - 1) push({ dx: ox * (0.38 + r() * 0.1), y: oy - h * 0.035 });
  }
  push({ dx: tw, y: crownBottom });
  push({ dx: tw, y: base + 3 });
  c.beginPath();
  c.moveTo(x, top);
  for (const s of segs) {
    if (s.cdx !== undefined) c.quadraticCurveTo(x + s.cdx, s.cy!, x + s.dx, s.y);
    else c.lineTo(x + s.dx, s.y);
  }
  c.lineTo(x - tw, base + 3);
  for (let j = segs.length - 1; j >= 0; j--) {
    const t = nodes[j];
    const s = segs[j];
    if (s.cdx !== undefined) c.quadraticCurveTo(x - s.cdx, s.cy!, x - t.dx, t.y);
    else c.lineTo(x - t.dx, t.y);
  }
  c.closePath();
  c.fill();
}

/** Bare winter birch: slim trunk, upswept branches with drooping twigs. */
function birch(c: Ctx, x: number, base: number, h: number, r: () => number): void {
  const lean = (r() - 0.5) * 0.12;
  const pt = (t: number) => [x + Math.sin(t * 2.2) * 4 + lean * h * t, base - h * t] as const;
  // trunk
  c.beginPath();
  const bw = Math.max(3, h * 0.03);
  for (let i = 0; i <= 20; i++) { const [px, py] = pt(i / 20); c.lineTo(px + bw * (1 - i / 22), py); }
  for (let i = 20; i >= 0; i--) { const [px, py] = pt(i / 20); c.lineTo(px - bw * (1 - i / 22), py); }
  c.closePath();
  c.fill();
  c.lineCap = 'round';
  c.strokeStyle = '#fff';
  const branch = (sx: number, sy: number, ang: number, len: number, wdt: number, depth: number) => {
    const ex = sx + Math.cos(ang) * len, ey = sy + Math.sin(ang) * len;
    c.lineWidth = wdt;
    c.beginPath();
    c.moveTo(sx, sy);
    c.quadraticCurveTo(sx + Math.cos(ang) * len * 0.6, sy + Math.sin(ang) * len * 0.4, ex, ey);
    c.stroke();
    if (depth > 0) {
      const n = 2 + Math.floor(r() * 2);
      for (let k = 0; k < n; k++) {
        const t = 0.45 + r() * 0.5;
        const bx = sx + (ex - sx) * t, by = sy + (ey - sy) * t;
        branch(bx, by, ang + (r() - 0.5) * 0.9, len * (0.35 + r() * 0.25), wdt * 0.6, depth - 1);
      }
    } else {
      // drooping twigs
      c.lineWidth = 0.9;
      for (let k = 0; k < 3; k++) {
        const t = 0.3 + k * 0.3;
        const bx = sx + (ex - sx) * t, by = sy + (ey - sy) * t;
        c.beginPath();
        c.moveTo(bx, by);
        c.quadraticCurveTo(bx + Math.cos(ang) * 4, by, bx + Math.cos(ang) * 5, by + 8 + r() * 10);
        c.stroke();
      }
    }
  };
  for (let i = 0; i < 9; i++) {
    const t = 0.35 + (i / 9) * 0.6;
    const [px, py] = pt(t);
    const side = i % 2 ? 1 : -1;
    const ang = -Math.PI / 2 + side * (0.45 + r() * 0.5) * (1 - t * 0.4);
    branch(px, py, ang, h * (0.22 + r() * 0.12) * (1.1 - t * 0.5), Math.max(1.2, bw * 0.7 * (1 - t * 0.5)), 1);
  }
}

function onion(c: Ctx, cx: number, b: number, wd: number, hd: number): void {
  c.beginPath();
  c.moveTo(cx - wd * 0.28, b);
  c.bezierCurveTo(cx - wd * 0.78, b - hd * 0.3, cx - wd * 0.42, b - hd * 0.72, cx, b - hd);
  c.bezierCurveTo(cx + wd * 0.42, b - hd * 0.72, cx + wd * 0.78, b - hd * 0.3, cx + wd * 0.28, b);
  c.closePath();
  c.fill();
}

function cross(c: Ctx, x: number, top: number, s: number): void {
  c.fillRect(x - 0.9, top, 1.8, s * 2.4);
  c.fillRect(x - s * 0.55, top + s * 0.55, s * 1.1, 1.6);
  c.fillRect(x - s * 0.38, top + s * 1.45, s * 0.76, 1.4);
}

function house(c: Ctx, win: Ctx, x: number, base: number, w: number, hb: number, r: () => number): void {
  const roofH = w * (0.42 + r() * 0.12);
  c.fillRect(x - w / 2, base - hb, w, hb + 4);
  c.beginPath();
  c.moveTo(x - w / 2 - 4, base - hb + 1);
  c.lineTo(x, base - hb - roofH);
  c.lineTo(x + w / 2 + 4, base - hb + 1);
  c.closePath();
  c.fill();
  // chimney
  const chx = x + (r() < 0.5 ? -1 : 1) * w * 0.22;
  const chTop = base - hb - roofH * 0.62 - 7;
  c.fillRect(chx - 2.5, chTop, 5, 16);
  CHIMNEYS.push({ x: chx, y: chTop });
  // windows (separate texture, warm at night)
  const n = w > 44 ? 2 : 1;
  for (let k = 0; k < n; k++) {
    const wx = n === 1 ? x : x + (k ? 1 : -1) * w * 0.22;
    lit(win, wx - 3, base - hb * 0.68, 6, 7);
  }
  if (r() < 0.6) lit(win, x - 1.5, base - hb - roofH * 0.45, 3, 4); // attic light
}

function church(c: Ctx, win: Ctx, x: number, base: number): void {
  // main log block with pitched roof
  c.fillRect(x - 26, base - 40, 52, 44);
  c.beginPath(); c.moveTo(x - 30, base - 39); c.lineTo(x, base - 60); c.lineTo(x + 30, base - 39); c.closePath(); c.fill();
  // central drum + big onion
  c.fillRect(x - 8, base - 84, 16, 30);
  onion(c, x, base - 82, 28, 32);
  cross(c, x, base - 128, 7);
  // small side onions
  for (const s of [-1, 1]) {
    c.fillRect(x + s * 18 - 3.5, base - 56, 7, 12);
    onion(c, x + s * 18, base - 54, 14, 17);
    c.fillRect(x + s * 18 - 0.7, base - 78, 1.4, 8);
  }
  // bell tower with tent roof
  const bx = x - 46;
  c.fillRect(bx - 9, base - 66, 18, 70);
  c.fillRect(bx - 11, base - 70, 22, 6);
  c.beginPath(); c.moveTo(bx - 11, base - 69); c.lineTo(bx, base - 112); c.lineTo(bx + 11, base - 69); c.closePath(); c.fill();
  onion(c, bx, base - 108, 10, 13);
  cross(c, bx, base - 136, 5);
  // porch
  c.fillRect(x + 24, base - 18, 18, 22);
  c.beginPath(); c.moveTo(x + 22, base - 17); c.lineTo(x + 33, base - 28); c.lineTo(x + 44, base - 17); c.closePath(); c.fill();
  lit(win, x - 13, base - 30, 5, 9);
  lit(win, x + 8, base - 30, 5, 9);
  lit(win, bx - 2.5, base - 58, 5, 8);
}

function drawLayer(i: number, c: Ctx, win: Ctx | null): void {
  const art = LAYERS[i];
  const w = W, h = art.h, b = art.base;
  const r = rng(1000 + i * 77);
  c.fillStyle = '#fff';
  const TAU = Math.PI * 2;
  if (i === 0) {
    // far rolling hills
    const p = [r() * TAU, r() * TAU, r() * TAU];
    ground(c, w, h, (x) => {
      const u = x / w;
      return b - 62 - 30 * Math.sin(u * TAU * 1.25 + p[0]) - 17 * Math.sin(u * TAU * 2.7 + p[1]) - 6 * Math.sin(u * TAU * 5.3 + p[2]);
    });
  } else if (i === 1) {
    // spruce forest line
    const p = [r() * TAU, r() * TAU];
    const gy = (x: number) => b - 6 * Math.sin((x / w) * TAU * 1.3 + p[0]);
    ground(c, w, h, gy);
    for (let x = -12; x < w + 12; x += 6 + r() * 9) {
      const u = x / w;
      const env = 0.5 + 0.5 * Math.sin(u * TAU * 1.6 + p[1]) * Math.sin(u * TAU * 0.7 + 1.3);
      if (env < 0.18 && r() < 0.6) continue; // clearings
      const th = 26 + 80 * env + r() * 34;
      fir(c, x, gy(x) + th * 0.1 + 2, th, th * (0.36 + r() * 0.08), r);
    }
  } else if (i === 2) {
    // distant village with a wooden church
    const gy = (x: number) => b - 10 * Math.sin((x / w) * Math.PI * 1.2 + 0.4) + 4;
    CHIMNEYS.length = 0;
    WINDOWS.length = 0;
    const plan: ['h' | 'c' | 't', number][] = [
      ['t', 18], ['h', 52], ['h', 108], ['t', 140], ['h', 172], ['h', 232], ['t', 268], ['t', 282],
      ['h', 318], ['c', 470], ['h', 400], ['t', 548], ['h', 584], ['h', 642], ['t', 676], ['h', 708],
    ];
    for (const [kind, x] of plan) {
      const y = gy(x);
      if (kind === 'h') house(c, win!, x, y, 34 + r() * 22, 20 + r() * 10, r);
      else if (kind === 'c') church(c, win!, x, y);
      else { const th = 30 + r() * 26; fir(c, x, y + th * 0.1 + 2, th, th * 0.4, r); }
    }
    ground(c, w, h, gy);
    // little fence runs
    for (const [x0, x1] of [[70, 150], [340, 385], [600, 660]]) {
      for (let x = x0; x <= x1; x += 7) c.fillRect(x, gy(x) - 9, 1.6, 10);
      c.fillRect(x0, gy((x0 + x1) / 2) - 6, x1 - x0, 1.4);
    }
  } else if (i === 3) {
    // nearer snowdrifts, firs at the sides, a pair of birches
    const p = [r() * TAU, r() * TAU];
    const gy = (x: number) => { const u = x / w; return b - 16 * Math.sin(u * TAU * 1.05 + p[0]) - 9 * Math.sin(u * TAU * 2.6 + p[1]) - 26 * Math.pow(Math.abs(u - 0.5) * 2, 2); };
    birch(c, 168, gy(168) + 4, 190, r);
    birch(c, 196, gy(196) + 4, 140, r);
    birch(c, 548, gy(548) + 4, 220, r);
    for (const [x, th] of [[-6, 300], [44, 236], [96, 168], [130, 104], [612, 120], [652, 214], [700, 286], [588, 72]] as const) {
      fir(c, x, gy(x) + 6, th, th * (0.4 + r() * 0.06), r);
    }
    ground(c, w, h, gy);
  } else {
    // nearest snow ground edge (flat-ish centre so a house can stand on it)
    const p = r() * TAU;
    ground(c, w, h, (x) => { const u = x / w; return b - 3 * Math.sin(u * TAU * 2 + p) - 34 * Math.pow(Math.abs(u - 0.5) * 2, 3); });
  }
}

/** Create every world texture once per game. Cheap to call repeatedly. */
export function ensureWorldTextures(scene: Phaser.Scene): void {
  PHASES.forEach((p, k) => {
    const L = lookFor(p);
    gradientTex(scene, TEX.sky(p), L.skyTop, L.skyBottom, 0.74, 11 + k);
    gradientTex(scene, TEX.plain(p), L.plainTop, L.plainBottom, 1, 21 + k);
  });
  auroraTex(scene, TEX.auroraA, 7, [96, 246, 196], [150, 102, 255]);
  auroraTex(scene, TEX.auroraB, 19, [120, 200, 255], [196, 98, 236]);
  canvasTex(scene, TEX.shaft, 64, 512, (c) => {
    const img = c.createImageData(64, 512);
    for (let y = 0; y < 512; y++) {
      const v = y / 511;
      const fade = Math.pow(Math.sin(Math.PI * v), 1.3) * (0.4 + 0.6 * (1 - v));
      for (let x = 0; x < 64; x++) {
        const d = (x - 31.5) / 15;
        const i = (y * 64 + x) * 4;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
        img.data[i + 3] = Math.exp(-d * d) * fade * 255;
      }
    }
    c.putImageData(img, 0, 0);
  });
  canvasTex(scene, TEX.moon, 128, 128, (c) => {
    const g = c.createRadialGradient(56, 56, 4, 64, 64, 44);
    g.addColorStop(0, '#fffdf4'); g.addColorStop(0.85, '#f3eedf'); g.addColorStop(1, '#e9e2cf');
    c.fillStyle = g;
    c.beginPath(); c.arc(64, 64, 42, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(200,192,176,0.28)';
    for (const [x, y, rr] of [[52, 54, 11], [74, 70, 8], [60, 80, 6], [80, 50, 5], [46, 72, 4]]) { c.beginPath(); c.arc(x, y, rr, 0, Math.PI * 2); c.fill(); }
  });
  radialTex(scene, TEX.sunglow, 256, (d) => Math.pow(Math.max(0, 1 - d), 2.2));
  canvasTex(scene, TEX.mist, 8, 128, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.6, 'rgba(255,255,255,0.85)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, 8, 128);
  });
  if (!scene.textures.exists(TEX.layer(0))) {
    const winCt = scene.textures.createCanvas(TEX.windows, W, LAYERS[2].h);
    const win = winCt?.getContext() ?? null;
    if (win) win.fillStyle = '#fff';
    LAYERS.forEach((art, i) => canvasTex(scene, art.key, W, art.h, (c) => drawLayer(i, c, i === 2 ? win : null)));
    winCt?.refresh();
  }
}
