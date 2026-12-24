import type Phaser from 'phaser';
import { H, W } from '../../core/style';
import { gnarl, mushroom, paintBush, paintTree, type ForestPalette } from '../../forest';
import { blob, canvas, gouache, lerp, mix, noise1, rgba, rng, snowLoad, taper, type Ctx } from '../../forest/paint';
import { bury, footDrift, lantern, logBar } from '../../forest/props';
import { ALL, type ItemId } from './state';

/** Textures of this chore: 'leshy.*', baked once per visit, all freed on exit. */
export type Kind = 'fir' | 'birch' | 'stump' | 'hay' | 'snowman' | 'bush' | 'mush';
export const KINDS: Kind[] = ['fir', 'birch', 'stump', 'hay', 'snowman', 'bush', 'mush'];
/** where to hold a picture: origin and display scale; `h` = height above the foot in game units */
export interface Hold { key: string; ox: number; oy: number; s: number; h: number }
export const HOLD: Record<string, Hold> = {};
export const DARK = 1024, DARK_R = 62; // px of the hole in the darkness texture
export const MOSS = 0x7fe0a0, MOSS_DEEP = 0x1f6a52;

const add = (scene: Phaser.Scene, name: string, cv: HTMLCanvasElement) => { const k = 'leshy.' + name; if (scene.textures.exists(k)) scene.textures.remove(k); scene.textures.addImage(k, cv as unknown as HTMLImageElement); return k; }; // addCanvas() would read every pixel back from the GPU
export const put = add;

/** straw, moss, fur: a field of short strokes flowing over a dome. `at(u, v)` maps −1..1 × 0..1 to a point + flow angle. */
function strokes(c: Ctx, seed: number, n: number, at: (u: number, v: number) => [number, number, number], cols: number[], len: number, w: number): void {
  const r = rng(seed); c.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const v = i / n, u = (r() * 2 - 1) * 0.98, [x, y, a] = at(u, v), l = len * (0.6 + r() * 0.8), q = a + (r() - 0.5) * 0.5, lit = (u + 1) / 2 * 0.65 + r() * 0.35, k = lit * (cols.length - 1), j = Math.min(cols.length - 2, Math.floor(k));
    c.strokeStyle = rgba(mix(cols[j], cols[j + 1], k - j), 0.85); c.lineWidth = w * (0.6 + r() * 0.8); c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + Math.cos(q) * l * 0.5 + (r() - 0.5) * 3, y + Math.sin(q) * l * 0.5, x + Math.cos(q) * l, y + Math.sin(q) * l); c.stroke();
  }
}
export { strokes };

