/**
 * Skating — pure logic (no Phaser): variants by replay count, seeded figures, glide physics, scoring.
 */

export type Variant = 'first' | 'eight' | 'pair' | 'night' | 'hockey';
export type Figure = 'circle' | 'eight' | 'heart' | 'snowflake';
export type GoalKind = 'rings' | 'stars' | 'spin' | 'lanterns' | 'puck';

/** The order new things unlock: 1st play, 2nd, 3rd, 4th, 5th. Later plays mix the unlocked variants by day. */
export const LADDER: Variant[] = ['first', 'eight', 'pair', 'night', 'hockey'];
const FIGURES: Figure[] = ['circle', 'eight', 'heart', 'snowflake'];

export function rng(seed: string): () => number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
  let a = h >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Plan {
  variant: Variant;
  figure: Figure;
  /** true when this variant is shown for the first time (→ «Новое!») */
  isNew: boolean;
  goals: GoalKind[];
  /** weights per goal for the quality score (sum 1) */
  weights: Partial<Record<GoalKind, number>>;
  rings: number;
  stars: number;
  lanterns: number;
  pucks: number;
  spins: number;
  /** game-time cap (s): the chore ends by itself (never fails) */
  cap: number;
}

/** What today's session looks like. `timesDone` = completions before this one. */
export function planFor(timesDone: number, day: string, fast = false, force?: Variant): Plan {
  const r = rng(`skating:${day}:${timesDone}`);
  let variant: Variant;
  let isNew = false;
  if (force && LADDER.includes(force)) variant = force;
  else if (timesDone < LADDER.length) { variant = LADDER[timesDone]; isNew = timesDone > 0; }
  else variant = LADDER[1 + Math.floor(r() * (LADDER.length - 1))];
  const figure: Figure =
    variant === 'first' ? 'circle'
    : variant === 'eight' ? 'eight'
    : variant === 'pair' ? 'heart'
    : variant === 'night' ? 'snowflake'
    : FIGURES[Math.floor(r() * FIGURES.length)];
  // replays after the ladder: any figure (seeded by day)
  const fig = timesDone >= LADDER.length && !force ? FIGURES[Math.floor(r() * FIGURES.length)] : figure;
  const goals: GoalKind[] = ['rings'];
  if (variant === 'night') goals.push('lanterns');
  else if (variant === 'hockey') goals.push('puck');
  else goals.push('stars');
  if (variant !== 'first') goals.push('spin');
  const weights: Partial<Record<GoalKind, number>> =
    goals.length === 2 ? { rings: 0.55, [goals[1]]: 0.45 } : { rings: 0.45, [goals[1]]: 0.35, spin: 0.2 };
  const ringN: Record<Figure, number> = { circle: 8, eight: 10, heart: 10, snowflake: 12 };
  return {
    variant, figure: fig, isNew, goals, weights,
    rings: fast ? 6 : ringN[fig],
    stars: fast ? 3 : variant === 'hockey' ? 0 : 7,
    lanterns: fast ? 3 : 6,
    pucks: fast ? 1 : 3,
    spins: 1,
    cap: fast ? 80 : 150,
  };
}

export interface Pt { x: number; y: number }

/** Unit-space figure path (closed), x,y in [-1, 1], y down. */
export function figurePath(f: Figure, n = 120): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2;
    if (f === 'circle') out.push({ x: Math.sin(t), y: Math.cos(t) });
    else if (f === 'eight') out.push({ x: Math.sin(t), y: Math.sin(2 * t) * 0.62 });
    else if (f === 'heart') {
      const x = 16 * Math.sin(t) ** 3;
      const y = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
      out.push({ x: x / 16, y: (y + 2.5) / 14.5 });
    } else {
      // six-pointed snowflake star: radius alternates 1 / 0.5 smoothly
      const rr = 0.72 + 0.28 * Math.cos(6 * t);
      out.push({ x: Math.sin(t) * rr, y: Math.cos(t) * rr });
    }
  }
  return out;
}

