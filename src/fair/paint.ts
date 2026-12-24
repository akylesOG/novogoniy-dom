import { blob, canvas, clamp, lerp, mix, rgba, rng, snowLoad, taper, type Ctx, type Rng } from '../forest/paint';
import type { FairPalette } from './palette';

/** Canvas brushes of the fair. All of it runs once, while a texture is baked. The forest brushes are re-exported. */
export { blob, canvas, clamp, gouache, lerp, masked, mix, noise1, rgba, rng, snowLoad, soften, taper, warmLight, wash, type Ctx, type Rng } from '../forest/paint';
export { bury, footDrift } from '../forest/props';

export type Path = (c: Ctx) => void;
export interface Bulb { x: number; y: number; r: number; c: number }

/** Draw with a local origin and scale. */
export function at(c: Ctx, x: number, y: number, s: number, f: () => void, flip = false): void { c.save(); c.translate(x, y); c.scale(flip ? -s : s, s); f(); c.restore(); }

export function vgrad(c: Ctx, y0: number, y1: number, ...cols: number[]): CanvasGradient {
  const g = c.createLinearGradient(0, y0, 0, y1); cols.forEach((q, i) => g.addColorStop(cols.length < 2 ? 0 : i / (cols.length - 1), rgba(q))); return g;
}
export function hgrad(c: Ctx, x0: number, x1: number, ...cols: number[]): CanvasGradient {
  const g = c.createLinearGradient(x0, 0, x1, 0); cols.forEach((q, i) => g.addColorStop(cols.length < 2 ? 0 : i / (cols.length - 1), rgba(q))); return g;
}
export function rect(c: Ctx, x: number, y: number, w: number, h: number, fill: string | CanvasGradient | number, r = 0): void {
  c.fillStyle = typeof fill === 'number' ? rgba(fill) : fill; c.beginPath(); if (r) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); c.fill();
}
export function poly(c: Ctx, pts: number[], fill: string | CanvasGradient | number): void {
  c.fillStyle = typeof fill === 'number' ? rgba(fill) : fill; c.beginPath(); for (let i = 0; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]); c.closePath(); c.fill();
}
export function line(c: Ctx, pts: number[], col: number, w: number, a = 1): void {
  c.strokeStyle = rgba(col, a); c.lineWidth = w; c.beginPath(); for (let i = 0; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]); c.stroke();
}
/** Clip to a path and paint inside it. */
export function inside(c: Ctx, p: Path, f: () => void): void { c.save(); c.beginPath(); p(c); c.clip(); f(); c.restore(); }

// ───────────────────────────── light ─────────────────────────────
const stamps = new Map<number, HTMLCanvasElement>();
function stamp(col: number): HTMLCanvasElement {
  let s = stamps.get(col);
  if (!s) {
    const [cv, c] = canvas(64, 64), g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    for (const [o, a] of [[0, 1], [0.1, 0.72], [0.28, 0.27], [0.58, 0.07], [1, 0]]) g.addColorStop(o, rgba(col, a));
    c.fillStyle = g; c.fillRect(0, 0, 64, 64); stamps.set(col, (s = cv));
  }
  return s;
}
/** Soft additive light spot (canvas). `r` = reach. */
export function glow(c: Ctx, x: number, y: number, r: number, col: number, a = 1, ry = r): void {
  c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = a; c.drawImage(stamp(col), x - r, y - ry, r * 2, ry * 2); c.restore();
}
/** A burning little lamp: halo, coloured glass, white-hot heart. r = glass radius. */
export function bulb(c: Ctx, x: number, y: number, r: number, col: number, halo = 1): void {
  if (halo) glow(c, x, y, r * 5.4, col, 0.62 * halo);
  c.fillStyle = rgba(mix(col, 0xffffff, 0.18)); blob(c, x, y, r, r);
  c.fillStyle = rgba(mix(col, 0xfffbe8, 0.86)); blob(c, x, y, r * 0.55, r * 0.55);
}
/** Hanging line between two points: x, y pairs. */
export function sagging(x0: number, y0: number, x1: number, y1: number, sag: number, n: number): [number, number][] {
  return Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [lerp(x0, x1, t), lerp(y0, y1, t) + sag * 4 * t * (1 - t)]; });
}
/** A string of bulbs along points. Returns them, so addTwinkle can make them alive. */
export function bulbString(c: Ctx, P: FairPalette, pts: [number, number][], o: { r?: number; cols?: readonly number[]; step?: number; wire?: boolean; drop?: number; halo?: number } = {}): Bulb[] {
  const r = o.r ?? 4, step = o.step ?? r * 6, cols = o.cols ?? P.bulbs, out: Bulb[] = []; let left = step / 2, n = 0;
  if (o.wire !== false) line(c, pts.flat(), P.iron, Math.max(1, r * 0.4), 0.9);
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1], l = Math.hypot(bx - ax, by - ay); let d = left;
    for (; d < l; d += step) { const b = { x: lerp(ax, bx, d / l), y: lerp(ay, by, d / l) + (o.drop ?? r), r, c: cols[n++ % cols.length] }; bulb(c, b.x, b.y, r, b.c, o.halo ?? 1); out.push(b); }
    left = d - l;
  }
  return out;
}

