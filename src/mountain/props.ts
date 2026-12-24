import { at, blob, bulbString, flourish, glow, hgrad, icicles, inside, lace, lerp, line, mix, planks, poly, rect, rgba, rnd, rosette, roofSnow, sagging, snowLoad, taper, vgrad, type Ctx } from '../fair/paint';
import { paintFir, paintStar } from '../fair/fir';
import { paintPerson, type PersonLook } from '../fair/people';
import { bury, lantern, logBar } from '../forest/props';
import type { MountainPalette } from './palette';

/**
 * Painted things of the high places. All share (c, P, x, y, s): (x, y) = middle of the foot, s = 1 stands next to a kid at scale 0.44.
 * Use them inside `fixtures` (baked on the stone, lit by `lights`) or in `M.stamp` (own texture, takes the aurora).
 */
export type MProp = (c: Ctx, P: MountainPalette, x: number, y: number, s?: number) => void;
const TAU = Math.PI * 2, IRON = (P: MountainPalette) => mix(P.iron, P.rockDark, 0.3);

/** Snow banked over a foot: cooler and softer than in the forest */
export const settle = (c: Ctx, P: MountainPalette, x: number, y: number, w: number): void => bury(c, P, x, y, w);

/** Lamp on a crooked iron staff by the path. Flame: LAMP_AT. */
export const LAMP_AT = { x: 13, y: -76 } as const;
export const paintPathLamp: MProp = (c, P, x, y, s = 1) => at(c, x, y, s, () => {
  c.strokeStyle = rgba(IRON(P)); c.lineWidth = 5; c.beginPath(); c.moveTo(-2, 2); c.lineTo(0, -92); c.quadraticCurveTo(2, -108, 13, -106); c.lineTo(13, -98); c.stroke(); c.strokeStyle = rgba(P.rockLit, 0.8); c.lineWidth = 1.6; c.beginPath(); c.moveTo(1, 0); c.lineTo(2.5, -92); c.stroke();
  glow(c, 13, -76, 64, 0xffa040, 0.75); lantern(c, 13, -76, 0.74); snowLoad(c, rnd(3), P, [[4, -109], [16, -108]], () => 8); settle(c, P, 0, 3, 42);
});
/** Hand rope strung between two posts, with a few frozen beads on it */
export function paintRope(c: Ctx, P: MountainPalette, x0: number, y0: number, x1: number, y1: number, h = 34, sag = 14): void {
  for (const [x, y] of [[x0, y0], [x1, y1]]) { c.fillStyle = hgrad(c, x - 4, x + 4, P.woodDeep, P.wood, mix(P.wood, P.snowLit, 0.3)); taper(c, [x, y + 3, x, y - h - 6], 8, 6); c.fillStyle = rgba(P.snowLit); blob(c, x, y - h - 8, 6, 4.5); }
  const p = sagging(x0, y0 - h, x1, y1 - h, sag, 12); line(c, p.flat(), mix(P.wood, 0x1a1030, 0.3), 3.4); line(c, p.map(([a, b]) => [a, b - 1.2]).flat(), mix(P.wood, 0xffe0b0, 0.5), 1.3, 0.8);
}
/** Little pennants on a cord, New Year colours. */
export function paintPennants(c: Ctx, P: MountainPalette, x0: number, y0: number, x1: number, y1: number, sag = 24, size = 13): void {
  const n = Math.max(4, Math.round(Math.hypot(x1 - x0, y1 - y0) / (size * 1.55))), p = sagging(x0, y0, x1, y1, sag, n), cols = [P.red, P.gold, 0x2f9a8a, P.cream, 0x4a62c8]; line(c, p.flat(), P.iron, 1.6);
  for (let i = 0; i < n; i++) { const [a, b] = p[i], [d, e] = p[i + 1], q = cols[i % 5]; poly(c, [lerp(a, d, 0.1), lerp(b, e, 0.1), lerp(a, d, 0.9), lerp(b, e, 0.9), (a + d) / 2 + 2, (b + e) / 2 + size], hgrad(c, a, d, mix(q, P.snowDeep, 0.35), q, mix(q, 0xffffff, 0.15))); }
}

