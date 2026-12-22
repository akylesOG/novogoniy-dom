import { addSnowStreaks, applyCinematicLook } from '../../core/look';
import Phaser from 'phaser';
import { ChoreScene } from '../../core/ChoreScene';
import { dayKey, phase as clockPhase, type DayPhase } from '../../core/clock';
import { store } from '../../core/save';
import { FOCAL, FONT_UI, H, PALETTES, W, hex, lerpColor } from '../../core/style';
import { createKid, preloadKid, resolveOutfit } from '../../kid';
import { EXTERIOR_TINT } from '../../scenes/hub/paint';
import { groundTint } from '../../scenes/hub/yard';
import { addBackdrop, addSnow } from '../../world';
import { lookFor } from '../../world/look';
import {
  BG, CHUNK_H, CHUNK_W, PROP, RES, RIDER, bakeBackground, bakeProps, bakeRider, drawChunk, type SnowPal,
} from './art';
import { PHYS, Rider, makeRoute, nextKicker, qualityOf, type Route, type StepEvents } from './route';
import { pill, label, panel, title } from '../../core/ui';
import { Downhill, loadDh, saveDh, type Host } from './downhill/Downhill';
import type { Diff } from './downhill/tracks';

type Img = Phaser.GameObjects.Image;
type State = 'menu' | 'intro' | 'ride' | 'end' | 'done';
type Mode = 'normal' | 'tracks' | 'endless';
/** scene.restart() data (mode picker / track select / result buttons) */
interface SledData { sledMode?: Mode; sledTrack?: number; sledMenu?: number; sledQ?: number }

interface Prop { obj: Img; x0: number; x1: number }
interface StarObj { x: number; y: number; img: Img; glow: Img; got: boolean; ph: number }
interface Chunk { key: string; img: Img; fill: Img; idx: number }
interface Layer { tile: Phaser.GameObjects.TileSprite; fill: Img; win?: Phaser.GameObjects.TileSprite; glow?: Phaser.GameObjects.TileSprite; mist?: Img; factor: number; y0: number; rise: number }

/** Sled contact point sits at this fraction of the screen width (shifts left a bit at the run-out). */
const SX = 0.3, SX_END = 0.22;
/** Ground under the sled sits at this fraction of H. */
const SY = 0.62;
/** Parallax: horizontal factor, contour y at the top of the hill (×H), how much it rises by the bottom (×H). */
const LAYER_CFG = [
  { f: 0.06, y: 0.385, rise: 0.035, base: 205 },
  { f: 0.13, y: 0.43, rise: 0.06, base: 190 },
  { f: 0.24, y: 0.485, rise: 0.09, base: 200 },
  { f: 0.4, y: 0.55, rise: 0.12, base: 170 },
];

export default class SledScene extends ChoreScene {
  private state: State = 'intro';
  private route!: Route;
  private rider!: Rider;
  private ph: DayPhase = 'day';
  private ext = 0xffffff;
  private pal!: SnowPal;
  /** game clock (s): sum of capped frame deltas — headless Chrome runs slowly, so never use wall time */
  private gt = 0;
  private acc = 0;
  private camX = 0;
  private camY = 0;
  private tapQueued = false;
  private holding = false;
  private got = 0;
  private combo = 0;
  private lastStarT = -9;
  private hintAt = 0;
  private hintStage = 0;
  private sndT = 0;
  private wobA = 0;
  private wobV = 0;
  private squashV = 0;
  private squashA = 0;
  private lean = 0;
  private endAt = 0;

  private world!: Phaser.GameObjects.Container;
  private rig!: Phaser.GameObjects.Container;
  private riderC!: Phaser.GameObjects.Container;
  private scarf!: Img;
  private shadow!: Img;
  private layers: Layer[] = [];
  private chunks: Chunk[] = [];
  private props: Prop[] = [];
  private stars: StarObj[] = [];
  private flakes: Img[] = [];
  private flyStars: Img[] = [];
  private spray!: Phaser.GameObjects.Particles.ParticleEmitter;
  private puff!: Phaser.GameObjects.Particles.ParticleEmitter;
  private sparks!: Phaser.GameObjects.Particles.ParticleEmitter;
  private hudText!: Phaser.GameObjects.Text;
  private hudStar!: Img;
  private hudPos = { x: 0, y: 0 };
  private progDot!: Img;
  private prog = { x0: 0, x1: 0, y: 0 };

  private menuPos: Record<string, [number, number]> | null = null;
  private menu?: Phaser.GameObjects.Container;
  /** The downhill («Трассы» / «Бесконечная») when one is running. */
  private dh?: Downhill;
  /** Best mode quality of this visit (carried through restarts), paid once when leaving from the picker. */
  private sessQ = 0;
  private paid = false;

  constructor() { super('sled'); }

  preload(): void {
    preloadKid(this);
  }

