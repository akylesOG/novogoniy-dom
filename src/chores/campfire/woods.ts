import Phaser from 'phaser';
import { H, W } from '../../core/style';
import { canvas, glassButton, lantern, mix, rgba } from '../../forest';
import { GROUND } from './camp';
import { Bubble, readTime, woodIcon } from './guests';
import { HERBS, IK, item, type Herb } from './items';
import type CampfireScene from './Scene';
import type { Kind } from './sim';
import { addTex, bake } from './tex';

type Find = { what: Kind | Herb; wet: boolean; im: Phaser.GameObjects.Image; snow?: Phaser.GameObjects.Image; taken: boolean };
/** Leaving the light: the camera walks into the dark next door, a lantern in your hand. The fire goes on burning (or not) without you: its glow is at the left edge. */
export class Woods {
  private lay!: (what: Kind | Herb, p: { x: number; y: number }) => void; private spots: { x: number; y: number }[] = []; private herbs: readonly Herb[] = [];
  /** The forest never runs out: whoever comes back finds something under the next tree. */
  private restock(): void { const r = this.s.rnd, more: Kind[] = ['stick', 'log', 'bark', 'stick', 'cone', 'round', 'log', 'stick']; for (let i = 0; this.finds.length < 7 && i < 30; i++) { const p = this.spots[Math.floor(r() * this.spots.length)]; if (this.finds.some((f) => Math.hypot(f.im.x - p.x, f.im.y - p.y) < 50)) continue; this.lay(r() < 0.12 ? this.herbs[Math.floor(r() * this.herbs.length)] : more[Math.floor(r() * more.length)], p); } }
  finds: Find[] = []; bag: Find[] = []; open = false; private hole: Phaser.GameObjects.Image; private lamp: Phaser.GameObjects.Image; private glow: Phaser.GameObjects.Image; private far: Phaser.GameObjects.Image; private all: Phaser.GameObjects.GameObject[] = []; lx = 1080; ly = H * 0.6; private tx = 1080; private ty = H * 0.6; private down: { x: number; y: number } | null = null; private moose?: { a: Phaser.GameObjects.Image; b: Phaser.GameObjects.Image; x: number; y: number; done: boolean }; private bub: Bubble; back: { x: number; y: number }; private sled: { x: number; y: number }; private btn: Phaser.GameObjects.Container;
  constructor(private s: CampfireScene) {
    const P = s.camp.P, r = s.rnd, base = s.ui.bottom; this.sled = { x: 1240, y: base - 30 }; this.back = { x: 850, y: base - 22 };
    const [hv, h] = canvas(512, 512), g = h.createRadialGradient(256, 256, 0, 256, 256, 256); g.addColorStop(0, rgba(P.ink, 0)); g.addColorStop(0.045, rgba(P.ink, 0.05)); g.addColorStop(0.1, rgba(mix(P.ink, 0x0a1840, 0.5), 0.72)); g.addColorStop(0.16, rgba(mix(P.ink, 0x0a1840, 0.4), 0.93)); g.addColorStop(1, rgba(P.ink, 0.95)); h.fillStyle = g; h.fillRect(0, 0, 512, 512);
    this.hole = s.add.image(this.lx, this.ly, addTex(s, 'hole', hv)).setScale(8.4).setDepth(720); this.glow = s.add.image(0, 0, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(0xff9438).setDisplaySize(460, 400).setAlpha(0.34).setDepth(721);
    this.lamp = s.add.image(0, 0, bake(s, 'lamp', 50, 72, (c) => lantern(c, 25, 38, 1.25))).setScale(IK * 1.15).setDepth(760); this.far = s.add.image(724, GROUND + 130, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(0xff7a28).setDisplaySize(360, 760).setDepth(722);
    const sled = s.add.image(this.sled.x, this.sled.y, item(s, 'sled')).setScale(IK * 1.12).setDepth(740); this.bub = new Bubble(s);
    this.btn = glassButton(s, P, this.back.x, this.back.y, '←  ' + s.tr('back'), () => this.leave()).setDepth(1700); this.all = [this.hole, this.glow, this.lamp, this.far, sled, this.btn];
    // what lies about tonight
    const pool: (Kind | Herb)[] = ['stick', 'log', 'stick', 'cone', 'log', 'bark', 'round', 'cone', 'stick', 'bough'], herbs = HERBS.filter((q) => q === 'rowan' || q === 'mint' || s.has(({ currant: 'hare', thyme: 'fox', honey: 'skier' } as Record<string, string>)[q])), list: (Kind | Herb)[] = []; for (let i = 0; i < 8; i++) list.push(pool.splice(Math.floor(r() * pool.length), 1)[0]); list.push(herbs[Math.floor(r() * herbs.length)] as Herb);
    const y0 = GROUND + 66, y1 = this.sled.y - 130, spots = Array.from({ length: 12 }, (_, i) => ({ x: 800 + (i % 4) * 172 + (r() - 0.5) * 60 + (Math.floor(i / 4) % 2) * 26, y: y0 + ((y1 - y0) * (Math.floor(i / 4) + 0.35 + r() * 0.35)) / 3 })); for (let i = spots.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [spots[i], spots[j]] = [spots[j], spots[i]]; }
    this.lay = (what, p) => { const herb = (HERBS as readonly string[]).includes(what), wet = !herb && r() < 0.35, look = Math.floor(r() * 3), x = Math.min(1385, p.x), im = herb ? s.add.image(x, p.y, item(s, what)).setScale(IK) : woodIcon(s, what, look).setPosition(x, p.y).setScale(0.62 * (what === 'log' ? 0.95 : 1)); if (!herb) im.setAngle((r() - 0.5) * 60); im.setDepth(300); const f: Find = { what, wet, im, taken: false }; if (wet) f.snow = s.add.image(x, p.y, im.texture.key, `${what}.${look}.w`).setScale(im.scale).setAngle(im.angle).setDepth(301); this.finds.push(f); this.all.push(im); if (f.snow) this.all.push(f.snow); };
    list.forEach((what, i) => this.lay(what, spots[i])); this.spots = spots.filter((_, i) => i !== 10); this.herbs = herbs;
    if (r() < 0.75 || s.q.get('cfMoose')) { const p = spots[10], x = Phaser.Math.Clamp(p.x, 860, 1300), a = s.add.image(x, p.y, item(s, 'antlers')).setScale(IK * 0.86).setDepth(299).setOrigin(0.5, 0.8), b = s.add.image(x - 10, p.y + 60, item(s, 'moose')).setScale(IK * 0.86, 0).setOrigin(0.5, 1).setDepth(298); this.moose = { a, b, x, y: p.y, done: false }; this.all.push(a, b); }
    this.show(false);
  }
  private show(on: boolean): void { for (const o of this.all) (o as Phaser.GameObjects.Image).setVisible(on); for (const f of this.finds) if (f.taken) { f.im.setVisible(on); f.snow?.setVisible(on); } if (this.moose && !this.moose.done) this.moose.b.setVisible(false); }
  enter(): void { if (this.open || this.bag.length) return; this.open = true; this.restock(); this.show(true); this.s.snd('cf.steps', 0.9); this.lx = 860; this.tx = 1000; this.ly = this.ty = GROUND + 220; this.s.tweens.add({ targets: this.s.cameras.main, scrollX: W, duration: 1100, ease: 'Sine.easeInOut' }); }
  leave(): void { if (!this.open) return; this.open = false; const s = this.s; s.snd('cf.steps', 0.9); s.tweens.add({ targets: s.cameras.main, scrollX: 0, duration: 1100, ease: 'Sine.easeInOut', onComplete: () => { for (const f of this.bag) { s.addStock(f.what, 1, f.wet); f.im.destroy(); f.snow?.destroy(); this.finds.splice(this.finds.indexOf(f), 1); } this.bag = []; this.show(false); } }); }
  pointer(ev: 'down' | 'move' | 'up', x: number, y: number): void {
    if (!this.open) return; if (ev === 'down') this.down = { x, y }; if (ev === 'up') { const near = this.finds.filter((f) => !f.taken).map((f) => ({ f, d: Math.hypot(f.im.x - x, f.im.y - y) })).sort((a, b) => a.d - b.d)[0]; if (this.down && y < this.sled.y - 60) { const m = this.moose; if (near && near.d < 74 && Math.hypot(near.f.im.x - this.lx, near.f.im.y - this.ly) < 260) this.pick(near.f); else if (m && !m.done && Math.hypot(m.x - x, m.y - 30 - y) < 90) this.wakeMoose(); } this.down = null; return; }
    if (this.down && y < this.sled.y - 40) { this.tx = x; this.ty = y; }
  }
  private pick(f: Find): void {
    const s = this.s; if (this.bag.length >= 5) { this.bub.say(s.tr('k.full'), this.sled.x, this.sled.y - 40, 1.6, W); return; } f.taken = true; this.bag.push(f); s.snd('cf.twig', 0.8); const n = this.bag.length - 1, x = this.sled.x - 74 + n * 36, y = this.sled.y - 34 - (n % 2) * 14; for (const o of [f.im, f.snow]) if (o) { o.setDepth(745 + n); s.fx.arcTo(o as never, x, y, 110, 460, () => { if (o === f.im) s.snd('cf.wood', 0.8, 0.9 + n * 0.07); }); s.tweens.add({ targets: o, angle: (n % 2 ? 7 : -7), scale: o.scale * 0.86, duration: 460 }); }
    if (this.bag.length === 5) s.time.delayedCall(1000, () => this.leave());
  }
  private wakeMoose(): void { const m = this.moose!, s = this.s; m.done = true; m.b.setVisible(true); const k = m.b.scaleX; s.tweens.add({ targets: m.b, scaleY: k, duration: 420, ease: 'Back.easeOut' }); s.tweens.add({ targets: m.a, y: m.y - 62, x: m.x + 8, duration: 420, ease: 'Back.easeOut' }); s.snd('cf.gust', 0.4, 0.5); this.bub.say(s.tr('k.moose'), m.x, m.y - 130, 2, W); s.time.delayedCall(2100, () => { this.bub.say(s.tr('k.moose2'), this.lx, this.ly - 40, readTime('Извините…'), W); s.tweens.add({ targets: [m.a, m.b], x: '+=520', duration: 1900, ease: 'Sine.easeIn', onComplete: () => { m.a.setVisible(false); m.b.setVisible(false); } }); }); s.met.moose = true; }
  update(dt: number, light: number): void { if (!this.lamp.visible) return; const k = Math.min(1, dt * 9); this.lx += (this.tx - this.lx) * k; this.ly += (this.ty - this.ly) * k; const t = this.s.time.now / 1000, w = 1 + Math.sin(t * 9) * 0.012 + Math.sin(t * 5.3) * 0.015; this.hole.setPosition(this.lx, this.ly).setScale(8.4 * w); this.glow.setPosition(this.lx, this.ly - 10); this.lamp.setPosition(this.lx, this.ly - 74).setAngle(Phaser.Math.Clamp((this.lx - this.tx) * 0.12, -22, 22)); this.far.setAlpha(Math.min(0.75, light * 0.8)); }
}
