import Phaser from 'phaser';
import type { DayPhase } from '../../core/clock';
import { FOCAL, W, lerpColor } from '../../core/style';
import { glowSpot, paintMasked, paintFinish } from '../../core/look';
import { bake, poly, rrect, snowflake, WINDOW_SKY, type G } from '../hub/paint';

/** Vertical layout of the shop (all relative to H and the safe-area rows). */
export interface ShopLayout {
  h: number;
  topY: number;      // top-bar pill row
  hdrTop: number;    // header art band (window + shelves)
  counterY: number;  // counter top edge
  tabsY: number;
  tabH: number;
  gridTop: number;
  gridBottom: number;
  window: { x: number; y: number; w: number; h: number };
}

export function shopLayout(h: number, rowsTop: number, rowsBottom: number): ShopLayout {
  const topY = rowsTop + 38;
  const hdrTop = topY + 52;
  const hh = Phaser.Math.Clamp(Math.round(h * 0.17), 170, 280);
  const counterY = hdrTop + hh;
  const tabH = 104;
  const tabsY = counterY + 24 + tabH / 2;
  const gridTop = tabsY + tabH / 2 + 14;
  const gridBottom = Math.min(h - 12, rowsBottom + 34);
  const wy = hdrTop + 30;
  return { h, topY, hdrTop, counterY, tabsY, tabH, gridTop, gridBottom, window: { x: 52, y: wy, w: 196, h: counterY - 30 - wy } };
}

const LOG = 0xdca468, LOG_SEAM = 0xb8794a, LOG_HI = 0xe8b67c;
const BOARD = 0x6e4a32, BOARD_SEAM = 0x5a3b28, BOARD_HI = 0x7c5539;
const PLANK = 0xa8744e, PLANK_HI = 0xc89466, PLANK_D = 0x7a4f33;
const TRIM = 0xf3ebde, TRIM_BLUE = 0x4f84c4;
const SNOW = FOCAL.snow;

