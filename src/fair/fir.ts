import { bough } from '../forest/trees';
import { blob, bulb, bulbString, canvas, clamp, glow, lerp, masked, mix, rgba, rnd, taper, type Bulb, type Ctx } from './paint';
import type { FairPalette } from './palette';

/** The great New Year fir. (cx, base) = its foot, `star` = where the topper sits, `slots` = places for the player's own ornaments (stamp px). */
export interface FirStamp { img: HTMLCanvasElement; cx: number; base: number; h: number; star: { x: number; y: number }; bulbs: Bulb[]; slots: { x: number; y: number; r: number }[] }

const KINDS = ['ball', 'ball', 'ball', 'drop', 'onion', 'icicle', 'cone'] as const;
export type OrnamentShape = 'ball' | 'drop' | 'onion' | 'icicle' | 'cone' | 'star' | 'house' | 'bird';
export type OrnamentPattern = 'plain' | 'stripes' | 'zigzag' | 'dots' | 'snow' | 'flowers';
/** One blown-glass ornament hanging from (x, y), lit by the bulbs around it. r = half its width. */
export function paintOrnament(c: Ctx, x: number, y: number, r: number, o: { shape?: OrnamentShape; col: number; col2?: number; pattern?: OrnamentPattern }): void {
  const s = o.shape ?? 'ball', a = o.col, b = o.col2 ?? 0xfff0c8;
  c.save(); c.translate(x, y); c.lineCap = 'round';
  c.strokeStyle = 'rgba(255,226,150,0.8)'; c.lineWidth = Math.max(0.7, r * 0.07); c.beginPath(); c.moveTo(0, -r * 0.35); c.lineTo(0, r * 0.1); c.stroke();
  const p = new Path2D(); const cy = r * 1.15; let hb = cy + r;
  if (s === 'ball') p.arc(0, cy, r, 0, 7);
  else if (s === 'drop') { p.moveTo(0, r * 0.1); p.bezierCurveTo(r * 0.5, r * 0.5, r, r * 0.9, r * 0.86, r * 1.5); p.bezierCurveTo(r * 0.7, r * 2.3, r * 0.1, r * 2.3, 0, r * 3); p.bezierCurveTo(-r * 0.1, r * 2.3, -r * 0.7, r * 2.3, -r * 0.86, r * 1.5); p.bezierCurveTo(-r, r * 0.9, -r * 0.5, r * 0.5, 0, r * 0.1); hb = r * 3; }
  else if (s === 'onion') { p.arc(0, r * 0.75, r * 0.62, 0, 7); p.arc(0, r * 1.75, r * 0.95, 0, 7); hb = r * 2.7; }
  else if (s === 'icicle') { p.moveTo(-r * 0.5, r * 0.15); p.quadraticCurveTo(0, -r * 0.1, r * 0.5, r * 0.15); p.quadraticCurveTo(r * 0.35, r * 2, 0, r * 3.6); p.quadraticCurveTo(-r * 0.35, r * 2, -r * 0.5, r * 0.15); hb = r * 3.6; }
  else if (s === 'cone') { p.moveTo(0, 0); p.bezierCurveTo(r * 0.9, r * 0.2, r, r * 1.5, 0, r * 2.5); p.bezierCurveTo(-r, r * 1.5, -r * 0.9, r * 0.2, 0, 0); hb = r * 2.5; }
  else if (s === 'star') { for (let i = 0; i < 10; i++) { const q = -Math.PI / 2 + (i * Math.PI) / 5, R = i % 2 ? r * 0.55 : r * 1.15; p.lineTo(Math.cos(q) * R, cy + Math.sin(q) * R); } p.closePath(); hb = cy + r; }
  else if (s === 'house') { p.moveTo(0, r * 0.05); p.lineTo(r, r * 0.95); p.lineTo(r * 0.78, r * 0.95); p.lineTo(r * 0.78, r * 2.05); p.lineTo(-r * 0.78, r * 2.05); p.lineTo(-r * 0.78, r * 0.95); p.lineTo(-r, r * 0.95); p.closePath(); hb = r * 2.05; }
  else { p.ellipse(-r * 0.05, cy, r * 0.95, r * 0.58, -0.2, 0, 7); p.moveTo(r * 1.0, cy - r * 0.55); p.arc(r * 0.62, cy - r * 0.55, r * 0.42, 0, 7); p.moveTo(-r * 0.6, cy); p.lineTo(-r * 1.75, cy + r * 0.45); p.lineTo(-r * 1.6, cy - r * 0.15); p.closePath(); hb = cy + r * 0.6; }
  c.save(); c.clip(p);
  const g = c.createLinearGradient(-r, 0, r, hb * 0.8); g.addColorStop(0, rgba(mix(a, 0xffffff, 0.28))); g.addColorStop(0.45, rgba(a)); g.addColorStop(1, rgba(mix(a, 0x220a30, 0.6))); c.fillStyle = g; c.fillRect(-r * 2, -r, r * 4, hb + r * 2);
  c.strokeStyle = c.fillStyle = rgba(b, 0.92); c.lineWidth = r * 0.16;
  if (o.pattern === 'stripes') for (let k = 0; k < 3; k++) { c.beginPath(); c.ellipse(0, hb * (0.3 + k * 0.2), r * 1.1, r * 0.3, 0, 0, Math.PI); c.stroke(); }
  if (o.pattern === 'zigzag') { c.beginPath(); for (let k = -4; k <= 4; k++) c.lineTo(k * r * 0.28, hb * 0.52 + (k % 2 ? -1 : 1) * r * 0.2); c.stroke(); }
  if (o.pattern === 'dots') for (let k = 0; k < 12; k++) blob(c, ((k % 4) - 1.5) * r * 0.5 + (k > 3 && k < 8 ? r * 0.2 : 0), hb * (0.34 + Math.floor(k / 4) * 0.18), r * 0.1, r * 0.1);
  if (o.pattern === 'snow') { c.lineWidth = r * 0.1; for (let k = 0; k < 3; k++) { const q = (k * Math.PI) / 3 + 0.26; c.beginPath(); c.moveTo(Math.cos(q) * r * 0.6, hb * 0.52 + Math.sin(q) * r * 0.6); c.lineTo(-Math.cos(q) * r * 0.6, hb * 0.52 - Math.sin(q) * r * 0.6); c.stroke(); } }
  if (o.pattern === 'flowers') for (const [q, w] of [[-0.45, 0.42], [0.4, 0.56], [-0.2, 0.75]]) for (let k = 0; k < 5; k++) { const e = (k / 5) * 6.28; blob(c, q * r + Math.cos(e) * r * 0.17, hb * w + Math.sin(e) * r * 0.17, r * 0.1, r * 0.1); }
  const q = c.createRadialGradient(r * 0.45, hb * 0.78, 0, r * 0.45, hb * 0.78, r * 1.1); q.addColorStop(0, 'rgba(255,190,110,0.55)'); q.addColorStop(1, 'rgba(255,150,70,0)'); c.globalCompositeOperation = 'lighter'; c.fillStyle = q; c.fillRect(-r * 2, -r, r * 4, hb + r * 2);
  c.restore();
  c.fillStyle = 'rgba(255,255,255,0.92)'; blob(c, -r * 0.36, r * 0.72, r * 0.2, r * 0.11, -0.7); c.fillStyle = 'rgba(255,255,255,0.4)'; blob(c, -r * 0.5, r * 1.12, r * 0.07, r * 0.16, 0.2);
  c.fillStyle = '#e8b65a'; c.fillRect(-r * 0.2, -r * 0.06, r * 0.4, r * 0.26);
  c.restore();
}

