/**
 * READING THE HAND — pure. Eight things a glove puppet can "say" by movement alone. Generous on purpose: size and speed do not matter much, character does.
 *   nod   small ups and downs (also a slow bow)   shake  quick side to side      faint  a sudden drop       hide  slowly below the edge
 *   jump  a sudden rise                            dance  wide swaying or a circle whack  a tap             still a held stare
 */
export type Gest = 'nod' | 'shake' | 'faint' | 'hide' | 'jump' | 'dance' | 'whack' | 'still';
export const GESTS: readonly Gest[] = ['nod', 'shake', 'faint', 'hide', 'jump', 'dance', 'whack', 'still'];
interface P { x: number; y: number; t: number }
interface Turn { t: number; amp: number }

export class Hand {
  private s: P[] = []; private tx: Turn[] = []; private ty: Turn[] = []; private ex = { v: 0, d: 0, from: 0 }; private ey = { v: 0, d: 0, from: 0 }; private downAt = 0; private path = 0; private still = 0; private lastA: number | null = null; private spin = 0; private under = 0; private wasUnder = false; private lock: Partial<Record<Gest, number>> = {}; private armed = true; private lastG = -9; private last: Gest | null = null; isDown = false;
  down(x: number, y: number, t: number): void { this.isDown = true; this.downAt = t; this.path = 0; this.still = 0; this.clear(x, y, t); }
  private clear(x: number, y: number, t: number): void { this.s = [{ x, y, t }]; this.tx = []; this.ty = []; this.ex = { v: x, d: 0, from: x }; this.ey = { v: y, d: 0, from: y }; this.spin = 0; this.lastA = null; }
  up(t: number): Gest | null { this.isDown = false; const tap = t - this.downAt < 0.26 && this.path < 26; return tap ? this.fire('whack', t) : null; }
  private fire(g: Gest, t: number): Gest | null { if ((this.lock[g] ?? 0) > t) return null; if (g !== 'whack' && t - this.lastG < 0.32) return null; this.lock[g] = t + (g === 'still' ? 4 : g === 'whack' ? 0.22 : 0.95); if (g === 'jump') this.lock.faint = t + 0.75; if (g === 'faint') { this.lock.jump = t + 0.6; this.lock.hide = t + 1.2; } if (g === 'shake') this.lock.dance = t + 0.9; if (g === 'dance') this.lock.shake = t + 0.5; this.lastG = t; this.last = g; this.tx = []; this.ty = []; this.spin = 0; return g; }
  private extreme(e: { v: number; d: number; from: number }, v: number, out: Turn[], t: number, min: number): void {
    const d = v - e.v; if (e.d === 0) { if (Math.abs(v - e.from) > min) { e.d = Math.sign(v - e.from); e.v = v; } return; }
    if (d * e.d > 0) e.v = v; else if (Math.abs(d) > min) { out.push({ t, amp: Math.abs(e.v - e.from) }); if (out.length > 12) out.shift(); e.from = e.v; e.v = v; e.d = -e.d; }
  }
  /** (x, y) finger in screen units; under = the puppet is hidden below the edge */
  move(x: number, y: number, t: number, under: boolean): Gest | null {
    const p = this.s[this.s.length - 1]; if (!p) { this.clear(x, y, t); return null; } const dx = x - p.x, dy = y - p.y, l = Math.hypot(dx, dy); this.path += l; this.s.push({ x, y, t }); while (this.s.length > 2 && t - this.s[0].t > 0.5) this.s.shift();
    this.extreme(this.ex, x, this.tx, t, 12); this.extreme(this.ey, y, this.ty, t, 11);
    if (l > 5) { const a = Math.atan2(dy, dx); if (this.lastA !== null) { let d = a - this.lastA; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; if (Math.abs(d) < 1.5) this.spin += d; else this.spin *= 0.3; } this.lastA = a; } this.spin *= Math.exp(-(t - p.t) * 0.55);
    // sudden vertical moves: distance covered in the last fifth of a second
    let q = this.s[0]; for (const s of this.s) if (t - s.t > 0.2) q = s; else break; const jy = y - q.y, jx = Math.abs(x - q.x), wide = this.tx.filter((k) => t - k.t < 2.8 && k.amp > 95), fast = this.tx.filter((k) => t - k.t < 0.95 && k.amp > 13), small = this.ty.filter((k) => t - k.t < 1.35 && k.amp > 11 && k.amp < 260);
    const sway = Math.max(0, ...fast.map((k) => k.amp)), bob = Math.max(0, ...small.map((k) => k.amp)); let g: Gest | null = null;
    if (Math.abs(this.spin) > 5.2) g = this.fire('dance', t);
    if (!g && fast.length >= 4 && sway > bob * 0.8) g = this.fire(sway > 190 ? 'dance' : 'shake', t);
    if (!g && small.length >= 3 && bob > sway * 0.9) g = this.fire('nod', t);
    if (!g && wide.length >= 3 && wide[wide.length - 1].t - wide[0].t > 0.55) g = this.fire('dance', t);
    if (!g && Math.abs(jy) > jx * 1.25) { if (jy > 165 && small.length < 2) g = this.fire('faint', t); else if (jy < -150 && small.length < 2) g = this.fire('jump', t); }
    if (!g) g = this.rest(t, under); return g;
  }
  /** call every frame, also when the finger does not move */
  rest(t: number, under: boolean): Gest | null {
    const p = this.s[this.s.length - 1]; if (under && !this.wasUnder) this.under = t; this.wasUnder = under; if (under && t - this.under > 0.28 && this.armed) { this.armed = false; const g = this.fire('hide', t); if (g) return g; this.armed = true; } if (!under) this.armed = true;
    if (!this.isDown || !p) return null; let far = 0; for (const s of this.s) if (t - s.t < 0.3) far = Math.max(far, Math.hypot(s.x - p.x, s.y - p.y)); if (far > 7) this.still = t; if (!this.still) this.still = t; if (t - this.still > 1.5 && !under) { this.still = t; return this.fire('still', t); } return null;
  }
  get recent(): Gest | null { return this.last; }
}
