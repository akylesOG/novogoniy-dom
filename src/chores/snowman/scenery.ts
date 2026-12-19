import Phaser from 'phaser';
import type { DayPhase } from '../../core/clock';
import { FOCAL, H, PALETTES, W, lerpColor } from '../../core/style';
import { EXTERIOR_TINT } from '../../scenes/hub/paint';
import { groundTint } from '../../scenes/hub/yard';
import { addLightSpill } from '../../core/look';
import { GROUND_FINISH, PROP_FINISH } from '../../scenes/map/canvas';
import { css, paint } from './art';

/**
 * The snowy patch by the fence: field (white, tinted per phase), and ONE baked texture with the house corner,
 * fence, birch and firs (natural colors × EXTERIOR_TINT). Warm window panes + glow are separate, untinted.
 */
type Ctx = CanvasRenderingContext2D;

export interface YardGeo { fenceY: number; houseBase: number; window: { x: number; y: number; w: number; h: number } }

export function yardGeo(): YardGeo {
  const fenceY = Math.round(H * 0.355);
  const houseBase = fenceY + 96;
  return { fenceY, houseBase, window: { x: 70, y: houseBase - 196, w: 92, h: 112 } };
}

const rr = (c: Ctx, x: number, y: number, w: number, h: number, r: number, col: string) => {
  r = Math.min(r, w / 2, h / 2);
  c.fillStyle = col;
  c.beginPath();
  c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); c.fill();
};
const ell = (c: Ctx, x: number, y: number, rx: number, ry: number, col: string, rot = 0) => {
  c.fillStyle = col; c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); c.fill();
};
const poly = (c: Ctx, pts: number[], col: string) => {
  c.fillStyle = col; c.beginPath(); c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.closePath(); c.fill();
};
const SNOW = '#f4f7fb', SNOW_SH = '#d3dcee';

function fir(c: Ctx, cx: number, by: number, s: number): void {
  rr(c, cx - 7 * s, by - 26 * s, 14 * s, 28 * s, 3, '#5e3b27');
  const tiers: [number, number, number][] = [[0, 150, 92], [-62, 120, 86], [-118, 88, 76], [-166, 56, 62]];
  for (const [dy, w, h] of tiers) {
    const y = by - 18 * s + dy * s;
    poly(c, [cx - (w / 2) * s, y, cx, y - h * s, cx + (w / 2) * s, y], '#2a5e48');
    poly(c, [cx - (w / 2) * s + 6, y - 2, cx - 3, y - h * s + 8, cx - 3, y - 2], '#3a7458');
    ell(c, cx - (w / 10) * s, y - 4 * s, w * 0.36 * s, 8 * s, SNOW);
    ell(c, cx + (w / 4) * s, y - 2 * s, w * 0.16 * s, 6 * s, SNOW);
  }
  ell(c, cx, by - 18 * s - 226 * s, 8 * s, 6 * s, SNOW);
}

function birch(c: Ctx, cx: number, by: number, h: number): void {
  c.lineCap = 'round';
  // thin branches (behind trunk)
  const br = (x: number, y: number, a: number, l: number, w: number) => {
    c.strokeStyle = '#6a5a5a'; c.lineWidth = w; c.beginPath(); c.moveTo(x, y);
    const ex = x + Math.cos(a) * l, ey = y + Math.sin(a) * l;
    c.quadraticCurveTo(x + Math.cos(a) * l * 0.5, y + Math.sin(a) * l * 0.5 - 8, ex, ey); c.stroke();
    // drooping twigs
    c.lineWidth = 1.4;
    for (let k = 0.45; k <= 1; k += 0.18) {
      const px = x + Math.cos(a) * l * k, py = y + Math.sin(a) * l * k;
      c.beginPath(); c.moveTo(px, py); c.quadraticCurveTo(px + 4, py + 14, px + 2, py + 30); c.stroke();
    }
    ell(c, x + Math.cos(a) * l * 0.55, y + Math.sin(a) * l * 0.55 - 3, 10, 2.6, SNOW, a);
  };
  br(cx, by - h * 0.62, -2.5, 90, 3.5);
  br(cx, by - h * 0.7, -0.7, 96, 3.5);
  br(cx, by - h * 0.82, -2.2, 70, 3);
  br(cx, by - h * 0.86, -0.9, 74, 3);
  br(cx, by - h * 0.5, -0.35, 70, 3);
  br(cx, by - h * 0.95, -1.9, 50, 2.4);
  // trunk
  poly(c, [cx - 9, by, cx - 3, by - h, cx + 3, by - h, cx + 9, by], '#f1eee8');
  poly(c, [cx + 2, by, cx + 1, by - h, cx + 3, by - h, cx + 9, by], '#d7d2ca');
  // black marks
  for (let i = 0; i < 14; i++) {
    const y = by - 16 - i * (h / 15), w = 9 - (i / 14) * 5;
    rr(c, cx - w + ((i * 7) % 5) - 2, y, w * (0.8 + ((i * 3) % 4) * 0.12), 3.2, 1.6, '#3a3434');
  }
}

