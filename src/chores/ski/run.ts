import Phaser from 'phaser';
import { audio } from '../../core/audio';
import { H, W } from '../../core/style';
import { glassLabel, mix } from '../../forest';
import { shedSnow } from '../../forest';
import { rng } from '../../world/rng';
import { baker, bakeProps, BOUGH, routePalette, type Baker } from './art';
import { Course, PPM, quality, type Ghost, type Medal, type Thing } from './course';
import { Beast, Flock } from './fauna';
import type { Who } from './folk';
import { MEET, text, type Meet, type Setup } from './menu';
import * as R from './rig';
import { buzz, sound } from './sound';
import { World } from './world';

type Img = Phaser.GameObjects.Image; type Txt = Phaser.GameObjects.Text;
export type State = 'ready' | 'ski' | 'range' | 'loop' | 'tea' | 'finish' | 'over';
export interface Result { setup: Setup; time: number; win: boolean; medal: Medal; q: number; rhythm: number; shots: number; jump: number; met: Meet[]; ghost: Ghost; faults: number }
export interface RunOpts { auto: number; speed: number; fast: boolean; meet?: string; time?: number }
export interface Host { rows: { top: number; bottom: number; left: number; right: number }; tt(k: string, v?: Record<string, string | number>): string; hint(t: string): void; done(r: Result): void; veteran: number }

const G = 1550, D2R = Math.PI / 180, cl = R.cl;
/** anyone on the trail besides the player */
class Actor {
  x = 0; v = 0; lane = 0; laneTo = 0; p = 0; near = true; T = 0.62; yieldT = 0; asked = 0; flailT = 0; passed = false; done = false; bubble?: Phaser.GameObjects.Container; bubbleT = 0; home = 0; hidden = false; wait = 0; tiredT = 0; said: Record<string, number> = {};
  rig: R.Skier; constructor(run: Run, readonly who: Who, readonly scale = 0.66) { this.rig = new R.Skier(run.s, run.b, who, scale); run.w.actors.addAt(this.rig.root, 0); }
}

/** One run down the trail: input, physics, rivals, events, camera, HUD. */
export class Run {
  readonly b: Baker; readonly w: World; readonly course: Course; readonly P; private rows; state: State = 'ready';
  // the skier
  kid: R.Skier; x = 0; y = 0; v = 0; vy = 0; ground = true; airT = 0; private slopeA = 0; private jumpX = 0; private bestJump = 0;
  // rhythm
  p = 9; T = 0.52; near = true; private side = -1; private free = true; flow = 0; private pushAt = -9; private wasDouble = false; private streak = 0; perfect = 0; good = 0; bad = 0; private dbl = false; private grade = 0;
  breath = 1; private warm = 0; crouch = false; private crouchT = 0; private downs = new Map<number, { side: number; t: number; y: number; used: boolean }>(); private flailT = 0; private tumble = 0; private snowy = 0; private slideT = 0;
  // the trail
  private actors: Actor[] = []; rival: Actor; private gap = 0; private rivalLeft = 0; private things = new Map<Thing, Phaser.GameObjects.GameObject[]>(); private beasts: { o: Beast; x: number; v: number; lane: number; t: number; kind: Meet; dir: number }[] = []; private flocks: Flock[] = []; private gifts: { im: Img; x: number }[] = []; private moroz?: Actor;
  private gust = 0; faults = 0; clean = 0; shots = 0; private met: Meet[] = []; private trail: number[] = []; private nextSample = 0; private choices: number[] = [];
  t = 0; private clock = 0; private cy = 0; private z = 1; private ax = 220; private ay = H * 0.6; private meets: { x: number; k: Meet }[] = [];
  // range
  private aim = { x: 0, y: 0, ox: 0, oy: 0, vy: 0 }; private aimIm: Img; private targets: { im: Img; line?: Phaser.GameObjects.Rectangle; x: number; y: number; r: number; up: boolean; sw: number }[] = []; private shot = 0; private hold = 0; private calm = 0; private pulse = 120; private beatT = 0; private balls: { im: Img; t: number; x0: number; y0: number; x1: number; y1: number; hit: number }[] = []; private tossT = 9; private stateT = 0; private loops = 0; private loopA = 0; private loopV = 0; private pips: Img[] = []; private rx = 0;
  // HUD
  private pads: { base: Img; ring: Img }[] = []; private act: Phaser.GameObjects.Container; private actTxt: Txt; private actG: Phaser.GameObjects.Graphics; private action: 'shout' | 'cut' | 'tea' | null = null; private prof: Phaser.GameObjects.Graphics; private profBg: Phaser.GameObjects.Graphics; private timeTxt: Txt; private gapTxt: Txt; private pops: Txt[] = []; private popI = 0; private stepTxt: Txt; private warnBox: Phaser.GameObjects.Container; private warnIcon: Txt; private warnT = 0; private hintT = 0; private hinted: Record<string, number> = {};
  private spray: Phaser.GameObjects.Particles.ParticleEmitter; private powder: Phaser.GameObjects.Particles.ParticleEmitter; private gold: Phaser.GameObjects.Particles.ParticleEmitter; private puff: Phaser.GameObjects.Particles.ParticleEmitter; private lines: Phaser.GameObjects.Particles.ParticleEmitter; private marks: Img[] = []; private markI = 0; private ball: Phaser.GameObjects.Container; private cup: Phaser.GameObjects.Graphics; private puffT = 0;
  private rnd = rng(Date.now() & 0xffffff); readonly glideK: number; readonly gripK: number;

