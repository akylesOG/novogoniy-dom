import { blob, clamp, lerp, mix, noise1, rgba, rng, snowLoad, taper, type Ctx, type Rng } from './paint';
import type { ForestPalette } from './palette';
import { gnarl } from './trees';

/**
 * Painted props. All share one signature: (c, P, x, y, s) with (x, y) = middle of the foot, s = scale (1 ≈ right next
 * to a 0.5-scale kid). Call them inside addForest({ paint }) so the baked light falls on them too, or on your own canvas.
 */
export type Prop = (c: Ctx, P: ForestPalette, x: number, y: number, s?: number, seed?: number) => void;

const at = (c: Ctx, x: number, y: number, s: number, fn: () => void) => { c.save(); c.translate(x, y); c.scale(s, s); c.lineCap = 'round'; c.lineJoin = 'round'; fn(); c.restore(); };
const wood = (P: ForestPalette) => mix(P.pineBark, 0x9a6240, 0.45);

/** Feathered patch of colour. */
function softSpot(c: Ctx, col: number, a: number, X: number, Y: number, rx: number, ry: number): void {
  c.save(); c.translate(X, Y); c.scale(1, ry / rx);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, rx); g.addColorStop(0, rgba(col, a)); g.addColorStop(0.6, rgba(col, a * 0.85)); g.addColorStop(1, rgba(col, 0));
  c.fillStyle = g; c.fillRect(-rx, -rx, rx * 2, rx * 2); c.restore();
}
/** Snow banked up OVER the foot of something you just drew, so it sinks in instead of standing on a plate. */
export function bury(c: Ctx, P: ForestPalette, x: number, y: number, w: number): void {
  softSpot(c, mix(P.snow, P.snowShade, 0.5), 1, x - w * 0.04, y + w * 0.05, w * 0.62, w * 0.12);
  softSpot(c, mix(P.snow, P.snowLit, 0.3), 0.85, x + w * 0.08, y + w * 0.015, w * 0.5, w * 0.06);
}

/** Dent + drifted snow where something stands in the snow. */
export function footDrift(c: Ctx, P: ForestPalette, x: number, y: number, w: number): void {
  softSpot(c, P.snowDeep, 0.5, x - w * 0.12, y + w * 0.08, w * 0.78, w * 0.16);
  softSpot(c, mix(P.snow, P.snowShade, 0.35), 0.95, x, y + 3, w * 0.62, w * 0.085);
  softSpot(c, P.snowLit, 0.6, x + w * 0.1, y - 1, w * 0.42, w * 0.035);
}

/** Round log lying along (x0,y0)→(x1,y1); `end` paints the sawn face. */
export function logBar(c: Ctx, r: Rng, P: ForestPalette, x0: number, y0: number, x1: number, y1: number, d: number, end: 'left' | 'right' | 'both' | 'none' = 'right', col = wood(P)): void {
  const a = Math.atan2(y1 - y0, x1 - x0), l = Math.hypot(x1 - x0, y1 - y0);
  c.save(); c.translate(x0, y0); c.rotate(a);
  const g = c.createLinearGradient(0, -d / 2, 0, d / 2); g.addColorStop(0, rgba(mix(col, P.snowLit, 0.3))); g.addColorStop(0.28, rgba(col)); g.addColorStop(1, rgba(mix(col, P.dark, 0.72)));
  c.fillStyle = g; c.beginPath(); c.roundRect(0, -d / 2, l, d, d * 0.3); c.fill();
  for (let i = 0; i < l / 7; i++) { const X = r() * l * 0.9, Y = (r() - 0.5) * d * 0.8; c.strokeStyle = rgba(r() < 0.6 ? P.dark : mix(col, P.snowLit, 0.35), 0.16 + r() * 0.2); c.lineWidth = 0.8 + r(); c.beginPath(); c.moveTo(X, Y); c.lineTo(X + 6 + r() * 18, Y + (r() - 0.5) * 2); c.stroke(); }
  const face = (X: number) => {
    const f = mix(0xe0b27c, P.snowShade, P.phase === 'day' ? 0.05 : 0.32);
    c.fillStyle = rgba(mix(col, P.dark, 0.4)); blob(c, X, 0, d * 0.3, d * 0.52); c.fillStyle = rgba(f); blob(c, X, 0, d * 0.25, d * 0.44);
    c.strokeStyle = rgba(mix(f, P.bark, 0.6), 0.6); c.lineWidth = Math.max(0.7, d * 0.03); for (const q of [0.3, 0.6]) { c.beginPath(); c.ellipse(X, 0, d * 0.25 * q, d * 0.44 * q, 0, 0, Math.PI * 2); c.stroke(); }
  };
  if (end === 'right' || end === 'both') face(l); if (end === 'left' || end === 'both') face(0);
  c.restore();
}

