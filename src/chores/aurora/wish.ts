import Phaser from 'phaser';
import { H } from '../../core/style';
import { G, HOME, LOST, ROOFS, type Being } from './beings';
import { COLS, lookAt, shapeScore, type Dye, type Shape, type Wish } from './data';
import { N, type Curtain } from './curtain';
import { degAt } from './sky';

/** The shape of a dream, written in stars. Any number of strokes, each a list of x,y. */
export function dream(shape: Shape, b: { x: number; y: number }): number[][] {
  const line = (n: number, f: (t: number) => [number, number]): number[] => Array.from({ length: n }, (_, i) => f(i / (n - 1))).flat(), cx = 360, cy = Math.round(H * 0.42);
  if (shape === 'over') return [line(8, (t) => [30 + t * 270, G - 236 - Math.sin(t * Math.PI) * 26])];
  if (shape === 'flat') return [line(9, (t) => [120 + t * 480, cy])];
  if (shape === 'wave') return [line(17, (t) => [90 + t * 540, cy - Math.sin(t * Math.PI * 4) * 74])];
  if (shape === 'loop') return [line(15, (t) => [cx + (t - 0.5) * 380 + Math.sin(t * Math.PI * 2) * 150, cy + 70 - (1 - Math.cos(t * Math.PI * 2)) * 88])];
  if (shape === 'arch') return [line(11, (t) => [110 + t * 500, cy + 110 - Math.sin(t * Math.PI) * 220])];
  if (shape === 'low') return [line(9, (t) => [300 + t * (ROOFS.x - 300), H * 0.36 + t * t * (G - 96 - H * 0.36)])];
  if (shape === 'path') return [line(12, (t) => [LOST.x + (HOME.x - LOST.x) * t + Math.sin(t * Math.PI) * 60, LOST.y + (HOME.y - 26 - LOST.y) * t])];
  if (shape === 'cross') return [line(8, (t) => [170 + t * 400, cy - 110 + t * 220]), line(8, (t) => [170 + t * 400, cy + 110 - t * 220])];
  return [0, 1, 2].map((k) => line(5, (t) => [b.x - 210 + k * 150 + t * 120, b.y + 170 - Math.sin(t * Math.PI) * 26]));
}
/** how well a curtain answers a dream, 0…1, and what to say if it does not */
export function judge(w: Wish, c: Curtain): { k: number; say: string } {
  const X = c.x, Y = c.y, tint = !w.dye || c.brush === w.dye || c.brush === 'prism', out = (k: number, say: string) => (k >= 1 && !tint ? { k: 0.8, say: 'color' } : { k, say }); if (c.steve) return { k: 0, say: '' };
  if (w.shape === 'over') { let a = 1e9, b = -1e9, hi = 0; for (let i = 0; i < N; i++) if (X[i] < 300) { if (Y[i] > G - 380) { a = Math.min(a, X[i]); b = Math.max(b, X[i]); } else hi++; } return b - a > 110 ? out(1, '') : hi > 8 ? out(0.6, 'lower') : out(0.3, 'over'); }
  if (w.shape === 'low') { let k = 0.2; for (let i = 0; i < N; i++) if (Math.abs(X[i] - ROOFS.x) < 140) k = Math.max(k, Y[i] > G - 225 ? 1 : Y[i] > H * 0.4 ? 0.6 : 0.4); return out(k, 'low'); }
  if (w.shape === 'path') { const a = c.near(LOST.x, LOST.y).d, b = c.near(HOME.x, HOME.y - 20).d; return a < 130 && b < 150 ? out(1, '') : out(a < 130 || b < 150 ? 0.6 : 0.3, 'path'); }
  if (w.shape === 'cross' || w.shape === 'three') return { k: 0.5, say: w.shape };
  const k = shapeScore(w.shape, lookAt(X, Y, N)); return out(k, w.shape);
}
/** the phrase a line sings, at most n notes */
export const phrase = (y: ArrayLike<number>, n = 6): number[] => { const o: number[] = []; for (let i = 0; i < n; i++) o.push(degAt(y[Math.round((i / (n - 1)) * (y.length - 1))])); return o; };

