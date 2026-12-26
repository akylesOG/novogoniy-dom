import Phaser from 'phaser';
import { lacquerButton, lacquerLabel } from '../../fair';
import { W } from '../../core/style';
import { BENCH, GY, SCENE_K, T } from './art';
import { has, moulds } from './data';
import { emptyBody, liveBody } from './lathe';
import { clamp, fluid, Glass, MOULDS, type Control, type MouldId } from './sim';
import { ADD, ghost, near, NORMAL, Stage, type Host } from './stage';

export const X0 = 150;
type Grip = 'free' | 'burner' | 'tongs' | MouldId;
/**
 * THE LIVING GLASS. One finger, no modes: a stroke up or down turns the pipe, a finger that rests breathes, the tail can be pulled,
 * and the burner, tongs and moulds are things that lie on the bench. The burner stays lit where you leave it.
 */
export class Shape extends Stage {
  g = new Glass(); private body = emptyBody(); private grip: Grip | null = null; private px = 0; private py = 0; private lx = 0; private ly = 0; private vx = 0; private vy = 0; private still = 0; private tail = false; private breath = 0; private lung = 1; private swell = 0; private spinTo: number | null = null; private hold = 0;
  private bx = X0 + 80; private by = BENCH + 60; private burner: Phaser.GameObjects.Image; private flames: Phaser.GameObjects.Image[]; private halo: Phaser.GameObjects.Image; private core: Phaser.GameObjects.Image; private spill: Phaser.GameObjects.Image; private ring: Phaser.GameObjects.Image; private steel: Phaser.GameObjects.Graphics; private pipe: Phaser.GameObjects.Image; private grain: Phaser.GameObjects.TileSprite; private spark: Phaser.GameObjects.Particles.ParticleEmitter; private bits: Phaser.GameObjects.Particles.ParticleEmitter; private steam: Phaser.GameObjects.Particles.ParticleEmitter;
  private t = 0; private sndF = 0; private sndB = 0; private sndH = 0; private sndR = 0; private mould: { id: MouldId; im: Phaser.GameObjects.Image; t: number; out: boolean } | null = null; private icons: { k: Grip; im: Phaser.GameObjects.Image; x: number; y: number; s: number }[] = []; private cut: Phaser.GameObjects.Container & { w: number }; private cutOn = false; private busy = 0; private slide = -260; private hintN = 0; private spun = 0; private taught = false; private blown = 0; private over = false; private tongsK = 0; private maxBent = 0; private said: Record<string, number> = {}; private idle = 0; private teach: (() => void) | null = null; private dx0 = 0; private dy0 = 0;
  private more!: Phaser.GameObjects.Container; private coats = 0; private dipping = false;
  constructor(h: Host) {
    super(h); const s = h.s, L = h.lathe; L.clean(); L.setBody(this.body); L.go.setRotation(-Math.PI / 2).setPosition(X0, GY).setVisible(true).setDepth(100); L.zoom = 1; L.fade = 1; L.spin = 0;
    this.img(118, GY + 6, T('fork'), 90).setOrigin(0.5, 0).setScale(1, (BENCH - GY + 26) / 240); this.pipe = this.img(X0 + 4, GY, T('pipe'), 95).setOrigin(1, 0.5);
    // the grip: its spiral shows how the pipe turns
    this.grain = this.add(s.add.tileSprite(66, GY, 100, 28, h.art.tex('grip', 40, 48, (c) => { c.fillStyle = '#b05a34'; c.fillRect(0, 0, 40, 48); c.strokeStyle = 'rgba(255,214,150,0.8)'; c.lineWidth = 6; for (const d of [-48, 0, 48]) { c.beginPath(); c.moveTo(-5, d - 6); c.lineTo(45, d + 54); c.stroke(); } })).setDepth(96)); this.img(66, GY, h.art.tex('gripshade', 100, 28, (c) => { const g = c.createLinearGradient(0, 0, 0, 28); g.addColorStop(0, 'rgba(40,10,30,0.55)'); g.addColorStop(0.3, 'rgba(255,220,170,0.35)'); g.addColorStop(1, 'rgba(30,8,30,0.75)'); c.fillStyle = g; c.fillRect(0, 0, 100, 28); }), 97);
    this.halo = this.img(X0, GY, 'glow', 99).setBlendMode(ADD).setTint(0xff7a28); this.core = this.img(X0, GY, 'glow', 101).setBlendMode(ADD).setTint(0xffb050); this.spill = this.img(330, BENCH + 60, 'glow', 60).setBlendMode(ADD).setTint(0xff8a30);
    this.flames = [0, 1].map((i) => this.img(0, 0, T('flame'), 104 + i).setOrigin(0.5, 0.985).setBlendMode(i ? ADD : NORMAL)); this.burner = this.img(this.bx, this.by, T('burner'), 110).setOrigin(0.5, 0.1).setScale(0.92); this.ring = this.img(0, 0, 'glow', 900).setAlpha(0).setBlendMode(ADD);
    this.steel = this.add(s.add.graphics().setDepth(108)); this.spark = this.add(s.add.particles(0, 0, 'spark', { speedY: { min: -190, max: -60 }, speedX: { min: -50, max: 50 }, scale: { start: 0.32, end: 0 }, lifespan: 620, tint: [0xffd070, 0xff8a30], blendMode: 'ADD', emitting: false, maxParticles: 30 }).setDepth(112));
    this.bits = this.add(s.add.particles(0, 0, T('shardA'), { speed: { min: 80, max: 460 }, angle: { min: 0, max: 360 }, gravityY: 900, rotate: { start: 0, end: 540 }, scale: { min: 0.15, max: 0.62 }, alpha: { start: 1, end: 0, ease: 'Quint.easeIn' }, lifespan: { min: 800, max: 1500 }, tint: [0xffe0a0, 0xffa050, 0xd8f0ff, 0xffffff], emitting: false, maxParticles: 90 }).setDepth(130)); this.steam = this.add(s.add.particles(0, 0, 'bokeh', { speedY: { min: -120, max: -40 }, speedX: { min: -60, max: 60 }, scale: { start: 0.3, end: 1.5 }, alpha: { start: 0.45, end: 0 }, lifespan: 1200, tint: 0xf4e4d8, emitting: false, maxParticles: 50 }).setDepth(131));
    // tools lie on the bench
    const y = h.rows.bottom - 34, keys: Grip[] = [...(has(h.sv, 'tongs') ? ['tongs' as Grip] : []), ...moulds(h.sv)], step = Math.min(118, 470 / Math.max(1, keys.length)); keys.forEach((k, i) => { const x = 66 + i * step, im = this.img(x, y, k === 'tongs' ? T('tongs') : T('m.' + k), 200), sc = k === 'tongs' ? 0.92 : Math.min(0.36, (step + 8) / 300); im.setScale(sc); this.icons.push({ k, im, x, y, s: sc }); h.pos[k] = [x, y]; });
    this.cut = this.add(lacquerButton(s, h.P, W - 118, y, h.tt('cut'), () => this.finish(), { size: 32 })) as typeof this.cut; this.cut.setVisible(false); h.pos.cut = [W - 118, y];
    this.more = this.add(lacquerButton(s, h.P, 104, GY - 304, h.tt('more'), () => this.gather(), { size: 27 })) as typeof this.more; h.pos.more = [104, GY - 304];
    h.master.goto(384, 0); h.snd('gl.inhale', 0.7); this.tween({ targets: this, slide: 0, duration: 560, ease: 'Back.easeOut' }); if (h.q.get('glMould')) this.after(700, () => this.clamp(h.q.get('glMould') as MouldId));
  }
  /** back into the furnace for one more coat of glass, twice a ball */
  private gather(): void {
    if (this.over || this.busy > 0 || this.dipping || this.mould || this.coats >= 2) return; this.dipping = true; this.coats++; this.grip = null; this.breath = 0; this.teach?.(); this.teach = null; this.h.hint(''); this.h.snd('gl.click', 0.5);
    this.tween({ targets: this, slide: -640, duration: 420, ease: 'Sine.easeIn', onComplete: () => { this.g.gather(); this.h.snd('gl.flame', 1, 0.8); this.h.buzz(20); this.spark.explode(12, 104, GY - 170); this.tween({ targets: this, slide: 0, duration: 520, delay: 260, ease: 'Back.easeOut', onComplete: () => { this.dipping = false; } }); } });
  }
  get flamePower(): number { return clamp((330 - (this.by - 12 - (GY + this.g.radiusAt(clamp(this.bx - X0, 0, this.g.L)) * 0.9))) / 190); }

