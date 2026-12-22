import { FOCAL } from '../../core/style';
import type { FinishOpts } from '../../core/look';
import { KITCHEN_FINISH, darker, ell, fill, flower, lighter, paint, paintBoard, paintBowl, paintPin, rgba, rng, rr, type Ctx } from './kit';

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

/** Dumpling textures are baked at 2× (they are shown big while shaping): image scale = DT × wanted scale. */
export const DT = 0.5;

/** Look of the finished plate in the hub (saved since v1). */
export type Kind = 'pelmeni' | 'vareniki';
export type Filling = 'meat' | 'potato' | 'cherry';
export type Shape = 'ring' | 'moon' | 'ushki' | 'pouch';
export const FILLINGS: Filling[] = ['meat', 'potato', 'cherry'];
export const SHAPES: Shape[] = ['ring', 'moon', 'ushki', 'pouch'];
export const FILL_COLOR: Record<Filling, number> = { meat: MINCE, potato: 0xf2d27a, cherry: CHERRY };

export type Surprise = 'coin' | 'pepper' | 'wish';
export const SURPRISES: Surprise[] = ['coin', 'pepper', 'wish'];
export type Person = 'granny' | 'grandpa' | 'sister';

export const KEY = {
  circle: 'pelmeni.d.circle', folded: 'pelmeni.d.folded',
  filled: (f: Filling) => `pelmeni.d.filled.${f}`,
  done: (s: Shape) => `pelmeni.d.done.${s}`,
  burst: (f: Filling) => `pelmeni.d.burst.${f}`,
  heap: (f: Filling) => `pelmeni.heap.${f}`,
  item: (s: Surprise) => `pelmeni.i.${s}`,
  face: (p: Person, wow = false) => `pelmeni.f.${p}${wow ? '.wow' : ''}`,
};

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

