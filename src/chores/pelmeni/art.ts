import { FOCAL } from '../../core/style';
import { darker, ell, fill, flower, lighter, paint, paintBoard, paintBowl, paintPin, rgba, rng, rr, type Ctx } from './kit';

/**
 * Baked (1×) textures for the pelmeni chore. Everything is painted with Canvas 2D once per visit
 * (keys 'pelmeni.*' are freed on exit by main.ts and rebuilt on the next visit).
 */
export const DOUGH = 0xf6ead3;
export const DOUGH_EDGE = 0xe6d2ad;
export const MINCE = 0xb5715c;
export const CHERRY = 0x9c1f3a;

/** Dumpling textures are DS×DS, centered; a cut circle has radius DR. */
export const DS = 150;
export const DR = 58;

export type DumplingState = 'circle' | 'filled' | 'folded' | 'done';
export type Kind = 'pelmeni' | 'vareniki';

export const dKey = (state: DumplingState, kind: Kind) => `pelmeni.d.${state}.${state === 'circle' ? 'x' : kind}`;

/** Matte floury surface: soft white haze plus fine specks, kept near the middle of the piece. */
function flour(c: Ctx, cx: number, cy: number, rx: number, ry: number, seed: number, n = 34): void {
  const r = rng(seed);
  for (let i = 0; i < 4; i++) { ell(c, cx + (r() - 0.5) * rx, cy + (r() - 0.5) * ry * 0.8, rx * 0.5, ry * 0.4); fill(c, 0xfffaf0, 0.12); }
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r());
    ell(c, cx + Math.cos(a) * d * rx, cy + Math.sin(a) * d * ry, 0.8 + r() * 2.2, 0.7 + r() * 1.6); fill(c, 0xfffdf6, 0.3 + r() * 0.5);
  }
}

function circle(c: Ctx, cx: number, cy: number): void {
  ell(c, cx + 3, cy + 7, DR, DR * 0.98); fill(c, 0x4a2a30, 0.3);
  ell(c, cx, cy + 4, DR, DR * 0.98); fill(c, DOUGH_EDGE);
  ell(c, cx, cy, DR, DR); fill(c, DOUGH);
  ell(c, cx, cy, DR - 7, DR - 7); fill(c, lighter(DOUGH, 0.25));
  ell(c, cx - 10, cy - 12, DR * 0.6, DR * 0.42); fill(c, 0xfffaf0, 0.28);
  const r = rng(3);
  for (let i = 0; i < 12; i++) {
    const a = r() * Math.PI * 2, d = r() * (DR - 14);
    ell(c, cx + Math.cos(a) * d, cy + Math.sin(a) * d, 2 + r() * 3, 1.5 + r() * 2); fill(c, 0xffffff, 0.35);
  }
  flour(c, cx, cy, DR - 6, DR - 6, 21);
}

function filling(c: Ctx, cx: number, cy: number, kind: Kind): void {
  if (kind === 'pelmeni') {
    ell(c, cx + 2, cy + 4, 25, 21); fill(c, darker(MINCE, 0.3));
    ell(c, cx, cy, 25, 21); fill(c, MINCE);
    const r = rng(9);
    for (let i = 0; i < 9; i++) {
      ell(c, cx + (r() - 0.5) * 34, cy + (r() - 0.5) * 26, 3 + r() * 3, 2.5 + r() * 2); fill(c, i % 3 ? darker(MINCE, 0.25) : 0xe9b9a6, 0.9);
    }
    ell(c, cx - 8, cy - 8, 8, 4); fill(c, 0xffffff, 0.35);
  } else {
    for (const [dx, dy] of [[-11, 5], [11, 5], [0, -9]]) {
      ell(c, cx + dx + 1, cy + dy + 3, 13, 13); fill(c, darker(CHERRY, 0.35));
      ell(c, cx + dx, cy + dy, 13, 13); fill(c, CHERRY);
      ell(c, cx + dx - 4, cy + dy - 4, 4, 3); fill(c, 0xffffff, 0.6);
    }
  }
}

