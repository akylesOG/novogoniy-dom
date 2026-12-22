/**
 * Mandarins art — baked ONCE per scene start (keys 'mandarins.*' are freed on exit by main.ts hygiene).
 * Per fruit: whole / skin (top view, copied into the one dynamic 'mandarins.live' canvas) / wedge / seg / spiral / bit.
 * Shared: pith threads, dish, pattern cards, cat (body + 3 heads), scarf (blindfold), cranberries.
 */
import { brushNoise, glowSpot, paintMasked } from '../../core/look';
import { canvasTex, circ, css, curvePath, ell, line, poly, rngFrom, rr, TAU, type Ctx } from '../../scenes/map/canvas';

export type Fruit = 'mandarin' | 'orange' | 'lemon' | 'grapefruit' | 'blood';
interface FruitDef { skin: number; hi: number; lo: number; flesh: number; fleshHi: number; fleshLo: number; size: number; tough: number; unlock: number }
/** size: whole-fruit scale; tough: >1 = thicker peel that forgives less speed; unlock: timesDone needed to be peeled */
export const FRUITS: Record<Fruit, FruitDef> = {
  mandarin: { skin: 0xf58a1f, hi: 0xffc46a, lo: 0xc4551a, flesh: 0xffab3d, fleshHi: 0xffdc94, fleshLo: 0xe8801f, size: 0.94, tough: 1, unlock: 0 },
  orange: { skin: 0xf9a11b, hi: 0xffdb84, lo: 0xcf6c14, flesh: 0xffbe45, fleshHi: 0xffe9a4, fleshLo: 0xf0942a, size: 1.06, tough: 1.12, unlock: 1 },
  lemon: { skin: 0xf6d02f, hi: 0xfff3a0, lo: 0xc99a1c, flesh: 0xffe979, fleshHi: 0xfffbd0, fleshLo: 0xe6c53c, size: 0.94, tough: 1.12, unlock: 2 },
  grapefruit: { skin: 0xf5a964, hi: 0xffdcae, lo: 0xcb6a4a, flesh: 0xf2707a, fleshHi: 0xffb9b4, fleshLo: 0xcf4a5e, size: 1.18, tough: 1.2, unlock: 3 },
  blood: { skin: 0xe8692c, hi: 0xffb277, lo: 0xa2322a, flesh: 0xc93246, fleshHi: 0xf58a7a, fleshLo: 0x8e1d3a, size: 1, tough: 1.1, unlock: 4 },
};
export const FRUIT_IDS = Object.keys(FRUITS) as Fruit[];

/** Fruit radius on the table (game units) and the live-skin canvas size. */
export const R = 140, LIVE = 300;
export const WEDGES = 8;
const WR = 130;
export const key = {
  live: 'mandarins.live', dish: 'mandarins.dish', scarf: 'mandarins.scarf', berries: 'mandarins.berries',
  whole: (f: Fruit) => `mandarins.whole.${f}`, skin: (f: Fruit) => `mandarins.skin.${f}`, wedge: (f: Fruit) => `mandarins.wedge.${f}`,
  seg: (f: Fruit) => `mandarins.seg.${f}`, spiral: (f: Fruit) => `mandarins.spiral.${f}`, bit: (f: Fruit) => `mandarins.bit.${f}`,
  pith: (i: number) => `mandarins.pith${i % 3}`, card: (p: string) => `mandarins.card.${p}`,
  catBody: 'mandarins.cat.body', catHead: (s: 'open' | 'shut' | 'sneeze') => `mandarins.cat.${s}`,
};

