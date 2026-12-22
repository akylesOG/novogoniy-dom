import Phaser from 'phaser';
import { ChoreScene } from '../../core/ChoreScene';
import { audio } from '../../core/audio';
import { dayKey } from '../../core/clock';
import { makeDraggable, stir, swipe } from '../../core/input';
import { store } from '../../core/save';
import { FOCAL, H, W, lerpColor } from '../../core/style';
import { pill, type Pill } from '../../core/ui';
import { addKitchen } from '../_shared/kitchen';
import { addLampGlow, applyCinematicLook } from '../../core/look';
import { BOWL, drawBlob, drawSheet, newBadge, newTag, steam, tapRouter } from '../pelmeni/kit';
import { DOUGH_RAW, bakeColor, cookieKey, cutterKey, paintDeco, paintFinished, paintPryanikiArt } from './art';
import {
  COLOR_ICING_RUN, SHAPES, cuttersFor, enc, inside, simplify, type Cookie, type P, type ShapeId,
} from './shapes';

/**
 * ПРЯНИКИ — mix (drag honey, flour, egg, spices into the bowl, stir) → roll → cut three cookies with tin cutters →
 * bake (drag the tray into the oven, take it out when golden) → decorate with icing (draw / tap), sprinkles and
 * silver dragées. The decorated cookies are saved compactly and hang in the hub's kitchen window until the daily
 * reset. Replays unlock cutters (snowflake, bell, matryoshka, rocket) and coloured icing. See README.md.
 */

const NCOOK = 3;
const SHEET = { rx: 250, ry: 172 };
/** Cutter radius on the board (board-local units). Cutter textures are drawn at R = 72. */
const CR = 72;
/** Icing is piped 56 units above the finger so the line isn't hidden under it. */
const TIP = 56;
const SPOTS: [number, number][] = [[-158, 10], [0, -10], [158, 10]];
/** Max numbers stored per cookie (keeps the save small). */
const MAX_NUMS = 1500;

type Tool = { kind: 'icing'; color: number } | { kind: 'spr' } | { kind: 'drg' };

const tintFor = (p: number): number => {
  const a = DOUGH_RAW, b = bakeColor(p);
  const ch = (s: number) => Math.min(255, Math.round((255 * ((b >> s) & 255)) / Math.max(1, (a >> s) & 255)));
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
};

export default class PryanikiScene extends ChoreScene {
  constructor() { super('pryaniki'); }

  private T = 0;
  private bh = 0;
  private sc = 1;
  private runNo = 0;
  private step = 0;
  private sub = '';
  private busy = false;
  private info: Record<string, unknown> = {};
  private hint = '';
  private wrongs = 0;
  private bake = 0;
  private taps!: { set(fn?: (x: number, y: number) => void): void };
  private stepUpdate?: (dt: number) => void;
  private bc!: Phaser.GameObjects.Container;
  private cuts: { id: ShapeId; lx: number; ly: number; img: Phaser.GameObjects.Image }[] = [];
  private cookies: Cookie[] = [];

  protected build(): void {
    audio.playMusic('kitchen');
    const k = addKitchen(this);
    this.T = k.tableY;
    this.bh = H * 0.9 - this.T;
    this.sc = Phaser.Math.Clamp(this.bh / 560, 1, 1.15);
    this.wrongs = 0; this.cuts = []; this.cookies = []; this.bake = 0; this.stepUpdate = undefined; this.busy = false; this.info = {};
    paintPryanikiArt(this);
    this.runNo = store.chore('pryaniki').timesDone;
    this.taps = tapRouter(this, this.rows);
    addLampGlow(this, W / 2, this.T - 40, 0xffa646, 700, { depth: 900, alpha: 0.2 });
    applyCinematicLook(this, { grain: 0.2 });
    const w = window as unknown as Record<string, unknown>;
    w.__pryaniki = () => ({ step: this.step, sub: this.sub, busy: this.busy, runNo: this.runNo, bake: this.bake, ...this.info });

    // "Новое!" for everything this run unlocks
    const news: string[] = cuttersFor(this.runNo).filter((c) => c.isNew).map((c) => this.tt('newCutter', { name: this.tt(`c_${c.id}`) }));
    if (this.runNo === COLOR_ICING_RUN) news.push(this.tt('newColors'));
    news.forEach((txt, i) => this.time.delayedCall(600 + i * 3400, () => newBadge(this, W / 2, this.rows.top + 262, txt, 2800)));
    this.info.news = news.length;
    this.startMix();
  }

  update(_t: number, dt: number): void { this.stepUpdate?.(dt / 1000); }

