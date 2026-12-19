import Phaser from 'phaser';
import { ChoreScene } from '../../core/ChoreScene';
import { audio } from '../../core/audio';
import { dayKey } from '../../core/clock';
import { drawPath, makeDraggable, swipe, type Pt, type Rect } from '../../core/input';
import { FOCAL, FONT_TITLE, FONT_UI, H, W, hex, lerpColor } from '../../core/style';
import { addKitchen, kitchenLook, polishTextures } from '../_shared/kitchen';
import beetUrl from './assets/beet.svg?url';
import boardUrl from './assets/board.svg?url';
import bowlUrl from './assets/bowl.svg?url';
import carrotUrl from './assets/carrot.svg?url';
import dillUrl from './assets/dill.svg?url';
import eggUrl from './assets/egg.svg?url';
import graterUrl from './assets/grater.svg?url';
import herringUrl from './assets/herring.svg?url';
import knifeUrl from './assets/knife.svg?url';
import mayoUrl from './assets/mayo.svg?url';
import onionUrl from './assets/onion.svg?url';
import plateUrl from './assets/plate.svg?url';
import potatoUrl from './assets/potato.svg?url';
import spoonUrl from './assets/spoon.svg?url';

/**
 * Herring under a fur coat (селёдка под шубой).
 * grate potato/carrot/beet/egg → chop herring/onion → stack the layers by the recipe card
 * (drag bowls, squeeze mayo) → smooth the top, sprinkle egg, dill, draw a mayo snowflake → cut a slice.
 * All SVGs are loaded at 2× and displayed at 0.5× (see `S`).
 */

type ItemId = 'potato' | 'carrot' | 'beet' | 'egg' | 'herring' | 'onion';
type LayerId = 'herring' | 'onion' | 'potato' | 'mayo' | 'carrot' | 'beet';

interface Pal { main: number; shade: number; light: number }
const COL: Record<ItemId | 'mayo', Pal> = {
  potato: { main: 0xf3d58a, shade: 0xd6b05e, light: 0xfff0bd },
  carrot: { main: 0xf28c28, shade: 0xc9661a, light: 0xffb35c },
  beet: { main: FOCAL.beet, shade: 0x76203f, light: 0xc45282 },
  egg: { main: 0xfbf7ec, shade: 0xe2d7bd, light: 0xf7c948 },
  herring: { main: 0xd89a96, shade: 0xb06a68, light: 0xb9c6d6 },
  onion: { main: 0xf3ecf6, shade: 0xd2bde0, light: 0xffffff },
  mayo: { main: FOCAL.mayo, shade: 0xe8d6a8, light: 0xffffff },
};

const RECIPE: LayerId[] = ['herring', 'onion', 'potato', 'mayo', 'carrot', 'mayo', 'beet', 'mayo'];
const THICK: Record<LayerId, number> = { herring: 18, onion: 12, potato: 22, mayo: 8, carrot: 18, beet: 22 };
const GRATE: ItemId[] = ['potato', 'carrot', 'beet', 'egg'];
const CHOP: ItemId[] = ['herring', 'onion'];
const ROW: ItemId[] = ['potato', 'carrot', 'beet', 'egg', 'herring', 'onion'];
const STROKES = 7;
const STROKE_LEN = 85;
const CUTS = 6;
const TOP_PINK = 0xe59bba;

/** Display scale for SVGs loaded at 2×. */
const S = 0.5;

// dish geometry (local to the dish container; plate center = 0,0)
const RX = 132;
const RY = 40;
const BASE_Y = 0;

const ICON: Record<LayerId, string> = {
  herring: 'shuba.herring', onion: 'shuba.onion', potato: 'shuba.potato', mayo: 'shuba.mayo', carrot: 'shuba.carrot', beet: 'shuba.beet',
};

interface Seed { u: number; v: number; a: number; len: number; c: number; rank: number }
interface Bowl {
  id: ItemId;
  c: Phaser.GameObjects.Container;
  heap: Phaser.GameObjects.Graphics;
  fill: number;
  seeds: Seed[];
  chunky: boolean;
  home: Pt;
}
interface Speck { u: number; t: number; c: number; w: number }
interface Layer { id: LayerId; grow: number; side: Speck[]; top: Speck[] }
interface CardEntry { glow: Phaser.GameObjects.Graphics; icon: Phaser.GameObjects.Image; tick: Phaser.GameObjects.Text; text: Phaser.GameObjects.Text }

type DragObj = Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Transform & Phaser.GameObjects.Components.Depth;

export default class ShubaScene extends ChoreScene {
  private T = 0;
  private B = 0;
  private rng = new Phaser.Math.RandomDataGenerator(['shuba']);
  private step = '';

  // props
  private grater!: Phaser.GameObjects.Image;
  private gx = 0;
  private gy = 0;
  private board!: Phaser.GameObjects.Image;
  private bowls = new Map<ItemId, Bowl>();
  private stains = 0;

  // dish
  private Py = 0;
  private dc!: Phaser.GameObjects.Container;
  private dishG!: Phaser.GameObjects.Graphics;
  private cutG!: Phaser.GameObjects.Graphics;
  private topFx!: Phaser.GameObjects.Container;
  private mayoG!: Phaser.GameObjects.Graphics;
  private glossG!: Phaser.GameObjects.Graphics;
  private yolkG!: Phaser.GameObjects.Graphics;
  private guideG!: Phaser.GameObjects.Graphics;
  private snowG!: Phaser.GameObjects.Graphics;
  private curG!: Phaser.GameObjects.Graphics;
  private layers: Layer[] = [];
  private topY = BASE_Y;
  private smoothP = 0;

  // layering
  private card!: Phaser.GameObjects.Container;
  private entries: CardEntry[] = [];
  private bottle!: Phaser.GameObjects.Image;
  private layerIdx = 0;
  private busy = false;
  private cells: { u: number; v: number; on: boolean }[] = [];
  private lastMayo: Pt | null = null;
  private lastSqueak = 0;

  // finishing
  private dill: Phaser.GameObjects.Image[] = [];
  private knife?: Phaser.GameObjects.Image;

  // quality
  private wrong = 0;
  private mayoCov: number[] = [];

  constructor() { super('shuba'); }

  preload(): void {
    const svg: [string, string][] = [
      ['potato', potatoUrl], ['carrot', carrotUrl], ['beet', beetUrl], ['egg', eggUrl], ['herring', herringUrl],
      ['onion', onionUrl], ['grater', graterUrl], ['bowl', bowlUrl], ['board', boardUrl], ['knife', knifeUrl],
      ['plate', plateUrl], ['mayo', mayoUrl], ['spoon', spoonUrl], ['dill', dillUrl],
    ];
    for (const [k, u] of svg) this.load.svg(`shuba.${k}`, u, { scale: 2 });
  }

