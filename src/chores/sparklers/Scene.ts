import { addLightSpill, addSnowStreaks, applyCinematicLook } from '../../core/look';
import Phaser from 'phaser';
import { ChoreScene } from '../../core/ChoreScene';
import { dayKey, now } from '../../core/clock';
import { t } from '../../core/i18n';
import { FOCAL, H, W, lerpColor } from '../../core/style';
import { pill, type Pill } from '../../core/ui';
import { createKid, preloadKid, type Kid } from '../../kid';
import { EXTERIOR_TINT } from '../../scenes/hub/paint';
import { groundTint } from '../../scenes/hub/yard';
import { addBackdrop, horizonY } from '../../world';
import { BG_RES, RES, STICK, eaveBulbs, firBulbs, geo, paintField, paintProps, paintWindow, paintYard, type Geo } from './art';
import { Pool } from './fx';
import {
  DONE_AT, comingYear, coverage, lightAlong, qualityOf, rng, sampleStrokes, seedOf, shapeOrder, shapeStrokes,
  type Pt, type ShapeId,
} from './shapes';

type Step = 'light' | 'draw' | 'fireworks' | 'done';
type Burst = 'peony' | 'willow' | 'ring' | 'heart' | 'star';

const SPARKLERS = 3;
const LAUNCHES_FOR_DONE = 8;
const SHAPE_HALF = 172;
/** Sparkler tilt (degrees, clockwise). */
const TILT = 16;
/** Bright additive colors (palette, lifted for glow). */
const FW_COLORS = [0xff5f6d, 0xffd35a, 0xff9a3c, 0x7ee0a6, 0x82c8ff, 0xff8fcf, 0xfff1dc, 0xbfa4ff];
const CONFETTI = [FOCAL.ornamentRed, FOCAL.gold, FOCAL.tangerine, 0x3c6fae, 0x4f8f5f, 0xff8fcf, 0xf4f7fb];
const D = {
  flash: 8, rocket: 10, burst: 11, constel: 12, field: 18, yard: 20, pane: 21, paneGlow: 22, bulbs: 23,
  dots: 30, halo: 39, trail: 40, kid: 50, boxGlow: 51, box: 52, table: 52, popper: 53,
  sparkler: 60, tipGlow: 61, sparks: 62, confetti: 70,
} as const;

interface Rocket { img: Phaser.GameObjects.Image; x0: number; y0: number; x1: number; y1: number; t: number; dur: number; color: number; type: Burst; alive: boolean }
interface ShapeRun { id: ShapeId; cx: number; cy: number; strokes: Pt[][]; dots: Pt[]; lit: boolean[]; box: Phaser.GameObjects.Container; imgs: Phaser.GameObjects.Image[]; done: boolean }
interface Popper { img: Phaser.GameObjects.Image; look: number; x: number; y: number; popped: boolean }

export default class SparklersScene extends ChoreScene {
  constructor() { super('sparklers'); }

  private g!: Geo;
  private burnTotal = 20;
  private rand: () => number = Math.random;
  /** game clock (s): sum of frame deltas — headless browsers run game time slower than wall time */
  private gt = 0;

  // state
  private step: Step = 'light';
  private sparklersLeft = SPARKLERS;
  private burnT = 0;
  private lit = false;
  private shapesDone = 0;
  private launches = 0;
  private poppersPopped = 0;
  private order: ShapeId[] = [];
  private shapeIdx = 0;
  private shape: ShapeRun | null = null;
  private year = 2027;
  private drawing = false;
  private finger = { x: 0, y: 0 };
  private lastTip: Pt | null = null;
  private trailCarry = 0;
  private haloCarry = 0;
  private nextCrackle = 0;
  private nextTwinkleSfx = 0;
  private skyHold: { x: number; y: number; t: number; next: number } | null = null;
  private burstOrder: Burst[] = [];

  // objects
  private kid?: Kid;
  private stick!: Phaser.GameObjects.Container;
  private coat!: Phaser.GameObjects.Image;
  private grip = { x: 0, y: 0 };
  private rest = { x: 0, y: 0 };
  private tipGlow!: Phaser.GameObjects.Image;
  private tipCore!: Phaser.GameObjects.Image;
  private ambient!: Phaser.GameObjects.Image;
  private box!: Phaser.GameObjects.Container;
  private boxSticks: Phaser.GameObjects.Image[] = [];
  private boxGlow!: Phaser.GameObjects.Image;
  private boxZone!: Phaser.GameObjects.Zone;
  private poppers: Popper[] = [];
  private trail!: Pool;
  private halo!: Pool;
  private sparks!: Pool;
  private burst!: Pool;
  private confetti!: Pool;
  private flashes: Phaser.GameObjects.Image[] = [];
  private flashIdx = 0;
  private rockets: Rocket[] = [];
  private bulbs: { img: Phaser.GameObjects.Image; ph: number; base: number }[] = [];
  private constel: Phaser.GameObjects.Container[] = [];
  private doneBtn?: Pill;

