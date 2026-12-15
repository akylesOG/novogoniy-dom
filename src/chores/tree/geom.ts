/**
 * Pure geometry of the close-up fir (no Phaser). Shared by the chore scene, the hub drawing and unit tests.
 *
 * COORDINATES — the "tree box": x0..x0+w across the widest tier, y0 = the very tip, y0+h = the bottom of the
 * lowest tier's branch tips. Saved decorations (save.tree) are NORMALIZED to this box:
 *   u = (x - x0) / w   (0 = left edge, 0.5 = trunk axis, 1 = right edge)
 *   v = (y - y0) / h   (0 = tip, 1 = lowest branch tips)
 * Ornament points are the branch point the ornament hangs from (hook / clip). Strand points are the draped
 * centre line of the tinsel / bead garland before clipping to the silhouette.
 */
export interface Pt { x: number; y: number }
export interface Box { x0: number; y0: number; w: number; h: number }

export interface Tier { top: number; base: number; hw: number; lobes: number }

/** Tiers top → bottom (normalized). hw = half width at the base as a fraction of w. */
export const TIERS: Tier[] = [
  { top: 0.0, base: 0.2, hw: 0.19, lobes: 3 },
  { top: 0.08, base: 0.38, hw: 0.28, lobes: 4 },
  { top: 0.2, base: 0.57, hw: 0.36, lobes: 5 },
  { top: 0.35, base: 0.77, hw: 0.44, lobes: 6 },
  { top: 0.52, base: 0.955, hw: 0.5, lobes: 7 },
];

/** Middle of each tier's base rises a little (perspective: the outer branch tips droop lower). */
export const BASE_LIFT = 0.022;
/** Lobe (branch-tip scallop) depth as a fraction of its width (display units). */
export const LOBE_DEPTH = 0.3;

/** Normalized half width of tier t at height v (skirt shape: slightly concave, flaring at the base). −1 outside. */
export function sideHW(t: Tier, v: number): number {
  if (v < t.top || v > t.base) return -1;
  const f = (v - t.top) / (t.base - t.top);
  return t.hw * (0.5 * f + 0.5 * f * f);
}

/** Smooth outline envelope (normalized half width) used for light garlands and hub mapping. */
export function envelope(v: number): number {
  return 0.05 + 0.43 * Math.min(1, Math.max(0, v));
}

/** y (normalized) of a tier's base line at normalized horizontal offset dx from the axis. */
export function baseAt(t: Tier, dx: number): number {
  const k = Math.min(1, Math.abs(dx) / t.hw);
  return t.base - BASE_LIFT * (1 - k * k);
}

export const toNorm = (b: Box, x: number, y: number): Pt => ({ x: (x - b.x0) / b.w, y: (y - b.y0) / b.h });
export const fromNorm = (b: Box, u: number, v: number): Pt => ({ x: b.x0 + u * b.w, y: b.y0 + v * b.h });

/** Polygon of one tier in display units (apex → left side → scalloped base → right side). */
export function tierPolygon(t: Tier, b: Box): Pt[] {
  const cx = b.x0 + b.w / 2;
  const pts: Pt[] = [];
  const N = 14;
  for (let i = 0; i <= N; i++) {
    const v = t.top + ((t.base - t.top) * i) / N;
    pts.push({ x: cx - Math.max(0, sideHW(t, v)) * b.w, y: b.y0 + v * b.h });
  }
  for (const lobe of lobes(t, b)) for (const p of lobe.pts) pts.push(p);
  for (let i = N; i >= 0; i--) {
    const v = t.top + ((t.base - t.top) * i) / N;
    pts.push({ x: cx + Math.max(0, sideHW(t, v)) * b.w, y: b.y0 + v * b.h });
  }
  return pts;
}

