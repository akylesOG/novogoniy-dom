import Phaser from 'phaser';
import { ChoreScene } from '../../core/ChoreScene';
import { audio } from '../../core/audio';
import { dayKey } from '../../core/clock';
import { stir, swipe } from '../../core/input';
import { store } from '../../core/save';
import { FOCAL, FONT_UI, H, W, hex, lerpColor } from '../../core/style';
import { pill } from '../../core/ui';
import { addKitchen } from '../_shared/kitchen';
import { addLampGlow, applyCinematicLook } from '../../core/look';
import {
  DOUGH, DR, DT, FILLINGS, KEY, POT, SHAPES, SURPRISES, paintPelmeniArt,
  type Filling, type Kind, type Person, type Shape, type Surprise,
} from './art';
import { BOWL, drawBlob, drawSheet, newBadge, newTag, steam, tapRouter } from './kit';

/**
 * ПЕЛЬМЕНИ — a whole family evening, about 3–4 minutes:
 *   (choose a filling) → dough by eye + fix it + knead → roll evenly → cut → season & taste → fill → hide a surprise
 *   → learn shapes, shape freely, speed round → salt, boil, stir, scoop → topping + sprinkle → the family eats and finds
 *   the surprise → granny's school marks. Granny comments along the way. See README.md.
 * URL: ?pelFast=1 (short timers, nothing overcooks) · ?pelAll=1 (every filling and shape unlocked).
 */

type Img = Phaser.GameObjects.Image;
type Gfx = Phaser.GameObjects.Graphics;
type Pt = { x: number; y: number };
type DState = 'circle' | 'filled' | 'done';
type Mark = 'dough' | 'roll' | 'fill' | 'shape' | 'boil' | 'plate';

interface Dumpling { img: Img; lx: number; ly: number; state: DState; shape: Shape; luck?: Surprise }
interface PotItem {
  img: Img; u: number; v: number; shape: Shape; luck?: Surprise;
  /** in: still flying · sunk · float · out */
  st: 'in' | 'sunk' | 'float' | 'out';
  t: number; cook: number; clump: boolean; burst: boolean;
}

/** Saved state. v1 was { servedOn, kind, lucky: boolean }; the rest is optional so old saves keep working. */
export interface PelmeniState {
  servedOn?: string;
  kind?: Kind;
  lucky?: boolean;
  filling?: Filling;
  /** shapes already shown in the guided lesson */
  learned?: Shape[];
  bestCombo?: number;
  finds?: Partial<Record<Surprise, number>>;
}

const COUNT = 6;
/** Dumplings that go into the pot: six hand-made + two from the speed round. */
const POT_N = 8;
const SHEET = { rx: 250, ry: 172 };
const GRID: [number, number][] = [[-150, -62], [0, -62], [150, -62], [-150, 62], [0, 62], [150, 62]];
/** runs needed to unlock */
const UNLOCK_FILL: Record<Filling, number> = { meat: 0, potato: 1, cherry: 2 };
const UNLOCK_SHAPE: Record<Shape, number> = { ring: 0, moon: 0, ushki: 1, pouch: 3 };
const WEIGHT: Record<Mark, number> = { dough: 0.15, roll: 0.15, fill: 0.15, shape: 0.2, boil: 0.2, plate: 0.15 };
/** Moisture = water / flour; the dough is right inside IDEAL ± BAND. */
const IDEAL = 0.5, BAND = 0.09;
/** Sheet thickness: 1 = untouched, ≤ DONE_TH is rolled out, < THIN_TH tears. */
const DONE_TH = 0.52, THIN_TH = 0.2, COLS = 5, ROWS = 4;

const arc = (cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, n: number): [number, number][] =>
  Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]; });
const FOLD: [number, number][] = [[0, 0.85], [0, 0], [0, -0.85]];
/** Pinching gestures in units of the circle radius. Every shape but the pouch starts with the fold. */
const GESTURE: Record<Shape, [number, number][][]> = {
  ring: [FOLD, arc(0, 0.2, 1, 0.95, Math.PI, 0, 10)],
  moon: [FOLD, arc(0, 0.3, 1, 0.82, Math.PI, Math.PI * 2, 10)],
  ushki: [FOLD, [[-1.1, 0.1], [-0.55, 0.5], [0, 0.6]], [[1.1, 0.1], [0.55, 0.5], [0, 0.6]]],
  pouch: [arc(0, 0, 0.85, 0.85, -Math.PI / 2, Math.PI * 1.5, 14)],
};

/** A pill-shaped meter with a green zone and a sliding needle (moved, never redrawn). */
class Gauge {
  readonly box: Phaser.GameObjects.Container;
  private needle: Phaser.GameObjects.Ellipse;
  constructor(scene: Phaser.Scene, y: number, left: string, right: string, private lo: number, private hi: number, private w = 300) {
    const g = scene.add.graphics();
    g.fillStyle(FOCAL.ink, 0.6).fillRoundedRect(-w / 2 - 128, -28, w + 256, 56, 28);
    g.fillStyle(0xd98b5f, 1).fillRoundedRect(-w / 2, -10, w, 20, 10);
    g.fillStyle(0x7cc26a, 1).fillRoundedRect(-w / 2 + lo * w, -12, (hi - lo) * w, 24, 8);
    const txt = (x: number, s: string) => scene.add.text(x, 0, s, { fontFamily: FONT_UI, fontSize: '24px', fontStyle: 'bold', color: hex(FOCAL.snow) }).setOrigin(0.5);
    this.needle = scene.add.ellipse(0, 0, 18, 42, FOCAL.cream).setStrokeStyle(4, FOCAL.woodDark);
    this.box = scene.add.container(W / 2, y, [g, txt(-w / 2 - 66, left), txt(w / 2 + 66, right), this.needle]).setDepth(400).setAlpha(0);
    scene.tweens.add({ targets: this.box, alpha: 1, duration: 300 });
  }
  set(v: number): void {
    const k = Phaser.Math.Clamp(v, 0, 1);
    this.needle.x = (k - 0.5) * this.w;
    this.needle.setFillStyle(k >= this.lo && k <= this.hi ? 0xbdf0a4 : FOCAL.cream);
  }
  destroy(): void { this.box.destroy(); }
}

export default class PelmeniScene extends ChoreScene {
  constructor() { super('pelmeni'); }

  private T = 0;
  private bh = 0;
  /** Scale-up for tall screens (1 … 1.15). */
  private sc = 1;
  private fast = false;
  private filling: Filling = 'meat';
  private runNo = 0;
  private saved: PelmeniState = {};
  private shapes: Shape[] = [];
  private step = 0;
  private sub = '';
  private busy = false;
  private info: Record<string, unknown> = {};
  private hint = '';
  private marks!: Record<Mark, number>;
  private taps!: { set(fn?: (x: number, y: number) => void): void };
  private stepUpdate?: (dt: number) => void;
  private bc!: Phaser.GameObjects.Container;
  private dumplings: Dumpling[] = [];
  private speedShapes: Shape[] = [];
  private bestCombo = 0;
  private th: number[] = [];
  private family: Partial<Record<Person, Img>> = {};
  private bubble?: Phaser.GameObjects.Container;

  protected build(): void {
    audio.playMusic('kitchen');
    const q = new URLSearchParams(location.search);
    this.fast = q.get('pelFast') === '1';
    const all = q.get('pelAll') === '1';
    this.T = addKitchen(this).tableY;
    this.bh = H * 0.9 - this.T;
    this.sc = Phaser.Math.Clamp(this.bh / 560, 1, 1.15);
    this.marks = { dough: 1, roll: 1, fill: 1, shape: 1, boil: 1, plate: 1 };
    this.dumplings = []; this.speedShapes = []; this.bestCombo = 0; this.th = []; this.family = {}; this.bubble = undefined;
    this.stepUpdate = undefined; this.busy = false; this.info = {}; this.filling = 'meat';
    paintPelmeniArt(this);
    const rec = store.chore('pelmeni');
    this.runNo = rec.timesDone;
    this.saved = rec.state && typeof rec.state === 'object' ? { ...(rec.state as PelmeniState) } : {};
    if (!Array.isArray(this.saved.learned)) this.saved.learned = [];
    const run = all ? 99 : this.runNo;
    this.shapes = SHAPES.filter((s) => UNLOCK_SHAPE[s] <= run);
    const fills = FILLINGS.filter((f) => UNLOCK_FILL[f] <= run);
    this.taps = tapRouter(this, this.rows);
    addLampGlow(this, W / 2, this.T - 40, 0xffa646, 700, { depth: 900, alpha: 0.2 });
    applyCinematicLook(this, { grain: 0.2 });
    (window as unknown as Record<string, unknown>).__pelmeni = () => ({
      step: this.step, sub: this.sub, busy: this.busy, filling: this.filling, runNo: this.runNo, shapes: this.shapes,
      marks: this.marks, bestCombo: this.bestCombo, ...this.info,
    });
    this.join('granny', 118);
    if (fills.length > 1) this.choose(fills);
    else this.startDough();
  }

  update(_t: number, dt: number): void { this.stepUpdate?.(Math.min(dt, this.fast ? 400 : 100) / 1000); }

  // ───────────────────────── helpers ─────────────────────────
  private setStep(n: number, sub = ''): void {
    this.step = n; this.sub = sub;
    (window as unknown as Record<string, unknown>).__pelmeniStep = n;
  }
  private say(key: string, vars?: Record<string, string | number>): void { this.hint = this.tt(key, vars); this.setHint(this.hint); }
  private cost(m: Mark, by: number): void { this.marks[m] = Math.max(0, this.marks[m] - by); }
  private nudge(target?: Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Transform): void {
    if (target) this.juice.wobble(target, 7);
    this.sfx('wrong', { volume: 0.4 });
  }
  private world(lx: number, ly: number): Pt { return { x: this.bc.x + lx * this.bc.scaleX, y: this.bc.y + ly * this.bc.scaleY }; }
  private local(x: number, y: number): Pt { return { x: (x - this.bc.x) / this.bc.scaleX, y: (y - this.bc.y) / this.bc.scaleY }; }
  private later(ms: number, fn: () => void): void { this.time.delayedCall(ms, fn); }

  /** A family member pops up behind the table. */
  private join(p: Person, x: number, delay = 300): void {
    const y = this.T - 4;
    const img = this.add.image(x, y + 30, KEY.face(p)).setOrigin(0.5, 1).setAlpha(0).setDepth(2);
    this.tweens.add({ targets: img, y, alpha: 1, duration: 480, delay, ease: 'Back.easeOut' });
    this.family[p] = img;
  }
  /** Speech bubble above a family member. */
  private speak(p: Person, key: string, vars?: Record<string, string | number>, hold = 2600): void {
    const who = this.family[p];
    if (!who) return;
    this.bubble?.destroy();
    const txt = this.add.text(0, 0, this.tt(key, vars), {
      fontFamily: FONT_UI, fontSize: '27px', fontStyle: 'bold', color: hex(FOCAL.woodDark), align: 'center', wordWrap: { width: 380 },
    }).setOrigin(0.5);
    const w = txt.width + 44, h = txt.height + 28;
    const y = this.T - 190 - h / 2 - 16;
    const x = Phaser.Math.Clamp(who.x, w / 2 + 16, W - w / 2 - 16);
    const tail = who.x - x, g = this.add.graphics();
    g.fillStyle(0x3a2030, 0.22).fillRoundedRect(-w / 2 + 3, -h / 2 + 6, w, h, 24);
    g.fillStyle(FOCAL.cream, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 24).fillTriangle(tail - 14, h / 2 - 2, tail + 14, h / 2 - 2, tail + 2, h / 2 + 18);
    const b = this.add.container(x, y, [g, txt]).setDepth(950).setScale(0.6);
    this.bubble = b;
    this.tweens.add({ targets: b, scale: 1, duration: 260, ease: 'Back.easeOut' });
    this.tweens.add({ targets: b, alpha: 0, delay: hold, duration: 300, onComplete: () => { b.destroy(); if (this.bubble === b) this.bubble = undefined; } });
    this.juice.squash(who, 0.05);
  }
  private slideOut(objs: Phaser.GameObjects.GameObject[], dy = 500): void {
    for (const o of objs) {
      this.tweens.killTweensOf(o);
      this.tweens.add({ targets: o, y: `+=${dy}`, alpha: 0, duration: 450, ease: 'Cubic.easeIn', onComplete: () => o.destroy() });
    }
  }
  private slideIn(objs: { y: number }[], dy = 500, delay = 0): void {
    for (const o of objs) { o.y += dy; this.tweens.add({ targets: o, y: o.y - dy, duration: 560, delay, ease: 'Back.easeOut' }); }
  }
  private bowl(x: number, y: number, s: number, depth: number): { back: Img; front: Img; shadow: Phaser.GameObjects.Ellipse } {
    return {
      shadow: this.add.ellipse(x, y + 128 * s, 270 * s, 40 * s, 0x5e3b27, 0.18).setDepth(depth - 1),
      back: this.add.image(x, y, 'pelmeni.bowlBack').setOrigin(0.5, BOWL.rimY / BOWL.h).setScale(s).setDepth(depth),
      front: this.add.image(x, y, 'pelmeni.bowlFront').setOrigin(0.5, BOWL.rimY / BOWL.h).setScale(s).setDepth(depth + 2),
    };
  }