/** `h` = height in px. `dress` 0 = bare, 1 = the full splendour. */
export type FirOpts = { h: number; seed?: number; dress?: number; snow?: number; slots?: number };
export function paintFir(P: FairPalette, o: FirOpts): FirStamp { const g = firSteps(P, o); for (;;) { const s = g.next(); if (s.done) return s.value; } }
/** draws nowhere but answers like a canvas: a dry run uses the same random numbers, so it yields the same layout */
const nowhere = (cv: HTMLCanvasElement): Ctx => { const grad = { addColorStop() { /* */ } }, noop = (): void => { /* */ }, st: Record<string | symbol, unknown> = {};
  return new Proxy(st, { get: (t, p) => (p === 'canvas' ? cv : p in t ? t[p] : typeof p === 'string' && p.startsWith('create') ? () => grad : p === 'getTransform' ? () => new DOMMatrix() : noop), set: (t, p, v) => { t[p] = v; return true; } }) as unknown as Ctx; };
/** paintFir a few rows per step. `dry`: only the layout (bulbs, slots, star) on a blank canvas of the right size, painted in a few ms */
export function* firSteps(P: FairPalette, o: FirOpts, dry = false): Generator<void, FirStamp> {
  const h = o.h, r = rnd(o.seed ?? 4), u = h / 900, dress = o.dress ?? 1, spread = 0.285;
  const Q: FairPalette = { ...P, dark: mix(P.dark, 0x03201f, 0.75), needle: mix(P.needle, 0x0f4f3c, 0.7), needleLit: mix(P.needleLit, 0x2f8a56, 0.7) };
  const pad = Math.round(h * 0.03), [img, c0] = canvas(h * 0.68, h + pad * 2), c = dry ? nowhere(img) : c0, cx = img.width / 2, base = h + pad, top = pad, R0 = h * spread;
  const X = (t: number, k: number) => cx + k * R0 * (0.05 + 0.95 * Math.pow(t, 0.84)), Y = (t: number, k: number) => top + h * (0.05 + t * 0.86) + (1 - k * k) * R0 * 0.24 * t;
  c.lineCap = 'round'; c.lineJoin = 'round';
  c.fillStyle = rgba(P.bark); taper(c, [cx, base, cx, top + h * 0.1], h * 0.05, 2);
  c.fillStyle = rgba(Q.dark); c.beginPath(); c.moveTo(cx, top + h * 0.03); for (let i = 1; i <= 24; i++) c.lineTo(X(i / 24, 0.5 + r() * 0.16), top + h * (0.05 + 0.86 * (i / 24))); for (let i = 24; i > 0; i--) c.lineTo(X(i / 24, -0.5 - r() * 0.16), top + h * (0.05 + 0.86 * (i / 24))); c.fill();
  const rows = 31;
  for (let i = rows; i >= 0; i--) {
    const t = i / rows, y = top + h * (0.03 + t * 0.85), R = R0 * (0.05 + 0.95 * Math.pow(t, 0.84)) * (i % 3 ? 0.93 : 1.06), th = (9 + 17 * Math.pow(t, 0.7)) * u, n = Math.round(5 + t * 9);
    const bs = Array.from({ length: n }, (_, k) => { const a = ((k + 0.15 + r() * 0.7) / n) * Math.PI; return [Math.cos(a), Math.sin(a)]; }).sort((a, b) => a[1] - b[1]);
    for (const [q, w] of bs) { const len = R * (0.86 + r() * 0.2), sag = R * (0.2 + 0.1 * t) * (0.8 + r() * 0.4); bough(c, r, Q, cx, y + (r() - 0.5) * th, cx + q * len, y + sag * (0.7 + w * 0.75), th * (0.85 + w * 0.3), o.snow ?? 0.42, q, t); }
    if (i % 3 === 0) yield;
  }
  c.strokeStyle = rgba(Q.needle); c.lineWidth = 4 * u; c.beginPath(); c.moveTo(cx, top + h * 0.08); c.lineTo(cx, top + 4); c.stroke();
  // night gathers at the edges and up high; light lives inside the tree and on the square below it
  yield; if (!dry) masked(c, 0, 0, img.width, img.height, (q) => {
    q.globalCompositeOperation = 'multiply'; const m = mix(P.snowShade, 0xffffff, 0.12), g = q.createLinearGradient(0, 0, img.width, 0); g.addColorStop(0.05, rgba(m)); g.addColorStop(0.5, rgba(m, dress ? 0.42 : 0.6)); g.addColorStop(0.95, rgba(m)); q.fillStyle = g; q.fillRect(0, 0, img.width, img.height);
    if (dress > 0) {
      const a = dress * P.warmth, spot = (t: number, k: number, R: number, col: number, z: number, mode: GlobalCompositeOperation) => { const x = X(t, k), y = Y(t, k), e = q.createRadialGradient(x, y, 0, x, y, R); e.addColorStop(0, rgba(col, clamp(z * a))); e.addColorStop(0.5, rgba(col, clamp(z * a * 0.4))); e.addColorStop(1, rgba(col, 0)); q.globalCompositeOperation = mode; q.fillStyle = e; q.fillRect(x - R, y - R, R * 2, R * 2); };
      for (const [t, k, z] of [[0.12, 0, 0.5], [0.3, -0.2, 0.42], [0.4, 0.35, 0.4], [0.55, -0.45, 0.42], [0.62, 0.3, 0.42], [0.8, -0.1, 0.42], [0.88, -0.6, 0.45], [0.88, 0.6, 0.45]]) { const R = h * (0.09 + 0.12 * t); spot(t, k, R, 0xffb050, z, 'soft-light'); spot(t, k, R, 0xe89838, z * 0.5, 'color-dodge'); spot(t, k, R * 0.9, 0xff8a28, z * 0.2, 'lighter'); }
      const f = q.createLinearGradient(0, base - h * 0.2, 0, base); f.addColorStop(0, 'rgba(255,140,50,0)'); f.addColorStop(1, 'rgba(255,140,50,0.2)'); q.globalCompositeOperation = 'lighter'; q.fillStyle = f; q.fillRect(0, 0, img.width, img.height);
    }
  });
  const bulbs: Bulb[] = [], slots: FirStamp['slots'] = [];
  if (dress > 0) {
    // hundreds of tiny lights deep between the boughs
    for (let i = 0; i < 520 * dress; i++) { const t = Math.pow(r(), 0.62), k = (r() * 2 - 1) * 0.97, b = { x: X(t, k), y: Y(t, k) + (r() - 0.5) * 34 * u, r: (1.1 + r() * 1.3) * u, c: r() < 0.82 ? 0xffc868 : P.bulbs[Math.floor(r() * 8)] }; bulb(c, b.x, b.y, b.r, b.c, 1.1); bulbs.push(b); } yield;
    // garlands winding down
    const tiers = 9;
    for (let i = 0; i < tiers; i++) {
      const t0 = 0.1 + (i / tiers) * 0.86, pts: [number, number][] = [];
      for (let j = 0; j <= 30; j++) { const a = (j / 30) * Math.PI, k = -Math.cos(a), t = clamp(t0 + (j / 30 - 0.5) * 0.055, 0, 1); pts.push([X(t, k * 0.98), Y(t, k) + Math.sin(a * 5 + i) * 5 * u]); }
      c.strokeStyle = 'rgba(255,196,96,0.35)'; c.lineWidth = 5 * u; c.beginPath(); pts.forEach((p) => c.lineTo(p[0], p[1])); c.stroke();
      bulbs.push(...bulbString(c, P, pts, { r: (2.8 + 1.5 * t0) * u, step: (13 + 7 * t0) * u, cols: i % 3 === 1 ? P.bulbs : [0xffd078, 0xffc258, 0xffe0a0], wire: false, halo: 1.15 }));
    } yield;
    // glass
    const cols = [0xd8342e, 0xe8a83a, 0x2d8f9e, 0xc23a6a, 0xf0e2d0, 0x7a4ab0, 0xd8342e, 0x3a9a5a], pats = ['plain', 'stripes', 'dots', 'plain', 'zigzag', 'snow'] as const;
    let placed: [number, number, number][] = [];
    for (let i = 0; i < 400 && placed.length < 62 * dress; i++) {
      const t = 0.08 + 0.9 * Math.pow(r(), 0.7), k = (r() * 2 - 1) * 0.92, x = X(t, k), y = Y(t, k) + 6 * u, R = lerp(5.5, 13, t) * u * (0.8 + r() * 0.45);
      if (placed.some((q) => Math.hypot(q[0] - x, q[1] - y) < (R + q[2]) * 1.9)) continue;
      placed.push([x, y, R]); const n = placed.length; paintOrnament(c, x, y, R, { shape: KINDS[Math.floor(r() * KINDS.length)], col: cols[n % 8], col2: n % 3 ? 0xffe9b0 : 0xffffff, pattern: pats[Math.floor(r() * 6)] });
    }
    placed = [];
  }
  // honoured places at eye height, evenly spread, the middle of the tree first
  const n = o.slots ?? 24;
  for (let i = 0; i < n; i++) { const row = [0, 1, 2, 3][i % 4], m = Math.ceil(n / 4), j = Math.floor(i / 4), t = [0.72, 0.58, 0.8, 0.88][row], k = (j % 2 ? 1 : -1) * Math.ceil(j / 2) * (1.36 / Math.max(1, m - 1)) + [0.14, -0.12, -0.2, 0.05][row] * (j ? 0.6 : 1); slots.push({ x: X(t, k), y: Y(t, k) - 4 * u, r: [18, 16, 19, 19][row] * u }); }
  return { img, cx, base, h, star: { x: cx, y: top + 4 * u }, bulbs, slots };
}

