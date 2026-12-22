/** Festive-table art: everything is painted once into canvas textures (`table.*`). */
import type Phaser from 'phaser';
import { brushNoise, cssRgba, glowSpot, makeGradient, paintGradientRect, paintMasked, type Ctx, type Stop } from '../../core/look';
import { store } from '../../core/save';
import { H, W } from '../../core/style';
import { woodGrain } from '../_shared/kitchen';
import { paintHubPlate } from '../pelmeni/art';
import { paintFinished } from '../pryaniki/art';
import { isCookie } from '../pryaniki/shapes';
import type { Dish, Fold, GuestId, Ware } from './guests';

export const RES = 1.5;
export const NAPKIN = [0xd8434e, 0x3f6fb0, 0x3f8a5f, 0x9c4f8a];
export const mix = (a: number, b: number, t: number) => {
  const f = (s: number) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t);
  return (f(16) << 16) | (f(8) << 8) | f(0);
};

export function paint(scene: Phaser.Scene, name: string, w: number, h: number, draw: (c: Ctx) => void, o: { res?: number; again?: boolean; noise?: boolean } = {}): string {
  const key = `table.${name}`;
  if (scene.textures.exists(key)) { if (!o.again) return key; scene.textures.remove(key); }
  const res = o.res ?? RES;
  const cv = scene.textures.createCanvas(key, Math.ceil(w * res), Math.ceil(h * res));
  if (!cv) return key;
  const c = cv.getContext();
  c.save(); c.scale(res, res); c.lineCap = 'round'; c.lineJoin = 'round';
  draw(c);
  c.restore();
  if (o.noise !== false) {
    paintMasked(c, cv.width, cv.height, 'source-over', (m) => {
      brushNoise(m, { x: 0, y: 0, w: cv.width, h: cv.height }, 0.05, { color: 0x3a2050, seed: 11, density: 2 });
      brushNoise(m, { x: 0, y: 0, w: cv.width, h: cv.height }, 0.06, { color: 0xfff4de, seed: 12, density: 1.6 });
    });
  }
  cv.refresh();
  return key;
}

const shadow = (c: Ctx, on: boolean, blur = 9) => { c.shadowColor = on ? 'rgba(58,32,70,0.45)' : 'transparent'; c.shadowBlur = on ? blur : 0; c.shadowOffsetX = on ? 3 : 0; c.shadowOffsetY = on ? 6 : 0; };
const ell = (c: Ctx, x: number, y: number, rx: number, ry: number, f: string | CanvasGradient) => { c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); c.fillStyle = f; c.fill(); };
const box = (c: Ctx, x: number, y: number, w: number, h: number, r: number | number[], f: string | CanvasGradient) => { c.beginPath(); c.roundRect(x, y, w, h, r); c.fillStyle = f; c.fill(); };
const line = (c: Ctx, col: number | string, w: number, a = 1) => { c.strokeStyle = cssRgba(col, a); c.lineWidth = w; c.stroke(); };
const grad = (c: Ctx, x: number, y: number, w: number, h: number, a: number | string, b: number | string, ang = 90, mid?: number) => {
  const st: Stop[] = mid === undefined ? [[0, a], [1, b]] : [[0, a], [0.45, mid], [1, b]];
  return makeGradient(c, x, y, w, h, st, ang);
};
const css = cssRgba;

function plate(c: Ctx, cx: number, cy: number, r: number, trim: number, deep = false): void {
  const s = 0.86;
  shadow(c, true); ell(c, cx, cy + 3, r, r * s, '#aab2c8'); shadow(c, false);
  ell(c, cx, cy, r, r * s, grad(c, cx - r, cy - r, r * 2, r * 2, 0xffffff, 0xd3d9e8, 60));
  c.beginPath(); c.ellipse(cx, cy, r * 0.92, r * 0.92 * s, 0, 0, 7); line(c, trim, r * 0.035, 0.9);
  const n = Math.round(r / 6);
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; ell(c, cx + Math.cos(a) * r * 0.81, cy + Math.sin(a) * r * 0.81 * s, r * 0.034, r * 0.034, css(i % 2 ? 0xd8434e : 0x3a6cb8, 0.8)); }
  const ir = deep ? 0.7 : 0.66;
  ell(c, cx, cy + 1, r * ir, r * ir * s, css(0xa9b3ca));
  ell(c, cx, cy + (deep ? 5 : 2), r * (ir - 0.03), r * (ir - 0.05) * s, deep ? grad(c, cx, cy - r * 0.6, 1, r * 1.2, 0xb9c2d8, 0xffffff) : grad(c, cx, cy - r * 0.6, 1, r * 1.2, 0xe4e8f2, 0xfffdf8));
  c.beginPath(); c.ellipse(cx, cy, r * 0.87, r * 0.87 * s, 0, Math.PI * 1.08, Math.PI * 1.45); line(c, 0xffffff, r * 0.05, 0.95);
}
const silver = (c: Ctx, x: number, w: number) => grad(c, x, 0, w, 1, 0xfbfdff, 0x7f8aa3, 0, 0xcdd5e2);
function handle(c: Ctx, x: number, y0: number, y1: number, w: number): void {
  c.beginPath(); c.moveTo(x - 4, y0); c.quadraticCurveTo(x - 4, (y0 + y1) / 2, x - w / 2, y1 - 8); c.quadraticCurveTo(x, y1 + 6, x + w / 2, y1 - 8); c.quadraticCurveTo(x + 4, (y0 + y1) / 2, x + 4, y0); c.closePath();
  c.fillStyle = silver(c, x - w / 2, w); c.fill();
}
function spoon(c: Ctx, x: number, top: number, bot: number, rx: number, ry: number): void {
  shadow(c, true, 5); handle(c, x, top + ry * 1.8, bot, 14);
  ell(c, x, top + ry, rx, ry, silver(c, x - rx, rx * 2)); shadow(c, false);
  ell(c, x + 1, top + ry + 2, rx * 0.74, ry * 0.78, grad(c, x - rx, top, rx * 2, ry * 2, 0x8f9ab2, 0xf4f8ff, 60));
  ell(c, x, bot - 12, 3, 5, css(0xe3b64a));
}

