/** POND LOBBY LAYOUT — pure geometry (720 × H). Fixed spots per pond chore id, auto fallback for any other. */
export type Pt = { x: number; y: number };

export interface PondLayout {
  h: number;
  /** where the snowy ground / bank starts (horizon) */
  top: number;
  ice: { x: number; y: number; rx: number; ry: number };
  /** prop base point per known chore id (fractions of H resolved) */
  spots: Record<string, Pt>;
  /** position for the i-th unknown chore of n */
  fallback(i: number, n: number): Pt;
}

export function pondLayout(h: number): PondLayout {
  const top = Math.round(h * 0.27);
  const ice = { x: 360, y: Math.round(h * 0.6), rx: 338, ry: Math.round(h * 0.255) };
  const p = (x: number, fy: number): Pt => ({ x, y: Math.round(h * fy) });
  return {
    h, top, ice,
    spots: {
      skating: p(360, 0.585),
      icetreasure: p(165, 0.49),
      hockey: p(555, 0.5),
      fishing: p(150, 0.7),
      icesculpt: p(545, 0.7),
    },
    fallback: (i, n) => p(Math.round(120 + (n <= 1 ? 240 : (480 * i) / (n - 1))), 0.82),
  };
}