export const paintLog: Prop = (c, P, x, y, s = 1, seed = 1) => at(c, x, y, s, () => {
  const r = rng(seed + 60); footDrift(c, P, 0, 0, 170); logBar(c, r, P, -80, -18, 78, -14, 34, 'right', mix(P.bark, P.pineBark, 0.5));
  snowLoad(c, r, P, [[-76, -36], [-30, -38], [20, -36], [68, -32]], (k) => 20 + 8 * Math.sin(k * 5 + seed), 1, 0.05);
});

export const paintStump: Prop = (c, P, x, y, s = 1, seed = 1) => at(c, x, y, s, () => {
  const r = rng(seed + 20), b = mix(P.bark, P.pineBark, 0.4);
  footDrift(c, P, 0, 0, 120);
  const g = c.createLinearGradient(-40, 0, 40, 0); g.addColorStop(0, rgba(mix(b, P.dark, 0.7))); g.addColorStop(0.7, rgba(b)); g.addColorStop(1, rgba(mix(b, P.snowLit, 0.35)));
  c.fillStyle = g; c.beginPath(); c.moveTo(-52, 2); c.quadraticCurveTo(-34, -12, -34, -56); c.lineTo(34, -56); c.quadraticCurveTo(36, -12, 54, 2); c.fill();
  for (let i = 0; i < 26; i++) { const X = (r() - 0.5) * 62; c.strokeStyle = rgba(P.dark, 0.2 + r() * 0.3); c.lineWidth = 1 + r() * 1.6; c.beginPath(); c.moveTo(X, -50 + r() * 20); c.lineTo(X * 1.18, -14 + r() * 12); c.stroke(); }
  c.fillStyle = rgba(mix(0xd8a870, P.snowShade, 0.3)); blob(c, 0, -56, 34, 10);
  snowLoad(c, r, P, [[-28, -60], [-8, -64], [12, -64], [28, -59]], () => 30, 1, 0);
  bury(c, P, 0, 2, 130);
});