/** Display size of each ware (game units, scale 1). */
export const SIZE: Record<Ware, [number, number]> = {
  plate: [250, 222], plateS: [168, 150], deep: [190, 170], side: [138, 124], fork: [48, 206], chops: [52, 212], knife: [44, 212], spoon: [52, 206],
  bigspoon: [74, 226], dessert: [160, 44], crystal: [92, 156], juice: [84, 132], plastic: [92, 124], cup: [136, 116], specs: [128, 62], straw: [54, 150], ice: [84, 78],
};

const WARES: Record<Ware, (c: Ctx) => void> = {
  plate: (c) => plate(c, 124, 106, 118, 0xe3b64a),
  plateS: (c) => plate(c, 83, 70, 76, 0x4f8f5f),
  deep: (c) => plate(c, 94, 80, 86, 0x3a6cb8, true),
  side: (c) => plate(c, 68, 58, 62, 0xd8434e),
  fork: (c) => {
    shadow(c, true, 5); handle(c, 24, 78, 198, 14);
    c.beginPath(); c.moveTo(8, 8); c.lineTo(8, 50); c.quadraticCurveTo(10, 76, 20, 84); c.lineTo(28, 84); c.quadraticCurveTo(38, 76, 40, 50); c.lineTo(40, 8);
    c.lineTo(35, 8); c.lineTo(33, 48); c.lineTo(30, 48); c.lineTo(29, 8); c.lineTo(24.5, 8); c.lineTo(24.5, 48); c.lineTo(23.5, 48); c.lineTo(23.5, 8); c.lineTo(19, 8); c.lineTo(18, 48); c.lineTo(15, 48); c.lineTo(13, 8); c.closePath();
    c.fillStyle = silver(c, 8, 32); c.fill(); shadow(c, false); ell(c, 24, 186, 3, 5, css(0xe3b64a));
  },
  chops: (c) => {
    shadow(c, true, 5);
    for (const [x0, x1] of [[14, 20], [38, 30]]) { c.beginPath(); c.moveTo(x0 - 4, 200); c.lineTo(x1 - 2, 8); c.lineTo(x1 + 2, 8); c.lineTo(x0 + 4, 200); c.closePath(); c.fillStyle = grad(c, 0, 8, 1, 192, 0xe8b878, 0x8a4a2c); c.fill(); }
    shadow(c, false); box(c, 9, 150, 11, 26, 3, css(0xd8434e)); box(c, 32, 150, 11, 26, 3, css(0xd8434e));
  },
  // the cutting edge (bright, curved) is on the LEFT: towards the plate when the knife lies on its right
  knife: (c) => {
    shadow(c, true, 5); handle(c, 24, 118, 204, 15);
    c.beginPath(); c.moveTo(32, 8); c.quadraticCurveTo(8, 34, 9, 106); c.quadraticCurveTo(12, 122, 20, 124); c.lineTo(32, 124); c.closePath(); c.fillStyle = grad(c, 8, 0, 25, 1, 0xffffff, 0x8793ad, 0, 0xd6deea); c.fill(); shadow(c, false);
    c.beginPath(); c.moveTo(29, 14); c.quadraticCurveTo(11, 38, 12, 104); line(c, 0x9fd8ff, 3.5, 0.95);
    c.beginPath(); c.moveTo(31, 12); c.lineTo(31, 122); line(c, 0x5f6a85, 3, 0.8); ell(c, 24, 192, 3, 5, css(0xe3b64a));
  },
  spoon: (c) => spoon(c, 26, 8, 200, 17, 27),
  bigspoon: (c) => spoon(c, 37, 8, 218, 28, 40),
  dessert: (c) => { c.save(); c.translate(160, 0); c.rotate(Math.PI / 2); spoon(c, 22, 8, 152, 13, 20); c.restore(); },
  crystal: (c) => {
    ell(c, 48, 144, 30, 8, css(0x3a2046, 0.3));
    c.beginPath(); c.moveTo(12, 14); c.bezierCurveTo(12, 62, 24, 88, 46, 90); c.bezierCurveTo(68, 88, 80, 62, 80, 14); c.closePath(); c.fillStyle = grad(c, 12, 14, 68, 76, css(0xf4fbff, 0.75), css(0x86b4dc, 0.65), 35); c.fill();
    c.save(); c.clip(); for (let i = -3; i < 7; i++) { c.beginPath(); c.moveTo(i * 16, 34); c.lineTo(i * 16 + 44, 92); line(c, 0xffffff, 2, 0.8); c.beginPath(); c.moveTo(92 - i * 16, 34); c.lineTo(48 - i * 16, 92); line(c, 0x6f9cc8, 1.6, 0.6); } c.restore();
    line(c, 0x7ea9d0, 0);
    box(c, 42, 88, 8, 48, 3, grad(c, 42, 0, 8, 1, 0xffffff, 0x86a9cc, 0)); ell(c, 46, 138, 28, 8, grad(c, 18, 130, 56, 16, 0xffffff, 0x9cbedd, 20));
    c.beginPath(); c.ellipse(46, 14, 34, 7, 0, 0, 7); c.fillStyle = css(0xffffff, 0.45); c.fill(); line(c, 0xe3b64a, 3); c.beginPath(); c.moveTo(20, 24); c.quadraticCurveTo(20, 52, 30, 70); line(c, 0xffffff, 5, 0.9);
  },
  juice: (c) => {
    ell(c, 44, 122, 30, 7, css(0x3a2046, 0.3));
    c.beginPath(); c.moveTo(10, 14); c.lineTo(18, 116); c.quadraticCurveTo(42, 128, 66, 116); c.lineTo(74, 14); c.closePath(); c.fillStyle = css(0xd8ecfa, 0.65); c.fill(); line(c, 0x8fb3d2, 2.5, 0.8);
    c.beginPath(); c.moveTo(14, 46); c.lineTo(20, 112); c.quadraticCurveTo(42, 122, 64, 112); c.lineTo(70, 46); c.closePath(); c.fillStyle = grad(c, 14, 46, 56, 70, 0xffb84a, 0xe87a22, 40); c.fill(); ell(c, 42, 46, 28, 6, css(0xffd07a));
    c.beginPath(); c.ellipse(42, 14, 32, 6, 0, 0, 7); line(c, 0xffffff, 3, 0.95); c.beginPath(); c.moveTo(20, 28); c.lineTo(26, 100); line(c, 0xffffff, 5, 0.7);
  },
  plastic: (c) => {
    shadow(c, true); c.beginPath(); c.moveTo(12, 14); c.lineTo(20, 104); c.quadraticCurveTo(46, 120, 72, 104); c.lineTo(80, 14); c.closePath(); c.fillStyle = grad(c, 12, 0, 68, 1, 0x7ed0f0, 0x2f7fc0, 0); c.fill(); shadow(c, false);
    ell(c, 46, 14, 34, 9, css(0xa8e4fa)); ell(c, 46, 16, 28, 6, css(0x2a6aa4));
    // a little duck
    ell(c, 46, 74, 19, 13, css(0xffd84e)); ell(c, 56, 57, 11, 10, css(0xffd84e)); c.beginPath(); c.moveTo(65, 55); c.lineTo(76, 59); c.lineTo(65, 63); c.closePath(); c.fillStyle = css(0xf28c28); c.fill(); ell(c, 58, 55, 2, 2.4, css(0x1d2333)); ell(c, 40, 72, 9, 6, css(0xf2b52e));
  },
  cup: (c) => {
    shadow(c, true); ell(c, 64, 72, 58, 36, grad(c, 6, 40, 116, 70, 0xffffff, 0xc7cfe0, 60)); shadow(c, false); c.beginPath(); c.ellipse(64, 72, 52, 31, 0, 0, 7); line(c, 0x3a6cb8, 3.5, 0.8);
    c.beginPath(); c.ellipse(108, 46, 13, 14, 0, 0, 7); line(c, 0xe4e9f4, 8);
    c.beginPath(); c.moveTo(24, 28); c.bezierCurveTo(26, 74, 44, 84, 64, 84); c.bezierCurveTo(84, 84, 102, 74, 104, 28); c.closePath(); c.fillStyle = grad(c, 24, 0, 80, 1, 0xffffff, 0xb9c4da, 0); c.fill();
    ell(c, 64, 28, 40, 14, css(0xf6f8fd)); ell(c, 64, 30, 34, 10, grad(c, 30, 20, 68, 20, 0x8a3f1c, 0xd98a3a, 0));
    for (let i = 0; i < 5; i++) { const x = 40 + i * 12, y = 56 + Math.sin((i / 4) * 3.1) * 10; ell(c, x, y, 5, 5, css(i % 2 ? 0x3a6cb8 : 0xd8434e, 0.85)); ell(c, x, y, 1.8, 1.8, css(0xf2c14e)); }
  },
  specs: (c) => {
    shadow(c, true, 5); for (const x of [34, 90]) { c.beginPath(); c.ellipse(x, 32, 23, 20, 0, 0, 7); c.fillStyle = css(0xcfe9ff, 0.5); c.fill(); line(c, 0x7a4a2e, 6); }
    c.beginPath(); c.moveTo(56, 28); c.quadraticCurveTo(62, 21, 68, 28); line(c, 0x7a4a2e, 6); shadow(c, false);
    for (const x of [26, 82]) { c.beginPath(); c.moveTo(x, 36); c.lineTo(x + 12, 22); line(c, 0xffffff, 4, 0.8); }
  },
  straw: (c) => {
    shadow(c, true, 4); c.beginPath(); c.moveTo(18, 140); c.lineTo(28, 40); c.lineTo(46, 14); line(c, 0xfffaf0, 11); shadow(c, false);
    c.save(); c.setLineDash([9, 12]); c.lineCap = 'butt'; c.beginPath(); c.moveTo(18, 140); c.lineTo(28, 40); c.lineTo(46, 14); line(c, 0xd8434e, 11); c.restore();
  },
  ice: (c) => {
    for (const [x, y, a] of [[8, 26, -0.2], [38, 10, 0.25], [34, 38, 0.05]]) {
      c.save(); c.translate(x + 18, y + 16); c.rotate(a); shadow(c, true, 5); box(c, -17, -16, 34, 32, 7, grad(c, -17, -16, 34, 32, 0xf6fdff, 0x7fbbe6, 50)); shadow(c, false); box(c, -11, -11, 9, 18, 4, css(0xffffff, 0.8)); c.restore();
    }
  },
};

