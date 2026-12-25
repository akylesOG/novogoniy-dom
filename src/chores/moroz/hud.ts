import Phaser from 'phaser';
import { FONT_UI, H, hex, FOCAL } from '../../core/style';
import { type FairPalette } from '../../fair';
import { TONE, frostAtlas } from './art';
import type { Kind } from './sim';

const N = Phaser.BlendModes.NORMAL, X0 = 262, BW = 402;
/** Below: the crystal of magic with the thrifty mark and the medallions of frost. Above on the right: a clock that walks to midnight. */
export class Hud {
  readonly box: Phaser.GameObjects.Container; readonly bar: number; private g: Phaser.GameObjects.Graphics; private flake: Phaser.GameObjects.Image; private shown = 1; private last = -1; private meds: { k: Kind; x: number; y: number; c: Phaser.GameObjects.Container; ring: Phaser.GameObjects.Graphics }[] = []; private clock: Phaser.GameObjects.Graphics; private at = -1; private wasOk = true; kind: Kind = 'ice';
  constructor(private s: Phaser.Scene, private P: FairPalette, bottom: number, private cx: number, private cy: number, onKind: (k: Kind) => void, kinds: Kind[]) {
    this.bar = Math.min(bottom - 14, H - 62); this.box = s.add.container(0, 0).setBlendMode(N).setScrollFactor(0).setDepth(1900); this.g = s.add.graphics(); this.flake = s.add.image(0, this.bar - 23, frostAtlas(s), 'flower').setScale(0.2); this.clock = s.add.graphics(); this.box.add([this.g, this.flake, this.clock]);
    if (kinds.length > 1) kinds.forEach((k, i) => { const n = kinds.length, x = 664 - (n - 1 - i) * 108 - 8, y = this.bar - 84, g = s.add.graphics(), ring = s.add.graphics(), t = TONE[k]; g.fillStyle(P.ink, 0.45).fillCircle(0, 4, 47).fillStyle(0x261a4c, 0.95).fillCircle(0, 0, 45).fillStyle(t.deep, 0.55).fillCircle(0, 0, 38); ring.lineStyle(5, P.goldLit, 1).strokeCircle(0, 0, 46); const im = s.add.image(0, 24, frostAtlas(s), `${k}.f1`).setOrigin(0.5, 100 / 104).setScale(0.36), a = s.add.image(-14, 22, frostAtlas(s), `${k}.f3`).setOrigin(0.5, 100 / 104).setScale(0.22).setAngle(-32), b = s.add.image(14, 22, frostAtlas(s), `${k}.f4`).setOrigin(0.5, 100 / 104).setScale(0.22).setAngle(32), sh = s.add.image(0, 25, frostAtlas(s), `${k}.s1`).setScale(0.56, 0.4), c = s.add.container(x, y, [g, a, b, im, sh, ring]).setBlendMode(N).setScrollFactor(0).setDepth(1901).setSize(104, 100).setInteractive(); c.on('pointerdown', (_p: unknown, _x: unknown, _y: unknown, e: Phaser.Types.Input.EventData) => { e.stopPropagation(); this.pick(k); onKind(k); }); this.meds.push({ k, x, y, c, ring }); });
    this.pick(kinds[0]);
  }
  pick(k: Kind): void { this.kind = k; for (const m of this.meds) { const on = m.k === k; m.ring.setAlpha(on ? 1 : 0.25); this.s.tweens.add({ targets: m.c, scale: on ? 1.08 : 0.9, duration: 220, ease: 'Back.easeOut' }); } this.last = -1; }
  update(magic: number, total: number, par: number, low: number): void {
    const want = total ? magic / total : 0; this.shown += (want - this.shown) * 0.2; const v = Math.round(this.shown * 400) / 400, ok = total - low <= par; if (v === this.last) return; this.last = v; const g = this.g, y = this.bar, t = TONE[this.kind], w = Math.max(0, BW * v); g.clear();
    g.fillStyle(this.P.ink, 0.5).fillRoundedRect(X0 - 7, y - 18, BW + 14, 44, 22).fillStyle(0x261a4c, 1).fillRoundedRect(X0 - 7, y - 22, BW + 14, 44, 22).lineStyle(3, this.P.gold, 1).strokeRoundedRect(X0 - 7, y - 22, BW + 14, 44, 22);
    if (w > 16) { g.fillStyle(t.deep, 1).fillRoundedRect(X0, y - 14, w, 28, 13).fillStyle(t.mid, 1).fillRoundedRect(X0 + 2, y - 12, w - 4, 15, 8).fillStyle(t.lit, 0.85).fillRoundedRect(X0 + 7, y - 9, Math.max(4, w - 14), 4, 2); for (let x = X0 + 22; x < X0 + w - 8; x += 24) g.fillStyle(t.lit, 0.22).fillTriangle(x, y + 12, x + 9, y - 10, x + 13, y + 12); }
    this.flake.setVisible(par > 0); if (par > 0 && this.wasOk && !ok) { this.s.tweens.add({ targets: this.flake, scale: 0.42, yoyo: true, repeat: 1, duration: 200 }); } this.wasOk = ok; if (par > 0) { const px = X0 + BW * (1 - par / total); g.lineStyle(3, ok ? this.P.goldLit : 0x8a80b0, 1).lineBetween(px, y - 22, px, y + 22); this.flake.setPosition(px, y - 24).setTint(ok ? 0xffffff : 0x8a80b0).setAlpha(ok ? 1 : 0.7); }
  }
  /** 0 = nine in the evening … 1 = midnight */
  time(k: number, instant = false): void { if (this.at < 0 || instant) { this.at = k; this.face(k); return; } const o = { k: this.at }; this.at = k; this.s.tweens.add({ targets: o, k, duration: 900, ease: 'Cubic.easeInOut', onUpdate: () => this.face(o.k) }); }
  private face(k: number): void { const g = this.clock, x = this.cx, y = this.cy, h = 9 + 3 * k, a = (q: number) => q * Math.PI * 2 - Math.PI / 2; g.clear().fillStyle(this.P.ink, 0.4).fillCircle(x, y + 4, 39).fillStyle(this.P.gold, 1).fillCircle(x, y, 38).fillStyle(0xfff3dc, 1).fillCircle(x, y, 32); for (let i = 0; i < 12; i++) g.fillStyle(i ? this.P.goldDeep : this.P.red, 1).fillCircle(x + Math.cos(a(i / 12)) * 26, y + Math.sin(a(i / 12)) * 26, i % 3 ? 1.8 : 3); g.lineStyle(5, 0x4a1a28, 1).lineBetween(x, y, x + Math.cos(a(h / 12)) * 14, y + Math.sin(a(h / 12)) * 14).lineStyle(3.5, this.P.red, 1).lineBetween(x, y, x + Math.cos(a(h % 1)) * 23, y + Math.sin(a(h % 1)) * 23).fillStyle(this.P.gold, 1).fillCircle(x, y, 4); }
  hit(x: number, y: number): boolean { return this.meds.some((m) => Math.hypot(m.x - x, m.y - y) < 54); }
  dismiss(): void { this.s.tweens.add({ targets: [this.box, ...this.meds.map((m) => m.c)], alpha: 0, duration: 250 }); }
}
export const text = (s: Phaser.Scene, x: number, y: number, str: string, size: number, color = '#fff1d6', wrap = 560): Phaser.GameObjects.Text => s.add.text(x, y, str, { fontFamily: FONT_UI, fontSize: `${size}px`, fontStyle: 'bold', color, align: 'center', wordWrap: { width: wrap }, lineSpacing: 2, stroke: hex(FOCAL.ink), strokeThickness: 3 }).setOrigin(0.5);
