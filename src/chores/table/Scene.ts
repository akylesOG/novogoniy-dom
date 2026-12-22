import Phaser from 'phaser';
import { ChoreScene } from '../../core/ChoreScene';
import { audio } from '../../core/audio';
import { dayKey } from '../../core/clock';
import { applyCinematicLook } from '../../core/look';
import { store } from '../../core/save';
import { FOCAL, FONT_UI, H, W, hex } from '../../core/style';
import { pill, type Pill } from '../../core/ui';
import { polishTextures } from '../_shared/kitchen';
import { CHAIR, DH, DW, NAPKIN, RES, SIZE, TABLE, bakeAll, dishKey, foldKey, mix, paint, portrait, type Mood, type RoomGeo } from './art';
import {
  COOKED, DISHES, FISHY, FOLDS, SLOT_OF, guestsFor, judge, reach, solve,
  type Dish, type DishRules, type Fold, type Guest, type Layout, type Slot, type Ware, type Wish,
} from './guests';
import bottleUrl from './assets/bottle.svg?url';
import candleUrl from './assets/candle.svg?url';
import flameUrl from './assets/flame.svg?url';
import foamUrl from './assets/foam.svg?url';
import glassUrl from './assets/glass.svg?url';
import mplateUrl from './assets/mplate.svg?url';
import olivierUrl from './assets/olivier.svg?url';
import shubaUrl from './assets/shuba.svg?url';

type Step = 'extend' | 'chairs' | 'seats' | 'place' | 'fold' | 'dishes' | 'candles' | 'pour' | 'busy' | 'arrive' | 'done';
type Img = Phaser.GameObjects.Image;
type Obj = Phaser.GameObjects.GameObject;
interface Pt { x: number; y: number }

/** Anything draggable: a chair, a piece of tableware or a dish. */
interface Item { kind: string; img: Img; home: Pt; small: number; full: number; at: string | number | null; flip: boolean; hinted: boolean; w: number; h: number; ghost?: Img }
interface Seat extends Pt { g: Guest; chair?: Img; card?: Phaser.GameObjects.Container; ring: Img; set: boolean; mirror: boolean; wares: Partial<Record<Slot, Ware>>; fold?: Fold; bladeOk: boolean; face?: Img }

/** Swipe directions of each napkin fold. */
const MOVES: Record<Fold, Pt[]> = {
  fan: [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 1, y: 0 }],
  bishop: [{ x: 0, y: -1 }, { x: 1, y: 0 }, { x: -1, y: 0 }],
  roll: [{ x: 0, y: -1 }],
};
const SFX: Partial<Record<Slot, string>> = { plate: 'clink', deep: 'clink', side: 'clink', drink: 'clink', cup: 'clink', special: 'pop' };
/** Place setting for a right-handed guest, plate centre = 0,0. */
const POS: Record<Slot, [number, number]> = {
  plate: [0, 0], deep: [0, -4], fork: [-162, 0], knife: [150, 0], spoon: [204, 2], dessert: [0, -146],
  side: [-222, -176], drink: [138, -196], cup: [256, -168], special: [-262, 10],
};
const ORDER: Record<Slot, number> = { plate: 0, deep: 1, side: 1, dessert: 2, fork: 3, knife: 3, spoon: 3, cup: 4, drink: 5, special: 6 };

/**
 * FESTIVE TABLE — race to seat 6–8 guests before the doorbell. See README.md.
 * extend the table → chairs → every place (tableware by etiquette + wish + napkin) → dishes → candles → toast → guests.
 */
export default class TableScene extends ChoreScene {
  private step: Step = 'busy';
  private fast = false;
  private run = 0;
  private geo!: RoomGeo;
  private seats: Seat[] = [];
  private seat!: Seat;
  private items: Item[] = [];
  private drag: { it: Item; sx: number; sy: number; ox: number; oy: number; t0: number; moved: boolean } | null = null;
  private cu: Obj[] = [];
  private k = 1;
  private c: Pt = { x: 0, y: 0 };
  private ready?: Pill;
  private hearts?: Phaser.GameObjects.Text;
  private slips = 0;
  // table extension
  private cloth!: Img;
  private clothEnd!: Img;
  private ext = 0;
  private pull: number | null = null;
  private pullArrow?: Phaser.GameObjects.Graphics;
  // napkin
  private foldG!: Phaser.GameObjects.Graphics;
  private foldType: Fold = 'fan';
  private foldIdx = 0;
  private foldT = 0;
  private foldBtns: { f: Fold; x: number; y: number; ring: Phaser.GameObjects.Graphics }[] = [];
  private last: Pt | null = null;
  // dishes
  private rules!: DishRules;
  private layout: Layout = {};
  private plan: Layout | null | undefined;
  private level?: Phaser.GameObjects.Graphics;
  private levelPos: Pt = { x: 0, y: 0 };
  private cat!: Img;
  private real: Dish[] = [];
  // candles, toast
  private candles: { x: number; y: number; lit: boolean }[] = [];
  private glass = { level: 0, foam: 0, holding: false, over: false, done: false };
  private liquid?: Phaser.GameObjects.Graphics;
  private bottle?: Img;
  // clock
  private clock!: Pill;
  private total = 0;
  private t0 = 0;
  private rang = false;
  private stopped = false;
  private happy = 0;
  private skip?: () => void;

  constructor() { super('table'); }

  preload(): void {
    const all = { bottle: bottleUrl, candle: candleUrl, flame: flameUrl, foam: foamUrl, glass: glassUrl, mplate: mplateUrl, olivier: olivierUrl, shuba: shubaUrl };
    for (const [k, u] of Object.entries(all)) this.load.svg(`table.${k}`, u, { scale: 2 });
  }