// ───────────────────────── plate patterns ─────────────────────────
export interface Slot { x: number; y: number; rot: number }
export type Pattern = 'star' | 'snowflake' | 'flower' | 'sun' | 'heart' | 'tree' | 'butterfly';
/** Rounded end outward (rot = a + 90°) or pointed tip outward (`tip`). Plate centre = 0,0; usable radius ≈ 190. */
const polar = (r: number, deg: number, tip = false): Slot => {
  const a = (deg * Math.PI) / 180;
  return { x: Math.cos(a) * r, y: Math.sin(a) * r, rot: a + (tip ? -Math.PI / 2 : Math.PI / 2) };
};
const ring = (n: number, r: number, off: number, tip = false): Slot[] => Array.from({ length: n }, (_, i) => polar(r, off + (i * 360) / n, tip));
const at = (x: number, y: number, deg: number): Slot => ({ x, y, rot: (deg * Math.PI) / 180 });
const both = (x: number, y: number, deg: number): Slot[] => [at(-x, y, -deg), at(x, y, deg)];

export const PATTERNS: { id: Pattern; unlock: number; slots: Slot[] }[] = [
  { id: 'star', unlock: 0, slots: [...ring(5, 128, -90, true), ...ring(5, 58, -54)] },
  { id: 'snowflake', unlock: 0, slots: [...ring(6, 143, -90), ...ring(6, 58, -90, true)] },
  { id: 'flower', unlock: 0, slots: [...ring(8, 128, -90), ...ring(4, 48, -45)] },
  { id: 'sun', unlock: 0, slots: [...ring(9, 142, -90, true), ...ring(3, 40, -90)] },
  { id: 'heart', unlock: 1, slots: [at(0, -58, 0), ...both(52, -112, 20), ...both(122, -92, 58), ...both(138, -18, 100), ...both(92, 56, 128), at(0, 118, 180)] },
  { id: 'tree', unlock: 2, slots: [at(0, -145, 180), ...both(36, -66, 158), ...both(74, 14, 150), at(0, 14, 180), ...both(104, 92, 146), ...both(36, 94, 170)] },
  { id: 'butterfly', unlock: 3, slots: [at(0, -48, 0), at(0, 54, 180), ...both(66, -62, 48), ...both(124, -96, 58), ...both(68, 34, 118), ...both(112, 84, 128)] },
];
export const patternById = (id: string) => PATTERNS.find((p) => p.id === id) ?? PATTERNS[0];

// ───────────────────────── painting ─────────────────────────
function skinDisc(c: Ctx, cx: number, cy: number, rx: number, ry: number, f: FruitDef, seed: string, stem = true): void {
  const r = rngFrom(seed), rad = Math.max(rx, ry);
  c.save();
  c.beginPath(); c.ellipse(cx, cy, rx, ry, 0, 0, TAU); c.clip();
  const g = c.createRadialGradient(cx - rx * 0.32, cy - ry * 0.38, rad * 0.06, cx, cy, rad * 1.04);
  g.addColorStop(0, css(f.hi)); g.addColorStop(0.42, css(f.skin)); g.addColorStop(0.82, css(f.skin)); g.addColorStop(1, css(f.lo));
  c.fillStyle = g; c.fillRect(cx - rx, cy - ry, rx * 2, ry * 2);
  // cool shade on the far-bottom side
  const s = c.createRadialGradient(cx - rx * 0.3, cy - ry * 0.4, rad * 0.7, cx - rx * 0.2, cy - ry * 0.25, rad * 1.42);
  s.addColorStop(0, 'rgba(110,40,70,0)'); s.addColorStop(1, 'rgba(110,40,70,0.55)');
  c.fillStyle = s; c.fillRect(cx - rx, cy - ry, rx * 2, ry * 2);
  // pores
  const n = Math.round((rx * ry) / 95);
  for (let i = 0; i < n; i++) {
    const a = r() * TAU, d = Math.sqrt(r()), x = cx + Math.cos(a) * d * rx, y = cy + Math.sin(a) * d * ry, q = (0.9 + r() * 1.2) * (rad / 130);
    ell(c, x, y, q * 1.3, q, f.lo, 0.42); ell(c, x + q * 0.4, y + q * 0.9, q, q * 0.5, f.hi, 0.5);
  }
  // specular
  c.translate(cx - rx * 0.36, cy - ry * 0.46); c.rotate(-0.55); c.scale(1, 0.5);
  const sp = c.createRadialGradient(0, 0, 0, 0, 0, rad * 0.32);
  sp.addColorStop(0, 'rgba(255,252,236,0.85)'); sp.addColorStop(1, 'rgba(255,252,236,0)');
  c.fillStyle = sp; c.beginPath(); c.arc(0, 0, rad * 0.32, 0, TAU); c.fill();
  c.restore();
  if (stem) {
    const k = rad / 130;
    for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; line(c, [cx + Math.cos(a) * 9 * k, cy + Math.sin(a) * 9 * k, cx + Math.cos(a) * 22 * k, cy + Math.sin(a) * 22 * k], f.lo, 2.4 * k, 0.4); }
    for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + 0.3; ell(c, cx + Math.cos(a) * 8 * k, cy + Math.sin(a) * 8 * k, 7 * k, 4 * k, 0x4f7a35, 1, a); }
    circ(c, cx, cy, 5.5 * k, 0x8a7a3a); circ(c, cx - 1.5 * k, cy - 1.5 * k, 2.4 * k, 0xc9bb74);
  }
}

