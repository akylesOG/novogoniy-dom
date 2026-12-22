import { H, W } from '../../core/style';

/**
 * Yard layout for the shovelling chore (pure math, no Phaser). The yard is seen from the porch: gate at the top,
 * steps at the bottom. A wide trunk path joins them; three narrow branches lead to the woodshed, the well and the
 * dog house. Four layouts (two designs + mirrors) rotate with the number of times the chore was done.
 */
export interface Pt { x: number; y: number }
export type RouteId = 'gate' | 'shed' | 'well' | 'dog';
export const ROUTES: RouteId[] = ['gate', 'shed', 'well', 'dog'];
export interface Route { id: RouteId; narrow: boolean; hw: number; pts: Pt[]; end: Pt }
export interface Yard {
  /** snowy yard: top edge, and the line where the porch steps begin */
  yTop: number;
  yS: number;
  routes: Route[];
  /** where the buildings stand (bottom-centre) */
  props: Record<RouteId, Pt>;
  /** designated snow piles; [0] is the big hill */
  piles: Pt[];
  /** +1: the ice slide runs to the right of the hill */
  dir: 1 | -1;
  /** mild perspective: 0.8 at the gate … 1 at the steps */
  s(y: number): number;
}

type P2 = [number, number];
interface Plan { gate: P2[]; shed: P2[]; well: P2[]; dog: P2[]; at: Record<RouteId, P2>; piles: P2[] }

const PLANS: Plan[] = [
  {
    gate: [[400, 0], [432, 0.22], [335, 0.55], [360, 1]],
    shed: [[372, 0.44], [250, 0.46], [135, 0.44]],
    well: [[425, 0.2], [520, 0.24], [606, 0.29]],
    dog: [[338, 0.7], [470, 0.76], [600, 0.77]],
    at: { gate: [400, 0], shed: [115, 0.41], well: [620, 0.26], dog: [622, 0.74] },
    piles: [[130, 0.83], [604, 0.5], [175, 0.12]],
  },
  {
    gate: [[250, 0], [232, 0.24], [405, 0.52], [360, 1]],
    shed: [[250, 0.25], [420, 0.21], [585, 0.28]],
    well: [[365, 0.46], [240, 0.52], [120, 0.51]],
    dog: [[385, 0.76], [240, 0.84], [120, 0.83]],
    at: { gate: [250, 0], shed: [608, 0.25], well: [105, 0.48], dog: [100, 0.8] },
    piles: [[590, 0.84], [598, 0.53], [90, 0.17]],
  },
];

export function makeYard(variant: number): Yard {
  const plan = PLANS[Math.floor(variant / 2) % PLANS.length];
  const mirror = variant % 2 === 1;
  const yTop = Math.round(H * 0.27), yS = H - 310;
  const at = ([u, v]: P2): Pt => ({ x: mirror ? W - u : u, y: yTop + 34 + v * (yS - yTop - 34) });
  const s = (y: number) => 0.8 + 0.2 * Math.max(0, Math.min(1, (y - yTop) / (yS - yTop)));
  const route = (id: RouteId, narrow: boolean): Route => {
    const pts = spline(plan[id].map(at), 14);
    return { id, narrow, hw: narrow ? 30 : 58, pts, end: narrow ? pts[pts.length - 1] : pts[0] };
  };
  const piles = plan.piles.map(at);
  return {
    yTop, yS, s, piles, dir: piles[0].x < W / 2 ? 1 : -1,
    routes: ROUTES.map((id) => route(id, id !== 'gate')),
    props: { gate: at(plan.at.gate), shed: at(plan.at.shed), well: at(plan.at.well), dog: at(plan.at.dog) },
  };
}

/** Catmull-Rom through the control points. */
export function spline(p: Pt[], per: number): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)];
    for (let k = 0; k < per; k++) {
      const t = k / per, t2 = t * t, t3 = t2 * t;
      const f = (q: 'x' | 'y') => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t2 + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t3);
      out.push({ x: f('x'), y: f('y') });
    }
  }
  out.push(p[p.length - 1]);
  return out;
}

export function distTo(pts: Pt[], x: number, y: number): number {
  let best = Infinity;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], dx = b.x - a.x, dy = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(x - a.x - dx * t, y - a.y - dy * t));
  }
  return best;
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
