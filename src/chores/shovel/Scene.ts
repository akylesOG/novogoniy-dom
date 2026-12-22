import Phaser from 'phaser';
import { ChoreScene } from '../../core/ChoreScene';
import { audio } from '../../core/audio';
import { dayKey, phase as clockPhase, type DayPhase } from '../../core/clock';
import { addLampGlow, addSnowStreaks, applyCinematicLook } from '../../core/look';
import { store } from '../../core/save';
import { FOCAL, H, PALETTES, W, lerpColor } from '../../core/style';
import { pill, type Pill } from '../../core/ui';
import { createKid, preloadKid, type Kid } from '../../kid';
import { EXTERIOR_TINT } from '../../scenes/hub/paint';
import { groundTint } from '../../scenes/hub/yard';
import { addBackdrop, addSnow } from '../../world';
import { SHOVEL, bakeSprite, drawBucket, drawMitten, drawMound, drawPile, drawShovel, drawStar, makeBrush } from './art';
import { ROUTES, makeYard, rng, seedOf, type Pt, type RouteId, type Yard } from './geometry';
import { CLEAR, SnowGrid } from './grid';
import { HILL, PROP_BOX, TREADS, bakeBits, bakeFence, bakeField, bakeFriends, bakeHill, bakePorch, bakeProps, fieldH, fieldTop, tread } from './yard';

type Img = Phaser.GameObjects.Image;
type Emitter = Phaser.GameObjects.Particles.ParticleEmitter;
type Step = 'clear' | 'merge' | 'pat' | 'pour' | 'ride' | 'done';
type Tool = 'pusher' | 'scoop' | 'broom' | 'sand';
type Goal = RouteId | 'steps';
type ItemKind = 'mitten' | 'toy' | 'paper' | 'star';
interface Item { kind: ItemKind; x: number; y: number; img: Img; found: boolean }
interface Ice { x: number; y: number; k: number; route: number; sand: number; sandImg: Img; stroke: number; sanded: boolean }
interface Pile { x: number; y: number; amount: number; img: Img; ring: Phaser.GameObjects.Ellipse; main: boolean }
interface Flake { x: number; y: number; img: Img; hp: number }
/** saved state; the first three fields predate the yard version */
interface Saved { day: string; clearedPct: number; bonusStar: boolean; finds?: number; slides?: number }

const D = { fence: 8, under: 10, item: 12, ice: 13, sand: 14, face: 18, snow: 19, marks: 22, grandpa: 395, porch: 400, porchTop: 402, light: 890, fx: 900, tray: 1700 } as const;
const yd = (y: number) => 100 + y * 0.18;
const TOOLS: Tool[] = ['pusher', 'scoop', 'broom', 'sand'];
const GOALS: Goal[] = [...ROUTES, 'steps'];
/** half blade width at the near end, container scale, load capacity */
const SPEC: Record<Tool, { key: string; hw: number; sc: number; cap: number; ox: number; oy: number }> = {
  pusher: { key: 'shovel.tool', hw: 59, sc: 0.79, cap: 118, ox: SHOVEL.bx / SHOVEL.w, oy: SHOVEL.by / SHOVEL.h },
  scoop: { key: 'shovel.scoop', hw: 32, sc: 0.84, cap: 62, ox: 0.5, oy: 30 / 270 },
  broom: { key: 'shovel.broom', hw: 40, sc: 0.8, cap: 1, ox: 0.5, oy: 20 / 270 },
  sand: { key: 'shovel.bucket', hw: 0, sc: 1, cap: 1, ox: 0.5, oy: 0.95 },
};
const FACE = 8;
const clamp = Phaser.Math.Clamp;

/**
 * YARD WORK in a snowstorm. Clear the paths from the porch to the gate, woodshed, well and dog house: drag to push snow
 * (it heaps up and gets heavier), flick to throw it onto a flagged pile. Sand the ice, sweep the steps; then the piles
 * become one hill: pat it, pour water, ride down. Replays bring heavier storms, more ice and other yard layouts.
 */
export default class ShovelScene extends ChoreScene {
  constructor() { super('shovel'); }

  private yard!: Yard;
  private grid!: SnowGrid;
  private rnd: () => number = Math.random;
  private ph: DayPhase = 'day';
  private snowTint = 0xffffff;
  private propTint = 0xffffff;
  private level = 0;
  private variant = 0;
  private fast = false;
  private step: Step = 'clear';
  private rtSnow!: Phaser.GameObjects.RenderTexture;
  private rtFace!: Phaser.GameObjects.RenderTexture;
  private rtDirty = false;
  private top = 0;

  private tool: Tool = 'pusher';
  private held!: Phaser.GameObjects.Container;
  private toolImg!: Img;
  private mound!: Img;
  private carry = 0;
  private rot = 0;
  private queue: Pt[] = [];
  private lifted = false;
  private down: { x: number; y: number; t: number } | null = null;
  private hist: { x: number; y: number; t: number }[] = [];
  private pending: { ux: number; uy: number; speed: number } | null = null;
  private stroke = 0;
  private slipUntil = 0;
  private slips = 0;
  private throws = 0;
  private onPile = 0;
  private wildRun = 0;

  private piles: Pile[] = [];
  private hillNeed = 1;
  private items: Item[] = [];
  private ices: Ice[] = [];
  private flakes: Flake[] = [];
  private goalDone: Partial<Record<Goal, boolean>> = {};
  private slots: { tool: Tool; x: number; img: Img; bg: Phaser.GameObjects.Arc }[] = [];
  private tray!: Phaser.GameObjects.Container;
  private chipG!: Phaser.GameObjects.Graphics;
  private chips: { goal: Goal | 'hill'; x: number; img: Img }[] = [];
  private chipSig = '';

  private kid!: Kid;
  private dog!: Img;
  private dogMode: 'follow' | 'run' | 'dig' | 'busy' = 'follow';
  private dogGoal: Pt = { x: 0, y: 0 };
  private dogDigAt = 0;
  private dogT = 0;
  private tea: { img: Img; pill?: Pill; x: number; y: number } | null = null;
  private warm = false;

  private clock = 0;
  private checkAt = 0;
  private gustAt = 0;
  private gustEnd = 0;
  private calmUntil = 0;
  private dustAt = 0;
  private gustFx!: Emitter;
  private powder!: Emitter;
  private grains!: Emitter;
  private water!: Emitter;
  private hintKey = '';
  private hintHold = 0;
  private sndAt = 0;
  private fullAt = 0;

  private hillSmooth?: Img;
  private lumps: { x: number; y: number; img: Img; done: boolean }[] = [];
  private lane: Pt[] = [];
  private laneIce: boolean[] = [];
  private laneG!: Phaser.GameObjects.Graphics;
  private pourImg?: Img;
  private bonusStar = false;
  private finalQ = 0;

  preload(): void { preloadKid(this); }

  // ═════════════════════════════════ building ═════════════════════════════════

