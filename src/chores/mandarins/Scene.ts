import Phaser from 'phaser';
import { ChoreScene } from '../../core/ChoreScene';
import { audio } from '../../core/audio';
import { dayKey } from '../../core/clock';
import { makeDraggable } from '../../core/input';
import { FOCAL, W, H, FONT_UI, hex, lerpColor } from '../../core/style';
import { label, pill, type Pill } from '../../core/ui';
import { store } from '../../core/save';
import { addKitchen } from '../_shared/kitchen';
import { applyCinematicLook, addLampGlow, ensureLookTextures, LOOK_TEX } from '../../core/look';
import { rngFrom } from '../../scenes/map/canvas';
import { repaintProps } from './paint';
import { bakeCard, bakeFruit, bakeShared, bakeWhole, FRUIT_IDS, FRUITS, key, LIVE, PATTERNS, patternById, R, WEDGES, type Fruit, type Pattern, type Slot } from './art';
import bagUrl from './assets/bag.svg?url';
import leafUrl from './assets/leaf.svg?url';
import plateUrl from './assets/plate.svg?url';
import radiatorUrl from './assets/radiator.svg?url';

/** SVG props are rasterized at 2× → display at half scale. */
const S = 0.5;
const CITRUS = 0xffc35a;
const TAU = Math.PI * 2;
/** Fastest calm peeling speed (rad/s); above it the peel tension climbs, at 1 it tears. */
const CALM = 6;
const R0 = R * 0.17;
/** Grabbed segments float this far above the finger. */
const LIFT = 52;
const TASTE: Fruit[] = ['mandarin', 'orange', 'lemon', 'grapefruit'];

type Step = 'intro' | 'bag' | 'busy' | 'peel' | 'segs' | 'cards' | 'arrange' | 'free' | 'taste' | 'radiator' | 'done';
type Img = Phaser.GameObjects.Image;
type Emitter = Phaser.GameObjects.Particles.ParticleEmitter;

interface Peel { id: Fruit; a0: number; dir: 0 | 1 | -1; th: number; fa: number; max: number; pitch: number; from: number; hold: boolean; la: number; acc: number; om: number; tension: number; tears: number; sfxAt: number; mistAt: number; drawn: number }
interface Wedge { img: Img; a: number; gone: boolean }
interface Seg { img: Img; type: Fruit; threads: Img[]; home: { x: number; y: number }; slot: number; ready: boolean }
interface Ghost extends Slot { img: Img; taken: boolean }
/** Saved in save.chores.mandarins.state. Older saves only have servedOn + leaf; everything else is optional. */
interface Saved { servedOn?: string; leaf?: boolean; spirals?: number; leaves?: number; nose?: number; plates?: Record<string, number> }

/**
 * MANDARINS — peel two fruits in one long spiral each, pull out the segments and pick off the white threads,
 * lay a pattern on a gzhel dish, guess fruits blindfolded, then dry the peels on the radiator (the cat approves… loudly).
 * URL params: mandFast=1 (short peel, 2 taste rounds), mandSeed=…, mandDone=N (pretend timesDone), mandLeaf=0|1, mandFruit=<id> (2nd fruit).
 */
export default class MandarinsScene extends ChoreScene {
  private step: Step = 'intro';
  private rnd: () => number = Math.random;
  private fast = false;
  private runs = 0;
  private saved: Saved = {};
  private tableY = 0;
  private work = { x: W / 2, y: 0 };
  private rowsY: [number, number] = [0, 0];
  private pile = { x: 0, y: 0 };
  private heap = { x: 0, y: 0 };
  private heapPlate!: Img;
  private radiator!: Img;
  private fruits: Fruit[] = [];
  private wholes: Img[] = [];
  private idx = 0;
  private leafOn = -1;
  // peel
  private pr: Peel | null = null;
  private skin?: Img;
  private ribbonG!: Phaser.GameObjects.Graphics;
  private grip!: Img;
  private guide!: Img;
  private guideT = { a: 0 };
  private mist!: Emitter;
  private twinkle!: Emitter;
  private leaf?: Img;
  private leafBonus = false;
  private tearsAll: number[] = [];
  private peelImgs: Img[] = [];
  // segments
  private wedges: Wedge[] = [];
  private pull: { w: Wedge; sx: number; sy: number } | null = null;
  private segs: Seg[] = [];
  private curSegs: Seg[] = [];
  // plate
  private cards: { id: Pattern | 'free'; box: Phaser.GameObjects.Container; x: number; y: number }[] = [];
  private pattern: Pattern | 'free' = 'star';
  private dish = { x: W / 2, y: 0, s: 1 };
  private dishImg?: Img;
  private ghosts: Ghost[] = [];
  private held: { s: Seg; sx: number; sy: number; moved: boolean } | null = null;
  private acc: number[] = [];
  private misdrops = 0;
  private donePill?: Pill;
  // taste
  private round = 0;
  private rounds: Fruit[] = [];
  private truth: Fruit = 'mandarin';
  private clues = 0;
  private wrong = 0;
  private noseHits = 0;
  private nose: number[] = [];
  private tasteUi?: Phaser.GameObjects.Container;
  private roundUi?: Phaser.GameObjects.Container;
  private answers: { id: Fruit; img: Img; x: number; y: number }[] = [];
  private morePill?: Pill;

  constructor() { super('mandarins'); }

  preload(): void {
    const svg = (k: string, u: string) => this.load.svg(`mandarins.${k}`, u, { scale: 2 });
    svg('bag', bagUrl); svg('leaf', leafUrl); svg('plate', plateUrl); svg('radiator', radiatorUrl);
  }

