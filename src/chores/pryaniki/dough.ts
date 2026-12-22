import Phaser from 'phaser';
import { ChoreScene } from '../../core/ChoreScene';
import { audio } from '../../core/audio';
import { makeDraggable, stir, swipe } from '../../core/input';
import { addLampGlow, applyCinematicLook } from '../../core/look';
import { store } from '../../core/save';
import { FOCAL, FONT_UI, H, W, hex, lerpColor } from '../../core/style';
import { addKitchen, type Kitchen } from '../_shared/kitchen';
import { BOWL, drawBlob, newBadge, steam, tapRouter } from '../pelmeni/kit';
import { DOUGH_RAW, bakeColor, paintFinished, paintPryanikiArt } from './art';
import { fulfils, ordersFor, sample, type Order } from './orders';
import { COLOR_RUN, cuttersFor, type Cookie } from './shapes';

export type Img = Phaser.GameObjects.Image;
const SPICES = [
  { id: 'cinnamon', col: 0x9a5426 }, { id: 'ginger', col: 0xe2b45c }, { id: 'clove', col: 0x5a3020 },
] as const;

/** Multiply tint that turns the raw-dough texture into bake level p. */
export const tintFor = (p: number): number => {
  const a = DOUGH_RAW, b = bakeColor(p);
  const ch = (s: number) => Math.min(255, Math.round((255 * ((b >> s) & 255)) / Math.max(1, (a >> s) & 255)));
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
};

/** Shared helpers + step 1 of the gingerbread chore: melt → mix → spices → stir → knead → chill. */
export abstract class DoughScene extends ChoreScene {
  constructor() { super('pryaniki'); }

  protected T = 0;
  protected bh = 0;
  protected sc = 1;
  protected runNo = 0;
  /** Speed-up of waits and timers (?pryFast=1). */
  protected k = 1;
  protected step = 0;
  protected sub = '';
  protected busy = false;
  protected info: Record<string, unknown> = {};
  protected marks: Record<string, number> = {};
  protected orders: { o: Order; card: Phaser.GameObjects.Container; tick: Phaser.GameObjects.Text; done: boolean }[] = [];
  protected taps!: { set(fn?: (x: number, y: number) => void): void };
  protected stepUpdate?: (dt: number) => void;
  protected kitchen!: Kitchen;
  private hint = '';

  protected abstract startRoll(ball: Img): void;

  protected build(): void {
    audio.playMusic('kitchen');
    this.kitchen = addKitchen(this);
    this.T = this.kitchen.tableY;
    this.bh = H * 0.9 - this.T;
    this.sc = Phaser.Math.Clamp(this.bh / 560, 1, 1.15);
    this.stepUpdate = undefined; this.busy = false; this.info = {}; this.marks = {}; this.orders = [];
    const q = new URLSearchParams(location.search);
    this.k = q.get('pryFast') === '1' ? 0.4 : 1;
    this.runNo = q.get('pryAll') === '1' ? 9 : store.chore('pryaniki').timesDone;
    this.reset();
    paintPryanikiArt(this);
    this.taps = tapRouter(this, this.rows);
    addLampGlow(this, W / 2, this.T - 40, 0xffa646, 700, { depth: 900, alpha: 0.2 });
    applyCinematicLook(this, { grain: 0.2 });
    const w = window as unknown as Record<string, unknown>;
    w.__pryaniki = () => ({ step: this.step, sub: this.sub, busy: this.busy, runNo: this.runNo, marks: this.marks, orders: this.orders.map((r) => ({ ...r.o, done: r.done })), ...this.info });

    // "Новое!" for everything this run unlocks
    const news = cuttersFor(this.runNo).filter((c) => c.isNew).map((c) => this.tt('newCutter', { name: this.tt(`c_${c.id}`) }));
    if (this.runNo > 0 && COLOR_RUN.includes(this.runNo)) news.push(this.tt(`newColor${COLOR_RUN.indexOf(this.runNo)}`));
    news.forEach((txt, i) => this.time.delayedCall(600 + i * 3000, () => newBadge(this, W / 2, this.rows.top + 262, txt, 2400)));
    this.info.news = news.length;
    this.startMelt();
  }
  protected abstract reset(): void;

  update(_t: number, dt: number): void { this.stepUpdate?.(Math.min(0.2, dt / 1000)); }