/** The lower station of the old cable car: stone foot, plank house with a great red wheel in its open mouth. Cable leaves at ROPE_AT. */
export const STATION = { w: 380, h: 420, base: 396 } as const;
export const WHEEL_AT = { x: 34, y: -262, r: 50 } as const, ROPE_AT = { x: 70, y: -298 } as const;
export const paintStation: MProp = (c, P, x, y, s = 1) => at(c, x, y, s, () => {
  const r = rnd(12), w = mix(P.wood, 0x8a4a34, 0.25), L = -150, R = 122; c.lineCap = c.lineJoin = 'round';
  // stone foot
  for (let j = 0; j < 3; j++) for (let i = 0; i < 9; i++) { const bx = L - 8 + i * 32 + (j % 2) * 14, bw = 28 + r() * 5; if (bx > R - 4) continue; rect(c, bx, -20 - j * 18, bw, 17, vgrad(c, -20 - j * 18, -3 - j * 18, mix(P.rockLit, P.rock, r() * 0.6), mix(P.rock, P.rockDark, 0.4)), 5); }
  // hall: dark inside, warm lamp
  rect(c, L, -330, R - L, 276, vgrad(c, -330, -54, 0x2a1a30, 0x6a3a2c, 0x3a2026)); glow(c, 0, -190, 150, 0xff9a40, 0.75, 120); planks(c, r, L, -330, 46, 276, w, { size: 15 }); planks(c, r, L, -140, R - L, 86, w, { size: 16, flat: true }); planks(c, r, R - 24, -330, 24, 276, w, { size: 12 });
  // big wheel, spokes
  const W = WHEEL_AT; c.strokeStyle = rgba(0x3a0e14); c.lineWidth = 15; c.beginPath(); c.arc(W.x, W.y + 3, W.r, 0, TAU); c.stroke(); c.strokeStyle = hgrad(c, W.x - W.r, W.x + W.r, P.redDeep, P.red, 0xf07a58); c.lineWidth = 11; c.beginPath(); c.arc(W.x, W.y, W.r, 0, TAU); c.stroke(); for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + 0.3; c.lineWidth = 6; c.beginPath(); c.moveTo(W.x, W.y); c.lineTo(W.x + Math.cos(a) * W.r, W.y + Math.sin(a) * W.r); c.stroke(); } c.fillStyle = rgba(P.gold); blob(c, W.x, W.y, 10, 10); c.fillStyle = rgba(P.goldLit); blob(c, W.x + 2, W.y - 3, 4, 4);
  // window with a clerk's lamp, painted sign board
  rect(c, L + 58, -128, 62, 58, P.redDeep, 4); rect(c, L + 63, -123, 52, 48, vgrad(c, -123, -75, 0xffb850, 0xfff2b8, 0xffb040), 2); c.fillStyle = rgba(0x7a3a1c, 0.75); blob(c, L + 84, -88, 11, 13); blob(c, L + 84, -104, 8, 8); rect(c, L + 87, -123, 4, 48, P.cream); glow(c, L + 89, -98, 80, 0xffa040, 0.6);
  // stairs to the platform
  for (let i = 0; i < 4; i++) { logBar(c, r, P, 26 - i * 0, -8 - i * 14, 112 + 8 - i * 4, -8 - i * 14, 12, 'none', w); snowLoad(c, r, P, [[34, -15 - i * 14], [106, -15 - i * 14]], () => 6); }
  // roof: broad, heavy with snow, lace under it
  poly(c, [L - 34, -316, -14, -392, R + 34, -316, R + 26, -304, -14, -376, L - 26, -304], vgrad(c, -392, -304, mix(P.red, P.woodDeep, 0.3), P.redDeep)); lace(c, L - 28, -304, -14, -376, 17, P.cream, 17); lace(c, -14, -376, R + 28, -304, 17, P.cream, 17); rosette(c, -14, -352, 15, P.goldLit, P.red, 8); flourish(c, P, -2, -336, 0.8); flourish(c, P, -26, -336, 0.8, true);
  roofSnow(c, r, P, [[L - 34, -318], [-86, -354], [-14, -392]], 40, 0.12); roofSnow(c, r, P, [[-14, -394], [62, -356], [R + 34, -318]], 38, 0.12); icicles(c, r, P, [[L - 26, -300], [L + 34, -326]], 34, 10, 0.4); icicles(c, r, P, [[R - 34, -326], [R + 26, -300]], 34, 10, 0.4);
  bulbString(c, P, sagging(L - 24, -298, -14, -366, 10, 14), { r: 3.8, step: 21 }); bulbString(c, P, sagging(-14, -366, R + 26, -298, 10, 14), { r: 3.8, step: 21 });
  settle(c, P, -14, 0, 330);
});
/** Lattice mast of the upper end. Wheel at (0, −MAST.h). */
export const MAST = { h: 210 } as const;
export const paintMast: MProp = (c, P, x, y, s = 1) => at(c, x, y, s, () => {
  const I = IRON(P), h = MAST.h; for (const d of [-1, 1]) { c.fillStyle = rgba(I); taper(c, [d * 26, 4, d * 8, -h], 8, 6); c.fillStyle = rgba(P.rockLit, 0.7); taper(c, [d * 26 + 2, 4, d * 8 + 2, -h], 2, 1.6); } for (let i = 0; i < 6; i++) { const a = i / 6, b = (i + 1) / 6, wa = 26 - 18 * a, wb = 26 - 18 * b; line(c, [-wa, -h * a, wb, -h * b], I, 3); line(c, [wa, -h * a, -wb, -h * b], I, 3); snowLoad(c, rnd(i), P, [[-wb, -h * b - 2], [wb, -h * b - 2]], () => 4); }
  rect(c, -34, -h - 5, 68, 9, P.redDeep, 3); c.strokeStyle = rgba(P.red); c.lineWidth = 7; c.beginPath(); c.arc(0, -h + 14, 17, 0, TAU); c.stroke(); c.fillStyle = rgba(P.gold); blob(c, 0, -h + 14, 5, 5); snowLoad(c, rnd(4), P, [[-32, -h - 7], [32, -h - 7]], () => 11); glow(c, 0, -h - 22, 40, 0xff5a3a, 0.8); c.fillStyle = rgba(0xffc0a0); blob(c, 0, -h - 20, 4, 4); settle(c, P, 0, 4, 88);
});
/** A cabin on its hanger; the rope runs through (CABIN.w/2, CABIN.top). `col` lacquer; `dress`: garland and fir twigs, `load`: presents on the roof, `folk`: who looks out. */
export const CABIN = { w: 150, h: 200, top: 12, base: 190 } as const;
export function paintCabin(c: Ctx, P: MountainPalette, x: number, top: number, s: number, o: { col?: number; dress?: number; load?: boolean; folk?: number } = {}): void {
  at(c, x, top, s, () => {
    const q = o.col ?? P.red, dk = mix(q, 0x160824, 0.55), lt = mix(q, 0xffd0a0, 0.4); c.strokeStyle = rgba(P.iron); c.lineWidth = 6; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(20, 26, 0, 54); c.stroke(); for (const d of [-9, 9]) { c.fillStyle = rgba(P.gold); blob(c, d, -1, 7, 7); c.fillStyle = rgba(P.iron); blob(c, d, -1, 3, 3); }
    const body = (g: Ctx) => { g.roundRect(-58, 58, 116, 112, [20, 20, 30, 30]); }; inside(c, body, () => { c.fillStyle = hgrad(c, -58, 58, dk, q, q, lt); c.fillRect(-60, 56, 120, 116); c.fillStyle = rgba(P.cream); c.fillRect(-60, 126, 120, 8); c.fillStyle = rgba(dk, 0.5); c.fillRect(-60, 158, 120, 14); flourish(c, P, 6, 146, 0.72); flourish(c, P, -6, 146, 0.72, true); });
    for (const [a, w] of [[-48, 28], [-15, 30], [20, 28]]) { rect(c, a - 2, 72, w + 4, 48, P.cream, 7); rect(c, a, 74, w, 44, vgrad(c, 74, 118, 0xffc668, 0xfff2bc, 0xffb04a), 5); }
    if (o.folk) inside(c, (g) => { g.rect(-48, 74, 28, 44); g.rect(-15, 74, 30, 44); g.rect(20, 74, 28, 44); }, () => { const looks: Partial<PersonLook>[] = [{ hat: 'bobble', hatCol: P.red, coat: 0x2f7a5a }, { hat: 'ushanka', hatCol: 0x7a5a40, coat: 0xe0a03a }, { hat: 'shawl', hatCol: 0x2a7a8a, coat: 0x9a2850 }]; for (let i = 0; i < Math.min(3, o.folk!); i++) paintPerson(c, P, [-34, 0, 34][[1, 0, 2][i]], 178, 0.42, { coat: 0, hat: 'cap', hold: 'none', seed: 60 + i, ...looks[i] } as PersonLook); });
    glow(c, 0, 96, 92, 0xffa848, 0.5); rect(c, -64, 50, 128, 13, dk, 6); snowLoad(c, rnd(7), P, [[-58, 49], [-20, 47], [20, 47], [58, 49]], () => 15);
    if (o.load) { for (const [a, w, h, k, b] of [[-30, 34, 26, 0x2f8a7a, P.goldLit], [6, 30, 34, 0xf0e2c8, P.red], [36, 24, 20, 0x4a5ac0, P.cream]]) { rect(c, a - w / 2, 44 - h, w, h, hgrad(c, a - w / 2, a + w / 2, mix(k, 0x140a30, 0.4), k, mix(k, 0xffffff, 0.2)), 3); rect(c, a - 2.5, 44 - h, 5, h, b); blob(c, a - 5, 42 - h, 6, 3.4, 0.5); blob(c, a + 5, 42 - h, 6, 3.4, -0.5); } }
    if (o.dress) { c.fillStyle = rgba(P.needle); for (let i = 0; i <= 16; i++) { const a = -58 + i * 7.25, b = 66 + Math.sin((i / 16) * Math.PI * 3) ** 2 * 9; blob(c, a, b, 7, 4.4, i % 2 ? 0.6 : -0.6); } bulbString(c, P, Array.from({ length: 13 }, (_, i): [number, number] => [-58 + i * 9.7, 66 + Math.sin((i / 12) * Math.PI * 3) ** 2 * 10]), { r: 3.4, step: Math.max(11, 24 - o.dress * 11), wire: false }); }
  });
}

