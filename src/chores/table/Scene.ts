import Phaser from 'phaser';
import { ChoreScene } from '../../core/ChoreScene';
import { polishTextures, woodGrain } from '../_shared/kitchen';
import { applyCinematicLook, brushNoise, cssRgba, glowSpot, paintGradientRect } from '../../core/look';
import { audio } from '../../core/audio';
import { dayKey } from '../../core/clock';
import { hold, makeDraggable } from '../../core/input';
import { store } from '../../core/save';
import { FOCAL, FONT_UI, W, H, hex } from '../../core/style';
import bottleUrl from './assets/bottle.svg?url';
import branchUrl from './assets/branch.svg?url';
import candleUrl from './assets/candle.svg?url';
import flameUrl from './assets/flame.svg?url';
import foamUrl from './assets/foam.svg?url';
import forkUrl from './assets/fork.svg?url';
import glassUrl from './assets/glass.svg?url';
import mbowlUrl from './assets/mbowl.svg?url';
import mplateUrl from './assets/mplate.svg?url';
import napkinUrl from './assets/napkin.svg?url';
import olivierUrl from './assets/olivier.svg?url';
import plateUrl from './assets/plate.svg?url';
import shubaUrl from './assets/shuba.svg?url';

/** Textures are rasterized at 2× → shown at half scale. */
const S = 0.5;
const GOLD_LIQ = 0xf4d77a;
const FOAM = 0xfffaf0;

type Kind = 'plate' | 'napkin' | 'fork' | 'glass' | 'candle' | 'bottle' | 'mbowl' | 'olivier' | 'shuba' | 'mplate';
type Step = 'intro' | 'place' | 'busy' | 'candles' | 'pour' | 'final' | 'done';
type Img = Phaser.GameObjects.Image;

const DISHES: { kind: Kind; chore: string; need: string }[] = [
  { kind: 'olivier', chore: 'olivier', need: 'needOlivier' },
  { kind: 'shuba', chore: 'shuba', need: 'needShuba' },
  { kind: 'mplate', chore: 'mandarins', need: 'needMandarins' },
];
/** Draw order bias so a fork lies on its napkin. */
const BIAS: Partial<Record<Kind, number>> = { napkin: -2, fork: 2, glass: 1 };
const SNAP_SFX: Record<Kind, string> = {
  plate: 'clink', napkin: 'paper', fork: 'ding', glass: 'clink', candle: 'thud', bottle: 'thud',
  mbowl: 'thud', olivier: 'clink', shuba: 'clink', mplate: 'clink',
};

interface Ghost { kind: Kind; x: number; y: number; taken: boolean; missing: boolean; img?: Img }
interface Item { kind: Kind; img: Img; home: { x: number; y: number }; placed: boolean }
interface Glass { img: Img; x: number; y: number; level: number; foam: number; done: boolean; over: boolean; gfx: Phaser.GameObjects.Graphics }
interface Candle { img: Img; x: number; y: number; lit: boolean; flame?: Img; glow?: Img }

/**
 * FESTIVE TABLE — a gentle 3/4 view of the New Year table on a white embroidered tablecloth.
 * Drag things onto their soft outlines (tray batches), add the dishes cooked today, light the candles,
 * pour champagne by holding each glass (let go before the foam spills), and enjoy the glow.
 */
export default class TableScene extends ChoreScene {
  private step: Step = 'intro';
  private k = 1;
  private y0 = 0;
  private y1 = 0;
  private ghosts: Ghost[] = [];
  private items: Item[] = [];
  private batches: Kind[][] = [];
  private batchIdx = -1;
  private misdrops = 0;
  private dishes: string[] = [];
  private candles: Candle[] = [];
  private glasses: Glass[] = [];
  private bottle?: Img;
  private bottleHome = { x: 0, y: 0 };
  private pouring: Glass | null = null;
  private stream!: Phaser.GameObjects.Graphics;
  private trayY = 0;
  private branch?: Img;
  private dbg: Record<string, unknown> = {};

  constructor() { super('table'); }

  preload(): void {
    const svg = (k: string, u: string) => this.load.svg(`table.${k}`, u, { scale: 2 });
    svg('bottle', bottleUrl); svg('branch', branchUrl); svg('candle', candleUrl); svg('flame', flameUrl);
    svg('foam', foamUrl); svg('fork', forkUrl); svg('glass', glassUrl); svg('mbowl', mbowlUrl); svg('mplate', mplateUrl);
    svg('napkin', napkinUrl); svg('olivier', olivierUrl); svg('plate', plateUrl); svg('shuba', shubaUrl);
  }

