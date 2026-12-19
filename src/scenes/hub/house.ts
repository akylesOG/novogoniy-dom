import Phaser from 'phaser';
import type { DayPhase } from '../../core/clock';
import { FOCAL, PALETTES } from '../../core/style';
import type { HubLayout } from './layout';
import { addLampGlow, addLightSpill, LOOK_TEX, glowSpot, paintMasked, type FinishOpts } from '../../core/look';
import { bake, EXTERIOR_TINT, poly, rrect, shade, snowCap, snowflake, tintUp, WINDOW_SKY, type G } from './paint';

/** Depths inside the house (scene content band 0..999). */
export const D = {
  interior: 5,
  furniture: 20,
  tree: 30,
  indoorDeco: 60,
  shell: 80,
  shellGlow: 85,
  smoke: 90,
} as const;

const LOG = 0xdca468;          // interior logs (lit, warm honey)
const LOG_SEAM = 0xb8794a;
const EXT_LOG = 0x9b6442;      // exterior logs
const EXT_LOG_DARK = 0x6f4329;
const END_GRAIN = 0xd9a36c;
const END_RING = 0xae7442;
const ROOF = 0x5b3a2b;
const TRIM = 0xf3ebde;         // carved white trim (наличники, причелины)
const TRIM_BLUE = 0x4f84c4;
const SNOW = FOCAL.snow;
const SNOW_SHADOW = 0xc9d6e8;

/** Painterly finish for the lit cutaway rooms: warm honey highlights, plum shadows, lamp / stove bloom on the walls. */
const INTERIOR_FINISH = (L: HubLayout): FinishOpts => ({
  relief: { hi: 0.2, lo: 0.26, hiColor: 0xffe2a8, loColor: 0x5a2c3c, maxSeg: 48, grain: 0.035 },
  gradient: { stops: [[0, 'rgb(226,200,196)'], [0.35, '#fff'], [1, 'rgb(236,210,190)']], angle: 90 },
  brush: 0.05,
  seed: 3,
  extra: (ctx, w, h) => paintMasked(ctx, w, h, 'source-over', (c) => {
    const ox = L.houseX0, oy = L.ceilY - 4;
    glowSpot(c, 257 - ox, L.ceilY + 36 - oy, 140, 0xff9a2a, 0.32);        // kitchen lamp
    glowSpot(c, 140 - ox, L.floorY - 90 - oy, 80, 0xff7a20, 0.3);       // stove fire
    glowSpot(c, 262 - ox, L.floorY - 150 - oy, 120, 0xffc880, 0.1);     // window side
    glowSpot(c, 440 - ox, L.ceilY + 110 - oy, 190, 0xffb060, 0.12);       // tree room warmth
  }),
});

const SHELL_FINISH: FinishOpts = {
  relief: { hi: 0.26, lo: 0.34, hiColor: 0xfff1da, loColor: 0x2b2d70, maxSeg: 44, rim: 6, shadowPx: 18, grain: 0.04 },
  gradient: { stops: [[0, '#fff'], [0.55, 'rgb(244,240,250)'], [1, 'rgb(196,190,222)']], angle: 90 },
  brush: 0.06,
  seed: 9,
};

// ---------------------------------------------------------------- windows
function carvedWindow(g: G, cx: number, top: number, w: number, h: number, sky: [number, number], night: boolean): void {
  const x = cx - w / 2;
  // casing
  rrect(g, x - 12, top - 8, w + 24, h + 18, 6, shade(TRIM, 0.12));
  rrect(g, x - 10, top - 8, w + 20, h + 14, 6, TRIM);
  // kokoshnik pediment
  poly(g, [x - 16, top - 6, cx, top - 34, x + w + 16, top - 6], TRIM);
  poly(g, [x - 4, top - 10, cx, top - 26, x + w + 4, top - 10], TRIM_BLUE);
  g.fillStyle(TRIM, 1);
  g.fillCircle(cx, top - 18, 4);
  // glass
  rrect(g, x, top, w, h, 4, sky[0]);
  g.fillStyle(sky[1], 1);
  g.fillRect(x, top + h * 0.55, w, h * 0.45);
  if (night) {
    g.fillStyle(0xffffff, 0.8);
    [[0.2, 0.15], [0.7, 0.25], [0.45, 0.35], [0.85, 0.1]].forEach(([fx, fy]) => g.fillCircle(x + w * fx, top + h * fy, 1.4));
  }
  // snow on the outside sill + distant fir
  g.fillStyle(shade(sky[1], 0.35), 1);
  poly(g, [x + w * 0.62, top + h, x + w * 0.78, top + h * 0.58, x + w * 0.94, top + h], shade(sky[1], 0.3));
  rrect(g, x, top + h - 9, w, 9, 4, night ? 0xc9d8ec : SNOW);
  // mullions
  g.fillStyle(TRIM, 1);
  g.fillRect(cx - 3, top, 6, h);
  g.fillRect(x, top + h * 0.38 - 3, w, 6);
  // paper snowflakes
  snowflake(g, x + w * 0.24, top + h * 0.2, 8, 0xffffff, 0.95);
  snowflake(g, x + w * 0.76, top + h * 0.66, 7, 0xffffff, 0.95);
  snowflake(g, x + w * 0.28, top + h * 0.72, 5, 0xffffff, 0.9);
  // sill with scallops
  rrect(g, x - 14, top + h + 4, w + 28, 9, 4, TRIM);
  for (let i = 0; i < 5; i++) {
    g.fillStyle(TRIM, 1);
    g.fillCircle(x - 4 + ((w + 8) * i) / 4, top + h + 13, 5);
  }
  rrect(g, x - 12, top + h + 12, w + 24, 3, 1, TRIM_BLUE);
}

