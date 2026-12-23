import Phaser from 'phaser';
import { blob, canvas, mix, rgba, rng, snowLoad, taper, type Ctx } from '../../forest/paint';
import type { ForestPalette } from '../../forest';

/**
 * Cut-out animals: every part is painted once with a fur brush (≈1 texture px per screen px in the close-up), then posed every
 * frame by a tiny skeleton. A pose = flat map of channels, degrees relative to rest: { head: -20, nf: 30, 'root.y': -80 }.
 * All animals face RIGHT; y = 0 is the snow. Each has a profile head and a front face (it LOOKS AT YOU).
 */
export type SpeciesId = 'hare' | 'fox' | 'squirrel' | 'elk' | 'lynx' | 'wolf' | 'badger' | 'grouse' | 'leshy';
export const SPECIES: SpeciesId[] = ['hare', 'fox', 'squirrel', 'elk', 'lynx', 'wolf', 'badger', 'grouse', 'leshy'];
export type Pose = Record<string, number>;

interface Joint {
  id: string; p?: string; x: number; y: number; z: number;
  /** rest angle, degrees */ r?: number;
  /** angle does not follow the parent (legs stay planted while the body tilts) */ abs?: boolean;
  /** only with the profile head / only with the front face */ face?: 'P' | 'F';
  /** hidden unless channel `<id>.on` > 0.5 */ opt?: boolean;
  box?: [number, number, number, number]; paint?: (c: Ctx) => void;
}
type Pt = [number, number];
type Tone = (x: number, y: number) => number;
const DEG = Math.PI / 180;

// ───────────────────────────── the fur brush ─────────────────────────────
function smoothPath(c: Ctx, pts: Pt[]): void {
  const n = pts.length, m = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], s = m(pts[n - 1], pts[0]);
  c.beginPath(); c.moveTo(s[0], s[1]);
  for (let i = 0; i < n; i++) { const e = m(pts[i], pts[(i + 1) % n]); c.quadraticCurveTo(pts[i][0], pts[i][1], e[0], e[1]); }
  c.closePath();
}
const bb = (pts: Pt[]) => { const X = pts.map((p) => p[0]), Y = pts.map((p) => p[1]); return [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)] as const; };

interface FurOpts { tone: Tone; flow?: number | ((x: number, y: number) => number); len?: number; far?: boolean; seed?: number; rim?: number; shade?: number; tuft?: number }

class Brush {
  constructor(readonly P: ForestPalette) {}
  /** a natural colour as it looks in this light */
  lit(col: number): number { const P = this.P; let m = 0; for (const q of [16, 8, 0]) m |= Math.round((((col >> q) & 255) * ((P.sprite >> q) & 255)) / 255) << q; return mix(col, m, 0.7); }
  fur(c: Ctx, pts: Pt[], o: FurOpts): void {
    const P = this.P, r = rng((o.seed ?? 1) * 97 + pts.length), [x0, y0, x1, y1] = bb(pts), h = y1 - y0 || 1, len = o.len ?? 11, sh = o.shade ?? 0.5;
    const flow = typeof o.flow === 'function' ? o.flow : () => (o.flow as number | undefined) ?? Math.PI;
    const col = (x: number, y: number, j: number) => {
      const t = (y - y0) / h; let q = this.lit(o.tone(x, y));
      q = mix(q, P.snowLit, Math.max(0, 0.2 - t * 0.5) + Math.max(0, j) * 0.16);
      q = mix(q, mix(P.snowDeep, P.dark, 0.4), Math.max(0, t - 0.35) * sh + Math.max(0, -j) * 0.22);
      return o.far ? mix(q, mix(P.snowDeep, P.dark, 0.35), 0.42) : q;
    };
    c.save(); c.lineCap = 'round';
    // broken edge first, so the body covers the roots
    const L: Pt[] = []; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], d = pts[(i + 2) % pts.length]; for (let k = 0; k < 7; k++) { const t = k / 7, u = 1 - t; L.push([u * u * (a[0] + b[0]) / 2 + 2 * u * t * b[0] + t * t * (b[0] + d[0]) / 2, u * u * (a[1] + b[1]) / 2 + 2 * u * t * b[1] + t * t * (b[1] + d[1]) / 2]); } }
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, tuft = (o.tuft ?? 1) * len;
    let area = 0; for (let i = 0; i < L.length; i++) { const a = L[i], b = L[(i + 1) % L.length]; area += a[0] * b[1] - b[0] * a[1]; } const dir = area > 0 ? 1 : -1;
    const edge = L.map((p, i) => { const q = L[(i + 1) % L.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return { x: p[0], y: p[1], nx: ((q[1] - p[1]) / l) * dir, ny: (-(q[0] - p[0]) / l) * dir }; });
    for (const e of edge) for (let k = 0; k < 2; k++) {
      const f = flow(e.x, e.y), a = Math.atan2(e.ny * 0.6 + Math.sin(f), e.nx * 0.6 + Math.cos(f)) + (r() - 0.5) * 0.7, l = tuft * (0.35 + r() * 0.65);
      const X = e.x - e.nx * 3 + (r() - 0.5) * 5, Y = e.y - e.ny * 3 + (r() - 0.5) * 5;
      c.fillStyle = rgba(col(e.x + (cx - e.x) * 0.06, e.y + (cy - e.y) * 0.06, r() - 0.5)); taper(c, [X, Y, X + Math.cos(a) * l, Y + Math.sin(a) * l], 4.5, 0.6);
    }
    smoothPath(c, pts);
    const g = c.createLinearGradient(0, y0, 0, y1); for (const t of [0, 0.35, 0.7, 1]) g.addColorStop(t, rgba(col(cx, y0 + h * t, 0))); c.fillStyle = g; c.fill();
    c.save(); smoothPath(c, pts); c.clip();
    const n = Math.min(2600, ((x1 - x0) * h) / 9);
    for (let i = 0; i < n; i++) {
      const x = x0 + r() * (x1 - x0), y = y0 + r() * h, a = flow(x, y) + (r() - 0.5) * 0.5, l = len * (0.5 + r() * 0.8), j = r() - 0.5;
      c.fillStyle = rgba(col(x, y, j * 1.5), 0.55 + r() * 0.35); taper(c, [x, y, x + Math.cos(a) * l * 0.5, y + Math.sin(a) * l * 0.5 + 0.6, x + Math.cos(a) * l, y + Math.sin(a) * l], 2.8, 0.5);
    }
    c.restore();
    // moonlight catching the top and right edge
    const rim = (o.rim ?? 1) * (o.far ? 0.35 : 1);
    if (rim > 0) for (const e of edge) {
      const k = Math.max(0, -e.ny * 0.75 + e.nx * 0.45); if (k < 0.25) continue;
      for (let q = 0; q < 2; q++) { const f = flow(e.x, e.y) + (r() - 0.5) * 0.5, l = len * (0.4 + r() * 0.5), X = e.x - e.nx * (1 + r() * 3) + (r() - 0.5) * 4, Y = e.y - e.ny * (1 + r() * 3) + (r() - 0.5) * 4; c.fillStyle = rgba(mix(P.snowLit, P.halo, 0.25), 0.62 * k * rim); taper(c, [X, Y, X + Math.cos(f) * l, Y + Math.sin(f) * l], 1.9, 0.4); }
    }
    c.restore();
  }
  eye(c: Ctx, x: number, y: number, r: number, iris: number, look = 0.2, slit = false): void {
    c.fillStyle = rgba(this.P.ink, 0.9); blob(c, x, y, r * 1.34, r * 1.2); c.fillStyle = rgba(iris); blob(c, x, y, r, r);
    c.fillStyle = rgba(mix(iris, 0xffffff, 0.45), 0.8); blob(c, x - r * 0.1, y + r * 0.42, r * 0.6, r * 0.34);
    c.fillStyle = rgba(0x0a0a14); blob(c, x + r * look, y, slit ? r * 0.34 : r * 0.62, slit ? r * 0.78 : r * 0.62); c.fillStyle = '#fff'; blob(c, x + r * 0.32, y - r * 0.38, r * 0.27, r * 0.27);
  }
  nose(c: Ctx, x: number, y: number, w: number, h: number): void { c.fillStyle = rgba(0x14121c); blob(c, x, y, w, h); c.fillStyle = rgba(this.P.snowLit, 0.75); blob(c, x - w * 0.1, y - h * 0.45, w * 0.45, h * 0.2); }
}

/** soften the top of a limb so it grows out of the body */
function melt(c: Ctx, y0: number, y1: number, half: number): void {
  c.save(); c.globalCompositeOperation = 'destination-out'; const g = c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(-half, y0 - 30, half * 2, y1 - y0 + 30); c.restore();
}
const mirror = (half: Pt[]): Pt[] => [...half, ...half.filter(([x]) => x > 0.5).reverse().map(([x, y]) => [-x, y] as Pt)];

// ───────────────────────────── species ─────────────────────────────
interface Quad {
  L: number; R: number; hip: number; up: number; lo: number; legW: number; paw: number; seed: number;
  back: Tone; leg: Tone; far?: number; neckLen: number; neckW: number; neckRot: number; neckTone: Tone;
  tail: { n: number; len: number; w: (k: number) => number; tone: (k: number) => Tone; r: number[] };
  head: (c: Ctx, B: Brush) => void; headBox: [number, number, number, number]; eyeP: [number, number, number];
  front: (c: Ctx, B: Brush) => void; frontBox: [number, number, number, number]; eyeF: [number, number, number]; lid: number;
  ear: (c: Ctx, B: Brush, far: boolean) => void; earBox: [number, number, number, number]; earAt: Pt; earR: number; earF: Pt; earFr: number;
  hump?: number; hoof?: boolean; len?: number;
}

