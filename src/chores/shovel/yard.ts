/**
 * Painted yard art for the shovelling chore: snowfield + the paths under it, buildings, porch, hill, dog, grandpa, finds.
 * Everything is baked once into canvas textures (keys `shovel.*`) in daylight colours and tinted per phase.
 */
import type Phaser from 'phaser';
import { brushNoise } from '../../core/look';
import { FOCAL, H, W } from '../../core/style';
import { GROUND_FINISH, PAL, PROP_FINISH, TAU, canvasTex, circ, css, ell, fir, line, poly, rr, type Ctx } from '../../scenes/map/canvas';
import { distTo, rng, type Pt, type Yard } from './geometry';

/** Sprite baked at 2× (show it at scale 0.5). */
function spr(scene: Phaser.Scene, key: string, w: number, h: number, draw: (c: Ctx) => void, finish = true): void {
  canvasTex(scene, key, w * 2, h * 2, (c) => { c.scale(2, 2); draw(c); }, 0, 0, finish ? PROP_FINISH : undefined);
}
const grad = (c: Ctx, x0: number, y0: number, x1: number, y1: number, st: [number, string][]) => {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  st.forEach(([o, k]) => g.addColorStop(o, k));
  return g;
};
function ribbon(c: Ctx, yard: Yard, pts: Pt[], hw: number, color: number, a = 1): void {
  c.fillStyle = css(color, a);
  const L: Pt[] = [], R: Pt[] = [];
  pts.forEach((p, i) => {
    const q = pts[Math.max(0, i - 1)], n = pts[Math.min(pts.length - 1, i + 1)];
    const dx = n.x - q.x, dy = n.y - q.y, l = Math.hypot(dx, dy) || 1, w = hw * yard.s(p.y);
    L.push({ x: p.x - (dy / l) * w, y: p.y + (dx / l) * w });
    R.unshift({ x: p.x + (dy / l) * w, y: p.y - (dx / l) * w });
  });
  c.beginPath();
  [...L, ...R].forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
  c.closePath();
  c.fill();
  const e = pts[pts.length - 1];
  circ(c, e.x, e.y, hw * yard.s(e.y), color, a);
}

export const fieldTop = (y: Yard) => y.yTop - 16;
export const fieldH = (y: Yard) => y.yS + 40 - fieldTop(y);

