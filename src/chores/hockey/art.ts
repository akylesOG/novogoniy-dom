/** Hockey art — baked once at 1x (keys prefixed 'hockey.' are freed on exit). Painterly: gradients, rim light, brush flecks. */
import Phaser from 'phaser';
import { paintGradientRect, glowSpot } from '../../core/look';
import { PROP_FINISH, PAL, TAU, canvasTex, circ, css, ell, line, poly, rr, rngFrom, type Ctx } from '../../scenes/map/canvas';
import type { Rink } from './rink';

export const sceneKey = (H: number) => `hockey.scene.${H}`;
const WOOD = 0x9a6234, WOOD_D = 0x6d4122, WOOD_L = 0xc88b4f;

export interface Anchors { bulbs: { x: number; y: number; c: number }[]; lamps: { x: number; y: number }[] }
const BULBS = [0xf2c14e, 0xe8505b, 0x56b6e0, 0x79c56d];

/** Frozen pond rink: far bank, string lights, wooden boards, glossy ice with sheen + skate scratches, near bank. Returns light anchors. */
export function bakeRink(scene: Phaser.Scene, H: number, r: Rink): Anchors {
  const a = anchorsFor(r);
  const top = r.y - 190;
  canvasTex(scene, sceneKey(H), 720, H - top, (c) => draw(c, H, r, a), 0, top, PROP_FINISH);
  return a;
}

const sag = (r: Rink, x: number) => r.y - 150 + 46 * Math.sin((x / 720) * Math.PI);
function anchorsFor(r: Rink): Anchors {
  const a: Anchors = { bulbs: [], lamps: [{ x: 22, y: r.y - 30 }, { x: 698, y: r.y - 30 }] };
  for (let i = 0, x = 60; x < 690; x += 52, i++) a.bulbs.push({ x, y: sag(r, x) + 8, c: BULBS[i % 4] });
  return a;
}

