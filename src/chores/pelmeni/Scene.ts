import Phaser from 'phaser';
import { ChoreScene } from '../../core/ChoreScene';
import { audio } from '../../core/audio';
import { dayKey } from '../../core/clock';
import { makeDraggable, stir, swipe } from '../../core/input';
import { store } from '../../core/save';
import { FOCAL, FONT_UI, H, W, hex, lerpColor } from '../../core/style';
import { addKitchen } from '../_shared/kitchen';
import { addLampGlow, applyCinematicLook } from '../../core/look';
import { DOUGH, DR, POT, dKey, paintPelmeniArt, type DumplingState, type Kind } from './art';
import { BOWL, drawBlob, drawSheet, newBadge, newTag, steam, tapRouter } from './kit';

/**
 * ПЕЛЬМЕНИ — knead → roll → cut circles with a faceted glass → filling → fold & pinch → boil, stir, scoop →
 * sour cream & dill. Replays (store timesDone): 2nd run hides a lucky coin in one dumpling, from the 3rd run the
 * player picks pelmeni or cherry vareniki (sugar instead of dill). See README.md.
 */

const COUNT = 6;
/** Final sheet radii (board-local units). */
const SHEET = { rx: 250, ry: 172 };
const GRID: [number, number][] = [[-150, -62], [0, -62], [150, -62], [-150, 62], [0, 62], [150, 62]];

interface Dumpling { img: Phaser.GameObjects.Image; lx: number; ly: number; state: DumplingState; lucky: boolean; acc: number }
interface PotItem { img: Phaser.GameObjects.Image; u: number; v: number; floating: boolean; scooped: boolean; lucky: boolean }

export default class PelmeniScene extends ChoreScene {
  constructor() { super('pelmeni'); }

  private T = 0;
  private bh = 0;
  /** Scale-up for tall screens (1 … 1.15). */
  private sc = 1;
  private kind: Kind = 'pelmeni';
  private runNo = 0;
  private luckyRun = false;
  private step = 0;
  private sub = '';
  private busy = false;
  private info: Record<string, unknown> = {};
  private hint = '';
  private wrongs = 0;
  private taps!: { set(fn?: (x: number, y: number) => void): void };
  private stepUpdate?: (dt: number) => void;
  private bc!: Phaser.GameObjects.Container;
  private dumplings: Dumpling[] = [];

  protected build(): void {
    audio.playMusic('kitchen');
    const k = addKitchen(this);
    this.T = k.tableY;
    this.bh = H * 0.9 - this.T;
    this.sc = Phaser.Math.Clamp(this.bh / 560, 1, 1.15);
    this.wrongs = 0; this.dumplings = []; this.stepUpdate = undefined; this.busy = false; this.info = {};
    paintPelmeniArt(this);
    this.runNo = store.chore('pelmeni').timesDone;
    this.luckyRun = this.runNo >= 1;
    this.kind = 'pelmeni';
    this.taps = tapRouter(this, this.rows);
    addLampGlow(this, W / 2, this.T - 40, 0xffa646, 700, { depth: 900, alpha: 0.2 });
    applyCinematicLook(this, { grain: 0.2 });
    const w = window as unknown as Record<string, unknown>;
    w.__pelmeni = () => ({ step: this.step, sub: this.sub, busy: this.busy, kind: this.kind, lucky: this.luckyRun, runNo: this.runNo, ...this.info });
    if (this.runNo >= 2) this.choose();
    else {
      if (this.runNo === 1) this.time.delayedCall(500, () => newBadge(this, W / 2, this.rows.top + 262, this.tt('newLucky'), 3200));
      this.startKnead();
    }
  }

  update(_t: number, dt: number): void { this.stepUpdate?.(dt / 1000); }

  // ───────────────────────── helpers ─────────────────────────
  private setStep(n: number, sub = ''): void {
    this.step = n; this.sub = sub;
    (window as unknown as Record<string, unknown>).__pelmeniStep = n;
  }
  private say(key: string, vars?: Record<string, string | number>): void { this.hint = this.tt(key, vars); this.setHint(this.hint); }
  private nudge(target?: Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Transform, count = true): void {
    if (count) this.wrongs++;
    if (target) this.juice.wobble(target, 7);
    this.sfx('wrong', { volume: 0.5 });
    this.setHint(this.hint);
  }
  private world(lx: number, ly: number): { x: number; y: number } {
    return { x: this.bc.x + lx * this.bc.scaleX, y: this.bc.y + ly * this.bc.scaleY };
  }
  private local(x: number, y: number): { x: number; y: number } {
    return { x: (x - this.bc.x) / this.bc.scaleX, y: (y - this.bc.y) / this.bc.scaleY };
  }
  private shadow(x: number, y: number, w: number, h: number, depth: number): Phaser.GameObjects.Ellipse {
    return this.add.ellipse(x, y, w, h, 0x5e3b27, 0.18).setDepth(depth);
  }