function lidPart(B: Brush, r: number, col: number, dx = 0): Pick<Joint, 'box' | 'paint'> {
  return { box: [-r * 2 - dx, -r * 2, r * 2 + dx, r * 2], paint: (c) => { for (const q of dx ? [-dx, dx] : [0]) { c.fillStyle = rgba(B.lit(col)); blob(c, q, 0, r * 1.5, r * 1.4); c.strokeStyle = rgba(0x14121c, 0.85); c.lineWidth = Math.max(1.6, r * 0.3); c.lineCap = 'round'; c.beginPath(); c.arc(q, -r * 0.5, r * 1.15, 0.45, Math.PI - 0.45); c.stroke(); } } };
}

function quad(B: Brush, k: Quad): Joint[] {
  const { L, R } = k, J: Joint[] = [], len = k.len ?? 12, hump = k.hump ?? 0;
  J.push({ id: 'body', x: 0, y: -k.hip - k.R * 0.15, z: 20, box: [-L * 1.3, -R * 1.5 - hump, L * 1.35, R * 1.5], paint: (c) => B.fur(c, [[-L * 1.02, 0], [-L * 0.95, -R * 0.75], [-L * 0.5, -R * 0.98], [0, -R * 0.82], [L * 0.55, -R * 0.98 - hump], [L * 1.0, -R * 0.62 - hump * 0.3], [L * 1.1, R * 0.05], [L * 0.86, R * 0.86], [L * 0.35, R * 0.98], [-L * 0.3, R * 0.6], [-L * 0.72, R * 0.72], [-L * 1.0, R * 0.55]], { tone: k.back, flow: (_x, y) => Math.PI - 0.15 - (y / R) * 0.35, len, seed: k.seed }) });
  J.push({ id: 'neck', p: 'body', x: L * 0.66, y: -R * 0.28 - hump * 0.4, z: 22, r: k.neckRot, abs: true, box: [-k.neckW, -k.neckW * 1.1, k.neckLen + k.neckW, k.neckW * 1.3], paint: (c) => {
    const w = k.neckW, n = k.neckLen; B.fur(c, [[-w * 0.72, 0], [-w * 0.5, -w * 0.62], [n * 0.4, -w * 0.6], [n, -w * 0.42], [n + w * 0.3, 0], [n * 0.95, w * 0.5], [n * 0.45, w * 0.86], [-w * 0.2, w * 0.95]], { tone: k.neckTone, flow: Math.PI, len: len * 1.15, seed: k.seed + 1, rim: 0.7 });
    c.save(); c.globalCompositeOperation = 'destination-out'; const g = c.createLinearGradient(-w * 0.75, 0, w * 0.15, 0); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(-w * 1.2, -w * 1.2, w * 1.4, w * 2.6); c.restore();
  } });
  J.push({ id: 'head', p: 'neck', x: k.neckLen, y: 0, z: 30, abs: true, face: 'P', box: k.headBox, paint: (c) => k.head(c, B) });
  J.push({ id: 'lid', p: 'head', x: k.eyeP[0], y: k.eyeP[1], z: 31, face: 'P', opt: true, ...lidPart(B, k.eyeP[2], k.lid) });
  J.push({ id: 'ear2', p: 'head', x: k.earAt[0] + 9, y: k.earAt[1] - 1, z: 29, r: k.earR + 14, face: 'P', box: k.earBox, paint: (c) => k.ear(c, B, true) });
  J.push({ id: 'ear1', p: 'head', x: k.earAt[0], y: k.earAt[1], z: 32, r: k.earR, face: 'P', box: k.earBox, paint: (c) => k.ear(c, B, false) });
  J.push({ id: 'face', p: 'neck', x: k.neckLen + 6, y: -4, z: 34, abs: true, face: 'F', box: k.frontBox, paint: (c) => k.front(c, B) });
  J.push({ id: 'lidf', p: 'face', x: 0, y: k.eyeF[1], z: 35, face: 'F', opt: true, ...lidPart(B, k.eyeF[2], k.lid, k.eyeF[0]) });
  J.push({ id: 'ef1', p: 'face', x: -k.earF[0], y: k.earF[1], z: 33, r: -k.earFr, face: 'F', box: k.earBox, paint: (c) => { c.scale(-1, 1); k.ear(c, B, false); } });
  J.push({ id: 'ef2', p: 'face', x: k.earF[0], y: k.earF[1], z: 33, r: k.earFr, face: 'F', box: k.earBox, paint: (c) => k.ear(c, B, false) });
  const my = k.frontBox[3] * 0.78, mw = k.frontBox[2] * 0.2; // wide-open mouth, only with channel 'maw.on'
  J.push({ id: 'maw', p: 'face', x: 0, y: my, z: 36, face: 'F', opt: true, box: [-mw * 1.6, -mw * 1.5, mw * 1.6, mw * 1.7], paint: (c) => { c.fillStyle = rgba(0x2a0f1c); blob(c, 0, 0, mw, mw * 1.25); c.fillStyle = rgba(B.lit(0xe07a80)); blob(c, 0, mw * 0.55, mw * 0.62, mw * 0.6); c.fillStyle = '#fff8ea'; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(s * mw * 0.72, -mw * 0.95); c.lineTo(s * mw * 0.28, -mw * 1.1); c.lineTo(s * mw * 0.46, -mw * 0.35); c.fill(); } } });
  const w = k.legW;
  const fore = (far: boolean) => (c: Ctx) => { B.fur(c, [[-w * 0.75, -k.up * 0.3], [w * 0.8, -k.up * 0.3], [w * 0.8, k.up * 0.3], [w * 0.5, k.up * 1.02], [-w * 0.45, k.up * 1.02], [-w * 0.72, k.up * 0.3]], { tone: (x, y) => k.leg(x, y), flow: Math.PI / 2, len: len * 0.8, seed: k.seed + 3, far, rim: 0.5 }); if (!far) melt(c, -k.up * 0.35, k.up * 0.22, w * 1.6); };
  const foreL = (far: boolean) => (c: Ctx) => {
    const p = k.paw, l = k.lo; B.fur(c, [[-w * 0.42, -6], [w * 0.42, -6], [w * 0.36, l * 0.55], [k.hoof ? w * 0.4 : p * 0.95, l - p * 0.35], [k.hoof ? w * 0.5 : p * 1.0, l], [-p * 0.5, l], [-w * 0.42, l * 0.6]], { tone: (x, y) => k.leg(x, y + k.up), flow: Math.PI / 2, len: len * 0.55, seed: k.seed + 4, far, rim: 0.6, tuft: 0.6 });
    if (k.hoof) { c.fillStyle = rgba(mix(0x1c1a24, B.P.dark, 0.4)); c.beginPath(); c.moveTo(-w * 0.4, l - 13); c.lineTo(w * 0.45, l - 13); c.lineTo(w * 0.85, l); c.lineTo(-w * 0.5, l); c.fill(); }
    else { c.strokeStyle = rgba(B.P.ink, 0.5); c.lineWidth = 1.6; for (const q of [0.35, 0.68]) { c.beginPath(); c.moveTo(p * q, l - p * 0.42); c.lineTo(p * (q + 0.08), l - 1); c.stroke(); } }
  };
  const hind = (far: boolean) => (c: Ctx) => { B.fur(c, [[-w * 1.5, -k.up * 0.45], [w * 1.2, -k.up * 0.5], [w * 1.9, k.up * 0.2], [w * 1.0, k.up * 0.95], [-w * 0.4, k.up * 1.0], [-w * 1.35, k.up * 0.4]], { tone: (x, y) => k.leg(x, y - k.up * 0.4), flow: Math.PI / 2 + 0.3, len, seed: k.seed + 5, far, rim: 0.3 }); if (!far) melt(c, -k.up * 0.55, k.up * 0.15, w * 2.6); };
  const hindL = (far: boolean) => (c: Ctx) => {
    const p = k.paw, l = k.lo; B.fur(c, [[-w * 0.5, -8], [w * 0.55, -8], [w * 0.2, l * 0.28], [-w * 0.18, l * 0.5], [w * 0.02, l * 0.78], [k.hoof ? w * 0.4 : p * 1.05, l - p * 0.35], [k.hoof ? w * 0.4 : p * 1.05, l], [-p * 0.45, l], [-w * 0.75, l * 0.55], [-w * 0.75, l * 0.36]], { tone: (x, y) => k.leg(x, y + k.up), flow: Math.PI / 2, len: len * 0.55, seed: k.seed + 6, far, rim: 0.6, tuft: 0.6 });
    if (k.hoof) { c.fillStyle = rgba(mix(0x1c1a24, B.P.dark, 0.4)); c.beginPath(); c.moveTo(-w * 0.4, l - 13); c.lineTo(w * 0.4, l - 13); c.lineTo(w * 0.8, l); c.lineTo(-w * 0.5, l); c.fill(); }
  };
  const bx: [number, number, number, number] = [-w * 2.6, -k.up * 0.8, w * 2.8, k.up * 1.3], bl: [number, number, number, number] = [-w * 1.6 - 6, -22, Math.max(k.paw * 1.6, w * 1.4) + 6, k.lo + 12];
  const Y = k.hip - k.up - k.lo, fy = R * 0.15 + Y; // so that the feet touch y = 0
  J.push({ id: 'ff', p: 'body', x: L * 0.78, y: fy, z: 10, r: -5, abs: true, box: bx, paint: fore(true) }, { id: 'ffl', p: 'ff', x: 0, y: k.up, z: 9, box: bl, paint: foreL(true) });
  J.push({ id: 'fh', p: 'body', x: -L * 0.4, y: fy, z: 10, r: 4, abs: true, box: bx, paint: hind(true) }, { id: 'fhl', p: 'fh', x: w * 0.3, y: k.up * 0.92, z: 9, box: bl, paint: hindL(true) });
  J.push({ id: 'nf', p: 'body', x: L * 0.6, y: fy, z: 24, r: 3, abs: true, box: bx, paint: fore(false) }, { id: 'nfl', p: 'nf', x: 0, y: k.up, z: 23, box: bl, paint: foreL(false) });
  J.push({ id: 'nh', p: 'body', x: -L * 0.78, y: fy, z: 24, r: -3, abs: true, box: bx, paint: hind(false) }, { id: 'nhl', p: 'nh', x: w * 0.3, y: k.up * 0.92, z: 23, box: bl, paint: hindL(false) });
  tailParts(B, J, k.tail, -L * 0.94, -R * 0.35, len, k.seed);
  return J;
}
function tailParts(B: Brush, J: Joint[], t: Quad['tail'], x: number, y: number, len: number, seed: number, z = 15): void {
  const l = t.len / t.n;
  for (let i = 0; i < t.n; i++) {
    const w0 = t.w(i / t.n), w1 = t.w((i + 1) / t.n), last = i === t.n - 1, m = Math.max(w0, w1);
    J.push({ id: `t${i + 1}`, p: i ? `t${i}` : 'body', x: i ? l : x, y: i ? 0 : y, z: z - i * 0.1, r: t.r[i], abs: i === 0, box: [-w0 - 6, -m - 10, l + w1 + 16, m + 10], paint: (c) => B.fur(c, [[-w0 * 0.55, 0], [-w0 * 0.3, -w0 * 0.52], [l * 0.5, -(w0 + w1) * 0.29], [l, -w1 * 0.52], [l + w1 * (last ? 0.95 : 0.5), 0], [l, w1 * 0.52], [l * 0.5, (w0 + w1) * 0.29], [-w0 * 0.3, w0 * 0.52]], { tone: t.tone(i), flow: 0, len: len * 1.3, seed: seed + 20 + i, tuft: 1.1, rim: 0.2 }) });
  }
}

