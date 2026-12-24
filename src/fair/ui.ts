import Phaser from 'phaser';
import { audio } from '../core/audio';
import { FONT_UI } from '../core/style';
import { mix } from './paint';
import type { FairPalette } from './palette';

type Box = Phaser.GameObjects.Container & { w: number };
const N = Phaser.BlendModes.NORMAL;
/** Red lacquer sign with a gold double edge and cream letters. `quiet` = the plum version for hints and secondary things. */
export function lacquerLabel(scene: Phaser.Scene, P: FairPalette, x: number, y: number, text: string, o: { size?: number; quiet?: boolean; minW?: number } = {}): Box {
  const size = o.size ?? 27, t = scene.add.text(0, 0, text, { fontFamily: FONT_UI, fontSize: `${size}px`, fontStyle: 'bold', color: '#fff1d6', align: 'center' }).setOrigin(0.5), h = Math.max(size * 1.9, t.height + size * 0.7), w = Math.max(o.minW ?? 0, t.width + size * 1.9), r = h * 0.42, g = scene.add.graphics();
  g.fillStyle(P.ink, 0.35).fillRoundedRect(-w / 2 + 1, -h / 2 + 5, w, h, r).fillStyle(o.quiet ? mix(P.plum, P.ink, 0.45) : mix(P.redDeep, P.ink, 0.12), o.quiet ? 0.86 : 0.96).fillRoundedRect(-w / 2, -h / 2, w, h, r);
  if (!o.quiet) g.fillStyle(P.red, 0.75).fillRoundedRect(-w / 2 + 3, -h / 2 + 3, w - 6, h * 0.46, { tl: r - 3, tr: r - 3, bl: 8, br: 8 });
  g.lineStyle(2.5, P.gold, o.quiet ? 0.6 : 1).strokeRoundedRect(-w / 2, -h / 2, w, h, r); if (!o.quiet) { g.lineStyle(1.2, P.goldLit, 0.5).strokeRoundedRect(-w / 2 + 5, -h / 2 + 5, w - 10, h - 10, r - 4); for (const d of [-1, 1]) g.fillStyle(P.goldLit, 1).fillCircle(d * (w / 2 - size * 0.5), 0, 3.2); }
  const c = scene.add.container(x, y, [g, t]).setBlendMode(N) as Box; c.w = w; return c;
}
/** Card for choosers, collections, results. Graphics centred at (x, y). */
export function lacquerPanel(scene: Phaser.Scene, P: FairPalette, x: number, y: number, w: number, h: number): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics({ x, y }), L = -w / 2, T = -h / 2; g.fillStyle(P.ink, 0.4).fillRoundedRect(L + 2, T + 9, w, h, 34).fillStyle(mix(P.plum, P.ink, 0.5), 0.95).fillRoundedRect(L, T, w, h, 34).lineStyle(4, P.gold, 1).strokeRoundedRect(L, T, w, h, 34).lineStyle(1.5, P.goldLit, 0.45).strokeRoundedRect(L + 9, T + 9, w - 18, h - 18, 26);
  for (const a of [-1, 1]) for (const b of [-1, 1]) { const X = a * (w / 2 - 32), Y = b * (h / 2 - 32); g.fillStyle(P.red, 1).fillCircle(X, Y, 7).fillStyle(P.goldLit, 1).fillCircle(X, Y, 3); for (let i = 0; i < 6; i++) g.fillStyle(P.gold, 0.9).fillCircle(X + Math.cos(i * 1.047) * 11, Y + Math.sin(i * 1.047) * 11, 2.4); }
  return g;
}
/** Button, at least 88 high to the finger. */
export function lacquerButton(scene: Phaser.Scene, P: FairPalette, x: number, y: number, text: string, onTap: () => void, o: { size?: number; quiet?: boolean; minW?: number } = {}): Box {
  const c = lacquerLabel(scene, P, x, y, text, { size: 32, minW: 180, ...o }).setDepth(2000) as Box; c.setSize(Math.max(c.w, 120), 92).setInteractive({ useHandCursor: true });
  c.on('pointerdown', () => c.setScale(0.95)).on('pointerout', () => c.setScale(1)).on('pointerup', () => { audio.play('tap'); scene.tweens.add({ targets: c, scale: 1, duration: 220, ease: 'Back.easeOut' }); onTap(); }); return c;
}
/** Speech bubble over (x, y); goes away by itself. World coordinates. */
export function say(scene: Phaser.Scene, P: FairPalette, x: number, y: number, text: string, ms = 1800, depth = 1400, clampTo?: [number, number]): Phaser.GameObjects.Container {
  const t = scene.add.text(0, 0, text, { fontFamily: FONT_UI, fontSize: '26px', fontStyle: 'bold', color: '#4a1a28', align: 'center', wordWrap: { width: 400 }, lineSpacing: 2 }).setOrigin(0.5), w = t.width + 40, h = t.height + 24, X = clampTo ? Phaser.Math.Clamp(x, clampTo[0] + w / 2 + 12, clampTo[1] - w / 2 - 12) : x, g = scene.add.graphics(), tail = Phaser.Math.Clamp(x - X, -w / 2 + 24, w / 2 - 24);
  g.fillStyle(P.ink, 0.25).fillRoundedRect(-w / 2 + 1, -h / 2 + 4, w, h, 20).fillStyle(0xfff3dc, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 20).fillTriangle(tail - 10, h / 2 - 1, tail + 10, h / 2 - 1, tail, h / 2 + 15).lineStyle(2.5, P.gold, 1).strokeRoundedRect(-w / 2, -h / 2, w, h, 20);
  const c = scene.add.container(X, y - h / 2 - 16, [g, t]).setBlendMode(N).setDepth(depth).setScale(0.6).setAlpha(0); scene.tweens.add({ targets: c, scale: 1, alpha: 1, duration: 220, ease: 'Back.easeOut' }); scene.tweens.add({ targets: c, alpha: 0, y: c.y - 14, delay: ms, duration: 280, onComplete: () => c.destroy() }); return c;
}
