import Phaser from 'phaser';
import { W, H } from '../core/style';
import { quality } from '../core/quality';
import type { WeatherParams } from './weather';

/**
 * Three depth layers of falling snow + big soft out-of-focus "bokeh" flakes near the camera.
 * Phaser emitters handle spawning/rendering; a light per-frame pass adds wind, sway, extra fall speed
 * for heavier weather, wraps flakes horizontally and retires them once they leave the bottom.
 */
interface LayerSpec {
  key: keyof Pick<WeatherParams, 'far' | 'mid' | 'near' | 'bokeh'>;
  tex: string;
  scale: [number, number];
  alpha: [number, number];
  speed: [number, number];
  freq: number;   // ms between spawns in calm weather at density 1
  windK: number;  // how much wind affects this layer (parallax)
}

const SPECS: LayerSpec[] = [
  { key: 'far', tex: 'dot', scale: [0.07, 0.12], alpha: [0.3, 0.55], speed: [22, 38], freq: 1000, windK: 0.35 },
  { key: 'mid', tex: 'dot', scale: [0.13, 0.22], alpha: [0.55, 0.85], speed: [45, 72], freq: 380, windK: 0.65 },
  { key: 'near', tex: 'dot', scale: [0.26, 0.4], alpha: [0.8, 1], speed: [88, 128], freq: 420, windK: 1 },
  { key: 'bokeh', tex: 'bokeh', scale: [0.55, 1.5], alpha: [0.14, 0.34], speed: [55, 95], freq: 2600, windK: 1.5 },
];

export interface SnowDepths { far: number; mid: number; near: number; bokeh: number }

export class Snow {
  private emitters: Phaser.GameObjects.Particles.ParticleEmitter[] = [];
  private tint: number;
  private lastFreq: number[] = [];

  constructor(scene: Phaser.Scene, depths: SnowDepths, tint: number, private density = 1, params?: WeatherParams) {
    this.tint = tint;
    for (const s of SPECS) {
      const life = ((H + 80) / s.speed[0]) * 1000;
      const e = scene.add.particles(0, -30, s.tex, {
        x: { min: -40, max: W + 40 },
        speedY: { min: s.speed[0], max: s.speed[1] },
        speedX: { min: -3, max: 3 },
        scale: { min: s.scale[0], max: s.scale[1] },
        alpha: { min: s.alpha[0], max: s.alpha[1] },
        lifespan: life,
        frequency: s.freq / density,
        tint,
      }).setDepth(depths[s.key]);
      if (s.key === 'bokeh') e.y = -90;
      this.emitters.push(e);
      this.lastFreq.push(s.freq / density);
    }
    if (params) this.applyRates(params);
    // pre-warm so the screen is already full of snow (runs the same wind/fall pass as live frames)
    const p = params ?? { far: 1, mid: 1, near: 1, bokeh: 1, fall: 1, wind: 0, gust: 0, haze: 0 };
    const total = Math.min(30000, ((H * 0.95) / (SPECS[0].speed[0] * p.fall)) * 1000);
    for (let t = 0; t < total; t += 100) {
      this.emitters.forEach((e) => e.fastForward(100, 50));
      this.update(t, 100, p, tint);
    }
  }

  private applyRates(p: WeatherParams): void {
    this.emitters.forEach((e, i) => {
      const s = SPECS[i];
      const f = s.freq / (this.density * (quality.level === 2 ? 0.5 : 1) * Math.max(0.05, p[s.key]));
      if (Math.abs(f - this.lastFreq[i]) / this.lastFreq[i] > 0.03) { e.frequency = f; this.lastFreq[i] = f; }
    });
  }

  update(time: number, dtMs: number, p: WeatherParams, tint: number): void {
    this.applyRates(p);
    const dt = dtMs / 1000;
    const wind = p.wind * (0.75 + 0.25 * Math.sin(time * 0.00031)) + p.gust * Math.sin(time * 0.00093) * Math.sin(time * 0.00041);
    const tintChanged = tint !== this.tint;
    if (tintChanged) { this.tint = tint; this.emitters.forEach((e) => { e.particleTint = tint; }); }
    const extraFall = p.fall - 1;
    const t = time * 0.0011;
    for (let li = 0; li < this.emitters.length; li++) {
      const k = SPECS[li].windK;
      const alive = (this.emitters[li] as unknown as { alive: Phaser.GameObjects.Particles.Particle[] }).alive;
      for (let j = 0; j < alive.length; j++) {
        const q = alive[j];
        const sway = Math.sin(t + q.y * 0.011 + j * 1.7) * 14 * k;
        q.x += (wind * k + sway) * dt;
        if (extraFall > 0.01) q.y += q.velocityY * extraFall * dt;
        if (q.x > W + 60) q.x -= W + 120; else if (q.x < -60) q.x += W + 120;
        if (q.y > H + 60) q.lifeCurrent = 0;
        if (tintChanged) q.tint = tint;
      }
    }
  }

  count(): number {
    return this.emitters.reduce((n, e) => n + e.getAliveParticleCount(), 0);
  }

  destroy(): void {
    this.emitters.forEach((e) => e.destroy());
    this.emitters = [];
  }
}
