import type Phaser from 'phaser';
import { PROP_FINISH, finishOnce } from '../../scenes/map/canvas';
import { FOCAL } from '../../core/style';
import { SNOW, SNOW_SH, SNOW_SH2, bakeSprite, circle, crow, poly, rrect } from './art';

/**
 * Art for the Levels / Endless modes — baked ONCE (idempotent across restarts), same flat painterly kit as art.ts.
 *   sled      170×130  ring target on a little wooden sled (rope on the left; flipX when it slides right)
 *   crowM / crowFlyM  the mischievous crow with a stolen red mitten in its beak
 *   heart, flake, lock, pw.<giant|triple|slow|tea>
 */
type G = Phaser.GameObjects.Graphics;
const INK = FOCAL.ink;
const RED = FOCAL.ornamentRed;
const WOOD = 0x9b6442;
const WOOD_D = 0x6f4329;

export const SLED = { w: 170, h: 130, cx: 92, cy: 52, r: 44 } as const;

function sled(g: G): void {
  g.lineStyle(3, 0x7a5a3a, 1);
  g.beginPath(); g.moveTo(0, 96); g.lineTo(14, 100); g.lineTo(30, 106); g.strokePath();
  // runners + slats
  g.fillStyle(INK, 0.18); g.fillEllipse(96, 124, 140, 10);
  rrect(g, 28, 116, 128, 6, 3, 0x5a6270);
  circle(g, 30, 112, 6, 0x5a6270);
  rrect(g, 34, 102, 120, 12, 5, WOOD_D);
  rrect(g, 34, 100, 120, 9, 4, WOOD);
  rrect(g, 40, 101, 50, 3, 1.5, 0xffffff, 0.25);
  // post + ring board
  rrect(g, 86, 60, 12, 44, 4, WOOD_D);
  circle(g, SLED.cx + 2, SLED.cy + 3, SLED.r, INK, 0.25);
  const rings = [RED, SNOW, RED, SNOW, RED];
  rings.forEach((c, i) => circle(g, SLED.cx, SLED.cy, SLED.r - i * 8.5, c));
  circle(g, SLED.cx, SLED.cy, 7, FOCAL.gold);
  g.fillStyle(0xffffff, 0.22); g.fillEllipse(SLED.cx - 14, SLED.cy - 20, 30, 12);
  // snow cap on the board
  g.fillStyle(SNOW, 1);
  g.fillEllipse(SLED.cx - 4, SLED.cy - SLED.r + 2, 50, 12);
  circle(g, SLED.cx - 22, SLED.cy - SLED.r + 4, 6, SNOW);
}

function mitten(g: G, x: number, y: number): void {
  rrect(g, x - 9, y - 8, 18, 18, 7, RED);
  circle(g, x + 9, y - 2, 4.5, RED);
  rrect(g, x - 10, y + 6, 20, 6, 3, SNOW);
  rrect(g, x - 6, y - 5, 6, 4, 2, 0xffffff, 0.35);
}

function heart(g: G, color: number, rim = true): void {
  const draw = (c: number, k: number) => {
    g.fillStyle(c, 1);
    g.fillCircle(13, 14, 11 * k); g.fillCircle(31, 14, 11 * k);
    poly(g, [2 + (1 - k) * 4, 18, 42 - (1 - k) * 4, 18, 22, 38 - (1 - k) * 6], c);
  };
  if (rim) draw(0xffffff, 1.18);
  draw(color, 1);
  g.fillStyle(0xffffff, 0.4); g.fillEllipse(11, 10, 8, 5);
}

function flake(g: G): void {
  g.lineStyle(4, 0xffffff, 1);
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3, c = Math.cos(a), s = Math.sin(a);
    g.lineBetween(18, 18, 18 + c * 15, 18 + s * 15);
    const bx = 18 + c * 9, by = 18 + s * 9;
    g.lineBetween(bx, by, bx + Math.cos(a + 0.8) * 6, by + Math.sin(a + 0.8) * 6);
    g.lineBetween(bx, by, bx + Math.cos(a - 0.8) * 6, by + Math.sin(a - 0.8) * 6);
  }
  circle(g, 18, 18, 4, 0xffffff);
}

