/**
 * Snowman geometry, snapping and quality — pure functions (no Phaser), shared by the chore scene and the hub mini.
 *
 * Figure-local coordinates: origin = where the big ball touches the snow, y grows DOWN (screen), so the body is at y < 0.
 */

export type Kind = 'nose' | 'coal' | 'arm' | 'hat' | 'scarf' | 'mitten' | 'broom';

/** Size bands per ball (game units, radius). cap < next band's min keeps big > medium > small always. */
export const BANDS = [
  { min: 95, max: 115, ideal: 105, cap: 124 },
  { min: 66, max: 82, ideal: 74, cap: 90 },
  { min: 46, max: 56, ideal: 51, cap: 61 },
] as const;

/** Radius every fresh snowball starts at. */
export const R0 = 24;
/** Growth: r² grows linearly with distance rolled (snow picked up ∝ contact width × distance). */
export const GROW = 7;
/** Centre distance of two stacked balls, as a fraction of r1 + r2 (they sink into each other a bit). */
export const STACK_K = 0.8;
/** Reference head radius the item textures are drawn for. */
export const REF_RS = 52;

export const grow = (r: number, dist: number, cap: number) => Math.min(cap, Math.sqrt(r * r + GROW * dist));

export interface Pt { x: number; y: number }

export interface Geom {
  rb: number; rm: number; rs: number;
  cB: Pt; cM: Pt; cS: Pt;
  /** item scale (head-relative) */
  s: number;
  /** top of the head (y) */
  top: number;
}

export function geom(r: readonly number[], off: readonly number[]): Geom {
  const [rb, rm, rs] = r;
  const cB = { x: 0, y: -rb };
  const cM = { x: off[0], y: cB.y - (rb + rm) * STACK_K };
  const cS = { x: cM.x + off[1], y: cM.y - (rm + rs) * STACK_K };
  return { rb, rm, rs, cB, cM, cS, s: rs / REF_RS, top: cS.y - rs };
}

/** Total height incl. a hat, for laying out. */
export const figureHeight = (g: Geom) => -g.top + g.rs * 1.05;

/** Where the stacked ball lands: x offset from the ball below (slides gently toward the middle). */
export function stackOffset(dropDx: number, rBelow: number): number {
  return clamp(dropDx * 0.45, -rBelow * 0.18, rBelow * 0.18);
}

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const len = (x: number, y: number) => Math.hypot(x, y);

/** A placed item, figure-local. `a` = angle in degrees, `f` = mirrored, `h` = host ball (coal), `on` = arm index (mitten). */
export interface Spot { x: number; y: number; a: number; f: 0 | 1; h?: 0 | 1 | 2; on?: number }

export interface SnapCtx {
  /** arm tips (figure-local) by item index, for mittens */
  arms: { idx: number; tip: Pt; a: number; f: 0 | 1 }[];
  /** nose already placed by another item */
  hasNose?: boolean;
}

/** Arm tip (local) for an arm rooted at (x, y) with angle a (deg) and mirror f; twig length scales with s. */
export function armTip(sp: Spot, s: number): Pt {
  const L = 112 * s;
  const rad = (sp.a * Math.PI) / 180;
  const dir = sp.f ? -1 : 1;
  return { x: sp.x + Math.cos(rad) * L * dir, y: sp.y + Math.sin(rad) * L };
}

/**
 * Where an item dropped at local point p sticks, or null if it is too far from anything sensible.
 * The player chooses the exact spot; we only keep it on the right part of the body.
 */