  protected build(): void {
    audio.playMusic('kitchen');
    polishTextures(this, ['bottle', 'branch', 'candle', 'fork'].map((k) => `table.${k}`), { relief: true });
    polishTextures(this, ['glass', 'mbowl', 'mplate', 'napkin', 'olivier', 'plate', 'shuba'].map((k) => `table.${k}`));
    Object.assign(this, {
      step: 'intro', ghosts: [], items: [], batches: [], batchIdx: -1, misdrops: 0, dishes: [], candles: [], glasses: [],
      bottle: undefined, pouring: null, branch: undefined,
    });
    this.y0 = Math.round(Math.max(this.rows.top + 210, H * 0.17));
    this.y1 = H - 300;
    this.k = Phaser.Math.Clamp((this.y1 - this.y0) / 880, 0.72, 1);
    this.trayY = Math.round((this.y1 + 26 + H - 24) / 2);
    this.drawRoom();
    this.layoutGhosts();
    this.stream = this.add.graphics().setDepth(890);

    // the centerpiece is already there: a fir branch with a glass ornament
    this.branch = this.img(W / 2, this.fy(0.6), 'branch', this.k).setDepth(this.depthAt(this.fy(0.6)));
    this.time.addEvent({ delay: 2600, loop: true, callback: () => this.branch && this.juice.sparkle(this.branch.x + 6 * this.k, this.branch.y - 12 * this.k, 0xfff1c0, 2) });

    const avail = DISHES.filter((d) => store.isDoneToday(d.chore));
    this.dishes = avail.map((d) => d.chore);
    this.batches = [['plate', 'plate', 'napkin', 'napkin'], ['fork', 'fork', 'glass', 'glass'], ['candle', 'candle', 'mbowl', 'bottle']];
    if (avail.length) this.batches.push(avail.map((d) => d.kind));

    this.dbg = { step: 'intro', items: [], ghosts: [], candles: [], glasses: [], dishes: this.dishes, misdrops: 0 };
    (window as unknown as { __table: unknown }).__table = this.dbg;
    this.setHint(this.tt('place'));
    applyCinematicLook(this, { grain: 0.2 });
    this.time.delayedCall(250, () => this.nextBatch());
    const onUpdate = () => this.tick();
    this.events.on('update', onUpdate);
    this.events.once('shutdown', () => this.events.off('update', onUpdate));
  }

  // ───────────────────────── helpers ─────────────────────────
  private fy(f: number): number { return Math.round(this.y0 + f * (this.y1 - this.y0)); }
  private depthAt(y: number, kind?: Kind): number { return 100 + y * 0.1 + (kind ? BIAS[kind] ?? 0 : 0); }

  private img(x: number, y: number, key: string, s = 1): Img {
    return this.add.image(x, y, `table.${key}`).setScale(S * s);
  }

  private setStep(s: Step): void {
    this.step = s;
    this.dbg.step = s;
    (window as unknown as { __tableStep: Step }).__tableStep = s;
  }

  private syncDbg(): void {
    this.dbg.items = this.items.filter((i) => !i.placed).map((i) => ({ kind: i.kind, x: i.home.x, y: i.home.y, ready: !!i.img.input?.enabled }));
    this.dbg.ghosts = this.ghosts.map((g) => ({ kind: g.kind, x: g.x, y: g.y, taken: g.taken, missing: g.missing }));
    this.dbg.candles = this.candles.map((c) => ({ x: c.x, y: c.y, lit: c.lit }));
    this.dbg.glasses = this.glasses.map((g) => ({ x: g.x, y: g.y, level: g.level, foam: g.foam, done: g.done, over: g.over }));
    this.dbg.misdrops = this.misdrops;
  }

  /** Generous hit area (≥ 110 display units) around a small prop. */
  private hit(img: Img, min = 230): void {
    const w = img.width, h = img.height;
    const pw = Math.max(w, min), ph = Math.max(h, min);
    img.setInteractive(new Phaser.Geom.Rectangle(-(pw - w) / 2, -(ph - h) / 2, pw, ph), Phaser.Geom.Rectangle.Contains);
  }

