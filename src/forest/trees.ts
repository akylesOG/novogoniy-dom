import { blob, canvas, clamp, lerp, masked, mix, noise1, rgba, rng, snowLoad, taper, type Ctx, type Rng } from './paint';
import type { ForestPalette } from './palette';

export type Species = 'spruce' | 'pine' | 'birch' | 'dead';
export interface TreeOpts {
  /** height in px (default 900) */
  h?: number; seed?: number;
  /** 0..1 how much snow lies on it (default 0.85) */
  snow?: number;
  /** half-width / height for spruces (default from seed, ≈ 0.2) */
  spread?: number;
}
/** A painted tree. (cx, base) = the foot of the trunk inside the canvas. Lit from the RIGHT; mirror it for the other side. */
export interface TreeStamp { img: HTMLCanvasElement; cx: number; base: number; h: number; species: Species }

export function paintTree(species: Species, P: ForestPalette, o: TreeOpts = {}): TreeStamp {
  const h = o.h ?? 900, seed = o.seed ?? 1, snow = o.snow ?? 0.85;
  const W = Math.round(h * (species === 'spruce' ? 0.62 : species === 'dead' ? 0.95 : species === 'pine' ? 0.95 : 0.74)), pad = Math.round(h * (species === 'birch' ? 0.1 : 0.03));
  const [img, c] = canvas(W, h + pad * 2), cx = W / 2, base = h + pad;
  const r = rng(seed * 7919 + species.length * 31);
  c.lineCap = 'round'; c.lineJoin = 'round';
  if (species === 'spruce') spruce(c, r, P, cx, base, h, snow, o.spread ?? 0.17 + r() * 0.06);
  else if (species === 'pine') pine(c, r, P, cx, base, h, snow, seed);
  else if (species === 'birch') birch(c, r, P, cx, base, h, snow);
  else dead(c, r, P, cx, base, h, snow);
  return { img, cx, base, h, species };
}

// ───────────────────────────── spruce ─────────────────────────────
function spruce(c: Ctx, r: Rng, P: ForestPalette, cx: number, base: number, h: number, snow: number, spread: number): void {
  const top = base - h, u = h / 900, R0 = h * spread;
  const lean = (r() - 0.5) * h * 0.02;
  const X = (y: number) => cx + lean * Math.pow(clamp((base - y) / h), 2);
  c.fillStyle = rgba(P.bark); taper(c, [cx, base, cx + lean * 0.3, base - h * 0.5, cx + lean, top], h * 0.032, 1);
  // dark heart so gaps never show the sky
  c.fillStyle = rgba(P.dark);
  const heart: [number, number][] = [];
  for (let i = 0; i <= 14; i++) heart.push([Math.pow(i / 14, 0.85) * R0 * 0.62 * (0.8 + r() * 0.35), top + h * (0.05 + 0.85 * i / 14)]);
  c.beginPath(); c.moveTo(X(top), top + h * 0.02);
  heart.forEach(([w, y]) => c.lineTo(X(y) + w, y));
  heart.reverse().forEach(([w, y]) => c.lineTo(X(y) - w, y)); c.fill();

  const rows = 17 + Math.floor(r() * 4), bald = r() * 0.05;
  for (let i = rows; i >= 0; i--) {
    const t = i / rows, y = top + h * (0.035 + t * (0.86 - bald));
    const R = R0 * (0.06 + 0.94 * Math.pow(t, 0.82)) * (0.86 + r() * 0.24);
    const th = (8 + 30 * Math.pow(t, 0.7)) * u;
    const n = Math.max(3, Math.round(3 + t * 6));
    const bs = Array.from({ length: n }, (_, k) => { const a = ((k + 0.15 + r() * 0.7) / n) * Math.PI; return { c: Math.cos(a), s: Math.sin(a) }; }).sort((a, b) => a.s - b.s);
    for (const b of bs) {
      if (r() < 0.05) continue;
      const len = R * (0.82 + r() * 0.32), sag = R * (0.3 + 0.16 * t) * (0.8 + r() * 0.5);
      const y0 = y + (r() - 0.5) * th * 0.8;
      bough(c, r, P, X(y0), y0, X(y0) + b.c * len, y0 + sag * (0.75 + b.s * 0.45), th * (0.85 + b.s * 0.3), snow, b.c, t);
    }
  }
  // leader
  c.strokeStyle = rgba(P.needle); c.lineWidth = 3 * u; c.beginPath(); c.moveTo(X(top), top + h * 0.06); c.lineTo(X(top), top + 2); c.stroke();
  c.fillStyle = rgba(P.snow); blob(c, X(top) + u, top + 7 * u, 3.4 * u, 6 * u);
  volume(c, P, h, 0.62);
}

