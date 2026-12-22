import type Phaser from 'phaser';
import { GROUND_FINISH, PROP_FINISH, finishOnce } from '../../scenes/map/canvas';
import { FOCAL } from '../../core/style';

/**
 * SNOWBALL art — flat rounded Graphics, each baked ONCE into a texture (key prefix `snowball.`).
 * Sprites are drawn in local coords (0..w × 0..h) at their on-screen size for their lane depth and baked at
 * RES× for crispness → display with setScale(1 / RES).
 */
export const RES = 2;
type G = Phaser.GameObjects.Graphics;

export const SNOW = FOCAL.snow;
export const SNOW_SH = 0xcfdced;
export const SNOW_SH2 = 0xb7c8de;
const WOOD = 0x9b6442;
const WOOD_D = 0x6f4329;
const PICKET = 0xa8744e;
const BOARD = 0x8d7462;
const BOARD2 = 0x977d69;
const BOARD_D = 0x5f4b40;
const INK = FOCAL.ink;
const SKIN = 0xf7d5bd;
const CHEEK = 0xf29a9a;
const MOUTH = 0xa8463a;
const CROW_GREY = 0x9da3ad;
const CROW_BLACK = 0x30333c;
const ENAMEL = 0x3f7fc4;

/** Full-width layers (fort, fence) are shown 1:1 on the 720-px-wide backing store: 1× looks the same as 2×. */
export const BG_RES = 1;

export function bakeSprite(scene: Phaser.Scene, key: string, w: number, h: number, draw: (g: G) => void, res: number = RES): string {
  if (scene.textures.exists(key)) return key;
  const g = scene.make.graphics({}, false);
  g.save();
  g.scaleCanvas(res, res);
  draw(g);
  g.restore();
  g.generateTexture(key, Math.ceil(w * res), Math.ceil(h * res));
  g.destroy();
  return key;
}

export function poly(g: G, pts: number[], color: number, alpha = 1): void {
  g.fillStyle(color, alpha);
  g.beginPath();
  g.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
  g.closePath();
  g.fillPath();
}

export function rrect(g: G, x: number, y: number, w: number, h: number, r: number, color: number, alpha = 1): void {
  g.fillStyle(color, alpha);
  g.fillRoundedRect(x, y, w, h, Math.min(r, w / 2, h / 2));
}

export function circle(g: G, x: number, y: number, r: number, color: number, alpha = 1): void {
  g.fillStyle(color, alpha);
  g.fillCircle(x, y, r);
}

/** Bumpy snow cap from x0..x1 along y. */
function snowCap(g: G, x0: number, x1: number, y: number, r: number, step = r * 1.3): void {
  g.fillStyle(SNOW, 1);
  g.fillRoundedRect(x0, y - r * 0.6, x1 - x0, r * 1.2, r * 0.6);
  for (let x = x0 + r * 0.6, i = 0; x <= x1 - r * 0.4; x += step, i++) g.fillCircle(x, y - r * 0.35 - (i % 2) * r * 0.25, r * (0.8 + (i % 3) * 0.12));
}

// ─────────────────────────────── sizes (game units at their lane depth) ───────────────────────────────
export const SIZE = {
  ball: 64,
  fort: { w: 720, h: 280, top: 44 },     // `top` = y of the wall's walking surface inside the texture
  fence: { w: 720, h: 150, base: 138, boardH: 112 },
  shed: { w: 280, h: 230, base: 218, eave: 78 },
  lamp: { w: 64, h: 268, base: 262, glassY: 34 },
  picket: { w: 380, h: 124, base: 114, postTop: 14 },
  posts: [16, 132, 248, 364],
  kid: { w: 100, h: 104 },
  mitt: { w: 110, h: 26 },
  crow: { w: 84, h: 74 },
  can: { w: 52, h: 64 },
  icicle: { w: 22, h: 58 },
  snowman: { w: 190, h: 260 },
  smHat: { w: 76, h: 60 },
  drift: { w: 240, h: 96, base: 88 },
  fir: { w: 150, h: 250 },
} as const;

// ─────────────────────────────── small props ───────────────────────────────

