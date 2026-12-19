import Phaser from 'phaser';
import { ChoreScene } from '../../core/ChoreScene';
import { audio } from '../../core/audio';
import { dayKey } from '../../core/clock';
import { makeDraggable } from '../../core/input';
import { FOCAL, W, H } from '../../core/style';
import { addKitchen } from '../_shared/kitchen';
import { applyCinematicLook, addLampGlow } from '../../core/look';
import { repaintMandarins } from './paint';
import bagUrl from './assets/bag.svg?url';
import fruitUrl from './assets/fruit.svg?url';
import halfUrl from './assets/half.svg?url';
import halfRUrl from './assets/half-r.svg?url';
import leafUrl from './assets/leaf.svg?url';
import petalUrl from './assets/petal.svg?url';
import petalBackUrl from './assets/petal-back.svg?url';
import plateUrl from './assets/plate.svg?url';
import radiatorUrl from './assets/radiator.svg?url';
import segmentUrl from './assets/segment.svg?url';
import wholeUrl from './assets/whole.svg?url';

/** Textures are rasterized at 2× for crispness → display at half scale. */
const S = 0.5;
const CITRUS = 0xffc35a;
const COUNT = 5;
const PETALS = 5;
const SEGS = 8;
const LEAF_ON = 2;
/** Peel radius (display units). */
const R = 130;

type Step = 'intro' | 'bag' | 'busy' | 'peel' | 'split' | 'arrange' | 'radiator' | 'done';
type Img = Phaser.GameObjects.Image;

interface Petal { img: Img; rot: number; gone: boolean }
interface Ghost { x: number; y: number; rot: number; img: Img; taken: boolean }

interface DebugInfo {
  step: Step; idx: number; cx: number; cy: number; r: number;
  bag: { x: number; y: number };
  petals: number[];               // outward angles (radians, math coords) of remaining petals
  leaf: { x: number; y: number } | null;
  segs: { x: number; y: number }[];
  ghosts: { x: number; y: number; taken: boolean }[];
  pile: { x: number; y: number };
  radiator: { x: number; y: number };
  tears: number; neat: number[]; misdrops: number; leafBonus: boolean;
}

/**
 * MANDARINS — spill the net bag, peel each mandarin petal by petal, pull it apart into segments,
 * arrange a star on a Gzhel plate, then put the peels on the radiator for that New Year smell.
 */
export default class MandarinsScene extends ChoreScene {
  private step: Step = 'intro';
  private dbg!: DebugInfo;
  private work = { x: W / 2, y: 0 };
  private rowY = 0;
  private wholes: Img[] = [];
  private idx = 0;
  private petals: Petal[] = [];
  private fruit?: Img;
  private stem?: Phaser.GameObjects.Arc;
  private leaf?: Img;
  private leafBonus = false;
  private halves: Img[] = [];
  private tears = 0;
  private neat: number[] = [];
  private misdrops = 0;
  private drag: { p: Petal; sx: number; sy: number; lifted: boolean } | null = null;
  private split: { sx: number; min: number; max: number } | null = null;
  private heap = { x: 0, y: 0 };
  private pile = { x: 0, y: 0 };
  private peelImgs: Img[] = [];
  private heapCount = 0;
  private radiator!: Img;
  private ghosts: Ghost[] = [];
  private placed = 0;

  constructor() { super('mandarins'); }

  preload(): void {
    const svg = (k: string, u: string) => this.load.svg(`mandarins.${k}`, u, { scale: 2 });
    svg('bag', bagUrl); svg('fruit', fruitUrl); svg('half', halfUrl); svg('halfR', halfRUrl);
    svg('leaf', leafUrl); svg('petal', petalUrl); svg('petalBack', petalBackUrl); svg('plate', plateUrl);
    svg('radiator', radiatorUrl); svg('segment', segmentUrl); svg('whole', wholeUrl);
  }