// ───────── guests ─────────
interface Look { skin: number; hair: number; cloth: number; style: 'bald' | 'bun' | 'short' | 'long' | 'pig' | 'cap' | 'curly' | 'scarf' | 'spiky' | 'moroz'; beard?: number; mus?: number; specs?: boolean; lips?: boolean }
const LOOKS: Record<GuestId, Look> = {
  grandpa: { skin: 0xf2c4a0, hair: 0xe8e6e2, cloth: 0x5a7a58, style: 'bald', beard: 0xf0eeea, mus: 0xffffff },
  grandma: { skin: 0xf4cbab, hair: 0xd8d4d8, cloth: 0x9c4f8a, style: 'bun', specs: true, lips: true },
  mum: { skin: 0xf6cda8, hair: 0x8a4a2a, cloth: 0xd8434e, style: 'long', lips: true },
  dad: { skin: 0xeebc94, hair: 0x4a3022, cloth: 0x3f6fb0, style: 'short', mus: 0x4a3022 },
  sister: { skin: 0xfad4b4, hair: 0xe0a04a, cloth: 0xf6a6c0, style: 'pig' },
  uncle: { skin: 0xeab088, hair: 0x5e3b27, cloth: 0xf28c28, style: 'cap', beard: 0x6e4a30 },
  aunt: { skin: 0xf6cda8, hair: 0xc8452e, cloth: 0x3f8a5f, style: 'curly', lips: true },
  cousin: { skin: 0xf4c49c, hair: 0x3a2a22, cloth: 0xf2c14e, style: 'spiky' },
  neighbour: { skin: 0xf0c4a4, hair: 0xb8b0ac, cloth: 0x7a4a2e, style: 'scarf', lips: true },
  brother: { skin: 0xf0c098, hair: 0x2a2440, cloth: 0x4a4a78, style: 'spiky', specs: true },
  moroz: { skin: 0xf8c8ac, hair: 0xffffff, cloth: 0xc83440, style: 'moroz', beard: 0xffffff, mus: 0xffffff },
};
export type Mood = 'calm' | 'happy' | 'grump';