  protected build(): void {
    this.resetState();
    const q = new URLSearchParams(location.search);
    const fast = q.get('sledFast') === '1';
    // mode: picked in the menu (restart data) → URL (?sledMode=tracks|endless|normal, for tests) → the picker
    const data = (this.scene.settings.data ?? {}) as SledData;
    // Phaser keeps the last start data when a scene is started without any (the hub does that): forget it, so
    // opening the chore again always shows the mode picker, never the last track / endless run.
    this.scene.settings.data = {};
    this.sessQ = data.sledQ ?? 0;
    const urlMode = q.get('sledMode') as Mode | null;
    const mode: Mode | null = data.sledMenu ? null : (data.sledMode ?? urlMode ?? (q.get('sledAt') ? 'normal' : null));
    if (mode === 'tracks' || mode === 'endless') { this.buildDownhill(mode, data, q, fast); return; }
    this.route = makeRoute(`sled:${dayKey()}`, { fast });
    this.rider = new Rider(this.route);
    // debug / screenshots: ?sledAt=<x> starts the ride part-way down (e.g. sledAt=3000)
    const at = Number(q.get('sledAt'));
    if (at > 0 && at < this.route.len) {
      this.rider.x = at;
      this.rider.y = this.route.y(at);
      this.rider.angle = Math.atan(this.route.slope(at));
      this.rider.start(480);
      this.state = 'ride';
      this.hintStage = 2;
    }
    this.ph = clockPhase();
    this.ext = EXTERIOR_TINT[this.ph];
    this.pal = this.snowPal();

    const lit = PALETTES[this.ph].windowGlow > 0.5;
    bakeBackground(this);
    bakeProps(this, lit);

    addBackdrop(this, { kind: 'sky' });
    this.buildLayers();
    this.world = this.add.container(0, 0).setDepth(10);
    this.buildProps(lit);
    this.buildChunks();
    this.buildStars();
    this.buildRig();
    this.buildFx();
    this.buildFrontProps();
    this.buildFlakes();
    addSnow(this, { density: 0.35, depth: 900 });
    addSnowStreaks(this);
    applyCinematicLook(this);
    this.buildHud();

    this.camX = this.rider.x - W * SX;
    this.camY = this.route.y(this.rider.x) - H * SY;
    this.applyCamera(0);

    this.input.on('pointerdown', (_p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (over && over.length) return; // back button / result card
      if (this.state !== 'ride') return;
      this.tapQueued = true;
      this.holding = true;
    });
    this.input.on('pointerup', () => { this.holding = false; });
    this.input.on('pointerupoutside', () => { this.holding = false; });
    const onUpdate = (_t: number, dt: number) => this.tick(Math.min(dt, 100) / 1000);
    this.events.on('update', onUpdate);
    this.events.once('shutdown', () => this.events.off('update', onUpdate));

    if (!mode && this.state === 'intro') this.openMenu();
    if (this.state === 'intro') this.setHint(this.tt('go'));
    this.hintAt = 0;
    this.expose();
  }

  // ════════════════════════════ modes ════════════════════════════

  /** «Трассы» / «Бесконечная»: the top-down downhill (downhill/Downhill.ts). Stars still go through complete(). */
  private buildDownhill(mode: 'tracks' | 'endless', data: SledData, q: URLSearchParams, fast: boolean): void {
    const host: Host = {
      scene: this,
      tt: (k, v) => this.tt(k, v),
      hint: (t) => this.setHint(t),
      sfx: (n, o) => this.sfx(n, o),
      rows: this.rows,
      restart: (d) => this.scene.restart(d),
    };
    const urlTrack = Number(q.get('sledTrack'));
    const track = data.sledTrack ?? (data.sledMode ? null : urlTrack >= 1 && urlTrack <= 12 ? urlTrack - 1 : null);
    this.dh = new Downhill(host, { mode, track, fast, auto: q.get('sledAuto') === '1', q: data.sledQ ?? 0 });
    addSnow(this, { density: 0.3, depth: 900 });
    applyCinematicLook(this);
  }

  /** The mode picker over the (paused) classic hill. */
  private openMenu(): void {
    this.state = 'menu';
    this.menu?.destroy();
    const c = this.add.container(0, 0).setDepth(1995).setBlendMode(Phaser.BlendModes.NORMAL);
    this.menu = c;
    const cx = W / 2, cy = H / 2;
    c.add(this.add.rectangle(cx, cy, W, H, FOCAL.ink, 0.35).setInteractive());
    c.add(panel(this, cx, cy, 640, 920, 0.88));
    c.add(title(this, cx, cy - 380, this.tt('title'), 64));
    const modes: [Mode, string][] = [['normal', '★'], ['tracks', '❄'], ['endless', '∞']];
    this.menuPos = {};
    modes.forEach(([m, icon], i) => {
      const y = cy - 250 + i * 170;
      const key = m === 'normal' ? 'Normal' : m === 'tracks' ? 'Tracks' : 'Endless';
      c.add(pill(this, cx, y, this.tt(`mode${key}`), () => this.pickMode(m), {
        icon, width: 540, height: 100, fontSize: 38, fill: m === 'normal' ? FOCAL.pine : m === 'tracks' ? 0x3d6db3 : 0xb5793a, alpha: 1,
      }));
      c.add(label(this, cx, y + 70, this.tt(`desc${key}`), 23));
      this.menuPos![m] = [cx, y];
    });
    c.add(label(this, cx, cy + 270, this.tt('diffTitle'), 24));
    this.diffRow(c, cy + 345);
  }

