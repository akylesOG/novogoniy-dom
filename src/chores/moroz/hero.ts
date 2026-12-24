import Phaser from 'phaser';
import { createSnegurochka, type FairPalette, type Snegurochka } from '../../fair';
import { GIFT, bake, paintBall, paintGift } from './art';
import type { Gift, Sim } from './sim';

type Im = Phaser.GameObjects.Image; type Box = Phaser.GameObjects.Container;
const L = Phaser.Math.Linear, DEG = Math.PI / 180, SC = 0.42;
/** Snegurochka on the roofs: the fair rig with poses of its own (walk, sit-down slide, flight, a look over the edge) and a present in her arms. */
export class Hero {
  readonly rig: Snegurochka; private parts: { sh: Im; bl: Im; br: Im; torso: Box; aL: Im; aR: Im; head: Box }; private held: Im[] = []; private lid: Im | null = null; private ball: Im; private step = 0; private rot = 0; private sit = 0; private up = 0; private spin = 0; private look = 0; private gift: Gift = 'box'; private squash = 0; private kit: Record<string, string> = {}; hidden = false;
  constructor(private s: Phaser.Scene, private P: FairPalette) {
    this.rig = createSnegurochka(s, P, -400, 0, { scale: SC, res: 1.1 }).setDepth(60); const [sh, bl, br, torso] = this.rig.list as [Im, Im, Im, Box], [aL, , , head, aR] = torso.list as [Im, Im, Im, Box, Im]; this.parts = { sh, bl, br, torso, aL, aR, head };
    this.ball = s.add.image(0, 0, bake(s, 'ball', 48, 48, (c) => paintBall(c, P))).setScale(0.44).setDepth(59).setVisible(false);
  }
  private tex(g: Gift | 'lid', p = 0): string { return (this.kit[g + p] ??= bake(this.s, `gift.${g}${p}`, GIFT.w, GIFT.h, (c) => paintGift(c, this.P, g, p), 1.4)); }
  give(g: Gift): void {
    this.drop(); this.gift = g; this.rig.carry('px', 0.001); this.ball.setVisible(g === 'ball'); if (g === 'ball') { this.rig.carry(null); return; }
    const add = (k: string, y: number): Im => { const im = this.s.add.image(6, y, k).setOrigin(0.5, GIFT.y / GIFT.h).setScale(1.25 / 1.4); this.rig.add(im); this.held.push(im); return im; };
    if (g === 'kitten') this.lid = add(this.tex('lid'), -62); if (g === 'tower') for (let i = 0; i < 3; i++) add(this.tex('tower', i), -62 - [0, 43, 82][i]); else add(this.tex(g), g === 'light' ? -76 : -62);
  }
  drop(): void { for (const i of this.held) i.destroy(); this.held = []; this.lid = null; this.rig.carry(null); this.ball.setVisible(false); }
  /** where the present is, for the hand-over */
  hand(): { x: number; y: number; key: string } { return { x: this.rig.x, y: this.rig.y - 40, key: this.tex(this.gift === 'ball' ? 'box' : this.gift, this.gift === 'tower' ? 2 : 0) }; }
  thump(): void { this.squash = 1; }
  update(sim: Sim, ox: number, oy: number, dt: number): void {
    const a = sim.a, p = this.parts, r = this.rig, t = this.s.time.now, v = Math.hypot(a.vx, a.vy), k = Math.min(1, dt * 12), gone = a.mode === 'gone' || this.hidden; r.setVisible(!gone); if (sim.ball) { const b = sim.ball; this.ball.setVisible(!this.hidden && !sim.ballHome).setPosition(b.x + ox, b.y + oy).setRotation(b.ang); } if (gone) return;
    const slide = a.mode === 'slide', air = a.mode === 'air', slope = a.ground ? Math.atan2(a.nx, -a.ny) : 0, want = slide ? slope : air ? Phaser.Math.Clamp(a.vx * a.vy * 0.0000022, -0.35, 0.35) : a.mode === 'edge' ? 0.1 * a.dir + Math.sin(t / 420) * 0.05 : slope * 0.35;
    this.rot += Phaser.Math.Angle.Wrap(want - this.rot) * k; this.sit = L(this.sit, slide ? 1 : 0, k); this.up = L(this.up, air ? 1 : slide && v > 260 ? 0.8 : 0, k); this.look = L(this.look, a.mode === 'edge' ? 1 : 0, k * 0.6); this.squash *= Math.pow(0.002, dt); if (a.spin > 0) this.spin += dt * 11 * a.dir; else this.spin += Phaser.Math.Angle.Wrap(-this.spin) * k;
    const foot = slide ? { x: a.x - a.nx * a.r, y: a.y - a.ny * a.r } : { x: a.x, y: a.y + a.r / (a.ground ? Math.max(0.74, Math.abs(a.ny)) : 1) }; r.setPosition(foot.x + ox, foot.y + oy + 2).setRotation(this.rot + this.spin * 0.98); r.scaleX = SC * a.dir * (1 + this.squash * 0.14); r.scaleY = SC * (1 - this.squash * 0.16);
    if (a.mode === 'walk') this.step += Math.abs(a.vx) * dt * 0.105; const w = a.mode === 'walk' && Math.abs(a.vx) > 8 ? Math.sin(this.step) : 0, s = this.sit, u = this.up; // boots
    p.bl.setPosition(-15 + w * 17 + s * 44 + u * 6, Math.min(0, -w * 13) - s * 6 - u * 8).setAngle(-s * 62 + u * 22 + w * 8); p.br.setPosition(15 - w * 17 + s * 34 - u * 8, Math.min(0, w * 13) - s * 2 - u * 2).setAngle(-s * 56 - u * 18 - w * 8);
    p.torso.y = s * 40 - (w ? Math.abs(Math.cos(this.step)) * 6 : 0) + (a.mode === 'happy' ? 0 : 0); p.torso.setAngle(-s * 13 + w * 2 + this.look * 8); p.head.angle += this.look * 15 + s * 6; const free = this.gift === 'ball' || sim.done, wave = Math.sin(t / 90) * 9;
    if (free && sim.done && a.mode === 'happy') { p.aL.setAngle(130 + wave); p.aR.setAngle(-130 - wave); } else if (free) { p.aL.setAngle(L(14 + w * 20, 125 + wave, u)); p.aR.setAngle(L(-14 + w * 20, -125 - wave, u)); } else { p.aL.setAngle(-34); p.aR.setAngle(L(38, 46, u)); }
    p.sh.setVisible(!!a.ground && !slide); const bob = -Math.abs(w) * 4 + s * 36;
    if (this.gift === 'tower') this.held.forEach((h, i) => h.setPosition(6 + Math.sin(sim.tilt * a.dir * (i + 0.6)) * [30, 74, 112][i], bob - 62 - [0, 43, 82][i] * Math.cos(sim.tilt)).setRotation(sim.tilt * a.dir * (0.5 + i * 0.35)));
    else if (this.gift === 'light') this.held[0]?.setY(bob - 76).setRotation(-sim.gust * 0.0006 * a.dir - a.vx * a.dir * 0.0008 + Math.sin(t / 700) * 0.06); else this.held.forEach((h) => h.setY(bob - 62).setAngle(w * 2)); if (this.lid) this.lid.setY(bob - 62 + 24 - Math.max(0, Math.sin(t / 640)) * 24);
  }
  say(ms = 900): void { this.rig.talk(ms); }
}
void DEG;