function veins(c: Ctx, x0: number, y0: number, w: number, h: number, seed: string, f: FruitDef, n: number): void {
  const r = rngFrom(seed);
  for (let i = 0; i < n; i++) {
    const x = x0 + r() * w, y = y0 + r() * h, l = 5 + r() * 11;
    c.save(); c.translate(x, y); c.rotate((x - x0 - w / 2) / w * 0.7);
    ell(c, 0, 0, 1.6 + r() * 1.6, l * 0.6, r() > 0.45 ? f.fleshHi : f.fleshLo, 0.35);
    c.restore();
  }
}

/** Teardrop segment (rounded end up, tip down) centred on 0,0 — about 76×124. */
function segPath(c: Ctx): void {
  c.beginPath(); c.moveTo(0, 60);
  c.bezierCurveTo(-25, 44, -36, 6, -30, -22); c.bezierCurveTo(-26, -45, -13, -58, 0, -58);
  c.bezierCurveTo(13, -58, 26, -45, 30, -22); c.bezierCurveTo(36, 6, 25, 44, 0, 60); c.closePath();
}
function paintSeg(c: Ctx, id: Fruit): void {
  const f = FRUITS[id];
  c.save(); c.shadowColor = 'rgba(60,20,50,0.4)'; c.shadowBlur = 6; c.shadowOffsetY = 4; segPath(c); c.fillStyle = css(f.fleshLo); c.fill(); c.restore();
  c.save(); segPath(c); c.clip();
  const g = c.createLinearGradient(-30, -50, 30, 40);
  g.addColorStop(0, css(f.fleshHi)); g.addColorStop(0.35, css(f.flesh)); g.addColorStop(1, css(f.fleshLo));
  c.fillStyle = g; c.fillRect(-42, -66, 84, 132);
  veins(c, -30, -48, 60, 90, id + 'seg', f, 34);
  glowSpot(c, -8, -16, 40, f.fleshHi, 0.3);
  ell(c, -14, -30, 5, 15, 0xffffff, 0.6, 0.3); ell(c, -19, -6, 2.6, 7, 0xffffff, 0.4, 0.1);
  c.restore();
  segPath(c); c.strokeStyle = 'rgba(255,244,218,0.7)'; c.lineWidth = 2.6; c.stroke();
}

/** Peel ribbon along a polyline: skin with a cream edge, pores and a highlight. */
function ribbon(c: Ctx, pts: { x: number; y: number }[], w: number, f: FruitDef, cap: CanvasLineCap = 'round'): void {
  const st = (col: string, lw: number, dx = 0, dy = 0) => { c.save(); c.translate(dx, dy); c.lineCap = cap; c.lineJoin = 'round'; c.strokeStyle = col; c.lineWidth = lw; curvePath(c, pts); c.stroke(); c.restore(); };
  c.save(); c.shadowColor = 'rgba(60,20,50,0.45)'; c.shadowBlur = 8; c.shadowOffsetY = 6; st('#fff0d2', w + 6); c.restore();
  st(css(f.lo), w); st(css(f.skin), w - 5, -1, -2); st(css(f.hi, 0.55), w * 0.26, -2, -w * 0.18);
}
const spiralPts = (cx: number, cy: number, r0: number, r1: number, turns: number, n = 70) =>
  Array.from({ length: n + 1 }, (_, i) => { const t = i / n, a = t * turns * TAU - 0.6, r = r0 + (r1 - r0) * t; return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r }; });

