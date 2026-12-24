import Phaser from 'phaser';
import { say } from '../../fair';
import { W } from '../../core/style';
import { Art, BENCH, BM, SCENE_K, T } from './art';

/** The old master behind the bench: breathes, blinks, follows your hands with his brows, twitches a very large moustache. */
export class Master {
  c: Phaser.GameObjects.Container; private tl: Phaser.GameObjects.Image; private tr: Phaser.GameObjects.Image; private bl: Phaser.GameObjects.Image; private br: Phaser.GameObjects.Image; private lids: Phaser.GameObjects.Image[]; private t = 0; private blink = 2; private talk = 0; private twitch = 0; private bub?: Phaser.GameObjects.Container; private quiet = 0; brow = 0; private y0: number; private heat: Phaser.GameObjects.Image;
  constructor(private s: Phaser.Scene, private art: Art, private tt: (k: string) => string, private snd: (n: string, v?: number, p?: number) => void, x = 372) {
    const { hx, hy } = BM, o = (k: string, X: number, Y: number, ox = 0.5, oy = 0.5): Phaser.GameObjects.Image => s.add.image(X - hx, Y - BM.h, T(k)).setOrigin(ox, oy);
    this.y0 = BENCH + 60 * SCENE_K; this.heat = s.add.image(0, -250, 'glow').setTint(0xff8a30).setBlendMode(Phaser.BlendModes.ADD).setDisplaySize(520, 480).setAlpha(0);
    this.lids = [o('lid', hx - 28, hy - 4), o('lid', hx + 28, hy - 4)]; this.bl = o('brow', hx - 31, hy - 26); this.br = o('brow', hx + 31, hy - 26).setFlipX(true); this.tl = o('tash', hx + 1, hy + 40, 1, 0.35).setFlipX(true); this.tr = o('tash', hx - 1, hy + 40, 0, 0.35);
    this.c = s.add.container(x, this.y0, [s.add.image(0, 0, T('master')).setOrigin(0.5, 1), ...this.lids, this.bl, this.br, this.tl, this.tr, this.heat]).setScale(SCENE_K * 0.94).setDepth(20).setBlendMode(Phaser.BlendModes.NORMAL);
    this.lids.forEach((l) => l.setVisible(false));
  }
  /** where to tap for the moustache */
  hit(x: number, y: number): boolean { const k = this.c.scaleX, fx = this.c.x, fy = this.c.y - (BM.h - BM.hy - 20) * k; return Math.hypot(x - fx, y - fy) < 96 * k; }
  poke(): void { this.twitch = 1; this.say('m.tap', true); }
  /** one of the variants of a line; he does not repeat himself every second */
  say(key: string, now = false, ms = 2100): boolean { if (this.quiet > 0 && !now) return false; const v = this.tt(key).split('|'); this.text(v[Math.floor(Math.random() * v.length)], ms); return true; }
  text(t: string, ms = 2100): void { this.bub?.destroy(); const k = this.c.scaleX, ms2 = ms + t.length * 22; this.bub = say(this.s, this.art.P, this.c.x + 30, this.c.y - (BM.h - 44) * k, t, ms2, 1500, [10, W - 10]); this.bub.once('destroy', () => { this.bub = undefined; }); this.talk = Math.min(1.5, 0.4 + t.length * 0.03); this.quiet = 4.5; this.snd('gl.hm', 0.8, 0.95 + Math.random() * 0.12); }
  hush(): void { this.bub?.destroy(); this.bub = undefined; }
  goto(x: number, y = 0, ms = 520): void { this.s.tweens.add({ targets: this.c, x, y: this.y0 + y, duration: ms, ease: 'Sine.easeInOut' }); }
  update(dt: number, glowK = 0): void {
    this.t += dt; this.quiet -= dt; this.talk = Math.max(0, this.talk - dt); this.twitch = Math.max(0, this.twitch - dt * 1.3); this.blink -= dt; if (this.blink < -0.13) this.blink = 1.8 + Math.random() * 3; const shut = this.blink < 0; this.lids.forEach((l) => l.setVisible(shut));
    const k = SCENE_K * 0.94, a = Math.sin(this.t * 1.5) * 1.6 + (this.talk > 0 ? Math.sin(this.t * 21) * 5 : 0) + this.twitch * Math.sin(this.t * 34) * 16; this.tl.setAngle(a); this.tr.setAngle(-a); const b = this.brow * 6 + (this.talk > 0 ? Math.sin(this.t * 9) * 1.5 : 0); this.bl.setAngle(-b * 1.2).y = BM.hy - 26 - BM.h - b; this.br.setAngle(b * 1.2).y = BM.hy - 26 - BM.h - b; this.c.setScale(k, k * (1 + Math.sin(this.t * 1.5) * 0.004)); this.heat.setAlpha(glowK * 0.5);
  }
}
