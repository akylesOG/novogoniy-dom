import Phaser from 'phaser';
import { audio } from '../../core/audio';
import { ensureLookTextures, LOOK_TEX } from '../../core/look';

/** Festive but soft palette (no harsh white flashes). */
export const FW_COLORS = [0xff6b7a, 0xffd25e, 0x6fd6ff, 0x8dff9e, 0xd79bff, 0xffa65e];

const lighten = (c: number, k = 0.5) => Phaser.Display.Color.ValueToColor(c).lighten(k * 100).color;

/**
 * One firework burst at (x, y): a sphere of sparks, a crisp ring, glitter that drifts down, and a soft glow.
 * Everything self-destructs. `small` is used for the tiny bursts seen through the room window.
 */
export function burst(scene: Phaser.Scene, x: number, y: number, color: number, depth: number, small = false, sound = true): void {
  const k = small ? 0.22 : 1;
  const second = FW_COLORS[(FW_COLORS.indexOf(color) + 2) % FW_COLORS.length];
  // soft coloured sky glow (additive, but tinted and low alpha so overlapping bursts never blow out to white)
  const glow = scene.add.image(x, y, 'glow').setTint(color).setBlendMode(Phaser.BlendModes.ADD).setDepth(depth - 1)
    .setScale(0.3).setAlpha(small ? 0.7 : 0.55);
  scene.tweens.add({ targets: glow, scale: small ? 0.9 : 6, alpha: 0, duration: small ? 600 : 1400, ease: 'Cubic.easeOut', onComplete: () => glow.destroy() });

  // big luminous bloom + hot core (ADD, low alpha so overlaps never clip to white)
  ensureLookTextures(scene);
  const bloom = scene.add.image(x, y, LOOK_TEX.bloom).setTint(color).setBlendMode(Phaser.BlendModes.ADD).setDepth(depth - 1.2)
    .setDisplaySize(small ? 30 : 120, small ? 30 : 120).setAlpha(small ? 0.6 : 0.8);
  scene.tweens.add({ targets: bloom, displayWidth: small ? 90 : 700, displayHeight: small ? 90 : 700, alpha: 0, duration: small ? 700 : 1700, ease: 'Cubic.easeOut', onComplete: () => bloom.destroy() });

  // crisp coloured sphere (normal blend keeps the colour when bursts overlap)
  const sphere = scene.add.particles(x, y, 'spark', {
    speed: { min: 70 * k, max: 340 * k }, angle: { min: 0, max: 360 },
    scale: { start: small ? 0.3 : 1.35, end: small ? 0 : 0.35 }, alpha: { start: 1, end: 0 },
    lifespan: { min: small ? 500 : 1200, max: small ? 800 : 2000 }, gravityY: 90 * k,
    rotate: { min: 0, max: 180 }, tint: [color, lighten(color, 0.25)], blendMode: small ? 'ADD' : 'NORMAL', emitting: false,
  }).setDepth(depth);
  sphere.explode(small ? 16 : 100);

  const parts: Phaser.GameObjects.Particles.ParticleEmitter[] = [sphere];
  if (!small) {
    // a soft halo under the sphere so the burst reads as light, not as dots (few, faint, additive)
    const halo = scene.add.particles(x, y, 'glow', {
      speed: { min: 90, max: 300 }, angle: { min: 0, max: 360 },
      scale: { start: 0.3, end: 0.1 }, alpha: { start: 0.2, end: 0 },
      lifespan: { min: 900, max: 1400 }, gravityY: 70, tint: color, blendMode: 'ADD', emitting: false,
    }).setDepth(depth - 0.5);
    halo.explode(14);
    parts.push(halo);
    const ring = scene.add.particles(x, y, 'dot', {
      speed: { min: 225, max: 245 }, angle: { min: 0, max: 360 },
      scale: { start: 0.85, end: 0.3 }, alpha: { start: 1, end: 0.15 },
      lifespan: 1400, gravityY: 70, tint: second, blendMode: 'NORMAL', emitting: false,
    }).setDepth(depth);
    ring.explode(48);
    parts.push(ring);
    const glitter = scene.add.particles(x, y, 'dot', {
      speed: { min: 40, max: 200 }, angle: { min: 0, max: 360 },
      scale: { start: 0.34, end: 0.06 }, alpha: { start: 0.9, end: 0 },
      lifespan: { min: 1600, max: 2400 }, gravityY: 45, tint: [lighten(color, 0.35), 0xffe7a0], blendMode: 'ADD', emitting: false,
    }).setDepth(depth);
    scene.time.delayedCall(260, () => { if (glitter.active) glitter.explode(36); });
    parts.push(glitter);
    if (sound) audio.play('firework', { volume: 0.55, pitch: 0.9 + Math.random() * 0.25, pan: (x - 360) / 500 });
  }
  scene.time.delayedCall(small ? 1000 : 2800, () => parts.forEach((p) => p.destroy()));
}

/** A rocket climbing from (x0, y0) to (x, y) with a golden trail, then a burst. */
export function rocket(scene: Phaser.Scene, x0: number, y0: number, x: number, y: number, color: number, depth: number): void {
  const head = scene.add.image(x0, y0, 'dot').setTint(0xfff1c4).setScale(0.35).setBlendMode(Phaser.BlendModes.ADD).setDepth(depth);
  const trail = scene.add.particles(0, 0, 'dot', {
    speed: { min: 5, max: 30 }, scale: { start: 0.22, end: 0 }, alpha: { start: 0.9, end: 0 },
    lifespan: 380, frequency: 22, tint: [0xffd27a, 0xffb35e], blendMode: 'ADD', gravityY: 40,
  }).setDepth(depth - 1);
  trail.startFollow(head);
  audio.play('whoosh', { volume: 0.12, pitch: 1.6 });
  scene.tweens.add({
    targets: head, x, y, duration: 700 + Math.random() * 200, ease: 'Cubic.easeOut',
    onComplete: () => {
      head.destroy();
      trail.stop();
      scene.time.delayedCall(500, () => trail.destroy());
      burst(scene, x, y, color, depth);
    },
  });
}