/** The climbers' hut: logs, one warm window, a door with a wreath, a roof almost lost in snow. `guests` 0…1, `book` = a guestbook lies by the door. */
export const HUT = { w: 430, h: 400, base: 372 } as const, HUT_CHIMNEY = { x: 92, y: -322 } as const, HUT_WINDOW = { x: -62, y: -92 } as const;
export function paintRefuge(c: Ctx, P: MountainPalette, x: number, y: number, s = 1, o: { guests?: number; book?: boolean } = {}): void {
  at(c, x, y, s, () => {
    const r = rnd(33), w = mix(P.wood, P.bark, 0.12), G = o.guests ?? 0; c.lineCap = c.lineJoin = 'round';
    // chimney of wild stone
    for (let j = 0; j < 6; j++) for (let i = 0; i < 2; i++) rect(c, 72 + i * 20 + (j % 2) * 3, -312 + j * 17, 19, 16, vgrad(c, -312 + j * 17, -296 + j * 17, mix(P.rockLit, 0xc08a70, 0.3), mix(P.rock, 0x5a3a40, 0.3)), 5); snowLoad(c, r, P, [[70, -315], [114, -315]], () => 14);
    // gable and log walls
    poly(c, [-150, -140, 0, -284, 150, -140], mix(w, 0x140a24, 0.3)); inside(c, (q) => { q.moveTo(-142, -140); q.lineTo(0, -278); q.lineTo(142, -140); q.closePath(); }, () => planks(c, r, -150, -290, 300, 152, mix(w, 0xb06a3c, 0.3), { size: 17 }));
    for (let i = 0; i < 8; i++) logBar(c, r, P, -160 + (i % 2) * 5, -10 - i * 18, 160 - (i % 2) * 5, -10 - i * 18, 19, 'both', mix(w, 0xa0623a, 0.2 + r() * 0.35));
    // round attic window with a paper star
    c.fillStyle = rgba(P.cream); blob(c, 0, -196, 27, 27); c.fillStyle = vgrad(c, -218, -174, 0xffb850, 0xfff0b8); blob(c, 0, -196, 21, 21); const st = paintStar(13); c.drawImage(st, -17, -213, 34, 34); glow(c, 0, -196, 74, 0xffa848, 0.7);
    // door with a wreath
    rect(c, 46, -128, 70, 126, P.redDeep, [10, 10, 0, 0] as unknown as number); planks(c, r, 52, -122, 58, 120, mix(P.red, P.woodDeep, 0.28), { size: 15 }); c.fillStyle = rgba(P.goldLit); blob(c, 102, -58, 4, 4); c.strokeStyle = rgba(P.needle); c.lineWidth = 9; c.beginPath(); c.arc(81, -84, 16, 0, TAU); c.stroke(); c.strokeStyle = rgba(P.needleLit); c.lineWidth = 3; c.setLineDash([3, 5]); c.beginPath(); c.arc(81, -85, 17, 0, TAU); c.stroke(); c.setLineDash([]); for (let i = 0; i < 6; i++) { c.fillStyle = rgba(i % 2 ? P.red : P.goldLit); blob(c, 81 + Math.cos(i * 1.05) * 16, -84 + Math.sin(i * 1.05) * 16, 3.4, 3.4); }
    // window: somebody is always in
    const X = -118, Y = -122, ww = 112, hh = 74; rect(c, X - 9, Y - 9, ww + 18, hh + 18, hgrad(c, X, X + ww, mix(P.cream, 0x3a2850, 0.4), P.cream, 0xffffff), 5); inside(c, (q) => q.rect(X, Y, ww, hh), () => { c.fillStyle = vgrad(c, Y, Y + hh, 0xffb44a, 0xfff2ba, 0xffc05a); c.fillRect(X, Y, ww, hh); glow(c, X + 60, Y + 20, 60, 0xffffff, 0.5); c.fillStyle = rgba(0x8a4420, 0.8); for (let i = 0; i < 3; i++) poly(c, [X + 18, Y + 18 + i * 13, X + 4 - i * 3, Y + 38 + i * 13, X + 32 + i * 3, Y + 38 + i * 13], 0xa85a26); const n = Math.round(G * 4); for (let i = 0; i < n; i++) paintPerson(c, P, X + 46 + i * 19, Y + hh + 56 - (i % 2) * 5, 0.46, { coat: [0x2f6a78, 0x9a2850, 0xe0a03a, 0x5a3a7a][i], hat: (['ushanka', 'shawl', 'bobble', 'cap'] as const)[i], hatCol: [0x8a6448, 0xe8b04a, P.red, 0x2f6a78][i], hold: 'cup', beard: i === 0 ? 0xe8e0dc : undefined, seed: 80 + i }); rect(c, X, Y + hh - 9, ww, 9, 0x8a4a24); rect(c, X + 66, Y + hh - 25, 18, 16, 0xe8e0d0, 4); });
    rect(c, X + ww / 2 - 2.5, Y, 5, hh, P.cream); rect(c, X, Y + 25, ww, 4, P.cream); glow(c, X + ww / 2, Y + 40, 130, 0xff9a40, 0.55); for (const d of [0, 1]) { const sx = d ? X + ww + 11 : X - 41; planks(c, r, sx, Y - 6, 30, hh + 12, P.redDeep, { size: 10 }); rosette(c, sx + 15, Y + 34, 9, P.goldLit, P.red); } snowLoad(c, r, P, [[X - 8, Y + hh + 9], [X + ww + 8, Y + hh + 9]], () => 9);
    // roof
    poly(c, [-184, -124, 0, -306, 184, -124, 168, -110, 0, -276, -168, -110], P.woodDeep); lace(c, -172, -110, 0, -278, 17, P.cream, 17); lace(c, 0, -278, 172, -110, 17, P.cream, 17);
    roofSnow(c, r, P, [[-190, -126], [-126, -190], [-62, -250], [0, -304]], 58, 0.12); roofSnow(c, r, P, [[0, -306], [62, -250], [126, -190], [190, -126]], 56, 0.12); icicles(c, r, P, [[-176, -104], [-120, -160]], 40, 12, 0.5); icicles(c, r, P, [[120, -160], [176, -104]], 40, 12, 0.5);
    bulbString(c, P, sagging(-172, -104, 0, -268, 14, 18), { r: 4.6, step: 23 }); bulbString(c, P, sagging(0, -268, 172, -104, 14, 18), { r: 4.6, step: 23 });
    // life by the wall: skis, bench, woodpile
    for (const [a, b] of [[-196, -186], [-184, -180]]) { c.fillStyle = rgba(mix(P.red, 0x3a1020, 0.15)); taper(c, [a + 6, 0, a, b, a - 7, b - 12], 9, 6); } for (let j = 0; j < 3; j++) for (let i = 0; i < 4 - j; i++) { const a = 140 + i * 17 + j * 8, b = -9 - j * 15; c.fillStyle = rgba(P.bark); blob(c, a, b, 9, 9); c.fillStyle = rgba(mix(0xd8a870, P.snowShade, 0.25)); blob(c, a, b, 7, 7); c.strokeStyle = rgba(0x8a5a3a, 0.7); c.lineWidth = 1; c.beginPath(); c.arc(a, b, 3.6, 0, TAU); c.stroke(); } snowLoad(c, r, P, [[136, -20], [160, -52], [196, -18]], () => 13);
    if (o.book) { rect(c, -30, -34, 54, 6, P.wood, 2); rect(c, -24, -30, 6, 30, P.woodDeep); rect(c, 12, -30, 6, 30, P.woodDeep); poly(c, [-22, -40, -3, -36, -3, -48, -22, -53], 0xf8ecd0); poly(c, [16, -40, -3, -36, -3, -48, 16, -53], 0xfff8e4); c.fillStyle = rgba(P.red); c.fillRect(-4, -50, 2.4, 16); for (let i = 0; i < 3; i++) line(c, [2, -46 + i * 3.6, 12, -48 + i * 3.6], 0x7a4a5a, 1); glow(c, -3, -46, 46, 0xffc870, 0.5); }
    settle(c, P, 0, 2, 400);
  });
}