  protected build(): void {
    audio.playMusic('kitchen');
    this.layers = []; this.bowls.clear(); this.entries = []; this.dill = []; this.cells = [];
    this.wrong = 0; this.mayoCov = []; this.layerIdx = 0; this.busy = false; this.smoothP = 0; this.stains = 0;
    this.topY = BASE_Y; this.lastMayo = null; this.lastSqueak = 0;
    this.rng = new Phaser.Math.RandomDataGenerator(['shuba']);

    polishTextures(this, ['beet', 'board', 'carrot', 'dill', 'egg', 'grater', 'herring', 'knife', 'mayo', 'onion', 'potato', 'spoon'].map((k) => `shuba.${k}`), { relief: true });
    polishTextures(this, ['bowl', 'plate'].map((k) => `shuba.${k}`));
    this.T = addKitchen(this).tableY;
    this.B = Math.round(H * 0.9);
    this.gx = 270;
    this.gy = Math.round(this.T + (this.B - this.T) * 0.42);
    this.Py = Math.round(Math.max(this.T + 270, (this.T + this.B) / 2 + 10 + Math.max(0, H - 1300) * 0.12));
    // keep the top bowls clear of the recipe card (card bottom ≈ T + 111)
    this.Py = Math.max(this.Py, this.T + 111 + this.bowlGap() + 76);

    this.grater = this.add.image(this.gx, this.gy, 'shuba.grater').setScale(S * 1.2).setDepth(20);
    this.add.ellipse(this.gx, this.gy + 178, 200, 28, FOCAL.ink, 0.12).setDepth(19).setName('graterShadow');
    this.board = this.add.image(W / 2 - 60, this.gy + 30, 'shuba.board').setScale(S * 0.92).setDepth(15).setAlpha(0);
    this.buildDish();
    this.buildCard();
    this.bottle = this.add.image(W + 120, this.Py, 'shuba.mayo').setScale(S * 0.92).setDepth(45);
    this.resetCells();

    kitchenLook(this);
    (window as unknown as Record<string, unknown>).__shubaInfo = () => this.info();

    const jump = new URLSearchParams(location.search).get('shuba');
    if (jump === 'chop' || jump === 'layers' || jump === 'finish') this.jumpTo(jump);
    else this.startGrate(0);
  }

  // ───────────────────────── helpers ─────────────────────────

  private setStep(s: string): void {
    this.step = s;
    (window as unknown as Record<string, unknown>).__shubaStep = s;
  }

  /** World positions for the e2e script. */
  private info() {
    const bowls: Record<string, Pt> = {};
    this.bowls.forEach((b, id) => { bowls[id] = { x: b.c.x, y: b.c.y }; });
    const s = this.dc.scale;
    return {
      step: this.step, T: this.T, B: this.B, H,
      grater: { x: this.gx, y: this.gy },
      board: { x: this.board.x, y: this.board.y },
      bowls,
      bottle: { x: this.bottle.x, y: this.bottle.y },
      dish: { x: this.dc.x, y: this.dc.y, s, topY: this.dc.y + this.topY * s, rx: RX * s, ry: RY * s },
      dill: this.dill.map((d) => ({ x: d.x, y: d.y })),
      knife: this.knife ? { x: this.knife.x, y: this.knife.y } : null,
      layer: this.layerIdx, wrong: this.wrong, mayoCov: this.mayoCov,
    };
  }

  /** Forget cached base scale used by Juice.pop/squash (after we change an object's scale ourselves). */
  private rebase(o: object): void {
    const r = o as Record<string, unknown>;
    delete r.__baseScaleX; delete r.__baseScaleY;
  }

  private fitIcon(img: Phaser.GameObjects.Image, w: number, h: number): Phaser.GameObjects.Image {
    return img.setScale(Math.min(w / img.width, h / img.height));
  }

  private toLocal(x: number, y: number): Pt {
    const s = this.dc.scale;
    return { x: (x - this.dc.x) / s, y: (y - this.dc.y) / s };
  }

  /** Is a local point inside the top ellipse (scaled by k)? */
  private inTop(p: Pt, k = 1): boolean {
    const u = p.x / (RX * k), v = (p.y - this.topY) / (RY * k);
    return u * u + v * v <= 1;
  }

  /** Clamp a point (relative to the top center) into the top ellipse * k. */
  private clampTop(x: number, y: number, k = 0.9): Pt {
    const u = x / (RX * k), v = y / (RY * k), d = Math.hypot(u, v);
    return d <= 1 ? { x, y } : { x: x / d, y: y / d };
  }

  private topRectWorld(pad = 30): Rect {
    const s = this.dc.scale;
    const cy = this.dc.y + this.topY * s;
    return { x: this.dc.x - RX * s - pad, y: cy - RY * s - pad, w: (RX * s + pad) * 2, h: (RY * s + pad) * 2 };
  }

  // ───────────────────────── bowls & heaps ─────────────────────────

  private makeBowl(id: ItemId, x: number, y: number): Bowl {
    const c = this.add.container(x, y).setDepth(40);
    const shadow = this.add.ellipse(0, 64, 150, 22, FOCAL.ink, 0.13);
    const img = this.add.image(0, 20, 'shuba.bowl').setScale(S);
    const heap = this.add.graphics();
    c.add([shadow, img, heap]);
    c.setSize(160, 140);
    const seeds: Seed[] = [];
    for (let i = 0; i < 46; i++) {
      const u = this.rng.realInRange(-0.92, 0.92), v = this.rng.realInRange(0.05, 1);
      seeds.push({ u, v, a: this.rng.realInRange(0, Math.PI), len: this.rng.realInRange(9, 15), c: this.rng.between(0, 2), rank: v * 0.75 + this.rng.realInRange(0, 0.25) });
    }
    const b: Bowl = { id, c, heap, fill: 0, seeds, chunky: id === 'herring' || id === 'onion', home: { x, y } };
    this.bowls.set(id, b);
    return b;
  }

  private mound(g: Phaser.GameObjects.Graphics, cx: number, baseY: number, rx: number, h: number, col: number): void {
    const pts: Pt[] = [];
    const N = 18;
    for (let i = 0; i <= N; i++) {
      const t = (Math.PI * i) / N;
      const bump = i > 0 && i < N ? Math.sin(i * 2.3) * h * 0.06 : 0;
      pts.push({ x: cx - rx * Math.cos(t), y: baseY - (h + bump) * Math.sin(t) });
    }
    g.fillStyle(col, 1).fillPoints(pts as Phaser.Math.Vector2[], true);
  }

  private drawHeap(b: Bowl): void {
    const g = b.heap;
    g.clear();
    const p = b.fill;
    if (p <= 0.01) return;
    const pal = COL[b.id];
    const rim = -12;
    const h = 46 * (0.25 + 0.75 * p), rx = 62 * (0.72 + 0.28 * p);
    this.mound(g, 0, rim + 3, rx, h, pal.shade);
    this.mound(g, -5, rim + 1, rx * 0.86, h * 0.9, pal.main);
    const cols = [pal.main, pal.light, pal.shade];
    for (const s of b.seeds) {
      if (s.rank > p) continue;
      const x = s.u * rx * 0.92;
      const y = rim - s.v * h * (1 - s.u * s.u) * 0.92;
      const col = b.id === 'egg' ? (s.c === 1 ? pal.light : pal.main) : cols[s.c];
      if (b.chunky) {
        g.fillStyle(col, 1).fillRoundedRect(x - 5, y - 4, 10, 8, 3);
        g.fillStyle(0xffffff, 0.35).fillRect(x - 3, y - 3, 4, 2);
      } else {
        const dx = Math.cos(s.a) * s.len / 2, dy = Math.sin(s.a) * s.len / 2;
        g.lineStyle(4.5, col, 1).lineBetween(x - dx, y - dy, x + dx, y + dy);
      }
    }
    // soft highlight on the heap
    g.fillStyle(0xffffff, 0.22).fillEllipse(-rx * 0.35, rim - h * 0.62, rx * 0.5, h * 0.22);
  }

  private rowSlot(id: ItemId): Pt {
    const i = ROW.indexOf(id);
    return { x: 72 + i * 115, y: Math.min(this.B + 8, H - 80) };
  }

  private sendToRow(b: Bowl, onDone?: () => void): void {
    const slot = this.rowSlot(b.id);
    this.rebase(b.c);
    b.home = slot;
    this.tweens.add({ targets: b.c, x: slot.x, y: slot.y, scale: 0.62, duration: 650, ease: 'Cubic.easeInOut', onComplete: () => onDone?.() });
  }