/** `field` = untouched snow (goes into the render texture), `under` = trodden snow and paths revealed by the shovel. */
export function bakeField(scene: Phaser.Scene, yard: Yard, v: number): { field: string; under: string } {
  const top = fieldTop(yard), h = fieldH(yard), field = `shovel.field.${H}.${v}`, under = `shovel.under.${H}.${v}`;
  canvasTex(scene, field, W, h, (c) => {
    const r = rng(77 + v);
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.moveTo(0, top + h);
    for (let x = 0; x <= W; x += 20) c.lineTo(x, yard.yTop + 4 - 7 * Math.sin(x * 0.017 + 0.8) - 4 * Math.sin(x * 0.043));
    c.lineTo(W, top + h);
    c.fill();
    for (let i = 0; i < 60; i++) {
      const y = yard.yTop + 30 + r() * (h - 50), x = r() * W, w = (60 + r() * 90) * yard.s(y);
      ell(c, x + 5, y + 5, w, w * 0.13, 0xe3ebf5, 0.7);
      ell(c, x, y, w * 0.97, w * 0.12, 0xffffff);
    }
    // the buried paths read as soft blue hollows
    for (const rt of yard.routes) for (let k = 0; k < 7; k++) ribbon(c, yard, rt.pts, rt.hw + 12 - k * 4, 0xa9bfe2, 0.09);
    for (const rt of yard.routes) for (let k = 0; k < 5; k++) ribbon(c, yard, rt.pts, rt.hw - 12 - k * 4, 0xffffff, 0.16);
    for (let i = 0; i < 170; i++) circ(c, r() * W, yard.yTop + 20 + r() * h, 0.7 + r() * 1.2, i % 3 ? 0xcfdcf0 : 0xffffff);
  }, 0, top, GROUND_FINISH);

  canvasTex(scene, under, W, h, (c) => {
    const r = rng(5 + v);
    c.fillStyle = css(0xc3d0e4); c.fillRect(0, top, W, h);
    for (const rt of yard.routes) ribbon(c, yard, rt.pts, rt.hw + 6, 0xaebfd8);
    for (const rt of yard.routes) ribbon(c, yard, rt.pts, rt.hw - 2, 0xd3dcea);
    for (const rt of yard.routes) {
      // the trunk is a boardwalk, the branches are stepping stones
      let acc = 0, side = 1;
      for (let i = 1; i < rt.pts.length; i++) {
        const a = rt.pts[i - 1], b = rt.pts[i], len = Math.hypot(b.x - a.x, b.y - a.y), ang = Math.atan2(b.y - a.y, b.x - a.x);
        for (let d = 0; d < len; d += 1) {
          acc += 1;
          const x = a.x + ((b.x - a.x) * d) / len, y = a.y + ((b.y - a.y) * d) / len, k = yard.s(y);
          if (!rt.narrow && acc >= 16 * k) {
            acc = 0;
            c.save(); c.translate(x, y); c.rotate(ang + Math.PI / 2 + (r() - 0.5) * 0.05);
            const w = rt.hw * 0.78 * k, col = [0xa8744e, 0xbd8a5f, 0xb27e55][Math.floor(r() * 3)];
            rr(c, -w - 1, -6.4 * k, w * 2 + 2, 14 * k, 3, 0x51301d);
            rr(c, -w, -6.4 * k, w * 2, 12 * k, 3, col);
            rr(c, -w + 4, -5.4 * k, w * 2 - 8, 2, 1, 0xffffff, 0.22);
            circ(c, -w * 0.82, 0, 1.6, 0x51301d, 0.8); circ(c, w * 0.82, 0, 1.6, 0x51301d, 0.8);
            ell(c, (r() - 0.5) * w * 1.7, 2, 12, 2.4, 0xf4f8fc, 0.7);
            c.restore();
          } else if (rt.narrow && acc >= 23 * k) {
            acc = 0; side = -side;
            if (distTo(yard.routes[0].pts, x, y) < (yard.routes[0].hw + 8) * k) continue;
            const o = 11 * k * side, sx = x - Math.sin(ang) * o, sy = y + Math.cos(ang) * o, w = (13 + r() * 5) * k;
            ell(c, sx + 1, sy + 3, w, w * 0.66, 0x7485a0);
            ell(c, sx, sy, w, w * 0.64, [0xa9adb8, 0xb9b4ae, 0x9ba6b6][Math.floor(r() * 3)]);
            ell(c, sx - 2, sy - 3, w * 0.6, w * 0.2, 0xffffff, 0.35);
          }
        }
      }
    }
    brushNoise(c, { x: 0, y: top, w: W, h }, 0.1, { seed: 9 });
  }, 0, top, { relief: { hi: 0.16, lo: 0.26, hiColor: 0xffffff, loColor: 0x3a4a90, maxSeg: 20, rim: 3, shadowPx: 6, grain: 0.03 }, seed: 5 });
  return { field, under };
}

// ───────────────────────────── far fence, buildings, porch ─────────────────────────────