/** Ring positions: `count` points evenly spaced by arc length along the figure, starting nearest to `start`. */
export function ringPoints(f: Figure, count: number, map: (p: Pt) => Pt, start: Pt): Pt[] {
  const path = figurePath(f, 240).map(map);
  const seg: number[] = [0];
  for (let i = 1; i <= path.length; i++) {
    const a = path[i - 1], b = path[i % path.length];
    seg.push(seg[i - 1] + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const total = seg[seg.length - 1];
  // start index nearest to the skater
  let i0 = 0, bd = Infinity;
  path.forEach((p, i) => { const d = (p.x - start.x) ** 2 + (p.y - start.y) ** 2; if (d < bd) { bd = d; i0 = i; } });
  const s0 = seg[i0];
  const out: Pt[] = [];
  for (let k = 0; k < count; k++) {
    const target = (s0 + (k / count) * total) % total;
    let j = 1;
    while (j < seg.length - 1 && seg[j] < target) j++;
    const a = path[(j - 1) % path.length], b = path[j % path.length];
    const t = (target - seg[j - 1]) / Math.max(1e-6, seg[j] - seg[j - 1]);
    out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  }
  return out;
}

// ─────────────────────────── glide physics ───────────────────────────

export const PHYS = {
  ACC: 340,        // push-off acceleration while the finger is down
  MAX: 400,        // top speed
  FRICTION: 0.32,  // per second, exponential — ice is slippery
  TURN: 2.4,       // rad/s at top speed (more when slow)
  YK: 0.86,        // vertical squash (perspective)
  BOUNCE: 0.55,    // speed kept after bumping the snowy bank
  STEP: 1 / 120,
} as const;

export interface Skater { x: number; y: number; heading: number; speed: number; turn: number }
export interface Ellipse { cx: number; cy: number; rx: number; ry: number }
export interface StepInput { down: boolean; tx: number; ty: number }

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** One fixed physics step. Returns true if the skater bumped the bank. */
export function stepSkater(s: Skater, dt: number, inp: StepInput, ice: Ellipse, slow = 1): boolean {
  let turn = 0;
  if (inp.down) {
    const dx = inp.tx - s.x, dy = (inp.ty - s.y) / PHYS.YK;
    const dist = Math.hypot(dx, dy);
    if (dist > 14) {
      const want = Math.atan2(dy, dx);
      const diff = wrap(want - s.heading);
      const rate = PHYS.TURN + 3.2 * (1 - Math.min(1, s.speed / PHYS.MAX));
      turn = Math.max(-rate * dt, Math.min(rate * dt, diff));
      s.heading = wrap(s.heading + turn);
      // speed up, but ease off when the finger is close (so you can steer through a ring)
      const aligned = Math.max(0.25, Math.cos(diff));
      const target = Math.min(PHYS.MAX, 90 + dist * 2.1) * slow;
      if (s.speed < target) s.speed = Math.min(target, s.speed + PHYS.ACC * aligned * dt);
      else s.speed += (target - s.speed) * Math.min(1, 1.6 * dt);
    } else s.speed *= Math.exp(-PHYS.FRICTION * 3 * dt);
  } else {
    s.speed *= Math.exp(-PHYS.FRICTION * dt);
    if (s.speed < 4) s.speed = 0;
  }
  s.turn = dt > 0 ? turn / dt : 0;
  s.x += Math.cos(s.heading) * s.speed * dt;
  s.y += Math.sin(s.heading) * s.speed * dt * PHYS.YK;
  // the snowy bank: soft bounce back onto the ice
  const ex = (s.x - ice.cx) / ice.rx, ey = (s.y - ice.cy) / ice.ry;
  const e = Math.hypot(ex, ey);
  if (e > 1) {
    const nx = ex / e, ny = ey / e;
    s.x = ice.cx + nx * ice.rx * 0.995;
    s.y = ice.cy + ny * ice.ry * 0.995;
    // reflect the heading about the (scaled) normal
    const gx = nx / ice.rx, gy = ny / ice.ry, gl = Math.hypot(gx, gy);
    const mx = gx / gl, my = gy / gl;
    const vx = Math.cos(s.heading), vy = Math.sin(s.heading);
    const dot = vx * mx + vy * my;
    if (dot > 0) s.heading = Math.atan2(vy - 2 * dot * my, vx - 2 * dot * mx);
    s.speed *= PHYS.BOUNCE;
    return true;
  }
  return false;
}

export function inEllipse(p: Pt, e: Ellipse, k = 1): boolean {
  return ((p.x - e.cx) / (e.rx * k)) ** 2 + ((p.y - e.cy) / (e.ry * k)) ** 2 <= 1;
}

/** Quality 0..1 from goal progress (each 0..1) and plan weights. */
export function qualityOf(plan: Plan, progress: Partial<Record<GoalKind, number>>): number {
  let q = 0;
  for (const g of plan.goals) q += (plan.weights[g] ?? 0) * Math.max(0, Math.min(1, progress[g] ?? 0));
  return Math.max(0, Math.min(1, q));
}

export function starsOf(q: number): 1 | 2 | 3 {
  return q >= 0.9 ? 3 : q >= 0.55 ? 2 : 1;
}
