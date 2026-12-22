/**
 * Original flat-rounded art for the shoveling chore, drawn with Graphics and baked into textures ONCE
 * (cached by key across restarts). Outdoor art is authored in daylight colors and tinted per phase.
 */
import Phaser from 'phaser';
import { PROP_FINISH, finishTex } from '../../scenes/map/canvas';
import type { FinishOpts } from '../../core/look';
import { FOCAL } from '../../core/style';

type G = Phaser.GameObjects.Graphics;
export const RES = 2;

/** Bake a sprite texture drawn in local coords 0..w × 0..h (displayed at 1/RES → w×h game units). */
export function bakeSprite(scene: Phaser.Scene, key: string, w: number, h: number, draw: (g: G) => void, finish: FinishOpts | false = PROP_FINISH): void {
  if (scene.textures.exists(key)) return;
  const g = scene.make.graphics({}, false);
  g.save();
  g.scaleCanvas(RES, RES);
  draw(g);
  g.restore();
  g.generateTexture(key, Math.ceil(w * RES), Math.ceil(h * RES));
  g.destroy();
  if (finish) finishTex(scene, key, finish);
}

export function poly(g: G, pts: number[], color: number, alpha = 1): void {
  g.fillStyle(color, alpha);
  g.beginPath();
  g.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
  g.closePath();
  g.fillPath();
}

function rrect(g: G, x: number, y: number, w: number, h: number, r: number, color: number, alpha = 1): void {
  g.fillStyle(color, alpha);
  g.fillRoundedRect(x, y, w, h, Math.max(0.5, Math.min(r, w / 2 - 0.01, h / 2 - 0.01)));
}

const SNOW = 0xffffff;

// ── sprites (local coords) ───────────────────────────────────────────────────────────────────
/** Classic Soviet wide snow shovel, pointing UP. 170×270; blade center at (85, 34). */
export const SHOVEL = { w: 170, h: 270, bx: 85, by: 34, bladeW: 150, bladeD: 44 };
export function drawShovel(g: G): void {
  const { bx, by } = SHOVEL;
  // handle
  rrect(g, bx - 7, by + 6, 14, 230, 7, 0xb98552);
  rrect(g, bx - 7, by + 6, 5, 230, 3, 0xd8a774);
  rrect(g, bx - 9, by + 220, 18, 26, 8, 0x8a5a3c);
  // metal braces
  g.lineStyle(5, 0x8f9bab, 1);
  g.lineBetween(bx, by + 70, bx - 40, by + 16);
  g.lineBetween(bx, by + 70, bx + 40, by + 16);
  // blade: red back rim, blue body, light front lip
  rrect(g, bx - 75, by - 22, 150, 48, 12, 0xb8333f);
  rrect(g, bx - 72, by - 24, 144, 42, 11, 0x3d6fb6);
  rrect(g, bx - 66, by - 20, 132, 12, 6, 0x6f9bd6);
  rrect(g, bx - 74, by - 30, 148, 11, 5, 0xc9d3de);
  rrect(g, bx - 74, by - 30, 148, 4, 2, 0xeef2f6);
  // rivets
  g.fillStyle(0x23467e, 1);
  for (const dx of [-52, -18, 18, 52]) g.fillCircle(bx + dx, by + 10, 2.6);
  // handle socket
  rrect(g, bx - 12, by + 4, 24, 22, 8, 0x8f9bab);
}

/** Snow mound pushed in front of the blade, 160×84, base at bottom center. */
export function drawMound(g: G): void {
  g.fillStyle(0xb3c3d9, 0.9);
  g.fillEllipse(80, 70, 156, 24);
  g.fillStyle(0xc6d3e5, 1);
  g.fillEllipse(80, 58, 148, 40);
  g.fillCircle(52, 44, 28);
  g.fillCircle(88, 34, 32);
  g.fillCircle(120, 48, 24);
  g.fillStyle(SNOW, 1);
  g.fillEllipse(74, 54, 124, 32);
  g.fillCircle(50, 40, 23);
  g.fillCircle(84, 30, 26);
  g.fillCircle(116, 44, 17);
  g.fillStyle(0xffffff, 1);
  g.fillEllipse(80, 16, 22, 8);
  g.fillStyle(0xd3def0, 1);
  g.fillCircle(60, 40, 2.6);
  g.fillCircle(108, 40, 2.2);
}

