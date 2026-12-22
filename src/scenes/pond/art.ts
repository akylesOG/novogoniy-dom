/** Baked painterly art for the pond lobby (canvas, drawn once). */
import { glowSpot, paintGradientPoly, paintGradientRect, brushNoise } from '../../core/look';
import { canvasTex, circ, css, curvePath, ell, GROUND_FINISH, line, PAL, poly, PROP_FINISH, rngFrom, rr, type Ctx } from '../map/canvas';
import type { PondLayout } from './layout';
import { W } from '../../core/style';

export const groundKey = (h: number) => `pond.ground.${h}`;
export const propKey = (id: string) => `pond.prop.${id}`;
export const PROP_W = 190, PROP_H = 170;

/** Bank snow + the frozen pond (clear ice, cracks, reflected glow strokes), authored light, tinted at runtime. */
export function bakeGround(scene: Phaser.Scene, L: PondLayout): void {
  canvasTex(scene, groundKey(L.h), W, L.h - L.top, (c) => {
    const h = L.h - L.top, ox = 0, oy = L.top; // ctx is local (0,0 = bank top)
    const r = rngFrom('pond-ground');
    paintGradientRect(c, 0, 0, W, h, [[0, '#f4f8ff'], [0.35, '#e3ebfa'], [1, '#aebfe4']], 90);
    // soft snow drifts along the far bank
    for (let i = 0; i < 9; i++) ell(c, r() * W, 14 + r() * 40, 60 + r() * 90, 14 + r() * 14, 0xffffff, 0.7);
    const I = L.ice, cx = I.x - ox, cy = I.y - oy;
    // snowy lip (bank rim) then the ice body
    ell(c, cx, cy + 6, I.rx + 26, I.ry + 20, 0xf6f9ff, 1);
    ell(c, cx, cy + 14, I.rx + 18, I.ry + 14, 0x9fb2dc, 0.5);
    c.save();
    c.beginPath(); c.ellipse(cx, cy, I.rx, I.ry, 0, 0, Math.PI * 2); c.clip();
    paintGradientRect(c, 0, cy - I.ry, W, I.ry * 2, [[0, '#6fa9c8'], [0.5, '#8fc4dc'], [1, '#5f8fb8']], 90);
    // reflected warm lantern glow + sheen
    for (const lx of [90, 630]) glowSpot(c, lx, cy - I.ry * 0.55, 150, 0xffb067, 0.35);
    glowSpot(c, cx, cy - I.ry * 0.7, 220, 0xffd9a0, 0.22);
    for (let i = 0; i < 26; i++) { // skate-scratch sheen
      const y = cy - I.ry + r() * I.ry * 2, x = r() * W, l = 60 + r() * 140;
      line(c, [x, y, x + l, y + (r() - 0.5) * 20], 0xe8f6ff, 1.6, 0.16 + r() * 0.18);
    }
    for (let i = 0; i < 5; i++) { // cracks
      let x = r() * W, y = cy - I.ry * 0.6 + r() * I.ry * 1.2; const pts = [x, y];
      for (let k = 0; k < 4; k++) { x += (r() - 0.3) * 60; y += (r() - 0.5) * 40; pts.push(x, y); }
      line(c, pts, 0xf2fbff, 1.4, 0.4);
    }
    brushNoise(c, { x: 0, y: 0, w: W, h }, 0.05, { seed: 4 });
    c.restore();
    c.strokeStyle = css(0xdfeaff, 0.55); c.lineWidth = 3;
    c.beginPath(); c.ellipse(cx, cy, I.rx, I.ry, 0, Math.PI * 1.05, Math.PI * 1.95); c.stroke();
  }, 0, 0, GROUND_FINISH);
}

