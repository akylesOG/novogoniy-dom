import Phaser from 'phaser';
import type { ChoreDef } from '../../core/registry';
import { store } from '../../core/save';
import { hubRect, type HubLayout } from '../../scenes/hub/layout';
import { yardDepth } from '../../scenes/hub/yard';
import SparklersScene from './Scene';
import strings from './i18n';
import { starsOf } from './shapes';

/**
 * Hub result (today only): the three sparkler sticks in the snow drift (drawn by the hub's yard art at
 * hubRect('sparklers')) quietly sparkle — a warm glow + a few tiny sparks at each tip, one cheap emitter per tip.
 */
function hubDraw(scene: Phaser.Scene, layout: unknown): void {
  if (!store.isDoneToday('sparklers')) return;
  const L = layout as HubLayout;
  const r = L.rects.sparklers;
  if (!r) return;
  // stick tips as drawn by sparklerDrift() in src/scenes/hub/yard.ts (base = rect bottom − 8, sticks from by − 8)
  const cx = r.x + r.w / 2, by = r.y + r.h - 8;
  const tips = [[cx - 28, by - 64], [cx, by - 76], [cx + 28, by - 60]];
  const depth = yardDepth(L, by) + 0.5;
  tips.forEach(([x, y], i) => {
    const glow = scene.add.image(x, y, 'glow').setTint(0xffc46a).setBlendMode(Phaser.BlendModes.ADD).setDepth(depth).setScale(0.34).setAlpha(0.8);
    scene.tweens.add({ targets: glow, alpha: 0.45, scale: 0.28, duration: 380 + i * 90, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    scene.add.image(x, y, 'dot').setBlendMode(Phaser.BlendModes.ADD).setDepth(depth).setScale(0.22);
    scene.add.particles(x, y, 'spark', {
      speed: { min: 30, max: 90 }, lifespan: { min: 180, max: 380 }, scale: { start: 0.26, end: 0 }, gravityY: 120,
      tint: [0xfff1c8, 0xffcf6a], blendMode: 'ADD', frequency: 70 + i * 15, quantity: 1, maxAliveParticles: 8,
      rotate: { min: 0, max: 90 },
    }).setDepth(depth);
  });
}

const def: ChoreDef = {
  id: 'sparklers',
  room: 'yard',
  hotspot: hubRect('sparklers') ?? { x: 562, y: 1000, w: 120, h: 100 },
  icon: '✨',
  order: 80,
  scene: SparklersScene,
  strings,
  // quality = traced shapes / 3 → 3 shapes ★★★, 2 ★★, else ★ (never 0)
  stars: (r) => starsOf(r.quality),
  resets: 'daily',
  hubDraw,
};

export default def;