  protected build(): void {
    audio.playMusic('kitchen');
    repaintMandarins(this);
    // reset per-run state (scene instances are reused)
    Object.assign(this, {
      step: 'intro', wholes: [], idx: 0, petals: [], fruit: undefined, stem: undefined, leaf: undefined, leafBonus: false,
      halves: [], tears: 0, neat: [], misdrops: 0, drag: null, split: null, peelImgs: [], heapCount: 0, ghosts: [], placed: 0,
    });
    const { tableY } = addKitchen(this);
    const tableH = H - tableY;
    this.work = { x: W / 2, y: Math.round(tableY + tableH * 0.42) };
    this.rowY = Math.round(H - Math.min(130, tableH * 0.15));
    this.heap = { x: 100, y: tableY + 92 };
    this.pile = { x: W - 100, y: tableY + 92 };

    // radiator under the shelf (cast-iron, painted cream) — peels go here at the end
    const shelfY = Math.max(330, tableY * 0.62);
    const top = Math.max(tableY - 165, shelfY + 26);
    const rs = Math.min(1, (tableY + 12 - top) / 150);
    this.radiator = this.img(165, top + 75 * rs, 'radiator', rs).setDepth(-5);

    // two little saucers: segments (left) and peels (right)
    this.img(this.heap.x, this.heap.y, 'plate', 0.42).setDepth(1);
    this.img(this.pile.x, this.pile.y, 'plate', 0.42).setDepth(1);

    this.dbg = {
      step: 'intro', idx: 0, cx: this.work.x, cy: this.work.y, r: R, bag: { x: this.work.x, y: this.work.y },
      petals: [], leaf: null, segs: [], ghosts: [], pile: { ...this.pile },
      radiator: { x: this.radiator.x, y: this.radiator.y }, tears: 0, neat: [], misdrops: 0, leafBonus: false,
    };
    (window as unknown as { __mandarins: DebugInfo }).__mandarins = this.dbg;

    this.buildBag();
    addLampGlow(this, W / 2, tableY - 40, 0xffa646, 700, { depth: 900, alpha: 0.2 });
    applyCinematicLook(this, { grain: 0.2 });
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.onDown(p));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.onMove(p));
    this.input.on('pointerup', () => this.onUp());
  }

  // ───────────────────────── helpers ─────────────────────────
  private img(x: number, y: number, key: string, s = 1): Img {
    return this.add.image(x, y, `mandarins.${key}`).setScale(S * s);
  }

  private setStep(s: Step): void {
    this.step = s;
    this.dbg.step = s;
    (window as unknown as { __mandarinsStep: Step }).__mandarinsStep = s;
  }

  private syncDbg(): void {
    const d = this.dbg;
    d.idx = this.idx;
    d.petals = this.petals.filter((p) => !p.gone).map((p) => p.rot - Math.PI / 2);
    d.leaf = this.leaf && !this.leafBonus && this.step === 'peel' ? { x: this.leaf.x, y: this.leaf.y } : null;
    d.tears = this.tears; d.neat = [...this.neat]; d.misdrops = this.misdrops; d.leafBonus = this.leafBonus;
    d.ghosts = this.ghosts.map((g) => ({ x: g.x, y: g.y, taken: g.taken }));
  }

  // ───────────────────────── 1. bag ─────────────────────────
  private buildBag(): void {
    const bx = this.work.x, by = this.work.y - 10;
    const offs = [[-48, 6], [46, 0], [-60, 80], [2, 62], [60, 84]];
    offs.forEach(([ox, oy], i) => {
      const m = this.img(bx + ox, by + oy, 'whole', 0.82).setDepth(10).setAngle(Phaser.Math.Between(-20, 20));
      this.wholes.push(m);
      void i;
    });
    const bag = this.img(bx, by, 'bag').setDepth(20).setInteractive({ useHandCursor: true });
    const sway = this.tweens.add({ targets: [bag], angle: { from: -1.5, to: 1.5 }, duration: 1600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.dbg.bag = { x: bx, y: by + 40 };
    this.setHint(this.tt('bag'));
    this.setStep('bag');
    bag.once('pointerdown', () => {
      if (this.step !== 'bag') return;
      this.setStep('busy');
      sway.stop();
      this.sfx('whoosh', { volume: 0.5 });
      this.juice.squash(bag, 0.08);
      // tip the bag over and let them roll out
      this.tweens.add({ targets: bag, angle: -28, x: bx - 30, duration: 320, ease: 'Back.easeOut' });
      this.wholes.forEach((m, i) => {
        const tx = W / 2 + (i - 2) * 124, ty = this.rowY + (i % 2) * 6;
        this.time.delayedCall(140 + i * 110, () => {
          m.setDepth(30);
          this.juice.arcTo(m, tx, ty, 140 + i * 12, 520, () => {
            this.sfx('drop', { volume: 0.4, pitch: 0.9 + i * 0.06 });
            this.juice.squash(m, 0.08);
            this.juice.puff(tx, ty + 40, 0xfff1d6, 4);
          });
          // roll: spin toward the landing side
          this.tweens.add({ targets: m, angle: m.angle + (tx > m.x ? 360 : -360), duration: 760, ease: 'Cubic.easeOut' });
        });
      });
      this.time.delayedCall(140 + COUNT * 110 + 650, () => {
        // empty bag deflates and slides away to the side
        this.tweens.add({ targets: bag, scaleY: S * 0.7, y: by + 40, angle: -60, x: -40, alpha: 0, duration: 650, ease: 'Sine.easeIn', onComplete: () => bag.destroy() });
        this.time.delayedCall(300, () => this.startMandarin(0));
      });
    });
  }

  // ───────────────────────── 2. peel ─────────────────────────
  private startMandarin(i: number): void {
    this.idx = i;
    this.setStep('busy');
    const m = this.wholes[i];
    m.setDepth(40);
    this.sfx('pop', { volume: 0.4, pitch: 1.1 });
    this.tweens.add({ targets: m, angle: 0, scale: S * (2 * R) / 104, duration: 460, ease: 'Sine.easeInOut' });
    this.juice.arcTo(m, this.work.x, this.work.y, 110, 460, () => {
      m.setVisible(false);
      this.buildPeel(i === LEAF_ON);
    });
  }

  private buildPeel(withLeaf: boolean): void {
    const { x, y } = this.work;
    this.fruit = this.img(x, y, 'fruit').setDepth(40);
    const base = Phaser.Math.FloatBetween(0, Math.PI * 2 / PETALS);
    this.petals = [];
    for (let k = 0; k < PETALS; k++) {
      const rot = base + (k * Math.PI * 2) / PETALS;
      const img = this.img(x, y, 'petal').setOrigin(78 / 156, 132 / 134).setRotation(rot).setDepth(50);
      this.petals.push({ img, rot, gone: false });
    }
    this.stem = this.add.circle(x, y, 9, 0x5e7a35).setDepth(55);
    if (withLeaf) {
      this.leaf = this.img(x + 26, y - 10, 'leaf', 1.1).setDepth(56).setOrigin(0.05, 0.85).setAngle(-10);
      this.juice.sway(this.leaf, 5, 1300);
    }
    const all = [this.fruit, ...this.petals.map((p) => p.img), this.stem];
    all.forEach((o) => { const s = o.scale; o.setScale(s * 0.86); this.tweens.add({ targets: o, scale: s, duration: 300, ease: 'Back.easeOut' }); });
    this.juice.puff(x, y + R, 0xfff1d6, 6);
    this.setHint(this.tt(withLeaf ? 'peelLeaf' : 'peel'));
    this.setStep('peel');
    this.syncDbg();
  }

  private onDown(p: Phaser.Input.Pointer): void {
    const { x, y } = this.work;
    const dist = Math.hypot(p.x - x, p.y - y);
    if (this.step === 'peel') {
      if (dist > R * 1.2) return;
      if (this.leaf && !this.leafBonus && Math.hypot(p.x - (this.leaf.x + 30), p.y - (this.leaf.y - 14)) < 50) { this.pickLeaf(); return; }
      const a = Math.atan2(p.y - y, p.x - x);
      let best: Petal | null = null, bd = Infinity;
      for (const pt of this.petals) {
        if (pt.gone) continue;
        const da = Math.abs(Phaser.Math.Angle.Wrap(a - (pt.rot - Math.PI / 2)));
        if (da < bd) { bd = da; best = pt; }
      }
      if (!best) return;
      this.drag = { p: best, sx: p.x, sy: p.y, lifted: false };
      best.img.setDepth(60);
      this.sfx('tap', { volume: 0.25, pitch: 1.3 });
      this.tweens.killTweensOf(best.img);
      best.img.setScale(S * 1.04);
    } else if (this.step === 'split') {
      if (dist > R * 1.3) return;
      this.split = { sx: p.x, min: 0, max: 0 };
      this.sfx('squish', { volume: 0.3, pitch: 1.2 });
      this.halves.forEach((h) => this.tweens.killTweensOf(h));
    }
  }

  private onMove(p: Phaser.Input.Pointer): void {
    if (!p.isDown) return;
    if (this.drag && this.step === 'peel') {
      const d = this.drag, pt = d.p;
      const dx = p.x - d.sx, dy = p.y - d.sy;
      const ox = Math.sin(pt.rot), oy = -Math.cos(pt.rot);
      const r = dx * ox + dy * oy;            // radial (outward) pull
      const t = -dx * oy + dy * ox;           // sideways pull
      const rr = Math.max(0, r);
      pt.img.setPosition(this.work.x + ox * rr * 0.55, this.work.y + oy * rr * 0.55);
      pt.img.setScale(S * 1.04, S * (1.04 - Math.min(rr, 90) / 360));
      if (!d.lifted && rr > 22) {
        d.lifted = true;
        pt.img.setTexture('mandarins.petalBack');
        this.sfx('peel', { volume: 0.25, pitch: 1.2 });
      }
      if (rr > 78) this.detachPetal(pt);
      else if (Math.abs(t) > 85 && Math.abs(t) > rr * 1.2) this.tearPetal(pt, t);
    } else if (this.split && this.step === 'split') {
      const dx = p.x - this.split.sx;
      this.split.min = Math.min(this.split.min, dx);
      this.split.max = Math.max(this.split.max, dx);
      const spread = this.split.max - this.split.min;
      const sep = Math.min(60, Math.max(Math.abs(dx), spread * 0.5) * 0.45);
      this.halves[0].setPosition(this.work.x - sep, this.work.y).setAngle(-sep * 0.15);
      this.halves[1].setPosition(this.work.x + sep, this.work.y).setAngle(sep * 0.15);
      if (spread >= 150 || Math.abs(dx) >= 130) this.doSplit();
    }
  }

  private onUp(): void {
    if (this.drag) {
      const pt = this.drag.p;
      this.drag = null;
      if (!pt.gone) this.settlePetal(pt);
    }
    if (this.split && this.step === 'split') {
      this.split = null;
      this.halves.forEach((h, i) => this.tweens.add({ targets: h, x: this.work.x, angle: 0, duration: 520, ease: 'Elastic.easeOut' }) && i);
    }
  }

  private settlePetal(pt: Petal): void {
    pt.img.setTexture('mandarins.petal').setDepth(50);
    this.tweens.add({ targets: pt.img, x: this.work.x, y: this.work.y, scaleX: S, scaleY: S, duration: 380, ease: 'Back.easeOut' });
  }

  private detachPetal(pt: Petal): void {
    pt.gone = true;
    this.drag = null;
    const ox = Math.sin(pt.rot), oy = -Math.cos(pt.rot);
    const tipX = this.work.x + ox * R, tipY = this.work.y + oy * R;
    this.sfx('peel', { volume: 0.45, pitch: Phaser.Math.FloatBetween(0.9, 1.15) });
    this.juice.puff(tipX, tipY, CITRUS, 10);                     // citrus mist
    this.juice.sparkle(tipX, tipY, 0xfff1c0, 3);
    this.flyPeel(pt.img, true);
    if (this.petals.every((q) => q.gone)) this.peelDone();
    this.syncDbg();
  }

  private tearPetal(pt: Petal, t: number): void {
    this.tears++;
    this.drag = null;
    this.sfx('squish', { volume: 0.35, pitch: 1.4 });
    const bit = this.img(pt.img.x, pt.img.y, 'petal', 0.3).setOrigin(78 / 156, 132 / 134).setRotation(pt.rot).setDepth(61);
    this.flyPeel(bit, false);
    this.settlePetal(pt);
    this.juice.wobble(pt.img, 4 * Math.sign(t));
    this.syncDbg();
  }

  private flyPeel(img: Img, big: boolean): void {
    const tx = this.pile.x + Phaser.Math.Between(-34, 34), ty = this.pile.y + Phaser.Math.Between(-26, 26);
    img.setOrigin(0.5, 0.6).setDepth(5 + this.peelImgs.length);
    if (Math.random() < 0.45) img.setTexture('mandarins.petal');
    this.peelImgs.push(img);
    this.tweens.add({ targets: img, scale: S * (big ? 0.42 : 0.16), rotation: img.rotation + Phaser.Math.FloatBetween(-2, 2), duration: 520, ease: 'Sine.easeInOut' });
    this.juice.arcTo(img, tx, ty, 90, 520, () => this.sfx('drop', { volume: 0.15, pitch: 1.5 }));
  }

  private pickLeaf(): void {
    if (!this.leaf || this.leafBonus) return;
    this.leafBonus = true;
    const leaf = this.leaf;
    this.tweens.killTweensOf(leaf);
    this.sfx('magic', { volume: 0.35, pitch: 1.3 });
    this.juice.sparkle(leaf.x + 20, leaf.y - 10, FOCAL.pineLight, 10);
    leaf.setDepth(70);
    this.tweens.add({ targets: leaf, angle: 380, duration: 700, ease: 'Sine.easeInOut' });
    this.juice.arcTo(leaf, W - 92, this.pile.y + 140, 120, 700, () => { this.juice.squash(leaf); this.juice.sway(leaf, 3, 2200); });
    this.syncDbg();
  }

  private peelDone(): void {
    this.setStep('busy');
    this.stem?.destroy();
    if (this.leaf && !this.leafBonus) { this.flyPeel(this.leaf, false); this.leaf = undefined; }
    this.time.delayedCall(320, () => this.startSplit());
  }

  // ───────────────────────── 3. split ─────────────────────────
  private startSplit(): void {
    const { x, y } = this.work;
    this.fruit?.destroy();
    this.halves = [
      this.img(x, y, 'half').setOrigin(130 / 136, 0.5).setDepth(45),
      this.img(x, y, 'halfR').setOrigin(6 / 136, 0.5).setDepth(45),
    ];
    // a little "breathing" hint: the halves part by a hair and close again
    this.tweens.add({ targets: this.halves[0], x: x - 6, duration: 420, yoyo: true, ease: 'Sine.easeInOut', delay: 200 });
    this.tweens.add({ targets: this.halves[1], x: x + 6, duration: 420, yoyo: true, ease: 'Sine.easeInOut', delay: 200 });
    this.setHint(this.tt('split'));
    this.setStep('split');
    this.syncDbg();
  }

  private doSplit(): void {
    this.split = null;
    this.setStep('busy');
    const { x, y } = this.work;
    this.sfx('squish', { volume: 0.45 });
    this.sfx('pop', { volume: 0.3, pitch: 1.2 });
    this.juice.puff(x, y, CITRUS, 14);
    const halves = this.halves;
    this.halves = [];
    this.tweens.add({ targets: halves[0], x: x - 90, alpha: 0, angle: -20, duration: 220, onComplete: () => halves[0].destroy() });
    this.tweens.add({ targets: halves[1], x: x + 90, alpha: 0, angle: 20, duration: 220, onComplete: () => halves[1].destroy() });
    const segs: Img[] = [];
    for (let k = 0; k < SEGS; k++) {
      const a = (k / SEGS) * Math.PI * 2 + (k < SEGS / 2 ? 0 : 0);
      const s = this.img(x + (k < SEGS / 2 ? -40 : 40), y, 'segment', 0.4).setDepth(46).setRotation(a + Math.PI / 2);
      segs.push(s);
      this.tweens.add({
        targets: s, x: x + Math.cos(a) * 112, y: y + Math.sin(a) * 112, scale: S, duration: 380, delay: k * 28, ease: 'Back.easeOut',
        onStart: () => k % 2 === 0 && this.sfx('pop', { volume: 0.18, pitch: 1.3 + k * 0.05 }),
      });
    }
    this.time.delayedCall(950, () => {
      segs.forEach((s, k) => this.time.delayedCall(k * 55, () => {
        const n = this.heapCount++;
        const ang = (n * 2.4) % (Math.PI * 2), rad = 8 + (n % 5) * 7;
        s.setDepth(2 + n * 0.01);
        this.tweens.add({ targets: s, scale: S * 0.42, rotation: s.rotation + 1.5, duration: 420 });
        this.juice.arcTo(s, this.heap.x + Math.cos(ang) * rad, this.heap.y + Math.sin(ang) * rad * 0.8, 80, 420, () => {
          if (k % 3 === 0) this.sfx('drop', { volume: 0.15, pitch: 1.6 });
        });
      }));
      this.time.delayedCall(SEGS * 55 + 480, () => {
        if (this.idx + 1 < COUNT) this.startMandarin(this.idx + 1);
        else this.startArrange();
      });
    });
  }

  // ───────────────────────── 4. arrange ─────────────────────────
  private startArrange(): void {
    const { x, y } = this.work;
    const plate = this.img(x, y + 60, 'plate', 0.9).setDepth(30).setAlpha(0);
    this.sfx('clink', { volume: 0.4 });
    this.tweens.add({ targets: plate, y, alpha: 1, duration: 420, ease: 'Back.easeOut' });
    this.ghosts = [];
    const rad = 96;
    for (let k = 0; k < SEGS; k++) {
      const a = -Math.PI / 2 + (k / SEGS) * Math.PI * 2;
      const gx = x + Math.cos(a) * rad, gy = y + Math.sin(a) * rad, rot = a + Math.PI / 2;
      const g = this.img(gx, gy, 'segment').setRotation(rot).setDepth(31).setTint(0xe9b98a).setAlpha(0);
      this.tweens.add({ targets: g, alpha: 0.4, duration: 400, delay: 300 + k * 40 });
      this.tweens.add({ targets: g, alpha: { from: 0.4, to: 0.22 }, duration: 900, yoyo: true, repeat: -1, delay: 800, ease: 'Sine.easeInOut' });
      this.ghosts.push({ x: gx, y: gy, rot, img: g, taken: false });
    }
    // eight segments hop from the heap into a row, ready to drag
    const segs: { x: number; y: number }[] = [];
    for (let k = 0; k < SEGS; k++) {
      const hx = 80 + k * 80, hy = this.rowY - (k % 2) * 14;
      segs.push({ x: hx, y: hy });
      const s = this.img(this.heap.x, this.heap.y, 'segment', 0.42).setDepth(40 + k).setAngle(Phaser.Math.Between(-15, 15));
      this.time.delayedCall(450 + k * 70, () => {
        this.tweens.add({ targets: s, scale: S * 0.9, angle: Phaser.Math.Between(-12, 12), duration: 420 });
        this.juice.arcTo(s, hx, hy, 120, 420, () => {
          this.sfx('pop', { volume: 0.15, pitch: 1.4 + k * 0.03 });
          s.setInteractive(new Phaser.Geom.Rectangle(-30, -10, 136, 268), Phaser.Geom.Rectangle.Contains);
          makeDraggable(this, s, {
            liftY: 30,
            onPick: () => { this.sfx('tap', { volume: 0.3, pitch: 1.2 }); this.tweens.add({ targets: s, angle: 0, duration: 150 }); },
            onDrop: (dx, dy) => this.dropSeg(s, dx, dy),
          });
          if (k === SEGS - 1) {
            this.setHint(this.tt('arrange'));
            this.setStep('arrange');
            this.syncDbg();
          }
        });
      });
    }
    this.dbg.segs = segs;
  }

  private dropSeg(s: Img, x: number, y: number): boolean {
    let best: Ghost | null = null, bd = Infinity;
    for (const g of this.ghosts) {
      if (g.taken) continue;
      const d = Math.hypot(g.x - x, g.y - y);
      if (d < bd) { bd = d; best = g; }
    }
    if (!best || bd > 95) {
      this.misdrops++;
      this.sfx('wrong', { volume: 0.2 });
      this.juice.wobble(s, 6);
      this.syncDbg();
      return false;
    }
    const g = best;
    g.taken = true;
    this.neat.push(Phaser.Math.Clamp(1 - Math.max(0, bd - 30) / 70, 0.3, 1));
    s.disableInteractive();
    this.tweens.killTweensOf(g.img);
    this.tweens.add({ targets: g.img, alpha: 0, duration: 200 });
    s.setDepth(35 + this.placed);
    this.tweens.add({
      targets: s, x: g.x, y: g.y, rotation: g.rot, scale: S, duration: 220, ease: 'Sine.easeOut',
      onComplete: () => { this.juice.squash(s, 0.07); this.juice.sparkle(g.x, g.y, CITRUS, 4); },
    });
    this.sfx('squish', { volume: 0.25, pitch: 1.5 });
    this.sfx('pop', { volume: 0.2, pitch: 1.1 + this.placed * 0.06 });
    this.placed++;
    this.syncDbg();
    if (this.placed === SEGS) this.time.delayedCall(380, () => this.arrangeDone());
    return true;
  }

  private arrangeDone(): void {
    this.setStep('busy');
    const { x, y } = this.work;
    this.sfx('chime', { volume: 0.4 });
    this.juice.sparkle(x, y, FOCAL.gold, 14);
    if (this.leafBonus && this.leaf) {
      const leaf = this.leaf;
      this.tweens.killTweensOf(leaf);
      leaf.setDepth(60).setOrigin(0.5);
      this.tweens.add({ targets: leaf, angle: -30, duration: 600 });
      this.juice.arcTo(leaf, x, y, 120, 600, () => { this.juice.squash(leaf); this.sfx('magic', { volume: 0.3, pitch: 1.4 }); });
    } else {
      // a whole little peeled heart in the middle
      const c = this.img(x, y, 'fruit', 0.22).setDepth(60).setScale(0.01);
      this.tweens.add({ targets: c, scale: S * 0.22, duration: 380, ease: 'Back.easeOut' });
    }
    this.time.delayedCall(800, () => this.startRadiator());
  }

  // ───────────────────────── 5. radiator ─────────────────────────
  private startRadiator(): void {
    const pile = this.add.container(this.pile.x, this.pile.y).setDepth(80);
    for (const p of this.peelImgs) {
      this.tweens.killTweensOf(p);
      p.setPosition(p.x - this.pile.x, p.y - this.pile.y);
      pile.add(p);
    }
    pile.setSize(190, 170);
    pile.setInteractive({ useHandCursor: true });
    const glow = this.add.image(this.radiator.x, this.radiator.y, 'glow').setScale(3.2, 2).setTint(0xffe0a0).setBlendMode('ADD').setAlpha(0).setDepth(-4);
    this.tweens.add({ targets: glow, alpha: { from: 0.15, to: 0.45 }, duration: 800, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.tweens.add({ targets: pile, y: this.pile.y - 8, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const rb = this.radiator.getBounds();
    makeDraggable(this, pile, {
      liftY: 30,
      onPick: () => { this.tweens.killTweensOf(pile); this.sfx('paper', { volume: 0.3 }); this.juice.puff(pile.x, pile.y, CITRUS, 6); },
      onDrop: (x, y) => {
        const ok = x > rb.x - 50 && x < rb.right + 50 && y > rb.y - 80 && y < rb.bottom + 50;
        if (!ok) { this.sfx('wrong', { volume: 0.2 }); return false; }
        pile.disableInteractive();
        this.tweens.killTweensOf(glow);
        this.tweens.add({ targets: glow, alpha: 0.5, duration: 300 });
        this.peelsOnRadiator(pile, rb);
        return true;
      },
    });
    this.setHint(this.tt('radiator'));
    this.setStep('radiator');
    this.dbg.pile = { x: this.pile.x, y: this.pile.y };
    this.syncDbg();
  }

  private peelsOnRadiator(pile: Phaser.GameObjects.Container, rb: Phaser.Geom.Rectangle): void {
    this.setStep('busy');
    const imgs = [...this.peelImgs];
    imgs.forEach((p, i) => {
      const wx = pile.x + p.x * pile.scaleX, wy = pile.y + p.y * pile.scaleY;
      pile.remove(p);
      this.add.existing(p);
      p.setPosition(wx, wy).setDepth(-3 + i * 0.01);
      const tx = rb.x + 24 + ((i * 37) % (rb.width - 48)), ty = rb.y + 6 + (i % 3) * 5;
      this.time.delayedCall(i * 35, () => {
        this.tweens.add({ targets: p, scale: S * 0.3, rotation: Phaser.Math.FloatBetween(-0.6, 0.6) + (i % 2 ? Math.PI : 0), duration: 380 });
        this.juice.arcTo(p, tx, ty, 70, 380, () => { if (i % 4 === 0) this.sfx('paper', { volume: 0.15, pitch: 1.3 }); });
      });
    });
    pile.destroy();
    const done = imgs.length * 35 + 450;
    this.time.delayedCall(done, () => {
      this.sfx('magic', { volume: 0.45 });
      this.juice.sparkle(rb.centerX, rb.y, FOCAL.gold, 12);
      // warm citrus scent drifting up
      const scent = this.add.particles(0, 0, 'dot', {
        x: { min: rb.x + 20, max: rb.right - 20 }, y: rb.y,
        speedY: { min: -60, max: -30 }, speedX: { min: -12, max: 12 },
        scale: { start: 0.5, end: 1.2 }, alpha: { start: 0.45, end: 0 },
        lifespan: 1800, frequency: 110, tint: [CITRUS, 0xffe6b0, FOCAL.tangerine], blendMode: 'ADD',
      }).setDepth(-2);
      this.time.delayedCall(2400, () => scent.stop());
      this.time.delayedCall(1300, () => this.finish());
    });
  }

  private finish(): void {
    const peelQ = Phaser.Math.Clamp(1 - this.tears * 0.12, 0.3, 1);
    const avgNeat = this.neat.length ? this.neat.reduce((a, b) => a + b, 0) / this.neat.length : 1;
    const arrangeQ = Phaser.Math.Clamp(avgNeat - this.misdrops * 0.04, 0.3, 1);
    const quality = Math.min(1, 0.5 * peelQ + 0.5 * arrangeQ + (this.leafBonus ? 0.05 : 0));
    this.setStep('done');
    this.complete({ quality }, { servedOn: dayKey(), leaf: this.leafBonus });
  }
}