  private diffRow(c: Phaser.GameObjects.Container, y: number): void {
    const cur = loadDh().diff;
    (['easy', 'normal', 'hard'] as Diff[]).forEach((d, i) => {
      const p = pill(this, W / 2 + (i - 1) * 190, y, this.tt(`dh.diff.${d}`), () => {
        saveDh((s) => { s.diff = d; });
        for (const o of c.list.filter((o) => o.getData('diff'))) o.destroy();
        this.diffRow(c, y);
      }, { width: 176, height: 68, fontSize: 26, fill: d === cur ? FOCAL.pine : FOCAL.ink, alpha: d === cur ? 1 : 0.6 });
      p.setData('diff', true);
      c.add(p);
      this.menuPos![`diff.${d}`] = [W / 2 + (i - 1) * 190, y];
    });
  }

  private pickMode(m: Mode): void {
    if (m !== 'normal') { this.scene.restart({ sledMode: m, sledQ: this.sessQ } satisfies SledData); return; }
    this.menu?.destroy();
    this.menu = undefined;
    this.menuPos = null;
    this.state = 'intro';
    this.gt = 0;
    this.setHint(this.tt('go'));
  }

  private resetState(): void {
    Object.assign(this, {
      state: 'intro', dh: undefined, paid: false, gt: 0, acc: 0, tapQueued: false, holding: false, got: 0, combo: 0, lastStarT: -9, hintAt: 0, hintStage: 0,
      sndT: 0, wobA: 0, wobV: 0, squashV: 0, squashA: 0, lean: 0, endAt: 0,
      layers: [], chunks: [], props: [], stars: [], flakes: [], flyStars: [],
    });
  }

  private snowPal(): SnowPal {
    const p = PALETTES[this.ph];
    const top = groundTint(this.ph);
    const night = this.ph === 'night';
    const ice = lerpColor(0xaed8ea, p.layers[1], night ? 0.45 : 0.15);
    return {
      top,
      body: lerpColor(top, p.layers[3], 0.2),
      rim: lerpColor(top, 0xffffff, 0.7),
      groove: lerpColor(top, p.layers[3], 0.45),
      glint: night ? 0xe8f0ff : 0xffffff,
      ice,
      iceHi: lerpColor(ice, 0xffffff, 0.7),
      iceRim: lerpColor(top, ice, 0.35),
    };
  }

  // ════════════════════════════ build ════════════════════════════

  private buildLayers(): void {
    const look = lookFor(this.ph);
    const glow = PALETTES[this.ph].windowGlow;
    BG.forEach((L, i) => {
      const cfg = LAYER_CFG[i];
      const tint = PALETTES[this.ph].layers[i];
      const y0 = H * cfg.y - cfg.base;
      const d = -960 + i * 10;
      const tile = this.add.tileSprite(0, y0, W, L.h, L.key).setOrigin(0).setDepth(d).setTint(tint);
      const fill = this.add.image(0, y0 + L.h - 4, 'px').setOrigin(0).setDisplaySize(W, H).setDepth(d).setTint(tint);
      const layer: Layer = { tile, fill, factor: cfg.f, y0, rise: cfg.rise * H };
      if (L.win && glow > 0.3) {
        layer.win = this.add.tileSprite(0, y0, W, L.h, L.win).setOrigin(0).setDepth(d + 1).setTint(FOCAL.warmWindow)
          .setAlpha(Math.min(1, (glow - 0.2) / 0.8));
        if (glow > 0.5 && L.glow) {
          layer.glow = this.add.tileSprite(0, y0, W, L.h, L.glow).setOrigin(0).setDepth(d + 2).setTint(FOCAL.warmWindow)
            .setBlendMode(Phaser.BlendModes.ADD).setAlpha(((glow - 0.5) / 0.5) * 0.6);
        }
      }
      if (i < 3) {
        layer.mist = this.add.image(0, y0 + cfg.base - 70, 'world.mist').setOrigin(0).setDisplaySize(W, 120).setDepth(d + 5)
          .setTint(look.skyBottom).setAlpha(look.mist * [0.75, 0.55, 0.4][i]);
      }
      this.layers.push(layer);
    });
  }

  private addProp(key: string, x: number, y: number, scale: number, tint: number, meta: { w: number; ox: number; oy: number }, flip = false): Img {
    const img = this.add.image(x, y, key).setOrigin(meta.ox, meta.oy).setScale((flip ? -1 : 1) * scale / RES, scale / RES).setTint(tint);
    this.world.add(img);
    const half = meta.w * scale;
    this.props.push({ obj: img, x0: x - half, x1: x + half });
    return img;
  }

