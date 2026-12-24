import Phaser from 'phaser';
import { say, type FairPalette } from '../../fair';
import type { Art } from './art';
import type { Save, Wish } from './data';
import type { Design } from './data';
import type { Master } from './master';
import type { Sky } from './sky';

/** What a screen gets from the scene. */
export interface Host {
  s: Phaser.Scene; art: Art; P: FairPalette; sky: Sky; master: Master; sv: Save; wish: Wish | null; rows: { top: number; bottom: number; left: number; right: number }; q: URLSearchParams; pos: Record<string, [number, number]>; night: boolean;
  tt(k: string, v?: Record<string, string | number>): string; line(k: string): string; hint(t: string): void; snd(n: string, v?: number, p?: number, pan?: number): void; buzz(ms: number | number[]): void; go(stage: string): void; put(): void; photo(d: Design): string; tilt(down: boolean, done?: () => void, ms?: number): void; judge(d: Design, q: number): { fresh: boolean; gift?: string }; showDone(score: number): { night: boolean };
}
/** One screen: owns its objects, gets the single finger (in screen units), dies as a whole. */
export abstract class Stage {
  private own: Phaser.GameObjects.GameObject[] = []; private tw: Phaser.Tweens.Tween[] = []; private ev: Phaser.Time.TimerEvent[] = []; dead = false;
  constructor(protected h: Host) {}
  add<T extends Phaser.GameObjects.GameObject>(o: T): T { this.own.push(o); return o; }
  img(x: number, y: number, k: string, d: number, f?: string): Phaser.GameObjects.Image { return this.add(this.h.s.add.image(x, y, k, f).setDepth(d)); }
  tween(c: Phaser.Types.Tweens.TweenBuilderConfig): Phaser.Tweens.Tween { const t = this.h.s.tweens.add(c); this.tw.push(t); return t; }
  after(ms: number, f: () => void): void { this.ev.push(this.h.s.time.delayedCall(ms, () => { if (!this.dead) f(); })); }
  bubble(x: number, y: number, t: string, ms = 2200): void { this.add(say(this.h.s, this.h.P, x, y, t, ms + t.length * 24, 1500, [6, 714])); }
  update(_dt: number): void { /* */ }
  down(_x: number, _y: number): void { /* */ } move(_x: number, _y: number): void { /* */ } up(_x: number, _y: number): void { /* */ }
  /** ← inside the screen; true = handled */
  back(): boolean { return false; }
  destroy(): void { this.dead = true; this.tw.forEach((t) => t.remove()); this.ev.forEach((e) => e.remove(false)); this.own.forEach((o) => { if (o.active) o.destroy(); }); this.own = []; }
}
export const ADD = Phaser.BlendModes.ADD, NORMAL = Phaser.BlendModes.NORMAL;