// ---------------------------------------------------------------- interior
function logWall(g: G, x0: number, x1: number, top: number, bottom: number): void {
  const n = Math.round((bottom - top) / 26);
  const lh = (bottom - top) / n;
  rrect(g, x0, top, x1 - x0, bottom - top, 0, LOG_SEAM);
  for (let i = 0; i < n; i++) {
    const y = top + i * lh;
    rrect(g, x0, y + 1, x1 - x0, lh - 3, (lh - 3) / 2, LOG);
    g.fillStyle(tintUp(LOG, 0.25), 1);
    g.fillRect(x0 + 4, y + 4, x1 - x0 - 8, 3);
  }
}

function wallpaper(g: G, x0: number, x1: number, top: number, bottom: number): void {
  rrect(g, x0, top, x1 - x0, bottom - top, 0, 0xf1c79c);
  for (let x = x0 + 10; x < x1; x += 24) {
    g.fillStyle(0xe8b78a, 1);
    g.fillRect(x, top, 9, bottom - top);
    for (let y = top + 14 + ((x / 24) % 2) * 14; y < bottom; y += 28) {
      g.fillStyle(0xd9876a, 0.9);
      g.fillCircle(x + 4.5, y, 2.6);
    }
  }
  // skirting board + picture rail
  rrect(g, x0, bottom - 8, x1 - x0, 8, 0, 0xa4693f);
  rrect(g, x0, top + 6, x1 - x0, 6, 0, 0xd59a68);
}

function floor(g: G, x0: number, x1: number, F: number): void {
  rrect(g, x0, F - 22, x1 - x0, 22, 0, 0xa96f43);
  g.fillStyle(0xc48a58, 1);
  g.fillRect(x0, F - 22, x1 - x0, 3);
  g.fillStyle(0x93603a, 1);
  g.fillRect(x0, F - 12, x1 - x0, 2);
}

function stove(g: G, F: number, C: number): void {
  const white = 0xf7f0e3, wShade = 0xdfd2bd, blue = 0x4f84c4;
  // flue stack into the ceiling
  rrect(g, 102, C, 36, F - 190 - C + 10, 4, wShade);
  rrect(g, 102, C, 30, F - 190 - C + 10, 4, white);
  // body
  rrect(g, 98, F - 196, 90, 196, 10, wShade);
  rrect(g, 98, F - 196, 80, 196, 10, white);
  rrect(g, 94, F - 202, 98, 14, 7, white);         // top ledge (лежанка edge)
  rrect(g, 94, F - 190, 98, 4, 2, wShade);
  // painted blue band
  for (let i = 0; i < 5; i++) {
    const x = 108 + i * 16;
    g.fillStyle(blue, 1);
    g.fillCircle(x, F - 168, 4);
    g.fillStyle(blue, 0.6);
    g.fillCircle(x + 8, F - 172, 2);
    g.fillCircle(x + 8, F - 164, 2);
  }
  // mouth (устье) with fire
  rrect(g, 114, F - 124, 52, 46, 22, 0x3a2a2a);
  g.fillStyle(0x3a2a2a, 1);
  g.fillRect(114, F - 104, 52, 26);
  g.fillStyle(0xf28c28, 1);
  g.fillEllipse(140, F - 88, 36, 18);
  g.fillStyle(0xffc76b, 1);
  g.fillEllipse(140, F - 90, 20, 10);
  rrect(g, 108, F - 80, 64, 8, 3, wShade);          // hearth shelf (шесток)
  // under-stove niche with firewood
  rrect(g, 116, F - 52, 48, 30, 8, 0x5b4034);
  for (let i = 0; i < 3; i++) {
    g.fillStyle(0xb57a48, 1);
    g.fillCircle(126 + i * 14, F - 32, 6);
    g.fillStyle(0x8a5a3c, 1);
    g.fillCircle(126 + i * 14, F - 32, 2.5);
  }
  g.fillStyle(0xb57a48, 1);
  g.fillCircle(133, F - 43, 6);
  g.fillCircle(147, F - 43, 6);
  // highlight + shadow shapes
  g.fillStyle(0xffffff, 0.55);
  g.fillRoundedRect(102, F - 184, 8, 150, 4);
}

