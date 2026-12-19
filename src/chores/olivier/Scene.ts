import Phaser from 'phaser';
import { ChoreScene } from '../../core/ChoreScene';
import { audio } from '../../core/audio';
import { dayKey } from '../../core/clock';
import { hold, makeDraggable, stir, swipe } from '../../core/input';
import { FOCAL, FONT_UI, H, W, hex } from '../../core/style';
import { addKitchen, kitchenLook, polishTextures } from '../_shared/kitchen';
import { Bowl, CRYSTAL, ENAMEL } from './Bowl';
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
  key: 'potato' | 'carrot' | 'egg';
  skin: number;
  dark: number;
  bands: number;
  yTop: number;
  yBot: number;
  range: Range;
  hint: string;
  egg?: boolean;
  speck?: boolean;
}

const ell = (rx: number, ry: number): Range => (y) => {
  const k = Math.sqrt(Math.max(0, 1 - (y / ry) ** 2));
  return [-rx * k, rx * k];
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
  {
    key: 'egg', skin: 0xf2e0c2, dark: 0xd8c3a0, bands: 4, yTop: -84, yBot: 84, hint: 'eggTap', egg: true,
    range: (y) => {
      const v = Math.max(-1, Math.min(1, y / 84));
      const hw = 64 * Math.sqrt(Math.max(0, 1 - v * v)) * (1 + 0.13 * v);
      return [-hw, hw];
    },
  },
];