/** Fence + gate + firs behind; 720×260, the ground line is at y = 236. */
export function bakeFence(scene: Phaser.Scene, gx: number): string {
  const key = `shovel.fence.${Math.round(gx)}`;
  canvasTex(scene, key, W, 260, (c) => {
    const y = 236;
    for (const [x, s, d] of [[60, 1.15, 1], [150, 0.85, 0], [gx > 360 ? 250 : 480, 0.8, 1], [560, 0.95, 0], [665, 1.2, 1]] as number[][]) fir(c, x, y - 12, s, !!d);
    const run = (x0: number, x1: number) => {
      rr(c, x0, y - 48, x1 - x0, 7, 3, PAL.woodD); rr(c, x0, y - 20, x1 - x0, 7, 3, PAL.woodD);
      for (let x = x0 + 4; x < x1 - 10; x += 19) {
        const hh = 62 + 4 * Math.sin(x * 0.7);
        poly(c, [x, y, x, y - hh + 6, x + 6, y - hh, x + 12, y - hh + 6, x + 12, y], PAL.wood);
        ell(c, x + 6, y - hh + 2, 8, 4.5, 0xffffff);
      }
    };
    run(-10, gx - 62); run(gx + 62, W + 10);
    for (const sx of [-1, 1]) {
      rr(c, gx + sx * 62 - 9, y - 92, 18, 96, 4, PAL.woodD);
      ell(c, gx + sx * 62, y - 92, 15, 7, 0xffffff);
    }
    rr(c, gx - 66, y - 104, 132, 10, 4, PAL.woodD); ell(c, gx - 10, y - 106, 58, 7, 0xffffff);
    for (let x = gx - 50; x < gx + 44; x += 17) rr(c, x, y - 70, 15, 70, 4, PAL.woodL);
    line(c, [gx - 50, y - 14, gx + 50, y - 58], PAL.woodD, 7);
    rr(c, gx - 52, y - 62, 104, 7, 3, PAL.woodD); rr(c, gx - 52, y - 16, 104, 7, 3, PAL.woodD);
    // a New Year wreath
    c.strokeStyle = css(PAL.pine); c.lineWidth = 8; c.beginPath(); c.arc(gx, y - 42, 13, 0, TAU); c.stroke();
    for (let i = 0; i < 5; i++) circ(c, gx + Math.cos(i * 1.26) * 13, y - 42 + Math.sin(i * 1.26) * 13, 2.8, PAL.red);
    for (let x = -10; x < W + 30; x += 44) if (Math.abs(x - gx) > 70) ell(c, x, y + 3, 34, 9, 0xffffff);
  }, 0, 0, PROP_FINISH);
  return key;
}