  // ───────────────────────── scenery ─────────────────────────
  private drawRoom(): void {
    // Everything static is baked once into a canvas texture (live Graphics re-tessellate every frame → slow).
    const key = `table.room.${H}.${this.y0}`;
    if (!this.textures.exists(key)) {
      const g = this.make.graphics({}, false);
      this.paintRoom(g);
      g.generateTexture(key, W, H);
      g.destroy();
      this.enrichRoom(key);
    }
    this.add.image(0, 0, key).setOrigin(0, 0).setDepth(-60);
    const top = this.y0 - 34, bot = this.y1 + 6;
    // warm lamp pool on the cloth
    this.add.image(W / 2, (top + bot) / 2, 'glow').setScale(7, 8).setTint(0xfff1d0).setAlpha(0.18).setBlendMode('ADD').setDepth(-40);
  }

  /** Painterly pass over the baked room: wood grain, linen folds, lamp pool, tray sheen, grain. */
  private enrichRoom(key: string): void {
    const src = this.textures.get(key).getSourceImage() as CanvasImageSource;
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const c = cv.getContext('2d')!;
    c.drawImage(src, 0, 0);
    const x0 = 28, x1 = W - 28, top = this.y0 - 34, bot = this.y1 + 6;
    woodGrain(c, 0, 0, W, H, 7, 0x2a160c, 0xd89a60, Math.round(H / 14));
    // lamp-lit wood: warm centre, dark edges
    glowSpot(c, W / 2, (top + bot) / 2, 640, 0xffa850, 0.22);
    paintGradientRect(c, 0, 0, W, H, [[0, 0x2a1030, 0.3], [0.15, 0x2a1030, 0], [0.85, 0x2a1030, 0], [1, 0x2a1030, 0.35]], 0);
    // linen: soft folds + warm centre + weave
    c.save(); c.beginPath(); c.roundRect(x0, top, x1 - x0, bot - top, 14); c.clip();
    for (const [fx, fw, a] of [[0.5, 90, 0.5], [0.22, 120, 0.3], [0.8, 110, 0.35]] as const) {
      paintGradientRect(c, W * fx - fw, top, fw * 2, bot - top, [[0, 0x6a4a6a, 0], [0.48, 0x6a4a6a, 0.1 * a * 2], [0.55, 0xffffff, 0.25 * a], [1, 0xffffff, 0]], 0);
    }
    paintGradientRect(c, x0, (top + bot) / 2 - 50, x1 - x0, 100, [[0, 0x6a4a6a, 0], [0.45, 0x6a4a6a, 0.1], [0.55, 0xffffff, 0.2], [1, 0xffffff, 0]], 90);
    glowSpot(c, W / 2, (top + bot) / 2, 420, 0xffe0a8, 0.3);
    paintGradientRect(c, x0, top, x1 - x0, bot - top, [[0, 0x6a5a8a, 0.18], [0.12, 0x6a5a8a, 0], [0.88, 0x6a5a8a, 0], [1, 0x6a5a8a, 0.2]], 90);
    c.fillStyle = cssRgba(0x6a5a6a, 0.04);
    for (let y = top; y < bot; y += 4) c.fillRect(x0, y, x1 - x0, 1);
    c.restore();
    // tray: rim highlight + inner shadow
    const ty0 = this.y1 + 30, ty1 = H - 20;
    c.save(); c.beginPath(); c.roundRect(34, ty0 + 14, W - 68, ty1 - ty0 - 28, 22); c.clip();
    woodGrain(c, 34, ty0, W - 68, ty1 - ty0, 21, 0x4a2a18, 0xf0b880, 16);
    paintGradientRect(c, 34, ty0 + 14, W - 68, 40, [[0, 0x2a1030, 0.38], [1, 0x2a1030, 0]], 90);
    paintGradientRect(c, 34, ty1 - 80, W - 68, 66, [[0, 0xffd8a0, 0], [1, 0xffd8a0, 0.14]], 90);
    c.restore();
    brushNoise(c, { x: 0, y: 0, w: W, h: H }, 0.04, { color: 0x2a1030, seed: 4, density: 1.2 });
    this.textures.remove(key);
    this.textures.addCanvas(key, cv);
  }

