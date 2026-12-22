import Phaser from 'phaser';
import { ChoreScene } from '../../core/ChoreScene';
import { dayKey } from '../../core/clock';
import { addLampGlow, addLightSpill, addSnowStreaks, applyCinematicLook } from '../../core/look';
import { store } from '../../core/save';
import { FOCAL, FONT_UI, H, W, hex } from '../../core/style';
import { EXTERIOR_TINT } from '../../scenes/hub/paint';
import { addBackdrop, addSnow } from '../../world';
import { bakeBrush, bakeDog, bakeGoal, bakeGoalie, bakeHeap, bakePuck, bakeRink, bakeShovel, bakeSnow } from './art';
import {
  CLEAR_GOAL, SHOTS, dogX, dogY, goalieX, goalieY, planFor, rinkFor, stepPuck, type Hit, type Plan, type Puck, type Rink,
} from './rink';

type Img = Phaser.GameObjects.Image;
type State = 'clear' | 'ready' | 'shoot' | 'done';
type Shot = 'idle' | 'aim' | 'fly' | 'over';

const D = { snow: 10, heap: 15, goalie: 20, puck: 25, tool: 30, fx: 1500 } as const;
const CELL = 20, BRUSH_R = 40;
const SNOW_TINT = 0xd3dcf4;
const PUCK_X = [360, 250, 470, 320, 430, 360];
const H_STEP = 1 / 120;
const CONFETTI = [0xe8505b, 0xf2c14e, 0x56b6e0, 0x79c56d, 0xffffff, 0xc58be0];

interface Heap { img: Img; at: number }

/**
 * HOCKEY on the village pond (room 'pond'): 1) drag a shovel across the snowy rink until ~85% is clear (reveal mask,
 * snow piles at the boards); 2) flick 6 pucks at a snowman goalie (+ a dog from the 3rd play). Stars from goals / 6.
 */
export default class HockeyScene extends ChoreScene {
  private r!: Rink;
  private plan!: Plan;
  private state: State = 'clear';
  private shot: Shot = 'idle';
  private gt = 0;
  private acc = 0;
  private rt!: Phaser.GameObjects.RenderTexture;
  private grid: Uint8Array = new Uint8Array(0);
  private cols = 0;
  private rows_ = 0;
  private clearedN = 0;
  private pct = 0;
  private heaps: Heap[] = [];
  private shovel!: Img;
  private last: { x: number; y: number } | null = null;
  private walked = 0;
  private puck: Puck = { x: 0, y: 0, vx: 0, vy: 0, saved: false, scored: false };
  private puckImg!: Img;
  private puckGlow!: Img;
  private goalImg!: Img;
  private goalie!: Img;
  private dog?: Img;
  private aimG!: Phaser.GameObjects.Graphics;
  private hudG!: Phaser.GameObjects.Graphics;
  private hudT!: Phaser.GameObjects.Text;
  private down: { x: number; y: number } | null = null;
  private samples: { x: number; y: number; t: number }[] = [];
  private results: ('goal' | 'miss')[] = [];
  private taken = 0;
  private goals = 0;
  private settleT = 0;
  private lastTick = 0;
  private lastSpeed = 0;
  private hitCount = { goalie: 0, dog: 0, post: 0, wall: 0 };

  constructor() { super('hockey'); }