export function bough(c: Ctx, r: Rng, P: ForestPalette, x0: number, y0: number, x1: number, y1: number, th: number, snow: number, side: number, t: number): void {
  const mx = lerp(x0, x1, 0.55), my = lerp(y0, y1, 0.42) - th * 0.35, lift = Math.abs(side) * th * 0.45;
  const at = (k: number): [number, number] => {
    const a = (1 - k) * (1 - k), b = 2 * k * (1 - k), d = k * k;
    return [a * x0 + b * mx + d * x1, a * y0 + b * my + d * y1 - lift * Math.pow(k, 6)];
  };
  const len = Math.hypot(x1 - x0, y1 - y0), n = Math.max(7, Math.round(len / (th * 0.17)));
  const dir = Math.sign(side) || 1;
  // hanging needles, dark first then a few catching light
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < n; i++) {
      if (pass && r() > 0.42) continue;
      const k = 0.12 + 0.9 * (i / n), [x, y] = at(Math.min(1, k)), l = th * (0.75 + r() * 0.95) * (1.05 - k * 0.45);
      const a = Math.PI / 2 - dir * Math.abs(side) * (0.25 + 0.75 * k) - (r() - 0.5) * 0.7;
      c.strokeStyle = rgba(pass ? mix(P.needle, P.needleLit, clamp(r() * 0.7 + side * 0.35)) : mix(P.dark, P.needle, r() * 0.8));
      c.lineWidth = Math.max(1, th * (pass ? 0.06 : 0.11));
      c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + Math.cos(a) * l * 0.5, y + Math.sin(a) * l * 0.35, x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke();
    }
  }
  if (snow <= 0) return;
  // snow in one or two heavy pads with needles peeking between
  const pads = len > th * 3.2 && r() < 0.6 ? [[0.14, 0.5], [0.6, 1]] : [[0.16 + r() * 0.12, 1]];
  for (const [a, b] of pads) {
    if (r() > snow - 0.02) continue;
    const m = Math.max(3, Math.round((len * (b - a)) / (th * 0.3))), pts: [number, number][] = [];
    for (let i = 0; i < m; i++) { const p = at(lerp(a, b, i / (m - 1))); pts.push([p[0], p[1] - th * 0.12]); }
    const fat = (0.42 + snow * 0.42) * (0.75 + r() * 0.4) * (1 - 0.25 * (1 - Math.abs(side)));
    snowLoad(c, r, P, pts, (k) => th * fat * (0.5 + 0.75 * Math.sin(Math.PI * clamp(k * 0.8 + 0.2))), 1, clamp(0.4 - side * 0.5 - (1 - t) * 0.12 + (r() - 0.5) * 0.25));
  }
}

/** Whole-tree modelling: the side away from the light and the lower skirt sink into cold shade. */
function volume(c: Ctx, P: ForestPalette, h: number, k: number): void {
  const w = c.canvas.width, H = c.canvas.height;
  masked(c, 0, 0, w, H, (t) => {
    t.globalCompositeOperation = 'multiply';
    const g = t.createLinearGradient(w * 0.16, H * 0.6, w * 0.72, H * 0.42), m = mix(P.snowShade, 0xffffff, 0.12);
    g.addColorStop(0, rgba(m, k)); g.addColorStop(0.55, rgba(m, k * 0.45)); g.addColorStop(1, rgba(m, 0));
    t.fillStyle = g; t.fillRect(0, 0, w, H);
    const q = t.createLinearGradient(0, H - h * 0.55, 0, H);
    q.addColorStop(0, rgba(m, 0)); q.addColorStop(1, rgba(m, k * 0.8)); t.fillStyle = q; t.fillRect(0, 0, w, H);
  });
}

