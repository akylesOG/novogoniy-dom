import { glowSpot, paintFinish, paintMasked } from '../core/look';
import Phaser from 'phaser';
import { FOCAL } from '../core/style';
import { poly, rrect, shade, tintUp, type G } from '../scenes/hub/paint';

/**
 * Original art for the радиола (a Soviet-style wooden radio-gramophone): flat, rounded, one highlight + one
 * shadow per shape (docs/STYLE.md). Everything is drawn once with Graphics and baked into textures.
 *
 * Close-up cabinet 'radio.cabinet' is RW × RH units; the live parts (record, tone arm, dial pointer, VU needle,
 * glows) are placed by the Radio scene using the RADIOLA geometry below (cabinet-local units, origin top-left).
 */

export const RW = 560;
export const RH = 432;

export const RADIOLA = {
  /** record / platter center on the deck, and the deck's vertical foreshortening */
  record: { x: 220, y: 166, r: 124, k: 0.34 },
  /** tone-arm pivot (screen-space in cabinet units) */
  arm: { x: 452, y: 138, len: 176 },
  dial: { x: 284, y: 232, w: 240, h: 58 },
  vu: { x: 284, y: 304, w: 80, h: 64, pivotY: 360 },
  grille: { x: 36, y: 232, w: 228, h: 140 },
} as const;

const WOOD = 0x8a5a3c;
const WOOD_HI = 0xa8744f;
const WOOD_DARK = 0x6a412a;
const WOOD_DEEP = 0x4e2f1f;
const FABRIC = 0xead6ab;
const FABRIC_LINE = 0xd8bf8e;
const IVORY = 0xf6ecd8;
const BRASS = 0xd9ab4f;
const VELVET = 0xa83a48;
const DECK = 0xe6d6b8;
const VINYL = 0x232838;

function make(scene: Phaser.Scene, key: string, w: number, h: number, res: number, draw: (g: G) => void): void {
  if (scene.textures.exists(key)) return;
  const g = scene.make.graphics({}, false);
  g.save();
  g.scaleCanvas(res, res);
  draw(g);
  g.restore();
  g.generateTexture(key, Math.ceil(w * res), Math.ceil(h * res));
  g.destroy();
  // painterly volume + warm lamp light on the wooden cabinet / glass bauble (look.ts), once
  if (key === 'radio.cabinet' || key === 'radio.bauble') {
    const src = scene.textures.get(key).getSourceImage();
    if (src instanceof HTMLCanvasElement) {
      const ctx = src.getContext('2d', { willReadFrequently: true })!;
      paintFinish(ctx, src.width, src.height, {
        relief: { hi: 0.22, lo: 0.3, hiColor: 0xffe2a8, loColor: 0x4a2230, maxSeg: 44, grain: 0.03 },
        brush: 0.05, seed: 41,
        extra: (c, cw, ch) => paintMasked(c, cw, ch, 'source-over', (m) => {
          glowSpot(m, cw * 0.5, ch * 0.3, Math.max(cw, ch) * 0.5, 0xffa646, 0.16);
          if (key === 'radio.bauble') glowSpot(m, cw * 0.38, ch * 0.62, cw * 0.22, 0xffffff, 0.45);
        }),
      });
      (scene.textures.get(key) as Phaser.Textures.CanvasTexture).refresh();
    }
  }
}

function trapezoid(g: G, topY: number, botY: number, tx0: number, tx1: number, bx0: number, bx1: number, color: number): void {
  poly(g, [tx0, topY, tx1, topY, bx1, botY, bx0, botY], color);
}