function fence(c: Ctx, x0: number, x1: number, y: number): void {
  const wood = '#a8744e', woodD = '#7a4f33', woodHi = '#c08a5e';
  rr(c, x0, y - 52, x1 - x0, 9, 4, woodD);
  rr(c, x0, y - 22, x1 - x0, 9, 4, woodD);
  for (let x = x0 + 8; x < x1; x += 22) {
    poly(c, [x, y + 4, x, y - 60, x + 7, y - 68, x + 14, y - 60, x + 14, y + 4], wood);
    rr(c, x + 2, y - 58, 4, 58, 2, woodHi);
    ell(c, x + 7, y - 66, 8, 4.5, SNOW);
  }
  for (let x = x0 + 66; x < x1; x += 132) {
    rr(c, x - 7, y - 80, 18, 86, 5, woodD);
    ell(c, x + 2, y - 81, 12, 7, SNOW);
  }
  // drifts along the bottom
  for (let x = x0; x <= x1 + 20; x += 30) ell(c, x, y + 2 + ((x / 30) % 2) * 3, 22, 10, SNOW);
}

function rowanBush(c: Ctx, cx: number, by: number): void {
  c.strokeStyle = '#6a4a3a'; c.lineWidth = 3; c.lineCap = 'round';
  for (const a of [-2.3, -1.9, -1.5, -1.2, -0.85]) {
    c.beginPath(); c.moveTo(cx, by); c.lineTo(cx + Math.cos(a) * 54, by + Math.sin(a) * 54); c.stroke();
  }
  for (const [x, y] of [[-30, -38], [-12, -50], [10, -48], [26, -36], [-22, -24], [18, -24]]) {
    for (let k = 0; k < 4; k++) ell(c, cx + x + (k % 2) * 5, by + y + Math.floor(k / 2) * 5, 3.4, 3.4, '#d8434e');
  }
  ell(c, cx, by - 2, 40, 10, SNOW);
}