  // ───────────────────────── helpers ─────────────────────────
  protected setStep(n: number, sub = ''): void {
    this.step = n; this.sub = sub;
    (window as unknown as Record<string, unknown>).__pryanikiStep = n;
  }
  protected say(key: string, vars?: Record<string, string | number>): void { this.hint = this.tt(key, vars); this.setHint(this.hint); }
  protected nudge(target?: Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Transform): void {
    if (target) this.juice.wobble(target, 7);
    this.sfx('wrong', { volume: 0.5 });
  }
  protected wait(ms: number, fn: () => void): void { this.time.delayedCall(ms * this.k, fn); }
  protected shadow(x: number, y: number, w: number, h: number, depth: number): Phaser.GameObjects.Ellipse {
    return this.add.ellipse(x, y, w, h, 0x5e3b27, 0.18).setDepth(depth);
  }
  protected txt(x: number, y: number, s: string, size = 22, depth = 42, color: number = FOCAL.cream): Phaser.GameObjects.Text {
    return this.add.text(x, y, s, { fontFamily: FONT_UI, fontSize: `${size}px`, fontStyle: 'bold', color: hex(color), stroke: '#5e3b27', strokeThickness: 5, align: 'center' }).setOrigin(0.5).setDepth(depth);
  }
  /** Paper card on the wall, left of the window. */
  protected paper(x: number, y: number, w: number, h: number): Phaser.GameObjects.Graphics {
    const g = this.add.graphics({ x, y });
    g.fillStyle(0x2b1620, 0.25).fillRoundedRect(-w / 2 + 3, -h / 2 + 6, w, h, 16);
    g.fillStyle(0xfff6e2, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 16);
    g.lineStyle(3, 0xd9b98a, 1).strokeRoundedRect(-w / 2 + 6, -h / 2 + 6, w - 12, h - 12, 12);
    return g;
  }

  /** Order cards from the family: shown from cutting to the end of decorating. */
  protected showOrders(): void {
    ordersFor(this.runNo).forEach((o, i) => {
      const w = 380, h = 90, y = this.T - 68 - (1 - i) * 98;
      const ck = paintFinished(this, `pryaniki.order.${i}`, sample(o), 1, 72);
      const label = this.add.text(-w / 2 + 94, 0, this.tt(`o_${o.id}`), { fontFamily: FONT_UI, fontSize: '23px', fontStyle: 'bold', color: '#5e3b27', wordWrap: { width: w - 128 }, lineSpacing: -4 }).setOrigin(0, 0.5);
      const tick = this.add.text(w / 2 - 22, -h / 2 + 20, '✓', { fontFamily: FONT_UI, fontSize: '40px', fontStyle: 'bold', color: '#3f9a5a', stroke: '#ffffff', strokeThickness: 6 }).setOrigin(0.5).setAlpha(0);
      const card = this.add.container(-260, y, [this.paper(0, 0, w, h), this.add.image(-w / 2 + 48, 0, ck).setScale(0.47), label, tick]).setDepth(50);
      this.tweens.add({ targets: card, x: 210, duration: 500, delay: 200 + i * 160, ease: 'Back.easeOut' });
      this.orders.push({ o, card, tick, done: false });
    });
    this.sfx('paper', { volume: 0.5 });
  }
  /** Live check of the cookie on the table; `lock` when it is finished. */
  protected checkOrders(ck: Cookie, lock = false): void {
    for (const r of this.orders) {
      if (r.done) continue;
      const ok = fulfils(r.o, ck);
      if (ok && !r.tick.alpha) { this.sfx('bell', { volume: 0.35 }); this.juice.sparkle(r.card.x + 160, r.card.y - 20, FOCAL.gold, 10); this.juice.pop(r.card, 0.05); this.say('orderOk'); }
      r.tick.setAlpha(ok ? 1 : 0);
      if (ok && lock) { r.done = true; this.juice.floatText(r.card.x, r.card.y - 20, this.tt('bonus')); }
    }
  }