export const PROP_BOX = { shed: [210, 170], well: [150, 165], dog: [150, 130] } as const;
export function bakeProps(scene: Phaser.Scene): void {
  canvasTex(scene, 'shovel.shed', 210, 170, (c) => {
    ell(c, 108, 160, 98, 9, 0x5a6ea0, 0.35);
    rr(c, 20, 60, 168, 98, 4, 0x51301d);
    // stacked logs, a darker row at the back
    for (let r = 0; r < 5; r++) for (let i = 0; i < 9; i++) {
      const x = 33 + i * 17.6 + (r % 2 ? 8 : 0), y = 148 - r * 16;
      if (x > 180) continue;
      circ(c, x, y, 9, 0x7a5236); circ(c, x, y, 7.4, i % 3 ? 0xe0b27c : 0xd29d64); circ(c, x, y, 3.6, 0xb98350, 0.6);
    }
    rr(c, 12, 56, 14, 104, 4, PAL.wood); rr(c, 183, 56, 14, 104, 4, PAL.wood);
    poly(c, [0, 60, 24, 24, 188, 24, 210, 60], PAL.woodD);
    c.fillStyle = '#fff'; c.beginPath(); c.moveTo(-2, 54); c.bezierCurveTo(10, 4, 60, 12, 105, 8); c.bezierCurveTo(150, 4, 200, 6, 212, 54);
    c.quadraticCurveTo(190, 66, 168, 54); c.quadraticCurveTo(140, 68, 112, 55); c.quadraticCurveTo(80, 68, 52, 55); c.quadraticCurveTo(24, 68, -2, 54); c.fill();
    ell(c, 100, 160, 60, 6, 0xffffff);
  }, 0, 0, PROP_FINISH);
  canvasTex(scene, 'shovel.well', 150, 165, (c) => {
    ell(c, 76, 156, 62, 8, 0x5a6ea0, 0.35);
    for (let i = 0; i < 4; i++) { rr(c, 26, 98 + i * 14, 98, 13, 6, i % 2 ? PAL.wood : PAL.woodL); circ(c, 30, 104 + i * 14, 6, 0xe0b27c); circ(c, 120, 104 + i * 14, 6, 0xe0b27c); }
    ell(c, 75, 98, 44, 9, 0x2a2740);
    rr(c, 32, 40, 9, 62, 3, PAL.woodD); rr(c, 109, 40, 9, 62, 3, PAL.woodD);
    rr(c, 36, 58, 78, 11, 5, PAL.log); line(c, [118, 63, 132, 63, 132, 78], 0x4a4f5c, 4);
    line(c, [74, 68, 74, 84], 0x4a4f5c, 2); poly(c, [62, 82, 87, 82, 84, 100, 65, 100], 0x7fa6c8);
    poly(c, [16, 46, 75, 10, 134, 46], PAL.woodD);
    c.fillStyle = '#fff'; c.beginPath(); c.moveTo(8, 44); c.quadraticCurveTo(40, 8, 75, 2); c.quadraticCurveTo(112, 8, 142, 44); c.quadraticCurveTo(120, 48, 104, 36); c.quadraticCurveTo(76, 30, 50, 38); c.quadraticCurveTo(30, 50, 8, 44); c.fill();
    ell(c, 50, 97, 18, 5, 0xffffff); ell(c, 78, 156, 46, 5, 0xffffff);
  }, 0, 0, PROP_FINISH);
  canvasTex(scene, 'shovel.house', 150, 130, (c) => {
    ell(c, 76, 122, 66, 8, 0x5a6ea0, 0.35);
    rr(c, 22, 52, 106, 70, 5, 0xc25a3f);
    for (let i = 1; i < 5; i++) line(c, [24, 52 + i * 14, 126, 52 + i * 14], 0x8a3526, 2, 0.6);
    c.fillStyle = css(0x2c1a22); c.beginPath(); c.moveTo(50, 122); c.lineTo(50, 90); c.arc(75, 90, 25, Math.PI, 0); c.lineTo(100, 122); c.fill();
    c.strokeStyle = css(0xf6e7cc); c.lineWidth = 4; c.stroke();
    ell(c, 75, 121, 24, 5, 0xd9b26a);
    poly(c, [8, 58, 75, 14, 142, 58, 130, 62, 20, 62], PAL.woodD);
    c.fillStyle = '#fff'; c.beginPath(); c.moveTo(2, 56); c.quadraticCurveTo(40, 14, 75, 5); c.quadraticCurveTo(112, 14, 148, 56); c.quadraticCurveTo(128, 64, 112, 48); c.quadraticCurveTo(76, 34, 42, 50); c.quadraticCurveTo(22, 64, 2, 56); c.fill();
    // bone sign
    rr(c, 60, 52, 30, 8, 4, 0xfff4dc); for (const [x, y] of [[60, 52], [60, 60], [90, 52], [90, 60]]) circ(c, x, y, 4.4, 0xfff4dc);
  }, 0, 0, PROP_FINISH);
  // trail marker: a stick with a red ribbon
  spr(scene, 'shovel.peg', 16, 40, (c) => { line(c, [8, 38, 8, 6], 0x6f4329, 3); poly(c, [8, 6, 16, 9, 8, 14], PAL.red); ell(c, 8, 37, 7, 3, 0xffffff); });
}

export const TREADS = 3;
export const tread = (yard: Yard, i: number) => ({ y: yard.yS + 8 + i * 36, h: 30, x0: 360 - 122 - i * 7, x1: 360 + 122 + i * 7 });