/** Forester's hut: log gable, deep snow roof, one lit window. ≈ 330 × 330 at s = 1. Light: hutLights(x, y, s). */
export const paintHut: Prop = (c, P, x, y, s = 1, seed = 1) => at(c, x, y, s, () => {
  const r = rng(seed + 9), w = wood(P), hw = 124, wall = -112, apex = -252;
  footDrift(c, P, 0, 2, 350);
  // chimney
  c.fillStyle = rgba(mix(0x9a5546, P.snowDeep, 0.35)); c.fillRect(46, -290, 34, 90); c.fillStyle = rgba(mix(0xc27a5c, P.snowLit, 0.15)); c.fillRect(68, -290, 12, 90);
  for (let i = 0; i < 6; i++) { c.fillStyle = rgba(P.dark, 0.35); c.fillRect(46, -280 + i * 14, 34, 1.6); }
  snowLoad(c, r, P, [[44, -292], [62, -295], [82, -292]], () => 26, 1, 0);
  // gable planks
  c.save(); c.beginPath(); c.moveTo(-hw - 8, wall); c.lineTo(0, apex); c.lineTo(hw + 8, wall); c.closePath(); c.clip();
  for (let X = -hw - 10; X < hw + 10; X += 18) { c.fillStyle = rgba(mix(mix(w, P.dark, 0.42), P.snowLit, r() * 0.08)); c.fillRect(X, apex, 17, 160); c.fillStyle = rgba(P.dark, 0.6); c.fillRect(X + 16.4, apex, 1.8, 160); }
  const sh = c.createLinearGradient(0, apex, 0, wall); sh.addColorStop(0, rgba(P.dark, 0.75)); sh.addColorStop(1, rgba(P.dark, 0.1)); c.fillStyle = sh; c.fillRect(-150, apex, 300, 150); c.restore();
  // log wall
  for (let i = 0; i < 6; i++) logBar(c, r, P, -hw - 10, wall + 10 + i * 19.5, hw + 10, wall + 10 + i * 19.5, 21, 'both', mix(w, P.dark, 0.12 + r() * 0.12));
  // attic window
  c.fillStyle = rgba(P.dark); blob(c, 0, -160, 17, 17); c.fillStyle = '#ffc65e'; blob(c, 0, -160, 13, 13); c.fillStyle = rgba(P.bark); c.fillRect(-1.5, -174, 3, 28); c.fillRect(-14, -161.5, 28, 3);
  // door
  c.fillStyle = rgba(P.dark); c.fillRect(-88, -92, 58, 92); c.fillStyle = rgba(mix(0x3f6f78, P.snowDeep, 0.3)); c.fillRect(-84, -88, 50, 88);
  for (let i = 1; i < 4; i++) { c.fillStyle = rgba(P.dark, 0.5); c.fillRect(-84 + i * 12.5, -88, 1.6, 88); }
  c.fillStyle = rgba(P.dark, 0.8); c.fillRect(-84, -72, 40, 5); c.fillRect(-84, -26, 40, 5); c.fillStyle = '#e8b45a'; blob(c, -42, -44, 3, 3);
  // carved window with the forester's shadow behind the glass
  const X = 14, Y = -90, ww = 78, wh = 62;
  c.fillStyle = rgba(mix(0xe9eef4, P.snow, 0.5)); c.beginPath(); c.roundRect(X - 10, Y - 10, ww + 20, wh + 20, 4); c.fill();
  c.beginPath(); c.moveTo(X - 14, Y - 8); c.quadraticCurveTo(X + ww * 0.25, Y - 18, X + ww / 2, Y - 30); c.quadraticCurveTo(X + ww * 0.75, Y - 18, X + ww + 14, Y - 8); c.fill();
  c.fillStyle = rgba(0xc8553e); blob(c, X + ww / 2, Y - 16, 5, 5); for (const q of [-1, 1]) blob(c, X + ww / 2 + q * 20, Y - 11, 3, 3);
  const g = c.createRadialGradient(X + ww * 0.6, Y + wh * 0.45, 4, X + ww / 2, Y + wh / 2, ww * 0.7); g.addColorStop(0, '#fff3c0'); g.addColorStop(0.4, '#ffd06a'); g.addColorStop(1, '#f08a34'); c.fillStyle = g; c.fillRect(X, Y, ww, wh);
  c.save(); c.beginPath(); c.rect(X, Y, ww, wh); c.clip(); c.fillStyle = 'rgba(120,52,30,0.72)'; blob(c, X + 22, Y + 64, 21, 26); blob(c, X + 22, Y + 28, 11, 12); blob(c, X + 22, Y + 40, 11, 13); c.fillRect(X + 10, Y + 15, 24, 7); blob(c, X + 22, Y + 14, 9, 7); c.restore();
  c.fillStyle = rgba(mix(0xe9eef4, P.snow, 0.5)); c.fillRect(X + ww / 2 - 2, Y, 4, wh); c.fillRect(X, Y + 20, ww, 3.6);
  snowLoad(c, r, P, [[X - 14, Y + wh + 9], [X + ww / 2, Y + wh + 7], [X + ww + 14, Y + wh + 9]], () => 13, 1, 0.1);
  // the great snow roof
  const L: [number, number][] = [], R: [number, number][] = [];
  for (let i = 0; i <= 9; i++) { const k = i / 9, q = Math.sin(k * 7 + seed) * 3; L.push([lerp(4, -hw - 40, k), lerp(apex - 16, wall + 20, k) + q]); R.push([lerp(-4, hw + 40, k), lerp(apex - 16, wall + 20, k) - q]); }
  c.fillStyle = rgba(P.dark, 0.55); taper(c, L.flatMap(([a, b]) => [a + 5, b + 26]), 22, 26); taper(c, R.flatMap(([a, b]) => [a - 5, b + 26]), 22, 26);
  const slab = (E: [number, number][], shade: number) => {
    const d = Math.sign(E[9][0]), up: [number, number][] = E.map(([a, b], i) => [a + d * 12, b - 30 - 7 * Math.sin(i * 1.3 + seed)]), lo: [number, number][] = E.map(([a, b], i) => [a - d * 2, b + 20 + 5 * Math.sin(i * 2.1)]), n = 9;
    const shape = (A: [number, number][], B: [number, number][]) => { c.beginPath(); c.moveTo(0, A[0][1] - 6); for (let i = 1; i <= n; i++) c.quadraticCurveTo(A[i - 1][0], A[i - 1][1], (A[i - 1][0] + A[i][0]) / 2, (A[i - 1][1] + A[i][1]) / 2); c.quadraticCurveTo(A[n][0] + d * 22, A[n][1] + 6, B[n][0] + d * 8, B[n][1] + 4); for (let i = n; i > 0; i--) c.quadraticCurveTo(B[i][0], B[i][1], (B[i][0] + B[i - 1][0]) / 2, (B[i][1] + B[i - 1][1]) / 2); c.lineTo(0, B[0][1]); c.closePath(); };
    const mid = E[5], g2 = c.createLinearGradient(mid[0] + d * 22, mid[1] - 40, mid[0] - d * 8, mid[1] + 22);
    g2.addColorStop(0, rgba(mix(P.snowLit, P.snow, shade))); g2.addColorStop(0.4, rgba(mix(P.snow, P.snowShade, shade * 0.8))); g2.addColorStop(1, rgba(mix(P.snowShade, P.snowDeep, 0.25 + shade * 0.4)));
    c.fillStyle = g2; shape(up, lo); c.fill();
    c.save(); shape(up, lo); c.clip();
    for (let i = 0; i < 90; i++) { const q = r(), j = Math.min(8, Math.floor(q * 9)), v = r(), X = lerp(up[j][0], lo[j][0], v) + (r() - 0.5) * 16, Y = lerp(up[j][1], lo[j][1], v); c.fillStyle = rgba(v < 0.4 ? mix(P.snowLit, P.snow, shade) : v < 0.75 ? P.snow : P.snowDeep, 0.16); blob(c, X, Y, 14 + r() * 16, 4 + r() * 4, d * 0.78); }
    c.fillStyle = rgba(mix(P.snowLit, P.snow, shade), 0.9); taper(c, up.flatMap(([a, b]) => [a - d * 2, b + 5]), 5, 7);
    c.restore();
  };
  slab(L, 0.45); slab(R, 0);
  for (const e of [...L.slice(4), ...R.slice(4)]) for (let i = 0; i < 2; i++) { const l = 8 + r() * 22, a = e[0] + (r() - 0.5) * 20, b = e[1] + 16; c.fillStyle = rgba(mix(P.snowLit, P.halo, 0.4), 0.8); c.beginPath(); c.moveTo(a - 3, b); c.lineTo(a, b + l); c.lineTo(a + 3, b); c.fill(); }
  bury(c, P, 40, 6, 230); bury(c, P, -70, 6, 190);
  for (const [a, b] of [[150, -12], [174, -12], [198, -12], [162, -32], [186, -32], [174, -52]]) { c.fillStyle = rgba(mix(P.bark, P.pineBark, 0.4)); blob(c, a, b, 12.5, 12.5); c.fillStyle = rgba(mix(0xe0b27c, P.snowShade, 0.25)); blob(c, a, b, 9.5, 9.5); c.strokeStyle = rgba(P.bark, 0.45); c.lineWidth = 1; c.beginPath(); c.arc(a, b, 5, 0, 7); c.stroke(); }
  snowLoad(c, r, P, [[138, -34], [160, -54], [174, -68], [190, -54], [210, -32]], () => 18, 1, 0.05);
  c.fillStyle = rgba(P.snowShade); blob(c, 174, 2, 46, 7);
});
export const hutLights = (x: number, y: number, s = 1) => [{ x: x + 53 * s, y: y - 40 * s, r: 270 * s }];

