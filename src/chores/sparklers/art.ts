import type Phaser from 'phaser';
import { GROUND_FINISH, PROP_FINISH, finishTex } from '../../scenes/map/canvas';
import type { FinishOpts } from '../../core/look';
import { H, W } from '../../core/style';

/**
 * SPARKLERS art — flat rounded shapes painted ONCE with canvas 2D into textures (key prefix `sparklers.`).
 * Scenery is painted in world coordinates at RES× and shown with setScale(1 / RES).
 */
export const RES = 2;
type Ctx = CanvasRenderingContext2D;

/** Full-width layers (field, yard) are shown 1:1 on the 720-px-wide backing store: 1× looks the same as 2×. */
export const BG_RES = 1;

export function paint(scene: Phaser.Scene, key: string, x0: number, y0: number, w: number, h: number, draw: (c: Ctx) => void, res: number = RES, finish?: FinishOpts): string {
  if (scene.textures.exists(key)) return key;
  const ct = scene.textures.createCanvas(key, Math.ceil(w * res), Math.ceil(h * res));
  if (!ct) return key;
  const c = ct.getContext();
  c.setTransform(res, 0, 0, res, -x0 * res, -y0 * res);
  draw(c);
  c.setTransform(1, 0, 0, 1, 0, 0);
  ct.refresh();
  if (finish) finishTex(scene, key, finish);
  return key;
}