const near = (x: number, y: number, a: number, b: number, rx: number, ry: number) => ((x - a) / rx) ** 2 + ((y - b) / ry) ** 2 < 1;
const pointyEar = (col: number, tip: number, inner: number, h: number, w: number, tuft = 0): Quad['ear'] => (c, B, far) => {
  B.fur(c, [[-w, 4], [-w * 0.72, -h * 0.5], [0, -h], [w * 0.8, -h * 0.45], [w, 4], [0, 9]], { tone: (_x, y) => (y < -h * 0.55 ? tip : col), flow: -Math.PI / 2, len: 7, far, seed: 41, tuft: 0.7 });
  if (!far) B.fur(c, [[-w * 0.35, 0], [-w * 0.2, -h * 0.45], [w * 0.12, -h * 0.72], [w * 0.55, -h * 0.35], [w * 0.62, 0]], { tone: () => inner, flow: -Math.PI / 2, len: 7, seed: 42, rim: 0, tuft: 0.3 });
  if (tuft) { c.fillStyle = rgba(B.lit(tip)); for (const q of [-2, 0, 2]) taper(c, [q * 0.6, -h + 8, q, -h - tuft * 0.5, q * 2 + 2, -h - tuft], 4.5, 0.5); }
};
const mouth = (c: Ctx, B: Brush, x0: number, y0: number, x1: number, y1: number, x2: number, y2: number) => { c.strokeStyle = rgba(B.P.ink, 0.65); c.lineWidth = 1.8; c.lineCap = 'round'; c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(x1, y1, x2, y2); c.stroke(); };
const whiskers = (c: Ctx, B: Brush, x: number, y: number, l: number, both = false) => { c.strokeStyle = rgba(B.P.snowLit, 0.5); c.lineWidth = 1; for (const s of both ? [-1, 1] : [-1]) for (const a of [-0.16, 0.05, 0.26]) { c.beginPath(); c.moveTo(s * Math.abs(x) * (both ? 1 : Math.sign(-x)), y); c.quadraticCurveTo(s * (Math.abs(x) + l * 0.5) * (both ? 1 : 0) + (both ? 0 : x - l * 0.5), y + a * l * 0.6, both ? s * (Math.abs(x) + l) : x - l, y + a * l * 1.6); c.stroke(); } };
/** the half-open mouth that shows when a head joint has `.jaw` */
const frontMouth = (c: Ctx, B: Brush, y: number, w: number) => { mouth(c, B, 0, y, -w * 0.5, y + 7, -w, y + 2); mouth(c, B, 0, y, w * 0.5, y + 7, w, y + 2); };

function foxParts(B: Brush): Joint[] {
  const O = 0xe0702a, D = 0xb54a1c, WH = 0xfaf3ea, K = 0x2b2230;
  return quad(B, {
    L: 98, R: 44, hip: 96, up: 50, lo: 50, legW: 19, paw: 15, seed: 3, len: 14,
    back: (x, y) => (y > 24 + Math.sin(x * 0.1) * 3 ? mix(O, WH, 0.55) : y < -22 ? D : O), leg: (_x, y) => (y > 44 ? K : mix(O, D, 0.3)),
    neckLen: 48, neckW: 44, neckRot: -42, neckTone: (_x, y) => (y > 7 ? WH : y < -12 ? D : O),
    tail: { n: 3, len: 168, w: (k) => 24 + 34 * Math.sin(Math.min(1, k * 1.15) * Math.PI * 0.86), tone: (i) => (x, y) => (i === 2 && x > 26 ? WH : y > 12 ? mix(O, WH, 0.25) : y < -8 ? D : O), r: [163, -8, -10] },
    headBox: [-44, -56, 104, 60], eyeP: [36, -9, 5.6], lid: O,
    head: (c, b) => {
      b.fur(c, [[-26, -10], [-6, -34], [24, -34], [46, -14], [76, 0], [90, 10], [78, 22], [48, 26], [26, 44], [-6, 42], [-28, 20]], { tone: (x, y) => (y > 13 - (x > 44 ? (x - 44) * 0.06 : 0) && x > 2 ? WH : y > 26 ? WH : y < -20 ? D : O), flow: (x, y) => (x > 44 ? Math.PI : Math.PI - (y / 40) * 0.6), len: 10, seed: 9 });
      c.fillStyle = rgba(b.lit(K), 0.55); taper(c, [44, -4, 60, 3, 72, 10], 5, 1); b.eye(c, 36, -9, 5.6, 0xe9a53a, 0.25, true); taperEye(c, b, 36, -9); b.nose(c, 88, 8, 6.5, 5.4); mouth(c, b, 84, 17, 66, 24, 48, 19); whiskers(c, b, 70, 14, 26);
    },
    frontBox: [-66, -52, 66, 66], eyeF: [18, -3, 6.2],
    front: (c, b) => {
      b.fur(c, mirror([[0, -36], [24, -33], [40, -14], [54, 14], [36, 28], [20, 42], [8, 52], [0, 54]]), { tone: (x, y) => { const X = Math.abs(x); return (X > 11 + Math.max(0, 14 - y) * 1.1 && y > -1) || y > 36 && X > 6 ? WH : y < -18 ? D : O; }, flow: (x, y) => (y < 0 ? -Math.PI / 2 + x * 0.02 : Math.atan2(0.7, x)), len: 11, seed: 10 });
      for (const s of [-1, 1]) { b.eye(c, s * 18, -3, 6.2, 0xe9a53a, 0, true); c.fillStyle = rgba(b.lit(K), 0.5); taper(c, [s * 14, 4, s * 9, 20, s * 7, 34], 5, 1); } b.nose(c, 0, 44, 7, 5.4); frontMouth(c, b, 51, 10); whiskers(c, b, 12, 42, 30, true);
    },
    ear: pointyEar(O, K, 0xf3dcc8, 50, 18), earBox: [-30, -66, 30, 20], earAt: [-2, -26], earR: -12, earF: [27, -24], earFr: 17,
  });
}
function taperEye(c: Ctx, b: Brush, x: number, y: number): void { c.strokeStyle = rgba(b.P.ink, 0.75); c.lineWidth = 2.6; c.lineCap = 'round'; c.beginPath(); c.moveTo(x - 9, y - 1); c.quadraticCurveTo(x, y - 9, x + 10, y + 3); c.stroke(); }

