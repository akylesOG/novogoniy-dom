import Phaser from 'phaser';
import { W, H } from '../core/style';
import { TEX } from './textures';

/**
 * Northern lights: 3 additive gradient curtains (Ropes) gently undulating, plus soft diagonal light shafts.
 * Calm on purpose — slow waves, slow breathing.
 */
interface Curtain {
  rope: Phaser.GameObjects.Rope;
  base: number;      // base alpha
  amp: [number, number];
  k: [number, number];
  w: [number, number];
  ph: number;
  len: number;
}

interface Shaft { img: Phaser.GameObjects.Image; base: number; ph: number; speed: number }

const N = 26;

export class Aurora {
  private curtains: Curtain[] = [];
  private shafts: Shaft[] = [];
  private level = 1;

  constructor(scene: Phaser.Scene, depth: number, skyBottomY: number) {
    const defs = [
      { tex: TEX.auroraB, x: W * 0.62, y: H * 0.17, len: 980, sy: 1.25, rot: -0.2, base: 0.4, ph: 0.0 },
      { tex: TEX.auroraA, x: W * 0.38, y: H * 0.27, len: 1100, sy: 1.6, rot: -0.1, base: 0.55, ph: 2.1 },
      { tex: TEX.auroraA, x: W * 0.7, y: H * 0.34, len: 760, sy: 1.0, rot: 0.06, base: 0.25, ph: 4.0 },
    ];
    for (const d of defs) {
      const pts: Phaser.Types.Math.Vector2Like[] = [];
      for (let i = 0; i < N; i++) pts.push({ x: -d.len / 2 + (d.len * i) / (N - 1), y: 0 });
      const rope = scene.add.rope(d.x, Math.min(d.y, skyBottomY - 60), d.tex, undefined, pts, true)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(depth)
        .setRotation(d.rot)
        .setScale(1, d.sy);
      this.curtains.push({ rope, base: d.base, amp: [44, 16], k: [1.7, 4.3], w: [0.00016, 0.00027], ph: d.ph, len: d.len });
    }
    const shafts = [
      { x: W * 0.18, y: H * 0.2, w: 120, h: H * 0.62, tint: 0xc9b6ff, base: 0.07 },
      { x: W * 0.46, y: H * 0.24, w: 80, h: H * 0.55, tint: 0xa9f2ea, base: 0.055 },
      { x: W * 0.7, y: H * 0.18, w: 150, h: H * 0.66, tint: 0xd0b8ff, base: 0.06 },
      { x: W * 0.92, y: H * 0.26, w: 70, h: H * 0.5, tint: 0xb4ecf4, base: 0.045 },
    ];
    shafts.forEach((s, i) => {
      const img = scene.add.image(s.x, s.y, TEX.shaft).setDisplaySize(s.w, s.h).setRotation(0.32)
        .setTint(s.tint).setBlendMode(Phaser.BlendModes.ADD).setDepth(depth + 1).setAlpha(0);
      this.shafts.push({ img, base: s.base, ph: i * 1.9, speed: 0.00021 + i * 0.00005 });
    });
  }

  /** level 0..1 = palette.aurora (cross-faded). */
  setLevel(v: number): void { this.level = v; }

  update(time: number): void {
    const on = this.level > 0.01;
    for (const c of this.curtains) {
      c.rope.setVisible(on);
      if (!on) continue;
      const pts = c.rope.points;
      for (let i = 0; i < pts.length; i++) {
        const u = i / (pts.length - 1);
        pts[i].y = c.amp[0] * Math.sin(u * c.k[0] * Math.PI + time * c.w[0] + c.ph)
          + c.amp[1] * Math.sin(u * c.k[1] * Math.PI - time * c.w[1] + c.ph * 1.7);
      }
      c.rope.setDirty();
      const breathe = 0.78 + 0.22 * Math.sin(time * 0.00023 + c.ph);
      c.rope.setAlpha(c.base * breathe * this.level);
      c.rope.x += Math.sin(time * 0.00005 + c.ph) * 0.01;
    }
    for (const s of this.shafts) {
      s.img.setVisible(on);
      if (on) s.img.setAlpha(s.base * this.level * (0.55 + 0.45 * Math.sin(time * s.speed + s.ph)));
    }
  }

  destroy(): void {
    this.curtains.forEach((c) => c.rope.destroy());
    this.shafts.forEach((s) => s.img.destroy());
    this.curtains = [];
    this.shafts = [];
  }
}