/** The whole static shop interior, baked once per height + phase. Origin top-left at (0, 0). */
export function shopBackground(scene: Phaser.Scene, Lo: ShopLayout, ph: DayPhase): Phaser.GameObjects.Image {
  return bake(scene, `shop.bg.${Lo.h}.${ph}`, 0, 0, W, Lo.h, (g) => {
    // ---- shelving wall below the counter (behind the cards)
    rrect(g, 0, Lo.counterY, W, Lo.h - Lo.counterY, 0, BOARD);
    for (let x = 0; x < W; x += 120) {
      g.fillStyle(BOARD_SEAM, 1).fillRect(x, Lo.counterY, 3, Lo.h);
      g.fillStyle(BOARD_HI, 1).fillRect(x + 3, Lo.counterY, 2, Lo.h);
      // knots
      g.fillStyle(BOARD_SEAM, 0.7).fillEllipse(x + 60 + ((x * 7) % 30), Lo.counterY + 260 + ((x * 13) % 400), 10, 18);
    }
    // ---- log wall (header)
    rrect(g, 0, 0, W, Lo.counterY, 0, LOG);
    for (let y = Lo.counterY - 34, i = 0; y > -34; y -= 34, i++) {
      g.fillStyle(LOG_HI, 1).fillRect(0, y + 4, W, 5);
      g.fillStyle(LOG_SEAM, 1).fillRect(0, y + 31, W, 3);
      for (let x = (i % 2) * 90 + 40; x < W; x += 260) { g.fillStyle(LOG_SEAM, 0.55).fillEllipse(x, y + 18, 26, 6); }
    }
    // soft warm vignette on the upper wall
    g.fillStyle(0x7a4a2e, 0.16).fillRect(0, 0, W, 26);
    g.fillStyle(0x7a4a2e, 0.08).fillRect(0, 26, W, 26);

    windowArt(g, Lo, ph);
    shelves(g, Lo);

    // ---- counter
    const cy = Lo.counterY;
    rrect(g, -10, cy - 2, W + 20, 40, 0, PLANK_D);
    rrect(g, -10, cy - 12, W + 20, 22, 6, PLANK);
    g.fillStyle(PLANK_HI, 1).fillRect(0, cy - 10, W, 5);
    g.fillStyle(0x000000, 0.18).fillRect(0, cy + 38, W, 8);
    g.fillStyle(0x000000, 0.09).fillRect(0, cy + 46, W, 8);
    // fir garland along the counter front with little red bows
    for (let x = -10; x < W + 20; x += 16) {
      const y = cy + 18 + Math.sin(x * 0.045) * 6;
      g.fillStyle(0x24563f, 1).fillCircle(x, y + 2, 10);
      g.fillStyle(FOCAL.pine, 1).fillCircle(x + 4, y - 1, 8);
      g.fillStyle(FOCAL.pineLight, 1).fillCircle(x + 6, y - 3, 3);
    }
    for (let x = 60; x < W; x += 150) {
      const y = cy + 18 + Math.sin(x * 0.045) * 6;
      poly(g, [x, y, x - 13, y - 8, x - 13, y + 8], FOCAL.ornamentRed);
      poly(g, [x, y, x + 13, y - 8, x + 13, y + 8], FOCAL.ornamentRed);
      g.fillStyle(0xe8606a, 1).fillCircle(x, y, 4.5);
    }
    // bottom shelf edge
    const by = Lo.gridBottom;
    rrect(g, 0, by, W, Lo.h - by + 4, 0, PLANK_D);
    g.fillStyle(PLANK, 1).fillRect(0, by, W, 8);
    g.fillStyle(PLANK_HI, 1).fillRect(0, by, W, 3);
  }, (ctx, w, h) => paintFinish(ctx, w, h, {
    relief: { hi: 0.2, lo: 0.28, hiColor: 0xffe2a8, loColor: 0x4a2230, maxSeg: 44, grain: 0.035 },
    gradient: { stops: [[0, 'rgb(232,204,190)'], [0.3, '#fff'], [1, 'rgb(214,184,170)']], angle: 90 },
    brush: 0.06, seed: 12,
    extra: (c, cw, ch) => paintMasked(c, cw, ch, 'source-over', (m) => {
      const win = Lo.window;
      glowSpot(m, win.x + win.w / 2, win.y + win.h / 2, 260, ph === 'day' ? 0xfff0c0 : 0xffb050, 0.3); // shop window glow
      glowSpot(m, W * 0.72, Lo.hdrTop + 40, 300, 0xff9a2a, 0.22);       // lamp over the shelves
      glowSpot(m, W / 2, Lo.counterY, 420, 0xffc070, 0.16);             // counter lamplight
    }),
  }));
}