function wolfParts(B: Brush): Joint[] {
  const G = 0x8d8a8c, D = 0x4c4a56, WH = 0xe6dfd4, T = 0xb09a80;
  return quad(B, {
    L: 118, R: 52, hip: 128, up: 64, lo: 70, legW: 23, paw: 20, seed: 5, len: 16,
    back: (x, y) => (y > 26 ? WH : y < -20 - Math.sin(x * 0.07) * 8 ? D : y > 4 ? mix(G, T, 0.6) : G), leg: (_x, y) => (y > 30 ? mix(WH, T, 0.4) : mix(G, T, 0.5)),
    neckLen: 58, neckW: 62, neckRot: -30, neckTone: (_x, y) => (y > 16 ? WH : y < -14 ? D : G),
    tail: { n: 3, len: 150, w: (k) => 24 + 18 * Math.sin(k * Math.PI * 0.9), tone: (i) => (x, y) => (i === 2 && x > 26 ? D : y < -4 ? D : mix(G, T, 0.4)), r: [118, -6, -6] },
    headBox: [-52, -62, 122, 70], eyeP: [42, -11, 5.8], lid: G,
    head: (c, b) => {
      b.fur(c, [[-34, -12], [-10, -40], [26, -39], [50, -17], [86, -7], [106, 4], [102, 20], [62, 30], [30, 50], [-10, 50], [-36, 26]], { tone: (x, y) => (y > 10 && x > 6 ? WH : y > 26 ? WH : y < -22 ? D : near(x, y, 74, -4, 32, 9) ? T : G), flow: (x, y) => (x > 50 ? Math.PI : Math.PI - (y / 45) * 0.7), len: 12, seed: 19 });
      b.eye(c, 42, -11, 5.8, 0xf0c04a, 0.25); taperEye(c, b, 42, -11); b.nose(c, 104, 4, 8, 6.8); mouth(c, b, 102, 17, 78, 26, 52, 20);
    },
    frontBox: [-82, -62, 82, 80], eyeF: [21, -4, 6.4],
    front: (c, b) => {
      b.fur(c, mirror([[0, -43], [30, -39], [50, -16], [70, 18], [48, 38], [26, 50], [14, 62], [0, 65]]), { tone: (x, y) => { const X = Math.abs(x); return X > 15 + Math.max(0, 16 - y) && y > 2 || y > 46 && X > 8 ? WH : X < 7 && y < 6 ? D : y < -20 ? D : near(X, y, 10, 26, 10, 26) ? T : G; }, flow: (x, y) => (y < 0 ? -Math.PI / 2 + x * 0.02 : Math.atan2(0.6, x)), len: 13, seed: 20 });
      for (const s of [-1, 1]) { b.eye(c, s * 21, -4, 6.4, 0xf0c04a, 0); c.fillStyle = rgba(b.lit(WH), 0.85); blob(c, s * 20, -17, 7, 3.4, s * 0.3); } b.nose(c, 0, 50, 9.5, 7); frontMouth(c, b, 58, 14);
    },
    ear: pointyEar(G, D, 0xd9c8b4, 44, 18), earBox: [-30, -60, 30, 20], earAt: [-8, -32], earR: -14, earF: [32, -30], earFr: 16,
  });
}

function lynxParts(B: Brush): Joint[] {
  const G = 0xbfa388, D = 0x5b4840, WH = 0xf2e9dc; const spot = (x: number, y: number) => Math.sin(x * 0.29 + Math.sin(y * 0.2) * 2) * Math.sin(y * 0.33 + x * 0.05) > 0.62;
  return quad(B, {
    L: 104, R: 47, hip: 122, up: 62, lo: 64, legW: 24, paw: 25, seed: 7, len: 13,
    back: (x, y) => (y > 24 ? WH : spot(x, y) ? D : y < -26 ? mix(G, D, 0.35) : G), leg: (x, y) => (spot(x + 4, y * 1.3) && y < 90 ? mix(D, G, 0.3) : y > 60 ? mix(G, WH, 0.5) : G),
    neckLen: 44, neckW: 50, neckRot: -34, neckTone: (x, y) => (y > 10 ? WH : spot(x, y) ? D : G),
    tail: { n: 1, len: 44, w: () => 21, tone: () => (x) => (x > 22 ? 0x1b1822 : G), r: [160] },
    headBox: [-52, -56, 84, 76], eyeP: [32, -8, 6.6], lid: G,
    head: (c, b) => {
      b.fur(c, [[-26, 6], [-34, 34], [-14, 64], [8, 44], [26, 22], [10, 4]], { tone: (_x, y) => (y > 46 ? D : WH), flow: Math.PI / 2 + 0.3, len: 16, seed: 28 });
      b.fur(c, [[-30, -8], [-12, -38], [22, -38], [44, -20], [60, -2], [66, 12], [54, 26], [28, 32], [-4, 34], [-28, 18]], { tone: (x, y) => (y > 8 && x > 20 ? WH : y > 20 ? WH : near(x, y, 4, 8, 20, 3) || near(x, y, 0, -4, 18, 2.4) ? D : spot(x, y) && x < 26 ? D : G), flow: (x) => (x > 34 ? Math.PI : Math.PI - 0.2), len: 9, seed: 29 });
      c.fillStyle = rgba(b.lit(WH), 0.9); blob(c, 33, -1, 9, 3.6, 0.2); b.eye(c, 32, -8, 6.6, 0xe6b84a, 0.2, true); taperEye(c, b, 32, -8); c.fillStyle = '#b46a62'; blob(c, 63, 5, 5.4, 4.4); mouth(c, b, 62, 11, 56, 20, 40, 17); whiskers(c, b, 52, 14, 34);
    },
    frontBox: [-78, -56, 78, 92], eyeF: [20, -5, 7.6],
    front: (c, b) => {
      for (const s of [-1, 1]) b.fur(c, [[s * 26, 6], [s * 52, 14], [s * 58, 44], [s * 40, 78], [s * 24, 48], [s * 12, 34]] as Pt[], { tone: (_x, y) => (y > 56 ? D : WH), flow: Math.PI / 2 + s * -0.2, len: 17, seed: 30 });
      b.fur(c, mirror([[0, -42], [26, -39], [44, -18], [48, 8], [34, 28], [16, 40], [0, 43]]), { tone: (x, y) => { const X = Math.abs(x); return y > 14 && X < 26 ? WH : near(X, y, 40, 12, 16, 2.6) || near(X, y, 38, 22, 16, 2.4) ? D : y < -16 && Math.sin(X * 0.55) > 0.55 ? D : near(X, y, 20, 5, 10, 5) ? WH : G; }, flow: (x, y) => (y < 0 ? -Math.PI / 2 + x * 0.02 : Math.atan2(0.5, x)), len: 9, seed: 31 });
      for (const s of [-1, 1]) b.eye(c, s * 20, -5, 7.6, 0xe6b84a, 0, true); c.fillStyle = '#b46a62'; c.beginPath(); c.moveTo(-8, 17); c.lineTo(8, 17); c.lineTo(0, 26); c.fill(); frontMouth(c, b, 27, 13); whiskers(c, b, 14, 24, 44, true);
    },
    ear: pointyEar(G, 0x1b1822, 0xe9d8c4, 40, 18, 26), earBox: [-30, -84, 34, 20], earAt: [-6, -30], earR: -10, earF: [28, -32], earFr: 20,
  });
}

function badgerParts(B: Brush): Joint[] {
  const G = 0x9b968f, D = 0x3a3640, WH = 0xf4efe6;
  return quad(B, {
    L: 104, R: 52, hip: 66, up: 32, lo: 34, legW: 24, paw: 21, seed: 11, len: 17,
    back: (x, y) => (y > 24 ? D : Math.sin(x * 0.6 + y * 0.5) > 0.4 ? mix(G, WH, 0.45) : G), leg: () => D,
    neckLen: 42, neckW: 50, neckRot: -4, neckTone: (_x, y) => (y > 6 ? D : mix(G, WH, 0.2)),
    tail: { n: 1, len: 48, w: () => 24, tone: () => () => mix(G, WH, 0.35), r: [165] },
    headBox: [-44, -48, 104, 50], eyeP: [34, -8, 4.4], lid: D,
    head: (c, b) => {
      b.fur(c, [[-28, -8], [-10, -32], [22, -30], [52, -14], [80, 2], [88, 12], [78, 24], [44, 28], [8, 36], [-26, 24]], { tone: (x, y) => (near(x, y, 24, -8, 44, 10) ? D : y > 24 ? D : WH), flow: Math.PI, len: 9, seed: 39 });
      b.eye(c, 34, -8, 4.4, 0x4a3428, 0.2); b.nose(c, 86, 9, 8, 7); mouth(c, b, 82, 20, 64, 27, 48, 23);
    },
    frontBox: [-60, -50, 60, 66], eyeF: [18, -2, 4.6],
    front: (c, b) => {
      b.fur(c, mirror([[0, -36], [26, -32], [44, -10], [46, 14], [30, 32], [16, 46], [0, 50]]), { tone: (x, y) => { const X = Math.abs(x); return X > 10 + y * 0.06 && X < 27 && y < 34 ? D : WH; }, flow: (x, y) => (y < 0 ? -Math.PI / 2 + x * 0.02 : Math.atan2(0.8, x)), len: 9, seed: 40 });
      for (const s of [-1, 1]) b.eye(c, s * 18, -2, 4.6, 0x5a3e2c, 0); b.nose(c, 0, 38, 10, 7.4); frontMouth(c, b, 46, 12);
    },
    ear: (c, b, far) => b.fur(c, [[-12, 4], [-13, -10], [0, -19], [13, -10], [12, 4]], { tone: (_x, y) => (y < -10 ? WH : D), flow: -Math.PI / 2, len: 6, far, seed: 43 }), earBox: [-24, -30, 24, 16], earAt: [-8, -26], earR: -10, earF: [32, -26], earFr: 26,
  });
}

