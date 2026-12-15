import Phaser from 'phaser';
import type { DayPhase } from '../../core/clock';
import { FOCAL, PALETTES } from '../../core/style';
import { D } from './house';
import type { HubLayout } from './layout';

/** Slow chimney smoke drifting right. */
export function chimneySmoke(scene: Phaser.Scene, L: HubLayout, phase: DayPhase): void {
  const tint = phase === 'night' ? 0x9aa6c4 : phase === 'dusk' ? 0xc4bcd8 : 0xe8ecf3;
  const p = scene.add.particles(L.chimneyTop.x, L.chimneyTop.y - 14, 'bokeh', {
    speedY: { min: -26, max: -16 },
    speedX: { min: 4, max: 12 },
    accelerationX: 3,
    scale: { start: 0.45, end: 1.6 },
    alpha: { start: 0.7, end: 0 },
    lifespan: 6500,
    frequency: 520,
    tint,
  }).setDepth(D.smoke);
  p.fastForward(6000);
}

/** Very subtle candle-like breathing of the warm lights. */
export function flicker(scene: Phaser.Scene, lights: Phaser.GameObjects.Image[]): void {
  lights.forEach((im, i) => {
    const a = im.alpha;
    scene.tweens.add({
      targets: im, alpha: a * 0.86, duration: 900 + ((i * 397) % 1300), yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: (i * 211) % 900,
    });
  });
}

/** Ginger cat sleeping on top of the stove; tail tip twitches, it breathes. */
export function stoveCat(scene: Phaser.Scene, L: HubLayout): void {
  const x = 156, y = L.floorY - 200;
  const c = scene.add.container(x, y).setDepth(D.furniture + 2);
  const body = scene.add.graphics();
  const fur = 0xe58f45, furD = 0xc4702e, furL = 0xf6b878;
  body.fillStyle(furD, 1).fillEllipse(2, -9, 50, 22);
  body.fillStyle(fur, 1).fillEllipse(0, -11, 48, 20);
  body.fillStyle(furL, 1).fillEllipse(-4, -15, 28, 7);
  body.fillStyle(furD, 1).fillRect(-6, -20, 3, 8).fillRect(4, -20, 3, 8);
  // head
  body.fillStyle(fur, 1).fillCircle(-24, -14, 11);
  body.fillTriangle(-33, -19, -30, -31, -24, -22);
  body.fillTriangle(-22, -23, -15, -30, -15, -18);
  body.fillStyle(0xf7c1a0, 1).fillTriangle(-31, -21, -30, -28, -26, -23);
  body.lineStyle(1.6, 0x5e3b27, 1);
  body.lineBetween(-29, -14, -25, -13);
  body.lineBetween(-21, -13, -17, -14);
  body.fillStyle(0xd86f6f, 1).fillCircle(-23, -10, 1.6);
  const tail = scene.add.graphics({ x: 22, y: -6 });
  tail.fillStyle(fur, 1).fillRoundedRect(0, -4, 22, 8, 4);
  tail.fillStyle(furD, 1).fillRoundedRect(14, -4, 8, 8, 4);
  c.add([tail, body]);
  scene.tweens.add({ targets: body, scaleY: 1.05, duration: 1600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  const twitch = () => {
    scene.tweens.add({ targets: tail, angle: { from: 0, to: -24 }, duration: 260, yoyo: true, ease: 'Sine.easeInOut' });
    scene.time.delayedCall(Phaser.Math.Between(2500, 6000), twitch);
  };
  scene.time.delayedCall(1800, twitch);
}

/** Pendulum of the little wall clock in the tree room. */
export function clockPendulum(scene: Phaser.Scene, L: HubLayout): void {
  const g = scene.add.graphics({ x: 366, y: L.floorY - 178 }).setDepth(D.furniture + 1);
  g.lineStyle(1.6, 0x8a7a5a, 1).lineBetween(0, 0, 0, 30);
  g.fillStyle(FOCAL.gold, 1).fillCircle(0, 32, 5);
  scene.tweens.add({ targets: g, angle: { from: -14, to: 14 }, duration: 1000, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
}

/** A bullfinch (снегирь) on the gate post: hops and turns now and then. Daytime/dusk only. */
export function bullfinch(scene: Phaser.Scene, x: number, y: number, phase: DayPhase, depth: number): void {
  if (phase === 'night') return;
  const c = scene.add.container(x, y).setDepth(depth + 1);
  const g = scene.add.graphics();
  g.fillStyle(0x4b566d, 1).fillEllipse(3, -10, 26, 18);     // back
  g.fillStyle(0x2c3242, 1).fillTriangle(12, -12, 24, -6, 12, -6); // tail
  g.fillStyle(FOCAL.ornamentRed, 1).fillEllipse(-2, -6, 20, 15); // red breast
  g.fillStyle(0x2c3242, 1).fillCircle(-8, -17, 7);           // black cap
  g.fillStyle(0x3a3f4f, 1).fillTriangle(-15, -17, -19, -15, -14, -13);
  g.fillStyle(0xffffff, 1).fillCircle(-9, -18, 1.4);
  g.fillStyle(0xeef1f6, 1).fillEllipse(6, -14, 10, 4);        // wing bar
  c.add(g);
  const hop = () => {
    const flip = Math.random() < 0.4;
    scene.tweens.add({
      targets: c, y: y - 10, duration: 140, yoyo: true, ease: 'Sine.easeOut',
      onYoyo: () => { if (flip) c.scaleX *= -1; },
    });
    scene.time.delayedCall(Phaser.Math.Between(2200, 5200), hop);
  };
  scene.time.delayedCall(1500, hop);
}

/** Lit glass + glow for the street lamp beyond the gate. */
export function streetLampLight(scene: Phaser.Scene, x: number, y: number, phase: DayPhase, depth: number): Phaser.GameObjects.Image[] {
  const glowK = PALETTES[phase].windowGlow;
  const g = scene.add.graphics().setDepth(depth + 1);
  g.fillStyle(phase === 'day' ? 0xf6e2b4 : FOCAL.warmWindow, 1).fillRoundedRect(x - 10, y - 14, 20, 26, 5);
  g.fillStyle(0x3c4458, 1).fillRect(x - 1.5, y - 14, 3, 26);
  const a = scene.add.image(x, y, 'glow').setTint(FOCAL.warmWindow).setBlendMode(Phaser.BlendModes.ADD).setScale(1.3).setAlpha(0.8 * glowK).setDepth(depth + 2);
  const pool = scene.add.image(x - 6, y + 168, 'glow').setTint(FOCAL.warmWindow).setBlendMode(Phaser.BlendModes.ADD).setScale(1.6, 0.4).setAlpha(0.45 * glowK).setDepth(depth - 1);
  return [a, pool];
}