function windowArt(g: G, Lo: ShopLayout, ph: DayPhase): void {
  const { x, y, w, h } = Lo.window;
  const cx = x + w / 2;
  const [top, bottom] = WINDOW_SKY[ph];
  // casing + kokoshnik pediment
  rrect(g, x - 14, y - 10, w + 28, h + 22, 8, lerpColor(TRIM, 0x1d2333, 0.15));
  rrect(g, x - 12, y - 10, w + 24, h + 18, 8, TRIM);
  poly(g, [x - 22, y - 8, cx, y - 40, x + w + 22, y - 8], TRIM);
  poly(g, [x - 6, y - 12, cx, y - 31, x + w + 6, y - 12], TRIM_BLUE);
  g.fillStyle(TRIM, 1).fillCircle(cx, y - 21, 5);
  // glass: sky in bands (no gradients in baked textures)
  const n = 14;
  for (let i = 0; i < n; i++) {
    g.fillStyle(lerpColor(top, bottom, i / (n - 1)), 1);
    g.fillRect(x, y + (h * i) / n, w, h / n + 1);
  }
  // outside: snowy hills + far firs + a neighbour's lit window
  const night = ph === 'night' || ph === 'dusk';
  const hill = lerpColor(bottom, 0xffffff, night ? 0.25 : 0.6);
  for (let i = 0; i < 4; i++) {
    const fx = x + 20 + i * 52, fy = y + h - 30 - (i % 2) * 8;
    poly(g, [fx - 13, fy + 12, fx, fy - 24, fx + 13, fy + 12], lerpColor(top, 0x1d2333, 0.25));
  }
  g.fillStyle(lerpColor(top, 0x1d2333, 0.3), 1).fillRect(x + w - 70, y + h - 46, 34, 26);
  poly(g, [x + w - 74, y + h - 46, x + w - 53, y + h - 62, x + w - 32, y + h - 46], lerpColor(top, 0x1d2333, 0.35));
  g.fillStyle(night ? FOCAL.warmWindow : 0xe9eef5, 1).fillRect(x + w - 59, y + h - 40, 12, 10);
  g.fillStyle(hill, 1).fillEllipse(x + w * 0.3, y + h + 4, w * 0.9, 50);
  g.fillStyle(lerpColor(hill, 0xffffff, 0.3), 1).fillEllipse(x + w * 0.8, y + h + 8, w * 0.8, 42);
  // frost in the corners
  g.fillStyle(0xffffff, 0.55);
  [[x + 6, y + h - 4, 16], [x + 22, y + h - 2, 11], [x + w - 6, y + h - 4, 14]]
    .forEach(([fx, fy, r]) => g.fillCircle(fx, fy, r));
  // mullions
  g.fillStyle(TRIM, 1);
  g.fillRect(cx - 3, y, 6, h);
  g.fillRect(x, y + h * 0.36, w, 6);
  // paper snowflakes glued on the glass
  snowflake(g, x + w * 0.26, y + h * 0.2, 13, 0xffffff, 0.95);
  snowflake(g, x + w * 0.78, y + h * 0.66, 11, 0xffffff, 0.95);
  snowflake(g, x + w * 0.3, y + h * 0.7, 8, 0xffffff, 0.9);
  // sill + two mandarins
  rrect(g, x - 20, y + h + 4, w + 40, 12, 5, TRIM);
  rrect(g, x - 16, y + h + 14, w + 32, 5, 2, lerpColor(TRIM, 0x1d2333, 0.2));
  for (const [mx, r] of [[x + w - 30, 11], [x + w - 10, 9]] as const) {
    g.fillStyle(0xd9741c, 1).fillCircle(mx + 1, y + h + 4 - r + 1, r);
    g.fillStyle(FOCAL.tangerine, 1).fillCircle(mx, y + h + 4 - r, r);
    g.fillStyle(0xffb366, 1).fillCircle(mx - r * 0.35, y + h + 4 - r * 1.35, r * 0.3);
    g.fillStyle(FOCAL.pine, 1).fillEllipse(mx + 3, y + h + 4 - r * 2 + 1, 7, 3.5);
  }
}