function elkParts(B: Brush): Joint[] {
  const N = 0x5d4638, D = 0x35282a, L8 = 0xb8a490, A = 0xd9bf98;
  const antler = (c: Ctx, far: boolean) => {
    const col = mix(B.lit(A), far ? mix(B.P.snowDeep, B.P.dark, 0.3) : B.P.snowLit, far ? 0.45 : 0.08), sh = mix(col, B.P.dark, 0.45);
    for (const [q, w, dx] of [[sh, 1, 0], [col, 0.72, 2]] as const) {
      c.fillStyle = rgba(q); taper(c, [0, 4, -10, -22, -34, -44], 15 * w, 13 * w); c.beginPath(); c.moveTo(-20 + dx, -30); c.quadraticCurveTo(-66, -40, -92 + dx, -86); c.quadraticCurveTo(-98, -118, -86, -120); c.lineTo(-60 + dx, -96); c.quadraticCurveTo(-34, -80, -20, -46); c.fill();
      for (const [a, b, x, y] of [[-90, -98, -112, -136], [-76, -104, -84, -152], [-60, -94, -56, -140], [-44, -80, -26, -118], [-14, -26, 18, -58]]) taper(c, [a, b, (a + x) / 2 + 3, (b + y) / 2, x, y], 13 * w, 2.5);
    }
    if (!far) { c.fillStyle = rgba(B.P.snowLit, 0.65); taper(c, [-94, -98, -98, -118, -110, -136], 3, 1); taper(c, [-20, -50, -36, -80, -60, -97], 2.6, 1); }
  };
  const J = quad(B, {
    L: 138, R: 68, hip: 206, up: 96, lo: 124, legW: 25, paw: 14, seed: 13, len: 15, hump: 22, hoof: true,
    back: (x, y) => (y < -30 ? mix(N, L8, 0.14) : y > 34 ? D : x < -90 ? mix(N, L8, 0.3) : N), leg: (_x, y) => (y > 78 ? L8 : y > 50 ? mix(N, L8, 0.5) : D),
    neckLen: 96, neckW: 74, neckRot: -28, neckTone: (_x, y) => (y > 14 ? D : N),
    tail: { n: 1, len: 24, w: () => 16, tone: () => () => N, r: [110] },
    headBox: [-50, -50, 158, 96], eyeP: [30, -12, 6], lid: N,
    head: (c, b) => {
      b.fur(c, [[16, 28], [40, 30], [44, 60], [32, 88], [20, 62]], { tone: () => D, flow: Math.PI / 2, len: 15, seed: 48 });
      b.fur(c, [[-32, -10], [-12, -34], [28, -32], [70, -20], [112, -18], [140, 0], [142, 24], [124, 38], [86, 30], [44, 36], [0, 40], [-32, 24]], { tone: (x, y) => (x > 112 ? mix(N, L8, 0.55) : y > 18 ? D : N), flow: Math.PI - 0.06, len: 9, seed: 49 });
      c.fillStyle = rgba(b.P.ink, 0.85); blob(c, 134, 4, 5.5, 8, -0.4); mouth(c, b, 138, 25, 116, 32, 96, 24); b.eye(c, 30, -12, 6, 0x3c2a20, 0.1); taperEye(c, b, 30, -12);
    },
    frontBox: [-54, -52, 54, 130], eyeF: [25, -4, 6.4],
    front: (c, b) => {
      b.fur(c, [[-10, 84], [10, 84], [12, 104], [0, 126], [-12, 104]], { tone: () => D, flow: Math.PI / 2, len: 13, seed: 50 });
      b.fur(c, mirror([[0, -38], [24, -35], [36, -12], [30, 24], [28, 54], [36, 74], [30, 92], [0, 98]]), { tone: (x, y) => (y > 66 ? mix(N, L8, 0.6) : near(x, y, 0, 20, 12, 40) ? mix(N, L8, 0.18) : N), flow: Math.PI / 2, len: 10, seed: 51 });
      for (const s of [-1, 1]) { b.eye(c, s * 25, -4, 6.4, 0x3c2a20, 0); c.fillStyle = rgba(b.P.ink, 0.85); blob(c, s * 15, 72, 5, 8, s * 0.4); } frontMouth(c, b, 87, 18);
    },
    ear: (c, b, far) => { b.fur(c, [[-12, 6], [-20, -26], [-8, -56], [10, -34], [12, 6]], { tone: () => N, flow: -Math.PI / 2, len: 8, far, seed: 52 }); if (!far) { c.fillStyle = rgba(b.lit(L8), 0.8); blob(c, -5, -24, 5, 18, -0.1); } }, earBox: [-34, -72, 26, 18], earAt: [-14, -26], earR: -62, earF: [30, -26], earFr: 78,
  });
  const ab: [number, number, number, number] = [-124, -164, 34, 20];
  J.push({ id: 'an2', p: 'head', x: 12, y: -28, z: 28, face: 'P', r: 14, box: ab, paint: (c) => antler(c, true) }, { id: 'an1', p: 'head', x: 0, y: -28, z: 33, face: 'P', box: ab, paint: (c) => antler(c, false) });
  J.push({ id: 'af1', p: 'face', x: -17, y: -32, z: 33.5, face: 'F', r: -14, box: ab, paint: (c) => antler(c, false) }, { id: 'af2', p: 'face', x: 17, y: -32, z: 33.5, face: 'F', r: 14, box: [-34, -164, 124, 20], paint: (c) => { c.scale(-1, 1); antler(c, false); } });
  return J;
}

function hareParts(B: Brush): Joint[] {
  const WH = 0xf8f6f4, S = 0xdcdfe8, K = 0x23202c, T: Tone = (_x, y) => (y > 12 ? S : WH);
  const J: Joint[] = [];
  J.push({ id: 'body', x: -34, y: -50, z: 20, box: [-64, -92, 116, 58], paint: (c) => B.fur(c, [[-48, 4], [-46, -40], [-12, -70], [40, -66], [82, -44], [98, -10], [80, 22], [30, 40], [-28, 38]], { tone: T, flow: Math.PI - 0.2, len: 13, seed: 60, shade: 0.7 }) });
  J.push({ id: 'neck', p: 'body', x: 78, y: -30, z: 21, abs: true, r: -40, box: [-34, -36, 62, 40], paint: (c) => B.fur(c, [[-26, 0], [-14, -26], [22, -24], [38, 0], [22, 24], [-14, 28]], { tone: () => WH, flow: Math.PI, len: 12, seed: 61, rim: 0.5, shade: 0.7 }) });
  const ear = (far: boolean) => (c: Ctx) => { B.fur(c, [[-9, 6], [-15, -40], [-8, -84], [3, -98], [13, -78], [14, -36], [9, 6]], { tone: (_x, y) => (y < -80 ? K : far ? S : WH), flow: -Math.PI / 2, len: 9, seed: 62, far, tuft: 0.6 }); if (!far) { c.fillStyle = rgba(B.lit(0xe9aca6), 0.6); blob(c, 2, -44, 4.6, 30); } };
  const eb: [number, number, number, number] = [-28, -112, 28, 18];
  J.push({ id: 'head', p: 'neck', x: 26, y: 0, z: 30, abs: true, face: 'P', box: [-42, -46, 74, 52], paint: (c) => {
    B.fur(c, [[-26, -4], [-14, -30], [18, -33], [44, -16], [58, 4], [54, 20], [32, 30], [-2, 34], [-26, 20]], { tone: (x, y) => (x > 36 && y > -4 ? mix(WH, 0xe8c8b8, 0.25) : y > 16 ? S : WH), flow: (x) => (x > 34 ? Math.PI : Math.PI - 0.25), len: 9, seed: 63, shade: 0.6 });
    B.eye(c, 16, -7, 8, 0x6a4026, 0.1); c.fillStyle = '#c98a86'; blob(c, 57, 5, 4, 3.4); mouth(c, B, 56, 10, 50, 18, 42, 15); whiskers(c, B, 46, 10, 34);
  } });
  J.push({ id: 'lid', p: 'head', x: 16, y: -7, z: 31, face: 'P', opt: true, ...lidPart(B, 8, WH) });
  J.push({ id: 'ear2', p: 'head', x: 4, y: -24, z: 29, r: 2, face: 'P', box: eb, paint: ear(true) }, { id: 'ear1', p: 'head', x: -6, y: -24, z: 32, r: -18, face: 'P', box: eb, paint: ear(false) });
  J.push({ id: 'face', p: 'neck', x: 30, y: -4, z: 34, abs: true, face: 'F', box: [-52, -46, 52, 56], paint: (c) => {
    B.fur(c, mirror([[0, -34], [22, -31], [36, -10], [40, 12], [28, 32], [12, 42], [0, 43]]), { tone: (_x, y) => (y > 26 ? S : WH), flow: (x, y) => (y < 0 ? -Math.PI / 2 + x * 0.02 : Math.atan2(0.6, x)), len: 9, seed: 64, shade: 0.6 });
    for (const s of [-1, 1]) { B.eye(c, s * 24, -4, 8.4, 0x6a4026, 0); c.fillStyle = rgba(0xf0a8a0, 0.35); blob(c, s * 26, 13, 9, 5); } c.fillStyle = '#c98a86'; c.beginPath(); c.moveTo(-6, 14); c.lineTo(6, 14); c.lineTo(0, 21); c.fill(); frontMouth(c, B, 22, 8); c.fillStyle = '#fffdf6'; c.fillRect(-4, 27, 3.6, 7); c.fillRect(0.4, 27, 3.6, 7); whiskers(c, B, 10, 21, 36, true);
  } });
  J.push({ id: 'lidf', p: 'face', x: 0, y: -4, z: 35, face: 'F', opt: true, ...lidPart(B, 8.4, WH, 24) });
  J.push({ id: 'ef1', p: 'face', x: -14, y: -26, z: 33, r: -11, face: 'F', box: eb, paint: ear(false) }, { id: 'ef2', p: 'face', x: 14, y: -26, z: 33, r: 11, face: 'F', box: eb, paint: ear(false) });
  const thigh = (far: boolean) => (c: Ctx) => { B.fur(c, [[-32, 6], [-26, -24], [4, -34], [34, -18], [38, 10], [20, 34], [-16, 36]], { tone: T, flow: Math.PI / 2 + 0.6, len: 11, seed: 65, far, rim: 0.7, shade: 0.7 }); };
  const foot = (far: boolean) => (c: Ctx) => { B.fur(c, [[-14, -8], [10, -12], [56, -8], [72, 2], [66, 11], [-8, 11]], { tone: () => WH, flow: 0, len: 9, seed: 66, far, shade: 0.7 }); if (!far) { c.strokeStyle = rgba(B.P.snowDeep, 0.6); c.lineWidth = 1.6; for (const q of [58, 64]) { c.beginPath(); c.moveTo(q, 0); c.lineTo(q + 4, 9); c.stroke(); } } };
  const arm = (far: boolean) => (c: Ctx) => { B.fur(c, [[-12, -14], [13, -14], [11, 14], [8, 36], [-7, 36], [-11, 12]], { tone: T, flow: Math.PI / 2, len: 9, seed: 67, far, rim: 0.5, shade: 0.6 }); if (!far) melt(c, -18, 2, 24); };
  const paw = (far: boolean) => (c: Ctx) => { B.fur(c, [[-7, -7], [8, -7], [8, 12], [14, 22], [10, 28], [-7, 28], [-8, 12]], { tone: () => WH, flow: Math.PI / 2, len: 7, seed: 68, far, shade: 0.6 }); };
  J.push({ id: 'fh', p: 'body', x: 2, y: 10, z: 10, abs: true, box: [-48, -50, 52, 52], paint: thigh(true) }, { id: 'fhl', p: 'fh', x: -14, y: 30, z: 9, abs: true, box: [-28, -26, 88, 24], paint: foot(true) });
  J.push({ id: 'nh', p: 'body', x: -8, y: 12, z: 24, abs: true, box: [-48, -50, 52, 52], paint: thigh(false) }, { id: 'nhl', p: 'nh', x: -14, y: 30, z: 25, abs: true, box: [-28, -26, 88, 24], paint: foot(false) });
  const ab: [number, number, number, number] = [-28, -28, 28, 48], pb: [number, number, number, number] = [-20, -18, 26, 38];
  J.push({ id: 'ff', p: 'body', x: 78, y: -2, z: 10, abs: true, r: -4, box: ab, paint: arm(true) }, { id: 'ffl', p: 'ff', x: 0, y: 28, z: 9, box: pb, paint: paw(true) });
  J.push({ id: 'nf', p: 'body', x: 66, y: 0, z: 26, abs: true, r: 4, box: ab, paint: arm(false) }, { id: 'nfl', p: 'nf', x: 0, y: 28, z: 25, box: pb, paint: paw(false) });
  J.push({ id: 't1', p: 'body', x: -48, y: -6, z: 15, abs: true, box: [-32, -30, 30, 30], paint: (c) => B.fur(c, [[-18, 0], [-10, -17], [10, -14], [16, 4], [4, 16], [-12, 14]], { tone: () => WH, flow: Math.PI, len: 11, seed: 69 }) });
  return J;
}

