import Phaser from 'phaser';
import { audio } from '../core/audio';
import { FONT_UI } from '../core/style';
import { mix, rng } from '../forest/paint';
import type { MountainPalette } from './palette';

type Box = Phaser.GameObjects.Container & { w: number };
const N = Phaser.BlendModes.NORMAL, INK = 0x0b1a44;
/** snow lying along the top edge of a plate */
function cap(g: Phaser.GameObjects.Graphics, w: number, h: number, r: number, k: number, seed: number): void { const q = rng(seed), n = Math.max(4, Math.round((w - r) / (11 * k))); g.fillStyle(0xa8c4f0, 1); for (let i = 0; i <= n; i++) { const t = i / n, x = -w / 2 + r * 0.55 + t * (w - r * 1.1), z = (3.2 + q() * 3.4) * k * (0.6 + Math.sin(t * Math.PI) * 0.5); g.fillEllipse(x, -h / 2 + 2, 15 * k, z * 2 + 2); } g.fillStyle(0xf4faff, 1); const p = rng(seed); for (let i = 0; i <= n; i++) { const t = i / n, x = -w / 2 + r * 0.55 + t * (w - r * 1.1), z = (3.2 + p() * 3.4) * k * (0.6 + Math.sin(t * Math.PI) * 0.5); g.fillEllipse(x, -h / 2 + 0.4, 14.4 * k, z * 2); } }
/** A plate of dark ice with snow lying on it. `quiet` = no snow, thinner. `warm` = lit from inside like a window (the one thing to press). */
export function iceLabel(scene: Phaser.Scene, P: MountainPalette, x: number, y: number, text: string, o: { size?: number; quiet?: boolean; warm?: boolean; minW?: number } = {}): Box {
  const size = o.size ?? 27, t = scene.add.text(0, 0, text, { fontFamily: FONT_UI, fontSize: `${size}px`, fontStyle: 'bold', color: o.warm ? '#3a1c10' : '#eef7ff', align: 'center' }).setOrigin(0.5), h = Math.max(size * 1.86, t.height + size * 0.66), w = Math.max(o.minW ?? 0, t.width + size * 1.8), r = h * 0.44, g = scene.add.graphics(), body = o.warm ? 0xffb648 : mix(INK, P.iceDeep, 0.35);
  g.fillStyle(0x040a22, 0.38).fillRoundedRect(-w / 2 + 1, -h / 2 + 6, w, h, r).fillStyle(body, o.quiet ? 0.72 : 0.94).fillRoundedRect(-w / 2, -h / 2, w, h, r).fillStyle(o.warm ? 0xffe08a : P.iceBody, o.warm ? 0.85 : o.quiet ? 0.12 : 0.3).fillRoundedRect(-w / 2 + 3, -h / 2 + 3, w - 6, h * 0.5, { tl: r - 3, tr: r - 3, bl: h * 0.2, br: h * 0.2 }).lineStyle(2, o.warm ? 0xfff2c8 : 0x9fdcff, o.quiet ? 0.45 : 0.85).strokeRoundedRect(-w / 2, -h / 2, w, h, r);
  if (!o.quiet) cap(g, w, h, r, size / 27, text.length * 7 + 3); const c = scene.add.container(x, y, [g, t]).setBlendMode(N) as Box; c.w = w; return c;
}
/** Card for choosers and results. Graphics centred at (x, y). */
export function icePanel(scene: Phaser.Scene, P: MountainPalette, x: number, y: number, w: number, h: number): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics({ x, y }), L = -w / 2, T = -h / 2; g.fillStyle(0x040a22, 0.45).fillRoundedRect(L + 2, T + 10, w, h, 36).fillStyle(mix(INK, P.iceDeep, 0.25), 0.95).fillRoundedRect(L, T, w, h, 36).fillGradientStyle(P.iceBody, P.iceBody, P.iceBody, P.iceBody, 0.24, 0.24, 0, 0).fillRect(L + 26, T + 4, w - 52, h * 0.4).lineStyle(2.5, 0x9fdcff, 0.85).strokeRoundedRect(L, T, w, h, 36).lineStyle(1.2, 0xffffff, 0.22).strokeRoundedRect(L + 8, T + 8, w - 16, h - 16, 29); cap(g, w, h, 40, 1.7, 11); return g;
}
/** Button, at least 92 high to the finger. Warm by default: like everything people brought to the mountain, it glows. */
export function iceButton(scene: Phaser.Scene, P: MountainPalette, x: number, y: number, text: string, onTap: () => void, o: { size?: number; quiet?: boolean; warm?: boolean; minW?: number } = {}): Box {
  const c = iceLabel(scene, P, x, y, text, { size: 32, minW: 180, warm: !o.quiet, ...o }).setDepth(2000) as Box; c.setSize(Math.max(c.w, 120), 96).setInteractive({ useHandCursor: true });
  c.on('pointerdown', () => c.setScale(0.95)).on('pointerout', () => c.setScale(1)).on('pointerup', () => { audio.play('tap'); scene.tweens.add({ targets: c, scale: 1, duration: 220, ease: 'Back.easeOut' }); onTap(); }); return c;
}
/** Breath in the frosty air: a pale cloud with words. (x, y) = the mouth, world coordinates. Goes away by itself. */
export function breathe(scene: Phaser.Scene, x: number, y: number, text: string, ms = 2000, depth = 1400, clampTo: [number, number] = [0, 720]): Phaser.GameObjects.Container {
  const t = scene.add.text(0, 0, text, { fontFamily: FONT_UI, fontSize: '26px', fontStyle: 'bold', color: '#1c2c5e', align: 'center', wordWrap: { width: 420 }, lineSpacing: 2 }).setOrigin(0.5), w = t.width + 44, h = t.height + 26, X = Phaser.Math.Clamp(x, clampTo[0] + w / 2 + 12, clampTo[1] - w / 2 - 12), g = scene.add.graphics(), tail = Phaser.Math.Clamp(x - X, -w / 2 + 30, w / 2 - 30);
  g.fillStyle(0x0a1438, 0.28).fillRoundedRect(-w / 2 + 1, -h / 2 + 5, w, h, 24).fillStyle(0xf4f9ff, 0.97).fillRoundedRect(-w / 2, -h / 2, w, h, 24).fillCircle(tail, h / 2 + 5, 9).fillCircle(tail * 1 + 5, h / 2 + 19, 5); const c = scene.add.container(X, y - h / 2 - 28, [g, t]).setBlendMode(N).setDepth(depth).setScale(0.6).setAlpha(0);
  scene.tweens.add({ targets: c, scale: 1, alpha: 1, duration: 260, ease: 'Back.easeOut' }); scene.tweens.add({ targets: c, alpha: 0, y: c.y - 18, delay: ms, duration: 420, onComplete: () => c.destroy() }); return c;
}
