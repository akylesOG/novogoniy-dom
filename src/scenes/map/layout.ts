/**
 * VILLAGE MAP LAYOUT — pure geometry (no Phaser). Everything is placed on a tilted "map plane" from the horizon
 * (y = top) down to the bottom of the screen, in fractions (fx 0..1 across, fy 0..1 down the plane).
 * Width is always 720; H is 1100..1700.
 */
import type { PlaceId } from '../../core/registry';

export type Pt = { x: number; y: number };
export type SpotId = PlaceId | 'home';

export interface Spot {
  id: SpotId;
  /** landmark centre-bottom (where it stands) */
  x: number; y: number;
  /** name pill position */
  pill: Pt;
  /** tap rect (centre + size) */
  hit: { x: number; y: number; w: number; h: number };
  /** where the kid stands when "at" this place */
  door: Pt;
}

export interface MapLayout {
  h: number;
  /** horizon (top of the map plane) */
  top: number;
  /** plane height */
  ph: number;
  /** size multiplier for this screen height */
  k: number;
  /** perspective scale at y (smaller far away) */
  s(y: number): number;
  at(fx: number, fy: number): Pt;
  road: Pt[];
  lanes: Pt[][];
  pond: { x: number; y: number; rx: number; ry: number };
  fair: Pt;
  church: Pt;
  houses: { x: number; y: number; s: number; flip?: boolean; roof?: number }[];
  lamps: Pt[];
  spots: Record<SpotId, Spot>;
}

export function mapLayout(h: number): MapLayout {
  const top = Math.round(h * 0.2);
  const ph = h - top;
  const k = Math.min(1.16, Math.max(0.92, ph / 1020));
  const at = (fx: number, fy: number): Pt => ({ x: Math.round(fx * 720), y: Math.round(top + fy * ph) });
  const s = (y: number) => k * (0.74 + 0.36 * Math.max(0, Math.min(1, (y - top) / ph)));

  const road = [
    at(0.62, 1.04), at(0.55, 0.92), at(0.49, 0.8), at(0.5, 0.67), at(0.52, 0.55),
    at(0.49, 0.43), at(0.45, 0.31), at(0.41, 0.2), at(0.35, 0.1), at(0.3, 0.02),
  ];
  const pond = { ...at(0.245, 0.36), rx: Math.round(132 * k), ry: Math.round(64 * k * (ph / 1020) ** 0.5) };
  const fair = at(0.75, 0.55);
  const church = at(0.83, 0.12);
  const homeP = at(0.27, 0.84);

  const spots: Record<SpotId, Spot> = {
    home: {
      id: 'home', x: homeP.x, y: homeP.y,
      pill: { x: homeP.x, y: homeP.y + Math.round(34 * k) },
      hit: { x: homeP.x, y: homeP.y - 50 * k, w: 200, h: 170 * k },
      door: at(0.37, 0.87),
    },
    pond: {
      id: 'pond', x: pond.x, y: pond.y,
      pill: { x: pond.x, y: pond.y + pond.ry + Math.round(28 * k) },
      hit: { x: pond.x, y: pond.y, w: pond.rx * 2 + 10, h: pond.ry * 2 + 70 },
      door: at(0.42, 0.42),
    },
    fair: {
      id: 'fair', x: fair.x, y: fair.y,
      pill: { x: fair.x, y: fair.y + Math.round(52 * k) },
      hit: { x: fair.x, y: fair.y - 40 * k, w: 250, h: 190 * k },
      door: at(0.6, 0.6),
    },
    forest: {
      id: 'forest', x: at(0.16, 0.12).x, y: at(0.16, 0.12).y,
      pill: at(0.17, 0.155),
      hit: { x: at(0.16, 0.08).x, y: at(0.16, 0.08).y, w: 260, h: 140 * k },
      door: at(0.32, 0.06),
    },
    mountain: {
      id: 'mountain', x: at(0.52, 0).x, y: top,
      pill: at(0.5, 0.034),
      hit: { x: at(0.53, 0).x, y: top - 58 * k, w: 270, h: 150 * k },
      door: at(0.415, 0.05),
    },
  };

  const lanes = [
    [at(0.495, 0.82), at(0.43, 0.86), spots.home.door],
    [at(0.485, 0.42), spots.pond.door],
    [at(0.515, 0.57), spots.fair.door],
    [at(0.36, 0.115), at(0.385, 0.075), spots.mountain.door, at(0.43, 0.012)],
  ];

  const houses = [
    { ...at(0.6, 0.13), s: 0.9, roof: 0 },
    { ...at(0.93, 0.31), s: 1, flip: true, roof: 1 },
    { ...at(0.08, 0.58), s: 1.05, roof: 2 },
    { ...at(0.76, 0.8), s: 1.1, flip: true, roof: 0 },
    { ...at(0.92, 0.95), s: 1.15, roof: 1 },
    { ...at(0.08, 0.98), s: 1.2, flip: true, roof: 2 },
  ];
  const lamps = [at(0.58, 0.95), at(0.44, 0.73), at(0.57, 0.5), at(0.38, 0.24)];

  return { h, top, ph, k, s, at, road, lanes, pond, fair, church, houses, lamps, spots };
}

/** Dense polyline through points (Catmull-Rom). */
export function densify(p: Pt[], per = 12): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < p.length - 1; i++) {
    const p0 = p[Math.max(0, i - 1)], p1 = p[i], p2 = p[i + 1], p3 = p[Math.min(p.length - 1, i + 2)];
    for (let j = 0; j < per; j++) {
      const t = j / per, t2 = t * t, t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) =>
        0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push({ x: f(p0.x, p1.x, p2.x, p3.x), y: f(p0.y, p1.y, p2.y, p3.y) });
    }
  }
  out.push({ ...p[p.length - 1] });
  return out;
}

export function nearestIndex(path: Pt[], p: Pt): number {
  let best = 0, bd = Infinity;
  path.forEach((q, i) => { const d = (q.x - p.x) ** 2 + (q.y - p.y) ** 2; if (d < bd) { bd = d; best = i; } });
  return best;
}

/** Walking route between two doors: door → nearest road point → along the road → nearest road point → door. */
export function routeBetween(road: Pt[], a: Pt, b: Pt): Pt[] {
  const i = nearestIndex(road, a), j = nearestIndex(road, b);
  const mid = i <= j ? road.slice(i, j + 1) : road.slice(j, i + 1).reverse();
  return [a, ...mid, b];
}

export function pathLength(p: Pt[]): number {
  let L = 0;
  for (let i = 1; i < p.length; i++) L += Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y);
  return L;
}

/** Point at distance d along a polyline (+ direction). */
export function pointAt(p: Pt[], d: number): Pt & { dx: number; dy: number } {
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1], b = p[i];
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    if (d <= l || i === p.length - 1) {
      const t = l > 0 ? Math.min(1, Math.max(0, d / l)) : 1;
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, dx: (b.x - a.x) / (l || 1), dy: (b.y - a.y) / (l || 1) };
    }
    d -= l;
  }
  const q = p[p.length - 1];
  return { ...q, dx: 0, dy: 1 };
}