/** stars that light up over a sleeper, and a little comet that draws the dream again and again */
export class DreamStars {
  private pts: number[][] = []; private stars: Phaser.GameObjects.Image[] = []; private lines: Phaser.GameObjects.Image[] = []; private ln = 0; private comet: Phaser.GameObjects.Image; private tail: Phaser.GameObjects.Image[] = []; private a = 0; private want = 0; private run = -1; private n = 0; on = false;
  constructor(s: Phaser.Scene) { for (let i = 0; i < 16; i++) this.lines.push(s.add.image(0, 0, 'px').setOrigin(0, 0.5).setBlendMode(Phaser.BlendModes.ADD).setDepth(-449).setVisible(false)); for (let i = 0; i < 17; i++) this.stars.push(s.add.image(0, 0, 'spark').setBlendMode(Phaser.BlendModes.ADD).setDepth(-448).setVisible(false)); for (let i = 0; i < 9; i++) this.tail.push(s.add.image(0, 0, 'glow').setBlendMode(Phaser.BlendModes.ADD).setDepth(-447).setAlpha(0)); this.comet = s.add.image(0, 0, 'spark').setBlendMode(Phaser.BlendModes.ADD).setDepth(-446).setAlpha(0); }
  show(w: Wish, b: Being, own: Dye[]): number[] {
    this.pts = dream(w.shape, b); this.on = true; this.want = 1; this.a = 0; this.run = 0; const col = w.dye ? COLS[w.dye][0] : 0xf4f8ff, cols = w.shape === 'three' ? own.slice(-3) : []; this.n = 0; this.ln = 0; this.pts.forEach((p, k) => { const q = cols.length ? COLS[cols[k % cols.length]][0] : col; for (let i = 0; i < p.length; i += 2) { if (i && this.ln < 16) { const ax = p[i - 2], ay = p[i - 1]; this.lines[this.ln++].setPosition(ax, ay).setDisplaySize(Math.hypot(p[i] - ax, p[i + 1] - ay), 3).setRotation(Math.atan2(p[i + 1] - ay, p[i] - ax)).setTint(q).setVisible(true); } if (this.n < this.stars.length) this.stars[this.n++].setPosition(p[i], p[i + 1]).setTint(q).setVisible(true); } }); for (let i = this.ln; i < 16; i++) this.lines[i].setVisible(false); for (let i = this.n; i < this.stars.length; i++) this.stars[i].setVisible(false); const y: number[] = []; for (let i = 1; i < this.pts[0].length; i += 2) y.push(this.pts[0][i]); this.comet.setTint(col); this.tail.forEach((t) => t.setTint(w.dye ? COLS[w.dye][1] : 0xbfdcff)); return phrase(y);
  }
  /** does a stroke that starts here begin the dream? */
  starts(x: number, y: number): boolean { return this.on && this.pts.some((p) => Math.hypot(p[0] - x, p[1] - y) < 80 || Math.hypot(p[p.length - 2] - x, p[p.length - 1] - y) < 80); }
  again(): void { this.run = 0; }
  hide(): void { this.on = false; this.want = 0; }
  update(t: number, dt: number, busy: boolean): void {
    this.a += (this.want * (busy ? 0.45 : 1) - this.a) * Math.min(1, dt * 3); for (let i = 0; i < this.ln; i++) this.lines[i].setAlpha(this.a * 0.36); for (let i = 0; i < this.n; i++) this.stars[i].setAlpha(this.a * (0.72 + 0.28 * Math.sin(t * 3 + i * 1.7))).setScale(0.95 + 0.25 * Math.sin(t * 2.3 + i * 2.1));
    if (this.run >= 0 && this.run < 1.25 && this.pts.length) { this.run += dt / (1.5 * Math.max(1, this.pts.length * 0.8)); const at = (r: number): [number, number] => { const z = Math.max(0, Math.min(0.999, r)) * this.pts.length, p = this.pts[Math.floor(z)], m = p.length / 2 - 1, f = (z % 1) * m, i = Math.floor(f), e = f - i; return [p[i * 2] + (p[i * 2 + 2] - p[i * 2]) * e, p[i * 2 + 1] + (p[i * 2 + 3] - p[i * 2 + 1]) * e]; }; const live = this.run < 1 ? 1 : 0, [x, y] = at(this.run); this.comet.setPosition(x, y).setAlpha(this.a * live).setScale(2).setAngle(t * 90); this.tail.forEach((q, i) => { const r = this.run - i * 0.022, [a, b] = at(r); q.setPosition(a, b).setScale(0.62 - i * 0.05).setAlpha(r > 0 && r < 1 ? this.a * (0.62 - i * 0.065) : 0); }); }
    else { this.comet.setAlpha(0); for (const q of this.tail) q.setAlpha(0); }
  }
}
