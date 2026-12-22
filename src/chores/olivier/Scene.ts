import Phaser from 'phaser';
import { ChoreScene } from '../../core/ChoreScene';
import { audio } from '../../core/audio';
import { dayKey } from '../../core/clock';
import { hold, makeDraggable, stir, swipe } from '../../core/input';
import { store } from '../../core/save';
import { FOCAL, FONT_UI, H, W, hex, lerpColor } from '../../core/style';
import { pill, type Pill } from '../../core/ui';
import { addKitchen, kitchenLook, polishTextures } from '../_shared/kitchen';
import { Bowl, CRYSTAL, ENAMEL } from './Bowl';
import { bakeOlivierArt, GAUGE_MAX, GAUGE_W, MAYO_H, MAYO_MAX } from './art';
import { Granny, showRecipe } from './cook';
import boardUrl from './assets/board.svg?url';
import knifeUrl from './assets/knife.svg?url';
import potatoUrl from './assets/potato.svg?url';
import carrotUrl from './assets/carrot.svg?url';
import eggUrl from './assets/egg.svg?url';
import pickleUrl from './assets/pickle.svg?url';
import sausageUrl from './assets/sausage.svg?url';
import bowlBackUrl from './assets/bowl_back.svg?url';
import bowlFrontUrl from './assets/bowl_front.svg?url';
import crystalBackUrl from './assets/crystal_back.svg?url';
import crystalFrontUrl from './assets/crystal_front.svg?url';
import canUrl from './assets/can.svg?url';
import lidUrl from './assets/lid.svg?url';
import peaUrl from './assets/pea.svg?url';
import mayoUrl from './assets/mayo.svg?url';
import spoonUrl from './assets/spoon.svg?url';
import parsleyUrl from './assets/parsley.svg?url';

/** SVGs are rasterized at 2× → draw at 0.5 for design size. */
const S = 0.5;

type Range = (y: number) => [number, number];

interface PeelDef {
  key: 'potato' | 'carrot';
  skin: number;
  dark: number;
  bands: number;
  yTop: number;
  yBot: number;
  range: Range;
  hint: string;
  speck?: boolean;
}

const ell = (rx: number, ry: number): Range => (y) => {
  const k = Math.sqrt(Math.max(0, 1 - (y / ry) ** 2));
  return [-rx * k, rx * k];
};

/** Half-egg outline: [left, right] at y (−84…84). */
const EGG: Range = (y) => {
  const v = Math.max(-1, Math.min(1, y / 84));
  const hw = 64 * Math.sqrt(Math.max(0, 1 - v * v)) * (1 + 0.13 * v);
  return [-hw, hw];
};

const PEEL: PeelDef[] = [
  { key: 'potato', skin: 0xb07a45, dark: 0x8a5a33, bands: 5, yTop: -73, yBot: 73, range: ell(97, 73), hint: 'peelPotato', speck: true },
  {
    key: 'carrot', skin: 0xc0642c, dark: 0x9a4c1f, bands: 3, yTop: -40, yBot: 40, hint: 'peelCarrot',
    range: (y) => {
      const k = Math.sqrt(Math.max(0, 1 - (y / 40) ** 2));
      return [-100 - 32 * k, Math.min(132, -100 + ((40 - Math.abs(y)) / 33) * 232)];
    },
  },
];

interface DiceDef { key: string; w: number; h: number; color: number; alt?: number; n: number; name: string }
const DICE: DiceDef[] = [
  { key: 'potato', w: 200, h: 150, color: 0xf3d98a, n: 7, name: 'dicePotato' },
  { key: 'carrot', w: 270, h: 90, color: 0xf28c28, n: 7, name: 'diceCarrot' },
  { key: 'egg', w: 130, h: 170, color: 0xfbf7ee, alt: 0xf6c343, n: 5, name: 'diceEgg' },
  { key: 'pickle', w: 250, h: 100, color: 0x6f9a3a, n: 7, name: 'dicePickle' },
  { key: 'sausage', w: 260, h: 110, color: 0xf19aa5, n: 7, name: 'diceSausage' },
];
const APPLE: DiceDef = { key: 'apple', w: 130, h: 140, color: 0xf4efcf, alt: 0xd8434e, n: 6, name: 'diceApple' };

type Boiled = 'potato' | 'carrot' | 'egg';
/** T = seconds of boiling to a perfect 1.0; raw / done / over = runtime tints. */
const BOIL: { key: Boiled; T: number; raw: number; done: number; over: number; scale: number }[] = [
  { key: 'potato', T: 11, raw: 0xb9976a, done: 0xe0ae72, over: 0x8f7a5c, scale: 0.62 },
  { key: 'carrot', T: 8, raw: 0xc99a80, done: 0xffd0b0, over: 0xa88468, scale: 0.52 },
  { key: 'egg', T: 6, raw: 0xe6d3bd, done: 0xffeed6, over: 0xb9b49a, scale: 0.6 },
];
const ZONE = { lo: 0.85, hi: 1.2 };

/** Replays (timesDone > 0) rotate through Grandma's special requests. */
const VARIANTS = ['classic', 'festive', 'peas', 'light', 'apple'] as const;
type Variant = (typeof VARIANTS)[number];

interface Band {
  g: Phaser.GameObjects.Graphics;
  y0: number; y1: number;
  bx: number; by: number;
  pts: Phaser.Math.Vector2[];
  inner: Phaser.Math.Vector2[];
  need: number;
  progress: number;
  alive: boolean;
}

const PEA_GREEN = 0x5fa83a;

export default class OlivierScene extends ChoreScene {
  constructor() { super('olivier'); }

  // layout
  private B0 = 0;
  private bh = 0;
  private board!: Phaser.GameObjects.Image;
  private boardX = 0;
  private boardY = 0;
  private bowl!: Bowl;
  private hint = '';
  private step = 0;
  private sub = '';
  private busy = false;
  private downAt: { x: number; y: number } | null = null;
  private info: Record<string, unknown> = {};

  // quality trackers
  private peelMisses = 0;
  private wrongs = 0;
  private evenness: number[] = [];
  private peasSpilled = 0;
  private boilScore: number[] = [];
  private cook: Partial<Record<Boiled, 'ok' | 'over'>> = {};
  private mayoAmt = 0;
  private mayoQ = 1;
  private mayoZone = { lo: 0.52, hi: 0.78 };
  private mayoKey = '';
  private variant: Variant = 'classic';
  private fast = false;

  // per-step state
  private waiting: Record<string, Phaser.GameObjects.Image> = {};
  private onPress?: (x: number, y: number) => void;
  private onTap?: (x: number, y: number) => void;
  private stepUpdate?: (dt: number) => void;

  preload(): void {
    const svg = (k: string, u: string) => this.load.svg(`olivier.${k}`, u, { scale: 2 });
    svg('board', boardUrl); svg('knife', knifeUrl);
    svg('potato', potatoUrl); svg('carrot', carrotUrl); svg('egg', eggUrl);
    svg('pickle', pickleUrl); svg('sausage', sausageUrl);
    svg('bowlBack', bowlBackUrl); svg('bowlFront', bowlFrontUrl);
    svg('crystalBack', crystalBackUrl); svg('crystalFront', crystalFrontUrl);
    svg('can', canUrl); svg('lid', lidUrl); svg('pea', peaUrl);
    svg('mayo', mayoUrl); svg('spoon', spoonUrl); svg('parsley', parsleyUrl);
  }

