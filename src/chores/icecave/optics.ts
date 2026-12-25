/**
 * LIGHT — pure optics of the ice cave, no Phaser. Honest where it can be felt, generous where fingers would suffer:
 * a ray that comes within reach of a crystal falls into its middle; mirrors obey the law of reflection; a clear wedge can only bend a ray a little;
 * breath makes it frosty and it scatters soft light; a prism fans white into red, green and blue; a heart gathers everything that falls in and sends out the sum;
 * a drop focuses a ray until it is hot; still water is a mirror. Colours are bits: 1 red, 2 green, 4 blue.
 */
export type GemKind = 'mirror' | 'wedge' | 'prism' | 'heart' | 'drop' | 'block';
export interface Gem {
  id: string; k: GemKind; x: number; y: number;
  /** mirror: angle of its normal · wedge: how far it bends the ray · prism, heart: where it sends */
  a: number;
  /** 1 = covered with frost */ fog: number; fogTo: number;
  /** slides along this groove instead of turning */ rail?: [number, number, number, number];
  hidden?: boolean;
  /** filled by trace(): colours inside, direction of the first ray, heat, softness */
  m: number; inA: number; hot: boolean; soft: boolean; lit: boolean;
}
export interface Mass { id: string; p: number[]; k: 'rock' | 'ice' | 'veil'; gone?: boolean; /** 0…1 melted */ melt: number }
export interface Goal { id: string; x: number; y: number; r: number; done?: boolean; /** filled by trace(): colours that reach it, bright / soft / hot */ m: number; bright: boolean; soft: boolean; hot: boolean }
export interface Seg { x0: number; y0: number; x1: number; y1: number; m: number; hot: boolean; soft: boolean; from: string | null; to: string | null; end: 'wall' | 'gem' | 'goal' | 'mass' | 'water' }
export interface World { src: { x: number; y: number; a: number }; gems: Gem[]; masses: Mass[]; goals: Goal[]; box: [number, number, number, number]; water?: number; /** ±1: which way a prism spreads (mirrored rooms) */ turn: number; segs: Seg[] }

export const REACH = 44, FAN = 0.45, BEND = 0.96, CONE = 0.62, MAX_SEGS = 26;
const PI = Math.PI;
export const wrap = (a: number): number => { a = (a + PI) % (2 * PI); return (a < 0 ? a + 2 * PI : a) - PI; };
export const gem = (id: string, k: GemKind, x: number, y: number, a = 0): Gem => ({ id, k, x, y, a, fog: 0, fogTo: 0, m: 0, inA: PI / 2, hot: false, soft: false, lit: false });

/** the ray a gem sends out now (its middle one) */
export function outA(g: Gem): number { return g.k === 'mirror' ? wrap(2 * g.a - g.inA + PI) : g.k === 'wedge' ? wrap(g.inA + g.a) : g.a; }
/** turn a gem so that its light goes to `phi` (continuous in phi) */
export function aim(g: Gem, phi: number): void { if (g.k === 'mirror') g.a = (phi + g.inA - PI) / 2; else if (g.k === 'wedge') g.a = Math.max(-BEND, Math.min(BEND, wrap(phi - g.inA))); else if (g.k !== 'drop' && g.k !== 'block') g.a = phi; }