function houseCorner(c: Ctx, g: YardGeo): void {
  const hb = g.houseBase, top = hb - 330, cx = 168;
  const logs = ['#9b6442', '#8a5a3c'];
  // log wall
  for (let y = hb - 26, i = 0; y > top; y -= 26, i++) {
    rr(c, -20, y, cx + 10, 26, 12, logs[i % 2]);
    rr(c, -20, y + 3, cx + 6, 6, 3, '#b07a52');
    rr(c, -20, y + 20, cx + 10, 6, 3, '#6f4329');
  }
  // corner log ends
  for (let y = hb - 13, i = 0; y > top; y -= 26, i++) {
    ell(c, cx, y, 17, 13.5, '#6f4329');
    ell(c, cx - 1, y - 1, 15, 12, '#d9a36c');
    ell(c, cx - 1, y - 1, 9, 7, '#c48a55');
    ell(c, cx - 1, y - 1, 3.5, 2.8, '#ae7442');
  }
  // window with carved frame (наличник)
  const w = g.window, wx = w.x - w.w / 2, wy = w.y - w.h / 2;
  rr(c, wx - 16, wy - 14, w.w + 32, w.h + 34, 8, '#f3efe6');
  // kokoshnik top
  poly(c, [wx - 24, wy - 12, w.x, wy - 52, wx + w.w + 24, wy - 12], '#f3efe6');
  poly(c, [wx - 12, wy - 16, w.x, wy - 42, wx + w.w + 12, wy - 16], '#3f78b8');
  ell(c, w.x, wy - 26, 8, 8, '#f3efe6');
  ell(c, w.x, wy - 26, 4, 4, '#d8434e');
  // carved drops along the sides
  for (let y = wy + 10; y < wy + w.h; y += 22) {
    ell(c, wx - 20, y, 5, 7, '#f3efe6');
    ell(c, wx + w.w + 20, y, 5, 7, '#f3efe6');
  }
  rr(c, wx - 4, wy - 4, w.w + 8, w.h + 8, 6, '#3f78b8');
  rr(c, wx, wy, w.w, w.h, 4, '#34425e');
  // sill with snow
  rr(c, wx - 26, wy + w.h + 12, w.w + 52, 12, 5, '#e6e0d4');
  ell(c, w.x, wy + w.h + 10, w.w / 2 + 26, 8, SNOW);
  ell(c, w.x - 20, wy + w.h + 6, 22, 7, SNOW);
  // roof eave above
  poly(c, [-30, top - 30, cx + 58, top + 8, cx + 58, top + 22, -30, top - 4], '#5e3b27');
  poly(c, [-30, top - 44, cx + 66, top - 2, cx + 60, top + 10, -30, top - 30], SNOW);
  ell(c, cx + 50, top + 4, 22, 11, SNOW);
  for (let x = 6; x < cx + 50; x += 24) ell(c, x, top - 22 + x * 0.24, 16, 9, SNOW);
  // icicles
  for (let x = 12, i = 0; x < cx + 50; x += 18, i++) {
    const l = 10 + ((i * 7) % 4) * 6, yy = top + 4 + x * 0.22;
    poly(c, [x - 4, yy, x + 4, yy, x, yy + l], '#dceaf6');
  }
  // drift against the wall
  ell(c, cx * 0.5, hb + 4, cx * 0.8, 20, SNOW_SH);
  ell(c, cx * 0.45, hb, cx * 0.75, 16, SNOW);
  ell(c, cx + 6, hb + 2, 30, 12, SNOW);
}

