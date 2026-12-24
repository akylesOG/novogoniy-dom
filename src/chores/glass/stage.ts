import Phaser from 'phaser';
import type { FairPalette } from '../../fair';
import type { Art } from './art';
import type { GlassSave, Order } from './data';
import type { Lathe } from './lathe';
import type { Master } from './master';
import type { Op } from './orn';

/** What a screen of the workshop gets from the scene. */
export interface Host {
  s: Phaser.Scene; art: Art; P: FairPalette; master: Master; lathe: Lathe; sv: GlassSave; order: Order | null; ops: Op[]; rows: { top: number; bottom: number; left: number; right: number }; q: URLSearchParams; speed: number; pos: Record<string, [number, number]>;
  tt(k: string, v?: Record<string, string | number>): string; hint(t: string): void; snd(n: string, v?: number, p?: number): void; buzz(ms: number | number[]): void; go(stage: string): void; put(): void; thumb(id: number): string | null;
}
/** One screen: owns its objects, gets the single finger, dies as a whole. */
export abstract class Stage {
  private own: Phaser.GameObjects.GameObject[] = []; private tw: Phaser.Tweens.Tween[] = []; private ev: Phaser.Time.TimerEvent[] = []; dead = false;
  constructor(protected h: Host) {}
  add<T extends Phaser.GameObjects.GameObject>(o: T): T { this.own.push(o); return o; }
  img(x: number, y: number, k: string, d: number): Phaser.GameObjects.Image { return this.add(this.h.s.add.image(x, y, k).setDepth(d)); }
  tween(c: Phaser.Types.Tweens.TweenBuilderConfig): Phaser.Tweens.Tween { const t = this.h.s.tweens.add(c); this.tw.push(t); return t; }
  after(ms: number, f: () => void): void { this.ev.push(this.h.s.time.delayedCall(ms, () => { if (!this.dead) f(); })); }
  update(_dt: number): void { /* screens that stand still */ }
  down(_x: number, _y: number): void { /* */ } move(_x: number, _y: number): void { /* */ } up(_x: number, _y: number): void { /* */ }
  /** ← inside the screen; true = handled */
  back(): boolean { return false; }
  destroy(): void { this.dead = true; this.tw.forEach((t) => t.remove()); this.ev.forEach((e) => e.remove(false)); this.own.forEach((o) => o.destroy()); this.own = []; }
}
export const ADD = Phaser.BlendModes.ADD, NORMAL = Phaser.BlendModes.NORMAL;
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const near = (a: number, b: number, rate: number, dt: number): number => a + (b - a) * (1 - Math.exp(-rate * dt));