  protected build(): void {
    audio.playMusic('kitchen');
    polishTextures(this, ['board', 'knife', 'potato', 'carrot', 'egg', 'pickle', 'sausage', 'can', 'mayo', 'spoon', 'parsley'].map((k) => `olivier.${k}`), { relief: true });
    polishTextures(this, ['bowlBack', 'bowlFront', 'crystalBack', 'crystalFront'].map((k) => `olivier.${k}`));
    const k = addKitchen(this);
    this.B0 = k.tableY;
    this.bh = H * 0.9 - this.B0;
    this.peelMisses = 0; this.wrongs = 0; this.evenness = []; this.peasSpilled = 0; this.boilScore = []; this.cook = {}; this.mayoAmt = 0; this.mayoQ = 1;
    this.waiting = {}; this.busy = false; this.onTap = undefined; this.onPress = undefined; this.stepUpdate = undefined; this.info = {};
    const q = new URLSearchParams(location.search);
    this.fast = q.get('olivierFast') === '1';
    const forced = q.get('olivierVar');
    const done = store.chore('olivier').timesDone;
    this.variant = VARIANTS.find((v) => v === forced) ?? (done > 0 ? VARIANTS[1 + ((done - 1) % (VARIANTS.length - 1))] : 'classic');
    this.mayoZone = this.variant === 'light' ? { lo: 0.3, hi: 0.52 } : { lo: 0.52, hi: 0.78 };
    this.mayoKey = bakeOlivierArt(this, ZONE, this.mayoZone);

    this.boardX = W / 2 - 14;
    this.boardY = this.B0 + this.bh * 0.3;
    this.board = this.add.image(this.boardX, this.boardY, 'olivier.board').setScale(S * 0.9).setDepth(10).setAlpha(0);

    this.bowl = new Bowl(this, W * 0.72, this.B0 + this.bh * 0.8, ENAMEL);
    this.bowl.c.setScale(0.85).setDepth(40).setAlpha(0);
    this.bowlShadow(this.bowl);

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      this.downAt = { x: p.x, y: p.y };
      this.onPress?.(p.x, p.y);
    });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      const d = this.downAt;
      this.downAt = null;
      if (!d || Math.hypot(p.x - d.x, p.y - d.y) > 16) return;
      if (p.y < this.rows.top + 90 && p.x < this.rows.left + 120) return; // back button
      this.onTap?.(p.x, p.y);
    });

    const w = window as unknown as Record<string, unknown>;
    w.__olivier = () => ({ variant: this.variant, step: this.step, sub: this.sub, busy: this.busy, ...this.info });
    kitchenLook(this);
    this.startRecipe();
  }

  update(_t: number, dt: number): void {
    this.stepUpdate?.(dt / 1000);
  }

  // ───────────────────────── helpers ─────────────────────────
  private setStep(n: number, sub = ''): void {
    this.step = n;
    this.sub = sub;
    (window as unknown as Record<string, unknown>).__olivierStep = n;
  }

  private say(key: string): void {
    this.hint = this.tt(key);
    this.setHint(this.hint);
  }

  /** Soft "not like that": wobble + sound + re-show the hint. */
  private nudge(target?: Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Transform): void {
    this.wrongs++;
    if (target) this.juice.wobble(target, 7);
    this.sfx('wrong', { volume: 0.6 });
    this.setHint(this.hint);
  }

  private bowlShadow(b: Bowl): Phaser.GameObjects.Ellipse {
    const sh = this.add.ellipse(0, 0, 300, 50, 0x5e3b27, 0.18).setDepth(b.c.depth - 1);
    const sync = () => { sh.setPosition(b.c.x, b.c.y + (b === this.bowl ? 160 : 205) * b.c.scaleX).setScale(b.c.scaleX); sh.setAlpha(b.c.alpha); };
    sync();
    this.events.on('update', sync);
    this.events.once('shutdown', () => this.events.off('update', sync));
    return sh;
  }

  private moveBowl(b: Bowl, x: number, y: number, scale: number, onDone?: () => void): void {
    this.tweens.add({ targets: b.c, x, y, scaleX: scale, scaleY: scale, duration: 700, ease: 'Cubic.easeInOut', onComplete: () => onDone?.() });
  }

  // ───────────────────────── 0. RECIPE ─────────────────────────
  private startRecipe(): void {
    this.setStep(0);
    const row = (k: string, text: string) => ({ icon: `olivier.${k}`, text: this.tt(text) });
    const rows = [row('potato', 'r_boil'), row('egg', 'r_peel'), row('knife', 'r_dice'), row('can', 'r_peas'), row('mayo', this.variant === 'light' ? 'r_mayoLight' : 'r_mayo')];
    if (this.variant === 'apple') rows.splice(3, 0, row('apple', 'r_apple'));
    const at = showRecipe(this, H * 0.53, {
      title: this.tt('title'), rows, button: this.tt('go'),
      note: this.variant === 'classic' ? undefined : this.tt(`req_${this.variant}`),
    }, () => this.startBoil());
    this.info = { tapX: at.x, tapY: at.y };
  }

  /** How a boiled vegetable looks from now on (overcooked = dull and dark). */
  private cookTint(key: string): number {
    return this.cook[key as Boiled] === 'over' ? 0xc4ad92 : 0xffffff;
  }

  // ───────────────────────── 1. BOIL ─────────────────────────
  private startBoil(): void {
    this.setStep(1);
    this.say('boil');
    const px = W / 2, ry = this.B0 + 48 + Math.max(0, this.bh - 560) * 0.25;
    const stoveBottom = ry + 126 + 210;
    const cardY = Math.min(H - 108, stoveBottom + 104 + Math.max(0, this.bh - 560) * 0.12);
    const stove = this.add.image(px, ry + 126, 'olivier.stove').setOrigin(0.5, 0).setScale(S).setDepth(18);
    const flames = [-90, -45, 0, 45, 90].map((x, i) => {
      const f = this.add.image(px + x, ry + 196, 'glow').setTint(i % 2 ? 0x5aa8ff : 0x6fd0ff).setBlendMode('ADD').setScale(0.55, 0.3).setDepth(19);
      this.tweens.add({ targets: f, scaleY: 0.42, alpha: 0.7, duration: 170 + i * 37, yoyo: true, repeat: -1 });
      return f;
    });
    const back = this.add.image(px, ry, 'olivier.potBack').setScale(S).setDepth(20);
    const waterTop = this.add.image(px, ry + 22, 'olivier.waterTop').setScale(S).setDepth(23);
    const front = this.add.image(px, ry, 'olivier.potFront').setOrigin(0.5, 50 / 250).setScale(S).setDepth(24);
    const bubbles = this.add.particles(px, ry + 8, 'dot', {
      x: { min: -150, max: 150 }, y: { min: -16, max: 24 }, speedY: { min: -26, max: -8 }, scale: { start: 0.16, end: 0.5 },
      alpha: { start: 0.75, end: 0 }, lifespan: { min: 300, max: 620 }, frequency: 60, tint: 0xeefaff,
    }).setDepth(22.5);
    const steam = this.add.particles(px, ry - 14, 'bokeh', {
      x: { min: -130, max: 130 }, speedY: { min: -95, max: -50 }, speedX: { min: -12, max: 12 }, scale: { start: 0.7, end: 2.4 },
      alpha: { start: 0.22, end: 0 }, lifespan: { min: 1300, max: 2100 }, frequency: 170, tint: 0xfff6ea,
    }).setDepth(26);
    const props: Phaser.GameObjects.GameObject[] = [stove, ...flames, back, waterTop, front, bubbles, steam];

    interface Pot { def: (typeof BOIL)[number]; st: 'raw' | 'in' | 'out' | 'fly'; p: number; img: Phaser.GameObjects.Image; cx: number; slot: number; needle: Phaser.GameObjects.Image; txt: Phaser.GameObjects.Text; card: Phaser.GameObjects.Container; tries: number; msg: string; cracks?: Phaser.GameObjects.Image }
    const cardText = (it: Pot, k: string, col: number) => {
      if (it.msg === k) return;
      it.msg = k;
      it.txt.setText(this.tt(k)).setColor(hex(col));
      if (it.txt.width > 184) it.txt.setScale(184 / it.txt.width); else it.txt.setScale(1);
    };
    const homeScale = (d: (typeof BOIL)[number]) => S * d.scale * 0.9;
    const items: Pot[] = BOIL.map((def, i) => {
      const cx = 130 + i * 230;
      const needle = this.add.image(-GAUGE_W / 2, 20, 'olivier.needle').setScale(S);
      const txt = this.add.text(0, 62, '', { fontFamily: FONT_UI, fontSize: '25px', fontStyle: 'bold', color: '#000' }).setOrigin(0.5);
      const card = this.add.container(cx, cardY + 260, [this.add.image(0, 5, 'olivier.card').setScale(S), this.add.image(0, 28, 'olivier.gauge').setScale(S), needle, txt]).setDepth(28);
      const img = this.add.image(cx, cardY + 220, `olivier.${def.key}`).setScale(homeScale(def)).setTint(def.raw).setDepth(30);
      this.tweens.add({ targets: card, y: cardY, duration: 480, delay: 120 + i * 90, ease: 'Back.easeOut' });
      this.tweens.add({ targets: img, y: cardY - 38, duration: 480, delay: 120 + i * 90, ease: 'Back.easeOut' });
      const it: Pot = { def, st: 'raw', p: 0, img, cx, slot: px - 105 + i * 105, needle, txt, card, tries: 0, msg: '' };
      cardText(it, 'b_in', 0x4a2c3c);
      return it;
    });
    const speed = this.fast ? 1.6 : 1;
    let bub = 0;
    this.busy = true;
    this.time.delayedCall(700, () => { this.busy = false; });

    const drop = (it: Pot) => {
      it.st = 'fly';
      it.img.setDepth(22);
      this.sfx('tap', { volume: 0.5 });
      this.tweens.add({ targets: it.img, angle: 360, duration: 480 });
      this.juice.arcTo(it.img, it.slot, ry - 6, 170, 480, () => {
        it.st = 'in';
        it.img.setAngle(0);
        this.sfx('splat', { volume: 0.4, pitch: 1.2 }); this.sfx('sizzle', { volume: 0.25 });
        this.juice.puff(it.slot, ry, 0xd6f0f6, 10);
        cardText(it, 'b_cook', 0x4a6a8c);
      });
    };
    const takeOut = (it: Pot) => {
      const state = it.p < ZONE.lo ? 'under' : it.p > ZONE.hi ? 'over' : 'ok';
      it.st = 'fly';
      it.img.setDepth(40);
      this.juice.puff(it.slot, ry - 10, 0xd6f0f6, 8);
      this.sfx('scrape', { volume: 0.3, pitch: 1.4 });
      this.juice.arcTo(it.img, it.cx, cardY - 38, 150, 520, () => {
        this.juice.squash(it.img, 0.08);
        if (state === 'ok') {
          it.st = 'out';
          this.cook[it.def.key] = 'ok';
          this.boilScore.push(it.tries ? 0.8 : 1);
          cardText(it, 'b_ok', FOCAL.pine);
          this.sfx('ding'); this.juice.sparkle(it.cx, cardY - 40, FOCAL.gold, 12);
          this.juice.floatText(it.cx, cardY - 90, this.tt('perfect'), FOCAL.gold);
          finishIfDone();
        } else if (state === 'under') {
          // too raw: it shows (dull, hard "tok"), and hops right back in
          it.tries++;
          cardText(it, 'b_raw', 0x4a6a8c);
          this.sfx('thud', { volume: 0.6, pitch: 1.5 }); this.juice.wobble(it.img, 12);
          this.say(`raw_${it.def.key}`);
          this.time.delayedCall(1100, () => { drop(it); });
        } else {
          it.cracks = this.add.image(it.cx, cardY - 38, 'olivier.cracks').setScale(S * 0.9).setDepth(41);
          this.sfx('squish'); this.juice.puff(it.cx, cardY - 30, it.def.over, 10);
          if (it.tries >= 1) {
            it.st = 'out';
            this.cook[it.def.key] = 'over';
            this.boilScore.push(0.35);
            cardText(it, 'b_over', 0xb0582c);
            this.say('overKeep');
            finishIfDone();
            return;
          }
          it.tries++;
          cardText(it, 'b_over', 0xb0582c);
          this.say('overNew');
          this.time.delayedCall(1300, () => {
            it.cracks?.destroy(); it.cracks = undefined;
            this.tweens.add({ targets: it.img, y: H + 120, angle: 60, duration: 420, ease: 'Cubic.easeIn', onComplete: () => {
              it.p = 0; it.st = 'raw';
              it.img.setPosition(it.cx, cardY - 38).setAngle(0).setTint(it.def.raw).setScale(homeScale(it.def)).setDepth(30);
              delete (it.img as unknown as Record<string, unknown>).__baseScaleX; delete (it.img as unknown as Record<string, unknown>).__baseScaleY;
              this.juice.pop(it.img); this.sfx('pop');
              cardText(it, 'b_in', 0x4a2c3c);
            } });
          });
        }
      });
    };
    const finishIfDone = () => {
      if (!items.every((i) => i.st === 'out')) return;
      this.onTap = undefined; this.busy = true;
      this.time.delayedCall(900, () => {
        this.stepUpdate = undefined;
        bubbles.stop(); steam.stop();
        this.sfx('switch', { volume: 0.5 });
        const all = [...props.filter((o) => o !== bubbles && o !== steam), ...items.flatMap((i) => [i.card, i.img, ...(i.cracks ? [i.cracks] : [])])];
        this.tweens.killTweensOf(flames);
        this.tweens.add({ targets: all, alpha: 0, y: '+=60', duration: 420, ease: 'Cubic.easeIn' });
        this.time.delayedCall(460, () => { all.forEach((o) => o.destroy()); this.startPeel(); });
        this.time.delayedCall(2200, () => { bubbles.destroy(); steam.destroy(); });
      });
    };

    const publish = () => { this.info = { lo: ZONE.lo, hi: ZONE.hi, items: items.map((i) => ({ key: i.def.key, st: i.st, p: i.p, x: i.cx, y: cardY })) }; };
    publish();
    this.stepUpdate = (dt) => {
      const now = this.time.now / 1000;
      for (const it of items) {
        if (it.st !== 'in') continue;
        it.p = Math.min(GAUGE_MAX, it.p + (dt * speed) / it.def.T);
        it.img.setPosition(it.slot + Math.sin(now * 2.1 + it.slot) * 5, ry - 6 + Math.sin(now * 3.4 + it.slot * 0.1) * 4).setAngle(Math.sin(now * 1.7 + it.slot) * 7);
        it.img.setTint(it.p < 1 ? lerpColor(it.def.raw, it.def.done, it.p) : lerpColor(it.def.done, it.def.over, Math.min(1, Math.max(0, it.p - ZONE.hi + 0.1) / 0.3)));
        it.needle.x = -GAUGE_W / 2 + (it.p / GAUGE_MAX) * GAUGE_W;
        const k = it.p < ZONE.lo ? 'b_cook' : it.p <= ZONE.hi ? 'b_out' : 'b_late';
        if (k !== it.msg) {
          cardText(it, k, k === 'b_out' ? FOCAL.pine : k === 'b_late' ? 0xb0582c : 0x4a6a8c);
          if (k !== 'b_cook') { this.sfx(k === 'b_out' ? 'bell' : 'wrong', { volume: 0.4 }); this.juice.pop(it.card, 0.07); }
        }
      }
      bub += dt;
      if (bub > 1.1) { bub = 0; this.sfx('gulp', { volume: 0.1, pitch: 1.3 + Math.random() * 0.5 }); }
      publish();
    };
    this.onTap = (x, y) => {
      if (this.busy) return;
      const it = items.find((i) => Math.abs(x - i.cx) < 108 && Math.abs(y - cardY) < 100)
        ?? items.find((i) => i.st === 'in' && Math.hypot(x - i.img.x, y - i.img.y) < 58);
      if (it?.st === 'raw') drop(it);
      else if (it?.st === 'in') takeOut(it);
      else if (y > this.B0) { this.sfx('tap', { volume: 0.3 }); this.juice.puff(x, y, 0xffffff, 3); }
    };
  }

  // ───────────────────────── 2b. PEEL THE EGG ─────────────────────────
  private peelEgg(): void {
    const ix = this.boardX, iy = this.boardY, PS = 1.25;
    this.say('eggTap');
    this.busy = true;
    const egg = this.add.image(0, 0, 'olivier.egg').setScale(S).setTint(this.cookTint('egg'));
    const cont = this.add.container(ix, iy - 260, [this.add.ellipse(0, 78, 110, 24, 0x5e3b27, 0.2), egg]).setDepth(20).setAlpha(0).setScale(PS);
    // shell: rows of jagged pieces that fit together
    interface Shard { g: Phaser.GameObjects.Graphics; x: number; y: number; pts: Phaser.Math.Vector2[]; cracked: boolean; prog: number; alive: boolean }
    const shards: Shard[] = [];
    const cols = [2, 3, 3, 2], ys = [-86, -40, 2, 44, 86];
    const zig = (j: number, x: number) => (j === 0 || j === 4 ? 0 : Math.sin(x * 0.19 + j * 2.1) * 6 + Math.sin(x * 0.53) * 3);
    const at = (y: number, f: number) => { const [l, r] = EGG(Phaser.Math.Clamp(y, -83.5, 83.5)); return l - 2 + (r - l + 4) * f; };
    cols.forEach((n, j) => {
      for (let i = 0; i < n; i++) {
        const f0 = i / n, f1 = (i + 1) / n, pts: Phaser.Math.Vector2[] = [];
        const side = (f: number, y: number) => (f === 0 || f === 1 ? 0 : Math.sin(y * 0.3 + f * 9) * 4);
        for (let k = 0; k <= 6; k++) { const x = at(ys[j], f0 + ((f1 - f0) * k) / 6); pts.push(new Phaser.Math.Vector2(x, ys[j] + zig(j, x))); }
        for (let k = 1; k <= 6; k++) { const y = ys[j] + ((ys[j + 1] - ys[j]) * k) / 6; pts.push(new Phaser.Math.Vector2(at(y, f1) + side(f1, y), y + (k === 6 ? zig(j + 1, at(y, f1)) : 0))); }
        for (let k = 5; k >= 0; k--) { const x = at(ys[j + 1], f0 + ((f1 - f0) * k) / 6); pts.push(new Phaser.Math.Vector2(x, ys[j + 1] + zig(j + 1, x))); }
        for (let k = 5; k >= 1; k--) { const y = ys[j] + ((ys[j + 1] - ys[j]) * k) / 6; pts.push(new Phaser.Math.Vector2(at(y, f0) + side(f0, y), y)); }
        const x = pts.reduce((a, p) => a + p.x, 0) / pts.length, y = pts.reduce((a, p) => a + p.y, 0) / pts.length;
        pts.forEach((p) => { p.x -= x; p.y -= y; });
        const g = this.add.graphics({ x, y });
        cont.add(g);
        shards.push({ g, x, y, pts, cracked: false, prog: 0, alive: true });
      }
    });
    const SHELL = this.cook.egg === 'over' ? 0xd8c4a4 : 0xeed0a4;
    const draw = (s: Shard) => {
      const col = lerpColor(lerpColor(SHELL, 0xfff4de, Phaser.Math.Clamp(0.5 - s.x / 110 - s.y / 170, 0, 0.8)), 0xa87a5c, Phaser.Math.Clamp(s.y / 260 + s.x / 260, 0, 0.35));
      s.g.clear().fillStyle(col, 1).fillPoints(s.pts, true).lineStyle(s.cracked ? 3 : 1.4, s.cracked ? 0x8a6242 : col, 1).strokePoints(s.pts, true, true);
      if (s.cracked) s.g.fillStyle(0xffffff, 0.35).fillEllipse(-4, -6, 16, 7);
    };
    shards.forEach(draw);
    const publish = () => {
      this.info = { item: 'egg', cracked: shards.every((s) => s.cracked), cx: ix, cy: iy, shards: shards.filter((s) => s.alive).map((s) => ({ x: ix + s.x * PS, y: iy + s.y * PS })) };
    };
    publish();
    this.tweens.add({ targets: cont, y: iy, alpha: 1, duration: 520, ease: 'Back.easeOut', onComplete: () => { this.busy = false; this.sfx('thud', { volume: 0.5 }); } });
    let taps = 0;
    this.onTap = (x, y) => {
      if (this.busy || taps >= 3) return;
      const lx = (x - ix) / PS, ly = (y - iy) / PS;
      if ((lx / 95) ** 2 + (ly / 105) ** 2 > 1) { if (y > this.B0) this.sfx('tap', { volume: 0.4 }); return; }
      taps++;
      const left = shards.filter((s) => !s.cracked).sort((a, b) => Math.hypot(a.x - lx, a.y - ly) - Math.hypot(b.x - lx, b.y - ly));
      left.slice(0, taps >= 3 ? 99 : 4).forEach((s) => { s.cracked = true; draw(s); });
      this.sfx('crunch', { pitch: 1.2 + taps * 0.12 });
      this.juice.squash(cont, 0.05);
      this.juice.puff(x, y, 0xf7ecd8, 8);
      if (taps >= 3) { this.say('eggPeel'); this.time.delayedCall(120, () => { taps = 4; }); }
      publish();
    };
    const off = swipe(this, { x: ix - 210, y: iy - 170, w: 420, h: 340 }, (seg) => {
      if (this.busy || taps < 3) return;
      const mx = (seg.x1 - ix) / PS, my = (seg.y1 - iy) / PS;
      let best: Shard | undefined, bd = 34;
      for (const s of shards) { const d = Math.hypot(s.x - mx, s.y - my); if (s.alive && d < bd) { bd = d; best = s; } }
      if (!best) return;
      const s = best;
      s.prog += seg.len;
      s.g.setPosition(s.x + Math.sign(seg.dx) * 2, s.y - Math.min(4, s.prog * 0.1));
      if (s.prog < 34) return;
      s.alive = false;
      this.sfx('peel', { volume: 0.7, pitch: 1.15 + Math.random() * 0.3 });
      this.sfx('crunch', { volume: 0.2, pitch: 1.7 });
      this.juice.puff(seg.x1, seg.y1, 0xfff3dc, 4);
      const dir = seg.dx >= 0 ? 1 : -1;
      this.tweens.add({ targets: s.g, angle: dir * 200, scale: 0.6, alpha: 0, duration: 620 });
      this.juice.arcTo(s.g, s.x + dir * (110 + Math.random() * 50), s.y + 110, 50, 620, () => s.g.destroy());
      publish();
      if (shards.some((q) => q.alive)) return;
      off(); this.onTap = undefined; this.busy = true;
      this.time.delayedCall(420, () => {
        this.sfx('sparkle'); this.juice.sparkle(ix, iy, FOCAL.gold, 12); this.juice.pop(egg, 0.1);
        this.time.delayedCall(450, () => {
          const pi = this.add.image(ix, iy, 'olivier.egg').setScale(S * PS).setDepth(7).setTint(this.cookTint('egg'));
          cont.destroy();
          this.waiting.egg = pi;
          this.tweens.add({ targets: pi, scale: S * 0.5, duration: 560 });
          this.juice.arcTo(pi, 262, this.B0 + this.bh * 0.9, 120, 560, () => { this.sfx('drop', { volume: 0.5 }); });
          this.time.delayedCall(640, () => this.startDice());
        });
      });
    });
  }

  // ───────────────────────── 2. PEEL ─────────────────────────
  private peelIndex = 0;

  private startPeel(): void {
    this.setStep(2);
    // clear the stove away → board, bowl and the rest of the groceries
    this.tweens.add({ targets: [this.board, this.bowl.c], alpha: 1, duration: 420 });
    const r1 = this.B0 + this.bh * 0.7;
    const cold: [string, number, number][] = [['pickle', r1, -6], ['sausage', r1 + 70, 4]];
    for (const [k, y, a] of cold) {
      this.waiting[k] = this.add.image(-140, y, `olivier.${k}`).setScale(S * 0.62).setDepth(6).setAngle(a);
      this.tweens.add({ targets: this.waiting[k], x: 112, duration: 480, ease: 'Back.easeOut' });
    }
    if (this.variant === 'apple') {
      this.waiting.apple = this.add.image(-140, r1 + 140, 'olivier.apple').setScale(S * 0.62).setDepth(6);
      this.tweens.add({ targets: this.waiting.apple, x: 96, duration: 480, ease: 'Back.easeOut', delay: 90 });
    }
    this.peelIndex = 0;
    this.peelNext();
  }

  private peelNext(): void {
    const def = PEEL[this.peelIndex];
    const ix = this.boardX, iy = this.boardY;
    this.say(def.hint);
    this.busy = true;
    const PS = 1.25;
    const cont = this.add.container(ix, iy - 260).setDepth(20).setAlpha(0).setScale(PS);
    const shadow = this.add.ellipse(0, (def.yBot) * 0.9, (def.key === 'carrot' ? 250 : 180), 26, 0x5e3b27, 0.2);
    const img = this.add.image(0, 0, `olivier.${def.key}`).setScale(S).setTint(this.cookTint(def.key));
    cont.add([shadow, img]);
    const bands: Band[] = [];
    const n = def.bands;
    for (let i = 0; i < n; i++) {
      const y0 = def.yTop + (i * (def.yBot - def.yTop)) / n - (i === 0 ? 3 : 0);
      const y1 = def.yTop + ((i + 1) * (def.yBot - def.yTop)) / n + (i === n - 1 ? 3 : 0);
      const ym = (y0 + y1) / 2;
      const [ml, mr] = def.range(Math.max(def.yTop + 1, Math.min(def.yBot - 1, ym)));
      const bx = (ml + mr) / 2, by = ym;
      const poly = (ya: number, yb: number) => {
        const L: Phaser.Math.Vector2[] = [], R: Phaser.Math.Vector2[] = [];
        for (let s = 0; s <= 8; s++) {
          const y = ya + ((yb - ya) * s) / 8;
          const [l, r] = def.range(Math.max(def.yTop, Math.min(def.yBot, y)));
          L.push(new Phaser.Math.Vector2(l - 3 - bx, y - by));
          R.push(new Phaser.Math.Vector2(r + 3 - bx, y - by));
        }
        return [...L, ...R.reverse()];
      };
      const g = this.add.graphics({ x: bx, y: by });
      cont.add(g);
      bands.push({ g, y0, y1, bx, by, pts: poly(y0, y1), inner: poly(y0, y1 - 4), need: Math.max(50, (mr - ml) * 0.45), progress: 0, alive: true });
    }
    const drawBand = (b: Band, idx: number) => {
      const g = b.g;
      g.clear();
      g.fillStyle(def.dark, 1).fillPoints(b.pts, true);
      g.fillStyle(def.skin, 1).fillPoints(b.inner, true);
      if (idx === 0) g.fillStyle(0xffffff, 0.22).fillEllipse(-20, (b.y1 - b.y0) * 0.1, 70, 14);
      if (def.speck) {
        g.fillStyle(def.dark, 0.9);
        const hw = Math.min(...b.inner.map((p) => Math.abs(p.x))) * 0.8;
        for (let s = 0; s < 3; s++) g.fillCircle((((s * 53 + idx * 31) % 120) / 60 - 1) * hw, ((s * 7 + idx * 5) % 10) - 6, 3);
      }
    };
    bands.forEach(drawBand);

    this.tweens.add({ targets: cont, y: iy, alpha: 1, duration: 520, ease: 'Back.easeOut', onComplete: () => { this.busy = false; this.sfx('thud', { volume: 0.5 }); } });

    const publish = () => {
      this.info = {
        item: def.key, cx: ix, cy: iy,
        bands: bands.filter((b) => b.alive).map((b) => {
          const [l, r] = def.range((b.y0 + b.y1) / 2);
          return { y: iy + ((b.y0 + b.y1) / 2) * PS, x0: ix + l * PS, x1: ix + r * PS };
        }),
      };
    };
    publish();

    const zone = { x: ix - 210, y: iy - 150, w: 420, h: 300 };
    let strokeHit = false, strokeLen = 0, lastScrape = 0;
    const offSwipe = swipe(this, zone, (seg) => {
      if (this.busy) return;
      strokeLen += seg.len;
      const mx = ((seg.x0 + seg.x1) / 2 - ix) / PS, my = ((seg.y0 + seg.y1) / 2 - iy) / PS;
      if (my < def.yTop - 30 || my > def.yBot + 30) return;
      const [l, r] = def.range(Math.max(def.yTop, Math.min(def.yBot, my)));
      if (mx < l - 24 || mx > r + 24) return;
      let best: Band | null = null;
      for (const b of bands) if (b.alive && (!best || Math.abs(b.by - my) < Math.abs(best.by - my))) best = b;
      if (!best || Math.abs(best.by - my) > (best.y1 - best.y0) * 0.9) return;
      strokeHit = true;
      best.progress += seg.len;
      const k = Math.min(1, best.progress / best.need);
      best.g.y = best.by - k * 6;
      best.g.angle = -k * 4;
      const now = this.time.now;
      if (now - lastScrape > 120) {
        lastScrape = now;
        this.sfx('scrape', { volume: 0.35, pitch: 1.2 + Math.random() * 0.2 });
        this.juice.puff(seg.x1, seg.y1, def.skin, 3);
      }
      if (best.progress >= best.need) peelBand(best, seg.dx >= 0 ? 1 : -1);
    }, () => {
      if (!strokeHit && strokeLen > 40 && !this.busy) {
        this.peelMisses++;
        this.juice.wobble(cont, 3);
        this.sfx('wrong', { volume: 0.4 });
        this.setHint(this.hint);
      }
      strokeHit = false; strokeLen = 0;
    });

    const peelBand = (b: Band, dir: number) => {
      b.alive = false;
      this.sfx('peel', { pitch: 0.9 + Math.random() * 0.25 });
      const t = { k: 0 };
      const x0 = b.g.x, y0 = b.g.y;
      this.tweens.add({
        targets: t, k: 1, duration: 760, ease: 'Sine.easeIn',
        onUpdate: () => {
          const k = t.k;
          b.g.x = x0 + dir * k * 170;
          b.g.y = y0 - Math.sin(k * Math.PI) * 50 + k * k * 160;
          b.g.angle = dir * k * 160;
          b.g.scaleY = 1 - k * 0.7;
          b.g.scaleX = 1 - k * 0.35;
          b.g.alpha = 1 - k * k;
        },
        onComplete: () => b.g.destroy(),
      });
      publish();
      if (bands.every((x) => !x.alive)) itemDone();
    };

    this.onTap = (x, y) => {
      if (this.busy) return;
      const lx = (x - ix) / PS, ly = (y - iy) / PS;
      const [l, r] = def.range(Math.max(def.yTop, Math.min(def.yBot, ly)));
      const onItem = ly > def.yTop - 20 && ly < def.yBot + 20 && lx > l - 20 && lx < r + 20;
      if (onItem) {
        this.nudge(cont);
      } else if (y > this.B0) {
        this.sfx('tap', { volume: 0.4 });
        this.juice.puff(x, y, 0xffffff, 3);
      }
    };

    const itemDone = () => {
      offSwipe();
      this.onTap = undefined;
      this.busy = true;
      this.time.delayedCall(420, () => {
        this.sfx('sparkle');
        this.juice.sparkle(ix, iy, FOCAL.gold, 12);
        this.juice.pop(img, 0.1);
        this.time.delayedCall(450, () => {
          // the peeled item hops to its waiting spot on the table
          const slot = { potato: { x: 300, y: this.B0 + this.bh * 0.66 }, carrot: { x: 300, y: this.B0 + this.bh * 0.78 } }[def.key];
          const pi = this.add.image(ix, iy, `olivier.${def.key}`).setScale(S * PS).setDepth(7).setTint(this.cookTint(def.key));
          cont.destroy();
          this.tweens.add({ targets: pi, scaleX: S * 0.5, scaleY: S * 0.5, duration: 560 });
          this.juice.arcTo(pi, slot.x, slot.y, 120, 560, () => { this.sfx('drop', { volume: 0.5 }); this.juice.squash(pi); });
          this.waiting[def.key] = pi;
          this.time.delayedCall(620, () => {
            this.peelIndex++;
            if (this.peelIndex < PEEL.length) this.peelNext();
            else this.peelEgg();
          });
        });
      });
    };
  }

  // ───────────────────────── 3. DICE ─────────────────────────
  private startDice(): void {
    this.setStep(3);
    this.say('dice');
    const knife = this.add.image(this.boardX + 196, this.boardY + 10, 'olivier.knife').setScale(S * 0.78).setDepth(30).setAngle(14).setOrigin(0.5, 0.36);
    knife.setAlpha(0);
    this.tweens.add({ targets: knife, alpha: 1, duration: 300 });
    const nameText = this.add.text(this.boardX, this.boardY + 152, '', {
      fontFamily: FONT_UI, fontSize: '30px', color: hex(FOCAL.snow), fontStyle: 'bold', stroke: hex(FOCAL.woodDark), strokeThickness: 6,
    }).setOrigin(0.5).setDepth(31);

    // the beat: dots glide from both sides and meet in the gold ring — chop at that moment
    const by = this.boardY - 178;
    const track = this.add.image(W / 2, by, 'olivier.beatTrack').setScale(S).setDepth(32);
    const heart = this.add.image(W / 2, by, 'olivier.beatDot').setScale(S * 0.9).setDepth(34);
    const dots = [0, 1, 2, 3].map(() => this.add.image(W / 2, by, 'olivier.beatDot').setScale(S * 0.8).setDepth(33));
    const beatUi = [track, heart, ...dots];
    let period = 760, beat0 = this.time.now, lastBeat = 0;
    const phaseNow = () => (this.time.now - beat0) / period;
    this.stepUpdate = () => {
      const t = phaseNow(), b = Math.floor(t), fr = t - b;
      dots.forEach((d, i) => {
        const ahead = (i >> 1) + 1 - fr;
        d.setX(W / 2 + (i % 2 ? 1 : -1) * ahead * 100).setAlpha(Phaser.Math.Clamp(2.1 - ahead, 0, 1));
      });
      heart.setScale(S * (0.75 + 0.55 * Math.exp(-fr * 7)));
      if (b !== lastBeat) { lastBeat = b; if (!this.busy) this.sfx('tick', { volume: 0.45 }); }
    };

    const list = [...DICE];
    if (this.variant === 'apple') list.splice(4, 0, APPLE);
    let idx = 0;
    const next = () => {
      if (idx >= list.length) {
        this.stepUpdate = undefined;
        this.onPress = undefined;
        this.tweens.add({ targets: [nameText, ...beatUi], alpha: 0, duration: 300, onComplete: () => { nameText.destroy(); beatUi.forEach((o) => o.destroy()); } });
        this.time.delayedCall(330, () => this.startPeas(knife));
        return;
      }
      period = 760 - idx * 35; // the tempo grows a little with every ingredient
      beat0 = this.time.now;
      lastBeat = 0;
      diceItem(list[idx], () => { idx++; next(); });
    };

    const diceItem = (d: DiceDef, done: () => void) => {
      this.busy = true;
      const over = this.cook[d.key as Boiled] === 'over';
      const sc = d.key === 'egg' ? S * 0.95 : S * 0.82;
      const ix = this.boardX - 66, iy = this.boardY - 4;
      const src = this.waiting[d.key];
      const img = this.add.image(src?.x ?? ix, src?.y ?? iy, `olivier.${d.key}`).setScale(src ? src.scaleX : sc).setDepth(20).setTint(this.cookTint(d.key));
      src?.destroy();
      nameText.setText(this.tt(d.name)).setAlpha(0);
      this.tweens.add({ targets: nameText, alpha: 1, duration: 300 });
      this.tweens.add({ targets: img, scaleX: sc, scaleY: sc, angle: 0, duration: 520 });
      const fw = img.frame.width, fh = img.frame.height;
      const dispW = d.w * (sc / S);
      let chops = 0, last = -9999, combo = 0, rushed = 0;
      const pile: { im: Phaser.GameObjects.Image; col: number; size: number }[] = [];
      const scores: number[] = [];
      const publish = () => { this.info = { item: d.key, chopsLeft: d.n - chops, tapX: ix, tapY: iy, even: this.evenness }; };
      publish();
      this.juice.arcTo(img, ix, iy, 140, 520, () => {
        this.sfx('thud', { volume: 0.5 });
        this.juice.squash(img, 0.05);
        this.busy = false;
        publish();
      });

      this.onPress = (x, y) => {
        if (y < this.B0 - 90 || y > this.boardY + 200) return;
        if (Math.abs(x - this.boardX) > 280) { this.nudge(knife); return; }
        if (this.busy || chops >= d.n) { this.sfx('tap', { volume: 0.3 }); return; }
        const now = this.time.now;
        const t = phaseNow(), offBeat = Math.abs(t - Math.round(t));
        const tooFast = now - last < period * 0.55;
        last = now;
        const score = this.fast ? 1 : tooFast ? 0.15 : offBeat < 0.17 ? 1 : offBeat < 0.3 ? 0.7 : 0.35;
        scores.push(score);
        chops++;
        const f = 1 - chops / d.n;
        const xr = ix - dispW / 2 + dispW * f;
        const sliceW = dispW / d.n;
        if (f <= 0) img.setVisible(false); else img.setCrop(0, 0, fw * f, fh);
        this.juice.squash(img, 0.04);
        this.tweens.killTweensOf(knife);
        knife.setPosition(xr + sliceW * 0.15, iy - 22).setAngle(-6).setScale(S * 0.78);
        this.tweens.add({
          targets: knife, y: iy + 4, angle: 0, duration: 60, ease: 'Quad.easeIn',
          onComplete: () => this.tweens.add({ targets: knife, y: iy - 16, angle: 4, duration: 160, ease: 'Sine.easeOut' }),
        });
        if (score >= 1) {
          combo++;
          this.sfx('chop', { pitch: 1 + Math.min(combo, 8) * 0.03 });
          this.juice.sparkle(W / 2, by, FOCAL.gold, 5);
          if (combo === 4 || combo === 7) this.juice.floatText(W / 2, by - 30, this.tt('rhythm'), FOCAL.gold);
        } else {
          combo = 0;
          this.sfx('chop', { pitch: 0.8 + Math.random() * 0.1 });
          this.juice.wobble(heart, 20);
          if (tooFast && ++rushed === 2) { this.setHint(this.tt('tooFast')); this.juice.wobble(knife, 8); }
        }
        // on the beat → neat equal cubes; off the beat → crumbs and chunks (and that is what lands in the bowl)
        for (let i = 0; i < 4; i++) {
          const spread = 1 - score;
          const size = Phaser.Math.Clamp(1 + (i % 2 ? 1 : -0.62) * spread * (0.75 + Math.random() * 0.35), 0.5, 1.8) * (over ? 0.88 : 1);
          let col = d.alt && i % 2 ? d.alt : d.color;
          if (over) col = lerpColor(col, 0x9a7c5c, 0.42);
          const c = this.add.image(xr + sliceW / 2, iy + (Math.random() - 0.5) * 40, 'olivier.bit').setTint(col).setScale(0.56 * size).setAngle(Math.random() * 40 - 20).setDepth(25);
          const px = this.boardX + 125 + (Math.random() - 0.5) * 80, py = this.boardY + 10 + (Math.random() - 0.5) * 60 - pile.length * 0.6;
          this.juice.arcTo(c, px, py, 30 + Math.random() * 30, 240 + Math.random() * 80, () => c.setAngle(Math.random() * 40 - 20));
          pile.push({ im: c, col, size });
        }
        if (over) this.juice.puff(xr, iy, d.color, 4);
        publish();
        if (chops >= d.n) finishItem();
      };

      const finishItem = () => {
        this.busy = true;
        const even = scores.reduce((a, b) => a + b, 0) / scores.length;
        this.evenness.push(even);
        this.juice.floatText(this.boardX + 110, this.boardY - 70, this.tt(even > 0.85 ? 'neat' : even > 0.55 ? 'okay' : 'rustic'), even > 0.55 ? FOCAL.gold : FOCAL.tangerine);
        this.tweens.add({ targets: knife, x: this.boardX + 196, y: this.boardY + 10, angle: 14, duration: 380, delay: 200 });
        this.time.delayedCall(420, () => {
          let first = true;
          pile.forEach((c, i) => {
            const land = this.bowl.randomLanding();
            this.time.delayedCall(i * 20, () => {
              c.im.setDepth(45);
              this.juice.arcTo(c.im, land.x, land.y, 150 + Math.random() * 60, 520, () => {
                c.im.destroy();
                this.bowl.add(c.col, 1, false, c.size);
                if (first) { first = false; this.sfx('drop'); this.juice.squash(this.bowl.c, 0.04); }
              });
            });
          });
          this.time.delayedCall(pile.length * 20 + 640, () => { img.destroy(); done(); });
        });
      };
    };
    next();
  }

  // ───────────────────────── 4. PEAS ─────────────────────────
  private startPeas(knife: Phaser.GameObjects.Image): void {
    this.setStep(4, 'open');
    this.busy = true;
    this.onTap = undefined;
    // clear the board away
    this.tweens.add({ targets: [this.board, knife], x: '-=520', alpha: 0, duration: 650, ease: 'Cubic.easeIn' });
    const bx = W * 0.6, by = this.B0 + this.bh * 0.7;
    this.moveBowl(this.bowl, bx, by, 1.12);

    const canX = W * 0.27, canY = this.B0 + this.bh * 0.25;
    const can = this.add.container(canX, canY - 400).setDepth(50);
    const canImg = this.add.image(0, 0, 'olivier.can').setScale(S);
    const opening = this.add.graphics();
    can.add([canImg, opening]);
    const lid = this.add.image(canX, canY - 400 - 87, 'olivier.lid').setScale(S).setDepth(51);
    const cut = this.add.graphics().setDepth(52);
    const opener = this.add.image(W + 120, canY - 200, 'olivier.opener').setScale(S * 1.15).setOrigin(0.5, 0.12).setDepth(54);
    const guide = this.add.container(canX, canY - 50).setDepth(53).setAlpha(0);
    const gd = this.add.graphics();
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      gd.fillStyle(FOCAL.ink, 0.12).fillCircle(Math.cos(a) * 125 + 1, Math.sin(a) * 125 + 2, 6 + (i / 18) * 5);
      gd.fillStyle(FOCAL.gold, 0.25 + (i / 18) * 0.75).fillCircle(Math.cos(a) * 125, Math.sin(a) * 125, 5 + (i / 18) * 5);
    }
    gd.fillStyle(FOCAL.gold, 1).fillTriangle(125 - 18, -4, 125 + 18, -4, 125, 22);
    guide.add(gd);

    this.tweens.add({ targets: [can], y: canY, duration: 620, ease: 'Bounce.easeOut', delay: 300 });
    this.tweens.add({
      targets: lid, y: canY - 87, duration: 620, ease: 'Bounce.easeOut', delay: 300,
      onComplete: () => {
        this.busy = false;
        this.say('canOpen');
        this.sfx('clink', { volume: 0.4 });
        this.tweens.add({ targets: opener, x: canX, y: canY - 76, angle: 12, duration: 420, ease: 'Back.easeOut' });
        this.tweens.add({ targets: guide, alpha: 1, duration: 300 });
        this.tweens.add({ targets: guide, angle: 360, duration: 4000, repeat: -1 });
      },
    });
    this.info = { canX, canY: canY - 50, stirR: 110, opened: false };

    let opened = false;
    let lastTick = 0;
    const NEED = 1.5;
    const offStir = stir(this, canX, canY - 50, 200, (turns) => {
      if (this.busy || opened) return;
      guide.setAlpha(Math.max(0, 1 - turns * 2));
      const k = Math.min(1, turns / NEED);
      cut.clear();
      for (let i = 0; i <= k * 40; i++) {
        const a = Math.PI / 2 + (i / 40) * Math.PI * 2;
        cut.fillStyle(0x5a6472, 1).fillCircle(canX + Math.cos(a) * 62, canY - 87 + Math.sin(a) * 11, 2.6);
      }
      // the opener walks around the rim, its handles twisting with every bite
      const oa = Math.PI / 2 + k * Math.PI * 2;
      this.tweens.killTweensOf(opener);
      opener.setPosition(canX + Math.cos(oa) * 62, canY - 87 + Math.sin(oa) * 11).setAngle(-Math.cos(oa) * 24 + Math.sin(turns * 60) * 7);
      if (turns - lastTick > 0.1) {
        lastTick = turns;
        this.sfx('scrape', { volume: 0.4, pitch: 0.9 + k * 0.5 });
        lid.setAngle((Math.random() - 0.5) * 4);
        this.juice.puff(opener.x, opener.y, 0xe3e9ef, 2);
      }
      if (turns >= NEED) openCan();
    });
    this.onTap = (x, y) => {
      if (opened || this.busy) return;
      if (Math.abs(x - canX) < 100 && Math.abs(y - canY) < 130) this.nudge(can);
    };

    const openCan = () => {
      opened = true;
      offStir();
      this.onTap = undefined;
      guide.destroy();
      cut.clear();
      this.sfx('can-open');
      this.tweens.add({ targets: opener, x: W + 140, y: canY - 260, angle: 60, duration: 520, ease: 'Cubic.easeIn', onComplete: () => opener.destroy() });
      this.juice.sparkle(canX, canY - 90, 0xffffff, 10);
      // inside of the can, full of peas
      opening.fillStyle(0x7b8694, 1).fillEllipse(0, -87, 128, 20);
      opening.fillStyle(0x3d6e25, 1).fillEllipse(0, -85, 118, 15);
      for (let i = 0; i < 14; i++) opening.fillStyle(i % 3 ? PEA_GREEN : 0x86c95a, 1).fillCircle(-50 + i * 7.6, -86 + ((i * 7) % 5) - 2, 5);
      this.juice.squash(can, 0.05);
      this.tweens.add({ targets: lid, x: 90, y: this.B0 + this.bh * 0.97, angle: -200, duration: 700, ease: 'Sine.easeIn', onComplete: () => this.sfx('clink', { volume: 0.5 }) });
      this.time.delayedCall(500, () => startPour());
    };

    const startPour = () => {
      this.setStep(4, 'pour');
      const more = this.variant === 'peas';
      this.say(more ? 'pourMore' : 'pour');
      const home = { x: canX, y: canY, a: 0 };
      const pose = { x: bx - 125, y: by - 225, a: 105 };
      let tilt = 0, pourTime = 0, emitted = 0, lastPour = 0, enough = false, finished = false, spillAcc = 0;
      let held = false;
      const ENOUGH = more ? 2.5 : 1.5, GRACE = ENOUGH + 0.8, EMPTY = ENOUGH + 2.1, RATE = 16;
      this.info = { holdX: canX + 40, holdY: canY + 60, pourTime: 0, enough: false };
      const zone = { x: 0, y: this.B0 - 60, w: W, h: H - this.B0 + 60 };
      const offHold = hold(this, zone, (_secs, isDown) => {
        if (finished) return;
        held = isDown;
        if (!isDown) {
          if (pourTime >= ENOUGH) finishPour();
          else if (pourTime > 0) { this.say('keepPouring'); }
        }
      });
      this.stepUpdate = (dt) => {
        if (finished && tilt <= 0) return;
        tilt = Phaser.Math.Clamp(tilt + (held && !finished ? dt * 2.6 : -dt * 3), 0, 1);
        const e = Phaser.Math.Easing.Sine.InOut(tilt);
        can.setPosition(home.x + (pose.x - home.x) * e, home.y + (pose.y - home.y) * e).setAngle(pose.a * e);
        if (held && !finished && tilt >= 0.9) {
          pourTime += dt;
          this.info.pourTime = pourTime;
          const want = Math.floor(pourTime * RATE);
          while (emitted < want) { emitted++; emitPea(pourTime > GRACE && emitted % 3 === 0); }
          if (this.time.now - lastPour > 320) { lastPour = this.time.now; this.sfx('pour', { volume: 0.5, pitch: 0.9 + Math.random() * 0.2 }); }
          if (!enough && pourTime >= ENOUGH) {
            enough = true;
            this.info.enough = true;
            this.sfx('ding');
            const t = this.bowl.toWorld(0, this.bowl.dome().top);
            this.juice.floatText(t.x, t.y - 40, this.tt('enough'), FOCAL.pineLight);
            this.juice.sparkle(t.x, t.y, 0xb6e07a, 10);
          }
          if (pourTime > GRACE) spillAcc += dt;
          if (pourTime >= EMPTY) finishPour();
        }
      };
      const emitPea = (spill: boolean) => {
        const a = Phaser.Math.DegToRad(can.angle);
        const mx = can.x + 95 * Math.sin(a), my = can.y - 95 * Math.cos(a);
        const p = this.add.image(mx + (Math.random() - 0.5) * 20, my, 'olivier.pea').setScale(S * (0.9 + Math.random() * 0.25)).setDepth(spill ? 45 : 44);
        if (spill) {
          this.peasSpilled++;
          const side = Math.random() < 0.7 ? -1 : 1;
          const tx = side < 0 ? 40 + Math.random() * 150 : W - 30 - Math.random() * 60;
          const ty = by + 60 + Math.random() * 110;
          this.juice.arcTo(p, tx, ty, 60, 520, () => {
            p.setDepth(5);
            this.tweens.add({ targets: p, y: ty - 14, duration: 120, yoyo: true, ease: 'Sine.easeOut' });
            this.juice.puff(tx, ty, PEA_GREEN, 2);
          });
        } else {
          const land = this.bowl.randomLanding();
          this.juice.arcTo(p, land.x, land.y, 20 + Math.random() * 30, 360 + Math.random() * 120, () => {
            this.tweens.add({
              targets: p, y: land.y - 12, duration: 110, yoyo: true, ease: 'Sine.easeOut',
              onComplete: () => { p.destroy(); this.bowl.add(PEA_GREEN, 1, true); },
            });
          });
        }
      };
      const finishPour = () => {
        if (finished) return;
        finished = true;
        held = false;
        offHold();
        if (this.peasSpilled > 0) this.sfx('splat', { volume: 0.35 });
        this.time.delayedCall(700, () => {
          this.stepUpdate = undefined;
          this.tweens.add({ targets: can, x: -200, angle: -20, duration: 600, ease: 'Cubic.easeIn' });
          this.tweens.add({ targets: lid, x: '-=300', alpha: 0, duration: 600, ease: 'Cubic.easeIn' });
          this.time.delayedCall(650, () => { can.destroy(); this.startMayo(); });
        });
      };
    };
  }

  // ───────────────────────── 5. MAYO ─────────────────────────
  private startMayo(): void {
    this.setStep(5);
    this.busy = true;
    const bx = W / 2 + 26, by = this.B0 + this.bh * 0.56, sc = 1.35;
    this.moveBowl(this.bowl, bx, by, sc, () => { this.busy = false; });
    this.say(this.variant === 'light' ? 'mayoLight' : 'mayo');
    const rest = { x: W - 92, y: this.B0 + 215, a: 10 };
    const pack = this.add.image(W + 120, rest.y, 'olivier.mayo').setScale(S * 0.9).setOrigin(0.5, 216 / 220).setDepth(70).setAngle(rest.a);
    this.tweens.add({ targets: pack, x: rest.x, duration: 500, ease: 'Back.easeOut', delay: 300 });

    // the amount gauge: stop in the green
    const { lo, hi } = this.mayoZone;
    const gy = this.B0 + 30 + MAYO_H / 2, gx = 48;
    const gauge = this.add.image(gx, gy, this.mayoKey).setScale(S).setDepth(60);
    const mark = this.add.image(gx + 30, gy + MAYO_H / 2, 'olivier.needle').setScale(S * 1.3).setAngle(90).setDepth(61);
    const note = (a: number, k: string) => this.add.text(gx + 42, gy + MAYO_H / 2 - (a / MAYO_MAX) * MAYO_H, this.tt(k), {
      fontFamily: FONT_UI, fontSize: '22px', fontStyle: 'bold', color: hex(FOCAL.snow), stroke: hex(FOCAL.ink), strokeThickness: 5,
    }).setOrigin(0, 0.5).setDepth(61).setAlpha(0.95);
    const ui: Phaser.GameObjects.GameObject[] = [gauge, mark, note(lo * 0.35, 'm_dry'), note((lo + hi) / 2, 'm_ok'), note((hi + MAYO_MAX) / 2 + 0.05, 'm_soup')];

    const d = this.bowl.dome();
    const inside = (x: number, y: number) => (x / (d.ax * 1.02)) ** 2 + ((y - d.cy) / (d.ay * 1.08)) ** 2 <= 1;
    const tipOff = -26;
    this.info = { cx: bx, cy: by + d.cy * sc, ax: d.ax * sc * 0.8, ay: d.ay * sc * 0.75, tipOff, amount: 0, lo, hi, doneX: W / 2, doneY: this.rows.bottom - 30 };

    let down = false, last: { x: number; y: number } | null = null, lastSquish = 0, finished = false, blobs = 0, zoneSeen = '';
    let finger = { x: 0, y: 0 }, idle = 0;
    let doneBtn: Pill | undefined;
    const RATE = this.fast ? 0.32 : 0.17;
    const blob = (x: number, y: number, k = 1) => { if (blobs < 320) { blobs++; this.bowl.stampMayo(x, y, k); } };
    const deposit = (): boolean => {
      const p = this.bowl.toLocal(finger.x, finger.y + tipOff);
      if (!inside(p.x, p.y)) { last = null; return false; }
      const from = last ?? p;
      const len = Math.hypot(p.x - from.x, p.y - from.y);
      if (!last) blob(p.x, p.y);
      else if (len >= 7) { const n = Math.min(30, Math.floor(len / 7)); for (let s = 1; s <= n; s++) blob(from.x + ((p.x - from.x) * s) / n, from.y + ((p.y - from.y) * s) / n); }
      if (!last || len >= 7) { last = p; idle = 0; }
      return true;
    };
    this.stepUpdate = (dt) => {
      if (!down || finished) return;
      if (!deposit()) return;
      this.mayoAmt = Math.min(MAYO_MAX, this.mayoAmt + dt * RATE);
      idle += dt;
      if (idle > 0.12 && last) { idle = 0; blob(last.x + (Math.random() - 0.5) * 16, last.y + (Math.random() - 0.5) * 10, 1.25); } // staying put piles it up
      this.info.amount = this.mayoAmt;
      mark.y = gy + MAYO_H / 2 - (this.mayoAmt / MAYO_MAX) * MAYO_H;
      pack.scaleX = S * 0.9 * (0.9 + Math.sin(this.time.now / 60) * 0.03);
      if (this.time.now - lastSquish > 150) { lastSquish = this.time.now; this.sfx('squish', { volume: 0.45, pitch: 0.9 + Math.random() * 0.3 }); }
      const z = this.mayoAmt < lo ? 'dry' : this.mayoAmt <= hi ? 'ok' : 'soup';
      if (z !== zoneSeen) {
        zoneSeen = z;
        if (z === 'ok') { this.sfx('ding'); this.juice.sparkle(gx, mark.y, 0xb6e07a, 8); }
        if (z === 'soup') { this.sfx('wrong', { volume: 0.5 }); this.setHint(this.tt('mayoStop')); }
      }
      if (this.mayoAmt >= MAYO_MAX) done();
    };
    const onDown = (p: Phaser.Input.Pointer) => {
      if (this.busy || finished || p.y < this.B0 - 80 || (doneBtn && p.y > doneBtn.y - 50)) return;
      down = true; last = null;
      finger = { x: p.x, y: p.y };
      this.tweens.killTweensOf(pack);
      pack.setAngle(-8).setPosition(p.x, p.y + tipOff);
      this.sfx('squish', { volume: 0.5 });
    };
    const onMove = (p: Phaser.Input.Pointer) => {
      if (!down || finished) return;
      finger = { x: p.x, y: p.y };
      pack.setPosition(p.x, p.y + tipOff);
      deposit();
    };
    const onUp = () => {
      if (!down) return;
      down = false; last = null;
      pack.setScale(S * 0.9);
      if (finished) return;
      this.tweens.add({ targets: pack, x: rest.x, y: rest.y, angle: rest.a, duration: 380, ease: 'Cubic.easeOut' });
      if (!doneBtn && this.mayoAmt > 0.08) {
        doneBtn = pill(this, W / 2, this.rows.bottom - 30, this.tt('mayoDone'), () => {
          if (finished) return;
          if (this.mayoAmt < lo * 0.5) { this.nudge(gauge); this.setHint(this.tt('mayoMore')); return; }
          done();
        }, { fill: FOCAL.pine, alpha: 1, width: 320 });
        this.juice.pop(doneBtn);
      }
    };
    this.input.on('pointerdown', onDown);
    this.input.on('pointermove', onMove);
    this.input.on('pointerup', onUp);
    const off = () => { this.input.off('pointerdown', onDown); this.input.off('pointermove', onMove); this.input.off('pointerup', onUp); };

    const done = () => {
      finished = true;
      this.stepUpdate = undefined;
      off();
      const a = this.mayoAmt;
      this.mayoQ = a < lo ? Phaser.Math.Clamp(1 - ((lo - a) / lo) * 1.1, 0.2, 1) : a > hi ? Phaser.Math.Clamp(0.9 - ((a - hi) / (MAYO_MAX - hi)) * 0.7, 0.2, 1) : 1;
      this.bowl.wet = a < lo ? -Math.min(1, ((lo - a) / lo) * 1.6) : a > hi ? Math.min(1, 0.35 + (a - hi) / (MAYO_MAX - hi)) : 0;
      this.sfx(this.mayoQ === 1 ? 'sparkle' : 'pop');
      const t = this.bowl.toWorld(0, d.top);
      if (this.mayoQ === 1) { this.juice.sparkle(t.x, t.y + 30, 0xffffff, 12); this.juice.floatText(t.x, t.y - 20, this.tt('m_ok'), FOCAL.gold); }
      doneBtn?.disableInteractive();
      this.tweens.add({ targets: [...ui, ...(doneBtn ? [doneBtn] : [])], alpha: 0, duration: 350, onComplete: () => { ui.forEach((o) => o.destroy()); doneBtn?.destroy(); } });
      this.tweens.killTweensOf(pack);
      this.tweens.add({ targets: pack, x: W + 160, y: rest.y, angle: 30, duration: 600, delay: 150, ease: 'Cubic.easeIn', onComplete: () => pack.destroy() });
      this.time.delayedCall(800, () => this.startMix());
    };
  }

  // ───────────────────────── 6. MIX ─────────────────────────
  private startMix(): void {
    this.setStep(6);
    this.say('mix');
    const b = this.bowl;
    const d = b.dome();
    const c = b.toWorld(0, d.cy);
    const restPos = b.toWorld(d.ax * 0.55, d.cy - 10);
    const spoon = this.add.image(restPos.x + 200, restPos.y - 200, 'olivier.spoon').setScale(S * 0.95).setOrigin(0.5, 60 / 330).setDepth(70).setAngle(200).setAlpha(0);
    this.tweens.add({ targets: spoon, x: restPos.x, y: restPos.y, alpha: 1, duration: 500, ease: 'Back.easeOut' });
    const R = d.ax * b.c.scaleX * 0.55;
    this.info = { cx: c.x, cy: c.y, r: R, turns: 0 };
    const NEED = this.fast ? 2 : 4;
    let lastSfx = 0, finished = false;
    const follow = (p: Phaser.Input.Pointer) => {
      if (!p.isDown || finished) return;
      const dx = p.x - c.x, dy = p.y - c.y;
      if (Math.hypot(dx, dy) > R * 2.4) return;
      spoon.setPosition(p.x, p.y);
      spoon.setAngle(180 + Phaser.Math.RadToDeg(Math.atan2(dy, dx)) * 0.15 + 20);
    };
    const press = (p: Phaser.Input.Pointer) => {
      if (finished) return;
      if (Math.hypot(p.x - c.x, p.y - c.y) <= R * 2.4) { this.juice.puff(p.x, p.y, 0xfff4d6, 3); this.sfx('tap', { volume: 0.3 }); follow(p); }
    };
    this.input.on('pointermove', follow);
    this.input.on('pointerdown', press);
    const offStir = stir(this, c.x, c.y, R * 2.2, (turns, delta) => {
      if (finished) return;
      b.swirl(delta * Math.PI * 2 * 0.7);
      b.blend = Math.min(1, turns / NEED);
      b.mayo.setAlpha(1 - b.blend);
      b.redraw();
      this.info.turns = turns;
      if (turns - lastSfx > 0.25) {
        lastSfx = turns;
        this.sfx('stir', { volume: 0.6, pitch: 0.9 + Math.random() * 0.2 });
        if (Math.random() < 0.5) this.juice.puff(spoon.x, spoon.y, 0xfff4d6, 3);
      }
      if (turns >= NEED) {
        finished = true;
        offStir();
        this.input.off('pointermove', follow);
        this.input.off('pointerdown', press);
        b.blend = 1; b.mayo.setVisible(false);
        Phaser.Utils.Array.Shuffle(b.bits); // spoonfuls are mixed, not one ingredient at a time
        b.redraw();
        this.sfx('chime');
        this.juice.sparkle(c.x, c.y - 40, FOCAL.gold, 14);
        this.juice.floatText(c.x, c.y - 120, this.tt('neat'), FOCAL.gold);
        this.tweens.add({ targets: spoon, x: W + 200, y: spoon.y - 200, angle: 240, duration: 600, delay: 300, ease: 'Cubic.easeIn', onComplete: () => spoon.destroy() });
        this.time.delayedCall(900, () => this.startServe());
      }
    });
  }

  // ───────────────────────── 7. SERVE ─────────────────────────
  private startServe(): void {
    this.setStep(7, 'transfer');
    this.say('serve');
    this.busy = true;
    const enamel = this.bowl;
    const ex = W * 0.3, ey = this.B0 + this.bh * 0.36;
    this.moveBowl(enamel, ex, ey, 0.95, () => { this.busy = false; });
    const crystal = new Bowl(this, W * 0.66, this.B0 + this.bh * 0.68, CRYSTAL);
    crystal.blend = 1;
    crystal.wet = enamel.wet;
    crystal.c.setDepth(41).setScale(0.001);
    this.bowlShadow(crystal);
    this.tweens.add({ targets: crystal.c, scaleX: 1.05, scaleY: 1.05, duration: 520, ease: 'Back.easeOut', delay: 300, onComplete: () => this.sfx('clink') });

    const spoon = this.add.image(ex + 140, ey - 70, 'olivier.spoon').setScale(S * 0.8).setOrigin(0.5, 60 / 330).setDepth(70).setAngle(200).setAlpha(0);
    this.tweens.add({ targets: spoon, alpha: 1, duration: 300, delay: 500 });
    const total = enamel.bits.length;
    let scoops = 0;
    this.info = { tapX: ex, tapY: ey - 10, scoops: 0 };
    this.onTap = (x, y) => {
      const onEnamel = Math.abs(x - enamel.c.x) < 180 && y > enamel.c.y - 140 && y < enamel.c.y + 150;
      if (!onEnamel) { if (y > this.B0 - 40) this.nudge(enamel.c); return; }
      if (this.busy) { this.sfx('tap', { volume: 0.3 }); return; }
      this.busy = true;
      scoops++;
      this.info.scoops = scoops;
      const n = scoops >= 3 ? enamel.bits.length : Math.ceil(total / 3);
      const top = enamel.toWorld(0, enamel.dome().top + 20);
      this.sfx('scrape', { volume: 0.5 });
      this.tweens.add({
        targets: spoon, x: top.x, y: top.y, angle: 170, duration: 220, ease: 'Sine.easeOut',
        onComplete: () => {
          const bits = enamel.take(n);
          // a heap of salad rides on the spoon
          const blob = this.add.graphics().setDepth(71);
          blob.fillStyle(0xd9c48a, 1).fillEllipse(0, 4, 74, 40);
          blob.fillStyle(0xf4e6b8, 1).fillEllipse(0, 0, 70, 36);
          for (let i = 0; i < 9; i++) blob.fillStyle(bits[i % bits.length]?.c ?? 0xf3d98a, 1).fillRoundedRect(-26 + (i * 17) % 50, -12 + ((i * 11) % 18), 9, 9, 3);
          blob.setPosition(top.x, top.y - 10);
          this.juice.puff(top.x, top.y, 0xfff4d6, 4);
          const land = crystal.toWorld(0, crystal.dome().top + 10 - (crystal.bits.length ? 0 : 30));
          this.tweens.add({ targets: spoon, angle: 200, duration: 200 });
          const moveBoth = { k: 0 };
          const sx = spoon.x, sy = spoon.y;
          this.tweens.add({
            targets: moveBoth, k: 1, duration: 560, ease: 'Sine.easeInOut',
            onUpdate: () => {
              const k = moveBoth.k, lift = Math.sin(Math.PI * k) * 130;
              spoon.setPosition(sx + (land.x - sx) * k, sy + (land.y - sy) * k - lift);
              blob.setPosition(spoon.x, spoon.y - 10);
            },
            onComplete: () => {
              blob.destroy();
              crystal.put(bits);
              this.sfx('squish');
              this.sfx('drop', { volume: 0.5 });
              this.juice.squash(crystal.c, 0.05);
              this.juice.puff(land.x, land.y, 0xfff4d6, 6);
              this.tweens.add({ targets: spoon, x: ex + 110, y: ey - 120, duration: 360, ease: 'Sine.easeOut' });
              if (scoops >= 3) this.time.delayedCall(380, garnish);
              else this.busy = false;
            },
          });
        },
      });
    };

    const garnish = () => {
      this.onTap = undefined;
      this.setStep(7, 'garnish');
      this.tweens.add({ targets: [spoon], alpha: 0, x: '-=300', duration: 500, onComplete: () => spoon.destroy() });
      this.tweens.add({ targets: enamel.c, x: -260, alpha: 0, duration: 650, ease: 'Cubic.easeIn' });
      const cx = W / 2, cy = this.B0 + this.bh * 0.58, csc = 1.45;
      this.moveBowl(crystal, cx, cy, csc, () => {
        startGlints();
        const top = crystal.toWorld(0, crystal.dome().top);
        // festive request: a carrot star and an egg "chamomile" join the parsley
        const pieces: { k: string; dx: number; dy: number; sc: number }[] = this.variant === 'festive'
          ? [{ k: 'flower', dx: -54, dy: 84, sc: 0.8 }, { k: 'parsley', dx: 16, dy: 22, sc: 0.8 }, { k: 'star', dx: 56, dy: 88, sc: 0.75 }]
          : [{ k: 'parsley', dx: 10, dy: 24, sc: 0.85 }];
        const nextPiece = (i: number) => {
          if (i >= pieces.length) { finale({ x: top.x, y: top.y + 22 }); return; }
          const q = pieces[i];
          this.say(`g_${q.k}`);
          const px = W - 92, py = this.B0 + this.bh * 0.92;
          const piece = this.add.image(px, py + 200, `olivier.${q.k}`).setScale(S).setDepth(80 + i).setAngle(-12);
          this.tweens.add({ targets: piece, y: py, duration: 450, ease: 'Back.easeOut', onComplete: () => {
            this.juice.sway(piece, 5, 1600);
            const target = { x: top.x + q.dx, y: top.y + q.dy };
            this.info = { pieceX: px, pieceY: py, targetX: target.x, targetY: target.y + 10, left: pieces.length - i };
            let placed = false;
            makeDraggable(this, piece, {
              liftY: 50,
              onPick: () => { this.tweens.killTweensOf(piece); piece.setAngle(0); this.sfx('tap'); },
              onDrop: (x, y) => {
                if (placed) return true;
                if (Math.hypot(x - target.x, y - target.y) < 150) {
                  placed = true;
                  piece.disableInteractive();
                  this.info = { left: pieces.length - i - 1 };
                  this.tweens.killTweensOf(piece);
                  this.tweens.add({ targets: piece, x: target.x, y: target.y, angle: -10 + i * 9, scale: S * q.sc, duration: 300, ease: 'Back.easeOut' });
                  this.sfx('magic', { pitch: 1 + i * 0.1 });
                  this.juice.sparkle(target.x, target.y, FOCAL.gold, 8);
                  this.time.delayedCall(420, () => nextPiece(i + 1));
                  return true;
                }
                this.nudge(crystal.c);
                this.time.delayedCall(420, () => { if (!placed) this.juice.sway(piece, 5, 1600); });
                return false;
              },
            });
          } });
        };
        nextPiece(0);
      });
    };

    const startGlints = () => {
      const facets = [[-110, 40], [-60, 80], [60, 80], [110, 40], [0, 100], [-130, 6], [130, 6]];
      this.time.addEvent({
        delay: 420, loop: true, callback: () => {
          const [fx, fy] = facets[Math.floor(Math.random() * facets.length)];
          const p = crystal.toWorld(fx, fy);
          const s = this.add.image(p.x, p.y, 'spark').setTint(0xffffff).setBlendMode('ADD').setDepth(90).setScale(0).setAngle(Math.random() * 45);
          this.tweens.add({ targets: s, scale: 0.9, angle: '+=60', duration: 380, yoyo: true, ease: 'Sine.easeInOut', onComplete: () => s.destroy() });
        },
      });
    };

    const finale = (t: { x: number; y: number }) => {
      this.juice.sparkle(t.x, t.y - 20, 0xffffff, 16);
      this.juice.sparkle(t.x, t.y - 20, FOCAL.gold, 10);
      this.juice.squash(crystal.c, 0.04);
      this.sfx('sparkle');
      this.time.delayedCall(700, () => this.startTaste(crystal));
    };
  }

  // ───────────────────────── 8. GRANDMA TASTES ─────────────────────────
  private startTaste(crystal: Bowl): void {
    this.setStep(8);
    this.say('taste');
    const q = this.quality();
    const g = new Granny(this, this.B0);
    const top = crystal.toWorld(0, crystal.dome().top + 24);
    g.enter(() => {
      const spoon = this.add.image(top.x + 60, top.y - 120, 'olivier.spoon').setScale(S * 0.62).setOrigin(0.5, 60 / 330).setAngle(200).setDepth(90).setAlpha(0);
      const bite = this.add.container(0, 0, [0, 1, 2, 3, 4].map((i) => {
        const b = crystal.bits[(i * 17) % crystal.bits.length];
        return this.add.image(-16 + i * 8, i % 2 ? -5 : 2, b?.pea ? 'olivier.peaBit' : 'olivier.bit').setScale((b?.s ?? 7) / 16).setTint(b?.c ?? 0xf3d98a);
      })).setDepth(91).setVisible(false);
      const follow = () => bite.setPosition(spoon.x, spoon.y - 8);
      this.tweens.add({ targets: spoon, x: top.x, y: top.y, alpha: 1, duration: 420, ease: 'Sine.easeInOut', onComplete: () => {
        this.sfx('scrape', { volume: 0.4 });
        bite.setVisible(true); follow(); g.open();
        const m = g.mouthAt;
        this.tweens.add({ targets: spoon, x: m.x + 8, y: m.y + 6, duration: 720, ease: 'Sine.easeInOut', onUpdate: follow, onComplete: () => {
          bite.destroy();
          this.tweens.add({ targets: spoon, y: m.y + 160, alpha: 0, duration: 380, onComplete: () => spoon.destroy() });
          g.chew(() => {
            this.setHint('');
            const key = this.verdict(q);
            this.info.verdict = key;
            g.say(this.tt(key));
            this.sfx(q >= 0.6 ? 'giggle' : 'pop', { volume: 0.5, pitch: 0.8 });
            if (q >= 0.82) { this.juice.sparkle(m.x, m.y - 130, FOCAL.gold, 16); this.sfx('chime'); }
            this.time.delayedCall(500, () => {
              this.setStep(9);
              let gone = false;
              const end = () => { if (gone) return; gone = true; this.onTap = undefined; this.complete({ quality: q }, { servedOn: dayKey() }); };
              this.onTap = end;
              this.time.delayedCall(this.fast ? 1500 : 5200, end);
            });
          });
        } });
      } });
    });
  }

  /** Grandma names the biggest quirk of this salad (always kindly). */
  private verdict(q: number): string {
    const avg = this.evenness.reduce((a, b) => a + b, 0) / Math.max(1, this.evenness.length);
    const flaws: [string, number][] = [
      ['v_soup', this.bowl.wet > 0 ? 1.1 - this.mayoQ : 0],
      ['v_dry', this.bowl.wet < 0 ? 1.1 - this.mayoQ : 0],
      ['v_uneven', avg < 0.72 ? 1 - avg : 0],
      ['v_mush', Object.values(this.cook).includes('over') ? 0.5 : 0],
      ['v_spill', this.peasSpilled > 4 ? 0.25 : 0],
    ];
    flaws.sort((a, b) => b[1] - a[1]);
    if (flaws[0][1] > 0.1) return flaws[0][0];
    if (q < 0.82) return 'v_good';
    return this.variant === 'classic' ? `v_best${1 + (store.chore('olivier').timesDone % 2)}` : `v_${this.variant}`;
  }

  /** 0..1, see README for the formula. */
  private quality(): number {
    const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 1);
    const qBoil = avg(this.boilScore);
    const qPeel = Phaser.Math.Clamp(1 - 0.08 * this.peelMisses, 0.4, 1);
    const qDice = avg(this.evenness);
    const qPeas = Phaser.Math.Clamp(1 - 0.05 * this.peasSpilled, 0.5, 1);
    const qMayo = this.mayoQ;
    const qCare = Phaser.Math.Clamp(1 - 0.05 * this.wrongs, 0.5, 1);
    const q = 0.2 * qBoil + 0.08 * qPeel + 0.32 * qDice + 0.1 * qPeas + 0.25 * qMayo + 0.05 * qCare;
    this.info = { ...this.info, qBoil, qPeel, qDice, qPeas, qMayo, qCare, quality: q };
    return q;
  }
}
