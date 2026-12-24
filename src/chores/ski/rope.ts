/**
 * THE ROPE — the whole pleasure of the game, pure and small. The skier is a pendulum on a rope behind the dog.
 * Thumb down = edges bite: the lean goes where the thumb goes and the swing is damped, precise. Thumb up = flat skis:
 * nothing but momentum, wide lazy swings. Leaning back just as you cross the middle adds up, so a good rider reaches
 * further than any steady lean. Bends throw you to the outside.
 */
export const ROPE = 5.6;
export interface Lean { /** −1…1 */ u: number; held: boolean }
export interface Ground { curve: number; /** 1 snow … 0.3 ice */ grip: number; wind: number; air: boolean }
const W2 = 5.3, PULL = 6.1, LIMIT = 0.86;
export class Rope {
  /** angle from straight behind (+ = right), its speed, and how hard the rope pulls 0…1.4 */
  a = 0; w = 0; tension = 0.4; lean = 0;
  step(dt: number, i: Lean, g: Ground, v: number): void {
    const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n, sp = Math.min(1.25, 0.55 + v / 22);
    for (let k = 0; k < n; k++) {
      this.lean += ((g.air ? 0 : i.u) - this.lean) * Math.min(1, h * 16);
      const over = Math.abs(this.a) - LIMIT, stop = over > 0 ? -Math.sign(this.a) * over * 46 : 0, bite = g.air ? 0.15 : 0.45 + 0.55 * g.grip;
      const damp = g.air ? 0.25 : (i.held ? 2.7 : 0.62) * (0.35 + 0.65 * g.grip) + (over > 0 ? 3 : 0);
      const acc = (-W2 * Math.sin(this.a) * (g.air ? 0.4 : 1) + PULL * this.lean * bite * Math.cos(this.a * 0.6)) * sp - damp * this.w + stop + ((-g.curve * v * v * 5.2 + g.wind) / ROPE);
      this.w += acc * h; this.a += this.w * h; if (Math.abs(this.a) > 1.25) { this.a = Math.sign(this.a) * 1.25; this.w *= -0.2; }
    }
    const want = Math.min(1.4, 0.35 + this.w * this.w * 0.16 + Math.abs(this.a) * 0.5 + Math.abs(this.lean) * 0.25); this.tension += (want - this.tension) * Math.min(1, dt * 9);
  }
  get x(): number { return Math.sin(this.a) * ROPE; }
  get back(): number { return Math.cos(this.a) * ROPE; }
  get vx(): number { return Math.cos(this.a) * this.w * ROPE; }
}
