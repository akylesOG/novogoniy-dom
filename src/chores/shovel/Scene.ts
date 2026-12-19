import { GROUND_FINISH, PROP_FINISH } from '../../scenes/map/canvas';
import { addSnowStreaks, applyCinematicLook } from '../../core/look';
import Phaser from 'phaser';
import { ChoreScene } from '../../core/ChoreScene';
import { dayKey, phase as clockPhase, type DayPhase } from '../../core/clock';
import { swipe, type SwipeSegment } from '../../core/input';
import { store } from '../../core/save';
import { FOCAL, H, PALETTES, W, lerpColor } from '../../core/style';
import { createKid, preloadKid, type Kid } from '../../kid';
import { EXTERIOR_TINT } from '../../scenes/hub/paint';
import { groundTint } from '../../scenes/hub/yard';
import { addBackdrop, addSnow } from '../../world';
import {
  SHOVEL, bakeAt, bakeSprite, drawApple, drawBirch, drawBirdhouse, drawBucket, drawBullfinch, drawBush, drawFence,
  drawFaceFill, drawFeeder, drawFir, drawGround, drawMitten, drawMound, drawPathBase, drawPile, drawSand, drawSeeds, drawShovel, drawSnowFill,
  drawStar, drawSteps, makeBrush, stepsLayout, type StepsLayout,
} from './art';
import { makeGeo, rng, seedOf, type Geo } from './geometry';
import { SnowGrid } from './grid';

/** Shovel display scale at the near end of the path. */
const SC = 0.9;
/** Path is "clear" at this fraction of path cells. */
const CLEAR_AT = 0.92;

type ItemKind = 'mitten' | 'apple' | 'seeds' | 'star';
interface Item { kind: ItemKind; x: number; y: number; cell: number; img: Phaser.GameObjects.Image; found: boolean }
interface Pile { x: number; y: number; side: -1 | 1; amount: number; img: Phaser.GameObjects.Image; k: number }
interface Sample { x: number; y: number; t: number }

const D = { ground: 10, pathBase: 20, items: 30, face: 39, snow: 40, props: 45, pile: 50, bird: 62, shovel: 70, steps: 80, kid: 85, light: 90, ui: 2000 };

export default class ShovelScene extends ChoreScene {
  constructor() { super('shovel'); }

  private geo!: Geo;
  private grid!: SnowGrid;
  private ph: DayPhase = 'day';
  private snowTint = 0xffffff;
  private depthK = 1;
  private rtSnow!: Phaser.GameObjects.RenderTexture;
  private rtFace!: Phaser.GameObjects.RenderTexture;
  private rtX = 0;
  private rtY = 0;
  private faceOff = 8;

  private shovel!: Phaser.GameObjects.Container;
  private mound!: Phaser.GameObjects.Image;
  private rot = 0;
  private carry = 0;
  private cap = 1;
  private moundShown = 0;

  private piles: Pile[] = [];
  private items: Item[] = [];
  private steps!: StepsLayout;
  private ice: Phaser.GameObjects.Image[] = [];
  private sanded: boolean[] = [];
  private bucket!: Phaser.GameObjects.Image;
  private kid?: Kid;
  private bird?: Phaser.GameObjects.Image;

  private step: 'shovel' | 'sand' | 'done' = 'shovel';
  private down: { x: number; y: number; t: number } | null = null;
  private hist: Sample[] = [];
  private lastScrape = 0;
  private lastFull = 0;
  private lastPuff = 0;
  private dirty = false;
  private checkAt = 0;
  private hintState = '';
  private throws = 0;
  private stays = 0;
  private bonusStar = false;
  private finalQ = 0;
  private stamps = 0;
  private freshStroke = false;

  preload(): void {
    preloadKid(this);
  }