  // ───────────────────────── 0. choose the filling (2nd run on) ─────────────────────────
  private choose(fills: Filling[]): void {
    this.setStep(0, 'choose');
    this.say('choose');
    const cy = this.T + this.bh * 0.45, gap = fills.length === 3 ? 230 : 290, cw = 214;
    let picked = false;
    const cards = fills.map((f, i) => {
      const x = W / 2 + (i - (fills.length - 1) / 2) * gap;
      const g = this.add.graphics();
      g.fillStyle(0x5e3b27, 0.25).fillRoundedRect(-cw / 2, -142, cw, 300, 34);
      g.fillStyle(FOCAL.cream, 1).fillRoundedRect(-cw / 2, -150, cw, 300, 34);
      g.lineStyle(4, [0x3f6fb0, 0xd9a441, FOCAL.ornamentRed][FILLINGS.indexOf(f)], 0.9).strokeRoundedRect(-cw / 2 + 10, -140, cw - 20, 280, 26);
      const img = this.add.image(0, -44, KEY.filled(f)).setScale(DT * 1.25);
      const txt = this.add.text(0, 86, this.tt(`card.${f}`), {
        fontFamily: FONT_UI, fontSize: '27px', fontStyle: 'bold', color: hex(FOCAL.woodDark), align: 'center', wordWrap: { width: cw - 34 },
      }).setOrigin(0.5);
      const c = this.add.container(x, cy + 500, [g, img, txt]).setDepth(50).setSize(cw, 300).setInteractive({ useHandCursor: true });
      if (UNLOCK_FILL[f] === this.runNo) c.add(newTag(this, 50, -142, this.tt('newTag')).setDepth(0));
      this.tweens.add({ targets: c, y: cy, duration: 520, delay: i * 110, ease: 'Back.easeOut' });
      c.on('pointerup', () => {
        if (picked) return;
        picked = true;
        this.filling = f;
        this.sfx('pop'); this.sfx('chime', { volume: 0.5 });
        this.juice.sparkle(x, cy, FOCAL.gold, 14);
        for (const o of cards) { o.c.disableInteractive(); this.tweens.add({ targets: o.c, y: cy + 900, delay: o.f === f ? 420 : 0, duration: 450, ease: 'Cubic.easeIn', onComplete: () => o.c.destroy() }); }
        this.later(900, () => this.startDough());
      });
      return { f, x, y: cy, c };
    });
    this.info = { cards: cards.map(({ f, x, y }) => ({ f, x, y })) };
  }

  // ───────────────────────── 1. dough: pour by eye, fix, knead ─────────────────────────
  private startDough(): void {
    this.setStep(1, 'pour');
    this.say('flour');
    this.later(900, () => this.speak('granny', 'g.eye'));
    const bs = 1.3 * this.sc, bx = W / 2, by = this.T + this.bh * 0.42, py = this.T + this.bh * 0.92;
    const B = this.bowl(bx, by, bs, 10);
    const dough = this.add.graphics({ x: bx, y: by - 4 * bs }).setScale(bs).setDepth(11);
    const props = {
      flour: this.add.image(140, py, 'pelmeni.flour').setDepth(20).setScale(1.1),
      water: this.add.image(W - 140, py, 'pelmeni.jug').setDepth(20).setScale(1.1),
    };
    this.slideIn([B.shadow, B.back, B.front, props.flour, props.water]);
    const stream = this.add.particles(bx, by - 120 * bs, 'dot', {
      x: { min: -10, max: 10 }, speedY: { min: 260, max: 380 }, speedX: { min: -14, max: 14 }, scale: { start: 0.65, end: 0.4 },
      alpha: { start: 0.95, end: 0.6 }, lifespan: 330, frequency: 14, emitting: false,
    }).setDepth(10.5);
    let F = 0, Wt = 0, p = 0, rot = 0, lastQ = 0, stalled = false, fixes = 0, toldWater = false, toldKnead = false, over = false;
    let pour: 'flour' | 'water' | null = null, pourT = 0, sndT = 0, puffT = 0;
    let gauge: Gauge | undefined;
    const moist = () => Wt / Math.max(0.05, F);
    const good = () => Math.abs(moist() - IDEAL) <= BAND;
    const redraw = () => {
      if (p === 0) { // dry flour hill and a puddle: judge it by eye
        dough.clear();
        if (F > 0) {
          const r = 40 + Math.sqrt(F) * 62, h = 14 + F * 26;
          dough.fillStyle(0xe2d2b4, 1).fillEllipse(0, 12, r * 2, h + 26);
          dough.fillStyle(0xfdf6e6, 1).fillEllipse(0, 12 - h * 0.35, r * 1.75, h + 18);
          dough.fillStyle(0xffffff, 0.8).fillEllipse(-r * 0.2, 6 - h * 0.6, r * 0.8, h * 0.6);
        }
        if (Wt > 0) {
          const r = 26 + Math.sqrt(Wt) * 78;
          dough.fillStyle(0x8fbfcf, 0.9).fillEllipse(0, 10, r * 2, r * 0.5);
          dough.fillStyle(0xd3edf2, 0.9).fillEllipse(-r * 0.15, 7, r * 1.4, r * 0.28);
        }
        return;
      }
      const m = moist() - IDEAL, wet = Phaser.Math.Clamp(m / 0.4, 0, 1), dry = Phaser.Math.Clamp(-m / 0.25, 0, 1);
      const col = lerpColor(lerpColor(lerpColor(0xeadcbc, DOUGH, p), 0xcdb58c, wet * 0.6), 0xfffaf0, dry * 0.5);
      drawBlob(dough, 74 + p * 12 + wet * 18, 40 + p * 9 - wet * 8, Math.min(1, 1 - p + dry * 0.5), rot, col, (1 - p) * 0.5 + dry * 0.5);
      if (wet > 0.2) for (let i = 0; i < 5; i++) dough.fillStyle(0xffffff, 0.35 * wet).fillEllipse(Math.cos(i * 2.4 + rot) * 50, Math.sin(i * 2.4 + rot) * 16 - 6, 18, 6);
    };
    const publish = () => { this.info = { bowlX: bx, bowlY: by, flour: { x: 140, y: py }, water: { x: W - 140, y: py }, F, Wt, moist: moist(), p, stalled, good: good() }; };
    publish();
    const down = (pt: Phaser.Input.Pointer) => {
      if (over) return;
      for (const k of ['flour', 'water'] as const) if (Math.hypot(pt.x - props[k].x, pt.y - props[k].y) < 100) {
        pour = k; pourT = 0;
        this.tweens.killTweensOf(props[k]);
        this.tweens.add({ targets: props[k], x: bx + (k === 'flour' ? -88 : 100), y: by - 150 * bs, angle: k === 'flour' ? 80 : -62, duration: 200, ease: 'Sine.easeOut' });
      }
    };
    const up = () => {
      if (!pour) return;
      const k = pour; pour = null; stream.emitting = false;
      this.tweens.killTweensOf(props[k]);
      this.tweens.add({ targets: props[k], x: k === 'flour' ? 140 : W - 140, y: py, angle: 0, duration: 300, ease: 'Sine.easeInOut' });
      if (over) return;
      if (!toldWater && F >= 0.5) { toldWater = true; this.say('water'); }
      if (!toldKnead && F >= 0.5 && Wt >= 0.12) { toldKnead = true; this.say('knead'); }
      if (stalled && good()) {
        stalled = false;
        this.sfx('chime', { volume: 0.5 }); this.juice.sparkle(bx, by, FOCAL.gold, 12);
        this.speak('granny', 'g.fixed'); this.say('kneadPress');
      } else if (stalled) this.say(moist() > IDEAL ? 'sticky' : 'dry');
    };
    this.input.on('pointerdown', down);
    this.input.on('pointerup', up);
    this.stepUpdate = (dt) => {
      if (!pour) return;
      pourT += dt; sndT -= dt; puffT -= dt;
      if (pourT < 0.16) return;
      stream.emitting = true;
      stream.setParticleTint(pour === 'flour' ? 0xfffaf0 : 0x9fd0e0);
      const slow = p > 0 ? 0.6 : 1; // careful little pours while fixing
      if (pour === 'flour') F = Math.min(1.75, F + dt * 0.5 * slow); else Wt = Math.min(0.77, Wt + dt * 0.24 * slow);
      if (sndT <= 0) { sndT = 0.35; this.sfx(pour === 'flour' ? 'sand' : 'pour', { volume: 0.4 }); }
      if (pour === 'flour' && puffT <= 0) { puffT = 0.3; this.juice.puff(bx, by - 20, 0xffffff, 4); }
      gauge?.set(0.5 + (moist() - IDEAL) * 1.6);
      redraw(); publish();
    };
    const advance = (d: number) => {
      if (over || pour) return;
      if (F < 0.5 || Wt < 0.12) { if (this.time.now > lastNudge + 900) { lastNudge = this.time.now; this.say(F < 0.5 ? 'flour' : 'water'); } return; }
      if (stalled) { // fingers get stuck / it crumbles
        redraw();
        if (this.time.now > lastNudge + 700) { lastNudge = this.time.now; this.sfx('squish', { volume: 0.35, pitch: 0.6 }); this.juice.squash(dough, 0.07); }
        return;
      }
      p = Math.min(1, Math.max(p, 0.02) + d);
      if (p >= 0.3 && !gauge) {
        gauge = new Gauge(this, this.T + 36, this.tt('gDry'), this.tt('gSticky'), 0.5 - BAND * 1.6, 0.5 + BAND * 1.6);
        gauge.set(0.5 + (moist() - IDEAL) * 1.6);
        if (good()) { this.speak('granny', 'g.master'); this.juice.sparkle(bx, by, FOCAL.gold, 16); this.sfx('chime', { volume: 0.5 }); this.say('kneadPress'); }
      }
      if (gauge && !good()) {
        stalled = true; fixes++;
        this.cost('dough', Math.min(0.35, 0.1 + Math.abs(moist() - IDEAL) * 0.4));
        const wet = moist() > IDEAL;
        this.say(wet ? 'sticky' : 'dry'); this.speak('granny', wet ? 'g.sticky' : 'g.dry');
        this.nudge();
        this.juice.pop(wet ? props.flour : props.water, 0.12);
      }
      redraw(); publish();
      const q = Math.floor(p * 14);
      if (q !== lastQ) {
        lastQ = q;
        this.sfx('squish', { volume: 0.45, pitch: 0.8 + Math.random() * 0.2 });
        this.juice.squash(dough, 0.07);
        if (p < 0.8) this.juice.puff(bx + (Math.random() - 0.5) * 120, by - 20, 0xffffff, 3);
      }
      if (p >= 1) {
        over = true;
        up(); offStir(); this.taps.set(undefined); this.stepUpdate = undefined;
        this.input.off('pointerdown', down); this.input.off('pointerup', up);
        this.busy = true;
        this.say('kneadDone');
        this.sfx('chime', { volume: 0.6 });
        this.juice.sparkle(bx, by - 20, 0xffffff, 14);
        this.info = { ...this.info, fixes };
        this.later(900, () => {
          stream.destroy(); gauge?.destroy();
          this.slideOut([B.shadow, B.back, B.front, props.flour, props.water]);
          this.startRoll(dough);
        });
      }
    };
    let lastNudge = 0;
    const offStir = stir(this, bx, by, 170 * bs, (_t, d) => { rot += d * Math.PI * 2; advance(d / 4); });
    this.taps.set((x, y) => {
      if (Math.hypot(x - bx, (y - by) * 1.6) < 120 * bs) { advance(0.035); this.juice.puff(x, y, 0xffffff, 3); }
    });
  }