function stump(c: Ctx, P: ForestPalette, seed: number, snow: boolean): void {
  const r = rng(seed + 20), b = mix(mix(P.bark, P.pineBark, 0.5), P.snowShade, 0.12);
  const g = c.createLinearGradient(-44, 0, 44, 0); g.addColorStop(0, rgba(mix(b, P.dark, 0.65))); g.addColorStop(0.7, rgba(b)); g.addColorStop(1, rgba(mix(b, P.snowLit, 0.4)));
  c.fillStyle = rgba(mix(b, P.dark, 0.5)); for (const [x, y] of [[-66, 3], [66, 4], [-28, 9], [34, 9]]) taper(c, [x * 0.4, -18, x * 0.7, -5, x, y], 22, 5);
  c.fillStyle = g; c.beginPath(); c.moveTo(-54, 3); c.quadraticCurveTo(-38, -14, -38, -64); c.lineTo(38, -64); c.quadraticCurveTo(38, -14, 56, 3); c.quadraticCurveTo(0, 12, -54, 3); c.fill();
  for (let i = 0; i < 44; i++) { const X = (r() - 0.5) * 70; c.strokeStyle = rgba(r() < 0.65 ? P.dark : mix(b, P.snowLit, 0.4), 0.2 + r() * 0.35); c.lineWidth = 1 + r() * 2; c.beginPath(); c.moveTo(X, -60 + r() * 24); c.quadraticCurveTo(X * 1.02 + r() * 4, -36, X * 1.2, -12 + r() * 14); c.stroke(); }
  const f = mix(0xe0b27c, P.snowShade, 0.25); c.fillStyle = rgba(mix(b, P.dark, 0.3)); blob(c, 0, -64, 39, 13); c.fillStyle = rgba(f); blob(c, 0, -65, 34, 10.5);
  c.strokeStyle = rgba(mix(f, P.bark, 0.55), 0.7); c.lineWidth = 1.4; for (const q of [0.75, 0.5, 0.25]) { c.beginPath(); c.ellipse(1, -65, 34 * q, 10.5 * q, 0, 0, 7); c.stroke(); }
  if (snow) snowLoad(c, r, P, [[-32, -68], [-14, -74], [4, -76], [20, -73], [33, -67]], () => 34, 1, 0);
}
function hay(c: Ctx, P: ForestPalette, seed: number, snow: boolean): void {
  const r = rng(seed + 5), a = mix(0x8a5f2a, P.snowDeep, 0.35), b = mix(0xd9a548, P.snowShade, 0.18), l = mix(0xffe09a, P.snowLit, 0.2);
  c.fillStyle = rgba(mix(P.bark, P.pineBark, 0.5)); taper(c, [2, -90, 3, -146], 7, 5);
  c.fillStyle = rgba(a); c.beginPath(); c.moveTo(-62, 4); c.bezierCurveTo(-74, -50, -44, -124, 0, -128); c.bezierCurveTo(44, -124, 74, -50, 62, 4); c.quadraticCurveTo(0, 14, -62, 4); c.fill();
  strokes(c, seed + 1, 620, (u, v) => { const y = -122 + v * 122, w = 62 * Math.pow(Math.sin(Math.min(1, v * 1.02 + 0.06) * Math.PI / 2), 0.62); return [u * w, y, Math.PI / 2 + u * 0.55]; }, [mix(a, P.dark, 0.3), a, b, l], 19, 1.9);
  for (let i = 0; i < 16; i++) { const s = r() < 0.5 ? -1 : 1, y = -20 - r() * 70; c.strokeStyle = rgba(s > 0 ? l : b, 0.9); c.lineWidth = 1.5; c.beginPath(); c.moveTo(s * 50, y); c.lineTo(s * (62 + r() * 12), y + 10 - r() * 16); c.stroke(); }
  if (snow) snowLoad(c, r, P, [[-44, -92], [-26, -116], [0, -128], [26, -117], [46, -90]], (k) => 32 + 14 * Math.sin(k * Math.PI), 1, 0.02);
}
function snowman(c: Ctx, P: ForestPalette, seed: number, snow: boolean): void {
  const r = rng(seed + 8), ball = (x: number, y: number, R: number) => { const g = c.createRadialGradient(x + R * 0.35, y - R * 0.4, R * 0.1, x, y, R * 1.05); g.addColorStop(0, rgba(P.snowLit)); g.addColorStop(0.5, rgba(P.snow)); g.addColorStop(1, rgba(mix(P.snowShade, P.snowDeep, 0.35))); c.fillStyle = g; blob(c, x, y, R, R * 0.95); };
  c.fillStyle = rgba(P.bark); taper(c, [-34, -62, -58, -78, -72, -96], 6, 3); taper(c, [-58, -78, -74, -76], 3.5, 2); taper(c, [34, -60, 58, -64, 74, -56], 6, 3); taper(c, [58, -64, 70, -76], 3.5, 2);
  ball(0, -30, 44); ball(0, -78, 32); ball(0, -118, 24);
  c.fillStyle = '#1b1a26'; blob(c, -8, -123, 3.6, 4.2); blob(c, 9, -123, 3.6, 4.2); for (const y of [-88, -74, -58]) blob(c, 2, y, 3.4, 3.4);
  c.strokeStyle = '#1b1a26'; c.lineWidth = 2.2; c.beginPath(); c.arc(1, -115, 11, 0.4, Math.PI - 0.4); c.stroke();
  c.fillStyle = '#ef8433'; c.beginPath(); c.moveTo(-2, -119); c.lineTo(24, -113); c.lineTo(-1, -111); c.fill();
  // the same striped hat and scarf as yours. Hm.
  const red = mix(0xd23a40, P.snowShade, 0.1), wh = mix(0xfff2e0, P.snowShade, 0.15);
  c.fillStyle = rgba(red); taper(c, [-27, -99, 0, -92, 27, -99], 14, 14); c.fillStyle = rgba(wh); for (const x of [-16, 4, 22]) c.fillRect(x, -103, 7, 13); c.fillStyle = rgba(red); c.fillRect(-20, -98, 13, 34); c.fillStyle = rgba(wh); c.fillRect(-20, -84, 13, 6);
  c.fillStyle = rgba(red); c.beginPath(); c.moveTo(-25, -128); c.quadraticCurveTo(-22, -158, 0, -158); c.quadraticCurveTo(22, -158, 25, -128); c.fill(); c.fillStyle = rgba(wh); c.beginPath(); c.moveTo(-23.5, -138); c.quadraticCurveTo(0, -146, 23.5, -138); c.lineTo(22, -145); c.quadraticCurveTo(0, -153, -22, -145); c.fill();
  c.fillStyle = rgba(mix(red, P.dark, 0.2)); c.beginPath(); c.roundRect(-27, -134, 54, 11, 5); c.fill(); ball(0, -161, 9);
  if (snow) snowLoad(c, r, P, [[-46, -40], [-30, -56]], () => 10, 1, 0.1);
}
function rock(c: Ctx, P: ForestPalette, seed: number): void {
  const r = rng(seed * 31 + 7), b = mix(mix(P.barkLit, P.snowShade, 0.45), P.snowLit, 0.06);
  const lump = (x: number, w: number, h: number) => {
    const n = 8, pts = Array.from({ length: n }, (_, i) => { const a = Math.PI * 1.08 + (i / (n - 1)) * Math.PI * 0.84, q = 0.92 + r() * 0.16; return [x + Math.cos(a) * w * q, 2 + Math.sin(a) * h * q] as [number, number]; });
    const path = () => { c.beginPath(); c.moveTo(x - w * 0.9, 8); for (let i = 0; i < n; i++) { const [px, py] = pts[i], [qx, qy] = pts[Math.min(n - 1, i + 1)]; c.quadraticCurveTo(px, py, (px + qx) / 2, (py + qy) / 2); } c.quadraticCurveTo(x + w, 0, x + w * 0.9, 8); c.quadraticCurveTo(x, 16, x - w * 0.9, 8); c.closePath(); };
    const g = c.createLinearGradient(x - w * 0.8, 0, x + w * 0.8, -h * 0.7); g.addColorStop(0, rgba(mix(b, P.dark, 0.72))); g.addColorStop(0.5, rgba(mix(b, P.snowDeep, 0.45))); g.addColorStop(1, rgba(b)); c.fillStyle = g; path(); c.fill(); c.save(); path(); c.clip();
    // facets catching the moon, cracks, moss creeping up the shaded side
    c.fillStyle = rgba(mix(b, P.snowLit, 0.35), 0.5); c.beginPath(); c.moveTo(x + w * 0.1, -h * 0.75); c.lineTo(x + w * 0.62, -h * 0.5); c.lineTo(x + w * 0.4, -h * 0.12); c.lineTo(x + w * 0.02, -h * 0.35); c.fill(); c.fillStyle = rgba(P.dark, 0.22); c.beginPath(); c.moveTo(x - w * 0.7, -h * 0.2); c.lineTo(x - w * 0.1, -h * 0.42); c.lineTo(x + w * 0.05, 12); c.lineTo(x - w, 12); c.fill();
    for (let i = 0; i < 18; i++) { c.fillStyle = rgba(r() < 0.5 ? P.dark : mix(b, P.snowLit, 0.4), 0.16); blob(c, x + (r() - 0.5) * w * 1.8, -r() * h, 4 + r() * 10, 1.5 + r() * 2.5, -0.5); } for (let i = 0; i < 16; i++) { c.fillStyle = rgba(mix(MOSS_DEEP, MOSS, r() * 0.45), 0.7); blob(c, x - w * 0.8 + r() * w * 0.9, 4 - r() * h * 0.32, 4 + r() * 6, 2 + r() * 3); } c.restore();
    snowLoad(c, r, P, pts.slice(1, n - 1).map(([a, d]) => [a, d - 3]), (k) => 25 + 10 * Math.sin(k * Math.PI), 1, 0.02);
  };
  lump(-24, 40, 74 + r() * 12); lump(26, 38, 52 + r() * 14); bury(c, P, -28, 8, 84); bury(c, P, 32, 8, 84);
}
/** Two old trees bent into a gateway, hung with moss; (x, y) = the threshold. */
export function paintArch(c: Ctx, P: ForestPalette, x: number, y: number, r: () => number): void {
  const bark = mix(P.dark, 0x24483e, 0.55), lit = mix(P.needleLit, 0x6fb894, 0.45), top: [number, number][] = []; c.lineCap = 'round';
  for (const s of [-1, 1]) {
    const L: number[] = [], N = 16; for (let i = 0; i <= N; i++) { const k = i / N, a = k * Math.PI * 0.56; L.push(x + s * (92 * Math.cos(a) + Math.sin(k * 9 + s) * 4), y - 208 * Math.pow(Math.sin(a), 0.92)); if (k > 0.55) top.push([L[L.length - 2], L[L.length - 1] - 9]); }
    for (let i = 0; i < 3; i++) { c.fillStyle = rgba(mix(bark, P.ink, 0.3)); taper(c, [x + s * 92, y - 24, x + s * (100 + i * 16), y - 4, x + s * (112 + i * 26), y + 6], 18, 4); }
    c.fillStyle = rgba(mix(bark, P.ink, 0.45)); taper(c, L, 40, 13); c.fillStyle = rgba(bark); taper(c, L.map((v, i) => (i % 2 ? v : v + 4)), 27, 8); c.fillStyle = rgba(lit, 0.6); taper(c, L.map((v, i) => (i % 2 ? v - 1 : v + 11)), 6, 2);
    for (const k of [6, 9, 12]) gnarl(c, r, { ...P, bark, barkLit: lit, dark: mix(bark, P.ink, 0.5) }, L[k * 2], L[k * 2 + 1], -Math.PI / 2 + s * (1.15 - k * 0.06), 46 + r() * 34, 10, 1, 0.9, 0.5);
    snowLoad(c, r, P, [[x + s * 80, y], [x + s * 108, y - 6], [x + s * 146, y + 5]], () => 24, 1, 0.12); bury(c, P, x + s * 100, y + 6, 100); mushroom(c, P, x + s * 132, y + 9, 0.74); mushroom(c, P, x + s * 148, y + 13, 0.5);
  }
  for (let i = 0; i < 22; i++) { const [a, b] = top[Math.floor(r() * top.length)], l = 16 + r() * 46; c.strokeStyle = rgba(mix(MOSS_DEEP, mix(MOSS, P.snowLit, 0.3), r()), 0.85); c.lineWidth = 1.5 + r() * 2; c.beginPath(); c.moveTo(a, b + 10); c.quadraticCurveTo(a + (r() - 0.5) * 10, b + 10 + l * 0.6, a + (r() - 0.5) * 8, b + 10 + l); c.stroke(); }
  top.sort((p, q) => p[0] - q[0]); snowLoad(c, r, P, top, (k) => 15 + 9 * Math.sin(k * Math.PI), 1, 0.05);
}
function windfall(c: Ctx, P: ForestPalette, seed: number): void {
  const r = rng(seed * 17 + 3), b = mix(P.bark, P.pineBark, 0.35);
  for (let i = 0; i < 5; i++) gnarl(c, r, P, -30 + i * 15, -10, -Math.PI / 2 + (i - 2) * 0.42, 50 + r() * 14, 10, 1, 0.6, 0.6);
  logBar(c, r, P, -64, -16, 60, -30, 30, 'left', b); logBar(c, r, P, -52, -42, 64, -12, 26, 'right', b);
  snowLoad(c, r, P, [[-56, -56], [-24, -50], [8, -46], [40, -46], [58, -40]], () => 26, 1, 0.04); bury(c, P, -34, 3, 92); bury(c, P, 36, 4, 92);
}
/** A window of black bog ice with a green glow under it. */
function pool(c: Ctx, P: ForestPalette, seed: number): void {
  const r = rng(seed + 41), nz = noise1(seed + 2), ring = (k: number, dy: number) => { c.beginPath(); for (let i = 0; i <= 30; i++) { const a = (i / 30) * Math.PI * 2, q = k * (1 + nz(Math.cos(a) * 1.5 + 3 + Math.sin(a)) * 0.12); c.lineTo(Math.cos(a) * 62 * q, -26 + dy + Math.sin(a) * 34 * q); } c.closePath(); };
  c.fillStyle = rgba(P.snowDeep, 0.55); ring(1.12, 3); c.fill(); c.fillStyle = rgba(P.snowLit, 0.8); ring(1.07, 5); c.fill();
  const g = c.createRadialGradient(8, -20, 4, 0, -26, 66); g.addColorStop(0, rgba(0x5ff0b0)); g.addColorStop(0.35, rgba(0x1f8a78)); g.addColorStop(1, rgba(0x06202c)); c.fillStyle = g; ring(1, 0); c.fill();
  c.strokeStyle = rgba(P.snowLit, 0.5); c.lineWidth = 1.4; for (let i = 0; i < 6; i++) { let x = (r() - 0.5) * 60, y = -26 + (r() - 0.5) * 30; c.beginPath(); c.moveTo(x, y); for (let j = 0; j < 3; j++) { x += (r() - 0.5) * 30; y += (r() - 0.5) * 14; c.lineTo(x, y); } c.stroke(); }
  c.strokeStyle = rgba(mix(P.pineBark, MOSS, 0.3)); for (let i = 0; i < 13; i++) { const s = i < 7 ? -1 : 1, x = s * (48 + r() * 14), y = -12 + r() * 12, h = 40 + r() * 40; c.lineWidth = 2; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x, y - h * 0.6, x + s * 6 * r(), y - h); c.stroke(); if (i % 3 === 0) { c.fillStyle = rgba(0x6e4630); blob(c, x + s * 3, y - h, 4, 10); c.fillStyle = rgba(P.snowLit); blob(c, x + s * 3, y - h - 9, 4, 3); } }
}

