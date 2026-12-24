import Phaser from 'phaser';
import { quality } from '../../core/quality';
import { LOOK_TEX } from '../../core/look';
import { TONE, frostAtlas } from './art';
import type { Kind, Node, Sim, Stroke } from './sim';

const ADD = Phaser.BlendModes.ADD, clamp = Phaser.Math.Clamp, back = (t: number) => { const q = t - 1; return 1 + 2.2 * q * q * q + 1.2 * q * q; }, h = (id: number, k: number) => { const s = Math.sin(id * 127.1 + k * 311.7) * 43758.5; return s - Math.floor(s); };
interface Sp { up: Phaser.GameObjects.Image; dn: Phaser.GameObjects.Image | null; body: Phaser.GameObjects.Image; rim: Phaser.GameObjects.Image; n: Node; seen: number; done: boolean; setAt: number; crack?: Phaser.GameObjects.Image }
/**
 * The living frost. Every node of a stroke is a crystal of the body, a bright rim and two ferns that grow out of it a moment after the finger has passed.
 * While the finger is down it is lace; when the finger lifts, it thickens into solid ice in a wave and the ferns under her feet lie down.
 */
export class FrostView {
  private free: Phaser.GameObjects.Image[] = []; private map = new Map<Node, Sp>(); private stamp = 0; private flowers: Phaser.GameObjects.Image[] = []; private tip: Phaser.GameObjects.Image; private frag: Phaser.GameObjects.Particles.ParticleEmitter; private dust: Phaser.GameObjects.Particles.ParticleEmitter; private drip: Phaser.GameObjects.Particles.ParticleEmitter; readonly key: string;
  constructor(private s: Phaser.Scene, private ox: () => number, private oy: number) {
    this.key = frostAtlas(s); this.tip = s.add.image(0, 0, LOOK_TEX.bloom).setBlendMode(ADD).setDepth(46).setVisible(false);
    this.frag = s.add.particles(0, 0, this.key, { frame: 'frag', speed: { min: 40, max: 210 }, angle: { min: 180, max: 360 }, gravityY: 620, scale: { start: 0.42, end: 0.1 }, rotate: { min: 0, max: 360 }, alpha: { start: 1, end: 0.2 }, lifespan: { min: 420, max: 900 }, emitting: false }).setDepth(47);
    this.dust = s.add.particles(0, 0, 'spark', { speed: { min: 8, max: 52 }, scale: { start: 0.5, end: 0 }, rotate: { min: 0, max: 180 }, lifespan: { min: 400, max: 1100 }, gravityY: 26, blendMode: 'ADD', emitting: false }).setDepth(48);
    this.drip = s.add.particles(0, 0, 'dot', { speedY: { min: 20, max: 60 }, gravityY: 640, scaleX: 0.12, scaleY: 0.24, alpha: { start: 0.9, end: 0.3 }, tint: 0xbfe4ff, lifespan: 620, emitting: false }).setDepth(47);
  }
  private get(frame: string, depth: number, ox = 0.5, oy = 0.5): Phaser.GameObjects.Image { const im = this.free.pop() ?? this.s.add.image(0, 0, this.key, frame); return im.setFrame(frame).setOrigin(ox, oy).setDepth(depth).setVisible(true).setActive(true).setAlpha(1).clearTint().setFlipX(false).setBlendMode(Phaser.BlendModes.NORMAL); }
  private put(im: Phaser.GameObjects.Image | null | undefined): void { if (im) this.free.push(im.setVisible(false).setActive(false)); }
  sparkle(x: number, y: number, n: number, k: Kind): void { this.dust.setParticleTint(TONE[k].glow); this.dust.emitParticleAt(x + this.ox(), y + this.oy, n); }
  shatter(x: number, y: number, n = 5): void { this.frag.emitParticleAt(x + this.ox(), y + this.oy, n); }
  /** a frost flower blooms where ice takes hold of a roof */
  flower(x: number, y: number, z = 1): void { const im = this.get('flower', 39).setPosition(x + this.ox(), y + this.oy).setScale(0.05).setAngle(Math.random() * 60).setAlpha(0.95); this.flowers.push(im); this.s.tweens.add({ targets: im, scale: 0.42 * z, angle: im.angle + 14, duration: 620, ease: 'Back.easeOut' }); this.s.tweens.add({ targets: im, alpha: 0, delay: 1500, duration: 1400, onComplete: () => { const i = this.flowers.indexOf(im); if (i >= 0) { this.flowers.splice(i, 1); this.put(im); } } }); }
  clear(): void { for (const p of this.map.values()) this.drop(p); this.map.clear(); this.tip.setVisible(false); }
  private drop(p: Sp): void { this.put(p.up); this.put(p.dn); this.put(p.body); this.put(p.rim); this.put(p.crack); }
  update(sim: Sim, hx: number): void {
    const st = ++this.stamp, OX = this.ox(), OY = this.oy, low = quality.level === 2; for (const n of sim.dead.splice(0)) { const p = this.map.get(n); if (p) { this.drop(p); this.map.delete(n); } if (h(n.id, 1) < 0.7) this.frag.emitParticleAt(n.x + OX, n.y + OY, 2); if (h(n.id, 2) < 0.5) this.sparkle(n.x, n.y, 1, n.k); }
    for (const s of sim.strokes) this.stroke(sim, s, st, OX, OY, low, hx);
    for (const [n, p] of this.map) if (p.seen !== st) { this.drop(p); this.map.delete(n); }
    const l = sim.drawing; if (l && l.nodes.length) { const n = l.nodes[l.nodes.length - 1], t = this.s.time.now; this.tip.setVisible(true).setPosition(n.x + OX, n.y + OY).setTint(TONE[l.k].glow).setDisplaySize(170 + Math.sin(t / 70) * 22, 170 + Math.sin(t / 70) * 22).setAlpha(0.8); } else this.tip.setVisible(false);
  }
  private stroke(sim: Sim, s: Stroke, st: number, OX: number, OY: number, low: boolean, hx: number): void {
    const N = s.nodes, m = N.length, live = s.state === 'live', t = this.s.time.now; void sim;
    for (let i = 0; i < m; i++) {
      const n = N[i]; let p = this.map.get(n);
      if (!p) { const k = n.k, f = Math.floor(h(n.id, 3) * 6), d = 40 + (i % 9) * 0.001; p = { up: this.get(`${k}.f${f}`, d, 0.5, 100 / 104), dn: low && i % 2 ? null : this.get(`${k}.f${(f + 3) % 6}`, d - 0.5, 0.5, 100 / 104), body: this.get(`${k}.s${Math.floor(h(n.id, 4) * 4)}`, 41 + (i % 7) * 0.001), rim: this.get(`${k}.r${n.id % 2}`, 42), n, seen: st, done: false, setAt: -1 }; if (k === 'aurora') { p.up.setBlendMode(ADD); p.dn?.setBlendMode(ADD); } this.map.set(n, p); }
      p.seen = st; if (!live && p.setAt < 0) p.setAt = t + Math.min(i, m - i) * 16; if (live) p.setAt = -1;
      const near = Math.abs(n.x - hx) < 60, busy = live || n.age < 1.6 || s.state === 'fall' || n.hot > 0 || n.stress > 0.02 || t - p.setAt < 900 || near || n.k === 'aurora'; if (!busy && p.done) continue; p.done = !busy;
      const a = N[Math.max(0, i - 1)], b = N[Math.min(m - 1, i + 1)], ang = Math.atan2(b.y - a.y, b.x - a.x), up = Math.cos(ang) >= 0 ? 1 : -1, x = n.x + OX, y = n.y + OY, g = clamp(n.age / 0.42, 0, 1), sol = p.setAt < 0 ? 0 : clamp((t - p.setAt) / 380, 0, 1), th = (0.42 + 0.58 * (sol > 0 ? back(sol) : 0)) * Math.max(0.35, n.r / 9) * (0.55 + 0.45 * Math.min(1, n.hp * 1.4)) * (n.fat ? 1.3 : 1), jit = n.stress > 0.3 ? (Math.random() - 0.5) * n.stress * 2.4 : 0;
      p.body.setPosition(x + jit, y).setRotation(ang + (h(n.id, 5) - 0.5) * 0.22).setScale(0.5 * (0.5 + 0.5 * g), 0.5 * th);
      p.rim.setPosition(x + jit, y).setRotation(up > 0 ? ang : ang + Math.PI).setScale(0.5, 0.5 * (0.6 + 0.4 * sol) * Math.max(0.4, th)).setAlpha(0.55 + 0.45 * sol);
      // ferns: they shoot up, sway, and bow when it turns to ice
      const ga = clamp((n.age - 0.05 - h(n.id, 6) * 0.22) / 0.55, 0, 1), fe = ga > 0 ? back(ga) : 0, base = 0.24 + h(n.id, 7) * 0.24, sway = Math.sin(t / 900 + n.id) * 0.04 * (1 - sol * 0.7), tilt = (h(n.id, 8) - 0.5) * 0.9, bow = near ? clamp(1 - Math.abs(n.x - hx) / 60, 0, 1) : 0, end = Math.min(i, m - 1 - i) < 2 ? 1.25 : 1, top = n.k === 'fluff' ? 0.75 : n.k === 'aurora' ? 1 + 0.25 * Math.sin(t / 600 + i * 0.5) : 1 - sol * 0.6, sc = fe * base * end * (0.5 + 0.5 * Math.min(1, n.hp * 1.3));
      const nr = up > 0 ? ang : ang + Math.PI; p.up.setPosition(x, y).setRotation(nr + tilt + sway + bow * 0.6).setScale(sc * 0.96, sc * top * (1 - bow * 0.5)); if (p.dn) p.dn.setPosition(x, y).setRotation(nr + Math.PI - tilt * 0.8 - sway).setScale(sc * (n.k === 'aurora' ? 0.5 : 0.92), sc * (n.k === 'aurora' ? 0.3 : 0.86));
      const flash = p.setAt > 0 ? clamp(1 - Math.abs(t - p.setAt - 120) / 220, 0, 1) : 0, warm = clamp(n.hot * 2.6, 0, 1) * (1 - n.hp * 0.55), tint = warm > 0.02 ? Phaser.Display.Color.GetColor(255, 255 - warm * 70, 255 - warm * 120) : 0xffffff; p.body.setTint(tint); p.up.setTint(tint).setAlpha(n.k === 'aurora' ? 0.7 : 0.92); p.dn?.setTint(tint).setAlpha(n.k === 'aurora' ? 0.6 : 0.85); if (flash > 0) p.rim.setScale(0.5 + flash * 0.2, p.rim.scaleY + flash * 0.5);
      if (n.hot > 0 && Math.random() < 0.012 + n.hot * 0.03) this.drip.emitParticleAt(x + (Math.random() - 0.5) * 14, y + 8, 1);
      if (n.stress > 0.16) { p.crack ??= this.get('crack', 43); p.crack.setPosition(x + jit, y).setRotation(ang).setScale(0.28 + n.stress * 0.3).setAlpha(clamp(n.stress * 1.3, 0, 1)); } else if (p.crack) { this.put(p.crack); p.crack = undefined; }
    }
  }
}