function birch(c: Ctx, x: number, y: number, hgt: number, w: number, seed: string): void {
  const r = rngFrom(seed);
  poly(c, [x - w * 0.55, y, x - w * 0.4, y - hgt, x + w * 0.4, y - hgt, x + w * 0.55, y], 0xe9ecf2);
  poly(c, [x + w * 0.1, y, x + w * 0.12, y - hgt, x + w * 0.4, y - hgt, x + w * 0.55, y], 0xaab4cc, 0.7);
  for (let i = 0; i < hgt / 22; i++) {
    const yy = y - 14 - i * 22 - r() * 8;
    rr(c, x - w * 0.4 + r() * 3, yy, w * (0.25 + r() * 0.35), 4 + r() * 3, 2, PAL.ink, 0.8);
  }
  for (let i = 0; i < 6; i++) { // bare snowy branches
    const by = y - hgt * (0.4 + i * 0.1), dir = i % 2 ? 1 : -1, l = 20 + r() * 26;
    line(c, [x, by, x + dir * l, by - l * 0.6, x + dir * (l + 20), by - l * 0.55 - 14], 0x7b6a66, 2.6);
    line(c, [x + dir * l * 0.5, by - l * 0.3, x + dir * l * 0.7, by - l * 0.7], 0x7b6a66, 2);
    line(c, [x, by - 2, x + dir * l, by - l * 0.6 - 3], 0xf6f9ff, 1.8, 0.8);
  }
}

/** Birches along the banks + lantern posts + string-light poles, one baked strip over the whole scene. */
export function bakeScenery(scene: Phaser.Scene, L: PondLayout): { lamps: { x: number; y: number }[]; bulbs: { x: number; y: number }[] } {
  const lamps = [{ x: 62, y: Math.round(L.h * 0.4) }, { x: 658, y: Math.round(L.h * 0.4) }];
  const key = `pond.scenery.${L.h}`;
  const bulbs: { x: number; y: number }[] = [];
  // string between the two lamp posts, sagging
  const a = { x: lamps[0].x, y: lamps[0].y - 150 }, b = { x: lamps[1].x, y: lamps[1].y - 150 };
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    bulbs.push({ x: a.x + (b.x - a.x) * t, y: a.y + 40 + Math.sin(t * Math.PI) * 74 - 40 + 26 });
  }
  canvasTex(scene, key, W, L.h, (c) => {
    // far birches (small, hazy) then near (big) at the sides
    const far = [[140, 0.3, 160], [250, 0.29, 120], [470, 0.29, 130], [590, 0.3, 170]];
    far.forEach(([x, fy, hgt], i) => birch(c, x, L.h * fy, hgt, 14, `f${i}`));
    birch(c, 40, L.h * 0.43, 330, 30, 'n0');
    birch(c, 690, L.h * 0.45, 360, 32, 'n1');
    birch(c, 112, L.h * 0.41, 230, 20, 'n2');
    // snow mounds at their feet
    for (const [x, fy, w] of [[40, 0.435, 120], [690, 0.455, 130], [112, 0.415, 90]]) ell(c, x, L.h * fy, w, 18, 0xf6f9ff, 0.95);
    // lantern posts
    for (const p of lamps) {
      rr(c, p.x - 5, p.y - 150, 10, 150, 4, PAL.woodD);
      rr(c, p.x - 18, p.y - 176, 36, 40, 8, 0x2a2f45);
      rr(c, p.x - 12, p.y - 170, 24, 28, 6, 0xffc46b);
      poly(c, [p.x - 22, p.y - 176, p.x, p.y - 196, p.x + 22, p.y - 176], PAL.woodD);
      ell(c, p.x, p.y - 196, 20, 5, 0xf6f9ff, 0.95);
    }
    // wire
    const pts = bulbs.map((q) => ({ x: q.x, y: q.y }));
    c.strokeStyle = css(0x2a2f45, 0.8); c.lineWidth = 2; curvePath(c, pts); c.stroke();
    for (const q of bulbs) circ(c, q.x, q.y + 6, 5, 0x3a3340);
  }, 0, 0, PROP_FINISH);
  lamps.forEach((p) => { p.y -= 156; });
  return { lamps, bulbs: bulbs.map((q) => ({ x: q.x, y: q.y + 8 })) };
}