export function bakeThings(scene: Phaser.Scene, P: ForestPalette, seed: number): void {
  const K = 1.6;
  const own = (name: string, w: number, h: number, s: number, fn: (c: Ctx) => void, foot = 26) => { const [cv, c] = canvas(w * K, (h + foot) * K); c.scale(K, K); c.translate(w / 2, h); c.lineCap = 'round'; c.lineJoin = 'round'; fn(c); HOLD[name] = { key: add(scene, name, cv), ox: 0.5, oy: h / (h + foot), s: s / K, h: h * s }; };
  const stamp = (name: string, t: { img: HTMLCanvasElement; cx: number; base: number; h: number }, h: number) => { HOLD[name] = { key: add(scene, name, t.img), ox: t.cx / t.img.width, oy: t.base / t.img.height, s: h / t.h, h }; };
  for (const i of [0, 1, 2]) stamp('fir' + i, paintTree('spruce', P, { h: 330, seed: seed * 3 + i, spread: 0.3, snow: 1.15 }), 190 + i * 9);
  stamp('fir.bare', paintTree('spruce', P, { h: 330, seed: seed * 3, spread: 0.3, snow: 0 }), 190);
  for (const i of [0, 1]) stamp('birch' + i, paintTree('birch', P, { h: 360, seed: seed * 5 + i }), 226);
  stamp('birch.bare', paintTree('birch', P, { h: 360, seed: seed * 5, snow: 0 }), 226);
  for (const b of [true, false]) { const q = b ? '0' : '.bare'; own('stump' + q, 170, 112, 0.98, (c) => stump(c, P, seed, b)); own('hay' + q, 170, 178, 0.92, (c) => hay(c, P, seed, b)); own('snowman' + q, 170, 186, 0.9, (c) => snowman(c, P, seed, b)); }
  stamp('bush0', paintBush('bush', P, seed, 170), 112); HOLD['bush.bare'] = HOLD.bush0;
  for (let n = 1; n <= 7; n++) own('mush' + n, 150, 84, 1, (c) => { const r = rng(5); const at = [[0, 0, 1.1], [-34, 5, 0.8], [30, 6, 0.86], [-16, 12, 0.62], [52, 1, 0.6], [14, 14, 0.7], [-54, 11, 0.56]].slice(0, n); footDrift(c, P, 0, 4, 76); for (const [x, y, s] of at) { mushroom(c, P, x, y + (r() - 0.5), s); c.fillStyle = rgba(P.snowLit, 0.9); blob(c, x + 2, y - 45 * s, 10 * s, 3.6 * s); } });
  for (const i of [0, 1]) { own('rock' + i, 180, 120, 0.94, (c) => rock(c, P, seed + i)); own('snag' + i, 190, 110, 0.9, (c) => windfall(c, P, seed + i)); own('pool' + i, 180, 110, 0.98, (c) => pool(c, P, seed + i)); }
  // roots a tree walks on, a big bare footprint, the ball of yarn and the gingerbread
  own('foot', 34, 20, 1.5, (c) => { c.fillStyle = rgba(mix(P.bark, P.pineBark, 0.5)); taper(c, [-2, -18, 0, -6, 6, -2], 12, 10); for (const x of [2, 9, 15]) taper(c, [x - 4, -5, x, -1], 6, 3); }, 6);
  own('print', 60, 26, 1, (c) => { c.fillStyle = rgba(P.snowDeep, 0.85); blob(c, -9, -8, 9, 5.4); blob(c, 3, -7, 8, 4.4); for (const [x, y, q] of [[16, -13, 4.2], [18, -8, 3], [17, -4, 2.6], [14, 0, 2.3]]) blob(c, x, y, q, q * 0.7); c.fillStyle = rgba(P.snowLit, 0.5); blob(c, -4, -1.4, 13, 1.4); }, 8);
  own('yarn', 60, 52, 1, (c) => { const g = c.createRadialGradient(8, -32, 2, 0, -24, 26); g.addColorStop(0, '#ffb27a'); g.addColorStop(0.5, '#e2583f'); g.addColorStop(1, '#8a2440'); c.fillStyle = g; blob(c, 0, -24, 24, 23); c.lineWidth = 1.8; for (let i = 0; i < 16; i++) { c.strokeStyle = i % 2 ? 'rgba(255,214,170,0.55)' : 'rgba(110,20,50,0.5)'; c.beginPath(); c.ellipse(0, -24, 22, 4 + (i % 5) * 4.5, i * 0.62, 0.2, Math.PI - 0.2); c.stroke(); } });
  own('ginger', 74, 58, 1, (c) => { c.fillStyle = '#6e3a20'; c.beginPath(); c.roundRect(-31, -44, 62, 42, 13); c.fill(); const g = c.createLinearGradient(0, -48, 0, -6); g.addColorStop(0, '#d98a48'); g.addColorStop(1, '#a35a2c'); c.fillStyle = g; c.beginPath(); c.roundRect(-31, -48, 62, 42, 13); c.fill(); c.strokeStyle = '#fff3df'; c.lineWidth = 2.6; c.beginPath(); c.roundRect(-25, -42, 50, 30, 9); c.stroke(); c.fillStyle = '#fff3df'; for (let i = 0; i < 6; i++) blob(c, Math.cos(i * 1.047) * 8, -27 + Math.sin(i * 1.047) * 7, 3.6, 3.2); c.fillStyle = '#d23a40'; blob(c, 0, -27, 3.4, 3.4); });
  own('lamp', 40, 40, 1, (c) => lantern(c, 0, -8, 1.05), 22);
  // the dark: everything the lantern does not hold
  { const [cv, c] = canvas(DARK, DARK), g = c.createRadialGradient(DARK / 2, DARK / 2, 0, DARK / 2, DARK / 2, DARK_R * 1.5), m = 1 / 1.5; for (const [o, a] of [[0, 0], [0.72, 0], [0.88, 0.16], [1, 0.52], [1.18, 0.86], [1.5, 1]]) g.addColorStop(o * m, `rgba(255,255,255,${a})`); c.fillStyle = g; c.fillRect(0, 0, DARK, DARK); c.fillStyle = '#fff'; for (const [x, y, w, h] of [[0, 0, DARK, DARK / 2 - DARK_R * 1.5], [0, DARK / 2 + DARK_R * 1.5, DARK, DARK / 2]]) { c.clearRect(x, y, w, h); c.fillRect(x, y, w, h); } add(scene, 'dark', cv); }
  { const [cv, c] = canvas(256, 256), g = c.createRadialGradient(128, 128, 0, 128, 128, 128); for (const [o, a] of [[0, 1], [0.35, 0.86], [0.65, 0.5], [0.85, 0.16], [1, 0]]) g.addColorStop(o, `rgba(255,255,255,${a})`); c.fillStyle = g; c.fillRect(0, 0, 256, 256); add(scene, 'warm', cv); }
  // rim of the light: a thin breathing ring of moss-green
  { const [cv, c] = canvas(256, 256), g = c.createRadialGradient(128, 128, 88, 128, 128, 126); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.55, 'rgba(255,255,255,0.75)'); g.addColorStop(0.7, 'rgba(255,255,255,0.25)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 256, 256); add(scene, 'rim', cv); }
  { const [cv, c] = canvas(64, 256), g = c.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(255,255,255,0.15)'); c.fillStyle = g; c.beginPath(); c.moveTo(30, 0); c.lineTo(34, 0); c.lineTo(64, 256); c.lineTo(0, 256); c.fill(); add(scene, 'cone', cv); }
  { const [cv, c] = canvas(48, 48), g = c.createRadialGradient(24, 24, 1, 24, 24, 24); for (const [o, q] of [[0, 'rgba(255,255,220,1)'], [0.3, 'rgba(214,255,140,1)'], [0.45, 'rgba(120,235,150,0.45)'], [1, 'rgba(80,220,160,0)']] as const) g.addColorStop(o, q); c.fillStyle = g; c.fillRect(0, 0, 48, 48); add(scene, 'eye', cv); }
  own('coat', 90, 80, 1, (c) => { const g = c.createLinearGradient(20, -76, -20, 0); g.addColorStop(0, '#d8955a'); g.addColorStop(1, '#7a4426'); c.fillStyle = g; c.beginPath(); c.moveTo(-16, -72); c.lineTo(16, -72); c.lineTo(40, -34); c.lineTo(28, -24); c.lineTo(22, -34); c.lineTo(27, -4); c.lineTo(-27, -4); c.lineTo(-22, -34); c.lineTo(-28, -24); c.lineTo(-40, -34); c.closePath(); c.fill(); c.fillStyle = '#fff2dc'; const f = (x0: number, y0: number, x1: number, y1: number) => { for (let i = 0; i <= 7; i++) blob(c, lerp(x0, x1, i / 7), lerp(y0, y1, i / 7), 6, 5); }; f(-15, -73, 15, -73); f(0, -70, 0, -6); f(-26, -4, 26, -4); f(-40, -33, -28, -23); f(40, -33, 28, -23); }, 8);
  bakeItems(scene, P);
}

// ───────────────────────────── things he "borrowed" ─────────────────────────────
const CELL = 104;
function bakeItems(scene: Phaser.Scene, P: ForestPalette): void {
  const cols = 6, [cv, c] = canvas(cols * CELL, Math.ceil(ALL.length / cols) * CELL);
  ALL.forEach((id, i) => { c.save(); c.translate((i % cols + 0.5) * CELL, (Math.floor(i / cols) + 0.5) * CELL); c.scale(1.36, 1.36); c.lineCap = 'round'; c.lineJoin = 'round'; drawItem(c, id, P); c.restore(); });
  const k = add(scene, 'items', cv), t = scene.textures.get(k); ALL.forEach((id, i) => t.add(id, 0, (i % cols) * CELL, Math.floor(i / cols) * CELL, CELL, CELL));
}
function drawItem(c: Ctx, id: ItemId, P: ForestPalette): void {
  const G = (a: string, b: string, y0 = -30, y1 = 30) => { const g = c.createLinearGradient(8, y0, -8, y1); g.addColorStop(0, a); g.addColorStop(1, b); c.fillStyle = g; };
  const S = (col: string, w: number, f: () => void) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); f(); c.stroke(); };
  const R = (x: number, y: number, w: number, h: number, q = 4) => { c.beginPath(); c.roundRect(x, y, w, h, q); c.fill(); };
  const gold = () => G('#ffe9a0', '#b87a2a'), steel = () => G('#eef6ff', '#6f86a8');
  switch (id) {
    case 'mitten': G('#f2646a', '#97283e'); R(-16, -22, 30, 40, 14); c.beginPath(); c.ellipse(18, 0, 8, 14, 0.5, 0, 7); c.fill(); c.fillStyle = '#fff1df'; R(-18, 14, 34, 13, 5); for (const [x, y] of [[-6, -8], [4, -8], [-1, -14], [-1, -2]]) blob(c, x, y, 2.6, 2.6); break;
    case 'glasses': S('#c98a3a', 4, () => { c.arc(-15, 0, 12, 0, 7); c.moveTo(27, 0); c.arc(15, 0, 12, 0, 7); c.moveTo(-3, -2); c.quadraticCurveTo(0, -6, 3, -2); c.moveTo(-27, -2); c.lineTo(-30, -14); c.moveTo(27, -2); c.lineTo(31, -14); }); c.fillStyle = 'rgba(190,235,255,0.45)'; blob(c, -15, 0, 10, 10); blob(c, 15, 0, 10, 10); c.fillStyle = '#fff'; blob(c, -18, -4, 3, 2, -0.6); blob(c, 12, -4, 3, 2, -0.6); break;
    case 'ladle': S('#8a9cb8', 6, () => { c.moveTo(18, -28); c.quadraticCurveTo(8, -8, -2, 6); }); steel(); c.beginPath(); c.arc(-9, 9, 17, -0.3, Math.PI + 0.1); c.fill(); c.fillStyle = '#50617e'; blob(c, -9, 8, 16, 5); break;
    case 'bell': gold(); c.beginPath(); c.moveTo(-22, 17); c.quadraticCurveTo(-14, 10, -13, -8); c.quadraticCurveTo(-10, -24, 0, -24); c.quadraticCurveTo(10, -24, 13, -8); c.quadraticCurveTo(14, 10, 22, 17); c.fill(); c.fillStyle = '#7a4a1c'; blob(c, 0, 20, 6, 5); S('#d8434e', 4, () => { c.moveTo(0, -24); c.quadraticCurveTo(-12, -36, -16, -26); c.moveTo(0, -24); c.quadraticCurveTo(12, -36, 16, -26); }); break;
    case 'key': S('#d9a040', 6, () => { c.arc(-14, -12, 10, 0, 7); c.moveTo(-7, -5); c.lineTo(20, 20); c.moveTo(12, 12); c.lineTo(19, 5); c.moveTo(19, 19); c.lineTo(25, 13); }); S('#ffeeb0', 1.6, () => { c.arc(-15, -14, 9, 3.4, 5.4); }); break;
    case 'boot': G('#8d8fa4', '#4a4c66'); c.beginPath(); c.moveTo(-14, -28); c.lineTo(8, -28); c.lineTo(9, 4); c.quadraticCurveTo(28, 4, 28, 20); c.quadraticCurveTo(10, 28, -14, 24); c.fill(); c.fillStyle = '#20202e'; R(-15, 20, 43, 6, 3); c.fillStyle = '#c9545a'; R(-15, -30, 24, 7, 3); break;
    case 'clock': gold(); blob(c, 0, 3, 24, 24); c.fillStyle = '#fff7e2'; blob(c, 0, 3, 18, 18); S('#3a2a30', 3, () => { c.moveTo(0, 3); c.lineTo(0, -10); c.moveTo(0, 3); c.lineTo(8, 7); }); gold(); blob(c, -14, -22, 8, 6, -0.6); blob(c, 14, -22, 8, 6, 0.6); break;
    case 'spoon': G('#d5342e', '#6e1420'); c.beginPath(); c.ellipse(-12, -12, 14, 18, -0.7, 0, 7); c.fill(); S('#b8862c', 7, () => { c.moveTo(-3, -2); c.lineTo(22, 24); }); c.fillStyle = '#ffcf5a'; for (const [x, y] of [[-12, -12], [-18, -18], [-6, -6]]) blob(c, x, y, 3.6, 3.6); break;
    case 'button': G('#7fd6ff', '#2a5aa0'); blob(c, 0, 0, 23, 23); S('rgba(255,255,255,0.6)', 2.6, () => { c.arc(0, 0, 17, 0, 7); }); c.fillStyle = '#12305e'; for (const [x, y] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) blob(c, x, y, 2.8, 2.8); break;
    case 'ball': G('#ff6a5a', '#9a1e34'); blob(c, 0, 0, 25, 25); c.save(); c.beginPath(); c.arc(0, 0, 25, 0, 7); c.clip(); c.fillStyle = '#2f73c8'; c.fillRect(-30, 0, 60, 30); c.fillStyle = '#fff4dc'; c.fillRect(-30, -4, 60, 8); c.restore(); c.fillStyle = 'rgba(255,255,255,0.7)'; blob(c, 9, -13, 7, 4, 0.6); break;
    case 'comb': G('#f6c98e', '#9a5c34'); R(-27, -16, 54, 14, 6); for (let i = 0; i < 9; i++) R(-25 + i * 6, -6, 3.4, 24, 1.6); break;
    case 'horse': G('#fff4da', '#b89a70'); R(-17, 16, 34, 10, 4); c.beginPath(); c.moveTo(-13, 16); c.quadraticCurveTo(-18, -10, -4, -26); c.lineTo(2, -31); c.lineTo(5, -23); c.quadraticCurveTo(20, -14, 21, -3); c.lineTo(13, 2); c.quadraticCurveTo(6, -4, 4, 0); c.quadraticCurveTo(14, 6, 13, 16); c.fill(); c.fillStyle = '#3a2a30'; blob(c, 6, -14, 2.2, 2.2); break;
    case 'radio': G('#c97a44', '#6a3420'); R(-28, -16, 56, 38, 7); c.fillStyle = '#f2ddb0'; R(-23, -10, 28, 26, 4); for (let i = 0; i < 5; i++) S('#a8763e', 2, () => { c.moveTo(-20, -6 + i * 4.8); c.lineTo(2, -6 + i * 4.8); }); c.fillStyle = '#ffd27a'; blob(c, 16, -2, 6, 6); c.fillStyle = '#3a2020'; blob(c, 16, 13, 3.6, 3.6); S('#aab8cc', 2.4, () => { c.moveTo(14, -16); c.lineTo(24, -34); }); break;
    case 'cup': G('#ffffff', '#9ab4d8'); c.beginPath(); c.moveTo(-20, -16); c.lineTo(16, -16); c.quadraticCurveTo(14, 20, -2, 20); c.quadraticCurveTo(-18, 20, -20, -16); c.fill(); S('#cfe0f4', 5, () => { c.arc(17, -3, 9, -1.4, 1.6); }); c.fillStyle = '#2a63b8'; for (const a of [0, 1.26, 2.5, 3.77, 5]) blob(c, -2 + Math.cos(a) * 7, 0 + Math.sin(a) * 7, 4, 4); c.fillStyle = '#ffc94f'; blob(c, -2, 0, 3, 3); break;
    case 'sign': S('#8a9cb8', 4, () => { c.moveTo(0, -4); c.lineTo(0, 32); }); G('#ffd75a', '#d8962a'); R(-26, -28, 52, 30, 5); c.fillStyle = '#20202e'; c.font = 'bold 24px Nunito, sans-serif'; c.textAlign = 'center'; c.fillText('А', 0, -4); break;
    case 'umbrella': S('#7a4a2a', 3.6, () => { c.moveTo(0, -20); c.lineTo(0, 20); c.quadraticCurveTo(0, 30, 9, 27); }); for (const [a, b, q] of [[-30, -10, '#d8434e'], [-10, 10, '#ffe0a0'], [10, 30, '#d8434e']] as const) { c.fillStyle = q; c.beginPath(); c.moveTo(0, -28); c.quadraticCurveTo(a * 0.95, -24, a, 2); c.quadraticCurveTo((a + b) / 2, -8, b, 2); c.quadraticCurveTo(b * 0.95, -24, 0, -28); c.fill(); } break;
    case 'sock': G('#f0b84a', '#a85a28'); c.beginPath(); c.moveTo(-12, -28); c.lineTo(8, -28); c.lineTo(8, 2); c.quadraticCurveTo(28, 8, 24, 18); c.quadraticCurveTo(14, 28, -4, 20); c.quadraticCurveTo(-14, 14, -12, -28); c.fill(); c.fillStyle = '#3f8f6a'; c.fillRect(-12, -22, 20, 5); c.fillRect(-12, -11, 20, 5); c.fillStyle = P ? '#2b2430' : '#000'; blob(c, 18, 14, 4, 3); break;
    case 'medal': c.fillStyle = '#d8434e'; c.beginPath(); c.moveTo(-14, -30); c.lineTo(-2, -30); c.lineTo(7, -4); c.lineTo(-5, -4); c.fill(); c.fillStyle = '#3f7fd0'; c.beginPath(); c.moveTo(14, -30); c.lineTo(2, -30); c.lineTo(-7, -4); c.lineTo(5, -4); c.fill(); gold(); blob(c, 0, 10, 17, 17); c.fillStyle = '#8a5418'; c.font = 'bold 20px Nunito, sans-serif'; c.textAlign = 'center'; c.fillText('1', 0, 17); break;
    case 'bulb': { const g = c.createRadialGradient(4, -10, 2, 0, -6, 24); g.addColorStop(0, '#fffde0'); g.addColorStop(0.6, '#ffd45a'); g.addColorStop(1, '#e88a2a'); c.fillStyle = g; blob(c, 0, -8, 19, 20); steel(); R(-9, 10, 18, 16, 4); S('#50617e', 1.8, () => { c.moveTo(-9, 15); c.lineTo(9, 14); c.moveTo(-9, 21); c.lineTo(9, 20); }); break; }
    case 'mirror': G('#e8b45a', '#8a4a24'); blob(c, 0, -10, 21, 22); R(-5, 8, 10, 26, 5); G('#f0ffff', '#6fb4d8', -30, 8); blob(c, 0, -10, 15.5, 16.5); c.fillStyle = 'rgba(255,255,255,0.8)'; blob(c, 5, -17, 6, 3, -0.7); break;
    case 'accordion': c.fillStyle = '#fff0d6'; for (let i = 0; i < 6; i++) { c.fillStyle = i % 2 ? '#c94a50' : '#fff0d6'; R(-13 + i * 4.6, -18 - (i % 2) * 3, 5, 38 + (i % 2) * 6, 1); } G('#b8324a', '#5a1430'); R(-30, -22, 18, 46, 5); R(13, -22, 18, 46, 5); c.fillStyle = '#ffd98a'; for (let i = 0; i < 5; i++) { blob(c, 22, -14 + i * 8, 3, 2.8); blob(c, -21, -14 + i * 8, 2.4, 2.4); } break;
    case 'whistle': G('#f0a860', '#9a4a24'); c.beginPath(); c.ellipse(-4, 4, 20, 14, 0, 0, 7); c.fill(); R(4, -8, 26, 11, 4); c.beginPath(); c.moveTo(-20, 2); c.lineTo(-32, -10); c.lineTo(-18, -8); c.fill(); c.fillStyle = '#5a2414'; blob(c, -2, -4, 4, 3); c.fillStyle = '#fff0d6'; for (const [x, y] of [[-10, 6], [-2, 11], [6, 6]]) blob(c, x, y, 2.6, 2.6); S('#d8434e', 2.6, () => { c.moveTo(-22, 8); c.quadraticCurveTo(-34, 20, -22, 26); }); break;
    case 'cap': c.save(); c.scale(1.25, 1.25); c.translate(0, 20); mushroom(c, P, 0, 0, 1); c.restore(); c.fillStyle = '#20202e'; blob(c, -4, 6, 2, 2.6); blob(c, 5, 6, 2, 2.6); break;
    case 'heart': { const g = c.createRadialGradient(4, -8, 2, 0, 0, 30); g.addColorStop(0, '#f0ffd8'); g.addColorStop(0.45, '#7fe0a0'); g.addColorStop(1, '#1f6a52'); c.fillStyle = g; c.beginPath(); c.moveTo(0, 26); c.bezierCurveTo(-40, -4, -22, -32, 0, -12); c.bezierCurveTo(22, -32, 40, -4, 0, 26); c.fill(); S('#d8ffc0', 2, () => { c.moveTo(0, 20); c.quadraticCurveTo(-3, 4, 3, -8); c.moveTo(0, 6); c.lineTo(-9, -4); c.moveTo(1, 0); c.lineTo(10, -8); }); break; }
  }
}

