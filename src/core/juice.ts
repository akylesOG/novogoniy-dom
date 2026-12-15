import { EASE, DUR, FOCAL, FONT_ROUND, hex } from './style';

type Tweenable = Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Transform;

/**
 * Soft, cozy feedback. NO screen shake, no hit-stop.
 * Each helper is safe to call repeatedly (it resets scale first).
 */
export class Juice {
  constructor(private scene: Phaser.Scene) {}

  /** Little bounce, e.g. on tap. */
  pop(target: Tweenable, amount = 0.12) {
    const sx = (target as any).__baseScaleX ?? ((target as any).__baseScaleX = target.scaleX);
    const sy = (target as any).__baseScaleY ?? ((target as any).__baseScaleY = target.scaleY);
    this.scene.tweens.killTweensOf(target);
    target.setScale(sx * (1 + amount), sy * (1 + amount));
    this.scene.tweens.add({ targets: target, scaleX: sx, scaleY: sy, duration: DUR.pop, ease: EASE.pop });
  }

  /** Squash & stretch (≤ 8 %), e.g. when something lands. */
  squash(target: Tweenable, amount = 0.08) {
    const sx = (target as any).__baseScaleX ?? ((target as any).__baseScaleX = target.scaleX);
    const sy = (target as any).__baseScaleY ?? ((target as any).__baseScaleY = target.scaleY);
    this.scene.tweens.killTweensOf(target);
    target.setScale(sx * (1 + amount), sy * (1 - amount));
    this.scene.tweens.add({ targets: target, scaleX: sx, scaleY: sy, duration: 380, ease: EASE.settle });
  }

  /** Gentle "not quite" wobble — used instead of a fail state. */
  wobble(target: Tweenable, degrees = 6) {
    const base = target.angle;
    this.scene.tweens.add({
      targets: target, angle: { from: base - degrees, to: base }, duration: 420, ease: 'Elastic.easeOut',
    });
  }

  /** Sway like an ornament on a branch. */
  sway(target: Tweenable, degrees = 4, duration = 1800) {
    return this.scene.tweens.add({
      targets: target, angle: { from: -degrees, to: degrees }, duration, yoyo: true, repeat: -1, ease: EASE.soft,
    });
  }

  /** Burst of twinkles. */
  sparkle(x: number, y: number, color: number = FOCAL.gold, count = 10) {
    const p = this.scene.add.particles(x, y, 'spark', {
      speed: { min: 60, max: 180 },
      scale: { start: 0.6, end: 0 },
      lifespan: { min: 400, max: 700 },
      rotate: { min: 0, max: 180 },
      tint: color,
      blendMode: 'ADD',
      emitting: false,
    });
    p.setDepth(1000);
    p.explode(count);
    this.scene.time.delayedCall(900, () => p.destroy());
  }

  /** Soft powder puff (snow, flour, grated veg). */
  puff(x: number, y: number, color: number = FOCAL.snow, count = 8) {
    const p = this.scene.add.particles(x, y, 'dot', {
      speed: { min: 20, max: 90 },
      scale: { start: 0.7, end: 0.1 },
      alpha: { start: 0.9, end: 0 },
      lifespan: { min: 350, max: 650 },
      gravityY: 120,
      tint: color,
      emitting: false,
    });
    p.setDepth(999);
    p.explode(count);
    this.scene.time.delayedCall(800, () => p.destroy());
  }

  /** Floating text, e.g. "+1 ★". */
  floatText(x: number, y: number, text: string, color: number = FOCAL.gold) {
    const t = this.scene.add.text(x, y, text, {
      fontFamily: FONT_ROUND, fontSize: '40px', color: hex(color), fontStyle: 'bold',
      stroke: hex(FOCAL.ink), strokeThickness: 6,
    }).setOrigin(0.5).setDepth(1001);
    this.scene.tweens.add({ targets: t, y: y - 90, alpha: 0, duration: 1100, ease: EASE.out, onComplete: () => t.destroy() });
  }

  /** Move an object with a soft arc + settle (for "drop into bowl" moments). */
  arcTo(target: Tweenable, x: number, y: number, height = 120, duration = 520, onDone?: () => void) {
    const sx = target.x, sy = target.y;
    const state = { t: 0 };
    this.scene.tweens.add({
      targets: state, t: 1, duration, ease: 'Sine.easeInOut',
      onUpdate: () => {
        const k = state.t;
        target.x = sx + (x - sx) * k;
        target.y = sy + (y - sy) * k - Math.sin(Math.PI * k) * height;
      },
      onComplete: () => onDone?.(),
    });
  }
}