  // ───────────────────────── 1a. melt honey and butter ─────────────────────────
  private startMelt(): void {
    this.setStep(1, 'pan');
    this.say('pan');
    const s = this.sc, px = W / 2 - 20, py = this.T + this.bh * 0.24;
    const stove = this.add.image(W / 2, py + 130 * s, 'pryaniki.stove').setScale(s).setDepth(8);
    const flame = this.add.graphics({ x: px, y: py + 122 * s }).setDepth(9).setScale(s);
    const pan = this.add.image(px, py, 'pryaniki.pan').setOrigin(150 / 400, 48 / 180).setScale(s).setDepth(10);
    const liq = this.add.graphics({ x: px, y: py + 2 }).setDepth(11).setScale(s);
    const all = [stove, pan];
    for (const o of all) { o.y += 600; this.tweens.add({ targets: o, y: o.y - 600, duration: 600, ease: 'Back.easeOut' }); }
    let butter = 0, honey = 0, temp = 0.05, melt = 0, burn = 0, t = 0;
    const redraw = () => {
      liq.clear();
      const c = lerpColor(lerpColor(0xe9a23b, 0xd98a2a, melt), 0x6b3a1c, Math.min(0.6, burn * 0.2));
      const r = Math.max(honey * 0.62, melt);
      if (r > 0) { liq.fillStyle(lerpColor(c, 0x3a2418, 0.2)).fillEllipse(0, 4, 236 * r, 58 * r); liq.fillStyle(c).fillEllipse(0, 0, 230 * r, 54 * r); liq.fillStyle(0xffe6a0, 0.5).fillEllipse(-30, -8, 90 * r, 14 * r); }
      const b = butter * (1 - melt);
      if (b > 0.03) for (const [x, y] of [[-46, 4], [4, -8], [44, 8]]) {
        const bx = x + Math.sin(t * 1.4 + x) * 4 * melt;
        liq.fillStyle(0xe0b548).fillRoundedRect(bx - 22 * b, y - 8 * b, 44 * b, 24 * b, 6 * b); liq.fillStyle(0xffe490).fillRoundedRect(bx - 22 * b, y - 14 * b, 44 * b, 20 * b, 6 * b);
      }
      if (temp > 0.42 && honey) for (let i = 0; i < 9; i++) { const f = (t * (1 + temp) + i * 0.37) % 1; liq.fillStyle(0xfff0c0, 0.55 * (1 - f)).fillCircle(Math.cos(i * 2.4) * 84, Math.sin(i * 2.4) * 18, 3 + f * 7 * temp); }
    };
    const iy = this.T + this.bh * 0.82;
    const items = [{ key: 'honey', x: W / 2 - 130 }, { key: 'butter', x: W / 2 + 130 }].map((d) => {
      const img = this.add.image(d.x, iy + 400, `pryaniki.${d.key}`).setDepth(15).setScale(1.15);
      this.tweens.add({ targets: img, y: iy, duration: 500, delay: 250, ease: 'Back.easeOut' });
      return { ...d, img, done: false };
    });
    const publish = () => { this.info = { ...this.info, bowlX: px, bowlY: py, items: items.filter((i) => !i.done).map((i) => ({ key: i.key, x: i.x, y: iy })) }; };
    this.time.delayedCall(800, () => {
      publish();
      for (const it of items) makeDraggable(this, it.img, {
        onPick: () => this.sfx('tap'),
        onDrop: (x, y) => {
          if (Math.hypot(x - px, y - py) > 190) return false;
          it.done = true; it.img.disableInteractive();
          this.tweens.add({ targets: it.img, x: px + 40, y: py - 100, angle: -100, duration: 260, onComplete: () => {
            if (it.key === 'honey') { honey = 1; this.honeyStream(px, py - 70, py); this.sfx('pour', { volume: 0.4, pitch: 0.7 }); } else { butter = 1; this.sfx('drop', { volume: 0.5 }); }
            redraw();
            this.tweens.add({ targets: it.img, alpha: 0, duration: 300, delay: 500, onComplete: () => it.img.destroy() });
            if (honey && butter) this.wait(900, heat);
          } });
          publish();
          return true;
        },
      });
    });

    const heat = () => {
      this.setStep(1, 'melt');
      this.say('melt');
      const kx = W / 2, ky = this.T + this.bh * 0.86, gy = this.T + this.bh * 0.665, gw = 460, Z = [0.45, 0.75];
      const knob = this.add.image(kx, ky, 'pryaniki.knob').setDepth(20).setScale(0);
      this.tweens.add({ targets: knob, scale: 1, duration: 300, ease: 'Back.easeOut' });
      const bar = this.add.graphics().setDepth(20);
      bar.fillStyle(FOCAL.ink, 0.6).fillRoundedRect(kx - gw / 2 - 10, gy - 25, gw + 20, 50, 25);
      bar.fillStyle(0x6fa3d6).fillRoundedRect(kx - gw / 2, gy - 15, gw, 30, 15);
      bar.fillStyle(0x5fb56e).fillRect(kx - gw / 2 + gw * Z[0], gy - 15, gw * (Z[1] - Z[0]), 30);
      bar.fillStyle(0xe8894a).fillRoundedRect(kx - gw / 2 + gw * Z[1], gy - 15, gw * (1 - Z[1]), 30, { tl: 0, bl: 0, tr: 15, br: 15 });
      const mark = this.add.graphics({ x: kx - gw / 2, y: gy }).setDepth(21);
      mark.fillStyle(0x5e3b27).fillCircle(0, 3, 20); mark.fillStyle(0xfff6e2).fillCircle(0, 0, 18); mark.fillStyle(FOCAL.tangerine).fillCircle(0, 0, 9);
      let on = false, hot = false, sizz = 0;
      const down = (p: Phaser.Input.Pointer) => { if (Math.hypot(p.x - kx, p.y - ky) < 100) { on = true; knob.setAngle(35); this.sfx('switch', { volume: 0.4 }); } };
      const up = () => { on = false; knob.setAngle(0); };
      this.input.on('pointerdown', down); this.input.on('pointerup', up);
      const smoke = steam(this, px, py - 20, 180, 30, 220); smoke.stop();
      this.stepUpdate = (dt) => {
        t += dt;
        temp = Phaser.Math.Clamp(temp + (on ? 0.36 : -0.22) * dt, 0.02, 1);
        const good = temp >= Z[0] && temp <= Z[1];
        melt = Math.min(1, melt + dt / (6.5 * this.k) * (good ? 1 : temp > Z[1] ? 0.8 : 0.15));
        if (temp > 0.8) burn += dt;
        if (temp > 0.8 !== hot) { hot = temp > 0.8; if (hot) { smoke.start(); this.say('meltHot'); this.sfx('hiss', { volume: 0.4 }); } else { smoke.stop(); this.say('melt'); } }
        mark.x = kx - gw / 2 + gw * temp;
        sizz -= dt; if (on && sizz < 0) { sizz = 0.5; this.sfx('sizzle', { volume: 0.12 + temp * 0.15 }); }
        flame.clear();
        if (on) for (let i = 0; i < 9; i++) { const x = (i - 4) * 27, h = 26 + 8 * Math.sin(t * 17 + i * 2); flame.fillStyle(0x4f8ff0, 0.85).fillEllipse(x, -h * 0.3, 15, h); flame.fillStyle(0xd0ecff, 0.9).fillEllipse(x, 0, 7, h * 0.45); }
        this.info = { ...this.info, knobX: kx, knobY: ky, temp, melt };
        redraw();
        if (melt < 1) return;
        this.stepUpdate = undefined;
        this.input.off('pointerdown', down); this.input.off('pointerup', up);
        flame.clear(); smoke.stop();
        this.marks.melt = Phaser.Math.Clamp(1 - burn * 0.12, 0.4, 1);
        this.say(burn < 1 ? 'meltDone' : 'meltBrown');
        this.sfx('chime', { volume: 0.6 }); this.juice.sparkle(px, py, FOCAL.gold, 12);
        this.wait(1100, () => {
          this.tweens.add({ targets: [stove, flame, knob, bar, mark, pan, liq], x: '-=800', duration: 500, ease: 'Cubic.easeIn', onComplete: () => [stove, flame, knob, bar, mark, pan, liq, smoke].forEach((o) => o.destroy()) });
          this.startMix();
        });
      };
    };
  }