// ───────────────────────────── props (origin: bottom-centre of the texture) ─────────────────────────────
type Draw = (c: Ctx, cx: number, by: number) => void;

const ICE_BLOCK = 0xb9e6f6;
const PROPS: Record<string, Draw> = {
  skating(c, cx, by) {
    ell(c, cx, by - 12, 70, 14, 0x3d6a92, 0.35);
    for (const dx of [-26, 26]) { // two skates
      const x = cx + dx, y = by - 20;
      poly(c, [x - 16, y - 70, x + 4, y - 70, x + 8, y - 30, x + 30, y - 22, x + 30, y - 6, x - 16, y - 6], 0xf4efe6);
      poly(c, [x - 16, y - 30, x + 8, y - 30, x + 30, y - 22, x + 30, y - 6, x - 16, y - 6], 0xd9cfc0);
      rr(c, x - 20, y - 4, 56, 5, 2.5, 0xdfe8f2);
      line(c, [x - 14, y - 4, x - 14, y + 4, x + 34, y + 4], 0xb9c6d8, 2.5);
      for (let k = 0; k < 4; k++) line(c, [x - 12, y - 62 + k * 10, x + 2, y - 62 + k * 10], PAL.red, 3);
    }
  },
  fishing(c, cx, by) {
    ell(c, cx - 4, by - 18, 64, 18, 0xf2f8ff, 1);
    ell(c, cx - 4, by - 18, 46, 12, 0x142a44, 1);
    ell(c, cx - 4, by - 16, 40, 8, 0x234a72, 0.8);
    line(c, [cx - 30, by - 18, cx - 10, by - 23], 0xffffff, 2, 0.4);
    // stool
    ell(c, cx + 52, by - 8, 20, 5, 0x3d6a92, 0.35);
    line(c, [cx + 40, by - 40, cx + 34, by - 8], PAL.woodD, 5); line(c, [cx + 64, by - 40, cx + 70, by - 8], PAL.woodD, 5);
    ell(c, cx + 52, by - 44, 26, 8, PAL.woodL, 1); rr(c, cx + 26, by - 44, 52, 7, 3, PAL.wood);
    // rod + line
    line(c, [cx + 40, by - 52, cx - 4, by - 130, cx - 30, by - 152], 0x5a3a28, 4);
    line(c, [cx - 30, by - 152, cx - 28, by - 22], 0xdfe8f2, 1.4, 0.8);
    circ(c, cx - 28, by - 70, 4, PAL.red);
    // bucket
    rr(c, cx - 78, by - 40, 24, 26, 5, 0x6f86a8); ell(c, cx - 66, by - 40, 12, 4, 0x2c3c58, 1);
  },
  hockey(c, cx, by) {
    ell(c, cx, by - 20, 84, 22, 0x3d6a92, 0.3);
    rr(c, cx - 82, by - 62, 164, 46, 18, 0xeef6ff, 0.4);
    c.strokeStyle = css(PAL.woodL); c.lineWidth = 8; c.beginPath(); c.roundRect(cx - 80, by - 60, 160, 42, 18); c.stroke();
    c.strokeStyle = css(PAL.red, 0.8); c.lineWidth = 2; c.beginPath(); c.moveTo(cx, by - 56); c.lineTo(cx, by - 22); c.stroke();
    circ(c, cx, by - 39, 9, PAL.red, 0.5);
    // goal (right) with net
    rr(c, cx + 48, by - 82, 30, 38, 4, 0xf4f7fb, 0.35);
    c.strokeStyle = css(0xf4f7fb, 0.7); c.lineWidth = 1;
    for (let k = 0; k < 6; k++) { c.beginPath(); c.moveTo(cx + 50 + k * 5, by - 80); c.lineTo(cx + 50 + k * 5, by - 46); c.stroke(); }
    c.strokeStyle = css(PAL.red); c.lineWidth = 5; c.strokeRect(cx + 48, by - 82, 30, 38);
    // stick + puck
    line(c, [cx - 56, by - 92, cx - 36, by - 40, cx - 20, by - 36], 0x6f4329, 5);
    ell(c, cx - 10, by - 34, 9, 4, 0x1d2333, 1);
  },
  icetreasure(c, cx, by) {
    ell(c, cx, by - 18, 80, 26, 0xd6f3ff, 0.5);
    ell(c, cx, by - 18, 62, 18, 0xeefaff, 0.55);
    line(c, [cx - 56, by - 26, cx - 30, by - 34], 0xffffff, 3, 0.8);
    // frozen treasures
    circ(c, cx - 14, by - 22, 9, PAL.gold, 0.9); circ(c, cx - 17, by - 25, 3, 0xfff3b8);
    poly(c, [cx + 22, by - 36, cx + 28, by - 22, cx + 42, by - 20, cx + 31, by - 11, cx + 34, by + 2, cx + 22, by - 7, cx + 10, by + 2, cx + 13, by - 11, cx + 2, by - 20, cx + 16, by - 22], 0xe85b7a, 0.85);
    circ(c, cx + 52, by - 24, 6, 0x6fd0ff, 0.85);
    line(c, [cx - 40, by - 12, cx + 10, by - 6, cx + 50, by - 14], 0xffffff, 1.4, 0.5);
    // glint
    line(c, [cx + 56, by - 62, cx + 56, by - 42], 0xffffff, 2.4, 0.9); line(c, [cx + 46, by - 52, cx + 66, by - 52], 0xffffff, 2.4, 0.9);
  },
  icesculpt(c, cx, by) {
    ell(c, cx, by - 8, 70, 12, 0x3d6a92, 0.3);
    // wooden stand
    rr(c, cx - 46, by - 46, 92, 12, 4, PAL.wood);
    line(c, [cx - 38, by - 36, cx - 46, by - 6], PAL.woodD, 6); line(c, [cx + 38, by - 36, cx + 46, by - 6], PAL.woodD, 6);
    // ice block (slightly carved)
    paintGradientPoly(c, [cx - 38, by - 54, cx - 30, by - 118, cx + 30, by - 118, cx + 38, by - 54], [[0, '#d9f5ff'], [1, '#86c6e0']], 90);
    poly(c, [cx - 30, by - 118, cx - 12, by - 134, cx + 44, by - 128, cx + 30, by - 118], 0xeafaff, 0.9);
    poly(c, [cx + 30, by - 118, cx + 44, by - 128, cx + 46, by - 62, cx + 38, by - 54], 0x6fb0cf, 0.9);
    line(c, [cx - 24, by - 104, cx - 22, by - 66], 0xffffff, 3, 0.7);
    poly(c, [cx - 6, by - 96, cx + 8, by - 80, cx - 6, by - 66, cx - 20, by - 80], ICE_BLOCK, 0.7);
    line(c, [cx + 58, by - 56, cx + 76, by - 40], 0x9aa7bd, 4); // chisel
    line(c, [cx + 76, by - 40, cx + 84, by - 32], PAL.woodD, 6);
  },
  generic(c, cx, by) {
    ell(c, cx, by - 10, 56, 16, 0xf6f9ff, 1);
    line(c, [cx, by - 12, cx, by - 96], PAL.woodD, 6);
    rr(c, cx - 16, by - 120, 32, 34, 8, 0x2a2f45); rr(c, cx - 10, by - 114, 20, 22, 5, 0xffc46b);
  },
};

export function bakeProp(scene: Phaser.Scene, id: string): string {
  const key = propKey(PROPS[id] ? id : 'generic');
  canvasTex(scene, key, PROP_W, PROP_H, (c) => (PROPS[id] ?? PROPS.generic)(c, PROP_W / 2, PROP_H - 4), 0, 0, PROP_FINISH);
  return key;
}