interface DiceDef { key: string; w: number; h: number; color: number; alt?: number; n: number; name: string }
const DICE: DiceDef[] = [
  { key: 'potato', w: 200, h: 150, color: 0xf3d98a, n: 6, name: 'dicePotato' },
  { key: 'carrot', w: 270, h: 90, color: 0xf28c28, n: 6, name: 'diceCarrot' },
  { key: 'egg', w: 130, h: 170, color: 0xfbf7ee, alt: 0xf6c343, n: 4, name: 'diceEgg' },
  { key: 'pickle', w: 250, h: 100, color: 0x6f9a3a, n: 6, name: 'dicePickle' },
  { key: 'sausage', w: 260, h: 110, color: 0xf19aa5, n: 6, name: 'diceSausage' },
];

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
  private mayoEff = 1;

  // per-step state
  private waiting: Record<string, Phaser.GameObjects.Image> = {};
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
    this.peelMisses = 0; this.wrongs = 0; this.evenness = []; this.peasSpilled = 0; this.mayoEff = 1;
    this.waiting = {}; this.busy = false; this.onTap = undefined; this.stepUpdate = undefined;
    this.makeCubeTexture();

    this.boardX = W / 2 - 14;
    this.boardY = this.B0 + this.bh * 0.3;
    this.board = this.add.image(this.boardX, this.boardY, 'olivier.board').setScale(S * 0.9).setDepth(10);

    this.bowl = new Bowl(this, W * 0.72, this.B0 + this.bh * 0.8, ENAMEL);
    this.bowl.c.setScale(0.85).setDepth(40);
    this.bowlShadow(this.bowl);

    // pickle & sausage wait on the table from the start
    const r1 = this.B0 + this.bh * 0.7;
    this.waiting.pickle = this.add.image(112, r1, 'olivier.pickle').setScale(S * 0.62).setDepth(6).setAngle(-6);
    this.waiting.sausage = this.add.image(112, r1 + 70, 'olivier.sausage').setScale(S * 0.62).setDepth(6).setAngle(4);

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => { this.downAt = { x: p.x, y: p.y }; });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      const d = this.downAt;
      this.downAt = null;
      if (!d || Math.hypot(p.x - d.x, p.y - d.y) > 16) return;
      if (p.y < this.rows.top + 90 && p.x < this.rows.left + 120) return; // back button
      this.onTap?.(p.x, p.y);
    });

    const w = window as unknown as Record<string, unknown>;
    w.__olivier = () => ({ step: this.step, sub: this.sub, busy: this.busy, ...this.info });
    kitchenLook(this);
    this.startPeel();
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

  private makeCubeTexture(): void {
    if (this.textures.exists('olivier.cube')) return;
    const g = this.make.graphics({}, false);
    g.fillStyle(0xbdbdbd, 1).fillRoundedRect(2, 3, 20, 20, 6);
    g.fillStyle(0xffffff, 1).fillRoundedRect(0, 0, 20, 20, 6);
    g.fillStyle(0xe6e6e6, 1).fillRoundedRect(8, 10, 12, 10, 4);
    g.fillStyle(0xffffff, 1).fillRoundedRect(3, 3, 8, 6, 3);
    g.generateTexture('olivier.cube', 24, 24);
    g.destroy();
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

  // ───────────────────────── 1. PEEL ─────────────────────────
  private peelIndex = 0;

  private startPeel(): void {
    this.setStep(1);
    this.peelIndex = 0;
    this.peelNext();
  }

  private peelNext(): void {
    const def = PEEL[this.peelIndex];
    const ix = this.boardX, iy = this.boardY;
    this.say(def.hint);
    this.busy = true;
    const PS = def.key === 'egg' ? 1.15 : 1.25;
    const cont = this.add.container(ix, iy - 260).setDepth(20).setAlpha(0).setScale(PS);
    const shadow = this.add.ellipse(0, (def.yBot) * 0.9, (def.key === 'carrot' ? 250 : def.key === 'egg' ? 110 : 180), 26, 0x5e3b27, 0.2);
    const img = this.add.image(0, 0, `olivier.${def.key}`).setScale(S);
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
    let cracked = !def.egg;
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
      if (def.egg && cracked) {
        g.lineStyle(2.5, 0xb89f78, 0.9);
        const w = b.pts[b.pts.length - 1].x - b.pts[0].x;
        const hh = (b.y1 - b.y0) / 2;
        g.beginPath();
        g.moveTo(-w * 0.45, -hh * 0.2);
        for (let s = 1; s <= 4; s++) g.lineTo(-w * 0.45 + (w * 0.5 * s) / 4 + idx * 6, (s % 2 ? 1 : -1) * hh * 0.35);
        g.strokePath();
      }
    };
    bands.forEach(drawBand);

    this.tweens.add({ targets: cont, y: iy, alpha: 1, duration: 520, ease: 'Back.easeOut', onComplete: () => { this.busy = false; this.sfx('thud', { volume: 0.5 }); } });

    const publish = () => {
      this.info = {
        item: def.key, cracked, cx: ix, cy: iy,
        bands: bands.filter((b) => b.alive).map((b) => {
          const [l, r] = def.range((b.y0 + b.y1) / 2);
          return { y: iy + ((b.y0 + b.y1) / 2) * PS, x0: ix + l * PS, x1: ix + r * PS };
        }),
      };
    };
    publish();

    const zone = { x: ix - 210, y: iy - 150, w: 420, h: 300 };
    let strokeHit = false, strokeLen = 0, lastScrape = 0, wrongSwipe = false;
    const offSwipe = swipe(this, zone, (seg) => {
      if (this.busy) return;
      strokeLen += seg.len;
      const mx = ((seg.x0 + seg.x1) / 2 - ix) / PS, my = ((seg.y0 + seg.y1) / 2 - iy) / PS;
      if (my < def.yTop - 30 || my > def.yBot + 30) return;
      const [l, r] = def.range(Math.max(def.yTop, Math.min(def.yBot, my)));
      if (mx < l - 24 || mx > r + 24) return;
      if (!cracked) { wrongSwipe = true; return; }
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
      if (wrongSwipe && !cracked) { this.nudge(cont); }
      else if (!strokeHit && strokeLen > 40 && !this.busy) {
        this.peelMisses++;
        this.juice.wobble(cont, 3);
        this.sfx('wrong', { volume: 0.4 });
        this.setHint(this.hint);
      }
      strokeHit = false; strokeLen = 0; wrongSwipe = false;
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
      if (onItem && def.egg && !cracked) {
        cracked = true;
        this.sfx('crunch', { pitch: 1.3 });
        this.juice.squash(cont, 0.06);
        this.juice.puff(x, y, 0xf7ecd8, 8);
        bands.forEach(drawBand);
        this.say('eggPeel');
        publish();
      } else if (onItem) {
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
          const r2 = this.B0 + this.bh * 0.9;
          const slot = { potato: { x: 300, y: this.B0 + this.bh * 0.66 }, carrot: { x: 300, y: this.B0 + this.bh * 0.78 }, egg: { x: 250, y: r2 } }[def.key];
          const pi = this.add.image(ix, iy, `olivier.${def.key}`).setScale(S * PS).setDepth(7);
          cont.destroy();
          this.tweens.add({ targets: pi, scaleX: S * 0.5, scaleY: S * 0.5, duration: 560 });
          this.juice.arcTo(pi, slot.x, slot.y, 120, 560, () => { this.sfx('drop', { volume: 0.5 }); this.juice.squash(pi); });
          this.waiting[def.key] = pi;
          this.time.delayedCall(620, () => {
            this.peelIndex++;
            if (this.peelIndex < PEEL.length) this.peelNext();
            else this.startDice();
          });
        });
      });
    };
  }

  // ───────────────────────── 2. DICE ─────────────────────────
  private startDice(): void {
    this.setStep(2);
    this.say('dice');
    const knife = this.add.image(this.boardX + 196, this.boardY + 10, 'olivier.knife').setScale(S * 0.78).setDepth(30).setAngle(14).setOrigin(0.5, 0.36);
    knife.setAlpha(0);
    this.tweens.add({ targets: knife, alpha: 1, duration: 300 });
    const nameText = this.add.text(this.boardX, this.boardY + 152, '', {
      fontFamily: FONT_UI, fontSize: '30px', color: hex(FOCAL.snow), fontStyle: 'bold', stroke: hex(FOCAL.woodDark), strokeThickness: 6,
    }).setOrigin(0.5).setDepth(31);
    let idx = 0;
    const next = () => {
      if (idx >= DICE.length) {
        this.tweens.add({ targets: nameText, alpha: 0, duration: 300 });
        this.time.delayedCall(300, () => this.startPeas(knife, nameText));
        return;
      }
      diceItem(DICE[idx], () => { idx++; next(); });
    };

    const diceItem = (d: DiceDef, done: () => void) => {
      this.busy = true;
      const sc = d.key === 'egg' ? S * 0.95 : S * 0.82;
      const ix = this.boardX - 66, iy = this.boardY - 4;
      const src = this.waiting[d.key];
      const img = this.add.image(src?.x ?? ix, src?.y ?? iy, `olivier.${d.key}`).setScale(src ? src.scaleX : sc).setDepth(20);
      src?.destroy();
      nameText.setText(this.tt(d.name)).setAlpha(0);
      this.tweens.add({ targets: nameText, alpha: 1, duration: 300 });
      this.tweens.add({ targets: img, scaleX: sc, scaleY: sc, angle: 0, duration: 520 });
      this.juice.arcTo(img, ix, iy, 140, 520, () => {
        this.sfx('thud', { volume: 0.5 });
        this.juice.squash(img, 0.05);
        this.busy = false;
        publish();
      });
      const fw = img.frame.width, fh = img.frame.height;
      const dispW = d.w * (sc / S);
      let chops = 0;
      const pile: Phaser.GameObjects.Image[] = [];
      const times: number[] = [];
      const publish = () => { this.info = { item: d.key, chopsLeft: d.n - chops, tapX: ix, tapY: iy }; };
      publish();

      this.onTap = (x, y) => {
        const onBoard = Math.abs(x - this.boardX) < 235 && Math.abs(y - this.boardY) < 140;
        if (!onBoard) { if (y > this.B0 - 40) this.nudge(knife); return; }
        if (this.busy || chops >= d.n) { this.sfx('tap', { volume: 0.3 }); this.juice.pop(this.board, 0.02); return; }
        chops++;
        times.push(this.time.now);
        const f = 1 - chops / d.n;
        const xr = ix - dispW / 2 + dispW * f;
        const sliceW = dispW / d.n;
        if (f <= 0) img.setVisible(false); else img.setCrop(0, 0, fw * f, fh);
        this.juice.squash(img, 0.04);
        // knife chop
        this.tweens.killTweensOf(knife);
        knife.setPosition(xr + sliceW * 0.15, iy - 22).setAngle(-6).setScale(S * 0.78);
        this.tweens.add({
          targets: knife, y: iy + 4, angle: 0, duration: 60, ease: 'Quad.easeIn',
          onComplete: () => this.tweens.add({ targets: knife, y: iy - 16, angle: 4, duration: 160, ease: 'Sine.easeOut' }),
        });
        this.sfx('chop', { pitch: 0.95 + Math.random() * 0.12 });
        // rhythm sparkle
        if (times.length >= 3) {
          const a = times[times.length - 1] - times[times.length - 2], b = times[times.length - 2] - times[times.length - 3];
          if (Math.abs(a - b) / Math.max(b, 1) < 0.25) { this.juice.sparkle(xr, iy - 70, FOCAL.gold, 4); }
        }
        // cubes fall out of the slice and hop to the pile
        const nc = d.key === 'egg' ? 5 : 4;
        for (let i = 0; i < nc; i++) {
          const col = d.alt && i % 2 ? d.alt : d.color;
          const c = this.add.image(xr + sliceW / 2, iy + (Math.random() - 0.5) * 40, 'olivier.cube').setTint(col).setScale(0.75 + Math.random() * 0.15).setAngle(Math.random() * 40 - 20).setDepth(25);
          const px = this.boardX + 125 + (Math.random() - 0.5) * 80, py = this.boardY + 10 + (Math.random() - 0.5) * 60 - pile.length * 0.6;
          this.juice.arcTo(c, px, py, 30 + Math.random() * 30, 240 + Math.random() * 80, () => c.setAngle(Math.random() * 40 - 20));
          (c as unknown as { col: number }).col = col;
          pile.push(c);
        }
        publish();
        if (chops >= d.n) finishItem();
      };

      const finishItem = () => {
        this.busy = true;
        this.onTap = (x, y) => { if (y > this.B0) { this.sfx('tap', { volume: 0.3 }); this.juice.puff(x, y, 0xffffff, 2); } };
        // rhythm evenness for this item
        const iv: number[] = [];
        for (let i = 1; i < times.length; i++) iv.push(Math.min(1500, Math.max(80, times[i] - times[i - 1])));
        if (iv.length >= 2) {
          const m = iv.reduce((a, b) => a + b, 0) / iv.length;
          const sd = Math.sqrt(iv.reduce((a, b) => a + (b - m) ** 2, 0) / iv.length);
          const even = Phaser.Math.Clamp(1 - (sd / m) * 1.5, 0, 1);
          this.evenness.push(even);
          if (even > 0.75) this.juice.floatText(this.boardX + 120, this.boardY - 80, this.tt('neat'), FOCAL.gold);
        }
        this.tweens.add({ targets: knife, x: this.boardX + 196, y: this.boardY + 10, angle: 14, duration: 380, delay: 200 });
        this.time.delayedCall(420, () => {
          let first = true;
          pile.forEach((c, i) => {
            const land = this.bowl.randomLanding();
            this.time.delayedCall(i * 22, () => {
              c.setDepth(45);
              this.juice.arcTo(c, land.x, land.y, 150 + Math.random() * 60, 560, () => {
                const col = (c as unknown as { col: number }).col;
                c.destroy();
                this.bowl.add(col, 1);
                if (first) { first = false; this.sfx('drop'); this.juice.squash(this.bowl.c, 0.04); }
              });
            });
          });
          this.time.delayedCall(pile.length * 22 + 760, () => { img.destroy(); done(); });
        });
      };
    };
    next();
  }

  // ───────────────────────── 3. PEAS ─────────────────────────
  private startPeas(knife: Phaser.GameObjects.Image, nameText: Phaser.GameObjects.Text): void {
    this.setStep(3, 'open');
    this.busy = true;
    this.onTap = undefined;
    // clear the board away
    this.tweens.add({ targets: [this.board, knife], x: '-=520', alpha: 0, duration: 650, ease: 'Cubic.easeIn' });
    nameText.destroy();
    const bx = W * 0.6, by = this.B0 + this.bh * 0.7;
    this.moveBowl(this.bowl, bx, by, 1.12);

    const canX = W * 0.27, canY = this.B0 + this.bh * 0.25;
    const can = this.add.container(canX, canY - 400).setDepth(50);
    const canImg = this.add.image(0, 0, 'olivier.can').setScale(S);
    const opening = this.add.graphics();
    can.add([canImg, opening]);
    const lid = this.add.image(canX, canY - 400 - 87, 'olivier.lid').setScale(S).setDepth(51);
    const cut = this.add.graphics().setDepth(52);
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
      if (turns - lastTick > 0.1) {
        lastTick = turns;
        this.sfx('scrape', { volume: 0.4, pitch: 0.9 + k * 0.5 });
        lid.setAngle((Math.random() - 0.5) * 4);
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
      this.setStep(3, 'pour');
      this.say('pour');
      const home = { x: canX, y: canY, a: 0 };
      const pose = { x: bx - 125, y: by - 225, a: 105 };
      let tilt = 0, pourTime = 0, emitted = 0, lastPour = 0, enough = false, finished = false, spillAcc = 0;
      let held = false;
      const ENOUGH = 1.5, GRACE = 2.3, EMPTY = 3.6, RATE = 16;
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

  // ───────────────────────── 4. MAYO ─────────────────────────
  private startMayo(): void {
    this.setStep(4);
    this.busy = true;
    const bx = W / 2, by = this.B0 + this.bh * 0.56, sc = 1.4;
    this.moveBowl(this.bowl, bx, by, sc, () => { this.busy = false; });
    this.say('mayo');
    const rest = { x: W - 112, y: this.B0 + 230, a: 10 };
    const pack = this.add.image(W + 120, rest.y, 'olivier.mayo').setScale(S * 0.9).setOrigin(0.5, 216 / 220).setDepth(70).setAngle(rest.a);
    this.tweens.add({ targets: pack, x: rest.x, duration: 500, ease: 'Back.easeOut', delay: 300 });

    // coverage grid over the mound (local coords; the dome does not change during this step)
    const d = this.bowl.dome();
    const CELL = 12, BRUSH = 16;
    const cells: { x: number; y: number; hit: boolean }[] = [];
    for (let y = d.cy - d.ay; y <= d.cy + d.ay * 0.55; y += CELL) {
      for (let x = -d.ax; x <= d.ax; x += CELL) {
        if ((x / (d.ax * 0.92)) ** 2 + ((y - d.cy) / (d.ay * 0.92)) ** 2 <= 1) cells.push({ x, y, hit: false });
      }
    }
    let covered = 0, drawn = 0;
    const NEED = 0.66;
    const ideal = (NEED * cells.length * CELL * CELL) / (2 * BRUSH);
    const inside = (x: number, y: number) => (x / (d.ax * 1.02)) ** 2 + ((y - d.cy) / (d.ay * 1.08)) ** 2 <= 1;
    const tipOff = -26;
    this.info = { cx: bx, cy: by + d.cy * sc, ax: d.ax * sc * 0.8, ay: d.ay * sc * 0.75, coverage: 0, tipOff };

    let down = false, last: { x: number; y: number } | null = null, lastSquish = 0, finished = false;
    const deposit = (wx: number, wy: number) => {
      const p = this.bowl.toLocal(wx, wy);
      if (!inside(p.x, p.y)) { last = null; return; }
      const from = last ?? p;
      const len = Math.hypot(p.x - from.x, p.y - from.y);
      const steps = Math.max(1, Math.ceil(len / 4));
      for (let s = 1; s <= steps; s++) {
        const x = from.x + ((p.x - from.x) * s) / steps, y = from.y + ((p.y - from.y) * s) / steps;
        this.bowl.stampMayo(x, y);
        for (const c of cells) if (!c.hit && (c.x - x) ** 2 + (c.y - y) ** 2 <= BRUSH * BRUSH) { c.hit = true; covered++; }
      }
      drawn += len;
      last = p;
      if (this.time.now - lastSquish > 150) { lastSquish = this.time.now; this.sfx('squish', { volume: 0.5, pitch: 0.9 + Math.random() * 0.3 }); }
      const cov = covered / cells.length;
      this.info.coverage = cov;
      if (cov >= NEED && !finished) done();
    };
    const onDown = (p: Phaser.Input.Pointer) => {
      if (this.busy || finished || p.y < this.B0 - 80) return;
      down = true; last = null;
      this.tweens.killTweensOf(pack);
      pack.setAngle(-8);
      this.juice.squash(pack, 0.06);
      pack.setPosition(p.x, p.y + tipOff);
      deposit(p.x, p.y + tipOff);
    };
    const onMove = (p: Phaser.Input.Pointer) => {
      if (!down || finished) return;
      pack.setPosition(p.x, p.y + tipOff);
      pack.scaleX = S * 0.9 * (0.94 + Math.random() * 0.03);
      deposit(p.x, p.y + tipOff);
    };
    const onUp = () => {
      if (!down) return;
      down = false; last = null;
      pack.setScale(S * 0.9);
      if (!finished) this.tweens.add({ targets: pack, x: rest.x, y: rest.y, angle: rest.a, duration: 380, ease: 'Cubic.easeOut' });
    };
    this.input.on('pointerdown', onDown);
    this.input.on('pointermove', onMove);
    this.input.on('pointerup', onUp);
    const off = () => { this.input.off('pointerdown', onDown); this.input.off('pointermove', onMove); this.input.off('pointerup', onUp); };

    const done = () => {
      finished = true;
      off();
      this.mayoEff = Phaser.Math.Clamp(ideal / Math.max(1, drawn), 0, 1);
      this.sfx('sparkle');
      const t = this.bowl.toWorld(0, d.top);
      this.juice.sparkle(t.x, t.y + 30, 0xffffff, 12);
      this.tweens.add({ targets: pack, x: W + 160, y: rest.y, angle: 30, duration: 600, delay: 250, ease: 'Cubic.easeIn', onComplete: () => pack.destroy() });
      this.time.delayedCall(800, () => this.startMix());
    };
  }

  // ───────────────────────── 5. MIX ─────────────────────────
  private startMix(): void {
    this.setStep(5);
    this.say('mix');
    const b = this.bowl;
    const d = b.dome();
    const c = b.toWorld(0, d.cy);
    const restPos = b.toWorld(d.ax * 0.55, d.cy - 10);
    const spoon = this.add.image(restPos.x + 200, restPos.y - 200, 'olivier.spoon').setScale(S * 0.95).setOrigin(0.5, 60 / 330).setDepth(70).setAngle(200).setAlpha(0);
    this.tweens.add({ targets: spoon, x: restPos.x, y: restPos.y, alpha: 1, duration: 500, ease: 'Back.easeOut' });
    const R = d.ax * b.c.scaleX * 0.55;
    this.info = { cx: c.x, cy: c.y, r: R, turns: 0 };
    const NEED = 3;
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
        b.blend = 1; b.mayo.setVisible(false); b.redraw();
        this.sfx('chime');
        this.juice.sparkle(c.x, c.y - 40, FOCAL.gold, 14);
        this.juice.floatText(c.x, c.y - 120, this.tt('neat'), FOCAL.gold);
        this.tweens.add({ targets: spoon, x: W + 200, y: spoon.y - 200, angle: 240, duration: 600, delay: 300, ease: 'Cubic.easeIn', onComplete: () => spoon.destroy() });
        this.time.delayedCall(900, () => this.startServe());
      }
    });
  }

  // ───────────────────────── 6. SERVE ─────────────────────────
  private startServe(): void {
    this.setStep(6, 'transfer');
    this.say('serve');
    this.busy = true;
    const enamel = this.bowl;
    const ex = W * 0.3, ey = this.B0 + this.bh * 0.36;
    this.moveBowl(enamel, ex, ey, 0.95, () => { this.busy = false; });
    const crystal = new Bowl(this, W * 0.66, this.B0 + this.bh * 0.68, CRYSTAL);
    crystal.blend = 1;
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
          const bits = enamel.take(n).map((bt) => ({ ...bt, c: bt.c }));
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
              for (const bt of bits) crystal.add(bt.c, 1, bt.pea);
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
      this.setStep(6, 'parsley');
      this.tweens.add({ targets: [spoon], alpha: 0, x: '-=300', duration: 500, onComplete: () => spoon.destroy() });
      this.tweens.add({ targets: enamel.c, x: -260, alpha: 0, duration: 650, ease: 'Cubic.easeIn' });
      const cx = W / 2, cy = this.B0 + this.bh * 0.58, csc = 1.45;
      this.moveBowl(crystal, cx, cy, csc, () => {
        this.say('parsley');
        startGlints();
        const px = W - 92, py = this.B0 + this.bh * 0.9;
        const parsley = this.add.image(px, py + 200, 'olivier.parsley').setScale(S).setDepth(80).setAngle(-12);
        this.tweens.add({ targets: parsley, y: py, duration: 500, ease: 'Back.easeOut' });
        this.juice.sway(parsley, 5, 1600);
        const target = crystal.toWorld(10, crystal.dome().top + 22);
        this.info = { parsleyX: px, parsleyY: py, targetX: target.x, targetY: target.y };
        let placed = false;
        makeDraggable(this, parsley, {
          liftY: 50,
          onPick: () => { this.tweens.killTweensOf(parsley); parsley.setAngle(0); this.sfx('tap'); },
          onDrop: (x, y) => {
            if (placed) return true;
            if (Math.hypot(x - target.x, y - target.y) < 150) {
              placed = true;
              parsley.disableInteractive();
              this.tweens.add({ targets: parsley, x: target.x, y: target.y - 34, angle: -10, scaleX: S * 0.85, scaleY: S * 0.85, duration: 300, ease: 'Back.easeOut' });
              this.sfx('magic');
              this.time.delayedCall(250, () => finale(target));
              return true;
            }
            this.nudge(crystal.c);
            this.time.delayedCall(420, () => { if (!placed) this.juice.sway(parsley, 5, 1600); });
            return false;
          },
        });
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
      this.say('done');
      this.setStep(7);
      this.time.delayedCall(1100, () => this.complete({ quality: this.quality() }, { servedOn: dayKey() }));
    };
  }

  /** 0..1, see README for the formula. */
  private quality(): number {
    const qPeel = Phaser.Math.Clamp(1 - 0.08 * this.peelMisses, 0.4, 1);
    const ev = this.evenness.length ? this.evenness.reduce((a, b) => a + b, 0) / this.evenness.length : 1;
    const qDice = 0.55 + 0.45 * ev;
    const qPeas = Phaser.Math.Clamp(1 - 0.05 * this.peasSpilled, 0.5, 1);
    const qMayo = Phaser.Math.Clamp(0.4 + this.mayoEff, 0.5, 1);
    const qCare = Phaser.Math.Clamp(1 - 0.05 * this.wrongs, 0.5, 1);
    const q = 0.25 * qPeel + 0.25 * qDice + 0.2 * qPeas + 0.2 * qMayo + 0.1 * qCare;
    this.info = { ...this.info, qPeel, qDice, qPeas, qMayo, qCare, quality: q };
    return q;
  }
}