function draw(c: Ctx, H: number, r: Rink, a: Anchors): void {
  const rnd = rngFrom('hockey-rink');
  // far bank (snow mound behind the top board)
  c.fillStyle = css(0xdfe8fa);
  c.beginPath(); c.moveTo(0, r.y - 60);
  for (let x = 0; x <= 720; x += 40) c.lineTo(x, r.y - 66 - Math.sin(x * 0.02) * 12 - rnd() * 6);
  c.lineTo(720, r.y); c.lineTo(0, r.y); c.closePath(); c.fill();
  // ice sheet: cool gradient, lantern warmth at the edges
  paintGradientRect(c, r.x, r.y, r.w, r.h, [[0, 0x8fb4d8], [0.45, 0xc4e2f2], [1, 0xa7cfe6]], 90);
  paintGradientRect(c, r.x, r.y, r.w, r.h, [[0, 0xffc98a, 0.28], [0.18, 0xffc98a, 0], [0.82, 0xffc98a, 0], [1, 0xffc98a, 0.22]], 0);
  // glossy sheen streaks
  c.save(); c.beginPath(); c.rect(r.x, r.y, r.w, r.h); c.clip();
  for (let i = 0; i < 4; i++) {
    const x0 = r.x + 90 + i * 170;
    paintGradientRect(c, x0, r.y, 60, r.h, [[0, 0xffffff, 0], [0.5, 0xffffff, 0.16], [1, 0xffffff, 0]], 0);
  }
  // faded rink lines
  c.strokeStyle = css(0x4a7fc4, 0.32); c.lineWidth = 4;
  c.beginPath(); c.arc(360, r.y + r.h * 0.55, 90, 0, TAU); c.stroke();
  c.strokeStyle = css(0xd2434a, 0.3); c.beginPath(); c.moveTo(r.x, r.y + r.h * 0.55); c.lineTo(r.x + r.w, r.y + r.h * 0.55); c.stroke();
  c.beginPath(); c.arc(360, r.y + r.h - 100, 8, 0, TAU); c.fillStyle = css(0xd2434a, 0.3); c.fill();
  // skate scratches
  for (let i = 0; i < 70; i++) {
    const x = r.x + rnd() * r.w, y = r.y + rnd() * r.h, len = 40 + rnd() * 150, ang = (rnd() - 0.5) * 1.4 + (rnd() < 0.5 ? 0 : Math.PI / 2);
    c.strokeStyle = css(0xffffff, 0.16 + rnd() * 0.22); c.lineWidth = 0.8 + rnd() * 1.2;
    c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + Math.cos(ang) * len * 0.5 + 10, y + Math.sin(ang) * len * 0.5 - 8, x + Math.cos(ang) * len, y + Math.sin(ang) * len); c.stroke();
  }
  c.restore();
  // wooden boards: top (planks), sides, bottom
  const plank = (x: number, y: number, w: number, h: number) => {
    paintGradientRect(c, x, y, w, h, [[0, WOOD_L], [0.5, WOOD], [1, WOOD_D]], 90);
    c.strokeStyle = css(WOOD_D, 0.7); c.lineWidth = 2; c.strokeRect(x + 1, y + 1, w - 2, h - 2);
    for (let i = 0; i < 4; i++) line(c, [x + 4, y + h * (0.25 + i * 0.2), x + w - 4, y + h * (0.25 + i * 0.2) + (rnd() - 0.5) * 3], WOOD_D, 1, 0.35);
  };
  for (let x = 0; x < 720; x += 90) plank(x, r.y - 46, 90, 46);
  for (const [bx, bw] of [[0, r.x], [r.x + r.w, 720 - r.x - r.w]] as const) {
    for (let y = r.y; y < r.y + r.h; y += 90) plank(bx, y, bw, Math.min(90, r.y + r.h - y));
  }
  for (let x = 0; x < 720; x += 90) plank(x, r.y + r.h, 90, 50);
  for (let x = 0; x <= 720; x += 90) { rr(c, x - 5, r.y - 54, 10, 62, 4, WOOD_D); }
  // top rail highlight + cool shadow of the board on the ice
  paintGradientRect(c, r.x, r.y, r.w, 26, [[0, 0x2a3a78, 0.45], [1, 0x2a3a78, 0]], 90);
  // near snowbank
  c.fillStyle = css(0xe6eefb); c.beginPath(); c.moveTo(0, r.y + r.h + 40);
  for (let x = 0; x <= 720; x += 30) c.lineTo(x, r.y + r.h + 40 + Math.sin(x * 0.03) * 8);
  c.lineTo(720, H); c.lineTo(0, H); c.closePath(); c.fill();
  // lantern posts at the corners
  for (const l of a.lamps) {
    rr(c, l.x - 5, l.y - 10, 10, 120, 4, WOOD_D);
    rr(c, l.x - 16, l.y - 36, 32, 44, 8, 0x2b2b3a);
    rr(c, l.x - 11, l.y - 31, 22, 34, 6, 0xffcf7a);
    glowSpot(c, l.x, l.y - 14, 26, 0xfff0c0, 0.9);
  }
  // string lights: swagged cord between the two lamp posts
  c.strokeStyle = css(0x222a44, 0.9); c.lineWidth = 2; c.beginPath();
  for (let x = 22; x <= 698; x += 10) { const y = sag(r, x); if (x === 22) c.moveTo(x, y); else c.lineTo(x, y); }
  c.stroke();
  line(c, [22, r.y - 66, 22, sag(r, 22)], 0x222a44, 3); line(c, [698, r.y - 66, 698, sag(r, 698)], 0x222a44, 3);
  for (const b of a.bulbs) { circ(c, b.x, b.y, 7, b.c); circ(c, b.x - 2, b.y - 2, 2.4, 0xffffff, 0.7); }
}

/** Soft snow brush used to erase the snow layer / shape the scraper blade. */
export function bakeBrush(scene: Phaser.Scene): void {
  canvasTex(scene, 'hockey.brush', 96, 96, (c) => {
    const g = c.createRadialGradient(48, 48, 6, 48, 48, 48);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.7, 'rgba(255,255,255,0.95)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, 96, 96);
  });
}

