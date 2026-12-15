/**
 * SNOWBALL geometry — pure math, no Phaser.
 *
 * Pseudo-3D yard: the camera stands at the fort and looks over the yard. A point at depth Z (Z = 1 at the fort,
 * bigger = farther) and lateral offset X projects to
 *     screenX = W/2 + X / Z,      groundY(Z) = yHor + G / Z,      scale = 1 / Z.
 * Everything is laid out relative to H (1100..1700); sizes only depend on Z, so art can be baked once.
 */

export const W = 720;

export interface Proj { yHor: number; G: number }

export const makeProj = (H: number): Proj => ({ yHor: H * 0.3, G: H * 0.7 - 120 });
export const groundAt = (p: Proj, z: number): number => p.yHor + p.G / z;
export const zAtY = (p: Proj, y: number): number => p.G / Math.max(1, y - p.yHor);

/** Depths of the yard lanes. */
export const Z = { firs: 3.3, fence: 2.5, lamp: 2.2, shed: 2.05, picket: 1.75, near: 1.35, kidsReturn: 1.2, fort: 1 } as const;

/** Draw-order depth for something standing at depth z (nearer = higher). */
export const depthAt = (z: number): number => 100 - 30 * z;

export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

// ─────────────────────────────── aiming ───────────────────────────────

/**
 * Slingshot aiming. The finger presses near the snow pile and pulls BACK (down); the ball flies the
 * opposite way. Pull distance (downwards) → how far up the yard it lands, sideways pull → mirrored sideways aim.
 *   p      = clamp((pullDown − minPull) / (maxPull − minPull), 0, 1)
 *   aimY   = lerp(yNear, yFar, p)
 *   aimX   = clamp(handX − dx · gainX, 24, W − 24)
 */
export interface AimCfg { handX: number; handY: number; yNear: number; yFar: number; minPull: number; maxPull: number; gainX: number }

export interface Aim { x: number; y: number; p: number }

export function aimFromPull(c: AimCfg, dx: number, dy: number): Aim | null {
  if (dy < c.minPull) return null;
  const p = clamp((dy - c.minPull) / (c.maxPull - c.minPull), 0, 1);
  return { x: clamp(c.handX - dx * c.gainX, 24, W - 24), y: lerp(c.yNear, c.yFar, p), p };
}

/** Inverse of aimFromPull: the finger offset (from the press point) that aims at (x, y). Used by tests. */
export function pullFor(c: AimCfg, x: number, y: number): { dx: number; dy: number } {
  const p = clamp((c.yNear - y) / (c.yNear - c.yFar), 0, 1);
  return { dx: -(x - c.handX) / c.gainX, dy: c.minPull + p * (c.maxPull - c.minPull) };
}

/** Ball flight: screen position + scale at t ∈ [0,1] from the hand (z=1) to an aim point at depth z1. */
export interface Flight { x0: number; y0: number; x1: number; y1: number; z1: number; lift: number }

export function flightAt(f: Flight, t: number): { x: number; y: number; s: number } {
  const x = lerp(f.x0, f.x1, t);
  const y = lerp(f.y0, f.y1, t) - 4 * f.lift * t * (1 - t);
  const s = 1 / lerp(1, f.z1, t);
  return { x, y, s };
}

export const liftFor = (y0: number, y1: number) => clamp(70 + 0.32 * (y0 - y1), 60, 260);
export const flightMs = (p: number) => 380 + 340 * p;

// ─────────────────────────────── scoring ───────────────────────────────

export const ROUND_BALLS = 20;

/** 0..1 quality: 55 % accuracy already counts as perfect (it's a friendly game). */
export function qualityOf(hits: number, throws: number): number {
  if (throws <= 0) return 0;
  return clamp(hits / (throws * 0.55), 0, 1);
}

/** 1–3 stars from quality (never 0): ≥0.75 → 3, ≥0.4 → 2, else 1. With 20 throws: 9+ hits ★★★, 5–8 ★★. */
export function starsOf(q: number): 1 | 2 | 3 {
  return q >= 0.75 ? 3 : q >= 0.4 ? 2 : 1;
}

/** Small deterministic PRNG (mulberry32) + string hash for the per-day seed. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seedOf(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export interface Rect { x: number; y: number; w: number; h: number }
export const inRect = (r: Rect, x: number, y: number) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
