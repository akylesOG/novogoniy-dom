import Phaser from 'phaser';
import { H, W } from '../../core/style';
import { addForest, canvas, mix, rgba, type Forest, type ForestPalette } from '../../forest';
import { addTex, litLayer } from './tex';

/** Where everything stands. The fire is at (FX, FY); the pile and the food lie below it. */
export const FX = 360, FY = Math.round(Math.min(H * 0.7, H - 330)), GROUND = FY - 190, WORLD = 1440;

/** The clearing: the kit's forest frozen at night, plus a firelit twin of the snow and of the nearest rank of trees. How visible the twins are = how bright the fire is. */
export class Camp {
  F: Forest; P: ForestPalette; private near: Phaser.GameObjects.Image; private wide: Phaser.GameObjects.Image; private trees: Phaser.GameObjects.Image; private dark: Phaser.GameObjects.Image; private halo: Phaser.GameObjects.Image; private pool: Phaser.GameObjects.Image; level = 0; private flick = 0;
  constructor(s: Phaser.Scene, seed: number, paint: (c: CanvasRenderingContext2D, P: ForestPalette) => void) {
    this.F = addForest(s, { id: 'campfire', seed, width: WORLD, ground: GROUND, time: 'night', density: 1.25, clearings: [{ x: FX, w: 470 }, { x: 1080, w: 300 }], orb: { x: 0.74, y: 0.17 }, beams: 0.7, snowfall: 0.7, paint });
    const P = (this.P = this.F.P), src = 'forest.campfire.';
    const at = (key: string, depth: number) => { const o = s.children.list.find((q) => (q as Phaser.GameObjects.Image).texture?.key === src + key) as Phaser.GameObjects.Image; return { o, depth: o.depth + depth }; };
    const w = at('world0', 1), n = at('near', 1);
    this.near = s.add.image(0, 0, litLayer(s, src + 'world0', 'lit0', [{ x: FX, y: FY - 10, r: 300, power: 1 }], 0.72)).setOrigin(0).setDepth(w.depth);
    this.wide = s.add.image(0, 0, litLayer(s, src + 'world0', 'lit1', [{ x: FX, y: FY - 30, r: 560, power: 0.8 }], 0.95)).setOrigin(0).setDepth(w.depth + 1);
    const k = 1 / n.o.scaleX; this.trees = s.add.image(n.o.x, n.o.y, litLayer(s, src + 'near', 'lit2', [{ x: FX * k, y: (FY - 60 - n.o.y) * k, r: 520 * k, power: 0.8 }], 1.15)).setOrigin(0).setScale(n.o.scaleX).setScrollFactor(n.o.scrollFactorX, 0).setDepth(n.depth);
    // the night closes in when the fire is low
    const [dv, d] = canvas(W / 4, H / 4), g = d.createRadialGradient(FX / 4, (FY - 40) / 4, 18, FX / 4, (FY - 40) / 4, H * 0.19); g.addColorStop(0, rgba(P.ink, 0)); g.addColorStop(0.3, rgba(mix(P.ink, 0x0c1a44, 0.5), 0.36)); g.addColorStop(0.65, rgba(mix(P.ink, 0x0a1640, 0.5), 0.68)); g.addColorStop(1, rgba(mix(P.ink, 0x0a1438, 0.4), 0.86)); d.fillStyle = g; d.fillRect(0, 0, W, H);
    this.dark = s.add.image(0, 0, addTex(s, 'dark', dv)).setOrigin(0).setScale(4).setDepth(700).setScrollFactor(0);
    this.halo = s.add.image(FX, FY - 70, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(0xff7a28).setDepth(142).setAlpha(0); this.pool = s.add.image(FX, FY + 6, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(0xff8a3a).setDepth(-390).setAlpha(0);
  }
  /** L = light of the fire 0..1.3, e = embers */
  update(dt: number, L: number, e: number, t: number, away = 0): void {
    this.flick += ((Math.sin(t * 9.1) + Math.sin(t * 13.7 + 1) + Math.sin(t * 5.3 + 2)) / 3 - this.flick) * Math.min(1, dt * 14); const f = 1 + this.flick * 0.09 * Math.min(1, L * 2), v = L * f; this.level = v;
    this.near.setAlpha(Math.min(0.92, v * 1.7 + e * 0.3)); this.wide.setAlpha(Math.min(1, Math.max(0, v - 0.12) * 1.25)); this.trees.setAlpha(Math.min(1, Math.max(0, v - 0.2) * 1.15));
    this.dark.setAlpha(Phaser.Math.Clamp(1 - v * 0.52 - e * 0.08, 0.42, 1) * (1 - away) + away * 0.55);
    this.halo.setDisplaySize(420 + v * 420, 420 + v * 420).setAlpha(Math.min(0.3, v * 0.28)); this.pool.setDisplaySize(520 + v * 500, 170 + v * 150).setAlpha(Math.min(0.13, v * 0.12 + e * 0.05));
  }
}