/** Snowy layer that covers the ice at the start (cool shade tint set at runtime); painterly clumps and glints. */
export function bakeSnow(scene: Phaser.Scene, r: Rink): string {
  const key = `hockey.snow.${r.h}`;
  canvasTex(scene, key, r.w, r.h, (c) => {
    const rnd = rngFrom('hockey-snow');
    paintGradientRect(c, 0, 0, r.w, r.h, [[0, 0xe9f0ff], [0.55, 0xf9fbff], [1, 0xd9e5fa]], 90);
    for (let i = 0; i < 260; i++) {
      const x = rnd() * r.w, y = rnd() * r.h, s = 4 + rnd() * 18;
      ell(c, x, y, s * 1.6, s * 0.7, rnd() < 0.5 ? 0xffffff : 0xc9d8f2, 0.22 + rnd() * 0.2);
    }
    for (let i = 0; i < 90; i++) circ(c, rnd() * r.w, rnd() * r.h, 1 + rnd() * 1.6, 0xffffff, 0.8);
  });
  return key;
}

/** Heap of pushed snow, origin bottom-centre ≈ 120×70. */
export function bakeHeap(scene: Phaser.Scene): void {
  canvasTex(scene, 'hockey.heap', 130, 80, (c) => {
    ell(c, 66, 70, 58, 9, 0x2a3a78, 0.3);
    ell(c, 65, 54, 56, 24, PAL.snowSh);
    ell(c, 62, 48, 52, 22, 0xf4f8ff);
    ell(c, 44, 40, 26, 16, 0xffffff, 0.9);
    ell(c, 84, 42, 24, 14, 0xe4ecfb);
    circ(c, 56, 30, 3, 0xffffff, 0.9);
  }, 0, 0, PROP_FINISH);
}

/** Snow shovel: ash handle, steel blade. Origin = blade centre-bottom. 120×210 */
export function bakeShovel(scene: Phaser.Scene): void {
  canvasTex(scene, 'hockey.shovel', 130, 220, (c) => {
    ell(c, 65, 205, 48, 8, 0x1d2333, 0.28);
    line(c, [78, 20, 66, 150], WOOD_D, 11);
    line(c, [77, 20, 65, 150], WOOD_L, 8);
    rr(c, 52, 8, 44, 14, 6, 0xd9402f); // D-grip
    poly(c, [14, 150, 116, 150, 106, 200, 24, 200], 0x8a9bb5);
    poly(c, [14, 150, 116, 150, 112, 164, 18, 164], 0xc9d8ea);
    rr(c, 20, 190, 90, 10, 4, 0x5b6a88);
    line(c, [30, 172, 100, 172], 0xffffff, 3, 0.5);
  }, 0, 0, PROP_FINISH);
}

export function bakePuck(scene: Phaser.Scene): void {
  canvasTex(scene, 'hockey.puck', 60, 44, (c) => {
    ell(c, 31, 33, 24, 7, 0x1d2333, 0.35);
    ell(c, 30, 24, 22, 11, 0x0d0f18);
    ell(c, 30, 19, 22, 11, 0x2e3446);
    ell(c, 30, 18, 17, 7, 0x3b4258);
    line(c, [12, 15, 28, 11], 0xffffff, 2, 0.5);
  }, 0, 0, PROP_FINISH);
}

/** Goal with white mesh, red posts. 280×150, mouth at the bottom edge (origin bottom-centre ≈ goal line). */
export function bakeGoal(scene: Phaser.Scene): void {
  canvasTex(scene, 'hockey.goal', 280, 150, (c) => {
    poly(c, [26, 140, 254, 140, 240, 24, 40, 24], 0x1d2333, 0.55);
    c.strokeStyle = css(0xffffff, 0.45); c.lineWidth = 1.4;
    for (let x = 36; x <= 244; x += 14) { c.beginPath(); c.moveTo(x, 24); c.lineTo(x + (x - 140) * 0.1, 140); c.stroke(); }
    for (let y = 30; y < 140; y += 14) { c.beginPath(); c.moveTo(36 + (140 - y) * 0.12, y); c.lineTo(244 - (140 - y) * 0.12, y); c.stroke(); }
    rr(c, 22, 20, 10, 124, 4, 0xd9402f); rr(c, 248, 20, 10, 124, 4, 0xd9402f); rr(c, 22, 16, 236, 10, 4, 0xe8505b);
    rr(c, 23, 20, 3, 120, 1, 0xffb0a0, 0.7);
  }, 0, 0, PROP_FINISH);
}

