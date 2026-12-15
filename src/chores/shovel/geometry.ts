/**
 * Yard-path geometry for the shoveling chore (pure math, no Phaser).
 * The camera stands on the porch looking down the path toward the gate: the path is wide at the bottom
 * (near) and narrow at the top (far), gently S-curved. Everything is a function of screen y.
 */
export interface Geo {
  h: number;
  /** top of the snowy yard (backdrop silhouettes above) */
  yTop: number;
  yFence: number;
  /** far end of the path (at the gate) */
  yGate: number;
  /** near end of the path (top of the porch steps) */
  yBottom: number;
  /** porch floor starts here (steps occupy yBottom..yPorch) */
  yPorch: number;
  /** 0 at the gate … 1 at the steps (extrapolates beyond) */
  t(y: number): number;
  center(y: number): number;
  half(y: number): number;
  /** perspective scale (≈0.34 at the gate, 1 at the steps) */
  s(y: number): number;
  /** Path outline, widened by `widen`·s(y) on each side, sampled from y0 to y1. Flat [x,y,…]. */
  polygon(widen: number, y0?: number, y1?: number, n?: number): number[];
}

export function makeGeo(h: number): Geo {
  const yTop = Math.round(h * 0.3);
  const yFence = yTop + Math.round(h * 0.038);
  const yGate = yFence + 2;
  const yBottom = Math.round(h * 0.8);
  const yPorch = Math.round(h * 0.945);
  const L = yBottom - yGate;
  const t = (y: number) => (y - yGate) / L;
  const s = (y: number) => 0.34 + 0.66 * Math.max(-0.05, t(y));
  const center = (y: number) => {
    const k = Math.max(0, Math.min(1.2, t(y)));
    return 362 + 40 * Math.sin(Math.PI * 2 * k) * (0.3 + 0.7 * k);
  };
  const half = (y: number) => {
    const k = Math.max(0, t(y));
    return 44 + 106 * Math.pow(k, 1.12);
  };
  const polygon = (widen: number, y0 = yGate, y1 = yBottom + 60, n = 48) => {
    const left: number[] = [];
    const right: number[] = [];
    for (let i = 0; i <= n; i++) {
      const y = y0 + ((y1 - y0) * i) / n;
      const w = half(y) + widen * s(y);
      left.push(center(y) - w, y);
      right.unshift(center(y) + w, y);
    }
    return [...left, ...right];
  };
  return { h, yTop, yFence, yGate, yBottom, yPorch, t, s, center, half, polygon };
}

/** Deterministic PRNG (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = a;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/** String → 32-bit seed (FNV-1a). */
export function seedOf(str: string): number {
  let hsh = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    hsh ^= str.charCodeAt(i);
    hsh = Math.imul(hsh, 0x01000193);
  }
  return hsh >>> 0;
}