/** All radio textures (idempotent). */
export function makeRadioTextures(scene: Phaser.Scene): void {
  // ---------------------------------------------------------------- the cabinet (close-up)
  make(scene, 'radio.cabinet', RW, RH, 1, (g) => {
    // lid, open and leaning back: wooden frame + velvet lining
    rrect(g, 48, 2, 464, 124, 20, WOOD_DARK);
    rrect(g, 48, 0, 464, 118, 20, WOOD);
    rrect(g, 64, 14, 432, 98, 12, VELVET);
    rrect(g, 64, 14, 432, 12, 6, tintUp(VELVET, 0.18));
    rrect(g, 64, 98, 432, 14, 6, shade(VELVET, 0.18));
    // tufted lining: little buttons in a diamond grid
    for (let r = 0; r < 3; r++) {
      for (let x = 96 + (r % 2) * 26; x < 470; x += 52) {
        g.fillStyle(shade(VELVET, 0.25), 1).fillCircle(x, 36 + r * 28, 4);
        g.fillStyle(tintUp(VELVET, 0.3), 1).fillCircle(x - 1, 35 + r * 28, 2);
      }
    }
    // brass hinges
    rrect(g, 120, 108, 36, 12, 4, BRASS);
    rrect(g, 404, 108, 36, 12, 4, BRASS);

    // deck (the top seen from a little above): wooden rim + pale deck plate
    trapezoid(g, 112, 214, 36, 524, 8, 552, WOOD_DARK);
    trapezoid(g, 116, 208, 44, 516, 18, 542, DECK);
    trapezoid(g, 116, 124, 44, 516, 41, 519, tintUp(DECK, 0.35));
    const R = RADIOLA.record;
    // platter shadow + rubber mat (the record itself is a live sprite on top)
    g.fillStyle(shade(DECK, 0.25), 1);
    g.fillEllipse(R.x + 4, R.y + 6, (R.r + 12) * 2, (R.r + 12) * 2 * R.k);
    g.fillStyle(0x3b4152, 1);
    g.fillEllipse(R.x, R.y, (R.r + 10) * 2, (R.r + 10) * 2 * R.k);
    // speed selector + arm rest on the deck
    const A = RADIOLA.arm;
    g.fillStyle(shade(DECK, 0.2), 1);
    g.fillEllipse(A.x + 2, A.y + 5, 52, 22);
    g.fillStyle(0xc9cdd8, 1);
    g.fillEllipse(A.x, A.y, 46, 18);
    g.fillStyle(0xe8ebf1, 1);
    g.fillEllipse(A.x - 4, A.y - 3, 24, 8);
    rrect(g, 478, 186, 30, 12, 6, WOOD_DARK);      // little speed knob
    rrect(g, 482, 186, 22, 7, 4, WOOD_HI);
    rrect(g, 424, 192, 10, 14, 4, 0x9aa0ae);       // arm rest post

    // front of the cabinet
    rrect(g, 8, 210, 544, 186, 28, WOOD_DARK);
    rrect(g, 8, 206, 544, 182, 28, WOOD);
    rrect(g, 20, 206, 520, 14, 7, WOOD_HI);
    // grille: wooden bezel + woven fabric + gold slats
    const Gr = RADIOLA.grille;
    rrect(g, Gr.x - 6, Gr.y - 6, Gr.w + 12, Gr.h + 12, 26, WOOD_DEEP);
    rrect(g, Gr.x, Gr.y, Gr.w, Gr.h, 22, FABRIC);
    g.fillStyle(FABRIC_LINE, 0.8);
    for (let x = Gr.x + 12; x < Gr.x + Gr.w - 8; x += 9) g.fillRect(x, Gr.y + 6, 2, Gr.h - 12);
    g.fillStyle(FABRIC_LINE, 0.4);
    for (let y = Gr.y + 14; y < Gr.y + Gr.h - 8; y += 11) g.fillRect(Gr.x + 8, y, Gr.w - 16, 1.5);
    for (const dy of [0.33, 0.66]) {
      rrect(g, Gr.x + 14, Gr.y + Gr.h * dy - 5, Gr.w - 28, 10, 5, shade(BRASS, 0.2));
      rrect(g, Gr.x + 14, Gr.y + Gr.h * dy - 6, Gr.w - 28, 7, 4, BRASS);
    }
    // little brass emblem (a star) in the middle of the grille
    const ex = Gr.x + Gr.w / 2, ey = Gr.y + Gr.h / 2;
    g.fillStyle(WOOD_DEEP, 1);
    g.fillCircle(ex, ey, 17);
    g.fillStyle(BRASS, 1);
    g.fillCircle(ex, ey, 14);
    const star: number[] = [];
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? 4.4 : 10;
      star.push(ex + Math.cos(a) * rr, ey + 1 + Math.sin(a) * rr);
    }
    poly(g, star, FOCAL.ornamentRed);

    // tuning dial: dark glass with a scale (the warm glow + pointer are live)
    const Dl = RADIOLA.dial;
    rrect(g, Dl.x - 6, Dl.y - 6, Dl.w + 12, Dl.h + 12, 16, WOOD_DEEP);
    rrect(g, Dl.x, Dl.y, Dl.w, Dl.h, 12, 0x3a3140);
    g.fillStyle(IVORY, 0.55);
    for (let i = 0; i <= 18; i++) {
      const x = Dl.x + 16 + ((Dl.w - 32) * i) / 18;
      const tall = i % 3 === 0;
      g.fillRect(x - 1, Dl.y + Dl.h - (tall ? 22 : 14), 2, tall ? 14 : 7);
    }
    g.fillStyle(IVORY, 0.22);
    g.fillRect(Dl.x + 14, Dl.y + 14, Dl.w - 28, 2);
    g.fillRect(Dl.x + 14, Dl.y + 24, Dl.w - 28, 2);
    // VU meter: cream face with an arc of ticks (needle is live)
    const V = RADIOLA.vu;
    rrect(g, V.x - 5, V.y - 5, V.w + 10, V.h + 10, 14, WOOD_DEEP);
    rrect(g, V.x, V.y, V.w, V.h, 10, 0xf7ecd2);
    const pcx = V.x + V.w / 2, pcy = V.pivotY;
    for (let i = 0; i <= 8; i++) {
      const a = Phaser.Math.DegToRad(-140 + (i * 100) / 8);
      const r0 = 40, r1 = i % 2 ? 46 : 49;
      g.lineStyle(2, i >= 6 ? FOCAL.ornamentRed : 0x6a5a4a, 1);
      g.lineBetween(pcx + Math.cos(a) * r0, pcy + Math.sin(a) * r0, pcx + Math.cos(a) * r1, pcy + Math.sin(a) * r1);
    }
    rrect(g, V.x + 4, V.y + V.h - 14, V.w - 8, 10, 5, 0xe9dcbc);
    // piano keys
    for (let i = 0; i < 5; i++) {
      const x = 380 + i * 29;
      rrect(g, x, 306, 25, 34, 6, 0xd8c8a6);
      rrect(g, x, 304, 25, 30, 6, IVORY);
      rrect(g, x + 4, 307, 6, 18, 3, 0xffffff, 0.7);
    }
    // knobs
    for (const kx of [412, 492]) {
      g.fillStyle(WOOD_DEEP, 1);
      g.fillCircle(kx, 362, 15);
      g.fillStyle(0x5a3826, 1);
      g.fillCircle(kx, 360, 13);
      g.fillStyle(IVORY, 1);
      g.fillCircle(kx, 352, 2.5);
    }
    // plinth + splayed legs with brass caps
    rrect(g, 30, 384, 500, 18, 9, WOOD_DEEP);
    for (const [x0, dir] of [[70, -1], [480, 1]] as const) {
      poly(g, [x0 - 9, 398, x0 + 11, 398, x0 + 4 + dir * 10, RH - 10, x0 - 4 + dir * 10, RH - 10], WOOD_DARK);
      poly(g, [x0 - 9, 398, x0 - 1, 398, x0 - 4 + dir * 10, RH - 10, x0 - 6 + dir * 10, RH - 10], WOOD_HI);
      rrect(g, x0 - 6 + dir * 10, RH - 12, 12, 10, 4, BRASS);
    }
  });

  // ---------------------------------------------------------------- vinyl record (rotates; seen flat, squashed by the scene)
  make(scene, 'radio.record', 256, 256, 1, (g) => {
    const c = 128;
    g.fillStyle(VINYL, 1);
    g.fillCircle(c, c, 124);
    for (let r = 118; r > 50; r -= 7) {
      g.lineStyle(1.5, 0x323a50, (r / 7) % 2 ? 0.9 : 0.5);
      g.strokeCircle(c, c, r);
    }
    g.lineStyle(3, 0x161a26, 1);
    g.strokeCircle(c, c, 90);
    // label: red with a cream band and a gold star (so the spin is visible), spindle hole
    g.fillStyle(FOCAL.ornamentRed, 1);
    g.fillCircle(c, c, 46);
    g.fillStyle(FOCAL.cream, 1);
    g.slice(c, c, 46, Phaser.Math.DegToRad(200), Phaser.Math.DegToRad(250), false);
    g.fillPath();
    g.fillStyle(FOCAL.ornamentRed, 1);
    g.fillCircle(c, c, 26);
    const star: number[] = [];
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? 5 : 11;
      star.push(c + Math.cos(a) * rr, c - 30 + Math.sin(a) * rr);
    }
    poly(g, star, FOCAL.gold);
    g.fillStyle(0xd0d4de, 1);
    g.fillCircle(c, c, 5);
  });

  // static light reflection on the record (does not rotate)
  make(scene, 'radio.sheen', 256, 256, 1, (g) => {
    const c = 128;
    g.fillStyle(0xffffff, 0.09);
    g.slice(c, c, 120, Phaser.Math.DegToRad(200), Phaser.Math.DegToRad(235), false);
    g.fillPath();
    g.slice(c, c, 120, Phaser.Math.DegToRad(20), Phaser.Math.DegToRad(55), false);
    g.fillPath();
    g.fillStyle(0xffffff, 0.06);
    g.slice(c, c, 120, Phaser.Math.DegToRad(240), Phaser.Math.DegToRad(250), false);
    g.fillPath();
  });

  // ---------------------------------------------------------------- music note (white, tinted at runtime)
  make(scene, 'radio.note', 28, 36, 2, (g) => {
    g.fillStyle(0xffffff, 1);
    g.fillEllipse(9, 29, 15, 11);
    g.fillRect(14, 4, 3.5, 26);
    poly(g, [14, 3, 26, 9, 26, 15, 17.5, 10], 0xffffff);
  });

  // ---------------------------------------------------------------- hanging glass ornament (white-ish, tinted)
  make(scene, 'radio.bauble', 44, 64, 1, (g) => {
    rrect(g, 16, 0, 12, 10, 3, 0xc9b27a);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(22, 36, 20);
    g.fillStyle(0xffffff, 0.55);
    g.fillEllipse(15, 28, 9, 13);
    g.fillStyle(0x000000, 0.12);
    g.slice(22, 36, 20, Phaser.Math.DegToRad(10), Phaser.Math.DegToRad(150), false);
    g.fillPath();
  });

  // ---------------------------------------------------------------- tiny радиола for the hub (52×36 at 2×)
  make(scene, 'radio.hub', 56, 40, 2, (g) => {
    // closed lid + body
    rrect(g, 3, 4, 50, 8, 4, WOOD_DARK);
    rrect(g, 3, 3, 50, 6, 3, WOOD_HI);
    rrect(g, 1, 9, 54, 25, 6, WOOD_DARK);
    rrect(g, 1, 8, 54, 24, 6, WOOD);
    // grille
    rrect(g, 5, 12, 21, 17, 4, FABRIC);
    g.fillStyle(FABRIC_LINE, 1);
    for (let x = 8; x < 25; x += 3.4) g.fillRect(x, 13, 1.2, 15);
    rrect(g, 6, 19.5, 19, 2, 1, BRASS);
    // dial (glow is live) + keys
    rrect(g, 29, 12, 22, 9, 3, 0x3a3140);
    g.fillStyle(IVORY, 0.6);
    for (let x = 32; x < 49; x += 3) g.fillRect(x, 17, 1, 3);
    for (let i = 0; i < 4; i++) rrect(g, 29.5 + i * 5.4, 23.5, 4.4, 5, 1.2, IVORY);
    // feet
    rrect(g, 7, 32, 6, 6, 2, WOOD_DEEP);
    rrect(g, 43, 32, 6, 6, 2, WOOD_DEEP);
  });
}