/** Porch steps, railings and floor; W × (H − yS + 40), top at yS − 40. */
export function bakePorch(scene: Phaser.Scene, yard: Yard): string {
  const key = `shovel.porch.${H}`, oy = yard.yS - 40;
  canvasTex(scene, key, W, H - oy, (c) => {
    const fy = yard.yS + 116, a = tread(yard, 0), b = tread(yard, TREADS - 1);
    poly(c, [a.x0 - 12, a.y - 6, a.x1 + 12, a.y - 6, b.x1 + 16, fy, b.x0 - 16, fy], 0x3a2114);
    for (let i = 0; i < TREADS; i++) {
      const t = tread(yard, i);
      rr(c, t.x0, t.y, t.x1 - t.x0, t.h, 7, PAL.woodL);
      rr(c, t.x0, t.y + t.h - 8, t.x1 - t.x0, 8, 4, PAL.woodD);
      line(c, [t.x0 + 10, t.y + 12, t.x1 - 10, t.y + 12], 0x6f4329, 1.6, 0.5);
    }
    rr(c, -20, fy, W + 40, H - fy + 20, 6, PAL.wood);
    for (let y = fy + 30; y < H; y += 30) line(c, [0, y, W, y], 0x5a3320, 2.5, 0.7);
    rr(c, -20, fy - 4, W + 40, 13, 6, PAL.woodD);
    for (const [x0, x1] of [[-12, a.x0 - 26], [a.x1 + 26, W + 12]] as number[][]) {
      for (let x = x0 + 10; x < x1 - 8; x += 31) rr(c, x, fy - 66, 14, 68, 6, PAL.wood);
      rr(c, x0, fy - 76, x1 - x0, 17, 7, PAL.woodD);
      c.fillStyle = '#fff'; c.beginPath(); c.roundRect(x0, fy - 84, x1 - x0, 13, 7); c.fill();
    }
    for (const x of [a.x0 - 28, a.x1 + 28]) { rr(c, x - 13, fy - 100, 26, 104, 6, PAL.woodD); ell(c, x, fy - 100, 19, 9, 0xffffff); }
  }, 0, oy, PROP_FINISH);
  spr(scene, 'shovel.stepSnow', 60, 36, (c) => {
    ell(c, 30, 23, 29, 12, 0xc4d2e6); ell(c, 28, 19, 26, 12, 0xffffff); ell(c, 40, 15, 13, 8, 0xffffff);
  });
  return key;
}

// ───────────────────────────── hill ─────────────────────────────

export const HILL = { w: 280, h: 240 };
function hillPath(c: Ctx, dir: number): void {
  // steep back side, gentle front side (toward `dir`)
  const x = (u: number) => (dir > 0 ? u : HILL.w - u);
  c.beginPath(); c.moveTo(x(6), 232);
  c.bezierCurveTo(x(18), 150, x(40), 30, x(92), 22);
  c.bezierCurveTo(x(140), 18, x(150), 110, x(196), 160);
  c.bezierCurveTo(x(226), 196, x(258), 214, x(276), 230);
  c.bezierCurveTo(x(200), 242, x(70), 242, x(6), 230);
  c.closePath();
}
export function bakeHill(scene: Phaser.Scene, dir: 1 | -1): { rough: string; smooth: string } {
  const rough = `shovel.hillR${dir}`, smooth = `shovel.hillS${dir}`;
  canvasTex(scene, rough, HILL.w, HILL.h, (c) => {
    const r = rng(3);
    hillPath(c, dir); c.fillStyle = css(0xe4ecf7); c.fill();
    c.save(); hillPath(c, dir); c.clip();
    for (let i = 0; i < 90; i++) {
      const x = r() * HILL.w, y = 20 + r() * 215, s = 9 + r() * 15;
      ell(c, x + 3, y + 5, s, s * 0.7, 0xb4c6e2); ell(c, x, y, s, s * 0.7, 0xffffff);
    }
    c.restore();
  }, 0, 0, PROP_FINISH);
  canvasTex(scene, smooth, HILL.w, HILL.h, (c) => {
    hillPath(c, dir);
    c.fillStyle = dir > 0 ? grad(c, 0, 60, HILL.w, 200, [[0, '#7f9ace'], [0.3, '#ffffff'], [0.55, '#e3ecf8'], [1, '#a3b9e0']]) : grad(c, HILL.w, 60, 0, 200, [[0, '#7f9ace'], [0.3, '#ffffff'], [0.55, '#e3ecf8'], [1, '#a3b9e0']]);
    c.fill();
    c.save(); hillPath(c, dir); c.clip();
    c.fillStyle = grad(c, 0, 130, 0, 240, [[0, 'rgba(110,138,196,0)'], [1, 'rgba(110,138,196,0.6)']]); c.fillRect(0, 0, HILL.w, HILL.h);
    // pat marks of the shovel
    for (const [u, v] of [[84, 70], [112, 120], [70, 150], [150, 170], [100, 205], [205, 205]]) { c.save(); c.translate(dir > 0 ? u : HILL.w - u, v); c.rotate(dir * 0.35); rr(c, -17, -11, 34, 22, 6, 0x9db4dc, 0.35); rr(c, -15, -8, 32, 20, 5, 0xffffff, 0.45); c.restore(); }
    c.restore();
    hillPath(c, dir); c.strokeStyle = css(0x7d96c8, 0.7); c.lineWidth = 2.5; c.stroke();
  }, 0, 0, PROP_FINISH);
  return { rough, smooth };
}