  private paintRoom(g: Phaser.GameObjects.Graphics): void {
    // the wooden table seen from above
    g.fillStyle(0x7a4a2e, 1).fillRect(0, 0, W, H);
    for (let y = 0, i = 0; y < H; y += 92, i++) {
      g.fillStyle(i % 2 ? 0x83522f : 0x744427, 1).fillRect(0, y, W, 92);
      g.fillStyle(0x5e3b27, 0.5).fillRect(0, y, W, 3);
      g.lineStyle(2, 0x8f5d38, 0.5);
      g.beginPath(); g.moveTo(40 + (i * 97) % 300, y + 30); g.lineTo(260 + (i * 97) % 300, y + 34); g.strokePath();
    }
    // tablecloth: soft shadow, white linen, lace scallops, embroidered border
    const x0 = 28, x1 = W - 28, top = this.y0 - 34, bot = this.y1 + 6;
    g.fillStyle(0x000000, 0.2).fillRoundedRect(x0 + 6, top + 10, x1 - x0, bot - top, 18);
    g.fillStyle(0xfbfaf6, 1);
    for (let x = x0 + 4; x <= x1 - 4; x += 22) { g.fillCircle(x, top + 2, 11); g.fillCircle(x, bot - 2, 11); }
    for (let y = top + 4; y <= bot - 4; y += 22) { g.fillCircle(x0 + 2, y, 11); g.fillCircle(x1 - 2, y, 11); }
    g.fillRoundedRect(x0, top, x1 - x0, bot - top, 14);
    // faint woven damask diamonds
    g.lineStyle(2, 0xeeebe2, 1);
    for (let y = top + 40; y < bot - 20; y += 64) for (let x = x0 + 40; x < x1 - 20; x += 64) {
      g.beginPath(); g.moveTo(x, y - 10); g.lineTo(x + 10, y); g.lineTo(x, y + 10); g.lineTo(x - 10, y); g.closePath(); g.strokePath();
    }
    // red cross-stitch border + golden thread
    g.lineStyle(4, 0xd8434e, 0.55).strokeRoundedRect(x0 + 22, top + 22, x1 - x0 - 44, bot - top - 44, 10);
    g.lineStyle(2, 0xe7c25a, 0.7).strokeRoundedRect(x0 + 32, top + 32, x1 - x0 - 64, bot - top - 64, 8);
    for (const [cx, cy] of [[x0 + 22, top + 22], [x1 - 22, top + 22], [x0 + 22, bot - 22], [x1 - 22, bot - 22]]) {
      g.fillStyle(0xd8434e, 0.8);
      g.fillTriangle(cx - 10, cy, cx, cy - 10, cx + 10, cy).fillTriangle(cx - 10, cy, cx, cy + 10, cx + 10, cy);
    }
    // folds pressed into the linen
    g.lineStyle(3, 0xefece4, 1);
    g.lineBetween(W / 2, top + 40, W / 2, bot - 40);
    g.lineBetween(x0 + 40, (top + bot) / 2, x1 - 40, (top + bot) / 2);
    // serving tray
    const ty0 = this.y1 + 30, ty1 = H - 20;
    const t = g;
    t.fillStyle(0x000000, 0.2).fillRoundedRect(26, ty0 + 8, W - 44, ty1 - ty0, 30);
    t.fillStyle(0x5e3b27, 1).fillRoundedRect(20, ty0, W - 40, ty1 - ty0, 30);
    t.fillStyle(0xa86d45, 1).fillRoundedRect(34, ty0 + 14, W - 68, ty1 - ty0 - 28, 22);
    t.fillStyle(0xb97b50, 1).fillRoundedRect(34, ty0 + 14, W - 68, 16, 8);
    t.fillStyle(0x4a2e1e, 1).fillRoundedRect(W / 2 - 50, ty0 + 3, 100, 8, 4).fillRoundedRect(W / 2 - 50, ty1 - 11, 100, 8, 4);
  }

  private layoutGhosts(): void {
    const k = this.k;
    const add = (kind: Kind, x: number, y: number) => this.ghosts.push({ kind, x, y, taken: false, missing: false });
    for (const f of [0.16, 0.84]) {
      const y = this.fy(f);
      add('plate', W / 2, y); add('napkin', W / 2 - 130 * k, y); add('fork', W / 2 - 130 * k, y); add('glass', W / 2 + 128 * k, y - 34 * k);
    }
    add('candle', W / 2 - 112 * k, this.fy(0.45));
    add('candle', W / 2 + 112 * k, this.fy(0.45));
    add('bottle', W / 2, this.fy(0.4));
    add('mbowl', W - 128 * k, this.fy(0.64));
    add('olivier', 128 * k + 6, this.fy(0.35));
    add('shuba', W - 136 * k, this.fy(0.36));
    add('mplate', 124 * k + 6, this.fy(0.64));
    for (const g of this.ghosts) {
      const dish = DISHES.find((d) => d.kind === g.kind);
      if (dish && !store.isDoneToday(dish.chore)) { this.drawMissing(g, dish.need); continue; }
      g.img = this.img(g.x, g.y, g.kind, k).setTint(0x8f8578).setAlpha(0.2).setDepth(this.depthAt(g.y, g.kind) - 50);
    }
  }