/** Tone arm drawn live (it moves): pivot → tip in cabinet units, already in screen space. */
export function drawArm(g: G, px: number, py: number, tx: number, ty: number): void {
  g.clear();
  const a = Math.atan2(ty - py, tx - px);
  const len = Math.hypot(tx - px, ty - py);
  const ex = px + Math.cos(a) * len * 0.78, ey = py + Math.sin(a) * len * 0.78;
  // shadow on the deck
  g.lineStyle(9, 0x000000, 0.12);
  g.lineBetween(px + 3, py + 7, tx + 3, ty + 7);
  // counterweight behind the pivot
  g.fillStyle(0x7a808e, 1);
  g.fillCircle(px - Math.cos(a) * 18, py - Math.sin(a) * 18, 11);
  // the arm
  g.lineStyle(8, 0xaab0be, 1);
  g.lineBetween(px, py, ex, ey);
  g.lineStyle(3, 0xe9ecf2, 1);
  g.lineBetween(px, py - 2, ex, ey - 2);
  // headshell
  g.lineStyle(12, 0x3c4152, 1);
  g.lineBetween(ex, ey, tx, ty);
  g.lineStyle(4, 0x6b7184, 1);
  g.lineBetween(ex, ey - 3, tx, ty - 3);
  // pivot cap
  g.fillStyle(0x6b7184, 1);
  g.fillCircle(px, py, 12);
  g.fillStyle(0xd9dde6, 1);
  g.fillCircle(px - 2, py - 3, 6);
}