// ───────────────────────────── ice, sand, tools ─────────────────────────────

export function bakeBits(scene: Phaser.Scene): void {
  spr(scene, 'shovel.icePatch', 110, 64, (c) => {
    c.fillStyle = grad(c, 0, 0, 110, 64, [[0, '#d4f1ff'], [0.5, '#7fc0ea'], [1, '#c4e8fb']]);
    c.beginPath(); c.moveTo(8, 34); c.bezierCurveTo(4, 8, 40, 2, 58, 8); c.bezierCurveTo(92, 0, 112, 20, 102, 38); c.bezierCurveTo(98, 62, 60, 58, 48, 58); c.bezierCurveTo(24, 66, 6, 54, 8, 34); c.fill();
    line(c, [26, 30, 44, 14], 0xffffff, 5, 0.9); line(c, [38, 36, 58, 18], 0xffffff, 3, 0.8);
    line(c, [60, 48, 74, 38, 70, 28, 88, 22], 0xffffff, 1.6, 0.8);
  }, false);
  spr(scene, 'shovel.sandPatch', 110, 64, (c) => {
    const r = rng(12);
    for (let i = 0; i < 260; i++) {
      const a = r() * TAU, d = Math.sqrt(r());
      circ(c, 55 + Math.cos(a) * d * 48, 32 + Math.sin(a) * d * 26, 0.9 + r() * 1.4, [0xd2a96f, 0xb8895a, 0x8a6a44][i % 3]);
    }
  }, false);
  spr(scene, 'shovel.scoop', 90, 270, (c) => {
    rr(c, 39, 60, 12, 176, 6, 0xc08a56); rr(c, 40, 60, 4, 176, 2, 0xe0b080);
    rr(c, 22, 232, 46, 14, 7, 0x8a5a3c); rr(c, 36, 48, 18, 26, 7, 0x8f9bab);
    c.fillStyle = grad(c, 8, 0, 82, 0, [[0, '#f08a4a'], [0.5, '#ffb066'], [1, '#c8602c']]); c.beginPath(); c.moveTo(8, 8); c.lineTo(82, 8); c.lineTo(76, 56); c.quadraticCurveTo(45, 70, 14, 56); c.fill();
    rr(c, 6, 4, 78, 9, 4, 0xe4ebf2); line(c, [30, 18, 32, 50], 0x9a4520, 2.5, 0.6); line(c, [60, 18, 58, 50], 0x9a4520, 2.5, 0.6);
  });
  spr(scene, 'shovel.broom', 110, 270, (c) => {
    rr(c, 49, 60, 12, 200, 6, 0xb98552); rr(c, 50, 60, 4, 200, 2, 0xd8a774);
    for (let i = -7; i <= 7; i++) line(c, [55 + i * 2.2, 72, 55 + i * 6.4, 8 + Math.abs(i) * 0.9], i % 2 ? 0xc99a4a : 0xe2ba68, 5);
    rr(c, 38, 58, 34, 9, 4, PAL.red); rr(c, 40, 72, 30, 8, 4, 0x8a5a3c);
  });
  spr(scene, 'shovel.water', 90, 90, (c) => {
    c.fillStyle = grad(c, 12, 0, 78, 0, [[0, '#5a6a8a'], [0.4, '#c4d2e8'], [1, '#4a5878']]); c.beginPath(); c.moveTo(12, 24); c.lineTo(78, 24); c.lineTo(70, 86); c.lineTo(20, 86); c.fill();
    ell(c, 45, 24, 33, 8, 0x2f7cc4); ell(c, 40, 22, 18, 3, 0xa8dcff);
    c.strokeStyle = '#3a4058'; c.lineWidth = 3; c.beginPath(); c.arc(45, 26, 34, Math.PI * 1.05, Math.PI * 1.95); c.stroke();
  });
  spr(scene, 'shovel.disc', 60, 22, (c) => { ell(c, 30, 12, 28, 9, 0xb02a36); ell(c, 30, 9, 28, 8, FOCAL.ornamentRed); ell(c, 24, 7, 16, 3, 0xff9a9a, 0.7); });
  canvasTex(scene, 'shovel.blob', 96, 72, (c) => {
    // soft lumpy snowfall stamp
    const r = rng(8);
    for (let i = 0; i < 26; i++) {
      const a = r() * TAU, d = Math.sqrt(r()), x = 48 + Math.cos(a) * d * 28, y = 36 + Math.sin(a) * d * 20, q = 12 + r() * 6;
      const g = c.createRadialGradient(x, y, 0, x, y, q);
      g.addColorStop(0, 'rgba(255,255,255,0.75)'); g.addColorStop(0.5, 'rgba(255,255,255,0.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g; c.fillRect(x - q, y - q, q * 2, q * 2);
    }
  });
  spr(scene, 'shovel.toy', 50, 64, (c) => {
    // a little nesting doll
    ell(c, 25, 42, 19, 21, 0xd8434e); circ(c, 25, 18, 14, 0xf2c14e); circ(c, 25, 20, 9, 0xffdcc0);
    ell(c, 25, 45, 11, 13, 0xfff0d0); circ(c, 25, 43, 4, 0xe0533d); circ(c, 20, 49, 2.4, 0x3f8f5f); circ(c, 30, 49, 2.4, 0x3f8f5f);
    circ(c, 22, 20, 1.2, 0x1d2333); circ(c, 28, 20, 1.2, 0x1d2333); circ(c, 19.5, 23, 2, 0xf0908a, 0.7); circ(c, 30.5, 23, 2, 0xf0908a, 0.7);
  });
  spr(scene, 'shovel.paper', 70, 54, (c) => {
    c.save(); c.translate(35, 28); c.rotate(-0.12);
    rr(c, -30, -20, 60, 40, 3, 0xd9d2c0); rr(c, -30, -22, 57, 39, 3, 0xf6f1e4);
    rr(c, -26, -18, 49, 8, 1, 0x3a4058); rr(c, -26, -6, 20, 16, 1, 0x9aa6b8);
    for (let i = 0; i < 5; i++) rr(c, -2, -6 + i * 4, 25, 1.8, 0.5, 0x7a7f8c);
    c.restore();
  });
}

// ───────────────────────────── the dog and grandpa ─────────────────────────────

export function bakeFriends(scene: Phaser.Scene): void {
  const dog = (key: string, pose: 0 | 1 | 2) => spr(scene, key, 110, 92, (c) => {
    // faces right; 0/1 = trot frames, 2 = digging (front down, tail up)
    const F = 0xd98f4e, L = 0xf0b878, D = 0x9c5c30, dy = pose === 2 ? 14 : 0;
    ell(c, 52, 87, 36, 4.5, 0x2a3a70, 0.28);
    const legs: number[][] = pose === 0 ? [[28, 34], [38, 32], [66, 72], [74, 70]] : pose === 1 ? [[28, 22], [38, 44], [66, 60], [74, 82]] : [[28, 28], [38, 40], [72, 88], [78, 94]];
    legs.forEach(([a, b], i) => line(c, [a, 62 + (i > 1 ? dy * 0.4 : 0), b, 84], i % 2 ? D : F, 8));
    c.save(); c.translate(50, 58); c.rotate(pose === 2 ? 0.28 : 0); ell(c, 0, 0, 31, 17, F); ell(c, 2, 7, 25, 9, L); c.restore();
    c.strokeStyle = css(F); c.lineWidth = 10; c.lineCap = 'round'; c.beginPath(); c.arc(18, 38 - dy * 0.5, 11, 0.5, Math.PI * 1.75); c.stroke(); circ(c, 25, 32 - dy * 0.5, 5, 0xfff0dc);
    const hx = 82, hy = 38 + dy;
    circ(c, hx, hy, 18, F); ell(c, hx + 8, hy + 7, 13, 10, 0xfff0dc);
    poly(c, [hx - 14, hy - 10, hx - 9, hy - 29, hx - 1, hy - 14], D); poly(c, [hx + 3, hy - 16, hx + 12, hy - 28, hx + 14, hy - 9], D);
    ell(c, hx + 18, hy + 3, 4.6, 3.6, 0x1d2333); circ(c, hx + 4, hy - 3, 2.6, 0x1d2333); circ(c, hx + 4.8, hy - 4, 0.9, 0xffffff);
    line(c, [hx + 8, hy + 12, hx + 15, hy + 11], 0x6a3020, 2); ell(c, hx + 11, hy + 15, 4, 5, 0xf07a86);
    c.save(); c.translate(hx - 11, hy + 15); c.rotate(-0.4); rr(c, -9, -5, 24, 9, 4, PAL.red); poly(c, [-6, 2, -16, 16, -2, 14], PAL.red); c.restore();
  });
  dog('shovel.dog0', 0); dog('shovel.dog1', 1); dog('shovel.dog2', 2);
  spr(scene, 'shovel.grandpa', 150, 170, (c) => {
    c.fillStyle = grad(c, 0, 100, 0, 170, [[0, '#6f7f4a'], [1, '#3f4c30']]); c.beginPath(); c.moveTo(12, 170); c.bezierCurveTo(14, 104, 128, 104, 134, 170); c.fill();
    rr(c, 34, 104, 78, 18, 9, 0x8a4a3a);
    ell(c, 73, 72, 36, 38, 0xf2c3a0); circ(c, 48, 82, 7, 0xe89a88, 0.6); circ(c, 98, 82, 7, 0xe89a88, 0.6);
    ell(c, 73, 104, 32, 20, 0xf4f6fb); ell(c, 58, 90, 19, 7.5, 0xffffff, 1, 0.22); ell(c, 88, 90, 19, 7.5, 0xffffff, 1, -0.22);
    ell(c, 73, 80, 9, 8, 0xe58a78);
    for (const x of [58, 88]) { circ(c, x, 68, 3, 0x2a2a3a); line(c, [x - 8, 58, x + 8, 58], 0xf4f6fb, 4); }
    c.fillStyle = css(0x5c6b7c); c.beginPath(); c.moveTo(34, 50); c.bezierCurveTo(32, 8, 114, 8, 112, 50); c.fill();
    rr(c, 30, 40, 86, 17, 8, 0xc9b8a2); rr(c, 24, 48, 16, 40, 8, 0xc9b8a2); rr(c, 106, 48, 16, 40, 8, 0xc9b8a2);
    // tea glass in a podstakannik, held up
    rr(c, 100, 116, 34, 30, 6, 0xb8c2d0); rr(c, 103, 104, 28, 20, 4, 0xc8682a); rr(c, 103, 104, 28, 5, 2, 0xffd9a0, 0.8);
    c.strokeStyle = css(0xb8c2d0); c.lineWidth = 4; c.beginPath(); c.arc(137, 130, 8, -1.4, 1.4); c.stroke();
    ell(c, 108, 146, 17, 12, 0x3f6fb0);
  });
}