/** Half-moon after folding. Curved edge on top. */
function halfMoon(c: Ctx, cx: number, cy: number, crimp: boolean, big: number): void {
  const R = DR * big, base = cy + R * 0.3;
  const shape = (dy: number) => {
    c.beginPath();
    c.moveTo(cx - R, base + dy);
    c.ellipse(cx, base + dy, R, R * 0.82, 0, Math.PI, Math.PI * 2, false);
    c.quadraticCurveTo(cx, base + dy + R * 0.32, cx - R, base + dy);
    c.closePath();
  };
  shape(5); fill(c, DOUGH_EDGE);
  shape(0); fill(c, DOUGH);
  // belly with filling inside
  ell(c, cx, base - R * 0.22, R * 0.62, R * 0.38); fill(c, lighter(DOUGH, 0.3));
  ell(c, cx - R * 0.25, base - R * 0.38, R * 0.25, R * 0.1); fill(c, 0xffffff, 0.6);
  flour(c, cx, base - R * 0.2, R * 0.8, R * 0.45, 31, 26);
  // pressed edge
  c.beginPath(); c.ellipse(cx, base, R - 7, R * 0.82 - 7, 0, Math.PI + 0.12, Math.PI * 2 - 0.12, false);
  c.lineWidth = 3; c.strokeStyle = rgba(DOUGH_EDGE, 0.9); c.stroke();
  if (crimp) {
    for (let i = 0; i <= 14; i++) {
      const a = Math.PI + 0.1 + (i / 14) * (Math.PI - 0.2);
      const x = cx + Math.cos(a) * (R - 2), y = base + Math.sin(a) * (R * 0.82 - 2);
      ell(c, x, y, 6, 6); fill(c, i % 2 ? DOUGH : lighter(DOUGH, 0.25));
      c.beginPath(); c.moveTo(x, y); c.lineTo(cx + Math.cos(a) * (R - 12), base + Math.sin(a) * (R * 0.82 - 12));
      c.lineWidth = 2; c.strokeStyle = rgba(DOUGH_EDGE); c.stroke();
    }
  }
}

/** The classic pelmen: the filled half-moon curled into a ring, corners pinched together at the bottom, a frilly flap on top. */
function pelmen(c: Ctx, cx: number, cy: number): void {
  const arc = (r: number, a0: number, a1: number, w: number, col: number, dy = 0, alpha = 1) => {
    c.beginPath(); c.arc(cx, cy + dy, r, a0, a1, false); c.lineWidth = w; c.strokeStyle = rgba(col, alpha); c.stroke();
  };
  const D2R = Math.PI / 180;
  // flat flap (the pressed edge) standing up behind the belly, with crimp marks
  arc(37, 205 * D2R, 335 * D2R, 33, DOUGH_EDGE, 3);
  arc(37, 205 * D2R, 335 * D2R, 29, lighter(DOUGH, 0.2));
  for (let i = 0; i <= 8; i++) {
    const a = (210 + i * 15) * D2R;
    c.beginPath(); c.moveTo(cx + Math.cos(a) * 45, cy + Math.sin(a) * 45); c.lineTo(cx + Math.cos(a) * 50, cy + Math.sin(a) * 50);
    c.lineWidth = 2; c.strokeStyle = rgba(DOUGH_EDGE); c.stroke();
  }
  // plump belly curled into a ring (ends meet at the bottom, the middle stays open)
  arc(27, 115 * D2R, 425 * D2R, 32, darker(DOUGH_EDGE, 0.08), 4);
  arc(27, 115 * D2R, 425 * D2R, 28, DOUGH);
  arc(13.5, 115 * D2R, 425 * D2R, 2, DOUGH_EDGE);
  arc(30, 195 * D2R, 285 * D2R, 7, 0xffffff, -2, 0.75);
  flour(c, cx, cy, 30, 28, 41, 22);
  // pinched corners
  for (const s of [-1, 1]) { ell(c, cx + s * 8, cy + 31, 11, 9); fill(c, DOUGH_EDGE); ell(c, cx + s * 8, cy + 29, 10, 8); fill(c, DOUGH); }
  c.beginPath(); c.moveTo(cx, cy + 22); c.lineTo(cx, cy + 37); c.lineWidth = 2.5; c.strokeStyle = rgba(DOUGH_EDGE); c.stroke();
}

