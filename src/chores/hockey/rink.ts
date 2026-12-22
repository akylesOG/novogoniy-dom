/** Pure hockey rules: geometry, difficulty by replays, puck physics, stars. */
import { H, W } from '../../core/style';

export const SHOTS = 6;
export const CLEAR_GOAL = 0.85;

export interface Rink {
  x: number; y: number; w: number; h: number;
  /** goal line y and mouth x-range */
  gy: number; gx1: number; gx2: number;
  puckY: number;
}

export function rinkFor(): Rink {
  const y = Math.round(H * 0.31), b = Math.round(H * 0.82);
  return { x: 44, y, w: W - 88, h: b - y, gy: y + 64, gx1: 236, gx2: 484, puckY: b - 100 };
}

export interface Plan { goalieSpeed: number; goalieRange: number; dog: boolean; timesDone: number }

export function planFor(timesDone: number): Plan {
  const n = Math.max(0, Math.min(6, timesDone));
  return { goalieSpeed: 1.1 + n * 0.18, goalieRange: 74, dog: n >= 2, timesDone };
}

export const goalieX = (p: Plan, gt: number) => 360 + p.goalieRange * Math.sin(gt * p.goalieSpeed);
export const dogX = (p: Plan, gt: number) => 360 + 98 * Math.sin(gt * p.goalieSpeed * 0.8 + 2.2);

export interface Puck { x: number; y: number; vx: number; vy: number; saved: boolean; scored: boolean }
export type Hit = 'goalie' | 'dog' | 'post' | 'wall' | null;

export const FRICTION = 0.9;
export const goalieY = (r: Rink) => r.gy + 52;
export const dogY = (r: Rink) => r.gy + 118;

/** One physics step. Returns what (if anything) it bounced off. */
export function stepPuck(p: Puck, dt: number, r: Rink, plan: Plan, gt: number): Hit {
  p.x += p.vx * dt; p.y += p.vy * dt;
  const f = Math.exp(-(FRICTION + (p.vx * p.vx + p.vy * p.vy < 22500 ? 2.2 : 0)) * dt); p.vx *= f; p.vy *= f;
  let hit: Hit = null;
  const L = r.x + 16, R = r.x + r.w - 16, B = r.y + r.h - 16, T = r.y + 10;
  if (p.x < L) { p.x = L; p.vx = Math.abs(p.vx) * 0.8; hit = 'wall'; }
  if (p.x > R) { p.x = R; p.vx = -Math.abs(p.vx) * 0.8; hit = 'wall'; }
  if (p.y > B) { p.y = B; p.vy = -Math.abs(p.vy) * 0.8; hit = 'wall'; }
  if (p.y < T) { p.y = T; p.vy = Math.abs(p.vy) * 0.8; hit = 'wall'; }
  // goal posts
  for (const px of [r.gx1, r.gx2]) {
    if (Math.abs(p.x - px) < 12 && p.y < r.gy + 14 && p.y > r.gy - 30) {
      p.vx = (p.x < px ? -1 : 1) * Math.abs(p.vx || 60) * 0.8; p.vy = Math.abs(p.vy) * 0.6; p.y = r.gy + 15; hit = 'post';
    }
  }
  if (!p.saved && !p.scored && p.vy < 0) {
    const gxp = goalieX(plan, gt);
    if (Math.abs(p.x - gxp) < 46 && p.y < goalieY(r) + 8 && p.y > goalieY(r) - 52) {
      p.saved = true; p.vy = Math.abs(p.vy) * 0.55; p.vx += (p.x - gxp) * 5; p.y = goalieY(r) + 10; hit = 'goalie';
    } else if (plan.dog && Math.abs(p.x - dogX(plan, gt)) < 40 && p.y < dogY(r) + 6 && p.y > dogY(r) - 30) {
      p.saved = true; p.vy = Math.abs(p.vy) * 0.55; p.vx += (p.x - dogX(plan, gt)) * 5; p.y = dogY(r) + 8; hit = 'dog';
    }
  }
  if (!p.saved && !p.scored && p.y <= r.gy && p.x > r.gx1 + 8 && p.x < r.gx2 - 8) p.scored = true;
  return hit;
}

export const starsOf = (q: number): 1 | 2 | 3 => (q >= 0.8 ? 3 : q >= 0.45 ? 2 : 1);