function shelfWithJars(g: G, F: number): void {
  const y = F - 222;
  rrect(g, 144, y, 84, 8, 3, 0x8a5a3c);
  poly(g, [150, y + 8, 160, y + 8, 150, y + 22], 0x6e4529);
  poly(g, [222, y + 8, 212, y + 8, 222, y + 22], 0x6e4529);
  const jar = (x: number, w: number, h: number, fill: number, lid: number) => {
    rrect(g, x - w / 2, y - h, w, h, 6, 0xcfe7e2);
    rrect(g, x - w / 2 + 3, y - h + 7, w - 6, h - 10, 4, fill);
    rrect(g, x - w / 2 - 1, y - h - 5, w + 2, 7, 3, lid);
    g.fillStyle(0xffffff, 0.6);
    g.fillRect(x - w / 2 + 4, y - h + 8, 3, h - 14);
  };
  jar(156, 20, 30, 0x6f9a3e, 0xd8434e);  // pickles
  jar(216, 18, 26, 0xd8434e, 0xf2c14e);  // tomatoes
  // enamel bowl (mandarins sit here)
  g.fillStyle(0xf7f0e3, 1);
  g.beginPath();
  g.arc(186, y - 14, 20, 0, Math.PI, false);
  g.closePath();
  g.fillPath();
  rrect(g, 165, y - 17, 42, 5, 2, 0xd8434e);
  g.fillStyle(0xd8434e, 1);
  g.fillCircle(180, y - 6, 3);
  g.fillCircle(192, y - 6, 3);
}

function lamp(g: G, cx: number, C: number): void {
  g.lineStyle(2, 0x3a2a2a, 1);
  g.lineBetween(cx, C, cx, C + 14);
  poly(g, [cx - 14, C + 14, cx + 14, C + 14, cx + 30, C + 34, cx - 30, C + 34], 0xf28c28);
  poly(g, [cx - 14, C + 14, cx - 4, C + 14, cx - 12, C + 34, cx - 30, C + 34], 0xf6a64a);
  for (let i = 0; i < 9; i++) {
    g.fillStyle(0xd86f1c, 1);
    g.fillCircle(cx - 28 + i * 7, C + 37, 2.5);
  }
  g.fillStyle(0xfff1c4, 1);
  g.fillEllipse(cx, C + 36, 30, 6);
}

function table(g: G, F: number): void {
  const x0 = 196, x1 = 316, top = F - 82;
  // legs
  rrect(g, x0 + 8, top + 20, 9, 66, 3, 0x7a4a2e);
  rrect(g, x1 - 17, top + 20, 9, 66, 3, 0x7a4a2e);
  // stool
  rrect(g, x0 - 6, F - 44, 34, 8, 4, 0x9a6440);
  rrect(g, x0 - 2, F - 36, 6, 30, 2, 0x7a4a2e);
  rrect(g, x0 + 18, F - 36, 6, 30, 2, 0x7a4a2e);
  // oilcloth: checkered with scalloped hem
  rrect(g, x0 - 4, top, x1 - x0 + 8, 26, 4, FOCAL.cream);
  for (let x = x0 - 4, i = 0; x < x1 + 4; x += 12, i++) {
    for (let r = 0; r < 2; r++) {
      if ((i + r) % 2) continue;
      g.fillStyle(0xd8434e, 0.85);
      g.fillRect(x, top + 2 + r * 12, Math.min(12, x1 + 4 - x), 12);
    }
  }
  for (let x = x0; x <= x1; x += 12) {
    g.fillStyle((x / 12) % 2 ? 0xd8434e : FOCAL.cream, 1);
    g.fillCircle(x, top + 26, 6);
  }
  rrect(g, x0 - 6, top - 4, x1 - x0 + 12, 6, 3, 0xffffff);
}