function ball(g: G): void {
  circle(g, 33, 34, 27.5, SNOW_SH2);
  circle(g, 31, 31.5, 26.5, SNOW);
  // packed-snow lumps
  circle(g, 44, 44, 9, SNOW_SH, 0.9);
  circle(g, 42, 42, 8.5, SNOW);
  circle(g, 22, 44, 5, SNOW_SH, 0.7);
  circle(g, 21, 43, 4.5, SNOW);
  g.fillStyle(0xffffff, 0.95);
  g.fillEllipse(23, 21, 16, 10);
  circle(g, 38, 18, 2.6, 0xffffff, 0.9);
}

function splat(g: G): void {
  const cx = 60, cy = 48;
  const lobes = [[0, 30, 12], [0.9, 28, 10], [1.7, 32, 13], [2.5, 27, 9], [3.3, 31, 12], [4.1, 26, 10], [4.9, 30, 11], [5.6, 28, 9]];
  const drops = [[0.4, 46, 5], [2.1, 44, 4], [3.7, 47, 5.5], [5.2, 43, 4]];
  for (const [col, dy] of [[SNOW_SH, 3], [SNOW, 0]] as const) {
    g.fillStyle(col, 1);
    g.fillEllipse(cx, cy + dy, 62, 50);
    for (const [a, r, rr] of lobes) g.fillCircle(cx + Math.cos(a) * r, cy + dy + Math.sin(a) * r * 0.85, rr);
    for (const [a, r, rr] of drops) g.fillCircle(cx + Math.cos(a) * r, cy + dy + Math.sin(a) * r * 0.85, rr);
  }
  g.fillStyle(0xffffff, 0.9);
  g.fillEllipse(cx - 10, cy - 10, 26, 12);
}

function ring(g: G): void {
  g.lineStyle(5, 0xffffff, 1);
  g.strokeCircle(32, 32, 24);
  g.fillStyle(0xffffff, 1);
  g.fillCircle(32, 32, 4);
}

// ─────────────────────────────── the fort (foreground) ───────────────────────────────

function brick(g: G, x: number, y: number, w: number, h: number): void {
  rrect(g, x, y + 5, w, h - 3, 16, SNOW_SH2);
  rrect(g, x, y, w, h - 5, 16, SNOW);
  rrect(g, x + 10, y + 5, w * 0.5, 7, 3.5, 0xffffff, 0.95);
  rrect(g, x + w * 0.35, y + h - 16, w * 0.55, 6, 3, SNOW_SH, 0.8);
}

/** Merlon (top-row brick) x-ranges; the gap in the middle holds the snowball pile. */
export const MERLONS: [number, number][] = [[-20, 96], [196, 286], [434, 524], [620, 740]];

function fort(g: G): void {
  const { w, h, top } = SIZE.fort;
  // mortar block behind the bricks
  rrect(g, -20, top - 4, w + 40, 130, 20, SNOW_SH2);
  // two full rows, staggered
  const bw = 104, bh = 56;
  for (let row = 0; row < 2; row++) {
    const y = top + row * (bh - 2);
    for (let x = -60 + (row % 2) * (bw / 2); x < w + 20; x += bw + 4) brick(g, x, y, bw, bh);
  }
  // merlons on top
  for (const [x0, x1] of MERLONS) brick(g, x0, top - bh + 6, x1 - x0, bh);
  // soft snowbank burying the foot of the wall
  const by = top + 2 * bh - 6;
  g.fillStyle(SNOW_SH, 1);
  for (let x = -20, i = 0; x < w + 40; x += 46, i++) g.fillCircle(x, by + 8 + (i % 3) * 4, 30 + (i % 2) * 6);
  g.fillRect(0, by + 10, w, h - by);
  g.fillStyle(SNOW, 1);
  for (let x = -10, i = 0; x < w + 40; x += 52, i++) g.fillCircle(x, by + 22 + (i % 2) * 6, 30 + (i % 3) * 5);
  g.fillRect(0, by + 26, w, h - by);
  g.fillStyle(0xffffff, 0.9);
  for (let x = 40; x < w; x += 150) g.fillEllipse(x, by + 16, 60, 10);
}

// ─────────────────────────────── far: neighbour fence, firs, shed, lamp ───────────────────────────────

