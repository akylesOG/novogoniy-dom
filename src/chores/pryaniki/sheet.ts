import Phaser from 'phaser';
import { makeDraggable, swipe } from '../../core/input';
import { FOCAL, H, W, lerpColor } from '../../core/style';
import { pill, type Pill } from '../../core/ui';
import { drawSheet, newTag, steam } from '../pelmeni/kit';
import { DOUGH_RAW, cookieKey, cutterKey } from './art';
import { DoughScene, tintFor, type Img } from './dough';
import { areaOf, onSheet, overlaps } from './orders';
import { SHAPES, cuttersFor, type ShapeId } from './shapes';

const SHEET = { rx: 262, ry: 182 };
/** Cutter radius on the board (board units). Cutter textures are drawn at R = 72. */
const CR = 64;
const MAX = 12, MIN = 3;

export interface Baked { id: ShapeId; b: number }

/** Steps 2–4: roll evenly → cut as many cookies as fit (scraps re-rolled once) → bake, rotating the tray. */
export abstract class SheetScene extends DoughScene {
  private bc!: Phaser.GameObjects.Container;
  private sheet!: Phaser.GameObjects.Graphics;
  private cutsG!: Phaser.GameObjects.Graphics;
  protected baked: Baked[] = [];
  protected reset(): void { this.baked = []; }

  protected abstract startDecorate(tray: Phaser.GameObjects.Container): void;

  private local(x: number, y: number): { x: number; y: number } { return { x: (x - this.bc.x) / this.bc.scaleX, y: (y - this.bc.y) / this.bc.scaleY }; }