function wallClock(g: G, cx: number, y: number): void {
  // ходики: little wooden house clock (pendulum is animated separately)
  poly(g, [cx - 18, y, cx, y - 14, cx + 18, y], 0x7a4a2e);
  rrect(g, cx - 16, y, 32, 30, 4, 0x9a6440);
  g.fillStyle(FOCAL.cream, 1);
  g.fillCircle(cx, y + 15, 11);
  g.lineStyle(2, 0x3a2a2a, 1);
  g.lineBetween(cx, y + 15, cx, y + 8);
  g.lineBetween(cx, y + 15, cx + 6, y + 15);
  // weights on chains
  g.lineStyle(1.5, 0x8a7a5a, 1);
  g.lineBetween(cx - 7, y + 30, cx - 7, y + 66);
  g.lineBetween(cx + 7, y + 30, cx + 7, y + 54);
  rrect(g, cx - 10, y + 64, 6, 14, 3, 0x6b6b72);
  rrect(g, cx + 4, y + 52, 6, 14, 3, 0x6b6b72);
}

function tvCabinet(g: G, F: number): void {
  const x0 = 340, x1 = 392;
  rrect(g, x0, F - 64, x1 - x0, 50, 5, 0x7a4a2e);
  rrect(g, x0 + 4, F - 58, (x1 - x0) / 2 - 6, 38, 3, 0x8e5a38);
  rrect(g, x0 + (x1 - x0) / 2 + 2, F - 58, (x1 - x0) / 2 - 6, 38, 3, 0x8e5a38);
  rrect(g, x0 + 4, F - 16, 6, 12, 2, 0x5e3b27);
  rrect(g, x1 - 10, F - 16, 6, 12, 2, 0x5e3b27);
  // knitted doily + TV silhouette (no screen content)
  rrect(g, x0 + 2, F - 68, x1 - x0 - 4, 5, 2, FOCAL.cream);
  rrect(g, x0 + 3, F - 110, x1 - x0 - 6, 44, 8, 0x4a4f62);
  rrect(g, x0 + 8, F - 104, x1 - x0 - 24, 32, 9, 0x5f6982);
  g.fillStyle(0x8e97ac, 0.5);
  g.fillRoundedRect(x0 + 11, F - 101, 8, 12, 4);
  g.fillStyle(0xc9a24a, 1);
  g.fillCircle(x1 - 10, F - 96, 2.5);
  g.fillCircle(x1 - 10, F - 86, 2.5);
  g.lineStyle(2, 0x4a4f62, 1);
  g.lineBetween(x0 + 26, F - 110, x0 + 14, F - 138);
  g.lineBetween(x0 + 26, F - 110, x0 + 40, F - 134);
  g.fillStyle(0x4a4f62, 1);
  g.fillCircle(x0 + 14, F - 138, 2.5);
  g.fillCircle(x0 + 40, F - 134, 2.5);
}

function sofa(g: G, F: number): void {
  const x0 = 398, x1 = 486, c = 0x3e7f86, cl = 0x5a9ea2, cd = 0x2d636a;
  rrect(g, x0 + 4, F - 98, x1 - x0 - 8, 52, 14, c);       // back
  rrect(g, x0 + 10, F - 92, x1 - x0 - 20, 10, 5, cl);
  rrect(g, x0 + 4, F - 56, x1 - x0 - 8, 26, 10, cd);      // seat front
  rrect(g, x0 + 6, F - 60, x1 - x0 - 12, 14, 7, cl);
  rrect(g, x0 - 4, F - 74, 18, 48, 9, c);                 // arms
  rrect(g, x1 - 14, F - 74, 18, 48, 9, c);
  rrect(g, x0 - 2, F - 72, 8, 10, 4, cl);
  rrect(g, x0 + 2, F - 30, 6, 14, 2, 0x5e3b27);
  rrect(g, x1 - 8, F - 30, 6, 14, 2, 0x5e3b27);
  // cushion with a little pattern
  rrect(g, x0 + 16, F - 80, 26, 22, 8, FOCAL.tangerine);
  g.fillStyle(FOCAL.cream, 1);
  g.fillCircle(x0 + 29, F - 69, 4);
  // knitted throw
  rrect(g, x1 - 40, F - 96, 24, 40, 6, 0xd8434e);
  g.fillStyle(FOCAL.cream, 0.8);
  for (let i = 0; i < 3; i++) g.fillRect(x1 - 40, F - 88 + i * 12, 24, 3);
}

function rug(g: G, cx: number, F: number): void {
  g.fillStyle(FOCAL.cream, 1);
  g.fillEllipse(cx, F - 10, 176, 20);
  g.fillStyle(0xc23c48, 1);
  g.fillEllipse(cx, F - 10, 164, 14);
  g.fillStyle(FOCAL.gold, 0.9);
  g.fillEllipse(cx, F - 10, 60, 5);
}