  /** A few small colored bits fly from (x, y) into a target. */
  private flyBits(x: number, y: number, tx: number, ty: number, pal: Pal, n: number, chunky: boolean): void {
    for (let i = 0; i < n; i++) {
      const col = [pal.main, pal.light, pal.shade][i % 3];
      const bit = chunky
        ? this.add.rectangle(x, y, 10, 8, col).setDepth(60)
        : this.add.rectangle(x, y, 13, 4, col).setDepth(60).setAngle(this.rng.between(0, 180));
      this.juice.arcTo(bit, tx + this.rng.between(-30, 30), ty + this.rng.between(-6, 6), this.rng.between(30, 70), 360 + i * 60, () => bit.destroy());
    }
  }

  // ───────────────────────── step 1: grate ─────────────────────────

  private startGrate(i: number): void {
    const id = GRATE[i];
    this.setStep('grate:' + id);
    this.setHint(this.tt('grate_' + id));
    const pal = COL[id];
    const bx = this.gx + 225, by = this.gy + 118;
    const b = this.makeBowl(id, W + 120, by);
    this.tweens.add({ targets: b.c, x: bx, duration: 520, ease: 'Back.easeOut' });

    const faceX = this.gx - 8;
    const yTop = this.gy - 100, yBot = this.gy + 90;
    const veg = this.add.image(-120, this.gy, `shuba.${id}`).setDepth(30);
    const base = S * (id === 'carrot' ? 1 : 0.9);
    veg.setScale(base).setAngle(id === 'carrot' ? -18 : 0);
    let busy = true;
    this.juice.arcTo(veg, faceX, this.gy - 20, 120, 520, () => { busy = false; });

    let strokes = 0, acc = 0;
    const zone: Rect = { x: this.gx - 190, y: this.gy - 230, w: 380, h: 440 };
    const onDown = (p: Phaser.Input.Pointer) => {
      if (busy || p.x < zone.x || p.x > zone.x + zone.w || p.y < zone.y || p.y > zone.y + zone.h) return;
      this.sfx('grate', { volume: 0.12, pitch: 1.3 });
      this.tweens.add({ targets: veg, x: faceX + 4, duration: 60, yoyo: true });
    };
    this.input.on('pointerdown', onDown);
    const tick = () => {
      strokes++;
      const p = strokes / STROKES;
      this.sfx('grate', { pitch: 0.9 + this.rng.frac() * 0.25, volume: 0.9 });
      veg.setScale(base * (1 - 0.62 * p), base * (1 - 0.55 * p));
      const outY = this.gy + 160;
      this.juice.puff(this.gx + 20, outY, pal.main, 5);
      this.juice.puff(this.gx + 20, outY, pal.light, 3);
      this.flyBits(this.gx + 30, outY, b.c.x, b.c.y - 18, pal, 3, false);
      b.fill = p;
      this.drawHeap(b);
      this.tweens.add({ targets: b.c, scaleY: 0.96, duration: 70, yoyo: true });
      if (id === 'beet' && this.stains < 6 && (strokes % 2 === 1 || strokes === STROKES)) this.addStain();
      if (strokes >= STROKES) {
        offSwipe();
        this.input.off('pointerdown', onDown);
        busy = true;
        this.tweens.add({ targets: veg, scale: 0, alpha: 0, duration: 260, ease: 'Back.easeIn', onComplete: () => veg.destroy() });
        this.juice.puff(faceX, veg.y, pal.main, 10);
        this.sfx('pop', { pitch: 1.2 });
        this.time.delayedCall(260, () => {
          this.juice.sparkle(b.c.x, b.c.y - 40, FOCAL.gold, 8);
          this.sfx('sparkle', { volume: 0.4 });
        });
        this.time.delayedCall(650, () => {
          this.sendToRow(b);
          this.time.delayedCall(350, () => (i + 1 < GRATE.length ? this.startGrate(i + 1) : this.startChop(0)));
        });
      }
    };
    const offSwipe = swipe(this, zone, (seg) => {
      if (busy) return;
      veg.y = Phaser.Math.Clamp(veg.y + seg.dy, yTop, yBot);
      acc += Math.abs(seg.dy) + Math.abs(seg.dx) * 0.2;
      while (acc >= STROKE_LEN && strokes < STROKES) { acc -= STROKE_LEN; tick(); }
    });
  }

  /** Cute pink beet specks on the oilcloth. */
  private addStain(): void {
    this.stains++;
    const x = this.gx + this.rng.between(-150, 300), y = this.gy + this.rng.between(150, 230);
    const s = this.add.ellipse(x, y, this.rng.between(10, 20), this.rng.between(7, 12), FOCAL.beet, 0.55).setDepth(-5).setScale(0);
    this.tweens.add({ targets: s, scale: 1, duration: 260, ease: 'Back.easeOut' });
    if (this.rng.frac() < 0.6) this.add.circle(x + this.rng.between(10, 18), y - 4, 3.5, FOCAL.beet, 0.5).setDepth(-5);
  }

  // ───────────────────────── step 2: chop ─────────────────────────

  private startChop(i: number): void {
    const id = CHOP[i];
    this.setStep('chop:' + id);
    this.setHint(this.tt('chop_' + id));
    const pal = COL[id];
    if (i === 0) {
      this.tweens.add({ targets: [this.grater, this.children.getByName('graterShadow')], x: '-=420', alpha: 0, duration: 500, ease: 'Cubic.easeIn' });
      this.board.setAlpha(1).setScale(0);
      this.tweens.add({ targets: this.board, scale: S * 0.92, duration: 420, ease: 'Back.easeOut' });
    }
    const bx = W - 98, by = this.board.y + 60;
    const b = this.makeBowl(id, W + 120, by);
    this.tweens.add({ targets: b.c, x: bx, duration: 520, ease: 'Back.easeOut' });

    const item = this.add.image(this.board.x - 30, this.board.y - 12, `shuba.${id}`).setDepth(30).setScale(0);
    const sc = S * (id === 'herring' ? 1.12 : 1.05);
    let busy = true;
    this.tweens.add({ targets: item, scale: sc, duration: 380, ease: 'Back.easeOut', onComplete: () => { busy = false; } });
    const knife = this.add.image(0, 0, 'shuba.knife').setScale(S * 0.85).setOrigin(0.3, 0.72).setDepth(50).setAlpha(0).setAngle(-58);
    let cuts = 0;
    const onDown = (p: Phaser.Input.Pointer) => {
      const bw = 420 * S * 0.92 + 40, bh = 180 * S * 0.92 + 60;
      if (busy || cuts >= CUTS || Math.abs(p.x - this.board.x) > bw / 2 || Math.abs(p.y - this.board.y) > bh / 2) return;
      cuts++;
      const fullW = item.width * sc;
      const k = cuts / CUTS;
      const cutX = item.x - fullW / 2 + fullW * (1 - k);
      item.setCrop(0, 0, item.width * (1 - k), item.height);
      this.sfx('chop', { pitch: 0.95 + this.rng.frac() * 0.15 });
      this.tweens.killTweensOf(knife);
      knife.setPosition(cutX + 10, item.y - 70).setAlpha(1);
      this.tweens.add({
        targets: knife, x: cutX, y: item.y + 6, duration: 70, ease: 'Quad.easeIn', yoyo: true, hold: 40,
        onComplete: () => { this.tweens.add({ targets: knife, alpha: 0, duration: 260, delay: 200 }); },
      });
      this.tweens.add({ targets: item, scaleY: sc * 0.94, duration: 70, yoyo: true });
      this.juice.puff(cutX, item.y, pal.main, 4);
      this.flyBits(cutX + 10, item.y, b.c.x, b.c.y - 18, pal, 3, true);
      b.fill = k;
      this.drawHeap(b);
      if (cuts >= CUTS) {
        busy = true;
        this.input.off('pointerdown', onDown);
        this.time.delayedCall(320, () => {
          item.destroy();
          this.juice.sparkle(b.c.x, b.c.y - 40, FOCAL.gold, 8);
          this.sfx('sparkle', { volume: 0.4 });
        });
        this.time.delayedCall(800, () => {
          knife.destroy();
          this.sendToRow(b);
          this.time.delayedCall(350, () => (i + 1 < CHOP.length ? this.startChop(i + 1) : this.startLayers()));
        });
      }
    };
    this.input.on('pointerdown', onDown);
  }