function catHead(c: Ctx, s: 'open' | 'shut' | 'sneeze'): void {
  const o = 0x8d8fa3, d = 0x5f6078, l = 0xf6efe6, ink = 0x33293a;
  for (const m of [-1, 1]) {
    poly(c, [75 + m * 50, 60, 75 + m * 44, 8, 75 + m * 10, 38], o); poly(c, [75 + m * 42, 48, 75 + m * 40, 20, 75 + m * 19, 38], 0xf0a8a8);
  }
  ell(c, 75, 74, 56, 46, o);
  line(c, [75, 32, 75, 50], d, 7); line(c, [58, 35, 61, 50], d, 6); line(c, [92, 35, 89, 50], d, 6);
  line(c, [22, 74, 38, 77], d, 5); line(c, [128, 74, 112, 77], d, 5);
  ell(c, 62, 92, 19, 14, l); ell(c, 88, 92, 19, 14, l);
  for (const x of [50, 100]) {
    if (s === 'open') { ell(c, x, 70, 11, 12, 0xd9e27a); ell(c, x, 71, 5.5, 10, ink); circ(c, x - 3, 66, 3, 0xffffff); }
    else if (s === 'shut') { c.strokeStyle = css(ink); c.lineWidth = 4; c.lineCap = 'round'; c.beginPath(); c.arc(x, 66, 9, 0.3, Math.PI - 0.3); c.stroke(); }
    else { const m = x < 75 ? 1 : -1; line(c, [x - m * 9, 62, x + m * 7, 70, x - m * 9, 78], ink, 4.5); }
  }
  poly(c, [68, 80, 82, 80, 75, 88], 0xe57f8c);
  if (s === 'sneeze') { ell(c, 75, 102, 13, 11, 0x7a2c40); ell(c, 75, 107, 8, 5, 0xf08a96); }
  else { c.strokeStyle = css(ink); c.lineWidth = 3; c.beginPath(); c.arc(68, 90, 7, 0, Math.PI); c.stroke(); c.beginPath(); c.arc(82, 90, 7, 0, Math.PI); c.stroke(); }
  for (const m of [-1, 1]) for (let i = 0; i < 3; i++) line(c, [75 + m * 30, 90 + i * 5, 75 + m * 68, 82 + i * 11], 0xffffff, 2, 0.8);
}

const shade = (c: Ctx, w: number, h: number) => paintMasked(c, w, h, 'multiply', (g) => {
  const q = g.createLinearGradient(0, 0, w * 0.4, h); q.addColorStop(0, 'rgb(255,246,230)'); q.addColorStop(0.5, '#fff'); q.addColorStop(1, 'rgb(196,180,208)');
  g.fillStyle = q; g.fillRect(0, 0, w, h);
});

/** Whole fruits for the bag, the answers and the taste game. */
export function bakeWhole(scene: Phaser.Scene, id: Fruit): void {
  const f = FRUITS[id];
  canvasTex(scene, key.whole(id), 170, 170, (c) => {
    ell(c, 88, 146, 58, 13, 0x40203a, 0.3);
    if (id === 'lemon') {
      c.save(); c.translate(85, 85); c.rotate(-0.35); c.translate(-85, -85);
      ell(c, 16, 87, 13, 11, f.skin); ell(c, 154, 85, 12, 10, f.lo);
      skinDisc(c, 85, 85, 68, 52, f, id, false); c.restore();
    } else skinDisc(c, 85, 82, 66, 63, f, id + 'w');
  });
}