/** Mouth of the ice cave: blue light from inside, a collar of icicles. `lit` 0…1 = how many crystals and creatures are awake. */
export const CAVE = { w: 300, h: 300, base: 270 } as const;
export function paintCaveMouth(c: Ctx, P: MountainPalette, x: number, y: number, s = 1, lit = 0): void {
  at(c, x, y, s, () => {
    const r = rnd(71), hole = (q: Ctx) => { q.moveTo(-104, 6); q.bezierCurveTo(-124, -70, -110, -150, -66, -186); q.bezierCurveTo(-30, -226, 34, -224, 66, -190); q.bezierCurveTo(116, -146, 122, -66, 100, 6); q.closePath(); };
    // the rock leans over it, then a collar of thick old ice
    for (let i = 0; i < 30; i++) { const a = Math.PI * (0.98 + 1.04 * (i / 29)), k = 34 + r() * 34, px = Math.cos(a) * 128, py = -84 + Math.sin(a) * 134; poly(c, [px - k * 0.8, py + k * 0.5, px - k * 0.5, py - k * 0.6, px + k * 0.3, py - k * 0.8, px + k * 0.8, py - k * 0.1, px + k * 0.5, py + k * 0.7], mix(mix(P.rockDark, P.rock, r()), P.rockLit, r() * 0.35)); }
    c.lineWidth = 26; c.strokeStyle = vgrad(c, -220, 0, P.iceBody, P.iceDeep, P.rockDark); c.beginPath(); hole(c); c.stroke(); for (let i = 0; i < 46; i++) { const a = Math.PI * (1.04 + 0.92 * (i / 45)), px = Math.cos(a) * 116, py = -92 + Math.sin(a) * 116, k = 13 + r() * 20, t = a + (r() - 0.5) * 0.9; poly(c, [px - Math.sin(t) * k * 0.5, py + Math.cos(t) * k * 0.5, px + Math.cos(t) * k, py + Math.sin(t) * k, px + Math.sin(t) * k * 0.5, py - Math.cos(t) * k * 0.5, px - Math.cos(t) * k * 0.6, py - Math.sin(t) * k * 0.6], mix(mix(P.iceDeep, P.iceBody, r()), P.iceGlint, r() * r())); }
    inside(c, hole, () => {
      const g = c.createRadialGradient(10, -64, 6, 0, -80, 175); [[0, 0xd8fbff], [0.1, 0x8ae4ff], [0.3, 0x3a98e0], [0.58, 0x173f98], [1, 0x07123a]].forEach(([o, q]) => g.addColorStop(o, rgba(mix(q, P.iceDeep, 0.3 + (1 - lit) * 0.32)))); c.fillStyle = g; c.fillRect(-140, -240, 280, 260);
      // galleries going in, one behind another
      for (let j = 0; j < 4; j++) { const k = 0.42 + j * 0.17; c.fillStyle = vgrad(c, -200, 0, mix([0x3a9ae8, 0x2368b8, 0x143c84, 0x0a1f52][j], P.rockDark, 0.3), mix([0x3a9ae8, 0x2368b8, 0x143c84, 0x0a1f52][j], 0x8ae0ff, 0.1 + lit * 0.12)); c.beginPath(); c.rect(-150, -250, 300, 280); for (let i = 0; i <= 26; i++) { const a = (i / 26) * TAU, z = i === 26 ? 1 : 1 + (r() - 0.5) * 0.12 * (i ? 1 : 0); c[i ? 'lineTo' : 'moveTo'](8 - j * 3 + Math.cos(-a) * 104 * k * z, -80 + j * 2 + Math.sin(-a) * 116 * k * z); } c.closePath(); c.fill('evenodd'); }
      c.fillStyle = vgrad(c, -26, 8, mix(0x2c6cc8, 0x8ae0ff, 0.3), 0x1c3f90); c.beginPath(); c.ellipse(4, 4, 96, 26, 0, 0, TAU); c.fill(); glow(c, 8, -74, 100, 0x9af4ff, 0.15 + 0.08 * lit);
      const cols = [0x7ff0ff, 0xc0a0ff, 0xff9ad0, 0x9affc8, 0xffe08a]; const n = 5 + Math.round(lit * 9); for (let i = 0; i < n; i++) { const d = i % 2 ? 1 : -1, px = d * (92 - r() * 34), py = -4 - r() * 14, h = 26 + r() * 44, a = -d * (0.1 + r() * 0.34), q = cols[i % 5]; c.save(); c.translate(px, py); c.rotate(a); const on = i < 5 + lit * 9 && lit > 0; if (on) glow(c, 0, -h * 0.5, h * 1.2, q, 0.7); for (const f of [-1, 1]) poly(c, [0, 0, f * 9, -4, f * 7, -h * 0.72, 0, -h], mix(on ? q : P.iceBody, f < 0 ? 0x1a3a90 : 0xffffff, f < 0 ? 0.35 : 0.45)); c.restore(); }
    });
    icicles(c, r, P, [[-78, -178], [-40, -206], [0, -214], [40, -206], [80, -172]], 74, 10, 0); snowLoad(c, r, P, [[-128, -160], [-88, -212], [-34, -240], [30, -240], [88, -214], [126, -164]], (k) => 12 + 13 * Math.abs(Math.sin(k * 7))); settle(c, P, -108, 4, 90); settle(c, P, 108, 4, 90);
    // pale light spilling on the snow
    glow(c, 0, 18, 170, 0x6ad8ff, 0.4 + lit * 0.25, 38);
  });
}