  // ───────────────────────── 2. roll an even sheet ─────────────────────────
  private startRoll(ball: Gfx): void {
    this.setStep(2);
    const cy = this.T + this.bh * 0.5;
    this.bc = this.add.container(W / 2, cy + 800).setDepth(10).setScale(this.sc);
    const sheet = this.add.graphics(), cuts = this.add.graphics();
    this.bc.add([this.add.image(0, 0, 'pelmeni.board'), sheet]);
    // thickness patches: soft dots, only tint/alpha change
    const patches: Img[] = [];
    for (let i = 0; i < COLS * ROWS; i++) { const im = this.add.image(0, 0, 'dot').setAlpha(0); patches.push(im); this.bc.add(im); }
    this.bc.add(cuts);
    this.bc.setData({ sheet, cuts, patches });
    this.th = new Array(COLS * ROWS).fill(1);
    this.tweens.add({
      targets: this.bc, y: cy, duration: 600, ease: 'Cubic.easeOut', onComplete: () => {
        this.juice.arcTo(ball, W / 2, cy, 140, 520, () => {
          ball.destroy();
          this.sfx('thud', { volume: 0.6 });
          this.juice.puff(W / 2, cy + 40, 0xffffff, 10);
          go();
        });
      },
    });
    const go = () => {
      this.busy = false;
      this.say('roll');
      const gauge = new Gauge(this, this.T + 34, this.tt('gThin'), this.tt('gThick'), 0.22, 0.55);
      let last = 0, saidThin = false, saidMore = false, over = false;
      const avg = () => this.th.reduce((a, b) => a + b, 0) / this.th.length;
      const size = () => { const k = Phaser.Math.Clamp((1 - avg()) / 0.58, 0, 1); return { rx: 100 + (SHEET.rx - 100) * k, ry: 72 + (SHEET.ry - 72) * k }; };
      const redraw = () => { const s = size(); drawSheet(sheet, s.rx, s.ry, DOUGH, 2); this.showThickness(s.rx, s.ry); };
      redraw();
      gauge.set(1);
      const pin = this.add.image(0, -70, 'pelmeni.pin').setAngle(-3).setAlpha(0).setScale(0.85, 0.95);
      this.bc.add(pin);
      this.tweens.add({ targets: pin, alpha: 1, y: -10, duration: 380, ease: 'Back.easeOut' });
      const publish = () => { this.info = { boardX: W / 2, boardY: cy, rx: SHEET.rx * this.sc, ry: SHEET.ry * this.sc, th: [...this.th], cols: COLS, rows: ROWS }; };
      publish();
      const off = swipe(this, { x: 0, y: cy - 260 * this.sc, w: W, h: 520 * this.sc }, (seg) => {
        if (over) return;
        const l = this.local(seg.x1, seg.y1), s = size();
        pin.y = Phaser.Math.Clamp(l.y, -190, 190);
        pin.x = Phaser.Math.Clamp(l.x * 0.7, -190, 190);
        // a stroke past the edge still works the edge (the sheet starts small)
        const nx = Phaser.Math.Clamp(l.x / s.rx, -0.85, 0.85), ny = Phaser.Math.Clamp(l.y / s.ry, -0.75, 0.75), len = (Math.abs(seg.dy) + Math.abs(seg.dx) * 0.4) / this.sc;
        let under = 0, uw = 0;
        for (let i = 0; i < this.th.length; i++) {
          const [cx, cyy] = this.cell(i);
          const w = Math.exp(-(((nx - cx) / 0.42) ** 2) - ((ny - cyy) / 0.42) ** 2);
          this.th[i] *= Math.exp(-w * len * (this.fast ? 0.0011 : 0.0007));
          under += this.th[i] * w; uw += w;
        }
        redraw(); publish();
        if (uw > 0.05) gauge.set(under / uw);
        const now = this.time.now;
        if (now - last > 150) { last = now; this.sfx('roll', { volume: 0.5 }); if (Math.random() < 0.4) this.juice.puff(seg.x1, seg.y1 + 20, 0xffffff, 3); }
        if (!saidThin && this.th.some((v) => v < THIN_TH + 0.03)) { saidThin = true; this.say('rollThin'); this.speak('granny', 'g.thin'); }
        else if (!saidMore && avg() < 0.7) { saidMore = true; this.say('rollEven'); }
        if (Math.max(...this.th) <= DONE_TH) {
          over = true; off(); gauge.destroy();
          const thin = this.th.filter((v) => v < THIN_TH).length;
          this.cost('roll', thin * 0.08);
          this.sfx('chime', { volume: 0.6 });
          this.juice.sparkle(W / 2, cy, 0xffffff, 12);
          if (!thin) this.speak('granny', 'g.even');
          this.tweens.add({ targets: pin, x: 560, y: -300, angle: 30, alpha: 0, duration: 600, ease: 'Cubic.easeIn', onComplete: () => pin.destroy() });
          this.busy = true;
          this.later(600, () => this.startCut());
        }
      });
    };
  }
  /** Center of a thickness cell in sheet units (−1…1). */
  private cell(i: number): [number, number] { return [((i % COLS) / (COLS - 1) - 0.5) * 1.5, (Math.floor(i / COLS) / (ROWS - 1) - 0.5) * 1.3]; }
  private showThickness(rx: number, ry: number): void {
    (this.bc.getData('patches') as Img[]).forEach((im, i) => {
      const [cx, cy] = this.cell(i), v = this.th[i];
      const inside = cx * cx + cy * cy < 0.92 ? 1 : 0.45;
      im.setPosition(cx * rx, cy * ry).setScale((rx * 0.52) / 32, (ry * 0.62) / 32);
      if (v > DONE_TH) im.setTint(0xfffdf4).setAlpha(Math.min(0.75, (v - DONE_TH) * 1.7) * inside); // thick: a pale hump
      else im.setTint(0xb4763f).setAlpha(Math.min(0.6, Math.max(0, 0.3 - v) * 4) * inside); // thin: the board shows through
    });
  }
  private thicknessAt(lx: number, ly: number): number {
    let s = 0, n = 0;
    this.th.forEach((v, i) => { const [cx, cy] = this.cell(i); const w = Math.exp(-(((lx / SHEET.rx - cx) / 0.2) ** 2) - ((ly / SHEET.ry - cy) / 0.24) ** 2); s += v * w; n += w; });
    return n > 0 ? s / n : 1;
  }

  // ───────────────────────── 3. cut circles (thin spots tear) ─────────────────────────
  private startCut(): void {
    this.setStep(3);
    this.busy = false;
    this.say('cut');
    const cuts = this.bc.getData('cuts') as Gfx;
    drawSheet(this.bc.getData('sheet') as Gfx, SHEET.rx, SHEET.ry, DOUGH, 2);
    this.showThickness(SHEET.rx, SHEET.ry);
    const home = { x: W - 80, y: this.T + 40 };
    const glass = this.add.image(home.x, home.y - 20, 'pelmeni.glass').setDepth(60).setAlpha(0);
    this.tweens.add({ targets: glass, alpha: 1, y: home.y, duration: 400 });
    const publish = () => {
      const free = GRID.filter(([x, y]) => this.dumplings.every((d) => Math.hypot(d.lx - x, d.ly - y) >= DR * 2 - 6));
      this.info = { spots: free.map(([x, y]) => this.world(x, y)), cut: this.dumplings.length };
    };
    publish();
    let pressing = false, miss = 0;
    this.taps.set((x, y) => {
      if (pressing) return;
      let l = this.local(x, y);
      const taken = (q: Pt) => this.dumplings.some((d) => Math.hypot(d.lx - q.x, d.ly - q.y) < DR * 2 - 6);
      const inside = (l.x / (SHEET.rx - DR * 0.8)) ** 2 + (l.y / (SHEET.ry - DR * 0.8)) ** 2 <= 1;
      if (!inside) { if (Math.abs(l.x) < 320 && Math.abs(l.y) < 220) this.nudge(glass); return; }
      if (taken(l)) {
        this.say('cutOverlap'); this.nudge(glass); this.cost('roll', 0.04);
        // badly spaced cuts can use up the sheet: after two misses the glass finds the free place itself
        if (++miss < 2) return;
        const g = GRID.map(([gx, gy]) => ({ x: gx, y: gy })).filter((q) => !taken(q));
        l = g[0] ?? this.freeSpot(taken) ?? l;
        if (taken(l)) { this.squeeze(); publish(); return; }
      }
      miss = 0; pressing = true;
      const w = this.world(l.x, l.y);
      this.tweens.killTweensOf(glass);
      this.tweens.add({
        targets: glass, x: w.x, y: w.y - 62, duration: 180, ease: 'Cubic.easeOut', onComplete: () => this.tweens.add({
          targets: glass, scaleY: 0.9, y: w.y - 56, duration: 90, yoyo: true, onComplete: () => {
            pressing = false;
            if (this.thicknessAt(l.x, l.y) < THIN_TH) { // torn: patched with scraps, cut again
              this.sfx('peel', { volume: 0.6 }); this.nudge(glass); this.cost('roll', 0.06);
              this.say('torn'); this.juice.puff(w.x, w.y, 0xffffff, 10);
              const hole = this.add.ellipse(l.x, l.y, DR * 1.2, DR * 0.8, 0xa8693a, 0.9).setAngle(20);
              this.bc.add(hole);
              this.tweens.add({ targets: hole, scale: 0, delay: 500, duration: 350, onComplete: () => hole.destroy() });
              this.th.forEach((v, i) => { const [cx, cy] = this.cell(i); if (Math.hypot(cx * SHEET.rx - l.x, cy * SHEET.ry - l.y) < DR * 2) this.th[i] = Math.max(v, 0.38); });
              this.later(700, () => this.showThickness(SHEET.rx, SHEET.ry));
              return;
            }
            cuts.lineStyle(4, 0xd9c49c, 1).strokeCircle(l.x, l.y, DR + 1);
            const img = this.add.image(l.x, l.y, KEY.circle).setScale(DT);
            this.bc.add(img);
            this.dumplings.push({ img, lx: l.x, ly: l.y, state: 'circle', shape: 'ring' });
            this.sfx('thud', { volume: 0.5, pitch: 1.3 }); this.sfx('pop', { volume: 0.5, pitch: 1 + this.dumplings.length * 0.05 });
            this.juice.pop(img, 0.1);
            this.juice.puff(w.x, w.y + 30, 0xffffff, 5);
            publish();
            const left = COUNT - this.dumplings.length;
            if (left > 0) { this.say('cutLeft', { n: left }); return; }
            this.taps.set(undefined);
            this.busy = true;
            this.tweens.add({ targets: glass, x: W + 120, y: home.y - 80, duration: 500, ease: 'Cubic.easeIn', onComplete: () => glass.destroy() });
            this.later(400, () => this.liftScraps());
          },
        }),
      });
    });
  }
  private freeSpot(taken: (q: Pt) => boolean): Pt | undefined {
    for (let y = -110; y <= 110; y += 10) for (let x = -190; x <= 190; x += 10) {
      if ((x / (SHEET.rx - DR * 0.8)) ** 2 + (y / (SHEET.ry - DR * 0.8)) ** 2 <= 1 && !taken({ x, y })) return { x, y };
    }
    return undefined;
  }
  /** No room left: nudge the cut circles onto the neat grid so the rest fits. */
  private squeeze(): void {
    const cuts = this.bc.getData('cuts') as Gfx;
    cuts.clear();
    this.dumplings.forEach((d, i) => {
      [d.lx, d.ly] = GRID[i];
      cuts.lineStyle(4, 0xd9c49c, 1).strokeCircle(d.lx, d.ly, DR + 1);
      this.tweens.add({ targets: d.img, x: d.lx, y: d.ly, duration: 250 });
    });
  }
  private liftScraps(): void {
    const sheet = this.bc.getData('sheet') as Gfx, cuts = this.bc.getData('cuts') as Gfx, patches = this.bc.getData('patches') as Img[];
    this.tweens.add({ targets: [sheet, cuts, ...patches], alpha: 0, y: '-=40', duration: 500, onComplete: () => [sheet, cuts, ...patches].forEach((o) => o.destroy()) });
    this.sfx('peel', { volume: 0.5 });
    this.dumplings.sort((a, b) => a.ly - b.ly || a.lx - b.lx);
    this.dumplings.forEach((d, i) => {
      d.lx = (i % 3 - 1) * 170; d.ly = i < 3 ? -78 : 78;
      this.tweens.add({ targets: d.img, x: d.lx, y: d.ly, duration: 450, delay: 200 + i * 60, ease: 'Back.easeOut' });
    });
    this.later(1000, () => this.startSeason());
  }