  // ───────────────────────── 0. choose (3rd run on) ─────────────────────────
  private choose(): void {
    this.setStep(0, 'choose');
    this.say('choose');
    const cy = this.T + this.bh * 0.42;
    const cards: { kind: Kind; x: number; y: number; c: Phaser.GameObjects.Container }[] = [];
    (['pelmeni', 'vareniki'] as Kind[]).forEach((kind, i) => {
      const x = W / 2 + (i ? 150 : -150);
      const g = this.add.graphics();
      g.fillStyle(0x5e3b27, 0.25).fillRoundedRect(-128, -150 + 8, 256, 300, 34);
      g.fillStyle(FOCAL.cream, 1).fillRoundedRect(-128, -150, 256, 300, 34);
      g.lineStyle(4, kind === 'pelmeni' ? 0x3f6fb0 : FOCAL.ornamentRed, 0.9).strokeRoundedRect(-116, -138, 232, 276, 26);
      const img = this.add.image(0, -36, dKey('done', kind)).setScale(1.25);
      const txt = this.add.text(0, 96, this.tt(kind === 'pelmeni' ? 'cardPelmeni' : 'cardVareniki'), {
        fontFamily: FONT_UI, fontSize: '28px', fontStyle: 'bold', color: hex(FOCAL.woodDark), align: 'center', wordWrap: { width: 220 },
      }).setOrigin(0.5);
      const c = this.add.container(x, cy + 400, [g, img, txt]).setDepth(50).setSize(256, 300).setInteractive({ useHandCursor: true });
      this.tweens.add({ targets: c, y: cy, duration: 520, delay: i * 120, ease: 'Back.easeOut' });
      if (kind === 'vareniki' && this.runNo === 2) {
        const tag = newTag(this, 92, -138, this.tt('newTag'));
        tag.setDepth(0); c.add(tag);
      }
      cards.push({ kind, x, y: cy, c });
    });
    this.info = { cards: cards.map((c) => ({ kind: c.kind, x: c.x, y: c.y })) };
    let picked = false;
    for (const card of cards) {
      card.c.on('pointerup', () => {
        if (picked) return;
        picked = true;
        this.kind = card.kind;
        this.sfx('pop'); this.sfx('chime', { volume: 0.5 });
        this.juice.sparkle(card.x, card.y, FOCAL.gold, 14);
        for (const o of cards) {
          o.c.disableInteractive();
          this.tweens.add({ targets: o.c, scale: o === card ? 1.08 : 0.8, alpha: o === card ? 1 : 0, duration: 260 });
          this.tweens.add({ targets: o.c, y: o.y + 700, delay: 500, duration: 500, ease: 'Cubic.easeIn', onComplete: () => o.c.destroy() });
        }
        this.time.delayedCall(900, () => this.startKnead());
      });
    }
  }

  // ───────────────────────── 1. knead ─────────────────────────
  private startKnead(): void {
    this.setStep(1);
    this.say('knead');
    const bs = 1.3 * this.sc;
    const bx = W / 2, by = this.T + this.bh * 0.4;
    const sh = this.shadow(bx, by + 128 * bs, 270 * bs, 40 * bs, 9);
    const back = this.add.image(bx, by, 'pelmeni.bowlBack').setOrigin(0.5, BOWL.rimY / BOWL.h).setScale(bs).setDepth(10);
    const dough = this.add.graphics({ x: bx, y: by - 8 * bs }).setScale(bs).setDepth(11);
    const front = this.add.image(bx, by, 'pelmeni.bowlFront').setOrigin(0.5, BOWL.rimY / BOWL.h).setScale(bs).setDepth(12);
    const bowl = [sh, back, dough, front];
    for (const o of bowl) { o.y += 500; this.tweens.add({ targets: o, y: o.y - 500, duration: 600, ease: 'Back.easeOut' }); }
    let p = 0, rot = 0, lastQ = 0, said = false;
    const raw = 0xeadcbc;
    const redraw = () => drawBlob(dough, 76 + p * 12, 40 + p * 9, 1 - p, rot, lerpColor(raw, DOUGH, p), (1 - p) * 0.75);
    redraw();
    this.info = { bowlX: bx, bowlY: by, r: 100 * bs };
    const advance = (d: number) => {
      if (p >= 1) return;
      p = Math.min(1, p + d);
      this.info = { ...this.info, p };
      redraw();
      const q = Math.floor(p * 12);
      if (q !== lastQ) {
        lastQ = q;
        this.sfx('squish', { volume: 0.45, pitch: 0.8 + Math.random() * 0.2 });
        this.juice.squash(dough, 0.06);
        if (p < 0.8) this.juice.puff(bx + (Math.random() - 0.5) * 120, by - 20, 0xffffff, 4);
      }
      if (!said && p > 0.4) { said = true; this.say('kneadPress'); }
      if (p >= 1) {
        offStir();
        this.taps.set(undefined);
        this.say('kneadDone');
        this.sfx('chime', { volume: 0.6 });
        this.juice.sparkle(bx, by - 20, 0xffffff, 14);
        this.busy = true;
        this.time.delayedCall(900, () => {
          this.tweens.add({ targets: [sh, back, front], x: '-=600', duration: 600, ease: 'Cubic.easeIn', onComplete: () => [sh, back, front].forEach((o) => o.destroy()) });
          this.startRoll(dough);
        });
      }
    };
    const offStir = stir(this, bx, by, 180 * bs, (_turns, d) => { rot += d * Math.PI * 2; advance(d / 3); });
    this.taps.set((x, y) => {
      if (Math.hypot(x - bx, (y - by) * 1.6) < 120 * bs) {
        advance(0.04);
        this.juice.puff(x, y, 0xffffff, 3);
      }
    });
  }

