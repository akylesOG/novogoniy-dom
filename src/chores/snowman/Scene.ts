import { addSnowStreaks, applyCinematicLook } from '../../core/look';
import Phaser from 'phaser';
import { ChoreScene } from '../../core/ChoreScene';
import { dayKey, phase as clockPhase, type DayPhase } from '../../core/clock';
import { store } from '../../core/save';
import { FOCAL, H, W, lerpColor } from '../../core/style';
import { pill, type Pill } from '../../core/ui';
import { createKid, preloadKid, type Kid } from '../../kid';
import { EXTERIOR_TINT } from '../../scenes/hub/paint';
import { groundTint } from '../../scenes/hub/yard';
import { addBackdrop, addSnow } from '../../world';
import { RES, ensureBallArt, ensureBowl, ensureItemArt, ensureSled } from './art';
import { CENTER, HIT_R, buildFigure, itemImage, itemPose, makeBall, sizeBall, type BallView, type Figure } from './figure';
import {
  BANDS, R0, armTip, countParts, grow, isDressed, isState, quality, rng, seedOf, snap, stackOffset, STACK_K,
  type Kind, type SavedItem, type SnapCtx, type SnowmanState, type Spot,
} from './geom';
import { addScenery } from './scenery';
import { makeBuka } from './buka';

type Step = 'roll' | 'stack' | 'dress' | 'done';

interface Ball extends BallView {
  r: number; gx: number; gy: number; rot: number;
  shadow: Phaser.GameObjects.Image;
  done: boolean; stacked: boolean;
  rest: { gx: number; gy: number };
}

interface Item {
  id: number;
  k: Kind;
  img: Phaser.GameObjects.Image;
  sp: Spot | null;           // placed on the figure
  slot: Slot | null;         // home on the sled (null for coal: comes from the bowl)
}
interface Slot { x: number; y: number; sc: number; a: number; f?: boolean; depth: number }

const D = { trail: 12, shadow: 15, kid: 100, sled: 600, sledItems: 610, ring: 880, drag: 900 };
const depthAt = (gy: number) => 100 + gy * 0.2;
const MAX_COAL = 16;
const LIFT = 46;

export default class SnowmanScene extends ChoreScene {
  constructor() { super('snowman'); }

  private ph: DayPhase = 'day';

  private ballTint = 0xffffff;
  private itemTint = 0xffffff;
  private step: Step = 'roll';
  private balls: Ball[] = [];
  private active = 0;
  private grab: { dx: number; dy: number } | null = null;
  private carry: { b: Ball; dx: number; dy: number } | null = null;
  private drag: { it: Item; dx: number; dy: number } | null = null;
  private ring!: Phaser.GameObjects.Graphics;
  private target!: Phaser.GameObjects.Image;
  private rt!: Phaser.GameObjects.RenderTexture;
  private rtY = 0;
  private rtDirty = false;
  private trailCol = 0;
  private trailAcc = 0;
  private stepAcc = 0;
  private lastStep = 0;
  private lastPuff = 0;
  private inBand = false;
  private rolled = 0;
  private fieldTop = 0;
  private fieldBottom = 0;
  private sledTop = 0;
  private kid?: Kid;
  private fig: Figure | null = null;
  private off: [number, number] = [0, 0];
  private items: Item[] = [];
  private nextId = 1;
  private bowl = { x: 0, y: 0, img: null as Phaser.GameObjects.Image | null };
  private doneBtn?: Pill;
  private bukaBtn?: Pill;
  private doneShown = false;
  private revisit = false;
  private busy = false;
  private hintKey = '';
  private rand: () => number = Math.random;

  preload(): void { preloadKid(this); }

  protected build(): void {
    this.reset();
    this.ph = clockPhase();
    const ext = EXTERIOR_TINT[this.ph];
    this.ballTint = ext;
    this.itemTint = lerpColor(0xffffff, ext, 0.6);
    this.rand = rng(seedOf(`snowman:${dayKey()}`));

    addBackdrop(this, { kind: 'outdoor', horizon: 1 });
    const { geo } = addScenery(this, this.ph);

    this.fieldTop = geo.fenceY + 26;
    this.sledTop = H - 165;
    this.fieldBottom = this.sledTop - 8;
    ensureBallArt(this);
    ensureItemArt(this);

    // trail layer: where the ball picked up snow the field shows a darker, packed track
    this.rtY = geo.fenceY - 10;
    this.rt = this.add.renderTexture(0, this.rtY, W, H - this.rtY).setOrigin(0).setDepth(D.trail);
    this.trailCol = lerpColor(groundTint(this.ph), 0x8495c0, 0.42);

    this.ring = this.add.graphics().setDepth(D.ring);
    this.target = this.add.image(0, 0, 'glow').setTint(0xfff2c6).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0).setDepth(D.ring);

    this.buildSled();
    this.kid = createKid(this, 92, geo.houseBase + 118, { scale: H < 1250 ? 0.32 : 0.36 });
    this.kid.setDepth(depthAt(geo.houseBase + 118));
    this.kid.lookAt(W);

    addSnow(this, { density: 0.35, depth: 950 });
    addSnowStreaks(this);
    applyCinematicLook(this);