  // ───────────────────────── 2. roll to an even thickness ─────────────────────────
  protected startRoll(ball: Img): void {
    this.setStep(2);
    this.busy = true;
    const cy = this.T + this.bh * 0.42;
    this.bc = this.add.container(W / 2, cy + 750).setDepth(10).setScale(this.sc);
    this.sheet = this.add.graphics(); this.cutsG = this.add.graphics();
    const bumps = this.add.graphics();
    this.bc.add([this.add.image(0, 0, 'pryaniki.board'), this.sheet, bumps, this.cutsG]);
    this.tweens.add({ targets: this.bc, y: cy, duration: 550, ease: 'Cubic.easeOut', onComplete: () => this.juice.arcTo(ball, W / 2, cy, 120, 480, () => {
      ball.destroy();
      this.sfx('thud', { volume: 0.6 }); this.juice.puff(W / 2, cy + 40, 0xffffff, 10);
      go();
    }) });
    const go = () => {
      this.busy = false;
      this.say('roll');
      const cells: { u: number; v: number; h: number }[] = [];
      for (let j = 0; j < 5; j++) for (let i = 0; i < 7; i++) {
        const u = (i - 3) / 3.4, v = (j - 2) / 2.5;
        if (u * u + v * v < 0.95) cells.push({ u, v, h: 1.05 - 0.25 * Math.hypot(u, v) });
      }
      const OK = 0.42, THIN = 0.08;
      let last = 0, said = false, done = false;
      const grow = () => 1 - cells.reduce((a, c) => a + Math.max(0, c.h - OK), 0) / cells.length / 0.63;
      const redraw = () => {
        const g = 0.45 + 0.55 * grow(), rx = SHEET.rx * g, ry = SHEET.ry * g;
        drawSheet(this.sheet, rx, ry, DOUGH_RAW, 5);
        bumps.clear();
        for (const c of cells) { // thick spots are lit humps, thin spots let the board show through
          const x = c.u * rx, y = c.v * ry, k = Math.min(1, Math.max(0, (c.h - OK) / 0.45)), w = rx * 0.4, h = ry * 0.52;
          if (k > 0) {
            bumps.fillStyle(0x9a6a3a, 0.3 * k).fillEllipse(x + 3, y + 7, w, h);
            bumps.fillStyle(lerpColor(DOUGH_RAW, 0xfff0d0, 0.35), 0.75 * k).fillEllipse(x, y, w * 0.92, h * 0.9);
            bumps.fillStyle(0xffffff, 0.35 * k).fillEllipse(x - 7, y - 9, w * 0.45, h * 0.35);
          } else if (c.h < 0.2) bumps.fillStyle(0xb07a48, Math.min(0.5, (0.2 - c.h) * 5)).fillEllipse(x, y, w, h);
        }
      };
      redraw();
      const pin = this.add.image(0, -40, 'pryaniki.pin').setScale(0.62, 0.95).setAlpha(0);
      this.bc.add(pin);
      this.tweens.add({ targets: pin, alpha: 1, y: 0, duration: 380, ease: 'Back.easeOut' });
      const publish = () => { this.info = { boardX: W / 2, boardY: cy, sc: this.sc, thick: cells.filter((c) => c.h > OK).map((c) => ({ x: W / 2 + c.u * SHEET.rx * this.sc, y: cy + c.v * SHEET.ry * this.sc })) }; };
      publish();
      const off = swipe(this, { x: 10, y: cy - 260 * this.sc, w: W - 20, h: 520 * this.sc }, (seg) => {
        if (done) return;
        const a = this.local(seg.x0, seg.y0), b = this.local(seg.x1, seg.y1);
        pin.setPosition(Phaser.Math.Clamp(b.x, -190, 190), Phaser.Math.Clamp(b.y, -200, 200));
        const g = 0.45 + 0.55 * grow(), len = Math.min(80, Math.abs(b.y - a.y) + 0.3 * Math.abs(b.x - a.x));
        for (const c of cells) {
          const x = c.u * SHEET.rx * g, y = c.v * SHEET.ry * g;
          if (y < Math.min(a.y, b.y) - 40 || y > Math.max(a.y, b.y) + 40) continue;
          const f = 1 - Phaser.Math.Clamp((Math.abs(x - pin.x) - 115) / 60, 0, 1);
          c.h *= Math.exp(-0.0022 * len * f);
        }
        redraw(); publish();
        const now = this.time.now;
        if (now - last > 150) { last = now; this.sfx('roll', { volume: 0.5 }); if (Math.random() < 0.4) this.juice.puff(seg.x1, seg.y1 + 20, 0xffffff, 3); }
        const thick = cells.filter((c) => c.h > OK).length;
        if (!said && thick < cells.length * 0.5) { said = true; this.say('rollThick'); }
        if (thick) return;
        done = true; off(); this.busy = true;
        const thin = cells.filter((c) => c.h < THIN).length;
        this.marks.roll = Phaser.Math.Clamp(1 - thin * 0.05, 0.5, 1);
        this.say(thin > 2 ? 'rollThin' : 'rollEven');
        this.sfx('chime', { volume: 0.6 }); this.juice.sparkle(W / 2, cy, 0xffffff, 12);
        this.tweens.add({ targets: bumps, alpha: 0, duration: 400, onComplete: () => bumps.destroy() });
        this.tweens.add({ targets: pin, x: 520, y: -300, angle: 30, alpha: 0, duration: 500, ease: 'Cubic.easeIn', onComplete: () => pin.destroy() });
        this.wait(900, () => this.startCut());
      });
    };
  }