  // ───────────────────────── 4a. season & taste ─────────────────────────
  private startSeason(): void {
    this.setStep(4, 'season');
    this.busy = true;
    // the board waits off to the side
    this.tweens.add({ targets: this.bc, x: -500, duration: 450, ease: 'Cubic.easeIn' });
    const bs = 1.15 * this.sc, bx = W / 2, by = this.T + this.bh * 0.5, sy = this.T + this.bh * 0.93;
    const B = this.bowl(bx, by, bs, 10);
    const heap = this.add.image(bx, by + 2, KEY.heap(this.filling)).setScale(bs * 1.12).setDepth(11);
    const keys = this.filling === 'cherry' ? ['sugar', 'starch', 'cinnamon'] : ['onion', 'salt', 'pepper'];
    const alt = this.runNo % 2;
    const need = this.filling === 'meat' ? [3, 2, 1 + alt] : this.filling === 'potato' ? [2 + alt, 2, 1] : [3, 1 + alt, 1];
    const have = [0, 0, 0];
    const tex = (k: string) => (k === 'sugar' ? 'pelmeni.sugar' : `pelmeni.s.${k}`);
    const xs = [112, 278, 444, 612];
    const pots = keys.map((k, i) => this.add.image(xs[i], sy, tex(k)).setDepth(20).setScale(1.3));
    const spoon = this.add.image(xs[3], sy, 'pelmeni.spoon').setDepth(20).setScale(1).setAngle(-35);
    const tag = this.add.text(xs[3], sy + 62, this.tt('taste'), { fontFamily: FONT_UI, fontSize: '25px', fontStyle: 'bold', color: hex(FOCAL.snow), backgroundColor: hex(FOCAL.pine), padding: { x: 14, y: 6 } }).setOrigin(0.5).setDepth(21);
    // recipe card
    const g = this.add.graphics();
    g.fillStyle(0x5e3b27, 0.25).fillRoundedRect(-152, -84, 310, 176, 16);
    g.fillStyle(0xfff6de, 1).fillRoundedRect(-155, -90, 310, 176, 16);
    g.lineStyle(3, FOCAL.ornamentRed, 0.5).lineBetween(-130, -44, 130, -44);
    const body = this.add.text(0, 18, keys.map((k, i) => `${this.tt(`s.${k}`)} × ${need[i]}`).join('\n'), { fontFamily: FONT_UI, fontSize: '28px', fontStyle: 'bold', color: hex(FOCAL.woodDark), align: 'left' }).setOrigin(0.5);
    const head = this.add.text(0, -66, this.tt('recipe'), { fontFamily: '"Marck Script", cursive', fontSize: '36px', color: hex(FOCAL.ornamentRed) }).setOrigin(0.5);
    const card = this.add.container(W / 2, this.T + 80, [g, head, body]).setDepth(30).setAngle(-2);
    this.slideIn([B.shadow, B.back, B.front, heap, ...pots, spoon, tag, card], 700);
    const all = [B.shadow, B.back, B.front, heap, ...pots, spoon, tag, card];
    const bits: Img[] = [];
    let tasted = false, over = false, flying = 0;
    const publish = () => { this.info = { bowlX: bx, bowlY: by, pots: xs.slice(0, 3).map((x) => ({ x, y: sy })), taste: { x: xs[3], y: sy }, need, have: [...have] }; };
    publish();
    this.later(700, () => { this.busy = false; this.say('season'); });
    const tint: Record<string, number> = { onion: 0xf4f0d4, salt: 0xffffff, pepper: 0x3a2a24, sugar: 0xffffff, starch: 0xf4ede0, cinnamon: 0x9a5a2c };
    const taste = () => {
      if (flying) return;
      this.sfx('gulp', { volume: 0.5 });
      const sp = this.add.image(bx, by - 10, 'pelmeni.spoon').setDepth(70);
      this.juice.arcTo(sp, 150, this.T - 60, 100, 480, () => {
        sp.destroy();
        const hi = have.findIndex((h, i) => h > need[i]), lo = have.findIndex((h, i) => h < need[i]);
        if (hi >= 0) {
          this.cost('fill', 0.12);
          this.family.granny?.setTexture(KEY.face('granny', true));
          this.later(1200, () => this.family.granny?.setTexture(KEY.face('granny')));
          this.speak('granny', `much.${keys[hi]}`); this.say(`dilute.${this.filling}`); this.nudge();
        } else if (lo >= 0) {
          if (tasted) this.cost('fill', 0.05);
          this.speak('granny', `little.${keys[lo]}`); this.say('season');
        } else mix();
        tasted = true;
      });
    };
    this.taps.set((x, y) => {
      if (this.busy || over) return;
      const i = xs.findIndex((px) => Math.abs(px - x) < 80 && Math.abs(sy - y) < 95);
      if (i === 3) { this.juice.pop(spoon, 0.12); taste(); return; }
      if (i >= 0) {
        if (have[i] > need[i] + 2) { this.nudge(pots[i]); return; }
        have[i]++; flying++;
        this.juice.pop(pots[i], 0.12);
        this.sfx(keys[i] === 'onion' ? 'chop' : keys[i] === 'pepper' ? 'grate' : 'sand', { volume: 0.4 });
        for (let k = 0; k < 7; k++) {
          const b = this.add.image(xs[i], sy - 40, 'dot').setTint(tint[keys[i]]).setScale(keys[i] === 'onion' ? 0.36 : 0.2).setDepth(11.5);
          bits.push(b);
          const a = Math.random() * 6.3, r = Math.sqrt(Math.random());
          this.juice.arcTo(b, bx + Math.cos(a) * r * 105 * bs, by - 4 + Math.sin(a) * r * 20 * bs, 170 + Math.random() * 50, 380 + k * 25, k === 6 ? () => { flying--; publish(); } : undefined);
        }
        publish();
        return;
      }
      if (Math.hypot(x - bx, (y - by) * 1.4) < 170 * bs) { // more base filling dilutes whatever is over
        if (!have.some((h, k) => h > need[k])) { this.nudge(heap); return; }
        have.forEach((h, k) => { if (h > need[k]) have[k]--; });
        this.sfx('splat', { volume: 0.5 }); this.juice.squash(heap, 0.08);
        const n = bits.splice(0, 7); this.tweens.add({ targets: n, alpha: 0, duration: 250, onComplete: () => n.forEach((b) => b.destroy()) });
        publish();
      }
    });
    const mix = () => {
      over = true;
      this.taps.set(undefined);
      this.speak('granny', 'g.tasty'); this.sfx('chime', { volume: 0.6 });
      this.juice.sparkle(bx, by, FOCAL.gold, 16);
      this.setStep(4, 'mix'); this.say('mix');
      const base = bits.map((b) => ({ b, r: Math.hypot(b.x - bx, (b.y - by) * 5), a: Math.atan2((b.y - by) * 5, b.x - bx) }));
      let rot = 0, done = false, snd = 0;
      const off = stir(this, bx, by, 175 * bs, (turns, d) => {
        if (done) return;
        rot += d * Math.PI * 2;
        for (const o of base) o.b.setPosition(bx + Math.cos(o.a + rot) * o.r, by + (Math.sin(o.a + rot) * o.r) / 5).setAlpha(Math.max(0.25, 1 - turns * 0.4));
        heap.setAngle(Math.sin(rot) * 3);
        if (turns > snd) { snd = turns + 0.3; this.sfx('squish', { volume: 0.4 }); }
        if (turns < 1.8) return;
        done = true; off();
        this.sfx('chime', { volume: 0.5 });
        this.busy = true;
        this.later(350, () => { this.slideOut([...all, ...bits]); this.startFill(); });
      });
    };
  }

  // ───────────────────────── 4b. filling + 4c. surprises ─────────────────────────
  private startFill(): void {
    this.setStep(4, 'fill');
    this.busy = true;
    const ts = 0.86 * this.sc, bx = W / 2 + 150, by = this.T + this.bh * 0.92, bs = 0.62 * this.sc;
    this.tweens.add({ targets: this.bc, x: W / 2, y: this.T + this.bh * 0.4, scale: ts, duration: 550, ease: 'Cubic.easeOut' });
    const B = this.bowl(bx, by, bs, 21);
    const parts = [B.shadow, B.back, B.front, this.add.image(bx, by + 4, KEY.heap(this.filling)).setScale(bs * 1.1).setDepth(22)];
    this.slideIn(parts, 400, 200);
    const publish = () => { this.info = { circles: this.dumplings.map((d) => ({ ...this.world(d.lx, d.ly), state: d.state })) }; };
    this.later(720, () => { this.busy = false; this.say(`fill.${this.filling}`); publish(); });
    let pending = 0;
    this.taps.set((x, y) => {
      if (this.busy) return;
      const d = this.nearest(x, y, DR * ts * 1.15, (q) => q.state === 'circle');
      if (!d) return;
      d.state = 'filled'; pending++;
      const p = this.world(d.lx, d.ly);
      const spoon = this.add.image(bx - 20, by - 10, 'pelmeni.spoon').setDepth(70).setAngle(-10);
      const blob = this.add.image(bx - 46, by - 12, KEY.heap(this.filling)).setScale(0.16).setDepth(71);
      this.sfx('scrape', { volume: 0.25, pitch: 1.4 });
      this.juice.arcTo(spoon, p.x + 30, p.y - 6, 120, 380);
      this.juice.arcTo(blob, p.x, p.y - 4, 120, 380, () => {
        blob.destroy();
        d.img.setTexture(KEY.filled(this.filling));
        this.juice.pop(d.img, 0.12);
        this.sfx('squish', { volume: 0.5, pitch: 1.2 });
        this.tweens.add({ targets: spoon, alpha: 0, duration: 200, onComplete: () => spoon.destroy() });
        pending--;
        publish();
        if (pending === 0 && this.dumplings.every((q) => q.state === 'filled')) {
          this.taps.set(undefined);
          this.sfx('chime', { volume: 0.5 });
          this.busy = true;
          this.later(400, () => { this.slideOut(parts, 400); this.hideSurprise(); });
        }
      });
    });
  }
  private nearest(x: number, y: number, r: number, ok: (d: Dumpling) => boolean): Dumpling | undefined {
    let best: Dumpling | undefined, bd = r;
    for (const d of this.dumplings) {
      if (!ok(d)) continue;
      const p = this.world(d.lx, d.ly), dist = Math.hypot(p.x - x, p.y - y);
      if (dist < bd) { bd = dist; best = d; }
    }
    return best;
  }