/** The balloon. Envelope on its own canvas (BALLOON), the basket hangs under it. */
export const BALLOON = { w: 260, h: 390, base: 382 } as const;
export type BalloonPattern = 'gores' | 'stars' | 'zigzag' | 'snow' | 'plain';
export function paintBalloon(c: Ctx, P: MountainPalette, x: number, y: number, s: number, o: { c?: number; d?: number; p?: BalloonPattern; folk?: boolean; gifts?: boolean } = {}): void {
  at(c, x, y, s, () => {
    const A = o.c ?? P.red, B = o.d ?? P.cream, p = o.p ?? 'gores', cy = -258, R = 116, env = (q: Ctx) => { q.moveTo(-26, -86); q.bezierCurveTo(-46, -138, -R - 4, -176, -R, cy); q.bezierCurveTo(-R, -336, -62, -374, 0, -374); q.bezierCurveTo(62, -374, R, -336, R, cy); q.bezierCurveTo(R + 4, -176, 46, -138, 26, -86); q.closePath(); };
    for (const d of [-1, 1]) for (const k of [0.4, 1]) line(c, [d * 24 * k, -90, d * 22 * k, -50], P.woodDeep, 2);
    inside(c, env, () => {
      c.fillStyle = rgba(A); c.fillRect(-130, -380, 260, 300); const n = 8; if (p === 'gores' || p === 'stars' || p === 'plain') for (let i = 0; i < n; i++) { const a0 = -Math.cos((i / n) * Math.PI), a1 = -Math.cos(((i + 1) / n) * Math.PI); c.fillStyle = rgba(p === 'plain' ? mix(A, B, i % 2 ? 0.16 : 0) : p === 'stars' ? mix(A, 0x0a0a30, i % 2 ? 0.14 : 0) : i % 2 ? B : A); c.beginPath(); c.moveTo(0, -376); c.bezierCurveTo(a0 * 90, -350, a0 * 132, -210, a0 * 28, -84); c.lineTo(a1 * 28, -84); c.bezierCurveTo(a1 * 132, -210, a1 * 90, -350, 0, -376); c.fill(); }
      if (p === 'zigzag') for (let j = 0; j < 5; j++) { c.strokeStyle = rgba(B); c.lineWidth = 13; c.beginPath(); for (let i = 0; i <= 12; i++) c.lineTo(-126 + i * 21, -344 + j * 50 + (i % 2 ? 11 : -11) + Math.cos(((i - 6) / 6) * 1.4) * 12); c.stroke(); }
      const star = (X: number, Y: number, z: number, q: number) => { c.fillStyle = rgba(q); c.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 5, m = k % 2 ? z * 0.46 : z; c.lineTo(X + Math.cos(a) * m, Y + Math.sin(a) * m); } c.fill(); }; if (p === 'stars') for (const [a, b, z] of [[0, -270, 30], [-62, -300, 13], [62, -300, 13], [-74, -232, 15], [74, -232, 15], [-34, -196, 11], [34, -196, 11], [0, -336, 12]]) star(a, b, z, B);
      if (p === 'snow') for (const [a, b, z] of [[0, -266, 36], [-68, -290, 16], [68, -290, 16], [-60, -212, 14], [60, -212, 14], [0, -338, 13]]) for (let k = 0; k < 6; k++) { const q = (k * Math.PI) / 3; line(c, [a, b, a + Math.cos(q) * z, b + Math.sin(q) * z], B, z * 0.13); line(c, [a + Math.cos(q + 0.4) * z * 0.72, b + Math.sin(q + 0.4) * z * 0.72, a + Math.cos(q) * z * 0.5, b + Math.sin(q) * z * 0.5, a + Math.cos(q - 0.4) * z * 0.72, b + Math.sin(q - 0.4) * z * 0.72], B, z * 0.1); }
      c.fillStyle = rgba(mix(B, P.gold, 0.6)); c.beginPath(); c.ellipse(0, -186, 108, 17, 0, 0, Math.PI); c.ellipse(0, -199, 110, 16, 0, Math.PI, 0, true); c.fill(); for (let i = -4; i <= 4; i++) rosette(c, i * 23, -179 - Math.abs(i) * 2.4 + 2, 7, P.red, P.cream, 6);
      // volume: cold on the left, lit from the fire below, sheen
      c.globalCompositeOperation = 'multiply'; c.fillStyle = hgrad(c, -R, R, 0x5a5ab0, 0xb8b4e4, 0xffffff, 0xffffff, 0xc4c0e8); c.fillRect(-130, -380, 260, 300); c.globalCompositeOperation = 'source-over'; glow(c, 0, -96, 130, 0xffb050, 0.95, 120); glow(c, 42, -318, 60, 0xffffff, 0.35, 44);
    });
    snowLoad(c, rnd(5), P, [[-64, -356], [-34, -370], [0, -376], [30, -371]], () => 13); rect(c, -28, -92, 56, 9, P.gold, 4); bulbString(c, P, sagging(-104, -210, 104, -210, 34, 18), { r: 3.6, step: 22 });
    // fire and basket
    glow(c, 0, -66, 44, 0xffb040, 1); c.fillStyle = '#ffe9a0'; c.beginPath(); c.moveTo(-6, -54); c.quadraticCurveTo(-9, -70, 0, -86); c.quadraticCurveTo(9, -70, 6, -54); c.fill(); rect(c, -9, -55, 18, 7, P.iron, 2);
    if (o.folk) { paintPerson(c, P, -10, 26, 0.36, { coat: 0x2f7a5a, hat: 'bobble', hatCol: P.red, size: 0.9, hold: 'none', seed: 91 }); paintPerson(c, P, 12, 28, 0.34, { coat: 0x9a2850, hat: 'ushanka', hatCol: 0xd8c4b0, hold: 'none', seed: 92 }); }
    if (o.gifts !== false) { rect(c, -20, -56 + 6, 16, 16, 0x2f8a7a, 2); rect(c, -14, -50, 4, 16, P.goldLit); rect(c, 4, -54, 15, 18, P.cream, 2); rect(c, 10, -54, 4, 18, P.red); }
    inside(c, (q) => q.roundRect(-33, -40, 66, 42, [4, 4, 13, 13]), () => { c.fillStyle = hgrad(c, -33, 33, 0x5a3020, 0xb8783c, 0xd89a54); c.fillRect(-34, -42, 68, 46); for (let j = 0; j < 6; j++) for (let i = 0; i < 9; i++) { c.fillStyle = rgba((i + j) % 2 ? 0xe0a860 : 0x7a4424, 0.6); c.fillRect(-33 + i * 7.6, -40 + j * 7, 7, 5); } }); rect(c, -37, -44, 74, 8, mix(P.red, P.woodDeep, 0.2), 4); snowLoad(c, rnd(8), P, [[-34, -45], [34, -45]], () => 5);
  });
}