export function drawInterior(scene: Phaser.Scene, L: HubLayout, phase: DayPhase): Phaser.GameObjects.Image {
  const F = L.floorY, C = L.ceilY;
  const night = phase === 'night' || phase === 'dusk';
  const sky = WINDOW_SKY[phase];
  return bake(scene, `hub.interior.${phase}`, L.houseX0, C - 4, L.houseX1 - L.houseX0, F - C + 10, (g) => {
    // kitchen
    logWall(g, L.kitchen.x0 - 4, L.kitchen.x1 + 4, C, F - 20);
    floor(g, L.kitchen.x0 - 4, L.kitchen.x1 + 4, F);
    carvedWindow(g, 262, F - 196, 74, 86, sky, night);
    shelfWithJars(g, F);
    stove(g, F, C);
    table(g, F);
    lamp(g, 257, C);
    // tree room
    wallpaper(g, L.treeRoom.x0 - 4, L.treeRoom.x1 + 4, C, F - 20);
    floor(g, L.treeRoom.x0 - 4, L.treeRoom.x1 + 4, F);
    carvedWindow(g, 442, F - 196, 74, 86, sky, night);
    wallClock(g, 366, F - 206);
    rug(g, 440, F);
    tvCabinet(g, F);
    sofa(g, F);
    // soft ceiling shadow for depth
    g.fillStyle(0x3a2418, 0.18);
    g.fillRect(L.kitchen.x0 - 4, C, L.treeRoom.x1 - L.kitchen.x0 + 8, 10);
  }, INTERIOR_FINISH(L)).setDepth(D.interior);
}

/** Undecorated fir in a cotton-wrapped bucket (the Tree chore decorates on top of this). */
export function drawTree(scene: Phaser.Scene, L: HubLayout): Phaser.GameObjects.Image {
  const F = L.floorY, cx = 506;
  return bake(scene, 'hub.tree', cx - 56, F - 232, 112, 232, (g) => {
    // bucket wrapped in cotton "snow"
    rrect(g, cx - 22, F - 36, 44, 30, 8, 0xe9edf4);
    g.fillStyle(0xffffff, 1);
    [[-14, -30], [0, -34], [14, -30], [-8, -18], [10, -16]].forEach(([dx, dy]) => g.fillCircle(cx + dx, F + dy, 9));
    rrect(g, cx - 4, F - 46, 8, 14, 2, 0x6e4529);
    // tiers (bottom → top)
    const tiers = [
      { y: F - 44, w: 104, h: 62 },
      { y: F - 86, w: 86, h: 58 },
      { y: F - 126, w: 66, h: 54 },
      { y: F - 162, w: 44, h: 50 },
    ];
    for (const t of tiers) {
      poly(g, [cx - t.w / 2, t.y, cx, t.y - t.h, cx + t.w / 2, t.y], FOCAL.pine);
      for (let i = 0; i < 4; i++) {
        g.fillStyle(FOCAL.pine, 1);
        g.fillCircle(cx - t.w / 2 + 8 + (i * (t.w - 16)) / 3, t.y - 2, 8);
      }
      poly(g, [cx - t.w / 2 + 6, t.y - 4, cx - 2, t.y - t.h + 6, cx - 2, t.y - 6], FOCAL.pineLight);
      poly(g, [cx + 6, t.y - t.h * 0.45, cx + t.w / 2 - 6, t.y - 4, cx + 6, t.y - 4], 0x255a42);
    }
    // little top shoot
    poly(g, [cx - 6, F - 208, cx, F - 226, cx + 6, F - 208], FOCAL.pine);
  }, { relief: { hi: 0.2, lo: 0.34, hiColor: 0xd8ffd0, loColor: 0x0c2a30, maxSeg: 40 }, brush: 0.07, seed: 12 }).setDepth(D.tree);
}

// ---------------------------------------------------------------- exterior shell
function logEndColumn(g: G, cx: number, top: number, bottom: number, r: number): void {
  rrect(g, cx - r - 2, top, r * 2 + 4, bottom - top, 4, EXT_LOG_DARK);
  const pitch = r * 2 - 1;
  for (let y = bottom - r; y > top + r * 0.5; y -= pitch) {
    g.fillStyle(EXT_LOG_DARK, 1);
    g.fillCircle(cx + 1.5, y + 1.5, r);
    g.fillStyle(END_GRAIN, 1);
    g.fillCircle(cx, y, r);
    g.lineStyle(1.6, END_RING, 1);
    g.strokeCircle(cx, y, r * 0.66);
    g.strokeCircle(cx, y, r * 0.33);
    g.fillStyle(END_RING, 1);
    g.fillCircle(cx, y, 1.8);
    g.fillStyle(0xffffff, 0.25);
    g.fillCircle(cx - r * 0.35, y - r * 0.35, r * 0.25);
  }
}