  // ───────────────────────── 1b. flour, egg, melted honey ─────────────────────────
  private startMix(): void {
    this.setStep(1, 'add');
    this.say('mix');
    const bs = 1.15 * this.sc, bx = W / 2, by = this.T + this.bh * 0.3;
    const front = this.add.image(bx, by, 'pryaniki.bowlFront').setOrigin(0.5, BOWL.rimY / BOWL.h).setScale(bs).setDepth(12);
    const bowl = [this.shadow(bx, by + 128 * bs, 270 * bs, 40 * bs, 9), this.add.image(bx, by, 'pryaniki.bowlBack').setOrigin(0.5, BOWL.rimY / BOWL.h).setScale(bs).setDepth(10), front];
    const layers = this.add.graphics({ x: bx, y: by }).setDepth(11).setScale(bs);
    const dough = this.add.graphics({ x: bx, y: by - 6 * bs }).setDepth(11.5).setScale(bs).setAlpha(0);
    for (const o of [...bowl, layers, dough]) { o.y += 600; this.tweens.add({ targets: o, y: o.y - 600, duration: 600, delay: 200, ease: 'Back.easeOut' }); }
    const blobs: { col: number; x: number; y: number; rx: number; ry: number; a?: number }[] = [];
    const redraw = () => {
      layers.clear();
      for (const b of blobs) {
        layers.fillStyle(lerpColor(b.col, 0x000000, 0.12), b.a ?? 1).fillEllipse(b.x, b.y + 3, b.rx * 2, b.ry * 2);
        layers.fillStyle(b.col, b.a ?? 1).fillEllipse(b.x, b.y, b.rx * 2, b.ry * 2);
      }
    };
    const rowY = this.T + this.bh * 0.82;
    const defs = [
      { key: 'flour', x: 120, tex: 'flour', s: 1.1, tilt: 110, add: () => { blobs.unshift({ col: 0xfbf7ee, x: -6, y: 0, rx: 98, ry: 27 }, { col: 0xffffff, x: -12, y: -9, rx: 54, ry: 16 }); this.juice.puff(bx, by - 30, 0xffffff, 16); this.sfx('pour', { volume: 0.4, pitch: 1.3 }); } },
      { key: 'honey', x: 350, tex: 'pan', s: 0.6, tilt: 60, add: () => { blobs.push({ col: 0xd98a2a, x: 30, y: 3, rx: 50, ry: 15 }, { col: 0xf6c25a, x: 24, y: 0, rx: 26, ry: 6 }); this.sfx('pour', { volume: 0.4, pitch: 0.7 }); } },
      { key: 'egg', x: 590, tex: 'egg', s: 1.1, tilt: 0, add: () => { blobs.push({ col: 0xfffaf0, x: -44, y: 6, rx: 30, ry: 14 }, { col: 0xf7c13a, x: -44, y: 3, rx: 13, ry: 9 }); this.sfx('crunch', { volume: 0.6 }); } },
    ];
    let added = 0;
    const items = defs.map((d) => {
      const img = this.add.image(d.x, rowY + 400, `pryaniki.${d.tex}`).setDepth(15).setScale(d.s);
      this.tweens.add({ targets: img, y: rowY, duration: 520, delay: 400, ease: 'Back.easeOut' });
      return { d, img, done: false };
    });
    const publish = () => { this.info = { ...this.info, bowlX: bx, bowlY: by, items: items.filter((i) => !i.done).map((i) => ({ key: i.d.key, x: i.d.x, y: rowY })) }; };
    this.info.items = [];
    this.time.delayedCall(980, () => {
      publish();
      for (const it of items) makeDraggable(this, it.img, {
        onPick: () => this.sfx('tap'),
        onDrop: (x, y) => {
          if (it.done) return true;
          if (Math.hypot(x - bx, y - by) > 200) return false;
          it.done = true; it.img.disableInteractive();
          this.tweens.add({ targets: it.img, x: bx + 60, y: by - 120, angle: -it.d.tilt, duration: 380, ease: 'Cubic.easeOut', onComplete: () => {
            if (it.d.key === 'honey') this.honeyStream(bx, by - 80, by - 10);
            it.d.add(); redraw(); this.juice.squash(front, 0.04);
            this.tweens.add({ targets: it.img, alpha: 0, y: '-=40', duration: 300, delay: 350, onComplete: () => it.img.destroy() });
            if (++added === defs.length) this.wait(700, spices);
          } });
          publish();
          return true;
        },
      });
    });

    // 1c. three jars without labels: tap = sniff, shake over the bowl; the recipe card tells how many shakes
    const spices = () => {
      this.setStep(1, 'spice');
      this.say('spice');
      const need = [[3, 2, 1], [2, 3, 1], [3, 1, 2]][this.runNo % 3], order = [[1, 0, 2], [2, 0, 1], [0, 2, 1]][this.runNo % 3];
      const got = [0, 0, 0];
      const cx = 205, cy = this.T - 105;
      const dots = this.add.graphics({ x: cx, y: cy });
      const card = [this.paper(cx, cy, 360, 172).setDepth(50), dots.setDepth(51), ...SPICES.map((sp, i) => this.add.text(cx - 155, cy - 50 + i * 50, this.tt(`s_${sp.id}`), { fontFamily: FONT_UI, fontSize: '27px', fontStyle: 'bold', color: '#5e3b27' }).setOrigin(0, 0.5).setDepth(51))];
      const drawDots = () => {
        dots.clear();
        SPICES.forEach((sp, i) => { for (let k = 0; k < Math.max(need[i], got[i]); k++) {
          const x = 30 + k * 30, y = -50 + i * 50;
          if (x > 165) return;
          dots.lineStyle(3, k < need[i] ? 0x8a5a3c : 0xe8894a, 1).strokeCircle(x, y, 11);
          if (k < got[i]) dots.fillStyle(k < need[i] ? sp.col : 0xe8894a, 1).fillCircle(x, y, 10);
        } });
      };
      drawDots();
      this.sfx('paper', { volume: 0.5 });
      const jy = this.T + this.bh * 0.78;
      const jars = order.map((si, i) => {
        const x = 130 + i * 230;
        const img = this.add.image(x, jy + 400, `pryaniki.jar.${SPICES[si].id}`).setDepth(15).setScale(1.2);
        this.tweens.add({ targets: img, y: jy, duration: 450, delay: i * 80, ease: 'Back.easeOut' });
        return { si, x, img, tag: this.txt(x, jy + 108, '?', 30, 16), known: false };
      });
      const publishJ = () => { this.info = { ...this.info, need, got: [...got], jars: jars.map((j) => ({ si: j.si, x: j.x, y: jy })) }; };
      this.time.delayedCall(650, publishJ);
      const sniff = (j: typeof jars[number]) => {
        if (!j.known) { j.known = true; j.tag.setText(this.tt(`s_${SPICES[j.si].id}`)).setFontSize(26); }
        const g = this.add.particles(j.img.x, j.img.y - 80, 'dot', { speedY: { min: -120, max: -60 }, speedX: { min: -40, max: 40 }, scale: { start: 0.5, end: 1.8 }, alpha: { start: 0.4, end: 0 }, lifespan: 1200, tint: SPICES[j.si].col, emitting: false }).setDepth(60);
        g.explode(10); this.time.delayedCall(1300, () => g.destroy());
        this.sfx('whoosh', { volume: 0.2, pitch: 1.4 });
      };
      let cur: typeof jars[number] | null = null, moved = 0, lastY = 0, ext = 0, dir = 0, counted = false;
      const down = (p: Phaser.Input.Pointer) => {
        cur = jars.find((j) => Math.abs(j.x - p.x) < 90 && Math.abs(jy - p.y) < 110) ?? null;
        if (!cur) return;
        this.tweens.killTweensOf(cur.img); cur.img.setDepth(900); moved = 0; lastY = ext = p.y; dir = 0; this.sfx('tap');
      };
      const move = (p: Phaser.Input.Pointer) => {
        if (!cur || !p.isDown) return;
        moved += Math.abs(p.y - lastY) + 1;
        if (moved < 14) return;
        cur.img.setPosition(p.x, p.y - 50).setAngle(p.y < jy - 90 ? 160 : 0);
        const over = Math.abs(p.x - bx) < 190 && p.y - 50 < by + 70;
        const d = Math.sign(p.y - lastY); lastY = p.y;
        if (!d) return;
        if (d !== dir) { dir = d; ext = p.y; counted = false; return; }
        if (!over || counted || d < 0 || p.y - ext < 26) return;
        counted = true; // one count per downward stroke
        const sp = SPICES[cur.si];
        if (!cur.known) sniff(cur);
        got[cur.si]++;
        for (let i = 0; i < 9; i++) { const a = Math.random() * 6.28, r = Math.sqrt(Math.random()); blobs.push({ col: i % 3 ? sp.col : lerpColor(sp.col, 0, 0.3), x: Math.cos(a) * r * 84, y: Math.sin(a) * r * 20, rx: 4, ry: 3 }); }
        redraw(); drawDots(); publishJ();
        this.juice.puff(cur.img.x, by - 20, sp.col, 7);
        this.sfx('sand', { volume: 0.5, pitch: 1.4 });
        if (got[cur.si] === need[cur.si]) this.sfx('ding', { volume: 0.35 });
        if (got[cur.si] === need[cur.si] + 1) this.say('spicy');
      };
      const up = () => {
        const j = cur; cur = null;
        if (!j) return;
        if (moved < 14) { sniff(j); this.say(`smell_${SPICES[j.si].id}`); }
        this.tweens.add({ targets: j.img, x: j.x, y: jy, angle: 0, duration: 300, ease: 'Back.easeOut', onComplete: () => j.img.setDepth(15) });
        if (!need.every((n, i) => got[i] >= n)) return;
        off();
        this.marks.spice = Phaser.Math.Clamp(1 - 0.12 * got.reduce((a, g, i) => a + g - need[i], 0), 0.5, 1);
        this.sfx('chime', { volume: 0.5 });
        this.tweens.add({ targets: card, x: '-=450', duration: 400, delay: 400, onComplete: () => card.forEach((c) => c.destroy()) });
        for (const q of jars) this.tweens.add({ targets: [q.img, q.tag], y: '+=500', duration: 400, delay: 350, onComplete: () => { q.img.destroy(); q.tag.destroy(); } });
        this.wait(600, stirStep);
      };
      const off = () => { this.input.off('pointerdown', down); this.input.off('pointermove', move); this.input.off('pointerup', up); };
      this.input.on('pointerdown', down); this.input.on('pointermove', move); this.input.on('pointerup', up);
    };

    const stirStep = () => {
      this.setStep(1, 'stir');
      this.say('stir');
      const spoon = this.add.image(bx, by - 40, 'pryaniki.spoon').setOrigin(0.17, 0.5).setDepth(11.8).setScale(this.sc);
      let p = 0, rot = 0, last = 0;
      this.info = { ...this.info, stirX: bx, stirY: by, stirR: 80 * bs };
      const off = stir(this, bx, by, 240, (_t, d) => {
        if (p >= 1) return;
        rot += d * Math.PI * 2;
        p = Math.min(1, p + d / 2.5);
        spoon.setPosition(bx + Math.cos(rot) * 60 * bs, by - 10 + Math.sin(rot) * 18 * bs).setAngle(-30 + Math.sin(rot) * 12);
        const c = Math.cos(d * 6), s = Math.sin(d * 6);
        for (const b of blobs) { b.a = 1 - p; const x = b.x * c - b.y * 3 * s; b.y = (b.x * s + b.y * 3 * c) / 3; b.x = x; }
        redraw();
        dough.setAlpha(Math.min(1, p * 1.6));
        drawBlob(dough, 70 + p * 22, 40 + p * 8, 1.1 - p * 0.5, rot, lerpColor(0xf0d6a6, DOUGH_RAW, p), 0);
        const now = this.time.now;
        if (now - last > 260) { last = now; this.sfx('stir', { volume: 0.5 }); }
        if (p < 1) return;
        off();
        this.sfx('chime', { volume: 0.6 });
        this.juice.sparkle(bx, by - 20, FOCAL.gold, 14);
        this.tweens.add({ targets: spoon, alpha: 0, x: '+=200', duration: 400, onComplete: () => spoon.destroy() });
        this.wait(500, () => {
          layers.destroy();
          for (const o of bowl) this.tweens.add({ targets: o, x: '-=620', duration: 500, ease: 'Cubic.easeIn', onComplete: () => o.destroy() });
          this.startKnead(dough);
        });
      });
    };
  }