/** Summit fir: small, wind-bent, dressed. Returns nothing; its star is live (see beings: `addStar`). */
export const PEAK_FIR = { w: 240, h: 330, base: 312, star: -286 } as const;
export const paintPeakFir: MProp = (c, P, x, y, s = 1) => { const f = paintFir(P, { h: 286 * s, seed: 9, dress: 0.55, snow: 1.25, slots: 0 }); c.drawImage(f.img, x - f.cx, y - f.base); settle(c, P, x, y + 2, 130 * s); };
/** Bench under the sky: a rug, a thermos, two cups that steam. */
export const paintBench: MProp = (c, P, x, y, s = 1) => at(c, x, y, s, () => {
  const r = rnd(8); for (const d of [-44, 44]) logBar(c, r, P, d - 10, -9, d + 10, -9, 20, 'none'); logBar(c, r, P, -70, -27, 70, -27, 17, 'both'); inside(c, (q) => { q.moveTo(-34, -37); q.lineTo(28, -37); q.lineTo(32, -6); q.lineTo(-30, -6); q.closePath(); }, () => { for (let i = 0; i < 7; i++) { c.fillStyle = rgba([P.red, P.cream, 0x2f7a78, P.gold][i % 4]); c.fillRect(-36 + i * 10, -40, 10.4, 40); } c.fillStyle = 'rgba(20,10,50,0.28)'; c.fillRect(-40, -26, 80, 24); });
  rect(c, 40, -62, 13, 27, hgrad(c, 40, 53, 0x7a1a24, P.red, 0xff9a80), 3); rect(c, 41, -68, 11, 7, 0xd8dcf0, 2); for (const a of [-52, -40]) { rect(c, a - 5, -45, 10, 9, P.cream, 2); } snowLoad(c, r, P, [[-68, -37], [-56, -37]], () => 7); snowLoad(c, r, P, [[56, -37], [68, -37]], () => 7); settle(c, P, 0, 2, 150);
});
/** Stacked stones that say "you are on the way", with a flagpole hole at the top (0, −70). */
export const paintCairn: MProp = (c, P, x, y, s = 1) => at(c, x, y, s, () => {
  const r = rnd(15); for (const [a, b, w, h] of [[-20, -10, 30, 13], [18, -11, 28, 14], [-2, -28, 34, 13], [3, -45, 24, 10], [-1, -59, 15, 8]]) { c.fillStyle = vgrad(c, b - h, b + h, P.rockLit, P.rock, P.rockDark); c.beginPath(); for (let i = 0; i < 9; i++) { const q = (i / 9) * TAU, z = 0.88 + r() * 0.24; c.lineTo(a + Math.cos(q) * w * z * 0.8, b + Math.sin(q) * h * z * 0.85); } c.fill(); snowLoad(c, r, P, [[a - w * 0.5, b - h * 0.7], [a + w * 0.5, b - h * 0.7]], () => 7); } settle(c, P, 0, 2, 96);
});
/** Brass telescope on a tripod, looking up to the right. */
export const SCOPE = { w: 130, h: 130, base: 122 } as const;
export const paintScope: MProp = (c, P, x, y, s = 1) => at(c, x, y, s, () => {
  for (const [a, b] of [[-26, 0], [24, 2], [4, 5]]) { c.fillStyle = hgrad(c, a - 4, a + 4, P.woodDeep, P.wood); taper(c, [0, -62, a, b], 5, 6); } c.save(); c.translate(0, -68); c.rotate(-0.62); rect(c, -34, -8, 36, 16, vgrad(c, -8, 8, P.goldLit, P.gold, P.goldDeep), 4); rect(c, 0, -11, 48, 22, vgrad(c, -11, 11, 0xf08a6a, P.red, P.redDeep), 4); rect(c, 44, -13, 8, 26, vgrad(c, -13, 13, P.goldLit, P.gold, P.goldDeep), 3); rect(c, -42, -5, 9, 10, P.iron, 2); snowLoad(c, rnd(2), P, [[4, -12], [40, -12]], () => 6); c.restore(); settle(c, P, 0, 4, 84);
});
/** Frozen waterfall pouring down the wall from (x, y), w wide, h long. */
export function paintIcefall(c: Ctx, P: MountainPalette, x: number, y: number, w: number, h: number, seed = 1): void {
  const r = rnd(seed + 90); for (let i = 0; i < w / 5; i++) { const a = x + (r() - 0.5) * w, l = h * (0.45 + 0.6 * r()) * (1 - Math.abs(a - x) / w * 0.7), t = 7 + r() * 13, q = mix(mix(P.iceDeep, P.iceBody, 0.3 + r() * 0.7), P.iceGlint, r() * 0.6); c.fillStyle = vgrad(c, y, y + l, mix(P.iceGlint, P.snowLit, 0.4), q, mix(P.iceBody, P.iceGlint, 0.5)); taper(c, [a, y - 4, a + (r() - 0.5) * 5, y + l * 0.5, a + (r() - 0.5) * 4, y + l], t, 1.5); c.fillStyle = rgba(P.iceGlint, 0.75); taper(c, [a + t * 0.2, y + 8, a + t * 0.16, y + l * 0.7], t * 0.16, 0.6); }
  snowLoad(c, r, P, [[x - w * 0.6, y - 2], [x, y - 8], [x + w * 0.6, y - 2]], () => 15);
}
/** Trodden steps along a line of points. */
export function paintSteps(c: Ctx, P: MountainPalette, p: number[], gap = 19): void {
  let left = 0, n = 0; for (let i = 0; i < p.length - 2; i += 2) { const dx = p[i + 2] - p[i], dy = p[i + 3] - p[i + 1], l = Math.hypot(dx, dy) || 1; for (; left < l; left += gap, n++) { const k = left / l, side = n % 2 ? 4.4 : -4.4, X = p[i] + dx * k, Y = p[i + 1] + dy * k + side, a = Math.atan2(dy, dx); c.fillStyle = rgba(P.snowDeep, 0.55); blob(c, X, Y, 7, 3.1, a); c.fillStyle = rgba(P.snowLit, 0.55); blob(c, X, Y + 3.3, 6, 1.1, a); } left -= l; }
}
/** A present. */
export function paintGift(c: Ctx, P: MountainPalette, x: number, y: number, w: number, h: number, a = P.red, b = P.goldLit): void { rect(c, x - w / 2, y - h, w, h, hgrad(c, x - w / 2, x + w / 2, mix(a, 0x140a30, 0.45), a, mix(a, 0xffffff, 0.2)), 4); rect(c, x - w * 0.08, y - h, w * 0.16, h, b); rect(c, x - w / 2, y - h * 0.62, w, h * 0.15, b); c.fillStyle = rgba(b); blob(c, x - w * 0.17, y - h - 3, w * 0.18, h * 0.09, 0.5); blob(c, x + w * 0.17, y - h - 3, w * 0.18, h * 0.09, -0.5); snowLoad(c, rnd(w), P, [[x - w * 0.42, y - h], [x - w * 0.2, y - h]], () => 6); }
/** A hut the size of a thumbnail, far up the wall. `on` = somebody is home: windows, smoke, a garland. */
export function paintTinyHut(c: Ctx, P: MountainPalette, x: number, y: number, s = 1, on = false): void { at(c, x, y, s, () => { const w = mix(P.wood, P.rock, on ? 0.15 : 0.5); if (on) { c.strokeStyle = rgba(P.snowLit, 0.3); c.lineWidth = 5; c.beginPath(); c.moveTo(9, -34); c.quadraticCurveTo(20, -48, 11, -60); c.quadraticCurveTo(4, -72, 16, -86); c.stroke(); } rect(c, 6, -36, 6, 13, P.rock); rect(c, -17, -18, 34, 19, hgrad(c, -17, 17, mix(w, P.rockDark, 0.4), w)); poly(c, [-17, -17, 0, -31, 17, -17], w); for (const X of [-10, 4]) rect(c, X, -13, 7, 8, on ? 0xffe08a : mix(P.rockDark, P.haze, 0.2), 1); c.strokeStyle = rgba(P.snowLit); c.lineWidth = 7; c.beginPath(); c.moveTo(-22, -17); c.lineTo(0, -34); c.lineTo(22, -17); c.stroke(); c.fillStyle = rgba(P.snowShade); taper(c, [-22, -14, 0, -31], 2, 2); taper(c, [22, -14, 0, -31], 2, 2); if (on) { glow(c, 0, -8, 50, 0xffa040, 0.85); for (let i = 0; i < 5; i++) { c.fillStyle = rgba(P.bulbs[i % P.bulbs.length]); blob(c, -16 + i * 8, -15 + Math.sin(i * 1.57) ** 2 * 2, 1.7, 1.7); } } settle(c, P, 0, 1, 48); }); }
/** An animal made of light and ice, about 60 high. The creatures the cave wakes. */
export function paintIceCreature(c: Ctx, P: MountainPalette, kind: 'hare' | 'fox' | 'owl' | 'deer' | 'bear' | 'fish' | 'bird', x: number, y: number, s = 1, col = 0x7ff0ff): void {
  at(c, x, y, s, () => {
    glow(c, 0, -26, 56, col, 0.34); const f = vgrad(c, -62, 0, mix(col, 0xffffff, 0.6), mix(col, P.iceDeep, 0.3), mix(col, 0xffffff, 0.2)); c.fillStyle = f; const e = (a: number, b: number, w: number, h: number, r = 0) => blob(c, a, b, w, h, r), t = (p: number[], a: number, b: number) => taper(c, p, a, b);
    if (kind === 'hare') { e(-3, -15, 17, 14); e(13, -30, 10, 9); t([9, -36, 3, -60], 7, 4); t([14, -38, 13, -62], 7, 4); e(-19, -16, 5, 5); e(8, -3, 11, 4); e(-10, -3, 12, 4); }
    else if (kind === 'fox') { e(-2, -18, 19, 11); t([14, -22, 22, -34], 12, 10); e(24, -36, 9, 8); t([28, -36, 40, -32], 8, 2); t([19, -41, 17, -52], 7, 1); t([26, -42, 27, -53], 7, 1); t([-18, -18, -36, -22, -46, -40], 9, 13); for (const a of [-14, -6, 8, 14]) t([a, -14, a, 0], 6, 4); }
    else if (kind === 'owl') { e(0, -24, 17, 23); t([-10, -42, -14, -54], 8, 1); t([10, -42, 14, -54], 8, 1); t([-15, -30, -20, -8], 8, 3); t([15, -30, 20, -8], 8, 3); }
    else if (kind === 'deer') { e(-4, -28, 19, 11); t([10, -32, 18, -50], 11, 8); e(21, -53, 8, 6); for (const a of [-18, -10, 6, 12]) t([a, -24, a, 0], 5, 3); c.strokeStyle = f; c.lineWidth = 3; for (const d of [-1, 1]) { c.beginPath(); c.moveTo(18, -57); c.quadraticCurveTo(18 + d * 15, -64, 18 + d * 13, -82); c.moveTo(18 + d * 9, -65); c.lineTo(18 + d * 22, -72); c.stroke(); } }
    else if (kind === 'bear') { e(-3, -21, 27, 18); e(24, -28, 12, 11); e(17, -38, 4, 4); e(28, -38, 4, 4); t([32, -26, 38, -24], 9, 7); for (const a of [-20, -9, 8, 17]) t([a, -14, a, -1], 11, 10); }
    else if (kind === 'fish') { e(0, -30, 22, 11); t([-18, -30, -34, -40], 6, 13); t([-18, -30, -34, -20], 6, 13); t([0, -38, -7, -48], 10, 2); }
    else { e(0, -28, 14, 9); e(13, -34, 7, 6.4); t([18, -34, 26, -33], 5, 1); t([-10, -28, -30, -24], 8, 4); t([0, -32, -16, -52], 12, 3); t([2, -22, 2, -2], 2, 2); }
    c.fillStyle = rgba(0x0a1c50); const [ex, ey] = { hare: [16, -31], fox: [26, -38], owl: [-6, -34], deer: [23, -54], bear: [27, -30], fish: [13, -32], bird: [15, -35] }[kind]; blob(c, ex, ey, kind === 'owl' ? 3.4 : 2, kind === 'owl' ? 3.4 : 2); if (kind === 'owl') blob(c, 6, -34, 3.4, 3.4); c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(-12, -28); c.lineTo(-2, -20); c.lineTo(8, -27); c.stroke();
  });
}