/** Funny snowman goalie: bucket hat, carrot nose, wide eyes, scarf, hockey stick + blocker. Origin bottom-centre. 170×240 */
export function bakeGoalie(scene: Phaser.Scene): void {
  canvasTex(scene, 'hockey.goalie', 170, 240, (c) => {
    ell(c, 88, 230, 50, 8, 0x1d2333, 0.3);
    circ(c, 86, 176, 52, PAL.snowSh); circ(c, 83, 172, 50, 0xf4f8ff); circ(c, 70, 158, 22, 0xffffff, 0.7);
    circ(c, 86, 108, 38, PAL.snowSh); circ(c, 84, 105, 36, 0xf8fbff);
    circ(c, 86, 54, 30, PAL.snowSh); circ(c, 84, 52, 29, 0xffffff);
    // scarf
    line(c, [56, 84, 114, 84], 0xd9402f, 11); rr(c, 100, 84, 14, 40, 5, 0xd9402f); line(c, [60, 84, 110, 84], 0xffd2c8, 3, 0.5);
    // bucket hat
    poly(c, [54, 34, 118, 34, 112, 4, 60, 4], 0x56b6e0); rr(c, 46, 30, 80, 10, 5, 0x3b93c0); line(c, [60, 10, 112, 10], 0xcdeefa, 3, 0.6);
    // big eyes + carrot
    circ(c, 72, 52, 8, 0xffffff); circ(c, 98, 52, 8, 0xffffff); circ(c, 74, 53, 3.6, 0x1d2333); circ(c, 100, 53, 3.6, 0x1d2333);
    poly(c, [84, 58, 130, 66, 84, 72], 0xf28c28); poly(c, [84, 58, 130, 66, 84, 63], 0xffb35a);
    c.strokeStyle = css(0x1d2333); c.lineWidth = 2.4; c.beginPath(); c.arc(84, 70, 12, 0.3, Math.PI - 0.3); c.stroke();
    for (const [x, y] of [[84, 100], [84, 118], [84, 138]]) circ(c, x, y, 3.6, 0x1d2333);
    // hockey stick + blocker glove
    line(c, [136, 120, 150, 226], WOOD_D, 8); line(c, [150, 226, 168, 226], WOOD_D, 8); line(c, [135, 120, 149, 226], WOOD_L, 4, 0.8);
    line(c, [124, 138, 40, 128], 0x6d4122, 5); circ(c, 136, 122, 13, 0xd9402f); circ(c, 34, 130, 14, 0xe0a82e); circ(c, 30, 126, 5, 0xffe08a, 0.8);
  }, 0, 0, PROP_FINISH);
}

/** Dog defender, origin bottom-centre. 130×110 */
export function bakeDog(scene: Phaser.Scene): void {
  canvasTex(scene, 'hockey.dog', 130, 110, (c) => {
    ell(c, 66, 104, 44, 6, 0x1d2333, 0.28);
    ell(c, 56, 70, 40, 24, 0xb97a3c); ell(c, 54, 64, 36, 18, 0xd89a52);
    rr(c, 30, 80, 12, 22, 5, 0x9a6234); rr(c, 66, 80, 12, 22, 5, 0x9a6234);
    line(c, [94, 56, 118, 34], 0xb97a3c, 9); circ(c, 118, 34, 5, 0xd89a52);
    circ(c, 96, 52, 22, 0xb97a3c); circ(c, 94, 49, 20, 0xd89a52);
    poly(c, [80, 38, 76, 14, 94, 32], 0x7a4a24); poly(c, [100, 32, 112, 14, 114, 38], 0x7a4a24);
    ell(c, 106, 58, 12, 9, 0xf2dcc0); circ(c, 112, 55, 4, 0x1d2333);
    circ(c, 92, 45, 3.4, 0x1d2333); circ(c, 91, 44, 1.2, 0xffffff);
    rr(c, 80, 62, 30, 7, 3, 0xd9402f);
    // tiny scarf-hat bobble
    circ(c, 86, 30, 5, 0xe8505b);
  }, 0, 0, PROP_FINISH);
}