export function portrait(scene: Phaser.Scene, id: GuestId, mood: Mood): string {
  const L = LOOKS[id], kid = id === 'sister' || id === 'cousin';
  return paint(scene, `g.${id}.${mood}`, 130, 140, (c) => {
    const hair = grad(c, 20, 10, 90, 90, mix(L.hair, 0xffffff, 0.25), mix(L.hair, 0x2a1a40, 0.3));
    const cx = 65, cy = 64, r = kid ? 36 : 38;
    if (L.style === 'long') { shadow(c, true); box(c, 20, 26, 90, 88, 40, hair); shadow(c, false); }
    if (L.style === 'pig') for (const x of [18, 112]) { ell(c, x, 70, 15, 24, hair); ell(c, x, 48, 8, 6, css(0xd8434e)); }
    if (L.style === 'curly') for (let i = 0; i < 9; i++) { const a = Math.PI * (0.85 + (i / 8) * 1.3); ell(c, cx + Math.cos(a) * 40, cy + Math.sin(a) * 38, 18, 18, hair); }
    if (L.style === 'bun') ell(c, cx, 16, 17, 14, hair);
    shadow(c, true); box(c, 16, 100, 98, 60, [38, 38, 0, 0], grad(c, 16, 100, 98, 40, mix(L.cloth, 0xffffff, 0.2), mix(L.cloth, 0x2a1a40, 0.3), 60)); shadow(c, false);
    if (L.style === 'moroz') box(c, 50, 100, 30, 40, 4, '#fff');
    ell(c, cx - r, cy + 6, 8, 10, css(mix(L.skin, 0xc06050, 0.2))); ell(c, cx + r, cy + 6, 8, 10, css(mix(L.skin, 0xc06050, 0.2)));
    ell(c, cx, cy, r, r + 3, grad(c, cx - r, cy - r, r * 2, r * 2, mix(L.skin, 0xfff4e0, 0.35), mix(L.skin, 0xb05a5a, 0.28), 60));
    ell(c, cx - 23, cy + 14, 9, 6, css(0xf07a6a, 0.45)); ell(c, cx + 23, cy + 14, 9, 6, css(0xf07a6a, 0.45));
    if (L.beard !== undefined) {
      const m = L.style === 'moroz' ? 34 : 14;
      c.beginPath(); c.moveTo(cx - r, cy + 4); c.bezierCurveTo(cx - r - 2, cy + 40 + m, cx + r + 2, cy + 40 + m, cx + r, cy + 4); c.bezierCurveTo(cx + 20, cy + 24, cx - 20, cy + 24, cx - r, cy + 4); c.closePath(); c.fillStyle = grad(c, cx, cy, 1, 50, L.beard, mix(L.beard, 0x5a6aa0, 0.3)); c.fill();
    }
    const cap = (y: number) => { c.beginPath(); c.moveTo(cx - r - 3, cy + y); c.bezierCurveTo(cx - r - 4, cy - 56, cx + r + 4, cy - 56, cx + r + 3, cy + y); c.quadraticCurveTo(cx + 16, cy - 22, cx, cy - 22); c.quadraticCurveTo(cx - 16, cy - 22, cx - r - 3, cy + y); c.closePath(); };
    if (L.style === 'bald') { ell(c, cx - r, cy - 8, 8, 14, hair); ell(c, cx + r, cy - 8, 8, 14, hair); c.beginPath(); c.arc(cx - 6, cy - 22, 12, 3.6, 5); line(c, 0xffffff, 5, 0.6); }
    else if (L.style === 'cap') { cap(-6); c.fillStyle = hair; c.fill(); box(c, cx - 40, cy - 48, 80, 28, [26, 26, 6, 6], grad(c, 25, 16, 80, 30, 0x8a94a8, 0x4a5268)); box(c, cx - 46, cy - 26, 92, 10, 5, css(0x3a4258)); }
    else if (L.style === 'scarf') { c.beginPath(); c.ellipse(cx, cy, r + 9, r + 12, 0, Math.PI * 0.75, Math.PI * 2.25); line(c, 0xd8434e, 17); for (let i = 0; i < 7; i++) { const a = Math.PI * (0.85 + i * 0.217); ell(c, cx + Math.cos(a) * (r + 9), cy + Math.sin(a) * (r + 12), 4, 4, css(i % 2 ? 0xf2c14e : 0xfff4e0)); } c.beginPath(); c.moveTo(cx, cy + 46); c.lineTo(cx - 20, cy + 66); c.lineTo(cx + 20, cy + 66); c.closePath(); c.fillStyle = css(0xb8323d); c.fill(); }
    else if (L.style === 'moroz') { box(c, cx - 38, cy - 56, 76, 40, [34, 34, 4, 4], grad(c, 27, 8, 76, 40, 0xf06a72, 0xa82434)); box(c, cx - 45, cy - 30, 90, 18, 9, grad(c, 20, 30, 90, 18, 0xffffff, 0xd4dcf0)); }
    else if (L.style === 'spiky') { c.beginPath(); c.moveTo(cx - r - 3, cy - 2); for (let i = 0; i <= 8; i++) c.lineTo(cx - r - 3 + (i * (r * 2 + 6)) / 8, i % 2 ? cy - 60 + Math.abs(i - 4) * 4 : cy - 38 + Math.abs(i - 4) * 6); c.quadraticCurveTo(cx + 16, cy - 24, cx, cy - 20); c.quadraticCurveTo(cx - 20, cy - 24, cx - r - 3, cy - 2); c.closePath(); c.fillStyle = hair; c.fill(); }
    else { cap(-2); c.fillStyle = hair; c.fill(); c.beginPath(); c.arc(cx - 6, cy - 12, 30, 3.7, 4.8); line(c, 0xffffff, 4, 0.35); }
    // eyes, brows, mouth
    const ey = cy + 1;
    for (const s of [-1, 1]) {
      if (mood === 'happy') { c.beginPath(); c.arc(cx + s * 14, ey + 3, 6, Math.PI * 1.1, Math.PI * 1.9); line(c, 0x2a2030, 4); }
      else { ell(c, cx + s * 14, ey, 4.5, 5.5, css(0x2a2030)); ell(c, cx + s * 14 + 1.5, ey - 2, 1.6, 1.6, '#fff'); }
      const by = ey - 12, tilt = mood === 'grump' ? 5 : -2;
      c.beginPath(); c.moveTo(cx + s * 21, by - tilt * 0.6); c.lineTo(cx + s * 8, by + tilt * 0.6); line(c, mix(L.hair, 0x3a2a30, L.hair > 0xc0c0c0 ? 0.25 : 0.5), 4);
    }
    ell(c, cx, ey + 11, 5, 4, css(mix(L.skin, 0xd05a4a, 0.4)));
    const my = ey + 21;
    if (mood === 'happy') { c.beginPath(); c.arc(cx, my - 2, 11, 0, Math.PI); c.closePath(); c.fillStyle = css(0x8a2a34); c.fill(); ell(c, cx, my + 6, 6, 3, css(0xf07a83)); }
    else { c.beginPath(); if (mood === 'grump') c.arc(cx, my + 9, 9, Math.PI * 1.2, Math.PI * 1.8); else c.arc(cx, my - 5, 9, Math.PI * 0.2, Math.PI * 0.8); line(c, L.lips ? 0xc83a48 : 0x8a3a34, 4); }
    if (L.mus !== undefined) for (const s of [-1, 1]) { c.beginPath(); c.moveTo(cx, my - 6); c.quadraticCurveTo(cx + s * 12, my - 11, cx + s * 23, my + 2); c.quadraticCurveTo(cx + s * 10, my + 2, cx, my - 1); c.closePath(); c.fillStyle = css(L.mus); c.fill(); }
    if (L.specs) { for (const s of [-1, 1]) { c.beginPath(); c.ellipse(cx + s * 14, ey, 12, 11, 0, 0, 7); c.fillStyle = css(0xd8f0ff, 0.25); c.fill(); line(c, 0x6a3a5a, 3); } c.beginPath(); c.moveTo(cx - 2, ey); c.lineTo(cx + 2, ey); line(c, 0x6a3a5a, 3); }
  }, { noise: false });
}

