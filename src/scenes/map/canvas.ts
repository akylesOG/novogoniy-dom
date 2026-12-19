/**
 * Tiny Canvas-2D painting kit for baked art (village map, skating pond). Everything is drawn ONCE into a canvas
 * texture at 1× (the game canvas is 720 px wide, so 1 unit = 1 texel) and shown as plain images.
 */
import { paintFinish, type FinishOpts } from '../../core/look';
export type Ctx = CanvasRenderingContext2D;

/** Painterly finish presets (STYLE §10), shared with the chore scenes. */
export const PROP_FINISH: FinishOpts = {
  relief: { hi: 0.24, lo: 0.32, hiColor: 0xfff1da, loColor: 0x2b2d70, maxSeg: 40, rim: 5, shadowPx: 12, grain: 0.04 },
  brush: 0.05, seed: 21,
};
export const GROUND_FINISH: FinishOpts = {
  relief: { hi: 0.22, lo: 0.3, hiColor: 0xffffff, loColor: 0x5a6fb8, maxSeg: 46, rim: 4, shadowPx: 10, grain: 0.03 },
  gradient: { stops: [[0, '#fff'], [0.3, 'rgb(246,248,255)'], [0.62, 'rgb(212,224,248)'], [1, 'rgb(170,190,232)']], angle: 90 },
  brush: 0.05, seed: 33,
};
/** Finish existing textures once each (flag kept on the texture), e.g. after a batch of generateTexture bakes. */
export function finishOnce(scene: Phaser.Scene, keys: string[], f: FinishOpts): void {
  for (const k of keys) {
    if (!scene.textures.exists(k)) continue;
    const cd = scene.textures.get(k).customData as { finished?: boolean };
    if (cd.finished) continue;
    cd.finished = true;
    finishTex(scene, k, f);
  }
}
/** Run the painterly finish on an already-baked canvas texture (once). */
export function finishTex(scene: Phaser.Scene, key: string, f: FinishOpts): void {
  const tex = scene.textures.get(key) as Phaser.Textures.CanvasTexture;
  const src = tex.getSourceImage();
  if (!(src instanceof HTMLCanvasElement)) return;
  paintFinish(src.getContext('2d', { willReadFrequently: true })!, src.width, src.height, f);
  tex.refresh();
}
export const TAU = Math.PI * 2;

/** Bake a canvas texture once (guarded by textures.exists). `ox/oy` = world position of the texture's top-left. */
export function canvasTex(scene: Phaser.Scene, key: string, w: number, h: number, draw: (c: Ctx) => void, ox = 0, oy = 0, finish?: FinishOpts): void {
  if (scene.textures.exists(key)) return;
  const ct = scene.textures.createCanvas(key, Math.max(1, Math.ceil(w)), Math.max(1, Math.ceil(h)));
  if (!ct) return;
  const c = ct.getContext();
  c.save();
  c.translate(-ox, -oy);
  draw(c);
  c.restore();
  ct.refresh();
  if (finish) finishTex(scene, key, finish);
}