  // ───────────────────────── 3. cut: fit as many as possible ─────────────────────────
  private startCut(): void {
    this.setStep(3);
    const bs = Math.min(1.05 * this.sc, (this.bh * 0.6) / 420), cyB = this.T + 215 * bs + 6;
    this.tweens.add({ targets: this.bc, y: cyB, scaleX: bs, scaleY: bs, duration: 450, ease: 'Cubic.easeInOut' });
    this.showOrders();
    const list = cuttersFor(this.runNo), perRow = Math.ceil(list.length / 2);
    const y1 = this.T + this.bh * 0.76, y2 = this.T + this.bh * 0.9, isc = Math.min(0.56, (y2 - y1) / 175);
    const icons = list.map((c, i) => {
      const row = Math.floor(i / perRow), n = row ? list.length - perRow : perRow, col = i - row * perRow;
      const x = W / 2 + (col - (n - 1) / 2) * Math.min(140, 660 / n), y = row ? y2 : y1;
      const img = this.add.image(x, y + 400, cutterKey(this, c.id)).setScale(isc).setDepth(40);
      this.tweens.add({ targets: img, y, duration: 450, delay: 250 + i * 40, ease: 'Back.easeOut' });
      let tag: Phaser.GameObjects.Container | undefined;
      if (c.isNew) { tag = newTag(this, x + 30, y - 46, this.tt('newTag')); tag.setAlpha(0); this.tweens.add({ targets: tag, alpha: 1, delay: 800, duration: 300 }); }
      return { id: c.id, x, y, img, tag };
    });
    const full = Math.PI * SHEET.rx * SHEET.ry;
    let rx = SHEET.rx, ry = SHEET.ry, round = 1, usedArea = 0;
    let cuts: { id: ShapeId; lx: number; ly: number; img: Img }[] = [];
    const by = Math.min(H - 60, this.T + this.bh * 1.06);
    const bScrap: Pill = pill(this, W / 2 - 170, by, this.tt('scraps'), () => reroll(), { fill: FOCAL.wood, alpha: 1, width: 320, fontSize: 27 });
    const bBake: Pill = pill(this, W / 2 + 170, by, this.tt('toTray'), () => finish(), { fill: FOCAL.pine, alpha: 1, width: 320, fontSize: 27 });
    bScrap.setVisible(false); bBake.setVisible(false);
    const meter = this.txt(W / 2, cyB + 214 * bs + 14, '', 27, 45);
    const fits = (id: ShapeId, lx: number, ly: number) => onSheet(id, lx, ly, CR, rx, ry) && !cuts.some((c) => overlaps({ id, lx, ly }, c, CR));
    /** Snap to the nearest place that fits (a small nudge, so fat fingers can pack tightly). */
    const settle = (id: ShapeId, lx: number, ly: number, max = 34): [number, number] | null => {
      for (let r = 0; r <= max; r += 5) for (let a = 0; a < (r ? 12 : 1); a++) {
        const x = lx + Math.cos(a * 0.5236) * r, y = ly + Math.sin(a * 0.5236) * r;
        if (fits(id, x, y)) return [x, y];
      }
      return null;
    };
    const refresh = () => {
      const n = this.baked.length, u = Math.round((usedArea / full) * 100);
      meter.setText(this.tt('used', { n, p: u }));
      bBake.setVisible(n >= MIN); bScrap.setVisible(round === 1 && n >= MIN);
      if (round > 1) bBake.x = W / 2;
      this.info = { ...this.info, cutters: icons.map((i) => ({ id: i.id, x: i.x, y: i.y })), cut: n, used: usedArea / full, lift: 70, round, scrapX: bScrap.x, bakeX: bBake.x, btnY: by };
    };
    (window as unknown as Record<string, unknown>).__pryanikiSpot = (id: ShapeId) => {
      for (let y = -ry; y < ry; y += 12) for (let x = -rx; x < rx; x += 12) if (fits(id, x, y)) return { x: this.bc.x + x * bs, y: this.bc.y + y * bs };
      return null;
    };
    this.time.delayedCall(700, () => { this.busy = false; this.say('cut'); refresh(); });

    let drag: { id: ShapeId; ghost: Img; home: { x: number; y: number } } | null = null, pressing = false;
    const goHome = (d: NonNullable<typeof drag>) => this.tweens.add({ targets: d.ghost, x: d.home.x, y: d.home.y, scale: isc, alpha: 0, duration: 320, ease: 'Cubic.easeIn', onComplete: () => d.ghost.destroy() });
    const down = (p: Phaser.Input.Pointer) => {
      if (this.busy || pressing || drag) return;
      const hit = icons.filter((i) => Math.hypot(i.x - p.x, i.y - p.y) < 60).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
      if (!hit) return;
      this.sfx('clink', { volume: 0.4 }); this.juice.pop(hit.img, 0.15);
      const ghost = this.add.image(p.x, p.y - 70, cutterKey(this, hit.id)).setDepth(900).setScale(isc);
      this.tweens.add({ targets: ghost, scale: (bs * CR) / 72, duration: 140 });
      drag = { id: hit.id, ghost, home: { x: hit.x, y: hit.y } };
    };
    const move = (p: Phaser.Input.Pointer) => {
      if (!drag || !p.isDown) return;
      drag.ghost.setPosition(p.x, p.y - 70);
      const l = this.local(p.x, p.y - 70);
      drag.ghost.setTint(Math.abs(l.x) < rx && Math.abs(l.y) < ry ? (settle(drag.id, l.x, l.y) ? 0xa8f0b0 : 0xffb0a0) : 0xffffff);
    };
    const up = () => {
      if (!drag) return;
      const d = drag; drag = null;
      const l = this.local(d.ghost.x, d.ghost.y), at = settle(d.id, l.x, l.y);
      d.ghost.clearTint();
      if (!at) {
        if (Math.abs(l.x) < 300 && Math.abs(l.y) < 220) { this.say((l.x / rx) ** 2 + (l.y / ry) ** 2 < 0.7 ? 'cutOverlap' : 'cutOff'); this.nudge(d.ghost); }
        goHome(d); return;
      }
      pressing = true;
      const [lx, ly] = at;
      this.tweens.add({ targets: d.ghost, x: this.bc.x + lx * bs, y: this.bc.y + ly * bs, scale: ((bs * CR) / 72) * 0.94, duration: 110, onComplete: () => {
        this.cutsG.lineStyle(5, 0x8f6232, 1).beginPath();
        SHAPES[d.id].forEach(([x, y], i) => (i ? this.cutsG.lineTo(lx + x * CR, ly + y * CR) : this.cutsG.moveTo(lx + x * CR, ly + y * CR)));
        this.cutsG.closePath(); this.cutsG.strokePath();
        const img = this.add.image(lx, ly, cookieKey(this, d.id, 0)).setScale(CR / 160);
        this.bc.add(img);
        cuts.push({ id: d.id, lx, ly, img });
        this.baked.push({ id: d.id, b: 0 });
        usedArea += areaOf(d.id) * CR * CR;
        this.sfx('thud', { volume: 0.5, pitch: 1.3 }); this.sfx('pop', { volume: 0.45, pitch: 1 + this.baked.length * 0.04 });
        this.juice.puff(d.ghost.x, d.ghost.y + 30, 0xffffff, 6); this.juice.pop(img, 0.1);
        for (const r of this.orders) if (r.o.s === d.id) this.juice.pop(r.card, 0.04);
        goHome(d);
        pressing = false;
        refresh();
        const n = this.baked.length;
        if (n >= MAX) { this.busy = true; this.wait(500, () => finish(true)); } else if (n === MIN) this.say('cutMore'); else if (n < MIN) this.say('cutLeft', { n: MIN - n });
      } });
    };
    this.input.on('pointerdown', down); this.input.on('pointermove', move); this.input.on('pointerup', up);

    // scraps: cookies hop off the board, the rest is squeezed into a ball and rolled again, a bit smaller
    const reroll = () => {
      if (round > 1 || this.busy || pressing) return;
      round = 2; this.busy = true;
      this.sub = 'reroll';
      bScrap.setVisible(false); bBake.setVisible(false);
      this.sfx('peel', { volume: 0.5 });
      cuts.forEach((c, i) => this.tweens.add({ targets: c.img, y: -420, x: 380, scale: 0.1, alpha: 0, duration: 420, delay: i * 40, ease: 'Cubic.easeIn', onComplete: () => c.img.destroy() }));
      cuts = [];
      this.cutsG.clear();
      const k = Math.sqrt(Math.max(0.15, 1 - usedArea / full)) * 0.98;
      const st = { g: 1 };
      this.tweens.add({ targets: st, g: 0.4, duration: 600, ease: 'Back.easeIn', onUpdate: () => drawSheet(this.sheet, SHEET.rx * st.g, SHEET.ry * st.g, DOUGH_RAW, 5 + st.g * 6), onComplete: () => {
        this.sfx('squish', { volume: 0.5 });
        this.say('reroll');
        const pin = this.add.image(0, 0, 'pryaniki.pin').setScale(0.8, 0.95);
        this.bc.add(pin);
        let p = 0, last = 0;
        this.info = { ...this.info, sub2: 'roll', boardX: this.bc.x, boardY: this.bc.y };
        const off = swipe(this, { x: 10, y: this.bc.y - 230 * bs, w: W - 20, h: 460 * bs }, (s) => {
          if (p >= 1) return;
          p = Math.min(1, p + Math.abs(s.dy) / (1500 * this.sc));
          pin.y = Phaser.Math.Clamp(this.local(s.x1, s.y1).y, -190, 190);
          rx = SHEET.rx * (0.4 + (k - 0.4) * p); ry = SHEET.ry * (0.4 + (k - 0.4) * p);
          drawSheet(this.sheet, rx, ry, DOUGH_RAW, 9);
          if (this.time.now - last > 150) { last = this.time.now; this.sfx('roll', { volume: 0.5 }); }
          if (p < 1) return;
          off();
          this.tweens.add({ targets: pin, alpha: 0, x: 500, duration: 400, onComplete: () => pin.destroy() });
          this.sub = ''; this.busy = false;
          this.sfx('chime', { volume: 0.5 });
          this.say('cutAgain');
          refresh();
        });
      } });
    };
    const finish = (force = false) => {
      if ((this.busy && !force) || pressing || this.step !== 3) return;
      this.busy = true;
      this.input.off('pointerdown', down); this.input.off('pointermove', move); this.input.off('pointerup', up);
      this.marks.cut = Phaser.Math.Clamp(0.35 + (usedArea / full) * 1.1, 0, 1);
      meter.destroy(); bScrap.destroy(); bBake.destroy();
      for (const ic of icons) { ic.tag?.destroy(); this.tweens.add({ targets: ic.img, y: '+=500', duration: 400, ease: 'Cubic.easeIn', onComplete: () => ic.img.destroy() }); }
      this.startBake();
    };
  }

