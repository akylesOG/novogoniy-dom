import Phaser from 'phaser';
import { ChoreScene } from '../../core/ChoreScene';
import { audio } from '../../core/audio';
import { dayKey } from '../../core/clock';
import { drawPath, makeDraggable, swipe, type Pt, type Rect } from '../../core/input';
import { store } from '../../core/save';
import { FOCAL, FONT_TITLE, FONT_UI, H, W, hex, lerpColor } from '../../core/style';
import { pill, type Pill } from '../../core/ui';
import { addKitchen, kitchenLook, polishTextures } from '../_shared/kitchen';
import { Granny, showRecipe } from '../olivier/cook';
import { bakeShubaArt, CARD, METER_W } from './art';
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
 * recipe card → grate on the box grater (mind the knuckles!) → chop herring/onion → stack the layers by the card, spreading
 * each one evenly → smooth the top, sprinkle egg, dill, draw a mayo snowflake → cut: the cross-section shows what was
 * really built (wrong order, hills, thin mayo included) and Grandma comments on it.
 * All SVGs are loaded at 2× and displayed at 0.5× (see `S`).
 */

type ItemId = 'potato' | 'carrot' | 'beet' | 'egg' | 'herring' | 'onion' | 'apple';
type LayerId = ItemId | 'mayo';

interface Pal { main: number; shade: number; light: number }
const COL: Record<ItemId | 'mayo', Pal> = {
  potato: { main: 0xf3d58a, shade: 0xd6b05e, light: 0xfff0bd },
  carrot: { main: 0xf28c28, shade: 0xc9661a, light: 0xffb35c },
  beet: { main: FOCAL.beet, shade: 0x76203f, light: 0xc45282 },
  egg: { main: 0xfbf7ec, shade: 0xe2d7bd, light: 0xf7c948 },
  apple: { main: 0xf0ecc0, shade: 0xc8cc84, light: 0xfffde2 },
  herring: { main: 0xd89a96, shade: 0xb06a68, light: 0xb9c6d6 },
  onion: { main: 0xf3ecf6, shade: 0xd2bde0, light: 0xffffff },
  mayo: { main: FOCAL.mayo, shade: 0xe8d6a8, light: 0xffffff },
};

const RECIPE: LayerId[] = ['herring', 'onion', 'potato', 'mayo', 'carrot', 'mayo', 'egg', 'mayo', 'beet', 'mayo'];
const THICK: Record<LayerId, number> = { herring: 16, onion: 10, potato: 20, mayo: 7, carrot: 16, beet: 20, egg: 14, apple: 12 };
const CHOP: ItemId[] = ['herring', 'onion'];
/** Shred "ticks" per vegetable and how far it must slide along the blades (units). */
const STROKES = 12;
const NEED_TRAVEL = 1900;
/** Columns of a layer's height profile. */
const COLS = 15;
/** Replays (timesDone > 0) rotate through Grandma's special requests. */
const VARIANTS = ['classic', 'ruby', 'apple', 'tree'] as const;
type Variant = (typeof VARIANTS)[number];
const CUTS = 6;
const TOP_PINK = 0xe59bba;

/** Display scale for SVGs loaded at 2×. */
const S = 0.5;