// ───────────────────────────── bark & pine ─────────────────────────────
/** Trunk with bark strokes and wind-blown snow stuck to the lit side. `w(k)`: width at k (0 = foot, 1 = top). */
export function trunk(c: Ctx, r: Rng, P: ForestPalette, line: (k: number) => [number, number], w: (k: number) => number, col: (k: number) => number, snow: number, detail = 1): void {
  const n = 28;
  for (let i = 0; i < n; i++) {
    const [xa, ya] = line(i / n), [xb, yb] = line((i + 1) / n), wa = w(i / n), wb = w((i + 1) / n), k = (i + 0.5) / n, base = col(k);
    const g = c.createLinearGradient(xa - wa / 2, 0, xa + wa / 2, 0);
    g.addColorStop(0, rgba(mix(base, P.dark, 0.75))); g.addColorStop(0.55, rgba(mix(base, P.dark, 0.3))); g.addColorStop(0.86, rgba(base)); g.addColorStop(1, rgba(mix(base, P.snowLit, 0.32)));
    c.fillStyle = g; c.beginPath(); c.moveTo(xa - wa / 2, ya + 1); c.lineTo(xb - wb / 2, yb - 1); c.lineTo(xb + wb / 2, yb - 1); c.lineTo(xa + wa / 2, ya + 1); c.fill();
  }
  const m = Math.round(150 * detail);
  for (let i = 0; i < m; i++) {
    const k = r(), [x, y] = line(k), wd = w(k), u = r() - 0.5, l = wd * (0.2 + r() * 0.6);
    c.strokeStyle = rgba(r() < 0.55 ? P.dark : mix(col(k), P.snowLit, 0.25 + r() * 0.2), 0.22 + r() * 0.3); c.lineWidth = Math.max(0.8, wd * (0.03 + r() * 0.05));
    c.beginPath(); c.moveTo(x + u * wd * 0.9, y); c.quadraticCurveTo(x + u * wd * 0.9 + (r() - 0.5) * wd * 0.12, y - l * 0.5, x + u * wd * 0.88, y - l); c.stroke();
  }
  if (snow > 0) {
    for (let i = 0; i < 60 * detail; i++) {
      const k = Math.pow(r(), 1.5), [x, y] = line(k), wd = w(k);
      c.fillStyle = rgba(mix(P.snow, P.snowLit, r()), 0.85); blob(c, x + wd * (0.34 + r() * 0.16), y, wd * (0.03 + r() * 0.07), wd * (0.08 + r() * 0.22));
    }
  }
}

function pine(c: Ctx, r: Rng, P: ForestPalette, cx: number, base: number, h: number, snow: number, seed: number): void {
  const nz = noise1(seed + 40), bend = (r() - 0.5) * h * 0.07, u = h / 900;
  const line = (k: number): [number, number] => [cx + bend * k * k + nz(k * 3.2) * h * 0.008, base - k * h * 0.93];
  const crown = 0.56 + r() * 0.08;
  const limbs: { x: number; y: number; r: number; z: number }[] = [];
  const count = 9 + Math.floor(r() * 3);
  for (let i = 0; i < count; i++) {
    const k = lerp(crown, 0.98, i / (count - 1)), [x, y] = line(k), s = (i % 2 ? 1 : -1) * (r() < 0.85 ? 1 : -1);
    const reach = h * lerp(0.2, 0.05, Math.pow(i / count, 1.3)) * (0.65 + r() * 0.5);
    limbs.push({ x: x + s * reach, y: y - reach * (0.1 + r() * 0.3), r: h * lerp(0.095, 0.06, i / count) * (0.85 + r() * 0.35), z: i });
    c.fillStyle = rgba(mix(P.pineBark, P.dark, 0.45));
    taper(c, [x, y + h * 0.02, x + s * reach * 0.5, y - reach * 0.02, x + s * reach, y - reach * 0.2], h * 0.012, h * 0.004);
  }
  // dead snags under the crown
  for (let i = 0; i < 4; i++) {
    const [x, y] = line(0.28 + r() * 0.26), s = r() < 0.5 ? -1 : 1, l = h * (0.03 + r() * 0.05);
    c.fillStyle = rgba(P.bark); taper(c, [x, y, x + s * l, y - l * 0.1, x + s * l * 1.4, y + l * 0.15], h * 0.007, 1);
    snowLoad(c, r, P, [[x + s * l * 0.4, y - 4 * u], [x + s * l * 0.8, y - 5 * u], [x + s * l * 1.1, y - 3 * u]], () => 8 * u, 1, 0.2);
  }
  trunk(c, r, P, line, (k) => h * lerp(0.042, 0.012, k), (k) => mix(P.bark, P.pineBark, clamp((k - 0.16) * 2.3)), snow);
  limbs.push({ x: line(1)[0], y: line(1)[1], r: h * 0.062, z: 99 });
  for (const l of limbs) tuft(c, r, P, l.x, l.y, l.r, snow, cx);
  volume(c, P, h, 0.4);
}

