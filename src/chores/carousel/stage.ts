import Phaser from 'phaser';
import type { FairPalette } from '../../fair';
import type { Art } from './art';
import type { CarouselSave } from './state';

export type Snd = (n: string, v?: number, p?: number, pan?: number) => void;
/** What a screen gets from the scene. */
export interface Host {
  s: Phaser.Scene; art: Art; P: FairPalette; sv: CarouselSave; rows: { top: number; bottom: number; left: number; right: number }; q: URLSearchParams; pos: Record<string, [number, number]>;
  tt(k: string, v?: Record<string, string | number>): string; hint(t: string): void; snd: Snd; buzz(ms: number | number[]): void; go(stage: string, arg?: string | number): void; put(): void; /** the visit was worth this much (0…1) */ earn(q: number): void;
}
/** One screen: owns its objects, gets the single finger, dies as a whole. */
export abstract class Stage {
  private own: Phaser.GameObjects.GameObject[] = []; private tw: Phaser.Tweens.Tween[] = []; private ev: Phaser.Time.TimerEvent[] = []; dead = false;
  constructor(protected h: Host) {}
  add<T extends Phaser.GameObjects.GameObject>(o: T): T { this.own.push(o); return o; }
  img(x: number, y: number, k: string, d: number): Phaser.GameObjects.Image { return this.add(this.h.s.add.image(x, y, k).setDepth(d)); }
  text(x: number, y: number, t: string, size: number, d: number, col = '#fff1d6', w = 560): Phaser.GameObjects.Text { return this.add(this.h.s.add.text(x, y, t, { fontFamily: '"Nunito", system-ui, sans-serif', fontSize: `${size}px`, fontStyle: 'bold', color: col, align: 'center', wordWrap: { width: w }, lineSpacing: 2 }).setOrigin(0.5).setDepth(d)); }
  tween(c: Phaser.Types.Tweens.TweenBuilderConfig): Phaser.Tweens.Tween { const t = this.h.s.tweens.add(c); this.tw.push(t); return t; }
  after(ms: number, f: () => void): void { this.ev.push(this.h.s.time.delayedCall(ms, () => { if (!this.dead) f(); })); }
  update(_dt: number): void { /* screens that stand still */ }
  down(_x: number, _y: number): void { /* */ } move(_x: number, _y: number): void { /* */ } up(_x: number, _y: number): void { /* */ }
  /** ← inside the screen; true = handled */
  back(): boolean { return false; }
  destroy(): void { this.dead = true; this.tw.forEach((t) => t.remove()); this.ev.forEach((e) => e.remove(false)); this.own.forEach((o) => o.destroy()); this.own = []; }
}
export const ADD = Phaser.BlendModes.ADD, NORMAL = Phaser.BlendModes.NORMAL, TAU = Math.PI * 2;
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const near = (a: number, b: number, rate: number, dt: number): number => a + (b - a) * (1 - Math.exp(-rate * dt));
export const wrap = (a: number): number => Phaser.Math.Angle.Wrap(a);