/** Lantern on a crooked post. The flame is at (x + 26s, y − 142s). */
export const paintLanternPost: Prop = (c, P, x, y, s = 1, seed = 1) => at(c, x, y, s, () => {
  const r = rng(seed + 4), b = mix(P.bark, P.pineBark, 0.45); footDrift(c, P, 0, 0, 60);
  c.fillStyle = rgba(mix(b, P.dark, 0.35)); taper(c, [0, 0, -3, -90, 2, -184], 15, 11); c.fillStyle = rgba(mix(b, P.snowLit, 0.25)); taper(c, [5, 0, 2, -90, 6, -184], 3.5, 2.5);
  c.fillStyle = rgba(mix(b, P.dark, 0.3)); taper(c, [-6, -164, 14, -170, 34, -176], 9, 6);
  snowLoad(c, r, P, [[-6, -188], [2, -191], [10, -188]], () => 17, 1, 0); snowLoad(c, r, P, [[10, -174], [24, -178], [34, -180]], () => 9, 1, 0);
  bury(c, P, 1, 0, 48);
  c.strokeStyle = rgba(P.dark); c.lineWidth = 2; c.beginPath(); c.moveTo(27, -172); c.lineTo(27, -160); c.stroke();
  lantern(c, 27, -142);
});
export const LANTERN = { x: 27, y: -142 };

/** Small tin lantern with a flame, centred at (x, y); ≈ 26 × 40. */
export function lantern(c: Ctx, x: number, y: number, s = 1): void {
  c.save(); c.translate(x, y); c.scale(s, s);
  c.fillStyle = '#2b2430'; c.beginPath(); c.moveTo(-13, -13); c.lineTo(0, -23); c.lineTo(13, -13); c.fill(); c.fillRect(-12, 13, 24, 6);
  const g = c.createRadialGradient(0, 3, 1, 0, 1, 16); g.addColorStop(0, '#fffbe0'); g.addColorStop(0.35, '#ffd977'); g.addColorStop(1, '#f2812c'); c.fillStyle = g; c.fillRect(-10, -13, 20, 26);
  c.fillStyle = '#2b2430'; c.fillRect(-11.5, -13, 2.6, 26); c.fillRect(8.9, -13, 2.6, 26); c.fillRect(-1, -13, 1.6, 8); c.strokeStyle = '#2b2430'; c.lineWidth = 2; c.beginPath(); c.arc(0, -24, 5, Math.PI, 0); c.stroke();
  c.restore();
}