  protected build(): void {
    const q = new URLSearchParams(location.search);
    this.fast = q.get('tableFast') === '1';
    this.run = Math.max(0, Math.floor(Number(q.get('tableRun') ?? store.chore('table').timesDone) || 0));
    Object.assign(this, {
      step: 'busy', seats: [], items: [], drag: null, cu: [], ready: undefined, hearts: undefined, slips: 0, ext: 0, pull: null, pullArrow: undefined, foldBtns: [], last: null,
      layout: {}, plan: undefined, level: undefined, candles: [], liquid: undefined, bottle: undefined, rang: false, stopped: false, happy: 0, skip: undefined,
      glass: { level: 0, foam: 0, holding: false, over: false, done: false },
    });
    audio.playMusic('kitchen');
    polishTextures(this, ['table.bottle', 'table.candle'], { relief: true });
    polishTextures(this, ['glass', 'mplate', 'olivier', 'shuba'].map((x) => `table.${x}`));

    const tray = H - (H < 1250 ? 262 : 292), top = this.rows.top + 296;
    this.geo = { tx0: 96, tx1: W - 96, top, bot: Math.min(top + 860, tray - 122), tray };
    bakeAll(this, this.geo);
    this.add.image(0, 0, `table.room.${H}`).setOrigin(0).setDepth(-60);
    const g = this.geo;
    this.cloth = this.add.image(g.tx0 - TABLE.pad, g.top - TABLE.pad, `table.cloth.${H}`).setOrigin(0).setDepth(20);
    this.clothEnd = this.add.image(g.tx0 - TABLE.pad, 0, 'table.clothEnd').setOrigin(0).setDepth(21);
    this.setExt(0);

    // seats: 3 + 3 along the sides, then the head and the foot of the table
    const row = (g.bot - g.top) / 3;
    const spots: Pt[] = [0, 1, 2].flatMap((r) => [{ x: 50, y: g.top + row * (r + 0.5) }, { x: W - 50, y: g.top + row * (r + 0.5) }]);
    spots.push({ x: W / 2, y: g.top - 34 }, { x: W / 2, y: g.bot + 62 });
    this.seats = guestsFor(this.run).map((gu, i) => ({
      ...spots[i], g: gu, set: false, mirror: false, wares: {}, bladeOk: true,
      ring: this.add.image(spots[i].x, spots[i].y, 'glow').setTint(FOCAL.warmWindow).setBlendMode('ADD').setScale(1.8).setAlpha(0).setDepth(25),
    }));
    this.cat = this.pic(58, g.bot + 62, 'cat.nap').setDepth(60);
    this.tweens.add({ targets: this.cat, scaleY: this.cat.scaleY * 1.03, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    // dishes: 2 × 5 spots down the middle
    const th = g.bot - g.top, y0 = g.top + (this.seats.length > 6 ? th * 0.1 : 12), y1 = g.bot - (this.seats.length > 7 ? th * 0.09 : 18), dy = (y1 - y0) / 5; // room for the head and foot places
    this.rules = {
      spots: Array.from({ length: 10 }, (_, i) => ({ x: W / 2 + (i % 2 ? 62 : -62), y: y0 + dy * (Math.floor(i / 2) + 0.5) })),
      cat: { x: this.cat.x, y: this.cat.y },
      near: this.seats.flatMap((s) => s.g.wishes.flatMap((w) => ('near' in w ? [{ dish: w.near, x: s.x, y: s.y }] : []))),
    };
    this.real = COOKED.filter((d) => store.isDoneToday(d));

    this.total = Number(q.get('tableTime')) || 230 + (this.seats.length - 6) * 30;
    this.t0 = this.time.now;
    this.clock = pill(this, W / 2, this.rows.top + 38, '🔔 0:00', undefined, { width: 176, fontSize: 32 });
    this.time.addEvent({ delay: 250, loop: true, callback: () => this.tickClock() });
    this.tickClock();
    applyCinematicLook(this, { grain: 0.2 });

    const w = window as unknown as { __table: unknown };
    w.__table = { toJSON: () => this.snapshot() };
    const on = { pointerdown: this.onDown, pointermove: this.onMove, pointerup: this.onUp } as const;
    for (const [e, f] of Object.entries(on)) this.input.on(e, f, this);
    this.events.on('update', this.tick, this);
    this.events.once('shutdown', () => { for (const [e, f] of Object.entries(on)) this.input.off(e, f, this); this.events.off('update', this.tick, this); });

    this.setHint(this.tt('extend'));
    const arrow = this.arrow(W / 2, 0, Math.PI / 2).setDepth(40);
    this.tweens.add({ targets: arrow, alpha: 0.35, duration: 500, yoyo: true, repeat: -1 });
    this.pullArrow = arrow;
    this.setExt(0);
    this.setStep('extend');
  }

  // ───────────────────────── helpers ─────────────────────────
  private pic(x: number, y: number, key: string, s = 1): Img { return this.add.image(x, y, `table.${key}`).setScale(s / RES); }
  private wait(ms: number, f: () => void) { return this.time.delayedCall(this.fast ? ms * 0.3 : ms, f); }
  private setStep(s: Step): void { this.step = s; (window as unknown as { __tableStep: Step }).__tableStep = s; }
  private text(x: number, y: number, s: string, size: number, col: number, wrap = 400): Phaser.GameObjects.Text {
    return this.add.text(x, y, s, { fontFamily: FONT_UI, fontSize: `${size}px`, fontStyle: 'bold', color: hex(col), align: 'center', wordWrap: { width: wrap }, lineSpacing: -3 }).setOrigin(0.5);
  }
  private arrow(x: number, y: number, rot: number): Phaser.GameObjects.Graphics {
    const g = this.add.graphics({ x, y }).setRotation(rot);
    g.fillStyle(FOCAL.gold, 1).fillRoundedRect(-44, -9, 60, 18, 9).fillTriangle(10, -26, 10, 26, 48, 0);
    return g;
  }
  private setExt(t: number): void {
    this.ext = Phaser.Math.Clamp(t, 0, 1);
    const full = this.geo.bot - this.geo.top, h = full * (0.6 + 0.4 * this.ext);
    this.cloth.setCrop(0, 0, this.cloth.width, h + TABLE.pad);
    this.clothEnd.y = this.geo.top + h;
    this.pullArrow?.setY(this.clothEnd.y + 80);
  }
  private left(): number { return this.total - (this.time.now - this.t0) / 1000; }

  private tickClock(): void {
    if (this.stopped) return;
    const s = Math.max(0, Math.ceil(this.left()));
    const txt = `🔔 ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    if (this.clock.getData('t') !== txt) {
      this.clock.setData('t', txt).setLabel(txt);
      if (s <= 10 && s > 0) this.sfx('tick', { volume: 0.25 });
    }
    if (s === 0 && !this.rang) {
      this.rang = true;
      this.chime();
      this.setHint(this.tt('early'));
      this.tweens.add({ targets: this.clock, angle: { from: -5, to: 5 }, duration: 90, yoyo: true, repeat: 6, onComplete: () => this.clock.setAngle(0) });
    }
  }
  private chime(): void {
    this.sfx('bell', { volume: 0.35, pitch: 1.25 });
    this.time.delayedCall(420, () => this.sfx('bell', { volume: 0.35, pitch: 1 }));
  }

  // ───────────────────────── items on the tray ─────────────────────────
  private addItems(list: { kind: string; key: string; w: number; h: number; full: number; flip?: boolean }[], depth: number): void {
    const n = list.length, two = n > 5, per = two ? Math.ceil(n / 2) : n, trayH = H - 28 - this.geo.tray - 12;
    this.items = list.map((d, i) => {
      const r = two && i >= per ? 1 : 0, cnt = r ? n - per : per, col = r ? i - per : i;
      const home = { x: W / 2 + (col - (cnt - 1) / 2) * Math.min(130, 660 / per), y: this.geo.tray + 12 + trayH * (two ? (r ? 0.75 : 0.27) : 0.5) };
      const small = Math.min(d.full, Math.min(116, 640 / per) / d.w, (two ? trayH * 0.46 : trayH * 0.8) / d.h);
      const img = this.pic(home.x, home.y, d.key, small).setDepth(depth + i).setAlpha(0);
      const it: Item = { kind: d.kind, img, home, small, full: d.full, at: null, flip: !!d.flip, hinted: false, w: d.w, h: d.h };
      if (it.flip) img.setFlipX(true);
      this.tweens.add({ targets: img, alpha: 1, y: { from: home.y + 26, to: home.y }, delay: i * 45, duration: 240, ease: 'Back.easeOut' });
      return it;
    });
    this.sfx('pop', { volume: 0.25 });
  }
  private spotOf(it: Item): Pt | null {
    if (it.at === null) return null;
    if (this.step === 'dishes') return this.rules.spots[it.at as number];
    return this.slotPos(it.kind as Ware);
  }
  private settle(it: Item): void {
    const p = this.spotOf(it) ?? it.home, s = (it.at === null ? it.small : it.full) / RES;
    this.tweens.killTweensOf(it.img);
    this.tweens.add({ targets: it.img, x: p.x, y: p.y, scale: s, alpha: 1, duration: 190, ease: 'Sine.easeOut' });
    it.img.setDepth(this.restDepth(it));
  }
  private restDepth(it: Item): number {
    if (this.step === 'dishes') return it.at === null ? 200 : 100 + this.rules.spots[it.at as number].y * 0.01;
    if (this.step === 'chairs') return 200;
    return it.at === null ? 1130 : 1110 + ORDER[SLOT_OF[it.kind as Ware]];
  }
  private reject(it: Item, key: string): void {
    this.slips++;
    it.hinted = true;
    this.sfx('wrong', { volume: 0.18 });
    this.juice.wobble(it.img, 6);
    this.setHint(this.tt(key));
    this.settle(it);
  }

  // ───────────────────────── input ─────────────────────────
  private onDown(p: Phaser.Input.Pointer): void {
    switch (this.step) {
      case 'extend': if (p.y > this.geo.top) this.pull = p.y - this.ext * this.pullLen(); break;
      case 'chairs': case 'place': case 'dishes': this.pick(p); break;
      case 'seats': {
        const s = this.seats.filter((q) => !q.set).map((q) => ({ q, d: Math.hypot((q.x < 100 ? q.x + 50 : q.x > W - 100 ? q.x - 50 : q.x) - p.x, q.y - p.y) })).sort((a, b) => a.d - b.d)[0];
        if (s && s.d < 105) this.openSeat(s.q);
        break;
      }
      case 'fold': {
        const b = this.foldBtns.find((q) => Math.hypot(q.x - p.x, q.y - p.y) < 80);
        if (b) { if (this.foldIdx === 0) this.chooseFold(b.f); } else this.last = { x: p.x, y: p.y };
        break;
      }
      case 'candles': { const c = this.candles.find((q) => !q.lit && Math.hypot(q.x - p.x, q.y - p.y) < 85); if (c) this.light(c); break; }
      case 'pour': if (p.y > this.rows.top + 90) { this.glass.holding = true; this.sfx('pour', { volume: 0.4 }); } break;
      case 'arrive': this.skip?.(); break;
      default:
    }
  }
  private pullLen(): number { return (this.geo.bot - this.geo.top) * 0.4; }

  private pick(p: Phaser.Input.Pointer): void {
    let best: Item | null = null, bd = 1;
    for (const it of this.items) {
      const s = it.at === null ? it.small : it.full;
      const d = Math.max(Math.abs(p.x - it.img.x) / Math.max(56, (it.w * s) / 2 + 8), Math.abs(p.y - it.img.y) / Math.max(56, (it.h * s) / 2 + 8));
      if (d < bd) { bd = d; best = it; }
    }
    if (!best) return;
    const it = best;
    this.drag = { it, sx: p.x, sy: p.y, ox: it.img.x - p.x, oy: it.img.y - p.y, t0: this.time.now, moved: false };
    this.sfx('tap', { volume: 0.3, pitch: 1.15 });
    this.tweens.killTweensOf(it.img);
    it.img.setAlpha(1).setAngle(0).setDepth(1400);
    this.tweens.add({ targets: it.img, scale: (it.full * 1.06) / RES, duration: 120 });
  }
  private onMove(p: Phaser.Input.Pointer): void {
    if (!p.isDown) return;
    if (this.step === 'extend' && this.pull !== null) {
      const was = this.ext;
      this.setExt((p.y - this.pull) / this.pullLen());
      if (Math.floor(was * 6) !== Math.floor(this.ext * 6)) this.sfx('roll', { volume: 0.25, pitch: 1 + this.ext * 0.3 });
      if (this.ext >= 1) { this.pull = null; this.startChairs(); }
    } else if (this.step === 'fold' && this.last) {
      const m = MOVES[this.foldType][this.foldIdx];
      const d = (p.x - this.last.x) * m.x + (p.y - this.last.y) * m.y;
      this.last = { x: p.x, y: p.y };
      this.foldMove(d);
    } else if (this.drag) {
      const d = this.drag;
      if (!d.moved && Math.hypot(p.x - d.sx, p.y - d.sy) > 10) d.moved = true;
      d.it.img.setPosition(p.x + d.ox, p.y + d.oy - (d.moved ? 30 : 0));
      if (this.step === 'place' && !d.it.hinted && this.time.now - d.t0 > 1500) { d.it.hinted = true; this.showGhost(d.it); }
    }
  }
  private onUp(p: Phaser.Input.Pointer): void {
    this.pull = null; this.last = null;
    if (this.step === 'pour' && this.glass.holding) { this.glass.holding = false; this.endPour(); return; }
    const d = this.drag;
    if (!d) return;
    this.drag = null;
    if (this.step === 'chairs') this.dropChair(d.it);
    else if (this.step === 'place') { if (!d.moved && d.it.kind === 'knife') this.flipKnife(d.it); else if (d.moved) this.dropWare(d.it, p.y); else this.settle(d.it); } else if (this.step === 'dishes') this.dropDish(d.it, d.moved);
    else this.settle(d.it);
  }

  // ───────────────────────── 1. table + chairs ─────────────────────────
  private startChairs(): void {
    this.setStep('busy');
    if (this.pullArrow) { this.tweens.killTweensOf(this.pullArrow); this.pullArrow.destroy(); this.pullArrow = undefined; }
    this.sfx('thud', { volume: 0.4 });
    this.juice.puff(W / 2, this.geo.bot, FOCAL.cream, 10);
    this.seats.forEach((s, i) => this.wait(80 * i, () => { this.addCard(s); if (s.g.chair === 'chair') this.putChair(s); }));
    this.wait(80 * this.seats.length + 250, () => {
      this.setHint(this.tt('chairs'));
      this.setStep('chairs');
      this.addItems((['high', 'arm', 'stool'] as const).map((kind) => ({ kind, key: kind, w: CHAIR[0], h: CHAIR[1], full: 1 })), 200);
    });
  }
  private putChair(s: Seat): void {
    s.chair = this.pic(s.x, s.y - 66, s.g.chair, 0.92).setDepth(s.y < this.geo.top ? 15 : 30);
    this.tweens.add({ targets: s.chair, y: s.y - 38, duration: 240, ease: 'Bounce.easeOut' });
    this.sfx('thud', { volume: 0.2, pitch: 1.2 });
  }
  /** Place card with the guest's face and name. */
  private addCard(s: Seat): void {
    const g = this.add.graphics();
    const t = this.text(0, 41, this.tt(`n.${s.g.id}`), 17, 0x6a3a2a, 200);
    const w = Math.max(84, t.width + 14);
    g.fillStyle(0x3a2046, 0.35).fillRoundedRect(-w / 2 + 3, -39, w, 96, 12);
    g.fillStyle(0xfff8e8, 1).fillRoundedRect(-w / 2, -43, w, 96, 12).lineStyle(2.5, FOCAL.gold, 1).strokeRoundedRect(-w / 2, -43, w, 96, 12);
    const x = Phaser.Math.Clamp(s.x, w / 2 + 5, W - w / 2 - 5);
    s.card = this.add.container(x, s.y + (s.y > this.geo.bot ? 8 : 34), [g, this.pic(0, -8, portrait(this, s.g.id, 'calm').slice(6), 0.5), t]).setDepth(50).setScale(0.01);
    this.tweens.add({ targets: s.card, scale: 1, duration: 240, ease: 'Back.easeOut' });
  }
  private dropChair(it: Item): void {
    const s = this.seats.filter((q) => !q.chair).sort((a, b) => Math.hypot(a.x - it.img.x, a.y - it.img.y) - Math.hypot(b.x - it.img.x, b.y - it.img.y))[0];
    if (!s || Math.hypot(s.x - it.img.x, s.y - it.img.y) > 130) { this.settle(it); return; }
    if (s.g.chair !== it.kind) { this.reject(it, `r.${it.kind}`); return; }
    this.items = this.items.filter((q) => q !== it);
    it.img.destroy();
    this.putChair(s);
    this.juice.sparkle(s.x, s.y, FOCAL.gold, 6);
    if (!this.items.length) this.showSeats();
  }

  // ───────────────────────── 2. seats ─────────────────────────
  private showSeats(): void {
    const n = this.seats.filter((s) => s.set).length;
    if (n === this.seats.length) { this.setStep('busy'); this.wait(400, () => this.startDishes()); return; }
    this.setHint(this.tt('seats', { n, m: this.seats.length }));
    for (const s of this.seats) {
      this.tweens.killTweensOf(s.ring);
      s.ring.setAlpha(0);
      if (!s.set) this.tweens.add({ targets: s.ring, alpha: 0.75, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
    this.setStep('seats');
  }

  private keep<T extends Obj>(o: T): T { this.cu.push(o); return o; }

  private openSeat(s: Seat): void {
    this.setStep('busy');
    this.seat = s;
    this.sfx('whoosh', { volume: 0.25 });
    const first = !this.seats.some((q) => q.set);
    const bg = this.keep(this.add.image(0, 0, `table.close.${H}`).setOrigin(0).setDepth(1100).setAlpha(0));
    this.tweens.add({ targets: bg, alpha: 1, duration: 180 });
    // guest + wish
    const cy = this.rows.top + 266;
    const g = this.keep(this.add.graphics().setDepth(1101));
    g.fillStyle(0x3a2046, 0.3).fillRoundedRect(148, cy - 58, W - 172, 124, 28);
    g.fillStyle(0xfff8e8, 1).fillRoundedRect(144, cy - 64, W - 172, 124, 28).fillTriangle(148, cy - 14, 148, cy + 18, 122, cy + 8);
    g.fillStyle(FOCAL.pine, 1).fillCircle(74, cy, 64).lineStyle(4, FOCAL.gold, 1).strokeCircle(74, cy, 64);
    this.keep(this.pic(74, cy - 2, portrait(this, s.g.id, 'calm').slice(6), 0.86).setDepth(1102));
    this.keep(this.text(168, cy - 40, this.tt(`n.${s.g.id}`), 24, FOCAL.ornamentRed).setOrigin(0, 0.5).setDepth(1102));
    this.keep(this.text(168, cy + 14, this.tt(`w.${s.g.id}.${s.g.alt}`), 27, 0x3a2a30, 430).setOrigin(0, 0.5).setAlign('left').setDepth(1102));
    this.hearts = this.keep(this.text(W - 74, cy, '', 38, FOCAL.ornamentRed).setDepth(1102));

    const at = cy + 74, ab = this.geo.tray - 86;
    this.k = Phaser.Math.Clamp((ab - at) / 392, 0.72, 1.06);
    this.c = { x: W / 2, y: at + 278 * this.k + Math.max(0, (ab - at - 392 * this.k) * 0.5) };
    // the family's embroidered place mat
    const m = this.keep(this.add.graphics().setDepth(1103)), k = this.k;
    m.fillStyle(NAPKIN[this.run % NAPKIN.length], 0.13).fillRoundedRect(this.c.x - 322 * k, this.c.y - 282 * k, 644 * k, 404 * k, 30);
    m.lineStyle(3, NAPKIN[this.run % NAPKIN.length], 0.4).strokeRoundedRect(this.c.x - 322 * k, this.c.y - 282 * k, 644 * k, 404 * k, 30);

    this.setHint(this.tt('place'));
    this.addItems(s.g.tray.map((w) => ({ kind: w, key: `w.${w}`, w: SIZE[w][0], h: SIZE[w][1], full: this.k, flip: w === 'knife' && s.g.bladeOut })), 1130);
    if (s.g.wishes.some((w) => 'left' in w)) {
      this.keep(pill(this, 92, this.geo.tray - 44, '⇄', () => {
        if (this.step !== 'place') return;
        s.mirror = !s.mirror;
        this.sfx('whoosh', { volume: 0.3 });
        for (const it of this.items) { if (it.kind === 'knife') this.faceKnife(it); if (it.at !== null) this.settle(it); if (it.ghost) { it.ghost.destroy(); it.ghost = undefined; } }
        this.refresh();
      }, { width: 120, fontSize: 40, fill: FOCAL.pine, alpha: 0.95 }).setDepth(1500));
    }
    this.ready = this.keep(pill(this, W - 124, this.geo.tray - 44, this.tt('ready'), () => { if (this.step === 'place' && this.filled()) this.startFold(); }, { width: 208, fill: FOCAL.ornamentRed, alpha: 1 }).setDepth(1500).setVisible(false));
    this.setStep('place');
    this.refresh();
    if (first && this.run === 0) this.items.forEach((it) => { if (this.wanted(it.kind as Ware)) this.showGhost(it); });
  }

  private slotPos(w: Ware): Pt {
    const slot = SLOT_OF[w], m = this.seat.mirror ? -1 : 1;
    let [x, y] = POS[slot];
    if (w === 'straw') { x = POS.drink[0] + 14; y = POS.drink[1] - 34; }
    if (w === 'ice') { x = POS.drink[0]; y = POS.drink[1] - 26; }
    return { x: this.c.x + x * m * this.k, y: this.c.y + y * this.k };
  }
  /** The ware this guest should get in that slot (the first plain one when there is no wish). */
  private wanted(w: Ware): boolean {
    const wish = this.seat.g.wishes.flatMap((q) => ('ware' in q ? [q.ware] : [])).find((q) => SLOT_OF[q] === SLOT_OF[w]);
    return wish ? wish === w : SLOT_OF[w] !== 'drink' || w === 'juice';
  }
  private filled(): boolean { return this.seat.g.need.every((n) => this.seat.wares[n]); }

  private showGhost(it: Item): void {
    if (it.ghost || it.at !== null) return;
    const p = this.slotPos(it.kind as Ware);
    it.ghost = this.keep(this.pic(p.x, p.y, `w.${it.kind}`, this.k).setTint(0x6a5a8a).setAlpha(0).setDepth(1104 + ORDER[SLOT_OF[it.kind as Ware]] * 0.1));
    if (it.kind === 'knife') it.ghost.setFlipX(this.seat.mirror);
    this.tweens.add({ targets: it.ghost, alpha: 0.3, duration: 220 });
  }
  /** Flip = cutting edge away from the plate. */
  private faceKnife(it: Item): void { it.img.setFlipX(it.flip !== this.seat.mirror); }
  private flipKnife(it: Item): void {
    it.flip = !it.flip;
    this.sfx('ding', { volume: 0.25, pitch: 1.3 });
    this.faceKnife(it);
    this.settle(it);
    if (it.at !== null && !it.flip) this.juice.sparkle(it.img.x, it.img.y, FOCAL.gold, 5);
    this.refresh();
  }

  private dropWare(it: Item, py: number): void {
    const s = this.seat, w = it.kind as Ware, slot = SLOT_OF[w], im = it.img, tol = 92 * this.k;
    if (py > this.geo.tray + 10) { if (it.at !== null) { delete s.wares[slot]; it.at = null; } this.settle(it); this.refresh(); return; }
    let p = this.slotPos(w);
    // left-handed guest: the first side piece decides which way round the place is laid
    const lefty = s.g.wishes.some((q) => 'left' in q);
    if (lefty && !this.items.some((q) => q.at !== null && POS[q.at as Slot][0] !== 0) && Math.abs(POS[slot][0]) > 0) {
      const mx = 2 * this.c.x - p.x;
      if (Math.abs(mx - im.x) < Math.abs(p.x - im.x)) { s.mirror = !s.mirror; p = this.slotPos(w); for (const q of this.items) if (q.kind === 'knife') this.faceKnife(q); }
    }
    if (Math.hypot(im.x - p.x, im.y - p.y) > tol) {
      it.ghost?.destroy(); it.ghost = undefined;
      this.reject(it, lefty && s.mirror && POS[slot][0] !== 0 ? 'r.left' : `r.${slot}`);
      if (it.at === null) this.showGhost(it);
      return;
    }
    for (const o of this.items) if (o !== it && o.at === slot) { o.at = null; this.settle(o); } // swap with what was there
    it.at = slot;
    s.wares[slot] = w;
    for (const o of this.items) if (o.ghost && SLOT_OF[o.kind as Ware] === slot) { const gh = o.ghost; o.ghost = undefined; this.tweens.add({ targets: gh, alpha: 0, duration: 150, onComplete: () => gh.destroy() }); }
    this.settle(it);
    this.sfx(SFX[slot] ?? 'ding', { volume: 0.33, pitch: Phaser.Math.FloatBetween(0.95, 1.15) });
    this.juice.sparkle(p.x, p.y, FOCAL.gold, 4);
    if (w === 'knife' && it.flip) this.setHint(this.tt('r.blade'));
    this.refresh();
  }

  private pleased(s: Seat, w: Wish): boolean {
    if ('ware' in w) return s.wares[SLOT_OF[w.ware]] === w.ware;
    if ('left' in w) return s.mirror;
    if ('fold' in w) return s.fold === w.fold;
    const sp = this.layout[w.near];
    return sp !== undefined && reach(this.rules.spots, s.x, s.y).includes(sp);
  }
  private refresh(): void {
    const s = this.seat;
    this.hearts?.setText(s.g.wishes.map((w) => (this.pleased(s, w) ? '♥' : '♡')).join('\n'));
    if (!this.ready) return;
    const f = this.step === 'place' && this.filled();
    if (f && !this.ready.visible) { this.ready.setVisible(true).setScale(0.6); this.tweens.add({ targets: this.ready, scale: 1, duration: 240, ease: 'Back.easeOut' }); } else if (!f) this.ready.setVisible(false);
  }

  // ───────────────────────── napkin ─────────────────────────
  private startFold(): void {
    const s = this.seat, knife = this.items.find((i) => i.kind === 'knife');
    s.bladeOk = !knife?.flip;
    this.setStep('busy');
    this.ready?.setVisible(false);
    this.setHint(this.tt('fold'));
    for (const it of this.items) { it.ghost?.destroy(); it.ghost = undefined; if (it.at === null) this.tweens.add({ targets: it.img, alpha: 0, duration: 150 }); }
    const col = NAPKIN[this.run % NAPKIN.length], y = (this.geo.tray + H - 16) / 2;
    this.foldG = this.keep(this.add.graphics().setDepth(1200));
    this.foldBtns = FOLDS.map((f, i) => {
      const x = W / 2 + (i - 1) * 200;
      const ring = this.keep(this.add.graphics().setDepth(1199));
      this.keep(this.pic(x, y - 14, foldKey(this, f, col).slice(6), 0.95).setDepth(1201));
      this.keep(this.text(x, y + 72, this.tt(`f.${f}`), 25, FOCAL.snow).setDepth(1201));
      return { f, x, y, ring };
    });
    this.chooseFold(s.g.fold);
    this.setStep('fold');
  }
  private chooseFold(f: Fold): void {
    this.foldType = f; this.foldIdx = 0; this.foldT = 0;
    this.sfx('paper', { volume: 0.3 });
    for (const b of this.foldBtns) { b.ring.clear(); b.ring.fillStyle(b.f === f ? FOCAL.gold : FOCAL.woodDark, b.f === f ? 0.75 : 0.35).fillRoundedRect(b.x - 92, b.y - 92, 184, 186, 26); }
    this.drawFold();
  }
  private foldMove(d: number): void {
    const len = this.foldType === 'roll' ? 230 : 120, was = this.foldT;
    this.foldT = Phaser.Math.Clamp(this.foldT + d / len, 0, 1);
    if (Math.floor(was * 3) < Math.floor(this.foldT * 3)) this.sfx('paper', { volume: 0.22, pitch: 1 + this.foldT * 0.3 });
    if (this.foldT >= 1) { this.foldT = 0; this.foldIdx++; }
    if (this.foldIdx >= MOVES[this.foldType].length) this.endFold(); else this.drawFold();
  }
  /** Live folding cloth (only redrawn while the finger moves). */
  private drawFold(): void {
    const g = this.foldG, { x, y } = this.c, k = this.k, a = 112 * k, t = this.foldT, col = NAPKIN[this.run % NAPKIN.length];
    const hi = mix(col, 0xffffff, 0.25), lo = mix(col, 0x2a1040, 0.3);
    const poly = (c: number, ...p: number[]) => { const v: Pt[] = []; for (let i = 0; i < p.length; i += 2) v.push({ x: x + p[i], y: y + p[i + 1] }); g.fillStyle(c, 1).fillPoints(v as Phaser.Math.Vector2[], true); g.lineStyle(3, FOCAL.gold, 0.8).strokePoints(v as Phaser.Math.Vector2[], true); };
    g.clear().fillStyle(0x3a2046, 0.25).fillRoundedRect(x - a + 6, y - a + 10, a * 2, a * 2, 12);
    if (this.foldType === 'fan') {
      const p = (this.foldIdx + t) / 3, w = a * 2 * (1 - 0.7 * p), n = 10, z = 12 * p * k;
      for (let i = 0; i < n; i++) { const x0 = -w / 2 + (w * i) / n, x1 = x0 + w / n, e = i % 2 ? z : -z; poly(i % 2 ? mix(col, lo, p) : mix(col, hi, p), x0, -a + e, x1, -a - e, x1, a - e, x0, a + e); }
    } else if (this.foldType === 'roll') {
      const b = a - 2 * a * t * 0.86; // rolled up from the bottom edge
      poly(col, -a, -a, a, -a, a, b, -a, b);
      const r = (14 + 22 * t) * k;
      poly(lo, -a, b - r, a, b - r, a, b + r, -a, b + r);
      g.fillStyle(hi, 0.9).fillRoundedRect(x - a, y + b - r, a * 2, r * 0.8, r * 0.4);
    } else if (this.foldIdx === 0) {
      const b = a - a * t;
      poly(col, -a, -a, a, -a, a, b, -a, b);
      if (t > 0) poly(hi, -a, b, a, b, a, b - a * t, -a, b - a * t);
    } else {
      const l = this.foldIdx === 1 ? t : 1, r = this.foldIdx === 2 ? t : 0;
      poly(col, 0, -a, a, -a, a, 0, -a, 0, -a, -a);
      const flap = (sgn: number, q: number) => { if (q > 0) poly(q > 0.5 ? hi : lo, 0, -a, sgn * a * (1 - 2 * q) * 0.999, -a + a * q, 0, 0); };
      flap(-1, l); flap(1, r);
    }
    // direction arrow
    const m = MOVES[this.foldType][this.foldIdx], ax = x - m.x * 40 * k, ay = y - m.y * 40 * k, L = 96 * k;
    const ex = ax + m.x * L, ey = ay + m.y * L, px = -m.y, py = m.x;
    g.lineStyle(20 * k, FOCAL.ink, 0.35).lineBetween(ax, ay + 4, ex, ey + 4).lineStyle(14 * k, 0xffffff, 0.95).lineBetween(ax, ay, ex, ey);
    g.fillStyle(0xffffff, 0.95).fillTriangle(ex + px * 26 * k, ey + py * 26 * k, ex - px * 26 * k, ey - py * 26 * k, ex + m.x * 38 * k, ey + m.y * 38 * k);
  }
  private endFold(): void {
    const s = this.seat;
    this.setStep('busy');
    this.last = null;
    s.fold = this.foldType;
    this.foldG.clear();
    const nap = this.keep(this.pic(this.c.x, this.c.y - 8 * this.k, foldKey(this, s.fold, NAPKIN[this.run % NAPKIN.length]).slice(6), this.k).setDepth(1200));
    this.juice.squash(nap, 0.08);
    this.juice.sparkle(this.c.x, this.c.y, FOCAL.gold, 12);
    this.sfx('sparkle', { volume: 0.35 });
    this.refresh();
    this.wait(650, () => this.closeSeat());
  }

  private closeSeat(): void {
    const s = this.seat, i = this.seats.indexOf(s), side = s.x < 100 ? 1 : s.x > W - 100 ? -1 : 0;
    s.set = true;
    // the finished place, baked once as a small picture on the big table
    const w = 640, h = 420, sc = 0.27;
    const key = paint(this, `set.${i}`, w * sc, h * sc, (c) => {
      c.scale(sc, sc); c.translate(w / 2, 290);
      const put = (tex: string, x: number, y: number, pw: number, ph: number, flip: boolean) => { c.save(); c.translate(x, y); if (flip) c.scale(-1, 1); c.drawImage(this.textures.get(tex).getSourceImage() as HTMLCanvasElement, -pw / 2, -ph / 2, pw, ph); c.restore(); };
      const m = this.k;
      for (const it of this.items.filter((q) => q.at !== null).sort((a, b) => ORDER[a.at as Slot] - ORDER[b.at as Slot])) {
        const p = this.slotPos(it.kind as Ware);
        put(`table.w.${it.kind}`, (p.x - this.c.x) / m, (p.y - this.c.y) / m, it.w, it.h, it.img.flipX);
      }
      put(`table.fold.${s.fold}.${NAPKIN[this.run % NAPKIN.length]}`, 0, -8, 150, 130, false);
    }, { res: 2, again: true, noise: false });
    const px = side ? s.x + side * 134 : s.x, py = side ? s.y : s.y < this.geo.top ? this.geo.top + 48 : this.geo.bot - 40;
    const img = this.add.image(px, py, key).setScale(0.5).setDepth(45);
    for (const it of this.items) it.img.destroy();
    this.items = [];
    const old = this.cu;
    this.cu = []; this.ready = undefined; this.hearts = undefined; this.foldBtns = [];
    this.tweens.killTweensOf(old);
    old.forEach((o) => o.destroy());
    this.juice.squash(img, 0.08);
    this.juice.sparkle(px, py, FOCAL.gold, 10);
    this.sfx('chime', { volume: 0.3, pitch: 1 + i * 0.05 });
    if (s.card) s.card.add(this.text(s.card.x > W / 2 ? -34 : 34, -38, '✓', 34, FOCAL.pine));
    this.showSeats();
  }

  // ───────────────────────── 3. dishes ─────────────────────────
  private startDishes(): void {
    this.setHint(this.tt('dishes'));
    // bake each dish once: re-baking a key destroys the texture under images that already use it
    const tex = Object.fromEntries(DISHES.map((d) => [d, dishKey(this, d, this.real.includes(d) || !COOKED.includes(d)).slice(6)])) as Record<Dish, string>;
    // the head and foot settings stay; "bring it closer" wishes float over their guests
    for (const s of this.seats) for (const w of s.g.wishes) if ('near' in w) {
      const x = s.x < 100 ? 104 : s.x > W - 100 ? W - 104 : s.x + 76, y = s.y - 62;
      const g = this.add.graphics().setDepth(300);
      g.fillStyle(0xfff8e8, 1).fillCircle(x, y, 33).lineStyle(3, FOCAL.ornamentRed, 1).strokeCircle(x, y, 33);
      const im = this.pic(x, y, tex[w.near], 0.45).setDepth(301);
      this.tweens.add({ targets: im, scale: im.scale * 1.12, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      this.cu.push(g, im);
    }
    for (const p of this.rules.spots) this.cu.push(this.add.graphics().setDepth(40).lineStyle(3, 0xb9a9b4, 0.7).strokeEllipse(p.x, p.y, 104, 64));
    this.levelPos = { x: W - 58, y: this.geo.bot + 52 };
    this.level = this.add.graphics().setDepth(300);
    this.cu.push(this.level, this.text(W - 58, this.geo.bot + 104, this.tt('balance'), 21, FOCAL.snow).setDepth(300));
    this.setStep('dishes');
    this.addItems(DISHES.map((d) => ({ kind: d, key: tex[d], w: DW, h: DH, full: 0.95 })), 200);
    for (const it of this.items) if (this.real.includes(it.kind as Dish)) this.juice.sparkle(it.home.x, it.home.y, FOCAL.gold, 6);
    this.ready = pill(this, W / 2, (this.geo.tray + H - 16) / 2, this.tt('ready'), () => { if (this.step === 'dishes' && this.items.every((q) => q.at !== null)) this.endDishes(); }, { width: 260, fill: FOCAL.ornamentRed, alpha: 1 }).setDepth(400).setVisible(false);
    this.cu.push(this.ready);
    this.drawLevel();
  }
  private drawLevel(): void {
    const j = judge(this.layout, this.rules), { x, y } = this.levelPos, g = this.level!;
    const any = Object.keys(this.layout).length > 0, ok = any && j.balanced;
    const dx = Phaser.Math.Clamp(j.lr * 5, -26, 26), dy = Phaser.Math.Clamp(j.tb * 2.4, -26, 26);
    g.clear().fillStyle(FOCAL.ink, 0.35).fillCircle(x + 2, y + 5, 42).fillStyle(FOCAL.gold, 1).fillCircle(x, y, 41).fillStyle(ok ? 0x4f8f5f : 0xe0a04a, 1).fillCircle(x, y, 35);
    g.lineStyle(3, 0xffffff, 0.8).strokeCircle(x, y, 13).fillStyle(0xffffff, 0.95).fillCircle(x + dx, y + dy, 10);
  }
  private dropDish(it: Item, moved: boolean): void {
    const d = it.kind as Dish, sp = this.rules.spots, im = it.img;
    const i = sp.map((p, n) => [Math.hypot(p.x - im.x, p.y - im.y), n]).sort((a, b) => a[0] - b[0])[0];
    if (!moved || i[0] > 95) { this.settle(it); return; }
    const old = this.items.find((o) => o !== it && o.at === i[1]);
    if (old) { old.at = it.at; if (it.at === null) delete this.layout[old.kind as Dish]; else this.layout[old.kind as Dish] = it.at as number; this.settle(old); }
    const fresh = it.at === null;
    it.at = i[1];
    this.layout[d] = i[1];
    this.settle(it);
    this.sfx(d === 'bread' ? 'thud' : 'clink', { volume: 0.33 });
    const p = sp[i[1]];
    if (fresh && this.real.includes(d)) { this.juice.floatText(p.x, p.y - 30, this.tt('homemade')); this.juice.sparkle(p.x, p.y, FOCAL.gold, 10); }
    const j = judge(this.layout, this.rules);
    if (!j.catOk) { this.cat.setTexture('table.cat.eye'); if (FISHY.includes(d)) { this.juice.floatText(this.cat.x + 40, this.cat.y - 40, this.tt('mur'), FOCAL.snow); this.sfx('giggle', { volume: 0.2 }); } } else this.cat.setTexture('table.cat.nap');
    this.drawLevel();
    this.ready?.setVisible(this.items.every((q) => q.at !== null));
  }
  private endDishes(): void {
    this.setStep('busy');
    this.tweens.killTweensOf(this.cu);
    this.cu.forEach((o) => o.destroy());
    this.cu = []; this.ready = undefined; this.level = undefined;
    // two candles between the dishes
    const s = this.rules.spots;
    this.candles = [1, 3].map((r) => ({ x: W / 2, y: (s[r * 2 - 2].y + s[r * 2].y) / 2 - 14, lit: false }));
    this.candles.forEach((c, i) => {
      const im = this.add.image(c.x, c.y - 40, 'table.candle').setScale(0.36).setDepth(140 + i).setAlpha(0);
      this.tweens.add({ targets: im, y: c.y, alpha: 1, duration: 260, delay: i * 120, ease: 'Back.easeOut' });
    });
    this.sfx('thud', { volume: 0.25 });
    this.wait(450, () => { this.setHint(this.tt('candles')); this.setStep('candles'); });
  }

  // ───────────────────────── 4. candles + toast ─────────────────────────
  private light(c: { x: number; y: number; lit: boolean }): void {
    c.lit = true;
    this.sfx('fire', { volume: 0.4 });
    const y = c.y - 45;
    const glow = this.add.image(c.x, y, 'glow').setTint(FOCAL.warmWindow).setBlendMode('ADD').setScale(1.8).setAlpha(0).setDepth(150);
    const fl = this.add.image(c.x, y, 'table.flame').setOrigin(0.5, 0.9).setScale(0.38).setDepth(151);
    this.tweens.add({ targets: glow, alpha: { from: 0.4, to: 0.7 }, duration: 340, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.tweens.add({ targets: fl, scaleY: 0.33, angle: { from: -4, to: 4 }, duration: 240, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.juice.sparkle(c.x, y, 0xffd27a, 6);
    if (this.candles.every((q) => q.lit)) { this.setStep('busy'); this.wait(500, () => this.startPour()); }
  }
  private startPour(): void {
    const y = H * 0.56;
    const sh = this.add.rectangle(W / 2, H / 2, W, H, FOCAL.ink, 0.72).setDepth(1100);
    const halo = this.add.image(W / 2, y, 'glow').setTint(FOCAL.warmWindow).setBlendMode('ADD').setScale(5).setAlpha(0.35).setDepth(1101);
    this.liquid = this.add.graphics().setDepth(1102);
    const gl = this.add.image(W / 2, y, 'table.glass').setScale(1.15).setDepth(1103);
    this.bottle = this.add.image(W / 2 + 210, y - 200, 'table.bottle').setScale(1).setDepth(1104);
    this.cu.push(sh, halo, this.liquid, gl, this.bottle);
    this.setHint(this.tt('pour'));
    this.setStep('pour');
    this.drawGlass();
  }
  private readonly gs = 2.3;
  private drawGlass(): void {
    const g = this.liquid;
    if (!g) return;
    const k = this.gs, cx = W / 2, cy = H * 0.56, { level: L, foam } = this.glass;
    const hw = (f: number) => 31 * Math.sqrt(Math.max(0, 1 - Math.pow(1 - f, 2.6))) * k, fy = (f: number) => cy + (6 - f * 70) * k;
    g.clear();
    const band = (a: number, b: number, col: number) => {
      const v: Pt[] = [];
      for (let i = 0; i <= 8; i++) { const f = a + ((b - a) * i) / 8; v.push({ x: cx + hw(f), y: fy(f) }); }
      for (let i = 8; i >= 0; i--) { const f = a + ((b - a) * i) / 8; v.push({ x: cx - hw(f), y: fy(f) }); }
      g.fillStyle(col, 0.95).fillPoints(v as Phaser.Math.Vector2[], true);
    };
    if (L > 0) {
      band(0.02, L, 0xf4d77a); band(L, Math.min(1, L + foam), 0xfffaf0);
      g.fillStyle(0xfffbe8, 0.9);
      for (let i = 0; i < 6; i++) { const f = ((this.time.now * 0.0004 + i * 0.27) % 1) * L; g.fillCircle(cx + Math.sin(i * 2.1) * hw(f) * 0.6, fy(f), 3.5); }
    }
    g.lineStyle(5, FOCAL.gold, 1).lineBetween(cx - hw(0.7) - 26, fy(0.7), cx - hw(0.7) - 2, fy(0.7)).lineBetween(cx + hw(0.7) + 2, fy(0.7), cx + hw(0.7) + 26, fy(0.7));
    if (this.glass.holding) g.lineStyle(9, 0xf4d77a, 0.9).lineBetween(cx + 6, cy - 88 * k, cx + 4, fy(L + foam));
  }
  private endPour(): void {
    const q = this.glass;
    if (q.level < 0.55) { if (q.level > 0.03) this.juice.floatText(W / 2, H * 0.36, this.tt('more'), FOCAL.snow); return; }
    q.done = true;
    this.setStep('busy');
    if (!q.over) this.sfx('clink', { volume: 0.4, pitch: 1.2 });
    this.juice.floatText(W / 2, H * 0.36, this.tt(q.over ? 'foam' : 'toast'));
    this.juice.sparkle(W / 2, H * 0.5, FOCAL.gold, 14);
    this.wait(900, () => { this.liquid = undefined; this.bottle = undefined; this.cu.forEach((o) => o.destroy()); this.cu = []; this.arrive(); });
  }
  private tick(_t: number, dms: number): void {
    if (!this.liquid || !this.bottle) return;
    const q = this.glass, dt = Math.min(0.05, dms / 1000), hold = q.holding && this.step === 'pour';
    this.bottle.rotation += ((hold ? -2.1 : -0.3) - this.bottle.rotation) * Math.min(1, dt * 14);
    this.bottle.x += ((hold ? W / 2 + 200 : W / 2 + 210) - this.bottle.x) * Math.min(1, dt * 14);
    this.bottle.y += ((hold ? H * 0.56 - 88 * this.gs - 118 : H * 0.56 - 200) - this.bottle.y) * Math.min(1, dt * 14);
    q.foam += ((hold ? 0.18 : 0.04) - q.foam) * Math.min(1, dt * (hold ? 5 : 1.5));
    if (hold) {
      q.level = Math.min(0.86, q.level + 0.36 * dt);
      if (Math.random() < dt * 2.5) this.sfx('pour', { volume: 0.22, pitch: 1 + q.level * 0.4 });
      if (q.level + q.foam >= 1) { q.over = true; q.holding = false; this.sfx('fizz', { volume: 0.35 }); this.juice.puff(W / 2, H * 0.56 - 150, 0xfffaf0, 14); this.endPour(); }
    }
    this.drawGlass();
  }

  // ───────────────────────── 5. guests ─────────────────────────
  private arrive(): void {
    this.stopped = true;
    const late = Math.max(0, -this.left());
    this.setStep('arrive');
    this.chime();
    this.setHint(this.tt('ring'));
    this.tweens.add({ targets: this.clock, angle: { from: -6, to: 6 }, duration: 90, yoyo: true, repeat: 7, onComplete: () => this.clock.setAngle(0) });
    this.seats.forEach((s, i) => this.wait(900 + i * 260, () => {
      const kid = s.g.id === 'sister';
      s.face = this.pic(W / 2, H + 80, portrait(this, s.g.id, 'calm').slice(6), kid ? 0.78 : 0.9).setDepth(400 + i);
      this.sfx('snowstep', { volume: 0.25, pitch: 1 + i * 0.04 });
      this.juice.arcTo(s.face, s.x, s.y - 26, 90, 520, () => { s.card?.destroy(); s.face?.setDepth(s.y < this.geo.top ? 18 : 55); });
    }));
    this.wait(900 + this.seats.length * 260 + 650, () => this.react(0, late));
  }

  private react(i: number, late: number): void {
    const s = this.seats[i];
    if (!s) { this.finish(late); return; }
    const miss = s.g.wishes.find((w) => !this.pleased(s, w));
    const mood: Mood = miss ? 'grump' : 'happy';
    let line = this.tt(`h.${s.g.id}`);
    if (miss) line = this.tt(`c.${'ware' in miss ? miss.ware : 'left' in miss ? 'left' : 'fold' in miss ? 'fold' : 'near'}`);
    else this.happy++;
    s.face?.setTexture(portrait(this, s.g.id, mood));
    if (s.face) this.tweens.add({ targets: s.face, y: s.face.y - 14, duration: 130, yoyo: true, repeat: miss ? 0 : 1, ease: 'Sine.easeOut' });
    if (miss) this.sfx('wrong', { volume: 0.15 }); else { this.sfx(i % 2 ? 'giggle' : 'chime', { volume: 0.28, pitch: 1 + i * 0.05 }); this.juice.sparkle(s.x, s.y - 40, 0xff8a9a, 7); }
    const t = this.text(0, 0, line, 27, 0x3a2a30, 330), w = t.width + 44, h = t.height + 30;
    const x = Phaser.Math.Clamp(s.x, w / 2 + (s.x < 100 ? 108 : 16), W - w / 2 - (s.x > W - 100 ? 108 : 16)), y = s.y < this.geo.top ? s.y + 100 : s.y - 60;
    const g = this.add.graphics();
    g.fillStyle(0x3a2046, 0.35).fillRoundedRect(-w / 2 + 3, -h / 2 + 7, w, h, 24).fillStyle(miss ? 0xffe9d0 : 0xfff8e8, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 24).lineStyle(3, miss ? FOCAL.tangerine : FOCAL.gold, 1).strokeRoundedRect(-w / 2, -h / 2, w, h, 24);
    const b = this.add.container(x, y, [g, t]).setDepth(600).setScale(0.3);
    this.tweens.add({ targets: b, scale: 1, duration: 220, ease: 'Back.easeOut' });
    let gone = false;
    const next = () => { if (gone) return; gone = true; this.skip = undefined; b.destroy(); this.react(i + 1, late); };
    this.time.delayedCall(this.fast ? 60 : 250, () => { if (!gone) this.skip = next; });
    this.wait(1700, next);
  }

  private finish(late: number): void {
    this.setStep('busy');
    const j = judge(this.layout, this.rules), n = this.seats.length;
    const blades = this.seats.filter((s) => !s.bladeOk).length;
    const etiquette = Phaser.Math.Clamp(1 - this.slips * 0.05 - blades * 0.1, 0.2, 1);
    const quality = 0.42 * (this.happy / n) + 0.2 * etiquette + 0.12 * (j.balanced ? 1 : 0) + 0.08 * (j.catOk ? 1 : 0)
      + 0.05 * (this.glass.over ? 0.3 : 1) + 0.13 * Phaser.Math.Clamp(1 - late / 90, 0, 1);
    this.setHint(this.tt('result', { n: this.happy, m: n }));
    const end = () => {
      this.sfx('magic', { volume: 0.4 });
      for (const s of this.seats) this.juice.sparkle(s.x, s.y - 30, FOCAL.gold, 5);
      this.wait(1500, () => { this.setStep('done'); this.complete({ quality }, { servedOn: dayKey(), dishes: [...this.real], guests: this.seats.map((s) => s.g.id), happy: this.happy, seats: n }); });
    };
    if (j.catOk) { end(); return; }
    // the cat takes its share
    const paw = reach(this.rules.spots, this.rules.cat.x, this.rules.cat.y);
    const it = this.items.find((q) => FISHY.includes(q.kind as Dish) && paw.includes(q.at as number));
    this.setHint(this.tt('stolen'));
    this.sfx('whoosh', { volume: 0.3 });
    this.cat.setDepth(500);
    const hx = this.cat.x, hy = this.cat.y;
    if (it) this.juice.arcTo(this.cat, it.img.x, it.img.y, 60, 420, () => { this.sfx('gulp', { volume: 0.4 }); it.img.setScale(it.img.scale * 0.8); this.juice.arcTo(this.cat, hx, hy, 60, 420); });
    this.wait(1600, end);
  }

  // ───────────────────────── test hook: JSON.stringify(window.__table) ─────────────────────────
  private snapshot(): unknown {
    const place = this.step === 'place', dishes = this.step === 'dishes';
    if (dishes && this.plan === undefined) this.plan = solve(this.rules);
    const target = (it: Item): Pt | null => {
      if (place) return this.slotPos(it.kind as Ware);
      if (dishes) { const p = this.plan?.[it.kind as Dish]; return p === undefined ? null : this.rules.spots[p]; }
      const s = this.seats.find((q) => q.g.chair === it.kind);
      return s ? { x: s.x, y: s.y } : null;
    };
    return {
      step: this.step, run: this.run, left: this.left(), slips: this.slips, happy: this.happy, real: this.real,
      edge: this.clothEnd.y, pull: this.pullLen(),
      seats: this.seats.map((s) => ({ id: s.g.id, x: s.x, y: s.y, set: s.set, mirror: s.mirror, left: s.g.wishes.some((w) => 'left' in w), fold: s.g.wishes.flatMap((w) => ('fold' in w ? [w.fold] : []))[0] ?? null })),
      current: this.seat ? this.seats.indexOf(this.seat) : -1,
      items: this.items.map((it) => ({ kind: it.kind, x: it.at === null ? it.home.x : it.img.x, y: it.at === null ? it.home.y : it.img.y, at: it.at, flip: it.flip, to: target(it), want: place ? this.wanted(it.kind as Ware) : true })),
      ready: this.ready?.visible ? { x: this.ready.x, y: this.ready.y } : null,
      center: this.c, moves: this.step === 'fold' ? MOVES[this.foldType] : [], foldType: this.foldType, foldBtns: this.foldBtns.map(({ f, x, y }) => ({ f, x, y })),
      candles: this.candles, glass: this.glass, solvable: this.plan !== null, judge: judge(this.layout, this.rules),
    };
  }
}