  private hideSurprise(): void {
    this.setStep(4, 'hide');
    this.busy = false;
    this.say('hide');
    this.speak('granny', 'g.secret', undefined, 3200);
    const y = this.T + this.bh * 0.92;
    const items = SURPRISES.map((k, i) => {
      const x = W / 2 + (i - 1) * 170;
      const glow = this.add.image(x, y, 'glow').setTint(FOCAL.gold).setBlendMode('ADD').setAlpha(0.45).setScale(1.3).setDepth(24);
      const img = this.add.image(x, y, KEY.item(k)).setScale(1.7).setDepth(25);
      this.slideIn([glow, img], 400, i * 90);
      return { k, x, img, glow, used: false };
    });
    this.info = { circles: this.dumplings.map((d) => this.world(d.lx, d.ly)), items: items.map(({ k, x }) => ({ k, x, y })), hidden: 0 };
    let hidden = 0, held: (typeof items)[number] | undefined, leaving = false;
    let doneBtn: Phaser.GameObjects.Container | undefined;
    const leave = () => {
      if (leaving) return;
      leaving = true;
      this.input.off('pointerdown', down); this.input.off('pointermove', move); this.input.off('pointerup', up);
      doneBtn?.destroy();
      this.slideOut(items.filter((i) => !i.used).flatMap((i) => [i.img, i.glow]), 400);
      this.startShape();
    };
    const down = (p: Phaser.Input.Pointer) => {
      held = items.find((i) => !i.used && Math.hypot(p.x - i.x, p.y - y) < 80);
      if (held) { this.tweens.killTweensOf(held.img); held.img.setDepth(80); this.sfx('clink', { volume: 0.5 }); }
    };
    const move = (p: Phaser.Input.Pointer) => { if (held && p.isDown) held.img.setPosition(p.x, p.y - 30); };
    const up = (p: Phaser.Input.Pointer) => {
      const it = held; held = undefined;
      if (!it) return;
      const d = this.nearest(p.x, p.y - 30, 95, (q) => !q.luck) ?? this.nearest(p.x, p.y, 70, (q) => !q.luck);
      if (!d) { this.tweens.add({ targets: it.img, x: it.x, y, duration: 320, ease: 'Back.easeOut' }); return; }
      it.used = true; it.glow.destroy();
      d.luck = it.k; hidden++;
      const w = this.world(d.lx, d.ly);
      this.tweens.add({ targets: it.img, x: w.x, y: w.y, scale: 0.2, alpha: 0, duration: 420, ease: 'Cubic.easeIn', onComplete: () => it.img.destroy() });
      this.juice.pop(d.img, 0.1); this.juice.sparkle(w.x, w.y, FOCAL.gold, 12); this.sfx('magic', { volume: 0.6 });
      this.info = { ...this.info, hidden };
      if (hidden === SURPRISES.length) { this.later(700, leave); return; }
      if (!doneBtn) {
        this.say('hideMore');
        const by = Math.min(this.rows.bottom + 10, y + 120);
        doneBtn = pill(this, W / 2, by, this.tt('enough'), leave, { fill: FOCAL.pine, alpha: 1, width: 260 });
        this.info = { ...this.info, done: { x: W / 2, y: by } };
      }
    };
    this.input.on('pointerdown', down); this.input.on('pointermove', move); this.input.on('pointerup', up);
  }