// dish geometry (local to the dish container; plate center = 0,0)
const RX = 132;
const RY = 40;
const BASE_Y = 0;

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
interface Layer { id: LayerId; grow: number; side: Speck[]; top: Speck[]; prof: number[]; ok: boolean }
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
  private evens: number[] = [];
  private mistakes = 0;
  private fingers = 0;
  private verdictKey = '';

  // variant & flow
  private variant: Variant = 'classic';
  private recipe: LayerId[] = RECIPE;
  private grateList: ItemId[] = [];
  private row: ItemId[] = [];
  private used: ('' | 'ok' | 'bad' | 'skip')[] = [];
  private insist = '';
  private finishing = false;
  private fast = false;
  private sub = '';
  private startAt = { x: 0, y: 0 };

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
    this.evens = []; this.mistakes = 0; this.fingers = 0; this.verdictKey = ''; this.insist = ''; this.finishing = false; this.sub = ''; this.knife = undefined;
    const q = new URLSearchParams(location.search);
    this.fast = q.get('shubaFast') === '1';
    const done = store.chore('shuba').timesDone;
    this.variant = VARIANTS.find((v) => v === q.get('shubaVar')) ?? (done > 0 ? VARIANTS[1 + ((done - 1) % (VARIANTS.length - 1))] : 'classic');
    const apple = this.variant === 'apple';
    this.recipe = [...RECIPE];
    if (apple) this.recipe.splice(5, 0, 'apple');
    this.grateList = apple ? ['potato', 'carrot', 'egg', 'apple', 'beet'] : ['potato', 'carrot', 'egg', 'beet'];
    this.row = [...this.grateList, ...CHOP];
    this.used = this.recipe.map(() => '');
    this.topY = BASE_Y; this.lastMayo = null; this.lastSqueak = 0;
    this.rng = new Phaser.Math.RandomDataGenerator(['shuba']);

    polishTextures(this, ['beet', 'board', 'carrot', 'dill', 'egg', 'grater', 'herring', 'knife', 'mayo', 'onion', 'potato', 'spoon'].map((k) => `shuba.${k}`), { relief: true });
    polishTextures(this, ['bowl', 'plate'].map((k) => `shuba.${k}`));
    bakeShubaArt(this);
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

    const jump = q.get('shuba');
    if (jump === 'chop' || jump === 'layers' || jump === 'finish' || jump === 'mess') this.jumpTo(jump);
    else this.startRecipe();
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
      layer: this.layerIdx, want: this.recipe[this.layerIdx], busy: this.busy, sub: this.sub, variant: this.variant, start: this.startAt,
      wrong: this.wrong, mayoCov: this.mayoCov, evens: this.evens, mistakes: this.mistakes, fingers: this.fingers, verdict: this.verdictKey,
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
    const i = this.row.indexOf(id);
    return { x: 72 + i * (575 / (this.row.length - 1)), y: Math.min(this.B + 8, H - 80) };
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

  // ───────────────────────── step 0: recipe ─────────────────────────

  private startRecipe(): void {
    this.setStep('recipe');
    const row = (k: string, text: string) => ({ icon: `shuba.${k}`, text: this.tt(text) });
    const rows = [row('grater', 'r_grate'), row('knife', 'r_chop'), row('plate', 'r_layers'), row('mayo', 'r_mayo'), row('spoon', 'r_even')];
    if (this.variant === 'apple') rows.splice(2, 0, row('apple', 'r_apple'));
    this.grater.setVisible(false);
    this.startAt = showRecipe(this, H * 0.53, {
      title: this.tt('title'), rows, button: this.tt('go'),
      note: this.variant === 'classic' ? undefined : this.tt(`req_${this.variant}`),
    }, () => { this.grater.setVisible(true); this.juice.pop(this.grater, 0.05); this.startGrate(0); });
  }

  // ───────────────────────── step 1: grate ─────────────────────────

  private startGrate(i: number): void {
    const id = this.grateList[i];
    this.setStep('grate:' + id);
    const hint = this.tt('grate_' + id);
    this.setHint(hint);
    const pal = COL[id];
    const bx = this.gx + 225, by = this.gy + 118;
    const b = this.makeBowl(id, W + 120, by);
    this.tweens.add({ targets: b.c, x: bx, duration: 520, ease: 'Back.easeOut' });

    const faceX = this.gx - 8;
    const yTop = this.gy - 96, yBot = this.gy + 92;
    const veg = this.add.image(-120, this.gy, `shuba.${id}`).setDepth(30);
    const base = S * (id === 'carrot' ? 1 : 0.9);
    veg.setScale(base).setAngle(id === 'carrot' ? -18 : 0);
    const hand = this.add.image(-120, this.gy - 200, 'shuba.hand').setOrigin(0.5, 0.86).setScale(S * 1.05).setDepth(31);
    const glow = this.add.image(faceX, this.gy, 'glow').setTint(0xff8a3c).setBlendMode('ADD').setScale(1.1, 3).setAlpha(0).setDepth(32);
    let busy = true, travel = 0, ticks = 0, lastWarn = -9999, lastT = 0, fastLen = 0, fastT = 0, jolt = 0;
    const need = this.fast ? 420 : NEED_TRAVEL;
    const TICK = need / STROKES;
    const place = () => {
      const p = Math.min(1, travel / need);
      hand.setPosition(veg.x + 4 + jolt, veg.y - veg.displayHeight * (0.42 - 0.2 * p) - jolt * 0.6);
    };
    this.tweens.add({ targets: hand, y: this.gy - 90, duration: 520, onUpdate: () => { hand.x = veg.x + 4; }, onComplete: place });
    this.juice.arcTo(veg, faceX, this.gy - 20, 120, 520, () => { busy = false; });

    const zone: Rect = { x: this.gx - 230, y: this.gy - 260, w: 460, h: 520 };
    const inZone = (p: Phaser.Input.Pointer) => p.x >= zone.x && p.x <= zone.x + zone.w && p.y >= zone.y && p.y <= zone.y + zone.h;
    const onDown = (p: Phaser.Input.Pointer) => {
      lastT = performance.now(); fastLen = 0; fastT = 0;
      if (busy || !inZone(p)) return;
      this.sfx('grate', { volume: 0.12, pitch: 1.3 });
      this.tweens.add({ targets: veg, x: faceX + 4, duration: 60, yoyo: true });
    };
    this.input.on('pointerdown', onDown);

    /** Knuckles near the sharp edge: a soft "careful!", the hand pulls back, the stroke does not count. */
    const warn = (side: number, key: string) => {
      const now = this.time.now;
      if (now - lastWarn < 1500) return;
      lastWarn = now;
      this.fingers++;
      this.sfx('wrong', { volume: 0.6 });
      this.setHint(this.tt(key));
      glow.setPosition(faceX + side * 74, veg.y + 20).setAlpha(0.85);
      this.tweens.killTweensOf(glow);
      this.tweens.add({ targets: glow, alpha: 0, duration: 900 });
      const j = { k: 22 * (side || 1) * -1 };
      this.tweens.add({ targets: j, k: 0, duration: 500, ease: 'Elastic.easeOut', onUpdate: () => { jolt = j.k; place(); } });
      this.time.delayedCall(1700, () => { if (this.step === 'grate:' + id && this.time.now - lastWarn >= 1600) this.setHint(hint); });
    };
    const tick = () => {
      ticks++;
      const p = Math.min(1, ticks / STROKES);
      this.sfx('grate', { pitch: 0.9 + this.rng.frac() * 0.25, volume: 0.9 });
      veg.setScale(base * (1 - 0.6 * p), base * (1 - 0.6 * p));
      const outY = this.gy + 160;
      this.juice.puff(this.gx + 20, outY, ticks % 2 ? pal.main : pal.light, 4);
      this.flyBits(this.gx + 30, outY, b.c.x, b.c.y - 18, pal, 3, false);
      b.fill = p;
      this.drawHeap(b);
      this.tweens.add({ targets: b.c, scaleY: 0.96, duration: 70, yoyo: true });
      if (id === 'beet' && this.stains < 6 && ticks % 3 === 1) this.addStain();
      if (ticks === Math.floor(STROKES * 0.7)) this.setHint(this.tt('grate_small'));
      if (ticks < STROKES) return;
      offSwipe();
      this.input.off('pointerdown', onDown);
      busy = true;
      this.tweens.add({ targets: hand, x: -160, y: '-=120', duration: 420, ease: 'Cubic.easeIn', onComplete: () => { hand.destroy(); glow.destroy(); } });
      this.tweens.add({ targets: veg, scale: 0, alpha: 0, duration: 260, ease: 'Back.easeIn', onComplete: () => veg.destroy() });
      this.juice.puff(faceX, veg.y, pal.main, 10);
      this.sfx('pop', { pitch: 1.2 });
      this.time.delayedCall(260, () => { this.juice.sparkle(b.c.x, b.c.y - 40, FOCAL.gold, 8); this.sfx('sparkle', { volume: 0.4 }); });
      this.time.delayedCall(650, () => {
        this.sendToRow(b);
        this.time.delayedCall(350, () => (i + 1 < this.grateList.length ? this.startGrate(i + 1) : this.startChop(0)));
      });
    };
    const offSwipe = swipe(this, zone, (seg) => {
      if (busy) return;
      const now = performance.now();
      fastLen += seg.len; fastT += now - lastT; lastT = now;
      if (Math.abs(seg.x1 - faceX) > 104) { warn(Math.sign(seg.x1 - faceX), 'fingers'); return; }
      if (fastT > 90) {
        const v = fastLen / fastT;
        fastLen = 0; fastT = 0;
        if (!this.fast && ticks > STROKES * 0.7 && v > 2.9) { warn(0, 'fingersSlow'); return; }
      }
      // only real sliding along the blades grates → you have to go back and forth
      const y0 = veg.y;
      veg.y = Phaser.Math.Clamp(veg.y + seg.dy, yTop, yBot);
      travel += Math.abs(veg.y - y0);
      place();
      while (travel >= TICK * (ticks + 1) - 0.01 && ticks < STROKES) tick();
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

  /** Height of layer L at u (−1…1 across the dish), design units. */
  private hAt(L: Layer, u: number): number {
    const f = Phaser.Math.Clamp((u + 1) / 2, 0, 1) * (COLS - 1), i = Math.min(COLS - 2, Math.floor(f));
    return THICK[L.id] * L.grow * Phaser.Math.Linear(L.prof[i], L.prof[i + 1], f - i);
  }

  private topColor(L: Layer): number {
    if (L.id !== 'mayo' || !this.finishing) return COL[L.id].main;
    return lerpColor(COL.mayo.main, TOP_PINK, this.smoothP);
  }

  private drawDish(): void {
    const g = this.dishG;
    g.clear();
    if (this.layers.length) g.fillStyle(FOCAL.ink, 0.13).fillEllipse(8, BASE_Y + 10, RX * 2 + 26, RY * 2 + 16);
    const M = 24;
    const us = Array.from({ length: M + 1 }, (_, i) => -1 + (2 * i) / M);
    const arc = us.map((u) => RY * Math.sqrt(Math.max(0, 1 - u * u)));
    let low = us.map(() => BASE_Y);
    const strip = (a: number[], b: number[], i0: number, i1: number, col: number, alpha = 1) => {
      const pts: Pt[] = [];
      for (let i = i0; i <= i1; i++) pts.push({ x: us[i] * RX, y: a[i] + arc[i] });
      for (let i = i1; i >= i0; i--) pts.push({ x: us[i] * RX, y: b[i] + arc[i] });
      g.fillStyle(col, alpha).fillPoints(pts as Phaser.Math.Vector2[], true);
    };
    for (const L of this.layers) {
      if (L.grow <= 0.02) continue;
      const pal = COL[L.id];
      const high = us.map((u, i) => low[i] - this.hAt(L, u));
      strip(low, high, 0, M, pal.main);
      strip(low, high, 17, M, pal.shade, 0.55);
      strip(low, high, 2, 5, pal.light, 0.4);
      for (const s of L.side) {
        const i = Math.round(((s.u + 1) / 2) * M);
        g.fillStyle(s.c ? pal.light : pal.shade, 0.85).fillRect(us[i] * RX - s.w / 2, Phaser.Math.Linear(low[i], high[i], s.t) + arc[i] - 1.5, s.w, 3);
      }
      low = high;
    }
    this.topY = low.reduce((a, b) => a + b, 0) / low.length;
    this.topFx.y = this.topY;
    const top = this.layers[this.layers.length - 1];
    if (!top) return;
    // top surface: bumpy when the layers are not spread evenly
    const pts: Pt[] = [];
    for (let i = 0; i <= M; i++) pts.push({ x: us[i] * RX, y: low[i] + arc[i] });
    for (let i = M; i >= 0; i--) pts.push({ x: us[i] * RX, y: low[i] - arc[i] });
    const pal = COL[top.id];
    g.fillStyle(this.topColor(top), 1).fillPoints(pts as Phaser.Math.Vector2[], true);
    for (let i = 1; i < M; i++) { // light on the hills, shade in the hollows
      const d = this.topY - low[i];
      if (Math.abs(d) > 2) g.fillStyle(d > 0 ? 0xffffff : 0x5a2c3c, Math.min(0.32, Math.abs(d) * 0.018)).fillRect(us[i] * RX - RX / M, low[i] - arc[i] * 0.9, (RX * 2) / M, arc[i] * 1.8);
    }
    g.fillStyle(0xffffff, 0.14).fillEllipse(-RX * 0.1, this.topY - RY * 0.12, RX * 1.5, RY * 1.2);
    if (top.id !== 'mayo') {
      for (const s of top.top) {
        const i = Math.round(((s.u * 0.88 + 1) / 2) * M);
        g.fillStyle(s.c ? pal.light : pal.shade, 0.9).fillRect(s.u * RX * 0.88 - s.w / 2, low[i] + s.t * RY * 0.82, s.w, 3.2);
      }
    }
  }

  private addLayer(id: LayerId, instant = false, prof?: number[], ok = true): Layer {
    const side: Speck[] = [], top: Speck[] = [];
    if (id !== 'mayo') {
      for (let i = 0; i < 26; i++) side.push({ u: this.rng.realInRange(-0.94, 0.94), t: this.rng.realInRange(0.2, 0.8), c: this.rng.between(0, 1), w: this.rng.between(5, 9) });
      for (let i = 0; i < 46; i++) {
        const a = this.rng.realInRange(0, Math.PI * 2), r = Math.sqrt(this.rng.frac());
        top.push({ u: Math.cos(a) * r, t: Math.sin(a) * r, c: this.rng.between(0, 1), w: this.rng.between(6, 11) });
      }
    }
    const L: Layer = { id, grow: instant ? 1 : 0, side, top, prof: prof ?? new Array(COLS).fill(1), ok };
    this.layers.push(L);
    if (instant) { this.drawDish(); return L; }
    this.tweens.add({ targets: L, grow: 1, duration: 520, ease: 'Back.easeOut', onUpdate: () => this.drawDish(), onComplete: () => this.drawDish() });
    return L;
  }

  /** A heap dumped slightly off-centre: that is what the spoon has to even out. */
  private lump(): number[] {
    const off = this.rng.realInRange(-0.35, 0.35);
    const p = Array.from({ length: COLS }, (_, i) => { const u = -1 + (2 * i) / (COLS - 1); return 0.3 + 2.1 * Math.exp(-(((u - off) / 0.4) ** 2)) + this.rng.realInRange(-0.1, 0.1); });
    const m = p.reduce((a, b) => a + b, 0) / COLS;
    return p.map((v) => v / m);
  }

  /** 0…1: how flat a layer is. */
  private evenness(p: number[]): number {
    return Phaser.Math.Clamp(1 - Math.sqrt(p.reduce((a, v) => a + (v - 1) ** 2, 0) / p.length) * 1.15, 0, 1);
  }

  /** The dish comes closer, the spoon pushes the heap from the hills into the hollows. */
  private spreadStep(L: Layer, onDone: () => void): void {
    this.sub = 'spread';
    this.setHint(this.tt('spread', { what: this.tt('l_' + L.id) }));
    const my = this.rows.bottom - 14, mx = 232;
    const meter = this.add.image(mx, my, 'shuba.meter').setScale(S).setDepth(90);
    const x0 = mx - METER_W / 2 + 6, span = METER_W - 12;
    let shown = this.evenness(L.prof);
    const mark = this.add.image(x0 + span * shown, my, 'shuba.mark').setScale(S).setDepth(91);
    const cap = this.add.text(mx, my - 44, this.tt('even'), { fontFamily: FONT_UI, fontSize: '25px', fontStyle: 'bold', color: hex(FOCAL.snow), stroke: hex(FOCAL.woodDark), strokeThickness: 6 }).setOrigin(0.5).setDepth(91);
    this.dc.setDepth(42);
    this.rebase(this.dc);
    this.tweens.killTweensOf(this.dc);
    this.tweens.add({ targets: this.dc, scale: 1.3, duration: 300, ease: 'Cubic.easeOut' });
    const spoon = this.add.image(W / 2 + 150, this.dc.y + this.topY * 1.3 - 30, 'shuba.spoon').setScale(S).setOrigin(0.5, 0.8).setAngle(28).setDepth(60);
    this.juice.pop(spoon, 0.2);
    let finished = false, lastSnd = 0, btn: Pill | undefined;
    const power = this.fast ? 0.9 : 0.24;
    const finish = () => {
      if (finished) return;
      finished = true;
      off();
      const e = this.evenness(L.prof);
      this.evens.push(e);
      this.sub = '';
      if (e > 0.85) { this.sfx('sparkle', { volume: 0.6 }); this.juice.sparkle(W / 2, this.dc.y + this.topY * 1.3, FOCAL.gold, 10); this.juice.floatText(W / 2, this.dc.y + this.topY * 1.3 - 50, this.tt('smoothOk'), FOCAL.gold); } else this.sfx('pop');
      btn?.disableInteractive();
      this.tweens.add({ targets: [meter, mark, cap, spoon, ...(btn ? [btn] : [])], alpha: 0, duration: 260, onComplete: () => { meter.destroy(); mark.destroy(); cap.destroy(); spoon.destroy(); btn?.destroy(); } });
      this.tweens.add({ targets: this.dc, scale: 1, duration: 300, ease: 'Cubic.easeInOut', onComplete: () => { this.dc.setDepth(10); onDone(); } });
    };
    const off = swipe(this, { x: 0, y: this.T - 60, w: W, h: H - this.T }, (seg) => {
      if (finished) return;
      const a = this.toLocal(seg.x0, seg.y0), b = this.toLocal(seg.x1, seg.y1);
      if (seg.y1 < my - 60) spoon.setPosition(seg.x1, seg.y1 + 20).setAngle(28 + Phaser.Math.Clamp(seg.dx, -14, 14));
      if (Math.abs(b.x) > RX * 1.3 || Math.abs(b.y - this.topY) > RY * 2) return;
      const p = L.prof, dir = Math.sign(b.x - a.x) || 1;
      const steps = Math.max(1, Math.ceil(Math.abs(b.x - a.x) / 18)), k = Math.min(0.6, (Math.hypot(b.x - a.x, b.y - a.y) / steps / 40) * power);
      for (let s = 1; s <= steps; s++) {
        const u = (a.x + ((b.x - a.x) * s) / steps) / RX;
        for (let i = 0; i < COLS; i++) {
          if (Math.abs(-1 + (2 * i) / (COLS - 1) - u) > 0.3 || p[i] <= 1) continue;
          const amt = (p[i] - 1) * k;
          // push it ahead of the spoon if there is a hollow, otherwise it rolls into the deepest one
          let to = -1;
          for (let q = 1; q <= 5; q++) { const j = i + dir * q; if (j >= 0 && j < COLS && p[j] < 1 && (to < 0 || p[j] < p[to])) to = j; }
          if (to < 0) to = p.indexOf(Math.min(...p));
          p[i] -= amt; p[to] += amt;
        }
      }
      this.drawDish();
      if (this.time.now - lastSnd > 170) {
        lastSnd = this.time.now;
        this.sfx('scrape', { volume: 0.25, pitch: 0.9 + this.rng.frac() * 0.3 });
        this.juice.puff(seg.x1, seg.y1, COL[L.id].light, 2);
      }
      const e = this.evenness(p);
      if (Math.abs(e - shown) > 0.004) { shown = e; mark.x = x0 + span * e; }
      if (!btn && e > 0.55) {
        btn = pill(this, W - 130, my, this.tt('enough'), finish, { fill: FOCAL.pine, alpha: 1, width: 210 });
        this.juice.pop(btn);
      }
      if (e >= 0.92) finish();
    });
  }

  private buildCard(): void {
    const { w: cw, h: ch } = CARD;
    this.card = this.add.container(W / 2, -200).setDepth(30).setAngle(-1.2);
    this.card.add(this.add.image(0, 0, 'shuba.paper').setScale(S));
    this.card.add(this.add.text(0, -ch / 2 + 30, this.tt('card'), { fontFamily: FONT_TITLE, fontSize: '40px', color: hex(FOCAL.beet) }).setOrigin(0.5));
    const cols = Math.ceil(this.recipe.length / 2), cell = (cw - 56) / cols;
    this.recipe.forEach((id, i) => {
      const col = i % cols, row = (i / cols) | 0;
      const ex = -cw / 2 + 50 + cell * (col + 0.5) - 8, ey = -24 + row * 88;
      const glow = this.add.graphics();
      glow.fillStyle(FOCAL.gold, 1).fillRoundedRect(-cell / 2 + 2, -36, cell - 4, 84, 16);
      glow.setPosition(ex, ey).setAlpha(0);
      const icon = this.fitIcon(this.add.image(ex, ey - 6, `shuba.${id}`), 62, 44);
      if (id === 'carrot') icon.setAngle(-70);
      const text = this.add.text(ex, ey + 31, `${i + 1}. ${this.tt('l_' + id)}`, { fontFamily: FONT_TITLE, fontSize: '22px', color: hex(0x2a3a66) }).setOrigin(0.5);
      if (text.width > cell - 6) text.setScale((cell - 6) / text.width);
      const tick = this.add.text(ex + 34, ey - 18, '✓', { fontFamily: FONT_UI, fontSize: '40px', color: hex(FOCAL.pine), fontStyle: 'bold' }).setOrigin(0.5).setAlpha(0);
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

  private cardDone(i: number, state: 'ok' | 'bad' | 'skip'): void {
    const e = this.entries[i];
    if (!e) return;
    e.icon.setAlpha(0.4); e.text.setAlpha(0.45);
    if (state !== 'ok') e.tick.setText(state === 'bad' ? '≈' : '–').setColor(hex(FOCAL.tangerine));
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
    const want = this.recipe[this.layerIdx];
    if (!want) return;
    this.setHint(want === 'mayo' ? this.tt('mayo') : this.tt('next', { what: this.tt('l_' + want) }));
  }

  private homeOf(id: ItemId | 'mayo'): Pt {
    const L = 96, R = W - 96, d = this.bowlGap();
    const map: Record<string, Pt> = {
      potato: { x: L, y: this.Py - d }, herring: { x: L, y: this.Py }, beet: { x: L, y: this.Py + d },
      carrot: { x: R, y: this.Py - d }, mayo: { x: R, y: this.Py - 6 }, onion: { x: R, y: this.Py + d },
      egg: { x: W / 2 + (this.variant === 'apple' ? -90 : 0), y: this.Py + d + 14 }, apple: { x: W / 2 + 90, y: this.Py + d + 14 },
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
      const h = this.homeOf(b.id);
      b.home = h;
      this.tweens.killTweensOf(b.c);
      this.tweens.add({ targets: b.c, x: h.x, y: h.y, scale: 1, duration: 700, ease: 'Cubic.easeInOut', delay: 100 + this.row.indexOf(b.id) * 60 });
    });
    const bh = this.homeOf('mayo');
    this.bottle.setPosition(W + 120, bh.y);
    this.tweens.add({ targets: this.bottle, x: bh.x, duration: 600, ease: 'Back.easeOut', delay: 400 });
    this.time.delayedCall(1250, () => this.enableLayerDrags());
  }

  private enableLayerDrags(): void {
    this.cardCurrent(0);
    this.bowls.forEach((b) => {
      b.c.setInteractive({ useHandCursor: true });
      makeDraggable(this, b.c as unknown as DragObj, {
        liftY: 50,
        onPick: () => { this.sfx('tap', { volume: 0.5 }); },
        onDrop: (x, y) => {
          if (this.busy || !this.overDish(x, y)) { this.sfx('drop', { volume: 0.35 }); return false; }
          const ok = this.recipe[this.layerIdx] === b.id;
          // first time: a gentle "check the card"; insist and it goes in — the slice will tell
          if (!ok && this.insist !== b.id + this.layerIdx) { this.wrongPick(b.c, b.id); return false; }
          this.pourBowl(b, ok);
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
        if (this.mayoAllowed()) {
          const cov = this.coverage();
          if (cov >= 0.5) this.acceptMayo(cov);
          else if (cov > 0 || this.overDish(x, y)) this.setHint(this.tt('mayoMore'));
        } else if (this.overDish(x, y)) {
          this.wrongPick(this.bottle, 'mayo');
        } else this.sfx('drop', { volume: 0.35 });
        return false;
      },
    });
  }

  private mayoAllowed(): boolean {
    return this.recipe[this.layerIdx] === 'mayo' || this.insist === 'mayo' + this.layerIdx;
  }

  private wrongPick(obj: Phaser.GameObjects.Container | Phaser.GameObjects.Image, id: LayerId): void {
    this.wrong++;
    this.insist = id + this.layerIdx;
    this.sfx('wrong', { volume: 0.6 });
    this.time.delayedCall(60, () => this.juice.wobble(obj, 12));
    this.cardGlow(this.layerIdx);
    this.setHint(this.tt('wrong'));
    const at = this.layerIdx;
    this.time.delayedCall(2800, () => { if (!this.busy && this.layerIdx === at && this.step === 'layers') this.hintForNext(); });
  }

  private pourBowl(b: Bowl, ok: boolean): void {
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
            const L = this.addLayer(b.id, false, this.lump(), ok);
            this.time.delayedCall(260, () => this.sfx('thud', { volume: 0.35 }));
            this.tweens.add({ targets: this.dc, scaleY: 0.96, duration: 90, yoyo: true, delay: 200 });
            this.time.delayedCall(560, () => {
              this.tweens.add({ targets: b.c, angle: 0, x: b.home.x, y: b.home.y, alpha: 0.45, duration: 480, ease: 'Cubic.easeInOut' });
              this.spreadStep(L, () => this.advance(b.id, ok));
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
    if (this.busy || !this.mayoAllowed()) return;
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
    const ok = this.recipe[this.layerIdx] === 'mayo';
    const final = this.used.filter((x) => !x).length === 1;
    // thin where the bottle missed
    const prof = Array.from({ length: COLS }, (_, i) => {
      const u = -0.86 + (1.72 * i) / (COLS - 1), near = this.cells.filter((c) => Math.abs(c.u - u) < 0.2);
      return 0.15 + 0.95 * (near.filter((c) => c.on).length / Math.max(1, near.length));
    });
    this.sfx('squish', { volume: 0.7 });
    this.juice.sparkle(W / 2, this.dc.y + this.topY, 0xfff4d6, 8);
    this.addLayer('mayo', false, prof, ok);
    if (!final) {
      this.tweens.add({ targets: this.mayoG, alpha: 0, duration: 400, onComplete: () => { this.mayoG.clear().setAlpha(1); } });
    }
    this.resetCells();
    this.time.delayedCall(560, () => this.advance('mayo', ok));
  }

  /** Tick the card, skip mayo that was jumped over, find what is still missing. */
  private advance(id: LayerId, ok: boolean): void {
    const j = ok ? this.layerIdx : this.recipe.findIndex((x, i) => x === id && !this.used[i]);
    this.used[j] = ok ? 'ok' : 'bad';
    this.cardDone(j, this.used[j] as 'ok' | 'bad');
    if (!ok) this.mistakes++;
    for (let m = 1; m < j; m++) {
      if (this.recipe[m] === 'mayo' && !this.used[m] && this.used[m - 1]) { this.used[m] = 'skip'; this.cardDone(m, 'skip'); }
    }
    this.insist = '';
    this.busy = false;
    this.sfx('pop', { pitch: 1 + this.layers.length * 0.05, volume: 0.6 });
    const nextIdx = this.used.indexOf('');
    this.layerIdx = nextIdx < 0 ? this.recipe.length : nextIdx;
    if (nextIdx < 0) {
      this.cardCurrent(-1);
      this.busy = true;
      this.time.delayedCall(500, () => this.startFinish());
      return;
    }
    this.cardCurrent(this.layerIdx);
    this.hintForNext();
  }

  // ───────────────────────── step 4: finish ─────────────────────────

  private zoomScale(): number { return 1.4; }

  private startFinish(): void {
    this.finishing = true;
    this.setStep('smooth');
    this.setHint(this.tt('smooth'));
    for (const o of [...[...this.bowls.values()].map((b) => b.c), this.bottle]) if (o.input) { this.input.setDraggable(o, false); o.disableInteractive(); }
    this.bowls.forEach((b) => { this.tweens.killTweensOf(b.c); this.tweens.add({ targets: b.c, alpha: 0, duration: 400 }); });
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
      this.smoothP = Math.min(1, acc / 800);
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
    this.sprinkle('yolk', () => this.dillStep());
  }

  /** Tap to sprinkle: crumbled yolk, or pomegranate "rubies" for the festive request. */
  private sprinkle(kind: 'yolk' | 'ruby', next: () => void): void {
    const ruby = kind === 'ruby';
    this.setStep(kind);
    this.setHint(this.tt(kind));
    const b = this.bowls.get(ruby ? 'beet' : 'egg')!;
    this.tweens.killTweensOf(b.c);
    this.rebase(b.c);
    b.fill = 1; this.drawHeap(b);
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
        if (ruby) {
          if (i % 2) continue;
          this.yolkG.fillStyle(0x7a1428, 1).fillCircle(q.x + 0.8, q.y + 1.4, 4.4);
          this.yolkG.fillStyle(0xd8283f, 1).fillCircle(q.x, q.y, 4);
          this.yolkG.fillStyle(0xffd0d4, 0.9).fillCircle(q.x - 1.2, q.y - 1.4, 1.2);
          continue;
        }
        const yolk = i % 4 !== 3;
        this.yolkG.fillStyle(yolk ? 0xd9a62a : 0xd8cdb4, 1).fillCircle(q.x + 0.6, q.y + 1, yolk ? 3.4 : 3);
        this.yolkG.fillStyle(yolk ? 0xf7c948 : 0xfbf7ec, 1).fillCircle(q.x, q.y, yolk ? 3 : 2.6);
      }
      this.juice.puff(p.x, p.y - 10, ruby ? 0xd8283f : 0xf7c948, 6);
      this.sfx('grate', { volume: 0.25, pitch: 1.7 });
      this.sfx('pop', { volume: 0.3, pitch: 1.4 + taps * 0.05 });
      this.tweens.add({ targets: b.c, angle: -25, duration: 90, yoyo: true });
      b.fill = 1 - taps / TAPS;
      this.drawHeap(b);
      if (taps >= TAPS) {
        this.input.off('pointerdown', onDown);
        this.tweens.add({ targets: b.c, x: W + 140, duration: 500, delay: 300, ease: 'Cubic.easeIn' });
        this.time.delayedCall(600, next);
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
            if (placed >= 3) this.time.delayedCall(500, () => (this.variant === 'ruby' ? this.sprinkle('ruby', () => this.snowStep()) : this.snowStep()));
            return true;
          },
        });
      });
    });
  }

  private snowStep(): void {
    this.setStep('snow');
    const tree = this.variant === 'tree';
    this.setHint(this.tt(tree ? 'tree' : 'snow'));
    // dashed guide: 3 lines through the center (squashed by perspective)
    const g = this.guideG;
    g.clear();
    const dot = (x: number, y: number) => g.fillStyle(0xffffff, 0.75).fillCircle(x, y, 2.6);
    for (let k = 0; k < 3; k++) {
      if (tree) { // three garlands, wider and wider: a New Year tree
        const w = 26 + k * 20, y = -RY * 0.5 + k * RY * 0.42;
        for (let t = -1; t <= 1.001; t += 0.2) dot(w * t, y + Math.abs(t) * RY * 0.3);
        continue;
      }
      const a = (k * Math.PI) / 3 + Math.PI / 2;
      const dx = Math.cos(a) * RX * 0.55, dy = Math.sin(a) * RY * 0.8;
      for (let t = -1; t < 1; t += 0.16) dot(dx * t, dy * t);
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

  /** Front-facing cross-section: exactly the layers that were built, hills and hollows included. Origin = bottom centre. */
  private drawSlice(g: Phaser.GameObjects.Graphics, w: number): { id: LayerId; y: number; ok: boolean }[] {
    const d = 14, rise = 10, M = 18; // side face depth
    const rnd = new Phaser.Math.RandomDataGenerator(['slice']);
    const xs = Array.from({ length: M + 1 }, (_, i) => -w / 2 + (w * i) / M);
    let low = xs.map(() => 0);
    const mids: { id: LayerId; y: number; ok: boolean }[] = [];
    g.fillStyle(FOCAL.ink, 0.15).fillEllipse(d / 2, 3, w + d + 24, 14);
    for (const L of this.layers) {
      const pal = COL[L.id];
      const high = low.map((y, i) => y - Math.max(0.4, this.hAt(L, -0.94 + (1.88 * i) / M)));
      const pts: Pt[] = [];
      for (let i = 0; i <= M; i++) pts.push({ x: xs[i], y: low[i] + 0.4 });
      for (let i = M; i >= 0; i--) pts.push({ x: xs[i], y: high[i] });
      g.fillStyle(pal.main, 1).fillPoints(pts as Phaser.Math.Vector2[], true);
      g.fillStyle(pal.shade, 1).fillPoints([
        { x: w / 2, y: low[M] }, { x: w / 2 + d, y: low[M] - rise }, { x: w / 2 + d, y: high[M] - rise }, { x: w / 2, y: high[M] },
      ] as Phaser.Math.Vector2[], true);
      if (L.id !== 'mayo') {
        for (let n = 0; n < 34; n++) {
          const i = rnd.between(1, M - 1), h = low[i] - high[i];
          if (h < 5) continue;
          const sw = rnd.between(4, 8);
          g.fillStyle(rnd.frac() < 0.5 ? pal.light : pal.shade, 0.9).fillRect(xs[i] - sw / 2 + rnd.realInRange(-3, 3), high[i] + 1.5 + rnd.frac() * (h - 4), sw, 2.2);
        }
      }
      mids.push({ id: L.id, y: (low[M >> 1] + high[M >> 1] + low[M] + high[M]) / 4, ok: L.ok });
      low = high;
    }
    const last = this.layers[this.layers.length - 1];
    const top: Pt[] = xs.map((x, i) => ({ x, y: low[i] }));
    for (let i = M; i >= 0; i--) top.push({ x: xs[i] + d, y: low[i] - rise });
    g.fillStyle(last ? this.topColor(last) : COL.mayo.main, 1).fillPoints(top as Phaser.Math.Vector2[], true);
    for (let k = 0; k < 14; k++) { const i = rnd.between(1, M - 1); g.fillStyle(0xf7c948, 1).fillCircle(xs[i] + rnd.realInRange(0, d), low[i] - rnd.realInRange(1, rise - 1), 2); }
    const c = low[M >> 1];
    g.fillStyle(0x4f9a52, 1).fillRect(-6, c - 9, 14, 2.4).fillRect(2, c - 13, 2.4, 8).fillRect(-3, c - 12, 2, 6);
    g.fillStyle(0xffffff, 0.22).fillRect(-w / 2, low[0], 4, -low[0]);
    return mids;
  }

  private reveal(cutLX: number): void {
    const s = this.dc.scale;
    const w = 150, k = 2.1;
    const slice = this.add.container(this.dc.x + cutLX * s, this.dc.y + this.arcY(BASE_Y, cutLX) * s).setDepth(80).setScale(0.6);
    const sg = this.add.graphics();
    const mids = this.drawSlice(sg, w);
    slice.add(sg);
    const tx = 250, ty = Math.round(this.T + (this.B - this.T) * 0.74);
    // the dish steps back, the slice comes to the front on its own plate
    this.tweens.add({ targets: [this.dc, ...this.dill], alpha: 0, duration: 420 });
    const saucer = this.add.image(tx + 14, ty + 8, 'shuba.plate').setScale(S * 1.02).setDepth(75).setAlpha(0);
    this.tweens.add({ targets: saucer, alpha: 1, duration: 300 });
    this.tweens.add({ targets: slice, scale: k, duration: 760, ease: 'Sine.easeInOut' });
    this.juice.arcTo(slice, tx, ty, 110, 760, () => {
      this.sfx('thud', { volume: 0.4 });
      this.juice.sparkle(tx, ty - 200, FOCAL.gold, 14);
      this.sfx('sparkle', { volume: 0.7 });
      this.setHint(this.tt('reveal'));
      this.setStep('reveal');
      // name the layers from the bottom up
      const named = mids.filter((m) => m.id !== 'mayo');
      let prev = ty + 38;
      named.forEach((m, i) => {
        const y = Math.min(prev - 34, ty + m.y * k);
        prev = y;
        this.time.delayedCall(160 + i * 170, () => {
          const x = tx + (w / 2 + 14) * k + 34;
          const line = this.add.rectangle((tx + (w / 2 + 14) * k + x) / 2 - 2, y, 24, 3, FOCAL.snow, 0.9).setDepth(82);
          const t = this.add.text(x + 14, y, this.tt('l_' + m.id) + (m.ok ? '' : ' ?!'), {
            fontFamily: FONT_UI, fontSize: '26px', fontStyle: 'bold', color: hex(m.ok ? FOCAL.snow : 0xffd08a), stroke: hex(FOCAL.woodDark), strokeThickness: 7,
          }).setOrigin(0, 0.5).setDepth(82).setAlpha(0);
          this.tweens.add({ targets: t, x, alpha: 1, duration: 260, ease: 'Back.easeOut' });
          line.setScale(0, 1); this.tweens.add({ targets: line, scaleX: 1, duration: 200 });
          this.sfx('pop', { volume: 0.4, pitch: 0.9 + i * 0.08 });
        });
      });
      this.time.delayedCall(500 + named.length * 170, () => this.verdict());
    });
  }

  private quality(): number {
    const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 1);
    const order = Phaser.Math.Clamp(1 - 0.22 * this.mistakes - 0.03 * this.wrong, 0.1, 1);
    const even = avg(this.evens.map((e) => Math.min(1, e / 0.9)));
    const mayo = avg(this.mayoCov.map((c) => Math.min(1, c / 0.85)));
    const hands = Phaser.Math.Clamp(1 - 0.08 * this.fingers, 0.3, 1);
    return 0.4 * order + 0.3 * even + 0.2 * mayo + 0.1 * hands;
  }

  /** Grandma looks at the cross-section and says what she sees. */
  private verdict(): void {
    const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 1);
    const q = this.quality();
    const key = this.mistakes >= 3 ? 'v_mess' : this.mistakes > 0 ? 'v_order' : avg(this.evens) < 0.74 ? 'v_hills'
      : avg(this.mayoCov) < 0.66 ? 'v_dry' : this.fingers >= 4 ? 'v_fingers' : q < 0.82 ? 'v_good'
        : this.variant === 'classic' ? 'v_best' : `v_${this.variant}`;
    const g = new Granny(this, this.T);
    g.enter(() => {
      this.setHint('');
      g.chew(() => {
        g.say(this.tt(key));
        this.verdictKey = key;
        if (q >= 0.82) { this.juice.sparkle(g.c.x, this.T - 260, FOCAL.gold, 16); this.sfx('chime', { volume: 0.5 }); }
        this.sfx('giggle', { volume: 0.4, pitch: 0.8 });
        this.setStep('done');
        let gone = false;
        const end = () => { if (gone) return; gone = true; this.input.off('pointerup', end); this.complete({ quality: q }, { servedOn: dayKey() }); };
        this.time.delayedCall(600, () => this.input.on('pointerup', end));
        this.time.delayedCall(this.fast ? 1500 : 5200, end);
      });
    });
  }

  // ───────────────────────── dev jumps (?shuba=chop|layers|finish|mess) ─────────────────────────

  private jumpTo(to: 'chop' | 'layers' | 'finish' | 'mess'): void {
    for (const id of to === 'chop' ? this.grateList : this.row) {
      const slot = this.rowSlot(id);
      const b = this.makeBowl(id, slot.x, slot.y);
      b.fill = 1; this.drawHeap(b);
      b.c.setScale(0.62);
    }
    this.grater.setVisible(false);
    (this.children.getByName('graterShadow') as Phaser.GameObjects.Ellipse).setVisible(false);
    if (to === 'chop') { this.board.setAlpha(1); this.startChop(0); return; }
    if (to === 'layers') { this.startLayers(); return; }
    this.dc.setVisible(true);
    if (to === 'mess') { // a clumsy build, to check that the slice tells the truth
      const ids: LayerId[] = ['beet', 'herring', 'mayo', 'onion', 'carrot', 'potato', 'mayo', 'egg', 'mayo'];
      ids.forEach((id, i) => this.addLayer(id, true, id === 'mayo' ? undefined : this.lump(), i > 1));
      this.mistakes = 3; this.evens = [0.4, 0.4]; this.mayoCov = [0.6];
    } else {
      for (const id of this.recipe) this.addLayer(id, true);
      this.mayoCov = [1, 1, 1];
    }
    this.rope(this.mayoG, [{ x: -90, y: -10 }, { x: 80, y: -20 }, { x: -60, y: 10 }, { x: 90, y: 14 }], 5);
    this.layerIdx = this.recipe.length;
    this.bowls.forEach((b) => b.c.setAlpha(0));
    this.startFinish();
  }
}
