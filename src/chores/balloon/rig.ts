import Phaser from 'phaser';
import { LOOK_TEX } from '../../core/look';
import type { BalloonLook, Mountain } from '../../mountain';
import { bakeBasket, bakeFlame, bakeSilk, BASKET, SILK } from './art';
import { S } from './sim';

const ADD = Phaser.BlendModes.ADD, B = 0.86;
/** height of the mouth of the silk over the floor of the basket */
export const MOUTH = BASKET.floor * B * 1.0;
/** One balloon: silk, firelight inside it, a flame, a basket that hangs and swings, somebody in it. */
export class Rig {
  readonly silk: Phaser.GameObjects.Image; readonly inner: Phaser.GameObjects.Image; readonly basket: Phaser.GameObjects.Image; private flame: Phaser.GameObjects.Image; private flame2: Phaser.GameObjects.Image; private halo: Phaser.GameObjects.Image; readonly crew: { o: Phaser.GameObjects.Components.Transform & Phaser.GameObjects.GameObject; dx: number; dy: number }[] = []; private g = 0; private z: number;
  constructor(private s: Phaser.Scene, M: Mountain, name: string, look: BalloonLook, readonly k = 1, depth = 100, factor = 1) {
    const q = Math.min(1.1, k * 1.1), t = bakeSilk(M, name, look, S * q), z = (this.z = 1 / q * k); void z; const mk = (key: string, d: number) => s.add.image(0, 0, key).setDepth(d).setScrollFactor(factor);
    this.halo = mk(LOOK_TEX.bloom, depth - 0.5).setTint(0xff9a40).setBlendMode(ADD); this.silk = mk(t.silk, depth).setOrigin(0.5, SILK.mouth / SILK.h); this.inner = mk(t.inner, depth + 0.1).setOrigin(0.5, SILK.mouth / SILK.h).setBlendMode(ADD).setAlpha(0); this.flame2 = mk(bakeFlame(M, s), depth + 0.2).setOrigin(0.5, 0.97).setBlendMode(ADD); this.flame = mk(bakeFlame(M, s), depth + 0.6).setOrigin(0.5, 0.97).setBlendMode(ADD); this.basket = mk(bakeBasket(M, s, 1), depth + 0.5).setOrigin(0.5, 0).setScale(B * k);
  }
  ride(o: Rig['crew'][number]['o'], dx: number, dy: number): void { this.crew.push({ o, dx, dy }); }
  /** (x, y) = floor of the basket; a = swing; fire 0…1; warm 0…1; squash 0…1 */
  put(x: number, y: number, a: number, fire: number, warm: number, squash = 0, night = 1): void {
    const k = this.k, t = this.s.time.now / 1000, my = y - MOUTH * k; this.g += (fire - this.g) * 0.2; const puff = Math.sin(t * 1.1 + x * 0.001) * 0.008 + this.g * 0.018 + (warm - 0.5) * 0.05, e = this.z, sx = e * (1 + puff + squash * 0.09 * Math.cos(t * 16)), sy = e * (1 + puff * 0.6 - squash * 0.08 * Math.cos(t * 16)), tilt = Math.sin(t * 0.6) * 0.012 - a * 0.16;
    const X = x - Math.sin(a) * MOUTH * k * 0.55, Y = my; this.silk.setPosition(X, Y).setScale(sx, sy).setRotation(tilt); const fl = 0.88 + 0.12 * Math.sin(t * 31) * Math.sin(t * 17); this.inner.setPosition(X, Y).setScale(sx, sy).setRotation(tilt).setAlpha(Math.min(1, 0.16 + this.g * 0.84 * fl) * night); this.halo.setPosition(X, Y - 150 * k).setScale(k * (3.4 + this.g * 2.6)).setAlpha((0.1 + this.g * 0.42 * fl) * night);
    this.basket.setPosition(X, Y).setRotation(a); const bx = X - Math.sin(a) * 4 * k, by = Y + 7 * k, f = Math.max(0.1, this.g); this.flame.setPosition(bx, by).setRotation(tilt * 0.6).setScale(k * (0.3 + f * 0.42) * (0.94 + 0.1 * Math.sin(t * 27)), k * (0.12 + f * 0.86) * fl).setAlpha(0.4 + f * 0.6); this.flame2.setPosition(bx, by).setScale(k * (0.6 + f * 0.7), k * (0.2 + f * 1.15) * fl).setAlpha(f * 0.5);
    const c = Math.cos(a), n = Math.sin(a); for (const q of this.crew) { const ly = MOUTH * k + q.dy * k, lx = q.dx * k; (q.o as unknown as Phaser.GameObjects.Image).setPosition(X + lx * c - ly * n, Y + ly * c + lx * n).setRotation(a); }
  }
  /** where the flame burns */
  get fire(): { x: number; y: number } { return { x: this.basket.x, y: this.basket.y }; }
  vis(v: boolean): void { for (const o of [this.silk, this.inner, this.basket, this.flame, this.flame2, this.halo]) o.setVisible(v); }
  destroy(): void { for (const o of [this.silk, this.inner, this.basket, this.flame, this.flame2, this.halo]) o.destroy(); for (const q of this.crew) q.o.destroy(); }
}