function nFence(g: G): void {
  const { w, base, boardH } = SIZE.fence;
  rrect(g, -6, base - boardH + 8, w + 12, boardH - 8, 4, BOARD_D);
  let i = 0;
  for (let x = -4; x < w + 4; x += 28, i++) {
    const hgt = boardH + ((i * 37) % 7) - 3;
    rrect(g, x, base - hgt, 25, hgt, 5, i % 2 ? BOARD : BOARD2);
    g.fillStyle(0xffffff, 0.08);
    g.fillRect(x + 4, base - hgt + 6, 4, hgt - 10);
    circle(g, x + 12.5, base - hgt + 1, 9, SNOW);
    circle(g, x + 6, base - hgt + 3, 6, SNOW);
  }
  // rails seen through
  rrect(g, -6, base - boardH * 0.72, w + 12, 6, 3, BOARD_D, 0.55);
  rrect(g, -6, base - boardH * 0.3, w + 12, 6, 3, BOARD_D, 0.55);
  // drift at the foot
  g.fillStyle(SNOW, 1);
  for (let x = 0, j = 0; x < w + 20; x += 34, j++) g.fillCircle(x, base - 2 + (j % 2) * 3, 12 + (j % 3) * 3);
  g.fillRect(0, base - 2, w, SIZE.fence.h - base + 2);
}

export function fir(g: G, cx: number, by: number, s: number): void {
  rrect(g, cx - 7 * s, by - 26 * s, 14 * s, 28 * s, 4, WOOD_D);
  const tiers: [number, number, number][] = [[0, 130, 92], [-56, 106, 82], [-108, 80, 70], [-152, 50, 56]];
  for (const [dy, w, h] of tiers) {
    const y = by - 18 * s + dy * s;
    poly(g, [cx - (w / 2) * s, y, cx, y - h * s, cx + (w / 2) * s, y], 0x2a5e48);
    poly(g, [cx - (w / 2) * s + 6, y - 3, cx - 3, y - h * s + 10, cx - 3, y - 3], 0x3f7a5a);
    g.fillStyle(SNOW, 1);
    g.fillEllipse(cx - (w / 10) * s, y - 5 * s, w * 0.66 * s, 12 * s);
    g.fillCircle(cx + (w / 4) * s, y - 4 * s, 6 * s);
  }
  circle(g, cx, by - 222 * s, 8 * s, SNOW);
}

function shed(g: G): void {
  const { w, base, eave } = SIZE.shed;
  const x0 = 14, x1 = w - 4;
  // plank wall
  rrect(g, x0, eave - 4, x1 - x0, base - eave + 4, 6, 0x6f4a30);
  for (let x = x0 + 2, i = 0; x < x1 - 4; x += 21, i++) rrect(g, x, eave, 18, base - eave - 2, 4, i % 2 ? 0x8a5a3c : 0x93623f);
  // door with a Z-brace
  const dx = 156, dw = 66, dy = 118;
  rrect(g, dx - 4, dy - 4, dw + 8, base - dy + 4, 6, WOOD_D);
  rrect(g, dx, dy, dw, base - dy, 5, 0x7d5135);
  g.lineStyle(7, 0xa8744e, 1);
  g.lineBetween(dx + 4, dy + 14, dx + dw - 4, dy + 14);
  g.lineBetween(dx + 4, base - 16, dx + dw - 4, base - 16);
  g.lineBetween(dx + 8, base - 18, dx + dw - 8, dy + 18);
  circle(g, dx + dw - 12, dy + 52, 4, 0x3c4458);
  // little window (dark glass, wooden frame)
  rrect(g, 40, 104, 56, 46, 6, WOOD_D);
  rrect(g, 45, 109, 46, 36, 4, 0x2e3e5e);
  g.fillStyle(WOOD_D, 1);
  g.fillRect(66, 109, 4, 36);
  g.fillRect(45, 125, 46, 4);
  g.fillStyle(0xffffff, 0.18);
  g.fillRect(49, 112, 12, 4);
  snowCap(g, 38, 98, 151, 5, 7);
  // lean-to roof: dark edge + thick snow on top
  poly(g, [0, eave, w, eave, w - 6, eave - 36, 8, eave - 36], 0x5e3b27);
  rrect(g, -2, eave - 10, w + 4, 14, 5, 0x4e3222);
  g.fillStyle(SNOW, 1);
  g.fillRoundedRect(2, eave - 52, w - 4, 40, 18);
  for (let x = 16, i = 0; x < w - 10; x += 30, i++) g.fillCircle(x, eave - 50 - (i % 2) * 5, 16 + (i % 3) * 3);
  g.fillStyle(SNOW_SH, 1);
  g.fillRoundedRect(4, eave - 18, w - 8, 9, 4);
  // snow drips hanging over the edge
  for (const x of [26, 70, 118, 150, 198, 246]) { circle(g, x, eave - 10, 8, SNOW); circle(g, x + 4, eave - 3, 5, SNOW); }
  g.fillStyle(0xffffff, 0.9);
  g.fillEllipse(80, eave - 58, 60, 9);
  g.fillEllipse(200, eave - 56, 40, 8);
  // drift
  g.fillStyle(SNOW, 1);
  for (let x = 6, j = 0; x < w; x += 30, j++) g.fillCircle(x, base - 2 + (j % 2) * 3, 11 + (j % 3) * 3);
  g.fillRect(0, base - 2, w, SIZE.shed.h - base + 2);
}