export function paintPelmeniArt(scene: Phaser.Scene): void {
  paintBowl(scene, { key: 'pelmeni', body: 0xf7f2e8, rim: 0x3f6fb0, inside: 0xeef2f4, petal: FOCAL.ornamentRed });
  paintBoard(scene, 'pelmeni.board');
  paintPin(scene, 'pelmeni.pin');

  const c0 = DS / 2;
  for (const kind of ['pelmeni', 'vareniki'] as Kind[]) {
    paint(scene, dKey('circle', kind), DS, DS, (c) => circle(c, c0, c0));
    paint(scene, dKey('filled', kind), DS, DS, (c) => { circle(c, c0, c0); filling(c, c0, c0, kind); });
    paint(scene, dKey('folded', kind), DS, DS, (c) => halfMoon(c, c0, c0, false, 1));
    paint(scene, dKey('done', kind), DS, DS, (c) => (kind === 'pelmeni' ? pelmen(c, c0, c0 + 2) : halfMoon(c, c0, c0, true, 1.02)));
  }

  // faceted glass (гранёный стакан), upside down for cutting: 120×150, rim at the bottom
  paint(scene, 'pelmeni.glass', 124, 156, (c) => {
    const top = 8, bot = 146, wT = 46, wB = 58, cx = 62;
    c.beginPath();
    c.moveTo(cx - wT, top); c.lineTo(cx + wT, top); c.lineTo(cx + wB, bot); c.lineTo(cx - wB, bot); c.closePath();
    fill(c, 0xd9ecf2, 0.72);
    // facets
    for (let i = -3; i <= 3; i++) {
      const xt = cx + (i * wT) / 3.5, xb = cx + (i * wB) / 3.5;
      c.beginPath(); c.moveTo(xt, top + 8); c.lineTo(xb, bot - 28); c.lineWidth = i % 2 ? 2 : 4;
      c.strokeStyle = rgba(i < 0 ? 0xffffff : 0x9cc0cc, 0.75); c.stroke();
    }
    // smooth rim band (at the bottom: the glass is upside down)
    rr(c, cx - wB, bot - 26, wB * 2, 24, 8); fill(c, 0xe6f4f8, 0.9);
    rr(c, cx - wB + 6, bot - 22, 30, 6, 3); fill(c, 0xffffff, 0.9);
    // thick base (at the top)
    rr(c, cx - wT, top - 4, wT * 2, 18, 7); fill(c, 0xc4dde6, 0.95);
    rr(c, cx - wT + 6, top - 1, wT * 2 - 12, 5, 2); fill(c, 0xffffff, 0.8);
  });

  // spoon (for the filling)
  paint(scene, 'pelmeni.spoon', 160, 60, (c) => {
    rr(c, 50, 25, 106, 12, 6); fill(c, 0xa9b4c0);
    rr(c, 56, 26, 96, 4, 2); fill(c, 0xffffff, 0.6);
    ell(c, 34, 30, 30, 22); fill(c, 0x9aa6b3);
    ell(c, 32, 28, 26, 18); fill(c, 0xd6dee6);
    ell(c, 26, 23, 10, 5); fill(c, 0xffffff, 0.7);
  });

  // small bowl of filling: drawn on the shared enamel bowl in the scene; here the "mince heap" and "cherry heap"
  paint(scene, 'pelmeni.heap.pelmeni', 220, 80, (c) => {
    ell(c, 110, 50, 104, 28); fill(c, darker(MINCE, 0.2));
    ell(c, 110, 44, 96, 32); fill(c, MINCE);
    const r = rng(4);
    for (let i = 0; i < 40; i++) { ell(c, 30 + r() * 160, 26 + r() * 36, 3 + r() * 4, 2 + r() * 3); fill(c, i % 3 ? darker(MINCE, 0.2) : 0xe9b9a6); }
    ell(c, 84, 30, 26, 7); fill(c, 0xffffff, 0.3);
  });
  paint(scene, 'pelmeni.heap.vareniki', 220, 80, (c) => {
    ell(c, 110, 52, 104, 26); fill(c, 0x6e1228);
    const r = rng(5);
    for (let i = 0; i < 26; i++) {
      const x = 28 + r() * 164, y = 26 + r() * 32;
      ell(c, x, y + 2, 13, 13); fill(c, darker(CHERRY, 0.4));
      ell(c, x, y, 13, 13); fill(c, CHERRY);
      ell(c, x - 4, y - 4, 4, 3); fill(c, 0xffffff, 0.55);
    }
  });

  // coin (5 kopecks, no text: rim + a little star)
  paint(scene, 'pelmeni.coin', 56, 56, (c) => {
    ell(c, 28, 30, 25, 25); fill(c, 0xa8731d);
    ell(c, 28, 28, 25, 25); fill(c, 0xf2c14e);
    ell(c, 28, 28, 19, 19); fill(c, 0xe0a93a);
    c.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 4.5 : 10; c.lineTo(28 + Math.cos(a) * r, 28 + Math.sin(a) * r); }
    c.closePath(); fill(c, 0xfff1b8);
    ell(c, 19, 18, 7, 3); fill(c, 0xffffff, 0.7);
  });

  // ----- pot (кастрюля): 420×300, rim center (210, 64)
  const P = { w: 420, h: 300, rimY: 64, rx: 178, ry: 46 };
  const potBody = 0xf7efe0, potRim = 0xc8383f;
  paint(scene, 'pelmeni.potBack', P.w, P.h, (c) => {
    ell(c, P.w / 2, P.rimY, P.rx, P.ry); fill(c, potRim);
    ell(c, P.w / 2, P.rimY + 2, P.rx - 10, P.ry - 8); fill(c, 0x5d6d7a);
    ell(c, P.w / 2, P.rimY + 12, P.rx - 14, P.ry - 14); fill(c, 0x7d8e9c);
  });
  paint(scene, 'pelmeni.potFront', P.w, P.h, (c) => {
    const cx = P.w / 2;
    const body = () => {
      c.beginPath();
      c.moveTo(cx - P.rx, P.rimY);
      c.lineTo(cx - P.rx + 6, P.h - 50);
      c.quadraticCurveTo(cx - P.rx + 10, P.h - 14, cx - P.rx + 50, P.h - 12);
      c.lineTo(cx + P.rx - 50, P.h - 12);
      c.quadraticCurveTo(cx + P.rx - 10, P.h - 14, cx + P.rx - 6, P.h - 50);
      c.lineTo(cx + P.rx, P.rimY);
      c.ellipse(cx, P.rimY, P.rx, P.ry, 0, 0, Math.PI, false);
      c.closePath();
    };
    // handles
    for (const s of [-1, 1]) {
      rr(c, cx + s * (P.rx + 6) - 24, P.rimY + 40, 48, 22, 11); fill(c, darker(potRim, 0.25));
      rr(c, cx + s * (P.rx + 6) - 22, P.rimY + 38, 44, 16, 8); fill(c, potRim);
    }
    body(); fill(c, potBody);
    c.save(); body(); c.clip();
    rr(c, cx + P.rx - 70, 0, 80, P.h, 0); fill(c, darker(potBody, 0.1));
    rr(c, cx - P.rx + 22, P.rimY + 40, 20, P.h - 140, 10); fill(c, 0xffffff, 0.7);
    rr(c, cx - P.rx, P.h - 36, P.rx * 2, 30, 0); fill(c, darker(potBody, 0.08));
    c.restore();
    // enamel sheen: glossy left band, warm lamp tint, cool shadow on the right
    c.save(); body(); c.clip();
    const sg = c.createLinearGradient(cx - P.rx, 0, cx + P.rx, 0);
    sg.addColorStop(0, 'rgba(255,214,150,0.35)'); sg.addColorStop(0.3, 'rgba(255,255,255,0)'); sg.addColorStop(0.75, 'rgba(60,40,80,0)'); sg.addColorStop(1, 'rgba(60,40,90,0.4)');
    c.fillStyle = sg; c.fillRect(0, 0, P.w, P.h);
    rr(c, cx - P.rx + 52, P.rimY + 44, 9, P.h - 150, 4); fill(c, 0xffffff, 0.6);
    rr(c, cx + P.rx - 56, P.rimY + 50, 6, P.h - 160, 3); fill(c, 0xfff0d0, 0.3);
    c.restore();
    c.beginPath(); c.ellipse(cx, P.rimY, P.rx - 3, P.ry - 3, 0, 0.02, Math.PI - 0.02, false);
    c.lineWidth = 9; c.strokeStyle = rgba(potRim); c.stroke();
    c.beginPath(); c.ellipse(cx, P.rimY - 1, P.rx - 6, P.ry - 6, 0, 0.5, Math.PI - 2.1, false);
    c.lineWidth = 2.5; c.strokeStyle = rgba(0xffffff, 0.55); c.stroke();
    // decal: a big rose with leaves + two small ones
    flower(c, cx + 10, P.rimY + 120, 30, potRim);
    flower(c, cx - 90, P.rimY + 128, 15, 0x3f6fb0);
    flower(c, cx + 104, P.rimY + 128, 15, 0x3f6fb0);
  });

  // electric hot plate (электроплитка) under the pot: 360×86
  paint(scene, 'pelmeni.hob', 360, 86, (c) => {
    rr(c, 8, 22, 344, 60, 20); fill(c, 0x8b929c);
    rr(c, 8, 16, 344, 58, 20); fill(c, 0xe8e2d6);
    rr(c, 24, 22, 312, 8, 4); fill(c, 0xffffff, 0.6);
    ell(c, 300, 48, 15, 15); fill(c, 0x2e3440);
    rr(c, 297, 36, 6, 12, 3); fill(c, 0xffffff, 0.8);
    ell(c, 40, 48, 6, 6); fill(c, 0xf28c28);
  });

  // slotted spoon (шумовка): 250×96, bowl at (52, 48)
  paint(scene, 'pelmeni.skimmer', 250, 96, (c) => {
    rr(c, 88, 42, 158, 14, 7); fill(c, 0x8f9aa6);
    rr(c, 92, 43, 150, 5, 2); fill(c, 0xffffff, 0.55);
    ell(c, 52, 50, 46, 40); fill(c, 0x8f9aa6);
    ell(c, 52, 48, 42, 36); fill(c, 0xc9d2dc);
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
      if (i * i + j * j > 6) continue;
      ell(c, 52 + i * 13, 48 + j * 11, 3.2, 2.8); fill(c, 0x6b7682);
    }
    ell(c, 38, 30, 12, 5); fill(c, 0xffffff, 0.6);
  });

  // plate (white with a blue band and a thin gold line): 400×200
  paint(scene, 'pelmeni.plate', 400, 200, (c) => {
    ell(c, 200, 108, 192, 86); fill(c, 0x9aa7b8, 0.5);
    ell(c, 200, 100, 192, 86); fill(c, 0xfbfaf6);
    ell(c, 200, 100, 180, 78); fill(c, 0x3f6fb0);
    ell(c, 200, 100, 170, 72); fill(c, 0xfbfaf6);
    c.beginPath(); c.ellipse(200, 100, 160, 66, 0, 0, Math.PI * 2); c.lineWidth = 2; c.strokeStyle = rgba(FOCAL.gold); c.stroke();
    ell(c, 200, 104, 120, 46); fill(c, 0xeceae4);
    ell(c, 200, 100, 118, 44); fill(c, 0xfbfaf6);
    ell(c, 130, 62, 40, 8); fill(c, 0xffffff, 0.9);
  });

  // sour cream jar: 120×130
  paint(scene, 'pelmeni.cream', 120, 136, (c) => {
    rr(c, 14, 30, 92, 100, 24); fill(c, 0xbcd3d8, 0.8);
    rr(c, 20, 40, 80, 84, 20); fill(c, 0xfffbf0);
    rr(c, 24, 46, 14, 62, 7); fill(c, 0xffffff, 0.9);
    // foil lid, a little crumpled and lifted
    c.beginPath(); c.moveTo(8, 34); c.quadraticCurveTo(60, 6, 112, 30); c.lineTo(108, 40); c.quadraticCurveTo(60, 24, 12, 44); c.closePath();
    fill(c, 0xd9b44a);
    c.beginPath(); c.moveTo(20, 33); c.quadraticCurveTo(60, 16, 100, 30); c.lineWidth = 3; c.strokeStyle = rgba(0xfff1b8, 0.9); c.stroke();
    // a spoon sticking out
    rr(c, 76, 0, 12, 56, 6); fill(c, 0xa9b4c0);
  });
  paint(scene, 'pelmeni.dollop', 90, 60, (c) => {
    ell(c, 45, 36, 40, 20); fill(c, 0xe9e2d2);
    ell(c, 45, 32, 38, 18); fill(c, 0xfffbf2);
    ell(c, 46, 20, 18, 12); fill(c, 0xfffbf2);
    ell(c, 47, 11, 6, 6); fill(c, 0xfffbf2);
    ell(c, 36, 24, 10, 4); fill(c, 0xffffff);
  });
  // a sprig of dill: 120×130
  paint(scene, 'pelmeni.dill', 120, 130, (c) => {
    c.strokeStyle = rgba(0x3f8a4a); c.lineWidth = 5;
    c.beginPath(); c.moveTo(60, 128); c.quadraticCurveTo(58, 70, 62, 20); c.stroke();
    c.lineWidth = 3;
    for (let i = 0; i < 6; i++) {
      const y = 30 + i * 15, s = i % 2 ? 1 : -1;
      c.beginPath(); c.moveTo(61, y + 10); c.quadraticCurveTo(61 + s * 24, y, 61 + s * 44, y - 10); c.stroke();
      for (let k = 0; k < 4; k++) {
        const x = 61 + s * (14 + k * 9), yy = y + 4 - k * 4;
        c.beginPath(); c.moveTo(x, yy); c.lineTo(x + s * 4, yy - 10); c.moveTo(x, yy); c.lineTo(x + s * 9, yy - 3); c.stroke();
      }
    }
    c.strokeStyle = rgba(0x6fb85a); c.lineWidth = 2;
    c.beginPath(); c.moveTo(62, 22); c.lineTo(58, 8); c.moveTo(62, 22); c.lineTo(70, 9); c.stroke();
  });
  paint(scene, 'pelmeni.dillbit', 14, 14, (c) => {
    c.strokeStyle = rgba(0x4f9f52); c.lineWidth = 2.5;
    c.beginPath(); c.moveTo(2, 12); c.lineTo(12, 2); c.moveTo(7, 7); c.lineTo(3, 2); c.stroke();
  });
  // sugar bowl for vareniki (glass)
  paint(scene, 'pelmeni.sugar', 120, 110, (c) => {
    rr(c, 14, 26, 92, 76, 26); fill(c, 0xbcd3d8, 0.8);
    ell(c, 60, 32, 44, 12); fill(c, 0xffffff);
    const r = rng(2);
    for (let i = 0; i < 20; i++) { ell(c, 22 + r() * 76, 30 + r() * 8, 2, 2); fill(c, 0xe6eef2); }
    rr(c, 24, 44, 12, 44, 6); fill(c, 0xffffff, 0.8);
    rr(c, 74, 2, 12, 44, 6); fill(c, 0xa9b4c0);
  });
}

