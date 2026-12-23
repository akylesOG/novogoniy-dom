import { rng } from '../world/rng';
import { lerpColor } from '../core/style';
import type { ForestPalette } from './palette';

/** Canvas brushes shared by the forest kit. Everything here runs once, while a texture is baked. */
export type Ctx = CanvasRenderingContext2D;
export type Rng = () => number;
export { rng };

export const mix = lerpColor;
export const rgba = (c: number, a = 1): string => `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${a})`;
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));

export function canvas(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
  return [c, c.getContext('2d')!];
}

/** Smooth 1-D noise, −1..1. */
export function noise1(seed: number): (x: number) => number {
  const r = rng(seed), t = Array.from({ length: 256 }, () => r() * 2 - 1);
  return (x) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return t[i & 255] * (1 - u) + t[(i + 1) & 255] * u; };
}

/** One rounded lump of snow / foliage. */
export function blob(c: Ctx, x: number, y: number, rx: number, ry: number, rot = 0): void {
  c.beginPath(); c.ellipse(x, y, Math.max(0.3, rx), Math.max(0.3, ry), rot, 0, Math.PI * 2); c.fill();
}

/** Tapered brush stroke along a polyline. */
export function taper(c: Ctx, pts: number[], w0: number, w1: number): void {
  const L: number[] = [], R: number[] = [], n = pts.length / 2;
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
    let dx = pts[b * 2] - pts[a * 2], dy = pts[b * 2 + 1] - pts[a * 2 + 1];
    const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
    const w = lerp(w0, w1, i / (n - 1)) / 2;
    L.push(pts[i * 2] - dy * w, pts[i * 2 + 1] + dx * w); R.unshift(pts[i * 2] + dy * w, pts[i * 2 + 1] - dx * w);
  }
  c.beginPath(); c.moveTo(L[0], L[1]);
  for (let i = 2; i < L.length; i += 2) c.lineTo(L[i], L[i + 1]);
  for (let i = 0; i < R.length; i += 2) c.lineTo(R[i], R[i + 1]);
  c.closePath(); c.fill();
}

/** Heavy snow lying along a line of points: shaded belly, body, lit crest on the light side. `th` = thickness. */
export function snowLoad(c: Ctx, r: Rng, P: ForestPalette, line: [number, number][], th: (k: number) => number, light = 1, shade = 0): void {
  const S = mix(P.snowShade, P.snowDeep, clamp(0.25 + shade)), B = mix(P.snow, P.snowShade, shade), T = mix(P.snowLit, P.snow, clamp(shade * 1.2));
  // resample so lumps always overlap; steep stretches shed their snow
  const pts: { x: number; y: number; k: number; a: number; j: number; q: number; z: number }[] = [];
  const n = line.length;
  for (let i = 0; i < n - 1; i++) {
    const [ax, ay] = line[i], [bx, by] = line[i + 1], l = Math.hypot(bx - ax, by - ay), t = th(i / (n - 1)), m = Math.max(1, Math.round(l / (t * 0.3)));
    const a = Math.atan2(by - ay, bx - ax);
    for (let q = 0; q < m; q++) pts.push({ x: lerp(ax, bx, q / m), y: lerp(ay, by, q / m), k: (i + q / m) / (n - 1), a: Math.atan(Math.tan(a) * 0.6), j: r() - 0.5, q: r() - 0.5, z: r() });
  }
  const pass = (col: string, sx: number, sy: number, dx: number, dy: number, keep: number) => {
    c.fillStyle = col;
    for (const p of pts) {
      if (p.z > keep) continue;
      const t = th(p.k);
      blob(c, p.x + p.j * t * 0.4 + dx * t, p.y + p.q * t * 0.28 + dy * t, t * sx * (0.72 + p.z * 0.5), t * sy * (0.72 + p.z * 0.5), p.a);
    }
  };
  pass(rgba(S), 0.5, 0.42, 0, 0.04, 1);
  pass(rgba(mix(B, S, 0.5)), 0.46, 0.34, light * 0.04, -0.06, 1);
  pass(rgba(B), 0.42, 0.25, light * 0.08, -0.15, 0.9);
  pass(rgba(mix(T, B, 0.45)), 0.3, 0.15, light * 0.13, -0.24, 0.75);
  pass(rgba(T), 0.19, 0.075, light * 0.17, -0.32, 0.6);
}