  down(x: number, y: number): void {
    if (this.over || this.busy > 0 || this.dipping) return; this.teach?.(); this.teach = null; this.idle = 0; this.dx0 = x; this.dy0 = y; this.px = this.lx = x; this.py = this.ly = y; this.vx = this.vy = 0; this.still = 0; this.hold = 0; const ic = this.icons.find((i) => Math.abs(i.x - x) < 62 && Math.abs(i.y - y) < 70);
    if (ic) { this.grip = ic.k; this.h.snd('gl.click', 0.5); ic.im.setVisible(false); return; }
    if (this.mould && !this.mould.out && Math.abs(x - X0 - 130) < 170 && y > GY + 90 && y < GY + 200) { this.unclamp(); return; }
    if (Math.abs(x - this.bx) < 88 && y > this.by - 60 && y < this.by + 215) { this.grip = 'burner'; this.h.snd('gl.click', 0.4, 0.7); return; }
    if (y < GY - 150 && this.h.master.hit(x, y)) { this.h.master.poke(); return; }
    this.grip = 'free'; this.tail = Math.abs(x - (X0 + this.g.L)) < 84 && Math.abs(y - GY) < 120; this.lung = 1;
  }
  move(x: number, y: number): void { this.px = x; this.py = y; }
  up(): void {
    if (this.grip && this.grip !== 'free' && this.grip !== 'burner' && Math.hypot(this.px - this.dx0, this.py - this.dy0) < 30) this.nudge(this.grip);
    if (this.grip && this.grip in MOULDS) { if (this.py < BENCH + 130) this.clamp(this.grip as MouldId); }
    if (this.grip && this.grip !== 'free' && this.grip !== 'burner') { const i = this.icons.find((q) => q.k === this.grip); if (i && !(this.mould && this.mould.id === this.grip)) { i.im.setVisible(true).setAlpha(0); this.tween({ targets: i.im, alpha: 1, duration: 240 }); } } this.grip = null; this.tail = false; this.tongsK = 0; this.h.snd('gl.click', 0.15, 0.6);
  }
  private clamp(id: MouldId): void { if (this.dipping) return; this.h.hint(''); if (this.mould) this.unclamp(true); const im = this.img(X0, GY + 300, T('m.' + id), 80).setOrigin(0.5, 24 / 340).setRotation(-Math.PI / 2); this.tween({ targets: im, y: GY, duration: 260, ease: 'Back.easeOut' }); this.mould = { id, im, t: 0, out: false }; this.icons.find((i) => i.k === id)?.im.setVisible(false); this.h.snd('gl.wood', 0.9); this.h.buzz(12); this.once('mould', 'h.mould'); this.grip = this.grip ? 'free' : null; this.tail = false; this.still = 0; }
  private unclamp(quick = false): void { const m = this.mould; if (!m || m.out) return; m.out = true; this.h.snd('gl.wood', 0.6, 1.3); this.tween({ targets: m.im, y: GY + 420, alpha: 0, duration: quick ? 160 : 420, delay: quick ? 0 : 160, ease: 'Cubic.easeIn', onComplete: () => m.im.destroy() }); this.after(quick ? 0 : 180, () => { if (this.mould === m) this.mould = null; }); const i = this.icons.find((q) => q.k === m.id); if (i) this.after(500, () => i.im.setVisible(true).setAlpha(1)); }
  /** a tapped tool hops toward the glass: it wants to be dragged there */
  private nudge(k: Grip): void { const i = this.icons.find((q) => q.k === k); if (!i) return; this.h.hint(this.h.tt('h.drag')); this.hintN = 3; i.im.setVisible(true).setAlpha(1); this.tween({ targets: i.im, x: i.x + 40, y: i.y - 120, duration: 260, yoyo: true, ease: 'Sine.easeOut' }); }
  private once(k: string, hint: string): void { const n = this.h.sv.seen['h.' + k] ?? 0; if (n < 2) { this.h.sv.seen['h.' + k] = n + 1; this.h.hint(this.h.tt(hint)); this.hintN = 5; } }
  private tell(k: string, gap = 14): void { if (this.t - (this.said[k] ?? -99) < gap) return; if (this.h.master.say('m.' + k)) this.said[k] = this.t; }