/** Shed eave icicle anchors (local x in the shed texture). */
export const ICICLE_X = [34, 66, 98, 132, 236];

function lamp(g: G): void {
  const { w, base, glassY } = SIZE.lamp;
  const cx = w / 2;
  const POST = 0x3c4458;
  rrect(g, cx - 5, glassY + 18, 10, base - glassY - 18, 4, POST);
  rrect(g, cx - 12, base - 18, 24, 18, 6, POST);
  rrect(g, cx - 9, glassY + 60, 18, 8, 4, POST);
  // lantern frame (glass is a separate untinted sprite)
  rrect(g, cx - 18, glassY + 14, 36, 8, 4, POST);
  poly(g, [cx - 22, glassY - 12, cx, glassY - 30, cx + 22, glassY - 12], POST);
  rrect(g, cx - 22, glassY - 14, 44, 6, 3, POST);
  g.fillStyle(SNOW, 1);
  g.fillEllipse(cx, glassY - 26, 30, 10);
  g.fillCircle(cx - 8, glassY - 22, 5);
  g.fillStyle(SNOW, 1);
  g.fillEllipse(cx, base - 2, 44, 12);
}

function lampGlass(g: G): void {
  rrect(g, 0, 0, 30, 24, 6, 0xffe2a0);
  rrect(g, 4, 3, 8, 16, 3, 0xfff6dc);
}

function picket(g: G): void {
  const { w, base, postTop } = SIZE.picket;
  rrect(g, 0, base - 64, w, 10, 5, WOOD_D);
  rrect(g, 0, base - 30, w, 10, 5, WOOD_D);
  for (let x = 6, i = 0; x < w - 10; x += 23, i++) {
    if (SIZE.posts.some((p) => Math.abs(p - x - 7) < 16)) continue;
    const hgt = 74 + ((i * 7) % 5);
    poly(g, [x, base, x, base - hgt + 7, x + 7.5, base - hgt, x + 15, base - hgt + 7, x + 15, base], PICKET);
    g.fillStyle(0xc08a60, 1);
    g.fillRect(x + 2.5, base - hgt + 9, 3, hgt - 12);
    circle(g, x + 7.5, base - hgt + 2, 6.5, SNOW);
  }
  for (const px of SIZE.posts) {
    rrect(g, px - 11, postTop, 22, base - postTop, 5, WOOD_D);
    rrect(g, px - 9, postTop + 2, 13, base - postTop - 2, 4, WOOD);
  }
  for (let x = 4; x < w; x += 16) circle(g, x, base - 66, 4, SNOW);
  g.fillStyle(SNOW, 1);
  for (let x = 0, j = 0; x < w + 10; x += 26, j++) g.fillCircle(x, base + 1 + (j % 2) * 2, 9 + (j % 3) * 3);
  g.fillRect(0, base + 2, w, SIZE.picket.h - base - 2);
}

