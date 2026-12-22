/**
 * Cookie-cutter shapes as polygons in a normalized box (x, y ∈ −1…1, y down). Pure data + geometry, no Phaser.
 * Base cutters are always there; the rest unlock with replays (timesDone).
 */
export type ShapeId = 'star' | 'fir' | 'mitten' | 'house' | 'horse' | 'snowflake' | 'bell' | 'matryoshka' | 'rocket' | 'angel' | 'heart';
export type P = [number, number];

export const BASE: ShapeId[] = ['star', 'fir', 'house', 'mitten', 'horse', 'angel', 'bell'];
/** Extra cutters and the run (timesDone before the run) from which each is available. */
export const UNLOCKS: [ShapeId, number][] = [['snowflake', 1], ['heart', 2], ['matryoshka', 3], ['rocket', 4]];
/** Run from which each icing colour (index into ICING) is available. */
export const COLOR_RUN = [0, 0, 0, 1, 2, 3];
export const colorsFor = (run: number): number[] => COLOR_RUN.flatMap((r, i) => (run >= r ? [i] : []));

export function cuttersFor(run: number): { id: ShapeId; isNew: boolean }[] {
  return [
    ...BASE.map((id) => ({ id, isNew: false })),
    ...UNLOCKS.filter(([, r]) => run >= r).map(([id, r]) => ({ id, isNew: run === r })),
  ];
}

const starPts = (n: number, R: number, r: number, rot = -Math.PI / 2, cy = 0): P[] => {
  const out: P[] = [];
  for (let i = 0; i < n * 2; i++) {
    const a = rot + (i * Math.PI) / n, rad = i % 2 ? r : R;
    out.push([Math.cos(a) * rad, Math.sin(a) * rad + cy]);
  }
  return out;
};

/** Sample the outline of a union of simple shapes by casting rays from an inside point (star-shaped unions). */
function radial(inside: (x: number, y: number) => boolean, ox: number, oy: number, n = 64): P[] {
  const out: P[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, dx = Math.cos(a), dy = Math.sin(a);
    let lo = 0, hi = 2;
    for (let k = 0; k < 18; k++) { const m = (lo + hi) / 2; if (inside(ox + dx * m, oy + dy * m)) lo = m; else hi = m; }
    out.push([ox + dx * lo, oy + dy * lo]);
  }
  return out;
}
const inEll = (x: number, y: number, cx: number, cy: number, rx: number, ry: number) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
const inRect = (x: number, y: number, x0: number, y0: number, x1: number, y1: number) => x >= x0 && x <= x1 && y >= y0 && y <= y1;

function snowflake(): P[] {
  const out: P[] = [];
  for (let k = 0; k < 6; k++) {
    const a = -Math.PI / 2 + (k * Math.PI) / 3;
    const at = (r: number, off: number): P => [Math.cos(a + off) * r, Math.sin(a + off) * r];
    out.push(at(0.42, -0.36), at(0.6, -0.2), at(0.7, -0.42), at(0.84, -0.3), at(0.78, -0.12), at(0.97, -0.08), at(0.97, 0.08), at(0.78, 0.12), at(0.84, 0.3), at(0.7, 0.42), at(0.6, 0.2));
  }
  return out;
}

const heart = (): P[] => Array.from({ length: 48 }, (_, i): P => {
  const a = (i / 48) * Math.PI * 2;
  return [Math.sin(a) ** 3 * 0.96, -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 16.5 - 0.1];
});