export function snap(kind: Kind, p: Pt, g: Geom, ctx: SnapCtx): Spot | null {
  const { cB, cM, cS, rb, rm, rs } = g;
  const side = (c: Pt): 0 | 1 => (p.x < c.x - 2 ? 1 : 0);
  switch (kind) {
    case 'nose': {
      const dx = p.x - cS.x, dy = p.y - cS.y, d = len(dx, dy);
      if (d > rs * 1.8) return null;
      const k = Math.min(1, (rs * 0.42) / (d || 1));
      return { x: cS.x + dx * k, y: cS.y + dy * k + rs * 0.06, a: clamp(dy / rs * 10, -8, 8), f: side(cS) };
    }
    case 'coal': {
      const balls: [Pt, number, 0 | 1 | 2][] = [[cS, rs, 2], [cM, rm, 1], [cB, rb, 0]];
      // the ball the point is inside of (most forgiving: the nearest one within 1.15 r)
      let best: [Pt, number, 0 | 1 | 2] | null = null, bestD = Infinity;
      for (const b of balls) {
        const d = len(p.x - b[0].x, p.y - b[0].y) / b[1];
        if (d < 1.15 && d < bestD) { best = b; bestD = d; }
      }
      if (!best) return null;
      const [c, r, h] = best;
      const dx = p.x - c.x, dy = p.y - c.y, d = len(dx, dy);
      const k = Math.min(1, (r * 0.8) / (d || 1));
      return { x: c.x + dx * k, y: c.y + dy * k, a: 0, f: 0, h };
    }
    case 'arm': {
      const dx = p.x - cM.x, dy = p.y - cM.y;
      if (Math.abs(dx) > rm * 2.8 || dy < -rm * 1.6 || dy > rm * 1.4) return null;
      const f = dx < 0 ? 1 : 0, dir = f ? -1 : 1;
      const yy = clamp(dy, -rm * 0.5, rm * 0.2);
      const x = cM.x + dir * Math.sqrt(Math.max(0, rm * rm - yy * yy)) * 0.86;
      // drop higher → arm raised more (a cheerful wave), lower → relaxed
      const a = clamp(-14 + dy / rm * 26, -48, 22);
      return { x, y: cM.y + yy, a, f };
    }
    case 'hat': {
      const dx = p.x - cS.x, dy = p.y - (cS.y - rs);
      if (Math.abs(dx) > rs * 2.2 || Math.abs(dy) > rs * 2) return null;
      const hx = clamp(dx, -rs * 0.3, rs * 0.3);
      return { x: cS.x + hx, y: cS.y - rs * 0.66 + Math.abs(hx) * 0.15, a: clamp(hx / rs * 40, -12, 12), f: 0 };
    }
    case 'scarf': {
      const nx = cS.x * 0.55 + cM.x * 0.45, ny = cS.y + rs * 0.86;
      const dx = p.x - nx, dy = p.y - ny;
      if (Math.abs(dx) > rm * 1.8 || Math.abs(dy) > rm * 1.3) return null;
      return { x: nx + clamp(dx * 0.1, -6, 6), y: ny, a: 0, f: dx < 0 ? 1 : 0 };
    }
    case 'mitten': {
      let best: SnapCtx['arms'][number] | null = null, bd = 150 * Math.max(0.7, g.s);
      for (const a of ctx.arms) {
        const d = len(p.x - a.tip.x, p.y - a.tip.y);
        if (d < bd) { bd = d; best = a; }
      }
      if (!best) return null;
      return { x: best.tip.x, y: best.tip.y, a: best.a, f: best.f, on: best.idx };
    }
    case 'broom': {
      const dx = p.x - cB.x;
      if (Math.abs(dx) > rb * 2.6 || p.y < g.top - rs || p.y > rb * 0.6) return null;
      const f = dx < 0 ? 1 : 0, dir = f ? -1 : 1;
      return { x: dir * rb * 1.12, y: 2, a: -9, f };
    }
  }
}

export interface PlacedLike { k: Kind; x: number; y: number; h?: 0 | 1 | 2 }

export interface FaceCount { nose: number; eyes: number; mouth: number; buttons: number; arms: number; hat: number; scarf: number; mitten: number; broom: number }