  protected build(): void {
    this.reset();
    const geo = (this.geo = makeGeo(H));
    const day = dayKey();
    const seed = seedOf(`shovel:${day}`);
    const r = rng(seed);
    this.depthK = 0.7 + 0.3 * r();
    this.faceOff = Math.round(5 + 6 * this.depthK);
    this.ph = clockPhase();
    this.snowTint = groundTint(this.ph);
    const ext = EXTERIOR_TINT[this.ph];

    addBackdrop(this, { kind: 'outdoor', horizon: 1 });

    // ── static art: composited ONCE per phase into a single texture (1 layer of overdraw instead of 4) ──
    this.buildStatic(ext);

    // ── the snow: render textures (snow surface + its cut "face" a few px lower) ──
    const poly = geo.polygon(22, geo.yGate - 6, geo.yBottom + 70);
    let minX = Infinity, maxX = -Infinity;
    for (let i = 0; i < poly.length; i += 2) { minX = Math.min(minX, poly[i]); maxX = Math.max(maxX, poly[i]); }
    this.rtX = Math.floor(minX) - 4;
    this.rtY = geo.yGate - 10;
    const rw = Math.ceil(maxX - this.rtX) + 8, rh = geo.yBottom + 80 - this.rtY;
    const fillKey = `shovel.fill.${H}.${seed}`;
    if (!this.textures.exists(fillKey)) {
      const g = this.make.graphics({}, false);
      drawSnowFill(g, geo, this.rtX, this.rtY, seed, this.depthK);
      g.generateTexture(fillKey, rw, rh);
      g.destroy();
    }
    const faceKey = `shovel.face.${H}`;
    if (!this.textures.exists(faceKey)) {
      const g = this.make.graphics({}, false);
      drawFaceFill(g, geo, this.rtX, this.rtY);
      g.generateTexture(faceKey, rw, rh);
      g.destroy();
    }
    makeBrush(this, 'shovel.brush');
    this.rtFace = this.add.renderTexture(this.rtX, this.rtY + this.faceOff, rw, rh).setOrigin(0).setDepth(D.face)
      .setTint(lerpColor(this.snowTint, 0x7f93b4, 0.38));
    this.rtSnow = this.add.renderTexture(this.rtX, this.rtY, rw, rh).setOrigin(0).setDepth(D.snow).setTint(this.snowTint);
    this.rtFace.stamp(faceKey, undefined, 0, 0, { originX: 0, originY: 0 });
    this.rtSnow.stamp(fillKey, undefined, 0, 0, { originX: 0, originY: 0 });
    this.rtFace.render();
    this.rtSnow.render();

    this.grid = new SnowGrid(geo, this.depthK, r);
    let sum = 0;
    for (let i = 0; i < this.grid.amount.length; i++) sum += this.grid.amount[i];
    this.cap = sum / 11; // ≈ 11–12 shovelfuls per path

    this.buildItems(r);
    this.buildPiles();
    this.buildShovel();
    this.buildSteps(ext);
    this.buildLight();
    this.kid = createKid(this, 78, H - 16, { scale: H < 1250 ? 0.36 : 0.4 });
    this.kid.setDepth(D.kid);
    addSnow(this, { density: 0.45, depth: 950 });
    addSnowStreaks(this);
    applyCinematicLook(this);

    // ── input ──
    const zone = { x: 0, y: geo.yGate - 40, w: W, h: geo.yBottom + 36 - (geo.yGate - 40) };
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.onDown(p, zone));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => { if (this.down && p.isDown) this.track(p.x, p.y); });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => this.onUp(p));
    swipe(this, zone, (seg) => this.onSegment(seg));

    this.setHint(this.tt('push'));
    this.hintState = 'push';
    this.exposeDebug();
  }

  private reset(): void {
    this.piles = []; this.items = []; this.ice = []; this.sanded = [];
    this.step = 'shovel'; this.down = null; this.hist = [];
    this.carry = 0; this.moundShown = 0; this.rot = 0; this.throws = 0; this.stays = 0;
    this.bonusStar = false; this.finalQ = 0; this.dirty = false; this.hintState = ''; this.stamps = 0;
    this.bird = undefined; this.kid = undefined;
  }

  // ════════════════════════════════════════════════════════════════════════════════════════
  // building
  // ════════════════════════════════════════════════════════════════════════════════════════

  private buildStatic(ext: number): void {
    const geo = this.geo;
    const top = geo.yTop - 300;
    const key = `shovel.static.${H}.${this.ph}`;
    if (!this.textures.exists(key)) {
      const fy = geo.yFence;
      const yL = Math.round(H * 0.56), yR = Math.round(H * 0.47);
      const parts: [string, Phaser.GameObjects.Image][] = [];
      const part = (name: string, x: number, y: number, w: number, h: number, tint: number, draw: (g: Phaser.GameObjects.Graphics) => void) => {
        const k = `shovel.tmp.${name}`;
        parts.push([k, bakeAt(this, k, x, y, w, h, draw, name === 'ground' ? GROUND_FINISH : PROP_FINISH).setTint(tint).setVisible(false)]);
      };
      part('ground', 0, geo.yTop - 20, W, H - geo.yTop + 20, this.snowTint, (g) => drawGround(g, geo, W));
      part('path', 120, geo.yGate - 12, W - 240, geo.yBottom + 90 - geo.yGate, lerpColor(ext, this.snowTint, 0.3), (g) => drawPathBase(g, geo));
      // far: fence + gate + trees behind it, a little hazier
      part('far', 0, geo.yTop - 260, W, fy - geo.yTop + 280, lerpColor(ext, PALETTES[this.ph].layers[1], 0.25), (g) => {
        drawFir(g, 120, fy - 6, 150);
        drawFir(g, 560, fy - 4, 120);
        drawFir(g, 640, fy - 8, 190);
        drawBirch(g, 250, fy - 4, 200, 4, 3);
        drawFence(g, geo, W);
      });
      // nearer side trees
      part('fir', 0, yL - 380, 230, 400, ext, (g) => drawFir(g, 34, yL, 360));
      part('birch', 440, yR - 440, W - 440, 470, ext, (g) => {
        drawBirch(g, 640, yR, 420, -10, 9);
        drawBirdhouse(g, 635, yR - 230, 0.9);
      });
      part('bush', 120, Math.round(H * 0.43) - 50, 140, 70, ext, (g) => drawBush(g, 186, Math.round(H * 0.43), 0.8));
      part('feeder', 540, Math.round(H * 0.66) - 190, 120, 200, ext, (g) => drawFeeder(g, 600, Math.round(H * 0.66), 0.9));
      const dt = this.textures.addDynamicTexture(key, W, H - top);
      if (dt) {
        for (const [, img] of parts) { img.setVisible(true); dt.draw(img, 0, -top); }
        dt.render();
      }
      for (const [k, img] of parts) { img.destroy(); this.textures.remove(k); }
    }
    this.add.image(0, top, key).setOrigin(0).setDepth(D.ground);
  }

  private buildItems(r: () => number): void {
    const geo = this.geo;
    bakeSprite(this, 'shovel.mitten', 64, 64, drawMitten);
    bakeSprite(this, 'shovel.apple', 64, 64, drawApple);
    bakeSprite(this, 'shovel.seeds', 64, 64, drawSeeds);
    bakeSprite(this, 'shovel.star', 64, 64, drawStar);
    const kinds: ItemKind[] = ['mitten', 'apple', 'seeds', 'star'];
    for (let i = kinds.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [kinds[i], kinds[j]] = [kinds[j], kinds[i]]; }
    const n = 2 + (r() < 0.55 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const t = 0.18 + ((i + 0.2 + r() * 0.6) / n) * 0.72;
      const y = geo.yGate + t * (geo.yBottom - geo.yGate);
      const x = geo.center(y) + (r() - 0.5) * 0.9 * geo.half(y);
      const k = geo.s(y);
      const img = this.add.image(x, y, `shovel.${kinds[i]}`).setScale(0.5 * k * 1.05).setDepth(D.items)
        .setAngle((r() - 0.5) * 40).setTint(lerpColor(0xffffff, EXTERIOR_TINT[this.ph], 0.6));
      this.items.push({ kind: kinds[i], x, y, cell: this.grid.cellAt(x, y), img, found: false });
    }
  }

  private buildPiles(): void {
    const geo = this.geo;
    bakeSprite(this, 'shovel.pile', 150, 100, drawPile);
    for (const side of [-1, 1] as const) {
      for (const t of [0.06, 0.2, 0.34, 0.48, 0.62, 0.76, 0.9]) {
        const y = geo.yGate + t * (geo.yBottom - geo.yGate);
        const k = geo.s(y);
        const x = geo.center(y) + side * (geo.half(y) + 6 * k);
        const img = this.add.image(x, y + 10 * k, 'shovel.pile').setOrigin(side < 0 ? 0.86 : 0.14, 0.86)
          .setScale(0).setDepth(D.pile + y / 10000).setTint(this.snowTint);
        if (side > 0) img.setFlipX(true);
        this.piles.push({ x, y, side, amount: 0, img, k });
      }
    }
  }

  private buildShovel(): void {
    bakeSprite(this, 'shovel.tool', SHOVEL.w, SHOVEL.h, drawShovel);
    bakeSprite(this, 'shovel.mound', 160, 84, drawMound);
    const tool = this.add.image(0, 0, 'shovel.tool').setScale(0.5).setOrigin(SHOVEL.bx / SHOVEL.w, SHOVEL.by / SHOVEL.h)
      .setTint(lerpColor(0xffffff, EXTERIOR_TINT[this.ph], 0.7));
    this.mound = this.add.image(0, -SHOVEL.bladeD / 2 + 4, 'shovel.mound').setOrigin(0.5, 0.92).setScale(0).setTint(this.snowTint);
    const y0 = this.geo.yBottom - 36;
    this.shovel = this.add.container(this.geo.center(y0) + 70, y0, [tool, this.mound]).setDepth(D.shovel);
    this.shovel.setScale(this.geo.s(y0) * SC).setRotation(-0.25);
    this.rot = -0.25;
    // idle hint: a soft nudge until the first touch
    this.tweens.add({ targets: this.shovel, y: y0 - 8, duration: 700, yoyo: true, repeat: 2, ease: 'Sine.easeInOut', delay: 900 });
  }

  private buildSteps(ext: number): void {
    const geo = this.geo;
    this.steps = stepsLayout(geo);
    bakeAt(this, `shovel.steps.${H}`, 0, geo.yBottom - 110, W, H - geo.yBottom + 110, (g) => drawSteps(g, geo, W, H), PROP_FINISH)
      .setDepth(D.steps).setTint(lerpColor(0xffffff, ext, 0.8));
    // icy glaze on each tread (melts away under sand)
    bakeSprite(this, 'shovel.ice', 200, 36, (g) => {
      g.fillStyle(0xdcecff, 0.4); g.fillRoundedRect(2, 4, 196, 28, 12);
      g.fillStyle(0xffffff, 0.55);
      for (const x of [40, 120]) { g.beginPath(); g.moveTo(x, 28); g.lineTo(x + 6, 28); g.lineTo(x + 20, 8); g.lineTo(x + 14, 8); g.closePath(); g.fillPath(); }
      g.fillStyle(0xffffff, 0.35); g.fillRoundedRect(14, 8, 150, 3, 1.5);
    }, false);
    this.steps.treads.forEach((tr, i) => {
      const img = this.add.image((tr.x0 + tr.x1) / 2, tr.y + tr.h / 2, 'shovel.ice').setDepth(D.steps + 1).setAlpha(0.9);
      img.setDisplaySize(tr.x1 - tr.x0 - 70, tr.h * 0.8);
      this.ice.push(img);
      this.sanded.push(false);
      bakeSprite(this, `shovel.sand${i}`, 200, 36, (g) => drawSand(g, 31 + i * 7), false);
    });
    bakeSprite(this, 'shovel.bucket', 90, 90, drawBucket);
    this.bucket = this.add.image(W - 70, H - 20, 'shovel.bucket').setOrigin(0.5, 0.95).setScale(0.5 * 1.05)
      .setDepth(D.kid).setTint(lerpColor(0xffffff, EXTERIOR_TINT[this.ph], 0.7));
  }

  private buildLight(): void {
    const glow = PALETTES[this.ph].windowGlow;
    const a = glow * (this.ph === 'day' ? 0.2 : 0.55);
    const spill = (x: number, y: number, w: number, h: number, alpha: number) =>
      this.add.image(x, y, 'glow').setDisplaySize(w, h).setTint(0xffa84a).setAlpha(alpha).setDepth(D.light);
    // light from the house windows behind us falls forward onto the snow and the steps
    spill(96, H * 0.74, 300, 150, a);
    spill(632, H * 0.71, 280, 130, a * 0.9);
    spill(this.steps.cx, (this.geo.yBottom + this.geo.yPorch) / 2, 520, 200, a * 0.55);
  }

  // ════════════════════════════════════════════════════════════════════════════════════════
  // shoveling
  // ════════════════════════════════════════════════════════════════════════════════════════

  private onDown(p: Phaser.Input.Pointer, zone: { x: number; y: number; w: number; h: number }): void {
    if (this.step === 'done') return;
    if (this.step === 'sand' && this.tryStepsTap(p.x, p.y)) return;
    if (p.y < zone.y || p.y > zone.y + zone.h) return;
    this.down = { x: p.x, y: p.y, t: performance.now() };
    this.freshStroke = true;
    this.hist = [];
    this.track(p.x, p.y);
    // the shovel glides to the finger (instant feedback)
    const { x, y } = this.clampToPath(p.x, p.y);
    this.tweens.killTweensOf(this.shovel);
    this.tweens.add({ targets: this.shovel, x, y, scale: this.geo.s(y) * SC * 1.04, duration: 90, ease: 'Cubic.easeOut' });
    this.sfx('snowstep', { volume: 0.18 });
    this.juice.puff(x, y, this.snowTint, 3);
  }

  private track(x: number, y: number): void {
    this.hist.push({ x, y, t: performance.now() });
    if (this.hist.length > 12) this.hist.shift();
  }

  private clampToPath(x: number, y: number): { x: number; y: number } {
    const geo = this.geo;
    const cy = Phaser.Math.Clamp(y, geo.yGate + 4, geo.yBottom + 14);
    const c = geo.center(cy), hw = geo.half(cy) + 30 * geo.s(cy);
    return { x: Phaser.Math.Clamp(x, c - hw, c + hw), y: cy };
  }

  private onSegment(seg: SwipeSegment): void {
    if (!this.down || this.step === 'done') return;
    let i0 = 1;
    if (this.freshStroke) {
      // start of a stroke: wait for a clear direction, then face it at once (no wedge-shaped leftovers)
      const dx = seg.x1 - this.down.x, dy = seg.y1 - this.down.y;
      if (Math.hypot(dx, dy) < 10) return;
      this.rot = Math.atan2(dy, dx) + Math.PI / 2;
      this.freshStroke = false;
      i0 = 0; // also stamp where the finger went down
      seg = { ...seg, x0: this.down.x, y0: this.down.y };
      this.tweens.killTweensOf(this.shovel);
    } else if (seg.len > 3) {
      const target = Math.atan2(seg.dy, seg.dx) + Math.PI / 2;
      this.rot = Phaser.Math.Angle.RotateTo(this.rot, target, 0.12 + Math.min(0.5, seg.len / 90));
    }
    const from = this.clampToPath(seg.x0, seg.y0), to = this.clampToPath(seg.x1, seg.y1);
    const k = this.geo.s(to.y);
    const spacing = Math.max(4, 11 * k);
    const n = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / spacing));
    const before = this.stamps;
    for (let i = i0; i <= n; i++) this.pushAt(from.x + ((to.x - from.x) * i) / n, from.y + ((to.y - from.y) * i) / n, spacing);
    if (this.stamps !== before) { this.rtFace.render(); this.rtSnow.render(); } // flush the queued erase stamps
    this.shovel.setPosition(to.x, to.y).setRotation(this.rot).setScale(k * SC * 1.04);
  }

  /** One blade stamp: erase the snow under the blade and pile it up in front. */
  private pushAt(x: number, y: number, spacing: number): void {
    const now = this.time.now;
    if (this.carry >= this.cap) {
      if (now - this.lastFull > 260) {
        this.lastFull = now;
        this.sfx('snowstep', { volume: 0.22, pitch: 0.8 });
        this.juice.squash(this.mound, 0.06);
        if (this.hintState !== 'full' && this.step === 'shovel') { this.hintState = 'full'; this.setHint(this.tt('full')); }
      }
      return;
    }
    const k = this.geo.s(y) * SC;
    const ux = Math.sin(this.rot), uy = -Math.cos(this.rot);
    const halfW = (SHOVEL.bladeW / 2) * k * 0.92;
    const got = this.grid.clearBlade(x, y, ux, uy, halfW, Math.max(10 * k, spacing * 0.7));
    const opts = { rotation: this.rot, scaleX: (SHOVEL.bladeW * k) / 128, scaleY: (34 * k) / 48, blendMode: Phaser.BlendModes.ERASE };
    this.rtSnow.stamp('shovel.brush', undefined, x - this.rtX, y - this.rtY, opts);
    this.rtFace.stamp('shovel.brush', undefined, x - this.rtX, y - this.rtY - this.faceOff, opts);
    this.stamps++;
    if (got > 0) {
      this.carry += got;
      this.dirty = true;
      this.updateMound();
      if (now - this.lastScrape > 120) {
        this.lastScrape = now;
        this.sfx('scrape', { volume: 0.16 + 0.1 * Math.min(1, this.carry / this.cap), pitch: 0.9 + 0.2 * Math.random() });
      }
      if (now - this.lastPuff > 220) {
        this.lastPuff = now;
        const mx = x + ux * 40 * k, my = y + uy * 40 * k;
        this.juice.puff(mx, my, this.snowTint, 2);
      }
      this.checkItems();
    } else if (now - this.lastScrape > 170) {
      this.lastScrape = now;
      this.sfx('scrape', { volume: 0.08, pitch: 1.25 });
    }
  }

  private updateMound(): void {
    const m = Math.min(1, this.carry / this.cap);
    const target = m <= 0 ? 0 : 0.5 * (0.28 + 0.78 * Math.sqrt(m));
    if (Math.abs(target - this.moundShown) < 0.004) return;
    this.moundShown = target;
    (this.mound as unknown as { __baseScaleX?: number; __baseScaleY?: number }).__baseScaleX = target;
    (this.mound as unknown as { __baseScaleX?: number; __baseScaleY?: number }).__baseScaleY = target;
    this.tweens.killTweensOf(this.mound);
    this.mound.setScale(target);
  }

  private onUp(p: Phaser.Input.Pointer): void {
    const d = this.down;
    if (!d) return;
    this.down = null;
    this.track(p.x, p.y);
    const now = performance.now();
    this.tweens.add({ targets: this.shovel, scale: this.geo.s(this.shovel.y) * SC, duration: 140 });
    if (this.carry <= 0.02 * this.cap) return;
    const last = this.hist[this.hist.length - 1];
    let first = last;
    for (let i = this.hist.length - 1; i >= 0; i--) { if (now - this.hist[i].t > 130) break; first = this.hist[i]; }
    const dt = Math.max(16, last.t - first.t);
    const vx = (last.x - first.x) / dt, vy = (last.y - first.y) / dt;
    const sy = Phaser.Math.Clamp(last.y, this.geo.yGate, this.geo.yBottom);
    const rel = (last.x - this.geo.center(sy)) / this.geo.half(sy);
    const moved = Math.hypot(last.x - d.x, last.y - d.y);
    let side = 0;
    if (Math.abs(vx) > 0.45 && Math.abs(vx) > 0.6 * Math.abs(vy)) side = Math.sign(vx);
    else if (Math.abs(rel) > 0.55) side = Math.sign(rel);
    else if (moved < 14 && now - d.t < 350) side = rel < 0 ? -1 : 1; // a tap tosses to the nearer side
    if (side) this.toss(side as -1 | 1);
    else if (++this.stays >= 2 && this.throws === 0 && this.step === 'shovel' && this.hintState !== 'stays') {
      this.hintState = 'stays';
      this.setHint(this.tt('stays'));
    }
  }

  /** Throw the load on the shovel onto the nearest side pile. */
  private toss(side: -1 | 1): void {
    if (this.carry <= 0) return;
    const sx = this.shovel.x, sy = this.shovel.y;
    let pile = this.piles[0], best = Infinity;
    for (const p of this.piles) {
      if (p.side !== side) continue;
      const d = Math.abs(p.y - sy) + p.amount / this.cap * 18; // spread a little when one grows big
      if (d < best) { best = d; pile = p; }
    }
    const k = this.geo.s(sy) * SC;
    const ux = Math.sin(this.rot), uy = -Math.cos(this.rot);
    const clump = this.add.image(sx + ux * 30 * k, sy + uy * 30 * k, 'shovel.mound').setOrigin(0.5, 0.7)
      .setScale(this.moundShown * k).setTint(this.snowTint).setDepth(D.shovel + 1);
    const amount = this.carry;
    this.carry = 0;
    this.updateMound();
    this.throws++;
    this.sfx('whoosh', { volume: 0.14, pitch: 1.15 });
    // the shovel lifts and swings toward the side
    const baseRot = this.rot;
    this.tweens.add({ targets: this.shovel, rotation: baseRot + side * 0.45, duration: 150, yoyo: true, ease: 'Sine.easeOut', onComplete: () => this.shovel.setRotation(this.rot) });
    const tx = pile.x + side * 40 * pile.k, ty = pile.y;
    this.tweens.add({ targets: clump, scale: clump.scale * 0.8, angle: side * 40, duration: 380 });
    this.juice.arcTo(clump, tx, ty, 70 * pile.k + 30, 380, () => {
      clump.destroy();
      pile.amount += amount;
      const target = pile.k * 0.5 * Math.min(1.5, 0.45 + 0.55 * Math.sqrt(pile.amount / this.cap));
      const img = pile.img as unknown as { __baseScaleX?: number; __baseScaleY?: number };
      img.__baseScaleX = target; img.__baseScaleY = target;
      this.tweens.killTweensOf(pile.img);
      pile.img.setScale(target * 1.12, target * 0.84);
      this.tweens.add({ targets: pile.img, scaleX: target, scaleY: target, duration: 420, ease: 'Back.easeOut' });
      this.juice.puff(tx, ty - 10 * pile.k, this.snowTint, 7);
      this.sfx('crunch', { volume: 0.26 });
      this.sfx('thud', { volume: 0.12, pitch: 0.8 });
    });
    if (this.step === 'shovel' && this.throws === 1) { this.hintState = 'keep'; this.setHint(this.tt('keep')); }
    else if (this.step === 'shovel' && (this.hintState === 'full' || this.hintState === 'stays')) {
      this.hintState = 'keep'; this.setHint(this.tt(this.grid.pct > 0.7 ? 'almost' : 'keep'));
    }
  }

  // ════════════════════════════════════════════════════════════════════════════════════════
  // discoveries
  // ════════════════════════════════════════════════════════════════════════════════════════

  private checkItems(): void {
    for (const it of this.items) if (!it.found && this.grid.isClear(it.cell)) this.discover(it);
  }

  private discover(it: Item): void {
    it.found = true;
    const k = this.geo.s(it.y);
    const img = it.img;
    img.setDepth(D.shovel + 2);
    this.juice.pop(img, 0.3);
    this.juice.sparkle(it.x, it.y, it.kind === 'star' ? FOCAL.gold : 0xffffff, it.kind === 'star' ? 14 : 8);
    this.kid?.lookAt(it.x);
    if (it.kind === 'star') {
      this.bonusStar = true;
      this.sfx('magic', { volume: 0.3 });
      this.juice.floatText(it.x, it.y - 40, this.tt('star'));
      this.time.delayedCall(500, () => {
        this.tweens.add({ targets: img, x: this.rows.right - 70, y: this.rows.top + 38, scale: 0.18, angle: 360, duration: 800, ease: 'Cubic.easeIn',
          onComplete: () => { this.juice.sparkle(img.x, img.y, FOCAL.gold, 10); this.sfx('star', { volume: 0.25 }); img.destroy(); } });
      });
      return;
    }
    this.sfx('ding', { volume: 0.22, pitch: it.kind === 'mitten' ? 1 : it.kind === 'apple' ? 1.12 : 0.9 });
    this.juice.floatText(it.x, it.y - 40, this.tt(it.kind), FOCAL.snow);
    this.kid?.wave();
    const t0 = this.steps.treads[0];
    this.time.delayedCall(650, () => {
      if (it.kind === 'mitten' || it.kind === 'apple') {
        // put it on a newel post by the steps, out of the way
        const left = it.kind === 'mitten';
        const px = left ? t0.x0 - 32 : t0.x1 + 32, py = t0.y - 88;
        this.tweens.add({ targets: img, scale: 0.5 * 0.85, angle: left ? -12 : 8, duration: 520 });
        img.setDepth(D.steps + 2).setTint(0xffffff);
        this.juice.arcTo(img, px, py, 90, 520, () => { this.juice.squash(img, 0.08); this.sfx('pop', { volume: 0.18 }); });
      } else {
        // seeds go to the side of the path; a bullfinch flies in for them
        const side = this.geo.center(it.y) > 360 ? -1 : 1;
        const sx = this.geo.center(it.y) + side * (this.geo.half(it.y) + 120 * k), sy = it.y + 6 * k;
        this.juice.arcTo(img, sx, sy, 50 * k + 20, 460, () => { img.setDepth(D.bird - 1); this.sfx('pop', { volume: 0.14 }); this.bullfinch(sx, sy, side, k); });
      }
    });
  }

  private bullfinch(sx: number, sy: number, side: -1 | 1, k: number): void {
    bakeSprite(this, 'shovel.bird', 64, 56, (g) => drawBullfinch(g, false));
    bakeSprite(this, 'shovel.birdFly', 64, 56, (g) => drawBullfinch(g, true));
    const sc = 0.5 * Math.max(0.75, k * 1.2);
    const fromX = side < 0 ? -40 : W + 40;
    const bird = this.add.image(fromX, sy - 260, 'shovel.birdFly').setOrigin(0.5, 0.93).setScale(sc).setDepth(D.bird)
      .setFlipX(fromX > sx).setTint(lerpColor(0xffffff, EXTERIOR_TINT[this.ph], 0.6));
    this.bird = bird;
    const flap = this.time.addEvent({ delay: 110, loop: true, callback: () => bird.setTexture(bird.texture.key === 'shovel.bird' ? 'shovel.birdFly' : 'shovel.bird') });
    const landX = sx - side * 34 * Math.max(0.75, k * 1.2);
    this.tweens.add({
      targets: bird, x: landX, y: sy, duration: 1300, ease: 'Sine.easeOut',
      onComplete: () => {
        flap.remove();
        bird.setTexture('shovel.bird').setFlipX(landX > sx);
        this.sfx('chime', { volume: 0.12, pitch: 2 });
        // pecking + the odd hop
        this.tweens.add({ targets: bird, angle: { from: 0, to: 24 }, duration: 160, yoyo: true, repeat: -1, repeatDelay: 700, ease: 'Sine.easeInOut' });
        this.time.addEvent({ delay: 2600, loop: true, callback: () => {
          const hx = landX + (Math.random() - 0.5) * 26;
          this.tweens.add({ targets: bird, x: hx, y: { from: sy, to: sy - 12 }, yoyo: false, duration: 180, ease: 'Sine.easeOut',
            onComplete: () => { bird.y = sy; } });
        } });
      },
    });
  }

  // ════════════════════════════════════════════════════════════════════════════════════════
  // progress, sand, finish
  // ════════════════════════════════════════════════════════════════════════════════════════

  update(time: number): void {
    if (!this.dirty || time < this.checkAt) return;
    this.checkAt = time + 250; // sample progress at most 4×/s
    this.dirty = false;
    const pct = this.grid.pct;
    if (this.step !== 'shovel') return;
    if (pct >= CLEAR_AT) this.enterSand();
    else if (pct >= 0.72 && this.hintState === 'keep') { this.hintState = 'almost'; this.setHint(this.tt('almost')); }
  }

  private enterSand(): void {
    this.step = 'sand';
    if (this.carry > 0 && !this.down) this.toss(this.shovel.x < this.geo.center(this.shovel.y) ? -1 : 1);
    this.hintState = 'sand';
    this.setHint(this.tt('sand'));
    this.sfx('chime', { volume: 0.2 });
    this.juice.sparkle(W / 2, (this.geo.yGate + this.geo.yBottom) / 2, 0xffffff, 12);
    this.juice.pop(this.bucket, 0.2);
    // treads shimmer to invite taps
    this.ice.forEach((img, i) => this.tweens.add({ targets: img, alpha: { from: 0.8, to: 0.35 }, duration: 600, yoyo: true, repeat: -1, delay: i * 120, ease: 'Sine.easeInOut' }));
  }

  private tryStepsTap(x: number, y: number): boolean {
    const t0 = this.steps.treads[0], tn = this.steps.treads[this.steps.treads.length - 1];
    if (y < t0.y - 24 || y > tn.y + tn.h + 30 || x < t0.x0 - 40 || x > tn.x1 + 40) return false;
    let idx = -1, best = Infinity;
    this.steps.treads.forEach((tr, i) => {
      if (this.sanded[i]) return;
      const d = Math.abs(tr.y + tr.h / 2 - y);
      if (d < best) { best = d; idx = i; }
    });
    if (idx < 0) return true;
    this.sandTread(idx, x);
    return true;
  }

  private sandTread(i: number, tapX: number): void {
    this.sanded[i] = true;
    const tr = this.steps.treads[i];
    const cx = (tr.x0 + tr.x1) / 2, cy = tr.y + tr.h / 2;
    this.juice.pop(this.bucket, 0.15);
    this.sfx('pop', { volume: 0.16 });
    // a handful of sand flies from the bucket and scatters over the tread
    const hand = this.add.image(this.bucket.x, this.bucket.y - 40, 'dot').setTint(0xc49a62).setScale(0.9).setDepth(D.kid + 1);
    this.juice.arcTo(hand, Phaser.Math.Clamp(tapX, tr.x0 + 60, tr.x1 - 60), cy, 80, 260, () => {
      hand.destroy();
      this.sfx('sand', { volume: 0.22, pitch: 1.3 });
      this.juice.puff(cx - 70, cy, 0xc49a62, 6);
      this.juice.puff(cx + 70, cy, 0xa77f4c, 6);
      const ice = this.ice[i];
      this.tweens.killTweensOf(ice);
      this.tweens.add({ targets: ice, alpha: 0, duration: 400 });
      const sand = this.add.image(cx, cy, `shovel.sand${i}`).setDepth(D.steps + 2).setAlpha(0)
        .setTint(lerpColor(0xffffff, EXTERIOR_TINT[this.ph], 0.8));
      sand.setDisplaySize(tr.x1 - tr.x0 - 40, tr.h * 0.85);
      this.tweens.add({ targets: sand, alpha: 1, duration: 260 });
      const left = this.sanded.filter((s) => !s).length;
      if (left === 0) this.finish();
      else if (left === 1) this.setHint(this.tt('sandMore'));
    });
  }

  private quality(): number {
    const overallN = Phaser.Math.Clamp((this.grid.pct - CLEAR_AT) / 0.06, 0, 1);
    const edgeN = Phaser.Math.Clamp((this.grid.edgePct - 0.75) / 0.22, 0, 1);
    return Math.min(1, 0.45 + 0.55 * (0.5 * overallN + 0.5 * edgeN) + (this.bonusStar ? 0.1 : 0));
  }

  private finish(): void {
    if (this.step === 'done') return;
    this.step = 'done';
    this.down = null;
    this.ice.forEach((img) => this.tweens.killTweensOf(img));
    if (this.carry > 0) this.toss(1);
    this.setHint(this.tt('done'));
    this.sfx('magic', { volume: 0.26 });
    const geo = this.geo;
    for (let i = 0; i < 6; i++) {
      const y = geo.yBottom - (i / 5) * (geo.yBottom - geo.yGate);
      this.time.delayedCall(i * 140, () => this.juice.sparkle(geo.center(y), y, 0xffffff, 6));
    }
    this.kid?.cheer();
    this.finalQ = this.quality();
    const clearedPct = Math.round(this.grid.pct * 1000) / 10;
    this.time.delayedCall(1700, () => {
      // the bonus star is paid once per day (a same-day replay finds the same seeded star again)
      const prev = store.chore('shovel').state as { bonusStar?: boolean } | undefined;
      const paidToday = store.isDoneToday('shovel') && !!prev?.bonusStar;
      if (this.bonusStar && !paidToday) store.update((s) => { s.stars += 1; });
      this.complete({ quality: this.finalQ }, { day: dayKey(), clearedPct, bonusStar: this.bonusStar || paidToday });
    });
  }

  // ════════════════════════════════════════════════════════════════════════════════════════
  // debug / e2e
  // ════════════════════════════════════════════════════════════════════════════════════════

  private exposeDebug(): void {
    const w = window as unknown as Record<string, unknown>;
    w.__shovel = () => {
      const geo = this.geo;
      const rows: { y: number; c: number; hw: number; s: number }[] = [];
      for (let i = 0; i <= 20; i++) {
        const y = geo.yGate + ((geo.yBottom - geo.yGate) * i) / 20;
        rows.push({ y, c: geo.center(y), hw: geo.half(y), s: geo.s(y) });
      }
      return {
        step: this.step, pct: this.grid.pct, edgePct: this.grid.edgePct, load: this.carry, bird: !!this.bird, cap: this.cap,
        cells: this.grid.total, edgeCells: this.grid.totalEdge, throws: this.throws, stamps: this.stamps, depth: this.depthK, quality: this.quality(), finalQ: this.finalQ,
        bonusStar: this.bonusStar, shovel: { x: this.shovel.x, y: this.shovel.y },
        items: this.items.map((i) => ({ kind: i.kind, x: i.x, y: i.y, found: i.found })),
        piles: this.piles.filter((p) => p.amount > 0).length,
        treads: this.steps.treads.map((t, i) => ({ x: (t.x0 + t.x1) / 2, y: t.y + t.h / 2, sanded: this.sanded[i] })),
        yGate: geo.yGate, yBottom: geo.yBottom, rows,
        remaining: this.grid.remaining(60),
      };
    };
  }
}