/** Static exterior art (house corner, fence, trees). Returns the images it added. */
export function addScenery(scene: Phaser.Scene, ph: DayPhase): { glows: Phaser.GameObjects.Image[]; geo: YardGeo } {
  const g = yardGeo();
  const ext = EXTERIOR_TINT[ph];
  const y0 = g.fenceY - 360, y1 = g.houseBase + 40;
  const key = `snowman.yard.${H}`;
  paint(scene, key, 0, y0, W, y1 - y0, 1, (c) => { // 1:1 on the 720-px backing store
    fir(c, 600, g.fenceY - 6, 1.05);
    birch(c, 330, g.fenceY - 2, 300);
    fir(c, 700, g.fenceY + 2, 0.8);
    fir(c, 470, g.fenceY - 10, 0.62);
    fence(c, 120, W + 10, g.fenceY);
    rowanBush(c, 250, g.fenceY + 8);
    houseCorner(c, g);
  }, PROP_FINISH);
  scene.add.image(0, y0, key).setOrigin(0).setDepth(20).setTint(ext);

  // field (white texture tinted like the hub ground)
  const fkey = `snowman.field.${H}`;
  const ft = g.fenceY - 16;
  paint(scene, fkey, 0, ft, W, H - ft, 1, (c) => {
    c.fillStyle = '#ffffff';
    c.beginPath(); c.moveTo(0, ft + 12);
    for (let x = 0; x <= W; x += 30) c.lineTo(x, ft + 10 - 5 * Math.sin(x * 0.03));
    c.lineTo(W, H); c.lineTo(0, H); c.closePath(); c.fill();
    // soft blue shading bands for depth (snow is never flat white)
    const band = (y: number, h: number, a: number) => {
      const gr = c.createLinearGradient(0, y - h, 0, y + h);
      gr.addColorStop(0, 'rgba(176,190,224,0)'); gr.addColorStop(0.5, `rgba(176,190,224,${a})`); gr.addColorStop(1, 'rgba(176,190,224,0)');
      c.fillStyle = gr; c.fillRect(0, y - h, W, 2 * h);
    };
    band(g.fenceY + 18, 22, 0.45);
    band(H * 0.62, 90, 0.12);
    band(H * 0.86, 120, 0.16);
    // gentle mounds
    const mound = (x: number, y: number, rx: number, ry: number) => {
      ell(c, x + 6, y + 4, rx, ry, css(0xb0bee0, 0.35));
      ell(c, x, y, rx, ry, '#ffffff');
      ell(c, x - rx * 0.3, y - ry * 0.35, rx * 0.4, ry * 0.25, 'rgba(255,255,255,1)');
    };
    mound(40, H * 0.58, 80, 22);
    mound(690, H * 0.5, 70, 18);
    mound(680, H * 0.74, 90, 26);
    mound(30, H * 0.78, 70, 20);
    // tiny sparkles / footprints texture
    for (let i = 0; i < 26; i++) {
      const x = (i * 263) % W, y = g.fenceY + 60 + ((i * 197) % Math.max(1, H - g.fenceY - 120));
      ell(c, x, y, 10 + (i % 3) * 4, 2.4, css(0xb0bee0, 0.28));
    }
  }, GROUND_FINISH);
  scene.add.image(0, ft, fkey).setOrigin(0).setDepth(10).setTint(groundTint(ph));

  // window: panes painted live (warm at dusk/night, sky-blue reflection in the day) + glows (ADD)
  const P = PALETTES[ph];
  const w = g.window;
  const paneKey = 'snowman.panes';
  paint(scene, paneKey, -w.w / 2, -w.h / 2, w.w, w.h, 2, (c) => {
    rr(c, -w.w / 2, -w.h / 2, w.w, w.h, 4, '#ffffff');
    c.fillStyle = 'rgba(0,0,0,0.0)';
  });
  const warm = FOCAL.warmWindow;
  const paneCol = lerpColor(0xbcd2ea, warm, Math.min(1, P.windowGlow * 1.1));
  scene.add.image(w.x, w.y, paneKey).setScale(0.5).setDepth(21).setTint(paneCol);
  // frame cross + curtains on top (tinted with the house)
  const crossKey = 'snowman.cross';
  paint(scene, crossKey, -w.w / 2, -w.h / 2, w.w, w.h, 2, (c) => {
    rr(c, -3, -w.h / 2, 6, w.h, 2, '#3f78b8');
    rr(c, -w.w / 2, -w.h * 0.12, w.w, 6, 2, '#3f78b8');
    // little curtains + paper snowflake
    poly(c, [-w.w / 2, -w.h / 2, -w.w / 2 + 26, -w.h / 2, -w.w / 2 + 8, -w.h * 0.12, -w.w / 2, -w.h * 0.12], '#f3efe6');
    poly(c, [w.w / 2, -w.h / 2, w.w / 2 - 26, -w.h / 2, w.w / 2 - 8, -w.h * 0.12, w.w / 2, -w.h * 0.12], '#f3efe6');
    c.strokeStyle = '#ffffff'; c.lineWidth = 2; c.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      c.beginPath(); c.moveTo(22, 22); c.lineTo(22 + Math.cos(a) * 11, 22 + Math.sin(a) * 11); c.stroke();
    }
  });
  scene.add.image(w.x, w.y, crossKey).setScale(0.5).setDepth(22).setTint(ext);
  const glows: Phaser.GameObjects.Image[] = [];
  if (P.windowGlow > 0.3) {
    glows.push(scene.add.image(w.x, w.y, 'glow').setTint(warm).setBlendMode(Phaser.BlendModes.ADD)
      .setScale(2.2).setAlpha(0.55 * P.windowGlow).setDepth(23));
    // warm pool of light on the snow below the window
    glows.push(scene.add.image(w.x + 30, g.houseBase + 40, 'glow').setTint(warm).setBlendMode(Phaser.BlendModes.ADD)
      .setScale(2.8, 0.8).setAlpha(0.35 * P.windowGlow).setDepth(11));
    glows.push(addLightSpill(scene, w.x + 10, g.houseBase, 240, 190, warm, 0.4 * P.windowGlow, 12));
  }
  return { glows, geo: g };
}