function squirrelParts(B: Brush): Joint[] {
  const G = 0xa08678, R = 0xc0602e, D = 0x5a3a30, WH = 0xf7f0e6, J: Joint[] = [];
  J.push({ id: 'body', x: 0, y: -40, z: 20, box: [-56, -118, 60, 46], paint: (c) => B.fur(c, [[-34, 10], [-40, -20], [-28, -62], [-4, -94], [22, -92], [36, -58], [42, -16], [30, 20], [-10, 28]], { tone: (x, y) => (x > 12 - y * 0.05 ? WH : x < -14 ? mix(G, R, 0.5) : G), flow: Math.PI / 2 + 0.25, len: 11, seed: 80 }) });
  J.push({ id: 'neck', p: 'body', x: 10, y: -80, z: 21, abs: true, r: -60, box: [-24, -26, 34, 26], paint: (c) => B.fur(c, [[-16, 0], [-8, -18], [14, -16], [22, 0], [14, 16], [-8, 18]], { tone: (_x, y) => (y > 2 ? WH : G), flow: Math.PI, len: 8, seed: 81, rim: 0.4 }) });
  const ear = (far: boolean) => (c: Ctx) => { B.fur(c, [[-10, 5], [-10, -14], [0, -28], [9, -12], [10, 5]], { tone: () => R, flow: -Math.PI / 2, len: 7, seed: 82, far }); c.fillStyle = rgba(B.lit(far ? D : R)); for (const q of [-5, -2, 1, 4]) taper(c, [q * 0.7, -18, q, -36, q * 1.8 - 2, -50 + Math.abs(q) * 2], 4.6, 0.5); };
  const eb: [number, number, number, number] = [-24, -62, 24, 16];
  J.push({ id: 'head', p: 'neck', x: 12, y: 0, z: 30, abs: true, face: 'P', box: [-36, -40, 60, 44], paint: (c) => {
    B.fur(c, [[-22, -4], [-12, -26], [14, -28], [34, -12], [46, 6], [40, 18], [20, 26], [-6, 28], [-22, 16]], { tone: (_x, y) => (y > 12 ? WH : y < -12 ? mix(G, R, 0.4) : G), flow: Math.PI, len: 8, seed: 83 });
    c.fillStyle = rgba(B.lit(WH), 0.7); blob(c, 14, -5, 11, 10); B.eye(c, 14, -5, 7.6, 0x2a1a18, 0); B.nose(c, 45, 5, 4, 3.4); mouth(c, B, 43, 10, 38, 17, 30, 14); whiskers(c, B, 36, 9, 26);
  } });
  J.push({ id: 'lid', p: 'head', x: 14, y: -5, z: 31, face: 'P', opt: true, ...lidPart(B, 7.6, G) });
  J.push({ id: 'ear2', p: 'head', x: 4, y: -21, z: 29, r: 6, face: 'P', box: eb, paint: ear(true) }, { id: 'ear1', p: 'head', x: -5, y: -20, z: 32, r: -12, face: 'P', box: eb, paint: ear(false) });
  J.push({ id: 'face', p: 'neck', x: 14, y: -2, z: 34, abs: true, face: 'F', box: [-46, -40, 46, 46], paint: (c) => {
    B.fur(c, mirror([[0, -29], [20, -26], [32, -8], [38, 12], [26, 28], [10, 35], [0, 36]]), { tone: (x, y) => (y > 9 && Math.abs(x) < 34 ? WH : y < -12 ? mix(G, R, 0.4) : G), flow: (x, y) => (y < 0 ? -Math.PI / 2 + x * 0.02 : Math.atan2(0.6, x)), len: 8, seed: 84 });
    for (const s of [-1, 1]) { c.fillStyle = rgba(B.lit(WH), 0.7); blob(c, s * 18, -3, 10, 10); B.eye(c, s * 18, -3, 7.4, 0x2a1a18, 0); } B.nose(c, 0, 13, 4.4, 3.4); frontMouth(c, B, 17, 7); c.fillStyle = '#fff6dc'; c.fillRect(-3, 21, 6, 6); whiskers(c, B, 9, 15, 28, true);
  } });
  J.push({ id: 'lidf', p: 'face', x: 0, y: -3, z: 35, face: 'F', opt: true, ...lidPart(B, 7.4, G, 18) });
  J.push({ id: 'ef1', p: 'face', x: -17, y: -21, z: 33, r: -14, face: 'F', box: eb, paint: ear(false) }, { id: 'ef2', p: 'face', x: 17, y: -21, z: 33, r: 14, face: 'F', box: eb, paint: ear(false) });
  const thigh = (far: boolean) => (c: Ctx) => { B.fur(c, [[-26, 4], [-20, -22], [6, -28], [28, -12], [30, 12], [12, 26], [-14, 26]], { tone: () => mix(G, R, 0.35), flow: Math.PI / 2, len: 9, seed: 85, far, rim: 0.7 }); };
  const foot = (far: boolean) => (c: Ctx) => { B.fur(c, [[-12, -6], [10, -9], [36, -6], [46, 2], [42, 8], [-8, 8]], { tone: () => mix(R, D, 0.2), flow: 0, len: 7, seed: 86, far }); };
  const arm = (far: boolean) => (c: Ctx) => { B.fur(c, [[-9, -8], [9, -8], [8, 10], [6, 25], [-5, 25], [-8, 10]], { tone: () => mix(G, R, 0.5), flow: Math.PI / 2, len: 7, seed: 87, far, rim: 0.5 }); };
  const paw = (far: boolean) => (c: Ctx) => { B.fur(c, [[-5, -5], [6, -5], [6, 10], [9, 18], [-4, 19], [-6, 8]], { tone: () => R, flow: Math.PI / 2, len: 5, seed: 88, far }); };
  J.push({ id: 'fh', p: 'body', x: 8, y: 14, z: 10, abs: true, box: [-40, -42, 44, 40], paint: thigh(true) }, { id: 'fhl', p: 'fh', x: 0, y: 20, z: 9, abs: true, box: [-24, -20, 60, 18], paint: foot(true) });
  J.push({ id: 'nh', p: 'body', x: 0, y: 14, z: 24, abs: true, box: [-40, -42, 44, 40], paint: thigh(false) }, { id: 'nhl', p: 'nh', x: 0, y: 20, z: 25, abs: true, box: [-24, -20, 60, 18], paint: foot(false) });
  const ab: [number, number, number, number] = [-20, -20, 20, 36], pb: [number, number, number, number] = [-16, -14, 20, 28];
  J.push({ id: 'ff', p: 'body', x: 28, y: -56, z: 19, abs: true, r: -44, box: ab, paint: arm(true) }, { id: 'ffl', p: 'ff', x: 0, y: 20, z: 18.5, r: -58, box: pb, paint: paw(true) });
  J.push({ id: 'nf', p: 'body', x: 20, y: -54, z: 36, abs: true, r: -36, box: ab, paint: arm(false) }, { id: 'nfl', p: 'nf', x: 0, y: 20, z: 37, r: -64, box: pb, paint: paw(false) });
  J.push({ id: 'cone', p: 'nfl', x: 6, y: 16, z: 35.5, r: 20, opt: true, box: [-16, -24, 16, 24], paint: (c) => { c.fillStyle = rgba(B.lit(0x5a3524)); blob(c, 0, 0, 10, 20); for (let j = 0; j < 7; j++) for (let i = -1; i <= 1; i++) { c.fillStyle = rgba(B.lit(j % 2 ? 0xa06a40 : 0x8a5632)); blob(c, i * 6 + (j % 2 ? 2 : -1), -16 + j * 5.2, 4.4, 2.6, 0.2); } } });
  tailParts(B, J, { n: 4, len: 188, w: (k) => 26 + 28 * Math.sin(Math.min(1, k * 1.05) * Math.PI * 0.8), tone: (i) => (_x, y) => (i === 3 && Math.abs(y) < 12 ? D : y > 16 || y < -16 ? mix(R, 0xe2a070, 0.35) : R), r: [-168, 52, 28, -34] }, -28, 14, 10, 90);
  return J;
}