  /** Trees, fences and the village behind the track (drawn before the snow so their bases sink in). */
  private buildProps(lit: boolean): void {
    const R = this.route;
    let seed = R.seed;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const hazy = lerpColor(this.ext, PALETTES[this.ph].layers[3], 0.18);
    // a few trees on the hilltop behind the start
    for (let x = R.minX + 120; x < R.len - 200; x += 170 + rnd() * 330) {
      const k = rnd();
      const s = 0.75 + rnd() * 0.45;
      const y = R.y(x) + 8;
      if (k < 0.62) this.addProp('sled.fir', x, y, s, k < 0.3 ? hazy : this.ext, PROP.fir, rnd() < 0.5);
      else if (k < 0.9) this.addProp('sled.birch', x, y, s * 0.95, this.ext, PROP.birch, rnd() < 0.5);
      else this.addProp('sled.fence', x, y, 0.9, this.ext, PROP.fence);
    }
    // flags before each kicker
    for (const kk of R.kickers) this.addProp('sled.flag', kk.start - 30, R.y(kk.start - 30) + 4, 1, this.ext, PROP.flag);
    // the village at the bottom
    const sx = R.stopX;
    const izba = `sled.izba.${lit ? 'lit' : 'dark'}`;
    this.addProp('sled.fence', sx - 560, R.y(sx - 560) + 6, 1, this.ext, PROP.fence);
    this.addProp('sled.birch', sx - 380, R.y(sx - 380) + 6, 1.1, this.ext, PROP.birch);
    this.addProp(izba, sx - 170, R.y(sx - 170) + 10, 1, this.ext, PROP.izba);
    this.addProp('sled.parked', sx + 10, R.y(sx + 10) - 2, 0.85, hazy, PROP.parked, true);
    this.addProp('sled.snowman', sx + 360, R.y(sx + 360) + 4, 0.85, this.ext, PROP.snowman);
    this.addProp('sled.fir', sx + 560, R.y(sx + 560) + 8, 1.15, this.ext, PROP.fir);
    this.addProp('sled.birch', sx + 680, R.y(sx + 680) + 6, 1, hazy, PROP.birch, true);
    this.addProp(izba, sx + 920, R.y(sx + 920) + 10, 0.9, this.ext, PROP.izba);
    this.addProp('sled.fir', sx + 1150, R.y(sx + 1150) + 8, 1, hazy, PROP.fir, true);
    if (lit) {
      for (const [x, s] of [[sx - 170, 1], [sx + 920, 0.9]] as const) {
        const g = this.add.image(x, R.y(x) - 70 * s, 'glow').setTint(FOCAL.warmWindow).setBlendMode(Phaser.BlendModes.ADD)
          .setDisplaySize(380 * s, 200 * s).setAlpha(0.32 * PALETTES[this.ph].windowGlow);
        this.world.add(g);
        this.props.push({ obj: g, x0: x - 200, x1: x + 200 });
      }
    }
  }

  private buildChunks(): void {
    for (let i = 0; i < 4; i++) {
      const key = `sled.chunk${i}`;
      if (!this.textures.exists(key)) this.textures.createCanvas(key, CHUNK_W, CHUNK_H);
      const img = this.add.image(0, 0, key).setOrigin(0).setVisible(false);
      const fill = this.add.image(0, 0, 'px').setOrigin(0).setDisplaySize(CHUNK_W, 3200).setTint(this.pal.body).setVisible(false);
      this.world.add([fill, img]);
      this.chunks.push({ key, img, fill, idx: NaN });
    }
  }

  private updateChunks(): void {
    const a = Math.floor((this.camX - 40) / CHUNK_W), b = Math.floor((this.camX + W + 40) / CHUNK_W);
    for (const c of this.chunks) if (c.idx < a || c.idx > b) { c.idx = NaN; c.img.setVisible(false); c.fill.setVisible(false); }
    for (let i = a; i <= b; i++) {
      if (this.chunks.some((c) => c.idx === i)) continue;
      const c = this.chunks.find((cc) => Number.isNaN(cc.idx));
      if (!c) break;
      const x0 = i * CHUNK_W;
      let top = Infinity;
      for (let x = x0 - 4; x <= x0 + CHUNK_W + 4; x += 8) top = Math.min(top, this.route.y(x));
      top = Math.floor(top - 40);
      const ct = this.textures.get(c.key) as Phaser.Textures.CanvasTexture;
      drawChunk(ct.getContext(), this.route, x0, top, this.pal, i);
      ct.refresh();
      c.idx = i;
      c.img.setPosition(x0, top).setVisible(true);
      c.fill.setPosition(x0, top + CHUNK_H - 2).setVisible(true);
    }
  }

  private buildStars(): void {
    this.route.stars.forEach((s, i) => {
      const glow = this.add.image(s.x, s.y, 'glow').setTint(FOCAL.gold).setBlendMode(Phaser.BlendModes.ADD).setScale(0.62).setAlpha(0.55);
      const img = this.add.image(s.x, s.y, 'star').setTint(FOCAL.gold).setScale(0.62);
      this.world.add([glow, img]);
      this.stars.push({ x: s.x, y: s.y, img, glow, got: false, ph: i * 0.7 });
    });
  }

  private buildRig(): void {
    const kidSave = store.get().kid ?? { body: 'girl' as const, outfit: {} };
    const o = resolveOutfit(kidSave.body, kidSave.outfit);
    const tex = bakeRider(this, { body: kidSave.body, hat: o.hat, scarf: o.scarf, mitten: o.mittens, coat: o.coat, boot: o.boots });
    const focal = lerpColor(0xffffff, this.ext, 0.7);
    this.shadow = this.add.image(0, 0, 'dot').setTint(this.pal.groove).setAlpha(0).setDisplaySize(150, 18);
    this.world.add(this.shadow);
    // explicit NORMAL blend: a blend-less nested Container inside the filtered (ColorMatrix) camera makes Phaser 4 clone the
    // drawing context mid-frame and the whole scene behind it renders blank/dark (the "sled goes blank" bug)
    this.rig = this.add.container(0, 0).setBlendMode(Phaser.BlendModes.NORMAL);
    const sled = this.add.image(0, 0, 'sled.sled').setOrigin(PROP.sled.ox, PROP.sled.oy).setScale(1 / RES).setTint(focal);
    // rider pivots at the seat on the slats
    this.riderC = this.add.container(-12, -30);
    const rider = this.add.image(0, 0, tex.rider).setOrigin(-RIDER.x0 / RIDER.w, -RIDER.y0 / RIDER.h).setScale(0.92 / RES).setTint(focal);
    this.scarf = this.add.image(-20 * 0.92, -74 * 0.92, tex.scarf).setOrigin(0.02, 0.5).setScale(-0.92 / RES, 0.92 / RES).setTint(focal);
    this.riderC.add([this.scarf, rider]);
    this.rig.add([sled, this.riderC]);
    this.world.add(this.rig);
  }