/** distance along the ray to a polygon, or Infinity */
function toPoly(x: number, y: number, dx: number, dy: number, p: number[]): number {
  let best = Infinity; for (let i = 0; i < p.length; i += 2) { const j = (i + 2) % p.length, ex = p[j] - p[i], ey = p[j + 1] - p[i + 1], k = dx * ey - dy * ex; if (Math.abs(k) < 1e-9) continue; const qx = p[i] - x, qy = p[i + 1] - y, t = (qx * ey - qy * ex) / k, u = (qx * dy - qy * dx) / k; if (t > 1 && u >= 0 && u <= 1 && t < best) best = t; } return best;
}
/** what a ray would be glad to fall into: everything that can catch light */
function targets(w: World, not: string): { id: string; x: number; y: number }[] { const o: { id: string; x: number; y: number }[] = []; for (const g of w.gems) if (!g.hidden && g.id !== not && g.k !== 'block' && g.k !== 'drop') o.push(g); for (const g of w.goals) if (!g.done) o.push(g); return o; }
export function clear(w: World, x: number, y: number, tx: number, ty: number, not: string, to: string): boolean {
  const d = Math.hypot(tx - x, ty - y), dx = (tx - x) / d, dy = (ty - y) / d; for (const m of w.masses) if (!m.gone && toPoly(x, y, dx, dy, m.p) < d - 20) return false;
  for (const g of w.gems) if (!g.hidden && g.id !== not && g.id !== to && g.k !== 'drop') { const t = (g.x - x) * dx + (g.y - y) * dy; if (t > 0 && t < d && Math.abs((g.x - x) * dy - (g.y - y) * dx) < REACH) return false; } return true;
}
/** light likes crystals: a band of the rainbow leans towards one that is close to its way (fully within 0.14, fading out at 0.22) */
function lean(w: World, x: number, y: number, a: number, not: string): number {
  let best = 0.22, off = 0; for (const t of targets(w, not)) { const d = wrap(Math.atan2(t.y - y, t.x - x) - a), e = Math.abs(d); if (e < best && clear(w, x, y, t.x, t.y, not, t.id)) { best = e; off = d; } }
  if (best >= 0.22) return a; const left = best < 0.14 ? 0 : (best - 0.14) * 2.75; return a + Math.sign(off) * (best - Math.min(best, left));
}