  // ───────────────────────── 4. bake ─────────────────────────
  private startBake(): void {
    this.setStep(4, 'tray');
    this.sfx('peel', { volume: 0.5 });
    this.tweens.add({ targets: this.bc, x: -500, duration: 500, ease: 'Cubic.easeIn', onComplete: () => this.bc.destroy() });
    const so = this.sc, ox = W / 2, oy = this.T + this.bh * 0.29;
    const oven = this.add.image(ox, oy, 'pryaniki.oven').setScale(so).setDepth(20);
    const hingeY = oy + 180 * so;
    const door = this.add.image(ox, hingeY, 'pryaniki.ovenDoor').setOrigin(0.5, 1).setScale(so).setDepth(21);
    const winY = hingeY - 110 * so, winW = 330 * so, winH = 160 * so;
    const glare = this.add.image(ox, winY, 'pryaniki.glare').setScale(so).setDepth(23);
    const glow = this.add.image(ox, winY, 'glow').setTint(0xff9a3c).setBlendMode('ADD').setScale(winW / 90, winH / 90).setAlpha(0).setDepth(24);
    const parts = [oven, door, glare, glow];
    for (const o of parts) { o.x += 700; this.tweens.add({ targets: o, x: '-=700', duration: 650, delay: 150, ease: 'Cubic.easeOut' }); }

    // tray: up to 12 cookies in one or two rows
    const n = this.baked.length, rows = n > 4 ? 2 : 1, per = Math.ceil(n / rows);
    const cell = (i: number, w: number, h: number) => {
      const r = Math.floor(i / per), m = r ? n - per : per;
      return { x: ((i - r * per) - (m - 1) / 2) * (w / per), y: rows > 1 ? (r - 0.5) * h * 0.48 : 0 };
    };
    const ty = this.T + this.bh * 0.84, ts = 0.95 * so, cs = rows > 1 ? Math.min(0.28, 0.27 * (6 / per)) : 0.36;
    const tray = this.add.container(ox, ty + 500).setDepth(30).setScale(ts);
    tray.add(this.add.image(0, 0, 'pryaniki.tray'));
    const onTray = this.baked.map((c, i) => { const q = cell(i, 500, 196); const im = this.add.image(q.x, q.y - 4, cookieKey(this, c.id, 0)).setScale(cs); tray.add(im); return im; });
    this.tweens.add({ targets: tray, y: ty, duration: 600, delay: 300, ease: 'Back.easeOut' });
    tray.setSize(560, 256);
    const door01 = (open: boolean, then?: () => void) => { this.sfx('lid', { volume: 0.5 }); this.tweens.add({ targets: door, scaleY: open ? -0.3 * so : so, duration: 280, ease: open ? 'Cubic.easeOut' : 'Bounce.easeOut', onComplete: () => then?.() }); };
    this.time.delayedCall(950, () => {
      this.busy = false;
      this.say('tray');
      this.info = { ...this.info, trayX: ox, trayY: ty, ovenX: ox, ovenY: winY };
      tray.setInteractive({ useHandCursor: true });
      makeDraggable(this, tray, { liftY: 20, onPick: () => this.sfx('clink', { volume: 0.4 }), onDrop: (x, y) => {
        if (Math.abs(x - ox) > 280 * so || Math.abs(y - winY) > 210 * so) return false;
        tray.disableInteractive();
        this.busy = true;
        door01(true, () => this.tweens.add({ targets: tray, x: ox, y: oy + 70 * so, scaleX: ts * 0.7, scaleY: ts * 0.5, duration: 380, ease: 'Cubic.easeIn', onComplete: () => { tray.setVisible(false); door01(false, bakeLoop); } }));
        return true;
      } });
    });

    const is = Math.min(0.2, 0.158 * (rows > 1 ? 6 / per : 1.6)) * so;
    const inside = this.baked.map((c, i) => { const q = cell(i, winW * 0.95, winH); return this.add.image(ox + q.x, winY + q.y, cookieKey(this, c.id, 0)).setScale(is).setDepth(22).setVisible(false); });

    const bakeLoop = () => {
      this.setStep(4, 'bake');
      this.busy = false;
      this.say('baking');
      inside.forEach((i) => i.setVisible(true));
      this.sfx('fire', { volume: 0.3 });
      const lv = this.baked.map(() => 0);
      let t = 0, base = 0, stage = 0, open = false, took = false, crack = 2;
      const rot = pill(this, ox, this.T + this.bh * 0.74, this.tt('rotate'), () => rotate(), { fill: FOCAL.wood, alpha: 1, width: 360, icon: '↻' }).setAlpha(0.45);
      const smoke = steam(this, ox, winY - 90 * so, 260 * so, 35, 170).setParticleTint(0x9a8a88); smoke.stop();
      const rotate = () => {
        if (open || took) return;
        if (base < 0.28) { this.say('rotEarly'); return; }
        open = true;
        this.info = { ...this.info, rotated: true };
        door01(true);
        inside.forEach((im) => this.tweens.add({ targets: im, x: 2 * ox - im.x, y: 2 * winY - im.y, duration: 520, delay: 240 * this.k, ease: 'Cubic.easeInOut' }));
        this.sfx('clink', { volume: 0.4 });
        this.time.delayedCall(240 * this.k + 560, () => door01(false, () => { open = false; this.say('rotated'); this.sfx('sparkle', { volume: 0.3 }); }));
      };
      this.stepUpdate = (dt) => {
        if (took) return;
        t += dt;
        glow.setAlpha(open ? 0.15 : 0.36 + 0.1 * Math.sin(t * 3) + 0.08 * Math.min(1, base));
        if (open) return;
        crack -= dt; if (crack < 0) { crack = 2.5; this.sfx('crackle', { volume: 0.2 }); }
        const rate = (base < 1 ? 0.085 : 0.05) / this.k;
        base = Math.min(1.6, base + dt * rate);
        lv.forEach((v, i) => { // the left side of the oven is hotter
          lv[i] = Math.min(1.6, v + dt * rate * (1 - 0.3 * Phaser.Math.Clamp((inside[i].x - ox) / (winW * 0.45), -1, 1)));
          inside[i].setTint(tintFor(lv[i]));
          const puff = Math.min(1, lv[i] / 0.6);
          inside[i].setScale(is * (0.86 + 0.2 * puff + 0.012 * Math.sin(t * 5 + i) * (1 - puff)));
        });
        this.info = { ...this.info, bake: base, rotX: ox, rotY: rot.y, tapX: ox, tapY: winY };
        if (stage === 0 && base >= 0.42) { stage = 1; rot.setAlpha(1); if (!this.info.rotated) { this.say('rotHint'); this.juice.pop(rot, 0.08); this.sfx('tick', { volume: 0.5 }); } }
        if (stage === 1 && base >= 0.8) { stage = 2; this.say('golden'); this.sfx('ding', { volume: 0.6 }); this.juice.sparkle(ox, winY, FOCAL.gold, 14); }
        if (stage === 2 && base >= 1.15) { stage = 3; this.say('hurry'); smoke.start(); }
      };
      this.taps.set((x, y) => {
        if (took || open || Math.abs(x - ox) > 250 * so || Math.abs(y - oy) > 200 * so) return;
        if (base < 0.5) { this.say('early'); this.juice.wobble(door, 3); this.sfx('wrong', { volume: 0.3 }); return; }
        took = true;
        this.taps.set(undefined);
        this.stepUpdate = undefined;
        smoke.stop(); this.time.delayedCall(1800, () => smoke.destroy());
        rot.destroy();
        const score = (p: number) => Phaser.Math.Clamp(1 - Math.max(0, 0.74 - p, p - 1.12) * 1.6, 0.4, 1);
        this.baked.forEach((c, i) => { c.b = Math.round(lv[i] * 20) * 5; });
        this.marks.bake = lv.reduce((a, p) => a + score(p), 0) / n;
        takeOut(base, lv);
      });
    };

    const takeOut = (base: number, lv: number[]) => {
      this.setStep(4, 'out');
      this.busy = true;
      this.tweens.add({ targets: glow, alpha: 0, duration: 300 });
      door01(true, () => {
        inside.forEach((i) => i.destroy());
        onTray.forEach((im, i) => im.setTint(tintFor(lv[i])));
        tray.setVisible(true).setPosition(ox, oy + 70 * so).setScale(ts * 0.7, ts * 0.5);
        this.tweens.add({ targets: tray, x: ox, y: ty, scaleX: ts, scaleY: ts, duration: 500, ease: 'Back.easeOut' });
        this.time.delayedCall(400, () => door01(false));
        const st = steam(this, ox, ty - 30, 400 * ts, 35, 120);
        this.time.delayedCall(1600, () => st.stop());
        this.time.delayedCall(3400, () => st.destroy());
        const spread = Math.max(...lv) - Math.min(...lv);
        this.say(base < 0.72 ? 'pale' : base > 1.3 ? 'burnt' : base > 1.12 ? 'dark' : spread > 0.34 ? 'uneven' : 'perfect');
        this.sfx('sparkle', { volume: 0.5 });
        this.time.delayedCall(2200, () => {
          for (const o of parts) this.tweens.add({ targets: o, x: '+=720', duration: 600, ease: 'Cubic.easeIn', onComplete: () => o.destroy() });
          this.startDecorate(tray);
        });
      });
    };
  }
}