/** Campfire with a tripod, kettle and a log bench — everything but the flame (see addFire). Fire at (x, y − 14s). */
export const paintCampfire: Prop = (c, P, x, y, s = 1, seed = 1) => at(c, x, y, s, () => {
  const r = rng(seed + 33), b = mix(P.bark, P.pineBark, 0.5);
  // melted hollow
  c.fillStyle = rgba(mix(P.snowDeep, P.bark, 0.55), 0.75); blob(c, 0, 2, 96, 24); c.fillStyle = rgba(P.bark, 0.8); blob(c, 0, 1, 70, 15);
  // bench behind-left, stump right
  logBar(c, r, P, -210, -30, -98, -34, 36, 'both', b); snowLoad(c, r, P, [[-200, -50], [-172, -52], [-150, -51]], () => 17, 1, 0.05); c.fillStyle = rgba(P.snowShade); blob(c, -156, -10, 66, 8);
  for (const [a, q] of [[-72, 0], [72, 0], [6, -9]] as const) { c.fillStyle = rgba(mix(b, P.dark, 0.35)); taper(c, [a, q, a * 0.45, -88, a === 6 ? -4 : -a * 0.12, -182], 8.5, 5.5); c.fillStyle = rgba(mix(b, P.snowLit, 0.3), 0.8); taper(c, [a + 2.4, q, a * 0.45 + 2.2, -88, (a === 6 ? -4 : -a * 0.12) + 2, -182], 2.2, 1.6); }
  c.strokeStyle = rgba(P.dark); c.lineWidth = 6; c.beginPath(); c.moveTo(-9, -160); c.lineTo(10, -164); c.stroke(); snowLoad(c, r, P, [[-12, -178], [0, -182], [12, -178]], () => 13, 1, 0);
  c.lineWidth = 2; c.beginPath(); c.moveTo(0, -160); c.lineTo(0, -112); c.stroke();
  // sooty kettle
  c.lineWidth = 3; c.beginPath(); c.arc(0, -96, 20, Math.PI * 1.08, Math.PI * 1.92); c.stroke();
  const g = c.createLinearGradient(-26, 0, 26, 0); g.addColorStop(0, '#1b1a26'); g.addColorStop(0.6, '#3c3a4a'); g.addColorStop(1, '#8a8798'); c.fillStyle = g; blob(c, 0, -78, 26, 21); c.fillRect(-20, -98, 40, 10); c.beginPath(); c.moveTo(20, -84); c.quadraticCurveTo(36, -82, 40, -98); c.lineTo(33, -99); c.quadraticCurveTo(31, -90, 20, -92); c.fill();
  c.fillStyle = '#55536a'; blob(c, 0, -99, 20, 5); c.fillStyle = '#8a8798'; blob(c, 0, -104, 4, 4); c.fillStyle = 'rgba(255,150,60,0.75)'; blob(c, 0, -61, 17, 4);
  // stones and logs
  for (let i = 0; i < 11; i++) { const a = (i / 11) * Math.PI * 2 + 0.2, X = Math.cos(a) * 62, Y = Math.sin(a) * 14 + 4; if (Y < 0) stone(c, r, P, X, Y); }
  logBar(c, r, P, -38, 2, 30, -16, 14, 'left', P.bark); logBar(c, r, P, 40, 3, -26, -15, 14, 'left', P.bark); logBar(c, r, P, -8, 9, 6, -20, 13, 'left', P.bark);
  for (let i = 0; i < 11; i++) { const a = (i / 11) * Math.PI * 2 + 0.2, X = Math.cos(a) * 62, Y = Math.sin(a) * 14 + 4; if (Y >= 0) stone(c, r, P, X, Y); }
});
function stone(c: Ctx, r: Rng, P: ForestPalette, x: number, y: number): void {
  const w = 11 + r() * 5, b = mix(P.barkLit, P.snowShade, 0.3); c.fillStyle = rgba(mix(b, P.dark, 0.6)); blob(c, x, y, w, w * 0.68); c.fillStyle = rgba(b); blob(c, x - Math.sign(x) * 2, y - 2, w * 0.76, w * 0.42);
  if (r() < 0.5) { c.fillStyle = rgba(P.snow); blob(c, x, y - w * 0.5, w * 0.6, w * 0.22); }
}