/** A cloud of pine needles with a snow cushion on top. */
function tuft(c: Ctx, r: Rng, P: ForestPalette, x: number, y: number, R: number, snow: number, cx: number): void {
  const parts = 5 + Math.floor(r() * 3), side = clamp((x - cx) / (R * 2.4), -1, 1);
  const ps = Array.from({ length: parts }, (_, i) => ({ x: x + (i / (parts - 1) - 0.5) * R * 2.1, y: y + Math.pow(i / (parts - 1) - 0.5, 2) * R * 1.3 + (r() - 0.5) * R * 0.35, r: R * (0.42 + r() * 0.26) }));
  for (const p of ps) {
    c.fillStyle = rgba(P.dark); blob(c, p.x, p.y + p.r * 0.1, p.r * 0.8, p.r * 0.45);
    for (let i = 0; i < 44; i++) {
      const a = r() * Math.PI * 2, d = p.r * Math.sqrt(r()) * 0.8, bx = p.x + Math.cos(a) * d, by = p.y + Math.sin(a) * d * 0.55, l = p.r * (0.28 + r() * 0.28), q = a * 0.6 - 0.6 + (r() - 0.5);
      c.strokeStyle = rgba(mix(P.dark, r() < 0.35 ? P.needleLit : P.needle, r())); c.lineWidth = Math.max(0.9, R * 0.03);
      c.beginPath(); c.moveTo(bx, by); c.lineTo(bx + Math.cos(q) * l, by + Math.sin(q) * l * 0.8); c.stroke();
    }
    if (snow > 0) {
      const pts: [number, number][] = [];
      for (let i = 0; i < 6; i++) { const k = i / 5 - 0.5; pts.push([p.x + k * p.r * 1.45, p.y - p.r * 0.34 + k * k * p.r * 0.9]); }
      snowLoad(c, r, P, pts, (k) => p.r * 0.5 * snow * (0.6 + 0.6 * Math.sin(Math.PI * k)), 1, clamp(0.3 - side * 0.35));
    }
  }
}