  // ───────────────────────── step 3: layers ─────────────────────────

  private buildDish(): void {
    this.dc = this.add.container(W / 2, this.Py).setDepth(10).setVisible(false);
    const plate = this.add.image(0, 0, 'shuba.plate').setScale(S);
    this.dishG = this.add.graphics();
    this.cutG = this.add.graphics();
    this.topFx = this.add.container(0, BASE_Y);
    this.mayoG = this.add.graphics();
    this.glossG = this.add.graphics().setAlpha(0);
    this.yolkG = this.add.graphics();
    this.guideG = this.add.graphics();
    this.snowG = this.add.graphics();
    this.curG = this.add.graphics();
    this.topFx.add([this.mayoG, this.glossG, this.yolkG, this.guideG, this.snowG, this.curG]);
    this.dc.add([plate, this.dishG, this.topFx, this.cutG]);
    // gloss highlight (revealed by smoothing)
    this.glossG.fillStyle(0xffffff, 0.45).fillEllipse(-RX * 0.38, -RY * 0.32, RX * 0.62, RY * 0.36);
    this.glossG.fillStyle(0xffffff, 0.7).fillEllipse(-RX * 0.62, -RY * 0.36, 16, 7);
  }

  private arcY(base: number, x: number): number {
    return base + RY * Math.sqrt(Math.max(0, 1 - (x / RX) ** 2));
  }

  private band(g: Phaser.GameObjects.Graphics, yb: number, yt: number, x0: number, x1: number, col: number, alpha = 1): void {
    const pts: Pt[] = [];
    const N = 20;
    for (let i = 0; i <= N; i++) { const x = x0 + ((x1 - x0) * i) / N; pts.push({ x, y: this.arcY(yb, x) }); }
    for (let i = N; i >= 0; i--) { const x = x0 + ((x1 - x0) * i) / N; pts.push({ x, y: this.arcY(yt, x) }); }
    g.fillStyle(col, alpha).fillPoints(pts as Phaser.Math.Vector2[], true);
  }

  private topColor(L: Layer): number {
    if (L.id !== 'mayo' || this.layers.length < RECIPE.length) return COL[L.id].main;
    return lerpColor(COL.mayo.main, TOP_PINK, this.smoothP);
  }

  private drawDish(): void {
    const g = this.dishG;
    g.clear();
    if (this.layers.length) g.fillStyle(FOCAL.ink, 0.13).fillEllipse(8, BASE_Y + 10, RX * 2 + 26, RY * 2 + 16);
    let y = BASE_Y;
    for (const L of this.layers) {
      const h = THICK[L.id] * L.grow;
      if (h <= 0.3) continue;
      const pal = L.id === 'mayo' ? COL.mayo : COL[L.id];
      const yt = y - h;
      this.band(g, y, yt, -RX, RX, pal.main);
      this.band(g, y, yt, RX * 0.42, RX, pal.shade, 0.55);
      this.band(g, y, yt, -RX * 0.8, -RX * 0.58, pal.light, 0.4);
      for (const s of L.side) {
        const x = s.u * RX;
        const sy = Phaser.Math.Linear(this.arcY(y, x), this.arcY(yt, x), s.t);
        g.fillStyle(s.c ? pal.light : pal.shade, 0.85).fillEllipse(x, sy, s.w, 3);
      }
      y = yt;
    }
    this.topY = y;
    this.topFx.y = y;
    const top = this.layers[this.layers.length - 1];
    if (!top) return;
    const tc = this.topColor(top);
    g.fillStyle(tc, 1).fillEllipse(0, y, RX * 2, RY * 2);
    g.fillStyle(0xffffff, 0.16).fillEllipse(-RX * 0.1, y - RY * 0.12, RX * 1.6, RY * 1.3);
    if (top.id !== 'mayo') {
      const pal = COL[top.id];
      for (const s of top.top) {
        g.fillStyle(s.c ? pal.light : pal.shade, 0.9).fillEllipse(s.u * RX * 0.88, y + s.t * RY * 0.82, s.w, 3.5);
      }
    }
  }

  private addLayer(id: LayerId, instant = false): void {
    const side: Speck[] = [], top: Speck[] = [];
    if (id !== 'mayo') {
      for (let i = 0; i < 26; i++) side.push({ u: this.rng.realInRange(-0.94, 0.94), t: this.rng.realInRange(0.2, 0.8), c: this.rng.between(0, 1), w: this.rng.between(5, 9) });
      for (let i = 0; i < 40; i++) {
        const a = this.rng.realInRange(0, Math.PI * 2), r = Math.sqrt(this.rng.frac());
        top.push({ u: Math.cos(a) * r, t: Math.sin(a) * r, c: this.rng.between(0, 1), w: this.rng.between(6, 11) });
      }
    }
    const L: Layer = { id, grow: instant ? 1 : 0, side, top };
    this.layers.push(L);
    if (instant) { this.drawDish(); return; }
    this.tweens.add({ targets: L, grow: 1, duration: 520, ease: 'Back.easeOut', onUpdate: () => this.drawDish(), onComplete: () => this.drawDish() });
  }

  private buildCard(): void {
    const cw = 560, ch = 226;
    this.card = this.add.container(W / 2, -200).setDepth(30).setAngle(-1.2);
    const g = this.add.graphics();
    g.fillStyle(FOCAL.ink, 0.18).fillRoundedRect(-cw / 2 + 6, -ch / 2 + 8, cw, ch, 18);
    g.fillStyle(0xfffaf0, 1).fillRoundedRect(-cw / 2, -ch / 2, cw, ch, 18);
    // school graph paper ("в клеточку")
    g.lineStyle(1.5, 0x9fc0e6, 0.45);
    for (let x = -cw / 2 + 20; x < cw / 2; x += 20) g.lineBetween(x, -ch / 2 + 6, x, ch / 2 - 6);
    for (let y = -ch / 2 + 20; y < ch / 2; y += 20) g.lineBetween(-cw / 2 + 6, y, cw / 2 - 6, y);
    g.lineStyle(2.5, 0xe08a8a, 0.7).lineBetween(-cw / 2 + 44, -ch / 2 + 4, -cw / 2 + 44, ch / 2 - 4);
    // tape
    g.fillStyle(0xf2e3b8, 0.85).fillRect(-40, -ch / 2 - 12, 80, 26);
    this.card.add(g);
    const titleT = this.add.text(0, -ch / 2 + 30, this.tt('card'), {
      fontFamily: FONT_TITLE, fontSize: '40px', color: hex(FOCAL.beet),
    }).setOrigin(0.5);
    this.card.add(titleT);
    RECIPE.forEach((id, i) => {
      const col = i % 4, row = (i / 4) | 0;
      const ex = -201 + col * 134, ey = -24 + row * 92;
      const glow = this.add.graphics();
      glow.fillStyle(FOCAL.gold, 1).fillRoundedRect(-62, -36, 124, 86, 16);
      glow.setPosition(ex, ey).setAlpha(0);
      const icon = this.fitIcon(this.add.image(ex, ey - 6, ICON[id]), 66, 44);
      if (id === 'carrot') icon.setAngle(-70);
      const text = this.add.text(ex, ey + 31, `${i + 1}. ${this.tt('l_' + id)}`, {
        fontFamily: FONT_TITLE, fontSize: '23px', color: hex(0x2a3a66),
      }).setOrigin(0.5);
      const tick = this.add.text(ex + 40, ey - 18, '✓', {
        fontFamily: FONT_UI, fontSize: '40px', color: hex(FOCAL.pine), fontStyle: 'bold',
      }).setOrigin(0.5).setAlpha(0);
      this.card.add([glow, icon, text, tick]);
      this.entries.push({ glow, icon, tick, text });
    });
  }