/** Everything needed to peel / split one kind of fruit. */
export function bakeFruit(scene: Phaser.Scene, id: Fruit): void {
  const f = FRUITS[id];
  bakeWhole(scene, id);
  canvasTex(scene, key.skin(id), LIVE, LIVE, (c) => skinDisc(c, LIVE / 2, LIVE / 2, R, R, f, id));
  const ww = 2 * WR * Math.sin(Math.PI / WEDGES) + 10, wh = WR + 8;
  canvasTex(scene, key.wedge(id), ww, wh, (c) => {
    const h = Math.PI / WEDGES - 0.012;
    const path = () => {
      c.beginPath(); c.moveTo(ww / 2, wh - 3);
      c.lineTo(ww / 2 - Math.sin(h) * WR * 0.9, wh - Math.cos(h) * WR * 0.9);
      c.quadraticCurveTo(ww / 2 - Math.sin(h) * WR * 0.92, 5, ww / 2, 4);
      c.quadraticCurveTo(ww / 2 + Math.sin(h) * WR * 0.92, 5, ww / 2 + Math.sin(h) * WR * 0.9, wh - Math.cos(h) * WR * 0.9);
      c.closePath();
    };
    path(); c.save(); c.clip();
    const g = c.createRadialGradient(ww / 2, wh, 8, ww / 2, wh, WR);
    g.addColorStop(0, css(f.fleshHi)); g.addColorStop(0.3, css(f.flesh)); g.addColorStop(0.86, css(f.flesh)); g.addColorStop(1, css(f.fleshLo));
    c.fillStyle = g; c.fillRect(0, 0, ww, wh);
    veins(c, 8, 8, ww - 16, wh * 0.72, id + 'wd', f, 30);
    ell(c, ww * 0.3, wh * 0.2, 4.5, 13, 0xffffff, 0.45, 0.3);
    const r = rngFrom(id + 'p');
    for (let i = 0; i < 4; i++) { const x = 14 + r() * (ww - 28), y = 12 + r() * 40; c.strokeStyle = 'rgba(255,248,234,0.75)'; c.lineWidth = 2.4; c.lineCap = 'round'; curvePath(c, [{ x, y }, { x: x + (r() - 0.5) * 16, y: y + 15 }, { x: x + (r() - 0.5) * 20, y: y + 32 + r() * 16 }]); c.stroke(); }
    c.restore(); path(); c.strokeStyle = 'rgba(255,242,214,0.9)'; c.lineWidth = 3.4; c.lineJoin = 'round'; c.stroke();
  });
  canvasTex(scene, key.seg(id), 84, 136, (c) => { c.translate(42, 66); paintSeg(c, id); });
  canvasTex(scene, key.spiral(id), 280, 280, (c) => {
    const pts = spiralPts(140, 138, 10, 112, 2.7);
    ribbon(c, pts, 30, f);
    const r = rngFrom(id + 's');
    for (let i = 0; i < 150; i++) { const p = pts[Math.floor(r() * pts.length)], q = 1 + r(); ell(c, p.x + (r() - 0.5) * 20, p.y + (r() - 0.5) * 20, q * 1.2, q, f.lo, 0.4); }
  });
  canvasTex(scene, key.bit(id), 130, 90, (c) => ribbon(c, [{ x: 20, y: 62 }, { x: 44, y: 34 }, { x: 80, y: 28 }, { x: 110, y: 50 }], 28, f));
}