  protected build(): void {
    Object.assign(this, {
      state: 'clear', shot: 'idle', gt: 0, acc: 0, clearedN: 0, pct: 0, heaps: [], last: null, walked: 0, dog: undefined,
      down: null, samples: [], results: [], taken: 0, goals: 0, settleT: 0, lastTick: 0, lastSpeed: 0,
      hitCount: { goalie: 0, dog: 0, post: 0, wall: 0 },
      puck: { x: 0, y: 0, vx: 0, vy: 0, saved: false, scored: false },
    });
    const q = new URLSearchParams(location.search);
    const runs = q.get('hockeyRun');
    const timesDone = runs !== null && /^\d+$/.test(runs) ? Number(runs) : store.chore('hockey').timesDone;
    this.plan = planFor(timesDone);
    const r = (this.r = rinkFor());
    const ext = EXTERIOR_TINT.dusk;

    addBackdrop(this, { kind: 'outdoor', snow: false, phase: 'dusk', horizon: Phaser.Math.Clamp(1 - (r.y - 170) / H, 0.55, 0.92), moon: { x: 0.8, y: 0.1 } });
    bakeBrush(this); bakeHeap(this); bakeShovel(this); bakePuck(this); bakeGoal(this); bakeGoalie(this); bakeDog(this);
    const anchors = bakeRink(this, H, r);
    this.add.image(0, r.y - 190, `hockey.scene.${H}`).setOrigin(0).setDepth(0).setTint(ext);
    // lantern + string-light glow, warm spill on the ice
    for (const l of anchors.lamps) {
      addLampGlow(this, l.x, l.y - 14, 0xffb45a, 170, { depth: 8 });
      addLightSpill(this, l.x, l.y + 70, 340, 300, 0xffb45a, 0.4, 8);
    }
    for (const b of anchors.bulbs) addLampGlow(this, b.x, b.y, b.c, 46, { depth: 8, alpha: 0.7 });
    addLightSpill(this, 360, r.y + r.h * 0.55, 560, 420, 0x9fc8ff, 0.16, 9);

    // goal + defenders
    this.goalImg = this.add.image(360, r.gy + 12, 'hockey.goal').setOrigin(0.5, 1).setDepth(5).setTint(ext);
    this.goalie = this.add.image(360, goalieY(r), 'hockey.goalie').setOrigin(0.5, 1).setDepth(D.goalie).setScale(0.62);
    if (this.plan.dog) this.dog = this.add.image(360, dogY(r), 'hockey.dog').setOrigin(0.5, 1).setDepth(D.goalie + 1).setScale(0.62);

    // the snow layer that gets scraped away
    const snowKey = bakeSnow(this, r);
    this.rt = this.add.renderTexture(r.x, r.y, r.w, r.h).setOrigin(0).setDepth(D.snow).setTint(SNOW_TINT);
    this.rt.stamp(snowKey, undefined, 0, 0, { originX: 0, originY: 0 });
    this.rt.render();
    this.cols = Math.ceil(r.w / CELL); this.rows_ = Math.ceil(r.h / CELL);
    this.grid = new Uint8Array(this.cols * this.rows_);
    this.buildHeaps();

    this.shovel = this.add.image(0, 0, 'hockey.shovel').setOrigin(0.5, 0.88).setScale(0.78).setDepth(D.tool).setVisible(false);
    this.puckImg = this.add.image(0, 0, 'hockey.puck').setOrigin(0.5, 0.7).setDepth(D.puck).setVisible(false);
    this.puckGlow = this.add.image(0, 0, 'dot').setBlendMode(Phaser.BlendModes.ADD).setTint(0xfff0c0).setDisplaySize(120, 120).setDepth(D.puck - 1).setVisible(false);
    this.tweens.add({ targets: this.puckGlow, alpha: { from: 0.25, to: 0.7 }, duration: 700, yoyo: true, repeat: -1 });
    this.aimG = this.add.graphics().setDepth(D.puck + 1);
    this.hudG = this.add.graphics().setDepth(2000);
    this.hudT = this.add.text(W / 2, this.rows.top + 214, '', {
      fontFamily: FONT_UI, fontSize: '26px', color: hex(FOCAL.snow), fontStyle: 'bold', stroke: hex(FOCAL.ink), strokeThickness: 3,
    }).setOrigin(0.5).setDepth(2001);

    addSnow(this, { density: 0.4, depth: 900 });
    addSnowStreaks(this);
    applyCinematicLook(this, { phase: 'dusk' });

    this.drawHud();
    this.setHint(this.tt('clear'));
    this.input.on('pointerdown', this.onDown, this);
    this.input.on('pointermove', this.onMove, this);
    this.input.on('pointerup', this.onUp, this);
    this.input.on('pointerupoutside', this.onUp, this);
    this.events.once('shutdown', () => {
      this.input.off('pointerdown', this.onDown, this); this.input.off('pointermove', this.onMove, this);
      this.input.off('pointerup', this.onUp, this); this.input.off('pointerupoutside', this.onUp, this);
    });
    this.expose();
  }

  // ═══════════════════════════ clearing ═══════════════════════════