function lock(g: G): void {
  g.lineStyle(5, 0xd6deea, 1);
  g.beginPath(); g.arc(18, 17, 9, Math.PI, 0); g.strokePath();
  g.lineBetween(9, 17, 9, 21); g.lineBetween(27, 17, 27, 21);
  rrect(g, 4, 19, 28, 20, 5, 0xd6deea);
  circle(g, 18, 28, 3.5, INK);
}

/** Power-up bubbles: a soft glassy disc with the icon. 80×80. */
function bubble(g: G, tint: number): void {
  circle(g, 40, 42, 36, INK, 0.25);
  circle(g, 40, 40, 36, tint, 0.9);
  circle(g, 40, 40, 31, 0xffffff, 0.18);
  g.fillStyle(0xffffff, 0.5); g.fillEllipse(28, 20, 22, 10);
}

function pwGiant(g: G): void {
  bubble(g, 0x5f86c8);
  circle(g, 41, 44, 22, SNOW_SH2); circle(g, 39, 41, 20, SNOW); circle(g, 47, 49, 6, SNOW_SH);
  poly(g, [60, 14, 63, 22, 71, 24, 63, 27, 60, 35, 57, 27, 49, 24, 57, 22], FOCAL.gold);
}

function pwTriple(g: G): void {
  bubble(g, 0x6c5fb8);
  for (const [x, y] of [[26, 48], [54, 48], [40, 28]]) { circle(g, x + 1, y + 2, 12, SNOW_SH2); circle(g, x, y, 11, SNOW); }
}

function pwSlow(g: G): void {
  bubble(g, 0x3f9aa8);
  circle(g, 40, 42, 22, 0xfff8ec); circle(g, 40, 42, 22, INK, 0.0);
  g.lineStyle(4, INK, 1); g.strokeCircle(40, 42, 22);
  g.lineBetween(40, 42, 40, 28); g.lineBetween(40, 42, 50, 47);
  rrect(g, 34, 14, 12, 6, 2, INK);
  circle(g, 40, 42, 3, RED);
}

function pwTea(g: G): void {
  bubble(g, 0xc0603e);
  // glass of tea in a metal podstakannik, a lemon slice, steam
  rrect(g, 26, 26, 28, 34, 4, 0xb5541c);
  rrect(g, 28, 28, 8, 28, 3, 0xffffff, 0.3);
  rrect(g, 23, 44, 34, 20, 5, 0xc9ced6);
  rrect(g, 25, 48, 30, 3, 1.5, 0x8a94a3);
  g.lineStyle(4, 0xc9ced6, 1); g.strokeCircle(60, 50, 7);
  circle(g, 46, 30, 6, 0xffe06a); circle(g, 46, 30, 3.5, 0xfff4b0);
  g.lineStyle(3, 0xffffff, 0.8);
  g.beginPath(); g.moveTo(34, 22); g.lineTo(30, 16); g.lineTo(34, 10); g.strokePath();
  g.beginPath(); g.moveTo(44, 22); g.lineTo(40, 15); g.lineTo(44, 8); g.strokePath();
}

export function bakeModeArt(scene: Phaser.Scene): void {
  bakeSprite(scene, 'snowball.sled', SLED.w, SLED.h, sled);
  bakeSprite(scene, 'snowball.crowM', 92, 74, (g) => { crow(g, false); mitten(g, 80, 50); });
  bakeSprite(scene, 'snowball.crowFlyM', 92, 74, (g) => { crow(g, true); mitten(g, 80, 50); });
  bakeSprite(scene, 'snowball.heart', 44, 42, (g) => heart(g, RED));
  bakeSprite(scene, 'snowball.flake', 36, 36, flake);
  bakeSprite(scene, 'snowball.lock', 36, 42, lock);
  bakeSprite(scene, 'snowball.pw.giant', 80, 80, pwGiant);
  bakeSprite(scene, 'snowball.pw.triple', 80, 80, pwTriple);
  bakeSprite(scene, 'snowball.pw.slow', 80, 80, pwSlow);
  bakeSprite(scene, 'snowball.pw.tea', 80, 80, pwTea);
  finishOnce(scene, ['snowball.sled', 'snowball.crowM', 'snowball.crowFlyM'], PROP_FINISH);
}