/** The gilded star for the top: many-rayed, faceted, burning from inside. Centre of the canvas = centre of the star. */
export function paintStar(R: number): HTMLCanvasElement {
  const [cv, c] = canvas(R * 2.6, R * 2.6), m = R * 1.3; glow(c, m, m, R * 1.3, 0xffb040, 0.8);
  const pts = 8, ray = (a: number, L: number, w: number, A: number, B: number) => { for (const s of [-1, 1]) { c.fillStyle = rgba(s < 0 ? A : B); c.beginPath(); c.moveTo(m, m); c.lineTo(m + Math.cos(a + s * 0.42) * w, m + Math.sin(a + s * 0.42) * w); c.lineTo(m + Math.cos(a) * L, m + Math.sin(a) * L); c.fill(); } };
  for (let i = 0; i < pts; i++) ray((i + 0.5) * Math.PI * 2 / pts, R * 0.62, R * 0.26, 0xffdc80, 0xe08a2a);
  for (let i = 0; i < pts; i++) ray(i * Math.PI * 2 / pts, i % 2 ? R * 0.78 : R * 1.05, R * 0.3, 0xfff2b8, 0xf2a83c);
  c.fillStyle = rgba(0xfff8dc); blob(c, m, m, R * 0.2, R * 0.2); glow(c, m, m, R * 0.7, 0xfff0b0, 0.9); return cv;
}