// ───────────────────────────── carpentry ─────────────────────────────
/** Boards: vertical or horizontal, each its own tone, with grain and gaps. */
export function planks(c: Ctx, r: Rng, x: number, y: number, w: number, h: number, col: number, o: { size?: number; flat?: boolean; dark?: number; lit?: number } = {}): void {
  const s = o.size ?? 18, L = o.flat ? h : w, n = Math.max(1, Math.round(L / s)), q = L / n, dk = o.dark ?? mix(col, 0x160c22, 0.55);
  for (let i = 0; i < n; i++) {
    const t = mix(col, r() < 0.5 ? dk : (o.lit ?? mix(col, 0xffd8a0, 0.4)), r() * 0.32), a = i * q;
    const X = o.flat ? x : x + a, Y = o.flat ? y + a : y, W = o.flat ? w : q, H = o.flat ? q : h;
    c.fillStyle = o.flat ? vgrad(c, Y, Y + H, mix(t, 0xffe2b0, 0.22), t, mix(t, dk, 0.55)) : hgrad(c, X, X + W, mix(t, dk, 0.45), t, mix(t, 0xffe2b0, 0.16)); c.fillRect(X, Y, W + 0.5, H + 0.5);
    c.strokeStyle = rgba(dk, 0.35); c.lineWidth = 0.8;
    for (let k = 0; k < 3; k++) { const u = (r() * 0.8 + 0.1) * q; c.beginPath(); if (o.flat) { c.moveTo(X, Y + u); c.quadraticCurveTo(X + W / 2, Y + u + (r() - 0.5) * 3, X + W, Y + u); } else { c.moveTo(X + u, Y); c.quadraticCurveTo(X + u + (r() - 0.5) * 3, Y + H / 2, X + u, Y + H); } c.stroke(); }
    c.fillStyle = rgba(dk, 0.75); if (o.flat) c.fillRect(X, Y + H - 1.3, W, 1.6); else c.fillRect(X + W - 1.2, Y, 1.5, H);
  }
}
/** Sawn wooden lace (причелина) hanging from a line, x0→x1. */
export function lace(c: Ctx, x0: number, y0: number, x1: number, y1: number, drop: number, col: number, step = drop * 1.1, hole = 0x3a1830): void {
  const l = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.round(l / step)), a = Math.atan2(y1 - y0, x1 - x0), q = l / n;
  c.save(); c.translate(x0, y0); c.rotate(a);
  c.fillStyle = vgrad(c, 0, drop, mix(col, 0xffffff, 0.25), col, mix(col, hole, 0.35));
  c.fillRect(0, -1, l, drop * 0.4);
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) * q; c.beginPath(); c.moveTo(x - q / 2, drop * 0.3); c.quadraticCurveTo(x - q * 0.42, drop * 0.72, x - q * 0.16, drop * 0.7); c.lineTo(x, drop); c.lineTo(x + q * 0.16, drop * 0.7); c.quadraticCurveTo(x + q * 0.42, drop * 0.72, x + q / 2, drop * 0.3); c.fill();
  }
  c.fillStyle = rgba(hole, 0.85);
  for (let i = 0; i < n; i++) { const x = (i + 0.5) * q; blob(c, x, drop * 0.44, q * 0.11, drop * 0.13); blob(c, x - q * 0.3, drop * 0.26, q * 0.07, drop * 0.07); blob(c, x + q * 0.3, drop * 0.26, q * 0.07, drop * 0.07); }
  c.restore();
}
/** Painted scroll with leaves and berries, the ornament of everything here. Grows to the right from (x, y). */
export function flourish(c: Ctx, P: FairPalette, x: number, y: number, s: number, flip = false, col = P.gold, berry = P.red): void {
  at(c, x, y, s, () => {
    c.lineCap = 'round'; c.strokeStyle = rgba(col); c.lineWidth = 2.4;
    c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(12, -14, 26, -10, 28, 0); c.bezierCurveTo(29, 8, 18, 9, 17, 2); c.stroke();
    c.beginPath(); c.moveTo(24, -7); c.bezierCurveTo(36, -14, 48, -6, 45, 3); c.bezierCurveTo(43, 9, 35, 6, 37, 0); c.stroke();
    c.fillStyle = rgba(col); for (const [a, b, q] of [[10, -11, -0.9], [31, 6, 0.9], [44, -10, -0.4], [6, 3, 0.6]]) blob(c, a, b, 5, 2.1, q);
    c.fillStyle = rgba(berry); for (const [a, b] of [[19, 0], [38, 0], [51, -5]]) blob(c, a, b, 3, 3);
    c.fillStyle = rgba(0xfff0d0, 0.9); for (const [a, b] of [[18, -1], [37, -1], [50, -6]]) blob(c, a, b, 1, 1);
  }, flip);
}
/** Six-petal painted flower. */
export function rosette(c: Ctx, x: number, y: number, r: number, petal: number, heart: number, n = 7): void {
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 - Math.PI / 2; c.fillStyle = rgba(i % 2 ? petal : mix(petal, 0xffffff, 0.12)); blob(c, x + Math.cos(a) * r * 0.58, y + Math.sin(a) * r * 0.58, r * 0.46, r * 0.3, a); }
  c.fillStyle = rgba(heart); blob(c, x, y, r * 0.3, r * 0.3); c.fillStyle = rgba(0xffffff, 0.6); blob(c, x - r * 0.08, y - r * 0.09, r * 0.09, r * 0.09);
}
export function icicles(c: Ctx, r: Rng, P: FairPalette, pts: [number, number][], len: number, step = 9, lit = 0.5): void {
  let run = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1], l = Math.hypot(bx - ax, by - ay);
    for (; run < l; run += step * (0.5 + r())) {
      const x = lerp(ax, bx, run / l), y = lerp(ay, by, run / l), h = len * (0.25 + Math.pow(r(), 2) * 0.9), w = 1.6 + h * 0.1;
      const g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, rgba(mix(P.snow, P.goldLit, lit * 0.6), 0.95)); g.addColorStop(1, rgba(mix(0xffffff, P.goldLit, lit), 0.75));
      c.fillStyle = g; c.beginPath(); c.moveTo(x - w, y); c.quadraticCurveTo(x - w * 0.3, y + h * 0.5, x, y + h); c.quadraticCurveTo(x + w * 0.5, y + h * 0.5, x + w, y); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.8)'; blob(c, x + w * 0.2, y + h * 0.35, w * 0.16, h * 0.2);
    }
    run -= l;
  }
}
/** Snow lying on a roof line; blue on top, and warm where the bulbs below reach its belly. */
export function roofSnow(c: Ctx, r: Rng, P: FairPalette, pts: [number, number][], th: number, warm = 0.35): void {
  const Q: FairPalette = { ...P, snowDeep: mix(P.snowShade, 0xe08a70, warm), snowShade: mix(P.snowShade, 0xd89aa0, warm * 0.5) };
  snowLoad(c, r, Q, pts, (k) => th * (0.72 + 0.34 * Math.sin(Math.PI * clamp(k * 0.9 + 0.05))), 1, 0);
}
/** Onion dome with its drum-side foot at (x, y). R = widest radius; height ≈ 2.5 R with the cross-less gilded finial. */
export function onion(c: Ctx, x: number, y: number, R: number, col: number, o: { stripe?: number; rim?: number; stars?: number; snow?: number } = {}): void {
  const path = (q: Ctx) => { q.moveTo(x - R * 0.7, y); q.bezierCurveTo(x - R * 1.35, y - R * 0.62, x - R * 0.98, y - R * 1.16, x - R * 0.36, y - R * 1.52); q.quadraticCurveTo(x - R * 0.08, y - R * 1.74, x, y - R * 2.12); q.quadraticCurveTo(x + R * 0.08, y - R * 1.74, x + R * 0.36, y - R * 1.52); q.bezierCurveTo(x + R * 0.98, y - R * 1.16, x + R * 1.35, y - R * 0.62, x + R * 0.7, y); q.closePath(); };
  inside(c, path, () => {
    c.fillStyle = hgrad(c, x - R * 1.1, x + R * 1.1, mix(col, 0x140a30, 0.68), mix(col, 0x140a30, 0.3), col, mix(col, 0xfff4c8, 0.6), mix(col, 0x3a1a40, 0.12)); c.fillRect(x - R * 1.3, y - R * 2.2, R * 2.6, R * 2.3);
    if (o.stripe !== undefined) { c.strokeStyle = rgba(o.stripe, 0.85); c.lineWidth = R * 0.14; for (let i = -4; i <= 4; i++) { const u = i / 4; c.beginPath(); c.moveTo(x + u * R * 0.66, y); c.bezierCurveTo(x + u * R * 1.3, y - R * 0.62, x + u * R * 0.95, y - R * 1.16, x, y - R * 2); c.stroke(); } }
    else { c.strokeStyle = rgba(mix(col, 0x140a30, 0.5), 0.5); c.lineWidth = Math.max(0.6, R * 0.04); for (let i = -3; i <= 3; i++) { const u = i / 3.4; c.beginPath(); c.moveTo(x + u * R * 0.7, y); c.bezierCurveTo(x + u * R * 1.3, y - R * 0.62, x + u * R * 0.95, y - R * 1.16, x, y - R * 2); c.stroke(); } }
    if (o.stars !== undefined) { c.fillStyle = rgba(o.stars); for (let j = 0; j < 4; j++) for (let i = -2; i <= 2; i++) blob(c, x + (i + (j % 2) * 0.5) * R * 0.38, y - R * (0.25 + j * 0.32), R * 0.055, R * 0.055); }
    if (o.snow !== undefined) { c.fillStyle = rgba(o.snow, 0.9); blob(c, x - R * 0.32, y - R * 1.3, R * 0.5, R * 0.17, -0.75); blob(c, x - R * 0.7, y - R * 0.92, R * 0.22, R * 0.12, -1); }
    glow(c, x + R * 0.42, y - R * 0.75, R * 0.8, o.rim ?? 0xffd890, 0.55);
  });
  c.fillStyle = rgba(0xf6c860); blob(c, x, y - R * 2.14, R * 0.12, R * 0.12); taper(c, [x, y - R * 2.1, x, y - R * 2.62], Math.max(1, R * 0.07), 0.6);
}
export const rnd = (seed: number): Rng => rng(seed * 7919 + 13);