function grouseParts(B: Brush): Joint[] {
  const K = 0x2a2e44, BL = 0x3e5488, WH = 0xf4f4f8, J: Joint[] = [];
  J.push({ id: 'body', x: 0, y: -40, z: 20, box: [-70, -46, 74, 44], paint: (c) => { B.fur(c, [[-54, 4], [-30, -26], [10, -32], [44, -20], [58, 0], [34, 24], [-14, 28]], { tone: (_x, y) => (y < -8 ? BL : K), flow: Math.PI, len: 10, seed: 95 }); } });
  J.push({ id: 'neck', p: 'body', x: 44, y: -12, z: 21, abs: true, r: -40, box: [-22, -22, 40, 22], paint: (c) => B.fur(c, [[-16, 0], [-8, -15], [18, -12], [28, 0], [18, 12], [-8, 15]], { tone: () => BL, flow: Math.PI, len: 7, seed: 96 }) });
  J.push({ id: 'head', p: 'neck', x: 22, y: 0, z: 30, abs: true, box: [-24, -26, 40, 24], paint: (c) => { B.fur(c, [[-16, 0], [-8, -16], [10, -16], [20, -2], [12, 12], [-8, 13]], { tone: () => K, flow: Math.PI, len: 6, seed: 97 }); c.fillStyle = '#d8323c'; blob(c, 6, -12, 9, 4.6, -0.1); c.fillStyle = '#f07a72'; blob(c, 5, -13.5, 5, 1.6); B.eye(c, 7, -3, 3.8, 0x3a2418, 0); c.fillStyle = '#39343c'; c.beginPath(); c.moveTo(17, -6); c.quadraticCurveTo(30, -4, 31, 5); c.lineTo(17, 4); c.fill(); } });
  const wing = (far: boolean) => (c: Ctx) => { const q = (col: number) => rgba(far ? mix(B.lit(col), B.P.snowDeep, 0.35) : B.lit(col)); for (let i = 0; i < 9; i++) { const a = -Math.PI * (0.34 + i * 0.058), l = 118 - i * 5; c.fillStyle = q(i % 2 ? K : mix(K, BL, 0.4)); taper(c, [0, 0, Math.cos(a) * l * 0.5 - 4, Math.sin(a) * l * 0.5, Math.cos(a) * l, Math.sin(a) * l], 24, 7); } for (let i = 0; i < 8; i++) { const a = -Math.PI * (0.36 + i * 0.06); c.fillStyle = q(WH); blob(c, Math.cos(a) * 52, Math.sin(a) * 52, 10, 5, a + 1.5); } c.fillStyle = q(BL); blob(c, 0, -14, 24, 20, 0.3); };
  const wb: [number, number, number, number] = [-124, -132, 74, 26];
  J.push({ id: 'ff', p: 'body', x: 4, y: -16, z: 10, abs: true, box: wb, paint: wing(true) }, { id: 'nf', p: 'body', x: -2, y: -12, z: 28, abs: true, box: wb, paint: wing(false) });
  J.push({ id: 't1', p: 'body', x: -48, y: 0, z: 15, abs: true, box: [-84, -50, 20, 44], paint: (c) => { c.lineCap = 'round'; for (const [s, col] of [[-1, K], [1, K]] as const) for (let i = 0; i < 4; i++) { c.strokeStyle = rgba(B.lit(i % 2 ? BL : col)); c.lineWidth = 8; c.beginPath(); c.moveTo(8, 0); c.quadraticCurveTo(-44 - i * 3, s * (4 + i * 4), -52 - i * 4, s * (18 + i * 6)); c.quadraticCurveTo(-54 - i * 3, s * (28 + i * 5), -42 - i, s * (30 + i * 4)); c.stroke(); } c.fillStyle = rgba(B.lit(WH)); blob(c, -22, 0, 24, 12); } });
  return J;
}

/** An ordinary stump. Absolutely ordinary. Do not look at its feet. */
function leshyParts(B: Brush): Joint[] {
  const P = B.P, bk = mix(P.bark, P.pineBark, 0.4), J: Joint[] = [];
  const foot = (c: Ctx) => { c.fillStyle = rgba(B.lit(0x8a7458)); blob(c, 14, 4, 30, 11); for (const [x, y, q] of [[42, -1, 8], [46, 6, 5.4], [43, 11, 4.6]]) blob(c, x, y, q, q * 0.8); c.fillStyle = rgba(B.lit(0xb49a78)); blob(c, 14, 0, 24, 5); blob(c, 43, -4, 5, 2.6); c.fillStyle = rgba(mix(0x5f8f60, P.snowShade, 0.2)); for (let i = 0; i < 7; i++) taper(c, [-6 + i * 6, -4, -8 + i * 6, -14 - (i % 3) * 3], 4, 0.6); };
  J.push({ id: 'fh', x: -34, y: -8, z: 8, opt: true, box: [-24, -26, 60, 24], paint: foot }, { id: 'nh', x: 26, y: -4, z: 9, opt: true, box: [-24, -26, 60, 24], paint: foot });
  J.push({ id: 'body', x: 0, y: -10, z: 20, box: [-104, -196, 104, 24], paint: (c) => {
    const r = rng(17), g = c.createLinearGradient(-60, 0, 60, 0); g.addColorStop(0, rgba(mix(bk, P.dark, 0.72))); g.addColorStop(0.7, rgba(bk)); g.addColorStop(1, rgba(mix(bk, P.snowLit, 0.4))); c.fillStyle = g;
    c.beginPath(); c.moveTo(-92, 12); c.quadraticCurveTo(-56, -10, -56, -120); c.lineTo(-40, -150); c.lineTo(-20, -128); c.lineTo(6, -142); c.lineTo(28, -126); c.lineTo(50, -136); c.quadraticCurveTo(58, -20, 94, 12); c.fill();
    for (let i = 0; i < 60; i++) { const x = (r() - 0.5) * 100; c.strokeStyle = rgba(r() < 0.6 ? P.dark : P.barkLit, 0.25 + r() * 0.35); c.lineWidth = 1.2 + r() * 2.4; c.beginPath(); c.moveTo(x, -116 + r() * 40); c.quadraticCurveTo(x + (r() - 0.5) * 14, -60, x * 1.2, -10 + r() * 14); c.stroke(); }
    c.fillStyle = rgba(mix(bk, P.dark, 0.3)); blob(c, 2, -58, 13, 17); c.fillStyle = rgba(mix(bk, P.snowLit, 0.25)); blob(c, 5, -62, 7, 9); // a knot. Just a knot.
    snowLoad(c, r, P, [[-50, -140], [-24, -146], [8, -150], [44, -142]], (k) => 40 + 14 * Math.sin(k * 3.1), 1, 0);
    c.fillStyle = '#d23c34'; c.beginPath(); c.ellipse(66, -26, 17, 13, 0.1, Math.PI, 0); c.fill(); c.fillStyle = rgba(B.lit(0xf2ead8)); taper(c, [66, 0, 66, -26], 9, 7); c.fillStyle = '#fff'; blob(c, 60, -32, 2.6, 2); blob(c, 71, -31, 2.4, 2);
  } });
  J.push({ id: 'beard', p: 'body', x: 2, y: -46, z: 22, opt: true, box: [-60, -14, 60, 84], paint: (c) => { const r = rng(5); for (let i = 0; i < 90; i++) { const x = (r() - 0.5) * 78, l = 24 + r() * 44 * (1 - Math.abs(x) / 60); c.fillStyle = rgba(mix(mix(0x5f9468, P.snowShade, r() * 0.45), P.dark, r() * 0.3), 0.9); taper(c, [x, r() * 6, x * 1.05 + (r() - 0.5) * 8, l * 0.6, x * 0.9 + (r() - 0.5) * 12, l], 5, 0.8); } } });
  const eye = (c: Ctx) => { const g = c.createRadialGradient(0, 0, 1, 0, 0, 26); g.addColorStop(0, 'rgba(150,255,170,0.75)'); g.addColorStop(1, 'rgba(90,230,160,0)'); c.fillStyle = g; c.fillRect(-26, -26, 52, 52); B.eye(c, 0, 0, 12.5, 0xb8ff8c, 0); c.strokeStyle = rgba(mix(0x5f9468, P.snowLit, 0.35)); c.lineWidth = 6; c.lineCap = 'round'; c.beginPath(); c.moveTo(-15, -17); c.quadraticCurveTo(0, -25, 15, -16); c.stroke(); };
  J.push({ id: 'eye1', p: 'body', x: -23, y: -86, z: 24, opt: true, box: [-28, -30, 28, 28], paint: eye }, { id: 'eye2', p: 'body', x: 26, y: -86, z: 24, opt: true, box: [-28, -30, 28, 28], paint: eye });
  J.push({ id: 'wk', p: 'body', x: 26, y: -86, z: 25, opt: true, box: [-20, -16, 20, 16], paint: (c) => { c.strokeStyle = rgba(0xb8ff8c); c.lineWidth = 5; c.lineCap = 'round'; c.beginPath(); c.arc(0, -5, 12, 0.35, Math.PI - 0.35); c.stroke(); } });
  const arm = (c: Ctx) => { for (const [col, w] of [[P.dark, 1], [mix(bk, P.barkLit, 0.5), 0.55]] as const) { c.fillStyle = rgba(col); taper(c, [0, 0, 34, -12, 74, -4], 15 * w, 9 * w); for (const a of [-0.9, -0.35, 0.2, 0.7]) taper(c, [72, -4, 72 + Math.cos(a) * 15, -4 + Math.sin(a) * 15, 72 + Math.cos(a) * 32, -4 + Math.sin(a) * 28], 6 * w, 2); } };
  J.push({ id: 'nf', p: 'body', x: 46, y: -60, z: 23, opt: true, box: [-14, -44, 110, 34], paint: arm }, { id: 'ff', p: 'body', x: -46, y: -60, z: 18, opt: true, box: [-110, -44, 14, 34], paint: (c) => { c.scale(-1, 1); arm(c); } });
  return J;
}