const css = (n: number, a = 1) => `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
const rr = (c: Ctx, x: number, y: number, w: number, h: number, r: number, col: string) => {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  c.fillStyle = col;
  c.beginPath();
  c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); c.fill();
};
const ell = (c: Ctx, x: number, y: number, rx: number, ry: number, col: string, rot = 0) => {
  c.fillStyle = col; c.beginPath(); c.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, Math.PI * 2); c.fill();
};
const poly = (c: Ctx, pts: number[], col: string) => {
  c.fillStyle = col; c.beginPath(); c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.closePath(); c.fill();
};

const SNOW = '#f4f7fb', SNOW_SH = '#d0daec';
const LOG = ['#94603f', '#875838'], LOG_HI = '#ac7750', LOG_D = '#6a4129';
const PINE = '#2a5e48', PINE_HI = '#3a7458';

// ═════════════════════════════════════ geometry ═════════════════════════════════════

export interface Geo {
  /** fence base / ground line of the yard */
  groundY: number;
  houseBase: number;
  houseTop: number;
  window: { x: number; y: number; w: number; h: number };
  /** fir bases (behind the fence) */
  firs: { x: number; by: number; s: number }[];
  kid: { x: number; y: number; scale: number };
  box: { x: number; y: number };
  table: { x: number; y: number };
}

export function geo(): Geo {
  const groundY = Math.round(H * 0.655);
  const houseBase = groundY + 64;
  const houseTop = houseBase - 360;
  const kidScale = H < 1250 ? 0.6 : H < 1450 ? 0.66 : 0.72;
  return {
    groundY, houseBase, houseTop,
    window: { x: 74, y: houseBase - 200, w: 84, h: 104 },
    firs: [{ x: 590, by: groundY - 4, s: 1.05 }, { x: 690, by: groundY + 6, s: 0.8 }, { x: 470, by: groundY - 10, s: 0.6 }],
    kid: { x: 118, y: H - 40, scale: kidScale },
    box: { x: 318, y: H - 62 },
    table: { x: 572, y: H - 46 },
  };
}

// ═════════════════════════════════════ scenery ═════════════════════════════════════

function fir(c: Ctx, cx: number, by: number, s: number): void {
  rr(c, cx - 7 * s, by - 26 * s, 14 * s, 28 * s, 3, '#5e3b27');
  const tiers: [number, number, number][] = [[0, 150, 92], [-62, 122, 86], [-118, 90, 76], [-166, 58, 62]];
  for (const [dy, w, h] of tiers) {
    const y = by - 18 * s + dy * s;
    poly(c, [cx - (w / 2) * s, y, cx, y - h * s, cx + (w / 2) * s, y], PINE);
    poly(c, [cx - (w / 2) * s + 6, y - 2, cx - 3, y - h * s + 8, cx - 3, y - 2], PINE_HI);
    ell(c, cx - (w / 9) * s, y - 4 * s, w * 0.34 * s, 7 * s, SNOW);
    ell(c, cx + (w / 4) * s, y - 2 * s, w * 0.15 * s, 5.5 * s, SNOW);
  }
  ell(c, cx, by - 18 * s - 226 * s, 7 * s, 5 * s, SNOW);
}

/** Bulb positions on a fir (relative to its base), for the twinkling lights. */
export function firBulbs(cx: number, by: number, s: number): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  const rows: [number, number, number][] = [[-30, 60, 4], [-88, 48, 3], [-142, 34, 3], [-190, 18, 2]];
  rows.forEach(([dy, half, n], r) => {
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0.5 : i / (n - 1);
      const x = cx + (-half + t * half * 2) * s + ((r % 2) * 6 - 3) * s;
      out.push({ x, y: by + (dy - 18 + Math.abs(t - 0.5) * -10) * s });
    }
  });
  return out;
}

function fence(c: Ctx, x0: number, x1: number, y: number): void {
  const wood = '#a8744e', woodD = '#7a4f33', woodHi = '#c08a5e';
  rr(c, x0, y - 50, x1 - x0, 9, 4, woodD);
  rr(c, x0, y - 22, x1 - x0, 9, 4, woodD);
  for (let x = x0 + 6; x < x1; x += 24) {
    poly(c, [x, y + 4, x, y - 58, x + 7, y - 66, x + 14, y - 58, x + 14, y + 4], wood);
    rr(c, x + 2, y - 56, 4, 56, 2, woodHi);
    ell(c, x + 7, y - 64, 8, 4.5, SNOW);
  }
  for (let x = x0 + 70; x < x1; x += 144) {
    rr(c, x - 7, y - 78, 18, 84, 5, woodD);
    ell(c, x + 2, y - 79, 12, 7, SNOW);
  }
  for (let x = x0; x <= x1 + 20; x += 30) ell(c, x, y + 3 + ((x / 30) % 2) * 3, 22, 10, SNOW);
}

function houseCorner(c: Ctx, g: Geo): void {
  const hb = g.houseBase, top = g.houseTop, cx = 176;
  for (let y = hb - 28, i = 0; y > top; y -= 28, i++) {
    rr(c, -24, y, cx + 14, 28, 13, LOG[i % 2]);
    rr(c, -24, y + 4, cx + 8, 6, 3, LOG_HI);
    rr(c, -24, y + 21, cx + 14, 6, 3, LOG_D);
  }
  for (let y = hb - 14; y > top; y -= 28) {
    ell(c, cx, y, 18, 14, LOG_D);
    ell(c, cx - 1, y - 1, 16, 12.5, '#d9a36c');
    ell(c, cx - 1, y - 1, 10, 7.5, '#c48a55');
    ell(c, cx - 1, y - 1, 3.5, 2.8, '#ae7442');
  }
  // window with a carved frame
  const w = g.window, wx = w.x - w.w / 2, wy = w.y - w.h / 2;
  const cream = '#f2ede2', blue = '#3c6fae';
  rr(c, wx - 18, wy - 14, w.w + 36, w.h + 32, 8, cream);
  poly(c, [wx - 26, wy - 10, w.x - 22, wy - 40, w.x, wy - 56, w.x + 22, wy - 40, wx + w.w + 26, wy - 10], cream);
  poly(c, [wx - 12, wy - 15, w.x - 16, wy - 36, w.x, wy - 46, w.x + 16, wy - 36, wx + w.w + 12, wy - 15], blue);
  ell(c, w.x, wy - 28, 7, 7, cream);
  ell(c, w.x, wy - 28, 3.5, 3.5, '#d8434e');
  for (let y = wy + 12; y < wy + w.h; y += 20) { ell(c, wx - 22, y, 4.5, 6.5, cream); ell(c, wx + w.w + 22, y, 4.5, 6.5, cream); }
  rr(c, wx - 4, wy - 4, w.w + 8, w.h + 8, 6, blue);
  rr(c, wx, wy, w.w, w.h, 4, '#2d3550'); // panes are drawn warm on top (separate texture)
  rr(c, wx - 26, wy + w.h + 12, w.w + 52, 12, 5, '#e4ddd0');
  ell(c, w.x, wy + w.h + 10, w.w / 2 + 26, 8, SNOW);
  ell(c, w.x + 18, wy + w.h + 5, 20, 7, SNOW);
  // roof eave
  poly(c, [-30, top - 34, cx + 62, top + 8, cx + 62, top + 24, -30, top - 6], '#5e3b27');
  poly(c, [-30, top - 48, cx + 70, top - 2, cx + 64, top + 12, -30, top - 32], SNOW);
  ell(c, cx + 54, top + 5, 22, 11, SNOW);
  for (let x = 6; x < cx + 54; x += 24) ell(c, x, top - 24 + x * 0.25, 16, 9, SNOW);
  for (let x = 14, i = 0; x < cx + 50; x += 19, i++) {
    const l = 9 + ((i * 7) % 4) * 6, yy = top + 6 + x * 0.22;
    poly(c, [x - 4, yy, x + 4, yy, x, yy + l], '#dceaf6');
  }
  // the garland wire under the eave (bulbs are separate glowing sprites)
  c.strokeStyle = '#3a3f4f'; c.lineWidth = 2; c.beginPath();
  const pts = eaveBulbs(g);
  c.moveTo(-10, pts[0].y - 8);
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[i + 1];
    c.lineTo(p.x, p.y - 4);
    if (q) c.quadraticCurveTo((p.x + q.x) / 2, Math.max(p.y, q.y) + 6, q.x, q.y - 4);
  }
  c.stroke();
  // drift against the wall
  ell(c, cx * 0.5, hb + 4, cx * 0.85, 20, SNOW_SH);
  ell(c, cx * 0.45, hb, cx * 0.78, 16, SNOW);
  ell(c, cx + 8, hb + 2, 32, 12, SNOW);
}

/** Garland bulbs under the eave. */
export function eaveBulbs(g: Geo): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  for (let i = 0; i < 7; i++) { const x = 6 + i * 32; out.push({ x, y: g.houseTop + 30 + x * 0.24 + (i % 2) * 6 }); }
  return out;
}

/** Scenery behind the play area: firs + fence + house corner (one texture, tinted per phase by the scene). */
export function paintYard(scene: Phaser.Scene, g: Geo): { key: string; y0: number } {
  const y0 = g.houseTop - 60, y1 = g.houseBase + 40;
  const key = paint(scene, `sparklers.yard.${H}`, 0, y0, W, y1 - y0, (c) => {
    for (const f of [...g.firs].sort((a, b) => a.s - b.s)) fir(c, f.x, f.by, f.s);
    fence(c, 150, W + 10, g.groundY);
    houseCorner(c, g);
  }, BG_RES, PROP_FINISH);
  return { key, y0 };
}

export function paintWindow(scene: Phaser.Scene, g: Geo): string {
  const w = g.window;
  return paint(scene, 'sparklers.window', 0, 0, w.w, w.h, (c) => {
    rr(c, 0, 0, w.w, w.h, 4, '#ffcf7a');
    ell(c, w.w * 0.5, w.h * 0.72, w.w * 0.55, w.h * 0.36, '#ffb257');
    rr(c, w.w / 2 - 3, 0, 6, w.h, 2, '#3c6fae');
    rr(c, 0, w.h * 0.42 - 3, w.w, 6, 2, '#3c6fae');
    // a paper snowflake on the glass
    c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = 2; c.lineCap = 'round';
    const sx = w.w * 0.26, sy = w.h * 0.22;
    for (let k = 0; k < 3; k++) {
      const a = (k * Math.PI) / 3;
      c.beginPath(); c.moveTo(sx - Math.cos(a) * 10, sy - Math.sin(a) * 10); c.lineTo(sx + Math.cos(a) * 10, sy + Math.sin(a) * 10); c.stroke();
    }
  });
}

/** Snow field from the fence down. White, tinted by the scene. */
export function paintField(scene: Phaser.Scene, g: Geo): { key: string; y0: number } {
  const y0 = g.groundY - 16;
  const key = paint(scene, `sparklers.field.${H}`, 0, y0, W, H - y0, (c) => {
    c.fillStyle = '#ffffff';
    c.beginPath(); c.moveTo(0, y0 + 12);
    for (let x = 0; x <= W; x += 30) c.lineTo(x, y0 + 10 - 5 * Math.sin(x * 0.03));
    c.lineTo(W, H); c.lineTo(0, H); c.closePath(); c.fill();
    const band = (y: number, h: number, a: number) => {
      const gr = c.createLinearGradient(0, y - h, 0, y + h);
      gr.addColorStop(0, 'rgba(170,184,222,0)'); gr.addColorStop(0.5, `rgba(170,184,222,${a})`); gr.addColorStop(1, 'rgba(170,184,222,0)');
      c.fillStyle = gr; c.fillRect(0, y - h, W, 2 * h);
    };
    band(g.groundY + 18, 22, 0.5);
    band(H * 0.8, 120, 0.18);
    const mound = (x: number, y: number, rx: number, ry: number) => {
      ell(c, x + 6, y + 4, rx, ry, css(0xaab8de, 0.4));
      ell(c, x, y, rx, ry, '#ffffff');
    };
    mound(360, g.groundY + 70, 160, 16);
    mound(640, g.groundY + 110, 120, 14);
    mound(250, H - 30, 220, 26);
  }, BG_RES, GROUND_FINISH);
  return { key, y0 };
}

// ═════════════════════════════════════ props ═════════════════════════════════════

/** Sparkler parts, drawn in local coords: grip at (0,0), the stick points up (−y). */
export const STICK = { grip: 0, wireTop: -236, coatBottom: -58, coatLen: 166 } as const;

export function paintProps(scene: Phaser.Scene): void {
  // bare wire (handle end at the bottom) — 8 × 250, origin (0.5, top) at y = wireTop
  paint(scene, 'sparklers.wire', 0, 0, 8, 250, (c) => {
    rr(c, 2.5, 0, 3, 250, 1.5, '#9aa2b2');
    rr(c, 3.5, 0, 1, 250, 0.5, '#c8ced8');
    rr(c, 2, 196, 4, 50, 2, '#7f8797');
  });
  // gray coating (the part that burns) — origin bottom
  paint(scene, 'sparklers.coat', 0, 0, 14, STICK.coatLen, (c) => {
    rr(c, 1, 0, 12, STICK.coatLen, 6, '#5f5a66');
    rr(c, 3, 3, 4, STICK.coatLen - 6, 2, '#857f8c');
    for (let y = 10; y < STICK.coatLen - 6; y += 14) rr(c, 2, y, 10, 2, 1, '#524d58');
  });
  // red mitten holding the stick (fist seen from the side), centred on the grip
  paint(scene, 'sparklers.mitt', 0, 0, 72, 84, (c) => {
    rr(c, 10, 52, 52, 26, 12, '#f4f7fb');
    rr(c, 14, 56, 44, 6, 3, '#d9e2ef');
    rr(c, 8, 8, 56, 52, 24, '#c9363f');
    rr(c, 10, 8, 52, 46, 22, '#d8434e');
    ell(c, 14, 30, 11, 15, '#c9363f', -0.3);
    ell(c, 15, 28, 9, 12, '#e35c66', -0.3);
    rr(c, 22, 14, 30, 7, 4, '#e87079');
    // snowflake embroidery
    c.strokeStyle = '#f4f7fb'; c.lineWidth = 2.2; c.lineCap = 'round';
    for (let k = 0; k < 3; k++) {
      const a = (k * Math.PI) / 3;
      c.beginPath(); c.moveTo(40 - Math.cos(a) * 8, 34 - Math.sin(a) * 8); c.lineTo(40 + Math.cos(a) * 8, 34 + Math.sin(a) * 8); c.stroke();
    }
  });
  // box of sparklers (open top), 150 × 92, origin bottom-centre
  paint(scene, 'sparklers.box', 0, 0, 150, 92, (c) => {
    ell(c, 75, 86, 74, 7, 'rgba(60,70,110,0.35)');
    rr(c, 6, 18, 138, 68, 10, '#2f5fa8');
    rr(c, 6, 18, 138, 14, 7, '#3e74c4');
    rr(c, 6, 46, 138, 18, 0, '#d8434e');
    rr(c, 6, 50, 138, 3, 0, '#f2c14e');
    rr(c, 6, 58, 138, 3, 0, '#f2c14e');
    // tiny gold stars
    const star = (x: number, y: number, r: number) => {
      c.fillStyle = '#f2c14e'; c.beginPath();
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rad = i % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad); }
      c.closePath(); c.fill();
    };
    star(30, 36, 7); star(118, 38, 6); star(76, 74, 7); star(30, 74, 5); star(120, 74, 5);
    rr(c, 2, 12, 146, 10, 5, '#24498a');
    // snow cap on the lid edge
    ell(c, 30, 14, 22, 5, SNOW); ell(c, 120, 13, 18, 4, SNOW);
  });
  // a sparkler stick standing in the box (unlit), 10 × 120, origin bottom
  paint(scene, 'sparklers.boxStick', 0, 0, 12, 128, (c) => {
    rr(c, 4.5, 0, 3, 128, 1.5, '#9aa2b2');
    rr(c, 1, 6, 10, 86, 5, '#5f5a66');
    rr(c, 3, 8, 3, 82, 1.5, '#857f8c');
  });
  // little round table with a checked cloth, 210 × 130, origin bottom-centre
  paint(scene, 'sparklers.table', 0, 0, 210, 130, (c) => {
    ell(c, 105, 124, 92, 8, 'rgba(60,70,110,0.35)');
    rr(c, 40, 40, 12, 86, 5, '#6f4329');
    rr(c, 158, 40, 12, 86, 5, '#6f4329');
    rr(c, 99, 40, 12, 84, 5, '#5e3b27');
    ell(c, 105, 36, 100, 22, '#8a5a3c');
    ell(c, 105, 32, 100, 22, '#b07a52');
    // cloth
    c.fillStyle = '#d8434e';
    c.beginPath(); c.ellipse(105, 30, 92, 18, 0, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.moveTo(13, 30); c.lineTo(22, 66); c.quadraticCurveTo(105, 84, 188, 66); c.lineTo(197, 30); c.closePath(); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.85)';
    for (let x = 30; x < 190; x += 26) for (let y = 34; y < 70; y += 18) if (((x + y) / 2) % 2 < 1) c.fillRect(x, y, 10, 8);
    ell(c, 105, 30, 92, 18, '#e35c66');
    ell(c, 80, 26, 50, 8, 'rgba(255,255,255,0.25)');
    for (let x = 26; x < 190; x += 16) ell(c, x, 66 + Math.sin(((x - 26) / 164) * Math.PI) * 10, 6, 4, '#f4f7fb');
    // snow on the table edge
    ell(c, 160, 18, 26, 5, SNOW);
  });
  // party poppers (хлопушки): 3 color schemes × closed / open
  const looks: [string, string, string][] = [['#d8434e', '#f2c14e', '#fff3c4'], ['#3c6fae', '#cfd8e6', '#f2c14e'], ['#2f8a62', '#f2c14e', '#ffd2dc']];
  looks.forEach(([a, b, frill], i) => {
    for (const open of [false, true]) {
      paint(scene, `sparklers.popper${i}${open ? 'o' : ''}`, 0, 0, 56, 120, (c) => {
        // tube body with diagonal stripes
        rr(c, 12, 30, 32, 76, 8, a);
        c.save(); c.beginPath(); c.rect(12, 30, 32, 76); c.clip();
        c.fillStyle = b;
        for (let y = 10; y < 120; y += 18) { c.beginPath(); c.moveTo(12, y); c.lineTo(44, y - 14); c.lineTo(44, y - 7); c.lineTo(12, y + 7); c.closePath(); c.fill(); }
        c.restore();
        rr(c, 14, 32, 6, 70, 3, 'rgba(255,255,255,0.28)');
        // bottom twist + string
        poly(c, [14, 106, 42, 106, 34, 112, 22, 112], a);
        c.strokeStyle = '#f4f7fb'; c.lineWidth = 2; c.beginPath(); c.moveTo(28, 112); c.quadraticCurveTo(36, 118, 30, 120); c.stroke();
        if (!open) {
          // paper frill top
          poly(c, [12, 32, 44, 32, 40, 22, 16, 22], frill);
          for (let x = 14; x <= 42; x += 7) poly(c, [x - 4, 23, x + 4, 23, x, 6 + ((x / 7) % 2) * 5], frill);
          rr(c, 10, 28, 36, 6, 3, b);
        } else {
          ell(c, 28, 31, 15, 4.5, '#2d3550');
          rr(c, 10, 28, 36, 5, 3, b);
        }
      });
    }
  });
}