    this.doneBtn = pill(this, this.rows.right - 100, this.rows.top + 38, this.tt('done'), () => this.finish(),
      { icon: '✓', fill: FOCAL.pine, alpha: 1, width: 190 });
    this.doneBtn.setVisible(false);

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.onDown(p));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.onMove(p));
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => this.onUp(p));
    this.input.on('pointerupoutside', (p: Phaser.Input.Pointer) => this.onUp(p));

    const saved = store.chore('snowman').state;
    if (store.isDoneToday('snowman') && isState(saved) && saved.day === dayKey()) this.restore(saved);
    else this.spawnBall(0);

    this.bukaBtn = pill(this, W / 2, this.rows.top + 220, this.tt('callBuka'), () => this.callBuka(),
      { icon: '❄', fill: 0x4a5a86, alpha: 0.92, width: 340, height: 70, fontSize: 28 });
    this.bukaBtn.setDepth(2001).setVisible(this.revisit);
    const hook = Object.assign(() => this.debugInfo(), { callBuka: () => this.callBuka() });
    (window as unknown as { __snowman: unknown }).__snowman = hook;
  }

  private reset(): void {
    this.step = 'roll'; this.balls = []; this.active = 0; this.grab = null; this.carry = null; this.drag = null;
    this.items = []; this.fig = null; this.off = [0, 0]; this.doneShown = false; this.revisit = false; this.busy = false;
    this.hintKey = ''; this.rolled = 0; this.inBand = false; this.nextId = 1;
  }

  update(): void {
    if (this.rtDirty) { this.rt.render(); this.rtDirty = false; }
  }

  private say(key: string): void {
    if (key === this.hintKey) return;
    this.hintKey = key;
    this.setHint(this.tt(key));
  }

  // ── ROLL ──────────────────────────────────────────────────────────────────────────────────────

  private spawnBall(i: number): void {
    const r = R0;
    let gx = 360, gy = (this.fieldTop + this.fieldBottom) / 2;
    for (let t = 0; t < 30; t++) {
      const x = 150 + this.rand() * 420, y = this.fieldTop + 70 + this.rand() * (this.fieldBottom - this.fieldTop - 110);
      const free = this.balls.every((b) => Math.hypot(b.gx - x, (b.gy - b.r) - (y - r)) > b.r + 150);
      gx = x; gy = y;
      if (free) break;
    }
    const v = makeBall(this, r, this.rand() * 6, this.ballTint);
    const shadow = this.add.image(gx, gy + 2, 'snowman.shadow').setDepth(D.shadow).setTint(this.ballTint);
    const b: Ball = { ...v, r, gx, gy, rot: 0, shadow, done: false, stacked: false, rest: { gx, gy } };
    this.balls[i] = b;
    this.active = i;
    this.syncBall(b);
    v.cont.setScale(0.01);
    this.tweens.add({ targets: v.cont, scale: 1, duration: 380, ease: 'Back.easeOut' });
    this.juice.puff(gx, gy - r, FOCAL.snow, 8);
    this.sfx('pop', { volume: 0.3, pitch: 1.2 });
    this.inBand = false;
    this.rolled = 0;
    this.say(`roll${i}`);
    this.drawRing();
  }

  private syncBall(b: Ball): void {
    b.cont.setPosition(b.gx, b.gy - b.r).setDepth(depthAt(b.gy));
    sizeBall(b, b.r);
    b.body.setRotation(b.rot);
    const k = (b.r * 1.9) / 124;
    b.shadow.setPosition(b.gx, b.gy + 2).setScale(k, k);
  }

  private drawRing(): void {
    const g = this.ring;
    g.clear();
    if (this.step !== 'roll') return;
    const b = this.balls[this.active];
    if (!b || b.done) return;
    const band = BANDS[this.active];
    const cx = b.gx, cy = b.gy - b.r;
    const ok = b.r >= band.min;
    // the target size band: a soft annulus between min and max, centred on the ball
    g.lineStyle(band.max - band.min, ok ? FOCAL.gold : 0xffffff, ok ? 0.3 : 0.16);
    g.strokeCircle(cx, cy, (band.min + band.max) / 2);
    g.lineStyle(2.5, ok ? FOCAL.gold : 0xffffff, ok ? 0.75 : 0.5);
    g.strokeCircle(cx, cy, band.min);
  }

  private rollTo(tx: number, ty: number): void {
    const b = this.balls[this.active];
    const band = BANDS[this.active];
    let gx = Phaser.Math.Clamp(tx, b.r + 6, W - b.r - 6);
    let gy = Phaser.Math.Clamp(ty, this.fieldTop, this.fieldBottom);
    const dx = gx - b.gx, dy = gy - b.gy, L = Math.hypot(dx, dy);
    if (L < 0.5) return;
    const n = Math.ceil(L / Math.max(3, b.r * 0.18));
    const ux = dx / L, uy = dy / L, seg = L / n;
    for (let i = 0; i < n; i++) {
      b.gx += ux * seg; b.gy += uy * seg;
      b.r = grow(b.r, seg, band.cap);
      // spin with the horizontal motion, a little with the vertical too (so it never looks frozen)
      b.rot += (ux * seg) / b.r + (uy * seg) / b.r * 0.35 * (ux >= 0 ? 1 : -1);
      this.trailAcc += seg;
      if (this.trailAcc >= b.r * 0.2) { this.trailAcc = 0; this.stampTrail(b); }
    }
    gx = b.gx; gy = b.gy;
    this.rolled += L;
    this.syncBall(b);
    // sound: soft crunch steps, rate-limited, deeper as the ball grows
    this.stepAcc += L;
    const now = this.time.now;
    if (this.stepAcc > 46 && now - this.lastStep > 110) {
      this.stepAcc = 0; this.lastStep = now;
      this.sfx(this.rand() < 0.25 ? 'crunch' : 'roll', { volume: 0.16 + b.r / 700, pitch: 1.35 - b.r / 260 });
    }
    if (now - this.lastPuff > 240 && L > 6) {
      this.lastPuff = now;
      this.juice.puff(gx - ux * b.r * 0.8, gy - 6, FOCAL.snow, 3);
    }
    const ok = b.r >= band.min;
    if (ok && !this.inBand) {
      this.inBand = true;
      this.sfx('ding', { volume: 0.22, pitch: 1 + this.active * 0.12 });
      this.juice.sparkle(gx, gy - b.r * 2, FOCAL.gold, 6);
    }
    if (ok) this.say(b.r > band.max ? 'tooBig' : 'ready');
    this.drawRing();
  }

  private stampTrail(b: Ball): void {
    const s = b.r / 32;
    this.rt.stamp('snowman.brush', undefined, b.gx, b.gy - b.r * 0.08 - this.rtY, {
      scaleX: s * 0.62, scaleY: s * 0.24, tint: this.trailCol, alpha: 0.32,
    });
    this.rtDirty = true;
  }

  private releaseBall(): void {
    const i = this.active, b = this.balls[i];
    const band = BANDS[i];
    if (b.r < band.min) {
      if (this.rolled > 20) this.say('bigger');
      this.juice.squash(b.cont, 0.04);
      return;
    }
    b.done = true;
    this.busy = true;
    this.ring.clear();
    this.sfx('thud', { volume: 0.32, pitch: 1.15 - i * 0.08 });
    this.juice.squash(b.cont, 0.07);
    this.juice.puff(b.gx, b.gy - 4, FOCAL.snow, 10);
    if (i === 0) this.kid?.cheer(); else this.kid?.wave();
    this.kid?.lookAt(b.gx);
    const next = () => {
      b.rest = { gx: b.gx, gy: b.gy };
      this.busy = false;
      if (i < 2) this.spawnBall(i + 1);
      else this.startStack();
    };
    if (i === 0) this.settleBig(b, next);
    else this.time.delayedCall(420, next);
  }

  /** The big ball becomes the base: if it was left too close to an edge, it rolls gently into a roomy spot. */
  private settleBig(b: Ball, done: () => void): void {
    const est = b.r * 4.4;
    const minGy = Math.min(this.fieldBottom - 60, this.rows.top + 210 + est);
    const maxGy = this.fieldBottom - 52;
    const gx = Phaser.Math.Clamp(b.gx, b.r + 80, W - b.r - 80);
    const gy = Phaser.Math.Clamp(b.gy, minGy, Math.max(minGy, maxGy));
    const d = Math.hypot(gx - b.gx, gy - b.gy);
    if (d < 2) { this.time.delayedCall(420, done); return; }
    const from = { x: b.gx, y: b.gy, rot: b.rot };
    const st = { t: 0 };
    this.sfx('snowstep', { volume: 0.25, pitch: 0.8 });
    this.tweens.add({
      targets: st, t: 1, duration: 500 + d * 2, ease: 'Sine.easeInOut', delay: 250,
      onUpdate: () => {
        b.gx = from.x + (gx - from.x) * st.t;
        b.gy = from.y + (gy - from.y) * st.t;
        b.rot = from.rot + ((gx - from.x) * st.t) / b.r;
        this.syncBall(b);
      },
      onComplete: () => { this.juice.squash(b.cont, 0.04); done(); },
    });
  }

  // ── STACK ─────────────────────────────────────────────────────────────────────────────────────

  private startStack(): void {
    this.step = 'stack';
    this.say('stack1');
    this.pulse(this.balls[1]);
  }

  private pulse(b: Ball): void {
    this.tweens.add({ targets: b.cont, scale: 1.06, duration: 260, yoyo: true, repeat: 1, ease: 'Sine.easeInOut' });
  }

  /** World centre where ball i lands, given an x offset. */
  private landing(i: 1 | 2, offX: number): { x: number; y: number } {
    const below = this.balls[i - 1], b = this.balls[i];
    const bc = { x: below.gx, y: below.gy - below.r };
    return { x: bc.x + offX, y: bc.y - (below.r + b.r) * STACK_K };
  }

  private nextStack(): 1 | 2 | 0 {
    if (!this.balls[1].stacked) return 1;
    if (!this.balls[2].stacked) return 2;
    return 0;
  }

  private dropBall(b: Ball): void {
    const i = this.balls.indexOf(b) as 1 | 2;
    const below = this.balls[i - 1];
    const cx = b.gx, cy = b.gy - b.r;
    const ideal = this.landing(i, 0);
    this.target.setAlpha(0);
    if (Math.hypot(cx - ideal.x, cy - ideal.y) > below.r * 1.6 + b.r * 0.4) {
      // not over the snowman: roll softly back to where it was resting
      this.say('stackMiss');
      this.busy = true;
      this.tweens.add({
        targets: b, gx: b.rest.gx, gy: b.rest.gy, duration: 420, ease: 'Back.easeOut',
        onUpdate: () => this.syncBall(b),
        onComplete: () => { b.shadow.setAlpha(1); b.cont.setScale(1); this.juice.wobble(b.cont, 5); this.busy = false; this.syncBall(b); },
      });
      this.sfx('snowstep', { volume: 0.2 });
      return;
    }
    const offX = stackOffset(cx - ideal.x, below.r);
    this.off[i - 1] = offX;
    const land = this.landing(i, offX);
    this.busy = true;
    this.tweens.add({
      targets: b, gx: land.x, gy: land.y + b.r, duration: 220, ease: 'Quad.easeIn',
      onUpdate: () => { this.syncBall(b); b.cont.setDepth(below.cont.depth + 1); },
      onComplete: () => {
        b.stacked = true;
        b.cont.setScale(1);
        this.syncBall(b);
        b.cont.setDepth(below.cont.depth + 1);
        b.shadow.setVisible(false);
        this.juice.squash(below.cont, 0.05);
        this.juice.squash(b.cont, 0.08);
        this.juice.puff(land.x, land.y + b.r * 0.85, FOCAL.snow, 10);
        this.sfx('thud', { volume: 0.35, pitch: 1 - i * 0.05 });
        this.kid?.wave();
        this.busy = false;
        if (i === 1) { this.say('stack2'); this.pulse(this.balls[2]); }
        else this.time.delayedCall(300, () => this.startDress());
      },
    });
  }

  // ── DRESS ─────────────────────────────────────────────────────────────────────────────────────

  private startDress(): void {
    const big = this.balls[0];
    const r = this.balls.map((b) => b.r);
    const rot = this.balls.map((b) => b.rot);
    this.makeFigure(r, [this.off[0], this.off[1]], rot, big.gx, big.gy);
    for (const b of this.balls) { b.cont.destroy(); b.shadow.destroy(); }
    this.step = 'dress';
    this.say('dress');
    this.sfx('sparkle', { volume: 0.3 });
    this.juice.sparkle(big.gx, big.gy - this.fig!.g.rb * 3, FOCAL.gold, 10);
    // nudge the sled items
    this.items.forEach((it, k) => this.time.delayedCall(k * 60, () => this.tweens.add({ targets: it.img, y: it.img.y - 10, duration: 160, yoyo: true, ease: 'Sine.easeOut' })));
  }

  private makeFigure(r: number[], off: number[], rot: number[], x: number, y: number): void {
    this.fig = buildFigure(this, r, off, rot, x, y, this.ballTint);
    this.fig.cont.setDepth(depthAt(y));
  }

  private buildSled(): void {
    const L = 600, x0 = 36, top = this.sledTop;
    const key = ensureSled(this, L);
    this.add.image(x0 - 40, top - 20, key).setOrigin(0).setScale(0.5).setDepth(D.sled).setTint(this.itemTint);
    const bowlKey = ensureBowl(this);
    this.bowl = { x: x0 + 248, y: top - 16, img: null };
    this.bowl.img = this.add.image(this.bowl.x, this.bowl.y, bowlKey).setOrigin(0.5, 0.53).setScale(0.9 / RES).setDepth(D.sledItems).setTint(this.itemTint);
    const slots: [Kind, Slot][] = [
      ['hat', { x: x0 + 58, y: top + 4, sc: 0.95, a: 0, depth: 1 }],
      ['scarf', { x: x0 + 160, y: top - 14, sc: 0.8, a: -6, depth: 2 }],
      ['nose', { x: x0 + 312, y: top - 8, sc: 1.1, a: -8, depth: 3 }],
      ['mitten', { x: x0 + 420, y: top - 16, sc: 1.2, a: -14, depth: 4 }],
      ['arm', { x: x0 + 452, y: top - 34, sc: 0.86, a: -4, depth: 0 }],
      ['arm', { x: x0 + 606, y: top - 6, sc: 0.86, a: -6, f: true, depth: 5 }],
      ['broom', { x: 676, y: top + 66, sc: 0.86, a: -12, depth: -1 }],
    ];
    for (const [k, slot] of slots) {
      const img = itemImage(this, k, this.itemTint);
      const it: Item = { id: this.nextId++, k, img, sp: null, slot };
      this.home(it, false);
      this.items.push(it);
    }
  }

  /** Put an item back on its sled slot (animated unless instant). */
  private home(it: Item, animate = true): void {
    const s = it.slot;
    if (!s) return;
    const sc = s.sc / RES;
    it.sp = null;
    if (it.img.parentContainer) it.img.parentContainer.remove(it.img);
    if (!it.img.displayList) this.add.existing(it.img);
    it.img.setDepth(D.sledItems + s.depth);
    if (!animate) { it.img.setPosition(s.x, s.y).setScale(s.f ? -sc : sc, sc).setAngle(s.f ? -s.a : s.a); return; }
    this.tweens.add({
      targets: it.img, x: s.x, y: s.y, scaleX: s.f ? -sc : sc, scaleY: sc, angle: s.f ? -s.a : s.a, duration: 420, ease: 'Back.easeOut',
      onComplete: () => this.juice.wobble(it.img, 6),
    });
  }

  /** World position of an item's visual centre. */
  private centerOf(it: Item): { x: number; y: number } {
    const img = it.img;
    const par = img.parentContainer?.parentContainer;
    const ox = par ? par.x : 0, oy = par ? par.y : 0;
    const [cx, cy] = CENTER[it.k];
    const sx = img.scaleX * RES, sy = img.scaleY * RES;
    const rad = img.rotation;
    const lx = cx * sx, ly = cy * sy;
    return { x: ox + img.x + lx * Math.cos(rad) - ly * Math.sin(rad), y: oy + img.y + lx * Math.sin(rad) + ly * Math.cos(rad) };
  }

  private hitItem(x: number, y: number): Item | null {
    // front-most first: placed items (by paint order), then the sled
    const placed = this.items.filter((i) => i.sp).sort((a, b) => this.rank(b) - this.rank(a));
    const loose = this.items.filter((i) => !i.sp && i.slot).sort((a, b) => b.img.depth - a.img.depth);
    let best: Item | null = null, bd = Infinity;
    for (const list of [placed, loose]) {
      for (const it of list) {
        const c = this.centerOf(it);
        const r = Math.max(30, HIT_R[it.k] * Math.abs(it.img.scaleY) * RES);
        const d = Math.hypot(c.x - x, c.y - y);
        if (d < r && d < bd) { bd = d; best = it; }
      }
      if (best) return best;
    }
    return null;
  }

  private rank(it: Item): number {
    const order: Record<Kind, number> = { mitten: 7, hat: 6, nose: 5, coal: 4, scarf: 3, broom: 2.5, arm: 2 };
    return order[it.k];
  }

  private pickItem(it: Item, p: Phaser.Input.Pointer): void {
    const g = this.fig!.g;
    const c = this.centerOf(it);
    const wasOn = it.sp;
    if (it.img.parentContainer) {
      const par = it.img.parentContainer.parentContainer!;
      const wx = par.x + it.img.x, wy = par.y + it.img.y;
      it.img.parentContainer.remove(it.img);
      this.add.existing(it.img);
      it.img.setPosition(wx, wy);
    }
    it.sp = null;
    // a twig arm takes its mitten along… back to the sled
    if (wasOn && it.k === 'arm') for (const m of this.items) if (m.k === 'mitten' && m.sp?.on === it.id) this.home(m);
    this.tweens.killTweensOf(it.img);
    it.img.setDepth(D.drag);
    const sc = g.s / RES;
    const flip = it.img.scaleX < 0;
    const lift = it.k === 'coal' || it.k === 'nose' || it.k === 'mitten' ? LIFT : LIFT * 0.6;
    // keep the visual centre under (and a bit above) the finger
    this.drag = { it, dx: c.x - it.img.x, dy: c.y - it.img.y };
    const ang = it.k === 'mitten' || it.k === 'coal' ? it.img.angle : 0;
    this.tweens.add({ targets: it.img, scaleX: (flip ? -sc : sc) * 1.08, scaleY: sc * 1.08, angle: ang, duration: 120, ease: 'Sine.easeOut' });
    this.moveDrag(p.x, p.y - lift);
    this.sfx('pop', { volume: 0.25, pitch: 1.3 });
  }

  private moveDrag(x: number, y: number): void {
    const d = this.drag!;
    const it = d.it;
    // recompute the centre offset for the current (target) scale/angle
    const sc = Math.abs(this.fig!.g.s);
    const [cx, cy] = CENTER[it.k];
    const flip = it.img.scaleX < 0 ? -1 : 1;
    it.img.setPosition(x - cx * sc * flip, y - cy * sc);
  }

  private dropItem(it: Item): void {
    const fig = this.fig!;
    const g = fig.g;
    const c = this.centerOf(it);
    const useOrigin = it.k === 'coal' || it.k === 'nose' || it.k === 'mitten' || it.k === 'hat';
    const px = (useOrigin ? it.img.x : c.x) - fig.cont.x, py = (useOrigin ? it.img.y : c.y) - fig.cont.y;
    const ctx: SnapCtx = {
      arms: this.items.filter((a) => a.k === 'arm' && a.sp).map((a) => ({ idx: a.id, tip: armTip(a.sp!, g.s), a: a.sp!.a, f: a.sp!.f })),
    };
    let sp = snap(it.k, { x: px, y: py }, g, ctx);
    // one of a kind: nose, hat, scarf, broom → if one is already on, the old one goes home
    if (sp && it.k === 'mitten' && this.items.some((m) => m !== it && m.k === 'mitten' && m.sp?.on === sp!.on)) sp = null;
    if (!sp) {
      this.target.setAlpha(0);
      const tip = ({ coal: 'tipCoal', nose: 'tipNose', hat: 'tipHat', arm: 'tipArm', scarf: 'tipScarf', mitten: 'tipMitten', broom: 'tipBroom' } as const)[it.k];
      this.say(tip);
      this.sfx('whoosh', { volume: 0.15, pitch: 1.2 });
      if (it.slot) this.home(it);
      else {
        // coal flies back into the bowl
        this.tweens.add({
          targets: it.img, x: this.bowl.x, y: this.bowl.y - 10, scale: 0.2, alpha: 0, duration: 380, ease: 'Sine.easeIn',
          onComplete: () => it.img.destroy(),
        });
        this.items = this.items.filter((x) => x !== it);
      }
      this.afterChange();
      return;
    }
    if (it.k === 'coal') sp.a = Phaser.Math.Between(0, 359);
    this.place(it, sp, true);
    this.afterChange();
  }

  private place(it: Item, sp: Spot, animate: boolean): void {
    const fig = this.fig!;
    const g = fig.g;
    const wx = it.img.x - fig.cont.x, wy = it.img.y - fig.cont.y;
    const fromAngle = it.img.angle;
    const fromSx = it.img.scaleX, fromSy = it.img.scaleY;
    it.sp = sp;
    fig.attach(it.img, it.k, sp);
    if (!animate) return;
    const pose = itemPose(it.k, sp, g.s);
    it.img.setPosition(wx, wy).setAngle(fromAngle).setScale(fromSx, fromSy);
    this.tweens.add({
      targets: it.img, x: pose.x, y: pose.y, angle: pose.angle, scaleX: pose.sx, scaleY: pose.sy, duration: 200, ease: 'Back.easeOut',
      onComplete: () => {
        (it.img as unknown as { __baseScaleX?: number }).__baseScaleX = pose.sx;
        (it.img as unknown as { __baseScaleY?: number }).__baseScaleY = pose.sy;
        this.juice.squash(it.img, 0.08);
      },
    });
    const S: Record<Kind, [string, number, number]> = {
      nose: ['pop', 0.3, 1.0], coal: ['tap', 0.35, 0.7], arm: ['crunch', 0.3, 1.1], hat: ['clink', 0.28, 0.75],
      scarf: ['whoosh', 0.18, 1.4], mitten: ['pop', 0.28, 1.4], broom: ['snowstep', 0.3, 0.9],
    };
    const [name, vol, pitch] = S[it.k];
    this.sfx(name, { volume: vol, pitch });
    this.juice.puff(fig.cont.x + pose.x, fig.cont.y + pose.y, FOCAL.snow, 4);
    // single items: kick out a previous one of the same kind
    if (it.k === 'nose' || it.k === 'hat' || it.k === 'scarf' || it.k === 'broom') {
      for (const o of this.items) if (o !== it && o.k === it.k && o.sp) this.home(o);
    }
    // mittens ride on an arm; re-seat any mitten whose arm moved
  }

  private afterChange(): void {
    if (!this.fig || this.step !== 'dress') return;
    const c = countParts(this.placedList(), this.fig.g);
    const ok = isDressed(c);
    if (ok && !this.doneShown) {
      this.doneShown = true;
      this.doneBtn!.setVisible(true).setScale(0.2);
      this.tweens.add({ targets: this.doneBtn, scale: 1, duration: 380, ease: 'Back.easeOut' });
      this.juice.sparkle(this.doneBtn!.x, this.doneBtn!.y, FOCAL.gold, 8);
      this.sfx('ding', { volume: 0.25, pitch: 1.2 });
    } else if (!ok && this.doneShown) {
      this.doneShown = false;
      this.doneBtn!.setVisible(false);
    }
    if (this.revisit) return;
    const placed = this.placedList().length;
    if (ok) this.say('dressMore');
    else if (placed >= 3 && this.hintKey !== 'needFace' && !this.hintKey.startsWith('tip')) this.say('needFace');
  }

  private placedList(): SavedItem[] {
    return this.items.filter((i) => i.sp).map((i) => ({ k: i.k, ...i.sp! }));
  }

  private spawnCoal(p: Phaser.Input.Pointer): void {
    if (this.items.filter((i) => i.k === 'coal').length >= MAX_COAL) {
      this.juice.wobble(this.bowl.img!, 4);
      this.sfx('tap', { volume: 0.2, pitch: 0.6 });
      return;
    }
    const img = itemImage(this, 'coal', this.itemTint).setPosition(this.bowl.x, this.bowl.y - 14).setScale(0.9 / RES);
    const it: Item = { id: this.nextId++, k: 'coal', img, sp: null, slot: null };
    this.items.push(it);
    this.juice.pop(this.bowl.img!, 0.06);
    this.pickItem(it, p);
  }

  // ── input ─────────────────────────────────────────────────────────────────────────────────────

  private onDown(p: Phaser.Input.Pointer): void {
    if (this.busy || this.step === 'done') return;
    if (this.step === 'roll') {
      const b = this.balls[this.active];
      if (b && !b.done && Math.hypot(p.x - b.gx, p.y - (b.gy - b.r)) <= b.r + 70) {
        this.grab = { dx: b.gx - p.x, dy: b.gy - p.y };
        this.juice.squash(b.cont, 0.04);
        this.sfx('snowstep', { volume: 0.2, pitch: 1.2 });
        if (this.rolled < 1) this.say(`roll${this.active}`);
        return;
      }
      this.touchSnow(p);
      if (b && !b.done) this.say('grab');
      return;
    }
    if (this.step === 'stack') {
      const want = this.nextStack();
      for (const i of [1, 2] as const) {
        const b = this.balls[i];
        if (b.stacked || Math.hypot(p.x - b.gx, p.y - (b.gy - b.r)) > b.r + 40) continue;
        if (i !== want) { this.juice.wobble(b.cont, 6); this.sfx('wrong', { volume: 0.18 }); this.say('stackOrder'); return; }
        this.carry = { b, dx: b.gx - p.x, dy: b.gy - b.r - p.y };
        b.cont.setDepth(D.drag);
        b.shadow.setAlpha(0.35);
        this.tweens.add({ targets: b.cont, scale: 1.05, duration: 120 });
        this.sfx('snowstep', { volume: 0.25, pitch: 1 });
        this.moveCarry(p);
        return;
      }
      this.touchSnow(p);
      return;
    }
    if (this.step === 'dress') {
      const bowl = this.bowl;
      const it = this.hitItem(p.x, p.y);
      if (it) { this.pickItem(it, p); return; }
      if (Math.abs(p.x - bowl.x) < 60 && Math.abs(p.y - bowl.y) < 44) { this.spawnCoal(p); return; }
      // a pat on the snowman: he wiggles happily
      const f = this.fig;
      if (f && Math.abs(p.x - f.cont.x) < f.g.rb && p.y < f.cont.y && p.y > f.cont.y + f.g.top) {
        this.tweens.add({ targets: f.cont, angle: { from: -2.5, to: 0 }, duration: 420, ease: 'Elastic.easeOut' });
        this.sfx('snowstep', { volume: 0.2, pitch: 1.3 });
        return;
      }
      this.touchSnow(p);
    }
  }

  private touchSnow(p: Phaser.Input.Pointer): void {
    if (p.y < this.fieldTop - 10) return;
    this.juice.puff(p.x, p.y, FOCAL.snow, 4);
    this.sfx('snowstep', { volume: 0.12, pitch: 1.4 });
  }

  private moveCarry(p: Phaser.Input.Pointer): void {
    const c = this.carry!;
    const b = c.b;
    const cx = p.x + c.dx, cy = p.y + c.dy - 24;
    b.gx = cx; b.gy = cy + b.r;
    b.cont.setPosition(cx, cy);
    b.shadow.setPosition(cx, Math.min(this.fieldBottom, Math.max(b.rest.gy, cy + b.r + 30)));
    const i = this.balls.indexOf(b) as 1 | 2;
    const below = this.balls[i - 1];
    const ideal = this.landing(i, 0);
    const d = Math.hypot(cx - ideal.x, cy - ideal.y);
    const near = d < below.r * 1.6 + b.r * 0.4;
    const top = { x: below.gx, y: below.gy - below.r * 1.75 };
    this.target.setPosition(top.x, top.y).setScale(below.r / 50, below.r / 140).setAlpha(near ? 0.55 : 0.15);
  }

  private onMove(p: Phaser.Input.Pointer): void {
    if (!p.isDown) return;
    if (this.grab) this.rollTo(p.x + this.grab.dx, p.y + this.grab.dy);
    else if (this.carry) this.moveCarry(p);
    else if (this.drag) {
      const it = this.drag.it;
      const lift = it.k === 'coal' || it.k === 'nose' || it.k === 'mitten' ? LIFT : LIFT * 0.6;
      this.moveDrag(p.x, p.y - lift);
    }
  }

  private onUp(_p: Phaser.Input.Pointer): void {
    if (this.grab) { this.grab = null; this.releaseBall(); return; }
    if (this.carry) { const b = this.carry.b; this.carry = null; this.tweens.add({ targets: b.cont, scale: 1, duration: 120 }); this.dropBall(b); return; }
    if (this.drag) { const it = this.drag.it; this.drag = null; this.dropItem(it); }
  }

  // ── restore / finish ──────────────────────────────────────────────────────────────────────────

  private restore(st: SnowmanState): void {
    this.revisit = true;
    const x = Phaser.Math.Clamp(st.x, 120, W - 120);
    const y = Phaser.Math.Clamp(st.yb * H, this.fieldTop + 200, this.fieldBottom - 40);
    this.off = [st.off[0], st.off[1]];
    this.makeFigure(st.r, st.off, st.rot ?? [0, 0, 0], x, y);
    this.step = 'dress';
    const pool = [...this.items];
    const arms = new Map<number, number>();
    st.items.forEach((s, idx) => {
      let it: Item | undefined;
      if (s.k === 'coal') {
        it = { id: this.nextId++, k: 'coal', img: itemImage(this, 'coal', this.itemTint), sp: null, slot: null };
        this.items.push(it);
      } else {
        const j = pool.findIndex((p) => p.k === s.k);
        if (j < 0) return;
        it = pool.splice(j, 1)[0];
      }
      if (s.k === 'arm') arms.set(idx, it.id);
      const sp: Spot = { x: s.x, y: s.y, a: s.a, f: s.f, h: s.h, on: s.on };
      if (s.k === 'mitten' && s.on !== undefined) sp.on = arms.get(s.on) ?? undefined;
      this.place(it, sp, false);
    });
    this.say('already');
    this.afterChange();
    this.bukaBtn?.setVisible(true);
  }

  /**
   * Бука runs in, winds up, bumps the snowman apart (parts tumble and burst into snow), laughs and runs off.
   * Then ONLY the saved build state is cleared (stars / daily payout untouched) and the scene restarts fresh.
   */
  private callBuka(): boolean {
    const f = this.fig;
    if (!f || !this.revisit || this.step !== 'dress' || this.busy || this.drag) return false;
    this.busy = true;
    this.step = 'done';
    this.bukaBtn?.setVisible(false);
    this.doneBtn?.setVisible(false);
    const side = f.cont.x > W / 2 ? 1 : -1;                  // he comes from the roomier side (+1 = right)
    const gy = f.cont.y + 8;
    const standX = f.cont.x + side * (f.g.rb + 62);
    const b = makeBuka(this, side > 0 ? W + 90 : -90, gy, this.ballTint);
    b.cont.setDepth(depthAt(gy) + 5).setScale(-side * 1, 1);
    const face = -side;                                       // art faces right
    const sc = (x: number, y: number) => b.cont.setScale(face * x, y);
    this.kid?.lookAt(standX);
    this.sfx('snowstep', { volume: 0.3 });
    const tick = () => b.trot(this.time.now);
    // 1) runs in
    this.tweens.add({ targets: b.cont, x: standX, duration: 900, ease: 'Sine.easeOut', onUpdate: tick, onComplete: () => {
      b.trot(0);
      this.setHint(this.tt('bukaGrin'));
      // 2) anticipation: leans back, squashes, eyes on the target
      this.tweens.addCounter({ from: 0, to: 1, duration: 520, ease: 'Sine.easeInOut', onUpdate: (t) => { const v = t.getValue() ?? 0; sc(1 + 0.12 * v, 1 - 0.14 * v); b.cont.setAngle(-face * -10 * v); } });
      this.tweens.add({ targets: b.feet[0], y: b.feet[0].y - 10, duration: 260, yoyo: true, delay: 200 });
      this.time.delayedCall(560, () => {
        // 3) the bump
        this.tweens.addCounter({ from: 0, to: 1, duration: 130, ease: 'Cubic.easeIn', onUpdate: (t) => { const v = t.getValue() ?? 0; sc(1.12 - 0.02 * v, 0.86 + 0.18 * v); b.cont.x = standX - side * 38 * v; b.cont.setAngle(face * 12 * v); } });
        this.time.delayedCall(120, () => this.knockApart(side, b.cont.x, gy));
        // 4) laugh, then trot off
        this.time.delayedCall(900, () => {
          this.sfx('giggle', { volume: 0.5 });
          this.tweens.add({ targets: b.cont, y: gy - 14, duration: 150, yoyo: true, repeat: 3, ease: 'Sine.easeOut' });
          this.tweens.addCounter({ from: 0, to: 1, duration: 600, onUpdate: (t) => { const v = t.getValue() ?? 0; b.cont.setAngle(Math.sin(v * 24) * 6); sc(1, 1); } });
          this.time.delayedCall(700, () => {
            b.cont.setAngle(0).setScale(side * 1, 1);          // turns around
            this.tweens.add({ targets: b.cont, x: side > 0 ? W + 120 : -120, duration: 800, ease: 'Sine.easeIn', onUpdate: tick, onComplete: () => {
              b.cont.destroy();
              store.setChoreState('snowman', null);
              this.scene.restart();
            } });
          });
        });
      });
    } });
    return true;
  }

  /** Every part flies off with a hop, tumbles, lands and bursts into snow. */
  private knockApart(side: number, bx: number, gy: number): void {
    const f = this.fig!;
    this.sfx('thud', { volume: 0.55 });
    this.sfx('whoosh', { volume: 0.3, pitch: 1.1 });
    this.cameras.main.shake(140, 0.004);
    this.juice.puff(f.cont.x + side * f.g.rb * 0.7, f.cont.y - f.g.rb * 0.8, FOCAL.snow, 12);
    this.tweens.add({ targets: f.shadow, alpha: 0, duration: 500 });
    const parts = [...f.back.list, ...f.balls.list, ...f.front.list] as Phaser.GameObjects.Container[];
    const dir = -side;
    parts.forEach((p, i) => {
      const isBall = p instanceof Phaser.GameObjects.Container;
      const height = Math.max(0, -p.y) / (f.g.rb * 3);
      const dx = dir * (90 + height * 220 + Math.random() * 120);
      const rise = 80 + Math.random() * 110 + height * 90;
      const ground = isBall ? -f.g.rs * 0.3 : -8;
      const wx = () => f.cont.x + p.x, wy = () => f.cont.y + p.y;
      const delay = i % 5 * 18;
      this.tweens.add({ targets: p, x: p.x + dx, duration: 760, delay, ease: 'Quad.easeOut' });
      this.tweens.add({ targets: p, angle: p.angle + dir * (240 + Math.random() * 300), duration: 760, delay });
      this.tweens.add({ targets: p, y: p.y - rise, duration: 300, delay, ease: 'Sine.easeOut', onComplete: () => {
        this.tweens.add({ targets: p, y: Math.min(ground + Math.random() * 30, 20), duration: 460, ease: 'Bounce.easeOut', onComplete: () => {
          this.juice.puff(wx(), wy(), FOCAL.snow, isBall ? 12 : 4);
          if (isBall) this.sfx('pop', { volume: 0.25, pitch: 0.9 + Math.random() * 0.4 });
          this.tweens.add({ targets: p, alpha: 0, scale: (p.scale || 1) * 0.5, duration: 260, delay: 80 + Math.random() * 120, onComplete: () => p.destroy() });
        } });
      } });
    });
    void bx; void gy;
  }

  private stateNow(): SnowmanState {
    const f = this.fig!;
    const r = f.views.map((_, i) => [f.g.rb, f.g.rm, f.g.rs][i]) as [number, number, number];
    const rot = f.views.map((v) => v.body.rotation) as [number, number, number];
    const placed = this.items.filter((i) => i.sp);
    const ids = placed.map((i) => i.id);
    const items: SavedItem[] = placed.map((i) => {
      const s = i.sp!;
      const o: SavedItem = { k: i.k, x: +s.x.toFixed(1), y: +s.y.toFixed(1), a: +s.a.toFixed(1), f: s.f };
      if (s.h !== undefined) o.h = s.h;
      if (i.k === 'mitten' && s.on !== undefined) o.on = ids.indexOf(s.on);
      return o;
    });
    return { v: 1, day: dayKey(), r, off: [+this.off[0].toFixed(1), +this.off[1].toFixed(1)], rot, x: Math.round(f.cont.x), yb: +(f.cont.y / H).toFixed(4), items };
  }

  private qualityNow() {
    const f = this.fig!;
    const r = [f.g.rb, f.g.rm, f.g.rs];
    return quality(r, this.off, countParts(this.placedList(), f.g));
  }

  private finish(): void {
    if (this.step !== 'dress' || !this.fig || this.busy || this.drag) return;
    this.step = 'done';
    this.busy = true;
    this.doneBtn?.setVisible(false);
    const f = this.fig;
    const head = { x: f.cont.x + f.g.cS.x, y: f.cont.y + f.g.cS.y };
    this.kid?.lookAt(f.cont.x);
    this.kid?.cheer();
    this.setHint(this.tt('hooray'));
    // happy wobble + hop (around his base)
    this.tweens.add({ targets: f.cont, angle: { from: -5, to: 5 }, duration: 260, yoyo: true, repeat: 2, ease: 'Sine.easeInOut', onComplete: () => f.cont.setAngle(0) });
    this.tweens.add({ targets: f.cont, scaleY: 1.04, scaleX: 0.97, duration: 200, yoyo: true, repeat: 1, ease: 'Sine.easeOut' });
    this.sfx('magic', { volume: 0.3 });
    this.time.delayedCall(250, () => this.juice.sparkle(head.x, head.y - f.g.rs, FOCAL.gold, 14));
    this.time.delayedCall(550, () => { this.juice.sparkle(f.cont.x - f.g.rb, f.cont.y - f.g.rb * 2, 0xbfe3ff, 10); this.sfx('bell', { volume: 0.25 }); });
    this.time.delayedCall(800, () => this.juice.sparkle(f.cont.x + f.g.rb, f.cont.y - f.g.rb * 2.4, FOCAL.gold, 10));
    const st = this.stateNow();
    const q = this.qualityNow();
    this.time.delayedCall(1300, () => {
      if (this.revisit) {
        store.setChoreState('snowman', st);
        this.setHint(this.tt('saved'));
        this.sfx('success', { volume: 0.5 });
        this.time.delayedCall(1300, () => this.exitToHub());
      } else {
        this.complete({ quality: q.quality }, st);
      }
    });
  }

  /** A still-running fade-in would swallow the base class's fade-out (→ never leaves). Clear it first. */
  protected exitToHub(): void {
    this.cameras.main.resetFX();
    super.exitToHub();
  }

  private debugInfo() {
    const f = this.fig;
    const b = this.balls[this.active];
    const toWorld = (x: number, y: number) => (f ? { x: f.cont.x + x, y: f.cont.y + y } : null);
    return {
      step: this.step,
      busy: this.busy || !!this.tweens.getTweensOf(this.fig?.cont ?? []).length,
      revisit: this.revisit,
      active: this.active,
      ball: b && this.step === 'roll' ? { gx: b.gx, gy: b.gy, r: b.r, cx: b.gx, cy: b.gy - b.r, done: b.done } : null,
      band: BANDS[this.active],
      balls: this.balls.map((x) => ({ r: x.r, cx: x.gx, cy: x.gy - x.r, gx: x.gx, gy: x.gy, done: x.done, stacked: x.stacked })),
      sizes: f ? [f.g.rb, f.g.rm, f.g.rs] : this.balls.map((x) => x.r),
      off: this.off,
      field: { top: this.fieldTop, bottom: this.fieldBottom },
      fig: f ? { x: f.cont.x, y: f.cont.y, head: toWorld(f.g.cS.x, f.g.cS.y), mid: toWorld(f.g.cM.x, f.g.cM.y), big: toWorld(f.g.cB.x, f.g.cB.y), rb: f.g.rb, rm: f.g.rm, rs: f.g.rs } : null,
      items: this.items.map((i) => ({ id: i.id, k: i.k, placed: !!i.sp, h: i.sp?.h, ...this.centerOf(i) })),
      placed: this.placedList(),
      tips: f ? this.items.filter((a) => a.k === 'arm' && a.sp).map((a) => { const t = armTip(a.sp!, f.g.s); return toWorld(t.x, t.y); }) : [],
      s: f ? f.g.s : 0,
      bowl: { x: this.bowl.x, y: this.bowl.y },
      done: this.doneShown && this.doneBtn ? { x: this.doneBtn.x, y: this.doneBtn.y } : null,
      parts: f ? countParts(this.placedList(), f.g) : null,
      quality: f ? this.qualityNow() : null,
    };
  }
}