  // ───────────────────────── 5. shaping ─────────────────────────
  /**
   * Finger-tracing of a shape's gesture over a big dumpling: a dotted guide, a ghost finger in lessons.
   * `from` skips strokes (the speed round starts already folded). onDone gets the neatness 0…1.
   */
  private trace(cx: number, cy: number, r: number, shape: Shape, o: { from?: number; ghost?: boolean; tol?: number; onStroke?: (i: number) => void; onDone: (acc: number) => void }): () => void {
    const strokes = GESTURE[shape].slice(o.from ?? 0).map((s) => {
      const out: Pt[] = [];
      for (let i = 1; i < s.length; i++) {
        const [ax, ay] = s[i - 1], [bx, by] = s[i], n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / 0.2));
        for (let k = i === 1 ? 0 : 1; k <= n; k++) out.push({ x: cx + (ax + ((bx - ax) * k) / n) * r, y: cy + (ay + ((by - ay) * k) / n) * r });
      }
      return out;
    });
    const g = this.add.graphics().setDepth(64);
    const ghost = o.ghost ? this.add.image(0, 0, 'glow').setTint(FOCAL.gold).setBlendMode('ADD').setScale(0.9).setDepth(65) : undefined;
    let si = 0, wi = 0, err = 0, errN = 0, lx = 0, ly = 0, off = false, gt = 0;
    const tol = (o.tol ?? 0.36) * r;
    const draw = () => {
      g.clear();
      const s = strokes[si];
      s.forEach((p, i) => {
        if (i < wi) g.fillStyle(FOCAL.gold, 1).fillCircle(p.x, p.y, 7);
        else g.fillStyle(FOCAL.woodDark, 0.35).fillCircle(p.x, p.y + 1, 6).fillStyle(0xffffff, 0.95).fillCircle(p.x, p.y, 4.5);
      });
      if (wi === 0) g.lineStyle(5, FOCAL.ornamentRed, 0.95).strokeCircle(s[0].x, s[0].y, 15);
    };
    const start = () => { wi = 0; draw(); this.info = { ...this.info, path: strokes[si].map((p) => ({ x: p.x, y: p.y })), stroke: si, shape }; };
    const visit = (x: number, y: number) => {
      const s = strokes[si];
      if (wi === 0) {
        const a = Math.hypot(x - s[0].x, y - s[0].y), e = s[s.length - 1], b = Math.hypot(x - e.x, y - e.y);
        if (b < a && b < tol) s.reverse(); // the other direction is fine too
      }
      if (wi > 0) { let m = 1e9; for (const p of s) m = Math.min(m, Math.hypot(x - p.x, y - p.y)); err += m / r; errN++; }
      let hit = false;
      while (wi < s.length && Math.hypot(x - s[wi].x, y - s[wi].y) < tol) { wi++; hit = true; }
      return hit;
    };
    const feed = (p: Phaser.Input.Pointer) => {
      if (off || !p.isDown) return;
      const n = Math.max(1, Math.ceil(Math.hypot(p.x - lx, p.y - ly) / 12));
      const sx = lx, sy = ly;
      let hit = false;
      for (let i = 1; i <= n; i++) {
        if (visit(sx + ((p.x - sx) * i) / n, sy + ((p.y - sy) * i) / n)) hit = true;
        if (wi >= strokes[si].length) break;
      }
      lx = p.x; ly = p.y;
      if (hit) { draw(); if (wi % 3 === 0) this.sfx('tick', { volume: 0.25, pitch: 1 + wi * 0.03 }); }
      if (wi < strokes[si].length) return;
      o.onStroke?.(si + (o.from ?? 0));
      if (++si < strokes.length) { start(); return; }
      stop();
      o.onDone(Phaser.Math.Clamp(1.12 - (errN ? err / errN : 0) * 2.4, 0.3, 1));
    };
    const down = (p: Phaser.Input.Pointer) => { lx = p.x; ly = p.y; feed(p); };
    const tick = (_t: number, dt: number) => {
      if (!ghost) return;
      gt = (gt + dt / 1300) % 1.25;
      const s = strokes[Math.min(si, strokes.length - 1)], k = Math.min(1, gt) * (s.length - 1), i = Math.min(s.length - 2, Math.floor(k));
      ghost.setPosition(s[i].x + (s[i + 1].x - s[i].x) * (k - i), s[i].y + (s[i + 1].y - s[i].y) * (k - i)).setAlpha(gt > 1 ? 0 : 0.9);
    };
    const stop = () => {
      if (off) return;
      off = true;
      this.input.off('pointerdown', down); this.input.off('pointermove', feed); this.events.off('update', tick);
      g.destroy(); ghost?.destroy();
    };
    this.input.on('pointerdown', down); this.input.on('pointermove', feed); this.events.on('update', tick);
    start();
    return stop;
  }

  private startShape(): void {
    this.setStep(5, 'learn');
    this.busy = true;
    const bs = 0.62 * this.sc, wx = W / 2, wy = this.T + this.bh * 0.74, big = 1.75 * this.sc, chipY = Math.min(H - 74, this.T + this.bh * 1.06);
    this.tweens.add({ targets: this.bc, y: this.T + 24 + 205 * bs, scale: bs, duration: 500, ease: 'Cubic.easeInOut' });
    const lessons = this.shapes.filter((s) => !this.saved.learned!.includes(s)).slice(0, COUNT);
    let shape: Shape = this.shapes[0], stop: (() => void) | undefined, chips: { s: Shape; c: Phaser.GameObjects.Container; ring: Phaser.GameObjects.Ellipse }[] = [];
    let acc = 0, n = 0, wk: Img | undefined;
    const mat = this.add.ellipse(wx, wy + 8, DR * big * 2.6, DR * big * 2.4, 0xc98d58).setStrokeStyle(8, 0x9a6236).setDepth(39).setScale(0);
    this.tweens.add({ targets: mat, scale: 1, duration: 400, ease: 'Back.easeOut' });

    const begin = (d: Dumpling, lesson: boolean) => {
      stop?.();
      wk!.setTexture(KEY.filled(this.filling));
      this.info = { mode: lesson ? 'learn' : 'free', left: this.dumplings.filter((q) => q.state !== 'done').length, chips: chips.map(({ s, c }) => ({ s, x: c.x, y: c.y })) };
      this.busy = false;
      stop = this.trace(wx, wy, DR * big, shape, {
        ghost: lesson,
        onStroke: (i) => {
          if (GESTURE[shape].length > 1 && i === 0) {
            this.sfx('squish', { volume: 0.5, pitch: 1.3 });
            this.flip(wk!, KEY.folded, DT * big);
            if (lesson) this.say(`pinch.${shape}`);
          } else this.sfx('squish', { volume: 0.35, pitch: 1.5 });
        },
        onDone: (a) => {
          stop = undefined;
          this.busy = true;
          acc += a; n++;
          d.state = 'done'; d.shape = shape;
          const img = wk!;
          this.tweens.killTweensOf(img);
          img.setTexture(KEY.done(shape)).setScale(DT * big * 1.12);
          this.tweens.add({ targets: img, scale: DT * big, duration: 260, ease: 'Back.easeOut' });
          this.sfx('pop', { volume: 0.6, pitch: 1 + n * 0.05 });
          this.juice.puff(wx, wy + 30, 0xffffff, 8);
          this.juice.floatText(wx, wy - 120, this.tt(a > 0.85 ? 'neat3' : a > 0.65 ? 'neat2' : 'neat1'));
          if (a > 0.85) this.juice.sparkle(wx, wy, FOCAL.gold, 12);
          if (lesson) { this.saved.learned!.push(shape); this.speak('granny', `learned.${shape}`); }
          this.later(lesson ? 750 : 420, () => {
            const p = this.world(d.lx, d.ly);
            this.tweens.add({ targets: img, scale: DT * bs, duration: 380 });
            this.juice.arcTo(img, p.x, p.y, 60, 380, () => {
              img.destroy();
              d.img.setTexture(KEY.done(shape)).setAlpha(1);
              this.juice.pop(d.img, 0.12);
              next();
            });
          });
        },
      });
    };
    const makeChips = () => {
      this.setStep(5, 'free');
      this.speak('granny', 'g.free');
      chips = this.shapes.map((s, i) => {
        const x = W / 2 + (i - (this.shapes.length - 1) / 2) * 150;
        const ring = this.add.ellipse(0, 0, 124, 112, FOCAL.cream, 0.95).setStrokeStyle(6, FOCAL.pineLight, s === shape ? 1 : 0.15);
        const c = this.add.container(x, chipY, [ring, this.add.image(0, 0, KEY.done(s)).setScale(DT * 0.78)]).setDepth(60).setSize(130, 116).setInteractive({ useHandCursor: true });
        c.on('pointerup', () => {
          const d = this.dumplings.find((q) => q.state !== 'done');
          if (this.busy || s === shape || !d) return;
          shape = s;
          this.sfx('tap'); this.juice.pop(c, 0.1);
          for (const o of chips) o.ring.setStrokeStyle(6, FOCAL.pineLight, o.s === s ? 1 : 0.15);
          this.tweens.killTweensOf(wk!); wk!.setScale(DT * big);
          begin(d, false);
        });
        this.slideIn([c], 300, i * 60);
        return { s, c, ring };
      });
    };
    const next = () => {
      const d = this.dumplings.find((q) => q.state !== 'done');
      if (!d) {
        this.marks.shape = acc / Math.max(1, n);
        this.slideOut([mat, ...chips.map((c) => c.c)], 300);
        this.sfx('chime', { volume: 0.6 });
        this.later(500, () => this.startSpeed(wx, wy, big));
        return;
      }
      const lesson = lessons.shift();
      if (lesson) {
        shape = lesson;
        this.say(lesson === 'pouch' ? 'pinch.pouch' : 'learn', { name: this.tt(`shape.${lesson}`) });
        if (UNLOCK_SHAPE[lesson] > 0) newBadge(this, W / 2, this.T - 20, `${this.tt('newTag')} ${this.tt(`shape.${lesson}`)}`, 1800);
      } else { if (!chips.length) makeChips(); this.say('free'); }
      const p = this.world(d.lx, d.ly);
      d.img.setAlpha(0.15);
      wk = this.add.image(p.x, p.y, KEY.filled(this.filling)).setScale(DT * bs).setDepth(41);
      this.tweens.add({ targets: wk, scale: DT * big, duration: 380 });
      this.juice.arcTo(wk, wx, wy, 40, 380, () => begin(d, !!lesson));
    };
    this.later(560, next);
  }
  private flip(img: Img, key: string, s: number): void {
    this.tweens.killTweensOf(img);
    this.tweens.add({ targets: img, scaleY: s * 0.1, duration: 100, ease: 'Sine.easeIn', onComplete: () => { if (!img.active) return; img.setTexture(key); this.tweens.add({ targets: img, scaleY: s, duration: 200, ease: 'Back.easeOut' }); } });
  }

  // ───────────────────────── 5b. speed round «На доску!» ─────────────────────────
  private startSpeed(wx: number, wy: number, big: number): void {
    this.setStep(5, 'speed');
    this.busy = true;
    this.info = {};
    const total = this.fast ? 7 : 24, ts = 0.62 * this.sc;
    this.tweens.add({ targets: this.bc, x: -420, duration: 450, ease: 'Cubic.easeIn' });
    const tray = this.add.container(W + 420, this.bc.y, [this.add.image(0, 0, 'pelmeni.board')]).setScale(ts).setDepth(12);
    this.tweens.add({ targets: tray, x: W / 2, delay: 250, duration: 500, ease: 'Cubic.easeOut' });
    const mat = this.add.ellipse(wx, wy + 8, DR * big * 2.6, DR * big * 2.4, 0xc98d58).setStrokeStyle(8, 0x9a6236).setDepth(39);
    const barY = Math.min(H - 60, this.T + this.bh * 1.08);
    const barBg = this.add.rectangle(W / 2, barY, 520, 26, FOCAL.ink, 0.5).setDepth(60);
    const bar = this.add.rectangle(W / 2 - 254, barY, 508, 16, FOCAL.gold).setOrigin(0, 0.5).setDepth(61);
    const comboT = this.add.text(W - 110, wy - 70, '', { fontFamily: FONT_UI, fontSize: '58px', fontStyle: 'bold', color: hex(FOCAL.gold), stroke: hex(FOCAL.ink), strokeThickness: 8 }).setOrigin(0.5).setDepth(62);
    const countT = this.add.text(110, wy - 70, '0', { fontFamily: FONT_UI, fontSize: '58px', fontStyle: 'bold', color: hex(FOCAL.snow), stroke: hex(FOCAL.ink), strokeThickness: 8 }).setOrigin(0.5).setDepth(62);
    let left = total, running = false, made = 0, combo = 0, lastDone = 0, stop: (() => void) | undefined, wk: Img | undefined;
    this.say('speed');
    this.speak('granny', 'g.speed');
    const spawn = () => {
      if (!running) return;
      // two of a kind, then the next one: rhythm first, variety second
      const shape = this.shapes[Math.floor(made / 2) % this.shapes.length];
      const from = GESTURE[shape].length > 1 ? 1 : 0;
      const img = wk = this.add.image(wx, wy, from ? KEY.folded : KEY.filled(this.filling)).setScale(DT * big * 0.7).setDepth(41);
      this.tweens.add({ targets: img, scale: DT * big, duration: 130, ease: 'Back.easeOut' });
      stop = this.trace(wx, wy, DR * big, shape, {
        from, tol: 0.5, onDone: () => {
          const now = this.time.now;
          combo = now - lastDone < 2600 && made > 0 ? combo + 1 : 1;
          lastDone = now; made++;
          this.bestCombo = Math.max(this.bestCombo, combo);
          this.speedShapes.push(shape);
          countT.setText(String(made)); this.juice.pop(countT, 0.2);
          comboT.setText(combo > 1 ? `×${combo}` : '');
          if (combo > 1) { this.juice.pop(comboT, 0.3); this.juice.sparkle(wx, wy, FOCAL.gold, Math.min(20, 5 + combo * 2)); }
          this.sfx('pop', { volume: 0.6, pitch: Math.min(2, 0.95 + combo * 0.08) });
          if (combo > 0 && combo % 5 === 0) { this.sfx('chime', { volume: 0.6 }); this.juice.floatText(wx, wy - 130, this.tt('combo')); }
          this.tweens.killTweensOf(img);
          img.setTexture(KEY.done(shape)).setScale(DT * big);
          const i = (made - 1) % 24, sx = (i % 6 - 2.5) * 88, sy = (Math.floor(i / 6) - 1.5) * 80;
          this.tweens.add({ targets: img, scale: DT * 0.6 * ts, duration: 280 });
          this.juice.arcTo(img, tray.x + sx * ts, tray.y + sy * ts, 80, 280, () => { if (!tray.active) { img.destroy(); return; } tray.add(img); img.setPosition(sx, sy).setScale(DT * 0.6); this.sfx('thud', { volume: 0.25, pitch: 1.6 }); });
          this.info = { ...this.info, made, combo };
          spawn();
        },
      });
    };
    const end = () => {
      running = false; this.stepUpdate = undefined; this.busy = true;
      stop?.(); wk?.destroy();
      this.sfx('bell', { volume: 0.5 });
      this.info = { made, combo: this.bestCombo };
      // two always reach the pot, even for the most relaxed cook: the family helps
      while (this.speedShapes.length < POT_N - COUNT) this.speedShapes.push(this.shapes[this.speedShapes.length % this.shapes.length]);
      if (made < 2) this.cost('shape', 0.1); else if (made >= 6) this.marks.shape = Math.min(1, this.marks.shape + 0.08);
      this.say('speedDone', { n: made, c: Math.max(1, this.bestCombo) });
      this.speak('granny', 'g.balcony', undefined, 2400);
      this.later(1700, () => {
        this.sfx('whoosh', { volume: 0.5 });
        this.juice.puff(tray.x, tray.y, FOCAL.snow, 16);
        this.tweens.add({ targets: tray, x: W + 480, duration: 600, ease: 'Cubic.easeIn', onComplete: () => tray.destroy() });
        this.slideOut([mat, barBg, bar, comboT, countT], 200);
        this.startBoil();
      });
    };
    this.later(this.fast ? 900 : 1900, () => {
      running = true; this.busy = false;
      this.sfx('bell', { volume: 0.4, pitch: 1.3 });
      this.stepUpdate = (dt) => { left -= dt; bar.scaleX = Math.max(0, left / total); if (left <= 0) end(); };
      spawn();
    });
  }

  // ───────────────────────── 6. salt, boil, stir, scoop ─────────────────────────
  private startBoil(): void {
    this.setStep(6, 'salt');
    this.busy = true;
    const ps = 0.95 * this.sc, wx = W / 2, py = this.T + this.bh * 0.3;
    const wy = py + (POT.waterY - POT.rimY) * ps, wrx = POT.wrx * ps, wry = POT.wry * ps;
    const bottomY = py + (POT.h - POT.rimY - 12) * ps;
    const hob = this.add.image(wx, bottomY + 22, 'pelmeni.hob').setDepth(28);
    const hobGlow = this.add.image(wx, bottomY + 4, 'glow').setTint(FOCAL.tangerine).setBlendMode('ADD').setScale(3.2, 0.7).setAlpha(0.1).setDepth(29);
    const back = this.add.image(wx, py, 'pelmeni.potBack').setOrigin(0.5, POT.rimY / POT.h).setScale(ps).setDepth(30);
    const water = this.add.graphics({ x: wx, y: wy }).setDepth(30.5);
    const over = this.add.graphics({ x: wx, y: wy }).setDepth(32);
    const front = this.add.image(wx, py, 'pelmeni.potFront').setOrigin(0.5, POT.rimY / POT.h).setScale(ps).setDepth(34);
    const potParts = [hob, hobGlow, back, water, over, front];
    for (const o of potParts) { o.x += 700; this.tweens.add({ targets: o, x: wx, duration: 650, ease: 'Cubic.easeOut' }); }
    const st = steam(this, wx, wy - 10, wrx * 1.6, 36, 200);
    st.emitting = false;
    water.fillStyle(0xa9d3dc, 1).fillEllipse(0, 0, wrx * 2, wry * 2).fillStyle(0xd3edf2, 1).fillEllipse(-wrx * 0.1, -wry * 0.15, wrx * 1.5, wry * 1.2);

    const items: PotItem[] = [];
    const bubbles: { u: number; v: number; r: number; t: number; life: number }[] = [];
    let heat = 0, boiled = false, chill = 0, swirl = 0, stick = 0, cooking = true, warned = false, unclump = 0, salted = 0;
    let gauge: Gauge | undefined;
    const overT = this.fast ? 60 : 12;
    const publish = () => {
      this.info = {
        potX: wx, potY: wy, potR: wrx, heat, boiled, salted, stick, salt: { x: 110, y: rowY },
        row: row.filter((r) => !r.gone).map((r) => ({ x: r.img.x, y: r.img.y })),
        pot: items.map((it) => ({ x: it.img.x, y: it.img.y, st: it.st, clump: it.clump, burst: it.burst })), out: plated.length,
      };
    };

    // ── the row waiting on a strip of board
    const rowY = this.T + this.bh * 0.96;
    const strip = this.add.image(W / 2, rowY + 8, 'pelmeni.board').setDisplaySize(690, 150).setDepth(18).setAlpha(0);
    const list: { shape: Shape; luck?: Surprise }[] = [...this.dumplings.map((d) => ({ shape: d.shape, luck: d.luck })), ...this.speedShapes.slice(0, POT_N - COUNT).map((shape) => ({ shape }))];
    // the speed-round pair is slipped in between, so the lucky one is not just "one of the first six"
    const mixed = list.map((o, i) => ({ o, k: (i * 5 + 2) % list.length })).sort((a, b) => a.k - b.k).map((e) => e.o);
    const row = mixed.map((o, i) => ({ ...o, img: this.add.image(76 + i * 81, rowY + 300, KEY.done(o.shape)).setScale(DT * 0.62).setDepth(40), x: 76 + i * 81, gone: false }));
    this.later(500, () => this.bc.destroy());

    // ── salt first
    const salt = this.add.image(110, rowY, 'pelmeni.s.salt').setScale(1.2).setDepth(45);
    this.slideIn([salt], 400, 300);
    this.later(900, () => { this.busy = false; this.say('salt'); publish(); });
    const plated: { img: Img; luck?: Surprise; x: number; y: number }[] = [];
    const showRow = () => {
      this.slideOut([salt], 300);
      this.tweens.add({ targets: strip, alpha: 1, duration: 400 });
      row.forEach((r, i) => this.tweens.add({ targets: r.img, y: rowY, duration: 450, delay: 100 + i * 45, ease: 'Back.easeOut' }));
    };

    // ── simulation
    const plateY = this.T + this.bh * 0.93;
    const plate = this.add.image(W / 2, plateY + 600, 'pelmeni.plate').setScale(1.2 * this.sc).setDepth(45);
    let plateIn = false;
    this.stepUpdate = (dt) => {
      if (salted >= 3) heat = Math.min(1, heat + dt / (this.fast ? 1.2 : 6));
      chill = Math.max(0, chill - dt);
      hobGlow.alpha = 0.1 + heat * 0.55 + Math.sin(this.time.now / 500) * 0.08 * heat;
      if (heat >= 1 && !boiled) {
        boiled = true; st.emitting = true;
        this.sfx('fizz', { volume: 0.4 }); this.say('drop'); this.setStep(6, 'drop'); this.speak('granny', 'g.boil');
        publish();
      }
      const boil = heat * (chill > 0 ? 0.35 : 1);
      if (Math.random() < dt * 24 * boil * boil) {
        const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * 0.85;
        bubbles.push({ u: Math.cos(a) * d, v: Math.sin(a) * d, r: 2 + (3 + Math.random() * 6) * boil, t: 0, life: 0.5 + Math.random() * 0.6 });
      }
      over.clear();
      over.fillStyle(0xb9e0e8, 0.45).fillEllipse(0, 0, wrx * 2, wry * 2);
      over.lineStyle(2, 0xffffff, 0.45);
      for (let i = 0; i < 3; i++) for (let k = 0; k < 6; k++) { // foam streaks follow the stirring (flattened arcs)
        const a = swirl + i * 2.1 + k * 0.2, q = 0.3 + i * 0.22;
        over.lineBetween(Math.cos(a) * wrx * q, Math.sin(a) * wry * q, Math.cos(a + 0.2) * wrx * q, Math.sin(a + 0.2) * wry * q);
      }
      for (let i = bubbles.length - 1; i >= 0; i--) {
        const b = bubbles[i];
        b.t += dt;
        if (b.t > b.life) { bubbles.splice(i, 1); continue; }
        const k = b.t / b.life;
        over.lineStyle(2, 0xffffff, 0.8 * (1 - k)).strokeCircle(b.u * wrx, b.v * wry, b.r * (0.6 + k));
        over.fillStyle(0xffffff, 0.35 * (1 - k)).fillCircle(b.u * wrx - b.r * 0.3, b.v * wry - b.r * 0.3, b.r * 0.35);
      }
      const sunk = items.filter((it) => it.st === 'sunk');
      for (const it of items) {
        if (it.st === 'out' || it.st === 'in') continue;
        // nothing overcooks while the rest is still waiting on the board
        if (it.st === 'sunk' || row.every((r) => r.gone)) it.t += dt;
        it.img.setPosition(wx + it.u * wrx, wy + it.v * wry + (it.st === 'float' ? Math.sin(this.time.now / 300 + it.u * 5) * 2.5 - 8 : 8));
        if (it.st === 'sunk' && it.t > it.cook) {
          it.st = 'float'; it.t = 0;
          it.img.setDepth(33 + it.v * 0.1).clearTint().setAlpha(1);
          this.tweens.add({ targets: it.img, scale: DT * 0.6, duration: 300, ease: 'Back.easeOut' });
          this.sfx('gulp', { volume: 0.35, pitch: 1.5 });
          if (!plateIn && row.every((r) => r.gone)) { plateIn = true; this.setStep(6, 'scoop'); this.say('scoop'); }
          publish();
        } else if (it.st === 'float' && !it.burst && it.t > overT) {
          it.burst = true;
          it.img.setTexture(KEY.burst(this.filling));
          this.sfx('splat', { volume: 0.5 }); this.juice.puff(it.img.x, it.img.y, 0xffffff, 8);
          this.cost('boil', 0.12); this.say('burst');
          publish();
        }
      }
      if (cooking && sunk.length > 1) {
        stick = Math.min(1, stick + dt / (this.fast ? 14 : 7));
        if (!gauge) { gauge = new Gauge(this, this.T + 30, this.tt('gFree'), this.tt('gStick'), 0, 0.6, 260); this.say('stir'); }
        gauge.set(stick);
        if (stick > 0.6 && !warned) { warned = true; this.say('stir'); this.sfx('wrong', { volume: 0.3 }); }
        const free = sunk.filter((s) => !s.clump);
        if (stick >= 1 && free.length > 1) {
          const [a, b] = free;
          a.clump = b.clump = true;
          b.u = Phaser.Math.Clamp(a.u + 0.16, -0.7, 0.7); b.v = a.v + 0.1;
          stick = 0.35; warned = false; unclump = 0;
          this.cost('boil', 0.12); this.sfx('squish', { volume: 0.5, pitch: 0.7 });
          this.say('clump'); this.speak('granny', 'g.clump');
          publish();
        }
      } else if (gauge && !sunk.length && row.every((r) => r.gone)) { gauge.destroy(); gauge = undefined; }
    };
    const offStir = stir(this, wx, wy, wrx * 1.3, (_t, d) => {
      if (!items.length || !cooking) return;
      const a = d * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      swirl += a;
      for (const it of items) { const u = it.u * c - it.v * s; it.v = it.u * s + it.v * c; it.u = u; }
      stick = Math.max(0, stick - d * 0.9);
      if (stick < 0.3) warned = false;
      if (Math.random() < 0.12) this.sfx('stir', { volume: 0.4 });
      if (items.some((it) => it.clump)) {
        unclump += d;
        if (unclump > 1) {
          unclump = 0;
          for (const it of items) if (it.clump) { it.clump = false; const k = Math.random() * 6.3; it.u = Math.cos(k) * 0.55; it.v = Math.sin(k) * 0.45; }
          this.sfx('chime', { volume: 0.4 }); this.say(plateIn ? 'scoop' : 'wait'); publish();
        }
      }
    });

    // ── dropping: tap or drag
    const drop = (r: (typeof row)[number], i: number) => {
      r.gone = true;
      const a = i * 2.4, d = 0.3 + (i % 3) * 0.16;
      const it: PotItem = { img: r.img, u: Math.cos(a) * d, v: Math.sin(a) * d * 0.8, shape: r.shape, luck: r.luck, st: 'in', t: 0, cook: this.fast ? 2.5 : 8 + (i * 7 % 5) * 0.8, clump: false, burst: false };
      items.push(it);
      this.tweens.killTweensOf(r.img);
      this.tweens.add({ targets: r.img, scale: DT * 0.5, duration: 320 });
      this.juice.arcTo(r.img, wx + it.u * wrx, wy + it.v * wry, 90, 320, () => {
        r.img.setDepth(31).setTint(0xcfe4ea).setAlpha(0.85);
        it.st = 'sunk';
        this.sfx('drop', { volume: 0.55 }); this.sfx('gulp', { volume: 0.3, pitch: 1.3 });
        this.juice.puff(r.img.x, wy - 6, 0xffffff, 8);
        chill = 0.9;
        publish();
        if (row.every((q) => q.gone)) {
          this.tweens.add({ targets: strip, alpha: 0, duration: 400, onComplete: () => strip.destroy() });
          this.tweens.add({ targets: plate, y: plateY, delay: 200, duration: 600, ease: 'Back.easeOut' });
          if (this.sub === 'drop') { plateIn = items.some((q) => q.st === 'float'); this.setStep(6, plateIn ? 'scoop' : 'cook'); this.say(plateIn ? 'scoop' : 'wait'); }
        }
      });
    };
    let early = false, held = -1, hx = 0, hy = 0;
    const tooEarly = () => {
      this.say('early'); this.nudge(front);
      if (!early) { early = true; this.cost('boil', 0.06); }
    };
    const down = (p: Phaser.Input.Pointer) => {
      hx = p.x; hy = p.y;
      held = salted < 3 ? -1 : row.findIndex((r) => !r.gone && Math.abs(p.x - r.x) < 41 && Math.abs(p.y - rowY) < 70);
      if (held >= 0) { row[held].img.setDepth(80); this.sfx('tap', { volume: 0.5 }); }
    };
    const move = (p: Phaser.Input.Pointer) => { if (held >= 0 && p.isDown && Math.hypot(p.x - hx, p.y - hy) > 14) row[held].img.setPosition(p.x, p.y - 30); };
    const up = (p: Phaser.Input.Pointer) => {
      if (held < 0) return;
      const r = row[held], i = held; held = -1;
      const tap = Math.hypot(p.x - hx, p.y - hy) < 18, at = Math.abs(p.x - wx) < wrx * 1.35 && p.y < bottomY;
      if ((tap || at) && boiled) { drop(r, i); return; }
      if (tap || at) tooEarly();
      this.tweens.add({ targets: r.img, x: r.x, y: rowY, duration: 300, ease: 'Back.easeOut', onComplete: () => { if (!r.gone) r.img.setDepth(40); } });
    };
    this.input.on('pointerdown', down); this.input.on('pointermove', move); this.input.on('pointerup', up);

    // ── scooping
    const spots: [number, number][] = [[-122, -6], [-44, -26], [44, -26], [122, -6], [-88, 26], [0, 30], [88, 26], [0, 0]];
    let landed = 0;
    this.taps.set((x, y) => {
      if (this.busy) return;
      if (salted < 3) {
        if (Math.hypot(x - 110, y - rowY) > 100) return;
        salted++;
        this.juice.pop(salt, 0.12); this.sfx('sand', { volume: 0.5 });
        for (let k = 0; k < 8; k++) {
          const b = this.add.image(110, rowY - 40, 'dot').setScale(0.2).setDepth(33);
          this.juice.arcTo(b, wx + (Math.random() - 0.5) * wrx, wy + (Math.random() - 0.5) * wry, 160, 420 + k * 20, () => b.destroy());
        }
        publish();
        if (salted >= 3) { this.setStep(6, 'heat'); this.say('heat'); showRow(); }
        return;
      }
      const cand = items.filter((it) => it.st === 'sunk' || it.st === 'float').map((it) => ({ it, d: Math.hypot(it.img.x - x, it.img.y - y) + (it.st === 'float' ? 0 : 40) })).filter((c) => c.d < 85).sort((a, b) => a.d - b.d)[0];
      if (!cand) return;
      const it = cand.it;
      if (it.clump) { this.say('clump'); this.nudge(it.img); return; }
      if (it.st === 'sunk') { this.say('notYet'); this.nudge(it.img); return; }
      if (!row.every((r) => r.gone)) { this.say('dropFirst'); this.nudge(it.img); return; }
      it.st = 'out';
      const good = !it.burst, n = plated.length, [ox, oy] = spots[n], tx = W / 2 + ox * this.sc, ty = plateY + oy * this.sc - 8;
      const rec = { img: it.img, luck: it.luck, x: tx, y: ty };
      plated.push(rec);
      const sk = this.add.image(it.img.x + 90, it.img.y + 6, 'pelmeni.skimmer').setDepth(37).setScale(0.8).setAngle(-8);
      this.sfx('scrape', { volume: 0.3, pitch: 1.6 });
      this.tweens.killTweensOf(it.img);
      it.img.setDepth(38);
      if (good) this.juice.sparkle(it.img.x, it.img.y, FOCAL.gold, 6);
      this.tweens.add({ targets: it.img, scale: DT * 0.8 * this.sc, duration: 480 });
      this.juice.arcTo(it.img, tx, ty, 150, 480, () => {
        it.img.setDepth(46 + (oy + 40) / 100);
        this.sfx('thud', { volume: 0.35, pitch: 1.2 + n * 0.06 });
        this.juice.squash(it.img, 0.06);
        landed++;
        publish();
        if (landed === POT_N) finish();
      });
      this.juice.arcTo(sk, tx + 70, ty + 6, 150, 480, () => this.tweens.add({ targets: sk, alpha: 0, x: '+=60', duration: 220, onComplete: () => sk.destroy() }));
    });
    const finish = () => {
      cooking = false; offStir(); this.taps.set(undefined);
      this.input.off('pointerdown', down); this.input.off('pointermove', move); this.input.off('pointerup', up);
      gauge?.destroy();
      if (!items.some((i) => i.burst)) this.speak('granny', 'g.cooked');
      this.busy = true;
      this.later(800, () => {
        this.stepUpdate = undefined; st.stop();
        potParts.forEach((o) => this.tweens.killTweensOf(o));
        this.tweens.add({ targets: potParts, x: W + 460, duration: 600, ease: 'Cubic.easeIn', onComplete: () => potParts.forEach((o) => o.destroy()) });
        this.startServe(plate, plated);
      });
    };
  }

  // ───────────────────────── 7. topping, sprinkle, family dinner ─────────────────────────
  private startServe(plate: Img, plated: { img: Img; luck?: Surprise; x: number; y: number }[]): void {
    this.setStep(7, 'top');
    const px = W / 2, y0 = plate.y, py = this.T + this.bh * 0.44, dy = py - y0;
    this.tweens.add({ targets: [plate, ...plated.map((p) => p.img)], y: `+=${dy}`, duration: 550, ease: 'Cubic.easeInOut' });
    plated.forEach((p) => { p.y += dy; });
    const rx = 190 * this.sc, ry = 78 * this.sc, by = this.T + this.bh * 0.93;
    const plateSteam = steam(this, px, py - 20, 200, 95, 260);
    const jars = [{ k: 'cream', x: W / 2 - 130, tex: 'pelmeni.cream', bit: 'pelmeni.dollop' }, { k: 'butter', x: W / 2 + 130, tex: 'pelmeni.butter', bit: 'pelmeni.pat' }]
      .map((j) => ({ ...j, img: this.add.image(j.x, by, j.tex).setDepth(60).setScale(1.15) }));
    this.slideIn(jars.map((j) => j.img), 400, 300);
    this.busy = true;
    this.later(900, () => { this.busy = false; this.say('top'); });
    this.info = { plate: { x: px, y: py, rx, ry }, tops: jars.map(({ k, x }) => ({ k, x, y: by })) };

    // 1) drag (or tap) a topping onto the plate: the closer to the middle, the prettier
    let held: (typeof jars)[number] | undefined, blob: Img | undefined, moved = false;
    const down = (p: Phaser.Input.Pointer) => {
      if (this.busy) return;
      held = jars.find((j) => Math.hypot(p.x - j.x, p.y - by) < 100);
      moved = false;
      if (!held) return;
      this.juice.pop(held.img, 0.08); this.sfx('squish', { volume: 0.4 });
      blob = this.add.image(p.x, p.y - 50, held.bit).setDepth(80).setScale(1.2 * this.sc);
    };
    const move = (p: Phaser.Input.Pointer) => { if (blob && p.isDown) { moved ||= Math.hypot(p.x - held!.x, p.y - by) > 60; blob.setPosition(p.x, p.y - 50); } };
    const up = () => {
      const b = blob; blob = undefined;
      if (!b) return;
      const off = Math.hypot((b.x - px) / rx, (b.y - py) / ry);
      if (moved && off > 1.1) { this.nudge(); this.tweens.add({ targets: b, alpha: 0, duration: 250, onComplete: () => b.destroy() }); return; }
      this.busy = true;
      this.input.off('pointerdown', down); this.input.off('pointermove', move); this.input.off('pointerup', up);
      const land = () => {
        this.juice.squash(b, 0.08); this.sfx('splat', { volume: 0.4 });
        if (moved && off > 0.45) this.cost('plate', 0.15); else this.juice.sparkle(px, py - 20, FOCAL.gold, 12);
        this.slideOut(jars.map((j) => j.img), 400);
        this.later(500, sprinkle);
      };
      if (moved) this.tweens.add({ targets: b, y: b.y + 14, duration: 140, ease: 'Bounce.easeOut', onComplete: land });
      else this.juice.arcTo(b, px, py - 24, 160, 480, land);
    };
    this.input.on('pointerdown', down); this.input.on('pointermove', move); this.input.on('pointerup', up);

    // 2) sprinkle: run a finger over the plate, evenness counts
    const bits: Img[] = [];
    const sprinkle = () => {
      const sweet = this.filling === 'cherry';
      this.setStep(7, 'sprinkle'); this.busy = false;
      this.say(sweet ? 'sugar' : 'dill');
      const src = this.add.image(px, by, sweet ? 'pelmeni.sugar' : 'pelmeni.dill').setDepth(85).setScale(1.1);
      this.slideIn([src], 300);
      const seen = new Set<number>(), total = 46;
      let used = 0, dist = 0, done = false;
      const off = swipe(this, { x: 0, y: this.T, w: W, h: H - this.T }, (s) => {
        if (done) return;
        this.tweens.killTweensOf(src);
        src.setPosition(s.x1, s.y1 - 80).setAngle(Math.sin(this.time.now / 70) * 14);
        const nx = (s.x1 - px) / rx, ny = (s.y1 - py) / ry;
        if (nx * nx + ny * ny > 1.15) return;
        dist += s.len;
        while (dist > 26 && used < total) {
          dist -= 26; used++;
          const a = Math.random() * 6.3, r = Math.random() * 26, x = s.x1 + Math.cos(a) * r, y = s.y1 + Math.sin(a) * r * 0.5;
          const b = sweet ? this.add.image(x, y - 70, 'dot').setScale(0.2) : this.add.image(x, y - 70, 'pelmeni.dillbit').setAngle(Math.random() * 360).setScale(1.2);
          bits.push(b.setDepth(70));
          this.tweens.add({ targets: b, y, duration: 220, ease: 'Quad.easeIn' });
          if (used % 6 === 0) this.sfx(sweet ? 'sand' : 'paper', { volume: 0.25 });
        }
        // 3×2 sectors
        seen.add((nx < -0.33 ? 0 : nx < 0.33 ? 1 : 2) + (ny < 0 ? 0 : 3));
        this.info = { ...this.info, used, total, seen: seen.size };
        if (used < total) return;
        done = true; off();
        this.cost('plate', (6 - seen.size) * 0.12);
        this.slideOut([src], 300);
        this.sfx('chime', { volume: 0.6 });
        this.juice.floatText(px, py - 90, this.tt(seen.size >= 6 ? 'neat3' : seen.size >= 4 ? 'neat2' : 'neat1'));
        this.juice.sparkle(px, py, 0xffffff, 16);
        this.busy = true;
        this.later(700, dinner);
      });
    };

    // 3) the family digs in and somebody finds the surprise
    const dinner = () => {
      this.setStep(7, 'eat');
      this.join('grandpa', W / 2, 100); this.join('sister', W - 118, 250);
      this.say('eat');
      this.sfx('giggle', { volume: 0.4 });
      const order: Person[] = ['sister', 'grandpa', 'granny'], left = plated.map((p) => ({ ...p, eaten: false }));
      const found: Surprise[] = [], total = left.filter((p) => p.luck).length;
      let turn = 0, miss = 0;
      const publish = () => { this.info = { ...this.info, left: left.filter((p) => !p.eaten).map((p) => ({ x: p.x, y: p.y })), found: [...found] }; };
      this.later(850, () => { this.busy = false; publish(); });
      this.taps.set((x, y) => {
        if (this.busy) return;
        const p = left.filter((q) => !q.eaten).map((q) => ({ q, d: Math.hypot(q.x - x, q.y - y) })).filter((c) => c.d < 80).sort((a, b) => a.d - b.d)[0]?.q;
        if (!p) return;
        this.busy = true;
        p.eaten = true;
        const who = order[turn++ % order.length], f = this.family[who]!;
        p.img.setDepth(90);
        this.sfx('pop', { volume: 0.4 });
        this.tweens.killTweensOf(p.img);
        this.tweens.add({ targets: p.img, scale: DT * 0.42, duration: 420 });
        this.juice.arcTo(p.img, f.x, f.y - 62, 90, 420, () => {
          p.img.destroy();
          this.juice.squash(f, 0.07);
          this.sfx('gulp', { volume: 0.4 });
          if (p.luck) { react(who, f, p.luck); return; }
          miss++;
          this.speak(who, `yum${1 + (turn % 4)}`, undefined, 1100);
          publish();
          this.later(350, () => {
            this.busy = false;
            const lucky = left.find((q) => !q.eaten && q.luck);
            if (miss >= 3 && lucky) { this.tweens.killTweensOf(lucky.img); this.juice.sway(lucky.img, 5, 260); this.say('hintLucky'); }
          });
        });
      });
      const react = (who: Person, f: Img, luck: Surprise) => {
        found.push(luck);
        f.setTexture(KEY.face(who, true));
        this.sfx(luck === 'coin' ? 'clink' : luck === 'pepper' ? 'fire' : 'paper', { volume: 0.7 });
        this.speak(who, `find.${luck}`, { wish: this.tt(`wish${1 + (this.runNo % 5)}`) }, 3000);
        if (luck === 'pepper') { this.juice.puff(f.x, f.y - 50, 0xff7a3a, 16); f.setTint(0xffb0a0); this.tweens.add({ targets: f, x: f.x + 6, duration: 60, yoyo: true, repeat: 9 }); }
        const it = this.add.image(f.x, f.y - 60, KEY.item(luck)).setDepth(960).setScale(0.3);
        this.tweens.add({ targets: it, x: px, y: this.T + 10, scale: 2.1, angle: 360, delay: 250, duration: 700, ease: 'Back.easeOut' });
        this.later(850, () => {
          this.sfx('magic'); this.sfx('cheer', { volume: 0.6 });
          this.juice.sparkle(px, this.T + 10, FOCAL.gold, 24); this.juice.sparkle(px, this.T + 10, 0xffffff, 12);
          newBadge(this, px, this.T + 110, this.tt('happy'), 1600);
        });
        publish();
        this.later(this.fast ? 9000 : 3100, () => {
          it.destroy();
          f.clearTint().setTexture(KEY.face(who));
          if (found.length < total) { miss = 0; this.busy = false; this.say('eat'); return; }
          this.taps.set(undefined);
          plateSteam.stop();
          this.report(found);
        });
      };
    };
  }

  /** Granny's school marks (2…5 → we only give 3…5: it is New Year), then the result card. */
  private report(found: Surprise[]): void {
    this.setStep(7, 'marks');
    this.busy = true;
    this.say('done');
    const keys = Object.keys(WEIGHT) as Mark[];
    const quality = Phaser.Math.Clamp(keys.reduce((s, k) => s + this.marks[k] * WEIGHT[k], 0), 0.35, 1);
    const cw = 470, ch = 90 + keys.length * 54, cy = this.T + this.bh * 0.5;
    const g = this.add.graphics();
    g.fillStyle(0x3a2030, 0.3).fillRoundedRect(-cw / 2 + 4, -ch / 2 + 10, cw, ch, 26);
    g.fillStyle(0xfff6de, 1).fillRoundedRect(-cw / 2, -ch / 2, cw, ch, 26);
    g.lineStyle(2, 0x9fb8dc, 0.6);
    const card = this.add.container(W / 2, cy, [g]).setDepth(970).setScale(0.6).setAlpha(0);
    card.add(this.add.text(0, -ch / 2 + 40, this.tt('marks'), { fontFamily: '"Marck Script", cursive', fontSize: '42px', color: hex(FOCAL.ornamentRed) }).setOrigin(0.5));
    keys.forEach((k, i) => {
      const y = -ch / 2 + 100 + i * 54, m = this.marks[k] >= 0.85 ? 5 : this.marks[k] >= 0.6 ? 4 : 3;
      g.lineBetween(-cw / 2 + 24, y + 26, cw / 2 - 24, y + 26);
      card.add(this.add.text(-cw / 2 + 34, y, this.tt(`m.${k}`), { fontFamily: FONT_UI, fontSize: '29px', fontStyle: 'bold', color: hex(FOCAL.woodDark) }).setOrigin(0, 0.5));
      const t = this.add.text(cw / 2 - 58, y, String(m), { fontFamily: '"Marck Script", cursive', fontSize: '46px', color: hex(m === 5 ? FOCAL.ornamentRed : 0x3f6fb0) }).setOrigin(0.5).setAlpha(0).setScale(2);
      card.add(t);
      this.tweens.add({ targets: t, alpha: 1, scale: 1, delay: 450 + i * 200, duration: 240, ease: 'Back.easeOut', onStart: () => this.sfx('tick', { volume: 0.5, pitch: 1 + i * 0.07 }) });
    });
    this.tweens.add({ targets: card, scale: 1, alpha: 1, duration: 350, ease: 'Back.easeOut' });
    this.sfx('paper');
    const finds = { ...(this.saved.finds ?? {}) };
    for (const s of found) finds[s] = (finds[s] ?? 0) + 1;
    const state: PelmeniState = {
      ...this.saved, servedOn: dayKey(), kind: this.filling === 'cherry' ? 'vareniki' : 'pelmeni', lucky: found.length > 0, filling: this.filling,
      bestCombo: Math.max(this.saved.bestCombo ?? 0, this.bestCombo), finds,
    };
    this.info = { quality, found };
    this.later(this.fast ? 12000 : 3400, () => {
      this.tweens.add({ targets: card, alpha: 0, duration: 250 });
      this.setStep(8);
      this.complete({ quality }, state);
    });
  }
}
