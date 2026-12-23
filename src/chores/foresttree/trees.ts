import { bough, canvas, mix, noise1, rgba, rng, snowLoad, taper, blob, type ForestPalette } from '../../forest';
import { clamp, lerp, masked } from '../../forest/paint';

/** The trees themselves: what can differ between them, how a family wish judges them, and the painter. */
export type Top = 'straight' | 'bent' | 'double';
export type Guest = '' | 'squirrel' | 'owl' | 'nest';
export interface TreeSpec {
  /** index into the 16 named characters (i18n name.N) */
  who: number;
  /** metres */
  hm: number;
  /** half-width / height: ≤ 0.2 slim, ≥ 0.26 bushy */
  spread: number;
  top: Top;
  /** bald side */
  gap: -1 | 0 | 1;
  /** crooked trunk */
  bow: number;
  guest: Guest;
  seed: number;
  silver?: boolean;
}
export const NAMES = 16;
export const SNOWMAIDEN = 15;

export interface Wish { id: string; lo: number; hi: number; shape: 'bushy' | 'slim' | 'any'; top: Top; rare?: boolean }
export const WISHES: Wish[] = [
  { id: 'mum', lo: 2.1, hi: 2.4, shape: 'bushy', top: 'straight' },
  { id: 'dad', lo: 1.9, hi: 2.2, shape: 'slim', top: 'straight' },
  { id: 'gran', lo: 1.5, hi: 1.8, shape: 'bushy', top: 'straight' },
  { id: 'twins', lo: 2.0, hi: 2.4, shape: 'any', top: 'double' },
  { id: 'school', lo: 2.7, hi: 3.0, shape: 'bushy', top: 'straight' },
  { id: 'lonely', lo: 1.8, hi: 2.4, shape: 'any', top: 'bent', rare: true },
];
export interface Match { h: boolean; shape: boolean; top: boolean; n: number }
export function judge(t: TreeSpec, w: Wish): Match {
  const h = t.hm >= w.lo - 0.02 && t.hm <= w.hi + 0.02;
  const shape = w.shape === 'any' || (w.shape === 'bushy' ? t.spread >= 0.24 && !t.gap : t.spread <= 0.21);
  const top = t.top === w.top;
  return { h, shape, top, n: +h + +shape + +top };
}

/** Candidates: one that fits, near-misses that each fail in one way you can see, and one perfect tree somebody lives in. */
export function makeGrove(r: () => number, w: Wish, n: number, level: number, fresh: number[]): TreeSpec[] {
  const pick = <T,>(a: readonly T[]) => a[Math.floor(r() * a.length)];
  const names = [...Array(SNOWMAIDEN).keys()].sort(() => r() - 0.5).sort((a, b) => +fresh.includes(b) - +fresh.includes(a));
  const sil = level > 0 && r() < 0.12;
  const good = (): TreeSpec => ({
    who: 0, hm: lerp(w.lo + 0.05, w.hi - 0.05, r()), spread: w.shape === 'slim' ? 0.165 + r() * 0.02 : w.shape === 'bushy' ? 0.275 + r() * 0.03 : 0.2 + r() * 0.08,
    top: w.top, gap: 0, bow: (r() - 0.5) * 0.015, guest: '', seed: 1 + Math.floor(r() * 9000),
  });
  const d = Math.max(0.2, 0.42 - level * 0.05), wrongTop: Top = w.top === 'straight' ? (r() < 0.5 ? 'bent' : 'double') : 'straight';
  const flaws: ((t: TreeSpec) => void)[] = [
    (t) => { t.guest = pick(['squirrel', 'squirrel', 'owl', 'nest'] as const); },
    (t) => { t.hm = w.hi + d * (0.8 + r() * 0.4); },
    (t) => { t.top = wrongTop; },
    (t) => { if (w.shape === 'slim') t.spread = 0.28; else if (w.shape === 'bushy') t.gap = r() < 0.5 ? -1 : 1; else t.hm = w.lo - d; },
    (t) => { t.hm = w.lo - d * (0.8 + r() * 0.4); },
    (t) => { if (w.shape === 'bushy') t.spread = 0.17; else t.top = wrongTop; t.bow = 0.05; },
  ];
  const list = [good()];
  for (let i = 0; i < n - 1; i++) { const t = good(); flaws[i % flaws.length](t); list.push(t); }
  list.forEach((t, i) => { t.who = names[i % names.length]; });
  if (sil) { list[0].silver = true; list[0].who = SNOWMAIDEN; }
  // never first: walking past the first tree is the fun
  const first = list.shift()!, at = 1 + Math.floor(r() * (n - 1));
  list.sort(() => r() - 0.5); list.splice(at, 0, first);
  return list;
}