function filling(c: Ctx, cx: number, cy: number, kind: Filling): void {
  if (kind === 'potato') {
    ell(c, cx + 2, cy + 4, 26, 21); fill(c, 0xc79a45);
    ell(c, cx, cy, 26, 21); fill(c, FILL_COLOR.potato);
    ell(c, cx - 5, cy - 6, 17, 11); fill(c, 0xffe7a3);
    const r = rng(12);
    for (let i = 0; i < 8; i++) { ell(c, cx + (r() - 0.5) * 36, cy + (r() - 0.5) * 26, 3.4, 1.6); fill(c, 0xa8672a, 0.85); }
    ell(c, cx - 9, cy - 9, 7, 3.5); fill(c, 0xffffff, 0.5);
  } else if (kind === 'meat') {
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

/** «Ушки»: a tall folded flap with the two corners wrapped forward like little ears. */
function ushki(c: Ctx, cx: number, cy: number): void {
  const flap = (dy: number, k: number) => {
    c.beginPath(); c.moveTo(cx - 46 * k, cy + 18 + dy);
    c.bezierCurveTo(cx - 44 * k, cy - 22 + dy, cx - 16 * k, cy - 54 * k + dy, cx, cy - 56 * k + dy);
    c.bezierCurveTo(cx + 16 * k, cy - 54 * k + dy, cx + 44 * k, cy - 22 + dy, cx + 46 * k, cy + 18 + dy);
    c.quadraticCurveTo(cx, cy + 50 + dy, cx - 46 * k, cy + 18 + dy); c.closePath();
  };
  flap(5, 1); fill(c, darker(DOUGH_EDGE, 0.08));
  flap(0, 1); fill(c, DOUGH);
  flap(3, 0.8); fill(c, lighter(DOUGH, 0.25));
  c.beginPath(); c.moveTo(cx - 30, cy - 18); c.quadraticCurveTo(cx - 14, cy - 44, cx, cy - 46); c.quadraticCurveTo(cx + 14, cy - 44, cx + 30, cy - 18);
  c.lineWidth = 2.5; c.strokeStyle = rgba(DOUGH_EDGE); c.stroke();
  ell(c, cx, cy + 10, 33, 23); fill(c, 0xe9d8b6, 0.7);
  ell(c, cx, cy + 6, 32, 22); fill(c, lighter(DOUGH, 0.4));
  ell(c, cx - 10, cy - 3, 13, 5); fill(c, 0xffffff, 0.8);
  flour(c, cx, cy, 34, 30, 51, 22);
  for (const s of [-1, 1]) {
    const ear = (dy: number, k: number) => {
      c.beginPath(); c.moveTo(cx + s * 50, cy + 2 + dy);
      c.bezierCurveTo(cx + s * 60 * k, cy + 28 + dy, cx + s * 26, cy + 48 * k + dy, cx - s * 6, cy + 38 + dy);
      c.bezierCurveTo(cx + s * 10, cy + 26 + dy, cx + s * 32, cy + 22 + dy, cx + s * 50, cy + 2 + dy); c.closePath();
    };
    ear(4, 1); fill(c, darker(DOUGH_EDGE, 0.1));
    ear(0, 1); fill(c, s < 0 ? DOUGH : lighter(DOUGH, 0.15));
  }
}

/** «Мешочек»: gathered pleats and a little top-knot. */
function pouch(c: Ctx, cx: number, cy: number): void {
  ell(c, cx + 2, cy + 18, 50, 36); fill(c, darker(DOUGH_EDGE, 0.1));
  ell(c, cx, cy + 13, 50, 36); fill(c, DOUGH);
  ell(c, cx - 6, cy + 8, 36, 24); fill(c, lighter(DOUGH, 0.3));
  for (let i = -4; i <= 4; i++) {
    c.beginPath(); c.moveTo(cx + i * 2.4, cy - 24); c.quadraticCurveTo(cx + i * 9, cy - 8, cx + i * 11, cy + 14 - Math.abs(i) * 3);
    c.lineWidth = 3; c.strokeStyle = rgba(DOUGH_EDGE, 0.95); c.stroke();
    c.beginPath(); c.moveTo(cx + i * 2.4 - 3, cy - 22); c.quadraticCurveTo(cx + i * 9 - 4, cy - 8, cx + i * 11 - 4, cy + 10 - Math.abs(i) * 3);
    c.lineWidth = 2; c.strokeStyle = rgba(0xffffff, 0.6); c.stroke();
  }
  ell(c, cx, cy - 24, 13, 8); fill(c, darker(DOUGH_EDGE, 0.08));
  for (let i = 0; i < 6; i++) { const a = Math.PI + (i / 5) * Math.PI; ell(c, cx + Math.cos(a) * 15, cy - 31 + Math.sin(a) * 9, 8, 8); fill(c, i % 2 ? DOUGH : lighter(DOUGH, 0.25)); }
  ell(c, cx, cy - 32, 11, 7); fill(c, lighter(DOUGH, 0.3));
  ell(c, cx - 22, cy + 6, 9, 14); fill(c, 0xffffff, 0.5);
  flour(c, cx, cy + 10, 40, 26, 61, 20);
}

/** Overcooked: a split, floppy skin with the filling peeking out. */
function burst(c: Ctx, cx: number, cy: number, f: Filling): void {
  ell(c, cx + 2, cy + 8, 52, 38); fill(c, darker(DOUGH_EDGE, 0.12), 0.85);
  ell(c, cx, cy + 3, 52, 38); fill(c, 0xefe2c8);
  for (const [x, y, r] of [[-46, 14, 14], [44, 18, 16], [-20, 34, 14], [24, -30, 13]]) { ell(c, cx + x, cy + y, r, r * 0.7); fill(c, 0xefe2c8); }
  c.beginPath(); c.moveTo(cx - 38, cy - 6); c.lineTo(cx - 12, cy - 20); c.lineTo(cx + 8, cy - 14); c.lineTo(cx + 38, cy - 10); c.lineTo(cx + 26, cy + 16); c.lineTo(cx, cy + 12); c.lineTo(cx - 26, cy + 18); c.closePath();
  fill(c, darker(FILL_COLOR[f], 0.3));
  filling(c, cx, cy, f);
  ell(c, cx - 24, cy - 24, 14, 5); fill(c, 0xffffff, 0.6);
}

/** Family busts, 190×190, bottom edge = table line. `wow`: big eyes and an open mouth. */
function face(c: Ctx, who: Person, wow: boolean): void {
  const cx = 95, cy = 92, skin = who === 'grandpa' ? 0xf0b994 : 0xf7cba8;
  const coat = who === 'granny' ? 0x3f6fb0 : who === 'grandpa' ? 0x4f7a56 : 0xd8434e;
  // shoulders + knitted band
  c.beginPath(); c.moveTo(12, 190); c.bezierCurveTo(14, 146, 50, 138, cx, 138); c.bezierCurveTo(140, 138, 176, 146, 178, 190); c.closePath(); fill(c, coat);
  c.save(); c.clip();
  ell(c, 160, 190, 50, 50); fill(c, darker(coat, 0.3), 0.6);
  for (let i = 0; i < 9; i++) { c.beginPath(); c.moveTo(16 + i * 20, 176); c.lineTo(26 + i * 20, 166); c.lineTo(36 + i * 20, 176); c.lineWidth = 4; c.strokeStyle = rgba(0xfff4e2, 0.85); c.stroke(); }
  c.restore();
  if (who === 'granny') { // kerchief behind + knot
    ell(c, cx, cy - 6, 66, 66); fill(c, 0xa92f3c);
    ell(c, cx, cy - 9, 64, 64); fill(c, FOCAL.ornamentRed);
  } else if (who === 'grandpa') {
    for (const s of [-1, 1]) { ell(c, cx + s * 50, cy + 2, 16, 26); fill(c, 0xe4e4ea); ell(c, cx + s * 52, cy + 8, 11, 14); fill(c, skin); }
  } else {
    ell(c, cx, cy - 10, 60, 58); fill(c, 0x8a5230);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 4; i++) { ell(c, cx + s * (58 + i * 3), cy + 14 + i * 17, 13 - i, 12); fill(c, i % 2 ? 0x8a5230 : 0xa4683e); }
      ell(c, cx + s * 70, cy + 80, 13, 8); fill(c, 0x3f6fb0); ell(c, cx + s * 70, cy + 80, 4, 4); fill(c, 0xffffff, 0.8);
    }
  }
  ell(c, cx, cy + 8, 50, 52); fill(c, darker(skin, 0.14));
  ell(c, cx - 2, cy + 5, 48, 50); fill(c, skin);
  ell(c, cx - 14, cy - 14, 26, 18); fill(c, 0xffe6cc, 0.5);
  for (const s of [-1, 1]) { ell(c, cx + s * 28, cy + 22, 12, 8); fill(c, 0xee8a78, 0.55); }
  if (who === 'granny') {
    c.beginPath(); c.ellipse(cx, cy - 9, 64, 64, 0, Math.PI * 1.02, Math.PI * 1.98); c.quadraticCurveTo(cx + 36, cy - 34, cx, cy - 36); c.quadraticCurveTo(cx - 36, cy - 34, cx - 62, cy - 12); c.closePath(); fill(c, FOCAL.ornamentRed);
    for (const [x, y] of [[-36, -44], [0, -56], [36, -44]]) flower(c, cx + x, cy + y, 9, 0xfff4e2);
    ell(c, cx - 20, cy - 33, 18, 7); fill(c, 0xe9e6ea); ell(c, cx + 20, cy - 33, 18, 7); fill(c, 0xe9e6ea);
    for (const s of [-1, 1]) { c.beginPath(); c.moveTo(cx, cy + 56); c.quadraticCurveTo(cx + s * 26, cy + 54, cx + s * 30, cy + 76); c.quadraticCurveTo(cx + s * 10, cy + 72, cx, cy + 58); c.closePath(); fill(c, s < 0 ? FOCAL.ornamentRed : 0xa92f3c); }
  } else if (who === 'grandpa') {
    c.beginPath(); c.moveTo(cx - 52, cy - 12); c.bezierCurveTo(cx - 48, cy - 66, cx + 48, cy - 66, cx + 52, cy - 12); c.quadraticCurveTo(cx + 30, cy - 38, cx, cy - 34); c.quadraticCurveTo(cx - 30, cy - 38, cx - 52, cy - 12); c.closePath(); fill(c, 0xe4e4ea);
    ell(c, cx - 18, cy - 46, 20, 6); fill(c, 0xffffff, 0.8);
  } else {
    c.beginPath(); c.moveTo(cx - 54, cy + 2); c.bezierCurveTo(cx - 54, cy - 64, cx + 54, cy - 64, cx + 54, cy + 2); c.quadraticCurveTo(cx + 34, cy - 30, cx + 6, cy - 32); c.quadraticCurveTo(cx - 34, cy - 26, cx - 54, cy + 2); c.closePath(); fill(c, 0x9a6038);
    ell(c, cx - 14, cy - 44, 22, 6); fill(c, 0xd09a62, 0.7);
  }
  // eyes
  for (const s of [-1, 1]) {
    const x = cx + s * 19, y = cy + 4;
    if (wow) { ell(c, x, y, 10, 11); fill(c, 0xffffff); ell(c, x, y + 1, 5, 5.5); fill(c, 0x3a2a30); ell(c, x - 2, y - 2, 2, 2); fill(c, 0xffffff); }
    else { ell(c, x, y, 5, 6.5); fill(c, 0x3a2a30); ell(c, x - 1.6, y - 2.4, 1.7, 1.7); fill(c, 0xffffff); }
    c.beginPath(); c.moveTo(x - 10, y - (wow ? 19 : 13)); c.quadraticCurveTo(x, y - (wow ? 26 : 18), x + 10, y - (wow ? 19 : 13));
    c.lineWidth = who === 'grandpa' ? 6 : 3.5; c.strokeStyle = rgba(who === 'sister' ? 0x7a4628 : 0xd2ccd2); c.stroke();
    if (who === 'grandpa') { ell(c, x, y, 15, 14); c.lineWidth = 3; c.strokeStyle = rgba(0x8a6a3a); c.stroke(); }
  }
  ell(c, cx, cy + 18, 7, 6); fill(c, darker(skin, 0.18)); ell(c, cx - 1, cy + 16, 5, 4); fill(c, lighter(skin, 0.2));
  if (wow) { ell(c, cx, cy + 38, 10, 12); fill(c, 0x7a2a30); ell(c, cx, cy + 44, 7, 4); fill(c, 0xe8707a); }
  else { c.beginPath(); c.moveTo(cx - 15, cy + 31); c.quadraticCurveTo(cx, cy + 45, cx + 15, cy + 31); c.lineWidth = 4; c.strokeStyle = rgba(0xa8433e); c.stroke(); }
  if (who === 'grandpa') for (const s of [-1, 1]) { c.beginPath(); c.moveTo(cx, cy + 24); c.bezierCurveTo(cx + s * 14, cy + 20, cx + s * 34, cy + 28, cx + s * 38, cy + 40); c.bezierCurveTo(cx + s * 24, cy + 42, cx + s * 6, cy + 38, cx, cy + 28); c.closePath(); fill(c, s < 0 ? 0xf4f4f8 : 0xdcdce6); }
  if (who === 'sister') for (const [x, y] of [[-26, 14], [-20, 18], [22, 14], [28, 18]]) { ell(c, cx + x, cy + y, 1.6, 1.6); fill(c, 0xc8794e, 0.8); }
}