  constructor(readonly s: Phaser.Scene, readonly host: Host, readonly set: Setup, readonly o: RunOpts, private ghost?: Ghost) {
    const P = (this.P = routePalette(set.route)), b = (this.b = baker(s, P)); this.rows = host.rows; if (o.auto) this.rnd = rng(set.seed);
    const c = (this.course = new Course(set.route, set.seed, set.hard, o.fast)); bakeProps(b, set.route, set.seed);
    const d = set.wax - set.snow; this.glideK = d > 0 ? Math.pow(0.93, d) : d < 0 ? 1.035 : 1; this.gripK = d > 0 ? 1.12 : d < 0 ? (d === -1 ? 0.74 : 0.5) : 1;
    this.w = new World(s, b, c, set.route, set.seed); const w = this.w; w.clear = c.things.filter((t) => ['range', 'tea', 'finish', 'bough'].includes(t.kind)).map((t) => ({ x: t.kind === 'bough' ? t.x + 150 : t.x + 140, w: t.kind === 'bough' ? 190 : t.kind === 'range' ? 560 : 260 }));
    const dots = (tex: string, cfg: Phaser.Types.GameObjects.Particles.ParticleEmitterConfig) => { const e = s.add.particles(0, 0, tex, { emitting: false, ...cfg }); w.actors.add(e); return e; };
    for (let i = 0; i < 26; i++) { const m = s.add.image(-9999, 0, 'ski.herring').setScale(0.62, 0.5); w.actors.add(m); this.marks.push(m); }
    this.kid = new R.Skier(s, b, 'kid', 0.68); w.actors.add(this.kid.root);
    this.powder = dots('bokeh', { speedX: { min: -190, max: 30 }, speedY: { min: -120, max: -10 }, scale: { start: 0.25, end: 1.15 }, alpha: { start: 0.5, end: 0 }, lifespan: { min: 500, max: 1000 }, tint: P.snowLit });
    this.spray = dots('dot', { speedX: { min: -260, max: -30 }, speedY: { min: -210, max: -20 }, gravityY: 620, scale: { start: 0.34, end: 0.05 }, lifespan: { min: 300, max: 620 }, tint: [P.snowLit, P.snow] });
    this.gold = dots('spark', { speedX: { min: -140, max: -20 }, speedY: { min: -110, max: 30 }, scale: { start: 0.55, end: 0 }, alpha: { start: 1, end: 0 }, lifespan: { min: 500, max: 1100 }, tint: [0xffd98a, 0xfff4d6, 0xffb35c], blendMode: 'ADD' });
    this.puff = dots('bokeh', { speedX: { min: 10, max: 60 }, speedY: { min: -40, max: -10 }, scale: { start: 0.14, end: 0.7 }, alpha: { start: 0.55, end: 0 }, lifespan: 900, tint: 0xf4f8ff });
    this.ball = s.add.container(0, 0, [s.add.image(-6, -58, 'ski.cap').setScale(0.62), s.add.rectangle(40, 52, 150, 9, 0xc83a44).setRotation(0.5), s.add.rectangle(-38, 48, 130, 9, 0xc83a44).setRotation(-0.9), s.add.image(0, 0, 'ski.ball')]).setVisible(false); w.actors.add(this.ball); this.cup = s.add.graphics().setVisible(false); this.cup.fillStyle(0xb8541a).fillRoundedRect(-11, -20, 22, 30, 4).fillStyle(0xf0a040, 0.9).fillRect(-8, -17, 6, 12).fillStyle(0xd9dde6).fillRoundedRect(-13, -6, 26, 18, 4).lineStyle(4, 0xd9dde6).strokeCircle(16, 2, 7).fillStyle(0xffffff, 0.8).fillRect(-9, -3, 4, 11); w.actors.add(this.cup);
    this.lines = s.add.particles(0, 0, 'px', { emitting: false, x: { min: W, max: W + 260 }, y: { min: H * 0.16, max: H * 0.82 }, speedX: { min: -1900, max: -1300 }, scaleX: { min: 50, max: 170 }, scaleY: { min: 1.5, max: 3 }, alpha: { start: 0.4, end: 0 }, lifespan: 620, tint: P.snowLit }).setDepth(65);
    this.rival = new Actor(this, set.rival === 'ghost' ? 'kid' : set.rival); if (set.rival === 'ghost') { this.rival.rig.tintTo(1, 0x9fdcff); this.rival.rig.root.setAlpha(0.42); }
    this.rival.x = 215; this.rival.lane = this.rival.laneTo = 1; this.gap = 215; this.rivalLeft = c.end - 215;
    // rare and not so rare meetings
    const r = this.rnd, pool: Meet[] = []; if (o.meet) pool.push(o.meet as Meet); else { if (r() < 0.75) pool.push('hare'); if (r() < 0.6) pool.push('finch'); if (r() < 0.45) pool.push('fox'); if (r() < 0.2) pool.push('elk'); if (r() < 0.09) pool.push('moroz'); if (set.route === 'evening' && r() < 0.35) pool.push('aurora'); }
    const L = c.end; pool.sort(() => r() - 0.5).slice(0, 4).forEach((k, i, a) => this.meets.push({ k, x: L * (o.meet ? 0.12 : 0.1 + ((i + 0.25 + r() * 0.5) / a.length) * 0.78) }));
    // ── HUD
    const R0 = this.rows, D = 1000; this.aimIm = s.add.image(0, 0, 'ski.aim').setDepth(D).setVisible(false);
    for (const x of [112, W - 112]) { const y = R0.bottom - 92; this.pads.push({ base: s.add.image(x, y, 'ski.pad').setDepth(D).setAlpha(0.6).setFlipX(x < 300), ring: s.add.image(x, y, 'ski.ring').setDepth(D).setTint(0xffd27a).setAlpha(0) }); }
    this.actG = s.add.graphics(); this.actTxt = text(s, 0, 0, '', 34); this.act = s.add.container(W / 2, R0.bottom - 92, [this.actG, this.actTxt]).setDepth(D).setVisible(false);
    this.profBg = s.add.graphics().setDepth(D); this.prof = s.add.graphics().setDepth(D + 1); this.timeTxt = text(s, R0.right - 8, R0.top + 22, '0:00', 32, { ox: 1 }).setDepth(D); this.gapTxt = text(s, R0.right - 8, R0.top + 56, '', 26, { ox: 1 }).setDepth(D); this.drawProfile();
    for (let i = 0; i < 5; i++) this.pops.push(text(s, 0, 0, '', 36).setDepth(D).setAlpha(0)); this.stepTxt = text(s, 0, 0, '', 30, { col: 0xffd98a }).setDepth(D).setAlpha(0);
    this.warnIcon = text(s, 0, 0, '', 44); const wg = s.add.graphics(); wg.fillStyle(0xd9502f, 0.94).fillCircle(0, 0, 44).lineStyle(4, 0xfff0d0, 0.95).strokeCircle(0, 0, 44); this.warnBox = s.add.container(W - 74, H * 0.42, [wg, this.warnIcon]).setDepth(D).setVisible(false);
    const gate = s.add.image(150, 0, 'ski.gate').setOrigin(0.5, 0.97).setScale(0.86); gate.y = c.y(150) + 4; w.back.add([gate, text(s, 150, gate.y - 262, host.tt('start'), 36)]);
    this.x = 0; this.y = this.cy = c.y(0); sound.start(set.route); this.kid.to(R.stand(0), 1); this.hint('tap', 99); this.frame(0.016);
    const inp = s.input;
    // second thumb only while skiing (the rest of the game is single-touch): pointers = mouse + one touch by default
    const mgr = inp.manager as { pointers: Phaser.Input.Pointer[]; pointersTotal: number; activePointer: Phaser.Input.Pointer }, had = mgr.pointers.length;
    if (had < 3) { inp.addPointer(3 - had); s.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { mgr.pointersTotal -= mgr.pointers.length - had; mgr.pointers.length = had; mgr.activePointer = mgr.pointers[0]; }); }
    inp.on('pointerdown', this.down, this); inp.on('pointerup', this.up, this); inp.on('pointerupoutside', this.up, this); inp.on('pointermove', this.move, this);
    const kd = (e: KeyboardEvent) => { if (e.repeat) return; const k = ({ ArrowLeft: 0, KeyA: 0, ArrowRight: 1, KeyD: 1, ArrowDown: 2, Space: 3 } as Record<string, number>)[e.code]; if (k === undefined) return; if (k === 3) this.doAction(); else this.press(90 + k, k % 2, 0); }, ku = (e: KeyboardEvent) => { const k = ({ ArrowLeft: 0, KeyA: 0, ArrowRight: 1, KeyD: 1, ArrowDown: 2 } as Record<string, number>)[e.code]; if (k !== undefined) this.release(90 + k); }; s.input.keyboard?.on('keydown', kd); s.input.keyboard?.on('keyup', ku);
    s.events.once('shutdown', () => sound.stop());
  }

  // ───────────────────────────── input ─────────────────────────────
  private down(p: Phaser.Input.Pointer): void {
    if (p.y < this.rows.top + 90 && p.x < 180) return;
    if (this.action && Math.abs(p.x - this.act.x) < 128 && Math.abs(p.y - this.act.y) < 62) { this.doAction(); return; }
    this.press(p.id, p.x < W / 2 ? 0 : 1, p.y);
  }
  private up(p: Phaser.Input.Pointer): void { this.release(p.id); }
  private move(p: Phaser.Input.Pointer): void {
    const d = this.downs.get(p.id); if (!d || !p.isDown) return;
    if (this.state === 'range') { this.aim.x += (p.x - p.prevPosition.x) * 1.15; this.aim.y += (p.y - p.prevPosition.y) * 1.15; return; }
    if (this.state === 'ski' && !d.used && d.y - p.y > 80) { d.used = true; this.hop(0.7); } // a flick up hops too
  }
  press(id: number, side: number, y: number): void {
    if (this.downs.has(id)) return; this.downs.set(id, { side, t: this.clock, y, used: false });
    if (this.state === 'ready') { this.state = 'ski'; this.hintT = 6; this.rival.said.start = 1; if (this.rival.who !== 'kid') this.talk(this.rival, 'start'); this.push(side); return; }
    if (this.state === 'range') { this.hold = 0.001; return; }
    if (this.state === 'loop') { this.loopV = Math.min(3.4, this.loopV + (side !== this.side ? 0.62 : 0.2)); this.side = side; sound.beat(0.34, 0.2, 0, true); audio.play('ski.push', { volume: 0.5 }); return; }
    if (this.state !== 'ski' || this.tumble > 0) return;
    if (!this.ground) return;
    if (this.downhill) { this.crouch = true; return; }
    if (this.downs.size > 1 && this.clock - this.pushAt < 0.11 && !this.wasDouble && side !== this.side) this.upgrade(); else this.push(side);
  }
  release(id: number): void {
    const d = this.downs.get(id); this.downs.delete(id); if (!d) return;
    if (this.state === 'range') { if (this.hold > 0) this.fire(); return; }
    if (!this.downs.size && this.crouch) { if (!d.used && this.crouchT > 0.12) this.hop(cl(0.3 + this.crouchT)); this.crouch = false; }
  }
  private get slope(): number { return this.course.slope(this.x); }
  get downhill(): boolean { return this.slope > 0.125 && this.v > 200; }
  get uphill(): boolean { return this.slope < -0.13; }

  // ───────────────────────────── the stride ─────────────────────────────
  private push(side: number): void {
    const up = this.uphill, e = (this.p - 1) * this.T, w = this.set.hard ? 0.85 : 1; let g: 'perfect' | 'good' | 'late' | 'early' | 'tangle';
    if (side === this.side && !this.free) g = 'tangle'; else if (this.free || this.p > 2.3) g = 'good'; else if (Math.abs(e) < (up ? 0.07 : 0.08) * w) g = 'perfect'; else if (Math.abs(e) < (up ? 0.125 : 0.155) * w) g = 'good'; else g = e < 0 ? 'early' : 'late';
    const wasFree = this.free, ripe = wasFree ? 1 : cl(this.p, 0, 1.05) ** 1.6; this.side = side; this.free = false; this.p = 0; this.near = side === 1; this.pushAt = this.clock; this.wasDouble = false; this.dbl = false; const f0 = this.flow;
    if (g === 'perfect') { this.perfect++; this.flow = Math.min(1, this.flow + 0.085); this.streak++; } else if (g === 'good') { if (!wasFree) this.good++; this.flow = Math.min(1, this.flow + 0.04); this.streak++; }
    else if (g === 'late') { this.bad += 0.5; this.flow *= 0.9; this.streak = 0; } else { this.bad++; this.flow = Math.max(0, this.flow * 0.62 - 0.05); this.streak = 0; }
    const sour = g === 'early' ? 0.8 : g === 'tangle' ? 1 : 0, tired = this.breath < 0.22 ? 0.62 + 0.38 * (this.breath / 0.22) : 1, k = (g === 'perfect' ? 1.1 : g === 'good' ? 0.93 * ripe : g === 'late' ? 0.8 : 0.24) * tired;
    if (up && this.v < 260) {
      const slip = this.gripK < 1 && this.rnd() < (1 - this.gripK) * 0.62; this.v += (slip ? -40 : (96 + 74 * this.flow) * Math.min(1.08, 0.86 + this.gripK * 0.14)) * k; if (slip) { this.slideT = 0.3; this.pop('slip', 0xbfd6ff); audio.play('scrape', { volume: 0.35, pitch: 1.4 }); }
      const m = this.marks[this.markI++ % this.marks.length]; m.setPosition(this.x, this.y + 3).setRotation(Math.atan(this.slope)).setAlpha(0.9); this.w.actors.sendToBack(m);
    } else this.v += (28 + 61 * this.flow + 46 * cl(1 - this.v / 330)) * k * (this.warm > 0 ? 1.07 : 1);
    this.breath = Math.max(0, this.breath - (up ? 0.032 : 0.0152) * (g === 'perfect' ? 0.85 : g === 'good' ? 1 : 1.7));
    this.T = up ? 0.37 + (1 - tired) * 0.12 : 0.5 + 0.26 * this.flow;
    if (sour) { this.flailT = 0.36; this.pop(g === 'tangle' ? 'tangle' : 'early', 0xffb9a0); audio.play('scrape', { volume: 0.22, pitch: 0.7 }); buzz([12, 30, 12]); }
    else { buzz(g === 'perfect' ? 14 : 7); if (g === 'perfect' && this.streak % 4 === 0) this.pop('perfect', 0xffe2a0); }
    this.grade = g === 'perfect' ? 1 : g === 'good' ? 0.6 : 0; const pad = this.pads[side]; pad.base.setScale(0.86).setTint(g === 'perfect' ? 0xffd27a : sour ? 0xffa58c : 0xffffff);
    sound.beat(this.T, this.flow, sour, up); audio.play('ski.push', { volume: 0.42 + this.flow * 0.4, pitch: up ? 0.82 : 0.9 + this.flow * 0.25 });
    const fx = this.x + (this.near ? -8 : 6); this.spray.emitParticleAt(fx - 26, this.y - 4, sour ? 10 : 5 + Math.round(this.flow * 5)); this.powder.emitParticleAt(fx - 40, this.y - 8, up ? 1 : 2);
    if (this.flow >= 0.995 && f0 < 0.995) { this.pop('flow', 0xffd27a, 46); audio.play('ski.gliss', { volume: 0.5 }); this.gold.emitParticleAt(this.x, this.y - 90, 18); }
  }
  /** the second thumb landed together with the first: plant both poles */
  private upgrade(): void {
    this.wasDouble = true; this.dbl = true; if (this.uphill) return; const t = this.breath < 0.12 ? 0.3 : 1; this.v += 74 * t; this.breath = Math.max(0, this.breath - 0.07); this.free = true; this.T = 0.66;
    audio.play('ski.push', { volume: 1, pitch: 0.66 }); buzz(22); this.powder.emitParticleAt(this.x + 40, this.y - 4, 6); this.spray.emitParticleAt(this.x + 46, this.y - 2, 10); for (const p of this.pads) p.base.setScale(0.86).setTint(0xffd27a);
  }
  private hop(k: number): void {
    if (!this.ground || this.state !== 'ski' || this.v < 90) return; const lip = this.course.lips.find((l) => l.x > this.x - 30 && l.x - this.x < 90);
    this.ground = false; this.airT = 0; this.jumpX = this.x; this.vy = this.v * Math.min(0.3, this.course.surf(this.x)) - (lip ? 390 + 300 * k : 210 + 190 * k); this.crouch = false; this.free = true; audio.play('whoosh', { volume: 0.3, pitch: 1.3 }); this.powder.emitParticleAt(this.x, this.y, 4); if (lip) { audio.play('ski.gliss', { volume: 0.45 }); buzz(18); }
  }

  /** delayed call on the run's own clock */
  private later(ms: number, fn: () => void): void { this.due.push({ t: this.clock + ms / 1000, fn }); }
  private due: { t: number; fn: () => void }[] = [];

  // ───────────────────────────── frame ─────────────────────────────
  update(dt0: number): void { const n = Math.max(1, Math.ceil(this.o.speed)); for (let i = 0; i < n; i++) this.frame(Math.min(0.045, dt0) * (this.o.speed / n)); }

  private frame(dt: number): void {
    const c = this.course; this.clock += dt; if (this.due.length) { const d = this.due.filter((q) => q.t <= this.clock); if (d.length) { this.due = this.due.filter((q) => q.t > this.clock); d.forEach((q) => q.fn()); } } if (this.state !== 'ready' && this.state !== 'over' && this.state !== 'finish') this.t += dt; if (this.o.auto) this.bot();
    this.p += dt / this.T; this.flailT -= dt; this.slideT -= dt; this.warm -= dt; this.stateT += dt; this.tossT += dt; this.gust -= dt;
    if (this.crouch || (this.downs.size && this.state === 'ski' && this.ground)) { const held = this.downs.size ? this.clock - Math.min(...[...this.downs.values()].map((d) => d.t)) : 0; if (!this.crouch && held > 0.21) { this.crouch = true; } if (this.crouch) { this.crouchT = Math.max(this.crouchT + dt, held); this.free = true; } } if (!this.crouch) this.crouchT = 0;
    if (this.state === 'ski' || this.state === 'finish') this.physics(dt);
    else if (this.state === 'range') this.range(dt); else if (this.state === 'loop') this.loop(dt); else if (this.state === 'tea') this.teaTime(dt);
    if (this.p > 2.1 && !this.free) { this.free = true; this.streak = 0; } if (this.p > 2.1 && !this.crouch && this.ground && !this.downhill && this.state === 'ski') this.flow = Math.max(0, this.flow - dt * 0.12);
    this.breath = Math.min(1, this.breath + dt * (this.state !== 'ski' ? 0.03 : this.downhill ? (this.crouch ? 0.062 : 0.04) : this.crouch ? 0.02 : 0.009));
    if (this.state !== 'ready') { this.rivals(dt); if (this.t >= this.nextSample && this.state !== 'over') { this.nextSample += 0.5; this.trail.push(Math.round((c.end - this.x) / 4)); } }
    this.events(dt); this.pose(dt); this.camera(dt); this.hud(dt); this.life(dt);
  }

  private physics(dt: number): void {
    const c = this.course, m = this.slope, fin = this.state === 'finish';
    if (this.tumble > 0) { this.tumble -= dt; this.v *= Math.exp(-dt * 0.9); if (this.tumble <= 0) { this.ball.setVisible(false); this.kid.setVisible(true); this.snowy = 0.8; this.flailT = 0.3; this.free = true; this.powder.emitParticleAt(this.x, this.y - 40, 16); this.spray.emitParticleAt(this.x, this.y - 40, 26); audio.play('splat', { volume: 0.5 }); } }
    let a = 0; const low = this.crouch, k = 1 / (this.glideK * this.glideK);
    if (this.ground) {
      if (this.uphill && this.v < 260 && !fin) { this.v -= this.v * 2.3 * dt; if (this.p > 1.9 && this.v < 40) this.v = Math.max(-46, this.v - 90 * dt); }
      else a = 540 * m - (34 + 3.2e-4 * this.v * this.v * (low ? 0.58 : 1)) * k * (this.snowy > 0.3 ? 1.5 : 1) - (this.gust > 0 && !low ? 230 : 0) - (low && Math.abs(m) < 0.1 ? 26 : 0) - (fin ? 110 : 0) - (this.uphill ? this.v * 0.75 : 0);
    } else a = -30;
    this.v += a * dt; if (this.v < 0 && !this.uphill) this.v = 0; this.v = Math.min(this.v, 960);
    const x0 = this.x; this.x += this.v * dt; if (this.x < -20) { this.x = -20; this.v = 0; } const gy = c.y(this.x);
    if (this.ground) {
      const lip = c.lips.find((l) => x0 < l.x && this.x >= l.x);
      if (lip && this.v > 230 && this.tumble <= 0) { this.ground = false; this.airT = 0; this.jumpX = this.x; this.y = gy - lip.h * 0.6; this.vy = -this.v * ((2 * lip.h) / 170) * 0.62 - 260 + this.v * m; audio.play('whoosh', { volume: 0.4 }); if (this.crouch) { this.crouch = false; } this.free = true; } else this.y = gy;
    } else {
      this.airT += dt; this.vy += G * dt; this.y += this.vy * dt;
      if (this.y >= gy && this.vy > this.v * c.surf(this.x) - 60) this.land(gy);
    }
    if (this.snowy > 0) this.snowy = Math.max(0, this.snowy - dt * (this.v > 100 ? 0.3 : 0.12));
    if (this.ground && this.v > 330 && this.rnd() < dt * this.v * 0.04) this.spray.emitParticleAt(this.x - 70, this.y - 2, 1); if (this.flow > 0.85 && this.v > 300 && this.rnd() < dt * 26) this.gold.emitParticleAt(this.x - 80 - this.rnd() * 60, this.y - 4 - this.rnd() * 16, 1);
    if (this.v > 520 && this.rnd() < dt * (this.v - 480) * 0.05) this.lines.explode(1);
    if (fin && this.v < 60) this.over();
  }
  private land(gy: number): void {
    const c = this.course, hit = this.vy - this.v * c.surf(this.x), soft = this.downs.size > 0, m = Math.round(((this.x - this.jumpX) / PPM) * 10) / 10; this.y = gy; this.vy = 0; this.ground = true; this.free = true; this.p = 1;
    this.powder.emitParticleAt(this.x, this.y - 4, 3 + Math.round(this.airT * 9)); this.spray.emitParticleAt(this.x + 20, this.y - 2, 6 + Math.round(this.airT * 14)); audio.play('snowstep', { volume: 0.5 }); audio.play('thud', { volume: Math.min(0.5, this.airT * 0.6), pitch: 0.9 }); buzz(this.airT > 0.6 ? 34 : 12);
    if (soft && this.state === 'ski') { this.crouch = true; this.crouchT = 0; for (const d of this.downs.values()) { d.t = this.clock; d.used = false; } }
    if (this.airT > 0.62) { this.bestJump = Math.max(this.bestJump, m); this.pop('air', 0xffe2a0, 44, { m: Math.round(m) }); if (soft) { this.flow = Math.min(1, this.flow + 0.12); this.later(350, () => this.pop('soft', 0xbfe8ff)); this.v += 40; } else if (hit > 520) { this.flailT = 0.6; this.v *= 0.86; audio.play('wrong', { volume: 0.25 }); } }
  }

  // ───────────────────────────── what stands and moves on the trail ─────────────────────────────
  private events(dt: number): void {
    const c = this.course; let warn: Thing | undefined;
    for (const t of c.things) {
      const d = t.x - this.x; if (d > 1700) break; if (d < -900) { if (this.things.has(t)) { this.things.get(t)!.forEach((o) => o.destroy()); this.things.delete(t); } continue; }
      if (!this.things.has(t)) this.spawn(t); if (t.done) continue;
      if ((t.kind === 'bough' || t.kind === 'log') && d > 0 && d < Math.max(330, this.v * 1.5) && this.state === 'ski' && !warn) { warn = t; if (!t.seen) { t.seen = true; audio.play('tick', { volume: 0.7, pitch: 0.8 }); this.hint(t.kind === 'bough' ? 'duck' : 'hop', 2.4); } }
      if (t.kind === 'kicker' && !t.seen && d < 720 && d > 0) { t.seen = true; this.hint('kick', 2.4); }
      if (d > 10) { if (t.kind === 'sign' && !t.seen && d < 1350) { t.seen = true; this.offer('cut'); this.host.hint(this.host.tt('cutHint')); this.hintT = 3; } if (t.kind === 'tea' && !t.seen && d < 1250) { t.seen = true; this.offer('tea'); this.host.hint(this.host.tt('teaHint')); this.hintT = 3; } if (t.kind === 'range' && d < 330 && this.state === 'ski') { this.v = Math.min(this.v, Math.max(60, d * 1.9)); this.crouch = false; } if (t.kind === 'tea' && t.want && d < 300 && this.state === 'ski') { this.v = Math.min(this.v, Math.max(60, d * 1.9)); this.crouch = false; } continue; }
      t.done = true; this.reach(t);
    }
    if (warn) { if (!this.warnBox.visible) { this.warnBox.setVisible(true).setScale(0.3); this.s.tweens.add({ targets: this.warnBox, scale: 1, duration: 220, ease: 'Back.easeOut' }); } this.warnIcon.setText(warn.kind === 'bough' ? '⤵' : '⤴'); this.warnT += dt; this.warnIcon.setScale(1 + 0.12 * Math.sin(this.warnT * 16)); this.warnBox.y = this.w.toScreen(0, this.y - (warn.kind === 'bough' ? 190 : 90))[1]; } else this.warnBox.setVisible(false);
    if (this.meets.length && this.x > this.meets[0].x && this.state === 'ski') this.meet(this.meets.shift()!.k);
    if (this.uphill && this.v < 280) this.hint('up', 2.6); else if (this.downhill) this.hint('down', 2.6); else if (this.flow > 0.65 && this.breath > 0.6 && this.t > 14) this.hint('both', 4);
    if (!this.hinted.climb && this.state === 'ski' && c.climbAt && this.x > c.climbAt - 40) { this.hinted.climb = 1; this.host.hint(this.host.tt('climb')); this.hintT = 2.4; audio.play('bell', { volume: 0.35 }); }
  }
  private spawn(t: Thing): void {
    const s = this.s, c = this.course, x = t.x, y = c.y(x), back = this.w.back, fr = this.w.front, out: Phaser.GameObjects.GameObject[] = [], im = (k: string, X: number, Y: number, ox = 0.5, oy = 1, sc = 1, box: Phaser.GameObjects.Container = back) => { const i = s.add.image(X, Y, `ski.${k}`).setOrigin(ox, oy).setScale(sc); box.add(i); out.push(i); return i; };
    if (t.kind === 'bough') { im('trunk', x + 205, y - 34, 0.5, 0.975, 1); const b = im('bough', x + 176, y - 322, BOUGH.ax / BOUGH.w, BOUGH.ay / BOUGH.h, 0.94, fr); t.im = b; }
    else if (t.kind === 'log') im('log', x, y + 14, 0.5, 0.86, 0.62, this.w.actors).setRotation(Math.atan(c.slope(x)));
    else if (t.kind === 'kicker') { im('lip', x - 170, y - 0, 0, 0.1, 1, this.w.actors).setScale(1, t.v / 54).setY(y - 1); im('twig', x - 6, y - 14, 0.5, 1, 0.9); im('twig', x - 26, y + 46, 0.5, 1, 1.05, fr); this.w.actors.sendToBack(out[0] as Img); }
    else if (t.kind === 'sign') im('sign', x, y - 26, 0.43, 0.95, 1.05);
    else if (t.kind === 'post') { im('post', x, y - 30, 0.42, 0.92, 1); const [gx, gy] = [x + 28, y - 30 - 149]; for (const [r, a] of [[210, 0.6], [70, 0.9]]) { const g = s.add.image(gx, gy, 'glow').setDisplaySize(r * 2, r * 2).setTint(0xff9a3c).setBlendMode(Phaser.BlendModes.ADD).setAlpha(a); fr.add(g); out.push(g); } const f = s.add.image(gx - 10, y + 6, 'glow').setDisplaySize(420, 110).setTint(0xff8a34).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.42); this.w.actors.add(f); this.w.actors.sendToBack(f); out.push(f); }
    else if (t.kind === 'walker') { const who = (['baba', 'uncle', 'girl'] as const)[Math.floor(t.v * 2.999)], a = new Actor(this, who); a.x = x; a.v = 110 + t.v * 50; a.T = 0.95; this.actors.push(a); }
    else if (t.kind === 'finish') { im('gate', x, y + 6, 0.5, 0.97, 1.05); const q = text(s, x, y - 318, this.host.tt('finish'), 46); back.add(q); out.push(q); im('gate', x + 0, y + 6, 0.5, 0.97, 0.001); }
    else if (t.kind === 'tea') { im('tea', x + 190, y - 26, 0.5, 0.93, 0.8); const p = new Actor(this, 'petrovna', 0.62); p.rig.root.setPosition(x + 322, y - 36); (p.rig.root.scaleX *= -1); this.w.back.add(p.rig.root); t.host = p; const e = s.add.particles(x + 192, y - 220, 'bokeh', { speedY: { min: -46, max: -22 }, speedX: { min: -8, max: 14 }, scale: { start: 0.15, end: 0.8 }, alpha: { start: 0.45, end: 0 }, lifespan: 1900, frequency: 130, tint: 0xf4f8ff }); back.add(e); out.push(e, p.rig.root); (p as Actor).x = x + 322; this.actors.push(p); p.home = 1; }
    else if (t.kind === 'range') this.layRange(x, y, out);
    this.things.set(t, out);
  }
  private reach(t: Thing): void {
    const P = this.P;
    if (t.kind === 'bough') {
      const b = t.im as Img, y = this.y - 150, low = this.crouch || this.tumble > 0, shed = (at: number) => { shedSnow(this.s, P, ...this.w.toScreen(at, y - 60), this.w.toScreen(0, this.y)[1], 150 * this.w.z); };
      this.s.tweens.add({ targets: b, angle: low ? 9 : 16, duration: 380, ease: 'Back.easeOut', delay: low ? 160 : 0, onStart: () => b.active && b.setTexture('ski.boughBare') });
      if (low) { this.clean++; this.flow = Math.min(1, this.flow + 0.1); this.pop('clean', 0xbfe8ff); audio.play('whoosh', { volume: 0.4, pitch: 0.8 }); this.later(170, () => { if (this.state === 'over') return; this.powder.emitParticleAt(t.x - 40, y, 12); this.spray.emitParticleAt(t.x - 60, y, 16); audio.play('splat', { volume: 0.25 }); });
        const r = this.rival; if (r.who !== 'kid' && this.gap < -10 && this.gap > -420 && !r.hidden) { r.tiredT = 2; r.rig.snowy = 1; r.flailT = 0.8; this.later(420, () => this.talk(r, 'snow')); } // the snow lands on whoever follows
      } else { this.faults++; this.flow *= 0.3; this.streak = 0; this.v *= 0.52; this.snowy = 1; this.flailT = 0.55; this.pop('hit', 0xffb9a0, 44); shed(this.x + 10); audio.play('splat', { volume: 0.8 }); audio.play('thud', { volume: 0.5 }); this.powder.emitParticleAt(this.x + 20, this.y - 150, 20); buzz([30, 40, 20]); }
    } else if (t.kind === 'log') {
      if (this.course.y(this.x) - this.y > 15) { this.clean++; this.flow = Math.min(1, this.flow + 0.1); this.pop('clean', 0xbfe8ff); }
      else { this.faults++; this.flow = 0; this.streak = 0; this.v = Math.max(170, this.v * 0.6); this.tumble = 1.15; this.crouch = false; this.kid.setVisible(false); this.ball.setVisible(true); this.pop('fall', 0xffb9a0, 44); audio.play('roll', { volume: 0.7 }); audio.play('thud', { volume: 0.7 }); buzz([40, 50, 40, 50, 20]); this.spray.emitParticleAt(this.x + 20, this.y - 10, 20); }
    } else if (t.kind === 'gust') { this.gust = 3.4; this.hint('gust', 3); audio.play('whoosh', { volume: 0.7, pitch: 0.5 }); }
    else if (t.kind === 'sign') { if (this.action === 'cut') this.offer(null); if (!t.answered) { this.choices.push(0); } }
    else if (t.kind === 'range') { this.state = 'range'; this.stateT = 0; this.v = 0; this.flow = Math.min(this.flow, 0.6); this.shot = 0; this.pulse = Math.min(178, 104 + 62 * (1 - this.breath) + 14 * this.flow); this.aimIm.setVisible(true).setAlpha(0); this.nextAim(); this.host.hint(this.host.tt('range')); this.hintT = 4.5; this.offer(null); this.downs.clear(); }
    else if (t.kind === 'tea') { const p = t.host as Actor; if (this.action === 'tea') this.offer(null); if (t.want) { this.state = 'tea'; this.stateT = 0; this.v = 0; this.talkTo(p, 'p.tea'); audio.play('pour', { volume: 0.6 }); } else this.talkTo(p, 'p.skip'); }
    else if (t.kind === 'finish') this.finish();
  }
  private offer(a: Run['action']): void {
    this.action = a; this.act.setVisible(!!a); if (!a) return; const col = a === 'shout' ? 0xe2703a : a === 'cut' ? 0xb4483a : 0x9a5a24; this.actTxt.setText(this.host.tt(a)); this.actG.clear().fillStyle(col, 0.96).fillRoundedRect(-116, -46, 232, 92, 46).fillStyle(0xffffff, 0.16).fillRoundedRect(-104, -40, 208, 36, 18).lineStyle(4, 0xffe6bd, 0.95).strokeRoundedRect(-116, -46, 232, 92, 46); this.act.setScale(0.4); this.s.tweens.killTweensOf(this.act); this.s.tweens.add({ targets: this.act, scale: 1, duration: 240, ease: 'Back.easeOut' }); audio.play('pop', { volume: 0.4 });
  }
  doAction(): void {
    const a = this.action; if (!a) return; this.offer(null); buzz(12);
    if (a === 'shout') {
      const t = this.ahead(560); audio.play('ski.shout', { volume: 0.9, pitch: 1.35 }); this.say(this.w.toScreen(this.x - 50, this.y - 372), this.host.tt('w.shout'), 0.9); this.kid.mouth = 'oh'; if (!t) return; t.asked++;
      const no = (t.who === 'vaska' && t.asked === 1) || (t.who === 'semyon' && t.asked === 1 && this.rnd() < 0.6);
      this.later(t.who === 'semyon' ? 500 : 280, () => { if (!t.rig.root.active) return; if (no) { t.wait = 0.7; this.talk(t, 'no'); return; } t.yieldT = 3.4; t.laneTo = 2.1; this.talk(t, 'yield'); });
    } else if (a === 'cut') {
      const t = this.course.things.find((q) => q.kind === 'sign' && !q.answered && q.x > this.x); if (!t) return; t.answered = true; this.choices.push(1); const d = this.course.choose(t, true); this.w.relay(t.x); for (const [k, v] of this.things) if (k.x > t.x + 1) { v.forEach((o) => o.destroy()); this.things.delete(k); }
      this.actors = this.actors.filter((q) => { if (q !== this.rival && q.x > t.x + 1) { q.rig.destroy(); return false; } return true; }); this.w.clear = this.course.things.filter((q) => ['range', 'tea', 'finish', 'bough'].includes(q.kind)).map((q) => ({ x: q.kind === 'bough' ? q.x + 150 : q.x + 140, w: q.kind === 'bough' ? 190 : q.kind === 'range' ? 560 : 260 }));
      this.rival.hidden = true; this.rival.home = t.x + 3600; this.s.tweens.add({ targets: this.rival.rig.root, alpha: 0, duration: 500 }); this.pop('took', 0xffd27a); this.drawProfile(); void d;
    } else { const t = this.course.things.find((q) => q.kind === 'tea' && !q.done); if (t) t.want = true; }
  }
  private ahead(max: number): Actor | undefined { let b: Actor | undefined; for (const a of this.actors.concat(this.rival)) if (a.home !== 1 && !a.hidden && a.laneTo < 1.5 && a.who !== 'kid' && a.x > this.x + 20 && a.x < this.x + max && a.v < this.v + 60 && (!b || a.x < b.x)) b = a; return b; }

  // ───────────────────────────── others ─────────────────────────────
  private rivals(dt: number): void {
    const c = this.course, r = this.rival, hard = this.set.hard ? 1.03 : 1, left = c.end - this.x;
    if (this.ghost && this.set.rival === 'ghost') { const i = this.t * 2, a = this.ghost.t[Math.floor(i)] ?? -60, b = this.ghost.t[Math.floor(i) + 1] ?? a, was = this.rivalLeft; this.rivalLeft = (a + (b - a) * (i % 1)) * 4; r.v = Math.max(0, (was - this.rivalLeft) / Math.max(dt, 0.001)); }
    else {
      const rx = c.end - this.rivalLeft, m = c.slope(rx), old = r.who === 'semyon', pace = old ? [530, 226, 676] : [472 + 50 * Math.sin(this.t / 7), 184, 640]; let v = m < -0.13 ? pace[1] : m > 0.12 ? pace[2] : pace[0]; v *= hard;
      const g = left - this.rivalLeft; v *= old ? (g > 1300 ? 0.93 : g < -1400 ? 1.12 : g < -700 ? 1.05 : 1) : g > 900 ? 0.84 : g > 350 ? 0.95 : g < -1500 ? 1.13 : g < -700 ? 1.06 : 1; if (!old && this.t > 45 && Math.sin(this.t / 5) > 0.72) { v *= 0.75; if (!r.said.puff && this.state === 'ski') this.talk(r, 'puff'); }
      if (r.tiredT > 0) { r.tiredT -= dt; v *= 0.4; } if (r.yieldT > 0) v *= 0.55; if (r.wait > 0) { r.wait -= dt; v *= 1.12; }
      const rng0 = c.things.find((q) => q.kind === 'range'); if (rng0) { const at = rx - rng0.x - 70; if (at > -20 && !r.said.range) { r.said.range = this.t + (old ? 8.5 : 11.5 + 2.5 * Math.sin(c.seed)); } if (r.said.range && this.t < r.said.range) v = 0; else if (at > -240 && at < 0) v = Math.min(v, 220); }
      if (this.rivalLeft < -150) v = 0; r.v += (v - r.v) * Math.min(1, dt * 2.2); this.rivalLeft -= r.v * dt;
    }
    const was = this.gap; this.gap = left - this.rivalLeft; r.x = this.x + this.gap;
    if (r.hidden && this.x > r.home && Math.abs(this.gap) > 40) { r.hidden = false; this.s.tweens.add({ targets: r.rig.root, alpha: this.ghost && this.set.rival === 'ghost' ? 0.42 : 1, duration: 600 }); }
    if (r.who !== 'kid' && !r.hidden && this.state === 'ski') { if (was > 0 && this.gap <= 0) { this.later(500, () => this.talk(r, 'behind')); this.powder.emitParticleAt(this.x - 60, this.y, 5); audio.play('sparkle', { volume: 0.4 }); r.asked = 0; } if (was < 0 && this.gap >= 0) { this.talk(r, 'pass'); audio.play('whoosh', { volume: 0.35 }); } }
    // being stuck behind somebody
    for (const a of this.actors.concat(r)) {
      a.yieldT -= dt; if (a.yieldT <= 0 && a.laneTo > 1.5) a.laneTo = a === r ? 1 : 0; a.lane += (a.laneTo - a.lane) * Math.min(1, dt * 5); a.flailT -= dt;
      if (a !== r && a.home !== 1) { a.x += a.v * (a.yieldT > 0 ? 0.25 : 1) * dt; const d = a.x - this.x; if (!a.passed && d < 62 && d > -30 && a.laneTo < 1.5 && this.state === 'ski') { a.passed = true; if (!this.ground && this.y < c.y(this.x) - 46) { this.pop('over', 0xffd27a, 46); this.flow = Math.min(1, this.flow + 0.2); audio.play('ski.gliss', { volume: 0.5 }); } else { this.faults++; this.flow *= 0.4; this.v = Math.min(this.v * 0.35, 150); this.flailT = 0.7; a.flailT = 1; a.laneTo = 2.1; a.yieldT = 3; audio.play('thud', { volume: 0.6 }); buzz([30, 30, 30]); this.powder.emitParticleAt(this.x + 40, this.y - 20, 10); this.say(this.w.toScreen(a.x, c.y(a.x) - 260), this.host.tt(`w.${a.who}.b`), 1.5); } } else if (d < -30) a.passed = true; }
    }
    if (r.who !== 'kid' && !r.hidden && this.gap > 0 && this.gap < 78 && r.laneTo < 1.5 && this.v > r.v && this.state === 'ski' && this.ground && r.v > 60) this.v += (r.v - this.v) * Math.min(1, dt * 7);
    const near = this.state === 'ski' && this.v > 130 ? this.ahead(480) : undefined; if (near && near.wait <= 0 && !this.action) this.offer('shout'); else if (!near && this.action === 'shout') this.offer(null);
    this.actors = this.actors.filter((a) => { if (a.x < this.x - 900) { a.rig.destroy(); return false; } return true; });
    if (this.moroz) { const m = this.moroz; m.x += m.v * dt; if (m.x > this.x + 60 && !m.said.hi) { m.said.hi = 1; this.talkTo(m, 'm.hello', 2.4); audio.play('jingle', { volume: 0.6 }); const im = this.s.add.image(m.x + 500, 0, 'ski.gift').setOrigin(0.5, 1).setScale(0.8); im.y = c.y(im.x) + 6; this.w.actors.add(im); this.gifts.push({ im, x: im.x }); } if (m.x > this.x + 1300) { m.rig.destroy(); this.moroz = undefined; } }
    for (const a of [...this.actors, r, ...(this.moroz ? [this.moroz] : [])]) if (a.home !== 1 || a === r) this.placeActor(a, dt); else { a.rig.to(R.stand(this.t), 0.2); a.rig.apply(); }
    this.gifts = this.gifts.filter((g) => { if (this.x > g.x - 30) { this.breath = 1; this.warm = 14; this.flow = Math.min(1, this.flow + 0.3); this.pop('gift', 0xffd27a, 40); audio.play('magic', { volume: 0.6 }); this.gold.emitParticleAt(g.x, this.y - 40, 26); g.im.destroy(); return false; } g.im.rotation = Math.sin(this.clock * 6) * 0.06; return true; });
  }
  private placeActor(a: Actor, dt: number): void {
    if (Math.abs(a.x - this.x) > 1500) { a.rig.root.setVisible(false); return; } a.rig.root.setVisible(true); const c = this.course, m = c.slope(a.x), g = a.rig; a.p += dt / a.T; if (a.p > 1) { a.p = 0; a.near = !a.near; a.T = m < -0.13 ? 0.42 : a.who === 'semyon' ? 0.62 : a === this.rival ? 0.55 : 0.95; }
    const v = a === this.moroz ? 500 : a.v; let p: R.Pose; g.mouth = 'smile'; if (a.flailT > 0) { p = R.flail(this.clock + 3); g.mouth = 'oh'; } else if (v < 20) p = a === this.rival && this.state !== 'ready' && this.rivalLeft < -100 ? R.cheer(this.clock) : R.stand(this.clock); else if (a.yieldT > 0) p = R.stand(this.clock); else if (m > 0.13) p = a.who === 'semyon' ? R.glideDown(this.clock) : R.tuck(this.clock); else p = m < -0.13 ? R.herring(a.p, a.near, 0.1) : R.stride(a.p, a.near, a.who === 'semyon' ? 0.95 : a === this.moroz ? 1 : 0.5);
    g.to(p, 1 - Math.exp(-dt * 17)); g.speed = v; g.snowy = Math.max(0, g.snowy - dt * 0.3); g.live(dt); g.apply(); g.root.setPosition(a.x, c.y(a.x) - a.lane * 17 + (a.lane > 1.4 ? -8 : 0)).setRotation(Math.atan(m) * 0.9);
  }
  private talk(a: Actor, k: string): void { if (a.who === 'kid' || a.hidden) return; if (this.t - (a.said[`t${k}`] ?? -99) < 9) return; a.said[`t${k}`] = this.t; a.said[k] = 1; const pre = a.who === 'vaska' ? 'v' : a.who === 'semyon' ? 's' : `w.${a.who}`; this.talkTo(a, `${pre}.${k === 'yield' && pre[0] === 'w' ? 'y' : k}`); }
  private talkTo(a: Actor, key: string, sec = 1.7): void { if (!a.rig.root.active || Math.abs(a.x - this.x) > 620) return; a.bubble?.destroy(); const b = (a.bubble = this.say(this.w.toScreen(a.x, this.course.y(a.x) - 285), this.host.tt(key), sec)), up = () => { if (!b.active) { this.s.events.off('update', up); return; } const [x, y] = this.w.toScreen(a.x, this.course.y(a.x) - a.lane * 17 - 278 * (a.rig.look.small ?? 1)); b.setPosition(cl(x, (b as unknown as { bw: number }).bw / 2 + 14, W - (b as unknown as { bw: number }).bw / 2 - 14), Math.max(this.rows.top + 190, y)); }; this.s.events.on('update', up); b.once('destroy', () => this.s.events.off('update', up)); audio.play('giggle', { volume: a.who === 'vaska' ? 0.25 : 0.08, pitch: a.who === 'vaska' ? 1 : 0.6 }); }
  private say([x, y]: [number, number], t: string, sec: number): Phaser.GameObjects.Container { const b = glassLabel(this.s, this.P, 0, 0, t, { size: 27, accent: 0xffd9a0 }).setDepth(990), bw = b.w; (b as unknown as { bw: number }).bw = bw; b.setPosition(cl(x, bw / 2 + 14, W - bw / 2 - 14), Math.max(this.rows.top + 190, y)).setScale(0.4); this.s.tweens.add({ targets: b, scale: 1, duration: 200, ease: 'Back.easeOut' }); this.s.tweens.add({ targets: b, alpha: 0, delay: sec * 1000, duration: 260, onComplete: () => b.destroy() }); return b; }

  // ───────────────────────────── meetings ─────────────────────────────
  private meet(k: Meet): void {
    const s = this.s, c = this.course, add = (kind: 'elk' | 'fox' | 'hare', x: number, v: number, lane: number, sc: number, dir = 1) => { const o = new Beast(s, this.b, kind, sc); this.w[lane > 40 ? 'back' : 'actors'].add(o.root); if (dir < 0) o.root.scaleX *= -1; this.beasts.push({ o, x, v, lane, t: 0, kind: k, dir }); };
    if (k === 'hare') add('hare', this.x + 660, this.v + 60, 0, 0.95); else if (k === 'fox') add('fox', this.x + 760, -60, 66, 1.05, -1); else if (k === 'elk') { add('elk', this.x - 560, this.v + 170, 84, 0.86); audio.play('ski.elk', { volume: 0.7 }); }
    else if (k === 'finch') { const x = this.x + 620, y = c.y(x); const b = s.add.image(x, y - 34, 'ski.sap').setOrigin(0.5, 0.95); this.w.back.add(b); this.flocks.push(new Flock(s, this.b, this.w.back, x, y - 40)); this.later(9000, () => b.destroy()); }
    else if (k === 'aurora') { this.w.aurora(); audio.play('chime', { volume: 0.5 }); this.meetSay(k); } else if (k === 'moroz') { const m = (this.moroz = new Actor(this, 'moroz', 0.68)); m.x = this.x - 620; m.v = this.v + 210; m.lane = m.laneTo = 1; m.T = 0.6; audio.play('bell', { volume: 0.4 }); this.meetSay(k); }
  }
  private meetSay(k: Meet): void { if (this.met.includes(k)) return; this.met.push(k); this.host.hint(this.host.tt(`meet.${k}`)); this.hintT = 2.8; audio.play('magic', { volume: 0.35 }); }
  private life(dt: number): void {
    const c = this.course;
    this.beasts = this.beasts.filter((b) => {
      b.t += dt; if (b.kind === 'elk') { const leave = b.t > 9 || this.state !== 'ski'; b.v += (((leave ? 900 : cl(this.v + (this.x + 150 - b.x) * 0.9, 120, 900)) - b.v) * dt) * 2.2; if (leave) b.lane += 26 * dt; if (Math.abs(b.x - this.x) < 330) this.meetSay('elk'); if (this.rnd() < dt * 12) this.powder.emitParticleAt(b.x - 40, c.y(b.x) - b.lane, 1); }
      else if (b.kind === 'hare') { b.lane = -26 + b.t * 44; b.v = 420 + 180 * Math.sin(b.t * 5); if (b.x - this.x < 520) this.meetSay('hare'); } else { b.v = b.t < 1.2 ? -40 : -330; if (b.x - this.x < 420) this.meetSay('fox'); }
      b.x += b.v * dt; b.o.step(dt, Math.abs(b.v)); b.o.root.setPosition(b.x, c.y(b.x) - b.lane).setRotation(Math.atan(c.slope(b.x)) * 0.8); if (b.kind === 'hare') b.o.root.setAlpha(cl(4 - b.t)); if (b.x < this.x - 800 || b.x > this.x + 1500 || (b.kind === 'hare' && b.t > 4)) { b.o.root.destroy(); return false; } return true;
    });
    this.flocks = this.flocks.filter((f) => { const b = (f as unknown as { birds: { im: Img }[] }).birds[0]; if (b && b.im.x - this.x < 330) f.go = true; if (f.go) { if (!f.said) { f.said = true; this.meetSay('finch'); audio.play('giggle', { volume: 0.12, pitch: 2.4 }); } f.step(dt, this.v); } return f.alive; });
  }

  // ───────────────────────────── snowball range ─────────────────────────────
  private layRange(x: number, y: number, out: Phaser.GameObjects.GameObject[]): void {
    const s = this.s, bk = this.w.back, ox = x + 175, ry = y - 330; const rail = s.add.image(ox, ry + 112, 'ski.rail').setOrigin(0.5, 0.95).setScale(0.86, 0.9); bk.add(rail); out.push(rail); this.targets = [];
    [0, 1, 2, 3, 4].forEach((i) => { const tx = ox - 184 + i * 92, cone = i % 2 === 1; let line: Phaser.GameObjects.Rectangle | undefined; if (cone) { line = s.add.rectangle(tx, ry - 176, 3, 120, 0x3a2b30).setOrigin(0.5, 0); bk.add(line); out.push(line); } const im = s.add.image(tx, cone ? ry - 60 : ry - 28, cone ? 'ski.cone' : 'ski.can').setOrigin(0.5, cone ? 0.1 : 0.5).setScale(cone ? 0.82 : 0.92); bk.add(im); out.push(im); this.targets.push({ im, line, x: tx, y: cone ? ry - 18 : ry - 28, r: cone ? 34 : 35, up: true, sw: cone ? 1 : 0 }); });
    const beam = s.add.rectangle(ox, ry - 180, 480, 13, mix(this.P.pineBark, this.P.dark, 0.35)); bk.add(beam); out.push(beam); for (const q of [-236, 236]) { const p = s.add.rectangle(ox + q, ry - 188, 14, 290, mix(this.P.bark, this.P.pineBark, 0.4)).setOrigin(0.5, 0); bk.add(p); out.push(p); }
    const tree = s.add.image(x + 330, y + 6, 'ski.sap').setOrigin(0.5, 0.94).setScale(1.25); this.w.actors.add(tree); out.push(tree); this.rx = x;
  }
  private nextAim(): void { const t = this.targets.filter((q) => q.up); if (!t.length) return; const g = t[Math.min(t.length - 1, 0)], [x, y] = this.w.toScreen(g.x, g.y); const near = this.aim; if (this.shot === 0) { near.x = x - 40; near.y = y + 60; } else { this.s.tweens.add({ targets: near, x: x + (this.rnd() - 0.5) * 60, y: y + 30 + this.rnd() * 30, duration: 260, ease: 'Sine.easeOut' }); } near.vy = 0; }
  private range(dt: number): void {
    const A = this.aim, amp = (this.pulse - 74) * 0.42, t = this.clock; this.pulse = Math.max(84, this.pulse - dt * (this.hold > 0 ? 9 : 4.5));
    if (this.hold > 0) this.hold += dt; const steady = this.hold <= 0 ? 0 : this.hold < 2.3 ? cl(this.hold / 0.55) : Math.max(0, 1 - (this.hold - 2.3) / 1.1); this.calm += (steady - this.calm) * Math.min(1, dt * 7); const sw = amp * (1.12 - 0.9 * this.calm);
    this.beatT -= dt; if (this.beatT <= 0) { this.beatT = 60 / this.pulse; A.vy -= 190 * (1 - this.calm * 0.55); audio.play('ski.heart', { volume: 0.35 + 0.5 * cl((this.pulse - 90) / 80) }); if (this.hold > 0) buzz(6); this.s.tweens.add({ targets: this.aimIm, scale: { from: 1.34, to: 1.16 }, duration: 190 }); }
    A.oy += A.vy * dt; A.vy += (-A.oy * 190 - A.vy * 17) * dt; A.ox = Math.sin(t * 1.9) * sw + Math.sin(t * 3.7 + 1) * sw * 0.4; const oy = A.oy + Math.sin(t * 2.6 + 2) * sw * 0.7; this.aimIm.setPosition(A.x + A.ox, A.y + oy).setAlpha(Math.min(1, this.stateT * 2)).setTint(mix(0xffffff, 0xffc060, this.calm)).setRotation(this.calm * 0.8);
    for (const g of this.targets) if (g.sw && g.up) { const a = Math.sin(t * 1.7 + g.x) * 0.2; g.im.setRotation(a).setX(g.x + Math.sin(a) * -118); if (g.line) g.line.setRotation(a); }
    this.balls = this.balls.filter((b) => { b.t += dt / 0.34; const k = Math.min(1, b.t); b.im.setPosition(b.x0 + (b.x1 - b.x0) * k, b.y0 + (b.y1 - b.y0) * k - Math.sin(k * Math.PI) * 70).setScale(0.42 - 0.24 * k).setRotation(k * 7); if (k < 1) return true; b.im.destroy(); this.strike(b); return false; });
    if (this.shot >= 5 && !this.balls.length && this.tossT > 0.75) this.leaveRange();
  }
  private fire(): void { if (this.shot >= 5 || this.stateT < 0.35) { this.hold = 0; return; } this.hold = 0; this.shot++; this.tossT = 0; const z = this.w, x1 = (this.aimIm.x - z.sx) / z.z, y1 = (this.aimIm.y - z.sy) / z.z, im = this.s.add.image(this.x + 30, this.y - 190, 'ski.ball').setScale(0.4); z.front.add(im); audio.play('whoosh', { volume: 0.5, pitch: 1.5 }); const hit = this.targets.findIndex((g) => g.up && Math.hypot((g.sw ? g.im.x + Math.sin(-g.im.rotation) * 40 : g.x) - x1, g.y - y1) < g.r + 9); this.balls.push({ im, t: -0.25, x0: this.x + 40, y0: this.y - 190, x1, y1, hit }); }
  private strike(b: { x1: number; y1: number; hit: number }): void {
    this.powder.emitParticleAt(b.x1, b.y1, 6); this.spray.emitParticleAt(b.x1 + 40, b.y1, 12); const g = this.targets[b.hit];
    if (g?.up) { g.up = false; this.shots++; buzz(20); audio.play(g.sw ? 'thud' : 'ski.can', { volume: 0.8, pitch: g.sw ? 1.6 : 1 }); audio.play('ding', { volume: 0.3, pitch: 1 + this.shots * 0.12 }); this.s.tweens.add({ targets: g.im, y: g.y + 260, x: g.x + 90, angle: 400, duration: 640, ease: 'Quad.easeIn' }); this.s.tweens.add({ targets: g.im, alpha: 0, delay: 420, duration: 200 }); if (g.line) this.s.tweens.add({ targets: g.line, scaleY: 0.4, duration: 200 }); if (this.shots === 5) { this.pop('all5', 0xffd27a, 46); audio.play('success', { volume: 0.5 }); } } else audio.play('splat', { volume: 0.4 });
    if (this.shot < 5) this.nextAim();
  }
  private leaveRange(): void { this.aimIm.setVisible(false); const miss = 5 - this.shots; this.loops = Math.min(3, miss); this.downs.clear(); this.stateT = 0; if (this.loops) { this.state = 'loop'; this.loopA = 0; this.loopV = 1.4; this.host.hint(this.loops > 1 ? this.host.tt('loops', { n: this.loops }) : this.host.tt('loop')); this.hintT = 2.6; audio.play('wrong', { volume: 0.3 }); } else this.resume(); }
  private resume(): void { this.state = 'ski'; this.free = true; this.v = Math.max(this.v, 90); this.kid.root.setScale(0.68); this.downs.clear(); }
  private loop(dt: number): void { this.loopV = Math.max(1.3, this.loopV - dt * 0.9); this.loopA += this.loopV * dt; this.p = (this.loopA * 1.6) % 1; this.near = Math.floor(this.loopA * 1.6) % 2 === 0; if (this.loopA >= this.loops * Math.PI * 2) { this.x = this.rx; this.y = this.course.y(this.x); this.resume(); } }
  private teaTime(_dt: number): void { if (this.stateT > 0.8 && this.breath < 1) this.breath = Math.min(1, this.breath + _dt * 0.8); if (this.stateT > 1 && !this.hinted.gulp) { this.hinted.gulp = 1; audio.play('gulp', { volume: 0.6 }); } if (this.stateT > 2.5) { this.hinted.gulp = 0; this.warm = 25; this.breath = 1; const p = this.actors.find((a) => a.who === 'petrovna'); if (p) this.talkTo(p, 'p.go'); audio.play('magic', { volume: 0.4 }); this.resume(); } }

  // ───────────────────────────── looks ─────────────────────────────
  private pose(dt: number): void {
    const k = this.kid, t = this.clock, st = this.state; let p: R.Pose, sp = 18, mouth: R.Mouth = 'smile', sq = 0;
    if (st === 'over' || (st === 'finish' && this.v < 420)) { p = R.cheer(t); mouth = 'open'; } else if (st === 'ready') p = R.stand(t); else if (st === 'tea') { p = R.drink(cl(Math.min(this.stateT - 0.5, 2.5 - this.stateT) * 3)); } else if (st === 'range') { p = this.tossT < 0.5 ? R.toss(this.tossT / 0.42) : R.toss(this.hold > 0 ? 0 : 0.05 + Math.sin(t * 3) * 0.02); if (this.tossT >= 0.5 && this.hold <= 0) p.nh = { x: 20, y: 34, p: 50 }; sq = this.hold > 0 ? 0.25 : 0; mouth = this.hold > 0 ? 'puff' : 'smile'; }
    else if (st === 'loop') { p = R.stride(this.p, this.near, 0.5); mouth = 'grit'; } else if (!this.ground) { p = this.airT < 0.05 ? R.glideDown(t) : R.flight(t, cl(this.airT * 3.2)); mouth = 'open'; sp = 11; } else if (this.flailT > 0) { p = R.flail(t); mouth = 'oh'; sp = 26; }
    else if (this.crouch) { p = R.tuck(t, 1); mouth = this.v > 560 ? 'open' : 'smile'; sp = 20; } else if (this.downhill) { p = R.glideDown(t); mouth = 'open'; } else if (this.uphill && this.v < 280) { const tired = cl(1 - this.breath * 3); p = R.herring(this.p, this.near, tired); mouth = tired > 0.3 ? 'puff' : 'grit'; sq = 0.3 * tired; sp = 24; if (this.slideT > 0) p.nf.x -= 26; } else if (this.dbl && this.p < 1.1) { p = R.double(this.p); mouth = 'grit'; sp = 26; } else { p = R.stride(this.p, this.near, this.flow); mouth = this.flow > 0.7 ? 'open' : this.breath < 0.25 ? 'puff' : 'smile'; sp = 30; if (this.p > 1.25) { p.hy += Math.sin(t * 4) * 1.5; p.nh.y -= 3; } }
    k.mouth = mouth; k.squint = sq; k.glance = Math.abs(this.gap) < 300 && this.gap < 0 ? -0.6 : 0.4; k.snowy = this.snowy; k.speed = this.v; k.to(p, 1 - Math.exp(-dt * sp)); k.live(dt); k.apply();
    const ang = this.ground ? Math.atan(this.course.surf(this.x)) : Math.atan2(this.vy, Math.max(200, this.v)) * 0.42 - 0.05; this.slopeA += (ang - this.slopeA) * Math.min(1, dt * (this.ground ? 14 : 6));
    if (st === 'loop') { const a = this.loopA, cx = this.rx + 330 - 0, rx = 330 * Math.min(1, 1), X = cx - Math.cos(a) * rx, Y = this.course.y(this.rx) + Math.sin(a) * -44, dir = Math.sin(a) >= 0 ? 1 : -1, sc = 0.68 * (1 - Math.sin(a) * 0.13); k.root.setPosition(cx - Math.cos(a) * 330 * 0.62 - 125, Y).setScale(sc * dir, sc).setRotation(0); void X; this.w.actors[Math.sin(a) > 0 ? 'moveBelow' : 'moveAbove'](k.root, this.things.get(this.course.things.find((q) => q.kind === 'range')!)!.at(-1)!); }
    else k.root.setPosition(this.x, this.y).setRotation(this.slopeA);
    if (this.tumble > 0) { const s = 0.55 + 0.5 * Math.sin(Math.min(1, 1.15 - this.tumble) * Math.PI * 0.8) + 0.18; this.ball.setPosition(this.x, this.y - 58 * s).setScale(s).setRotation(this.ball.rotation + dt * this.v * 0.021); if (this.rnd() < dt * 40) this.spray.emitParticleAt(this.x - 40, this.y - 6, 1); }
    this.cup.setVisible(st === 'tea' && this.stateT > 0.6 && this.stateT < 2.3); if (this.cup.visible) { const [hx, hy] = this.headAt(); this.cup.setPosition(hx + 34, hy + 50).setRotation(-0.35 - 0.25 * Math.sin(this.stateT * 2)); }
    this.puffT -= dt; if (this.puffT < 0 && st !== 'over') { this.puffT = 0.5 + this.breath * 1.5; const [hx, hy] = this.headAt(); this.puff.emitParticleAt(hx + 38, hy + 26, this.breath < 0.3 ? 3 : 1); }
    if (this.w.dark) { const [hx, hy] = this.headAt(), [X, Y] = this.w.toScreen(hx + 14, hy - 14); this.w.lamp(X, Y, (this.state === 'range' ? -0.62 : 0) + this.slopeA + (this.kid.cur.head * D2R) * 0.4 + Math.sin(t * 2.1) * 0.02); }
  }
  private headAt(): [number, number] { const c = this.kid.cur, L = c.lean * D2R, s = 0.68, x = (c.hx + 98 * Math.sin(L)) * s, y = (c.hy - 98 * Math.cos(L) - 52) * s, a = this.slopeA; return [this.kid.root.x + x * Math.cos(a) - y * Math.sin(a), this.kid.root.y + x * Math.sin(a) + y * Math.cos(a)]; }
  private camera(dt: number): void {
    const v = this.v, sk = this.state === 'ski' || this.state === 'finish', zt = this.state === 'range' || this.state === 'loop' ? 1.0 : this.state === 'tea' ? 1.05 : 1.06 - 0.24 * cl(v / 800) - (this.ground ? 0 : Math.min(0.06, this.airT * 0.1)), k = 1 - Math.exp(-dt * (this.ground ? 1.7 : 3)); this.z += (zt - this.z) * k;
    const axT = this.state === 'range' || this.state === 'loop' ? 165 : this.state === 'tea' ? 200 : 235 - 75 * cl(v / 600), ayT = this.state === 'range' ? H * 0.66 : H * 0.615 - cl(this.slope, -0.3, 0.3) * (sk ? H * 0.27 : 0); this.ax += (axT - this.ax) * k; this.ay += (ayT - this.ay) * (1 - Math.exp(-dt * 1.9));
    const gy = this.course.base(this.x), ty = this.ground ? gy : gy + (this.y - gy) * 0.55; this.cy += (ty - this.cy) * (1 - Math.exp(-dt * 13)); this.w.update(this.x, this.cy, this.ax, this.ay, this.z, dt);
    const g = this.gust > 0 ? Math.min(1, this.gust, (3.4 - this.gust) * 2) : 0; this.w.haze.setAlpha(g * 0.34 + (this.set.route === 'ridge' ? 0.07 + 0.04 * Math.sin(this.clock) : 0)); if ((g > 0 || this.set.route === 'ridge') && this.rnd() < dt * (6 + g * 90)) this.lines.explode(1 + Math.round(g * 2)); this.w.fgFade += ((this.state === 'range' ? 0 : 1) - this.w.fgFade) * Math.min(1, dt * 5); sound.air(this.v, this.ground && this.tumble <= 0, g);
  }
  private hint(k: string, sec: number): void { const lim = { tap: 2, both: 1, kick: 2, gust: 3 }[k] ?? 2; if (this.set.hard || (this.hinted[k] ?? 0) >= 1 || this.hintT > 0 || (this.host.veteran >= lim && k !== 'tap')) return; if (k === 'tap' && this.host.veteran > 2) sec = 0.01; this.hinted[k] = 1; this.host.hint(this.host.tt(k)); this.hintT = sec; }
  private pop(k: string, col: number, size = 36, v?: Record<string, string | number>): void { const t = this.pops[this.popI++ % this.pops.length], [x, y] = this.w.toScreen(this.x, this.y - 265); this.s.tweens.killTweensOf(t); t.setText(this.host.tt(k, v)).setFontSize(size).setColor(`#${col.toString(16).padStart(6, '0')}`).setPosition(cl(x + 30, 30 + t.width / 2, W - 30 - t.width / 2), y - (this.popI % 2) * 34).setAlpha(1).setScale(0.6); this.s.tweens.add({ targets: t, scale: 1, duration: 180, ease: 'Back.easeOut' }); this.s.tweens.add({ targets: t, y: t.y - 70, alpha: 0, delay: 480, duration: 620 }); }
  private drawProfile(): void {
    const g = this.profBg.clear(), c = this.course, x0 = 152, w = W - 152 - 150, y = this.rows.top + 40; g.fillStyle(0x0a1434, 0.5).fillRoundedRect(x0 - 16, y - 38, this.rows.right + 8 - x0 + 16, 84, 26); let lo = 1e9, hi = -1e9; const ys: number[] = []; for (let i = 0; i <= 60; i++) { const v = c.base((c.end * i) / 60); ys.push(v); lo = Math.min(lo, v); hi = Math.max(hi, v); } const Y = (v: number) => y - 24 + ((v - lo) / Math.max(1, hi - lo)) * 34; this.profAt = (X) => [x0 + cl(X / c.end) * w, Y(c.base(cl(X, 0, c.end)))];
    g.fillStyle(0xdcebff, 0.2).beginPath().moveTo(x0, y + 16); ys.forEach((v, i) => g.lineTo(x0 + (w * i) / 60, Y(v))); g.lineTo(x0 + w, y + 16).closePath().fillPath(); g.lineStyle(3, 0xf4f8ff, 0.85).beginPath(); ys.forEach((v, i) => (i ? g.lineTo(x0 + (w * i) / 60, Y(v)) : g.moveTo(x0, Y(v)))); g.strokePath();
    for (const t of c.things) { const [X, YY] = this.profAt(t.x); if (t.kind === 'range') g.fillStyle(0xffffff).fillCircle(X, YY, 6).fillStyle(0xd8434e).fillCircle(X, YY, 3.6); else if (t.kind === 'tea') g.fillStyle(0xe9a54a).fillCircle(X, YY, 5.5); else if (t.kind === 'finish') g.fillStyle(0xd8434e).fillTriangle(X, YY - 20, X - 14, YY - 14, X, YY - 8).fillRect(X, YY - 20, 2.4, 20); }
  }
  private profAt: (x: number) => [number, number] = () => [0, 0];
  private hud(dt: number): void {
    const g = this.prof.clear(), [x, y] = this.profAt(this.x), [rx, ry] = this.profAt(this.x + this.gap), bx = 152, bw = W - 302, by = this.rows.top + 66; g.fillStyle(this.set.rival === 'ghost' ? 0x9fdcff : this.set.rival === 'semyon' ? 0x5f95e8 : 0xd9a35a).fillCircle(rx, ry - 7, 6.5).fillStyle(0xfff4e2).fillCircle(x, y - 7, 9).fillStyle(0xd8434e).fillCircle(x, y - 7, 6);
    const b = this.breath, col = this.warm > 0 ? 0xffb35c : b < 0.22 ? (Math.sin(this.clock * 12) > 0 ? 0xff7a62 : 0xb8402e) : b < 0.5 ? 0xf2c14e : 0x8fe0b4; g.fillStyle(0x081030, 0.55).fillRoundedRect(bx, by - 5, bw, 10, 5).fillStyle(col).fillRoundedRect(bx, by - 5, Math.max(10, bw * b), 10, 5);
    const T = this.t, gap = this.state === 'finish' || this.state === 'over' ? this.endGap : this.gap; this.timeTxt.setText(`${Math.floor(T / 60)}:${String(Math.floor(T % 60)).padStart(2, '0')}`); const m = Math.round(Math.abs(gap) / PPM); this.gapTxt.setText(gap > 0 ? `−${m} м` : `+${m} м`).setColor(gap > 0 ? '#ffb08e' : '#9ff5bd'); if (this.host.tt('range').startsWith('Hold')) this.gapTxt.setText(this.gapTxt.text.replace('м', 'm'));
    // thumb pads: the ring closes on the side that pushes next
    const ski = this.state === 'ski' || this.state === 'ready', show = ski && !this.downhill && this.ground && this.tumble <= 0, next = this.side < 0 ? -1 : 1 - this.side, k = 1 - Math.exp(-dt * 12);
    this.pads.forEach((q, i) => { const on = show && (next < 0 ? Math.floor(this.clock * 1.6) % 2 === i : next === i); q.base.setAlpha(q.base.alpha + ((ski ? (on ? 0.95 : show ? 0.42 : 0.28) : this.state === 'loop' ? 0.8 : 0) - q.base.alpha) * k); q.base.scale += (1 - q.base.scale) * k * 0.7; if (this.clock - this.pushAt > 0.22) q.base.setTint(0xffffff); const p = this.p, vis = on && !this.set.hard && next >= 0 && !this.free && p < 1.5; q.ring.setAlpha(vis ? cl(p * 2.2) * (p > 1.12 ? cl((1.5 - p) * 2.6) : 1) : 0); if (vis) { const r = p < 1 ? 1.75 - 0.99 * p : 0.76; q.ring.setScale(r).setTint(Math.abs(p - 1) * this.T < 0.1 ? 0xfff3c8 : 0xffb95a); } });
    const s = this.streak; this.stepTxt.setAlpha(this.stepTxt.alpha + ((s >= 6 && this.state === 'ski' ? 0.95 : 0) - this.stepTxt.alpha) * k); if (s >= 6) { const [X, Y] = this.w.toScreen(this.x, this.y + 58); this.stepTxt.setText(this.host.tt('steps', { n: s })).setPosition(X, Y).setScale(1 + 0.35 * Math.exp(-this.p * 6) * this.grade); }
    if (this.hintT > 0) { this.hintT -= dt; if (this.hintT <= 0) this.host.hint(''); }
    if (this.state === 'range' && this.pips.length === 0) for (let i = 0; i < 5; i++) this.pips.push(this.s.add.image(W / 2 + (i - 2) * 52, this.rows.bottom - 60, 'ski.ball').setScale(0.24).setDepth(1000)); this.pips.forEach((q, i) => q.setVisible(this.state === 'range').setAlpha(i < 5 - this.shot ? 1 : 0.22));
  }

  // ───────────────────────────── the end ─────────────────────────────
  private finish(): void { this.state = 'finish'; this.crouch = false; this.downs.clear(); this.offer(null); audio.play('cheer', { volume: 0.8 }); audio.play('firework', { volume: 0.35 }); audio.play('ski.gliss', { volume: 0.7 }); buzz([30, 40, 60]); this.v = Math.max(this.v, 260); const cols = [0xd8434e, 0xf2c14e, 0x4f86c6, 0xffffff, 0x5fb27a], e = this.s.add.particles(0, 0, 'px', { emitting: false, speed: { min: 180, max: 620 }, angle: { min: 215, max: 325 }, gravityY: 620, scaleX: { min: 7, max: 13 }, scaleY: { min: 10, max: 20 }, rotate: { start: 0, end: 540 }, lifespan: 2600, tint: cols }).setDepth(900); e.explode(46, W * 0.3, H * 0.6); e.explode(46, W * 0.8, H * 0.6); const win = this.gap <= 0, r = this.rival; r.asked = 9; this.later(900, () => { if (r.who !== 'kid') this.talkTo(r, `${r.who === 'vaska' ? 'v' : 's'}.${win ? 'lose' : 'win'}`, 2); }); this.winAt = win; this.endGap = Math.round(this.gap); }
  private winAt = false; private endGap = 0;
  private over(): void {
    this.state = 'over'; this.v = 0; sound.air(0, false); const set = this.set, c = this.course, win = this.winAt, par = (c.mainLength / 470) + (this.o.fast ? 10 : 16), q = quality({ route: set.route, time: this.t, perfect: this.perfect, good: this.good, bad: this.bad, shots: this.shots, faults: this.faults, clean: this.clean, par }), n = this.perfect + this.good + this.bad;
    const medal = (win && set.rival === 'semyon' ? (set.hard ? 4 : 3) : win && set.rival === 'vaska' ? 2 : 1) as Medal; this.later(900, () => this.host.done({ setup: set, time: this.t, win, medal, q, rhythm: n ? (this.perfect + this.good) / n : 0, shots: this.shots, jump: this.bestJump, met: this.met, faults: this.faults, ghost: { seed: set.seed, temp: set.temp, hard: set.hard, short: this.choices, t: this.trail } }));
  }

  // ───────────────────────────── autopilot (tests, tuning) ─────────────────────────────
  private botT = 0; private botHold = false;
  private bot(): void {
    const q = this.o.auto, st = this.state; if (st === 'ready') { this.press(1, 0, 0); this.release(1); return; }
    if (st === 'range') { if (this.stateT > 0.6 && this.tossT > 0.8 && this.shot < 5) { if (this.hold <= 0) { this.press(1, 0, 0); this.botT = this.clock; } else { const g = this.targets.find((t) => t.up); if (g) { const [x, y] = this.w.toScreen(g.x, g.y); this.aim.x += (x - this.aim.x) * 0.06; this.aim.y += (y - this.aim.y) * 0.06; if (this.clock - this.botT > 1.2 * q && Math.hypot(this.aimIm.x - x, this.aimIm.y - y) < 22 / q) this.release(1); } } } return; }
    if (st === 'loop') { if (this.clock - this.botT > 0.3) { this.botT = this.clock; const s = 1 - this.side; this.press(1, s, 0); this.release(1); } return; } if (st !== 'ski' || this.tumble > 0) return;
    if (this.action === 'shout' || (this.action === 'tea' && this.breath < 0.45) || (this.action === 'cut' && this.set.seed % 2 === 0)) this.doAction();
    const d = (k: string) => Math.min(...this.course.things.filter((t) => t.kind === k && !t.done && t.x > this.x).map((t) => t.x - this.x), 9999), bo = d('bough'), lo = d('log'), want = bo < this.v * 0.5 + 60 || (lo < this.v * 0.6 && lo > this.v * 0.16) || this.gust > 0.1 || (this.downhill && lo > this.v * 0.6);
    if (want && !this.botHold && this.ground) { this.botHold = true; this.press(1, 1 - Math.max(0, this.side), 0); } else if (!want && this.botHold) { this.botHold = false; this.release(1); }
    if (!this.botHold && this.ground && !this.downhill && (this.free || this.p * this.T >= this.T + (this.rnd() - 0.5) * 0.32 * (1.05 - q))) { const s = this.side < 0 ? 0 : 1 - this.side; this.press(2, s, 0); if (q > 0.9 && this.breath > 0.55 && this.rnd() < 0.25 && !this.uphill) this.press(3, 1 - s, 0); this.release(2); this.release(3); }
  }
  info(): Record<string, unknown> { return { state: this.state, x: Math.round(this.x), v: Math.round(this.v), end: Math.round(this.course.end), t: this.t, flow: this.flow, breath: this.breath, p: this.p, T: this.T, side: this.side, ground: this.ground, crouch: this.crouch, gap: Math.round(this.gap), win: this.winAt, endGap: this.endGap, slope: this.slope, action: this.action, shots: this.shots, faults: this.faults, clean: this.clean, perfect: this.perfect, good: this.good, bad: this.bad, met: this.met, downhill: this.downhill, uphill: this.uphill, free: this.free, next: this.course.things.filter((q) => !q.done && q.x > this.x).slice(0, 3).map((q) => [q.kind, Math.round(q.x - this.x)]) }; }
}
export { MEET };