  private drawMissing(g: Ghost, need: string): void {
    g.missing = true;
    // label first: shrink it until it sits inside the dashed outline (long EN / RU phrases spilled out of it)
    const label = this.add.text(g.x, g.y, this.tt(need), {
      fontFamily: FONT_UI, fontSize: '19px', color: hex(0x8a7f70), fontStyle: 'bold', align: 'center', wordWrap: { width: 104 * this.k },
      lineSpacing: -4,
    }).setOrigin(0.5).setDepth(21);
    for (let fs = 18; fs >= 14 && label.height > 66 * this.k; fs--) label.setFontSize(fs);
    // an ellipse around a w×h box needs ~√2 × the half-sizes
    const rx = Math.max(72 * this.k, label.width * 0.68 + 4), ry = Math.max(40 * this.k, label.height * 0.66 + 2);
    const gr = this.add.graphics().setDepth(20);
    gr.lineStyle(3, 0xb9b1a4, 0.8);
    const n = 28;
    for (let i = 0; i < n; i += 2) {
      const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
      gr.lineBetween(g.x + Math.cos(a0) * rx, g.y + Math.sin(a0) * ry, g.x + Math.cos(a1) * rx, g.y + Math.sin(a1) * ry);
    }
  }

  // ───────────────────────── 1–2. placing ─────────────────────────
  private nextBatch(): void {
    this.batchIdx++;
    const batch = this.batches[this.batchIdx];
    if (!batch) { this.startCandles(); return; }
    this.setStep('busy');
    const slots = batch.length;
    batch.forEach((kind, i) => {
      const x = Math.round(W / 2 + (i - (slots - 1) / 2) * 160);
      const y = this.trayY;
      const tex = this.textures.get(`table.${kind}`).getSourceImage();
      const h = (tex as { height: number }).height * S;
      const ts = Math.min(1, (H - 24 - this.y1 - 30 - 50) / h);
      const im = this.img(x, y + 30, kind, 0.01).setDepth(500 + i).setAlpha(0);
      const item: Item = { kind, img: im, home: { x, y }, placed: false };
      this.items.push(item);
      this.time.delayedCall(i * 110, () => {
        this.sfx('pop', { volume: 0.25, pitch: 1 + i * 0.08 });
        this.tweens.add({
          targets: im, y, alpha: 1, scale: S * ts, duration: 360, ease: 'Back.easeOut',
          onComplete: () => {
            this.hit(im);
            makeDraggable(this, im, {
              liftY: 30,
              onPick: () => this.onPick(item),
              onDrop: (dx, dy) => this.onDrop(item, dx, dy),
            });
            if (i === slots - 1) { this.setStep('place'); this.syncDbg(); }
          },
        });
      });
    });
  }

  private onPick(item: Item): void {
    this.sfx('tap', { volume: 0.3, pitch: 1.15 });
    for (const g of this.ghosts) {
      if (!g.img || g.taken) continue;
      if (g.kind === item.kind) { this.tweens.killTweensOf(g.img); this.tweens.add({ targets: g.img, alpha: 0.42, duration: 160 }); }
    }
  }

  private dimGhosts(kind: Kind): void {
    for (const g of this.ghosts) if (g.img && !g.taken && g.kind === kind) { this.tweens.killTweensOf(g.img); this.tweens.add({ targets: g.img, alpha: 0.2, duration: 200 }); }
  }