function drift(g: G): void {
  const { w, base } = SIZE.drift;
  g.fillStyle(SNOW_SH, 1);
  g.fillEllipse(w / 2 + 6, base - 10, w - 10, 42);
  g.fillStyle(SNOW, 1);
  g.fillEllipse(w / 2, base - 16, w - 24, 46);
  g.fillCircle(w * 0.3, base - 34, 34);
  g.fillCircle(w * 0.55, base - 44, 40);
  g.fillCircle(w * 0.78, base - 30, 28);
  g.fillStyle(0xffffff, 0.95);
  g.fillEllipse(w * 0.5, base - 74, 44, 10);
  g.fillEllipse(w * 0.26, base - 60, 26, 8);
  g.fillStyle(SNOW_SH, 0.8);
  g.fillEllipse(w * 0.62, base - 12, 90, 12);
}

// ─────────────────────────────── targets ───────────────────────────────

export interface KidLook { coat: number; scarf: number; hat: 'pompom' | 'ushanka' | 'braids'; hatColor: number; hatTrim: number }
export const KID_LOOKS: KidLook[] = [
  { coat: 0x3e6fb5, scarf: FOCAL.gold, hat: 'pompom', hatColor: FOCAL.ornamentRed, hatTrim: 0xf3eee6 },
  { coat: 0x4f8f5f, scarf: FOCAL.ornamentRed, hat: 'ushanka', hatColor: 0x7a5236, hatTrim: 0xa77a55 },
  { coat: 0x8a5fb0, scarf: 0xf19aa5, hat: 'braids', hatColor: 0x3fa39a, hatTrim: 0xf3eee6 },
];

function eyes(g: G, lx: number, rx: number, y: number, r: number, giggle: boolean): void {
  if (giggle) {
    g.lineStyle(r * 0.75, INK, 1);
    for (const x of [lx, rx]) { g.beginPath(); g.arc(x, y + r * 0.5, r * 0.95, Math.PI * 1.1, Math.PI * 1.9, false); g.strokePath(); }
  } else {
    g.fillStyle(INK, 1);
    g.fillEllipse(lx, y, r * 1.5, r * 1.8);
    g.fillEllipse(rx, y, r * 1.5, r * 1.8);
    circle(g, lx + r * 0.3, y - r * 0.4, r * 0.35, 0xffffff);
    circle(g, rx + r * 0.3, y - r * 0.4, r * 0.35, 0xffffff);
  }
}

function kid(g: G, L: KidLook, giggle: boolean): void {
  const cx = 50;
  // coat shoulders + scarf
  rrect(g, 8, 74, 84, 44, 22, L.coat);
  rrect(g, 14, 78, 20, 30, 10, 0xffffff, 0.12);
  if (L.hat === 'braids') {
    rrect(g, 20, 48, 11, 34, 5.5, 0xe0a94f);
    rrect(g, 69, 48, 11, 34, 5.5, 0xe0a94f);
    circle(g, 25.5, 82, 5, L.scarf); circle(g, 74.5, 82, 5, L.scarf);
  }
  rrect(g, 27, 68, 46, 13, 6.5, L.scarf);
  rrect(g, 56, 72, 11, 22, 5, L.scarf);
  // face
  circle(g, cx, 50, 25, SKIN);
  circle(g, 35, 57, 5.5, CHEEK, 0.7);
  circle(g, 65, 57, 5.5, CHEEK, 0.7);
  eyes(g, 41, 59, 49, 4, giggle);
  if (giggle) {
    g.fillStyle(MOUTH, 1);
    g.slice(cx, 58, 8, 0, Math.PI, false);
    g.fillPath();
    g.fillStyle(0xf28b8b, 1);
    g.fillEllipse(cx, 63, 8, 4);
  } else {
    g.lineStyle(2.6, MOUTH, 1);
    g.beginPath(); g.arc(cx, 55, 6, Math.PI * 0.2, Math.PI * 0.8, false); g.strokePath();
  }
  // hats
  if (L.hat === 'pompom') {
    g.fillStyle(L.hatColor, 1);
    g.slice(cx, 42, 27, Math.PI, 0, false); g.fillPath();
    rrect(g, 21, 34, 58, 12, 6, L.hatTrim);
    for (let x = 30; x < 74; x += 10) circle(g, x, 24, 2, 0xffffff, 0.5);
    circle(g, cx, 13, 9.5, 0xf6f2ea);
    circle(g, cx - 3, 10, 3.5, 0xffffff);
  } else if (L.hat === 'ushanka') {
    rrect(g, 17, 38, 14, 30, 7, L.hatTrim);
    rrect(g, 69, 38, 14, 30, 7, L.hatTrim);
    g.fillStyle(L.hatColor, 1);
    g.slice(cx, 40, 28, Math.PI, 0, false); g.fillPath();
    rrect(g, 19, 26, 62, 17, 8.5, L.hatTrim);
    rrect(g, 26, 29, 22, 5, 2.5, 0xffffff, 0.25);
  } else {
    g.fillStyle(L.hatColor, 1);
    g.slice(cx, 42, 27, Math.PI, 0, false); g.fillPath();
    rrect(g, 21, 36, 58, 9, 4.5, L.hatTrim);
    for (const x of [24, 76]) { g.lineStyle(3, L.hatColor, 1); g.lineBetween(x, 42, x, 54); circle(g, x, 56, 4, L.hatTrim); }
    circle(g, cx, 16, 7, L.hatTrim);
    for (let x = 32; x < 72; x += 12) poly(g, [x, 30, x + 6, 22, x + 12, 30], 0xffffff, 0.35);
  }
}