export function bakeShared(scene: Phaser.Scene, H: number): void {
  canvasTex(scene, key.live, LIVE, LIVE, () => {});
  for (let i = 0; i < 3; i++) canvasTex(scene, key.pith(i), 70, 80, (c) => {
    const r = rngFrom('pith' + i), p = Array.from({ length: 5 }, (_, k) => ({ x: 35 + (r() - 0.5) * 38, y: 12 + k * 14 }));
    const draw = (col: string, w: number, dy: number) => {
      c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.save(); c.translate(0, dy); curvePath(c, p); c.stroke();
      for (const k of [1, 3]) { c.beginPath(); c.moveTo(p[k].x, p[k].y); c.quadraticCurveTo(p[k].x + (k === 1 ? 14 : -14), p[k].y + 2, p[k].x + (k === 1 ? 20 : -20), p[k].y + 13); c.stroke(); }
      c.restore();
    };
    draw('rgba(120,60,40,0.4)', 7, 2.5); draw('#fffaf0', 5.5, 0); draw('#ffffff', 2, -1);
  });
  canvasTex(scene, key.dish, 480, 480, (c) => {
    const cx = 240, cy = 236;
    c.save(); c.shadowColor = 'rgba(50,20,50,0.5)'; c.shadowBlur = 14; c.shadowOffsetY = 9; circ(c, cx, cy, 222, 0xe8e6ee); c.restore();
    const g = c.createRadialGradient(cx - 70, cy - 90, 20, cx, cy, 226);
    g.addColorStop(0, '#fffefa'); g.addColorStop(0.75, '#f6f3f0'); g.addColorStop(1, '#d3d2e4');
    c.fillStyle = g; c.beginPath(); c.arc(cx, cy, 222, 0, TAU); c.fill();
    const ringAt = (r: number, w: number, col: number, a = 1) => { c.strokeStyle = css(col, a); c.lineWidth = w; c.beginPath(); c.arc(cx, cy, r, 0, TAU); c.stroke(); };
    ringAt(218, 5, 0x2f5fa8); ringAt(193, 2.5, 0x2f5fa8, 0.8); ringAt(190, 6, 0xb9b8d2, 0.45);
    for (let i = 0; i < 24; i++) { // gzhel leaves + berries on the rim
      const a = (i / 24) * TAU, x = cx + Math.cos(a) * 205, y = cy + Math.sin(a) * 205;
      if (i % 3 === 0) { circ(c, x, y, 6.5, 0x2f5fa8); circ(c, x - 1.6, y - 1.8, 2.2, 0xcfe0ff); }
      else { ell(c, x, y, 10, 4.4, 0x2f5fa8, 0.9, a + Math.PI / 2 + (i % 3 === 1 ? 0.5 : -0.5)); ell(c, x, y, 7, 1.5, 0x9cbcec, 0.8, a + Math.PI / 2 + (i % 3 === 1 ? 0.5 : -0.5)); }
    }
    c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = 8; c.lineCap = 'round'; c.beginPath(); c.arc(cx, cy, 170, 3.5, 4.3); c.stroke();
    paintMasked(c, 480, 480, 'source-over', (m) => brushNoise(m, { x: 0, y: 0, w: 480, h: 480 }, 0.04, { color: 0x3a3060, density: 1.4 }));
  });
  canvasTex(scene, key.berries, 90, 84, (c) => {
    for (const [x, y] of [[32, 34], [58, 32], [45, 54]]) { ell(c, x + 2, y + 5, 17, 15, 0x40203a, 0.3); circ(c, x, y, 16, 0xa81f35); circ(c, x - 3, y - 3, 12, 0xd8434e); circ(c, x - 6, y - 7, 4, 0xffd0cc); }
    ell(c, 24, 58, 16, 7, 0x3f8055, 1, -0.6); ell(c, 68, 56, 16, 7, 0x2f6b4f, 1, 0.6);
  });
  canvasTex(scene, key.catBody, 170, 190, (c) => {
    const o = 0x8d8fa3, d = 0x5f6078, l = 0xf6efe6;
    ell(c, 84, 176, 66, 10, 0x40203a, 0.35);
    c.strokeStyle = css(o); c.lineWidth = 20; c.lineCap = 'round'; c.beginPath(); c.moveTo(126, 164); c.bezierCurveTo(168, 160, 164, 112, 148, 96); c.stroke();
    line(c, [150, 104, 147, 95], d, 18);
    ell(c, 84, 118, 52, 60, o); ell(c, 78, 128, 28, 42, l);
    for (const y of [92, 114, 136]) line(c, [134, y, 116, y + 5], d, 7);
    ell(c, 62, 170, 19, 11, l); ell(c, 100, 170, 19, 11, l);
    shade(c, 170, 190);
  });
  for (const s of ['open', 'shut', 'sneeze'] as const) canvasTex(scene, key.catHead(s), 150, 128, (c) => { catHead(c, s); shade(c, 150, 128); });
  canvasTex(scene, key.scarf, 720, 190, (c) => {
    // knitted blindfold: wavy band with stitch rows, two cream stripes and a knot on the right
    const top = (x: number) => 26 + Math.sin(x / 130) * 9, bot = (x: number) => 150 + Math.sin(x / 110 + 1) * 10;
    c.save(); c.shadowColor = 'rgba(10,8,30,0.7)'; c.shadowBlur = 16; c.shadowOffsetY = 10;
    c.beginPath(); c.moveTo(0, top(0)); for (let x = 0; x <= 720; x += 20) c.lineTo(x, top(x)); for (let x = 720; x >= 0; x -= 20) c.lineTo(x, bot(x)); c.closePath();
    c.fillStyle = css(0xb8303f); c.fill(); c.restore(); c.save(); c.clip();
    for (let row = 0; row < 11; row++) for (let i = 0; i < 48; i++) {
      const x = i * 15.4, y = top(x) + 6 + row * 11.8, cream = row === 2 || row === 8;
      const col = cream ? 0xfff1da : (i + row) % 2 ? 0xd8434e : 0xc53a48;
      ell(c, x + 3.6, y, 3.7, 7, col, 1, -0.5); ell(c, x + 10.6, y, 3.7, 7, col, 1, 0.5);
    }
    const g = c.createLinearGradient(0, 20, 0, 160); g.addColorStop(0, 'rgba(255,230,190,0.25)'); g.addColorStop(0.45, 'rgba(40,10,50,0)'); g.addColorStop(1, 'rgba(40,10,50,0.55)');
    c.fillStyle = g; c.fillRect(0, 0, 720, 190); c.restore();
  });
  // soft night behind the blindfold
  canvasTex(scene, 'mandarins.dark', 180, Math.ceil(H / 4), (c) => {
    const h = Math.ceil(H / 4), g = c.createRadialGradient(90, h * 0.42, 10, 90, h * 0.42, h * 0.62);
    g.addColorStop(0, 'rgba(66,40,86,0.93)'); g.addColorStop(1, 'rgba(18,16,42,0.97)'); c.fillStyle = g; c.fillRect(0, 0, 180, h);
  });
}