// ───────── napkins ─────────
export function foldKey(scene: Phaser.Scene, f: Fold, col: number): string {
  const hi = mix(col, 0xffffff, 0.28), lo = mix(col, 0x2a1040, 0.35);
  return paint(scene, `fold.${f}.${col}`, 150, 130, (c) => {
    if (f === 'fan') {
      shadow(c, true);
      for (let i = 0; i < 11; i++) {
        const a0 = Math.PI * (1.04 + (i / 11) * 0.92), a1 = Math.PI * (1.04 + ((i + 1) / 11) * 0.92);
        c.beginPath(); c.moveTo(75, 110); c.lineTo(75 + Math.cos(a0) * 68, 110 + Math.sin(a0) * 98); c.lineTo(75 + Math.cos(a1) * 68, 110 + Math.sin(a1) * 98); c.closePath(); c.fillStyle = grad(c, 10, 10, 130, 100, i % 2 ? hi : col, i % 2 ? col : lo); c.fill();
      }
      shadow(c, false); c.beginPath(); c.ellipse(75, 110, 58, 84, 0, Math.PI * 1.06, Math.PI * 1.94); line(c, 0xf2c14e, 4, 0.9); box(c, 58, 100, 34, 16, 8, css(0xf2c14e));
    } else if (f === 'bishop') {
      shadow(c, true); c.beginPath(); c.moveTo(75, 6); c.quadraticCurveTo(122, 56, 116, 116); c.quadraticCurveTo(75, 130, 34, 116); c.quadraticCurveTo(28, 56, 75, 6); c.closePath(); c.fillStyle = grad(c, 28, 6, 94, 116, hi, lo, 30); c.fill(); shadow(c, false);
      c.beginPath(); c.moveTo(75, 26); c.quadraticCurveTo(106, 66, 116, 116); c.quadraticCurveTo(75, 130, 34, 116); c.quadraticCurveTo(44, 66, 75, 26); c.closePath(); c.fillStyle = grad(c, 34, 26, 82, 96, mix(col, 0xffffff, 0.12), lo); c.fill(); line(c, 0xf2c14e, 3, 0.9);
      c.beginPath(); c.moveTo(75, 58); c.lineTo(75, 92); c.moveTo(62, 70); c.lineTo(88, 70); line(c, 0xf2c14e, 5);
    } else {
      c.save(); c.translate(75, 65); c.rotate(-0.45); shadow(c, true); box(c, -66, -20, 132, 40, 18, grad(c, 0, -20, 1, 40, hi, lo, 90, col)); shadow(c, false);
      for (const y of [-9, 2]) { c.beginPath(); c.moveTo(-58, y); c.lineTo(58, y + 2); line(c, lo, 2, 0.5); }
      ell(c, -60, 0, 8, 18, css(lo)); c.beginPath(); c.arc(-60, 0, 5, 0, 5); line(c, hi, 2.5); box(c, -13, -24, 26, 48, 8, grad(c, 0, -24, 1, 48, 0xfff0b0, 0xb8842a)); ell(c, 0, -2, 8, 8, css(0x3f8a5f)); ell(c, 5, 2, 4, 4, css(0xd8434e)); c.restore();
    }
  });
}

// ───────── dishes ─────────
const src = (scene: Phaser.Scene, key: string) => scene.textures.get(key).getSourceImage() as HTMLCanvasElement;
export const DW = 124, DH = 96;
function fit(c: Ctx, im: HTMLCanvasElement, x: number, y: number, w: number, h: number): void {
  const s = Math.min(w / im.width, h / im.height);
  c.drawImage(im, x + (w - im.width * s) / 2, y + (h - im.height * s) / 2, im.width * s, im.height * s);
}