/** Branch-tip scallops along a tier's base, left → right. `tip` = lowest point (where an ornament hangs). */
export function lobes(t: Tier, b: Box): { tip: Pt; pts: Pt[] }[] {
  const cx = b.x0 + b.w / 2;
  const out: { tip: Pt; pts: Pt[] }[] = [];
  const lw = (2 * t.hw) / t.lobes;
  const depth = (lw * b.w * LOBE_DEPTH);
  for (let i = 0; i < t.lobes; i++) {
    const a = -t.hw + i * lw;
    const pts: Pt[] = [];
    const S = 8;
    for (let s = 0; s <= S; s++) {
      const dx = a + (lw * s) / S;
      const y = b.y0 + baseAt(t, dx) * b.h + Math.sin((Math.PI * s) / S) * depth;
      pts.push({ x: cx + dx * b.w, y });
    }
    const mid = a + lw / 2;
    out.push({ tip: { x: cx + mid * b.w, y: b.y0 + baseAt(t, mid) * b.h + depth }, pts });
  }
  return out;
}

export function pointInPoly(poly: Pt[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], c = poly[j];
    if ((a.y > y) !== (c.y > y) && x < ((c.x - a.x) * (y - a.y)) / (c.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** Silhouette tester for a box (polygons cached). */
export function silhouette(b: Box): (x: number, y: number) => boolean {
  const polys = TIERS.map((t) => tierPolygon(t, b));
  return (x, y) => polys.some((p) => pointInPoly(p, x, y));
}

export interface Anchor { x: number; y: number; tier: number }

/** Where ornaments can go: every branch tip (lobe bottom), slightly inside the needles. Display units. */
export function anchors(b: Box): Anchor[] {
  const out: Anchor[] = [];
  TIERS.forEach((t, ti) => {
    for (const l of lobes(t, b)) out.push({ x: l.tip.x, y: l.tip.y - 6, tier: ti });
  });
  return out;
}

/** Tier index a normalized point most likely belongs to (by nearest tier base). */
export function tierOf(v: number): number {
  let best = 0, d = Infinity;
  TIERS.forEach((t, i) => { const dd = Math.abs(t.base + 0.02 - v); if (dd < d) { d = dd; best = i; } });
  return best;
}

/** The electric garland already wound round the tree: 4 sagging rows of bulbs (normalized). */
export function lightRows(): Pt[][] {
  const rows: [number, number][] = [[0.12, 0.2], [0.29, 0.4], [0.48, 0.6], [0.67, 0.8]];
  return rows.map(([a, c], r) => {
    const width = envelope((a + c) / 2) * 2;
    const n = Math.round(4 + width * 16);
    const pts: Pt[] = [];
    for (let i = 0; i <= n; i++) {
      const s = i / n;
      const v = a + (c - a) * s + 0.035 * Math.sin(Math.PI * s);
      const dir = r % 2 ? -1 : 1;
      pts.push({ x: 0.5 + dir * (s * 2 - 1) * envelope(v) * 0.86, y: v });
    }
    return pts;
  });
}

/** Smooth a finger path and give it a gentle drape; returns NORMALIZED points (spacing ≈ 8 units). */
export function drapeStroke(raw: Pt[], b: Box): Pt[] {
  if (raw.length < 2) return [];
  // resample to even spacing
  const step = 6;
  const res: Pt[] = [raw[0]];
  let carry = 0;
  for (let i = 1; i < raw.length; i++) {
    const a = raw[i - 1], c = raw[i];
    const seg = Math.hypot(c.x - a.x, c.y - a.y);
    let d = step - carry;
    while (d <= seg) { const k = d / seg; res.push({ x: a.x + (c.x - a.x) * k, y: a.y + (c.y - a.y) * k }); d += step; }
    carry = seg - (d - step);
  }
  res.push(raw[raw.length - 1]);
  // smooth (2 passes, window 7)
  let pts = res;
  for (let pass = 0; pass < 2; pass++) {
    pts = pts.map((_, i) => {
      let sx = 0, sy = 0, n = 0;
      for (let k = Math.max(0, i - 3); k <= Math.min(pts.length - 1, i + 3); k++) { sx += pts[k].x; sy += pts[k].y; n++; }
      return { x: sx / n, y: sy / n };
    });
  }
  // drape: sag proportional to the span
  const len = pts.reduce((s, p, i) => (i ? s + Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y) : 0), 0);
  const sag = Math.min(34, len * 0.07);
  const out: Pt[] = [];
  let acc = 0;
  pts.forEach((p, i) => {
    if (i) acc += Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y);
    const q = { x: p.x, y: p.y + Math.sin(Math.PI * (acc / (len || 1))) * sag };
    if (i === 0 || i === pts.length - 1 || i % 2 === 0) out.push(q);
  });
  const r4 = (n: number) => Math.round(n * 10000) / 10000;
  return out.map((p) => { const n = toNorm(b, p.x, p.y); return { x: r4(n.x), y: r4(n.y) }; });
}

/** Length (display units) of the part of a normalized strand that lies on the tree. */
export function strandLengthOnTree(norm: Pt[], b: Box, inside: (x: number, y: number) => boolean): number {
  let len = 0;
  for (let i = 1; i < norm.length; i++) {
    const a = fromNorm(b, norm[i - 1].x, norm[i - 1].y), c = fromNorm(b, norm[i].x, norm[i].y);
    if (inside((a.x + c.x) / 2, (a.y + c.y) / 2)) len += Math.hypot(c.x - a.x, c.y - a.y);
  }
  return len;
}

// ───────────────────────── quality ─────────────────────────
export interface TreeDeco { ornaments: { itemId: string; x: number; y: number }[]; tinsel: Pt[][]; garland: Pt[][]; topper: string | null; lightsOn: boolean }

export const GOAL_ORNAMENTS = 6;

export function goalMet(d: TreeDeco): boolean {
  return d.ornaments.length >= GOAL_ORNAMENTS && !!d.topper && d.lightsOn;
}

/**
 * quality = 0.4·variety + 0.35·spread + 0.25·strands
 *   variety = min(1, distinct ornament kinds / 6)
 *   spread  = 0.6·min(1, tiers used / 4) + 0.4·(1 − |left − right| / total)
 *   strands = 0.5 if any tinsel + 0.5 if any bead garland
 */
export function quality(d: TreeDeco): number {
  const o = d.ornaments;
  if (!o.length) return 0;
  const variety = Math.min(1, new Set(o.map((q) => q.itemId)).size / 6);
  const tiers = new Set(o.map((q) => tierOf(q.y))).size;
  const left = o.filter((q) => q.x < 0.49).length, right = o.filter((q) => q.x > 0.51).length;
  const balance = left + right ? 1 - Math.abs(left - right) / (left + right) : 1;
  const spread = 0.6 * Math.min(1, tiers / 4) + 0.4 * balance;
  const strands = (d.tinsel.length ? 0.5 : 0) + (d.garland.length ? 0.5 : 0);
  return Math.round((0.4 * variety + 0.35 * spread + 0.25 * strands) * 1000) / 1000;
}

// ───────────────────────── hub fir ─────────────────────────
/**
 * The plain fir drawn by src/scenes/hub/house.ts drawTree() (cx 506, tiers relative to the floor line F).
 * Kept in sync by hand — if drawTree changes, update HUB_TIERS.
 */
export const HUB_FIR = {
  cx: 506,
  top: 226, // F − top = shoot tip
  bottom: 40, // F − bottom = lowest branch scallops
  tiers: [
    { base: 44, w: 104, h: 62 },
    { base: 86, w: 86, h: 58 },
    { base: 126, w: 66, h: 54 },
    { base: 162, w: 44, h: 50 },
  ],
};

/** Half width (game units) of the hub fir silhouette at screen y, given the floor line F. */
export function hubHalfWidth(F: number, y: number): number {
  let hw = 0;
  for (const t of HUB_FIR.tiers) {
    const base = F - t.base, apex = base - t.h;
    if (y >= apex && y <= base + 4) hw = Math.max(hw, (t.w / 2 - 4) * Math.min(1, (y - apex) / t.h));
  }
  if (y >= F - HUB_FIR.top && y < F - 200) hw = Math.max(hw, 3);
  return hw;
}

/** Map a normalized close-up point onto the hub fir (shape-aware: keeps points on the foliage). */
export function toHub(F: number, u: number, v: number): Pt {
  const y = F - HUB_FIR.top + 12 + v * (HUB_FIR.top - 12 - HUB_FIR.bottom);
  const rel = Math.max(-1, Math.min(1, (u - 0.5) / envelope(v)));
  return { x: HUB_FIR.cx + rel * hubHalfWidth(F, y) * 0.92, y };
}