  private buildFx(): void {
    const snow = lerpColor(this.pal.top, 0xffffff, 0.4);
    this.spray = this.add.particles(0, 0, 'dot', {
      speedX: { min: -140, max: -20 }, speedY: { min: -130, max: -40 }, scale: { start: 0.34, end: 0.06 },
      alpha: { start: 0.9, end: 0 }, lifespan: { min: 280, max: 560 }, gravityY: 380, tint: snow, emitting: false,
    });
    this.puff = this.add.particles(0, 0, 'dot', {
      speed: { min: 40, max: 170 }, angle: { min: 190, max: 350 }, scale: { start: 0.6, end: 0.1 },
      alpha: { start: 0.9, end: 0 }, lifespan: { min: 380, max: 720 }, gravityY: 260, tint: snow, emitting: false,
    });
    this.sparks = this.add.particles(0, 0, 'spark', {
      speed: { min: 60, max: 180 }, scale: { start: 0.55, end: 0 }, lifespan: { min: 350, max: 650 }, rotate: { min: 0, max: 180 },
      tint: FOCAL.gold, blendMode: 'ADD', emitting: false,
    });
    this.world.add([this.spray, this.puff, this.sparks]);
  }

  /** Low props on the near side of the hill (inside the snow body, never above the track). */
  private buildFrontProps(): void {
    const R = this.route;
    let seed = R.seed ^ 0x5bd1e995;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const front = lerpColor(this.ext, 0xffffff, 0.1);
    for (let x = R.minX + 300; x < R.len; x += 380 + rnd() * 520) {
      const y = R.y(x) + 170 + rnd() * 90;
      if (rnd() < 0.6) this.addProp('sled.bush', x, y, 0.9 + rnd() * 0.4, front, PROP.bush, rnd() < 0.5);
      else this.addProp('sled.fence', x, y, 0.8, front, PROP.fence);
    }
    for (let x = R.minX + 500; x < R.len + 400; x += 420 + rnd() * 600) {
      const y = R.y(x) + 340 + rnd() * 120;
      if (rnd() < 0.55) this.addProp('sled.fir', x, y, 0.65 + rnd() * 0.3, front, PROP.fir, rnd() < 0.5);
      else this.addProp('sled.bush', x, y, 1.3 + rnd() * 0.4, front, PROP.bush, rnd() < 0.5);
    }
    this.addProp('sled.reeds', R.pondA - 10, R.y(R.pondA) + 40, 0.9, front, PROP.reeds);
    this.addProp('sled.reeds', R.pondB + 20, R.y(R.pondB) + 50, 1.1, front, PROP.reeds, true);
  }

  private buildFlakes(): void {
    const tint = PALETTES[this.ph].snowTint;
    for (let i = 0; i < 28; i++) {
      const f = this.add.image(0, 0, 'dot').setTint(tint).setAlpha(0.5 + Math.random() * 0.4).setScale(0.1 + Math.random() * 0.16);
      f.setData('vy', 25 + Math.random() * 45);
      f.setPosition(Math.random() * W, Math.random() * H); // re-seated in world space on the first frame
      f.setData('fresh', true);
      this.world.add(f);
      this.flakes.push(f);
    }
  }

  private buildHud(): void {
    const x = this.rows.right - 104, y = this.rows.top + 38;
    const c = this.add.container(x, y).setDepth(2000).setBlendMode(Phaser.BlendModes.NORMAL);
    const g = this.add.graphics();
    g.fillStyle(FOCAL.ink, 0.55);
    g.fillRoundedRect(-104, -38, 208, 76, 38);
    this.hudStar = this.add.image(-62, 0, 'star').setTint(FOCAL.gold).setScale(0.62);
    this.hudText = this.add.text(-32, 1, `0/${this.route.stars.length}`, {
      fontFamily: FONT_UI, fontSize: '32px', color: hex(FOCAL.snow), fontStyle: 'bold',
    }).setOrigin(0, 0.5);
    c.add([g, this.hudStar, this.hudText]);
    this.hudPos = { x: x - 62, y };
    for (let i = 0; i < 5; i++) this.flyStars.push(this.add.image(0, 0, 'star').setTint(FOCAL.gold).setDepth(2001).setVisible(false));
    // progress: a thin track at the bottom with a tiny sled
    const py = this.rows.bottom - 6, x0 = W / 2 - 170, x1 = W / 2 + 170;
    this.prog = { x0, x1, y: py };
    const pg = this.add.graphics().setDepth(2000);
    pg.fillStyle(FOCAL.ink, 0.35);
    pg.fillRoundedRect(x0 - 14, py - 9, x1 - x0 + 28, 18, 9);
    pg.fillStyle(FOCAL.snow, 0.55);
    pg.fillRoundedRect(x0, py - 2, x1 - x0, 4, 2);
    this.add.image(x1, py - 2, 'sled.flag').setOrigin(PROP.flag.ox, PROP.flag.oy).setScale(0.32 / RES).setDepth(2000);
    this.progDot = this.add.image(x0, py + 3, 'sled.sled').setOrigin(PROP.sled.ox, PROP.sled.oy).setScale(0.26 / RES).setDepth(2001);
  }