export interface Painted { bare: HTMLCanvasElement; bands: { img: HTMLCanvasElement; y: number }[]; cx: number; base: number; h: number; w: number; tops: { x: number; y: number }[]; heart: { x: number; y: number } }
export interface PaintOpts { px: number; /** heavy snow as three separate layers */ heavy?: boolean; /** 0..1 boughs missing */ lost?: number; /** clear stem as a share of the height */ stem?: number; /** trunk width px */ trunk?: number; /** light dusting left on the boughs */ dust?: number }

/** Paints one candidate. The same spec always gives the same tree, with or without snow, so shaking reveals its true shape. */
export function paintSpec(t: TreeSpec, P0: ForestPalette, o: PaintOpts): Painted {
  const h = Math.round(o.px), P1: ForestPalette = t.silver ? { ...P0, needle: mix(P0.needle, 0xa8d4e2, 0.42), needleLit: mix(P0.needleLit, 0xe2f6ff, 0.6), dark: mix(P0.dark, 0x5a8aa4, 0.35) } : P0;
  // a touch brighter than the woods behind it: this is the tree you are judging
  const P: ForestPalette = { ...P1, needle: mix(P1.needle, P1.needleLit, 0.45), needleLit: mix(P1.needleLit, P1.snowLit, 0.24) };
  const pad = Math.round(h * 0.09), hw = Math.round(h * t.spread * 1.32 + h * Math.abs(t.bow) + 14), [bare, c] = canvas(hw * 2, h + pad + 12), cx = hw, base = h + pad, top = base - h;
  const tw = o.trunk ?? h * 0.05, stem = o.stem ?? 0.07, lost = o.lost ?? 0, dust = o.dust ?? 0.5;
  c.lineCap = 'round'; c.lineJoin = 'round';
  const bend = t.top === 'bent' ? (t.seed % 2 ? 1 : -1) : 0;
  const X = (k: number, fork = 0) => cx + t.bow * h * Math.sin(k * Math.PI * 1.15) + (k > 0.82 ? bend * Math.pow((k - 0.82) / 0.18, 1.7) * h * 0.1 + fork * Math.pow((k - 0.82) / 0.18, 0.7) * h * 0.07 : 0);
  const Y = (k: number) => (bend && k > 0.9 ? base - h * (0.9 + (k - 0.9) * 0.75) : base - h * k);
  // trunk
  const line = (f: number) => { const p: number[] = []; const k0 = stem > 0.1 ? stem : 0; for (let i = 0; i <= 14; i++) { const k = lerp(k0, 1, i / 14); p.push(X(k, f), Y(k)); } return p; };
  for (const f of t.top === 'double' ? [-1, 1] : [0]) { c.fillStyle = rgba(mix(P.bark, P.dark, 0.4)); taper(c, line(f), tw, 2); c.fillStyle = rgba(mix(P.bark, P.pineBark, 0.45), 0.8); taper(c, line(f).map((v, i) => (i % 2 ? v : v + tw * 0.14)), tw * 0.5, 1); }
  // dark heart
  const R0 = h * t.spread, nz = noise1(t.seed + 3);
  c.fillStyle = rgba(P.dark, 0.96); c.beginPath(); c.moveTo(X(0.96), Y(0.96));
  for (const s of [1, -1]) for (let j = 0; j <= 12; j++) { const i = s > 0 ? j : 12 - j, k = 0.93 - (0.93 - stem - 0.03) * (i / 12), g = t.gap === s && k > 0.24 && k < 0.6 ? 0.35 : 1; c.lineTo(X(k) + s * Math.pow(i / 12, 1.05) * R0 * 0.36 * (0.95 + nz(i * 2 + s * 9) * 0.2) * g, Y(k)); }
  c.fill();
  const bands = [0, 1, 2].map((b) => { const y0 = Math.max(0, Math.floor(top - pad * 0.95 + (h * b) / 3)), y1 = Math.min(base + 10, Math.ceil(top + (h * (b + 1)) / 3 + h * 0.16)); const [img, x] = o.heavy ? canvas(hw * 2, y1 - y0) : canvas(1, 1); x.translate(0, -y0); return { img, x, y: y0 }; });
  const rows = Math.round(clamp(h / 34, 13, 21));
  for (let i = rows; i >= 0; i--) {
    const u = i / rows, k = lerp(0.965, stem + 0.05, Math.pow(u, 0.94)), forks = t.top === 'double' && k > 0.82 ? [-1, 1] : [0];
    const rr = rng(t.seed * 131 + i * 17), R = R0 * (0.1 + 0.9 * Math.pow(u, 0.8)) * (0.88 + rr() * 0.22), th = (7 + 27 * Math.pow(u, 0.7)) * (h / 900) * 1.22, n = Math.max(3, Math.round(3 + u * 5.5));
    for (const f of forks) {
      const list = Array.from({ length: n }, (_, q) => { const a = ((q + 0.15 + rr() * 0.7) / n) * Math.PI; return { c: Math.cos(a), s: Math.sin(a), q }; }).sort((a, b) => a.s - b.s);
      for (const b of list) {
        const r = rng(t.seed * 977 + i * 61 + b.q * 7 + f), roll = r(), bald = t.gap && Math.sign(b.c) === t.gap && k > 0.2 && k < 0.66 && Math.abs(b.c) > 0.2;
        const gone = roll < lost * (0.7 + 0.6 * u) && Math.abs(b.c) > 0.12;
        const len = (f ? R * 0.8 : R) * (0.84 + r() * 0.3) * (bald ? 0.34 : gone ? 0.26 : 1), sag = R * (0.26 + 0.16 * u) * (0.8 + r() * 0.5) * (bald || gone ? 0.4 : 1), y0 = Y(k) + (r() - 0.5) * th * 0.7, x0 = X(k, f);
        const x1 = x0 + b.c * len, y1 = y0 + sag * (0.72 + b.s * 0.4);
        if (gone) { c.strokeStyle = rgba(mix(P.bark, 0xe0b27c, 0.35)); c.lineWidth = Math.max(1.5, th * 0.16); c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); c.fillStyle = rgba(0xe6bd86); blob(c, x1, y1, th * 0.12, th * 0.12); continue; }
        bough(c, r, P, x0, y0, x1, y1, th * (0.86 + b.s * 0.28), 0, b.c, u);
        // snow pads follow the same bough
        const pts = (a: number, z: number, m: number): [number, number][] => Array.from({ length: m }, (_, j) => { const q = lerp(a, z, j / (m - 1)), e = 1 - q, mx = lerp(x0, x1, 0.55), my = lerp(y0, y1, 0.42) - th * 0.35; return [e * e * x0 + 2 * e * q * mx + q * q * x1, e * e * y0 + 2 * e * q * my + q * q * y1 - Math.abs(b.c) * th * 0.45 * Math.pow(q, 6) - th * 0.12]; });
        const m = Math.max(3, Math.round(len / (th * 0.34))), shade = clamp(0.42 - b.c * 0.5 + (r() - 0.5) * 0.2);
        if (r() < dust) snowLoad(c, r, P, pts(0.4 + r() * 0.25, 1, Math.max(3, m >> 1)), (q) => th * 0.34 * (0.5 + 0.6 * Math.sin(Math.PI * q)), 1, shade);
        if (o.heavy) { const bd = bands[Math.min(2, Math.floor((1 - k) * 3))].x, fat = bald ? 1.25 : 0.86, L = bald ? (() => { const g = R * 0.95; return Array.from({ length: 6 }, (_, j) => [x0 + b.c * g * (0.2 + j * 0.16), y0 + sag * 0.9 * (0.2 + j * 0.17)] as [number, number]); })() : pts(0.12, 1.02, m + 2); snowLoad(bd, r, P, L, (q) => th * fat * (0.55 + 0.7 * Math.sin(Math.PI * clamp(q * 0.8 + 0.2))), 1, shade); }
      }
    }
  }
  const tops = (t.top === 'double' ? [-1, 1] : [0]).map((f) => ({ x: X(1, f), y: Y(1) }));
  for (const [i, q] of tops.entries()) { const f = t.top === 'double' ? (i ? 1 : -1) : 0; c.strokeStyle = rgba(mix(P.needle, P.needleLit, 0.35)); c.lineWidth = Math.max(4, h * 0.01); c.beginPath(); c.moveTo(X(0.92, f), Y(0.92)); c.lineTo(q.x, q.y); c.stroke(); for (const s of [-1, 1]) { c.lineWidth = Math.max(3, h * 0.007); c.beginPath(); c.moveTo(X(0.955, f), Y(0.955)); c.lineTo(X(0.955, f) + s * h * 0.017, Y(0.955) - h * 0.026); c.stroke(); } }
  if (o.heavy) { // a tall cap that hides the true top (and adds a tempting 15 cm)
    const x = bands[0].x, r = rng(t.seed + 5), mx = cx + t.bow * h * 0.3;
    for (let i = 0; i < 9; i++) { const q = i / 8, w = h * (0.012 + 0.052 * q); snowLoad(x, r, P, [[mx - w, top + h * (-0.055 + q * 0.17)], [mx, top + h * (-0.065 + q * 0.17)], [mx + w, top + h * (-0.055 + q * 0.17)]], () => h * (0.03 + 0.02 * q), 1, 0.12); }
  }
  shadeSide(c, P, bare.width, bare.height, h);
  if (o.heavy) for (const b of bands) { b.x.setTransform(1, 0, 0, 1, 0, 0); shadeSide(b.x, P, b.img.width, b.img.height, h, 0.4); }
  return { bare, bands: bands.map(({ img, y }) => ({ img, y })), cx, base, h, w: R0, tops, heart: { x: cx + (t.gap || (t.seed % 2 ? 1 : -1)) * -R0 * 0.16, y: base - h * 0.42 } };
}

function shadeSide(c: CanvasRenderingContext2D, P: ForestPalette, w: number, H: number, h: number, a = 0.62): void {
  masked(c, 0, 0, w, H, (t) => {
    t.globalCompositeOperation = 'multiply'; const m = mix(P.snowShade, 0xffffff, 0.12);
    const g = t.createLinearGradient(w * 0.16, H * 0.6, w * 0.74, H * 0.42); g.addColorStop(0, rgba(m, a)); g.addColorStop(0.55, rgba(m, a * 0.45)); g.addColorStop(1, rgba(m, 0)); t.fillStyle = g; t.fillRect(0, 0, w, H);
    const q = t.createLinearGradient(0, H - h * 0.5, 0, H); q.addColorStop(0, rgba(m, 0)); q.addColorStop(1, rgba(m, a * 0.7)); t.fillStyle = q; t.fillRect(0, 0, w, H);
  });
}