function lengthLog(g: G, x0: number, x1: number, y: number, h: number): void {
  rrect(g, x0, y, x1 - x0, h, h / 2, EXT_LOG_DARK);
  rrect(g, x0, y, x1 - x0, h - 3, h / 2, EXT_LOG);
  g.fillStyle(tintUp(EXT_LOG, 0.25), 1);
  g.fillRect(x0 + h / 2, y + 3, x1 - x0 - h, 2.5);
}

function icicles(g: G, pts: [number, number, number][]): void {
  for (const [x, y, len] of pts) {
    poly(g, [x - 4, y, x + 4, y, x, y + len], 0xdff0fb);
    poly(g, [x - 1.5, y, x + 1, y, x - 0.5, y + len * 0.7], 0xffffff);
  }
}

export interface Shell { image: Phaser.GameObjects.Image; atticWindow: { x: number; y: number }; doorLight: { x: number; y: number }; lantern: { x: number; y: number } }

export function drawShell(scene: Phaser.Scene, L: HubLayout, phase: DayPhase): Shell {
  const F = L.floorY, C = L.ceilY, P = L.peakY;
  const cx = (L.houseX0 + L.houseX1) / 2;
  const eaveL = cx - 300, eaveR = cx + 300;
  const eaveY = C + 6;
  const slope = (x: number) => (x <= cx ? eaveY + ((P - eaveY) * (x - eaveL)) / (cx - eaveL) : eaveY + ((P - eaveY) * (eaveR - x)) / (eaveR - cx));
  const top = P - 60;
  const image = bake(scene, 'hub.shell', 0, top, 720, L.groundY + 8 - top, (g) => {
    // ---- porch / сени (right), behind the house corner
    const px0 = L.houseX1 - 4, px1 = 706;
    for (let y = F - 170; y < F; y += 24) lengthLog(g, px0, px1, y, 24);
    // door
    rrect(g, 608, F - 134, 50, 134, 8, 0x5e3b27);
    rrect(g, 612, F - 130, 42, 130, 6, 0x8a5a3c);
    for (let i = 0; i < 3; i++) { g.fillStyle(0x7a4a2e, 1); g.fillRect(625 + i * 12, F - 126, 2, 122); }
    rrect(g, 622, F - 116, 22, 18, 4, 0x3a2a2a);          // little door window (glows separately)
    g.fillStyle(FOCAL.gold, 1);
    g.fillCircle(648, F - 64, 3.5);
    // lean-to roof with snow
    poly(g, [px0 - 8, F - 186, px1 + 10, F - 168, px1 + 10, F - 156, px0 - 8, F - 172], ROOF);
    poly(g, [px0 - 10, F - 188, px1 + 12, F - 170, px1 + 12, F - 162, px0 - 10, F - 180], TRIM);
    for (let i = 0; i < 6; i++) {
      g.fillStyle(SNOW, 1);
      g.fillCircle(px0 + i * 24, F - 192 + i * 3.6, 13);
    }
    poly(g, [px0 - 12, F - 196, px1 + 14, F - 178, px1 + 14, F - 168, px0 - 12, F - 186], SNOW);
    icicles(g, [[690, F - 160, 18], [676, F - 162, 11], [700, F - 158, 9]]);
    // steps
    for (let i = 0; i < 3; i++) {
      const y = F + i * 12;
      rrect(g, 598 - i * 6, y, 72 + i * 12, 13, 4, 0x6f4329);
      rrect(g, 598 - i * 6, y, 72 + i * 12, 9, 4, 0x9b6442);
      rrect(g, 600 - i * 6, y - 3, 30 + i * 4, 5, 2.5, SNOW);
    }
    // ---- chimney (behind the roof)
    const chX = L.chimneyTop.x, chTop = L.chimneyTop.y;
    rrect(g, chX - 19, chTop, 38, slope(chX) - chTop + 20, 3, 0xb5533c);
    g.fillStyle(0x93402e, 1);
    g.fillRect(chX + 8, chTop, 11, slope(chX) - chTop + 20);
    for (let y = chTop + 18, r = 0; y < slope(chX); y += 11, r++) {
      g.fillStyle(0x8f3e2d, 1);
      g.fillRect(chX - 19, y, 38, 2);
      g.fillRect(chX - 19 + (r % 2 ? 10 : 22), y - 9, 2, 9);
    }
    rrect(g, chX - 24, chTop - 4, 48, 14, 4, 0x8f3e2d);
    rrect(g, chX - 26, chTop - 14, 52, 14, 7, SNOW);
    g.fillStyle(SNOW, 1);
    g.fillCircle(chX - 12, chTop - 14, 9);
    g.fillCircle(chX + 8, chTop - 16, 11);
    // ---- gable (logs) with attic window
    g.fillStyle(EXT_LOG_DARK, 1);
    g.beginPath();
    g.moveTo(L.houseX0 - 6, C - 8);
    g.lineTo(cx, P + 14);
    g.lineTo(L.houseX1 + 6, C - 8);
    g.closePath();
    g.fillPath();
    for (let y = C - 32; y > P + 10; y -= 22) {
      const t = (C - 8 - y) / (C - 8 - P - 14);
      const half = ((L.houseX1 - L.houseX0) / 2 + 6) * (1 - t) - 4;
      if (half < 14) continue;
      lengthLog(g, cx - half, cx + half, y, 22);
    }
    // attic window with kokoshnik
    const aw = 40, ah = 50, ay = C - 104;
    rrect(g, cx - aw / 2 - 10, ay - 6, aw + 20, ah + 16, 8, TRIM);
    g.fillStyle(TRIM, 1);
    g.beginPath(); g.arc(cx, ay - 4, aw / 2 + 12, Math.PI, 0, false); g.closePath(); g.fillPath();
    g.fillStyle(TRIM_BLUE, 1);
    g.beginPath(); g.arc(cx, ay - 4, aw / 2 + 4, Math.PI, 0, false); g.closePath(); g.fillPath();
    g.fillStyle(0x3a2a2a, 1);
    g.beginPath(); g.arc(cx, ay + 2, aw / 2, Math.PI, 0, false); g.closePath(); g.fillPath();
    g.fillRect(cx - aw / 2, ay + 2, aw, ah - 6);
    g.fillStyle(TRIM, 1);
    g.fillCircle(cx, ay - 30, 5);
    rrect(g, cx - aw / 2 - 12, ay + ah - 2, aw + 24, 8, 4, TRIM);
    // ceiling beam + sill log + foundation
    lengthLog(g, L.houseX0 - 8, L.houseX1 + 8, C - 16, 22);
    lengthLog(g, L.houseX0 - 8, L.houseX1 + 8, F - 2, 18);
    rrect(g, L.houseX0 - 4, F + 14, L.houseX1 - L.houseX0 + 8, L.groundY - F - 6, 6, 0x5b4a4e);
    for (let x = L.houseX0 + 6, i = 0; x < L.houseX1; x += 34, i++) {
      rrect(g, x, F + 18 + (i % 2) * 4, 28, 12, 6, 0x6e5d62);
    }
    // corner log-end columns + partition
    logEndColumn(g, L.houseX0 + 8, C - 10, F + 14, 13);
    logEndColumn(g, L.houseX1 - 8, C - 10, F + 14, 13);
    logEndColumn(g, (L.kitchen.x1 + L.treeRoom.x0) / 2, C + 6, F, 8);
    // ---- roof slopes: boards, carved bargeboards (причелины), snow, icicles
    const band = (off: number, thick: number, color: number) => poly(g, [
      eaveL, eaveY + off, cx, P + off, eaveR, eaveY + off,
      eaveR, eaveY + off + thick, cx, P + off + thick, eaveL, eaveY + off + thick,
    ], color);
    band(0, 22, ROOF);
    band(18, 12, TRIM);
    // scallops under the bargeboards
    for (let i = 1; i < 18; i++) {
      for (const side of [-1, 1]) {
        const x = cx + side * (300 * i) / 18;
        g.fillStyle(TRIM, 1);
        g.fillCircle(x, slope(x) + 30, 4.5);
      }
    }
    // carved "towel" at the apex
    rrect(g, cx - 8, P + 22, 16, 44, 4, TRIM);
    poly(g, [cx - 8, P + 66, cx + 8, P + 66, cx, P + 78], TRIM);
    g.fillStyle(TRIM_BLUE, 1);
    g.fillCircle(cx, P + 42, 4);
    // snow on the slopes: thick soft band + bumps
    band(-24, 28, SNOW_SHADOW);
    band(-28, 26, SNOW);
    for (let i = 0; i <= 22; i++) {
      for (const side of [-1, 1]) {
        const x = cx + side * (304 * i) / 22;
        g.fillStyle(SNOW, 1);
        g.fillCircle(x, slope(x) - 18, 13 + ((i * 7) % 4));
      }
    }
    // rounded overhang at eaves
    g.fillStyle(SNOW, 1);
    g.fillCircle(eaveL + 2, eaveY - 8, 15);
    g.fillCircle(eaveR - 2, eaveY - 8, 15);
    icicles(g, [
      [eaveL + 8, eaveY + 10, 22], [eaveL + 22, eaveY + 4, 30], [eaveL + 38, eaveY - 2, 16], [eaveL + 54, eaveY - 8, 24], [eaveL + 72, eaveY - 16, 12],
      [eaveR - 8, eaveY + 10, 24], [eaveR - 22, eaveY + 4, 16], [eaveR - 38, eaveY - 2, 28], [eaveR - 54, eaveY - 8, 14], [eaveR - 72, eaveY - 16, 20],
    ]);
    // snow on the sill log ends
    snowCap(g, L.houseX0 - 8, L.houseX0 + 24, C - 14, 8, SNOW, SNOW_SHADOW);
    snowCap(g, L.houseX1 - 24, L.houseX1 + 8, C - 14, 8, SNOW, SNOW_SHADOW);
  }, SHELL_FINISH);
  image.setDepth(D.shell).setTint(EXTERIOR_TINT[phase]);
  return {
    image,
    atticWindow: { x: cx, y: C - 104 + 18 },
    doorLight: { x: 633, y: F - 107 },
    lantern: { x: 682, y: F - 110 },
  };
}