  // ════════════════════════════ frame ════════════════════════════

  private tick(dt: number): void {
    if (this.state === 'menu') { this.expose(); return; }
    this.gt += dt;
    const rd = this.rider;

    if (this.state === 'intro' && this.gt > 1.0) {
      this.state = 'ride';
      rd.start(150);
      this.sfx('jingle', { volume: 0.25 });
      this.sfx('whoosh', { volume: 0.2, pitch: 0.9 });
    }

    // fixed-step physics
    this.acc += dt;
    let steps = 0;
    while (this.acc >= PHYS.DT && steps < 16) {
      this.acc -= PHYS.DT;
      steps++;
      const hop = this.tapQueued;
      this.tapQueued = false;
      const ev = rd.step(PHYS.DT, { hop, hold: this.holding && this.state === 'ride' });
      this.onEvents(ev);
      this.springs(PHYS.DT);
    }
    if (steps >= 16) this.acc = 0;

    this.updateRig(dt);
    this.updateCamera(dt);
    this.applyCamera(dt);
    this.updateStars();
    this.updateFx(dt);
    this.updateHints();
    this.updateProgress();
    if (this.state === 'end' && this.endAt && this.gt >= this.endAt) { this.endAt = 0; this.finish(); }
    this.expose();
  }

  private onEvents(ev: StepEvents): void {
    const rd = this.rider;
    if (ev.queued) { this.squashA = -0.08; this.sfx('tap', { volume: 0.15, pitch: 1.3 }); }
    if (ev.hopped) {
      this.sfx('whoosh', { volume: ev.kicked ? 0.3 : 0.22, pitch: ev.kicked ? 1.25 : 1.05 });
      this.spray.emitParticleAt(rd.x - 30, rd.y - 4, ev.kicked ? 10 : 6);
      this.squashV = 2.4;
      if (ev.kicked) this.sfx('sparkle', { volume: 0.18 });
    }
    if (ev.launched) this.sfx('whoosh', { volume: 0.14, pitch: 1.15 });
    if (ev.landed) {
      const l = ev.landed;
      if (l.air > 0.18) {
        const n = Math.min(16, 4 + Math.round(l.air * 10));
        this.puff.emitParticleAt(rd.x, rd.y - 4, n);
        this.sfx('crunch', { volume: Math.min(0.32, 0.12 + l.air * 0.15), pitch: 0.9 + Math.random() * 0.2 });
        this.squashA = -Math.min(0.12, 0.03 + l.impact / 4000);
        if (l.mismatch > 0.28) {
          // awkward landing: never a crash, just a wobbly giggle
          this.wobV += (Math.random() < 0.5 ? -1 : 1) * (90 + l.mismatch * 120);
          this.sfx('thud', { volume: 0.12 });
        }
      }
    }
    if (ev.stopped && this.state === 'ride') {
      this.state = 'end';
      this.endAt = this.gt + 0.45;
      this.setHint('');
    }
  }

  /** wobble spring (degrees) + landing squash spring, stepped at the fixed physics rate (stable at any frame rate) */
  private springs(dt: number): void {
    this.wobV += (-170 * this.wobA - 9 * this.wobV) * dt;
    this.wobA = Phaser.Math.Clamp(this.wobA + this.wobV * dt, -25, 25);
    this.squashV += (-260 * this.squashA - 14 * this.squashV) * dt;
    this.squashA = Phaser.Math.Clamp(this.squashA + this.squashV * dt, -0.15, 0.15);
  }

  private updateRig(dt: number): void {
    const rd = this.rider;
    this.rig.setPosition(rd.x, rd.y);
    this.rig.setRotation(rd.angle + Phaser.Math.DegToRad(this.wobA));
    this.rig.setScale(1 - this.squashA * 0.5, 1 + this.squashA);
    // rider lean: back while braking, tucked forward while gliding, crouched with a pop queued
    const target = rd.braking ? -0.2 : rd.gliding ? 0.16 : rd.queued !== null ? 0.1 : 0;
    this.lean += (target - this.lean) * Math.min(1, dt * 8);
    this.riderC.setRotation(this.lean);
    this.riderC.setScale(1, rd.gliding || rd.queued !== null ? 0.94 : 1);
    // scarf flutters with speed
    const sp = rd.speed;
    this.scarf.setRotation(-0.15 - Math.min(0.35, sp / 1800) + Math.sin(this.gt * (10 + sp / 40)) * 0.12);
    // shadow on the snow while airborne
    if (!rd.onGround) {
      const gy = this.route.y(rd.x);
      const h = gy - rd.y;
      this.shadow.setPosition(rd.x, gy + 2).setAlpha(Math.max(0, 0.45 - h / 500)).setDisplaySize(150 * (1 - Math.min(0.5, h / 600)), 16);
    } else this.shadow.setAlpha(0);
  }