  // ───────────────────────── 2. roll ─────────────────────────
  private startRoll(ball: Phaser.GameObjects.Graphics): void {
    this.setStep(2);
    const cy = this.T + this.bh * 0.44;
    this.bc = this.add.container(W / 2, cy + 600).setDepth(10).setScale(this.sc);
    const board = this.add.image(0, 0, 'pelmeni.board');
    const sheet = this.add.graphics();
    const cuts = this.add.graphics();
    this.bc.add([board, sheet, cuts]);
    this.bc.setData('sheet', sheet).setData('cuts', cuts);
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
      let p = 0, last = 0, said = false;
      const redraw = () => drawSheet(sheet, 92 + (SHEET.rx - 92) * p, 70 + (SHEET.ry - 70) * p, DOUGH, 2);
      redraw();
      const pin = this.add.image(0, -10, 'pelmeni.pin').setAngle(-3);
      this.bc.add(pin);
      pin.setAlpha(0).y -= 60;
      this.tweens.add({ targets: pin, alpha: 1, y: -10, duration: 380, ease: 'Back.easeOut' });
      const zone = { x: 20, y: cy - 240 * this.sc, w: W - 40, h: 480 * this.sc };
      this.info = { boardX: W / 2, boardY: cy, top: cy - 150 * this.sc, bottom: cy + 150 * this.sc, p: 0 };
      const off = swipe(this, zone, (seg) => {
        if (p >= 1) return;
        const l = this.local(seg.x1, seg.y1);
        pin.y = Phaser.Math.Clamp(l.y, -170, 170);
        pin.x = Phaser.Math.Clamp(l.x * 0.25, -40, 40);
        p = Math.min(1, p + (Math.abs(seg.dy) + Math.abs(seg.dx) * 0.3) / (2600 * this.sc));
        this.info = { ...this.info, p };
        redraw();
        const now = this.time.now;
        if (now - last > 150) { last = now; this.sfx('roll', { volume: 0.5 }); if (Math.random() < 0.4) this.juice.puff(seg.x1, seg.y1 + 20, 0xffffff, 3); }
        if (!said && p > 0.5) { said = true; this.say('rollMore'); }
        if (p >= 1) {
          off();
          this.sfx('chime', { volume: 0.6 });
          this.juice.sparkle(W / 2, cy, 0xffffff, 12);
          this.tweens.add({ targets: pin, x: 520, y: -300, angle: 30, alpha: 0, duration: 600, ease: 'Cubic.easeIn', onComplete: () => pin.destroy() });
          this.busy = true;
          this.time.delayedCall(500, () => this.startCut());
        }
      });
    };
  }

  // ───────────────────────── 3. cut circles ─────────────────────────
  private startCut(): void {
    this.setStep(3);
    this.busy = false;
    this.say('cut');
    const cuts = this.bc.getData('cuts') as Phaser.GameObjects.Graphics;
    const glass = this.add.image(W - 80, this.T + 20, 'pelmeni.glass').setDepth(60).setAlpha(0);
    this.tweens.add({ targets: glass, alpha: 1, y: this.T + 40, duration: 400 });
    const home = { x: W - 80, y: this.T + 40 };
    const publish = () => {
      const free = GRID.filter(([x, y]) => this.dumplings.every((d) => Math.hypot(d.lx - x, d.ly - y) >= DR * 2 - 6));
      this.info = { spots: free.map(([x, y]) => this.world(x, y)), cut: this.dumplings.length };
    };
    publish();
    let pressing = false;
    this.taps.set((x, y) => {
      if (pressing) return;
      const l = this.local(x, y);
      const inside = (l.x / (SHEET.rx - DR * 0.8)) ** 2 + (l.y / (SHEET.ry - DR * 0.8)) ** 2 <= 1;
      if (!inside) {
        if (Math.abs(l.x) < 320 && Math.abs(l.y) < 220) { this.juice.wobble(glass, 6); this.sfx('wrong', { volume: 0.35 }); }
        return;
      }
      if (this.dumplings.some((d) => Math.hypot(d.lx - l.x, d.ly - l.y) < DR * 2 - 6)) {
        this.say('cutOverlap');
        this.nudge(glass);
        return;
      }
      pressing = true;
      this.tweens.killTweensOf(glass);
      this.tweens.add({
        targets: glass, x, y: y - 62, duration: 180, ease: 'Cubic.easeOut', onComplete: () => {
          this.tweens.add({
            targets: glass, scaleY: 0.9, y: y - 56, duration: 90, yoyo: true, onComplete: () => {
              cuts.lineStyle(4, 0xd9c49c, 1).strokeCircle(l.x, l.y, DR + 1);
              const img = this.add.image(l.x, l.y, dKey('circle', this.kind));
              this.bc.add(img);
              this.dumplings.push({ img, lx: l.x, ly: l.y, state: 'circle', lucky: false, acc: 0 });
              this.sfx('thud', { volume: 0.5, pitch: 1.3 });
              this.sfx('pop', { volume: 0.5 });
              this.juice.pop(img, 0.1);
              this.juice.puff(x, y + 30, 0xffffff, 5);
              pressing = false;
              const left = COUNT - this.dumplings.length;
              publish();
              if (left > 0) { this.say('cutLeft', { n: left }); return; }
              this.taps.set(undefined);
              this.busy = true;
              this.tweens.add({ targets: glass, x: W + 120, y: home.y - 80, duration: 500, ease: 'Cubic.easeIn', onComplete: () => glass.destroy() });
              this.time.delayedCall(400, () => this.liftScraps());
            },
          });
        },
      });
    });
  }

  private liftScraps(): void {
    const sheet = this.bc.getData('sheet') as Phaser.GameObjects.Graphics;
    const cuts = this.bc.getData('cuts') as Phaser.GameObjects.Graphics;
    this.tweens.add({ targets: [sheet, cuts], alpha: 0, y: -40, duration: 500, onComplete: () => { sheet.destroy(); cuts.destroy(); } });
    this.sfx('peel', { volume: 0.5 });
    // circles settle into a neat grid
    const order = [...this.dumplings].sort((a, b) => a.ly - b.ly || a.lx - b.lx);
    order.forEach((d, i) => {
      const [gx, gy] = [[-170, -78], [0, -78], [170, -78], [-170, 78], [0, 78], [170, 78]][i];
      d.lx = gx; d.ly = gy;
      this.tweens.add({ targets: d.img, x: gx, y: gy, duration: 450, delay: 200 + i * 60, ease: 'Back.easeOut' });
    });
    this.dumplings = order;
    this.time.delayedCall(1000, () => this.startFill());
  }

  // ───────────────────────── 4. filling (+ lucky coin) ─────────────────────────
  private startFill(): void {
    this.setStep(4);
    const ty = this.T + this.bh * 0.36, ts = 0.82 * this.sc;
    this.tweens.add({ targets: this.bc, y: ty, scaleX: ts, scaleY: ts, duration: 500, ease: 'Cubic.easeInOut' });
    const bx = W / 2 + 150, by = this.T + this.bh * 0.84, bs = 0.62 * this.sc;
    const parts = [
      this.shadow(bx, by + 128 * bs, 270 * bs, 40 * bs, 20),
      this.add.image(bx, by, 'pelmeni.bowlBack').setOrigin(0.5, BOWL.rimY / BOWL.h).setScale(bs).setDepth(21),
      this.add.image(bx, by + 4, `pelmeni.heap.${this.kind}`).setScale(bs * 1.1).setDepth(22),
      this.add.image(bx, by, 'pelmeni.bowlFront').setOrigin(0.5, BOWL.rimY / BOWL.h).setScale(bs).setDepth(23),
    ];
    for (const o of parts) { o.y += 400; this.tweens.add({ targets: o, y: o.y - 400, duration: 520, delay: 200, ease: 'Back.easeOut' }); }
    this.bc.setData('fillBowl', parts);
    this.time.delayedCall(720, () => { this.busy = false; this.say(this.kind === 'pelmeni' ? 'fillPelmeni' : 'fillVareniki'); publish(); });
    const publish = () => {
      this.info = {
        bowlX: bx, bowlY: by,
        circles: this.dumplings.map((d) => ({ ...this.world(d.lx, d.ly), state: d.state })),
      };
    };
    publish();
    const hitDumpling = (x: number, y: number, state: DumplingState) => {
      let best: Dumpling | null = null, bd = DR * ts * 1.15;
      for (const d of this.dumplings) {
        if (d.state !== state) continue;
        const p = this.world(d.lx, d.ly), dist = Math.hypot(p.x - x, p.y - y);
        if (dist < bd) { bd = dist; best = d; }
      }
      return best;
    };
    let pending = 0;
    const fillOne = (d: Dumpling) => {
      d.state = 'filled';
      pending++;
      const p = this.world(d.lx, d.ly);
      const spoon = this.add.image(bx - 20, by - 10, 'pelmeni.spoon').setDepth(70).setAngle(-10);
      const blob = this.add.image(bx - 46, by - 12, `pelmeni.heap.${this.kind}`).setScale(0.16).setDepth(71);
      this.sfx('scrape', { volume: 0.25, pitch: 1.4 });
      this.juice.arcTo(spoon, p.x + 30, p.y - 6, 120, 420);
      this.juice.arcTo(blob, p.x, p.y - 4, 120, 420, () => {
        blob.destroy();
        d.img.setTexture(dKey('filled', this.kind));
        this.juice.pop(d.img, 0.12);
        this.sfx('squish', { volume: 0.5, pitch: 1.2 });
        this.tweens.add({ targets: spoon, alpha: 0, duration: 200, onComplete: () => spoon.destroy() });
        pending--;
        publish();
        if (this.dumplings.every((q) => q.state === 'filled') && pending === 0) allFilled();
      });
    };
    let downInBowl = false;
    this.input.on('pointerdown', (pt: Phaser.Input.Pointer) => { downInBowl = this.step === 4 && Math.hypot(pt.x - bx, pt.y - by) < 110; });
    this.input.on('pointerup', (pt: Phaser.Input.Pointer) => {
      if (!downInBowl || this.step !== 4) return;
      downInBowl = false;
      const d = hitDumpling(pt.x, pt.y, 'circle');
      if (d) fillOne(d);
    });
    this.taps.set((x, y) => {
      if (this.busy) return;
      const d = hitDumpling(x, y, 'circle');
      if (d) fillOne(d);
    });
    const allFilled = () => {
      this.taps.set(undefined);
      this.sfx('chime', { volume: 0.5 });
      if (this.luckyRun) this.time.delayedCall(400, () => this.hideCoin(parts));
      else this.time.delayedCall(500, () => this.startFold(parts));
    };
  }

  private hideCoin(parts: Phaser.GameObjects.GameObject[]): void {
    this.setStep(4, 'coin');
    this.say('coin');
    const cx = W / 2 - 170, cy = this.T + this.bh * 0.84;
    const coin = this.add.image(cx, cy + 200, 'pelmeni.coin').setDepth(80).setScale(1.5);
    this.tweens.add({ targets: coin, y: cy, duration: 500, ease: 'Back.easeOut' });
    this.time.delayedCall(520, () => this.juice.sparkle(cx, cy, FOCAL.gold, 10));
    this.info = { ...this.info, coinX: cx, coinY: cy };
    let hidden = false;
    makeDraggable(this, coin, {
      liftY: 30,
      onPick: () => this.sfx('clink', { volume: 0.5 }),
      onDrop: (x, y) => {
        if (hidden) return true;
        let best: Dumpling | null = null, bd = 90;
        for (const d of this.dumplings) { const p = this.world(d.lx, d.ly); const dist = Math.hypot(p.x - x, p.y - y); if (dist < bd) { bd = dist; best = d; } }
        if (!best) { this.nudge(coin, false); return false; }
        hidden = true;
        best.lucky = true;
        coin.disableInteractive();
        const p = this.world(best.lx, best.ly);
        const target = best;
        this.tweens.add({
          targets: coin, x: p.x, y: p.y, scale: 0.5, duration: 260, onComplete: () => {
            this.tweens.add({ targets: coin, scale: 0, alpha: 0, duration: 260, onComplete: () => coin.destroy() });
            this.juice.pop(target.img, 0.1);
            this.juice.sparkle(p.x, p.y, FOCAL.gold, 12);
            this.sfx('magic', { volume: 0.6 });
            this.time.delayedCall(600, () => this.startFold(parts));
          },
        });
        return true;
      },
    });
  }

  // ───────────────────────── 5. fold & pinch ─────────────────────────
  private startFold(parts: Phaser.GameObjects.GameObject[]): void {
    this.setStep(5);
    this.say('fold');
    for (const o of parts) this.tweens.add({ targets: o, y: '+=400', duration: 500, ease: 'Cubic.easeIn', onComplete: () => o.destroy() });
    const s = this.bc.scaleX;
    let firstFold = true, firstPinch = true;
    const publish = () => {
      this.info = { dumplings: this.dumplings.map((d) => ({ ...this.world(d.lx, d.ly), state: d.state })), r: DR * s };
    };
    publish();
    const fold = (d: Dumpling) => {
      d.state = 'folded';
      this.sfx('squish', { volume: 0.5, pitch: 1.3 });
      this.tweens.add({
        targets: d.img, scaleY: 0.05, duration: 140, ease: 'Sine.easeIn', onComplete: () => {
          d.img.setTexture(dKey('folded', this.kind));
          this.tweens.add({ targets: d.img, scaleY: 1, duration: 260, ease: 'Back.easeOut' });
        },
      });
      if (firstFold) { firstFold = false; this.say(this.kind === 'pelmeni' ? 'pinchPelmeni' : 'pinchVareniki'); }
      publish();
    };
    const pinch = (d: Dumpling) => {
      d.state = 'done';
      d.img.setTexture(dKey('done', this.kind));
      this.juice.pop(d.img, 0.15);
      this.sfx('pop', { volume: 0.5, pitch: 1.1 + Math.random() * 0.2 });
      const p = this.world(d.lx, d.ly);
      this.juice.puff(p.x, p.y + 20, 0xffffff, 4);
      publish();
      if (this.dumplings.every((q) => q.state === 'done')) {
        offSwipe();
        this.taps.set(undefined);
        this.busy = true;
        this.sfx('chime', { volume: 0.6 });
        this.juice.sparkle(this.bc.x, this.bc.y, FOCAL.gold, 16);
        this.time.delayedCall(800, () => this.startBoil());
      } else if (firstPinch) { firstPinch = false; this.say('pinchMore'); }
    };
    const offSwipe = swipe(this, { x: 0, y: this.T, w: W, h: H - this.T }, (seg) => {
      for (const d of this.dumplings) {
        if (d.state !== 'filled') continue;
        const p = this.world(d.lx, d.ly);
        const mx = (seg.x0 + seg.x1) / 2, my = (seg.y0 + seg.y1) / 2;
        if (Math.hypot(mx - p.x, my - p.y) > DR * s * 1.1) continue;
        d.acc += seg.len;
        if (d.acc > 60) fold(d);
        break;
      }
    });
    this.taps.set((x, y) => {
      let best: Dumpling | null = null, bd = DR * s * 1.15;
      for (const d of this.dumplings) {
        const p = this.world(d.lx, d.ly), dist = Math.hypot(p.x - x, p.y - y);
        if (dist < bd) { bd = dist; best = d; }
      }
      if (!best) return;
      if (best.state === 'folded') pinch(best);
      else if (best.state === 'filled') { this.say('fold'); this.nudge(best.img, false); }
    });
    this.busy = false;
  }

  // ───────────────────────── 6. boil, stir, scoop, serve ─────────────────────────
  private startBoil(): void {
    this.setStep(6, 'drop');
    const ps = 0.85 * this.sc;
    const px = W / 2, py = this.T + this.bh * 0.27;
    const wx = px, wy = py + (POT.waterY - POT.rimY) * ps, wrx = POT.wrx * ps, wry = POT.wry * ps;
    const bottomY = py + (POT.h - POT.rimY - 12) * ps;
    // hot plate + pot slide in from the right
    const hob = this.add.image(px, bottomY + 22, 'pelmeni.hob').setDepth(28).setScale(0.95);
    const hobGlow = this.add.image(px, bottomY + 4, 'glow').setTint(FOCAL.tangerine).setBlendMode('ADD').setScale(3.2, 0.7).setAlpha(0.5).setDepth(29);
    const back = this.add.image(px, py, 'pelmeni.potBack').setOrigin(0.5, POT.rimY / POT.h).setScale(ps).setDepth(30);
    const water = this.add.graphics({ x: wx, y: wy }).setDepth(30.5);
    const over = this.add.graphics({ x: wx, y: wy }).setDepth(32);
    const front = this.add.image(px, py, 'pelmeni.potFront').setOrigin(0.5, POT.rimY / POT.h).setScale(ps).setDepth(34);
    const potParts = [hob, hobGlow, back, water, over, front];
    for (const o of potParts) { (o as Phaser.GameObjects.Image).x += 700; this.tweens.add({ targets: o, x: '-=700', duration: 650, ease: 'Cubic.easeOut' }); }
    this.tweens.add({ targets: hobGlow, alpha: 0.8, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const st = steam(this, wx, wy - 10, wrx * 1.6, 36, 220);
    st.setX(wx + 700);
    this.tweens.add({ targets: st, x: wx, duration: 650, ease: 'Cubic.easeOut' });

    // water + bubbles (live)
    let boil = 0.6;
    const bubbles: { u: number; v: number; r: number; t: number; life: number }[] = [];
    let swirl = 0;
    this.stepUpdate = (dt) => {
      if (Math.random() < dt * 18 * boil) {
        const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * 0.85;
        bubbles.push({ u: Math.cos(a) * d, v: Math.sin(a) * d, r: 3 + Math.random() * 6, t: 0, life: 0.5 + Math.random() * 0.6 });
      }
      water.clear();
      water.fillStyle(0xa9d3dc, 1).fillEllipse(0, 0, wrx * 2, wry * 2);
      water.fillStyle(0xd3edf2, 1).fillEllipse(-wrx * 0.1, -wry * 0.15, wrx * 1.5, wry * 1.2);
      over.clear();
      over.fillStyle(0xb9e0e8, 0.45).fillEllipse(0, 0, wrx * 2, wry * 2);
      over.lineStyle(2, 0xffffff, 0.5);
      for (let i = 0; i < 3; i++) {
        const a = swirl + i * 2.1;
        over.beginPath(); over.arc(0, 0, wrx * (0.3 + i * 0.2), a, a + 1.2); over.strokePath();
      }
      for (let i = bubbles.length - 1; i >= 0; i--) {
        const b = bubbles[i];
        b.t += dt;
        if (b.t > b.life) { bubbles.splice(i, 1); continue; }
        const k = b.t / b.life;
        over.lineStyle(2, 0xffffff, 0.8 * (1 - k)).strokeCircle(b.u * wrx, b.v * wry, b.r * (0.6 + k));
        over.fillStyle(0xffffff, 0.35 * (1 - k)).fillCircle(b.u * wrx - b.r * 0.3, b.v * wry - b.r * 0.3, b.r * 0.35);
      }
      for (const it of items) {
        if (it.scooped) continue;
        it.img.x = wx + it.u * wrx;
        it.img.y = wy + it.v * wry + (it.floating ? Math.sin(this.time.now / 300 + it.u * 5) * 2.5 - 6 : 8);
      }
    };

    // row of dumplings on a strip of board
    const rowY = this.T + this.bh * 0.86;
    this.tweens.add({ targets: this.bc, y: rowY, scaleX: 1.1, scaleY: 0.5, alpha: 0, duration: 500, ease: 'Cubic.easeIn' });
    const strip = this.add.image(W / 2, rowY + 8, 'pelmeni.board').setDisplaySize(680, 150).setDepth(18).setAlpha(0);
    this.tweens.add({ targets: strip, alpha: 1, duration: 400 });
    const rs = 0.74;
    const row = this.dumplings.map((d, i) => {
      const from = this.world(d.lx, d.ly);
      const img = this.add.image(from.x, from.y, dKey('done', this.kind)).setScale(this.bc.scaleX).setDepth(40);
      const x = 100 + i * 104;
      this.tweens.add({ targets: img, x, y: rowY, scale: rs, duration: 520, delay: 200 + i * 50, ease: 'Cubic.easeInOut' });
      return { img, lucky: d.lucky, x, y: rowY };
    });
    this.time.delayedCall(800, () => this.bc.destroy());

    const items: PotItem[] = [];
    const publish = () => {
      this.info = {
        potX: wx, potY: wy, potR: wrx,
        row: row.filter((r) => r.img.input?.enabled).map((r) => ({ x: r.x, y: r.y })),
        pot: items.map((it) => ({ x: wx + it.u * wrx, y: wy + it.v * wry, floating: it.floating, scooped: it.scooped })),
      };
    };
    this.time.delayedCall(1000, () => {
      this.say('drop');
      this.busy = false;
      for (const r of row) {
        r.img.setInteractive({ useHandCursor: true });
        makeDraggable(this, r.img, {
          liftY: 30,
          onPick: () => this.sfx('tap'),
          onDrop: (x, y) => {
            if (((x - wx) / (wrx * 1.25)) ** 2 + ((y - wy) / (wry * 2.6)) ** 2 > 1) return false;
            r.img.disableInteractive();
            const a = Math.random() * Math.PI * 2, d = 0.25 + Math.random() * 0.4;
            const it: PotItem = { img: r.img, u: Math.cos(a) * d, v: Math.sin(a) * d * 0.8, floating: false, scooped: true, lucky: r.lucky };
            items.push(it);
            this.tweens.add({
              targets: r.img, x: wx + it.u * wrx, y: wy + it.v * wry, scale: 0.4, duration: 220, ease: 'Cubic.easeIn', onComplete: () => {
                r.img.setDepth(31).setTint(0xcfe4ea).setAlpha(0.85);
                it.scooped = false;
                this.sfx('drop', { volume: 0.55 });
                this.sfx('gulp', { volume: 0.3, pitch: 1.3 });
                this.juice.puff(r.img.x, wy - 6, 0xffffff, 8);
                boil = 0.25;
                this.tweens.add({ targets: { v: 0 }, v: 1, duration: 900, onComplete: () => { boil = 0.6; } });
                publish();
                if (items.length === COUNT && items.every((q) => !q.scooped)) this.time.delayedCall(500, () => stirPot());
              },
            });
            return true;
          },
        });
      }
      publish();
    });

    const stirPot = () => {
      this.setStep(6, 'stir');
      this.say('stir');
      this.tweens.add({ targets: strip, alpha: 0, duration: 400, onComplete: () => strip.destroy() });
      this.info = { ...this.info, stirX: wx, stirY: wy, stirR: wrx * 0.6 };
      let done = false;
      const off = stir(this, wx, wy, wrx * 1.3, (turns, d) => {
        if (done) return;
        swirl += d * Math.PI * 2;
        const a = d * Math.PI * 2;
        for (const it of items) {
          const u = it.u * Math.cos(a) - it.v * Math.sin(a), v = it.u * Math.sin(a) + it.v * Math.cos(a);
          it.u = u; it.v = v;
        }
        if (Math.random() < 0.15) this.sfx('stir', { volume: 0.4 });
        if (turns >= 1) { done = true; off(); this.sfx('chime', { volume: 0.4 }); waitFloat(); }
      });
    };

    const plateY = this.T + this.bh * 0.84;
    const plate = this.add.image(W / 2, plateY + 500, 'pelmeni.plate').setScale(1.12 * this.sc).setDepth(45);
    const spots: [number, number][] = [[-96, -12], [0, -24], [96, -12], [-50, 20], [50, 20], [0, 4]].map(([x, y]) => [x * this.sc, y * this.sc] as [number, number]);
    const onPlate: { img: Phaser.GameObjects.Image; lucky: boolean; x: number; y: number }[] = [];

    const waitFloat = () => {
      this.setStep(6, 'wait');
      this.say('wait');
      boil = 1;
      this.tweens.add({ targets: plate, y: plateY, duration: 600, ease: 'Back.easeOut' });
      items.forEach((it, i) => this.time.delayedCall(1200 + i * 650, () => {
        it.floating = true;
        it.img.setDepth(33).clearTint().setAlpha(1);
        this.tweens.add({ targets: it.img, scale: 0.5, duration: 300, ease: 'Back.easeOut' });
        this.sfx('gulp', { volume: 0.35, pitch: 1.5 });
        this.juice.puff(it.img.x, it.img.y - 10, 0xffffff, 4);
        if (i === 0) { this.setStep(6, 'scoop'); this.say('scoop'); }
        publish();
      }));
    };

    let scooping = false;
    this.taps.set((x, y) => {
      if (this.sub !== 'scoop' && this.sub !== 'wait') return;
      let best: PotItem | null = null, bd = 60;
      for (const it of items) {
        if (it.scooped) continue;
        const d = Math.hypot(it.img.x - x, it.img.y - y);
        if (d < bd) { bd = d; best = it; }
      }
      if (!best) return;
      if (!best.floating) { this.say('notYet'); this.juice.wobble(best.img, 8); this.sfx('wrong', { volume: 0.3 }); return; }
      if (scooping) return;
      scooping = true;
      best.scooped = true;
      const it = best;
      const sk = this.add.image(it.img.x + 90, it.img.y + 6, 'pelmeni.skimmer').setDepth(37).setScale(0.8).setAngle(-8);
      this.sfx('scrape', { volume: 0.3, pitch: 1.6 });
      const spot = spots[onPlate.length];
      const tx = W / 2 + spot[0], ty = plateY + spot[1] - 6;
      it.img.setDepth(38);
      this.juice.arcTo(it.img, tx, ty, 160, 520, () => {
        it.img.setDepth(46 + onPlate.length * 0.1 + (spot[1] + 30) / 100);
        this.sfx('thud', { volume: 0.35, pitch: 1.4 });
        this.juice.squash(it.img, 0.06);
        onPlate.push({ img: it.img, lucky: it.lucky, x: tx, y: ty });
        publish();
        if (onPlate.length === COUNT) { offUpdateSoon(); this.time.delayedCall(500, () => toppings()); }
      });
      this.tweens.add({ targets: it.img, scale: 0.72 * this.sc, duration: 520 });
      this.juice.arcTo(sk, tx + 70, ty + 6, 160, 520, () => {
        this.tweens.add({ targets: sk, alpha: 0, x: '+=60', duration: 220, onComplete: () => sk.destroy() });
        scooping = false;
      });
      this.time.delayedCall(80, () => this.juice.puff(x, y - 4, 0xffffff, 5));
    });

    const offUpdateSoon = () => { boil = 0.35; st.frequency = 320; };

    const toppings = () => {
      this.setStep(6, 'cream');
      this.say('cream');
      const jx = W - 96, jy = plateY - 4;
      const jar = this.add.image(jx, jy + 300, 'pelmeni.cream').setDepth(60);
      this.tweens.add({ targets: jar, y: jy, duration: 500, ease: 'Back.easeOut' });
      this.info = { ...this.info, jarX: jx, jarY: jy };
      this.taps.set((x, y) => {
        if (Math.hypot(x - jx, y - jy) > 90) return;
        this.taps.set(undefined);
        this.juice.pop(jar, 0.1);
        this.sfx('squish', { volume: 0.5 });
        const dol = this.add.image(jx - 20, jy - 40, 'pelmeni.dollop').setDepth(60).setScale(0.4);
        this.tweens.add({ targets: dol, scale: 1.25 * this.sc, duration: 500 });
        this.juice.arcTo(dol, W / 2 + 4, plateY - 44 * this.sc, 120, 500, () => {
          this.juice.squash(dol, 0.08);
          this.sfx('splat', { volume: 0.35 });
          this.tweens.add({ targets: jar, y: jy + 300, duration: 400, ease: 'Cubic.easeIn', delay: 200, onComplete: () => jar.destroy() });
          this.time.delayedCall(400, () => (this.kind === 'pelmeni' ? dill() : sugar()));
        });
      });
    };

    const sprinkle = (key: string, onDone: () => void) => {
      const sx = 96, sy = plateY - 4;
      const src = this.add.image(sx, sy + 300, key).setDepth(60);
      this.tweens.add({ targets: src, y: sy, duration: 500, ease: 'Back.easeOut' });
      this.juice.sway(src, 4, 1500);
      this.info = { ...this.info, srcX: sx, srcY: sy };
      this.taps.set((x, y) => {
        if (Math.hypot(x - sx, y - sy) > 90) return;
        this.taps.set(undefined);
        this.sfx(key === 'pelmeni.dill' ? 'paper' : 'pour', { volume: 0.4 });
        this.juice.pop(src, 0.1);
        for (let i = 0; i < 16; i++) {
          const b = key === 'pelmeni.dill'
            ? this.add.image(sx, sy - 30, 'pelmeni.dillbit').setDepth(70).setAngle(Math.random() * 360)
            : this.add.image(sx, sy - 30, 'dot').setTint(0xffffff).setScale(0.22).setDepth(70);
          const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random());
          this.juice.arcTo(b, W / 2 + Math.cos(a) * d * 150 * this.sc, plateY - 10 + Math.sin(a) * d * 44 * this.sc, 80 + Math.random() * 60, 420 + i * 25);
        }
        this.tweens.add({ targets: src, y: sy + 300, delay: 700, duration: 400, ease: 'Cubic.easeIn', onComplete: () => src.destroy() });
        this.time.delayedCall(1100, onDone);
      });
    };
    const dill = () => { this.setStep(6, 'dill'); this.say('dill'); sprinkle('pelmeni.dill', finish); };
    const sugar = () => { this.setStep(6, 'sugar'); this.say('sugar'); sprinkle('pelmeni.sugar', finish); };

    const finish = () => {
      if (!this.luckyRun || !onPlate.some((p) => p.lucky)) { serve(false); return; }
      this.setStep(6, 'find');
      this.say(this.kind === 'pelmeni' ? 'find' : 'findVareniki');
      this.info = { ...this.info, plate: onPlate.map((p) => ({ x: p.x, y: p.y })) };
      const checked = new Set<number>();
      this.taps.set((x, y) => {
        let bi = -1, bd = 52;
        onPlate.forEach((p, i) => { const d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; bi = i; } });
        if (bi < 0) return;
        const p = onPlate[bi];
        this.tweens.add({ targets: p.img, y: p.y - 18, duration: 160, yoyo: true, ease: 'Sine.easeOut' });
        if (!p.lucky) {
          if (!checked.has(bi)) { checked.add(bi); p.img.setTint(0xf0e6d6); }
          this.sfx('pop', { volume: 0.4, pitch: 0.9 });
          this.juice.puff(p.x, p.y - 10, 0xffffff, 4);
          this.setHint(this.tt('notThis'));
          return;
        }
        this.taps.set(undefined);
        const coin = this.add.image(p.x, p.y, 'pelmeni.coin').setDepth(90).setScale(0.3);
        this.tweens.add({ targets: coin, y: p.y - 110, scale: 1.3, angle: 360, duration: 700, ease: 'Back.easeOut' });
        this.juice.sparkle(p.x, p.y - 100, FOCAL.gold, 20);
        this.sfx('magic'); this.sfx('clink', { volume: 0.6 });
        this.say('found');
        this.time.delayedCall(1500, () => serve(true));
      });
    };

    const serve = (found: boolean) => {
      this.setStep(7);
      this.taps.set(undefined);
      if (!found) this.say('done');
      this.juice.sparkle(W / 2, plateY - 20, 0xffffff, 16);
      this.juice.sparkle(W / 2, plateY - 20, FOCAL.gold, 10);
      const plateSteam = steam(this, W / 2, plateY - 20, 160, 95, 260);
      this.time.delayedCall(2500, () => plateSteam.stop());
      this.sfx('sparkle');
      this.time.delayedCall(1200, () => this.complete({ quality: this.quality() }, { servedOn: dayKey(), kind: this.kind, lucky: found }));
    };
  }

  private quality(): number {
    const q = Phaser.Math.Clamp(1 - 0.06 * this.wrongs, 0.4, 1);
    this.info = { ...this.info, quality: q, wrongs: this.wrongs };
    return q;
  }
}