/** Pattern card: cream paper with the pattern drawn from the real segment art. `id` 'free' = a playful scatter with a "?"-less swirl. */
export function bakeCard(scene: Phaser.Scene, id: Pattern | 'free', fruits: Fruit[]): void {
  canvasTex(scene, key.card(id), 160, 176, (c) => {
    c.save(); c.shadowColor = 'rgba(50,20,50,0.5)'; c.shadowBlur = 8; c.shadowOffsetY = 5; rr(c, 6, 4, 148, 162, 18, 0xfff6e2); c.restore();
    c.strokeStyle = css(0xd8434e, 0.7); c.lineWidth = 3; c.beginPath(); c.roundRect(13, 11, 134, 148, 13); c.stroke();
    const slots: Slot[] = id === 'free' ? Array.from({ length: 9 }, (_, i) => { const a = i * 0.95, r = 26 + i * 16; return { x: Math.cos(a) * r, y: Math.sin(a) * r, rot: a + Math.PI }; }) : patternById(id).slots;
    slots.forEach((s, i) => {
      const src = scene.textures.get(key.seg(fruits[i % fruits.length])).getSourceImage() as HTMLCanvasElement;
      c.save(); c.translate(80 + s.x * 0.31, 85 + s.y * 0.31); c.rotate(s.rot); c.scale(0.26, 0.26); c.drawImage(src, -42, -66); c.restore();
    });
  });
}