  protected build(): void {
    audio.playMusic('kitchen');
    // scene instances are reused → reset per-run state
    Object.assign(this, {
      step: 'intro', wholes: [], idx: 0, leafOn: -1, pr: null, skin: undefined, leaf: undefined, leafBonus: false, tearsAll: [], peelImgs: [],
      wedges: [], pull: null, segs: [], curSegs: [], cards: [], ghosts: [], held: null, acc: [], misdrops: 0, donePill: undefined,
      round: 0, rounds: [], clues: 0, wrong: 0, noseHits: 0, nose: [], tasteUi: undefined, roundUi: undefined, answers: [], morePill: undefined, dishImg: undefined,
    });
    const q = new URLSearchParams(location.search);
    this.fast = q.get('mandFast') === '1';
    const rec = store.chore('mandarins');
    this.saved = { ...((rec.state as Saved | undefined) ?? {}) };
    this.runs = q.has('mandDone') ? Number(q.get('mandDone')) || 0 : rec.timesDone;
    const seed = q.get('mandSeed');
    this.rnd = seed ? rngFrom(seed) : Math.random;

    // the second fruit: whatever has just been unlocked, later a random one
    const open = FRUIT_IDS.filter((f) => FRUITS[f].unlock <= this.runs);
    const fresh = open.find((f) => FRUITS[f].unlock === this.runs);
    const forced = q.get('mandFruit') as Fruit | null;
    const second = forced && FRUIT_IDS.includes(forced) ? forced : fresh ?? open[Math.floor(this.rnd() * open.length)];
    this.fruits = ['mandarin', second];
    // leaves: rare (1 in 4), but nobody waits longer than their third visit
    const lf = q.get('mandLeaf');
    const lucky = lf !== null ? lf === '1' : this.rnd() < 0.25 || (this.runs >= 2 && !this.saved.leaves && !this.saved.leaf);
    if (lucky) this.leafOn = 0;

    ensureLookTextures(this);
    repaintProps(this);
    bakeShared(this, H);
    TASTE.forEach((f) => bakeWhole(this, f));
    new Set(this.fruits).forEach((f) => bakeFruit(this, f));

    this.tableY = addKitchen(this).tableY;
    const tableH = H - this.tableY;
    this.rowsY = [H - Math.min(200, tableH * 0.27), H - Math.min(80, tableH * 0.105)];
    this.work = { x: W / 2, y: Math.round(this.tableY + Math.min(270, tableH * 0.32)) };
    this.heap = { x: 82, y: this.tableY + 74 };
    this.pile = { x: W - 82, y: this.tableY + 74 };
    const room = this.rowsY[0] - 70 - this.tableY;
    this.dish = { x: W / 2, y: Math.round(this.tableY + 8 + room / 2), s: Math.min(1.06, room / 470) };

    const shelfY = Math.max(330, this.tableY * 0.62);
    const top = Math.max(this.tableY - 165, shelfY + 26);
    const rs = Math.min(1, (this.tableY + 12 - top) / 150);
    this.radiator = this.add.image(165, top + 75 * rs, 'mandarins.radiator').setScale(S * rs).setDepth(-5);
    this.heapPlate = this.add.image(this.heap.x, this.heap.y, 'mandarins.plate').setScale(S * 0.4).setDepth(1);
    this.add.image(this.pile.x, this.pile.y, 'mandarins.plate').setScale(S * 0.4).setDepth(1);

    this.ribbonG = this.add.graphics().setDepth(58);
    this.grip = this.add.image(0, 0, LOOK_TEX.bloom).setDisplaySize(130, 130).setTint(0xfff0b0).setBlendMode('ADD').setDepth(59).setVisible(false);
    this.guide = this.add.image(0, 0, 'glow').setScale(0.55).setTint(0xffffff).setAlpha(0.8).setDepth(61).setVisible(false);
    const em = (tex: string, cfg: Phaser.Types.GameObjects.Particles.ParticleEmitterConfig) => this.add.particles(0, 0, tex, { emitting: false, blendMode: 'ADD', ...cfg }).setDepth(62);
    this.mist = em('dot', { speed: { min: 30, max: 150 }, scale: { start: 0.34, end: 0 }, alpha: { start: 0.75, end: 0 }, lifespan: { min: 350, max: 800 }, gravityY: 60, tint: [CITRUS, 0xffe6a0, 0xfff6d8], maxAliveParticles: 70 });
    this.twinkle = em('spark', { speed: { min: 20, max: 120 }, scale: { start: 0.5, end: 0 }, lifespan: { min: 350, max: 700 }, rotate: { min: 0, max: 180 }, tint: [0xfff4c0, 0xffd070], maxAliveParticles: 40 });

    (window as unknown as { __mandarins: unknown }).__mandarins = { toJSON: () => this.snapshot() };
    this.buildBag();
    addLampGlow(this, W / 2, this.tableY - 40, 0xffa646, 700, { depth: 900, alpha: 0.2 });
    applyCinematicLook(this, { grain: 0.2 });
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.onDown(p));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.onMove(p));
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => this.onUp(p));
    this.input.on('pointerupoutside', (p: Phaser.Input.Pointer) => this.onUp(p));
  }

  // ───────────────────────── helpers ─────────────────────────
  private setStep(s: Step): void {
    this.step = s;
    (window as unknown as { __mandarinsStep: Step }).__mandarinsStep = s;
  }

  /** Everything the e2e script needs (window.__mandarins, JSON-serialisable). */
  private snapshot() {
    const p = this.pr;
    return {
      step: this.step, idx: this.idx, runs: this.runs, fruits: this.fruits, work: this.work, r: R, lift: LIFT,
      peel: p && { th: p.th, max: p.max, angle: this.gripAngle(), tension: p.tension, tears: p.tears, hold: p.hold },
      leaf: this.leaf && !this.leafBonus && this.step === 'peel' ? { x: this.leaf.x + 34, y: this.leaf.y - 20 } : null, leafBonus: this.leafBonus,
      bag: { x: this.work.x, y: this.work.y + 30 },
      wedges: this.wedges.filter((w) => !w.gone).map((w) => w.a),
      threads: this.curSegs.filter((s) => s.ready).flatMap((s) => s.threads.map((t) => ({ x: t.x, y: t.y }))),
      cards: this.cards.map((c) => ({ id: c.id, x: c.x, y: c.y })), pattern: this.pattern, dish: this.dish,
      ghosts: this.ghosts.map((g) => ({ x: g.x, y: g.y, taken: g.taken })),
      tray: this.segs.filter((s) => s.ready && s.slot < 0).map((s) => ({ x: s.img.x, y: s.img.y, type: s.type })),
      placed: this.segs.filter((s) => s.slot >= 0).length, acc: this.acc, misdrops: this.misdrops,
      done: this.donePill ? { x: this.donePill.x, y: this.donePill.y } : null,
      round: this.round, rounds: this.rounds.length, truth: this.truth, clues: this.clues, answers: this.answers.map((a) => ({ id: a.id, x: a.x, y: a.y })),
      more: this.morePill?.visible ? { x: this.morePill.x, y: this.morePill.y } : null, noseHits: this.noseHits,
      pile: this.pile, radiator: { x: this.radiator.x, y: this.radiator.y }, tears: this.tearsAll, quality: this.quality(),
    };
  }

  /** Big friendly word in the middle of the action (white-on-ink pill, easier to read than floatText). */
  private shout(text: string, x: number, y: number, color: number = FOCAL.gold, depth = 1200): void {
    const tx = this.add.text(0, 0, text, { fontFamily: FONT_UI, fontSize: '40px', fontStyle: 'bold', color: hex(color), align: 'center', stroke: hex(FOCAL.ink), strokeThickness: 7, wordWrap: { width: 620 } })
      .setOrigin(0.5).setDepth(depth);
    tx.setPosition(Phaser.Math.Clamp(x, tx.width / 2 + 16, W - tx.width / 2 - 16), y).setScale(0.4);
    this.tweens.add({ targets: tx, scale: 1, duration: 300, ease: 'Back.easeOut' });
    this.tweens.add({ targets: tx, y: y - 46, alpha: 0, delay: 1050, duration: 550, ease: 'Sine.easeIn', onComplete: () => tx.destroy() });
  }

  private bloomAt(x: number, y: number, size: number, color: number, depth: number, ms = 520): void {
    const g = this.add.image(x, y, LOOK_TEX.bloom).setDisplaySize(size, size).setTint(color).setBlendMode('ADD').setAlpha(0).setDepth(depth);
    this.tweens.add({ targets: g, alpha: 0.75, duration: ms * 0.35, yoyo: true, hold: ms * 0.2, onComplete: () => g.destroy() });
  }

  private quality(): number {
    const avg = (a: number[], d: number) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : d);
    const peelQ = avg(this.tearsAll.map((n) => Math.max(0.3, 1 - n * 0.2)), 1);
    const plateQ = Math.max(0.3, avg(this.acc, 0.95) - this.misdrops * 0.03);
    const bonus = this.tearsAll.filter((n) => n === 0).length * 0.03 + (this.leafBonus ? 0.05 : 0) + 0.02;
    return Math.min(1, 0.35 * peelQ + 0.35 * plateQ + 0.3 * avg(this.nose, 1) + bonus);
  }

  // ───────────────────────── 1. bag ─────────────────────────
  private buildBag(): void {
    const bx = this.work.x, by = this.work.y - 10;
    [[-46, 14], [44, 8], [0, 74]].forEach(([ox, oy], i) => {
      const f: Fruit = i === 1 ? this.fruits[1] : 'mandarin';
      this.wholes.push(this.add.image(bx + ox, by + oy, key.whole(f)).setScale(0.68 * FRUITS[f].size).setDepth(10).setAngle(Phaser.Math.Between(-16, 16)));
    });
    const bag = this.add.image(bx, by, 'mandarins.bag').setScale(S).setDepth(20).setInteractive({ useHandCursor: true });
    const sway = this.tweens.add({ targets: bag, angle: { from: -1.5, to: 1.5 }, duration: 1600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.setHint(this.tt('bag'));
    this.setStep('bag');
    bag.once('pointerdown', () => {
      this.setStep('busy');
      sway.stop();
      this.sfx('whoosh', { volume: 0.5 });
      this.tweens.add({ targets: bag, angle: -28, x: bx - 30, duration: 320, ease: 'Back.easeOut' });
      this.wholes.forEach((m, i) => {
        const tx = W / 2 + (i - 1) * 170, ty = this.rowsY[1] - 20;
        this.time.delayedCall(140 + i * 130, () => {
          m.setDepth(30);
          this.juice.arcTo(m, tx, ty, 150, 520, () => {
            this.sfx('drop', { volume: 0.4, pitch: 0.9 + i * 0.08 });
            this.juice.puff(tx, ty + 44, 0xfff1d6, 4);
          });
          this.tweens.add({ targets: m, angle: tx > m.x ? 360 : -360, duration: 760, ease: 'Cubic.easeOut' });
        });
      });
      this.time.delayedCall(1200, () => {
        this.tweens.add({ targets: bag, scaleY: S * 0.7, y: by + 40, angle: -60, x: -80, alpha: 0, duration: 550, ease: 'Sine.easeIn', onComplete: () => bag.destroy() });
        // the third one is for the cat's nose later: it rolls to the side of the table
        const spare = this.wholes[2];
        this.tweens.add({ targets: spare, x: W - 60, y: this.pile.y + 120, angle: 300, scale: 0.5, duration: 700, ease: 'Sine.easeInOut' });
        spare.setDepth(3);
        // the second one waits on the left, clear of the segment rows
        this.tweens.add({ targets: this.wholes[1], x: 62, y: this.pile.y + 130, angle: -360, duration: 700, ease: 'Sine.easeInOut' });
        this.time.delayedCall(250, () => this.startFruit(0));
      });
    });
  }

  // ───────────────────────── 2. peel ─────────────────────────
  private startFruit(i: number): void {
    this.idx = i;
    this.setStep('busy');
    const m = this.wholes[i];
    m.setDepth(40);
    this.sfx('pop', { volume: 0.4, pitch: 1.1 });
    this.tweens.add({ targets: m, angle: 0, scale: R / 66, duration: 460, ease: 'Sine.easeInOut' });
    this.juice.arcTo(m, this.work.x, this.work.y, 110, 460, () => { m.setVisible(false); this.buildPeel(); });
  }

  private buildPeel(): void {
    const { x, y } = this.work, id = this.fruits[this.idx];
    const live = this.textures.get(key.live) as Phaser.Textures.CanvasTexture;
    const c = live.getContext();
    c.globalCompositeOperation = 'source-over';
    c.clearRect(0, 0, LIVE, LIVE);
    c.drawImage(this.textures.get(key.skin(id)).getSourceImage() as HTMLCanvasElement, 0, 0);
    live.refresh();
    this.add.ellipse(x + 8, y + R * 0.34, R * 2.08, R * 1.6, 0x40203a, 0.24).setDepth(38).setName('shadow');
    this.wedges = Array.from({ length: WEDGES }, (_, k) => {
      const a = -Math.PI / 2 + (k * TAU) / WEDGES;
      const img = this.add.image(x, y, key.wedge(id));
      img.setOrigin(0.5, 1 - 3 / img.height).setRotation(a + Math.PI / 2).setDepth(41);
      return { img, a, gone: false };
    });
    this.skin = this.add.image(x, y, key.live).setDepth(50);
    this.juice.squash(this.skin, 0.06);
    const turns = this.fast ? 1.5 : 3;
    this.pr = { id, a0: Math.PI, dir: 0, th: 0, fa: 0, max: turns * TAU, pitch: (R - R0) / turns, from: 0, hold: false, la: 0, acc: 0, om: 0, tension: 0, tears: 0, sfxAt: 0, mistAt: 0, drawn: 0 };
    const withLeaf = this.idx === this.leafOn;
    if (withLeaf) {
      this.leaf = this.add.image(x + 4, y - 4, 'mandarins.leaf').setScale(S * 1.7).setDepth(56).setOrigin(0.05, 0.85).setAngle(-6);
      this.juice.sway(this.leaf, 5, 1300);
      this.bloomAt(x, y, 460, FOCAL.gold, 39, 1500);
      this.juice.sparkle(x + 40, y - 20, FOCAL.pineLight, 12);
      this.sfx('magic', { volume: 0.35 });
    }
    const fresh = this.idx === 1 && this.fruits[1] !== 'mandarin' && FRUITS[this.fruits[1]].unlock === this.runs;
    this.setHint(withLeaf ? this.tt('peelLeaf') : fresh ? this.tt('peelNew', { fruit: this.tt('f.' + id) }) : this.tt('peel'));
    this.showGuide();
    this.setStep('peel');
  }

  /** A glowing fingertip circles the fruit until the player starts. */
  private showGuide(): void {
    this.tweens.killTweensOf(this.guideT);
    this.guideT.a = Math.PI;
    this.guide.setVisible(true);
    this.tweens.add({
      targets: this.guideT, a: Math.PI + TAU, duration: 2600, repeat: -1,
      onUpdate: () => { const a = this.guideT.a, r = R * 0.72; this.guide.setPosition(this.work.x + Math.cos(a) * r, this.work.y + Math.sin(a) * r); },
    });
  }

  private hideGuide(): void { this.tweens.killTweensOf(this.guideT); this.guide.setVisible(false); }

  private gripAngle(): number { const p = this.pr; return p ? p.a0 + (p.dir || 1) * p.th : 0; }
  private gripR(th: number): number { const p = this.pr!; return R0 + (R - R0) * (th / p.max); }

  private peelDown(p: Phaser.Input.Pointer): void {
    const pr = this.pr!, dx = p.x - this.work.x, dy = p.y - this.work.y, d = Math.hypot(dx, dy);
    if (this.leaf && !this.leafBonus && Math.hypot(p.x - this.leaf.x - 34, p.y - this.leaf.y + 20) < 56) { this.pickLeaf(); return; }
    if (d > R * 1.75) return;
    const a = Math.atan2(dy, dx);
    if (pr.th === 0) pr.a0 = a;
    else if (Math.abs(Phaser.Math.Angle.Wrap(a - this.gripAngle())) > 1.25 && d > 34) {
      // too far from the cut: show where to grab
      this.grip.setAlpha(1);
      this.bloomAt(this.grip.x, this.grip.y, 220, 0xfff0b0, 60);
      this.sfx('tap', { volume: 0.2, pitch: 0.8 });
      return;
    }
    pr.hold = true; pr.la = a;
    // grabbed behind the cut → the finger first has to catch up with it (no free progress from scribbling)
    pr.fa = pr.th + (pr.th ? Math.min(0, Phaser.Math.Angle.Wrap(a - this.gripAngle()) * pr.dir) : 0);
    pr.acc = 0; pr.om = 0;
    this.hideGuide();
    this.sfx('tap', { volume: 0.25, pitch: 1.3 });
  }

  private peelMove(p: Phaser.Input.Pointer): void {
    const pr = this.pr!, dx = p.x - this.work.x, dy = p.y - this.work.y, d = Math.hypot(dx, dy);
    if (d < 16 || d > R * 2.6) return;
    const a = Math.atan2(dy, dx), da = Phaser.Math.Angle.Wrap(a - pr.la);
    pr.la = a;
    if (Math.abs(da) > 1.6) { pr.tension += 0.3; return; } // darted across the middle
    if (!pr.dir) { if (Math.abs(da) < 0.01) return; pr.dir = da > 0 ? 1 : -1; }
    pr.acc += Math.abs(da);
    pr.fa += da * pr.dir;
    if (pr.fa > pr.th) { pr.th = Math.min(pr.max, pr.fa); this.cut(); }
    if (pr.th >= pr.max) this.peelDone();
  }

  /** Erase the freshly peeled arc from the live skin canvas, leaving a cream pith edge along the cut. */
  private cut(): void {
    const pr = this.pr!;
    if (pr.th - pr.drawn < 0.05 && pr.th < pr.max) return;
    const live = this.textures.get(key.live) as Phaser.Textures.CanvasTexture;
    const c = live.getContext(), m = LIVE / 2, a0 = Math.max(0, pr.drawn - 0.04), n = Math.max(2, Math.ceil((pr.th - a0) / 0.09));
    const path = () => {
      c.beginPath();
      for (let i = 0; i <= n; i++) {
        const t = a0 + ((pr.th - a0) * i) / n, a = pr.a0 + pr.dir * t, r = this.gripR(t);
        if (i) c.lineTo(m + Math.cos(a) * r, m + Math.sin(a) * r); else c.moveTo(m + Math.cos(a) * r, m + Math.sin(a) * r);
      }
    };
    c.lineCap = 'butt'; c.lineJoin = 'round';
    c.globalCompositeOperation = 'source-atop';
    path(); c.strokeStyle = '#ffeccb'; c.lineWidth = pr.pitch + 9; c.stroke();
    c.globalCompositeOperation = 'destination-out';
    path(); c.lineWidth = pr.pitch + 1; c.stroke();
    if (a0 < TAU) { // first turn: clear everything between the cut and the stem too
      c.beginPath(); c.moveTo(m, m);
      for (let i = 0; i <= n; i++) { const t = a0 + ((pr.th - a0) * i) / n, a = pr.a0 + pr.dir * t, r = this.gripR(t); c.lineTo(m + Math.cos(a) * r, m + Math.sin(a) * r); }
      c.closePath(); c.fill();
      c.beginPath(); c.arc(m, m, 6, 0, TAU); c.fill();
    }
    if (pr.th > pr.max - TAU) { // last turn: nothing outside it remains
      const b0 = pr.a0 + pr.dir * Math.max(a0, pr.max - TAU), b1 = pr.a0 + pr.dir * pr.th, r = this.gripR(pr.th);
      c.beginPath(); c.arc(m, m, (r + R + 10) / 2, b0, b1, pr.dir < 0); c.lineWidth = R + 10 - r; c.stroke();
    }
    c.globalCompositeOperation = 'source-over';
    live.refresh();
    pr.drawn = pr.th;
  }

  update(): void {
    // real time, not Phaser's smoothed delta: after a slow frame the queued moves must not look like a fast swipe
    const now = performance.now(), real = (now - this.lastTick) / 1000;
    this.lastTick = now;
    const pr = this.pr;
    if (!pr || this.step !== 'peel') return;
    const dt = Phaser.Math.Clamp(real, 0.004, 1), limit = CALM * FRUITS[pr.id].tough;
    const inst = pr.acc / dt;
    pr.acc = 0;
    const jerk = Math.abs(inst - pr.om);
    pr.om += (inst - pr.om) * (1 - Math.exp(-dt / 0.16));
    if (pr.hold && pr.om > limit) pr.tension += (pr.om - limit) * 0.36 * Math.min(dt, 0.1);
    else pr.tension -= 0.9 * dt;
    if (pr.hold && jerk > limit * 2.2) pr.tension += 0.7 * Math.min(dt, 0.1);
    pr.tension = Math.max(0, pr.tension);
    const a = this.gripAngle(), r = this.gripR(pr.th), x = this.work.x + Math.cos(a) * r, y = this.work.y + Math.sin(a) * r;
    this.grip.setVisible(true).setPosition(x, y).setAlpha(pr.hold ? 0.3 : 0.6 + Math.sin(this.time.now / 180) * 0.25);
    if (pr.th > 0 && pr.th - pr.sfxAt > 0.75) { pr.sfxAt = pr.th; this.sfx('peel', { volume: 0.22, pitch: 0.95 + pr.th / pr.max * 0.35 }); }
    if (pr.th - pr.mistAt > 0.16) {
      pr.mistAt = pr.th;
      this.mist.emitParticleAt(x, y, 3);
      if (Math.floor(pr.th / 0.16) % 3 === 0) this.twinkle.emitParticleAt(x, y, 1);
    }
    if (pr.tension > 0.45 && pr.hold) this.warn();
    this.drawRibbon(x, y, a);
    if (pr.tension >= 1) this.tear(x, y);
  }

  private warnedAt = 0;
  private lastTick = 0;
  private warn(): void {
    if (this.time.now - this.warnedAt < 2200) return;
    this.warnedAt = this.time.now;
    this.setHint(this.tt('slow'));
    this.sfx('paper', { volume: 0.2, pitch: 1.4 });
  }

  /** The loose end: a ribbon curling away from the cut, pith side up. Stretched peel gets thin and pale-red. */
  private drawRibbon(px: number, py: number, a: number): void {
    const pr = this.pr!, g = this.ribbonG, f = FRUITS[pr.id];
    g.clear();
    const len = Math.min(290, (pr.th - pr.from) * 24);
    if (len < 8) return;
    const n = Math.ceil(len / 9), ds = len / n, ten = Math.min(1, pr.tension), dir = pr.dir || 1;
    const wob = Math.sin(this.time.now / 260) * 0.05 + (ten > 0.4 ? Math.sin(this.time.now / 25) * 0.05 * ten : 0);
    const w0 = Math.min(34, pr.pitch * 0.86) * (1 - ten * 0.42);
    const pts: number[][] = [];
    let x = px, y = py;
    for (let i = 0; i <= n; i++) {
      const s = i * ds, h = a - dir * (0.25 + wob * (s / 60) + 2.5 * Math.pow(s / 150, 1.45));
      const w = w0 * Math.min(1, 0.35 + (len - s) / 46);
      pts.push([x, y, -Math.sin(h) * w * 0.5, Math.cos(h) * w * 0.5]);
      x += Math.cos(h) * ds; y += Math.sin(h) * ds;
    }
    const strip = (col: number, alpha: number, k0: number, k1: number, ox = 0, oy = 0) => {
      g.fillStyle(col, alpha);
      for (let i = pts.length - 1; i > 0; i--) {
        const [ax, ay, au, av] = pts[i], [bx, by, bu, bv] = pts[i - 1];
        g.fillTriangle(ax + au * k0 + ox, ay + av * k0 + oy, ax + au * k1 + ox, ay + av * k1 + oy, bx + bu * k0 + ox, by + bv * k0 + oy);
        g.fillTriangle(ax + au * k1 + ox, ay + av * k1 + oy, bx + bu * k0 + ox, by + bv * k0 + oy, bx + bu * k1 + ox, by + bv * k1 + oy);
      }
    };
    strip(0x40203a, 0.22, -1, 1, 6, 10);
    strip(lerpColor(f.lo, 0xd8434e, ten * 0.7), 1, -1.14, 1.14);
    strip(lerpColor(f.skin, 0xd8434e, ten * 0.6), 1, -1, 1);
    strip(lerpColor(0xffeccb, 0xffb0a0, ten * 0.6), 1, -0.72, 0.72);
    strip(0xffffff, 0.45, -0.46, -0.16);
  }

  private tear(x: number, y: number): void {
    const pr = this.pr!;
    pr.tears++; pr.hold = false; pr.tension = 0; pr.om = 0; pr.from = pr.th;
    this.sfx('paper', { volume: 0.45, pitch: 1.2 });
    this.sfx('wrong', { volume: 0.15 });
    this.mist.emitParticleAt(x, y, 14);
    this.ribbonG.clear();
    this.flyPeel(this.add.image(x, y, key.bit(pr.id)).setDepth(60).setScale(1.2), 0.5);
    if (this.skin) this.juice.wobble(this.skin, 4);
    this.setHint(this.tt('torn'));
  }

  private flyPeel(img: Img, scale: number, done?: () => void): void {
    const n = this.peelImgs.push(img);
    const tx = this.pile.x + Phaser.Math.Between(-22, 22), ty = this.pile.y + Phaser.Math.Between(-16, 16);
    this.tweens.add({ targets: img, scale, rotation: img.rotation + Phaser.Math.FloatBetween(-2, 2), duration: 560, ease: 'Sine.easeInOut' });
    this.juice.arcTo(img, tx, ty, 100, 560, () => { img.setDepth(5 + n); this.sfx('drop', { volume: 0.18, pitch: 1.4 }); done?.(); });
  }

  private pickLeaf(): void {
    if (!this.leaf || this.leafBonus) return;
    this.leafBonus = true;
    const leaf = this.leaf;
    this.tweens.killTweensOf(leaf);
    this.sfx('magic', { volume: 0.4, pitch: 1.3 });
    this.juice.sparkle(leaf.x + 30, leaf.y - 16, FOCAL.pineLight, 14);
    leaf.setDepth(70);
    this.tweens.add({ targets: leaf, angle: 376, scale: S * 1.1, duration: 700, ease: 'Sine.easeInOut' });
    this.juice.arcTo(leaf, this.heap.x - 20, this.heap.y + 14, 120, 700, () => leaf.setDepth(20));
    this.setHint(this.tt('peel'));
  }

  private peelDone(): void {
    const pr = this.pr!;
    if (this.step !== 'peel') return;
    this.setStep('busy');
    this.hideGuide();
    this.grip.setVisible(false);
    this.ribbonG.clear();
    this.skin?.destroy();
    this.skin = undefined;
    this.tearsAll.push(pr.tears);
    if (this.leaf && !this.leafBonus) this.pickLeaf(); // nobody loses the lucky leaf
    const { x, y } = this.work, whole = pr.tears === 0;
    const sp = this.add.image(x, y, whole ? key.spiral(pr.id) : key.bit(pr.id)).setDepth(80).setScale(0.2);
    this.mist.emitParticleAt(x, y, 20);
    this.sfx('peel', { volume: 0.4, pitch: 0.9 });
    if (whole) {
      // the proud moment: the whole spiral rises, spins and springs like a coil
      this.bloomAt(x, y - 30, 620, FOCAL.gold, 79, 1700);
      this.sfx('chime', { volume: 0.4 });
      this.time.delayedCall(350, () => { this.sfx('sparkle', { volume: 0.35 }); this.juice.sparkle(x, y - 40, FOCAL.gold, 18); });
      this.tweens.add({ targets: sp, scale: 1.18, y: y - 40, rotation: -TAU * 0.8, duration: 800, ease: 'Back.easeOut' });
      this.tweens.add({ targets: sp, scaleY: 1.04, duration: 220, yoyo: true, repeat: 1, delay: 820, ease: 'Sine.easeInOut' });
      this.shout(this.tt('spiral'), x, y - R - 60);
    } else {
      this.tweens.add({ targets: sp, scale: 1.1, y: y - 40, duration: 380, ease: 'Back.easeOut' });
      this.shout(this.tt('pieces', { n: pr.tears + 1 }), x, y - R - 60, FOCAL.snow);
    }
    this.time.delayedCall(whole ? 1550 : 650, () => { this.flyPeel(sp, whole ? 0.42 : 0.5); this.startSplit(); });
  }

  // ───────────────────────── 3. segments & threads ─────────────────────────
  private startSplit(): void {
    this.pr = null;
    this.curSegs = [];
    this.setHint(this.tt('split'));
    // one wedge peeks out as a hint
    const w = this.wedges[0];
    this.tweens.add({ targets: w.img, y: this.work.y - 12, duration: 380, yoyo: true, repeat: 2, ease: 'Sine.easeInOut' });
    this.setStep('segs');
  }

  private segsDown(p: Phaser.Input.Pointer): void {
    let best: { s: Seg; t: Img } | null = null, bd = 58;
    for (const s of this.curSegs) if (s.ready) for (const t of s.threads) {
      const d = Math.min(Math.hypot(p.x - t.x, p.y - t.y), Math.hypot(p.x - s.img.x, p.y - s.img.y) + 8);
      if (d < bd) { bd = d; best = { s, t }; }
    }
    if (best) { this.pickThread(best.s, best.t); return; }
    const dx = p.x - this.work.x, dy = p.y - this.work.y;
    if (Math.hypot(dx, dy) > R * 1.3) return;
    const a = Math.atan2(dy, dx);
    let w: Wedge | null = null, wd = 0.75;
    for (const q of this.wedges) if (!q.gone) { const d = Math.abs(Phaser.Math.Angle.Wrap(a - q.a)); if (d < wd) { wd = d; w = q; } }
    if (!w) return;
    this.pull = { w, sx: p.x, sy: p.y };
    this.tweens.killTweensOf(w.img);
    w.img.setPosition(this.work.x, this.work.y).setDepth(47);
    this.sfx('squish', { volume: 0.18, pitch: 1.4 });
  }

  private segsMove(p: Phaser.Input.Pointer): void {
    const { w, sx, sy } = this.pull!;
    const dx = p.x - sx, dy = p.y - sy, ox = Math.cos(w.a), oy = Math.sin(w.a);
    const r = Math.max(0, dx * ox + dy * oy);
    // sticky at first, then it lets go
    const k = r * 0.55;
    w.img.setPosition(this.work.x + ox * k, this.work.y + oy * k).setRotation(w.a + Math.PI / 2 + Phaser.Math.Clamp((-dx * oy + dy * ox) / 400, -0.2, 0.2));
    if (r > 74) this.detach(w);
  }

  private detach(w: Wedge): void {
    this.pull = null;
    w.gone = true;
    const sh = this.children.getByName('shadow') as Phaser.GameObjects.Ellipse | null;
    sh?.setAlpha(this.wedges.filter((q) => !q.gone).length / WEDGES);
    const n = this.curSegs.length, id = this.fruits[this.idx], img = w.img;
    const mx = img.x + Math.cos(w.a) * 70, my = img.y + Math.sin(w.a) * 70;
    this.sfx('pop', { volume: 0.3, pitch: 1 + n * 0.05 });
    this.sfx('squish', { volume: 0.2, pitch: 1.2 });
    this.mist.emitParticleAt(mx, my, 7);
    img.setTexture(key.seg(id)).setOrigin(0.5).setPosition(mx, my).setDepth(46);
    const home = { x: 105 + (n % 4) * 170, y: this.rowsY[n < 4 ? 0 : 1] };
    const s: Seg = { img, type: id, threads: [], home, slot: -1, ready: false };
    this.curSegs.push(s);
    this.tweens.add({ targets: img, rotation: Phaser.Math.FloatBetween(-0.2, 0.2), scale: 0.88, duration: 420 });
    this.juice.arcTo(img, home.x, home.y, 90, 420, () => {
      const cnt = this.rnd() < 0.4 ? 2 : 1;
      for (let i = 0; i < cnt; i++) {
        const t = this.add.image(home.x + (cnt === 2 ? (i ? 10 : -10) : 0), home.y + (cnt === 2 ? (i ? 24 : -22) : 0), key.pith(n + i)).setScale(0.75).setAlpha(0).setAngle(this.rnd() * 60 - 30).setDepth(48);
        this.tweens.add({ targets: t, alpha: 1, duration: 160 });
        s.threads.push(t);
      }
      s.ready = true;
      if (this.wedges.every((q) => q.gone)) this.children.list.filter((o) => o.name === 'shadow').forEach((o) => o.destroy());
    });
    if (n === 1 || this.wedges.every((q) => q.gone)) this.setHint(this.tt('threads'));
  }

  private pickThread(s: Seg, t: Img): void {
    s.threads.splice(s.threads.indexOf(t), 1);
    this.sfx('tap', { volume: 0.3, pitch: 1.5 });
    this.sfx('peel', { volume: 0.12, pitch: 1.7 });
    this.tweens.add({ targets: t, x: t.x + Phaser.Math.Between(-50, 50), y: t.y - 90, angle: t.angle + 160, scaleX: 0.4, alpha: 0, duration: 520, ease: 'Sine.easeOut', onComplete: () => t.destroy() });
    if (s.threads.length) return;
    // clean: it glows
    const clean = this.curSegs.filter((q) => q.ready && !q.threads.length).length;
    this.bloomAt(s.img.x, s.img.y, 230, 0xffd27a, 49);
    this.sfx('ding', { volume: 0.2, pitch: 0.9 + clean * 0.07 });
    this.twinkle.emitParticleAt(s.img.x, s.img.y, 5);
    this.juice.squash(s.img, 0.08);
    if (clean === WEDGES) { this.setStep('busy'); this.time.delayedCall(550, () => this.stash()); }
  }

  /** Clean segments hop onto the left saucer; then the next fruit or the plate. */
  private stash(): void {
    this.curSegs.forEach((s, k) => this.time.delayedCall(k * 55, () => {
      const n = this.segs.push(s) - 1, a = n * 2.4, d = 8 + (n % 5) * 7;
      s.ready = false;
      this.tweens.killTweensOf(s.img);
      s.img.setDepth(4 + n * 0.01);
      this.tweens.add({ targets: s.img, scale: 0.4, rotation: a, duration: 420 });
      this.juice.arcTo(s.img, this.heap.x + Math.cos(a) * d, this.heap.y + Math.sin(a) * d * 0.8, 80, 420, () => { if (k % 3 === 0) this.sfx('drop', { volume: 0.15, pitch: 1.6 }); });
    }));
    this.time.delayedCall(WEDGES * 55 + 500, () => { this.curSegs = []; if (this.idx + 1 < this.fruits.length) this.startFruit(this.idx + 1); else this.startCards(); });
  }

  // ───────────────────────── 4. plate art ─────────────────────────
  private startCards(): void {
    this.dishImg = this.add.image(this.dish.x, this.dish.y + 60, key.dish).setScale(this.dish.s).setDepth(30).setAlpha(0);
    this.sfx('clink', { volume: 0.35 });
    this.tweens.add({ targets: this.dishImg, y: this.dish.y, alpha: 1, duration: 420, ease: 'Back.easeOut' });
    const open = PATTERNS.filter((p) => p.unlock <= this.runs);
    const ids: (Pattern | 'free')[] = [...open.map((p) => p.id), 'free'];
    const rows = Math.ceil(ids.length / 4), cols = Math.min(4, rows === 1 ? ids.length : Math.ceil(ids.length / 2)), cw = cols > 3 ? 172 : 200, sc = cols > 3 ? 1 : 1.12;
    ids.forEach((id, i) => {
      bakeCard(this, id, this.fruits);
      const row = Math.floor(i / cols), inRow = Math.min(cols, ids.length - row * cols);
      const x = W / 2 + ((i % cols) - (inRow - 1) / 2) * cw, y = this.dish.y + (row - (rows - 1) / 2) * 236 - 10;
      const img = this.add.image(0, 0, key.card(id));
      const cap = label(this, 0, 104, this.tt('p.' + id), 26).setStroke(hex(FOCAL.ink), 6).setFontStyle('bold');
      const box = this.add.container(x, y + 60, [img, cap]).setDepth(100 + i).setAlpha(0).setScale(sc);
      const pt = PATTERNS.find((p) => p.id === id);
      if (pt && pt.unlock > 0 && pt.unlock === this.runs) box.add(this.add.image(62, -70, 'star').setTint(FOCAL.gold).setScale(0.7));
      box.setSize(160, 210).setInteractive({ useHandCursor: true });
      this.tweens.add({ targets: box, y, alpha: 1, angle: { from: -8, to: (i % 2 ? 1 : -1) * 1.5 }, delay: 250 + i * 70, duration: 360, ease: 'Back.easeOut' });
      box.once('pointerup', () => this.chooseCard(id));
      this.cards.push({ id, box, x, y });
    });
    this.setHint(this.tt('cards'));
    this.time.delayedCall(300 + ids.length * 70 + 250, () => this.setStep('cards'));
  }

  private chooseCard(id: Pattern | 'free'): void {
    if (this.step !== 'cards') return;
    this.setStep('busy');
    this.pattern = id;
    this.sfx('paper', { volume: 0.4 });
    for (const c of this.cards) {
      c.box.disableInteractive();
      const mine = c.id === id && id !== 'free';
      if (mine) c.box.setDepth(140);
      this.tweens.add(mine
        ? { targets: c.box, x: 62, y: this.tableY + 60, scale: 0.68, angle: -5, duration: 480, ease: 'Sine.easeInOut' }
        : { targets: c.box, y: c.y + 90, alpha: 0, duration: 280, onComplete: () => c.box.destroy() });
    }
    this.cards = [];
    this.tweens.add({ targets: this.heapPlate, alpha: 0, duration: 400 });
    if (this.leaf) this.tweens.add({ targets: this.leaf, alpha: 0, duration: 300 });
    if (id !== 'free') patternById(id).slots.forEach((sl, k) => {
      const x = this.dish.x + sl.x * this.dish.s, y = this.dish.y - 4 + sl.y * this.dish.s;
      const img = this.add.image(x, y, key.seg('mandarin')).setRotation(sl.rot).setScale(0.82 * this.dish.s).setDepth(31).setTintMode(Phaser.TintModes.FILL).setTint(0x7f93c4).setAlpha(0);
      this.tweens.add({ targets: img, alpha: 0.36, duration: 350, delay: 300 + k * 40 });
      this.ghosts.push({ x, y, rot: sl.rot, img, taken: false });
    });
    // all 16 segments line up; colours alternate between the rows so patterns can mix fruits
    this.segs.forEach((s, k) => {
      s.home = { x: 66 + (k % 8) * 84, y: this.rowsY[Math.floor(k / 8)] };
      s.img.setDepth(40 + k * 0.1);
      this.time.delayedCall(250 + k * 35, () => {
        this.tweens.add({ targets: s.img, scale: 0.74, rotation: 0, duration: 400 });
        this.juice.arcTo(s.img, s.home.x, s.home.y, 110, 400, () => { s.ready = true; if (k % 3 === 0) this.sfx('pop', { volume: 0.13, pitch: 1.3 + k * 0.02 }); });
      });
    });
    this.time.delayedCall(250 + 16 * 35 + 430, () => {
      this.setHint(this.tt(id === 'free' ? 'free' : 'arrange'));
      this.setStep(id === 'free' ? 'free' : 'arrange');
    });
  }

  private plateDown(p: Phaser.Input.Pointer): void {
    let best: Seg | null = null, bd = 72;
    for (const s of this.segs) {
      if (!s.ready || (s.slot >= 0 && this.step !== 'free')) continue;
      const d = Math.hypot(p.x - s.img.x, p.y - s.img.y);
      if (d < bd) { bd = d; best = s; }
    }
    if (!best) return;
    this.held = { s: best, sx: p.x, sy: p.y, moved: false };
    this.sfx('tap', { volume: 0.25, pitch: 1.2 });
  }

  private plateMove(p: Phaser.Input.Pointer): void {
    const h = this.held!, img = h.s.img;
    if (!h.moved) {
      if (Math.hypot(p.x - h.sx, p.y - h.sy) < 9) return;
      h.moved = true;
      this.tweens.killTweensOf(img);
      img.setDepth(120);
      this.tweens.add({ targets: img, scale: 0.92 * this.dish.s, duration: 120 });
    }
    img.setPosition(p.x, p.y - LIFT);
    if (this.step === 'free') { if (this.onDish(img)) img.setRotation(this.radial(img)); return; }
    // the nearest free place lights up and the segment turns to match
    const g = this.nearGhost(img.x, img.y);
    for (const q of this.ghosts) if (!q.taken && q !== g) q.img.setAlpha(0.36);
    if (g) { g.img.setAlpha(0.7); img.rotation = Phaser.Math.Angle.RotateTo(img.rotation, g.rot, 0.35); }
  }

  private onDish(o: { x: number; y: number }): boolean { return Math.hypot(o.x - this.dish.x, o.y - this.dish.y) < 195 * this.dish.s; }
  private radial(o: { x: number; y: number }): number { return Math.atan2(o.y - this.dish.y, o.x - this.dish.x) + Math.PI / 2; }

  private nearGhost(x: number, y: number): Ghost | null {
    let best: Ghost | null = null, bd = 74;
    for (const g of this.ghosts) { if (g.taken) continue; const d = Math.hypot(g.x - x, g.y - y); if (d < bd) { bd = d; best = g; } }
    return best;
  }

  private plateUp(): void {
    const { s, moved } = this.held!, img = s.img;
    this.held = null;
    if (!moved) {
      if (this.step === 'free' && s.slot >= 0) { this.tweens.add({ targets: img, rotation: img.rotation + Math.PI / 4, duration: 180, ease: 'Back.easeOut' }); this.sfx('squish', { volume: 0.15, pitch: 1.5 }); }
      return;
    }
    if (this.step === 'free') {
      if (this.onDish(img)) {
        s.slot = 1;
        img.setDepth(60 + (this.time.now % 1e6) / 1e6);
        this.tweens.add({ targets: img, scale: 0.82 * this.dish.s, duration: 180 });
        this.land(img.x, img.y);
      } else { s.slot = -1; this.goHome(s); }
      this.freePill();
      return;
    }
    const g = this.nearGhost(img.x, img.y);
    if (!g) {
      if (this.onDish(img)) { this.misdrops++; this.sfx('wrong', { volume: 0.2 }); }
      this.goHome(s);
      return;
    }
    const err = Math.hypot(g.x - img.x, g.y - img.y), q = Phaser.Math.Clamp(1 - Math.max(0, err - 16) / 90, 0.35, 1);
    g.taken = true;
    s.slot = 1;
    this.acc.push(q);
    this.tweens.add({ targets: g.img, alpha: 0, duration: 200 });
    img.setDepth(60 + this.acc.length * 0.1);
    this.tweens.add({ targets: img, x: g.x, y: g.y, scale: 0.82 * this.dish.s, duration: 200, ease: 'Back.easeOut' });
    img.rotation = g.rot + Phaser.Math.Angle.Wrap(img.rotation - g.rot);
    this.tweens.add({ targets: img, rotation: g.rot, duration: 200 });
    this.land(g.x, g.y);
    if (q === 1) { this.juice.floatText(g.x, g.y - 30, this.tt('exact')); this.sfx('ding', { volume: 0.16, pitch: 0.9 + this.acc.length * 0.05 }); }
    if (this.ghosts.every((o) => o.taken)) { this.setStep('busy'); this.time.delayedCall(420, () => this.plateDone()); }
  }

  private land(x: number, y: number): void {
    this.sfx('squish', { volume: 0.2, pitch: 1.5 });
    this.sfx('pop', { volume: 0.18, pitch: 1.1 });
    this.twinkle.emitParticleAt(x, y, 4);
  }

  private goHome(s: Seg): void {
    this.tweens.add({ targets: s.img, x: s.home.x, y: s.home.y, scale: 0.74, rotation: 0, duration: 340, ease: 'Back.easeOut', onComplete: () => s.img.setDepth(42) });
  }

  private freePill(): void {
    const n = this.segs.filter((s) => s.slot >= 0).length;
    if (!this.donePill && n >= 5) {
      this.donePill = pill(this, 96, this.tableY + 44, this.tt('done'), () => { if (this.step === 'free') { this.setStep('busy'); this.plateDone(); } }, { fill: FOCAL.pine, alpha: 1, width: 168 });
      this.juice.pop(this.donePill);
    }
  }

  private plateDone(): void {
    this.donePill?.destroy();
    this.donePill = undefined;
    const { x, y } = this.dish;
    this.sfx('chime', { volume: 0.4 });
    this.setHint('');
    this.shout(this.tt('beautiful'), x, y - 250 * this.dish.s + 20);
    this.bloomAt(x, y, 700, FOCAL.gold, 90, 1300);
    this.juice.sparkle(x, y, FOCAL.gold, 18);
    // leftovers go back to the side; dish + pattern become one piece and take a slow bow
    const rest = this.segs.filter((s) => s.slot < 0);
    rest.forEach((s) => this.tweens.add({ targets: s.img, alpha: 0, y: s.home.y + 60, duration: 350, onComplete: () => s.img.setVisible(false) }));
    const group = this.add.container(x, y).setDepth(30);
    const parts = [this.dishImg!, ...this.segs.filter((s) => s.slot >= 0).map((s) => s.img).sort((a, b) => a.depth - b.depth)];
    parts.forEach((o) => { this.tweens.killTweensOf(o); o.setAlpha(1); o.x -= x; o.y -= y; group.add(o); });
    let deco: Img;
    if (this.leaf && this.leafBonus) deco = this.leaf.setOrigin(0.5).setAngle(-24).setScale(0.01).setAlpha(1);
    else deco = this.add.image(0, 0, key.berries).setScale(0.01);
    deco.setPosition(0, -4);
    group.add(deco);
    this.tweens.killTweensOf(deco);
    this.tweens.add({ targets: deco, scale: deco.texture.key === key.berries ? 0.62 * this.dish.s : S * 1.2, duration: 420, delay: 150, ease: 'Back.easeOut' });
    this.tweens.add({ targets: group, angle: 360, duration: 1700, delay: 250, ease: 'Sine.easeInOut' });
    this.time.delayedCall(2150, () => this.startTaste());
  }

  // ───────────────────────── 5. blindfold ─────────────────────────
  private startTaste(): void {
    const n = this.fast ? 2 : 4;
    for (let i = 0; i < n; i++) {
      const pool = TASTE.filter((f) => f !== this.rounds[i - 1]);
      this.rounds.push(pool[Math.floor(this.rnd() * pool.length)]);
    }
    const dark = this.add.image(0, 0, 'mandarins.dark').setOrigin(0).setDisplaySize(W, H).setAlpha(0);
    const sy = this.hintLine() + 150;
    const scarf = this.add.image(W / 2, -140, key.scarf);
    this.tasteUi = this.add.container(0, 0, [dark, scarf]).setDepth(1000);
    this.tweens.add({ targets: dark, alpha: 1, duration: 500, delay: 200 });
    this.tweens.add({ targets: scarf, y: sy, duration: 600, ease: 'Back.easeOut' });
    this.sfx('whoosh', { volume: 0.35 });
    this.setHint(this.tt('blind'));
    // answers along the bottom
    TASTE.forEach((id, i) => {
      const x = 102 + i * 172, y = H - Math.max(170, H * 0.13);
      const img = this.add.image(x, y, key.whole(id)).setScale(0);
      const cap = label(this, x, y + 84, this.tt('f.' + id), 25).setFontStyle('bold').setAlpha(0);
      this.tasteUi!.add([img, cap]);
      this.tweens.add({ targets: img, scale: 0.86 * Math.min(1.1, FRUITS[id].size), duration: 360, delay: 600 + i * 80, ease: 'Back.easeOut' });
      this.tweens.add({ targets: cap, alpha: 1, duration: 300, delay: 700 + i * 80 });
      this.answers.push({ id, img, x, y });
    });
    this.morePill = pill(this, W / 2, H - Math.max(170, H * 0.13) - 142, this.tt('more'), () => this.nextClue(), { icon: '👃', width: 330, fill: 0x6a4a8a, alpha: 0.95 });
    this.morePill.setVisible(false);
    this.time.delayedCall(1050, () => this.startRound());
  }

  private hintLine(): number { return this.rows.top + 134; }
  private clueY(i: number): number { const a = this.hintLine() + 300, b = this.morePill!.y - 70; return a + ((b - a) * (i + 0.5)) / 3; }

  private startRound(): void {
    this.truth = this.rounds[this.round];
    this.clues = 0;
    this.wrong = 0;
    this.roundUi?.destroy();
    this.roundUi = this.add.container(0, 0).setDepth(1001);
    for (let i = 0; i < this.rounds.length; i++) {
      this.roundUi.add(this.add.image(W / 2 + (i - (this.rounds.length - 1) / 2) * 46, this.hintLine() + 262, 'star').setScale(0.5).setTint(i < this.round && this.nose[i] >= 0.6 ? FOCAL.gold : i === this.round ? 0xfff1da : 0x5a5578));
    }
    this.answers.forEach((a) => a.img.setAlpha(1));
    this.nextClue();
    this.setStep('taste');
  }

  /** Clue 1 = smell, 2 = sound, 3 = colour through the cloth. Fewer clues → a prouder nose. */
  private nextClue(): void {
    if (this.clues >= 3 || !this.roundUi) return;
    const i = this.clues++, id = this.truth, y = this.clueY(i), f = FRUITS[id];
    const text = i === 0 ? this.tt(`smell.${id}.${Math.floor(this.rnd() * 3)}`) : this.tt(`${i === 1 ? 'sound' : 'color'}.${id}`);
    const tx = this.add.text(38, 0, text, { fontFamily: FONT_UI, fontSize: '29px', fontStyle: 'bold', color: hex(FOCAL.snow), wordWrap: { width: 470 }, align: 'left' }).setOrigin(0.5);
    const bg = this.add.graphics().fillStyle(0x8a6ab0, 0.4).fillRoundedRect(-310, -48, 620, 96, 44);
    const icon = this.add.text(-256, 0, ['👃', '👂', '👁'][i], { fontSize: '44px', padding: { y: 8 } }).setOrigin(0.5);
    const box = this.add.container(W / 2, y + 30, [bg, icon, tx]).setAlpha(0);
    if (i === 2) {
      const glow = this.add.image(0, 0, LOOK_TEX.bloom).setDisplaySize(720, 260).setTint(id === 'grapefruit' ? 0xff7a8a : f.skin).setBlendMode('ADD').setAlpha(0.75);
      box.addAt(glow, 0);
      this.tweens.add({ targets: glow, alpha: 0.4, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
    this.roundUi.add(box);
    this.tweens.add({ targets: box, y, alpha: 1, duration: 340, ease: 'Back.easeOut' });
    if (i === 0) this.sfx('magic', { volume: 0.22, pitch: 0.9 });
    else if (i === 1) this.fruitSound(id);
    else this.sfx('sparkle', { volume: 0.25 });
    this.morePill?.setVisible(this.clues < 3);
  }

  private fruitSound(id: Fruit): void {
    const seq: Record<string, [string, number, number][]> = {
      mandarin: [['peel', 1.3, 0], ['peel', 1.5, 220]], orange: [['crunch', 0.8, 0], ['peel', 0.75, 260]],
      lemon: [['fizz', 1.5, 0], ['squish', 1.6, 260]], grapefruit: [['thud', 0.8, 0], ['roll', 0.9, 240]],
    };
    for (const [n, pitch, at] of seq[id] ?? []) this.time.delayedCall(at, () => this.sfx(n, { volume: 0.4, pitch }));
  }

  private tasteDown(p: Phaser.Input.Pointer): void {
    const a = this.answers.find((q) => Math.abs(p.x - q.x) < 84 && p.y > q.y - 80 && p.y < q.y + 104);
    if (!a || a.img.alpha < 1) return;
    if (a.id !== this.truth) {
      this.wrong++;
      a.img.setAlpha(0.35);
      this.juice.wobble(a.img, 10);
      this.sfx(a.id === 'lemon' ? 'squish' : 'wrong', { volume: 0.25 });
      this.shout(this.tt(a.id === 'lemon' ? 'sour' : 'no'), a.x, a.y - 110, FOCAL.snow, 2100);
      if (this.clues < 3) this.nextClue();
      return;
    }
    this.setStep('busy');
    this.morePill?.setVisible(false);
    const q = Phaser.Math.Clamp(1.1 - (this.clues - 1 - this.wrong) * 0.1 - this.wrong * 0.35, 0.3, 1);
    this.nose.push(q);
    if (!this.wrong) this.noseHits++;
    this.sfx('success', { volume: 0.3, pitch: 1 + this.round * 0.06 });
    const fly = this.add.image(a.x, a.y, key.whole(a.id)).setScale(a.img.scale).setDepth(1300);
    const ty = this.clueY(1);
    this.tweens.add({ targets: fly, scale: 1.7, angle: 360, duration: 520 });
    this.juice.arcTo(fly, W / 2, ty, 90, 520, () => {
      this.sfx('gulp', { volume: 0.3 });
      this.bloomAt(W / 2, ty, 560, FRUITS[a.id].hi, 1299, 700);
      this.juice.sparkle(W / 2, ty, FOCAL.gold, 14);
      this.shout(this.tt('yes'), W / 2, ty - 150, FOCAL.gold, 1400);
      this.tweens.add({ targets: fly, scale: 0, delay: 520, duration: 240, ease: 'Back.easeIn', onComplete: () => fly.destroy() });
    });
    this.time.delayedCall(1550, () => { this.round++; if (this.round < this.rounds.length) this.startRound(); else this.endTaste(); });
  }

  private endTaste(): void {
    this.answers = [];
    this.roundUi?.destroy(); this.roundUi = undefined;
    this.morePill?.destroy(); this.morePill = undefined;
    const ui = this.tasteUi!;
    this.shout(this.tt('noseScore', { n: this.noseHits, m: this.rounds.length }), W / 2, H * 0.45, FOCAL.gold, 1500);
    this.sfx('whoosh', { volume: 0.3 });
    this.tweens.add({ targets: ui.list[1], y: -160, duration: 450, ease: 'Back.easeIn' });
    this.tweens.add({ targets: ui, alpha: 0, duration: 600, delay: 250, onComplete: () => { ui.destroy(); this.tasteUi = undefined; this.startRadiator(); } });
  }

  // ───────────────────────── 6. radiator & cat ─────────────────────────
  private startRadiator(): void {
    const pile = this.add.container(this.pile.x, this.pile.y).setDepth(150);
    for (const p of this.peelImgs) { this.tweens.killTweensOf(p); p.setPosition(p.x - this.pile.x, p.y - this.pile.y); pile.add(p); }
    pile.setSize(190, 170).setInteractive({ useHandCursor: true });
    const glow = this.add.image(this.radiator.x, this.radiator.y, 'glow').setScale(3.2, 2).setTint(0xffe0a0).setBlendMode('ADD').setAlpha(0).setDepth(-4);
    this.tweens.add({ targets: glow, alpha: { from: 0.15, to: 0.45 }, duration: 800, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const rb = this.radiator.getBounds();
    makeDraggable(this, pile, {
      liftY: 30,
      onPick: () => { this.tweens.killTweensOf(pile); this.sfx('paper', { volume: 0.3 }); this.mist.emitParticleAt(pile.x, pile.y, 6); },
      onDrop: (x, y) => {
        if (!(x > rb.x - 60 && x < rb.right + 60 && y > rb.y - 90 && y < rb.bottom + 60)) { this.sfx('wrong', { volume: 0.2 }); return false; }
        pile.disableInteractive();
        this.tweens.killTweensOf(glow);
        this.tweens.add({ targets: glow, alpha: 0.5, duration: 300 });
        this.peelsOnRadiator(pile, rb);
        return true;
      },
    });
    this.tweens.add({ targets: pile, y: this.pile.y - 8, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.setHint(this.tt('radiator'));
    this.setStep('radiator');
  }

  private peelsOnRadiator(pile: Phaser.GameObjects.Container, rb: Phaser.Geom.Rectangle): void {
    this.setStep('busy');
    this.setHint('');
    const imgs = [...this.peelImgs];
    imgs.forEach((p, i) => {
      const wx = pile.x + p.x * pile.scaleX, wy = pile.y + p.y * pile.scaleY;
      pile.remove(p);
      this.add.existing(p);
      p.setPosition(wx, wy).setDepth(-3 + i * 0.01);
      const tx = rb.x + rb.width * ((i + 0.5) / imgs.length), ty = rb.y + 2 + (i % 2) * 6;
      this.tweens.add({ targets: p, scale: imgs.length > 4 ? 0.3 : 0.36, duration: 380, delay: i * 60 });
      this.time.delayedCall(i * 60, () => this.juice.arcTo(p, tx, ty, 70, 380, () => this.sfx('paper', { volume: 0.15, pitch: 1.3 })));
    });
    pile.destroy();
    this.time.delayedCall(imgs.length * 60 + 450, () => {
      this.sfx('magic', { volume: 0.4 });
      this.juice.sparkle(rb.centerX, rb.y, FOCAL.gold, 12);
      this.shout(this.tt('cozy'), rb.centerX, rb.y - 40);
      // warm citrus scent drifting up and across to somebody's nose
      this.add.particles(0, 0, 'dot', {
        x: { min: rb.x + 20, max: rb.right - 20 }, y: rb.y, speedY: { min: -60, max: -30 }, speedX: { min: 0, max: 50 },
        scale: { start: 0.5, end: 1.2 }, alpha: { start: 0.4, end: 0 }, lifespan: 1900, frequency: 120, tint: [CITRUS, 0xffe6b0, FOCAL.tangerine], blendMode: 'ADD',
      }).setDepth(-2);
      this.time.delayedCall(700, () => this.catVisit());
    });
  }

  /** The cat pads in, sniffs a bit of peel… and sneezes it onto its own head. */
  private catVisit(): void {
    const gx = W - 130, gy = this.tableY + 96;
    const body = this.add.image(0, 0, key.catBody).setOrigin(0.5, 0.94);
    const head = this.add.image(-8, -122, key.catHead('open')).setOrigin(0.5, 0.72);
    const cat = this.add.container(W + 130, gy, [body, head]).setDepth(160);
    const bit = this.add.image(gx - 136, gy - 16, key.bit(this.fruits[0])).setScale(0).setDepth(161);
    const at = (ms: number, fn: () => void) => this.time.delayedCall(ms, fn);
    this.tweens.add({ targets: bit, scale: 0.6, duration: 260, ease: 'Back.easeOut' });
    this.sfx('drop', { volume: 0.25, pitch: 1.4 });
    this.tweens.add({ targets: cat, x: gx, duration: 900, ease: 'Sine.easeOut' });
    this.tweens.add({ targets: cat, y: gy - 12, duration: 150, yoyo: true, repeat: 2, ease: 'Sine.easeOut' });
    at(1000, () => { // sniff-sniff
      head.setTexture(key.catHead('shut'));
      this.tweens.add({ targets: head, x: -46, y: -92, angle: -16, duration: 320, ease: 'Sine.easeInOut' });
      this.tweens.add({ targets: head, scale: 1.04, duration: 110, yoyo: true, repeat: 4, delay: 330 });
      for (let i = 0; i < 3; i++) at(330 + i * 220, () => this.sfx('hiss', { volume: 0.12, pitch: 1.8 }));
    });
    at(2150, () => { // aah… aah…
      head.setTexture(key.catHead('open'));
      this.tweens.add({ targets: head, x: 4, y: -132, angle: 16, duration: 520, ease: 'Sine.easeOut' });
      this.tweens.add({ targets: body, scaleY: 1.06, scaleX: 0.97, duration: 520 });
    });
    at(2800, () => { // CHOO!
      head.setTexture(key.catHead('sneeze'));
      this.tweens.killTweensOf([head, body]);
      this.tweens.add({ targets: head, x: -40, y: -98, angle: -20, duration: 90 });
      this.tweens.add({ targets: body, scaleY: 0.92, scaleX: 1.06, duration: 90, yoyo: true });
      this.sfx('whoosh', { volume: 0.4, pitch: 1.7 });
      this.sfx('pop', { volume: 0.35, pitch: 0.7 });
      this.shout(this.tt('sneeze'), gx - 150, gy - 240, FOCAL.snow);
      this.juice.puff(gx - 100, gy - 70, 0xffffff, 16);
      this.tweens.add({ targets: bit, angle: 900, duration: 900 });
      this.juice.arcTo(bit, gx - 6, gy - 186, 190, 900, () => { this.sfx('squish', { volume: 0.25, pitch: 1.3 }); bit.setAngle(180); });
    });
    at(3750, () => {
      head.setTexture(key.catHead('open'));
      this.tweens.add({ targets: head, x: -8, y: -122, angle: 0, duration: 200 });
      this.sfx('giggle', { volume: 0.25 });
      this.setHint(this.tt('bless'));
    });
    at(5000, () => this.finish());
  }

  private finish(): void {
    const sv = this.saved, spirals = this.tearsAll.filter((n) => n === 0).length;
    const state: Saved = {
      ...sv, servedOn: dayKey(), leaf: this.leafBonus,
      spirals: (sv.spirals ?? 0) + spirals, leaves: (sv.leaves ?? 0) + (this.leafBonus ? 1 : 0),
      nose: Math.max(sv.nose ?? 0, this.noseHits), plates: { ...(sv.plates ?? {}), [this.pattern]: (sv.plates?.[this.pattern] ?? 0) + 1 },
    };
    this.setStep('done');
    this.complete({ quality: this.quality() }, state);
  }

  // ───────────────────────── input ─────────────────────────
  private onDown(p: Phaser.Input.Pointer): void {
    if (this.step === 'peel') this.peelDown(p);
    else if (this.step === 'segs') this.segsDown(p);
    else if (this.step === 'arrange' || this.step === 'free') this.plateDown(p);
    else if (this.step === 'taste') this.tasteDown(p);
  }

  private onMove(p: Phaser.Input.Pointer): void {
    if (!p.isDown) return;
    if (this.step === 'peel' && this.pr?.hold) this.peelMove(p);
    else if (this.pull) this.segsMove(p);
    else if (this.held) this.plateMove(p);
  }

  private onUp(_p: Phaser.Input.Pointer): void {
    if (this.pr) this.pr.hold = false;
    if (this.pull) {
      const { w } = this.pull;
      this.pull = null;
      w.img.setDepth(41);
      this.tweens.add({ targets: w.img, x: this.work.x, y: this.work.y, rotation: w.a + Math.PI / 2, duration: 420, ease: 'Elastic.easeOut' });
    }
    if (this.held) this.plateUp();
  }
}