const PARTS: Record<SpeciesId, (B: Brush) => Joint[]> = { fox: foxParts, wolf: wolfParts, lynx: lynxParts, badger: badgerParts, elk: elkParts, hare: hareParts, squirrel: squirrelParts, grouse: grouseParts, leshy: leshyParts };

// ───────────────────────────── the rig ─────────────────────────────
interface Baked { joints: Joint[]; key: string; frames: Record<string, { x: number; y: number }> }
const cacheOf = new WeakMap<Phaser.Textures.TextureManager, Map<string, Baked>>();
const live = (scene: Phaser.Scene) => { let m = cacheOf.get(scene.textures); if (!m) { m = new Map(); cacheOf.set(scene.textures, m); } return m; };

/** Paint one species into a single atlas texture (≈25–60 ms). Safe to call twice. */
export function bakeAnimal(scene: Phaser.Scene, P: ForestPalette, sp: SpeciesId): Baked {
  const m = live(scene), had = m.get(sp); if (had) return had;
  const B = new Brush(P), joints = PARTS[sp](B), key = `tracks.an.${sp}`, frames: Baked['frames'] = {};
  // shelf packing, tallest first
  const list = joints.filter((j) => j.box && j.paint).map((j) => ({ j, w: Math.ceil(j.box![2] - j.box![0]) + 4, h: Math.ceil(j.box![3] - j.box![1]) + 4, x: 0, y: 0 })).sort((a, b) => b.h - a.h);
  const AW = 1024; let x = 0, y = 0, row = 0; for (const q of list) { if (x + q.w > AW) { x = 0; y += row; row = 0; } q.x = x; q.y = y; x += q.w; row = Math.max(row, q.h); }
  const [cv, c] = canvas(AW, y + row);
  for (const q of list) { c.save(); c.beginPath(); c.rect(q.x, q.y, q.w, q.h); c.clip(); c.translate(q.x + 2 - q.j.box![0], q.y + 2 - q.j.box![1]); q.j.paint!(c); c.restore(); }
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const tx = scene.textures.addCanvas(key, cv)!;
  for (const q of list) { tx.add(q.j.id, 0, q.x, q.y, q.w, q.h); frames[q.j.id] = { x: q.x, y: q.y }; }
  const out = { joints, key, frames }; m.set(sp, out); return out;
}
export function freeAnimals(scene: Phaser.Scene, keep: SpeciesId[] = []): void {
  const m = live(scene); for (const [k, b] of [...m]) if (!keep.includes(k as SpeciesId)) { scene.textures.remove(b.key); m.delete(k); }
}

export class Rig {
  readonly box: Phaser.GameObjects.Container;
  private parts: { j: Joint; im?: Phaser.GameObjects.Image; ox: number; oy: number; x: number; y: number; a: number }[] = [];
  private byId: Record<string, Rig['parts'][number]> = {};
  private baked: Baked;
  /** false = profile, true = looking at you */
  front = false;
  private turn = 0; private blinkT = 1.5; private life = Math.random() * 9;
  pose: Pose = {};
  flip = 1; size = 1;
  constructor(readonly scene: Phaser.Scene, P: ForestPalette, readonly sp: SpeciesId, x: number, y: number, s = 1) {
    this.baked = bakeAnimal(scene, P, sp); this.size = s;
    this.box = scene.add.container(x, y).setBlendMode(Phaser.BlendModes.NORMAL);
    for (const j of this.baked.joints) {
      const im = j.box ? scene.add.image(0, 0, this.baked.key, j.id) : undefined;
      const ox = j.box ? 2 - j.box[0] : 0, oy = j.box ? 2 - j.box[1] : 0; if (im) im.setOrigin(ox / im.width, oy / im.height);
      const q = { j, im, ox, oy, x: 0, y: 0, a: 0 }; this.parts.push(q); this.byId[j.id] = q;
    }
    this.box.add(this.parts.filter((p) => p.im).sort((a, b) => a.j.z - b.j.z).map((p) => p.im!));
    this.apply();
  }
  has(id: string): boolean { return !!this.byId[id]; }
  /** joint position in container space (before flip / scale) */
  at(id: string): { x: number; y: number } { const p = this.byId[id]; return { x: p.x, y: p.y }; }
  world(id: string, dx = 0, dy = 0): { x: number; y: number } { const p = this.byId[id], a = p.a, X = p.x + Math.cos(a) * dx - Math.sin(a) * dy, Y = p.y + Math.sin(a) * dx + Math.cos(a) * dy; return { x: this.box.x + X * this.box.scaleX, y: this.box.y + Y * this.box.scaleY }; }
  look(front: boolean): void { if (front !== this.front) { this.front = front; this.turn = 1; } }
  blink(): void { this.blinkT = 0; }
  update(dt: number): void {
    this.life += dt; this.blinkT -= dt; if (this.blinkT < -0.13) this.blinkT = 1.4 + Math.random() * 3.4;
    this.turn = Math.max(0, this.turn - dt * 7.5);
    this.apply();
  }
  private apply(): void {
    const q = this.pose, g = (k: string, d = 0) => q[k] ?? d, breath = Math.sin(this.life * 2.6);
    const rx = g('root.x'), ry = g('root.y'), ra = g('root') * DEG, rc = Math.cos(ra), rs = Math.sin(ra);
    for (const p of this.parts) {
      const j = p.j, id = j.id, par = j.p ? this.byId[j.p] : undefined; let x = j.x + g(id + '.x'), y = j.y + g(id + '.y'), a = ((j.r ?? 0) + g(id)) * DEG;
      if (id === 'body') y += breath * 0.9;
      if (id[0] === 't' && id.length === 2) a += Math.sin(this.life * 1.9 - Number(id[1]) * 0.9) * (0.035 + g('wag') * 0.3) * (1 + Number(id[1]) * 0.4);
      if (!par) { p.x = rx + x * rc - y * rs; p.y = ry + x * rs + y * rc; p.a = a + ra; }
      else { const ca = Math.cos(par.a), sa = Math.sin(par.a); p.x = par.x + x * ca - y * sa; p.y = par.y + x * sa + y * ca; p.a = (j.abs ? ra : par.a) + a; }
      if (!p.im) continue;
      const vis = (!j.face || (j.face === 'F') === (this.turn > 0.5 ? !this.front : this.front)) && (!j.opt || g(id + '.on') > 0.5 || ((id === 'lid' || id === 'lidf') && (this.blinkT < 0 || g('shut') > 0.5)));
      p.im.setVisible(vis); if (!vis) continue;
      const sq = j.face && this.turn > 0 ? 0.45 + 0.55 * Math.abs(this.turn * 2 - 1) : 1;
      p.im.setPosition(p.x, p.y).setRotation(p.a).setScale(g(id + '.s', 1) * (id === 'body' ? 1 + breath * 0.004 : 1) * sq, g(id + '.s', 1) * (id === 'body' ? 1 + breath * 0.012 : 1));
    }
    this.box.setScale(this.size * this.flip * g('root.sx', 1), this.size * g('root.sy', 1));
  }
  /** Redraw the current pose on a plain canvas (used for the pencil sketches). (ox, oy) = where the rig's foot goes. */
  draw(c: Ctx, ox: number, oy: number, s: number): void {
    const src = this.scene.textures.get(this.baked.key).getSourceImage() as HTMLCanvasElement;
    for (const p of [...this.parts].filter((q) => q.im?.visible).sort((a, b) => a.j.z - b.j.z)) {
      const f = this.baked.frames[p.j.id], im = p.im!; c.save(); c.translate(ox, oy); c.scale(s * this.flip, s); c.translate(im.x, im.y); c.rotate(im.rotation); c.scale(im.scaleX, im.scaleY); c.drawImage(src, f.x, f.y, im.width, im.height, -p.ox, -p.oy, im.width, im.height); c.restore();
    }
  }
  /** detached copies of the front face and ears, centred */
  headImages(): Phaser.GameObjects.Image[] {
    this.look(true); this.turn = 0; this.blinkT = 9; this.pose = {}; this.apply();
    const f = this.byId.face ?? this.byId.head ?? this.byId.body, keep = this.byId.face ? ['face', 'ef1', 'ef2', 'af1', 'af2'] : [f.j.id];
    return this.parts.filter((p) => p.im && keep.includes(p.j.id)).sort((a, b) => a.j.z - b.j.z).map((p) => this.scene.add.image(p.x - f.x, p.y - f.y, this.baked.key, p.j.id).setOrigin(p.im!.originX, p.im!.originY).setRotation(p.a));
  }
  destroy(): void { this.box.destroy(); }
}

/** Small head portrait for buttons (front face; the grouse in profile). */
export function portrait(scene: Phaser.Scene, P: ForestPalette, sp: SpeciesId, x: number, y: number, s: number): Phaser.GameObjects.Container {
  const r = new Rig(scene, P, sp, 0, 0, 1), c = scene.add.container(x, y).setScale(s).setBlendMode(Phaser.BlendModes.NORMAL), im = r.headImages();
  c.add(im); r.destroy(); return c;
}
