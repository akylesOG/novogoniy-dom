import Phaser from 'phaser';
import { LOOK_TEX } from '../../core/look';
import type { Mountain } from '../../mountain';
import { bakeCabin, CAB, ROOM, skin, SKIN_K } from './art';
import { isPerson, type Cabin, type Id, type Shot } from './data';

/** The cabin as pictures: back wall, passengers, frame, a lamp with a mind of its own. */
export class Rig {
  readonly root: Phaser.GameObjects.Container; readonly crowd: Phaser.GameObjects.Container; private lamp: Phaser.GameObjects.Image; private glow: Phaser.GameObjects.Image; private lr = 0; private lw = 0; private flag: Phaser.GameObjects.Image; private back: Phaser.GameObjects.Image; private front: Phaser.GameObjects.Image; private duck: Phaser.GameObjects.Image; private trolley: Phaser.GameObjects.Container; private wheels: Phaser.GameObjects.Image[];
  constructor(s: Phaser.Scene, private M: Mountain, cab: Cabin, depth: number, old = false) {
    const t = bakeCabin(M, s, cab.c, cab.has, old), im = (k: string) => s.add.image(0, 0, k).setOrigin(CAB.x / CAB.w, CAB.y / CAB.h), N = Phaser.BlendModes.NORMAL; this.back = im(t.back); this.front = im(t.front); this.crowd = s.add.container(0, 0).setBlendMode(N); this.lamp = s.add.image(98, ROOM.top + 14, M.key('lamp')).setOrigin(0.5, 0); this.glow = s.add.image(98, ROOM.top + 70, LOOK_TEX.bloom).setTint(0xffa850).setBlendMode(Phaser.BlendModes.ADD).setDisplaySize(620, 620).setAlpha(0.34); this.flag = s.add.image(262, 104, M.key('flag')).setOrigin(0, 0.5).setScale(0.8); this.duck = s.add.image(0, 0, M.key('duck')).setVisible(false);
    this.root = s.add.container(0, 0, [this.back, this.lamp, this.crowd, this.duck, this.glow, this.front, this.flag]).setDepth(depth).setBlendMode(N); this.wheels = [-47, 47].map((x) => s.add.image(x, 2, M.key('wheel'))); this.trolley = s.add.container(0, 0, [s.add.image(0, 12, M.key('yoke')), ...this.wheels]).setDepth(depth + 1).setBlendMode(N);
  }
  redress(s: Phaser.Scene, cab: Cabin, old = false): void { const t = bakeCabin(this.M, s, cab.c, cab.has, old); this.back.setTexture(t.back); this.front.setTexture(t.front); }
  /** r = swing, slope = of the rope, felt = where the lamp wants to hang */
  update(dt: number, x: number, y: number, r: number, slope: number, v: number, wind: number, t: number): void {
    this.root.setPosition(x, y).setRotation(r); this.trolley.setPosition(x, y - 17).setRotation(Math.atan(slope)); for (const w of this.wheels) w.rotation += (v * dt) / 18; const eq = -r * 1.5; this.lw += ((eq - this.lr) * 60 - this.lw * 1.6) * dt; this.lr = Phaser.Math.Clamp(this.lr + this.lw * dt, -1.2, 1.2); this.lamp.setRotation(this.lr); this.glow.setPosition(98 - Math.sin(this.lr) * 56, ROOM.top + 14 + Math.cos(this.lr) * 56).setAlpha(0.32 + 0.03 * Math.sin(t * 7)); const f = -v / 470 - wind * 1.6; this.flag.setScale(0.8 * Phaser.Math.Clamp(Math.abs(f), 0.35, 1) * (f > 0 ? 1 : -1), 0.8 + 0.1 * Math.sin(t * 13)).setRotation(Math.sin(t * (6 + Math.abs(f) * 9)) * 0.12 + (1 - Math.min(1, Math.abs(f))) * 0.7 * (f > 0 ? 1 : -1));
  }
  bath(b: { x: number; y: number; rotation: number } | null, t: number): void { this.duck.setVisible(!!b); if (b) this.duck.setPosition(b.x + 52, b.y - 42 + Math.sin(t * 2) * 2).setRotation(b.rotation + Math.sin(t * 2.6) * 0.1); }
  destroy(): void { this.root.destroy(); this.trolley.destroy(); }
}
/** a photograph of that very moment. Returns a container `w` wide, centred on 0,0 */
export function photo(s: Phaser.Scene, M: Mountain, q: Shot, w: number): Phaser.GameObjects.Container {
  const W0 = 760, H0 = 560, k = w / W0, P = M.P, N = Phaser.BlendModes.NORMAL, g = s.add.graphics(), t = bakeCabin(M, s, q.c, q.has), at = (key: string) => s.add.image(0, 0, key).setOrigin(CAB.x / CAB.w, CAB.y / CAB.h); g.fillStyle(0x040a22, 0.4).fillRoundedRect(-W0 / 2 - 14, -H0 / 2 - 6, W0 + 34, H0 + 84, 14).fillStyle(0xf8f2e4, 1).fillRoundedRect(-W0 / 2 - 20, -H0 / 2 - 20, W0 + 40, H0 + 88, 14); const a = q.al > 0.5 ? P.sky[1] : P.sky[2], b = q.al > 0.5 ? P.sky[3] : P.haze; g.fillGradientStyle(a, a, b, b, 1).fillRect(-W0 / 2, -H0 / 2, W0, H0).fillStyle(P.farShade, 1).fillTriangle(-380, 280, -190, 40, 40, 280).fillTriangle(-40, 280, 200, 90, 380, 280).fillStyle(P.farLit, 1).fillTriangle(-240, 106, -190, 40, -130, 106).fillTriangle(140, 138, 200, 90, 262, 138).fillStyle(P.cloudLit, 0.9); for (let i = 0; i < 9; i++) g.fillEllipse(-304 + i * 76, 262, 148, 50 + (i % 3) * 18); g.fillStyle(0xf8f2e4, 1).fillRect(-W0 / 2 - 20, H0 / 2, W0 + 40, 60);
  const crew = q.b.map(([id, x, y, r, f, v]) => { const z = skin(M, s, id as Id, v); return s.add.image(x, y, z.key, z.faces > 0 ? 'f' + Math.min(f, z.faces - 1) : undefined).setScale(SKIN_K).setRotation(r); }), cab = s.add.container(0, -287, [at(t.back), ...crew, at(t.front)]).setRotation(q.th).setScale(0.86).setBlendMode(N); void isPerson; return s.add.container(0, 0, [g, cab]).setScale(k).setBlendMode(N);
}