// ───────────────────────────── birch ─────────────────────────────
function birch(c: Ctx, r: Rng, P: ForestPalette, cx: number, base: number, h: number, snow: number): void {
  const bend = (r() - 0.5) * h * 0.1, s0 = r() * 9, u = h / 900;
  const line = (k: number): [number, number] => [cx + bend * k * k + Math.sin(k * 5 + s0) * h * 0.008, base - k * h * 0.86];
  const tips: [number, number, number][] = [];
  const twig = (x: number, y: number, a: number, len: number, w: number, d: number): void => {
    const pts = [x, y]; let px = x, py = y, q = a;
    for (let i = 0; i < 5; i++) {
      q += (r() - 0.5) * 0.28 + (d < 2 ? Math.cos(q) * 0.13 : 0); // thin ends droop
      px += Math.cos(q) * len / 5; py += Math.sin(q) * len / 5; pts.push(px, py);
      if (d < 3) tips.push([px, py, d]);
      if (d > 0 && i > 0 && r() < 0.82) twig(px, py, q + (r() < 0.5 ? -1 : 1) * (0.35 + r() * 0.45), len * (0.45 + r() * 0.22), w * 0.55, d - 1);
    }
    c.fillStyle = rgba(d > 1 ? mix(P.bark, P.birchShade, 0.3) : mix(P.bark, P.birchShade, 0.5)); taper(c, pts, Math.max(1.1, w), Math.max(0.7, w * 0.4));
  };
  const n = 11 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) {
    const k = lerp(0.36, 0.99, i / (n - 1)), [x, y] = line(k), s = i % 2 ? 1 : -1;
    twig(x, y, -Math.PI / 2 + s * lerp(0.75, 0.25, k) * (0.8 + r() * 0.5), h * lerp(0.23, 0.13, k) * (0.8 + r() * 0.4), h * 0.0085 * (1.3 - k), 2);
  }
  // hoarfrost: a lace of pale strokes hanging from every twig
  for (const [x, y, d] of tips) {
    const m = snow > 0 ? (d === 0 ? 6 : 3) : 0;
    if (m && r() < 0.5) { c.fillStyle = rgba(x > cx ? P.snow : P.snowShade, 0.1); blob(c, x, y, (12 + r() * 14) * u, (9 + r() * 10) * u); }
    for (let i = 0; i < m; i++) {
      const l = (3 + r() * 6) * u, a = Math.PI / 2 + (r() - 0.5) * 2.2;
      c.strokeStyle = rgba(mix(P.snowShade, x > cx ? P.snowLit : P.snow, r()), 0.45 + r() * 0.4); c.lineWidth = Math.max(0.8, (1 + r() * 1.2) * u);
      const X = x + (r() - 0.5) * 17 * u, Y = y + (r() - 0.4) * 17 * u; c.beginPath(); c.moveTo(X, Y); c.lineTo(X + Math.cos(a) * l, Y + Math.sin(a) * l); c.stroke();
    }
  }
  const W = (k: number) => h * lerp(0.034, 0.008, k) * (k < 0.03 ? 1.25 : 1);
  trunk(c, r, P, line, W, (k) => mix(P.birch, P.birchShade, k * 0.4), 0, 0.35);
  // black lenticels and branch scars
  for (let i = 0; i < 74; i++) {
    const k = Math.pow(r(), 1.35), [x, y] = line(k), w = W(k), big = r() < 0.2, o = (r() - 0.5) * w * 0.6;
    c.fillStyle = rgba(P.dark, 0.55 + r() * 0.4); blob(c, x + o, y, w * (big ? 0.34 : 0.1 + r() * 0.16), Math.max(0.8, w * (big ? 0.15 : 0.045)), (r() - 0.5) * 0.3);
  }
  for (let i = 0; i < 16; i++) { const k = r() * 0.09, [x, y] = line(k), w = W(k); c.fillStyle = rgba(P.dark, 0.6); blob(c, x + (r() - 0.6) * w, y, w * 0.12, w * (0.12 + r() * 0.25)); }
}

// ───────────────────────────── dead snag / gnarled tree ─────────────────────────────
function dead(c: Ctx, r: Rng, P: ForestPalette, cx: number, base: number, h: number, snow: number): void {
  gnarl(c, r, P, cx, base, -Math.PI / 2 + (r() - 0.5) * 0.12, h * 0.4, h * 0.06, 4, snow);
}