  private cardCurrent(i: number): void {
    this.entries.forEach((e, k) => {
      this.tweens.killTweensOf(e.glow);
      e.glow.setAlpha(k === i ? 0.32 : 0);
    });
  }

  private cardDone(i: number): void {
    const e = this.entries[i];
    if (!e) return;
    e.icon.setAlpha(0.4); e.text.setAlpha(0.45);
    e.tick.setAlpha(1).setScale(0);
    this.tweens.add({ targets: e.tick, scale: 1, duration: 320, ease: 'Back.easeOut' });
  }

  private cardGlow(i: number): void {
    const e = this.entries[i];
    if (!e) return;
    this.tweens.killTweensOf(e.glow);
    e.glow.setAlpha(0.95);
    this.tweens.add({ targets: e.glow, alpha: 0.32, duration: 420, yoyo: true, repeat: 2, onComplete: () => e.glow.setAlpha(0.32) });
    this.rebase(e.icon);
    this.juice.pop(e.icon, 0.3);
  }

  private hintForNext(): void {
    const want = RECIPE[this.layerIdx];
    if (!want) return;
    this.setHint(want === 'mayo' ? this.tt('mayo') : this.tt('next', { what: this.tt('l_' + want) }));
  }

  private homeOf(id: ItemId | 'mayo'): Pt {
    const L = 96, R = W - 96, d = this.bowlGap();
    const map: Record<string, Pt> = {
      potato: { x: L, y: this.Py - d }, herring: { x: L, y: this.Py }, beet: { x: L, y: this.Py + d },
      carrot: { x: R, y: this.Py - d }, mayo: { x: R, y: this.Py - 6 }, onion: { x: R, y: this.Py + d },
    };
    return map[id];
  }

  private bowlGap(): number {
    return Math.round(Phaser.Math.Clamp((this.B - this.T) / 4.6, 148, 180));
  }

  private overDish(x: number, y: number): boolean {
    return Math.abs(x - W / 2) < 215 && y > this.Py - 240 && y < this.Py + 95;
  }

  private startLayers(): void {
    this.setStep('layers');
    this.setHint(this.tt('layers'));
    this.tweens.add({ targets: this.board, alpha: 0, scale: S * 0.8, duration: 350 });
    this.tweens.add({ targets: this.card, y: this.T - 2, duration: 650, ease: 'Back.easeOut' });
    this.dc.setVisible(true).setScale(0);
    this.tweens.add({ targets: this.dc, scale: 1, duration: 520, ease: 'Back.easeOut', delay: 150 });
    this.sfx('clink', { volume: 0.5 });
    this.drawDish();
    this.bowls.forEach((b) => {
      this.rebase(b.c);
      if (b.id === 'egg') {
        this.tweens.add({ targets: b.c, x: W + 140, duration: 500, ease: 'Cubic.easeIn' });
        return;
      }
      const h = this.homeOf(b.id);
      b.home = h;
      this.tweens.killTweensOf(b.c);
      this.tweens.add({ targets: b.c, x: h.x, y: h.y, scale: 1, duration: 700, ease: 'Cubic.easeInOut', delay: 100 + ROW.indexOf(b.id) * 60 });
    });
    const bh = this.homeOf('mayo');
    this.bottle.setPosition(W + 120, bh.y);
    this.tweens.add({ targets: this.bottle, x: bh.x, duration: 600, ease: 'Back.easeOut', delay: 400 });
    this.time.delayedCall(1250, () => this.enableLayerDrags());
  }

  private enableLayerDrags(): void {
    this.cardCurrent(0);
    this.bowls.forEach((b) => {
      if (b.id === 'egg') return;
      b.c.setInteractive({ useHandCursor: true });
      makeDraggable(this, b.c as unknown as DragObj, {
        liftY: 50,
        onPick: () => { this.sfx('tap', { volume: 0.5 }); },
        onDrop: (x, y) => {
          if (this.busy || !this.overDish(x, y)) { this.sfx('drop', { volume: 0.35 }); return false; }
          if (RECIPE[this.layerIdx] !== b.id) { this.wrongPick(b.c); return false; }
          this.pourBowl(b);
          return true;
        },
      });
    });
    makeDraggable(this, this.bottle, {
      liftY: 130,
      onPick: () => {
        this.sfx('tap', { volume: 0.5 });
        this.lastMayo = null;
        this.tweens.add({ targets: this.bottle, angle: 180, duration: 180 });
      },
      onMove: (x, y) => this.squeeze(x, y + 80),
      onDrop: (x, y) => {
        this.tweens.add({ targets: this.bottle, angle: 0, duration: 260 });
        this.lastMayo = null;
        if (this.busy) return false;
        if (RECIPE[this.layerIdx] === 'mayo') {
          const cov = this.coverage();
          if (cov >= 0.5) this.acceptMayo(cov);
          else if (cov > 0 || this.overDish(x, y)) this.setHint(this.tt('mayoMore'));
        } else if (this.overDish(x, y)) {
          this.wrongPick(this.bottle);
        } else this.sfx('drop', { volume: 0.35 });
        return false;
      },
    });
  }

  private wrongPick(obj: Phaser.GameObjects.Container | Phaser.GameObjects.Image): void {
    this.wrong++;
    this.sfx('wrong', { volume: 0.6 });
    this.time.delayedCall(60, () => this.juice.wobble(obj, 12));
    this.cardGlow(this.layerIdx);
    this.setHint(this.tt('wrong'));
    const at = this.layerIdx;
    this.time.delayedCall(2200, () => { if (this.layerIdx === at && this.step === 'layers') this.hintForNext(); });
  }

  private pourBowl(b: Bowl): void {
    this.busy = true;
    b.c.disableInteractive();
    const side = b.home.x < W / 2 ? -1 : 1;
    const topW = this.dc.y + this.topY;
    this.tweens.add({
      targets: b.c, x: W / 2 + side * 90, y: topW - 80, duration: 260, ease: 'Cubic.easeOut',
      onComplete: () => {
        this.tweens.add({
          targets: b.c, angle: -side * 112, duration: 300, ease: 'Sine.easeInOut',
          onComplete: () => {
            const pal = COL[b.id];
            this.sfx('squish', { volume: 0.8 });
            this.juice.puff(W / 2 + side * 30, topW - 10, pal.main, 10);
            this.juice.puff(W / 2 - side * 20, topW - 6, pal.light, 6);
            this.flyBits(W / 2 + side * 60, topW - 50, W / 2, topW, pal, 6, b.chunky);
            this.tweens.add({ targets: b, fill: 0, duration: 380, onUpdate: () => this.drawHeap(b) });
            this.addLayer(b.id as LayerId);
            this.time.delayedCall(260, () => this.sfx('thud', { volume: 0.35 }));
            this.tweens.add({ targets: this.dc, scaleY: 0.96, duration: 90, yoyo: true, delay: 200 });
            this.time.delayedCall(560, () => {
              this.tweens.add({ targets: b.c, angle: 0, x: b.home.x, y: b.home.y, alpha: 0.45, duration: 480, ease: 'Cubic.easeInOut' });
              this.advance();
            });
          },
        });
      },
    });
  }