// ───────────────────────────── his house under the roots ─────────────────────────────
export const FLOOR = Math.round(Math.min(H * 0.8, H - 372)), SHELF_Y = [0, 1, 2, 3].map((i) => Math.round(Math.max(190, H * 0.17) + i * Math.min(118, H * 0.076)));
export const SHELF = { x0: 142, dx: 87.5, n: 6 };
export function bakeHouse(scene: Phaser.Scene, P: ForestPalette, friend: number): void {
  const [cv, c] = canvas(W, H), r = rng(77), deep = 0x0d0f1c, warm = 0xffa852;
  c.lineCap = 'round';
  const g = c.createRadialGradient(W * 0.5, H * 0.56, 40, W * 0.5, H * 0.5, H * 0.66); g.addColorStop(0, rgba(0x6e4a3a)); g.addColorStop(0.4, rgba(0x3d2d36)); g.addColorStop(0.8, rgba(0x171726)); g.addColorStop(1, rgba(deep)); c.fillStyle = g; c.fillRect(0, 0, W, H);
  gouache(c, 0, 0, W, H, { n: 2600, size: 26, angle: 0.5, spread: 2.6, jitter: 0.07, alpha: 0.4, seed: 5, aspect: 0.4 });
  for (let i = 0; i < 40; i++) { const x = r() * W, y = r() * FLOOR; c.fillStyle = rgba(mix(0x6b6270, 0x2a2230, r()), 0.5); blob(c, x, y, 6 + r() * 14, 4 + r() * 8, r()); c.fillStyle = rgba(0xffc88a, 0.12); blob(c, x + 2, y - 3, 6 + r() * 6, 2, 0); }
  // floor of trodden earth and pine needles, a rug on it
  const fl = c.createLinearGradient(0, FLOOR - 60, 0, H); fl.addColorStop(0, rgba(0x5a3f38)); fl.addColorStop(0.3, rgba(0x4a3540)); fl.addColorStop(1, rgba(0x120f1c)); c.fillStyle = fl; c.beginPath(); c.moveTo(0, FLOOR - 30); c.quadraticCurveTo(W / 2, FLOOR - 74, W, FLOOR - 30); c.lineTo(W, H); c.lineTo(0, H); c.fill();
  for (let i = 0; i < 420; i++) { const x = r() * W, y = FLOOR - 40 + r() * (H - FLOOR + 40); c.strokeStyle = rgba(r() < 0.5 ? 0x9a6a48 : 0x201a28, 0.45); c.lineWidth = 1.4; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (r() - 0.5) * 20, y + (r() - 0.5) * 7); c.stroke(); }
  for (const [k, col] of [[1, 0x8a2f3e], [0.84, 0xe0b060], [0.76, 0x2f6b5f], [0.52, 0xe0b060], [0.44, 0x8a2f3e]] as const) { c.fillStyle = rgba(mix(col, 0x2a2230, 0.3)); blob(c, W / 2, FLOOR + 66, 300 * k, 66 * k); }
  // great roots: posts at the walls that meet overhead, with thinner ones wound round them
  const root = (pts: [number, number][], w0: number, w1: number) => {
    const L: number[] = [], n = pts.length - 1; for (let i = 0; i <= 40; i++) { const t = (i / 40) * n, j = Math.min(n - 1, Math.floor(t)), k = t - j, [a, b, d, e] = [pts[Math.max(0, j - 1)], pts[j], pts[j + 1], pts[Math.min(n, j + 2)]], q = (m: 0 | 1) => 0.5 * (2 * b[m] + (d[m] - a[m]) * k + (2 * a[m] - 5 * b[m] + 4 * d[m] - e[m]) * k * k + (3 * b[m] - a[m] - 3 * d[m] + e[m]) * k * k * k); L.push(q(0), q(1)); }
    const side = pts[0][0] < W / 2 ? 1 : -1, sh = (o: number) => L.map((v, i) => (i % 2 ? v : v + side * o));
    c.fillStyle = 'rgba(8,6,16,0.5)'; taper(c, L.map((v, i) => (i % 2 ? v + 12 : v + side * 10)), w0 * 1.1, w1 * 1.2); c.fillStyle = rgba(0x1c1220); taper(c, L, w0, w1); c.fillStyle = rgba(0x4a3040); taper(c, sh(w0 * 0.1), w0 * 0.72, w1 * 0.7); c.fillStyle = rgba(0x7a5048, 0.85); taper(c, sh(w0 * 0.22), w0 * 0.36, w1 * 0.36); c.fillStyle = rgba(0xd89a6a, 0.55); taper(c, sh(w0 * 0.34), w0 * 0.09, w1 * 0.12);
    for (let i = 0; i < 46; i++) { const k = 1 + Math.floor(r() * 36), w = lerp(w0, w1, k / 40), o = (r() - 0.5) * w * 0.7; c.strokeStyle = rgba(r() < 0.6 ? 0x140c18 : 0x9a6a54, 0.45); c.lineWidth = 1 + r() * 2; c.beginPath(); c.moveTo(L[k * 2] + o, L[k * 2 + 1]); c.lineTo(L[k * 2 + 4] + o * 0.95, L[k * 2 + 5]); c.stroke(); }
  };
  for (const m of [false, true]) { const X = (x: number) => (m ? W - x : x); root([[X(-6), FLOOR + 130], [X(30), FLOOR - 60], [X(14), H * 0.48], [X(26), H * 0.24], [X(96), H * 0.07], [X(250), 8], [X(380), -26]], 92, 36); root([[X(84), FLOOR + 40], [X(66), FLOOR - 110], [X(22), H * 0.56], [X(56), H * 0.36], [X(20), H * 0.19]], 30, 12); root([[X(20), FLOOR + 60], [X(100), FLOOR + 96], [X(170), FLOOR + 158]], 44, 6); }
  // a round window with the night in it, bunches of herbs and mushrooms drying on a string, a jar of fireflies
  const mid = (SHELF_Y[3] + FLOOR - 330) / 2 + 40, roomy = FLOOR - SHELF_Y[3] > 470;
  if (roomy) {
    const wx = 520, wy = mid, R = 62; c.fillStyle = rgba(0x2a1822); blob(c, wx, wy, R + 17, R + 17); c.fillStyle = rgba(0x9a6246); blob(c, wx, wy, R + 12, R + 12); c.save(); c.beginPath(); c.arc(wx, wy, R, 0, 7); c.clip(); const n = c.createLinearGradient(0, wy - R, 0, wy + R); n.addColorStop(0, rgba(P.sky[1])); n.addColorStop(1, rgba(P.sky[2])); c.fillStyle = n; c.fillRect(wx - R, wy - R, R * 2, R * 2); c.fillStyle = rgba(P.orb); blob(c, wx + 20, wy - 22, 15, 15); c.fillStyle = rgba(P.halo, 0.25); blob(c, wx + 20, wy - 22, 30, 30); for (let i = 0; i < 6; i++) { const t = paintTree('spruce', P, { h: 110, seed: i, snow: 1, spread: 0.26 }); c.drawImage(t.img, wx - R - 24 + i * 24, wy - 40 + (i % 3) * 13, t.img.width * 0.95, t.img.height * 0.95); } c.fillStyle = rgba(P.snow); blob(c, wx, wy + R + 8, R * 1.1, 26); c.restore(); c.strokeStyle = rgba(0x7a4a34); c.lineWidth = 7; c.beginPath(); c.moveTo(wx - R, wy); c.lineTo(wx + R, wy); c.moveTo(wx, wy - R); c.lineTo(wx, wy + R); c.stroke(); snowLoad(c, r, P, [[wx - 34, wy + R - 2], [wx, wy + R + 4], [wx + 34, wy + R - 2]], () => 13, 1, 0);
    c.strokeStyle = '#b08a5a'; c.lineWidth = 2.4; c.beginPath(); c.moveTo(74, mid - 74); c.quadraticCurveTo(230, mid - 26, 412, mid - 84); c.stroke();
    for (let i = 0; i < 7; i++) { const k = (i + 0.6) / 7.2, x = lerp(74, 412, k), y = lerp(mid - 74, mid - 84, k) + Math.sin(k * Math.PI) * 25; if (i % 2) { c.save(); c.translate(x, y + 34); c.rotate(0.12 * (i - 3)); mushroom(c, { ...P, snowShade: 0xd8a070, snowDeep: 0x7a3a2a }, 0, 0, 0.66); c.restore(); } else { for (let q = 0; q < 16; q++) { const a = Math.PI / 2 + (r() - 0.5) * 0.9, l = 34 + r() * 34; c.strokeStyle = rgba(mix(0x3d6a4a, 0xb8c07a, r())); c.lineWidth = 2; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke(); if (q % 3 === 0) { c.fillStyle = rgba([0xc88adf, 0xf0d070, 0xf08a7a][(i / 2) % 3 | 0]); blob(c, x + Math.cos(a) * l, y + Math.sin(a) * l, 4, 4); } } c.fillStyle = '#d8434e'; blob(c, x, y + 8, 6, 4); } }
  }
  for (let i = 0; i < 70; i++) { const x = r() * W, y = r() < 0.5 ? 0 : 20 + r() * 90, l = 30 + r() * 90; c.strokeStyle = rgba(mix(0x6a4a48, MOSS_DEEP, r()), 0.7); c.lineWidth = 1.5 + r() * 2.4; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + (r() - 0.5) * 30, y + l * 0.6, x + (r() - 0.5) * 24, y + l); c.stroke(); }
  // shelves
  for (const y of SHELF_Y) { for (const x of [118, 600]) { c.fillStyle = rgba(0x2a1a22); taper(c, [x, y + 6, x, y + 32], 9, 4); } logBar(c, r, { ...P, snowLit: 0xffd29a, dark: 0x1a1018 }, 84, y + 7, 636, y + 7, 17, 'both', 0x7a4a34); c.fillStyle = rgba(MOSS, 0.35); for (let i = 0; i < 9; i++) blob(c, 90 + r() * 540, y + 15, 7 + r() * 12, 3 + r() * 3); }
  // luminous moss: more of it every time he likes you better
  const n = 10 + friend * 5; for (let i = 0; i < n; i++) { const s = i % 2 ? 1 : -1, x = W / 2 + s * (W / 2 - 14 - r() * 60), y = H * (0.08 + r() * 0.66), R = 26 + r() * 50, q = c.createRadialGradient(x, y, 0, x, y, R); q.addColorStop(0, rgba(MOSS, 0.42)); q.addColorStop(1, rgba(MOSS, 0)); c.globalCompositeOperation = 'lighter'; c.fillStyle = q; c.fillRect(x - R, y - R, R * 2, R * 2); c.globalCompositeOperation = 'source-over'; for (let j = 0; j < 14; j++) { c.fillStyle = rgba(mix(MOSS, 0xe8ffc0, r()), 0.75); blob(c, x + (r() - 0.5) * R, y + (r() - 0.5) * R * 0.6, 2 + r() * 4, 1.5 + r() * 2.4); } }
  const l = c.createRadialGradient(W * 0.5, FLOOR - 110, 10, W * 0.5, FLOOR - 110, 440); l.addColorStop(0, rgba(warm, 0.42)); l.addColorStop(0.5, rgba(warm, 0.14)); l.addColorStop(1, rgba(warm, 0)); c.globalCompositeOperation = 'lighter'; c.fillStyle = l; c.fillRect(0, 0, W, H); c.globalCompositeOperation = 'source-over';
  // stump table with a samovar
  c.save(); c.translate(W / 2, FLOOR + 34); c.scale(1.35, 1.2); stump(c, { ...P, snowLit: 0xffd9a0, snowShade: 0x8a5a4a, bark: 0x5a3a34, pineBark: 0x8a5548, dark: 0x1a1018 }, 3, false); c.restore();
  c.save(); c.translate(W / 2 + 4, FLOOR - 46); c.scale(0.92, 0.92); const br = c.createLinearGradient(-28, 0, 30, 0); br.addColorStop(0, '#5a2a16'); br.addColorStop(0.5, '#d08a34'); br.addColorStop(0.8, '#ffe49a'); br.addColorStop(1, '#b86a28'); c.fillStyle = br; c.beginPath(); c.moveTo(-13, 0); c.lineTo(13, 0); c.lineTo(9, -12); c.bezierCurveTo(34, -24, 32, -60, 22, -74); c.lineTo(-22, -74); c.bezierCurveTo(-32, -60, -34, -24, -9, -12); c.fill(); c.fillRect(-15, -84, 30, 11); c.fillRect(-7, -98, 14, 15); c.strokeStyle = '#8a4a20'; c.lineWidth = 5; for (const s of [-1, 1]) { c.beginPath(); c.arc(s * 30, -60, 9, 0, 7); c.stroke(); } c.fillStyle = '#d08a34'; c.fillRect(-3, -26, 6, 20); c.fillStyle = 'rgba(255,255,230,0.8)'; blob(c, 14, -52, 3.4, 13, 0.1); c.restore();
  // round cups, one is yours if he likes you
  for (const x of friend >= 3 ? [-46, 50] : [-46]) { c.fillStyle = '#eef4ff'; c.beginPath(); c.roundRect(W / 2 + x - 11, FLOOR - 58, 22, 17, 6); c.fill(); c.fillStyle = '#c8553e'; blob(c, W / 2 + x, FLOOR - 49, 4, 4); }
  if (friend >= 6) for (let i = 0; i <= 14; i++) { const k = i / 14, x = lerp(60, W - 60, k), y = SHELF_Y[0] - 96 + Math.sin(k * Math.PI) * 34; c.fillStyle = rgba(P.dark); blob(c, x, y - 7, 4, 5); const col = [0xff7a6a, 0xffd86a, 0x7fe0a0, 0x7fc8ff][i % 4], q = c.createRadialGradient(x, y, 0, x, y, 22); q.addColorStop(0, rgba(col, 0.95)); q.addColorStop(0.3, rgba(col, 0.5)); q.addColorStop(1, rgba(col, 0)); c.fillStyle = q; c.fillRect(x - 22, y - 22, 44, 44); }
  add(scene, 'house', cv);
}
export function freeArt(scene: Phaser.Scene): void { for (const k of scene.textures.getTextureKeys()) if (k.startsWith('leshy.')) scene.textures.remove(k); }
