import Phaser from 'phaser';
import { audio } from '../../core/audio';
import { Q, T, THINGS, type Geo } from './art';
import type { Puppet } from './puppet';

export interface Thing { k: string; im: Phaser.GameObjects.Image; x: number; y: number; vx: number; vy: number; a: number; av: number; rest: boolean; age: number; over: boolean; by: Puppet | null; hot: number }
/** Everything loose on the stage: it bounces on the playboard, can be picked up, thrown at someone, land on a head or tumble into the crowd. */
export class Things {
  list: Thing[] = []; onHit?: (t: Thing, p: Puppet, speed: number) => void; onLost?: (t: Thing) => void;
  constructor(private s: Phaser.Scene, private g: Geo) {}
  add(k: string, x: number, y: number, vx = 0, vy = 0, by: Puppet | null = null): Thing | null { const d = THINGS[k]; if (!d) return null; if (this.list.length > 15) { const o = this.list.find((t) => t.rest && !['fir', 'bald', 'star'].includes(t.k)) ?? this.list[0]; this.remove(o); } const im = this.s.add.image(x, y, T('th.' + k)).setOrigin(0.5, 0.5).setScale(this.g.z / Q).setDepth(50), t: Thing = { k, im, x, y, vx, vy, a: 0, av: vx * 0.008 + (Math.random() - 0.5) * 3, rest: false, age: 0, over: false, by, hot: 0.4 }; this.list.push(t); return t; }
  remove(t: Thing): void { t.im.destroy(); this.list = this.list.filter((q) => q !== t); }
  find(k: string): Thing | undefined { return this.list.find((t) => t.k === k && !t.over); }
  near(x: number, y: number, r: number): Thing | undefined { let b: Thing | undefined, d = r; for (const t of this.list) { if (t.over || t.hot > 0) continue; const q = Math.hypot(t.x - x, (t.y - y) * 0.8); if (q < d) { d = q; b = t; } } return b; }
  private half(t: Thing): number { return THINGS[t.k].h * 0.36 * this.g.z; }
  update(dt: number, cast: Puppet[]): void {
    const g = this.g; for (const t of [...this.list]) {
      t.age += dt; t.hot -= dt; if (t.rest) { t.a += (Math.round(t.a / Math.PI) * Math.PI - t.a) * 0; continue; } t.vy += 1500 * g.z * dt; t.x += t.vx * dt; t.y += t.vy * dt; t.a += t.av * dt;
      if (t.over) { t.im.setPosition(t.x, t.y).setRotation(t.a); if (t.y > g.crowd + 190) { this.onLost?.(t); this.remove(t); } continue; }
      if (t.x < g.L + 34) { t.x = g.L + 34; t.vx = Math.abs(t.vx) * 0.55; } if (t.x > g.R - 34) { t.x = g.R - 34; t.vx = -Math.abs(t.vx) * 0.55; }
      if (!['fir', 'bald', 'gift'].includes(t.k)) for (const p of cast) { if (t.by === p && t.age < (p === cast[0] ? 0.5 : 2.6)) continue; if (p.out) continue; const [hx, hy] = p.body.headAt(0, -66), R = 58 * p.body.z; if (Math.hypot(t.x - hx, t.y - hy) < R + 14) { const sp = Math.hypot(t.vx - p.body.vx, t.vy - p.body.vy); if (sp > 210 && t.hot < 0.36) { this.onHit?.(t, p, sp); if (!this.list.includes(t)) break; t.vx = -t.vx * 0.35 + (t.x - hx) * 3; t.vy = -Math.abs(t.vy) * 0.4 - 120; t.by = p; t.age = 0.2; t.hot = 0.3; } } }
      if (!this.list.includes(t)) continue; const fl = g.edge - this.half(t) * (Math.abs(Math.sin(t.a)) > 0.7 ? 0.5 : 0.8); if (t.y > fl) { const v = t.vy; t.y = fl; if (v > 760 && !['fir', 'bald', 'star', 'gift'].includes(t.k) && Math.random() < 0.3) { t.over = true; t.vy = -330; t.im.setDepth(150); continue; } t.vy = v > 130 ? -v * 0.36 : 0; t.vx *= 0.7; t.av *= 0.5; if (v > 200) audio.play('pp.thud', { volume: Math.min(0.4, v / 2600), pitch: 1.6 }); if (Math.abs(t.vy) < 40 && Math.abs(t.vx) < 26) { t.rest = true; t.im.setDepth(15); const lie = THINGS[t.k].h > 140; t.a = lie ? (Math.sin(t.a) >= 0 ? 1.45 : -1.45) : 0; if (t.k === 'fir' || t.k === 'star' || t.k === 'ball') { t.a = 0; t.y = g.edge - THINGS[t.k].h * 0.42 * g.z; } else t.y = g.edge - (lie ? THINGS[t.k].w * 0.3 : THINGS[t.k].h * 0.32) * g.z; } }
      t.im.setPosition(t.x, t.y).setRotation(t.a);
    }
  }
  clear(): void { for (const t of [...this.list]) this.remove(t); }
}