export const SHAPES: Record<ShapeId, P[]> = {
  star: starPts(5, 1, 0.5, -Math.PI / 2, 0.08),
  fir: [[0, -1], [0.38, -0.52], [0.2, -0.5], [0.62, 0.02], [0.4, 0.04], [0.86, 0.58], [0.2, 0.6], [0.2, 0.98], [-0.2, 0.98], [-0.2, 0.6], [-0.86, 0.58], [-0.4, 0.04], [-0.62, 0.02], [-0.2, -0.5], [-0.38, -0.52]],
  mitten: radial((x, y) => inEll(x, y, 0.08, -0.22, 0.56, 0.72) || inEll(x, y, -0.6, -0.02, 0.2, 0.36) || inRect(x, y, -0.5, 0.42, 0.62, 0.98)
    || inEll(x, y, -0.4, 0.1, 0.25, 0.3), 0.02, 0.1),
  house: [[0, -0.98], [0.36, -0.66], [0.36, -0.92], [0.58, -0.92], [0.58, -0.46], [0.94, -0.12], [0.72, -0.12], [0.72, 0.96], [-0.72, 0.96], [-0.72, -0.12], [-0.94, -0.12]],
  horse: [[-0.72, -0.1], [-0.5, -0.22], [0.16, -0.2], [0.3, -0.5], [0.42, -0.8], [0.5, -0.98], [0.6, -0.8], [0.9, -0.6], [0.98, -0.42], [0.78, -0.32], [0.58, -0.38], [0.52, -0.1], [0.52, 0.22], [0.46, 0.36], [0.48, 0.96], [0.26, 0.96], [0.24, 0.42], [-0.3, 0.42], [-0.32, 0.96], [-0.54, 0.96], [-0.54, 0.34], [-0.62, 0.16], [-0.86, 0.46], [-0.98, 0.3], [-0.82, 0.02]],
  snowflake: snowflake(),
  bell: radial((x, y) => inEll(x, y, 0, -0.86, 0.16, 0.14) || inEll(x, y, 0, -0.3, 0.5, 0.52)
    || (y >= -0.3 && y <= 0.72 && Math.abs(x) <= 0.5 + 0.42 * ((y + 0.3) / 1.02) ** 2)
    || inEll(x, y, 0, 0.7, 0.96, 0.15) || inEll(x, y, 0, 0.86, 0.17, 0.13), 0, 0.1, 96),
  matryoshka: radial((x, y) => inEll(x, y, 0, -0.52, 0.44, 0.44) || inEll(x, y, 0, 0.34, 0.68, 0.64), 0, -0.1),
  angel: radial((x, y) => inEll(x, y, 0, -0.68, 0.26, 0.28) || inEll(x, y, -0.56, -0.2, 0.42, 0.27) || inEll(x, y, 0.56, -0.2, 0.42, 0.27)
    || (y >= -0.5 && y <= 0.94 && Math.abs(x) <= 0.2 + 0.46 * ((y + 0.5) / 1.44)), 0, -0.18, 96),
  heart: heart(),
  rocket: [[0, -1], [0.24, -0.72], [0.32, -0.26], [0.32, 0.36], [0.62, 0.7], [0.62, 0.96], [0.26, 0.78], [0.14, 0.98], [-0.14, 0.98], [-0.26, 0.78], [-0.62, 0.96], [-0.62, 0.7], [-0.32, 0.36], [-0.32, -0.26], [-0.24, -0.72]],
};

/** Where the ribbon hole goes (normalized). */
export const holeOf = (id: ShapeId): P => (({ horse: [0.6, -0.6], heart: [0, -0.3], bell: [0, -0.62], angel: [0, -0.68] } as Partial<Record<ShapeId, P>>)[id] ?? [0, -0.7]);

/** Polygon area in normalized units². */
export function areaOf(id: ShapeId): number {
  const p = SHAPES[id];
  return Math.abs(p.reduce((a, [x, y], i) => { const [u, v] = p[(i + 1) % p.length]; return a + x * v - u * y; }, 0)) / 2;
}

export function inside(id: ShapeId, x: number, y: number): boolean {
  const poly = SHAPES[id];
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

/** Icing colours: white, red, green, blue, gold, pink. Indices are saved: only append. */
export const ICING = [0xfffbf2, 0xe0505a, 0x52ad6a, 0x5b8fe0, 0xf2b93a, 0xf29ab8];
export const SPRINKLE = [0xe0505a, 0xf2c14e, 0x52ad6a, 0x5b8fe0, 0xf6a6c0, 0xffffff];

/**
 * A decorated cookie, compact for the save (all coordinates are ints 0..200 = normalized −1..1 × 100 + 100):
 *   s  shape, b  bake level ×100, i  icing strokes [colour, x0, y0, x1, y1, …] (one point = a dot),
 *   sp sprinkles [x, y, colour, …], d  silver dragées [x, y, …]
 */
export interface Cookie { s: ShapeId; b: number; i: number[][]; sp: number[]; d: number[]; /** full-cookie icing fill: colour index */ f?: number; /** glaze dip: [colour, y level]; everything below the level is glazed */ dp?: [number, number] }

export const enc = (v: number) => Math.round(Math.max(-1, Math.min(1, v)) * 100 + 100);
export const dec = (v: number) => (v - 100) / 100;

/** Drop points closer than `minD` (normalized units) to the previous kept one. */
export function simplify(pts: P[], minD = 0.035): P[] {
  if (pts.length < 3) return pts;
  const out: P[] = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const l = out[out.length - 1];
    if (Math.hypot(pts[i][0] - l[0], pts[i][1] - l[1]) >= minD) out.push(pts[i]);
  }
  out.push(pts[pts.length - 1]);
  return out;
}

/** Validate a cookie read from the save (hand-edited / old saves must never crash the hub). */
export function isCookie(v: unknown): v is Cookie {
  const c = v as Cookie;
  return !!c && typeof c === 'object' && typeof c.s === 'string' && c.s in SHAPES && Array.isArray(c.i) && Array.isArray(c.sp) && Array.isArray(c.d);
}