/** Pot geometry for the scene (texture coordinates, scale 1). */
export const POT = { w: 420, h: 300, rimY: 64, rx: 178, ry: 46, waterY: 86, wrx: 160, wry: 34 };

/** The finished plate for the hub: 64×34 world units, painted at res 3. */
export function paintHubPlate(scene: Phaser.Scene, kind: Kind, lucky: boolean): string {
  const key = `pelmeni.hub.${kind}${lucky ? '.lucky' : ''}`;
  return paint(scene, key, 64, 36, (c) => {
    ell(c, 32, 26, 30, 9); fill(c, 0x5e3b27, 0.25);
    ell(c, 32, 24, 30, 10); fill(c, 0xfbfaf6);
    ell(c, 32, 24, 28, 9); fill(c, 0x3f6fb0);
    ell(c, 32, 24, 26, 8); fill(c, 0xfbfaf6);
    const spots = [[20, 22], [32, 25], [44, 22], [26, 16], [38, 16], [32, 11]];
    for (const [x, y] of spots) {
      if (kind === 'pelmeni') {
        ell(c, x, y + 1.5, 6.5, 5); fill(c, DOUGH_EDGE);
        ell(c, x, y, 6.5, 5); fill(c, DOUGH);
        ell(c, x, y + 0.6, 4, 3); fill(c, lighter(DOUGH, 0.3));
      } else {
        c.beginPath(); c.ellipse(x, y + 2, 7, 6, 0, Math.PI, Math.PI * 2); c.closePath(); fill(c, DOUGH_EDGE);
        c.beginPath(); c.ellipse(x, y + 1, 7, 6, 0, Math.PI, Math.PI * 2); c.closePath(); fill(c, DOUGH);
      }
    }
    if (kind === 'pelmeni') {
      ell(c, 33, 10, 7, 4); fill(c, 0xfffbf2);
      ell(c, 33, 7, 3.5, 2.5); fill(c, 0xfffbf2);
      for (const [x, y] of [[22, 14], [42, 19], [29, 21], [38, 12]]) { c.beginPath(); c.moveTo(x, y); c.lineTo(x + 2.5, y - 2); c.lineWidth = 1; c.strokeStyle = rgba(0x4f9f52); c.stroke(); }
    } else {
      for (const [x, y] of [[30, 9], [36, 10]]) { ell(c, x, y, 2.6, 2.6); fill(c, CHERRY); }
      ell(c, 33, 13, 6, 3); fill(c, 0xfffbf2);
    }
    if (lucky) { ell(c, 50, 14, 3.5, 3.5); fill(c, 0xf2c14e); ell(c, 49, 13, 1.2, 1); fill(c, 0xffffff); }
  }, 3);
}

export { rgba, darker, lighter };