  // ───────────────────────── helpers ─────────────────────────
  private setStep(n: number, sub = ''): void {
    this.step = n; this.sub = sub;
    (window as unknown as Record<string, unknown>).__pryanikiStep = n;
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

  // ───────────────────────── 1. mix ─────────────────────────
  private startMix(): void {
    this.setStep(1, 'add');
    this.say('mix');
    const bs = 1.2 * this.sc;
    const bx = W / 2, by = this.T + this.bh * 0.34;
    const bowl = [
      this.shadow(bx, by + 128 * bs, 270 * bs, 40 * bs, 9),
      this.add.image(bx, by, 'pryaniki.bowlBack').setOrigin(0.5, BOWL.rimY / BOWL.h).setScale(bs).setDepth(10),
    ];
    const layers = this.add.graphics({ x: bx, y: by }).setDepth(11).setScale(bs);
    const dough = this.add.graphics({ x: bx, y: by - 6 * bs }).setDepth(11.5).setScale(bs).setAlpha(0);
    const front = this.add.image(bx, by, 'pryaniki.bowlFront').setOrigin(0.5, BOWL.rimY / BOWL.h).setScale(bs).setDepth(12);
    bowl.push(front);
    for (const o of [...bowl, layers, dough]) { o.y += 500; this.tweens.add({ targets: o, y: o.y - 500, duration: 600, ease: 'Back.easeOut' }); }

    const blobs: { col: number; x: number; y: number; rx: number; ry: number; a?: number }[] = [];
    const redraw = () => {
      layers.clear();
      for (const b of blobs) {
        layers.fillStyle(lerpColor(b.col, 0x000000, 0.12), b.a ?? 1).fillEllipse(b.x, b.y + 3, b.rx * 2, b.ry * 2);
        layers.fillStyle(b.col, b.a ?? 1).fillEllipse(b.x, b.y, b.rx * 2, b.ry * 2);
      }
    };
    const rowY = this.T + this.bh * 0.83;
    const defs: { key: string; x: number; add: () => void; tilt: number }[] = [
      { key: 'flour', x: 104, tilt: 110, add: () => { blobs.push({ col: 0xfbf7ee, x: -10, y: 0, rx: 92, ry: 26 }, { col: 0xffffff, x: -16, y: -10, rx: 50, ry: 16 }); this.juice.puff(bx, by - 30, 0xffffff, 14); this.sfx('pour', { volume: 0.4, pitch: 1.3 }); } },
      { key: 'honey', x: 266, tilt: 120, add: () => { blobs.push({ col: 0xe9a23b, x: 30, y: 2, rx: 46, ry: 14 }, { col: 0xf6c25a, x: 24, y: -1, rx: 24, ry: 6 }); this.sfx('pour', { volume: 0.4, pitch: 0.7 }); } },
      { key: 'egg', x: 446, tilt: 0, add: () => { blobs.push({ col: 0xfffaf0, x: -44, y: 6, rx: 30, ry: 14 }, { col: 0xf7c13a, x: -44, y: 3, rx: 13, ry: 9 }); this.sfx('crunch', { volume: 0.6 }); } },
      { key: 'spice', x: 610, tilt: 70, add: () => {
        for (let i = 0; i < 14; i++) blobs.push({ col: i % 3 ? 0x8a4a22 : 0x5e3417, x: -70 + Math.random() * 140, y: -10 + Math.random() * 20, rx: 4, ry: 3 });
        this.juice.puff(bx, by - 30, 0x9a5a2a, 10); this.sfx('sparkle', { volume: 0.35 });
      } },
    ];
    let added = 0;
    const items = defs.map((d) => {
      const sh = this.shadow(d.x, rowY + 60, 100, 22, 14);
      const img = this.add.image(d.x, rowY + 300, `pryaniki.${d.key}`).setDepth(15);
      this.tweens.add({ targets: img, y: rowY, duration: 520, delay: 300, ease: 'Back.easeOut' });
      return { d, img, sh, done: false };
    });
    const publish = () => {
      this.info = { ...this.info, bowlX: bx, bowlY: by, items: items.filter((i) => !i.done).map((i) => ({ key: i.d.key, x: i.d.x, y: rowY })) };
    };
    this.time.delayedCall(850, () => publish());
    for (const it of items) {
      this.time.delayedCall(850, () => makeDraggable(this, it.img, {
        liftY: 40,
        onPick: () => this.sfx('tap'),
        onDrop: (x, y) => {
          if (it.done) return true;
          if (Math.hypot(x - bx, y - by) > 190) return false;
          it.done = true;
          it.img.disableInteractive();
          this.tweens.add({ targets: it.sh, alpha: 0, duration: 300 });
          this.tweens.add({
            targets: it.img, x: bx + 60, y: by - 120, angle: -it.d.tilt * 0.4, duration: 260, ease: 'Cubic.easeOut', onComplete: () => {
              this.tweens.add({ targets: it.img, angle: -it.d.tilt, duration: 240 });
              if (it.d.key === 'honey') this.honeyStream(bx + 10, by - 80, by - 10);
              this.time.delayedCall(260, () => {
                it.d.add(); redraw();
                this.juice.squash(front, 0.04);
                this.tweens.add({ targets: it.img, alpha: 0, y: '-=40', duration: 300, delay: 300, onComplete: () => it.img.destroy() });
                added++;
                publish();
                if (added === 1) this.say('mixMore');
                if (added === defs.length) this.time.delayedCall(700, () => stirStep());
              });
            },
          });
          return true;
        },
      }));
    }

    const stirStep = () => {
      this.setStep(1, 'stir');
      this.say('stir');
      const spoon = this.add.image(bx, by - 40, 'pryaniki.spoon').setOrigin(0.17, 0.5).setDepth(11.8).setScale(this.sc).setAlpha(0);
      this.tweens.add({ targets: spoon, alpha: 1, duration: 300 });
      let p = 0, rot = 0, last = 0;
      this.info = { ...this.info, stirX: bx, stirY: by, stirR: 80 * bs };
      const off = stir(this, bx, by, 240, (_t, d) => {
        if (p >= 1) return;
        rot += d * Math.PI * 2;
        p = Math.min(1, p + d / 2.5);
        spoon.setPosition(bx + Math.cos(rot) * 60 * bs, by - 10 + Math.sin(rot) * 18 * bs).setAngle(-30 + Math.sin(rot) * 12);
        for (const b of blobs) { b.a = 1 - p; const c = Math.cos(d * 6), s = Math.sin(d * 6); const x = b.x * c - b.y * 3 * s; b.y = (b.x * s + b.y * 3 * c) / 3; b.x = x; }
        redraw();
        dough.setAlpha(Math.min(1, p * 1.6));
        drawBlob(dough, 70 + p * 22, 40 + p * 8, 1 - p, rot, lerpColor(0xf0d6a6, DOUGH_RAW, p), 0);
        const now = this.time.now;
        if (now - last > 260) { last = now; this.sfx('stir', { volume: 0.5 }); }
        if (p >= 1) {
          off();
          this.say('stirDone');
          this.sfx('chime', { volume: 0.6 });
          this.juice.sparkle(bx, by - 20, FOCAL.gold, 14);
          this.busy = true;
          this.tweens.add({ targets: spoon, alpha: 0, x: '+=200', duration: 400, onComplete: () => spoon.destroy() });
          this.time.delayedCall(1000, () => {
            layers.destroy();
            for (const o of bowl) this.tweens.add({ targets: o, x: '-=620', duration: 600, ease: 'Cubic.easeIn', onComplete: () => o.destroy() });
            this.startRoll(dough);
          });
        }
      });
    };
  }

  private honeyStream(x: number, y0: number, y1: number): void {
    const g = this.add.graphics().setDepth(11.6);
    const st = { k: 0 };
    this.tweens.add({
      targets: st, k: 1, duration: 900, yoyo: true, hold: 200, onUpdate: () => {
        g.clear();
        g.lineStyle(9 * st.k + 1, 0xe9a23b, 0.95).lineBetween(x, y0, x + 4, y0 + (y1 - y0) * Math.min(1, st.k * 1.5));
        g.lineStyle(3 * st.k, 0xf6c25a, 0.9).lineBetween(x - 2, y0, x + 2, y0 + (y1 - y0) * Math.min(1, st.k * 1.5));
      }, onComplete: () => g.destroy(),
    });
  }

  // ───────────────────────── 2. roll ─────────────────────────
  private startRoll(ball: Phaser.GameObjects.Graphics): void {
    this.setStep(2);
    const cy = this.T + this.bh * 0.42;
    this.bc = this.add.container(W / 2, cy + 650).setDepth(10).setScale(this.sc);
    const board = this.add.image(0, 0, 'pryaniki.board');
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
      const redraw = () => drawSheet(sheet, 92 + (SHEET.rx - 92) * p, 64 + (SHEET.ry - 64) * p, DOUGH_RAW, 5);
      redraw();
      const pin = this.add.image(0, -10, 'pryaniki.pin').setAngle(3);
      this.bc.add(pin);
      pin.setAlpha(0).y -= 60;
      this.tweens.add({ targets: pin, alpha: 1, y: -10, duration: 380, ease: 'Back.easeOut' });
      const hh = 150 * this.sc;
      this.info = { boardX: W / 2, boardY: cy, top: cy - hh, bottom: cy + hh, p: 0 };
      const off = swipe(this, { x: 20, y: cy - 240 * this.sc, w: W - 40, h: 480 * this.sc }, (seg) => {
        if (p >= 1) return;
        const l = this.local(seg.x1, seg.y1);
        pin.y = Phaser.Math.Clamp(l.y, -170, 170);
        pin.x = Phaser.Math.Clamp(l.x * 0.25, -40, 40);
        p = Math.min(1, p + (Math.abs(seg.dy) + Math.abs(seg.dx) * 0.3) / (2400 * this.sc));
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

  // ───────────────────────── 3. cut with cutters ─────────────────────────
  private startCut(): void {
    this.setStep(3);
    const bs = 0.86 * this.sc;
    this.tweens.add({ targets: this.bc, y: this.T + this.bh * 0.34, scaleX: bs, scaleY: bs, duration: 450, ease: 'Cubic.easeInOut' });
    const cutsG = this.bc.getData('cuts') as Phaser.GameObjects.Graphics;
    const list = cuttersFor(this.runNo);
    const perRow = list.length > 5 ? Math.ceil(list.length / 2) : list.length;
    const y1 = this.T + this.bh * (list.length > 5 ? 0.79 : 0.84), y2 = this.T + this.bh * 0.93;
    const isc = 0.56;
    const icons = list.map((c, i) => {
      const row = Math.floor(i / perRow), n = row ? list.length - perRow : perRow, col = i - row * perRow;
      const x = W / 2 + (col - (n - 1) / 2) * Math.min(128, 660 / n), y = row ? y2 : y1;
      const img = this.add.image(x, y + 300, cutterKey(this, c.id)).setScale(isc).setDepth(40);
      this.tweens.add({ targets: img, y, duration: 450, delay: 250 + i * 50, ease: 'Back.easeOut' });
      let tag: Phaser.GameObjects.Container | undefined;
      if (c.isNew) { tag = newTag(this, x + 30, y - 46, this.tt('newTag')); tag.setAlpha(0); this.tweens.add({ targets: tag, alpha: 1, delay: 800, duration: 300 }); }
      return { id: c.id, x, y, img, tag };
    });
    const publish = () => {
      const free = SPOTS.filter(([x, y]) => this.cuts.every((c) => Math.hypot(c.lx - x, c.ly - y) >= CR * 1.9));
      this.info = { cutters: icons.map((i) => ({ id: i.id, x: i.x, y: i.y })), spots: free.map(([x, y]) => this.world(x, y)), cut: this.cuts.length, lift: 70 };
    };
    this.time.delayedCall(500, () => { this.busy = false; this.say('cut'); publish(); });

    let drag: { id: ShapeId; ghost: Phaser.GameObjects.Image; home: { x: number; y: number } } | null = null;
    let pressing = false;
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (this.step !== 3 || this.busy || pressing || drag) return;
      const hit = icons.find((i) => Math.hypot(i.x - p.x, i.y - p.y) < 56);
      if (!hit) return;
      this.sfx('clink', { volume: 0.4 });
      this.juice.pop(hit.img, 0.15);
      const ghost = this.add.image(p.x, p.y - 70, cutterKey(this, hit.id)).setDepth(900).setScale(isc);
      this.tweens.add({ targets: ghost, scale: this.bc.scaleX * 1.05, duration: 160 });
      drag = { id: hit.id, ghost, home: { x: hit.x, y: hit.y } };
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!drag || !p.isDown) return;
      drag.ghost.setPosition(p.x, p.y - 70);
    });
    this.input.on('pointerup', () => {
      if (!drag) return;
      const d = drag;
      drag = null;
      const l = this.local(d.ghost.x, d.ghost.y);
      const ok = (l.x / (SHEET.rx - CR * 0.85)) ** 2 + (l.y / (SHEET.ry - CR * 0.85)) ** 2 <= 1;
      const overlap = this.cuts.some((c) => Math.hypot(c.lx - l.x, c.ly - l.y) < CR * 1.9);
      if (!ok || overlap) {
        if (overlap) { this.say('cutOverlap'); this.nudge(d.ghost); }
        else if (Math.abs(l.x) < 320 && Math.abs(l.y) < 230) { this.say('cutOff'); this.nudge(d.ghost, false); }
        this.tweens.add({ targets: d.ghost, x: d.home.x, y: d.home.y, scale: isc, alpha: 0, duration: 380, ease: 'Cubic.easeIn', onComplete: () => d.ghost.destroy() });
        return;
      }
      pressing = true;
      const s = this.bc.scaleX;
      this.tweens.add({
        targets: d.ghost, scale: s * 0.94, duration: 110, yoyo: true, onComplete: () => {
          const pts = SHAPES[d.id];
          cutsG.lineStyle(6, 0x8f6232, 1);
          cutsG.beginPath();
          pts.forEach(([x, y], i) => (i ? cutsG.lineTo(l.x + x * CR, l.y + y * CR) : cutsG.moveTo(l.x + x * CR, l.y + y * CR)));
          cutsG.closePath(); cutsG.strokePath();
          const img = this.add.image(l.x, l.y, cookieKey(this, d.id, 0)).setScale(CR / 160);
          this.bc.add(img);
          this.cuts.push({ id: d.id, lx: l.x, ly: l.y, img });
          this.sfx('thud', { volume: 0.5, pitch: 1.3 });
          this.sfx('pop', { volume: 0.45 });
          this.juice.puff(d.ghost.x, d.ghost.y + 30, 0xffffff, 6);
          this.juice.pop(img, 0.1);
          this.tweens.add({ targets: d.ghost, x: d.home.x, y: d.home.y, scale: isc, alpha: 0, duration: 380, ease: 'Cubic.easeIn', onComplete: () => d.ghost.destroy() });
          pressing = false;
          publish();
          const left = NCOOK - this.cuts.length;
          if (left > 0) { this.say('cutLeft', { n: left }); return; }
          this.busy = true;
          for (const ic of icons) {
            ic.tag?.destroy();
            this.tweens.add({ targets: ic.img, y: '+=400', duration: 450, delay: 300, ease: 'Cubic.easeIn', onComplete: () => ic.img.destroy() });
          }
          this.time.delayedCall(500, () => this.startBake());
        },
      });
    });
  }

  // ───────────────────────── 4. bake ─────────────────────────
  private startBake(): void {
    this.setStep(4, 'tray');
    const sheet = this.bc.getData('sheet') as Phaser.GameObjects.Graphics;
    const cutsG = this.bc.getData('cuts') as Phaser.GameObjects.Graphics;
    this.tweens.add({ targets: [sheet, cutsG], alpha: 0, y: -40, duration: 500 });
    this.sfx('peel', { volume: 0.5 });

    const so = 0.95 * this.sc;
    const ox = W / 2, oy = this.T + this.bh * 0.33;
    const oven = this.add.image(ox, oy, 'pryaniki.oven').setScale(so).setDepth(20);
    const hingeY = oy + (380 - 200) * so;
    const door = this.add.image(ox, hingeY, 'pryaniki.ovenDoor').setOrigin(0.5, 1).setScale(so).setDepth(21);
    const winY = hingeY - 119 * so, winW = 300 * so, winH = 122 * so;
    const glare = this.add.image(ox, winY, 'pryaniki.glare').setScale(so).setDepth(23);
    const glow = this.add.image(ox, winY, 'glow').setTint(0xff9a3c).setBlendMode('ADD').setScale(winW / 90, winH / 90).setAlpha(0).setDepth(24);
    const ovenParts = [oven, door, glare, glow];
    for (const o of ovenParts) { o.x += 700; this.tweens.add({ targets: o, x: '-=700', duration: 650, ease: 'Cubic.easeOut' }); }

    // tray with the raw cookies
    const ty = this.T + this.bh * 0.86, ts = 0.9 * this.sc;
    const tray = this.add.container(W / 2, ty + 300).setDepth(30).setScale(ts);
    tray.add(this.add.image(0, 0, 'pryaniki.tray'));
    const onTray = this.cuts.map((c, i) => {
      const img = this.add.image((i - 1) * 140, -6, cookieKey(this, c.id, 0)).setScale(0.36);
      tray.add(img);
      return img;
    });
    this.tweens.add({ targets: this.cuts.map((c) => c.img), alpha: 0, duration: 400 });
    this.tweens.add({ targets: tray, y: ty, duration: 600, delay: 300, ease: 'Back.easeOut' });
    tray.setSize(470, 156);
    this.time.delayedCall(800, () => { this.bc.destroy(); });

    this.time.delayedCall(950, () => {
      this.busy = false;
      this.say('tray');
      this.info = { trayX: W / 2, trayY: ty, ovenX: ox, ovenY: winY };
      tray.setInteractive({ useHandCursor: true });
      makeDraggable(this, tray, {
        liftY: 20,
        onPick: () => this.sfx('clink', { volume: 0.4 }),
        onDrop: (x, y) => {
          if (Math.abs(x - ox) > 260 * so || Math.abs(y - winY) > 190 * so) return false;
          tray.disableInteractive();
          this.busy = true;
          this.sfx('lid', { volume: 0.5 });
          this.tweens.add({
            targets: door, scaleY: -0.3 * so, duration: 300, ease: 'Cubic.easeOut', onComplete: () => {
              this.tweens.add({
                targets: tray, x: ox, y: oy + 70 * so, scaleX: ts * 0.7, scaleY: ts * 0.5, duration: 380, ease: 'Cubic.easeIn', onComplete: () => {
                  tray.setVisible(false);
                  this.tweens.add({ targets: door, scaleY: so, duration: 320, ease: 'Bounce.easeOut', onComplete: () => { this.sfx('thud', { volume: 0.4 }); bakeLoop(); } });
                },
              });
            },
          });
          return true;
        },
      });
    });

    // cookies seen through the window
    const inside: Phaser.GameObjects.Image[] = this.cuts.map((c, i) =>
      this.add.image(ox + (i - 1) * winW * 0.3, winY + winH * 0.1, cookieKey(this, c.id, 0)).setScale(0.2 * so).setDepth(22).setVisible(false));

    const bakeLoop = () => {
      this.setStep(4, 'bake');
      this.busy = false;
      this.say('baking');
      inside.forEach((i) => i.setVisible(true));
      glow.setAlpha(0.3);
      this.sfx('fire', { volume: 0.3 });
      let p = 0, golden = false, t = 0, took = false;
      this.stepUpdate = (dt) => {
        if (took) return;
        t += dt;
        p = Math.min(1.25, p + dt * (p < 1 ? 0.16 : 0.045));
        this.bake = p;
        const tint = tintFor(p);
        inside.forEach((i) => i.setTint(tint));
        glow.setAlpha(0.42 + 0.1 * Math.sin(t * 3) + 0.08 * Math.min(1, p));
        if (!golden && p >= 0.78) {
          golden = true;
          this.say('golden');
          this.sfx('ding', { volume: 0.6 });
          this.juice.sparkle(ox, winY, FOCAL.gold, 14);
          this.juice.pop(door, 0.03);
        }
      };
      this.info = { ...this.info, tapX: ox, tapY: winY };
      this.taps.set((x, y) => {
        if (took || Math.abs(x - ox) > 250 * so || Math.abs(y - oy) > 200 * so) return;
        if (p < 0.55) { this.say('early'); this.juice.wobble(door, 3); this.sfx('wrong', { volume: 0.3 }); return; }
        took = true;
        this.taps.set(undefined);
        takeOut(p);
      });
    };

    const takeOut = (p: number) => {
      this.setStep(4, 'out');
      this.busy = true;
      this.bake = p;
      this.sfx('lid', { volume: 0.5 });
      this.tweens.add({ targets: glow, alpha: 0, duration: 300 });
      this.tweens.add({
        targets: door, scaleY: -0.3 * so, duration: 300, ease: 'Cubic.easeOut', onComplete: () => {
          inside.forEach((i) => i.setVisible(false));
          onTray.forEach((img, i) => img.setTexture(cookieKey(this, this.cuts[i].id, p)));
          tray.setVisible(true).setPosition(ox, oy + 70 * so).setScale(ts * 0.7, ts * 0.5);
          this.tweens.add({ targets: tray, x: W / 2, y: ty, scaleX: ts, scaleY: ts, duration: 500, ease: 'Back.easeOut' });
          this.tweens.add({ targets: door, scaleY: so, duration: 320, delay: 400, ease: 'Bounce.easeOut' });
          const st = steam(this, W / 2, ty - 30, 360 * ts, 35, 120);
          this.time.delayedCall(1600, () => st.stop());
          this.time.delayedCall(3400, () => st.destroy());
          this.say(p >= 0.78 && p <= 1.05 ? 'perfect' : p < 0.78 ? 'pale' : 'dark');
          this.sfx('sparkle', { volume: 0.5 });
          this.time.delayedCall(1800, () => {
            for (const o of ovenParts) this.tweens.add({ targets: o, x: '+=720', duration: 600, ease: 'Cubic.easeIn', onComplete: () => o.destroy() });
            this.startDecorate(tray, onTray);
          });
        },
      });
    };
  }

  // ───────────────────────── 5. decorate ─────────────────────────
  private startDecorate(tray: Phaser.GameObjects.Container, onTray: Phaser.GameObjects.Image[]): void {
    this.setStep(5);
    const bakeLevel = Math.round(this.bake * 100);
    const dsc = Phaser.Math.Clamp(this.bh / 528, 1, 1.25);
    const R = 160 * dsc;
    const cx = W / 2, cy = this.T + this.bh * 0.37;
    const colors = this.runNo >= COLOR_ICING_RUN ? [0, 1, 2, 3] : [0];
    const toolsY = this.T + this.bh * 0.79;

    // tray shrinks to the bottom-left as a "to do" shelf; the cookie being decorated comes up big
    this.tweens.add({ targets: tray, alpha: 0, y: '+=200', duration: 500, ease: 'Cubic.easeIn', onComplete: () => tray.destroy() });
    void onTray;
    const shadowImg = this.add.ellipse(cx, cy + R * 0.95, R * 1.5, R * 0.22, 0x5e3b27, 0.16).setDepth(25);
    const cookieImg = this.add.image(cx, cy, cookieKey(this, this.cuts[0].id, this.bake)).setScale(dsc).setDepth(26);
    const ct = this.textures.exists('pryaniki.deco') ? this.textures.get('pryaniki.deco') as Phaser.Textures.CanvasTexture : this.textures.createCanvas('pryaniki.deco', 360, 360);
    cookieImg.setAlpha(0).setScale(dsc * 0.6);
    this.tweens.add({ targets: cookieImg, alpha: 1, scale: dsc, duration: 500, delay: 350, ease: 'Back.easeOut' });
    const decoImg = this.add.image(cx, cy, 'pryaniki.deco').setScale(dsc).setDepth(27);
    const bag = this.add.image(cx, cy, `pryaniki.bag.0`).setOrigin(16 / 130, 160 / 170).setDepth(950).setVisible(false);

    let idx = 0;
    let cur: Cookie = { s: this.cuts[0].id, b: bakeLevel, i: [], sp: [], d: [] };
    const history: ('i' | 'sp' | 'd' | 'f')[] = [];
    let dirty = true;
    let tool: Tool = { kind: 'icing', color: 0 };
    let fillArmed = false;
    const fillPrev: (number | undefined)[] = [];
    const size = () => cur.i.reduce((a, s) => a + s.length, 0) + cur.sp.length + cur.d.length;
    const repaint = () => {
      if (!ct) return;
      const c = ct.getContext();
      c.clearRect(0, 0, 360, 360);
      paintDeco(c, cur, 180, 180, 160);
      ct.refresh();
    };
    this.stepUpdate = () => { if (dirty) { dirty = false; repaint(); } };

    // tool buttons
    const toolDefs: { id: string; tool?: Tool; icon: string; scale: number }[] = [
      ...colors.map((c) => ({ id: `icing${c}`, tool: { kind: 'icing', color: c } as Tool, icon: `pryaniki.bag.${c}`, scale: 0.44 })),
      { id: 'spr', tool: { kind: 'spr' }, icon: 'pryaniki.sprJar', scale: 0.62 },
      { id: 'drg', tool: { kind: 'drg' }, icon: 'pryaniki.drgDish', scale: 0.62 },
      { id: 'fill', icon: '', scale: 1 },
      { id: 'undo', icon: '', scale: 1 },
    ];
    const n = toolDefs.length, gap = Math.min(110, 680 / n), BR = Math.min(42, gap / 2 - 3);
    const ring = this.add.graphics().setDepth(41);
    const btns = toolDefs.map((t, i) => {
      const x = W / 2 + (i - (n - 1) / 2) * gap;
      const g = this.add.graphics().setDepth(40);
      g.fillStyle(0x5e3b27, 0.25).fillCircle(x, toolsY + 4, BR);
      g.fillStyle(FOCAL.cream, 1).fillCircle(x, toolsY, BR);
      const objs: Phaser.GameObjects.GameObject[] = [g];
      if (t.id === 'fill') {
        // paint bucket: tilted tub with a handle and a drip
        g.lineStyle(4, 0x8a5a3c, 1).beginPath().arc(x, toolsY - 6, 15, Math.PI * 1.1, Math.PI * 1.9).strokePath();
        g.fillStyle(0x8a5a3c, 1).fillRoundedRect(x - 17, toolsY - 8, 34, 26, 5);
        g.fillStyle(0xe0505a, 1).fillEllipse(x, toolsY - 8, 34, 9);
        g.fillStyle(0xe0505a, 1).fillCircle(x + 20, toolsY + 14, 4);
        objs.push(this.add.text(x, toolsY + BR + 12, this.tt('fill'), { fontFamily: 'Nunito, sans-serif', fontSize: '20px', fontStyle: 'bold', color: '#fff6e6', stroke: '#5e3b27', strokeThickness: 4 }).setOrigin(0.5).setDepth(42));
      } else if (t.icon) objs.push(this.add.image(x, toolsY, t.icon).setScale(t.scale).setDepth(42));
      else objs.push(this.add.text(x, toolsY, '↶', { fontFamily: 'Nunito, sans-serif', fontSize: '44px', fontStyle: 'bold', color: '#8a5a3c' }).setOrigin(0.5).setDepth(42));
      if (t.id.startsWith('icing') && t.id !== 'icing0' && this.runNo === COLOR_ICING_RUN && t.id === 'icing1') {
        objs.push(newTag(this, x + 34, toolsY - 44, this.tt('newTag')));
      }
      return { ...t, x, objs };
    });
    const selectRing = () => {
      const b = btns.find((q) => q.tool && JSON.stringify(q.tool) === JSON.stringify(tool));
      ring.clear();
      if (b) ring.lineStyle(5, FOCAL.gold, 1).strokeCircle(b.x, toolsY, BR + 4);
      const f = btns.find((q) => q.id === 'fill');
      if (f && fillArmed) ring.lineStyle(5, FOCAL.gold, 1).strokeCircle(f.x, toolsY, BR + 4);
    };
    selectRing();

    const nextBtn: Pill = pill(this, W / 2, Math.min(H - 70, this.T + this.bh * 0.94), this.tt('next'), () => nextCookie(), { fill: FOCAL.pine, alpha: 1, width: 280 });
    const publish = () => {
      this.info = {
        cookie: idx, total: NCOOK, cx, cy, R, tipOff: TIP, shape: cur.s,
        tools: btns.map((b) => ({ id: b.id, x: b.x, y: toolsY })), nextX: nextBtn.x, nextY: nextBtn.y,
        items: { f: cur.f ?? -1, i: cur.i.length, sp: cur.sp.length / 3, d: cur.d.length / 2 },
      };
    };
    const intro = () => { this.say('decorate', { n: idx + 1, total: NCOOK }); publish(); };
    intro();
    this.busy = false;
    this.time.delayedCall(4200, () => { if (this.step === 5 && idx === 0 && history.length > 0) this.say('tools'); });

    const norm = (x: number, y: number): P => [(x - cx) / R, (y - cy) / R];
    const isIn = (p: P) => inside(cur.s, p[0] * 0.97, p[1] * 0.97);
    // icing may overshoot the edge a bit (it is clipped to the cookie when painted)
    const nearIn = (p: P) => inside(cur.s, p[0] * 0.88, p[1] * 0.88);

    // drawing
    let stroke: number[] | null = null;
    let raw: P[] = [];
    let downAt: { x: number; y: number } | null = null;
    let moved = 0, lastSfx = 0;
    const endStroke = () => {
      if (!stroke) return;
      if (raw.length) {
        const simp = simplify(raw);
        stroke.length = 1;
        for (const [x, y] of simp) stroke.push(enc(x), enc(y));
      }
      if (stroke.length < 3) { cur.i.pop(); history.pop(); }
      stroke = null; raw = [];
      dirty = true;
    };
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (this.step !== 5 || this.busy) return;
      downAt = { x: p.x, y: p.y }; moved = 0;
      const b = btns.find((q) => Math.abs(q.x - p.x) < gap / 2 && Math.abs(toolsY - p.y) < 58);
      if (b) {
        downAt = null;
        this.sfx('tap');
        this.juice.pop(b.objs[1] as Phaser.GameObjects.Image, 0.15);
        if (b.id === 'undo') {
          const last = history.pop();
          if (last === 'i') cur.i.pop();
          else if (last === 'sp') cur.sp.splice(-15);
          else if (last === 'd') cur.d.splice(-2);
          else if (last === 'f') cur.f = fillPrev.pop();
          if (last) { this.sfx('peel', { volume: 0.4 }); dirty = true; publish(); }
          return;
        }
        if (b.id === 'fill') {
          fillArmed = !fillArmed;
          if (fillArmed && tool.kind !== 'icing') tool = { kind: 'icing', color: 0 };
          if (fillArmed) this.say('fillHint');
          selectRing(); return;
        }
        if (b.tool) {
          tool = b.tool;
          if (tool.kind !== 'icing') fillArmed = false;
          selectRing(); if (tool.kind === 'icing') bag.setTexture(`pryaniki.bag.${tool.color}`);
        }
        return;
      }
      if (fillArmed) return; // fill happens on release (a tap on the cookie)
      if (tool.kind !== 'icing') return;
      const tip = { x: p.x, y: p.y - TIP };
      if (Math.hypot(tip.x - cx, tip.y - cy) > R * 1.3) return;
      bag.setPosition(tip.x, tip.y).setVisible(true).setScale(0.9);
      if (size() > MAX_NUMS) return;
      stroke = [tool.color];
      cur.i.push(stroke); history.push('i');
      raw = [];
      const q = norm(tip.x, tip.y);
      if (nearIn(q)) raw.push(q);
      stroke.length = 1;
      for (const [x, y] of raw) stroke.push(enc(x), enc(y));
      dirty = true;
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (this.step !== 5 || !p.isDown || !downAt) return;
      moved = Math.max(moved, Math.hypot(p.x - downAt.x, p.y - downAt.y));
      if (!stroke || tool.kind !== 'icing') return;
      const tip = { x: p.x, y: p.y - TIP };
      bag.setPosition(tip.x, tip.y);
      const q = norm(tip.x, tip.y);
      if (!nearIn(q)) {
        if (raw.length) { // leave the cookie: finish this stroke, a new one starts when the tip comes back
          const color = stroke[0];
          endStroke();
          stroke = [color]; cur.i.push(stroke); history.push('i');
        }
        return;
      }
      const l = raw[raw.length - 1];
      if (l && Math.hypot(q[0] - l[0], q[1] - l[1]) < 0.02) return;
      if (l) { // fill in fast swipes so there are no gaps
        const dist = Math.hypot(q[0] - l[0], q[1] - l[1]), steps = Math.floor(dist / 0.05);
        for (let k = 1; k <= steps; k++) {
          const t = k / (steps + 1);
          raw.push([l[0] + (q[0] - l[0]) * t, l[1] + (q[1] - l[1]) * t]);
        }
      }
      raw.push(q);
      stroke.push(enc(q[0]), enc(q[1]));
      dirty = true;
      const now = this.time.now;
      if (now - lastSfx > 220) { lastSfx = now; this.sfx('squish', { volume: 0.18, pitch: 1.5 + Math.random() * 0.3 }); }
      if (size() > MAX_NUMS) endStroke();
    });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (this.step !== 5 || !downAt) return;
      const tap = moved < 10;
      downAt = null;
      bag.setVisible(false);
      if (fillArmed && tap && tool.kind === 'icing') {
        const q = norm(p.x, p.y);
        if (!nearIn(q)) { if (Math.hypot(q[0], q[1]) < 1.4) this.juice.wobble(cookieImg, 3); return; }
        fillPrev.push(cur.f); history.push('f');
        cur.f = tool.color;
        fillArmed = false; selectRing();
        this.sfx('squish', { volume: 0.5, pitch: 0.9 });
        this.juice.sparkle(p.x, p.y, 0xffffff, 6);
        dirty = true; publish();
        return;
      }
      if (tool.kind === 'icing') {
        if (stroke) {
          if (tap && raw.length) { stroke.length = 1; stroke.push(enc(raw[0][0]), enc(raw[0][1])); raw = []; this.sfx('squish', { volume: 0.35, pitch: 1.6 }); }
          endStroke();
        }
        publish();
        return;
      }
      if (!tap || size() > MAX_NUMS) return;
      const q = norm(p.x, p.y);
      if (!isIn(q)) { if (Math.hypot(q[0], q[1]) < 1.3) this.juice.wobble(cookieImg, 3); return; }
      if (tool.kind === 'spr') {
        let added = 0;
        for (let k = 0; k < 5; k++) {
          const a = Math.random() * Math.PI * 2, d = 0.03 + Math.random() * 0.11;
          const s: P = [q[0] + Math.cos(a) * d, q[1] + Math.sin(a) * d];
          if (!isIn(s)) continue;
          cur.sp.push(enc(s[0]), enc(s[1]), Math.floor(Math.random() * 6));
          added++;
        }
        while (added < 5) { cur.sp.push(enc(q[0]), enc(q[1]), added); added++; }
        history.push('sp');
        this.sfx('sand', { volume: 0.5 });
      } else {
        cur.d.push(enc(q[0]), enc(q[1]));
        history.push('d');
        this.sfx('clink', { volume: 0.35, pitch: 1.6 + Math.random() * 0.3 });
        this.juice.sparkle(p.x, p.y, 0xffffff, 4);
      }
      dirty = true;
      publish();
    });

    const nextCookie = () => {
      if (this.busy || this.step !== 5) return;
      endStroke();
      this.busy = true;
      repaint();
      this.cookies.push(cur);
      paintFinished(this, `pryaniki.done.${idx}`, cur);
      this.sfx('chime', { volume: 0.5 });
      this.juice.sparkle(cx, cy, FOCAL.gold, 12);
      const fly = this.add.image(cx, cy, `pryaniki.done.${idx}`).setScale(dsc).setDepth(60);
      const thumbX = 70 + idx * 70, thumbY = this.T - 46;
      this.tweens.add({ targets: fly, x: thumbX, y: thumbY, scale: 0.17, duration: 600, ease: 'Cubic.easeInOut' });
      idx++;
      if (idx >= NCOOK) {
        for (const b of btns) for (const o of b.objs) this.tweens.add({ targets: o, alpha: 0, duration: 300 });
        this.tweens.add({ targets: [ring, nextBtn, cookieImg, decoImg, shadowImg], alpha: 0, duration: 300 });
        this.time.delayedCall(700, () => this.finale());
        return;
      }
      cur = { s: this.cuts[idx].id, b: bakeLevel, i: [], sp: [], d: [] };
      history.length = 0;
      cookieImg.setTexture(cookieKey(this, cur.s, this.bake));
      dirty = true;
      repaint();
      cookieImg.setScale(dsc * 0.6); decoImg.setScale(dsc * 0.6);
      this.tweens.add({ targets: [cookieImg, decoImg], scale: dsc, duration: 420, ease: 'Back.easeOut', onComplete: () => { this.busy = false; } });
      if (idx === NCOOK - 1) nextBtn.setLabel(this.tt('finish'));
      intro();
    };
  }

  // ───────────────────────── 6. finale ─────────────────────────
  private finale(): void {
    this.setStep(6);
    this.stepUpdate = undefined;
    this.say('done');
    const py = this.T + this.bh * 0.5, ps = this.sc;
    const plate = this.add.image(W / 2, py + 600, 'pryaniki.plate').setScale(ps).setDepth(20);
    this.tweens.add({ targets: plate, y: py, duration: 600, ease: 'Back.easeOut' });
    const spots = [[-158, -2, -8], [0, -24, 4], [158, -2, 10]];
    this.children.list.filter((o) => (o as Phaser.GameObjects.Image).texture?.key?.startsWith?.('pryaniki.done.')).forEach((o) => {
      const img = o as Phaser.GameObjects.Image;
      const i = Number(img.texture.key.split('.').pop());
      const [dx, dy, a] = spots[i] ?? [0, 0, 0];
      this.time.delayedCall(500 + i * 220, () => {
        img.setDepth(30 + i);
        this.juice.arcTo(img, W / 2 + dx * ps, py + dy * ps - 20, 140, 560, () => {
          this.sfx('thud', { volume: 0.35, pitch: 1.3 });
          this.juice.sparkle(img.x, img.y, FOCAL.gold, 8);
        });
        this.tweens.add({ targets: img, scale: 0.44 * ps, angle: a, duration: 560 });
      });
    });
    this.time.delayedCall(1800, () => { this.sfx('sparkle'); this.juice.sparkle(W / 2, py - 30, 0xffffff, 18); });
    this.time.delayedCall(2600, () => this.complete({ quality: this.quality() }, { day: dayKey(), cookies: this.cookies }));
  }

  private quality(): number {
    const p = this.bake;
    const qBake = p >= 0.78 && p <= 1.05 ? 1 : p < 0.78 ? 0.8 : 0.85;
    const qCare = Phaser.Math.Clamp(1 - 0.08 * this.wrongs, 0.5, 1);
    const qDeco = this.cookies.filter((c) => c.f !== undefined || c.i.length + c.sp.length + c.d.length > 0).length / NCOOK;
    const q = 0.45 * qBake + 0.3 * qCare + 0.25 * qDeco;
    this.info = { ...this.info, qBake, qCare, qDeco, quality: q };
    return q;
  }
}