/** Skis and poles planted in the snow, with the fresh double track running off between the trees. */
export const paintSkis: Prop = (c, P, x, y, s = 1, seed = 1) => at(c, x, y, s, () => {
  const r = rng(seed + 70);
  // tracks: two grooves curling away to the horizon
  for (const o of [-1, 1]) {
    const pts: number[] = []; for (let i = 0; i <= 16; i++) { const k = i / 16, p = Math.pow(1 - k, 1.6); pts.push(150 - 210 * Math.pow(k, 0.8) + Math.sin(k * 5) * 38 * (1 - k * 0.4) + o * (13 * p + 1.4), 92 - 152 * k); }
    c.fillStyle = rgba(P.snowDeep, 0.6); taper(c, pts, 9, 1.2); c.fillStyle = rgba(P.snowLit, 0.75); taper(c, pts.map((v, i) => (i % 2 ? v + 3.2 : v + 3)), 3.2, 0.6);
  }
  footDrift(c, P, 0, 0, 130);
  const ski = (X: number, a: number, col: number) => { c.save(); c.translate(X, 2); c.rotate(a); c.fillStyle = rgba(mix(col, P.dark, 0.5)); c.beginPath(); c.moveTo(-9, 0); c.lineTo(-9, -190); c.quadraticCurveTo(-7, -222, 6, -232); c.quadraticCurveTo(11, -214, 9, -190); c.lineTo(9, 0); c.fill(); c.fillStyle = rgba(col); c.beginPath(); c.moveTo(-4, 0); c.lineTo(-4, -190); c.quadraticCurveTo(-3, -216, 6, -230); c.quadraticCurveTo(10, -212, 8.4, -190); c.lineTo(8.4, 0); c.fill(); c.fillStyle = rgba(0xfff0d0, 0.85); c.fillRect(-4, -168, 12.4, 5); c.fillRect(-4, -158, 12.4, 3); c.fillStyle = rgba(P.dark); c.fillRect(-8, -92, 17, 20); c.restore(); snowLoad(c, r, P, [[X + Math.sin(a) * 226 - 3, -223], [X + Math.sin(a) * 226 + 5, -227]], () => 13, 1, 0); };
  const pole = (X: number, a: number) => { c.save(); c.translate(X, 2); c.rotate(a); c.fillStyle = rgba(mix(0xd9b98c, P.snowShade, 0.25)); c.fillRect(-2, -172, 4.5, 172); c.fillStyle = rgba(0xb8433c); c.fillRect(-3.4, -176, 7.4, 26); c.strokeStyle = rgba(P.dark); c.lineWidth = 2; c.beginPath(); c.ellipse(0, -20, 12, 4, 0, 0, 7); c.stroke(); c.beginPath(); c.ellipse(3, -166, 9, 13, 0.4, 0, 7); c.stroke(); c.restore(); };
  pole(-46, -0.13); ski(-16, -0.05, mix(0xc9493f, P.snowShade, 0.18)); ski(17, 0.07, mix(0xc9493f, P.snowShade, 0.18)); pole(50, 0.16);
  bury(c, P, 0, 3, 150);
});

/** One hare bound: two long hind prints in front, two small ones behind. `a` = heading. */
export function harePrint(c: Ctx, P: ForestPalette, x: number, y: number, s: number, a = 0): void {
  c.save(); c.translate(x, y); c.scale(1, 0.55); c.rotate(a);
  for (const [X, Y, w, h] of [[16, -9, 13, 5.4], [16, 9, 13, 5.4], [-14, -3, 7, 4.4], [-29, 4, 7, 4.4]]) { c.fillStyle = rgba(P.snowDeep, 0.72); blob(c, X * s, Y * s, w * s, h * s); c.fillStyle = rgba(P.snowLit, 0.75); blob(c, X * s + 1, (Y + h) * s, w * s * 0.9, 1.3 * s); }
  c.restore();
}

/** A trail of hare prints wandering from the path in between two marked trees, past a stump. */
export const paintTracks: Prop = (c, P, x, y, s = 1, seed = 1) => {
  paintStump(c, P, x + 104 * s, y - 6 * s, s * 0.95, seed);
  const N = 7; for (let i = 0; i < N; i++) { const k = i / (N - 1), p = Math.pow(1 - k, 1.25), X = x + (-130 + 200 * k + Math.sin(k * 5) * 70 * p) * s, Y = y + (112 * p - 46) * s, X2 = x + (-130 + 200 * (k + 0.04) + Math.sin((k + 0.04) * 5) * 70 * p) * s; harePrint(c, P, X, Y, s * (0.5 + 0.75 * p), Math.atan2(-14, X2 - X)); }
  // a dropped carrot top: somebody lives here
  c.save(); c.translate(x - 40 * s, y + 6 * s); c.scale(s, s); c.fillStyle = rgba(mix(0xf08a3c, P.snowShade, 0.12)); c.beginPath(); c.moveTo(-18, 2); c.quadraticCurveTo(0, -8, 10, -3); c.quadraticCurveTo(12, 3, 6, 6); c.fill(); c.strokeStyle = rgba(mix(0x7fb060, P.snowDeep, 0.2)); c.lineWidth = 2.6; for (const q of [-7, 0, 6]) { c.beginPath(); c.moveTo(9, 1); c.quadraticCurveTo(18, q - 2, 24, q - 5); c.stroke(); } c.restore();
};