function mittens(g: G, L: KidLook): void {
  for (const x of [16, 94]) {
    rrect(g, x - 11, 4, 22, 20, 9, L.scarf);
    circle(g, x + (x < 50 ? 10 : -10), 12, 5, L.scarf);
    rrect(g, x - 9, 6, 8, 5, 2.5, 0xffffff, 0.35);
  }
}

export function crow(g: G, flying: boolean): void {
  // a round hooded crow (grey body, black hood, wings and tail), beak to the left
  if (flying) {
    poly(g, [40, 36, 58, 2, 74, 6, 62, 30, 52, 42], CROW_BLACK);
    poly(g, [36, 38, 30, 4, 46, 8, 50, 40], 0x40444e);
  }
  poly(g, [56, 44, 82, 36, 80, 50, 60, 54], CROW_BLACK);
  g.fillStyle(CROW_GREY, 1);
  g.fillEllipse(44, 46, 48, 36);
  if (!flying) {
    poly(g, [36, 36, 66, 38, 74, 50, 54, 58, 38, 52], CROW_BLACK);
    g.fillStyle(0xffffff, 0.12);
    g.fillEllipse(56, 42, 20, 6);
  }
  circle(g, 25, 33, 15, CROW_BLACK);
  poly(g, [16, 40, 32, 38, 38, 52, 24, 50], CROW_BLACK);
  poly(g, [12, 30, -0.5, 36, 12, 39], 0x3a3a40);
  circle(g, 20, 29, 4, 0xffffff);
  circle(g, 19, 29, 2.2, INK);
  if (!flying) {
    g.lineStyle(2.6, 0x3a3a40, 1);
    g.lineBetween(40, 62, 38, 72); g.lineBetween(50, 62, 52, 72);
  }
}

export const CAN_COLORS = [
  { body: 0xb9c2cc, rim: 0xdfe5ec, label: FOCAL.ornamentRed, stripe: FOCAL.gold },
  { body: 0xb9c2cc, rim: 0xdfe5ec, label: 0x4f8f5f, stripe: 0xf4f7fb },
];

function can(g: G, i: number): void {
  if (i === 2) { bucket(g); return; }
  const c = CAN_COLORS[i];
  rrect(g, 7, 12, 38, 48, 7, c.body);
  rrect(g, 7, 24, 38, 22, 3, c.label);
  rrect(g, 7, 33, 38, 4, 2, c.stripe);
  g.fillStyle(c.rim, 1); g.fillEllipse(26, 13, 38, 9);
  g.fillStyle(0x8f99a6, 1); g.fillEllipse(26, 13, 30, 5);
  rrect(g, 12, 14, 5, 44, 2.5, 0xffffff, 0.35);
  g.fillStyle(SNOW, 1); g.fillEllipse(24, 9, 24, 8); g.fillCircle(19, 8, 5);
}