  private buildHeaps(): void {
    const r = this.r, N = 16, spots: [number, number, number][] = [];
    for (let i = 0; i < 5; i++) spots.push([r.x + 24, r.y + 150 + (i * (r.h - 250)) / 4, 0.55 + (i % 2) * 0.12]);
    for (let i = 0; i < 5; i++) spots.push([r.x + r.w - 24, r.y + 170 + (i * (r.h - 260)) / 4, 0.55 + ((i + 1) % 2) * 0.12]);
    for (const x of [90, 200, 520, 630]) spots.push([x, r.y + 56, 0.5]);
    spots.push([150, r.y + r.h - 4, 0.62], [570, r.y + r.h - 4, 0.62], [360, r.y + r.h - 2, 0.66]);
    spots.length = N;
    spots.forEach(([x, y, s], i) => {
      const img = this.add.image(x, y, 'hockey.heap').setOrigin(0.5, 1).setDepth(D.heap + y * 0.0001).setScale(0).setTint(SNOW_TINT);
      img.setData('s', s);
      this.heaps.push({ img, at: ((i + 1) / N) * CLEAR_GOAL * 0.96 });
    });
  }

  private inRink(x: number, y: number): boolean {
    const r = this.r; return x >= r.x - 10 && x <= r.x + r.w + 10 && y >= r.y - 10 && y <= r.y + r.h + 10;
  }

  /** One blade stamp at (x, y): erase the snow, mark the grid. Returns true if something new was cleared. */
  private scrape(x: number, y: number): boolean {
    const r = this.r;
    this.rt.stamp('hockey.brush', undefined, x - r.x, y - r.y, { scaleX: BRUSH_R / 48, scaleY: BRUSH_R / 48, blendMode: Phaser.BlendModes.ERASE });
    const c0 = Math.floor((x - r.x - BRUSH_R) / CELL), c1 = Math.floor((x - r.x + BRUSH_R) / CELL);
    const r0 = Math.floor((y - r.y - BRUSH_R) / CELL), r1 = Math.floor((y - r.y + BRUSH_R) / CELL);
    let fresh = false;
    for (let cy = Math.max(0, r0); cy <= Math.min(this.rows_ - 1, r1); cy++) {
      for (let cx = Math.max(0, c0); cx <= Math.min(this.cols - 1, c1); cx++) {
        const dx = (cx + 0.5) * CELL - (x - r.x), dy = (cy + 0.5) * CELL - (y - r.y);
        if (dx * dx + dy * dy > BRUSH_R * BRUSH_R) continue;
        const i = cy * this.cols + cx;
        if (!this.grid[i]) { this.grid[i] = 1; this.clearedN++; fresh = true; }
      }
    }
    return fresh;
  }

  private afterScrape(): void {
    this.rt.render();
    const p = this.clearedN / this.grid.length;
    if (Math.abs(p - this.pct) > 0.004) { this.pct = p; this.updateHeaps(); this.drawHud(); }
    if (this.state === 'clear' && p >= CLEAR_GOAL) this.iceClear();
  }

  private updateHeaps(): void {
    for (const h of this.heaps) {
      if (this.pct >= h.at && h.img.scale === 0) {
        const s = h.img.getData('s') as number;
        this.tweens.add({ targets: h.img, scale: s, duration: 420, ease: 'Back.easeOut' });
      }
    }
  }

  private iceClear(): void {
    this.state = 'ready';
    this.pct = Math.max(this.pct, CLEAR_GOAL);
    this.heaps.forEach((h) => { if (h.img.scale === 0) this.tweens.add({ targets: h.img, scale: h.img.getData('s') as number, duration: 360, ease: 'Back.easeOut' }); });
    this.tweens.add({ targets: this.rt, alpha: 0, duration: 650, delay: 150 });
    this.tweens.add({ targets: this.shovel, alpha: 0, y: this.shovel.y + 60, duration: 500, onComplete: () => this.shovel.setVisible(false) });
    this.last = null; this.down = null;
    this.sfx('magic', { volume: 0.4 });
    this.time.delayedCall(250, () => this.sfx('sparkle', { volume: 0.3 }));
    this.juice.sparkle(W / 2, this.r.y + this.r.h / 2, FOCAL.gold, 18);
    this.setHint(this.tt('iceReady'));
    this.drawHud();
    this.time.delayedCall(1500, () => this.startShoot());
  }