  private updateCamera(dt: number): void {
    const R = this.route, rd = this.rider;
    const endK = Phaser.Math.Clamp((rd.x - R.len) / (R.stopX - R.len), 0, 1);
    this.camX = rd.x - W * Phaser.Math.Linear(SX, SX_END, endK);
    let ty = R.y(rd.x) - H * SY;
    const top = rd.y - PHYS.CENTER - H * 0.36; // keep the rider below the hint line when flying high
    if (top < ty) ty = top;
    this.camY += (ty - this.camY) * (1 - Math.exp(-dt * 5));
  }

  private applyCamera(_dt: number): void {
    const cx = Math.round(this.camX), cy = Math.round(this.camY);
    this.world.setPosition(-cx, -cy);
    const p = Phaser.Math.Clamp(this.rider.x / this.route.stopX, 0, 1);
    const air = Phaser.Math.Clamp(this.route.y(this.rider.x) - H * SY - this.camY, 0, 400) || 0; // camera lifted for a jump
    for (const L of this.layers) {
      const y = L.y0 - p * L.rise + air * L.factor * 0.5;
      const tx = this.camX * L.factor;
      L.tile.setY(y).setTilePosition(tx, 0);
      L.fill.setY(y + L.tile.height - 4);
      L.win?.setY(y).setTilePosition(tx, 0);
      L.glow?.setY(y).setTilePosition(tx, 0);
      L.mist?.setY(y + LAYER_CFG[this.layers.indexOf(L)].base - 70);
    }
    this.updateChunks();
    const x0 = this.camX - 320, x1 = this.camX + W + 320;
    for (const pr of this.props) pr.obj.setVisible(pr.x1 > x0 && pr.x0 < x1);
  }

  private updateStars(): void {
    const rd = this.rider;
    const cx = rd.x, cy = rd.y - PHYS.CENTER;
    const x0 = this.camX - 80, x1 = this.camX + W + 80;
    for (const s of this.stars) {
      if (s.got) continue;
      const vis = s.x > x0 && s.x < x1;
      s.img.setVisible(vis);
      s.glow.setVisible(vis);
      if (!vis) continue;
      const bob = Math.sin(this.gt * 2.6 + s.ph) * 5;
      s.img.setY(s.y + bob).setAngle(Math.sin(this.gt * 1.7 + s.ph) * 10);
      s.glow.setY(s.y + bob).setAlpha(0.45 + 0.15 * Math.sin(this.gt * 3 + s.ph));
      if (this.state === 'ride' && Math.hypot(s.x - cx, s.y - cy) < PHYS.PICK_R) this.collect(s);
    }
  }

  private collect(s: StarObj): void {
    s.got = true;
    s.img.setVisible(false);
    s.glow.setVisible(false);
    this.got++;
    this.combo = this.gt - this.lastStarT < 0.9 ? this.combo + 1 : 0;
    this.lastStarT = this.gt;
    this.sfx('star', { volume: 0.24, pitch: 1 + Math.min(8, this.combo) * 0.07 });
    this.sparks.emitParticleAt(s.x, s.y, 8);
    // a little star flies up into the counter
    const f = this.flyStars.find((i) => !i.visible);
    if (f) {
      f.setPosition(s.x - this.camX, s.y - this.camY).setScale(0.62).setVisible(true).setAlpha(1);
      this.tweens.add({
        targets: f, x: this.hudPos.x, y: this.hudPos.y, scale: 0.5, duration: 520, ease: 'Cubic.easeIn',
        onComplete: () => { f.setVisible(false); this.hudText.setText(`${this.got}/${this.route.stars.length}`); this.juice.pop(this.hudStar, 0.35); },
      });
    } else this.hudText.setText(`${this.got}/${this.route.stars.length}`);
  }

  private updateFx(dt: number): void {
    const rd = this.rider;
    this.sndT -= dt;
    if (rd.onGround && rd.started && !rd.stopped) {
      const sp = rd.v;
      if (rd.braking) {
        if (Math.random() < dt * 40) this.spray.emitParticleAt(rd.x + 50, rd.y - 2, 2);
        if (this.sndT <= 0) { this.sfx('scrape', { volume: 0.12, pitch: 1.2 }); this.sndT = 0.28; }
      } else if (sp > 230 && Math.random() < dt * (sp / 30)) {
        this.spray.emitParticleAt(rd.x - 70, rd.y - 2, 1);
      }
      if (!rd.braking && this.sndT <= 0 && sp > 260) { this.sfx('hiss', { volume: 0.05, pitch: 1.3 + sp / 2000 }); this.sndT = 0.55; }
    }
    // world-space flakes stream past as the camera rushes on
    const left = this.camX - 30, right = this.camX + W + 30;
    for (const f of this.flakes) {
      if (f.getData('fresh')) { f.setPosition(this.camX + f.x, this.camY + f.y); f.setData('fresh', false); }
      f.y += (f.getData('vy') as number) * dt;
      f.x += Math.sin(this.gt + f.y * 0.01) * 12 * dt;
      if (f.x < left || f.y > this.camY + H + 20 || f.y < this.camY - 40) {
        f.setPosition(right + Math.random() * 160, this.camY + Math.random() * H);
      }
    }
  }