function dishBody(scene: Phaser.Scene, d: Dish, real: boolean): (c: Ctx) => void {
  if (d === 'olivier' || d === 'shuba') return (c) => fit(c, src(scene, `table.${d}`), 2, 2, DW - 4, DH - 4);
  if (d === 'mandarins') return (c) => fit(c, src(scene, 'table.mplate'), 2, 2, DW - 4, DH - 4);
  if (d === 'pelmeni') {
    const st = (store.chore('pelmeni').state ?? {}) as { kind?: string; lucky?: boolean };
    const k = paintHubPlate(scene, real && st.kind === 'vareniki' ? 'vareniki' : 'pelmeni', real && !!st.lucky);
    return (c) => fit(c, src(scene, k), 2, 2, DW - 4, DH - 4);
  }
  if (d === 'pryaniki') {
    const st = store.chore('pryaniki').state as { cookies?: unknown[] } | undefined;
    const ck = real && Array.isArray(st?.cookies) ? st.cookies.filter(isCookie).slice(0, 4) : [];
    const keys = ck.map((k, i) => paintFinished(scene, `table.ck.${i}`, k, 1, 40, true));
    return (c) => {
      plate(c, 62, 52, 46, 0xe3b64a);
      const spots = [[40, 50], [82, 48], [61, 34], [62, 62]];
      if (keys.length) keys.forEach((k, i) => fit(c, src(scene, k), spots[i][0] - 26, spots[i][1] - 26, 52, 52));
      else for (const [x, y] of spots) { ell(c, x, y + 3, 17, 13, css(0x7a4422)); ell(c, x, y, 17, 13, grad(c, x - 17, y - 13, 34, 26, 0xd89a52, 0xa8642e)); c.beginPath(); c.ellipse(x, y, 10, 7, 0, 0, 7); line(c, 0xfffaf0, 2.5, 0.9); }
    };
  }
  if (d === 'sandwiches') return (c) => {
    shadow(c, true); ell(c, 62, 54, 58, 36, grad(c, 4, 18, 116, 72, 0xffffff, 0xc3cbdd, 60)); shadow(c, false); c.beginPath(); c.ellipse(62, 54, 52, 31, 0, 0, 7); line(c, 0x3a6cb8, 3, 0.8);
    [[34, 42], [62, 34], [90, 42], [46, 64], [78, 64]].forEach(([x, y], i) => {
      box(c, x - 15, y - 7, 30, 20, 7, css(0xa8642e)); box(c, x - 15, y - 11, 30, 20, 7, css(0xf0d09a)); box(c, x - 12, y - 9, 24, 15, 5, css(0xfff4c8));
      if (i % 2) { c.save(); c.translate(x, y - 2); c.rotate(-0.3); ell(c, 0, 0, 13, 5, css(0x7a8298)); ell(c, -2, -1.5, 8, 1.8, css(0xe0e8f4)); c.restore(); ell(c, x + 8, y - 6, 5, 4, css(0xf2d84e)); }
      else { for (let k = 0; k < 11; k++) ell(c, x - 9 + (k * 7) % 19, y - 6 + (k * 5) % 10, 3, 3, css(k % 3 ? 0xe85a28 : 0xff9a4a)); c.beginPath(); c.moveTo(x + 3, y - 5); c.lineTo(x + 11, y - 13); line(c, 0x4f9f52, 3); }
    });
  };
  if (d === 'bread') return (c) => {
    for (const [x, y, k] of [[34, 34, 0], [58, 28, 1], [84, 34, 0], [48, 42, 1], [74, 42, 0]]) { box(c, x - 16, y - 18, 32, 40, [15, 15, 5, 5], css(k ? 0x6a3a22 : 0xb87434)); box(c, x - 12, y - 14, 24, 36, [12, 12, 4, 4], css(k ? 0x9a6440 : 0xf4d8a0)); }
    shadow(c, true); c.beginPath(); c.moveTo(6, 44); c.quadraticCurveTo(62, 58, 118, 44); c.lineTo(104, 82); c.quadraticCurveTo(62, 94, 20, 82); c.closePath(); c.fillStyle = grad(c, 6, 44, 112, 46, 0xd8a058, 0x7a4a24, 60); c.fill(); shadow(c, false);
    c.save(); c.clip(); for (let y = 50; y < 94; y += 9) for (let x = (y / 9) % 2 > 1 ? 0 : 8; x < 124; x += 16) box(c, x, y, 11, 6, 3, css(0xf6cc88, 0.55)); c.restore();
  };
  if (d === 'gravy') return (c) => {
    shadow(c, true); ell(c, 62, 76, 42, 13, grad(c, 20, 60, 84, 28, 0xffffff, 0xb9c4da)); shadow(c, false);
    c.beginPath(); c.arc(100, 48, 13, -1.4, 1.6); line(c, 0xdce2ef, 7);
    c.beginPath(); c.moveTo(8, 26); c.quadraticCurveTo(20, 68, 46, 74); c.lineTo(78, 74); c.quadraticCurveTo(102, 62, 100, 34); c.quadraticCurveTo(60, 42, 8, 26); c.closePath(); c.fillStyle = grad(c, 8, 26, 92, 50, 0xffffff, 0xaab6d0, 50); c.fill();
    c.beginPath(); c.moveTo(10, 27); c.quadraticCurveTo(56, 16, 100, 34); c.quadraticCurveTo(60, 46, 10, 27); c.closePath(); c.fillStyle = css(0xb5713a); c.fill(); line(c, 0xffffff, 3); ell(c, 60, 56, 7, 7, css(0xd8434e)); ell(c, 60, 56, 2.5, 2.5, css(0xf2c14e));
  };
  return (c) => {
    [[44, 0xd8434e], [80, 0x3f6fb0]].forEach(([x, col]) => {
      shadow(c, true); box(c, x - 14, 34, 28, 44, 10, grad(c, x - 14, 0, 28, 1, 0xffffff, 0xaebad2, 0)); shadow(c, false);
      box(c, x - 12, 20, 24, 18, [12, 12, 3, 3], grad(c, x - 12, 0, 24, 1, 0xf4f8ff, 0x7f8aa3, 0)); for (const q of [-5, 0, 5]) ell(c, x + q, 25, 1.6, 1.6, css(0x3a4258)); box(c, x - 14, 54, 28, 9, 0, css(col, 0.85));
    });
  };
}
/** Real (cooked today) dish, or a shop-bought one in a foil tray. */
export function dishKey(scene: Phaser.Scene, d: Dish, real: boolean): string {
  const body = dishBody(scene, d, real);
  if (real) return paint(scene, `d.${d}`, DW, DH, body, { again: true });
  return paint(scene, `d.${d}.shop`, DW, DH, (c) => {
    shadow(c, true); box(c, 6, 16, 112, 72, 12, grad(c, 6, 16, 112, 72, 0xf2f5fa, 0x8a94aa, 50)); shadow(c, false);
    box(c, 13, 22, 98, 58, 8, css(0x707b94)); c.save(); c.beginPath(); c.roundRect(13, 22, 98, 58, 8); c.clip(); c.translate(17, 16); c.scale(0.73, 0.73); body(c); c.restore();
    box(c, 13, 22, 98, 58, 8, css(0xe8f4ff, 0.22)); c.beginPath(); c.moveTo(24, 70); c.lineTo(58, 26); line(c, 0xffffff, 7, 0.45);
    for (let i = 0; i < 12; i++) { c.beginPath(); c.moveTo(12 + i * 9, 82); c.lineTo(10 + i * 9, 87); line(c, 0x6a748c, 1.5, 0.7); }
    box(c, 76, 66, 40, 20, 5, css(0xf2c14e)); for (let i = 0; i < 7; i++) box(c, 82 + i * 4, 70, i % 2 ? 1 : 2.2, 12, 0, css(0x2a2030));
  }, { again: true });
}