function bucket(g: G): void {
  g.lineStyle(3, 0x55606e, 1);
  g.beginPath(); g.arc(26, 14, 21, Math.PI * 1.05, Math.PI * 1.95, false); g.strokePath();
  poly(g, [4, 16, 48, 16, 42, 60, 10, 60], ENAMEL);
  rrect(g, 9, 54, 34, 7, 3, 0x2f5f99);
  g.fillStyle(0xf4f7fb, 1); g.fillEllipse(26, 16, 44, 9);
  g.fillStyle(0x2f5f99, 1); g.fillEllipse(26, 16, 36, 5);
  circle(g, 26, 37, 6, 0xf4f7fb); circle(g, 26, 37, 2.5, FOCAL.gold);
  rrect(g, 10, 20, 5, 34, 2.5, 0xffffff, 0.3);
}

function icicle(g: G): void {
  poly(g, [2, 2, 20, 2, 12, 56, 10, 56], 0xbfe0f4, 0.95);
  poly(g, [6, 4, 10, 4, 10.5, 40], 0xffffff, 0.75);
  rrect(g, 0, 0, 22, 7, 3.5, 0xeaf6fd);
}

function snowman(g: G, giggle: boolean): void {
  const cx = 95;
  // twig arms
  g.lineStyle(5, 0x6f4329, 1);
  g.lineBetween(42, 170, 6, 128); g.lineBetween(18, 142, 6, 150);
  g.lineBetween(148, 170, 184, 132); g.lineBetween(172, 145, 186, 152);
  // body + head
  circle(g, cx + 4, 196, 64, SNOW_SH);
  circle(g, cx, 192, 62, SNOW);
  circle(g, cx + 3, 98, 45, SNOW_SH);
  circle(g, cx, 95, 43, SNOW);
  g.fillStyle(0xffffff, 0.95);
  g.fillEllipse(cx - 18, 72, 26, 12);
  g.fillEllipse(cx - 26, 160, 34, 14);
  // scarf
  rrect(g, cx - 40, 130, 80, 17, 8.5, FOCAL.ornamentRed);
  rrect(g, cx + 14, 136, 16, 40, 7, FOCAL.ornamentRed);
  for (let x = cx - 32; x < cx + 36; x += 12) g.fillStyle(0xffffff, 0.5).fillRect(x, 133, 4, 11);
  // coal buttons
  circle(g, cx, 172, 6, INK); circle(g, cx, 198, 6, INK); circle(g, cx, 224, 6, INK);
  // face
  eyes(g, cx - 16, cx + 16, 86, 6, giggle);
  poly(g, [cx - 2, 96, cx + 40, 106, cx - 2, 108], FOCAL.tangerine);
  poly(g, [cx - 2, 96, cx + 22, 101, cx - 2, 101], 0xf6a659);
  if (giggle) {
    g.fillStyle(INK, 1); g.slice(cx - 2, 114, 13, 0, Math.PI, false); g.fillPath();
    g.fillStyle(0xf28b8b, 1); g.fillEllipse(cx - 2, 122, 12, 5);
  } else {
    for (let k = 0; k < 5; k++) { const a = Math.PI * (0.2 + k * 0.15); circle(g, cx - 2 + Math.cos(a) * 16, 106 + Math.sin(a) * 12, 3, INK); }
  }
  circle(g, cx - 26, 104, 7, CHEEK, 0.45);
  circle(g, cx + 24, 104, 7, CHEEK, 0.45);
}

function smHat(g: G): void {
  poly(g, [16, 8, 60, 8, 70, 52, 6, 52], ENAMEL);
  rrect(g, 2, 46, 72, 12, 6, 0x5b97d6);
  g.fillStyle(0xf4f7fb, 1); g.fillEllipse(38, 8, 44, 8);
  circle(g, 38, 30, 7, 0xf4f7fb); circle(g, 38, 30, 3, FOCAL.ornamentRed);
  rrect(g, 18, 12, 6, 34, 3, 0xffffff, 0.3);
}