interface Ray { x: number; y: number; a: number; m: number; hot: boolean; soft: boolean; from: string | null; n: number }
export function trace(w: World): Seg[] {
  const hearts = w.gems.filter((g) => g.k === 'heart' && !g.hidden), sum = new Map<string, number>(); let segs: Seg[] = [];
  for (let pass = 0; pass < 4; pass++) {
    segs = []; for (const g of w.gems) { g.m = 0; g.lit = g.hot = false; g.soft = true; } for (const g of w.goals) { g.m = 0; g.bright = g.soft = g.hot = false; }
    const q: Ray[] = [{ x: w.src.x, y: w.src.y, a: w.src.a, m: 7, hot: false, soft: false, from: null, n: 0 }]; for (const h of hearts) { const m = sum.get(h.id); if (m) q.push({ x: h.x, y: h.y, a: h.a, m, hot: false, soft: false, from: h.id, n: 2 }); }
    while (q.length && segs.length < MAX_SEGS) walk(w, q.shift()!, q, segs);
    let same = true; for (const h of hearts) if ((sum.get(h.id) ?? 0) !== h.m) { sum.set(h.id, h.m); same = false; } if (same) break;
  }
  return (w.segs = segs);
}
function walk(w: World, r: Ray, q: Ray[], segs: Seg[]): void {
  const dx = Math.cos(r.a), dy = Math.sin(r.a), [L, T, R, B] = w.box; let t = Infinity, end: Seg['end'] = 'wall', hitG: Gem | null = null, hitS: Goal | null = null, hitM: Mass | null = null;
  if (dx > 1e-6) t = Math.min(t, (R - r.x) / dx); if (dx < -1e-6) t = Math.min(t, (L - r.x) / dx); if (dy < -1e-6 && r.from) t = Math.min(t, (T - r.y) / dy);
  if (dy > 1e-6) { const b = ((w.water ?? B) - r.y) / dy; if (b < t) { t = Math.max(0, b); end = w.water ? 'water' : 'wall'; } }
  for (const m of w.masses) if (!m.gone) { const d = toPoly(r.x, r.y, dx, dy, m.p); if (d < t) { t = d; end = 'mass'; hitM = m; } }
  const near = (x: number, y: number, rad: number): number => { const k = (x - r.x) * dx + (y - r.y) * dy; return k > 6 && Math.abs((x - r.x) * dy - (y - r.y) * dx) < rad ? k : Infinity; };
  // a thing that catches light may reach out over a stone edge a little: compare its near rim
  for (const g of w.gems) if (!g.hidden && g.id !== r.from) { const d = near(g.x, g.y, REACH); if (d - 20 < t) { t = d; end = 'gem'; hitG = g; hitM = null; } }
  for (const g of w.goals) if (!g.done) { const d = near(g.x, g.y, g.r); if (d - 20 < t) { t = d; end = 'goal'; hitS = g; hitG = null; hitM = null; } }
  let x = r.x + dx * t, y = r.y + dy * t; if (hitG) { if (hitG.k !== 'drop') { x = hitG.x; y = hitG.y; } /* a drop never deflects: the ray only has to pass through it */ } else if (hitS) { const k = Math.min(0.55, 30 / hitS.r); x = hitS.x + (x - hitS.x) * k; y = hitS.y + (y - hitS.y) * k; }
  segs.push({ x0: r.x, y0: r.y, x1: x, y1: y, m: r.m, hot: r.hot, soft: r.soft, from: r.from, to: hitG?.id ?? hitS?.id ?? hitM?.id ?? null, end });
  if (hitS) { hitS.m |= r.m; if (r.soft) hitS.soft = true; else hitS.bright = true; if (r.hot) hitS.hot = true; return; }
  const n = r.n + 1; if (n > 12) return; const push = (a: number, m = r.m, hot = r.hot, soft = r.soft): void => { q.push({ x, y, a, m, hot, soft, from: hitG?.id ?? 'water', n }); };
  if (end === 'water') { push(-r.a); return; } if (!hitG) return;
  const g = hitG, A = Math.atan2(y - r.y, x - r.x); if (!g.lit) g.inA = A; g.lit = true; g.m |= r.m; if (r.hot) g.hot = true; if (!r.soft) g.soft = false;
  if (g.k === 'mirror') push(wrap(2 * g.a - A + PI)); else if (g.k === 'drop') push(r.a, r.m, true);
  else if (g.k === 'prism') { for (const b of [0, 1, 2]) if (r.m & (1 << b)) push(lean(w, x, y, g.a + (b - 1) * FAN * w.turn, g.id), 1 << b); }
  else if (g.k === 'wedge') {
    const a = A + g.a; if (g.fog < 0.5) { push(a); return; }
    // frost: a soft ray for everyone in the cone, and a few for the walls
    const own: number[] = []; for (const s of targets(w, g.id)) { const d = wrap(Math.atan2(s.y - y, s.x - x) - a); if (Math.abs(d) < CONE && clear(w, x, y, s.x, s.y, g.id, s.id)) own.push(d); }
    for (const d of [-0.5, 0, 0.5]) if (own.every((o) => Math.abs(o - d) > 0.24)) own.push(d); for (const d of own.slice(0, 6)) push(a + d, r.m, false, true);
  }
}
/** where on a groove a sliding gem would meet a ray (0…1), nearest to t */
export function railMeet(w: World, g: Gem, t: number): number {
  const [x0, y0, x1, y1] = g.rail!, rx = x1 - x0, ry = y1 - y0; let best = t, bd = 0.13; for (const s of w.segs) { if (s.from === g.id || s.soft) continue; const sx = s.x1 - s.x0, sy = s.y1 - s.y0, k = rx * sy - ry * sx; if (Math.abs(k) < 1e-6) continue; const qx = s.x0 - x0, qy = s.y0 - y0, u = (qx * sy - qy * sx) / k, v = (qx * ry - qy * rx) / k; if (u >= 0 && u <= 1 && v >= 0.02 && (v <= 0.98 || s.to === g.id) && Math.abs(u - t) < bd) { bd = Math.abs(u - t); best = u; } } return best;
}
/** a direction close to `phi` that hits something worth hitting; `band` rays of a prism are tried one by one */
export function magnet(w: World, g: Gem, phi: number, extra: { id: string; x: number; y: number }[] = []): number {
  let best = 0.11, out = phi; const off = g.k === 'prism' ? [-FAN * w.turn, 0, FAN * w.turn] : [0];
  for (const t of [...targets(w, g.id), ...extra]) for (const im of w.water ? [0, 1] : [0]) { const ty = im ? 2 * w.water! - t.y : t.y, ox = im && true; if (ox && t.y > w.water!) continue; const d0 = Math.hypot(t.x - g.x, ty - g.y), lim = Math.max(0.05, Math.min(0.11, 52 / d0)), A = Math.atan2(ty - g.y, t.x - g.x); if (!im && !clear(w, g.x, g.y, t.x, t.y, g.id, t.id)) continue; for (const o of off) { const d = wrap(A - o - phi); if (Math.abs(d) < lim && Math.abs(d) < best) { best = Math.abs(d); out = phi + d; } } }
  return out;
}