export function countParts(items: readonly PlacedLike[], g: Geom): FaceCount {
  const c: FaceCount = { nose: 0, eyes: 0, mouth: 0, buttons: 0, arms: 0, hat: 0, scarf: 0, mitten: 0, broom: 0 };
  for (const it of items) {
    if (it.k === 'coal') {
      if (it.h === 2) { if (it.y < g.cS.y - g.rs * 0.04) c.eyes++; else c.mouth++; } else c.buttons++;
    } else if (it.k === 'arm') c.arms++;
    else c[it.k]++;
  }
  return c;
}

/** Done button shows once it has a face and a hat. */
export const isDressed = (c: FaceCount) => c.nose >= 1 && c.eyes >= 2 && c.hat >= 1;

/** Closeness 1 inside the good range, falling to 0 at ±spread outside it. */
const band = (v: number, lo: number, hi: number, spread: number) =>
  v < lo ? clamp(1 - (lo - v) / spread, 0, 1) : v > hi ? clamp(1 - (v - hi) / spread, 0, 1) : 1;

export interface QualityParts { proportion: number; alignment: number; dress: number; quality: number }

/**
 * proportion = mean of: each ball inside its band, medium/big ratio in 0.62–0.82, small/medium ratio in 0.6–0.8
 * alignment  = 1 − (|offM|/rb + |offS|/rm) / 0.3
 * dress      = 0.5 · face (nose, 2 eyes, hat) + 0.5 · min(1, extras / 4), extras ∈ {smile ≥ 3, buttons ≥ 2, arm, scarf, mitten, broom}
 * quality    = 0.35 · proportion + 0.25 · alignment + 0.4 · dress
 */
export function quality(r: readonly number[], off: readonly number[], c: FaceCount): QualityParts {
  const [rb, rm, rs] = r;
  const sizes = BANDS.map((b, i) => band(r[i], b.min, b.max, 14));
  const proportion = (sizes[0] + sizes[1] + sizes[2] + band(rm / rb, 0.62, 0.82, 0.12) + band(rs / rm, 0.6, 0.8, 0.12)) / 5;
  const alignment = clamp(1 - (Math.abs(off[0]) / rb + Math.abs(off[1]) / rm) / 0.3, 0, 1);
  const face = (Math.min(1, c.nose) + Math.min(2, c.eyes) / 2 + Math.min(1, c.hat)) / 3;
  const extras = [c.mouth >= 3, c.buttons >= 2, c.arms >= 1, c.scarf >= 1, c.mitten >= 1, c.broom >= 1].filter(Boolean).length;
  const dress = 0.5 * face + 0.5 * Math.min(1, extras / 4);
  const q = 0.35 * proportion + 0.25 * alignment + 0.4 * dress;
  return { proportion, alignment, dress, quality: clamp(q, 0, 1) };
}

// ── save format ────────────────────────────────────────────────────────────────────────────────

export interface SavedItem { k: Kind; x: number; y: number; a: number; f: 0 | 1; h?: 0 | 1 | 2; on?: number }

/**
 * save.chores.snowman.state. Radii/offsets/item positions are in the chore's game units, figure-local
 * (origin = base of the big ball). The hub scales the whole figure, so only proportions matter there.
 */
export interface SnowmanState {
  v: 1;
  /** dayKey of the build */
  day: string;
  /** ball radii [big, medium, small] */
  r: [number, number, number];
  /** stack x offsets [medium vs big, small vs medium] */
  off: [number, number];
  /** body texture rotations (radians) so the lumps look the same everywhere */
  rot: [number, number, number];
  /** where it stood in the chore: x, base y as a fraction of H */
  x: number;
  yb: number;
  items: SavedItem[];
}

export function isState(s: unknown): s is SnowmanState {
  const o = s as SnowmanState;
  return !!o && o.v === 1 && Array.isArray(o.r) && o.r.length === 3 && Array.isArray(o.items) && Array.isArray(o.off);
}

/** Seeded random (stable per day). */
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
export function seedOf(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