export const css = (n: number, a = 1) => `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;

export function poly(c: Ctx, pts: number[], fill: number, a = 1): void {
  c.fillStyle = css(fill, a);
  c.beginPath();
  c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.closePath();
  c.fill();
}
export function rr(c: Ctx, x: number, y: number, w: number, h: number, r: number, fill: number, a = 1): void {
  c.fillStyle = css(fill, a);
  c.beginPath();
  c.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2)));
  c.fill();
}
export function circ(c: Ctx, x: number, y: number, r: number, fill: number, a = 1): void {
  c.fillStyle = css(fill, a);
  c.beginPath();
  c.arc(x, y, Math.max(0.1, r), 0, TAU);
  c.fill();
}
export function ell(c: Ctx, x: number, y: number, rx: number, ry: number, fill: number, a = 1, rot = 0): void {
  c.fillStyle = css(fill, a);
  c.beginPath();
  c.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, TAU);
  c.fill();
}
export function line(c: Ctx, pts: number[], color: number, w: number, a = 1): void {
  c.strokeStyle = css(color, a);
  c.lineWidth = w;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.stroke();
}
/** Smooth open curve through points (Catmull-Rom → Bézier). */
export function curvePath(c: Ctx, p: { x: number; y: number }[]): void {
  c.beginPath();
  c.moveTo(p[0].x, p[0].y);
  for (let i = 0; i < p.length - 1; i++) {
    const p0 = p[Math.max(0, i - 1)], p1 = p[i], p2 = p[i + 1], p3 = p[Math.min(p.length - 1, i + 2)];
    c.bezierCurveTo(p1.x + (p2.x - p0.x) / 6, p1.y + (p2.y - p0.y) / 6, p2.x - (p3.x - p1.x) / 6, p2.y - (p3.y - p1.y) / 6, p2.x, p2.y);
  }
}

/** Deterministic PRNG (mulberry32) from a string seed. */
export function rngFrom(seed: string): () => number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) { h = Math.imul(h ^ seed.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  let a = h >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ───────────────────────────── shared little props ─────────────────────────────

export const PAL = {
  snow: 0xf4f7fb, snowSh: 0xcfdced, snowSh2: 0xb7c8de,
  wood: 0x9b6442, woodD: 0x6f4329, woodL: 0xb77d52, log: 0x8a5a3c,
  pine: 0x2f6b4f, pineD: 0x24533f, pineL: 0x4f8f5f,
  red: 0xd8434e, gold: 0xf2c14e, blue: 0x3f6fb0, glass: 0x9fc3e2, ink: 0x1d2333, cream: 0xfff8ec,
} as const;

/** Snowy fir: 3 tiers, origin = trunk base. s = scale (1 ≈ 96 units tall). */
export function fir(c: Ctx, x: number, y: number, s: number, dark = false): void {
  const body = dark ? PAL.pineD : PAL.pine, hi = dark ? PAL.pine : PAL.pineL;
  ell(c, x + 6 * s, y + 2 * s, 26 * s, 6 * s, PAL.snowSh, 0.8);
  rr(c, x - 4 * s, y - 14 * s, 8 * s, 15 * s, 2 * s, PAL.woodD);
  const tiers: [number, number, number][] = [[0, 64, 44], [-28, 50, 40], [-52, 34, 36]];
  for (const [dy, w, h] of tiers) {
    const ty = y - 10 * s + dy * s;
    poly(c, [x - (w / 2) * s, ty, x, ty - h * s, x + (w / 2) * s, ty], body);
    poly(c, [x - (w / 2) * s + 3 * s, ty - 1, x - 1, ty - h * s + 5 * s, x - 1, ty - 1], hi);
    // snow on the tier
    c.fillStyle = css(PAL.snow);
    c.beginPath();
    c.moveTo(x - (w / 2) * s, ty);
    c.quadraticCurveTo(x - (w / 4) * s, ty - 9 * s, x, ty - 4 * s);
    c.quadraticCurveTo(x + (w / 4) * s, ty - 10 * s, x + (w / 2) * s, ty);
    c.quadraticCurveTo(x, ty + 3 * s, x - (w / 2) * s, ty);
    c.fill();
  }
  circ(c, x, y - 96 * s, 4.5 * s, PAL.snow);
}

/** Bare birch (white trunk, dark marks), origin = base. */
export function birch(c: Ctx, x: number, y: number, s: number): void {
  ell(c, x + 4 * s, y + 1, 16 * s, 4 * s, PAL.snowSh, 0.8);
  rr(c, x - 3.5 * s, y - 92 * s, 7 * s, 93 * s, 3 * s, 0xeceae4);
  for (let i = 0; i < 6; i++) rr(c, x - 3.5 * s + (i % 2) * 3 * s, y - 80 * s + i * 13 * s, 4 * s, 2 * s, 1, 0x3c4458);
  line(c, [x, y - 60 * s, x - 16 * s, y - 80 * s, x - 22 * s, y - 96 * s], 0x6b5a50, 2 * s);
  line(c, [x, y - 70 * s, x + 14 * s, y - 92 * s], 0x6b5a50, 2 * s);
  line(c, [x - 8 * s, y - 70 * s, x - 6 * s, y - 104 * s], 0x6b5a50, 1.6 * s);
  line(c, [x + 6 * s, y - 80 * s, x + 20 * s, y - 104 * s], 0x6b5a50, 1.6 * s);
}

/** Snow mound / drift. */
export function drift(c: Ctx, x: number, y: number, w: number, h: number): void {
  ell(c, x + 3, y + 2, w / 2, h / 2, PAL.snowSh);
  ell(c, x, y - 1, w / 2 - 2, h / 2 - 1, PAL.snow);
  ell(c, x - w * 0.12, y - h * 0.2, w * 0.18, h * 0.16, 0xffffff);
}