  private onDrop(item: Item, x: number, y: number): boolean {
    this.dimGhosts(item.kind);
    let best: Ghost | null = null, bd = Infinity;
    for (const g of this.ghosts) {
      if (g.taken || g.missing || g.kind !== item.kind) continue;
      const d = Math.hypot(g.x - x, g.y - y);
      if (d < bd) { bd = d; best = g; }
    }
    if (!best || bd > 110 * this.k + 10) {
      // dropped on the cloth somewhere else → small slip; dropped back near the tray → no penalty
      if (y < this.y1) this.misdrops++;
      this.sfx('wrong', { volume: 0.18 });
      this.juice.wobble(item.img, 6);
      this.syncDbg();
      return false;
    }
    const g = best;
    g.taken = true;
    item.placed = true;
    const im = item.img;
    im.disableInteractive();
    this.tweens.killTweensOf(im);
    if (g.img) { this.tweens.killTweensOf(g.img); this.tweens.add({ targets: g.img, alpha: 0, duration: 200 }); }
    // makeDraggable restores its own base depth right after onDrop → set ours on the next tick
    const depth = this.depthAt(g.y, item.kind);
    this.time.delayedCall(0, () => im.setDepth(depth));
    this.tweens.add({
      targets: im, x: g.x, y: g.y, scale: S * this.k, duration: 200, ease: 'Sine.easeOut',
      onComplete: () => { im.setDepth(depth); this.juice.squash(im, 0.07); this.juice.sparkle(g.x, g.y, FOCAL.gold, 4); },
    });
    this.sfx(SNAP_SFX[item.kind], { volume: 0.35, pitch: Phaser.Math.FloatBetween(0.95, 1.1) });
    if (item.kind === 'glass') this.glasses.push({ img: im, x: g.x, y: g.y, level: 0, foam: 0, done: false, over: false, gfx: this.add.graphics().setDepth(depth - 0.5) });
    if (item.kind === 'candle') this.candles.push({ img: im, x: g.x, y: g.y, lit: false });
    if (item.kind === 'bottle') { this.bottle = im; this.bottleHome = { x: g.x, y: g.y }; }
    this.syncDbg();
    if (this.items.every((i) => i.placed)) { this.setStep('busy'); this.time.delayedCall(420, () => this.nextBatch()); }
    return true;
  }

  // ───────────────────────── 3. candles ─────────────────────────
  private startCandles(): void {
    this.setHint(this.tt('candles'));
    for (const c of this.candles) {
      this.hit(c.img);
      c.img.once('pointerdown', () => this.light(c));
      this.tweens.add({ targets: c.img, scaleY: c.img.scaleY * 1.03, duration: 500, yoyo: true, repeat: 1, ease: 'Sine.easeInOut' });
    }
    this.setStep('candles');
    this.syncDbg();
  }

  private light(c: Candle): void {
    if (c.lit) return;
    c.lit = true;
    c.img.disableInteractive();
    const k = this.k;
    const fx = c.x, fy = c.y - 62 * k;
    this.sfx('fire', { volume: 0.4 });
    this.juice.sparkle(fx, fy, 0xffd27a, 6);
    c.glow = this.add.image(fx, fy, 'glow').setTint(0xffc76b).setBlendMode('ADD').setAlpha(0).setScale(1.6 * k).setDepth(850);
    c.flame = this.img(fx, fy, 'flame', k).setOrigin(0.5, 0.9).setDepth(860).setScale(0.01);
    this.tweens.add({ targets: c.glow, alpha: 0.75, duration: 300 });
    this.tweens.add({
      targets: c.flame, scale: S * k, duration: 260, ease: 'Back.easeOut',
      onComplete: () => this.flicker(c),
    });
    this.syncDbg();
    if (this.candles.every((q) => q.lit)) this.time.delayedCall(700, () => this.startPour());
  }