/** Paint `fn` in any blend mode, only over pixels that already exist inside the box. */
export function masked(c: Ctx, x: number, y: number, w: number, h: number, fn: (t: Ctx) => void): void {
  x = Math.floor(x); y = Math.floor(y); w = Math.ceil(w); h = Math.ceil(h);
  const x0 = Math.max(0, x), y0 = Math.max(0, y), x1 = Math.min(c.canvas.width, x + w), y1 = Math.min(c.canvas.height, y + h);
  if (x1 <= x0 || y1 <= y0) return;
  const [t, tc] = canvas(x1 - x0, y1 - y0);
  tc.drawImage(c.canvas, -x0, -y0);
  tc.save(); tc.translate(-x0, -y0); fn(tc); tc.restore();
  tc.globalCompositeOperation = 'destination-in';
  tc.drawImage(c.canvas, -x0, -y0);
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(x0, y0, x1 - x0, y1 - y0); c.drawImage(t, x0, y0); c.restore();
}

export interface WarmLight { x: number; y: number; r: number; color?: number; power?: number }

/**
 * Baked lantern / fire light: re-colours what it falls on (snow turns peach, bark turns copper) and then lifts it,
 * instead of just laying a glow on top. Canvas pixel coordinates.
 */
export function warmLight(c: Ctx, l: WarmLight, squash = 1): void {
  const a = l.power ?? 1, col = l.color ?? 0xff9a3c;
  masked(c, l.x - l.r, l.y - l.r, l.r * 2, l.r * 2, (t) => {
    const g = (stops: [number, number][], colour: number) => {
      const q = t.createRadialGradient(0, 0, 0, 0, 0, l.r);
      for (const [o, al] of stops) q.addColorStop(o, rgba(colour, clamp(al * a)));
      t.save(); t.translate(l.x, l.y); t.scale(1, squash); t.fillStyle = q; t.fillRect(-l.r, -l.r / squash, l.r * 2, (l.r * 2) / squash); t.restore();
    };
    t.globalCompositeOperation = 'color'; g([[0, 0.9], [0.4, 0.6], [0.75, 0.2], [1, 0]], mix(col, 0xff8a50, 0.4));
    t.globalCompositeOperation = 'color-dodge'; g([[0, 0.36], [0.3, 0.2], [0.65, 0.06], [1, 0]], mix(col, 0xff8040, 0.35));
    t.globalCompositeOperation = 'lighter'; g([[0, 0.16], [0.4, 0.07], [1, 0]], mix(col, 0xff7030, 0.4));
  });
}

/**
 * The gouache pass: sample a small version of the painting and lay thousands of flat brush dabs over it. Gradients
 * turn into visible strokes, edges soften. Cost ≈ n fills.
 */
export function gouache(c: Ctx, x: number, y: number, w: number, h: number, o: { n: number; size: number; angle?: number; spread?: number; jitter?: number; alpha?: number; seed?: number; aspect?: number }): void {
  const k = 1 / 6, sw = Math.max(2, Math.round(w * k)), sh = Math.max(2, Math.round(h * k));
  const [, s] = canvas(sw, sh);
  s.drawImage(c.canvas, x, y, w, h, 0, 0, sw, sh);
  const d = s.getImageData(0, 0, sw, sh).data, r = rng(o.seed ?? 3), jit = (o.jitter ?? 0.05) * 255;
  for (let i = 0; i < o.n; i++) {
    const u = r(), v = r(), q = ((Math.min(sh - 1, (v * sh) | 0)) * sw + Math.min(sw - 1, (u * sw) | 0)) * 4;
    if (d[q + 3] < 250) continue;
    const j = (r() - 0.5) * jit, z = o.size * (0.5 + r());
    c.fillStyle = `rgba(${(d[q] + j) | 0},${(d[q + 1] + j) | 0},${(d[q + 2] + j * 0.7) | 0},${(o.alpha ?? 0.5) * (0.5 + r() * 0.5)})`;
    blob(c, x + u * w, y + v * h, z, z * (o.aspect ?? 0.26), (o.angle ?? 0) + (r() - 0.5) * (o.spread ?? 0.5));
  }
}

/** Tint everything already on the canvas towards a colour (atmospheric perspective). */
export function wash(c: Ctx, colour: number, a0: number, a1 = a0, y0 = 0, y1 = c.canvas.height): void {
  const g = c.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, rgba(colour, a0)); g.addColorStop(1, rgba(colour, a1));
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-atop'; c.fillStyle = g; c.fillRect(0, 0, c.canvas.width, c.canvas.height); c.restore();
}

/** Cheap blur (works on iOS, where ctx.filter does not): shrink and stretch back. */
export function soften(src: HTMLCanvasElement, k: number): HTMLCanvasElement {
  let cur = src;
  for (let s = 0.5; s >= k; s /= 2) { const [a, ac] = canvas(cur.width / 2, cur.height / 2); ac.drawImage(cur, 0, 0, a.width, a.height); cur = a; }
  return cur;
}