  private updateHints(): void {
    const rd = this.rider, R = this.route;
    const t = this.gt - this.hintAt;
    const show = (key: string, stage: number) => { this.setHint(this.tt(key)); this.hintAt = this.gt; this.hintStage = stage; };
    if (this.state !== 'ride') return;
    const nk = nextKicker(R, rd.x);
    if (this.hintStage < 7 && rd.x > R.len - 700) { show('pond', 7); return; }
    if (this.hintStage === 0 && t > 2.2) show('hop', 1);
    else if (this.hintStage === 1 && t > 4.5) { this.setHint(''); this.hintStage = 2; }
    else if (this.hintStage === 2 && nk && nk.start - rd.x < 650 && R.kickers.indexOf(nk) === 0) show('kicker', 3);
    else if (this.hintStage === 3 && t > 2.6) { this.setHint(''); this.hintStage = 4; }
    else if (this.hintStage === 4 && R.kickers.length > 1 && rd.x > R.kickers[1].end + 300 && rd.x < R.len - 3000) show('brake', 5);
    else if (this.hintStage === 5 && t > 3.6) { this.setHint(''); this.hintStage = 6; }
    else if (this.hintStage === 7 && t > 3.2) { this.setHint(''); this.hintStage = 8; }
  }

  private updateProgress(): void {
    const p = Phaser.Math.Clamp(this.rider.x / this.route.stopX, 0, 1);
    this.progDot.setX(this.prog.x0 + (this.prog.x1 - this.prog.x0) * p);
  }

  // ════════════════════════════ the end ════════════════════════════

  private finish(): void {
    const rd = this.rider, R = this.route;
    // the kid hops off and cheers
    this.riderC.setVisible(false);
    const scale = 0.42;
    const kid = createKid(this, rd.x - 12, rd.y - 30, { scale });
    kid.setBlendMode(Phaser.BlendModes.NORMAL); // see buildRig
    this.world.add(kid);
    const tx = rd.x + 115;
    this.sfx('whoosh', { volume: 0.15, pitch: 1.3 });
    this.juice.arcTo(kid, tx, R.y(tx) + 6, 90, 520, () => {
      this.sfx('snowstep', { volume: 0.25 });
      this.puff.emitParticleAt(tx, R.y(tx), 8);
      kid.cheer();
      this.sfx('magic', { volume: 0.35 });
      this.time.delayedCall(250, () => this.sfx('jingle', { volume: 0.25 }));
      const sx = tx - this.camX, sy = R.y(tx) - this.camY - 170;
      this.juice.sparkle(sx, sy, FOCAL.gold, 12);
      this.juice.floatText(sx, sy - 30, this.tt('cheer'), FOCAL.snow);
      this.time.delayedCall(1400, () => {
        this.state = 'done';
        const total = R.stars.length;
        const prev = (store.chore('sled').state ?? {}) as Record<string, unknown>; // keep the downhill progress (dh)
        this.complete({ quality: qualityOf(this.got, total) }, { ...prev, got: this.got, total, day: dayKey() });
        this.time.delayedCall(700, () => this.showTally());
      });
    });
  }

  /**
   * ← (and the system back, src/core/back.ts) steps back one screen: downhill ride / result → the track grid or the
   * picker (Downhill.back), the classic ride / its result → the picker, the picker → home. Leaving from the picker
   * pays this visit's best mode quality through complete() once (stars once per day, only an improvement pays).
   */
  protected exitToHub(): void {
    if (this.paid) { super.exitToHub(); return; }
    if (this.dh) { this.dh.back(); return; }
    if (this.state !== 'menu') { this.scene.restart({ sledMenu: 1, sledQ: this.sessQ } satisfies SledData); return; }
    if (this.sessQ > 0) {
      this.paid = true;
      this.menu?.destroy();
      this.menu = undefined;
      this.menuPos = null;
      this.state = 'done';
      this.complete({ quality: this.sessQ });
      return;
    }
    super.exitToHub();
  }

  private showTally(): void {
    const y = H / 2 - 300;
    const c = this.add.container(W / 2, y).setDepth(3002).setAlpha(0).setBlendMode(Phaser.BlendModes.NORMAL);
    const txt = this.add.text(22, 1, this.tt('tally', { got: this.got, total: this.route.stars.length }), {
      fontFamily: FONT_UI, fontSize: '32px', color: hex(FOCAL.snow), fontStyle: 'bold',
    }).setOrigin(0.5);
    const w = txt.width + 110;
    const g = this.add.graphics();
    g.fillStyle(FOCAL.ink, 0.72);
    g.fillRoundedRect(-w / 2, -36, w, 72, 36);
    const icon = this.add.image(-w / 2 + 44, 0, 'star').setScale(0.55).setTint(FOCAL.gold);
    c.add([g, icon, txt]);
    this.tweens.add({ targets: c, alpha: 1, y: y - 10, duration: 380, ease: 'Back.easeOut' });
  }

  // ════════════════════════════ tests ════════════════════════════

  private expose(): void {
    const rd = this.rider, R = this.route;
    const nk = nextKicker(R, rd.x);
    (window as unknown as { __sled?: unknown }).__sled = {
      state: this.state,
      x: Math.round(rd.x),
      y: Math.round(rd.y),
      speed: Math.round(rd.speed),
      airborne: !rd.onGround,
      braking: rd.braking,
      starsGot: this.got,
      starsTotal: R.stars.length,
      done: this.state === 'done',
      nextKicker: nk ? nk.lip : null,
      nextKickerStart: nk ? nk.start : null,
      len: R.len,
      stopX: R.stopX,
      gt: Math.round(this.gt * 100) / 100,
      phase: this.ph,
      H,
      mode: 'normal',
      menu: this.state === 'menu' ? this.menuPos : null,
    };
  }
}