  private flicker(c: Candle): void {
    const f = c.flame, g = c.glow;
    if (!f || !g) return;
    const base = S * this.k;
    this.tweens.add({ targets: f, scaleX: { from: base * 0.92, to: base * 1.06 }, scaleY: { from: base * 1.05, to: base * 0.94 }, angle: { from: -4, to: 4 }, duration: Phaser.Math.Between(180, 320), yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.tweens.add({ targets: g, alpha: { from: 0.6, to: 0.85 }, duration: Phaser.Math.Between(260, 420), yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  // ───────────────────────── 4. champagne ─────────────────────────
  private startPour(): void {
    this.setHint(this.tt('pour'));
    const k = this.k;
    for (const gl of this.glasses) {
      const zone = { x: gl.x - 70 * k, y: gl.y - 95 * k, w: 140 * k, h: 190 * k };
      let wasDown = false;
      hold(this, zone, (_held, isDown) => {
        if (this.step !== 'pour' || gl.done) return;
        if (isDown && !wasDown) { wasDown = true; this.beginPour(gl); }
        if (isDown && this.pouring === gl) this.pourTick(gl, this.game.loop.delta / 1000);
        if (!isDown) { wasDown = false; this.endPour(gl); }
      });
      this.juice.pop(gl.img, 0.06);
    }
    this.setStep('pour');
    this.syncDbg();
  }

  private pourPose(gl: Glass) {
    const k = this.k;
    const th = Phaser.Math.DegToRad(-125);
    const dir = { x: Math.sin(th), y: -Math.cos(th) };
    const tip = { x: gl.x + 8 * k, y: gl.y - 82 * k };
    const len = 116 * k;
    return { x: tip.x - dir.x * len, y: tip.y - dir.y * len, rot: th, tip };
  }

  private beginPour(gl: Glass): void {
    if (this.pouring || !this.bottle) return;
    this.pouring = gl;
    const pose = this.pourPose(gl);
    this.bottle.setDepth(880);
    this.tweens.killTweensOf(this.bottle);
    this.tweens.add({ targets: this.bottle, x: pose.x, y: pose.y, rotation: pose.rot, duration: 220, ease: 'Sine.easeOut' });
    this.sfx('pour', { volume: 0.4 });
  }

  private pourTick(gl: Glass, dt: number): void {
    if (!this.bottle || Math.abs(this.bottle.rotation - this.pourPose(gl).rot) > 0.15) return; // still tilting
    gl.level = Math.min(1, gl.level + 0.42 * dt);
    gl.foam += (0.2 - gl.foam) * Math.min(1, dt * 5);
    if (Math.random() < dt * 2.2) this.sfx('pour', { volume: 0.25, pitch: 1 + gl.level * 0.4 });
    if (gl.level + gl.foam >= 1) this.overflow(gl);
    this.syncDbg();
  }

  private overflow(gl: Glass): void {
    gl.over = true;
    gl.done = true;
    gl.level = 0.8;
    const k = this.k;
    this.sfx('splat', { volume: 0.3, pitch: 1.3 });
    this.juice.puff(gl.x, gl.y - 60 * k, FOAM, 10);
    const spill = this.img(gl.x + 18 * k, gl.y + 74 * k, 'foam', k * 0.9).setDepth(gl.img.depth - 1).setScale(0.01);
    this.tweens.add({ targets: spill, scale: S * k * 0.9, duration: 420, ease: 'Back.easeOut' });
    this.endPour(gl);
  }

  private endPour(gl: Glass): void {
    if (this.pouring !== gl) return;
    this.pouring = null;
    this.stream.clear();
    if (this.bottle) {
      const b = this.bottle;
      this.tweens.killTweensOf(b);
      this.tweens.add({ targets: b, x: this.bottleHome.x, y: this.bottleHome.y, rotation: 0, duration: 320, ease: 'Sine.easeInOut', onComplete: () => b.setDepth(this.depthAt(this.bottleHome.y, 'bottle')) });
    }
    this.tweens.addCounter({ from: gl.foam, to: 0.05, duration: 900, onUpdate: (tw) => { gl.foam = tw.getValue() ?? 0.05; } });
    if (!gl.done && gl.level >= 0.5) gl.done = true;
    if (gl.done) {
      if (!gl.over) { this.sfx('clink', { volume: 0.4, pitch: 1.2 }); this.juice.sparkle(gl.x, gl.y - 60 * this.k, FOCAL.gold, 8); }
    } else if (gl.level > 0.05) {
      this.juice.floatText(gl.x, gl.y - 110 * this.k, this.tt('more'), FOCAL.snow);
    }
    this.syncDbg();
    if (this.glasses.every((g) => g.done)) {
      this.setStep('busy');
      this.time.delayedCall(800, () => this.finale());
    }
  }

  private tick(): void {
    const t = this.time.now / 1000;
    for (const gl of this.glasses) this.drawGlass(gl, t);
    if (this.pouring && this.bottle) {
      const pose = this.pourPose(this.pouring);
      if (Math.abs(this.bottle.rotation - pose.rot) < 0.15) {
        const surf = this.surfaceY(this.pouring);
        this.stream.clear().lineStyle(5 * this.k, GOLD_LIQ, 0.9);
        this.stream.beginPath(); this.stream.moveTo(pose.tip.x, pose.tip.y); this.stream.lineTo(this.pouring.x + 2, surf); this.stream.strokePath();
      }
    }
  }

  /** Bowl half-width (display units at k=1) at height fraction f (0 = bottom of the bowl, 1 = rim). */
  private hw(f: number): number { return 31 * Math.sqrt(Math.max(0, 1 - Math.pow(1 - f, 2.6))); }
  private fracY(gl: Glass, f: number): number { return gl.y + (6 - f * 70) * this.k; }
  private surfaceY(gl: Glass): number { return this.fracY(gl, gl.level + gl.foam); }

  private drawGlass(gl: Glass, t: number): void {
    const g = gl.gfx;
    g.clear();
    if (gl.level <= 0) return;
    const k = this.k;
    const band = (f0: number, f1: number, col: number, a: number) => {
      if (f1 <= f0) return;
      const pts: Phaser.Types.Math.Vector2Like[] = [];
      const n = 8;
      for (let i = 0; i <= n; i++) { const f = f0 + ((f1 - f0) * i) / n; pts.push({ x: gl.x + this.hw(f) * k, y: this.fracY(gl, f) }); }
      for (let i = n; i >= 0; i--) { const f = f0 + ((f1 - f0) * i) / n; pts.push({ x: gl.x - this.hw(f) * k, y: this.fracY(gl, f) }); }
      g.fillStyle(col, a).fillPoints(pts as Phaser.Math.Vector2[], true);
    };
    const L = Math.min(gl.level, 1);
    band(0.02, L, GOLD_LIQ, 0.95);
    band(L, Math.min(1, L + gl.foam), FOAM, 0.95);
    // rising bubbles
    g.fillStyle(0xfffbe8, 0.9);
    for (let i = 0; i < 4; i++) {
      const f = ((t * 0.35 + i * 0.27) % 1) * L;
      g.fillCircle(gl.x + Math.sin(i * 2.1 + t) * this.hw(f) * 0.5 * k, this.fracY(gl, f), 1.8 * k);
    }
  }

  // ───────────────────────── 5. finale ─────────────────────────
  private finale(): void {
    this.setStep('final');
    this.setHint(this.tt('final'));
    const dim = this.add.rectangle(W / 2, H / 2, W, H, FOCAL.ink, 0).setDepth(800);
    this.tweens.add({ targets: dim, fillAlpha: 0.32, duration: 1200, ease: 'Sine.easeInOut' });
    for (const c of this.candles) {
      if (c.glow) { this.tweens.killTweensOf(c.glow); c.glow.setAlpha(0.6); this.tweens.add({ targets: c.glow, scale: 2.4 * this.k, duration: 1400, ease: 'Sine.easeOut' }); this.tweens.add({ targets: c.glow, alpha: { from: 0.5, to: 0.68 }, duration: 380, yoyo: true, repeat: -1, delay: 1400 }); }
    }
    // warm pool over the whole table
    const pool = this.add.image(W / 2, this.fy(0.47), 'glow').setScale(6 * this.k, 5 * this.k).setTint(0xff9a3c).setBlendMode('ADD').setAlpha(0).setDepth(840);
    this.tweens.add({ targets: pool, alpha: 0.16, duration: 1400 });
    this.time.delayedCall(700, () => {
      this.sfx('magic', { volume: 0.45 });
      this.sfx('sparkle', { volume: 0.3 });
      const bx = this.branch ? this.branch.x : W / 2, by = this.branch ? this.branch.y : this.fy(0.6);
      this.juice.sparkle(bx, by, FOCAL.gold, 16);
      this.candles.forEach((c, i) => this.time.delayedCall(200 + i * 180, () => this.juice.sparkle(c.x, c.y - 70 * this.k, 0xffe7a8, 8)));
      this.glasses.forEach((g, i) => this.time.delayedCall(500 + i * 180, () => this.juice.sparkle(g.x, g.y - 40 * this.k, 0xfff7d6, 6)));
    });
    this.time.delayedCall(2200, () => {
      const placementQ = Phaser.Math.Clamp(1 - this.misdrops * 0.06, 0.5, 1);
      const pourQ = this.glasses.reduce((a, g) => a + (g.over ? 0.55 : 1), 0) / Math.max(1, this.glasses.length);
      const quality = 0.5 * placementQ + 0.4 * pourQ + 0.1 * (this.dishes.length / DISHES.length);
      this.setStep('done');
      this.complete({ quality }, { servedOn: dayKey(), dishes: [...this.dishes] });
    });
  }
}