/** Side pile (thrown snow), 150×100, base at bottom center: a low, lumpy snowbank shaded so it reads on snow. */
export function drawPile(g: G): void {
  g.fillStyle(0xa9bad2, 0.85);
  g.fillEllipse(78, 90, 150, 18);
  // shaded body
  g.fillStyle(0xc3d1e4, 1);
  g.fillEllipse(76, 76, 144, 34);
  g.fillEllipse(58, 62, 84, 40);
  g.fillEllipse(100, 58, 80, 44);
  // lit top
  g.fillStyle(SNOW, 1);
  g.fillEllipse(70, 72, 124, 26);
  g.fillEllipse(54, 58, 72, 32);
  g.fillEllipse(94, 52, 68, 36);
  g.fillStyle(0xffffff, 1);
  g.fillEllipse(88, 40, 34, 10);
  g.fillEllipse(50, 48, 24, 8);
  // a few crumbs at the foot
  g.fillStyle(0xc3d1e4, 1);
  g.fillEllipse(140, 86, 14, 7);
  g.fillEllipse(14, 84, 12, 6);
  g.fillStyle(0xd3def0, 1);
  g.fillCircle(66, 56, 2.4);
  g.fillCircle(108, 60, 2);
}

/** Feathered blade-shaped erase brush (white with alpha falloff), 128×48. */
export function makeBrush(scene: Phaser.Scene, key: string): void {
  if (scene.textures.exists(key)) return;
  const ct = scene.textures.createCanvas(key, 128, 48);
  if (!ct) return;
  const c = ct.getContext();
  const steps = 7;
  for (let i = 0; i < steps; i++) {
    const inset = (steps - 1 - i) * 1.6;
    c.fillStyle = `rgba(255,255,255,${i === steps - 1 ? 1 : 0.22})`;
    const x = inset, y = inset, w = 128 - inset * 2, h = 48 - inset * 2, r = Math.min(16, h / 2);
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
    c.fill();
  }
  ct.refresh();
}

// discoveries (≈ 64×64 local)
export function drawMitten(g: G): void {
  rrect(g, 14, 8, 36, 44, 16, 0xd8434e);
  g.fillStyle(0xd8434e, 1);
  g.fillEllipse(48, 26, 18, 24);
  g.fillStyle(0xb8333f, 1);
  g.fillEllipse(44, 30, 10, 16);
  rrect(g, 12, 46, 40, 14, 6, 0xf4f1ea);
  g.fillStyle(0xf4f1ea, 1);
  for (const [x, y] of [[24, 20], [36, 26], [26, 34], [36, 14]]) {
    g.fillCircle(x, y, 2.4);
    g.fillRect(x - 5, y - 0.8, 10, 1.6);
    g.fillRect(x - 0.8, y - 5, 1.6, 10);
  }
  g.fillStyle(0xffffff, 0.5);
  g.fillEllipse(22, 14, 8, 5);
}



export function drawStar(g: G): void {
  g.fillStyle(0xc9952e, 1);
  starPath(g, 32, 34, 28, 13);
  g.fillStyle(FOCAL.gold, 1);
  starPath(g, 32, 32, 26, 12);
  g.fillStyle(0xffe7a1, 1);
  starPath(g, 29, 28, 10, 5);
}

function starPath(g: G, cx: number, cy: number, R: number, r: number): void {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, rad = i % 2 ? r : R;
    if (i === 0) g.moveTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
    else g.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
  }
  g.closePath();
  g.fillPath();
}

/** Enamel bucket with sand, 90×90; base at bottom center. */
export function drawBucket(g: G): void {
  poly(g, [12, 24, 78, 24, 70, 84, 20, 84], 0x7fb0d6);
  poly(g, [50, 24, 78, 24, 70, 84, 54, 84], 0x6798c2);
  g.fillStyle(0xffffff, 0.8);
  g.fillCircle(34, 52, 9);
  g.fillStyle(0xd8434e, 1);
  g.fillCircle(30, 50, 3);
  g.fillCircle(38, 50, 3);
  g.fillCircle(34, 56, 3);
  g.fillStyle(0xf2c14e, 1);
  g.fillCircle(34, 52, 2);
  rrect(g, 10, 82, 70, 6, 3, 0x4f79a3);
  g.fillStyle(0x4f79a3, 1);
  g.fillEllipse(45, 24, 70, 14);
  g.fillStyle(0xc49a62, 1);
  g.fillEllipse(45, 25, 62, 10);
  g.fillStyle(0xa77f4c, 1);
  for (const [x, y] of [[30, 25], [44, 23], [58, 26], [50, 27], [38, 27]]) g.fillCircle(x, y, 1.6);
  g.lineStyle(3, 0x4f5868, 1);
  g.beginPath();
  g.arc(45, 26, 34, Math.PI * 1.05, Math.PI * 1.95, false);
  g.strokePath();
  // scoop
  rrect(g, 56, 6, 8, 22, 4, 0x8a5a3c);
}

