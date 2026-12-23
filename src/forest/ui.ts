import Phaser from 'phaser';
import { FONT_UI, hex } from '../core/style';
import { mix } from './paint';
import type { ForestPalette } from './palette';

/** Night-glass label: ink glass, thin moonlit edge, cream text. Use for names over the forest; top bar stays core pill(). */
export function glassLabel(scene: Phaser.Scene, P: ForestPalette, x: number, y: number, text: string, o: { size?: number; accent?: number } = {}): Phaser.GameObjects.Container & { w: number } {
  const txt = scene.add.text(0, 0, text, { fontFamily: FONT_UI, fontSize: `${o.size ?? 27}px`, fontStyle: 'bold', color: '#fff4e2' }).setOrigin(0.5), h = (o.size ?? 27) * 1.95, w = txt.width + h * 0.95;
  const g = scene.add.graphics(), ink = mix(P.ink, P.snowDeep, 0.22);
  g.fillStyle(ink, 0.8).fillRoundedRect(-w / 2, -h / 2, w, h, h / 2).lineStyle(2, o.accent ?? mix(P.halo, 0xffffff, 0.2), 0.5).strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
  const c = scene.add.container(x, y, [g, txt]).setBlendMode(Phaser.BlendModes.NORMAL) as Phaser.GameObjects.Container & { w: number }; c.w = w; return c;
}

/** Same glass as a card, for choosers and collections. */
export function glassPanel(scene: Phaser.Scene, P: ForestPalette, x: number, y: number, w: number, h: number): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics({ x, y }), r = 34; g.fillStyle(mix(P.ink, P.snowDeep, 0.22), 0.86).fillRoundedRect(-w / 2, -h / 2, w, h, r).lineStyle(2, mix(P.halo, 0xffffff, 0.2), 0.45).strokeRoundedRect(-w / 2, -h / 2, w, h, r); return g;
}

/** Glass button with a lantern-coloured edge. */
export function glassButton(scene: Phaser.Scene, P: ForestPalette, x: number, y: number, text: string, onTap: () => void): Phaser.GameObjects.Container {
  const c = glassLabel(scene, P, x, y, text, { size: 32, accent: P.warm }); c.setSize(Math.max(c.w, 120), 88).setInteractive({ useHandCursor: true }).setDepth(2000);
  c.on('pointerdown', () => c.setScale(0.95)).on('pointerout', () => c.setScale(1)).on('pointerup', () => { scene.tweens.add({ targets: c, scale: 1, duration: 220, ease: 'Back.easeOut' }); onTap(); }); return c;
}
export const cream = hex(0xfff4e2);