/** Recursive twisted limb with snow along its upper side (also used for the Leshy's thicket). */
export function gnarl(c: Ctx, r: Rng, P: ForestPalette, x: number, y: number, a: number, len: number, w: number, d: number, snow: number, curl = 0.42): void {
  const n = 7, pts: [number, number][] = [[x, y]]; let q = a, px = x, py = y;
  for (let i = 0; i < n; i++) { q += (r() - 0.5) * curl * 1.5; px += Math.cos(q) * len / n; py += Math.sin(q) * len / n; pts.push([px, py]); }
  if (d > 0) {
    const kids = d > 2 ? 3 : 2;
    for (let i = 0; i < kids; i++) {
      const j = Math.round(n * (i === kids - 1 ? 1 : 0.42 + r() * 0.45)), s = i % 2 ? 1 : -1;
      gnarl(c, r, P, pts[j][0], pts[j][1], q + s * (0.3 + r() * 0.65), len * (0.55 + r() * 0.2), w * 0.58, d - 1, snow, curl * 1.1);
    }
  }
  const flat = pts.flat();
  c.fillStyle = rgba(P.dark); taper(c, flat, w, w * 0.5);
  c.fillStyle = rgba(mix(P.bark, P.barkLit, 0.35)); taper(c, flat.map((v, i) => (i % 2 ? v : v + w * 0.14)), w * 0.62, w * 0.28);
  c.fillStyle = rgba(P.barkLit, 0.5); taper(c, flat.map((v, i) => (i % 2 ? v : v + w * 0.32)), w * 0.14, w * 0.07);
  if (snow > 0 && w > 2) {
    // only where the limb runs flat enough to hold it
    let run: [number, number][] = [];
    const flush = () => { if (run.length > 1) snowLoad(c, r, P, run, (k) => Math.max(4.5, w * 0.7) * snow * (0.6 + 0.5 * Math.sin(Math.PI * k)), 1, 0.12); run = []; };
    for (let i = 1; i < pts.length; i++) { const dx = Math.abs(pts[i][0] - pts[i - 1][0]), dy = Math.abs(pts[i][1] - pts[i - 1][1]); if (dx > dy * 0.75) { if (!run.length) run.push([pts[i - 1][0], pts[i - 1][1] - w * 0.38]); run.push([pts[i][0], pts[i][1] - w * 0.38]); } else flush(); }
    flush();
  }
}

// ───────────────────────────── small things ─────────────────────────────
/** Young spruce, snow-bent bush or dry grass — for the edge of a path. Returns a stamp like paintTree. */
export function paintBush(kind: 'sapling' | 'bush' | 'grass', P: ForestPalette, seed = 1, h = 130): TreeStamp {
  if (kind === 'sapling') return paintTree('spruce', P, { h: h * 1.4, seed: seed + 90, spread: 0.27, snow: 1 });
  const w = h * 2, [img, c] = canvas(w, h + 12), r = rng(seed * 51 + 5), cx = w / 2, base = h + 4;
  c.lineCap = 'round';
  if (kind === 'grass') {
    for (let i = 0; i < 26; i++) {
      const x = cx + (r() - 0.5) * w * 0.35, a = -Math.PI / 2 + (r() - 0.5) * 1.1, l = h * (0.45 + r() * 0.5), X = x + Math.cos(a) * l, Y = base + Math.sin(a) * l;
      c.strokeStyle = rgba(mix(P.bark, mix(P.pineBark, P.barkLit, 0.5), r())); c.lineWidth = 1.2 + r() * 1.6;
      c.beginPath(); c.moveTo(x, base); c.quadraticCurveTo(x, lerp(base, Y, 0.7), X, Y); c.stroke();
      if (r() < 0.6) { c.fillStyle = rgba(mix(P.snow, P.snowLit, r())); blob(c, X, Y, 3 + r() * 3, 1.2 + r() * 1.4, a); }
    }
  } else {
    for (let i = 0; i < 15; i++) gnarl(c, r, P, cx + (r() - 0.5) * w * 0.2, base, -Math.PI / 2 + (i / 14 - 0.5) * 2.1, h * (0.42 + r() * 0.22), h * 0.03, 1, 0.9, 0.2);
    for (let i = 0; i < 12; i++) { const a = -Math.PI * (0.12 + 0.76 * r()), d = h * (0.35 + r() * 0.4), x = cx + Math.cos(a) * d * 1.1, y = base + Math.sin(a) * d; snowLoad(c, r, P, [[x - h * 0.08, y + 3], [x, y], [x + h * 0.08, y + 4]], () => h * 0.13, 1, 0.15); }
  }
  return { img, cx, base, h, species: 'dead' };
}