// ───────── furniture, room ─────────
export const CHAIR: [number, number] = [108, 128];
function chairs(scene: Phaser.Scene): void {
  const wood = (c: Ctx, x: number, y: number, w: number, h: number, r: number, a = 0xb87848, b = 0x5e3420) => box(c, x, y, w, h, r, grad(c, x, y, w, h, a, b, 50));
  paint(scene, 'chair', ...CHAIR, (c) => {
    shadow(c, true); wood(c, 16, 6, 76, 58, 16); shadow(c, false); box(c, 27, 18, 54, 34, 8, css(0x4a2818)); for (const x of [32, 49, 66]) wood(c, x, 16, 10, 40, 4);
    shadow(c, true); wood(c, 12, 56, 84, 52, 12); shadow(c, false); box(c, 19, 58, 70, 42, 14, grad(c, 19, 58, 70, 42, 0xf0707a, 0xa82c3c)); wood(c, 16, 104, 12, 20, 4); wood(c, 80, 104, 12, 20, 4);
  });
  paint(scene, 'stool', ...CHAIR, (c) => {
    for (const x of [26, 72]) wood(c, x, 74, 12, 46, 4); shadow(c, true); ell(c, 54, 66, 42, 30, css(0x5e3420)); shadow(c, false); ell(c, 54, 60, 42, 29, grad(c, 12, 30, 84, 60, 0xd8985c, 0x8a5230, 50));
    for (let i = 3; i > 0; i--) ell(c, 54, 59, i * 11, i * 7, css([0x4f8f5f, 0xf2c14e, 0xd8434e][i - 1]));
  });
  paint(scene, 'arm', ...CHAIR, (c) => {
    shadow(c, true); box(c, 8, 4, 92, 82, 28, grad(c, 8, 4, 92, 82, 0x6aa884, 0x1f4a3c, 50)); shadow(c, false); for (const [x, y] of [[36, 30], [54, 24], [72, 30], [44, 48], [64, 48]]) ell(c, x, y, 3.5, 3.5, css(0xf2c14e));
    box(c, 18, 62, 72, 46, 12, grad(c, 18, 62, 72, 46, 0x8ac4a0, 0x2f6b4f)); box(c, 2, 52, 24, 62, 12, grad(c, 2, 52, 24, 62, 0x7ab894, 0x1f4a3c)); box(c, 82, 52, 24, 62, 12, grad(c, 82, 52, 24, 62, 0x6aa884, 0x1a4034)); wood(c, 12, 112, 12, 12, 3); wood(c, 84, 112, 12, 12, 3);
  });
  paint(scene, 'high', ...CHAIR, (c) => {
    for (const [x, x2] of [[30, 14], [78, 94]]) { c.beginPath(); c.moveTo(x, 70); c.lineTo(x2, 120); line(c, 0xb87848, 9); } c.beginPath(); c.moveTo(20, 104); c.lineTo(88, 104); line(c, 0x8a5230, 6);
    shadow(c, true); box(c, 24, 4, 60, 68, 18, grad(c, 24, 4, 60, 68, 0xffd0dc, 0xe07a9a)); shadow(c, false); for (const [x, y] of [[42, 24], [66, 24], [54, 40]]) ell(c, x, y, 5, 5, css(0xffffff, 0.85));
    shadow(c, true); box(c, 12, 60, 84, 24, 11, grad(c, 12, 60, 84, 24, 0xfffaf0, 0xd8c8a8)); shadow(c, false); ell(c, 34, 70, 6, 5, css(0xf2c14e));
  });
}

export interface RoomGeo { tx0: number; tx1: number; top: number; bot: number; tray: number }
const EDGE = 46, PAD = 20;
export const TABLE = { edge: EDGE, pad: PAD };

function tray(c: Ctx, y: number): void {
  const h = H - 16 - y;
  c.fillStyle = '#5e3b27'; shadow(c, true, 16); c.beginPath(); c.roundRect(16, y, W - 32, h, 30); c.fill(); shadow(c, false);
  c.save(); c.beginPath(); c.roundRect(28, y + 12, W - 56, h - 24, 22); c.clip();
  paintGradientRect(c, 28, y, W - 56, h, [[0, 0x9a6038], [1, 0xc08850]]); woodGrain(c, 28, y, W - 56, h, 21, 0x4a2a18, 0xf0b880, 18);
  paintGradientRect(c, 28, y + 12, W - 56, 34, [[0, 0x2a1030, 0.4], [1, 0x2a1030, 0]]); c.restore();
}
function linen(c: Ctx, x: number, y: number, w: number, h: number): void {
  paintGradientRect(c, x, y, w, h, [[0, 0xfffaf0], [0.5, 0xfffdf8], [1, 0xf2e8e4]]);
  c.strokeStyle = css(0xd9d0d0, 0.55); c.lineWidth = 1.6;
  for (let yy = y + 30; yy < y + h; yy += 56) for (let xx = x + 30 + ((yy - y - 30) / 56 % 2) * 28; xx < x + w; xx += 56) { c.beginPath(); c.moveTo(xx, yy - 9); c.lineTo(xx + 9, yy); c.lineTo(xx, yy + 9); c.lineTo(xx - 9, yy); c.closePath(); c.stroke(); }
  for (const f of [0.24, 0.52, 0.8]) paintGradientRect(c, x + w * f - 60, y, 120, h, [[0, 0x6a4a7a, 0], [0.46, 0x6a4a7a, 0.1], [0.55, 0xffffff, 0.4], [1, 0xffffff, 0]], 0);
}
const stitches = (c: Ctx, x: number, y0: number, y1: number) => { c.fillStyle = css(0xd8434e, 0.75); for (let y = y0; y < y1; y += 14) { c.beginPath(); c.moveTo(x, y); c.lineTo(x + 5, y + 5); c.lineTo(x, y + 10); c.lineTo(x - 5, y + 5); c.fill(); } };