/** The Leshy's gate: two ancient trees grown into an arch, darkness inside. Eyes / wisps are live (addLeshyLife). ≈ 420 × 460. */
export const paintLeshyGate: Prop = (c, P, x, y, s = 1, seed = 3) => at(c, x, y, s, () => {
  const Q: ForestPalette = { ...P, bark: mix(P.dark, 0x1d3a34, 0.5), barkLit: mix(P.needleLit, 0x4e8f78, 0.4), dark: mix(P.ink, P.dark, 0.35) }, r = rng(seed + 11), nz = noise1(seed);
  c.fillStyle = rgba(P.snowDeep, 0.4); blob(c, -10, 10, 250, 36);
  // the way in: deep green mist, black trunks standing in it, a faint path
  for (let i = 0; i < 14; i++) { c.fillStyle = rgba(P.ink, 0.05 + i * 0.012); c.beginPath(); c.ellipse(0, -150, 190 - i * 5, 226 - i * 6, 0, 0, 7); c.fill(); }
  c.save(); c.beginPath(); c.moveTo(-150, 2); c.quadraticCurveTo(-150, -230, 0, -340); c.quadraticCurveTo(150, -230, 150, 2); c.quadraticCurveTo(0, 20, -150, 2); c.clip();
  const mist = c.createRadialGradient(6, -74, 6, 0, -110, 215), glow = mix(0x57c9a0, P.haze, 0.25);
  mist.addColorStop(0, rgba(glow)); mist.addColorStop(0.3, rgba(mix(glow, 0x0c3a3c, 0.5))); mist.addColorStop(0.68, rgba(mix(P.ink, 0x0a2c30, 0.6))); mist.addColorStop(1, rgba(P.ink));
  c.fillStyle = mist; c.fillRect(-170, -350, 340, 380);
  for (const [n, col, w] of [[9, mix(glow, 0x0c3a3c, 0.72), 7], [6, mix(P.ink, 0x0a2c30, 0.6), 13]] as const) for (let i = 0; i < n; i++) {
    const X = lerp(-125, 125, (i + r() * 0.9) / n), q = (r() - 0.5) * 34, Y = w > 10 ? -4 : -30; if (w > 10 && Math.abs(X) < 34) continue;
    c.fillStyle = rgba(col); taper(c, [X, Y, X + q * 0.4 + nz(i) * 8, -150, X + q, -340], w * (0.8 + r() * 0.6), w * 0.4);
    for (let j = 0; j < 4; j++) { const k = 0.35 + r() * 0.4, yy = lerp(Y, -340, k), s = r() < 0.5 ? -1 : 1, l = 14 + r() * 26; taper(c, [X + q * k, yy, X + q * k + s * l * 0.6, yy - l * 0.35, X + q * k + s * l, yy - l * (0.2 + r() * 0.7)], w * 0.32, 1); }
  }
  const fl = c.createLinearGradient(0, -34, 0, 14); fl.addColorStop(0, rgba(glow, 0.95)); fl.addColorStop(1, rgba(mix(P.snowShade, glow, 0.4), 0.9)); c.fillStyle = fl; c.beginPath(); c.moveTo(-6, -36); c.quadraticCurveTo(-26, -12, -96, 14); c.lineTo(104, 14); c.quadraticCurveTo(34, -10, 12, -36); c.fill();
  c.restore();
  const side = (d: number) => {
    const L: number[] = [], M: [number, number][] = []; for (let i = 0; i <= 12; i++) { const k = i / 12, X = d * (150 - 26 * Math.sin(k * 2.2) - 158 * Math.pow(k, 3.1)) + nz(k * 5 + d * 9) * 13, Y = -340 * Math.pow(k, 0.86); L.push(X, Y); M.push([X, Y]); }
    for (let i = 0; i < 5; i++) { const a = d * (0.2 + i * 0.32); c.fillStyle = rgba(Q.dark); taper(c, [d * 148, -26, d * 148 + a * 60, -8, d * 148 + a * 108 + r() * 10, 8 + r() * 6], 26, 5); } // roots
    for (const [k, a, l] of [[5, -0.5, 120], [7, -1, 128], [9, -1.45, 112], [11, -1.9, 88]] as const) gnarl(c, r, Q, M[k][0], M[k][1], d > 0 ? a : Math.PI - a, l, 21 - k, 2, 0.9, 0.5);
    gnarl(c, r, Q, M[3][0], M[3][1], d > 0 ? Math.PI + 0.35 : -0.35, 54, 9, 1, 0.6, 0.5);
    c.fillStyle = rgba(Q.dark); taper(c, L, 78, 24); c.fillStyle = rgba(Q.bark); taper(c, L.map((v, i) => (i % 2 ? v : v + 8)), 52, 15); c.fillStyle = rgba(Q.barkLit, 0.42); taper(c, L.map((v, i) => (i % 2 ? v : v + 24)), 11, 4);
    for (let i = 0; i < 46; i++) { const k = 1 + Math.floor(r() * 10), o = (r() - 0.5) * 52 * (1 - k / 16); c.strokeStyle = rgba(r() < 0.6 ? Q.dark : Q.barkLit, 0.5); c.lineWidth = 1.4 + r() * 2; c.beginPath(); c.moveTo(M[k][0] + o, M[k][1]); c.quadraticCurveTo(M[k][0] + o + (r() - 0.5) * 9, M[k][1] - 14, M[k + 1][0] + o * 0.9, M[k + 1][1]); c.stroke(); }
    c.fillStyle = rgba(P.ink); blob(c, M[4][0] + d * 2, M[4][1], 9, 15); c.strokeStyle = rgba(Q.barkLit, 0.6); c.lineWidth = 3; c.beginPath(); c.ellipse(M[4][0] + d * 2, M[4][1], 12, 19, 0, 0, 7); c.stroke();
    snowLoad(c, r, P, M.slice(6).map(([a, b]) => [a + d * 6, b - 13 - 6 * d * d]), (k) => 22 + 9 * Math.sin(k * 6), 1, 0.1 + (d < 0 ? 0.12 : 0));
    snowLoad(c, r, P, [[d * 112, 0], [d * 150, -6], [d * 214, 4]], () => 30, 1, 0.15);
  };
  side(-1); side(1);
  // hanging moss with frost on it
  for (let i = 0; i < 34; i++) { const k = (i + r()) / 34, X = lerp(-104, 104, k), Y = -318 + Math.pow(Math.abs(k - 0.5) * 2, 2.3) * 110, l = 24 + r() * 66; c.strokeStyle = rgba(mix(0x4f8f72, P.snowShade, r() * 0.6), 0.75); c.lineWidth = 1.5 + r() * 2; c.beginPath(); c.moveTo(X, Y); c.quadraticCurveTo(X + (r() - 0.5) * 14, Y + l * 0.6, X + (r() - 0.5) * 8, Y + l); c.stroke(); }
  bury(c, P, -150, 6, 150); bury(c, P, 156, 6, 150);
  for (const [X, q] of [[-190, 1], [-172, 0.7], [186, 0.9], [204, 0.62], [88, 0.62]] as const) mushroom(c, P, X, 4, q);
});
export const leshyLights = (x: number, y: number, s = 1) => [{ x, y: y - 100 * s, r: 260 * s, color: 0x5fffc0, power: 0.3 }];

