import Phaser from 'phaser';
import { say } from '../../fair';
import { H, W } from '../../core/style';
import { Art, BUST, T } from './art';

/** The master behind his table: breathes, blinks, raises the eyebrow he still has, ducks under the table at the sight of a balloon. */
export class Master {
  c: Phaser.GameObjects.Container; private lids: Phaser.GameObjects.Image[]; private b1: Phaser.GameObjects.Image; private b2: Phaser.GameObjects.Image; private t = 0; private blink = 2; private talk = 0; private quiet = 0; private bub?: Phaser.GameObjects.Container; private y0 = H + 14; private k = 0.86; private duck = 0; private want = 0; brow = 0;
  constructor(private s: Phaser.Scene, private art: Art, private line: (k: string) => string, private snd: (n: string, v?: number, p?: number) => void, private x = 150) {
    const o = (k: string, X: number, Y: number): Phaser.GameObjects.Image => s.add.image(X - BUST.hx, Y - BUST.h, T(k)).setScale(1 / 1.2); const { hx, hy } = BUST; this.lids = [o('lid', hx - 28, hy - 4), o('lid', hx + 28, hy - 4)]; this.b1 = o('brow', hx - 32, hy - 32); this.b2 = o('brow2', hx + 34, hy - 32);
    this.c = s.add.container(x, this.y0, [s.add.image(0, 0, T('master')).setOrigin(0.5, 1).setScale(1 / 1.2), ...this.lids, this.b1, this.b2]).setScale(this.k).setDepth(240).setBlendMode(Phaser.BlendModes.NORMAL); this.lids.forEach((l) => l.setVisible(false));
  }
  /** (x, y) in the world */
  hit(x: number, y: number): boolean { return this.duck < 0.3 && Math.abs(x - this.x) < 110 && y > this.y0 - 250 && y < this.y0; }
  say(key: string, now = false, ms = 1900): boolean { if (this.quiet > 0 && !now) return false; const v = this.line(key).split('|'); this.text(v[Math.floor(Math.random() * v.length)], ms); return true; }
  text(t: string, ms = 1900): void { this.bub?.destroy(); const ms2 = ms + t.length * 26; this.bub = say(this.s, this.art.P, this.x + 150, this.y0 - 178, t, ms2, 1500, [250, W - 6]); this.bub.once('destroy', () => { this.bub = undefined; }); this.talk = Math.min(1.8, 0.4 + t.length * 0.03); this.quiet = 4; this.snd('fw.hm', 0.7, 0.95 + Math.random() * 0.14); }
  hush(): void { this.bub?.destroy(); this.bub = undefined; }
  hide(on: boolean): void { this.want = on ? 1 : 0; }
  update(dt: number): void {
    this.t += dt; this.quiet -= dt; this.talk = Math.max(0, this.talk - dt); this.brow = Math.max(0, this.brow - dt * 0.7); this.duck += (this.want - this.duck) * Math.min(1, dt * 9); this.blink -= dt; if (this.blink < -0.13) this.blink = 1.6 + Math.random() * 3; const shut = this.blink < 0; this.lids.forEach((l) => l.setVisible(shut));
    const say2 = this.talk > 0 ? Math.sin(this.t * 19) : 0; this.c.setScale(this.k, this.k * (1 + Math.sin(this.t * 1.6) * 0.006 + say2 * 0.008)).setAngle(Math.sin(this.t * 0.8) * 0.8 + say2 * 0.7).setPosition(this.x + (this.duck > 0.5 ? Math.sin(this.t * 40) * 2 : 0), this.y0 + this.duck * 190 + (1 - Math.min(1, this.s.cameras.main.scrollY / 520)) * 330); const b = this.brow * 9 + say2 * 2; this.b1.setY(BUST.hy - 32 - BUST.h - b).setAngle(-b); this.b2.setY(BUST.hy - 32 - BUST.h - b * 0.6).setAngle(b * 0.5);
  }
}