function shelves(g: G, Lo: ShopLayout): void {
  const hh = Lo.counterY - Lo.hdrTop;
  let s = hh / 220;                         // item scale
  const x0 = 300, x1 = 704;
  const ya = Math.round(Lo.hdrTop + hh * 0.5);
  // shelf A plank + brackets
  for (const bx of [x0 + 30, x1 - 30]) poly(g, [bx - 4, ya, bx + 4, ya, bx + 4, ya + 26, bx - 4, ya + 8], PLANK_D);
  rrect(g, x0, ya, x1 - x0, 12, 4, PLANK);
  g.fillStyle(PLANK_HI, 1).fillRect(x0 + 4, ya + 1, x1 - x0 - 8, 3);
  g.fillStyle(0x000000, 0.12).fillRect(x0, ya + 12, x1 - x0, 6);

  // --- shelf A: jam jars with cloth caps, a box of glass ornaments, rolled felt boots
  const jar = (cx: number, fill: number, cap: number) => {
    const jw = 34 * s, jh = 44 * s;
    rrect(g, cx - jw / 2, ya - jh, jw, jh, 8 * s, 0xe9f1f6, 0.9);
    rrect(g, cx - jw / 2 + 3, ya - jh * 0.75, jw - 6, jh * 0.75 - 3, 6 * s, fill);
    g.fillStyle(0xffffff, 0.45).fillRect(cx - jw / 2 + 5, ya - jh + 8 * s, 4 * s, jh * 0.6);
    poly(g, [cx - jw / 2 - 5 * s, ya - jh + 2, cx + jw / 2 + 5 * s, ya - jh + 2, cx + jw / 2 + 1, ya - jh - 9 * s, cx - jw / 2 - 1, ya - jh - 9 * s], cap);
    g.fillStyle(0xffffff, 0.9);
    for (let i = 0; i < 3; i++) g.fillCircle(cx - jw / 3 + (i * jw) / 3, ya - jh - 3 * s, 1.8 * s);
  };
  jar(x0 + 40, 0xc0303e, FOCAL.ornamentRed);
  jar(x0 + 84, 0xe8892a, 0x4f84c4);
  // ornament box
  const bx = x0 + 120, bw = 120 * s, bh = 30 * s;
  rrect(g, bx, ya - bh, bw, bh, 5, 0xe7d3b0);
  rrect(g, bx, ya - bh, bw, 7 * s, 3, 0xd4bb90);
  const balls = [FOCAL.ornamentRed, FOCAL.gold, 0x56b6e0, FOCAL.pineLight];
  balls.forEach((c, i) => {
    const r = 13 * s, cx = bx + bw * (0.16 + i * 0.225), cy = ya - bh - r * 0.4;
    g.fillStyle(lerpColor(c, 0x1d2333, 0.25), 1).fillCircle(cx + 1.5, cy + 1.5, r);
    g.fillStyle(c, 1).fillCircle(cx, cy, r);
    g.fillStyle(0xffffff, 0.6).fillCircle(cx - r * 0.35, cy - r * 0.35, r * 0.28);
    rrect(g, cx - 4 * s, cy - r - 5 * s, 8 * s, 6 * s, 2, 0xc9ccd6);
  });
  rrect(g, bx, ya - bh * 0.55, bw, bh * 0.55, 4, 0xe7d3b0);
  // felt boots (валенки)
  const boot = (cx: number, c: number) => {
    rrect(g, cx - 13 * s, ya - 62 * s, 26 * s, 62 * s, 9 * s, c);
    rrect(g, cx - 13 * s, ya - 20 * s, 42 * s, 20 * s, 9 * s, c);
    g.fillStyle(0xffffff, 0.18).fillRect(cx - 9 * s, ya - 56 * s, 5 * s, 34 * s);
    rrect(g, cx - 14 * s, ya - 66 * s, 28 * s, 10 * s, 4, lerpColor(c, 0xffffff, 0.35));
  };
  boot(x1 - 92, 0x8d96a6);
  boot(x1 - 52, 0x7c8596);

  // --- on the counter: mandarins in an enamel bowl, presents, a brass samovar
  const cy = Lo.counterY - 12;
  const bowlX = x0 + 64;
  for (const [dx, dy] of [[-18, -14], [0, -20], [18, -14], [-8, -28], [10, -30]]) {
    const r = 12 * s;
    g.fillStyle(FOCAL.tangerine, 1).fillCircle(bowlX + dx * s, cy + dy * s, r);
    g.fillStyle(0xffb366, 1).fillCircle(bowlX + dx * s - r * 0.35, cy + dy * s - r * 0.35, r * 0.3);
  }
  g.fillStyle(0xf4f1ea, 1);
  g.beginPath(); g.arc(bowlX, cy - 16 * s, 34 * s, 0, Math.PI, false); g.closePath(); g.fillPath();
  g.fillStyle(FOCAL.ornamentRed, 1);
  for (let i = 0; i < 3; i++) g.fillCircle(bowlX - 16 * s + i * 16 * s, cy - 5 * s, 4 * s);
  rrect(g, bowlX - 36 * s, cy - 19 * s, 72 * s, 6 * s, 3, 0x4f84c4);
  // presents
  const gift = (gx: number, gw: number, gh: number, c: number, ribbon: number) => {
    rrect(g, gx, cy - gh, gw, gh, 5, c);
    g.fillStyle(lerpColor(c, 0x1d2333, 0.18), 1).fillRect(gx + gw * 0.72, cy - gh + 3, gw * 0.28 - 3, gh - 3);
    g.fillStyle(ribbon, 1).fillRect(gx + gw / 2 - 3, cy - gh, 6, gh);
    g.fillStyle(ribbon, 1).fillRect(gx, cy - gh * 0.55, gw, 6);
    g.fillStyle(ribbon, 1).fillEllipse(gx + gw / 2 - 7, cy - gh - 3, 13, 8).fillEllipse(gx + gw / 2 + 7, cy - gh - 3, 13, 8);
  };
  gift(x0 + 128, 58 * s, 46 * s, FOCAL.pine, FOCAL.gold);
  gift(x0 + 128 + 54 * s, 40 * s, 30 * s, FOCAL.ornamentRed, 0xfff4d6);
  // samovar
  const sx = x1 - 64;
  s *= 0.74;
  const sw = 64 * s;
  const brass = 0xd9a441, brassD = 0xb07f2a, brassL = 0xf2cf7a;
  rrect(g, sx - sw * 0.35, cy - 12 * s, sw * 0.7, 12 * s, 4, brassD);              // foot
  rrect(g, sx - sw * 0.2, cy - 22 * s, sw * 0.4, 12 * s, 3, brass);               // neck
  rrect(g, sx - sw / 2, cy - 84 * s, sw, 64 * s, 22 * s, brass);                  // body
  g.fillStyle(brassD, 1).fillRect(sx + sw * 0.18, cy - 78 * s, sw * 0.24, 54 * s);
  g.fillStyle(brassL, 1).fillRect(sx - sw * 0.34, cy - 76 * s, sw * 0.1, 46 * s);
  rrect(g, sx - sw * 0.3, cy - 96 * s, sw * 0.6, 14 * s, 5, brassD);              // crown
  rrect(g, sx - sw * 0.16, cy - 114 * s, sw * 0.32, 20 * s, 6, 0xf4f1ea);         // teapot on top
  g.fillStyle(0x4f84c4, 1).fillCircle(sx, cy - 104 * s, 4 * s);
  rrect(g, sx - sw / 2 - 16 * s, cy - 50 * s, 18 * s, 6 * s, 3, brassD);           // tap
  rrect(g, sx - sw / 2 - 16 * s, cy - 50 * s, 5 * s, 14 * s, 2, brassD);
  for (const side of [-1, 1]) rrect(g, sx + side * (sw / 2 + 4 * s) - 5 * s, cy - 80 * s, 10 * s, 20 * s, 5 * s, 0x3a2a2a); // handles
}