/** Soft finish for doughy things: no per-column relief (it streaks on concentric shapes). */
const SOFT: FinishOpts = { relief: false, gradient: KITCHEN_FINISH.gradient, brush: 0.03 };

export function paintPelmeniArt(scene: Phaser.Scene): void {
  paintBowl(scene, { key: 'pelmeni', body: 0xf7f2e8, rim: 0x3f6fb0, inside: 0xeef2f4, petal: FOCAL.ornamentRed });
  paintBoard(scene, 'pelmeni.board');
  paintPin(scene, 'pelmeni.pin');

  const c0 = DS / 2;
  const d = (key: string, draw: (c: Ctx) => void) => paint(scene, key, DS, DS, draw, 2, false, SOFT);
  d(KEY.circle, (c) => circle(c, c0, c0));
  d(KEY.folded, (c) => halfMoon(c, c0, c0, false, 1));
  for (const f of FILLINGS) {
    d(KEY.filled(f), (c) => { circle(c, c0, c0); filling(c, c0, c0, f); });
    d(KEY.burst(f), (c) => burst(c, c0, c0, f));
  }
  // a warm contact shadow keeps the pale dough readable on the white plate
  const sh = (c: Ctx, dy: number, rx: number, ry: number) => { for (let i = 0; i < 4; i++) { ell(c, c0 + 3, c0 + dy, rx + i * 3, ry + i * 3); fill(c, 0x7a4a38, 0.13); } };
  d(KEY.done('ring'), (c) => { sh(c, 10, 47, 42); pelmen(c, c0, c0 + 2); });
  d(KEY.done('moon'), (c) => { sh(c, 14, 56, 18); halfMoon(c, c0, c0, true, 1.02); });
  d(KEY.done('ushki'), (c) => { sh(c, 20, 48, 30); ushki(c, c0, c0); });
  d(KEY.done('pouch'), (c) => { sh(c, 20, 48, 34); pouch(c, c0, c0); });

  for (const p of ['granny', 'grandpa', 'sister'] as Person[]) for (const wow of [false, true])
    paint(scene, KEY.face(p, wow), 190, 190, (c) => face(c, p, wow), 1, false, SOFT);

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
  paint(scene, KEY.heap('meat'), 220, 80, (c) => {
    ell(c, 110, 50, 104, 28); fill(c, darker(MINCE, 0.2));
    ell(c, 110, 44, 96, 32); fill(c, MINCE);
    const r = rng(4);
    for (let i = 0; i < 40; i++) { ell(c, 30 + r() * 160, 26 + r() * 36, 3 + r() * 4, 2 + r() * 3); fill(c, i % 3 ? darker(MINCE, 0.2) : 0xe9b9a6); }
    ell(c, 84, 30, 26, 7); fill(c, 0xffffff, 0.3);
  });
  paint(scene, KEY.heap('cherry'), 220, 80, (c) => {
    ell(c, 110, 52, 104, 26); fill(c, 0x6e1228);
    const r = rng(5);
    for (let i = 0; i < 26; i++) {
      const x = 28 + r() * 164, y = 26 + r() * 32;
      ell(c, x, y + 2, 13, 13); fill(c, darker(CHERRY, 0.4));
      ell(c, x, y, 13, 13); fill(c, CHERRY);
      ell(c, x - 4, y - 4, 4, 3); fill(c, 0xffffff, 0.55);
    }
  });

  paint(scene, KEY.heap('potato'), 220, 80, (c) => {
    ell(c, 110, 50, 104, 28); fill(c, 0xd0a24c);
    ell(c, 110, 44, 96, 32); fill(c, FILL_COLOR.potato);
    ell(c, 90, 34, 56, 16); fill(c, 0xffe7a3);
    const r = rng(6);
    for (let i = 0; i < 26; i++) { ell(c, 30 + r() * 160, 26 + r() * 36, 5, 2); fill(c, 0xa8672a, 0.8); }
  });

  // flour bag with a folk label: 150×170, opening at the top
  paint(scene, 'pelmeni.flour', 150, 170, (c) => {
    c.beginPath(); c.moveTo(22, 30); c.quadraticCurveTo(6, 100, 14, 156); c.quadraticCurveTo(75, 174, 136, 156); c.quadraticCurveTo(144, 100, 128, 30); c.closePath(); fill(c, 0xe8d3ab);
    ell(c, 75, 30, 53, 14); fill(c, 0xc9ae7e); ell(c, 75, 31, 45, 10); fill(c, 0xfffaf0);
    c.beginPath(); c.moveTo(22, 30); c.quadraticCurveTo(30, 48, 75, 46); c.quadraticCurveTo(120, 48, 128, 30); c.lineWidth = 8; c.strokeStyle = rgba(0xf6e6c6); c.stroke();
    ell(c, 75, 104, 40, 36); fill(c, 0xfff8ec); flower(c, 75, 100, 17, FOCAL.ornamentRed);
    rr(c, 26, 60, 9, 82, 4); fill(c, 0xffffff, 0.4);
  });
  // enamel water jug, spout to the left: 160×170
  paint(scene, 'pelmeni.jug', 160, 170, (c) => {
    c.beginPath(); c.arc(126, 90, 28, -1.4, 1.5); c.lineWidth = 13; c.strokeStyle = rgba(0x2f5a94); c.stroke();
    c.beginPath(); c.moveTo(34, 24); c.lineTo(8, 12); c.lineTo(36, 58); c.closePath(); fill(c, 0x3f6fb0);
    c.beginPath(); c.moveTo(34, 20); c.quadraticCurveTo(46, 70, 20, 112); c.quadraticCurveTo(18, 156, 44, 162); c.lineTo(108, 162); c.quadraticCurveTo(134, 156, 132, 112); c.quadraticCurveTo(108, 70, 118, 20); c.closePath(); fill(c, 0xf4f1ea);
    ell(c, 76, 20, 42, 11); fill(c, 0x3f6fb0); ell(c, 76, 21, 34, 7); fill(c, 0xa9d3dc);
    rr(c, 34, 92, 11, 54, 5); fill(c, 0xffffff, 0.9); flower(c, 78, 114, 17, 0x3f6fb0);
  });
  // seasonings, 110×120 each
  const pot = (key: string, body: number, top: (c: Ctx) => void) => paint(scene, key, 110, 120, (c) => {
    ell(c, 55, 58, 44, 13); fill(c, darker(body, 0.25)); top(c);
    c.beginPath(); c.moveTo(11, 58); c.quadraticCurveTo(14, 108, 38, 112); c.lineTo(72, 112); c.quadraticCurveTo(96, 108, 99, 58); c.ellipse(55, 58, 44, 13, 0, 0, Math.PI); c.closePath(); fill(c, body);
    rr(c, 22, 76, 8, 24, 4); fill(c, 0xffffff, 0.45);
  });
  pot('pelmeni.s.onion', 0x3f6fb0, (c) => {
    ell(c, 55, 50, 38, 20); fill(c, 0xe8e2c4); const r = rng(14);
    for (let i = 0; i < 34; i++) { rr(c, 20 + r() * 64, 32 + r() * 28, 9, 6, 2); fill(c, [0xffffff, 0xf0ecd0, 0xd9d8a8][i % 3]); }
  });
  pot('pelmeni.s.salt', 0xf4f1ea, (c) => {
    ell(c, 55, 50, 38, 18); fill(c, 0xffffff); ell(c, 44, 44, 18, 6); fill(c, 0xe4ecf4);
    c.beginPath(); c.moveTo(66, 46); c.lineTo(92, 8); c.lineWidth = 8; c.strokeStyle = rgba(0xb97a48); c.stroke();
  });
  paint(scene, 'pelmeni.s.pepper', 110, 120, (c) => {
    c.beginPath(); c.moveTo(34, 112); c.quadraticCurveTo(24, 92, 42, 70); c.quadraticCurveTo(30, 52, 40, 38); c.lineTo(70, 38); c.quadraticCurveTo(80, 52, 68, 70); c.quadraticCurveTo(86, 92, 76, 112); c.closePath(); fill(c, 0x8a4f2a);
    ell(c, 55, 26, 21, 17); fill(c, 0xa4633a); ell(c, 55, 7, 6, 6); fill(c, 0xd9b44a);
    rr(c, 36, 36, 38, 7, 3); fill(c, 0xd9b44a); rr(c, 42, 78, 7, 28, 3); fill(c, 0xffffff, 0.35);
  });
  pot('pelmeni.s.starch', 0x4f8f5f, (c) => { ell(c, 55, 48, 38, 20); fill(c, 0xfdf9f0); ell(c, 48, 40, 20, 8); fill(c, 0xffffff); });
  pot('pelmeni.s.cinnamon', 0x9a6238, (c) => {
    for (const [x, a] of [[34, -0.3], [52, 0], [70, 0.28]]) { c.save(); c.translate(x, 56); c.rotate(a); rr(c, -7, -48, 14, 54, 5); fill(c, 0x8a4a24); rr(c, -3, -46, 4, 48, 2); fill(c, 0xc98250); c.restore(); }
  });
  // butter: 120×100
  paint(scene, 'pelmeni.butter', 120, 100, (c) => {
    ell(c, 60, 76, 56, 18); fill(c, 0x9fb6cc); ell(c, 60, 72, 56, 18); fill(c, 0xf6f8fb);
    rr(c, 22, 30, 76, 42, 8); fill(c, 0xe3b63e); rr(c, 22, 24, 76, 26, 8); fill(c, 0xffe08a); rr(c, 30, 28, 40, 6, 3); fill(c, 0xffffff, 0.6);
  });
  paint(scene, 'pelmeni.pat', 90, 60, (c) => {
    ell(c, 45, 40, 42, 16); fill(c, 0xf6cf5a, 0.75); rr(c, 24, 14, 42, 28, 7); fill(c, 0xe9bd45); rr(c, 24, 10, 42, 22, 7); fill(c, 0xffe08a); rr(c, 30, 14, 20, 5, 2); fill(c, 0xffffff, 0.7);
  });
  // surprises, 64×64
  paint(scene, KEY.item('pepper'), 64, 64, (c) => {
    c.beginPath(); c.moveTo(14, 22); c.bezierCurveTo(16, 50, 40, 62, 60, 52); c.bezierCurveTo(46, 50, 38, 36, 34, 16); c.closePath(); fill(c, 0xc9262e);
    c.beginPath(); c.moveTo(20, 26); c.quadraticCurveTo(26, 44, 42, 50); c.lineWidth = 4; c.strokeStyle = rgba(0xff9a8a, 0.8); c.stroke();
    ell(c, 23, 18, 13, 7); fill(c, 0x4f8f5f); c.beginPath(); c.moveTo(22, 16); c.quadraticCurveTo(20, 6, 10, 4); c.lineWidth = 5; c.strokeStyle = rgba(0x3f7a4a); c.stroke();
  });
  paint(scene, KEY.item('wish'), 64, 64, (c) => {
    rr(c, 8, 20, 48, 26, 6); fill(c, 0xe6cf9e); rr(c, 8, 17, 48, 26, 6); fill(c, 0xfff6de);
    ell(c, 8, 31, 6, 14); fill(c, 0xd9bd84); ell(c, 56, 31, 6, 14); fill(c, 0xd9bd84);
    rr(c, 28, 14, 8, 32, 3); fill(c, FOCAL.ornamentRed); for (const s of [-1, 1]) { ell(c, 32 + s * 8, 14, 8, 5); fill(c, FOCAL.ornamentRed); }
  });

  // coin (5 kopecks, no text: rim + a little star)
  paint(scene, KEY.item('coin'), 64, 64, (c) => {
    c.translate(4, 4);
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