  // ───────────────────────── 1d. knead and chill ─────────────────────────
  private startKnead(dough: Phaser.GameObjects.Graphics): void {
    this.setStep(1, 'knead');
    this.say('knead');
    const cx = W / 2, cy = this.T + this.bh * 0.48, need = 9, col = DOUGH_RAW;
    const base = dough.scaleX * 1.45;
    this.tweens.add({ targets: dough, y: cy, scaleX: base, scaleY: base, duration: 500, ease: 'Bounce.easeOut', onComplete: () => { this.sfx('thud', { volume: 0.6 }); this.juice.puff(cx, cy + 40, 0xffffff, 12); } });
    let n = 0, acc = 0, sq = 0, ang = 0;
    this.info = { ...this.info, kneadX: cx, kneadY: cy };
    this.stepUpdate = (dt) => {
      sq += (0 - sq) * Math.min(1, dt * 6);
      const h = Math.abs(Math.cos(ang));
      if (sq > 0.005) dough.setScale(base * (1 + sq * (h - 0.4)), base * (1 - sq * (h - 0.3)));
    };
    const off = swipe(this, { x: 60, y: cy - 190, w: W - 120, h: 380 }, (s) => {
      if (n >= need) return;
      acc += s.len; ang = Math.atan2(s.dy, s.dx); sq = Math.min(0.32, sq + s.len / 700);
      if (acc < 230) return;
      acc = 0; n++;
      drawBlob(dough, 92, 48, 0.6 * (1 - n / need), n * 0.9, col, 0.4 * (1 - n / need));
      this.sfx('squish', { volume: 0.4, pitch: 0.8 + n * 0.04 });
      this.juice.puff(s.x1, cy + 50, 0xffffff, 4);
      if (n < need) return;
      off();
      this.stepUpdate = undefined;
      this.say('chill');
      this.sfx('chime', { volume: 0.5 });
      const ball = this.add.image(cx, cy, 'pryaniki.ball').setScale(1.15 * this.sc).setDepth(30).setAlpha(0);
      this.tweens.add({ targets: ball, alpha: 1, duration: 300, onComplete: () => { dough.destroy(); chill(ball); } });
    });
    const chill = (ball: Img) => {
      this.setStep(1, 'chill');
      const wr = this.kitchen.windowRect, wx = wr.x + wr.w / 2, wy = wr.y + wr.h - 50;
      const glow = this.add.image(wx, wr.y + wr.h / 2, 'glow').setTint(0x9fd0ff).setBlendMode('ADD').setScale(3.2).setAlpha(0.25).setDepth(29);
      const pulse = this.tweens.add({ targets: glow, alpha: 0.6, duration: 700, yoyo: true, repeat: -1 });
      this.info = { ...this.info, winX: wx, winY: wy };
      makeDraggable(this, ball, { onPick: () => this.sfx('tap'), onDrop: (x, y) => {
        if (Math.abs(x - wx) > 190 || Math.abs(y - wy) > 190) return false;
        ball.disableInteractive(); pulse.stop();
        this.setStep(1, 'cooling'); this.say('cooling'); this.sfx('thud', { volume: 0.4 });
        this.tweens.add({ targets: ball, x: wx, y: wy, scale: 0.85, duration: 300 });
        const fr = this.add.particles(wx, wr.y + 20, 'spark', { x: { min: -110, max: 110 }, speedY: { min: 40, max: 110 }, speedX: { min: -20, max: 20 }, scale: { start: 0.4, end: 0 }, lifespan: 1700, frequency: 70, tint: 0xdff0ff, blendMode: 'ADD' }).setDepth(31);
        this.tweens.addCounter({ from: 0, to: 1, duration: 3400 * this.k, onUpdate: (tw) => { ball.setTint(lerpColor(0xffffff, 0xc4dcff, tw.getValue() ?? 0)); }, onComplete: () => {
          fr.stop(); this.time.delayedCall(1800, () => fr.destroy()); glow.destroy();
          this.sfx('ding', { volume: 0.5 }); this.say('chilled');
          this.wait(500, () => this.startRoll(ball));
        } });
        return true;
      } });
    };
  }

  protected honeyStream(x: number, y0: number, y1: number): void {
    const g = this.add.graphics().setDepth(11.6);
    const st = { k: 0 };
    this.tweens.add({
      targets: st, k: 1, duration: 500, yoyo: true, hold: 150, onUpdate: () => {
        g.clear();
        g.lineStyle(9 * st.k + 1, 0xe9a23b, 0.95).lineBetween(x, y0, x + 4, y0 + (y1 - y0) * Math.min(1, st.k * 1.5));
        g.lineStyle(3 * st.k, 0xf6c25a, 0.9).lineBetween(x - 2, y0, x + 2, y0 + (y1 - y0) * Math.min(1, st.k * 1.5));
      }, onComplete: () => g.destroy(),
    });
  }
}
