/**
 * WORLD CONTRACT (owned by the World agent; signatures are frozen, internals are placeholder).
 *
 *   addBackdrop(scene, opts) — sky gradient + (optional) tinted silhouette layers + snow + aurora,
 *                              all driven by clock.phase(). Re-checks the phase every 30 s and cross-fades.
 *   addSnow(scene, opts)     — falling snow only (for indoor window views, chore scenes).
 *
 * Depth bands: backdrop uses depths -1000..-100. Chore content should use 0..999. UI is 2000+.
 */
import { phase } from '../core/clock';
import { PALETTES } from '../core/style';
import { W, H } from '../core/style';

export interface BackdropOpts {
  /** outdoor = full landscape; sky = sky only (e.g. behind a window); plain = soft gradient for indoor chores */
  kind: 'outdoor' | 'sky' | 'plain';
  snow?: boolean;
  /** 0..1 how much of the screen the landscape layers fill from the bottom (outdoor only). Default 0.45 */
  horizon?: number;
}

export interface Backdrop {
  destroy(): void;
}

export function addBackdrop(scene: Phaser.Scene, opts: BackdropOpts): Backdrop {
  const pal = PALETTES[phase()];
  const g = scene.add.graphics().setDepth(-1000);
  g.fillGradientStyle(pal.skyTop, pal.skyTop, pal.skyBottom, pal.skyBottom, 1);
  g.fillRect(0, 0, W, H);
  const extra: Phaser.GameObjects.GameObject[] = [];
  if (opts.kind === 'outdoor') {
    const horizon = H * (1 - (opts.horizon ?? 0.45));
    pal.layers.forEach((c, i) => {
      const y = horizon + i * 70;
      const hill = scene.add.graphics().setDepth(-900 + i * 10);
      hill.fillStyle(c, 1);
      hill.fillEllipse(W * (i % 2 ? 0.3 : 0.7), y + 260, W * 1.8, 520);
      extra.push(hill);
    });
  }
  const snow = opts.snow === false ? null : addSnow(scene, {});
  return { destroy: () => { g.destroy(); extra.forEach((e) => e.destroy()); snow?.destroy(); } };
}

export interface SnowOpts { density?: number; depth?: number }

export function addSnow(scene: Phaser.Scene, opts: SnowOpts): { destroy(): void } {
  const pal = PALETTES[phase()];
  const p = scene.add.particles(0, -20, 'dot', {
    x: { min: 0, max: W },
    speedY: { min: 40, max: 110 },
    speedX: { min: -20, max: 20 },
    scale: { min: 0.15, max: 0.45 },
    alpha: { min: 0.5, max: 0.95 },
    lifespan: 16000,
    frequency: 140 / (opts.density ?? 1),
    tint: pal.snowTint,
  }).setDepth(opts.depth ?? -100);
  p.fastForward(12000);
  return { destroy: () => p.destroy() };
}