export function bakeAll(scene: Phaser.Scene, g: RoomGeo): void {
  (Object.keys(WARES) as Ware[]).forEach((k) => paint(scene, `w.${k}`, ...SIZE[k], WARES[k]));
  chairs(scene);
  // floor + rug + tray
  paint(scene, `room.${H}`, W, H, (c) => {
    for (let y = 0, r = 0; y < H; y += 46, r++) for (let x = -((r * 97) % 180); x < W; x += 180) paintGradientRect(c, x, y, 178, 44, [[0, mix(0xa06a42, 0x7a4a2e, ((r * 5 + x) & 7) / 7)], [1, 0x6e4028]]);
    woodGrain(c, 0, 0, W, H, 7, 0x2a160c, 0xd89a60, Math.round(H / 12));
    shadow(c, true, 14); box(c, 6, g.top - 96, W - 12, g.bot - g.top + 196, 34, css(0x8a2a3a)); shadow(c, false);
    c.beginPath(); c.roundRect(20, g.top - 82, W - 40, g.bot - g.top + 168, 24); line(c, 0xe3b64a, 5, 0.8);
    for (let y = g.top - 50; y < g.bot + 70; y += 44) for (const x of [36, W - 36]) { ell(c, x, y, 9, 9, css(0x3a4a7a)); ell(c, x, y, 4, 4, css(0xf2c14e)); }
    glowSpot(c, W / 2, (g.top + g.bot) / 2, 620, 0xffa850, 0.24);
    paintGradientRect(c, 0, 0, W, H, [[0, 0x2a1040, 0.55], [0.22, 0x2a1040, 0.05], [0.8, 0x2a1040, 0], [1, 0x2a1040, 0.35]]);
    tray(c, g.tray);
  }, { res: 1 });
  // close-up: the same cloth near the eye
  paint(scene, `close.${H}`, W, H, (c) => {
    linen(c, 0, 0, W, H); stitches(c, 16, 0, H); stitches(c, W - 16, 0, H);
    glowSpot(c, W / 2, H * 0.42, 480, 0xffd090, 0.2); paintGradientRect(c, 0, 0, W, H, [[0, 0x3a2050, 0.5], [0.2, 0x3a2050, 0.08], [0.7, 0x3a2050, 0], [1, 0x3a2050, 0.3]]); tray(c, g.tray);
  }, { res: 1 });
  const w = g.tx1 - g.tx0, h = g.bot - g.top;
  paint(scene, `cloth.${H}`, w + PAD * 2, h + PAD, (c) => {
    shadow(c, true, 16); box(c, PAD, PAD, w, h + 40, 16, '#fff'); shadow(c, false);
    for (let y = PAD + 8; y < h + PAD; y += 20) { ell(c, PAD, y, 8, 9, '#fbf6f0'); ell(c, PAD + w, y, 8, 9, '#f2e8e4'); } for (let x = PAD + 10; x < w + PAD; x += 20) ell(c, x, PAD, 9, 8, '#fffaf0');
    c.save(); c.beginPath(); c.roundRect(PAD, PAD, w, h + 40, 14); c.clip(); linen(c, PAD, PAD, w, h); stitches(c, PAD + 11, PAD + 16, h + PAD); stitches(c, PAD + w - 11, PAD + 16, h + PAD); c.restore();
  }, { res: 1 });
  paint(scene, 'clothEnd', w + PAD * 2, EDGE + PAD, (c) => {
    shadow(c, true, 12); box(c, PAD, -20, w, EDGE + 14, 16, '#e6dada'); shadow(c, false);
    for (let x = PAD + 10; x < w + PAD; x += 20) ell(c, x, EDGE - 8, 10, 9, '#e6dada');
    for (const y of [8, 26]) { ell(c, PAD, y, 8, 9, '#eee2e0'); ell(c, PAD + w, y, 8, 9, '#dccfd4'); }
    paintGradientRect(c, PAD, 0, w, EDGE - 8, [[0, 0xf4eae6], [0.3, 0xe8dcdc], [1, 0xc9bccb]]);
    for (let x = PAD + 14; x < w + PAD - 8; x += 18) { c.save(); c.translate(x, EDGE - 20); c.rotate(Math.PI / 4); box(c, -4, -4, 8, 8, 1, css(0xd8434e, 0.8)); c.restore(); }
  }, { res: 1 });
  // the cat, who is only here for the fish
  for (const mood of ['nap', 'eye']) paint(scene, `cat.${mood}`, 110, 110, (c) => {
    c.beginPath(); c.moveTo(84, 92); c.quadraticCurveTo(112, 80, 98, 54); line(c, 0x7a7488, 11);
    shadow(c, true); ell(c, 54, 80, 36, 27, grad(c, 18, 52, 72, 54, 0xa8a2b8, 0x5a5470, 50));
    for (const s of [-1, 1]) { c.beginPath(); c.moveTo(54 + s * 28, 38); c.lineTo(54 + s * 26, 6); c.lineTo(54 + s * 6, 22); c.closePath(); c.fillStyle = css(0x8a849c); c.fill(); }
    ell(c, 54, 44, 31, 27, grad(c, 23, 17, 62, 54, 0xb4aec4, 0x6a6480, 50)); shadow(c, false); ell(c, 54, 55, 14, 10, css(0xf4f0f4)); ell(c, 54, 90, 16, 14, css(0xf4f0f4, 0.85));
    for (const s of [-1, 1]) {
      if (mood === 'nap') { c.beginPath(); c.arc(54 + s * 13, 39, 6, 0.2, 2.9); line(c, 0x2a2030, 3.5); } else { ell(c, 54 + s * 13, 40, 8, 9, css(0xd8f04e)); ell(c, 54 + s * 13, 40, 4, 8, css(0x1d2333)); ell(c, 54 + s * 13 + 2, 37, 2, 2, '#fff'); }
      for (const q of [-3, 3]) { c.beginPath(); c.moveTo(54 + s * 14, 54 + q * 0.6); c.lineTo(54 + s * 36, 52 + q * 1.6); line(c, 0xffffff, 1.6, 0.8); }
    }
    ell(c, 54, 50, 4, 3, css(0xf07a83)); c.beginPath(); c.moveTo(47, 57); c.quadraticCurveTo(51, 61, 54, 56); c.quadraticCurveTo(57, 61, 61, 57); line(c, 0x3a3048, 2.5);
    c.beginPath(); c.arc(54, 60, 24, 0.5, 2.64); line(c, 0xd8434e, 6); ell(c, 54, 86, 5, 5, css(0xf2c14e));
  });
}