/** Warm glows: attic window, door window, lantern, light spilling out of the open rooms onto the snow. */
export function drawWarmLights(scene: Phaser.Scene, L: HubLayout, shell: Shell, phase: DayPhase): Phaser.GameObjects.Image[] {
  const glow = PALETTES[phase].windowGlow;
  const warm = FOCAL.warmWindow;
  const out: Phaser.GameObjects.Image[] = [];
  const C = L.ceilY, F = L.floorY;
  // lit attic window glass + door window glass (untinted, on top of the shell)
  const g = scene.add.graphics().setDepth(D.shellGlow);
  const cx = shell.atticWindow.x, ay = C - 104;
  const lit = phase === 'day' ? 0xf3d9a4 : warm;
  g.fillStyle(lit, 1);
  g.beginPath(); g.arc(cx, ay + 2, 20, Math.PI, 0, false); g.closePath(); g.fillPath();
  g.fillRect(cx - 20, ay + 2, 40, 44);
  g.fillStyle(0xf3ebde, 1);
  g.fillRect(cx - 2.5, ay - 18, 5, 64);
  g.fillRect(cx - 20, ay + 14, 40, 5);
  g.fillStyle(lit, 1);
  g.fillRoundedRect(624, F - 114, 18, 14, 3);
  // lantern by the door
  g.fillStyle(0x3a2a2a, 1);
  g.fillRect(shell.lantern.x - 1.5, shell.lantern.y - 26, 3, 10);
  g.fillRoundedRect(shell.lantern.x - 10, shell.lantern.y - 18, 20, 6, 3);
  g.fillStyle(lit, 1);
  g.fillRoundedRect(shell.lantern.x - 8, shell.lantern.y - 12, 16, 22, 4);
  g.fillStyle(0x3a2a2a, 1);
  g.fillRoundedRect(shell.lantern.x - 10, shell.lantern.y + 9, 20, 5, 2);

  const add = (x: number, y: number, sx: number, sy: number, a: number, depth: number = D.shellGlow + 1) => {
    const im = scene.add.image(x, y, LOOK_TEX.bloom).setTint(0xffa646).setBlendMode(Phaser.BlendModes.ADD)
      .setScale(sx * 0.62, sy * 0.62).setAlpha(a * glow).setDepth(depth);
    out.push(im);
    return im;
  };
  add(cx, ay + 18, 1.1, 1.1, 0.55);
  add(633, F - 107, 0.7, 0.7, 0.5);
  add(shell.lantern.x, shell.lantern.y, 1.0, 1.0, 0.75);
  // interior warmth (lamps, stove fire)
  add(257, C + 44, 1.6, 1.4, 0.35, D.indoorDeco - 1);
  add(140, F - 90, 0.9, 0.7, 0.45, D.indoorDeco - 1);
  add(440, C + 120, 2.0, 1.6, 0.22, D.indoorDeco - 1);
  // light spilling out onto the snow in front of the rooms
  add(L.kitchen.x1, L.groundY + 26, 4.4, 0.7, 0.3, 150);
  // soft cones of window light on the snow (deep orange-yellow, cooler at the edges thanks to the ground shade)
  const spillK = Math.max(0, (glow - 0.3) / 0.7);
  const spill = (x: number, w: number, h: number, a: number) => out.push(addLightSpill(scene, x, L.groundY - 6, w, h, 0xff8420, a * spillK, 152));
  spill(207, 260, 240, 0.8);
  spill(445, 260, 220, 0.65);
  spill(633, 150, 190, 0.7);
  // bloom on the lit attic window + lantern
  out.push(...addLampGlow(scene, shell.lantern.x, shell.lantern.y + 4, 0xffb04a, 150, { depth: D.shellGlow + 2, alpha: 0.7 * glow, flicker: false }));
  out.push(...addLampGlow(scene, cx, ay + 22, 0xffb04a, 190, { depth: D.shellGlow + 2, alpha: 0.5 * glow, flicker: false }));
  return out;
}