  protected build(): void {
    const q = new URLSearchParams(location.search);
    const run = q.get('shovelRun');
    this.level = run !== null && /^\d+$/.test(run) ? Number(run) : store.chore('shovel').timesDone;
    this.fast = q.get('shovelFast') === '1';
    this.variant = this.level % 4;
    this.rnd = rng(seedOf(`shovel:${dayKey()}:${this.level}`));
    Object.assign(this, {
      step: 'clear', tool: 'pusher', carry: 0, rot: 0, queue: [], lifted: false, down: null, hist: [], pending: null, stroke: 0, slipUntil: 0, slips: 0,
      throws: 0, onPile: 0, wildRun: 0, piles: [], items: [], ices: [], flakes: [], goalDone: {}, slots: [], chips: [], chipSig: '', dogMode: 'follow', dogT: 0,
      tea: null, warm: false, clock: 0, checkAt: 0, gustEnd: 0, calmUntil: 0, dustAt: 2500, hintKey: '', hintHold: 0, sndAt: 0, fullAt: 0, hillSmooth: undefined,
      lumps: [], lane: [], laneIce: [], pourImg: undefined, bonusStar: false, finalQ: 0, rtDirty: false,
    });
    this.gustAt = this.fast ? 6000 : 14000;
    this.dogDigAt = this.fast ? 9000 : 24000;
    const yard = (this.yard = makeYard(this.variant));
    this.top = fieldTop(yard);
    this.ph = clockPhase();
    this.snowTint = groundTint(this.ph);
    this.propTint = lerpColor(0xffffff, EXTERIOR_TINT[this.ph], 0.8);
    this.registerBark();

    addBackdrop(this, { kind: 'outdoor', horizon: 1 });
    this.buildSnow();
    this.buildProps();
    this.buildFinds();
    this.buildPiles();
    this.buildPorch();
    this.buildActors();
    this.buildUi();
    this.buildFx();
    applyCinematicLook(this);

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.onDown(p.x, p.y));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => { if (p.isDown) this.onMove(p.x, p.y); });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => this.onUp(p.x, p.y));
    this.say('push');
    this.expose();
    if (q.get('shovelAt') === 'hill') { // debug: jump to the hill
      for (const g of GOALS) this.goalDone[g] = true;
      this.piles[0].amount = this.hillNeed;
    }
  }

  /** Float text kept inside the screen. */
  private float(x: number, y: number, text: string, color: number = FOCAL.gold): void {
    const half = Math.min(W / 2, 40 + text.length * 11.5);
    this.juice.floatText(clamp(x, half, W - half), y, text, color);
  }

  private registerBark(): void {
    if (audio.hasSfx('shovel.bark')) return;
    audio.registerSfx('shovel.bark', (ctx, out, o) => {
      for (const d of [0, 0.17]) {
        const t = ctx.currentTime + d, osc = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(420 * o.pitch, t); osc.frequency.exponentialRampToValueAtTime(170 * o.pitch, t + 0.1);
        f.type = 'lowpass'; f.frequency.value = 1100;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.3 * o.volume, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
        osc.connect(f); f.connect(g); g.connect(out); osc.start(t); osc.stop(t + 0.15);
      }
    });
  }

  private buildSnow(): void {
    const y = this.yard, h = fieldH(y), { field, under } = bakeField(this, y, this.variant);
    makeBrush(this, 'shovel.brush');
    bakeBits(this);
    this.add.image(0, this.top, under).setOrigin(0).setDepth(D.under).setTint(lerpColor(this.snowTint, this.propTint, 0.5));
    // the snow surface over a darker copy shifted down: every cut shows a shaded wall at its far edge
    this.rtFace = this.add.renderTexture(0, this.top, W, h).setOrigin(0).setDepth(D.face).setTint(lerpColor(this.snowTint, 0x6f86b8, 0.55));
    this.rtSnow = this.add.renderTexture(0, this.top, W, h).setOrigin(0).setDepth(D.snow).setTint(this.snowTint);
    for (const rt of [this.rtFace, this.rtSnow]) { rt.stamp(field, undefined, 0, 0, { originX: 0, originY: 0 }); rt.render(); }
    this.grid = new SnowGrid(y);
  }

  private buildProps(): void {
    const y = this.yard, gx = y.props.gate.x;
    bakeProps(this);
    const gy = y.yTop + 34;
    this.add.image(0, gy - 236, bakeFence(this, gx)).setOrigin(0).setDepth(D.marks).setTint(lerpColor(this.propTint, PALETTES[this.ph].layers[1], 0.12));
    const put = (key: string, p: Pt, box: readonly [number, number]) =>
      this.add.image(p.x, p.y, key).setOrigin(0.5, (box[1] - 8) / box[1]).setDepth(yd(p.y)).setTint(this.propTint);
    put('shovel.shed', y.props.shed, PROP_BOX.shed);
    put('shovel.well', y.props.well, PROP_BOX.well);
    put('shovel.house', y.props.dog, PROP_BOX.dog);
    // ribbon pegs along the buried paths
    for (const r of y.routes) {
      for (let i = 6; i < r.pts.length - 6; i += 9) {
        const a = r.pts[i - 1], b = r.pts[i + 1], l = Math.hypot(b.x - a.x, b.y - a.y) || 1, side = (i / 9) % 2 < 1 ? 1 : -1;
        const w = (r.hw + 14) * y.s(r.pts[i].y) * side, x = r.pts[i].x - ((b.y - a.y) / l) * w, py = r.pts[i].y + ((b.x - a.x) / l) * w;
        const c = this.grid.at(x, py);
        if (c >= 0 && this.grid.edge[c] > 4) this.add.image(x, py, 'shovel.peg').setOrigin(0.5, 0.93).setScale(0.5 * y.s(py)).setDepth(yd(py)).setTint(this.propTint);
      }
    }
  }

  private buildFinds(): void {
    const y = this.yard, r = this.rnd;
    bakeSprite(this, 'shovel.mitten', 64, 64, drawMitten);
    bakeSprite(this, 'shovel.star', 64, 64, drawStar);
    const on = (route: number, f: number, off = 0): Pt => {
      const rt = y.routes[route], p = rt.pts[Math.round(f * (rt.pts.length - 1))];
      return { x: p.x + off * rt.hw * 0.5, y: p.y };
    };
    const kinds: ItemKind[] = ['mitten', 'toy', 'paper'];
    if (r() < 0.55) kinds.push('star');
    const first = Math.floor(r() * 3);
    kinds.forEach((kind, i) => {
      const p = i < 3 ? on(1 + ((first + i) % 3), 0.5 + r() * 0.12) : on(0, 0.42 + r() * 0.08, r() - 0.5);
      const img = this.add.image(p.x, p.y, `shovel.${kind}`).setScale(0.46).setAngle((r() - 0.5) * 50).setDepth(D.item).setTint(this.propTint);
      this.items.push({ kind, ...p, img, found: false });
    });
    // ice: two patches on the trunk, one on a branch, more on replays
    const spots: [number, number][] = [[0, 0.26 + r() * 0.06], [0, 0.72 + r() * 0.08], [1 + Math.floor(r() * 3), 0.78]];
    if (this.level >= 1) spots.push([0, 0.55]);
    if (this.level >= 3) spots.push([1 + ((spots[2][0]) % 3), 0.8]);
    for (const [route, f] of spots) {
      const p = on(route, f, route ? 0 : r() - 0.5), k = y.s(p.y) * (route ? 0.8 : 1);
      this.add.image(p.x, p.y, 'shovel.icePatch').setScale(0.5 * k).setDepth(D.ice).setTint(this.propTint);
      const sandImg = this.add.image(p.x, p.y, 'shovel.sandPatch').setScale(0.52 * k).setDepth(D.sand).setAlpha(0).setTint(this.propTint);
      this.ices.push({ ...p, k, route, sand: 0, sandImg, stroke: -1, sanded: false });
    }
  }

  private buildPiles(): void {
    bakeSprite(this, 'shovel.pile', 150, 100, drawPile);
    bakeSprite(this, 'shovel.mound', 160, 84, drawMound);
    const { rough } = bakeHill(this, this.yard.dir);
    this.yard.piles.forEach((p, i) => {
      const main = i === 0;
      const ring = this.add.ellipse(p.x, p.y, main ? 170 : 124, main ? 58 : 42, FOCAL.gold, 0.1).setStrokeStyle(4, FOCAL.gold, 0.85).setDepth(D.marks);
      this.tweens.add({ targets: ring, scale: 1.08, duration: 800, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      this.add.image(p.x - (main ? 88 : 64), p.y + 4, 'shovel.peg').setOrigin(0.5, 0.93).setScale(0.85).setDepth(yd(p.y) + 1).setTint(this.propTint);
      const img = this.add.image(p.x, p.y + 10, main ? rough : 'shovel.pile').setOrigin(0.5, main ? 232 / HILL.h : 0.9).setScale(0).setDepth(yd(p.y)).setTint(this.snowTint);
      this.piles.push({ ...p, amount: 0, img, ring, main });
    });
    this.hillNeed = this.grid.pathCells.length * (this.fast ? 0.25 : 0.75);
  }

  private buildPorch(): void {
    const y = this.yard;
    this.add.image(0, y.yS - 40, bakePorch(this, y)).setOrigin(0).setDepth(D.porch).setTint(this.propTint);
    for (let i = 0; i < TREADS; i++) {
      const t = tread(y, i), n = 5;
      for (let c = 0; c < n; c++) {
        const x = t.x0 + ((c + 0.5) / n) * (t.x1 - t.x0), yy = t.y + t.h / 2 - 3;
        this.flakes.push({ x, y: yy, hp: 1, img: this.add.image(x, yy, 'shovel.stepSnow').setScale(0.52, 0.5).setDepth(D.porchTop + i * 0.1).setTint(this.snowTint) });
      }
    }
    const a = PALETTES[this.ph].windowGlow * (this.ph === 'day' ? 0.2 : 0.5);
    for (const [x, yy, w, h, k] of [[130, y.yS + 60, 320, 170, 1], [600, y.yS + 50, 320, 170, 0.9], [360, y.yS + 50, 480, 200, 0.5]]) {
      this.add.image(x, yy, 'glow').setDisplaySize(w, h).setTint(0xffa84a).setAlpha(a * k).setDepth(D.light);
    }
  }

  private buildActors(): void {
    const y = this.yard;
    bakeFriends(this);
    bakeSprite(this, 'shovel.tool', SHOVEL.w, SHOVEL.h, drawShovel);
    bakeSprite(this, 'shovel.bucket', 90, 90, drawBucket);
    this.toolImg = this.add.image(0, 0, 'shovel.tool');
    this.mound = this.add.image(0, -10, 'shovel.mound').setOrigin(0.5, 0.92).setScale(0).setTint(this.snowTint);
    this.held = this.add.container(360, y.yS - 34, [this.toolImg, this.mound]);
    this.kid = createKid(this, 330, y.yS + 50, { scale: 0.3 });
    this.dog = this.add.image(y.props.dog.x, y.props.dog.y + 34, 'shovel.dog0').setOrigin(0.5, 0.95).setScale(0.44).setTint(this.propTint);
    this.applyTool();
  }

  private buildUi(): void {
    const ty = this.rows.bottom - 34;
    this.tray = this.add.container(0, ty).setDepth(D.tray);
    TOOLS.forEach((tool, i) => {
      const x = 360 + (i - 1.5) * 150;
      const bg = this.add.circle(x, 0, 56, FOCAL.ink, 0.55).setStrokeStyle(5, FOCAL.gold, 0);
      const s = SPEC[tool];
      const img = this.add.image(x, 0, s.key).setScale(tool === 'sand' ? 0.42 : 0.19).setAngle(tool === 'sand' ? 0 : 28);
      this.tray.add([bg, img]);
      this.slots.push({ tool, x, img, bg });
    });
    const y = this.rows.top + 38;
    this.chipG = this.add.graphics().setDepth(D.tray);
    const icon: Record<Goal | 'hill', [string, number]> = {
      gate: ['shovel.peg', 0.62], shed: ['shovel.shed', 0.23], well: ['shovel.well', 0.29], dog: ['shovel.house', 0.3], steps: ['shovel.broom', 0.11], hill: [`shovel.hillS${this.yard.dir}`, 0.19],
    };
    ([...GOALS, 'hill'] as const).forEach((goal, i) => {
      const x = this.rows.left + 142 + i * 94;
      this.chips.push({ goal, x, img: this.add.image(x, y, icon[goal][0]).setScale(icon[goal][1]).setDepth(D.tray + 1) });
    });
    this.selectTool('pusher', true);
    this.drawChips();
  }

  private buildFx(): void {
    addSnow(this, { density: 0.5, depth: 950, weather: 'snow' });
    addSnowStreaks(this, { density: 0.8, wind: 120 });
    this.gustFx = addSnowStreaks(this, { density: 4 + Math.min(4, this.level), wind: 520, alpha: 0.6, depth: 1801 });
    this.gustFx.stop();
    this.powder = this.add.particles(0, 0, 'dot', {
      speed: { min: 30, max: 130 }, scale: { start: 0.6, end: 0.05 }, alpha: { start: 0.9, end: 0 }, lifespan: { min: 260, max: 560 }, gravityY: 190, tint: this.snowTint, emitting: false, maxAliveParticles: 90,
    }).setDepth(D.fx);
    this.grains = this.add.particles(0, 0, 'dot', {
      speedX: { min: -40, max: 40 }, speedY: { min: 40, max: 130 }, scale: { min: 0.08, max: 0.18 }, lifespan: 300, gravityY: 300, tint: [0xd2a96f, 0xb8895a], emitting: false, maxAliveParticles: 80,
    }).setDepth(D.fx);
    this.water = this.add.particles(0, 0, 'dot', {
      speedX: { min: -30, max: 30 }, speedY: { min: 80, max: 200 }, scale: { start: 0.4, end: 0.1 }, alpha: 0.8, lifespan: 340, gravityY: 500, tint: [0x9fdcff, 0xffffff], emitting: false, maxAliveParticles: 60,
    }).setDepth(D.fx);
  }

  // ═════════════════════════════════ tools & UI ═════════════════════════════════

  private cap(): number { return SPEC[this.tool].cap * (this.warm ? 1.25 : 1) * (this.fast ? 3 : 1); }

  private applyTool(): void {
    const s = SPEC[this.tool];
    this.toolImg.setTexture(s.key).setOrigin(s.ox, s.oy).setScale(0.5, this.tool === 'sand' ? 0.5 : 0.4).setTint(this.propTint);
    this.updateMound();
    this.pose();
  }

  private selectTool(tool: Tool, quiet = false): void {
    if (tool !== this.tool && this.carry > 0) this.throwAt(this.nearestPile(this.held.x, this.held.y)); // hands free first
    this.tool = tool;
    this.queue = [];
    this.applyTool();
    for (const s of this.slots) {
      const on = s.tool === tool;
      s.bg.setFillStyle(on ? FOCAL.pine : FOCAL.ink, on ? 0.9 : 0.55).setStrokeStyle(5, FOCAL.gold, on ? 1 : 0);
      if (on && !quiet) this.juice.pop(s.img, 0.25);
    }
    if (!quiet) { this.sfx('tap'); this.hintHold = 0; }
  }

  private nudge(tool: Tool, key: string): void {
    if (this.clock < this.hintHold) return;
    this.say(key, 2600);
    const s = this.slots.find((o) => o.tool === tool)!;
    this.juice.pop(s.img, 0.4);
    this.sfx('pop', { volume: 0.2 });
  }

  /** Show a hint; `hold` keeps the automatic hints away for that long. */
  private say(key: string, hold = 0): void {
    if (hold) this.hintHold = this.clock + hold;
    if (key === this.hintKey) return;
    this.hintKey = key;
    this.setHint(this.tt(key));
  }

  private autoHint(): string {
    if (this.tool !== 'broom' && this.tool !== 'sand' && this.carry >= this.cap() * 0.9) return 'full';
    if (this.ices.some((i) => i.stroke >= 0 && !i.sanded)) return this.tool === 'sand' ? 'sandIt' : 'ice';
    if (this.tool === 'sand') return 'keep';
    if (!this.goalDone.gate) return this.tool === 'pusher' ? (this.throws ? 'keep' : 'push') : this.tool === 'scoop' && this.grid.pct(0) < 0.5 && ROUTES.slice(1).every((r) => this.goalDone[r]) ? 'pusher' : 'keep';
    if (ROUTES.some((r) => !this.goalDone[r])) return this.tool === 'pusher' ? 'scoop' : 'keep';
    return this.goalDone.steps ? 'keep' : 'broom';
  }

  private snowTotal(): number { return this.piles.reduce((s, p) => s + p.amount, 0); }
  private progress(g: Goal | 'hill'): number {
    if (g === 'hill') return this.step === 'clear' ? clamp(this.snowTotal() / this.hillNeed, 0, 1) : 1;
    if (this.goalDone[g]) return 1;
    if (g === 'steps') return 1 - this.flakes.reduce((s, f) => s + Math.max(0, f.hp), 0) / this.flakes.length;
    return Math.min(0.97, this.grid.pct(ROUTES.indexOf(g)) / this.need());
  }
  private need(): number { return this.fast ? 0.75 : 0.9; }

  private drawChips(): void {
    const sig = this.chips.map((c) => Math.round(this.progress(c.goal) * 40)).join();
    if (sig === this.chipSig) return;
    this.chipSig = sig;
    const g = this.chipG.clear(), y = this.rows.top + 38;
    for (const c of this.chips) {
      const p = this.progress(c.goal), done = c.goal === 'hill' ? p >= 1 : !!this.goalDone[c.goal];
      g.fillStyle(done ? FOCAL.pine : FOCAL.ink, done ? 0.95 : 0.6).fillCircle(c.x, y, 37);
      if (p > 0.01) {
        g.lineStyle(6, done ? FOCAL.gold : 0x9fdcff, 1).beginPath();
        g.arc(c.x, y, 37, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p, false);
        g.strokePath();
      }
    }
  }

  // ═════════════════════════════════ input ═════════════════════════════════

  private onDown(x: number, y: number): void {
    if (y > this.rows.bottom - 100 && this.step === 'clear') {
      const s = this.slots.find((o) => Math.abs(o.x - x) < 72);
      if (s) this.selectTool(s.tool);
      return;
    }
    if (y < this.yard.yTop - 60) return;
    if (this.tea?.pill && Math.abs(x - this.tea.x) < 120 && y > this.tea.y - 230 && y < this.tea.y) { this.drinkTea(); return; }
    if (this.step === 'pat') { this.pat(x, y); return; }
    if (this.step === 'ride') { this.ride(); return; }
    this.down = { x, y, t: performance.now() };
    this.hist = [{ x, y, t: performance.now() }];
    if (this.step === 'pour') { this.pourAt(x, y); return; }
    if (this.step !== 'clear' || this.clock < this.slipUntil) return;
    if (this.pending) this.release();
    this.stroke++;
    this.lifted = true;
    this.queue = [this.reach(x, y)];
    if (y > this.yard.yS + 12 && (this.tool === 'pusher' || this.tool === 'scoop')) this.nudge('broom', 'broom');
  }

  private onMove(x: number, y: number): void {
    if (!this.down) return;
    this.hist.push({ x, y, t: performance.now() });
    if (this.hist.length > 16) this.hist.shift();
    if (this.step === 'pour') { this.pourAt(x, y); return; }
    if (this.step !== 'clear' || this.clock < this.slipUntil) return;
    const p = this.reach(x, y), l = this.queue[this.queue.length - 1] ?? this.held;
    if (Math.hypot(p.x - l.x, p.y - l.y) > 4) this.queue.push(p);
  }

  private onUp(x: number, y: number): void {
    const d = this.down;
    this.down = null;
    if (!d || this.step !== 'clear') return;
    const now = performance.now(), moved = Math.hypot(x - d.x, y - d.y);
    if (moved < 16 && now - d.t < (this.fast ? 5000 : 450)) {
      if (this.carry > 0) {
        const p = this.piles.find((o) => Math.hypot(o.x - x, (o.y - y) * 1.4) < 95);
        if (p) { this.queue = []; this.throwAt(p); return; }
      }
      if (Math.hypot(this.dog.x - x, this.dog.y - 26 - y) < 55) this.petDog();
      return;
    }
    if (this.tool === 'broom' || this.tool === 'sand') return;
    let a = this.hist[this.hist.length - 1];
    for (let i = this.hist.length - 1; i >= 0; i--) { if (now - this.hist[i].t > (this.fast ? 1500 : 130)) break; a = this.hist[i]; }
    const dt = Math.max(16, now - a.t), vx = (x - a.x) / dt, vy = (y - a.y) / dt, speed = Math.hypot(vx, vy);
    if (speed < (this.fast ? 0.02 : 0.42)) return; // not a flick: the snow stays on the shovel
    this.pending = { ux: vx / speed, uy: vy / speed, speed };
    if (this.carry >= this.cap() * 0.95 || !this.queue.length) this.release();
  }

  private reach(x: number, y: number): Pt {
    const free = this.tool === 'broom' || this.tool === 'sand';
    return { x: clamp(x, 14, W - 14), y: clamp(y, this.yard.yTop + 36, this.yard.yS + (free ? 108 : -8)) };
  }

  // ═════════════════════════════════ shovelling ═════════════════════════════════

  private moveTool(dt: number): void {
    if (this.clock < this.slipUntil) return;
    const w = clamp(this.carry / this.cap(), 0, 1), free = this.tool === 'broom' || this.tool === 'sand';
    // a loaded shovel is heavy and lags behind the finger
    const v = this.fast ? 9000 : this.lifted ? 2600 : free ? 2200 : (1700 - 1080 * Math.pow(w, 1.4)) * (this.warm ? 1.25 : 1) * (this.pending ? 1.8 : 1);
    let budget = (v * dt) / 1000;
    while (budget > 0 && this.queue.length) {
      const t = this.queue[0], dx = t.x - this.held.x, dy = t.y - this.held.y, d = Math.hypot(dx, dy);
      if (d < 1.5) { this.queue.shift(); this.lifted = false; continue; }
      const st = Math.min(d, budget, this.lifted ? 60 : 9);
      budget -= st;
      if (!this.lifted && !(this.tool === 'sand')) {
        const target = Math.atan2(dy, dx) + Math.PI / 2;
        this.rot = Phaser.Math.Angle.RotateTo(this.rot, target, 0.05 + st * 0.05);
      }
      this.held.x += (dx / d) * st;
      this.held.y += (dy / d) * st;
      if (!this.lifted && this.work(this.held.x, this.held.y, dx / d, dy / d, st)) break;
    }
    if (this.pending && !this.queue.length) this.release();
    this.pose();
  }

  private pose(): void {
    const h = this.held, k = this.yard.s(h.y), s = SPEC[this.tool];
    h.setScale(k * s.sc * (this.lifted ? 1.06 : 1)).setRotation(this.tool === 'sand' ? 0 : this.rot).setDepth(h.y > this.yard.yS - 4 ? D.porchTop + 20 : yd(h.y) + 2);
  }

  /** One small step of the tool on the ground. Returns true when the stroke was interrupted (a slip). */
  private work(x: number, y: number, ux: number, uy: number, len: number): boolean {
    if (this.tool === 'sand') { this.sprinkle(x, y, len); return false; }
    if (this.tool === 'broom') { this.sweep(x, y, ux, uy, len); return false; }
    const cell = this.grid.at(x, y), k = this.yard.s(y);
    for (const ice of this.ices) {
      if (!ice.sanded && ice.stroke >= 0 && ice.stroke < this.stroke && Math.hypot(ice.x - x, (ice.y - y) * 1.3) < 36 * ice.k) { this.slip(ux, uy); return true; }
    }
    if (cell < 0 || this.grid.edge[cell] > 14) return false;
    if (this.carry >= this.cap()) {
      if (this.clock - this.fullAt > 420) {
        this.fullAt = this.clock;
        this.sfx('snowstep', { volume: 0.24, pitch: 0.75 });
        this.powder.explode(4, x + ux * 26, y + uy * 26);
        this.say('full', 1500);
      }
      return false;
    }
    const hw = SPEC[this.tool].hw * k, fx = Math.sin(this.rot), fy = -Math.cos(this.rot);
    const { got, wild } = this.grid.blade(x, y, fx, fy, hw, 13 * k);
    this.erase(x, y, hw, k);
    if (got > 0) {
      this.carry = Math.min(this.cap(), this.carry + got);
      this.updateMound();
      this.wildRun = wild > got * 0.45 ? this.wildRun + len : Math.max(0, this.wildRun - len);
      if (this.wildRun > 90 && this.tool === 'pusher') { this.wildRun = 0; this.nudge('scoop', 'scoop'); }
      if (this.clock - this.sndAt > 115) {
        this.sndAt = this.clock;
        const w = this.carry / this.cap();
        this.sfx('scrape', { volume: 0.15 + 0.12 * w, pitch: 1.15 - 0.35 * w });
        this.powder.explode(2 + Math.round(3 * w), x + fx * 34 * k, y + fy * 34 * k);
      }
    } else if (this.clock - this.sndAt > 180) { this.sndAt = this.clock; this.sfx('scrape', { volume: 0.07, pitch: 1.3 }); }
    return false;
  }

  private erase(x: number, y: number, hw: number, k: number): void {
    const o = { rotation: this.rot, scaleX: (hw * 2 + 6) / 128, scaleY: (38 * k) / 48, blendMode: Phaser.BlendModes.ERASE };
    this.rtSnow.stamp('shovel.brush', undefined, x, y - this.top, o);
    this.rtFace.stamp('shovel.brush', undefined, x, y - this.top + FACE, o);
    this.rtDirty = true;
  }

  /** Snow visibly lands on the ground (storm, spills, the dog). */
  private snowfall(x: number, y: number, r: number, amt: number): number {
    const n = this.grid.drop(x, y, r, amt);
    const o = { scaleX: r / 38, scaleY: r / 29, alpha: clamp(amt * 1.5, 0.25, 1), tint: lerpColor(0xffffff, 0xc6d6f2, clamp((y - this.top) / fieldH(this.yard), 0, 1)), rotation: 0 };
    this.rtSnow.stamp('shovel.blob', undefined, x, y - this.top, o);
    this.rtFace.stamp('shovel.blob', undefined, x, y - this.top + FACE, { ...o, alpha: o.alpha * 0.8 });
    this.rtDirty = true;
    return n;
  }

  private updateMound(): void {
    const m = this.tool === 'broom' || this.tool === 'sand' ? 0 : clamp(this.carry / this.cap(), 0, 1);
    this.tweens.killTweensOf(this.mound);
    const w = this.tool === 'scoop' ? 0.3 : 0.52;
    this.mound.setScale(m ? w * (0.5 + 0.55 * m) : 0, m ? w * (0.25 + 0.95 * Math.sqrt(m)) : 0);
  }

  private slip(ux: number, uy: number): void {
    this.slips++;
    this.slipUntil = this.clock + 1100;
    this.queue = [];
    this.pending = null;
    this.sfx('whoosh', { volume: 0.25, pitch: 1.4 });
    this.sfx('giggle', { volume: 0.3 });
    this.float(this.kid.x, this.kid.y - 110, this.tt('slip'), FOCAL.snow);
    const to = this.reach(this.held.x + ux * 70, this.held.y + uy * 70);
    this.tweens.add({ targets: this.held, ...to, duration: 420, ease: 'Cubic.easeOut' });
    this.tweens.add({ targets: this.held, rotation: this.rot + 0.9, duration: 260, yoyo: true, ease: 'Sine.easeInOut' });
    this.tweens.add({ targets: this.kid, angle: { from: -34, to: 34 }, duration: 170, yoyo: true, repeat: 2, ease: 'Sine.easeInOut', onComplete: () => this.kid.setAngle(0) });
    if (this.carry > 4) {
      const half = this.carry / 2;
      this.carry = half;
      this.updateMound();
      this.snowfall(to.x - ux * 30, to.y - uy * 30, 26 + half * 0.3, 0.8);
      this.powder.explode(16, to.x, to.y);
    }
    this.nudge('sand', 'ice');
  }

  private nearestPile(x: number, y: number): Pile {
    return this.piles.reduce((a, b) => (Math.hypot(a.x - x, a.y - y) <= Math.hypot(b.x - x, b.y - y) ? a : b));
  }

  /** Let the load fly in the flick direction; a pile roughly in that direction catches it. */
  private release(): void {
    const f = this.pending;
    this.pending = null;
    this.queue = [];
    if (!f || this.carry <= 1) return;
    const { x, y } = this.held, range = this.fast ? 640 : clamp(170 + 190 * f.speed, 210, 640);
    let best: Pile | null = null, bestA = 0.55;
    for (const p of this.piles) {
      const d = Math.hypot(p.x - x, p.y - y), a = Math.acos(clamp(((p.x - x) * f.ux + (p.y - y) * f.uy) / (d || 1), -1, 1));
      if ((a < bestA || d < 90) && d < range * 1.3 + 60) { best = p; bestA = d < 90 ? 0 : a; }
    }
    // just lifting the finger at the end of a push is not a throw: without a pile ahead it takes a real fling
    if (!best && (this.fast || f.speed < 1.2)) return;
    if (best) this.throwAt(best);
    else this.throwAt(null, { x: clamp(x + f.ux * range, 30, W - 30), y: clamp(y + f.uy * range * 0.8, this.yard.yTop + 60, this.yard.yS - 14) });
  }

  private throwAt(pile: Pile | null, at?: Pt): void {
    const amount = this.carry;
    if (amount <= 0) return;
    const to = pile ? { x: pile.x + (Math.random() - 0.5) * 40, y: pile.y - (pile.main ? 40 : 14) } : at!;
    const { x, y } = this.held, k = this.yard.s(y);
    const clump = this.add.image(x + Math.sin(this.rot) * 24, y - Math.cos(this.rot) * 24, 'shovel.mound').setScale(this.mound.scaleX * k * 0.9, this.mound.scaleY * k * 0.9).setTint(this.snowTint).setDepth(D.fx - 5);
    this.carry = 0;
    this.updateMound();
    this.throws++;
    this.sfx('whoosh', { volume: 0.18, pitch: 1.25 - 0.35 * Math.min(1, amount / 118) });
    this.powder.explode(8, x, y);
    const side = to.x < x ? -1 : 1;
    this.tweens.add({ targets: this.toolImg, angle: side * 28, y: -14, duration: 140, yoyo: true, ease: 'Sine.easeOut' });
    this.tweens.add({ targets: clump, angle: side * 120, duration: 430 });
    this.juice.arcTo(clump, to.x, to.y, 110, 430, () => {
      clump.destroy();
      this.sfx('crunch', { volume: 0.28 });
      this.sfx('thud', { volume: 0.1 + 0.12 * Math.min(1, amount / 118), pitch: 0.8 });
      this.powder.explode(14, to.x, to.y);
      if (pile) { this.onPile++; pile.amount += amount; this.growPile(pile); return; }
      const n = this.snowfall(to.x, to.y, 30 + amount * 0.3, 0.95);
      if (n > 4) { this.say('back', 2200); this.sfx('wrong', { volume: 0.14 }); }
    });
    if (this.hintKey === 'full') this.hintHold = 0;
  }

  private growPile(p: Pile): void {
    const s = p.main ? 0.62 * Math.min(1, 0.32 + 0.68 * Math.sqrt(p.amount / (this.hillNeed * 0.75))) : 0.5 * Math.min(1.35, 0.55 + 0.8 * Math.sqrt(p.amount / (this.hillNeed * 0.6)));
    this.tweens.killTweensOf(p.img);
    p.img.setScale(s * 1.14, s * 0.84);
    this.tweens.add({ targets: p.img, scaleX: s, scaleY: s, duration: 420, ease: 'Back.easeOut' });
  }

  private sweep(x: number, y: number, ux: number, uy: number, len: number): void {
    const k = this.yard.s(y);
    let hit = false;
    if (y > this.yard.yS - 20) {
      for (const f of this.flakes) {
        if (f.hp <= 0 || Math.hypot(f.x - x, (f.y - y) * 1.3) > 44) continue;
        f.hp -= len / (this.fast ? 20 : 62);
        hit = true;
        f.img.setAlpha(clamp(0.25 + f.hp * 0.75, 0, 1)).setScale(0.52 * (0.7 + 0.3 * Math.max(0, f.hp)), 0.5 * (0.5 + 0.5 * Math.max(0, f.hp)));
        if (f.hp <= 0) { f.img.setVisible(false); this.powder.explode(6, f.x, f.y); this.sfx('snowstep', { volume: 0.16, pitch: 1.4 }); }
      }
    } else {
      let n = 0, thick = 0;
      this.grid.each(x, y, 34 * k, (i) => { if (this.grid.route[i]) { n++; if (this.grid.amount[i] > 0.75) thick++; } });
      if (!n) return;
      if (thick / n > 0.35) { this.wildRun += len; if (this.wildRun > 70) { this.wildRun = 0; this.nudge(this.goalDone.gate ? 'scoop' : 'pusher', 'thick'); } return; }
      const hw = SPEC.broom.hw * k;
      hit = this.grid.blade(x, y, Math.sin(this.rot), -Math.cos(this.rot), hw, 14 * k, 0.75).got > 0;
      if (hit) this.erase(x, y, hw, k);
    }
    if (hit && this.clock - this.sndAt > 130) {
      this.sndAt = this.clock;
      this.sfx('sand', { volume: 0.13, pitch: 1.5 });
      this.powder.explode(4, x + ux * 24, y + uy * 24);
    }
  }

  private sprinkle(x: number, y: number, len: number): void {
    this.grains.emitParticleAt(x, y - 16, 1);
    if (this.clock - this.sndAt > 140) { this.sndAt = this.clock; this.sfx('sand', { volume: 0.14, pitch: 1.2 }); }
    for (const ice of this.ices) {
      if (ice.sanded || ice.stroke < 0 || Math.hypot(ice.x - x, ice.y - y) > 72) continue;
      ice.sand += len / (this.fast ? 60 : 300);
      ice.sandImg.setAlpha(clamp(ice.sand, 0, 1));
      if (ice.sand >= 1) {
        ice.sanded = true;
        this.sfx('ding', { volume: 0.24 });
        this.juice.sparkle(ice.x, ice.y, FOCAL.gold, 8);
        this.hintHold = 0;
      }
    }
  }

  // ═════════════════════════════════ storm, dog, kid ═════════════════════════════════

  update(_t: number, delta: number): void {
    const dt = Math.min(delta, 100);
    this.clock += dt;
    if (this.step === 'clear') {
      this.moveTool(dt);
      this.storm();
      this.followKid(dt);
      if (this.clock >= this.checkAt) { this.checkAt = this.clock + 250; this.check(); }
    }
    this.moveDog(dt);
    if (this.rtDirty) { this.rtDirty = false; this.rtFace.render(); this.rtSnow.render(); }
  }

  private storm(): void {
    const lv = Math.min(6, this.level);
    if (this.clock < this.calmUntil) return;
    const gust = this.clock < this.gustEnd;
    if (!gust && this.gustFx.emitting) this.gustFx.stop();
    if (this.clock >= this.gustAt) {
      this.gustEnd = this.clock + 4200 + lv * 300;
      this.gustAt = this.gustEnd + 21000 - lv * 1500;
      this.gustFx.start();
      this.sfx('whoosh', { volume: 0.3, pitch: 0.5 });
      this.time.delayedCall(1300, () => this.sfx('whoosh', { volume: 0.22, pitch: 0.6 }));
      if (this.hintKey !== 'full') this.say('gust', 2000);
    }
    if (this.clock < this.dustAt) return;
    this.dustAt = this.clock + (gust ? 210 - lv * 12 : 1300 - lv * 90);
    // land on bare ground; finished paths are half sheltered
    for (let tries = 0; tries < 8; tries++) {
      const i = this.grid.pathCells[Math.floor(this.rnd() * this.grid.pathCells.length)];
      if (this.grid.amount[i] >= CLEAR) continue;
      const p = this.grid.center(i), done = this.goalDone[ROUTES[this.grid.route[i] - 1]];
      if (done && this.rnd() < 0.5) return;
      this.snowfall(p.x, p.y, 24 + this.rnd() * 20, gust ? 0.42 : 0.22);
      if (gust) this.powder.explode(3, p.x, p.y);
      return;
    }
  }

  private followKid(dt: number): void {
    const h = this.held, k = this.yard.s(h.y), sand = this.tool === 'sand';
    const tx = sand ? h.x - 46 : h.x - Math.sin(this.rot) * 84 * k, ty = sand ? h.y + 16 : h.y + Math.cos(this.rot) * 84 * k + 24;
    const e = 1 - Math.exp(-dt / 85), dx = tx - this.kid.x, dy = ty - this.kid.y, moving = Math.hypot(dx, dy) > 5;
    this.kid.x += dx * e;
    this.kid.y += dy * e;
    const ks = 0.3 * this.yard.s(this.kid.y);
    this.kid.setScale(ks, ks * (moving ? 1 + 0.03 * Math.sin(this.clock / 45) : 1)).setDepth(this.kid.y > this.yard.yS + 4 ? D.porchTop + 10 : yd(this.kid.y));
    if (this.clock >= this.slipUntil) this.kid.setAngle(moving ? 4 * Math.sin(this.clock / 90) : 0);
    if (Math.abs(h.x - this.kid.x) > 14) this.kid.lookAt(h.x);
  }

  private moveDog(dt: number): void {
    const d = this.dog;
    if (this.dogMode === 'dig' || this.dogMode === 'busy') return;
    if (this.dogMode === 'follow') {
      const side = this.kid.x > 360 ? -1 : 1;
      this.dogGoal = { x: clamp(this.kid.x + side * 105, 50, W - 50), y: Math.min(this.kid.y + 6, this.yard.yS - 8) };
      if (this.step === 'clear' && this.clock > this.dogDigAt) this.dogMischief();
    }
    const dx = this.dogGoal.x - d.x, dy = this.dogGoal.y - d.y, dist = Math.hypot(dx, dy);
    if (dist > (this.dogMode === 'run' ? 6 : 46)) {
      const st = Math.min(dist, ((this.dogMode === 'run' ? 330 : Math.min(300, 90 + dist)) * dt) / 1000);
      d.x += (dx / dist) * st;
      d.y += (dy / dist) * st;
      this.dogT += dt;
      d.setTexture(Math.floor(this.dogT / 120) % 2 ? 'shovel.dog1' : 'shovel.dog0').setFlipX(dx < 0);
      d.setAngle(3 * Math.sin(this.dogT / 60));
    } else if (this.dogMode === 'run') this.dogDig();
    else d.setTexture('shovel.dog0').setAngle(0);
    d.setScale(0.44 * this.yard.s(d.y)).setDepth(yd(d.y));
  }

  private dogMischief(): void {
    this.dogDigAt = this.clock + (26000 - Math.min(5, this.level) * 1800) * (0.8 + 0.4 * this.rnd());
    let best: Pt | null = null, bd = 380;
    for (let n = 0; n < 40; n++) {
      const i = this.grid.pathCells[Math.floor(this.rnd() * this.grid.pathCells.length)];
      if (this.grid.amount[i] >= CLEAR) continue;
      const p = this.grid.center(i), d = Math.hypot(p.x - this.dog.x, p.y - this.dog.y);
      if (d < bd) { bd = d; best = p; }
    }
    if (!best) return;
    this.dogGoal = { x: clamp(best.x + (best.x > 360 ? 62 : -62), 40, W - 40), y: best.y };
    this.dogMode = 'run';
  }

  private dogDig(): void {
    const d = this.dog, dir = d.x > 360 ? -1 : 1; // rump toward the path: snow flies backwards onto it
    this.dogMode = 'dig';
    d.setTexture('shovel.dog2').setFlipX(dir > 0).setAngle(0);
    this.sfx('shovel.bark', { volume: 0.7 });
    this.float(d.x, d.y - 60, this.tt('dig'), FOCAL.snow);
    this.tweens.add({ targets: d, x: d.x + 5, duration: 60, yoyo: true, repeat: 9 });
    this.time.addEvent({
      delay: 240, repeat: 3, callback: () => {
        const tx = d.x + dir * (52 + Math.random() * 30), ty = d.y + (Math.random() - 0.5) * 26;
        this.powder.explode(6, d.x + dir * 24, d.y - 8);
        this.sfx('snowstep', { volume: 0.2, pitch: 1.3 });
        this.time.delayedCall(180, () => { if (this.step === 'clear') this.snowfall(tx, ty, 26, 0.6); });
      },
    });
    this.time.delayedCall(1300, () => { if (this.dogMode === 'dig') this.dogMode = 'follow'; });
  }

  private petDog(): void {
    this.sfx('shovel.bark', { volume: 0.6, pitch: 1.2 });
    this.float(this.dog.x, this.dog.y - 60, this.tt('pet'), FOCAL.gold);
    this.juice.sparkle(this.dog.x, this.dog.y - 40, 0xff8fa0, 8);
    this.dogDigAt = Math.max(this.dogDigAt, this.clock + 30000); // a petted dog behaves for a while
    if (this.dogMode === 'run') this.dogMode = 'follow';
  }

  // ═════════════════════════════════ goals ═════════════════════════════════

  private check(): void {
    for (const ice of this.ices) {
      if (ice.stroke < 0 && this.grid.bare(ice.x, ice.y, 26 * ice.k) > 0.7) {
        ice.stroke = this.stroke;
        this.sfx('clink', { volume: 0.25 });
        this.juice.sparkle(ice.x, ice.y, 0x9fdcff, 8);
        this.nudge('sand', 'ice');
      }
    }
    for (const it of this.items) if (!it.found && this.grid.bare(it.x, it.y, 20) > 0.6) this.discover(it);
    ROUTES.forEach((r, k) => {
      if (!this.goalDone[r] && this.grid.pct(k) >= this.need() && this.ices.every((i) => i.route !== k || i.sanded)) this.finishGoal(r);
    });
    if (!this.goalDone.steps && this.flakes.every((f) => f.hp <= 0)) this.finishGoal('steps');
    this.drawChips();
    if (GOALS.every((g) => this.goalDone[g])) { this.enterHill(); return; }
    if (this.clock > this.hintHold) this.say(this.autoHint());
    for (const p of this.piles) p.ring.setAlpha(this.carry > this.cap() * 0.4 ? 1 : 0.4);
  }

  private finishGoal(g: Goal): void {
    this.goalDone[g] = true;
    this.sfx('chime', { volume: 0.26 });
    const y = this.yard, p = g === 'steps' ? { x: 360, y: y.yS + 60 } : y.props[g];
    this.float(p.x, p.y - (g === 'steps' ? 40 : 90), this.tt(g), FOCAL.gold);
    const pts = g === 'steps' ? [p] : y.routes[ROUTES.indexOf(g)].pts;
    for (let i = 0; i < pts.length; i += 8) this.time.delayedCall(i * 24, () => this.juice.sparkle(pts[i].x, pts[i].y, FOCAL.gold, 5));
    if (g !== 'steps') addLampGlow(this, p.x + (g === 'gate' ? 62 : 0), p.y - (g === 'gate' ? 90 : 62), 0xffb45a, g === 'gate' ? 120 : 95, { depth: D.light, alpha: this.ph === 'day' ? 0.5 : 0.85 });
    if (g === 'dog') this.sfx('shovel.bark', { volume: 0.7 });
    const chip = this.chips.find((c) => c.goal === g);
    if (chip) this.juice.pop(chip.img, 0.4);
    this.hintHold = 0;
    if (!this.tea && GOALS.filter((q) => this.goalDone[q]).length === 2) this.bringTea();
  }

  private discover(it: Item): void {
    it.found = true;
    const img = it.img.setDepth(D.fx + 5).setTint(0xffffff);
    this.juice.pop(img, 0.4);
    this.juice.sparkle(it.x, it.y, FOCAL.gold, 10);
    this.sfx(it.kind === 'star' ? 'magic' : 'ding', { volume: 0.26 });
    this.float(it.x, it.y - 44, this.tt(it.kind), it.kind === 'star' ? FOCAL.gold : FOCAL.snow);
    if (it.kind === 'star') this.bonusStar = true;
    const i = this.items.indexOf(it);
    this.time.delayedCall(650, () => {
      if (it.kind === 'star') {
        this.tweens.add({ targets: img, x: this.rows.right - 40, y: this.rows.top + 38, scale: 0.15, angle: 360, duration: 750, ease: 'Cubic.easeIn', onComplete: () => { this.juice.sparkle(img.x, img.y, FOCAL.gold, 10); img.destroy(); } });
        return;
      }
      // finds wait on the porch railing
      const x = 360 - this.yard.dir * (178 + i * 58);
      this.juice.arcTo(img, x, this.yard.yS + 16, 150, 620, () => { img.setAngle(0).setDepth(D.porchTop + 1); this.sfx('pop', { volume: 0.18 }); this.juice.squash(img, 0.08); });
    });
  }

  private bringTea(): void {
    const x = 360 + this.yard.dir * 246, y = this.yard.yS + 78;
    const img = this.add.image(x, y + 170, 'shovel.grandpa').setOrigin(0.5, 1).setScale(0.52).setDepth(D.grandpa).setTint(this.propTint);
    this.tea = { img, x, y };
    this.tweens.add({ targets: img, y, duration: 900, ease: 'Back.easeOut', onComplete: () => {
      if (!this.tea || this.step !== 'clear') return;
      this.tea.pill = pill(this, clamp(x, 150, W - 150), y - 190, this.tt('tea'), undefined, { icon: '☕', height: 60, fontSize: 25, fill: FOCAL.pine, alpha: 0.95 });
      this.tweens.add({ targets: this.tea.pill, y: y - 198, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    } });
    this.sfx('clink', { volume: 0.3 });
  }

  private drinkTea(): void {
    const t = this.tea;
    if (!t?.pill) return;
    t.pill.destroy();
    t.pill = undefined;
    this.warm = true;
    this.calmUntil = this.clock + 10000;
    this.gustEnd = 0;
    this.gustAt = Math.max(this.gustAt, this.clock + 16000);
    this.gustFx.stop();
    this.sfx('gulp', { volume: 0.35 });
    this.time.delayedCall(350, () => this.sfx('magic', { volume: 0.2 }));
    this.juice.sparkle(this.kid.x, this.kid.y - 60, 0xffb45a, 14);
    this.juice.puff(t.x + 24, t.y - 40, 0xffffff, 10);
    this.kid.cheer();
    this.updateMound();
    this.say('warm', 2600);
  }

  // ═════════════════════════════════ the hill ═════════════════════════════════

  private enterHill(): void {
    this.step = 'merge';
    this.down = null;
    this.queue = [];
    this.pending = null;
    this.gustFx.stop();
    this.tea?.pill?.destroy();
    if (this.tea) this.tea.pill = undefined;
    const main = this.piles[0], side = this.piles.slice(1), total = this.snowTotal() + this.carry, dir = this.yard.dir;
    this.carry = 0;
    this.finalQ = this.quality(total);
    this.updateMound();
    this.held.setVisible(false);
    this.tweens.add({ targets: this.tray, y: H + 120, duration: 400, ease: 'Cubic.easeIn' });
    this.say(total < this.hillNeed ? 'help' : 'merge', 1e9);
    this.sfx('success', { volume: 0.4 });
    this.moveKid(main.x + dir * 176, Math.min(main.y + 34, this.yard.yS - 6), 700);
    this.dogMode = 'busy';
    this.dog.setTexture('shovel.dog2').setAngle(0).setFlipX(dir > 0);
    this.tweens.add({ targets: this.dog, x: main.x + dir * 110, y: main.y + 40, duration: 700 });
    const from: Pt[] = [];
    for (const p of side) {
      p.ring.setVisible(false);
      if (p.amount > 0) { from.push(p, p, p); this.tweens.add({ targets: p.img, scale: 0, duration: 1300, delay: 300 }); }
    }
    if (total < this.hillNeed || !from.length) from.push(...Array.from({ length: 4 }, () => ({ x: main.x + dir * 120, y: main.y + 30 })));
    from.forEach((p, i) => this.time.delayedCall(700 + i * 170, () => {
      const c = this.add.image(p.x, p.y - 20, 'shovel.mound').setScale(0.4).setTint(this.snowTint).setDepth(D.fx);
      this.tweens.add({ targets: c, angle: 200, duration: 520 });
      this.sfx('whoosh', { volume: 0.12, pitch: 1.2 });
      this.juice.arcTo(c, main.x, main.y - 90, 130, 520, () => { c.destroy(); this.powder.explode(10, main.x, main.y - 90); this.sfx('crunch', { volume: 0.22 }); });
    }));
    main.ring.setVisible(false);
    this.tweens.killTweensOf(main.img);
    this.tweens.add({ targets: main.img, scale: 1, duration: 1300, delay: 900, ease: 'Back.easeOut', onComplete: () => this.startPat() });
    this.drawChips();
  }

  private moveKid(x: number, y: number, ms: number): void {
    this.kid.setAngle(0).lookAt(x);
    this.tweens.add({ targets: this.kid, x, y, scaleX: 0.3, scaleY: 0.3, duration: ms, ease: 'Sine.easeInOut', onComplete: () => { this.kid.setDepth(yd(y)); this.kid.lookAt(this.piles[0].x); } });
  }

  private startPat(): void {
    this.step = 'pat';
    this.dogMode = 'follow';
    const m = this.piles[0], dir = this.yard.dir;
    this.add.image(m.img.x, m.img.y + 2, 'glow').setDisplaySize(400, 90).setTint(0x3d55a0).setAlpha(0.5).setDepth(m.img.depth - 0.6);
    this.hillSmooth = this.add.image(m.img.x, m.img.y, `shovel.hillS${dir}`).setOrigin(0.5, 232 / HILL.h).setTint(this.snowTint).setDepth(m.img.depth + 0.1).setAlpha(0);
    for (const [u, v] of [[-44, -170], [-6, -128], [-62, -92], [18, -72], [-40, -34], [74, -30]]) {
      const x = m.img.x + u * dir, y = m.img.y + v;
      const img = this.add.image(x, y, 'shovel.mound').setScale(0.27).setTint(lerpColor(this.snowTint, 0xffffff, 0.4)).setDepth(m.img.depth + 0.2);
      this.tweens.add({ targets: img, scaleX: 0.3, scaleY: 0.31, duration: 520, yoyo: true, repeat: -1, delay: Math.abs(u) * 5, ease: 'Sine.easeInOut' });
      this.lumps.push({ x, y, img, done: false });
    }
    this.toolImg.setTexture('shovel.scoop').setOrigin(0.5, 0.11).setScale(0.5, 0.4);
    this.say('pat', 1e9);
  }

  private pat(x: number, y: number): void {
    const l = this.lumps.filter((o) => !o.done).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
    if (!l || Math.hypot(l.x - x, l.y - y) > 80) return;
    l.done = true;
    this.held.setVisible(true).setPosition(l.x, l.y - 50).setRotation(0.5).setScale(0.9).setDepth(D.fx);
    this.tweens.killTweensOf(this.held);
    this.tweens.add({ targets: this.held, y: l.y, rotation: 0, duration: 90, ease: 'Cubic.easeIn', onComplete: () => {
      this.sfx('thud', { volume: 0.3, pitch: 1.1 });
      this.sfx('crunch', { volume: 0.22 });
      this.powder.explode(14, l.x, l.y);
      this.tweens.killTweensOf(l.img);
      this.tweens.add({ targets: l.img, scaleX: 0.42, scaleY: 0.02, alpha: 0, duration: 200 });
      const m = this.piles[0].img, done = this.lumps.filter((o) => o.done).length;
      m.setScale(1.03, 0.97);
      this.hillSmooth!.setScale(1.03, 0.97);
      this.tweens.add({ targets: [m, this.hillSmooth], scaleX: 1, scaleY: 1, duration: 260, ease: 'Back.easeOut' });
      this.tweens.add({ targets: this.hillSmooth, alpha: done / this.lumps.length, duration: 260 });
      if (done === this.lumps.length && this.step === 'pat') this.time.delayedCall(450, () => this.startPour());
    } });
  }

  private startPour(): void {
    if (this.step !== 'pat') return;
    this.step = 'pour';
    this.held.setVisible(false);
    this.piles[0].img.setVisible(false);
    this.sfx('chime', { volume: 0.24 });
    const m = this.piles[0].img, dir = this.yard.dir;
    const bez = (a: number[], n: number, from = 0) => {
      for (let i = from; i <= n; i++) {
        const t = i / n, q = 1 - t, f = (o: number) => q * q * q * a[o] + 3 * q * q * t * a[o + 2] + 3 * q * t * t * a[o + 4] + t * t * t * a[o + 6];
        this.lane.push({ x: m.x + (f(0) - 140) * dir, y: m.y + f(1) - 232 });
      }
    };
    bez([92, 26, 140, 22, 150, 114, 196, 164], 9);
    bez([196, 164, 226, 200, 258, 220, 290, 234], 5, 1);
    this.lane.push({ x: m.x + 190 * dir, y: m.y + 4 }, { x: m.x + 230 * dir, y: m.y + 5 });
    this.laneIce = this.lane.map(() => false);
    this.laneG = this.add.graphics().setDepth(m.depth + 0.3);
    this.pourImg = this.add.image(this.lane[0].x - 20 * dir, this.lane[0].y - 46, 'shovel.water').setScale(0.5).setDepth(D.fx).setTint(this.propTint);
    this.moveKid(m.x + dir * 215, Math.min(m.y + 48, this.yard.yS), 500);
    this.drawLane();
    this.say('pour', 1e9);
  }

  private drawLane(): void {
    const g = this.laneG.clear(), L = this.lane;
    const pass = (w: number, off: number, color: number, a: number, iced: boolean) => {
      g.lineStyle(w, color, a);
      g.fillStyle(color, a);
      for (let i = 1; i < L.length; i++) if (this.laneIce[i] === iced) { g.lineBetween(L[i - 1].x, L[i - 1].y + off, L[i].x, L[i].y + off); if (a === 1) g.fillCircle(L[i].x, L[i].y + off, w / 2); }
    };
    pass(4, 4, FOCAL.gold, 0.8, false);
    pass(20, 7, 0x6fb4e6, 1, true);
    pass(12, 5, 0xa9dcfb, 1, true);
    pass(3, 0, 0xffffff, 0.95, true);
  }

  private pourAt(x: number, y: number): void {
    const b = this.pourImg;
    if (!b) return;
    b.setPosition(x, y - 44).setAngle(this.yard.dir * 48);
    this.water.emitParticleAt(x + this.yard.dir * 18, y - 28, 2);
    if (this.clock - this.sndAt > 420) { this.sndAt = this.clock; this.sfx('pour', { volume: 0.2 }); }
    let ch = false;
    this.lane.forEach((p, i) => { if (!this.laneIce[i] && Math.hypot(p.x - x, p.y - y) < 44) { this.laneIce[i] = ch = true; this.juice.sparkle(p.x, p.y, 0xbfe8ff, 3); } });
    if (!ch) return;
    this.drawLane();
    if (this.laneIce.every(Boolean)) {
      this.step = 'ride';
      this.pourImg = undefined;
      this.tweens.add({ targets: b, alpha: 0, y: b.y - 40, duration: 300, onComplete: () => b.destroy() });
      this.sfx('magic', { volume: 0.3 });
      this.say('ride', 1e9);
    }
  }

  private ride(): void {
    this.step = 'done';
    this.setHint('');
    const m = this.piles[0].img, dir = this.yard.dir, kid = this.kid, L = this.lane, top = L[0], depth = m.depth + 0.6;
    this.dogMode = 'busy';
    kid.setDepth(m.depth - 0.5).lookAt(m.x - dir * 200);
    const disc = this.add.image(top.x, top.y, 'shovel.disc').setScale(0.6).setDepth(depth).setVisible(false);
    const back: Pt = { x: m.x - dir * 112, y: m.y - 30 };
    this.tweens.add({ targets: kid, x: back.x, y: back.y, duration: 650, ease: 'Sine.easeInOut', onComplete: () => {
      kid.lookAt(top.x);
      this.tweens.add({ targets: kid, x: top.x, y: top.y + 6, duration: 800, ease: 'Sine.easeInOut', onUpdate: () => kid.setAngle(5 * Math.sin(this.clock / 70)), onComplete: () => {
        kid.setAngle(-dir * 14).setDepth(depth + 0.1).lookAt(top.x + dir * 100);
        disc.setVisible(true);
        this.sfx('giggle', { volume: 0.35 });
        this.time.delayedCall(420, () => {
          this.sfx('whoosh', { volume: 0.35, pitch: 0.9 });
          this.sfx('cheer', { volume: 0.4 });
          this.slideAlong(1250, (p, a) => {
            kid.setPosition(p.x, p.y + 4).setAngle(a * 0.8 - dir * 10);
            disc.setPosition(p.x, p.y + 2).setAngle(a);
            this.powder.emitParticleAt(p.x - dir * 14, p.y, 1);
          }, () => this.landed(disc));
          this.time.delayedCall(420, () => {
            this.dog.setDepth(depth).setTexture('shovel.dog0').setFlipX(dir < 0);
            this.sfx('shovel.bark', { volume: 0.7 });
            this.slideAlong(1150, (p, a) => this.dog.setPosition(p.x - dir * 34, p.y + 4).setAngle(a), () => this.dog.setAngle(0));
          });
        });
      } });
    } });
  }

  private slideAlong(ms: number, f: (p: Pt, angle: number) => void, done: () => void): void {
    const L = this.lane, st = { t: 0 };
    this.tweens.add({ targets: st, t: L.length - 1.001, duration: ms, ease: 'Quad.easeIn', onUpdate: () => {
      const i = Math.floor(st.t), q = st.t - i, a = L[i], b = L[i + 1];
      const ang = Phaser.Math.RadToDeg(Math.atan2(b.y - a.y, Math.abs(b.x - a.x))) * this.yard.dir;
      f({ x: a.x + (b.x - a.x) * q, y: a.y + (b.y - a.y) * q }, ang);
    }, onComplete: done });
  }

  private landed(disc: Img): void {
    this.kid.setAngle(0);
    this.powder.explode(30, this.kid.x, this.kid.y);
    this.juice.sparkle(this.kid.x, this.kid.y - 50, FOCAL.gold, 16);
    this.sfx('crunch', { volume: 0.3 });
    this.tweens.add({ targets: disc, x: disc.x + this.yard.dir * 60, angle: 200, duration: 500, ease: 'Cubic.easeOut' });
    this.kid.cheer();
    if (this.tea) this.juice.pop(this.tea.img, 0.1);
    this.hintKey = '';
    this.say('done', 1e9);
    this.time.delayedCall(1700, () => this.finish());
  }

  private quality(total = this.snowTotal()): number {
    const tidy = clamp((this.grid.allPct - 0.6) / 0.28, 0, 1), aim = this.throws ? clamp(this.onPile / this.throws / 0.85, 0, 1) : 0;
    const finds = this.items.length ? this.items.filter((i) => i.found).length / this.items.length : 1;
    return 0.1 + 0.35 * tidy + 0.2 * aim + 0.15 * clamp(total / this.hillNeed, 0, 1) + 0.1 * clamp(1 - this.slips * 0.34, 0, 1) + 0.1 * finds;
  }

  private finish(): void {
    // the bonus star is paid once per day (a same-day replay may find another one)
    const prev = store.chore('shovel').state as Partial<Saved> | undefined;
    const paid = store.isDoneToday('shovel') && !!prev?.bonusStar;
    if (this.bonusStar && !paid) store.update((s) => { s.stars += 1; });
    const state: Saved = {
      day: dayKey(), clearedPct: Math.round(this.grid.allPct * 1000) / 10, bonusStar: this.bonusStar || paid,
      finds: (prev?.finds ?? 0) + this.items.filter((i) => i.found && i.kind !== 'star').length, slides: (prev?.slides ?? 0) + 1,
    };
    this.complete({ quality: this.finalQ }, state);
  }

  // ═════════════════════════════════ debug / e2e ═════════════════════════════════

  private expose(): void {
    (window as unknown as Record<string, unknown>).__shovel = () => ({
      step: this.step, tool: this.tool, level: this.level, variant: this.variant, load: this.carry, cap: this.cap(), busy: this.queue.length > 0 || !!this.pending || this.clock < this.slipUntil,
      goals: Object.fromEntries(GOALS.map((g) => [g, !!this.goalDone[g]])), pct: ROUTES.map((_, k) => this.grid.pct(k)), allPct: this.grid.allPct,
      routes: this.yard.routes.map((r) => ({ id: r.id, narrow: r.narrow, hw: r.hw, pts: r.pts })), remaining: ROUTES.map((_, k) => this.grid.remaining(k)),
      yTop: this.yard.yTop, yS: this.yard.yS, held: { x: this.held.x, y: this.held.y }, dog: { x: this.dog.x, y: this.dog.y, mode: this.dogMode },
      piles: this.piles.map((p) => ({ x: p.x, y: p.y, amount: p.amount })), hill: this.snowTotal() / this.hillNeed,
      ices: this.ices.map((i) => ({ x: i.x, y: i.y, open: i.stroke >= 0, sanded: i.sanded })), items: this.items.map((i) => ({ kind: i.kind, found: i.found })),
      flakes: this.flakes.filter((f) => f.hp > 0).map((f) => ({ x: f.x, y: f.y })), slots: this.slots.map((s) => ({ tool: s.tool, x: s.x, y: this.rows.bottom - 34 })),
      tea: this.tea?.pill ? { x: this.tea.pill.x, y: this.tea.y - 190 } : null, warm: this.warm, lumps: this.lumps.filter((l) => !l.done).map((l) => ({ x: l.x, y: l.y })),
      lane: this.lane, throws: this.throws, onPile: this.onPile, slips: this.slips, bonusStar: this.bonusStar, quality: this.finalQ || this.quality(), clock: this.clock,
    });
  }
}