/** The ball in flight / in the hand: same ball with a soft blue-grey rim so it reads on bright daytime snow. */
function ballFly(g: G): void {
  circle(g, 32, 33, 31.5, 0x5a7096, 0.9);   // rim
  circle(g, 33, 35, 28, 0x9cb1cf);          // shaded underside (reads on white snow)
  circle(g, 30, 30.5, 25, SNOW);
  circle(g, 42, 42, 7.5, SNOW_SH, 0.9);
  circle(g, 40.5, 40.5, 6.5, SNOW);
  g.fillStyle(0xffffff, 0.95);
  g.fillEllipse(23, 21, 15, 9);
  circle(g, 37, 18, 2.4, 0xffffff, 0.9);
}

/** A bright puff disc for the giggle / hit sparkles is the shared 'spark'; this is the shadow under a flying ball. */
function shadow(g: G): void {
  g.fillStyle(INK, 0.22);
  g.fillEllipse(24, 8, 48, 16);
}

/** Bake every texture this chore needs (idempotent across scene restarts). */
export function bakeAll(scene: Phaser.Scene): void {
  const S = SIZE;
  bakeSprite(scene, 'snowball.ball', S.ball, S.ball, ball);
  bakeSprite(scene, 'snowball.ballFly', S.ball, S.ball, ballFly);
  bakeSprite(scene, 'snowball.splat', 120, 96, splat);
  bakeSprite(scene, 'snowball.ring', 64, 64, ring);
  bakeSprite(scene, 'snowball.aimDot', 20, 20, (g) => { circle(g, 10, 10, 8, INK, 0.45); circle(g, 10, 10, 5, 0xffffff, 1); });
  bakeSprite(scene, 'snowball.shadow', 48, 16, shadow);
  bakeSprite(scene, 'snowball.fort', S.fort.w, S.fort.h, fort, BG_RES);
  bakeSprite(scene, 'snowball.fence', S.fence.w, S.fence.h, nFence, BG_RES);
  bakeSprite(scene, 'snowball.fir', S.fir.w, S.fir.h, (g) => fir(g, S.fir.w / 2, S.fir.h - 4, 1));
  bakeSprite(scene, 'snowball.shed', S.shed.w, S.shed.h, shed);
  bakeSprite(scene, 'snowball.lamp', S.lamp.w, S.lamp.h, lamp);
  bakeSprite(scene, 'snowball.lampGlass', 30, 24, lampGlass);
  bakeSprite(scene, 'snowball.picket', S.picket.w, S.picket.h, picket);
  bakeSprite(scene, 'snowball.drift', S.drift.w, S.drift.h, drift);
  KID_LOOKS.forEach((L, i) => {
    bakeSprite(scene, `snowball.kid${i}`, S.kid.w, S.kid.h, (g) => kid(g, L, false));
    bakeSprite(scene, `snowball.kid${i}g`, S.kid.w, S.kid.h, (g) => kid(g, L, true));
    bakeSprite(scene, `snowball.mitt${i}`, S.mitt.w, S.mitt.h, (g) => mittens(g, L));
  });
  bakeSprite(scene, 'snowball.crow', S.crow.w, S.crow.h, (g) => crow(g, false));
  bakeSprite(scene, 'snowball.crowFly', S.crow.w, S.crow.h, (g) => crow(g, true));
  for (let i = 0; i < 3; i++) bakeSprite(scene, `snowball.can${i}`, S.can.w, S.can.h, (g) => can(g, i));
  bakeSprite(scene, 'snowball.icicle', S.icicle.w, S.icicle.h, icicle);
  bakeSprite(scene, 'snowball.snowman', S.snowman.w, S.snowman.h, (g) => snowman(g, false));
  bakeSprite(scene, 'snowball.snowmanG', S.snowman.w, S.snowman.h, (g) => snowman(g, true));
  bakeSprite(scene, 'snowball.smHat', S.smHat.w, S.smHat.h, smHat);
  const props = ['fort', 'fence', 'fir', 'shed', 'lamp', 'picket', 'can0', 'can1', 'can2', 'snowman', 'snowmanG', 'ball'];
  for (let i = 0; i < KID_LOOKS.length; i++) props.push(`kid${i}`, `kid${i}g`);
  finishOnce(scene, props.map((k) => `snowball.${k}`), PROP_FINISH);
  finishOnce(scene, ['snowball.drift'], GROUND_FINISH);
}