  // ═══════════════════════════ shooting ═══════════════════════════

  private startShoot(): void {
    if (this.state !== 'ready') return;
    this.state = 'shoot';
    this.rt.setVisible(false);
    this.setHint(this.plan.dog ? this.tt('dog') : this.tt('flick'));
    if (this.plan.dog) this.time.delayedCall(2600, () => { if (this.taken === 0 && this.state === 'shoot') this.setHint(this.tt('flick')); });
    this.nextPuck();
  }

  private nextPuck(): void {
    const r = this.r;
    this.puck = { x: PUCK_X[this.taken % PUCK_X.length], y: r.puckY, vx: 0, vy: 0, saved: false, scored: false };
    this.shot = 'idle';
    this.puckImg.setVisible(true).setDepth(D.puck).setPosition(this.puck.x, this.puck.y).setScale(0.001);
    this.puckGlow.setVisible(true);
    this.tweens.add({ targets: this.puckImg, scale: 1, duration: 320, ease: 'Back.easeOut' });
    this.sfx('pop', { volume: 0.25 });
    this.drawHud();
  }

  private nearPuck(x: number, y: number): boolean {
    return Math.hypot(x - this.puck.x, y - this.puck.y) < 95;
  }

  private onDown(p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]): void {
    if (over && over.length) return;
    if (this.state === 'clear' && this.inRink(p.x, p.y)) {
      this.last = { x: p.x, y: p.y };
      this.shovel.setVisible(true).setPosition(p.x, p.y).setAngle(0);
      if (this.scrape(p.x, p.y)) this.afterScrape();
    } else if (this.state === 'shoot' && this.shot === 'idle' && this.nearPuck(p.x, p.y)) {
      this.shot = 'aim'; this.down = { x: p.x, y: p.y }; this.samples = [{ x: p.x, y: p.y, t: performance.now() }];
    }
  }

  private onMove(p: Phaser.Input.Pointer): void {
    if (this.state === 'clear' && this.last && p.isDown) {
      this.shovel.setPosition(p.x, p.y);
      const dx = p.x - this.last.x, dy = p.y - this.last.y, d = Math.hypot(dx, dy);
      this.shovel.angle += (Phaser.Math.Clamp(dx * 0.35, -14, 14) - this.shovel.angle) * 0.3;
      if (d < 1) return;
      let any = false;
      const n = Math.ceil(d / 12);
      for (let i = 1; i <= n; i++) {
        const x = this.last.x + (dx * i) / n, y = this.last.y + (dy * i) / n;
        if (this.inRink(x, y) && this.scrape(x, y)) any = true;
      }
      this.last = { x: p.x, y: p.y };
      this.walked += d;
      if (this.walked > 110) {
        this.walked = 0;
        this.sfx('snowstep', { volume: 0.16, pitch: 1.1 + Math.random() * 0.3 });
        this.juice.puff(p.x - dx * 0.3, p.y - dy * 0.3, 0xe4ecfb, 3);
      }
      if (any) this.afterScrape();
    } else if (this.state === 'shoot' && this.shot === 'aim') {
      const now = performance.now();
      this.samples.push({ x: p.x, y: p.y, t: now });
      while (this.samples.length > 2 && now - this.samples[0].t > 160) this.samples.shift();
    }
  }

  private onUp(p: Phaser.Input.Pointer): void {
    if (this.state === 'clear') { this.last = null; this.shovel.setVisible(this.state === 'clear' && false); return; }
    if (this.state !== 'shoot' || this.shot !== 'aim' || !this.down) return;
    const now = performance.now();
    this.samples.push({ x: p.x, y: p.y, t: now });
    const a = this.samples[0], b = this.samples[this.samples.length - 1];
    const dt = Math.max(0.016, (b.t - a.t) / 1000);
    const speed = Math.hypot(b.x - a.x, b.y - a.y) / dt;
    const dx = p.x - this.down.x, dy = p.y - this.down.y, d = Math.hypot(dx, dy);
    this.down = null; this.aimG.clear();
    if (d < 34) { this.shot = 'idle'; this.setHint(this.tt('tooShort')); return; }
    this.launch(dx / d, dy / d, Phaser.Math.Clamp(speed * 0.85, 600, 1700));
  }

  private launch(ux: number, uy: number, v: number): void {
    if (this.state !== 'shoot' || this.shot === 'fly') return;
    if (uy > -0.15) uy = -0.15; // never backwards into the boards
    const l = Math.hypot(ux, uy); ux /= l; uy /= l;
    this.puck.vx = ux * v; this.puck.vy = uy * v;
    this.shot = 'fly'; this.taken++; this.acc = 0; this.settleT = 0;
    this.puckGlow.setVisible(false);
    this.sfx('whoosh', { volume: 0.3, pitch: 0.9 + v / 1800 });
    this.sfx('thud', { volume: 0.2, pitch: 1.4 });
    this.setHint('');
  }

  update(_t: number, ms: number): void {
    const dt = Math.min(ms / 1000, 0.25);
    this.moveDefenders();
    if (this.state === 'shoot' && this.shot === 'fly') {
      this.acc += dt;
      let n = 0;
      while (this.acc >= H_STEP && n++ < 40) {
        this.acc -= H_STEP; this.gt += H_STEP;
        const was = this.puck.scored;
        const hit = stepPuck(this.puck, H_STEP, this.r, this.plan, this.gt);
        if (hit) this.onHit(hit);
        if (this.puck.scored && !was) this.onGoal();
        if (this.puck.scored) { this.puck.vx *= 0.97; this.puck.vy *= 0.9; }
      }
      this.puckImg.setPosition(this.puck.x, this.puck.y);
      this.puckImg.angle += this.puck.vx * dt * 0.4;
      const sp = Math.hypot(this.puck.vx, this.puck.vy);
      this.lastSpeed = sp;
      if (this.puck.scored) { if (sp < 80) this.endShot(); }
      else if (sp < 45) { this.settleT += dt; if (this.settleT > 0.12) this.endShot(); }
    } else this.gt += dt;
    if (this.state === 'shoot' && this.shot === 'aim' && this.down) this.drawAim();
    this.expose();
  }

  private moveDefenders(): void {
    this.goalie.x = goalieX(this.plan, this.gt);
    if (this.dog) this.dog.x = dogX(this.plan, this.gt);
  }

  private drawAim(): void {
    const g = this.aimG, p = this.input.activePointer, d0 = this.down!;
    g.clear();
    const dx = p.x - d0.x, dy = p.y - d0.y, d = Math.hypot(dx, dy);
    if (d < 20) return;
    const ux = dx / d, uy = dy / d;
    for (let i = 1; i <= 9; i++) {
      g.fillStyle(0xfff0c0, 0.8 - i * 0.07);
      g.fillCircle(this.puck.x + ux * (50 + i * 28), this.puck.y + uy * (50 + i * 28), 6 - i * 0.3);
    }
  }

  private onHit(h: Hit): void {
    if (h) this.hitCount[h]++;
    const p = this.puck, now = this.time.now;
    if (h === 'goalie') {
      this.sfx('thud', { volume: 0.4, pitch: 0.8 }); this.sfx('pop', { volume: 0.3, pitch: 0.7 });
      this.juice.wobble(this.goalie, 12); this.juice.puff(p.x, p.y, 0xffffff, 8);
      this.juice.floatText(Phaser.Math.Clamp(p.x, 140, W - 140), p.y - 40, this.tt('saved'), FOCAL.snow);
    } else if (h === 'dog') {
      this.sfx('pop', { volume: 0.35, pitch: 1.3 }); this.sfx('caw', { volume: 0.12, pitch: 1.6 });
      if (this.dog) this.juice.wobble(this.dog, 14);
      this.juice.floatText(Phaser.Math.Clamp(p.x, 140, W - 140), p.y - 40, this.tt('saved'), FOCAL.snow);
    } else if (h === 'post') {
      this.sfx('clink', { volume: 0.3, pitch: 1.1 }); this.juice.sparkle(p.x, p.y, 0xffffff, 6);
    } else if (h === 'wall' && now - this.lastTick > 120) {
      this.lastTick = now; this.sfx('tick', { volume: 0.18, pitch: 0.7 });
    }
  }

  private onGoal(): void {
    this.goals++;
    const x = 360, y = this.r.gy - 20;
    this.puckImg.setDepth(4);
    this.sfx('success', { volume: 0.45 });
    this.time.delayedCall(120, () => this.sfx('jingle', { volume: 0.3 }));
    this.time.delayedCall(260, () => this.sfx('firework', { volume: 0.25 }));
    this.time.delayedCall(560, () => this.sfx('giggle', { volume: 0.3 }));
    this.juice.pop(this.goalImg, 0.06);
    this.juice.wobble(this.goalie, 18);
    this.juice.sparkle(x, y, FOCAL.gold, 16);
    this.juice.floatText(W / 2, this.r.gy + 150, this.tt('goal'), FOCAL.gold);
    this.confetti();
  }

  private confetti(): void {
    for (let i = 0; i < 54; i++) {
      const x = 90 + Math.random() * (W - 180), y = this.r.gy - 140 - Math.random() * 60;
      const c = this.add.rectangle(x, y, 8 + Math.random() * 7, 5 + Math.random() * 5, CONFETTI[i % CONFETTI.length]).setDepth(D.fx).setAngle(Math.random() * 360);
      this.tweens.add({
        targets: c, y: y + 380 + Math.random() * 280, x: x + (Math.random() - 0.5) * 160, angle: c.angle + 360 * (Math.random() < 0.5 ? -1 : 1),
        scaleY: { from: 1, to: 0.2 }, alpha: { from: 1, to: 0 }, duration: 1500 + Math.random() * 900, delay: Math.random() * 250, ease: 'Sine.easeIn',
        onComplete: () => c.destroy(),
      });
    }
  }

  private endShot(): void {
    if (this.shot !== 'fly') return;
    this.shot = 'over';
    const scored = this.puck.scored;
    this.results.push(scored ? 'goal' : 'miss');
    if (!scored && !this.puck.saved) this.juice.floatText(Phaser.Math.Clamp(this.puck.x, 140, W - 140), this.puck.y - 30, this.tt('miss'), FOCAL.snow);
    this.tweens.add({ targets: this.puckImg, alpha: 0, duration: 400, delay: 300, onComplete: () => { this.puckImg.setAlpha(1).setVisible(false); } });
    this.drawHud();
    if (this.taken >= SHOTS) this.time.delayedCall(1300, () => this.finish());
    else this.time.delayedCall(1000, () => { if (this.state === 'shoot') { this.setHint(this.tt('flick')); this.nextPuck(); } });
  }

  private finish(): void {
    if (this.state === 'done') return;
    this.state = 'done';
    this.setHint(this.tt('cheer'));
    this.sfx('giggle', { volume: 0.3 });
    this.juice.sparkle(W / 2, this.r.y + 200, FOCAL.gold, 14);
    const q = this.goals / SHOTS;
    this.complete({ quality: q }, { goals: this.goals, shots: SHOTS, day: dayKey(), dog: this.plan.dog });
  }

  // ═══════════════════════════ HUD ═══════════════════════════

  private drawHud(): void {
    const g = this.hudG, y = this.rows.top + 214;
    g.clear();
    if (this.state === 'clear' || this.state === 'ready') {
      const w = 320, h = 22, x = W / 2 - w / 2;
      g.fillStyle(FOCAL.ink, 0.5); g.fillRoundedRect(x - 6, y - h / 2 - 6, w + 12, h + 12, 17);
      g.fillStyle(0x55607a, 0.8); g.fillRoundedRect(x, y - h / 2, w, h, 11);
      const f = Math.min(1, this.pct / CLEAR_GOAL);
      if (f > 0.02) { g.fillStyle(FOCAL.gold, 1); g.fillRoundedRect(x, y - h / 2, Math.max(h, w * f), h, 11); }
      this.hudT.setText('').setY(y);
    } else {
      const gap = 46, x0 = W / 2 - (gap * (SHOTS - 1)) / 2;
      g.fillStyle(FOCAL.ink, 0.5); g.fillRoundedRect(x0 - 34, y - 28, gap * (SHOTS - 1) + 68, 56, 28);
      for (let i = 0; i < SHOTS; i++) {
        const res = this.results[i], cx = x0 + i * gap;
        g.fillStyle(res === 'goal' ? FOCAL.gold : res === 'miss' ? 0x55607a : 0x1d2333, 1); g.fillCircle(cx, y, 15);
        g.lineStyle(3, i === this.taken && !res ? 0xffffff : 0xcfd8f0, res ? 0.9 : 0.6); g.strokeCircle(cx, y, 15);
        if (res === 'goal') { g.fillStyle(0xffffff, 0.7); g.fillCircle(cx - 4, y - 5, 4); }
      }
      this.hudT.setText('').setY(y);
    }
  }

  // ═══════════════════════════ tests ═══════════════════════════

  /** Dry-run a shot with the real physics; returns the outcome. */
  private simulate(ux: number, uy: number, v: number, gt0: number): 'goal' | 'saved' | 'miss' {
    const p: Puck = { ...this.puck, vx: ux * v, vy: uy * v, saved: false, scored: false };
    let gt = gt0;
    for (let i = 0; i < 120 * 5; i++) {
      gt += H_STEP;
      stepPuck(p, H_STEP, this.r, this.plan, gt);
      if (p.scored) return 'goal';
      if (p.saved) return 'saved';
      if (Math.hypot(p.vx, p.vy) < 45) break;
    }
    return 'miss';
  }

  /** Find a power/aim that scores for the current goalie/dog positions (robust to ±40 ms), fire it. Returns the plan. */
  private autoShoot(): { tx: number; v: number; ok: boolean } {
    const p = this.puck, r = this.r;
    let best = { tx: 360, v: 1100, ok: false }, bestScore = -1;
    for (let tx = r.gx1 + 24; tx <= r.gx2 - 24; tx += 6) {
      for (const v of [900, 1200, 1500]) {
        const dx = tx - p.x, dy = r.gy - 30 - p.y, d = Math.hypot(dx, dy), ux = dx / d, uy = dy / d;
        let ok = true;
        for (const off of [0, -0.04, 0.04, 0.09]) if (this.simulate(ux, uy, v, this.gt + off) !== 'goal') { ok = false; break; }
        if (ok) { const sc = Math.abs(tx - goalieX(this.plan, this.gt)) + (v === 1200 ? 20 : 0); if (sc > bestScore) { bestScore = sc; best = { tx, v, ok: true }; } }
      }
    }
    const dx = best.tx - p.x, dy = r.gy - 30 - p.y, d = Math.hypot(dx, dy);
    this.launch(dx / d, dy / d, best.v);
    return best;
  }

  private clearAll(): void {
    const r = this.r;
    for (let y = r.y + 10; y < r.y + r.h; y += 34) for (let x = r.x + 10; x < r.x + r.w; x += 34) this.scrape(x, y);
    this.afterScrape();
  }

  private expose(): void {
    const sc = this;
    (window as unknown as { __hockey?: unknown }).__hockey = {
      get state() { return sc.state; },
      get done() { return sc.state === 'done'; },
      get shot() { return sc.shot; },
      get cleared() { return Math.round(sc.pct * 1000) / 1000; },
      get goals() { return sc.goals; },
      get taken() { return sc.taken; },
      shotsTotal: SHOTS,
      get results() { return sc.results.slice(); },
      get puck() { return { x: Math.round(sc.puck.x), y: Math.round(sc.puck.y), ready: sc.state === 'shoot' && sc.shot === 'idle', speed: Math.round(sc.lastSpeed), scored: sc.puck.scored, saved: sc.puck.saved }; },
      get goalie() { return { x: Math.round(sc.goalie.x), y: Math.round(sc.goalie.y) }; },
      get dog() { return sc.dog ? { x: Math.round(sc.dog.x), y: Math.round(sc.dog.y) } : null; },
      get hits() { return { ...sc.hitCount }; },
      plan: this.plan,
      rink: this.r,
      H,
      /** tests: run the simulation forward (headless frames can be very slow) */
      advance: (sec: number) => { for (let t = 0; t < sec; t += 0.2) this.update(0, 200); },
      /** tests: scrape the whole rink clear */
      clearAll: () => this.clearAll(),
      /** tests: flick toward (x, y) with a power in px/s (600–1700) */
      shoot: (x: number, y: number, power = 1100) => {
        const dx = x - this.puck.x, dy = y - this.puck.y, d = Math.hypot(dx, dy) || 1; this.launch(dx / d, dy / d, power);
      },
      /** tests: pick an aim that beats the defenders (deterministic physics) and shoot */
      autoShoot: () => this.autoShoot(),
    };
  }
}