  preload(): void {
    preloadKid(this);
  }

  protected build(): void {
    this.resetState();
    const q = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('sparkFast') : null;
    this.burnTotal = q ? (Number(q) > 1 ? Number(q) : 5) : 20;
    this.g = geo();
    const seed = seedOf(`sparklers:${dayKey()}`);
    this.rand = rng(seed);
    this.order = shapeOrder(seed);
    this.year = comingYear(now());
    const kinds: Burst[] = ['peony', 'willow', 'ring', 'heart', 'star'];
    for (let i = kinds.length - 1; i > 0; i--) { const j = Math.floor(this.rand() * (i + 1)); [kinds[i], kinds[j]] = [kinds[j], kinds[i]]; }
    this.burstOrder = ['peony', ...kinds.filter((k) => k !== 'peony')];

    this.buildWorld();
    this.buildPools();
    this.buildProps();
    this.buildSparkler();
    addSnowStreaks(this, { alpha: 0.5, density: 0.6 });
    applyCinematicLook(this);

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.onDown(p));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.onMove(p));
    this.input.on('pointerup', () => this.onUp());
    const onUpdate = (_t: number, dtMs: number) => this.tick(Math.min(dtMs, 100) / 1000);
    this.events.on('update', onUpdate);
    this.events.once('shutdown', () => this.events.off('update', onUpdate));

    this.setHint(this.tt('light'));
    this.exposeDebug();
  }

  private resetState(): void {
    Object.assign(this, {
      gt: 0, step: 'light', sparklersLeft: SPARKLERS, burnT: 0, lit: false, shapesDone: 0, launches: 0, poppersPopped: 0,
      shapeIdx: 0, shape: null, drawing: false, lastTip: null, trailCarry: 0, haloCarry: 0, nextCrackle: 0, nextTwinkleSfx: 0,
      skyHold: null, kid: undefined, boxSticks: [], poppers: [], flashes: [], flashIdx: 0, rockets: [], bulbs: [], constel: [],
      doneBtn: undefined,
    });
  }

  // ═════════════════════════════════════ world ═════════════════════════════════════

  private get zoneTop(): number { return this.rows.top + 190; }
  private get zoneBottom(): number { return H - 250; }

  private buildWorld(): void {
    const g = this.g;
    // pick the backdrop horizon whose ground line sits at our fence
    let hz = 0.45, best = Infinity;
    for (let k = 0.3; k <= 0.9; k += 0.01) { const d = Math.abs(horizonY({ horizon: k }) - g.groundY); if (d < best) { best = d; hz = k; } }
    // it's always evening here: sparklers need the dark
    addBackdrop(this, { kind: 'outdoor', horizon: hz, phase: 'night', weather: 'calm' });
    // a whisper of extra dusk over the sky so the sparks pop
    this.add.rectangle(W / 2, 0, W, g.groundY, FOCAL.ink, 0.3).setOrigin(0.5, 0).setDepth(-99);

    const ext = EXTERIOR_TINT.night;
    const f = paintField(this, g);
    this.add.image(0, f.y0, f.key).setOrigin(0).setScale(1 / BG_RES).setDepth(D.field).setTint(lerpColor(groundTint('night'), 0x56638e, 0.38));
    const y = paintYard(this, g);
    this.add.image(0, y.y0, y.key).setOrigin(0).setScale(1 / BG_RES).setDepth(D.yard).setTint(ext);

    // warm window + glow on the snow
    const w = g.window;
    this.add.image(w.x, w.y, paintWindow(this, g)).setScale(1 / RES).setDepth(D.pane);
    const wg = this.add.image(w.x, w.y, 'glow').setTint(FOCAL.warmWindow).setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(D.paneGlow).setScale(2.1).setAlpha(0.42);
    addLightSpill(this, w.x, g.houseBase, 220, 170, FOCAL.warmWindow, 0.38, D.paneGlow);
    this.tweens.add({ targets: wg, alpha: 0.32, duration: 2200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.add.image(w.x + 30, g.houseBase + 16, 'glow').setTint(FOCAL.warmWindow).setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(D.paneGlow).setDisplaySize(300, 70).setAlpha(0.25);

    // twinkling bulbs: garland under the eave + firs
    const bulbCols = [0xff6b6b, 0xffd35a, 0x7ee0a6, 0x82c8ff, 0xff9a3c, 0xff8fcf];
    const pts = [...eaveBulbs(g), ...g.firs.flatMap((fr) => firBulbs(fr.x, fr.by, fr.s))];
    pts.forEach((p, i) => {
      const col = bulbCols[i % bulbCols.length];
      this.add.image(p.x, p.y, 'dot').setTint(col).setScale(0.24).setDepth(D.bulbs);
      const img = this.add.image(p.x, p.y, 'glow').setTint(col).setBlendMode(Phaser.BlendModes.ADD).setScale(0.32).setDepth(D.bulbs);
      this.bulbs.push({ img, ph: i * 1.7, base: 0.55 + (i % 3) * 0.12 });
    });
  }

  private buildPools(): void {
    this.trail = new Pool(this, 'dot', 420, D.trail);
    this.halo = new Pool(this, 'glow', 110, D.halo);
    this.sparks = new Pool(this, 'spark', 160, D.sparks);
    this.burst = new Pool(this, 'glow', 460, D.burst);
    this.confetti = new Pool(this, 'px', 150, D.confetti, Phaser.BlendModes.NORMAL);
    for (let i = 0; i < 6; i++) {
      this.flashes.push(this.add.image(0, 0, 'glow').setBlendMode(Phaser.BlendModes.ADD).setDepth(D.flash).setVisible(false));
    }
    for (let i = 0; i < 14; i++) {
      this.rockets.push({ img: this.add.image(0, 0, 'dot').setBlendMode(Phaser.BlendModes.ADD).setDepth(D.rocket).setVisible(false),
        x0: 0, y0: 0, x1: 0, y1: 0, t: 0, dur: 1, color: 0xffffff, type: 'peony', alive: false });
    }
  }

  private buildProps(): void {
    paintProps(this);
    const g = this.g;
    // the kid, at the bottom left, facing the yard
    this.kid = createKid(this, g.kid.x, g.kid.y, { scale: g.kid.scale });
    this.kid.setDepth(D.kid);
    this.kid.lookAt(W);

    // box of sparklers
    this.boxGlow = this.add.image(g.box.x, g.box.y - 60, 'glow').setTint(FOCAL.gold).setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(D.boxGlow).setScale(2.2, 1.6).setAlpha(0);
    this.tweens.add({ targets: this.boxGlow, scaleX: 2.5, scaleY: 1.8, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.box = this.add.container(g.box.x, g.box.y).setDepth(D.box);
    for (let i = 0; i < SPARKLERS; i++) {
      const s = this.add.image(-30 + i * 28, -40, 'sparklers.boxStick').setOrigin(0.5, 1).setScale(1 / RES).setAngle(-12 + i * 12);
      this.boxSticks.push(s);
      this.box.add(s);
    }
    this.box.add(this.add.image(0, 0, 'sparklers.box').setOrigin(0.5, 1).setScale(1 / RES));
    this.boxZone = this.add.zone(g.box.x, g.box.y - 80, 210, 190).setDepth(D.box).setInteractive({ useHandCursor: true });
    this.boxZone.on('pointerdown', () => this.onBoxTap());

    // table with party poppers
    this.add.image(g.table.x, g.table.y, 'sparklers.table').setOrigin(0.5, 1).setScale(1 / RES).setDepth(D.table);
    const top = g.table.y - 98;
    [-60, 0, 60].forEach((dx, i) => {
      const x = g.table.x + dx, y = top + (i === 1 ? -4 : 2);
      const img = this.add.image(x, y, `sparklers.popper${i}`).setOrigin(0.5, 1).setScale(0.86 / RES).setDepth(D.popper + (i === 1 ? 0 : 0.1))
        .setAngle(dx * 0.08);
      img.setInteractive({ hitArea: new Phaser.Geom.Rectangle(-8, -30, 128, 290), hitAreaCallback: Phaser.Geom.Rectangle.Contains, useHandCursor: true });
      const pop: Popper = { img, look: i, x, y, popped: false };
      img.on('pointerdown', () => this.onPopper(pop));
      this.poppers.push(pop);
    });
  }

  private buildSparkler(): void {
    const g = this.g, s = g.kid.scale;
    this.rest = { x: g.kid.x + 70 * s, y: g.kid.y - 150 * s };
    this.grip = { ...this.rest };
    const wire = this.add.image(0, STICK.wireTop, 'sparklers.wire').setOrigin(0.5, 0).setScale(1 / RES);
    this.coat = this.add.image(0, STICK.coatBottom, 'sparklers.coat').setOrigin(0.5, 1).setScale(1 / RES);
    const mitt = this.add.image(-4, 4, 'sparklers.mitt').setOrigin(0.5, 0.42).setScale(0.9 / RES);
    this.stick = this.add.container(this.grip.x, this.grip.y, [wire, this.coat, mitt]).setDepth(D.sparkler).setAngle(TILT).setAlpha(0);
    this.ambient = this.add.image(0, 0, 'glow').setTint(0xffc46a).setBlendMode(Phaser.BlendModes.ADD).setDepth(D.halo - 1).setScale(3.4).setAlpha(0);
    this.tipGlow = this.add.image(0, 0, 'glow').setTint(0xffcf7a).setBlendMode(Phaser.BlendModes.ADD).setDepth(D.tipGlow).setAlpha(0);
    this.tipCore = this.add.image(0, 0, 'dot').setBlendMode(Phaser.BlendModes.ADD).setDepth(D.tipGlow).setScale(0.55).setAlpha(0);
  }

  // ═════════════════════════════════════ sparkler ═════════════════════════════════════

  private remain(): number { return Math.max(0, 1 - this.burnT / this.burnTotal); }

  /** Local tip offset rotated into world space. */
  private tipOffset(): Pt {
    const ty = STICK.coatBottom - STICK.coatLen * this.remain() - 2;
    const a = Phaser.Math.DegToRad(this.stick.angle);
    return { x: -ty * Math.sin(a), y: ty * Math.cos(a) };
  }

  private tip(): Pt {
    const o = this.tipOffset();
    return { x: this.stick.x + o.x, y: this.stick.y + o.y };
  }

  private onBoxTap(): void {
    if (this.step !== 'light' || this.sparklersLeft <= 0) {
      if (this.step === 'draw') this.juice.wobble(this.box, 3);
      return;
    }
    this.sparklersLeft--;
    const st = this.boxSticks[this.sparklersLeft];
    st.setVisible(false);
    this.juice.squash(this.box, 0.05);
    this.sfx('fire', { volume: 0.35 });
    this.burnT = 0;
    this.lit = true;
    this.step = 'draw';
    this.coat.setScale(1 / RES, 1 / RES);
    // the new sparkler rises out of the box into the hand
    const from = { x: this.box.x + st.x, y: this.box.y - 60 };
    this.grip = { ...from };
    this.stick.setPosition(from.x, from.y).setAlpha(1);
    this.tweens.add({ targets: this.boxGlow, alpha: 0, duration: 300 });
    const tp = this.tip();
    this.juice.sparkle(tp.x, tp.y, FOCAL.gold, 12);
    if (!this.shape) this.showShape();
    else this.hintForShape();
  }

  private hintForShape(): void {
    if (this.step !== 'draw') return;
    const s = this.shape;
    if (!s || s.done) { this.setHint(this.tt('free')); return; }
    const name = this.tt(`acc.${s.id}`, { year: this.year });
    this.setHint(this.tt(this.sparklersLeft === 0 ? 'traceLast' : 'trace', { shape: name }));
  }

  private burnOut(): void {
    this.lit = false;
    this.drawing = false;
    this.lastTip = null;
    const tp = this.tip();
    this.juice.puff(tp.x, tp.y, 0x9aa3b4, 6);
    this.sfx('thud', { volume: 0.12, pitch: 1.6 });
    this.tweens.add({ targets: [this.tipGlow, this.tipCore, this.ambient], alpha: 0, duration: 250 });
    this.tweens.add({ targets: this.stick, alpha: 0, duration: 600, delay: 300 });
    if (this.sparklersLeft > 0) {
      this.step = 'light';
      this.setHint(this.tt('lightNext'));
      this.tweens.add({ targets: this.boxGlow, alpha: 0.35, duration: 500 });
    } else {
      this.step = 'fireworks';
      this.time.delayedCall(700, () => this.startFireworks());
    }
  }

  private emitTrail(a: Pt, b: Pt): void {
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 0.5) return;
    const STEP = 6, HSTEP = 22;
    let d = STEP - this.trailCarry;
    while (d <= len) {
      const k = d / len;
      this.trail.spawn({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, life: 1.5, s0: 0.42, s1: 0.2, a0: 0.95, fade: 1.6, tint: 0xffe2a8 });
      d += STEP;
    }
    this.trailCarry = len - (d - STEP);
    let h = HSTEP - this.haloCarry;
    while (h <= len) {
      const k = h / len;
      this.halo.spawn({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, life: 1.2, s0: 0.5, s1: 0.42, a0: 0.2, fade: 1.2, tint: 0xffa94d });
      h += HSTEP;
    }
    this.haloCarry = len - (h - HSTEP);
  }

  private tickSparkler(dt: number): void {
    if (this.lit) {
      this.burnT += dt;
      this.coat.setScale(1 / RES, this.remain() / RES);
    }
    // where the hand is
    if (this.drawing && this.lit) {
      const o = this.tipOffset();
      this.grip = { x: this.finger.x - o.x, y: this.finger.y - o.y };
      this.stick.setPosition(this.grip.x, this.grip.y);
    } else if (this.stick.alpha > 0) {
      const k = 1 - Math.exp(-7 * dt);
      const sway = Math.sin(this.gt * 1.6) * 4;
      this.grip.x += (this.rest.x - this.grip.x) * k;
      this.grip.y += (this.rest.y + sway - this.grip.y) * k;
      this.stick.setPosition(this.grip.x, this.grip.y);
    }
    if (!this.lit) return;

    const tp = this.tip();
    if (this.drawing) {
      if (this.lastTip) {
        this.emitTrail(this.lastTip, tp);
        this.lightShape(this.lastTip, tp);
      }
      this.lastTip = tp;
    }
    // glow + crackling sparks
    const fl = 0.85 + Math.random() * 0.3;
    this.tipGlow.setPosition(tp.x, tp.y).setScale(0.75 * fl).setAlpha(0.9);
    this.tipCore.setPosition(tp.x, tp.y).setScale(0.5 * fl).setAlpha(1);
    this.ambient.setPosition(tp.x, tp.y).setAlpha(0.14 + 0.04 * fl);
    const n = Math.max(1, Math.round(dt * 150 + Math.random() - 0.5));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = 90 + Math.random() * 230;
      this.sparks.spawn({
        x: tp.x, y: tp.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, drag: 2.2, g: 320, life: 0.16 + Math.random() * 0.3,
        s0: 0.28 + Math.random() * 0.25, s1: 0.04, a0: 1, fade: 0.8, tint: Math.random() < 0.5 ? 0xfff1c8 : 0xffcf6a,
        angle: Math.random() * 90, spin: 300,
      });
    }
    if (Math.random() < dt * 4) {
      // a little branching star a short way out
      const a = Math.random() * Math.PI * 2, r = 26 + Math.random() * 26;
      const bx = tp.x + Math.cos(a) * r, by = tp.y + Math.sin(a) * r;
      for (let k = 0; k < 4; k++) {
        const b = a + (k - 1.5) * 0.7, v = 70 + Math.random() * 40;
        this.sparks.spawn({ x: bx, y: by, vx: Math.cos(b) * v, vy: Math.sin(b) * v, drag: 3, g: 120, life: 0.18, s0: 0.24, s1: 0.03, tint: 0xffffff, angle: 45 });
      }
    }
    if (this.gt >= this.nextCrackle) {
      this.sfx('crackle', { volume: 0.09, pitch: 1.5 + Math.random() * 0.5 });
      this.nextCrackle = this.gt + 0.24 + Math.random() * 0.22;
    }
    if (this.burnT >= this.burnTotal) this.burnOut();
  }

  // ═════════════════════════════════════ shapes ═════════════════════════════════════

  private shapeCenter(): Pt {
    return { x: W / 2, y: Math.round((this.zoneTop + this.g.groundY + 30) / 2) };
  }

  private showShape(): void {
    if (this.shapeIdx >= this.order.length) { this.shape = null; this.hintForShape(); return; }
    const id = this.order[this.shapeIdx];
    const c = this.shapeCenter();
    const half = Math.min(SHAPE_HALF, (this.g.groundY + 30 - this.zoneTop) / 2 - 20);
    const strokes = shapeStrokes(id, c.x, c.y, half, this.year);
    const dots = sampleStrokes(strokes);
    const box = this.add.container(c.x, c.y).setDepth(D.dots).setAlpha(0);
    const imgs = dots.map((p) => this.add.image(p.x - c.x, p.y - c.y, 'dot').setScale(0.26).setTint(0xd6e4ff).setAlpha(0.5));
    box.add(imgs);
    this.tweens.add({ targets: box, alpha: 1, duration: 700, ease: 'Sine.easeOut' });
    this.shape = { id, cx: c.x, cy: c.y, strokes, dots, lit: dots.map(() => false), box, imgs, done: false };
    this.hintForShape();
  }

  private lightShape(a: Pt, b: Pt): void {
    const s = this.shape;
    if (!s || s.done) return;
    const fresh = lightAlong(s.dots, s.lit, a, b);
    if (!fresh.length) return;
    for (const i of fresh) {
      const im = s.imgs[i];
      im.setTint(0xffd36a).setAlpha(1).setBlendMode(Phaser.BlendModes.ADD);
      this.tweens.add({ targets: im, scale: { from: 0.7, to: 0.36 }, duration: 380, ease: 'Cubic.easeOut' });
    }
    if (this.gt >= this.nextTwinkleSfx) {
      this.sfx('sparkle', { volume: 0.1, pitch: 0.9 + coverage(s.lit) * 0.6 });
      this.nextTwinkleSfx = this.gt + 0.35;
    }
    if (coverage(s.lit) >= DONE_AT) this.finishShape(s);
  }

  private finishShape(s: ShapeRun): void {
    s.done = true;
    this.shapesDone++;
    this.shapeIdx++;
    s.imgs.forEach((im, i) => {
      im.setTint(0xffd36a).setAlpha(1).setBlendMode(Phaser.BlendModes.ADD);
      this.tweens.add({ targets: im, scale: { from: 0.75, to: 0.4 }, duration: 500, delay: (i % 12) * 25, ease: 'Back.easeOut' });
    });
    for (let k = 0; k < 3; k++) {
      const p = s.dots[Math.floor((k / 3) * s.dots.length)];
      this.juice.sparkle(p.x, p.y, FOCAL.gold, 10);
    }
    this.sfx('magic', { volume: 0.35 });
    this.time.delayedCall(160, () => this.sfx('star', { volume: 0.3 }));
    this.juice.floatText(s.cx, s.cy - 20, this.tt(`nom.${s.id}`, { year: this.year }));
    this.kid?.cheer();

    // float up into the sky as a small constellation
    const slot = this.constel.length;
    this.constel.push(s.box);
    const sx = W - 76 - slot * 104, sy = this.rows.top + 44;
    const sc = 0.2;
    this.tweens.add({
      targets: s.box, x: sx, y: sy, scale: sc, duration: 1500, delay: 700, ease: 'Sine.easeInOut',
      onUpdate: () => {
        const k = 0.4 * Math.pow(1 / s.box.scale, 0.62);
        s.imgs.forEach((im) => { if (!this.tweens.isTweening(im)) im.setScale(k); });
      },
      onComplete: () => {
        s.box.setDepth(D.constel);
        s.imgs.forEach((im, i) => { im.setVisible(i % 2 === 0).setScale(0.4 * Math.pow(1 / sc, 0.62)); });
        this.tweens.add({ targets: s.box, alpha: 0.7, duration: 1400 + slot * 200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      },
    });
    this.time.delayedCall(1300, () => { if (this.step === 'draw' || this.step === 'light') this.showShape(); });
  }

  // ═════════════════════════════════════ fireworks ═════════════════════════════════════

  private startFireworks(): void {
    this.step = 'fireworks';
    this.setHint(this.tt('fireworks'));
    this.tweens.add({ targets: [this.box, this.boxGlow], alpha: 0, duration: 600 });
    this.boxZone.disableInteractive();
    if (this.shape && !this.shape.done) {
      const b = this.shape.box;
      this.tweens.add({ targets: b, alpha: 0, duration: 600, onComplete: () => b.setVisible(false) });
    }
    this.kid?.wave();
  }

  private launch(x: number, y: number): void {
    const r = this.rockets.find((k) => !k.alive);
    if (!r) return;
    const tx = Phaser.Math.Clamp(x, 70, W - 70);
    const ty = Phaser.Math.Clamp(y, this.rows.top + 170, this.g.groundY - 170);
    const x0 = Phaser.Math.Clamp(tx + (this.rand() - 0.5) * 180, 60, W - 60);
    Object.assign(r, {
      x0, y0: this.g.groundY - 24, x1: tx, y1: ty, t: 0, alive: true,
      dur: 0.75 + (this.g.groundY - ty) / 1400,
      color: FW_COLORS[Math.floor(this.rand() * FW_COLORS.length)],
      type: this.burstOrder[this.launches % this.burstOrder.length],
    });
    r.img.setVisible(true).setPosition(x0, r.y0).setScale(0.4).setTint(0xffe6b0).setAlpha(1);
    this.launches++;
    this.sfx('whoosh', { volume: 0.16, pitch: 1.25 + this.rand() * 0.3 });
    if (this.launches === 3) this.setHint(this.tt('volley'));
    if (this.launches >= LAUNCHES_FOR_DONE && !this.doneBtn) this.showDone();
  }

  private tickRockets(dt: number): void {
    for (const r of this.rockets) {
      if (!r.alive) continue;
      r.t = Math.min(1, r.t + dt / r.dur);
      const k = 1 - Math.pow(1 - r.t, 2.2);
      const x = r.x0 + (r.x1 - r.x0) * k + Math.sin(r.t * 14) * 2;
      const y = r.y0 + (r.y1 - r.y0) * k;
      r.img.setPosition(x, y);
      this.sparks.spawn({ x, y, vx: (Math.random() - 0.5) * 40, vy: 30 + Math.random() * 40, drag: 1, g: 60, life: 0.45, s0: 0.22, s1: 0.02, tint: 0xffcf6a, angle: Math.random() * 90 });
      if (r.t >= 1) {
        r.alive = false;
        r.img.setVisible(false);
        this.explode(r.x1, r.y1, r.type, r.color);
      }
    }
  }

  private explode(x: number, y: number, type: Burst, color: number): void {
    const R = () => Math.random();
    const alt = FW_COLORS[(FW_COLORS.indexOf(color) + 3) % FW_COLORS.length];
    const add = (vx: number, vy: number, o: { tint: number; life?: number; drag?: number; g?: number; s0?: number }) =>
      // start each spark a short way out along its path: dozens of additive glows stacked on one point bloomed to white
      this.burst.spawn({
        x: x + vx * 0.08, y: y + vy * 0.08, vx, vy, drag: o.drag ?? 1.7, g: o.g ?? 60, life: (o.life ?? 1.7) * (0.85 + R() * 0.3),
        s0: (o.s0 ?? 0.42) * 0.62, s1: 0.07, a0: 0.74, fade: 1.2, twinkle: 0.2, tint: o.tint,
      });
    switch (type) {
      case 'peony':
        for (let i = 0; i < 64; i++) { const a = R() * 6.283, v = 360 * (0.5 + 0.5 * Math.sqrt(R())); add(Math.cos(a) * v, Math.sin(a) * v, { tint: i % 4 ? color : alt }); }
        break;
      case 'ring':
        for (let i = 0; i < 44; i++) { const a = (i / 44) * 6.283, v = 320; add(Math.cos(a) * v, Math.sin(a) * v * 0.92, { tint: color, g: 40 }); }
        for (let i = 0; i < 16; i++) { const a = R() * 6.283, v = 60 + R() * 60; add(Math.cos(a) * v, Math.sin(a) * v, { tint: alt, s0: 0.34, g: 40 }); }
        break;
      case 'willow':
        for (let i = 0; i < 52; i++) { const a = R() * 6.283, v = 180 + R() * 100; add(Math.cos(a) * v, Math.sin(a) * v - 30, { tint: i % 5 ? 0xffcf6a : 0xfff1dc, life: 2.7, drag: 1.3, g: 120, s0: 0.36 }); }
        break;
      case 'heart':
        for (let i = 0; i < 56; i++) {
          const tt = (i / 56) * 6.283;
          const hx = 16 * Math.sin(tt) ** 3, hy = -(13 * Math.cos(tt) - 5 * Math.cos(2 * tt) - 2 * Math.cos(3 * tt) - Math.cos(4 * tt));
          add(hx * 20, hy * 20 - 20, { tint: i % 6 ? 0xff7fa8 : 0xfff1dc, g: 30, drag: 1.8 });
        }
        break;
      case 'star':
        for (let i = 0; i < 60; i++) {
          const u = (i / 60) * 10, seg = Math.floor(u), f = u - seg;
          const p = (j: number) => { const a = -Math.PI / 2 + (j * Math.PI) / 5, r = j % 2 ? 0.45 : 1; return [Math.cos(a) * r, Math.sin(a) * r]; };
          const [ax, ay] = p(seg), [bx, by] = p(seg + 1);
          add((ax + (bx - ax) * f) * 350, (ay + (by - ay) * f) * 350, { tint: i % 5 ? 0xffd35a : color, g: 30, drag: 1.8 });
        }
        break;
    }
    // soft sky glow (gentle, never a white flash)
    const fl = this.flashes[this.flashIdx++ % this.flashes.length];
    this.tweens.killTweensOf(fl);
    fl.setVisible(true).setPosition(x, y).setTint(type === 'willow' ? 0xffcf6a : color).setScale(3.2).setAlpha(0.18);
    this.tweens.add({ targets: fl, alpha: 0, scale: 4.4, duration: 900, ease: 'Sine.easeOut', onComplete: () => fl.setVisible(false) });
    // the boom arrives a little later the farther away it is
    const dist = Math.hypot(x - W / 2, y - H);
    this.time.delayedCall(90 + dist * 0.3, () => this.sfx('firework', { volume: 0.28, pitch: 0.85 + Math.random() * 0.3 }));
    if (type === 'willow' || type === 'peony') this.time.delayedCall(900, () => this.sfx('crackle', { volume: 0.06, pitch: 1.8 }));
    if (this.launches % 5 === 0) this.kid?.cheer();
  }

  private showDone(): void {
    this.setHint(this.tt('enough'));
    const b = pill(this, W / 2, this.rows.bottom - 6, t('ui.done'), () => this.finish(), { fill: FOCAL.pine, alpha: 1, width: 220 });
    b.setScale(0.01);
    this.tweens.add({ targets: b, scale: 1, duration: 420, ease: 'Back.easeOut' });
    this.doneBtn = b;
  }

  private finish(): void {
    if (this.step === 'done') return;
    this.step = 'done';
    this.skyHold = null;
    this.doneBtn?.disableInteractive();
    this.tweens.add({ targets: this.doneBtn, alpha: 0, duration: 200 });
    this.complete({ quality: Math.max(qualityOf(this.shapesDone), 0) }, { shapes: this.shapesDone, launches: this.launches });
  }

  // ═════════════════════════════════════ poppers ═════════════════════════════════════

  private onPopper(p: Popper): void {
    if (p.popped || this.step === 'done') return;
    p.popped = true;
    this.poppersPopped++;
    p.img.setTexture(`sparklers.popper${p.look}o`);
    this.juice.squash(p.img, 0.08);
    this.sfx('pop', { volume: 0.4, pitch: 0.8 });
    this.time.delayedCall(40, () => this.sfx('paper', { volume: 0.2 }));
    const mx = p.x, my = p.y - 100;
    for (let i = 0; i < 46; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.3 + (p.x > W / 2 ? -0.25 : 0.25);
      const v = 520 + Math.random() * 420;
      const ribbon = i % 7 === 0;
      this.confetti.spawn({
        x: mx, y: my, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 2.4, g: 520, life: 2.2 + Math.random() * 0.9,
        sx: ribbon ? 4 : 11, sy: ribbon ? 22 : 7, a0: 1, fade: 0.35, tint: CONFETTI[i % CONFETTI.length],
        angle: Math.random() * 180, spin: (Math.random() - 0.5) * 520, flip: 8 + Math.random() * 8, sway: 50,
      });
    }
    this.juice.sparkle(mx, my, FOCAL.gold, 8);
    this.juice.floatText(mx, my - 30, this.tt('pop'), FOCAL.snow);
    if (this.poppers.every((q) => q.popped)) {
      this.time.delayedCall(2600, () => this.poppers.forEach((q, i) => {
        q.popped = false;
        q.img.setTexture(`sparklers.popper${q.look}`).setScale(0.01);
        this.tweens.add({ targets: q.img, scale: 0.86 / RES, duration: 380, delay: i * 120, ease: 'Back.easeOut' });
      }));
    }
  }

  // ═════════════════════════════════════ input ═════════════════════════════════════

  private inZone(x: number, y: number): boolean {
    return y >= this.zoneTop && y <= this.zoneBottom && x >= 10 && x <= W - 10;
  }

  private onDown(p: Phaser.Input.Pointer): void {
    if (this.step === 'draw' && this.lit && this.inZone(p.x, p.y)) {
      this.drawing = true;
      this.finger = { x: p.x, y: p.y };
      const o = this.tipOffset();
      this.grip = { x: p.x - o.x, y: p.y - o.y };
      this.stick.setPosition(this.grip.x, this.grip.y);
      this.lastTip = { x: p.x, y: p.y };
      this.trailCarry = 0;
      this.haloCarry = 0;
    } else if (this.step === 'fireworks' && p.y >= this.rows.top + 100 && p.y <= this.g.groundY + 60) {
      this.launch(p.x, p.y);
      this.skyHold = { x: p.x, y: p.y, t: 0, next: 0.5 };
    }
  }

  private onMove(p: Phaser.Input.Pointer): void {
    if (this.drawing && p.isDown) {
      this.finger = { x: Phaser.Math.Clamp(p.x, 10, W - 10), y: Phaser.Math.Clamp(p.y, this.zoneTop - 40, this.zoneBottom + 60) };
      // light along the actual finger motion immediately (move events can outpace frames)
      if (this.lit && this.lastTip) {
        const tp = { ...this.finger };
        this.emitTrail(this.lastTip, tp);
        this.lightShape(this.lastTip, tp);
        this.lastTip = tp;
      }
    }
    if (this.skyHold && p.isDown) { this.skyHold.x = p.x; this.skyHold.y = p.y; }
  }

  private onUp(): void {
    this.drawing = false;
    this.lastTip = null;
    this.skyHold = null;
  }

  // ═════════════════════════════════════ frame ═════════════════════════════════════

  private tick(dt: number): void {
    this.gt += dt;
    this.tickSparkler(dt);
    this.tickRockets(dt);
    if (this.skyHold && this.step === 'fireworks') {
      const h = this.skyHold;
      h.t += dt;
      if (h.t >= h.next) {
        h.next += 0.32;
        this.launch(h.x + (this.rand() - 0.5) * 200, h.y + (this.rand() - 0.5) * 140);
      }
    }
    this.trail.update(dt);
    this.halo.update(dt);
    this.sparks.update(dt);
    this.burst.update(dt);
    this.confetti.update(dt);
    for (const b of this.bulbs) b.img.setAlpha(b.base + 0.3 * Math.sin(this.gt * 2.1 + b.ph));
    if (this.step === 'light') this.boxGlow.setAlpha(Math.max(this.boxGlow.alpha, 0.3));
  }

  // ═════════════════════════════════════ tests ═════════════════════════════════════

  private exposeDebug(): void {
    const sc = this;
    const api = {
      get step() { return sc.step; },
      get sparklersLeft() { return sc.sparklersLeft; },
      get burnT() { return sc.burnT; },
      get burnTotal() { return sc.burnTotal; },
      get lit() { return sc.lit; },
      get shapesDone() { return sc.shapesDone; },
      get launches() { return sc.launches; },
      get poppersPopped() { return sc.poppersPopped; },
      get done() { return sc.doneBtn ? { x: sc.doneBtn.x, y: sc.doneBtn.y } : null; },
      get particles() { return sc.trail.count + sc.halo.count + sc.sparks.count + sc.burst.count + sc.confetti.count; },
      H,
      groundY: sc.g.groundY,
      zone: { top: sc.zoneTop, bottom: sc.zoneBottom },
      box: { x: sc.g.box.x, y: sc.g.box.y - 70 },
      poppers: sc.poppers.map((p) => ({ x: p.x, y: p.y - 50 })),
      /** current shape to trace (game coords) */
      shape: () => sc.shape && !sc.shape.done ? {
        id: sc.shape.id, strokes: sc.shape.strokes.map((s) => s.map((p) => [Math.round(p.x), Math.round(p.y)])),
        coverage: coverage(sc.shape.lit),
      } : null,
      /** tests: change the burn time of sparklers (seconds of game time) */
      setBurn: (sec: number) => { sc.burnTotal = Math.max(0.5, sec); },
      info: () => ({ step: sc.step, sparklersLeft: sc.sparklersLeft, burnT: sc.burnT, shapesDone: sc.shapesDone, launches: sc.launches, lit: sc.lit }),
    };
    (window as unknown as { __sparklers?: unknown }).__sparklers = api;
  }
}