  private resetCells(): void {
    this.cells = [];
    for (let i = 0; i < 7; i++) for (let j = 0; j < 4; j++) {
      const u = -0.86 + (i * 1.72) / 6, v = -0.72 + (j * 1.44) / 3;
      if (u * u + v * v <= 0.92) this.cells.push({ u, v, on: false });
    }
  }

  private coverage(): number {
    return this.cells.filter((c) => c.on).length / this.cells.length;
  }

  /** Draw a mayo "rope" (shade underneath, cream on top) along pts in g. */
  private rope(g: Phaser.GameObjects.Graphics, pts: Pt[], r: number, col: number = COL.mayo.main, shade: number = COL.mayo.shade): void {
    const dense: Pt[] = [];
    for (let i = 0; i < pts.length; i++) {
      if (i === 0) { dense.push(pts[0]); continue; }
      const a = pts[i - 1], b = pts[i], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 3));
      for (let k = 1; k <= n; k++) dense.push({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n });
    }
    g.fillStyle(shade, 1);
    for (const p of dense) g.fillCircle(p.x, p.y + r * 0.35, r + 1);
    g.fillStyle(col, 1);
    for (const p of dense) g.fillCircle(p.x, p.y, r);
    g.fillStyle(0xffffff, 0.8);
    for (let i = 0; i < dense.length; i += 3) g.fillCircle(dense[i].x - r * 0.3, dense[i].y - r * 0.35, r * 0.3);
  }

  private squeeze(wx: number, wy: number): void {
    if (this.busy || RECIPE[this.layerIdx] !== 'mayo') return;
    const l = this.toLocal(wx, wy);
    if (!this.inTop(l, 1.15)) { this.lastMayo = null; return; }
    const p = this.clampTop(l.x, l.y - this.topY, 0.95);
    this.rope(this.mayoG, this.lastMayo ? [this.lastMayo, p] : [p], 5);
    this.lastMayo = p;
    const u = p.x / RX, v = p.y / RY;
    for (const c of this.cells) if (Math.hypot(c.u - u, (c.v - v) * 0.8) < 0.34) c.on = true;
    if (this.time.now - this.lastSqueak > 150) {
      this.lastSqueak = this.time.now;
      this.sfx('squish', { volume: 0.2, pitch: 1.5 + this.rng.frac() * 0.2 });
    }
  }

  private acceptMayo(cov: number): void {
    this.busy = true;
    this.mayoCov.push(Math.min(1, cov));
    const final = this.layerIdx === RECIPE.length - 1;
    this.sfx('squish', { volume: 0.7 });
    this.juice.sparkle(W / 2, this.dc.y + this.topY, 0xfff4d6, 8);
    this.addLayer('mayo');
    if (!final) {
      this.tweens.add({ targets: this.mayoG, alpha: 0, duration: 400, onComplete: () => { this.mayoG.clear().setAlpha(1); } });
    }
    this.resetCells();
    this.time.delayedCall(560, () => this.advance());
  }

  private advance(): void {
    this.cardDone(this.layerIdx);
    this.layerIdx++;
    this.busy = false;
    this.sfx('pop', { pitch: 1 + this.layerIdx * 0.05, volume: 0.6 });
    if (this.layerIdx >= RECIPE.length) {
      this.cardCurrent(-1);
      this.time.delayedCall(500, () => this.startFinish());
      return;
    }
    this.cardCurrent(this.layerIdx);
    this.hintForNext();
  }

  // ───────────────────────── step 4: finish ─────────────────────────

  private zoomScale(): number { return 1.4; }

  private startFinish(): void {
    this.setStep('smooth');
    this.setHint(this.tt('smooth'));
    for (const o of [...[...this.bowls.values()].map((b) => b.c), this.bottle]) if (o.input) { this.input.setDraggable(o, false); o.disableInteractive(); }
    this.bowls.forEach((b) => { if (b.id !== 'egg') this.tweens.add({ targets: b.c, alpha: 0, duration: 400 }); });
    this.tweens.add({ targets: this.bottle, alpha: 0, duration: 400 });
    this.tweens.add({ targets: this.card, y: -260, duration: 500, ease: 'Cubic.easeIn' });
    const s = this.zoomScale();
    const mid = (this.T + this.B) / 2;
    const zy = Math.round(mid + 30 * s - 30);
    this.rebase(this.dc);
    this.tweens.add({
      targets: this.dc, scale: s, y: zy, duration: 700, ease: 'Cubic.easeInOut',
      onComplete: () => this.smoothStep(),
    });
  }

  private smoothStep(): void {
    const s = this.dc.scale;
    const spoon = this.add.image(W / 2 + 150, this.dc.y + this.topY * s - 40, 'shuba.spoon').setScale(S).setOrigin(0.5, 0.8).setAngle(28).setDepth(60);
    this.juice.pop(spoon, 0.2);
    const zone = this.topRectWorld(50);
    let acc = 0, lastSnd = 0;
    const onDown = (p: Phaser.Input.Pointer) => {
      if (p.x < zone.x || p.x > zone.x + zone.w || p.y < zone.y || p.y > zone.y + zone.h) return;
      spoon.setPosition(p.x, p.y + 20);
      this.sfx('scrape', { volume: 0.15 });
    };
    this.input.on('pointerdown', onDown);
    const off = swipe(this, zone, (seg) => {
      spoon.setPosition(seg.x1, seg.y1 + 20);
      spoon.setAngle(28 + Phaser.Math.Clamp(seg.dx, -12, 12));
      if (!this.inTop(this.toLocal(seg.x1, seg.y1), 1.25)) return;
      acc += seg.len;
      this.smoothP = Math.min(1, acc / 950);
      this.mayoG.setAlpha(1 - this.smoothP);
      this.glossG.setAlpha(this.smoothP);
      this.drawDish();
      if (this.time.now - lastSnd > 170) { lastSnd = this.time.now; this.sfx('scrape', { volume: 0.25, pitch: 0.9 + this.rng.frac() * 0.3 }); }
      if (this.smoothP >= 1) {
        off();
        this.input.off('pointerdown', onDown);
        this.mayoG.clear().setAlpha(1);
        this.tweens.add({ targets: spoon, alpha: 0, x: spoon.x + 160, duration: 400, onComplete: () => spoon.destroy() });
        const ty = this.dc.y + this.topY * s;
        this.juice.sparkle(W / 2 - 60, ty - 10, 0xffffff, 10);
        this.juice.sparkle(W / 2 + 70, ty + 8, FOCAL.gold, 8);
        this.sfx('sparkle', { volume: 0.6 });
        this.time.delayedCall(700, () => this.yolkStep());
      }
    });
  }

  private belowPlateY(): number {
    return Math.min(H - 95, this.dc.y + 88 * this.dc.scale + 70);
  }

  private yolkStep(): void {
    this.setStep('yolk');
    this.setHint(this.tt('yolk'));
    const b = this.bowls.get('egg')!;
    this.rebase(b.c);
    b.c.setAlpha(1).setScale(0.85).setAngle(0);
    const ex = W - 110, ey = this.belowPlateY();
    b.c.setPosition(W + 140, ey);
    this.tweens.add({ targets: b.c, x: ex, duration: 500, ease: 'Back.easeOut' });
    const zone = this.topRectWorld(70);
    let taps = 0;
    const TAPS = 5;
    const onDown = (p: Phaser.Input.Pointer) => {
      if (taps >= TAPS || p.x < zone.x || p.x > zone.x + zone.w || p.y < zone.y || p.y > zone.y + zone.h) return;
      taps++;
      const l = this.toLocal(p.x, p.y);
      const c = this.clampTop(l.x, l.y - this.topY, 0.78);
      for (let i = 0; i < 12; i++) {
        const q = this.clampTop(c.x + this.rng.between(-22, 22), c.y + this.rng.between(-8, 8), 0.92);
        const yolk = i % 4 !== 3;
        this.yolkG.fillStyle(yolk ? 0xd9a62a : 0xd8cdb4, 1).fillCircle(q.x + 0.6, q.y + 1, yolk ? 3.4 : 3);
        this.yolkG.fillStyle(yolk ? 0xf7c948 : 0xfbf7ec, 1).fillCircle(q.x, q.y, yolk ? 3 : 2.6);
      }
      this.juice.puff(p.x, p.y - 10, 0xf7c948, 6);
      this.sfx('grate', { volume: 0.25, pitch: 1.7 });
      this.sfx('pop', { volume: 0.3, pitch: 1.4 + taps * 0.05 });
      this.tweens.add({ targets: b.c, angle: -25, duration: 90, yoyo: true });
      b.fill = 1 - taps / TAPS;
      this.drawHeap(b);
      if (taps >= TAPS) {
        this.input.off('pointerdown', onDown);
        this.tweens.add({ targets: b.c, x: W + 140, duration: 500, delay: 300, ease: 'Cubic.easeIn' });
        this.time.delayedCall(600, () => this.dillStep());
      }
    };
    this.input.on('pointerdown', onDown);
  }

  private dillStep(): void {
    this.setStep('dill');
    this.setHint(this.tt('dill'));
    const y = this.belowPlateY();
    let placed = 0;
    const xs = [150, 330, 510];
    this.dill = xs.map((x, i) => {
      const d = this.add.image(x, y + (i === 1 ? 14 : 0), 'shuba.dill').setScale(0).setDepth(55).setAngle(-10 + i * 12);
      this.tweens.add({ targets: d, scale: S * 1.05, duration: 380, ease: 'Back.easeOut', delay: i * 90 });
      return d;
    });
    this.time.delayedCall(520, () => {
      this.dill.forEach((d) => {
        makeDraggable(this, d, {
          liftY: 40,
          onPick: () => this.sfx('tap', { volume: 0.5, pitch: 1.2 }),
          onDrop: (x, y2) => {
            const l = this.toLocal(x, y2);
            if (!this.inTop(l, 0.95)) { this.sfx('drop', { volume: 0.3 }); return false; }
            d.disableInteractive();
            this.input.setDraggable(d, false);
            placed++;
            this.sfx('pop', { pitch: 1.1 + placed * 0.08 });
            this.rebase(d);
            this.tweens.add({ targets: d, scale: S * 0.85, angle: this.rng.between(-30, 30), duration: 260, ease: 'Back.easeOut' });
            this.juice.sparkle(x, y2, FOCAL.pineLight, 6);
            if (placed >= 3) this.time.delayedCall(500, () => this.snowStep());
            return true;
          },
        });
      });
    });
  }

  private snowStep(): void {
    this.setStep('snow');
    this.setHint(this.tt('snow'));
    // dashed guide: 3 lines through the center (squashed by perspective)
    const g = this.guideG;
    g.clear();
    for (let k = 0; k < 3; k++) {
      const a = (k * Math.PI) / 3 + Math.PI / 2;
      const dx = Math.cos(a) * RX * 0.55, dy = Math.sin(a) * RY * 0.8;
      for (let t = -1; t < 1; t += 0.16) {
        g.fillStyle(0xffffff, 0.75).fillCircle(dx * t, dy * t, 2.6);
      }
    }
    g.setAlpha(0);
    this.tweens.add({ targets: g, alpha: 1, duration: 400 });
    let strokes = 0;
    const zone = this.topRectWorld(60);
    let started = false;
    drawPath(this, zone, (pts) => {
      started = false;
      this.curG.clear();
      const loc = pts.map((p) => { const l = this.toLocal(p.x, p.y); return this.clampTop(l.x, l.y - this.topY, 0.92); });
      let len = 0;
      for (let i = 1; i < loc.length; i++) len += Math.hypot(loc[i].x - loc[i - 1].x, loc[i].y - loc[i - 1].y);
      if (len < 28 || strokes >= 3) return;
      strokes++;
      this.rope(this.snowG, loc, 4.6, 0xfffdf6, 0xc77396);
      const mid = pts[(pts.length / 2) | 0];
      this.juice.sparkle(mid.x, mid.y, 0xffffff, 6);
      this.sfx('magic', { volume: 0.3, pitch: 1 + strokes * 0.1 });
      if (strokes >= 3) {
        this.tweens.add({ targets: g, alpha: 0, duration: 300 });
        const ty = this.dc.y + this.topY * this.dc.scale;
        this.time.delayedCall(250, () => { this.juice.sparkle(W / 2, ty, 0xffffff, 16); this.sfx('chime', { volume: 0.5 }); });
        this.time.delayedCall(1000, () => this.cutStep());
      }
    }, (pts) => {
      if (strokes >= 3) return;
      if (!started) { started = true; this.sfx('squish', { volume: 0.2, pitch: 1.6 }); }
      const loc = pts.map((p) => { const l = this.toLocal(p.x, p.y); return this.clampTop(l.x, l.y - this.topY, 0.92); });
      this.curG.clear();
      this.rope(this.curG, loc, 4.6, 0xfffdf6, 0xc77396);
    }, 5);
  }

  // ───────────────────────── step 5: cut & reveal ─────────────────────────

  private cutStep(): void {
    this.setStep('cut');
    this.setHint(this.tt('cut'));
    const s = this.dc.scale;
    const cutLX = 52;
    const kx = this.dc.x + cutLX * s;
    const topW = this.dc.y + this.topY * s;
    const endY = this.dc.y + (this.arcY(BASE_Y, cutLX) - 6) * s;
    const startY = topW - RY * s - 20;
    const knife = this.add.image(kx, startY - 60, 'shuba.knife').setScale(S * 0.95).setOrigin(0.03, 0.62).setAngle(-90).setDepth(70).setAlpha(0);
    this.knife = knife;
    this.tweens.add({ targets: knife, alpha: 1, y: startY, duration: 420, ease: 'Back.easeOut' });
    const dist = endY - startY;
    let prog = 0, lastSnd = 0, done = false;
    const zone: Rect = { x: kx - 140, y: startY - 300, w: 280, h: endY - startY + 420 };
    const onDown = (p: Phaser.Input.Pointer) => {
      if (done || p.x < zone.x || p.x > zone.x + zone.w || p.y < zone.y || p.y > zone.y + zone.h) return;
      this.tweens.add({ targets: knife, x: kx + 4, duration: 60, yoyo: true });
      this.sfx('scrape', { volume: 0.15, pitch: 1.3 });
    };
    this.input.on('pointerdown', onDown);
    const off = swipe(this, zone, (seg) => {
      if (done || seg.dy <= 0) return;
      prog = Math.min(1, prog + seg.dy / dist);
      knife.y = startY + prog * dist;
      if (this.time.now - lastSnd > 140) { lastSnd = this.time.now; this.sfx('peel', { volume: 0.3, pitch: 0.8 }); }
      if (prog >= 1) {
        done = true;
        off();
        this.input.off('pointerdown', onDown);
        this.sfx('chop', { volume: 0.8 });
        this.tweens.add({ targets: knife, y: startY - 120, x: kx + 120, alpha: 0, angle: -70, duration: 520, delay: 200, ease: 'Cubic.easeIn' });
        this.time.delayedCall(300, () => this.reveal(cutLX));
      }
    });
  }

  /** Draw a front-facing slice block (front face with stripes, side face, garnished top). Origin = bottom center of the front face. */
  private drawSlice(g: Phaser.GameObjects.Graphics, w: number, k: number): void {
    const d = 16, rise = 11; // side face depth
    let y = 0;
    const rnd = new Phaser.Math.RandomDataGenerator(['slice']);
    g.fillStyle(FOCAL.ink, 0.15).fillEllipse(d / 2, 4, w + d + 30, 18);
    for (const L of this.layers) {
      const pal = L.id === 'mayo' ? COL.mayo : COL[L.id];
      const h = THICK[L.id] * k;
      const yt = y - h;
      g.fillStyle(pal.main, 1).fillRect(-w / 2, yt, w, h + 0.5);
      // side face (parallelogram)
      g.fillStyle(pal.shade, 1).fillPoints([
        { x: w / 2, y: y }, { x: w / 2 + d, y: y - rise }, { x: w / 2 + d, y: yt - rise }, { x: w / 2, y: yt },
      ] as Phaser.Math.Vector2[], true);
      if (L.id !== 'mayo') {
        const n = Math.round(w / 7);
        for (let i = 0; i < n; i++) {
          g.fillStyle(rnd.frac() < 0.5 ? pal.light : pal.shade, 0.9)
            .fillEllipse(rnd.realInRange(-w / 2 + 4, w / 2 - 4), rnd.realInRange(yt + 3, y - 3), rnd.between(5, 9), 3);
        }
      } else {
        g.fillStyle(0xffffff, 0.6).fillRect(-w / 2 + 4, yt + 2, w * 0.5, 2);
      }
      y = yt;
    }
    // top face
    const tc = lerpColor(COL.mayo.main, TOP_PINK, this.smoothP);
    g.fillStyle(tc, 1).fillPoints([
      { x: -w / 2, y }, { x: w / 2, y }, { x: w / 2 + d, y: y - rise }, { x: -w / 2 + d, y: y - rise },
    ] as Phaser.Math.Vector2[], true);
    for (let i = 0; i < 9; i++) {
      g.fillStyle(0xf7c948, 1).fillCircle(rnd.realInRange(-w / 2 + 8, w / 2 + 4), y - rnd.realInRange(1, rise - 2), 2.6);
    }
    g.fillStyle(0x4f9a52, 1).fillRect(-6, y - 8, 12, 3).fillRect(2, y - 10, 3, 6);
    // highlight on the front face edge
    g.fillStyle(0xffffff, 0.25).fillRect(-w / 2, y, 5, -y);
  }

  private reveal(cutLX: number): void {
    const s = this.dc.scale;
    const w = 66;
    const x0 = cutLX - w / 2 + 6, x1 = cutLX + w / 2 + 6;
    // exposed cut face on the dish (recessed stripes)
    const g = this.cutG;
    g.clear();
    const rec = 4;
    g.fillStyle(0xeef2fa, 1);
    {
      const pts: Pt[] = [];
      for (let i = 0; i <= 12; i++) { const x = x0 + ((x1 - x0) * i) / 12; pts.push({ x, y: this.arcY(BASE_Y, x) + 2 }); }
      for (let i = 12; i >= 0; i--) { const x = x0 + ((x1 - x0) * i) / 12; pts.push({ x, y: this.arcY(this.topY, x) - 1 }); }
      g.fillPoints(pts as Phaser.Math.Vector2[], true);
    }
    let y = this.arcY(BASE_Y, (x0 + x1) / 2) - 2;
    for (const L of this.layers) {
      const pal = L.id === 'mayo' ? COL.mayo : COL[L.id];
      const h = THICK[L.id];
      g.fillStyle(pal.main, 1).fillRect(x0 + 4, y - rec - h, x1 - x0 - 8, h + 0.5);
      g.fillStyle(pal.shade, 0.9).fillRect(x1 - 10, y - rec - h, 6, h + 0.5);
      g.fillStyle(0xffffff, 0.18).fillRect(x0 + 4, y - rec - h, 4, h + 0.5);
      y -= h;
    }
    g.fillStyle(lerpColor(COL.mayo.main, TOP_PINK, this.smoothP), 1).fillEllipse((x0 + x1) / 2, y - rec, x1 - x0 - 8, 8);

    // the slice itself, lifted out and set in front
    const sx = this.dc.x + cutLX * s, sy = this.dc.y + this.arcY(BASE_Y, cutLX) * s;
    const slice = this.add.container(sx, sy).setDepth(80).setScale(s);
    const sg = this.add.graphics();
    this.drawSlice(sg, w, 1);
    slice.add(sg);
    const tx = Math.min(W - 150, sx + 110), ty = this.belowPlateY() + 40;
    const saucer = this.add.image(tx + 8, ty + 6, 'shuba.plate').setScale(S * 0.5).setDepth(75).setAlpha(0);
    this.tweens.add({ targets: saucer, alpha: 1, duration: 300 });
    this.juice.arcTo(slice, tx, ty, 90, 700, () => {
      this.sfx('thud', { volume: 0.4 });
      this.juice.sparkle(tx, ty - 60, FOCAL.gold, 14);
      this.juice.sparkle(tx, ty - 30, 0xffffff, 10);
      this.sfx('sparkle', { volume: 0.7 });
      this.time.delayedCall(250, () => this.sfx('chime', { volume: 0.5 }));
      this.setHint(this.tt('reveal'));
      this.setStep('done');
      this.time.delayedCall(2600, () => this.finish());
    });
    this.tweens.add({ targets: slice, scale: s * 1.25, duration: 700, ease: 'Sine.easeInOut' });
  }

  private finish(): void {
    const order = Math.max(0.4, 1 - 0.15 * this.wrong);
    const covs = this.mayoCov.length ? this.mayoCov : [1];
    const mayo = covs.reduce((a, c) => a + Math.min(1, c / 0.85), 0) / covs.length;
    const quality = Phaser.Math.Clamp(0.1 + 0.55 * order + 0.35 * mayo, 0, 1);
    this.complete({ quality }, { servedOn: dayKey() });
  }

  // ───────────────────────── dev jumps (?shuba=chop|layers|finish) ─────────────────────────

  private jumpTo(to: 'chop' | 'layers' | 'finish'): void {
    const filled = to === 'chop' ? GRATE : ROW;
    for (const id of filled) {
      const slot = this.rowSlot(id);
      const b = this.makeBowl(id, slot.x, slot.y);
      b.fill = 1; this.drawHeap(b);
      b.c.setScale(0.62);
    }
    if (to === 'chop') {
      this.grater.setVisible(false);
      (this.children.getByName('graterShadow') as Phaser.GameObjects.Ellipse).setVisible(false);
      this.board.setAlpha(1);
      this.startChop(0);
      return;
    }
    this.grater.setVisible(false);
    (this.children.getByName('graterShadow') as Phaser.GameObjects.Ellipse).setVisible(false);
    if (to === 'layers') { this.startLayers(); return; }
    this.dc.setVisible(true);
    for (const id of RECIPE) this.addLayer(id, true);
    this.rope(this.mayoG, [{ x: -90, y: -10 }, { x: 80, y: -20 }, { x: -60, y: 10 }, { x: 90, y: 14 }], 5);
    this.mayoCov = [1, 1, 1];
    this.layerIdx = RECIPE.length;
    this.bowls.forEach((b) => { if (b.id !== 'egg') b.c.setVisible(false); else b.c.setX(W + 140); });
    this.startFinish();
  }
}