  update(dt: number): void {
    this.t += dt; const { g, h } = this, m = h.master; if (this.busy > 0) { this.busy -= dt; if (this.busy <= 0) this.fresh(); }
    // the finger: speed over a short window decides between turning and breathing
    const k = 1 - Math.exp(-dt * 22); this.vx += ((this.px - this.lx) / dt - this.vx) * k; this.vy += ((this.py - this.ly) / dt - this.vy) * k; this.lx = this.px; this.ly = this.py; const v = Math.hypot(this.vx, this.vy), free = this.grip === 'free'; this.still = free && v < 70 ? this.still + dt : 0; if (free) this.hold += dt;
    const c: Control = { flame: null, breath: 0, pull: 0, pinch: null, mould: this.mould && !this.mould.out ? MOULDS[this.mould.id] : null };
    if (free) { const turning = Math.abs(this.vy) > 60 && (!this.tail || Math.abs(this.vy) > Math.abs(this.vx) * 1.2); if (turning) { this.spinTo = clamp(this.vy / 74, -17, 17); g.omega = near(g.omega, Math.abs(this.spinTo) > Math.abs(g.omega) || Math.sign(this.spinTo) !== Math.sign(g.omega) ? this.spinTo : g.omega, 9, dt); this.spun += dt; } if (this.tail && Math.abs(this.vx) > 24) { c.pull = this.vx * 0.9; if (g.L > 505 && c.pull > 0) c.pull = 0; if (this.t - this.sndR > 0.26 && fluid(g.heatAt(g.L * 0.8)) > 0.15) { this.sndR = this.t; h.snd('gl.stretch', clamp(Math.abs(this.vx) / 260), 0.7 + g.L / 520); } if (g.L > 330) this.tell('pull', 40); } }
    const want = this.still > 0.13 && this.lung > 0 ? 1 : 0; if (want && this.breath < 0.05 && this.still < 0.2) h.snd('gl.inhale', 0.35, 1.2); this.breath = near(this.breath, want * (this.lung > 0.18 ? 1 : 0.45), want ? 3.2 : 11, dt); if (want) this.lung = Math.max(0.05, this.lung - dt / 7); else this.lung = Math.min(1, this.lung + dt);
    if (this.breath > 0.03) { c.breath = this.breath * Math.min(g.L > 520 ? 0.12 : 1, clamp((192 - g.maxR) / 22, 0.25)); if (g.maxR > 172) this.tell('big', 30); }
    if (this.grip === 'burner') { this.bx = near(this.bx, clamp(this.px, 70, W - 60), 26, dt); this.by = near(this.by, clamp(this.py - 110, GY + 90, h.rows.bottom - 230), 26, dt); } const minY = GY + g.radiusAt(clamp(this.bx - X0, 0, g.L)) + 46; const by = Math.max(this.by, this.mould ? GY + 190 : minY); if (this.grip === 'burner' && this.by < minY - 6) this.by = minY - 6;
    const p = this.mould ? 0 : this.flamePower; if (p > 0) c.flame = { s: this.bx - X0, power: p };
    if (this.grip === 'tongs') { const on = this.px > X0 + 16 && this.px < X0 + g.L - 8 && this.py < BENCH + 190; this.tongsK = near(this.tongsK, on ? 1 : 0, 8, dt); if (on) c.pinch = { s: this.px - X0, k: this.tongsK }; }
    if (this.grip && this.grip in MOULDS && this.py < BENCH - 40) this.clamp(this.grip as MouldId);
    this.more.setVisible(!this.over && this.busy <= 0 && !this.dipping && !this.mould && this.coats < 2);
    if (!this.over && this.busy <= 0 && !this.dipping) {
      const o = g.step(dt, c); this.swell = near(this.swell, o.swell, 8, dt); if (o.swell > 0.1) this.blown += dt; if (o.popped !== null) this.pop();
      if (this.mould && !this.mould.out) { this.mould.t += dt; if (o.full > 0.86) { h.snd('gl.ring', 0.8); h.snd('gl.steam', 0.9); h.snd('gl.wood', 1, 0.8); h.buzz([10, 30, 18]); this.steam.explode(16, X0 + g.L * 0.5, GY); g.chill(); this.said.mould = -99; this.tell('mould'); h.hint(''); this.unclamp(); } }
      if (g.pinched > 0.1 && this.t - this.sndR > 0.3) { this.sndR = this.t; h.snd('gl.squeeze', 0.7); } if (this.tongsK > 0.9 && g.radiusAt(this.px - X0) < 26) this.tell('pinch', 60);
      // what the master thinks
      const cold = g.heat < 0.36; if (c.breath > 0.5 && cold && !c.mould) this.tell('cold', 9); else if (g.thin < 0.2 && c.breath > 0.2) this.tell('thin', 7); else if (g.bent > 46 && g.bent > this.maxBent) { this.maxBent = g.bent + 12; this.tell('sag', 6); } else if (g.heat > 0.98 && g.bent > 24) this.tell('heat', 12); else if (Math.abs(g.omega) > 14.5) this.tell('spin', 25); else if (this.blown > 2 && g.maxR > 82 && g.bent < 14 && this.breath < 0.1) this.tell('nice', 60);
      this.hints(dt, cold);
    }
    this.draw(dt, p, by, c); m.brow = near(m.brow, clamp(this.breath + (g.thin < 0.22 ? 1.2 : 0)), 6, dt); m.update(dt, g.heat * 0.7);
  }
  private hints(dt: number, cold: boolean): void {
    this.hintN -= dt; const h = this.h, first = h.sv.made < 2; this.idle = this.grip ? 0 : this.idle + dt; if (this.mould && !this.mould.out && this.idle > 1.6 && !this.teach) { h.hint(h.tt('h.mould')); this.hintN = 5; this.teach = ghost(this, [[470, BENCH + 170]], 1500); } if (!this.cutOn && this.idle > 3 && !this.teach) { h.hint(h.tt('h.first')); this.hintN = 5; this.teach = ghost(this, [[470, BENCH + 170]], 1500); } if (first && this.t > 0.7 && this.t < 1 && this.hintN <= 0) { h.hint(h.tt('h.first')); this.hintN = 9; }
    if (first && !this.taught && this.blown > 0.45) { this.taught = true; if (this.spun < 0.5) { h.hint(h.tt('h.turn')); this.hintN = 6; } }
    if (this.taught && this.spun > 1.2 && this.hintN > 1 && this.t < 14) this.hintN = 0.01;
    if (this.hintN < 0 && this.hintN > -0.5) { h.hint(''); this.hintN = -1; } if (first && this.hintN <= -1) { if (cold && this.blown > 0.6 && this.flamePower * Math.exp(-(((this.bx - X0 - this.g.L / 2) / (this.g.L / 2)) ** 2)) < 0.3) { h.hint(h.tt('h.fire')); this.hintN = 4; } }
    if (!this.cutOn && (this.g.maxR > 58 || this.t > 7 || this.g.L > 200)) { this.cutOn = true; this.teach?.(); this.teach = null; this.cut.setVisible(true).setAlpha(0); this.tween({ targets: this.cut, alpha: 1, duration: 300 }); if (first) this.after(6000, () => { h.hint(h.tt('h.done')); this.hintN = 4; }); }
  }
  private draw(dt: number, p: number, by: number, c: Control): void {
    const { g, h } = this, L = h.lathe, x0 = X0 + this.slide, jig = c.breath * Math.sin(this.t * 47) * 0.5; liveBody(g, this.body); L.touchBody(); L.spin = g.theta; L.go.setPosition(x0, GY + jig); this.pipe.x = x0 + 4; this.grain.x = x0 - 84; this.grain.tilePositionY = -g.theta * 14; this.grain.tilePositionX = 0;
    const heat = g.heat, R = g.maxR, cx = x0 + g.L * 0.52, fl = 0.94 + 0.06 * Math.sin(this.t * 11) * Math.sin(this.t * 7.3), H2 = clamp((heat - 0.2) / 0.7); this.halo.setPosition(cx, GY).setDisplaySize((g.L + 260) * fl, (R * 2 + 280) * fl).setAlpha(H2 * 0.5); this.core.setPosition(cx, GY).setDisplaySize(g.L + 60, R * 2 + 60).setAlpha(H2 * H2 * 0.1); this.spill.setDisplaySize(760, 250).setAlpha(0.2 + H2 * 0.35); L.warm = 0.6 + p * 0.6;
    // flame: leans, flickers, flattens where it meets the glass
    const my = by - 0, reach = c.mould ? 120 : clamp(my - (GY + g.radiusAt(clamp(this.bx - X0, 0, g.L)) * 0.72), 60, 330), over = this.bx > x0 - 20 && this.bx < x0 + g.L + 20, len = over ? reach + 46 : 300; this.flames.forEach((f, i) => { const w = Math.sin(this.t * (13 + i * 4) + i * 2) * 0.05 + Math.sin(this.t * (29 + i * 9)) * 0.035; f.setPosition(this.bx + (i ? 3 : -3), my + 8).setScale((over ? 1.12 : 0.85) * (1 - w), (len / 330) * (1 + w * 1.6)).setRotation(w * 0.35 + (i ? 0.02 : -0.02)).setAlpha(i ? 0.34 : 0.8).setFlipX(((this.t * 9 + i) | 0) % 2 === 0); }); this.burner.setPosition(this.bx, my);
    if (p > 0.55 && Math.random() < dt * 7) this.spark.emitParticleAt(this.bx, my - reach, 1); if (this.t - this.sndF > 0.6) { this.sndF = this.t; h.snd('gl.flame', 0.55 + p * 0.6, 0.85 + p * 0.3); }
    if (this.breath > 0.12 && this.t - this.sndB > 0.21) { this.sndB = this.t; h.snd('gl.breath', this.breath, 1.35 - R / 260); if (this.swell > 0.15) h.buzz(4); } if (g.thin < 0.24 && this.t - this.sndH > 0.25) { this.sndH = this.t; h.snd('gl.hum', clamp((0.26 - g.thin) / 0.1), 0.8 + (0.24 - g.thin) * 2); }
    if (this.grip === 'free') this.ring.setPosition(this.px, this.py).setTint(0xffd8a0).setDisplaySize(170 + this.breath * 90, 170 + this.breath * 90).setAlpha(0.1 + this.breath * 0.26); else this.ring.setAlpha(0);
    // tongs: two springy arms, one jaw above, one below
    const s = this.steel.clear(); if (this.grip === 'tongs') { const x = this.px, on = this.tongsK, r = Math.max(10, g.radiusAt(clamp(x - X0, 0, g.L))), y = Math.max(this.py - 60, GY + 120, on > 0.05 ? GY + r + 70 : 0), gap = (1 - on) * 26, top = on > 0.05 ? GY - r - gap : y - 150, bot = on > 0.05 ? GY + r + gap : y - 116, arm = (d: number, ty: number, w: number): void => { for (const [col, ww, dx] of [[0x241c38, w + 5, 0], [0x9a8eb0, w, 0], [0xf4e8e0, w * 0.3, -2]] as const) { s.lineStyle(ww, col, 1); s.beginPath(); for (let i = 0; i <= 14; i++) { const t = i / 14, b = Math.sin(t * Math.PI) * (d > 0 ? 34 : 58) * d, X = x + b + dx + (1 - t) * 4 * d, Y = y + (ty - y) * t; if (i) s.lineTo(X, Y); else s.moveTo(X, Y); } s.strokePath(); } s.fillStyle(0x3a2a3c, 1).fillRoundedRect(x - 13, ty - (d < 0 ? 11 : 0), 26, 11, 4); }; arm(-1, top, 9); arm(1, bot, 9); s.fillStyle(0x241c38, 1).fillCircle(x, y, 13).fillStyle(h.P.gold, 1).fillCircle(x, y, 9); }
    if (this.grip && this.grip in MOULDS) { const i = this.icons.find((q) => q.k === this.grip)!; i.im.setVisible(true).setPosition(this.px, this.py - 70).setScale(near(i.im.scaleX, 0.62, 12, dt)).setDepth(210); } else for (const i of this.icons) { if (i.im.x !== i.x || i.im.y !== i.y) i.im.setPosition(i.x, i.y).setScale(i.s).setDepth(200); }
  }
  private pop(): void {
    const { h, g } = this; h.snd('gl.smash', 1); h.buzz([30, 30, 60]); for (let i = 0; i < 44; i++) { const t = Math.random(), x = X0 + t * g.L, r = g.radiusAt(t * g.L); this.bits.emitParticleAt(x, GY + (Math.random() * 2 - 1) * r, 1); }
    this.h.lathe.go.setVisible(false); this.halo.setAlpha(0); this.core.setAlpha(0); this.busy = 1.5; this.grip = null; this.breath = 0; h.sv.shards++; h.sv.broken++; h.put(); h.master.say('m.pop', true); if (this.mould) { const m = this.mould; m.im.destroy(); this.icons.find((i) => i.k === m.id)?.im.setVisible(true).setAlpha(1); this.mould = null; } const t = this.add(lacquerPop(h, h.tt('g.shard'), 400, GY + 40)); this.tween({ targets: t, y: GY - 40, alpha: 0, delay: 900, duration: 700 });
  }
  private fresh(): void { this.g = new Glass(); this.coats = 0; this.maxBent = 0; this.blown = 0; this.slide = -260; this.h.lathe.go.setVisible(true); this.tween({ targets: this, slide: 0, duration: 520, ease: 'Back.easeOut' }); this.h.snd('gl.inhale', 0.6); this.cutOn = false; this.cut.setVisible(false); this.bx = X0 + 80; this.by = BENCH + 60; }
  /** a crack of cold iron, and the ornament is yours */
  private finish(): void { if (this.over || this.busy > 0 || this.g.maxR < 24) return; this.over = true; this.grip = null; this.h.hint(''); this.h.snd('gl.click', 1); this.h.snd('gl.ting', 0.9, 0.8 + 50 / this.g.maxR); this.h.buzz(14); liveBody(this.g, this.body); this.h.go('silver'); }
  get info(): object { const { g } = this; return { L: g.L, R: g.maxR, heat: g.heat, thin: g.thin, bent: g.bent, omega: g.omega, breath: this.breath, bx: this.bx, by: this.by, x0: X0, gy: GY, busy: this.busy, cut: this.cutOn, mould: this.mould?.id ?? null, grip: this.grip, k: SCENE_K }; }
}
export const lacquerPop = (h: Host, t: string, x: number, y: number): Phaser.GameObjects.Container => lacquerLabel(h.s, h.P, x, y, t, { size: 26, quiet: true }).setDepth(1400);