export function mushroom(c: Ctx, P: ForestPalette, x: number, y: number, s = 1): void {
  c.save(); c.translate(x, y); c.scale(s, s); c.fillStyle = rgba(mix(0xf2ead8, P.snowShade, 0.25)); taper(c, [0, 2, 1, -14, 0, -28], 13, 8);
  c.fillStyle = rgba(mix(0xd23c34, P.snowDeep, 0.12)); c.beginPath(); c.ellipse(0, -28, 23, 19, 0, Math.PI, 0); c.quadraticCurveTo(0, -20, -23, -28); c.fill(); c.fillStyle = 'rgba(255,255,255,0.92)'; for (const [a, b, q] of [[-11, -35, 3.6], [2, -40, 4], [12, -34, 3], [-2, -31, 2.4]]) blob(c, a, b, q, q * 0.8); c.restore();
}

export const paintSignpost: Prop = (c, P, x, y, s = 1, seed = 1) => at(c, x, y, s, () => {
  const r = rng(seed + 8), b = mix(P.bark, P.pineBark, 0.5); footDrift(c, P, 0, 0, 70); c.fillStyle = rgba(mix(b, P.dark, 0.3)); taper(c, [0, 0, 2, -160], 14, 11);
  bury(c, P, 1, 0, 50);
  for (const [Y, d] of [[-140, 1], [-104, -1]] as const) { c.save(); c.translate(0, Y); c.rotate(d * -0.05); c.fillStyle = rgba(mix(wood(P), P.dark, 0.2)); c.beginPath(); c.moveTo(-d * 30, -14); c.lineTo(d * 56, -14); c.lineTo(d * 74, 0); c.lineTo(d * 56, 14); c.lineTo(-d * 30, 14); c.fill(); c.fillStyle = rgba(P.snowLit, 0.2); c.fillRect(Math.min(-d * 30, d * 56), -13, 86, 3); c.strokeStyle = rgba(P.dark, 0.5); c.lineWidth = 2; c.beginPath(); c.moveTo(-d * 14, 0); c.lineTo(d * 44, 0); c.stroke(); c.restore(); snowLoad(c, r, P, [[-d * 26, Y - 15], [d * 14, Y - 18], [d * 52, Y - 18]], () => 12, 1, clamp(0)); }
  snowLoad(c, r, P, [[-5, -163], [8, -164]], () => 15, 1, 0);
});