/** Card + chip textures (generated once, 2× resolution). */
export const CARD_W = 212, CARD_H = 290;
export const SPOT_Y = 88 - CARD_H / 2; // preview spot center relative to the card center

export function ensureUiTextures(scene: Phaser.Scene): void {
  const tex = scene.textures;
  const gen = (key: string, w: number, h: number, draw: (g: G) => void) => {
    if (tex.exists(key)) return;
    const g = scene.make.graphics({}, false);
    g.save(); g.scaleCanvas(2, 2); draw(g); g.restore();
    g.generateTexture(key, w * 2, h * 2);
    g.destroy();
  };
  gen('shop.card', CARD_W + 8, CARD_H + 12, (g) => {
    g.fillStyle(0x2a1a10, 0.28).fillRoundedRect(4, 10, CARD_W, CARD_H, 30);
    g.fillStyle(FOCAL.cream, 1).fillRoundedRect(4, 4, CARD_W, CARD_H, 30);
    g.fillStyle(0xf3e6d0, 1).fillCircle(4 + CARD_W / 2, 4 + 88, 74);
    g.fillStyle(0xffffff, 0.5).fillEllipse(4 + CARD_W / 2 - 24, 4 + 46, 50, 20);
    g.fillStyle(0xe9a85a, 0.12).fillRoundedRect(4, 4 + CARD_H * 0.7, CARD_W, CARD_H * 0.3, { tl: 0, tr: 0, bl: 30, br: 30 });
  });
  gen('shop.card.owned', CARD_W + 8, CARD_H + 12, (g) => {
    g.fillStyle(0x2a1a10, 0.28).fillRoundedRect(4, 10, CARD_W, CARD_H, 30);
    g.fillStyle(0xf6f3e2, 1).fillRoundedRect(4, 4, CARD_W, CARD_H, 30);
    g.fillStyle(0xe2ecd8, 1).fillCircle(4 + CARD_W / 2, 4 + 88, 74);
    g.lineStyle(5, FOCAL.pineLight, 0.9).strokeRoundedRect(6.5, 6.5, CARD_W - 5, CARD_H - 5, 28);
  });
  const chip = (key: string, w: number, fill: number, alpha: number, line?: number) => gen(key, w, 60, (g) => {
    g.fillStyle(fill, alpha).fillRoundedRect(0, 0, w, 60, 30);
    if (line !== undefined) g.lineStyle(3, line, 0.9).strokeRoundedRect(1.5, 1.5, w - 3, 57, 28.5);
  });
  chip('shop.chip.price', 168, FOCAL.ink, 0.86);
  chip('shop.chip.poor', 168, FOCAL.ink, 0.28);
  chip('shop.chip.pine', 176, FOCAL.pine, 1);
  chip('shop.chip.soft', 176, 0xe9dfcc, 1, 0xcdbd9e);
  gen('shop.badge', 36, 36, (g) => {
    g.fillStyle(FOCAL.pineLight, 1).fillCircle(18, 18, 16);
    g.lineStyle(4, 0xffffff, 1).beginPath().moveTo(10, 18).lineTo(16, 24).lineTo(26, 12).strokePath();
  });
  gen('shop.shade', W, 24, (g) => {
    for (let i = 0; i < 8; i++) g.fillStyle(0x1a0f08, 0.22 * (1 - i / 8)).fillRect(0, i * 3, W, 3);
  });
  gen('shop.icon.ornament', 56, 60, (g) => {
    g.lineStyle(2, 0x9aa3b4, 1).lineBetween(28, 2, 28, 10);
    g.fillStyle(0xc9ccd6, 1).fillRoundedRect(21, 8, 14, 9, 3);
    g.fillStyle(0xa8323e, 1).fillCircle(29.5, 37.5, 21);
    g.fillStyle(FOCAL.ornamentRed, 1).fillCircle(28, 36, 21);
    g.fillStyle(FOCAL.gold, 1).fillRect(7, 33, 42, 5);
    g.fillStyle(0xffffff, 0.65).fillCircle(20, 28, 5);
  });
  gen('shop.icon.house', 60, 56, (g) => {
    g.fillStyle(0x9b6442, 1).fillRoundedRect(10, 24, 40, 30, 4);
    g.fillStyle(0xffc76b, 1).fillRoundedRect(24, 32, 13, 12, 2);
    g.fillStyle(0x5b3a2b, 1).beginPath().moveTo(2, 28).lineTo(30, 4).lineTo(58, 28).lineTo(52, 30).lineTo(30, 12).lineTo(8, 30).closePath().fillPath();
    g.fillStyle(SNOW, 1).fillRoundedRect(4, 20, 18, 6, 3).fillRoundedRect(38, 20, 18, 6, 3).fillCircle(30, 8, 6);
    g.fillStyle(SNOW, 1).fillEllipse(30, 54, 60, 6);
  });
  gen('shop.sign', 280, 92, (g) => {
    g.fillStyle(0x3a2418, 0.3).fillRoundedRect(4, 12, 272, 76, 22);
    g.fillStyle(0x7a4a2e, 1).fillRoundedRect(4, 6, 272, 76, 22);
    g.fillStyle(0x9b6442, 1).fillRoundedRect(10, 12, 260, 64, 18);
    g.fillStyle(0xae7442, 1).fillRect(20, 30, 240, 3).fillRect(24, 54, 232, 3);
    g.fillStyle(SNOW, 1).fillRoundedRect(14, 2, 252, 12, 6).fillCircle(40, 6, 9).fillCircle(150, 4, 10).fillCircle(240, 6, 8);
  });
}
