import { addSnowStreaks, applyCinematicLook } from '../../core/look';
import Phaser from 'phaser';
import { ChoreScene } from '../../core/ChoreScene';
import { store } from '../../core/save';
import { dayKey, phase as clockPhase, type DayPhase } from '../../core/clock';
import { FOCAL, FONT_ROUND, FONT_UI, H, PALETTES, W, hex, lerpColor } from '../../core/style';
import { createKid, preloadKid, type Kid } from '../../kid';
import { EXTERIOR_TINT } from '../../scenes/hub/paint';
import { groundTint } from '../../scenes/hub/yard';
import { addBackdrop, addGroundSnow, addSnow } from '../../world';
import { BG_RES, ICICLE_X, MERLONS, RES, SIZE, bakeAll } from './art';
import {
  ROUND_BALLS, Z, aimFromPull, clamp, depthAt, flightAt, flightMs, groundAt, inRect, lerp, liftFor, makeProj, pullFor,
  qualityOf, rng, seedOf, zAtY, type Aim, type AimCfg, type Flight, type Proj, type Rect,
} from './geom';
import { SLED, bakeModeArt } from './modeArt';
import {
  DIFF, LEVELS, POINTS, POWERS, SLED_SPEED, WIND_MAX, endlessQuality, flakesOf, levelQuality, multOf, readProgress, waveCfg, waveNeed,
  type Diff, type LevelDef, type Mode, type PlayCfg, type Power, type Progress, type Spawn, type Tag,
} from './modes';
import { levelGrid, levelIntro, modePicker, resultCard, type UiMap } from './menu';

type Img = Phaser.GameObjects.Image;
type Txt = Phaser.GameObjects.Text;
type Kind = 'kid' | 'crow' | 'can' | 'icicle' | 'snowman' | 'sled' | 'power';
type Ctr = Phaser.GameObjects.Container;
type TState = 'hidden' | 'up' | 'busy' | 'gone';

interface Target {
  id: string;
  kind: Kind;
  z: number;
  state: TState;
  /** game time (ms) at which an 'up' target leaves on its own (Infinity = stays) */
  until: number;
  box(): Rect;
  hit(x: number, y: number): void;
  leave(): void;
  /** modes: what a hit counts as (default = kind) */
  tag?: Tag;
  /** the little sister — don't hit her */
  friend?: boolean;
  show?: (...a: number[]) => void;
  hide?: () => void;
  regrow?: () => void;
}

interface Flying {
  img: Img;
  f: Flight;
  start: number;
  dur: number;
  spin: number;
  over: boolean;
  /** kids' harmless return throws never score */
  friendly?: boolean;
  /** modes: throw group (a triple shot is one throw), giant ball, sideways wind drift (px) */
  g?: number;
  giant?: boolean;
  wx?: number;
}

type Surface = { kind: 'target'; t: Target } | { kind: 'surface'; z: number; depth: number; ground: boolean } | { kind: 'over' };

/** Ball sprite scale at depth Z=1 (64-px texture → 56 game units). */
const BALL_K = 0.875 / RES;
const HAND_K = 0.875;
const PILE_SLOTS = 10;
const D = {
  firs: 1, fence: 25, kids: 24, mitts: 25.5, fenceCrow: 26, lamp: 34, shed: 38.5, icicle: 38.7, shedCrow: 39.2,
  picket: 47.5, can: 47.7, picketCrow: 47.9, snowman: 59, drift: 59.5, kid: 79, fort: 80, pile: 81, dots: 88, hand: 86, fly: 90,
  snowFg: 95, hud: 2000,
} as const;

export default class SnowballScene extends ChoreScene {
  constructor() { super('snowball'); }

  // layout
  private P!: Proj;
  private ph: DayPhase = 'day';
  private ext = 0xffffff;
  private fenceBase = 0;
  private fenceTop = 0;
  private shedX = 0;
  private shedTop = 0;
  private shedBase = 0;
  private picketX = 0;
  private picketBase = 0;
  private nearBase = 0;
  private driftX = 0;
  private fortTop = 0;
  private hand = { x: W / 2, y: 0 };
  private pileTouch = { x: W / 2, y: 0 };
  private aimCfg!: AimCfg;
  private surfaces: { r: Rect; z: number; depth: number }[] = [];

  // state
  private state: 'menu' | 'play' | 'ending' | 'done' = 'menu';
  private throws = 0;
  private hits = 0;
  private combo = 0;
  private bestCombo = 0;
  private packed = false;
  private everPacked = false;
  private down: { x: number; y: number; maxPull: number } | null = null;
  private aim: Aim | null = null;
  private armed = false;
  private hintStage = 0;
  private rand: () => number = Math.random;
  private nextSpawn = 0;
  private nextCan = 0;
  /** game time (ms): sum of frame deltas, same clock as tweens/timers (time.now follows the wall clock) */
  private gt = 0;

  // objects
  private kid?: Kid;
  private handBall!: Img;
  private pile: Img[] = [];
  private dots: Img[] = [];
  private ring!: Img;
  private flyPool: Img[] = [];
  /** Ground shadow per flyPool ball (same index): shows the throw's track on bright snow. */
  private flyShadows: Img[] = [];
  private flying: Flying[] = [];
  private splats: Img[] = [];
  private splatIdx = 0;
  private texts: Txt[] = [];
  private textIdx = 0;
  private puffFx!: Phaser.GameObjects.Particles.ParticleEmitter;
  private featherFx!: Phaser.GameObjects.Particles.ParticleEmitter;
  private sparkFx!: Phaser.GameObjects.Particles.ParticleEmitter;
  private hudBalls!: Txt;
  private hudHits!: Txt;
  private targets: Target[] = [];
  private kidsT: (Target & { x: number })[] = [];
  private crowsT: (Target & { perch: number })[] = [];
  private cansT: (Target & { post: number })[] = [];
  private snowmanT?: Target;
  private iciclesT: Target[] = [];
  private sledT?: Target;
  private fastCrowT?: Target & { perch: number };
  private powerT?: Target & { power: Power };

  // modes (Levels / Endless) — see modes.ts
  private mode: Mode = 'normal';
  private diff: Diff = 'normal';
  private prog!: Progress;
  private cfg: PlayCfg | null = null;
  private level = -1;
  private need = 0;
  private got = 0;
  private ballLimit = ROUND_BALLS;
  private levelEnd = 0;
  private result: '' | 'win' | 'time' | 'balls' | 'friend' = '';
  private score = 0;
  private hearts = 3;
  private missStreak = 0;
  private wave = 0;
  private waveHits = 0;
  private windBase = 0;
  private wind = 0;
  private giantLeft = 0;
  private tripleLeft = 0;
  private slowLeft = 0;
  private sessQ = 0;
  private paid = false;
  /** Which menu is up (for ← : grid → picker → hub). */
  private screen: 'picker' | 'grid' | 'other' = 'other';
  private fast = false;
  private groupSeq = 0;
  private groups = new Map<number, { left: number; hit: boolean; friend: boolean }>();
  private menu?: Ctr;
  private ui: UiMap = {};
  private nextIcicle = 0;
  private lastSec = -1;
  private hudBox!: Ctr;
  private mh!: {
    box: Ctr; icon: Img; main: Txt; subBox: Ctr; sub: Txt; hearts: Img[]; mult: Txt; wind: Ctr; warrow: Ctr;
    slow: Phaser.GameObjects.Rectangle; pw: Ctr; pwIcon: Img; pwN: Txt;
  };

  preload(): void {
    preloadKid(this);
  }

  protected build(): void {
    this.resetState();
    bakeAll(this);
    bakeModeArt(this);
    this.tweens.timeScale = 1;
    this.time.timeScale = 1;
    const data = (this.scene.settings.data ?? {}) as { mode?: Mode; level?: number; diff?: Diff; sessQ?: number };
    this.fast = new URLSearchParams(location.search).get('sbFast') === '1';
    this.prog = readProgress(store.chore('snowball').state);
    this.diff = data.diff ?? this.prog.diff;
    this.sessQ = data.sessQ ?? 0;
    // Phaser keeps the last start data when a scene is started without any (the hub does that): forget it, so
    // opening the chore again always lands on the mode picker, never inside the last level / endless run.
    this.scene.settings.data = {};
    this.layout();
    this.ph = clockPhase();
    this.ext = EXTERIOR_TINT[this.ph];
    this.rand = rng(seedOf(`snowball:${dayKey()}`));

    const hz = clamp((H - this.fenceTop + 20) / 0.78 / H, 0.45, 1);
    addBackdrop(this, { kind: 'outdoor', horizon: hz });
    addGroundSnow(this, this.fenceBase - 4, { depth: -60, tint: groundTint(this.ph) });
    addSnow(this, { density: 0.4, depth: D.snowFg });
    addSnowStreaks(this);
    applyCinematicLook(this);

    this.buildYard();
    this.buildFort();
    this.buildPools();
    this.buildTargets();
    this.makeCrow(2, true);
    this.makeSled();
    this.makePower();
    this.buildHud();
    this.buildModeHud();

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.onDown(p));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.onMove(p));
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => this.onUp(p));
    const onUpdate = (_t: number, dt: number) => {
      const d = Math.min(dt, 100);
      this.gt += this.slowLeft > 0 ? d * 0.5 : d;
      this.tick(this.gt);
      if (this.mode !== 'normal') this.tickMode(d);
    };
    this.events.on('update', onUpdate);
    this.events.once('shutdown', () => { this.events.off('update', onUpdate); this.tweens.timeScale = 1; this.time.timeScale = 1; });
    this.time.addEvent({ delay: 350, loop: true, callback: () => (this.mode === 'normal' ? this.direct() : this.directMode()) });

    this.exposeDebug();
    if (data.mode === 'levels' && data.level !== undefined) this.startLevel(data.level);
    else if (data.mode === 'levels') this.showGrid();
    else if (data.mode === 'endless') this.startEndless();
    else this.showPicker();
  }

  /** «Обычная»: the original 20-ball round, exactly as before. */
  private startNormal(): void {
    this.closeMenu();
    this.mode = 'normal';
    this.state = 'play';
    this.hudBox.setVisible(true);
    this.nextSpawn = this.gt + 1400;
    this.nextCan = this.gt + 3000;
    this.setHint(this.tt('pack'));
  }

  private resetState(): void {
    Object.assign(this, {
      state: 'menu', gt: 0, throws: 0, hits: 0, combo: 0, bestCombo: 0, packed: false, everPacked: false, down: null, aim: null,
      armed: false, hintStage: 0, pile: [], dots: [], flyPool: [], flyShadows: [], flying: [], splats: [], splatIdx: 0, texts: [], textIdx: 0,
      targets: [], kidsT: [], crowsT: [], cansT: [], snowmanT: undefined, kid: undefined, surfaces: [],
      iciclesT: [], sledT: undefined, fastCrowT: undefined, powerT: undefined, mode: 'normal', cfg: null, level: -1, need: 0, got: 0,
      ballLimit: ROUND_BALLS, levelEnd: 0, result: '', score: 0, hearts: 3, missStreak: 0, wave: 0, waveHits: 0, windBase: 0, wind: 0,
      giantLeft: 0, tripleLeft: 0, slowLeft: 0, paid: false, groupSeq: 0, groups: new Map(), menu: undefined, ui: {}, nextIcicle: 0, lastSec: -1,
    });
  }

  // ════════════════════════════════════ layout ════════════════════════════════════

  private layout(): void {
    const P = (this.P = makeProj(H));
    this.fenceBase = Math.round(groundAt(P, Z.fence));
    this.fenceTop = this.fenceBase - SIZE.fence.boardH;
    this.shedBase = Math.round(groundAt(P, Z.shed));
    this.shedX = W - SIZE.shed.w + 14;
    this.shedTop = this.shedBase - SIZE.shed.base;
    this.picketBase = Math.round(groundAt(P, Z.picket));
    this.picketX = 64;
    this.nearBase = Math.round(groundAt(P, Z.near));
    this.fortTop = H - SIZE.fort.h + SIZE.fort.top;
    this.hand = { x: W / 2, y: this.fortTop - 150 };
    this.pileTouch = { x: W / 2, y: this.fortTop - 56 };
    this.aimCfg = {
      handX: this.hand.x, handY: this.hand.y,
      yNear: Math.round(groundAt(P, 1.22)), yFar: this.fenceTop - 150,
      minPull: 26, maxPull: 210, gainX: 1.9,
    };
  }

  private tintFar(k: number): number { return lerpColor(this.ext, PALETTES[this.ph].layers[1], k); }

  private buildYard(): void {
    const img = (x: number, y: number, key: string, depth: number, tint: number, ox = 0, oy = 0) =>
      this.add.image(x, y, key).setOrigin(ox, oy).setScale(1 / RES).setDepth(depth).setTint(tint);

    // firs beyond the neighbour's fence
    const firTint = this.tintFar(0.42);
    for (const [x, s] of [[24, 1.05], [168, 0.8], [300, 1.2], [470, 0.95], [620, 1.25]] as const) {
      img(x, this.fenceBase - 20, 'snowball.fir', D.firs, firTint, 0.5, 1).setScale(s / RES);
    }
    // a big fir in the near-left corner frames the yard
    const nfZ = 1.5;
    img(-26, Math.round(groundAt(this.P, nfZ)) + 4, 'snowball.fir', depthAt(nfZ), lerpColor(this.ext, 0xdde6f0, 0.1), 0.5, 1).setScale(1.5 / RES);
    // neighbour's board fence
    img(0, this.fenceBase - SIZE.fence.base, 'snowball.fence', D.fence, this.tintFar(0.26)).setScale(1 / BG_RES);
    this.surfaces.push({ r: { x: 0, y: this.fenceTop - 6, w: W, h: SIZE.fence.boardH + 6 }, z: Z.fence, depth: D.fence });

    // shed with icicles (right)
    img(this.shedX, this.shedTop, 'snowball.shed', D.shed, this.tintFar(0.16));
    this.surfaces.push({ r: { x: this.shedX + 6, y: this.shedTop + 20, w: SIZE.shed.w, h: SIZE.shed.base - 20 }, z: Z.shed, depth: D.shed });

    // street lamp (left)
    const lampBase = Math.round(groundAt(this.P, Z.lamp));
    const lx = 40;
    img(lx, lampBase, 'snowball.lamp', D.lamp, this.tintFar(0.2), 0.5, SIZE.lamp.base / SIZE.lamp.h);
    const glassY = lampBase - SIZE.lamp.base + SIZE.lamp.glassY;
    const glow = PALETTES[this.ph].windowGlow;
    const lit = glow > 0.5;
    this.add.image(lx, glassY, 'snowball.lampGlass').setScale(1 / RES).setDepth(D.lamp + 0.1)
      .setTint(lit ? 0xffffff : lerpColor(this.ext, 0xc8d2de, 0.5));
    if (lit) {
      const g1 = this.add.image(lx, glassY, 'glow').setTint(FOCAL.warmWindow).setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(D.lamp + 0.2).setScale(1.3).setAlpha(0.55 * glow);
      this.tweens.add({ targets: g1, alpha: 0.45 * glow, duration: 1800, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      this.add.image(lx + 8, lampBase, 'glow').setTint(FOCAL.warmWindow).setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(-55).setDisplaySize(220, 60).setAlpha(0.35 * glow);
    }
    this.surfaces.push({ r: { x: lx - 14, y: lampBase - SIZE.lamp.base, w: 28, h: SIZE.lamp.base }, z: Z.lamp, depth: D.lamp });

    // garden picket fence (middle)
    img(this.picketX, this.picketBase - SIZE.picket.base, 'snowball.picket', D.picket, this.tintFar(0.08));
    this.surfaces.push({ r: { x: this.picketX, y: this.picketBase - 80, w: SIZE.picket.w, h: 84 }, z: Z.picket, depth: D.picket });

    // near drift (snowman decoy hides behind it)
    this.driftX = Math.round(540 + this.rand() * 50);
    img(this.driftX, this.nearBase, 'snowball.drift', D.drift, this.ext, 0.5, SIZE.drift.base / SIZE.drift.h);
    this.surfaces.push({ r: { x: this.driftX - 110, y: this.nearBase - 80, w: 220, h: 82 }, z: Z.near, depth: D.drift });

    // a few soft blue shadow streaks on the yard for depth (shared dot texture, no extra Graphics)
    const sh = lerpColor(0x9fb3cf, this.ext, 0.2);
    for (const [x, y, w, h, a] of [
      [W * 0.5, this.fenceBase + 8, W * 1.2, 26, 0.35], [this.picketX + 190, this.picketBase + 6, 460, 26, 0.35],
      [W * 0.35, (this.picketBase + this.nearBase) / 2 + 20, 560, 30, 0.18], [this.driftX, this.nearBase + 4, 280, 26, 0.32],
      [W * 0.5, this.fortTop + 6, W * 1.3, 50, 0.32],
    ] as const) this.add.image(x, y, 'dot').setDisplaySize(w, h).setTint(sh).setAlpha(a).setDepth(-58);
  }

  private buildFort(): void {
    this.add.image(0, H - SIZE.fort.h, 'snowball.fort').setOrigin(0).setScale(1 / BG_RES).setDepth(D.fort).setTint(this.ext);
    // the player's kid peeks from behind the wall on the left, facing the yard
    const scale = H < 1250 ? 0.56 : 0.62;
    const gapX = (MERLONS[0][1] + MERLONS[1][0]) / 2;
    this.kid = createKid(this, gapX, H - 150, { scale });
    this.kid.setDepth(D.kid);
    this.kid.lookAt(W);
    // the pile of ready snowballs in the middle gap
    const rows = [4, 3, 2, 1];
    let i = 0;
    rows.forEach((n, r) => {
      for (let k = 0; k < n; k++) {
        const x = W / 2 + (k - (n - 1) / 2) * 34;
        const y = this.fortTop - 12 - r * 28;
        const b = this.add.image(x, y, 'snowball.ball').setScale(0.6 / RES).setDepth(D.pile + r * 0.1 + i * 0.001).setTint(this.ext);
        this.pile.push(b);
        i++;
      }
    });
    this.pile.reverse(); // top first, so we take from the top
    this.handBall = this.add.image(this.hand.x, this.hand.y, 'snowball.ballFly').setScale(0).setDepth(D.hand).setTint(this.ext);
    // soft breathing glow on the pile until the first scoop
    const hintGlow = this.add.image(W / 2, this.fortTop - 50, 'glow').setScale(1.4).setAlpha(0).setDepth(D.pile - 0.5)
      .setBlendMode(Phaser.BlendModes.ADD).setTint(0xdfeaff);
    this.tweens.add({ targets: hintGlow, alpha: 0.5, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const stop = () => { if (this.everPacked) { this.tweens.killTweensOf(hintGlow); hintGlow.destroy(); this.events.off('update', stop); } };
    this.events.on('update', stop);
    this.events.once('shutdown', () => this.events.off('update', stop));
  }

  private buildPools(): void {
    for (let i = 0; i < 14; i++) this.dots.push(this.add.image(0, 0, 'snowball.aimDot').setDepth(D.dots).setVisible(false));
    this.ring = this.add.image(0, 0, 'snowball.ring').setDepth(D.dots).setVisible(false).setAlpha(0.9);
    this.tweens.add({ targets: this.ring, angle: 360, duration: 4000, repeat: -1 });
    for (let i = 0; i < 8; i++) {
      this.flyPool.push(this.add.image(0, 0, 'snowball.ballFly').setVisible(false).setDepth(D.fly).setTint(this.ext));
      this.flyShadows.push(this.add.image(0, 0, 'snowball.shadow').setVisible(false).setDepth(D.dots - 0.5));
    }
    for (let i = 0; i < 16; i++) this.splats.push(this.add.image(0, 0, 'snowball.splat').setVisible(false).setTint(this.ext));
    for (let i = 0; i < 9; i++) {
      this.texts.push(this.add.text(0, 0, '', {
        fontFamily: FONT_ROUND, fontSize: '40px', color: hex(FOCAL.gold), fontStyle: 'bold', stroke: hex(FOCAL.ink), strokeThickness: 6,
      }).setOrigin(0.5).setDepth(1001).setVisible(false));
    }
    const snowTint = lerpColor(FOCAL.snow, this.ext, 0.6);
    this.puffFx = this.add.particles(0, 0, 'dot', {
      speed: { min: 30, max: 120 }, scale: { start: 0.55, end: 0.08 }, alpha: { start: 0.95, end: 0 },
      lifespan: { min: 300, max: 600 }, gravityY: 160, tint: snowTint, emitting: false,
    }).setDepth(D.fly - 1);
    this.featherFx = this.add.particles(0, 0, 'dot', {
      speed: { min: 20, max: 80 }, scale: { start: 0.3, end: 0.12 }, alpha: { start: 1, end: 0 }, rotate: { min: 0, max: 360 },
      lifespan: { min: 600, max: 1000 }, gravityY: 50, tint: 0x3a3d46, emitting: false,
    }).setDepth(D.fly - 1);
    this.sparkFx = this.add.particles(0, 0, 'spark', {
      speed: { min: 60, max: 170 }, scale: { start: 0.55, end: 0 }, lifespan: { min: 350, max: 650 }, rotate: { min: 0, max: 180 },
      tint: FOCAL.gold, blendMode: 'ADD', emitting: false,
    }).setDepth(D.fly + 1);
  }

  private buildHud(): void {
    const x = this.rows.right - 118, y = this.rows.top + 38;
    const c = (this.hudBox = this.add.container(x, y).setDepth(D.hud).setVisible(false));
    const g = this.add.graphics();
    g.fillStyle(FOCAL.ink, 0.55);
    g.fillRoundedRect(-118, -38, 236, 76, 38);
    const ball = this.add.image(-80, 0, 'snowball.ball').setScale(0.6 / RES);
    const style = { fontFamily: FONT_UI, fontSize: '32px', color: hex(FOCAL.snow), fontStyle: 'bold' };
    this.hudBalls = this.add.text(-58, 1, String(ROUND_BALLS), style).setOrigin(0, 0.5);
    const tgt = this.add.image(26, 0, 'snowball.ring').setScale(0.28).setTint(FOCAL.gold);
    this.hudHits = this.add.text(48, 1, '0', { ...style, color: hex(FOCAL.gold) }).setOrigin(0, 0.5);
    c.add([g, ball, this.hudBalls, tgt, this.hudHits]);
  }

  private updateHud(popHits = false): void {
    this.hudBalls.setText(String(ROUND_BALLS - this.throws));
    this.hudHits.setText(String(this.hits));
    if (popHits) this.juice.pop(this.hudHits, 0.3);
  }

  // ════════════════════════════════════ targets ════════════════════════════════════

  private buildTargets(): void {
    const r = this.rand;
    // ── neighbour kids behind the fence: 3 of 4 slots, shuffled looks ──
    const slots = [118, 216, 314, 410];
    slots.splice(Math.floor(r() * slots.length), 1);
    const looks = [0, 1, 2].sort(() => r() - 0.5);
    slots.forEach((x, i) => this.makeKid(i, x, looks[i]));
    // ── crows: two birds that come and go ──
    for (let i = 0; i < 2; i++) this.makeCrow(i);
    // ── cans/buckets on the garden fence posts ──
    SIZE.posts.forEach((px, i) => this.makeCan(i, this.picketX + px));
    // first two cans are already there
    const first = [0, 1, 2, 3].sort(() => r() - 0.5).slice(0, 2);
    first.forEach((i) => this.showCan(this.cansT[i], false));
    // ── icicles on the shed eave ──
    ICICLE_X.forEach((ix, i) => this.makeIcicle(i, this.shedX + ix, 0.8 + r() * 0.4));
    // ── snowman decoy behind the near drift ──
    this.makeSnowman();
  }

  private addTarget<T extends Target>(t: T): T & Target {
    this.targets.push(t);
    return t;
  }

  private makeKid(i: number, x: number, look: number): void {
    const hiddenY = this.fenceTop + SIZE.kid.h + 6;
    const upY = this.fenceTop + 30;
    const c = this.add.container(x, hiddenY).setDepth(D.kids);
    const face = this.add.image(0, 0, `snowball.kid${look}`).setOrigin(0.5, 1).setScale(1 / RES).setTint(this.ext);
    const splat = this.add.image(0, 0, 'snowball.splat').setScale(0.3 / RES).setVisible(false).setTint(this.ext);
    const badge = this.add.image(0, -SIZE.kid.h - 16, 'snowball.heart').setScale(0.6).setVisible(false);
    c.add([face, splat, badge]);
    const mitts = this.add.image(x, this.fenceTop + 2, `snowball.mitt${look}`).setScale(1 / RES).setDepth(D.mitts).setTint(this.ext).setAlpha(0);
    let throwTimer: Phaser.Time.TimerEvent | undefined;
    const t = this.addTarget({
      id: `kid${i}`, kind: 'kid' as Kind, z: Z.fence, state: 'hidden' as TState, until: Infinity, x,
      box: () => ({ x: x - 44, y: c.y - SIZE.kid.h + 4, w: 88, h: Math.max(0, this.fenceTop + 6 - (c.y - SIZE.kid.h + 4)) }),
      hit: (hx: number, hy: number) => {
        t.state = 'busy';
        throwTimer?.remove(false);
        if (t.friend) {
          // the little sister: no giggle — a wobble, an "ow!" and she ducks
          splat.setPosition(clamp(hx - x, -26, 26), clamp(hy - c.y, -96, -30)).setVisible(true);
          this.tweens.killTweensOf(c);
          this.tweens.add({ targets: c, angle: { from: 10, to: 0 }, duration: 600, ease: 'Elastic.easeOut' });
          this.bubble(x, this.fenceTop - SIZE.kid.h + 10, this.tt('m.ouch'));
          this.time.delayedCall(700, () => t.leave());
          return;
        }
        face.setTexture(`snowball.kid${look}g`);
        splat.setPosition(clamp(hx - x, -26, 26), clamp(hy - c.y, -96, -30)).setVisible(true).setAngle(this.rand() * 360);
        this.tweens.killTweensOf(c);
        this.tweens.add({ targets: c, angle: { from: -6, to: 0 }, duration: 500, ease: 'Elastic.easeOut' });
        this.bubble(x, this.fenceTop - SIZE.kid.h + 10, this.tt(this.rand() < 0.5 ? 'giggle' : 'giggle2'));
        this.sfx('giggle', { volume: 0.5, pitch: 1.35 });
        this.time.delayedCall(140, () => this.sfx('pop', { volume: 0.4, pitch: 1.6 }));
        this.time.delayedCall(800, () => t.leave());
      },
      leave: () => {
        throwTimer?.remove(false);
        t.state = 'busy';
        this.tweens.killTweensOf(c);
        this.tweens.add({ targets: mitts, alpha: 0, duration: 160 });
        this.tweens.add({
          targets: c, y: hiddenY, angle: 0, duration: 260, ease: 'Sine.easeIn',
          onComplete: () => {
            t.state = 'hidden'; t.friend = false; face.setTexture(`snowball.kid${look}`); splat.setVisible(false);
            this.tweens.killTweensOf(badge); badge.setVisible(false);
          },
        });
      },
    });
    const show = (ms: number, friend = 0) => {
      t.state = 'up';
      t.until = this.gt + ms;
      t.friend = friend > 0;
      this.tweens.killTweensOf(c);
      this.tweens.add({ targets: c, y: upY, duration: 320, ease: 'Back.easeOut' });
      this.tweens.add({ targets: mitts, alpha: 1, duration: 200, delay: 120 });
      if (t.friend) {
        this.tweens.killTweensOf(badge);
        badge.setVisible(true).setScale(0.6);
        this.tweens.add({ targets: badge, scale: 0.75, duration: 420, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
        return;
      }
      if (this.rand() < 0.45) throwTimer = this.time.delayedCall(Math.min(900, ms * 0.4), () => { if (t.state === 'up') this.throwBack(x, upY - 50); });
    };
    (t as unknown as { show: (ms: number) => void }).show = show;
    this.kidsT.push(t);
  }

  private perches(): { x: number; y: number; z: number; depth: number; s: number; flip: boolean }[] {
    const roofY = this.shedTop + SIZE.shed.eave - 56;
    const railY = this.picketBase - 66;
    return [
      { x: 140, y: this.fenceTop - 2, z: Z.fence, depth: D.fenceCrow, s: 0.72, flip: false },
      { x: 250, y: this.fenceTop - 2, z: Z.fence, depth: D.fenceCrow, s: 0.72, flip: true },
      { x: 352, y: this.fenceTop - 2, z: Z.fence, depth: D.fenceCrow, s: 0.72, flip: false },
      { x: this.shedX + 70, y: roofY, z: Z.shed, depth: D.shedCrow, s: 0.82, flip: false },
      { x: this.shedX + 190, y: roofY, z: Z.shed, depth: D.shedCrow, s: 0.82, flip: true },
      { x: this.picketX + 190, y: railY, z: Z.picket, depth: D.picketCrow, s: 0.95, flip: true },
    ];
  }

  private makeCrow(i: number, fast = false): void {
    const TEX = fast ? 'snowball.crowM' : 'snowball.crow', TEXF = fast ? 'snowball.crowFlyM' : 'snowball.crowFly';
    let hops = 0;
    const img = this.add.image(-100, -100, TEX).setOrigin(0.5, 1).setScale(0.8 / RES).setTint(this.ext).setVisible(false);
    let s = 0.8;
    let bob: Phaser.Tweens.Tween | undefined;
    const flyOff = (indignant: boolean) => {
      bob?.remove(); bob = undefined;
      t.state = 'busy';
      img.setTexture(TEXF);
      const dir = img.x < W / 2 ? -1 : 1;
      const tx = dir < 0 ? -80 : W + 80;
      const ty = indignant ? img.y - 260 : img.y - 180;
      this.tweens.killTweensOf(img);
      this.tweens.add({ targets: img, scaleY: { from: (s * 0.75) / RES, to: (s * 1.05) / RES }, duration: indignant ? 90 : 140, yoyo: true, repeat: 8 });
      this.tweens.add({
        targets: img, x: indignant ? img.x + dir * 60 : tx, y: ty, angle: dir * -8, duration: indignant ? 420 : 1200, ease: 'Sine.easeOut',
        onComplete: () => {
          if (!indignant) { img.setVisible(false); t.state = 'hidden'; return; }
          this.tweens.add({ targets: img, x: tx, y: ty - 120, duration: 900, ease: 'Sine.easeIn', onComplete: () => { img.setVisible(false); t.state = 'hidden'; } });
        },
      });
    };
    const t = this.addTarget({
      id: fast ? 'fastcrow' : `crow${i}`, kind: 'crow' as Kind, tag: (fast ? 'fastcrow' : 'crow') as Tag, z: Z.fence as number,
      state: 'hidden' as TState, until: Infinity, perch: -1,
      box: () => ({ x: img.x - 44 * s, y: img.y - 74 * s - 6, w: 88 * s, h: 74 * s + 8 }),
      hit: (hx: number, hy: number) => {
        this.bubble(img.x, img.y - 80 * s, this.tt('caw'));
        this.featherFx.explode(7, hx, hy);
        this.sfx('paper', { volume: 0.5, pitch: 1.3 });
        this.sfx('caw', { volume: 0.35, pitch: 0.7 });
        flyOff(true);
      },
      leave: () => {
        // the mischievous crow hops to another perch a few times before it flies off
        if (fast && hops > 0 && this.state === 'play') { hops--; bob?.remove(); bob = undefined; t.show?.(this.freePerch(t.perch), t.until - t.start); return; }
        flyOff(false);
      },
      start: 0,
    });
    t.show = (pi: number, ms: number, nHops = -1) => {
      if (nHops >= 0) hops = nHops;
      const p = this.perches()[pi];
      const hop = fast && img.visible && t.state === 'up';
      t.perch = pi; t.z = p.z; s = p.s;
      t.state = 'busy';
      t.until = Infinity;
      t.start = 0;
      const fromX = p.x < W / 2 ? -60 : W + 60;
      this.tweens.killTweensOf(img);
      if (!hop) img.setPosition(fromX, p.y - 240);
      img.setVisible(true).setTexture(TEXF).setDepth(p.depth).setFlipX((hop ? img.x : fromX) > p.x).setScale(s / RES).setAngle(0);
      const flyMs = fast ? 420 : 900;
      this.tweens.add({ targets: img, scaleY: { from: (s * 0.75) / RES, to: (s * 1.05) / RES }, duration: fast ? 80 : 140, yoyo: true, repeat: 4 });
      this.tweens.add({
        targets: img, x: p.x, y: p.y, duration: flyMs, ease: 'Sine.easeOut',
        onComplete: () => {
          if (fast) { this.sparkFx.explode(3, p.x, p.y - 40); this.bubble(p.x, p.y - 80 * s, this.tt('caw')); this.sfx('caw', { volume: 0.25, pitch: 1.25 }); }
          t.start = 0;
          img.setTexture(TEX).setScale(s / RES).setFlipX(p.flip);
          this.juice.squash(img, 0.08);
          t.state = 'up';
          t.until = this.gt + ms;
          t.start = this.gt;
          bob = this.tweens.add({ targets: img, angle: { from: -3, to: 4 }, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: 300 });
        },
      });
    };
    if (fast) this.fastCrowT = t;
    else this.crowsT.push(t);
  }

  private makeCan(i: number, x: number): void {
    const postTop = this.picketBase - SIZE.picket.base + SIZE.picket.postTop;
    const img = this.add.image(x, postTop + 2, `snowball.can${i % 3}`).setOrigin(0.5, 1).setScale(1 / RES).setDepth(D.can).setTint(this.ext).setVisible(false);
    const t = this.addTarget({
      id: `can${i}`, kind: 'can' as Kind, z: Z.picket, state: 'hidden' as TState, until: Infinity, post: i,
      box: () => ({ x: x - 34, y: postTop - 72, w: 68, h: 80 }),
      hit: () => {
        t.state = 'busy';
        this.bubble(x, postTop - 90, this.tt('clank'));
        this.sfx('clink', { volume: 0.5, pitch: 0.8 });
        this.sfx('thud', { volume: 0.3 });
        const dir = this.rand() < 0.5 ? -1 : 1;
        this.tweens.add({
          targets: img, x: x + dir * 70, y: postTop - 70, angle: dir * 260, duration: 340, ease: 'Sine.easeOut',
          onComplete: () => {
            img.setDepth(D.picket - 0.3);
            this.tweens.add({
              targets: img, x: x + dir * 110, y: this.picketBase - 6, angle: dir * 440, duration: 420, ease: 'Quad.easeIn',
              onComplete: () => {
                this.sfx('clink', { volume: 0.3, pitch: 0.6 });
                this.tweens.add({ targets: img, alpha: 0, duration: 900, delay: 900, onComplete: () => { img.setVisible(false); t.state = 'hidden'; } });
              },
            });
          },
        });
      },
      leave: () => { /* cans stay until knocked off */ },
    });
    (t as unknown as { img: Img }).img = img;
    this.cansT.push(t);
  }

  private showCan(t: Target & { post: number }, animate = true): void {
    const img = (t as unknown as { img: Img }).img;
    const x = this.picketX + SIZE.posts[t.post];
    const postTop = this.picketBase - SIZE.picket.base + SIZE.picket.postTop;
    img.setTexture(`snowball.can${Math.floor(this.rand() * 3)}`);
    img.setPosition(x, postTop + 2).setAngle(0).setAlpha(1).setDepth(D.can).setVisible(true);
    t.state = 'up';
    if (animate) {
      img.setScale(0);
      this.tweens.add({ targets: img, scale: 1 / RES, duration: 360, ease: 'Back.easeOut' });
      this.puffFx.explode(5, x, postTop - 10);
      this.sfx('pop', { volume: 0.25, pitch: 1.2 });
    } else img.setScale(1 / RES);
  }

  private makeIcicle(i: number, x: number, sy: number): void {
    const y = this.shedTop + SIZE.shed.eave - 2;
    const img = this.add.image(x, y, 'snowball.icicle').setOrigin(0.5, 0).setScale(1 / RES, sy / RES).setDepth(D.icicle).setTint(this.ext);
    const len = SIZE.icicle.h * sy;
    const sway = () => this.tweens.add({ targets: img, angle: { from: -1.5, to: 1.5 }, duration: 1600 + i * 130, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    sway();
    const t = this.addTarget({
      id: `icicle${i}`, kind: 'icicle' as Kind, z: Z.shed, state: 'up' as TState, until: Infinity,
      box: () => ({ x: x - 19, y: y - 6, w: 38, h: len + 14 }),
      hit: () => {
        t.state = 'gone';
        this.tweens.killTweensOf(img);
        this.bubble(x, y - 30, this.tt('tink'));
        this.sfx('ding', { volume: 0.3, pitch: 1.9 + this.rand() * 0.3 });
        this.sfx('clink', { volume: 0.35, pitch: 1.7 });
        this.sparkFx.explode(5, x, y + len / 2);
        this.tweens.add({
          targets: img, y: this.shedBase - len - 4, angle: (this.rand() - 0.5) * 30, duration: 420, ease: 'Quad.easeIn',
          onComplete: () => {
            this.sfx('clink', { volume: 0.25, pitch: 2.2 });
            this.sparkFx.explode(4, x, this.shedBase - 10);
            this.tweens.add({ targets: img, alpha: 0, duration: 500, onComplete: () => img.setVisible(false) });
          },
        });
      },
      leave: () => { /* icicles stay */ },
    });
    t.hide = () => { this.tweens.killTweensOf(img); img.setVisible(false); t.state = 'gone'; };
    t.regrow = () => {
      this.tweens.killTweensOf(img);
      img.setVisible(true).setAlpha(1).setPosition(x, y).setAngle(0).setScale(1 / RES, 0.01);
      t.state = 'busy';
      this.tweens.add({ targets: img, scaleY: sy / RES, duration: 700, ease: 'Back.easeOut', onComplete: () => { t.state = 'up'; sway(); } });
      this.sfx('ding', { volume: 0.15, pitch: 2.4 });
    };
    this.iciclesT.push(t);
  }

  private makeSnowman(): void {
    const cutY = this.nearBase - 30;   // everything below this line is hidden behind the drift
    const x = this.driftX + 6;
    const S = SIZE.snowman;
    const body = this.add.image(x, cutY + S.h, 'snowball.snowman').setOrigin(0.5, 1).setScale(1 / RES).setDepth(D.snowman).setTint(this.ext);
    const hat = this.add.image(x, 0, 'snowball.smHat').setOrigin(0.5, 1).setScale(1 / RES).setDepth(D.snowman + 0.1).setTint(this.ext);
    let hatOn = true;
    let sway: Phaser.Tweens.Tween | undefined;
    // crop the part of the snowman that is below the drift line (no masks needed)
    const sync = () => {
      const top = body.y - S.h;
      const vis = clamp(cutY - top, 0, S.h);
      body.setCrop(0, 0, S.w * RES, vis * RES);
      body.setVisible(vis > 1);
      if (hatOn) {
        // hat sits on the head (head top ≈ 52 px below the texture top); crop whatever is below the drift line
        const hatBottom = top + 66;
        hat.setPosition(body.x, hatBottom).setAngle(body.angle);
        const hv = clamp(cutY - (hatBottom - SIZE.smHat.h), 0, SIZE.smHat.h);
        hat.setCrop(0, 0, SIZE.smHat.w * RES, hv * RES).setVisible(hv > 1);
      }
    };
    sync();
    this.events.on('update', sync);
    this.events.once('shutdown', () => this.events.off('update', sync));
    const upY = cutY + 72;
    const hiddenY = cutY + S.h + 50;
    const t = this.addTarget({
      id: 'snowman', kind: 'snowman' as Kind, z: Z.near, state: 'hidden' as TState, until: Infinity,
      box: () => ({ x: x - 72, y: body.y - S.h - (hatOn ? 12 : -10), w: 144, h: Math.max(0, cutY - (body.y - S.h - 12)) }),
      hit: () => {
        t.state = 'busy';
        body.setTexture('snowball.snowmanG');
        this.bubble(x, body.y - S.h - 40, this.tt('whoops'));
        this.sfx('thud', { volume: 0.4 });
        if (hatOn) {
          hatOn = false;
          this.sfx('pop', { volume: 0.4, pitch: 0.9 });
          hat.setCrop();
          const dir = this.rand() < 0.5 ? -1 : 1;
          this.tweens.add({ targets: hat, x: hat.x + dir * 90, angle: dir * 200, duration: 650, ease: 'Sine.easeOut' });
          this.tweens.add({ targets: hat, y: hat.y - 90, duration: 300, ease: 'Sine.easeOut', yoyo: true,
            onComplete: () => this.tweens.add({ targets: hat, alpha: 0, duration: 500 }) });
        }
        sway?.remove();
        this.tweens.add({ targets: body, angle: { from: -8, to: 0 }, duration: 700, ease: 'Elastic.easeOut' });
        this.time.delayedCall(950, () => t.leave());
      },
      leave: () => {
        t.state = 'busy';
        sway?.remove();
        this.tweens.killTweensOf(body);
        this.tweens.add({
          targets: body, y: hiddenY, angle: 0, duration: 480, ease: 'Sine.easeIn',
          onComplete: () => { t.state = 'hidden'; body.setTexture('snowball.snowman'); },
        });
      },
    });
    (t as unknown as { show: (ms: number) => void }).show = (ms: number) => {
      t.state = 'up';
      t.until = this.gt + ms;
      hatOn = true;
      hat.setAlpha(1).setAngle(0);
      body.setY(hiddenY);
      this.tweens.add({ targets: body, y: upY, duration: 520, ease: 'Back.easeOut' });
      this.sfx('snowstep', { volume: 0.35 });
      sway = this.tweens.add({ targets: body, angle: { from: -3, to: 3 }, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: 520 });
    };
    this.snowmanT = t;
  }

  /** The spawn director: gentle ramp of how many targets pop up and how long they stay. */
  private direct(): void {
    if (this.state !== 'play') return;
    const now = this.gt;
    const prog = this.throws / ROUND_BALLS;
    for (const t of this.targets) if (t.state === 'up' && now >= t.until) t.leave();

    // cans: keep 2 (later 3) on the posts
    const cansUp = this.cansT.filter((c) => c.state === 'up').length;
    if (cansUp < (prog < 0.4 ? 2 : 3) && now >= this.nextCan) {
      const free = this.cansT.filter((c) => c.state === 'hidden');
      if (free.length) this.showCan(free[Math.floor(this.rand() * free.length)]);
      this.nextCan = now + 2600;
    }

    const poppers = [...this.kidsT, ...this.crowsT, ...(this.snowmanT ? [this.snowmanT] : [])];
    const active = poppers.filter((t) => t.state !== 'hidden').length;
    const budget = prog < 0.15 ? 1 : prog < 0.5 ? 2 : 3;
    if (active >= budget || now < this.nextSpawn) return;
    const r = this.rand();
    const kids = this.kidsT.filter((k) => k.state === 'hidden');
    const crows = this.crowsT.filter((c) => c.state === 'hidden');
    const sm = this.snowmanT?.state === 'hidden' ? this.snowmanT : undefined;
    const up = (t: Target, ...a: number[]) => (t as unknown as { show: (...a: number[]) => void }).show(...a);
    if (sm && r < 0.2 && prog > 0.1) up(sm, lerp(4200, 3000, prog));
    else if (crows.length && r < 0.5) {
      const used = new Set(this.crowsT.filter((c) => c.state !== 'hidden').map((c) => c.perch));
      const free = this.perches().map((_, i) => i).filter((i) => !used.has(i));
      up(crows[0], free[Math.floor(this.rand() * free.length)], lerp(7000, 4500, prog));
    } else if (kids.length) up(kids[Math.floor(this.rand() * kids.length)], lerp(3800, 2400, prog));
    this.nextSpawn = now + lerp(1500, 700, prog);
  }

  // ════════════════════════════════════ input ════════════════════════════════════

  private onDown(p: Phaser.Input.Pointer): void {
    if (this.state !== 'play') return;
    if (p.y < this.fortTop - 230) {
      // touched the yard: gently point at the pile
      this.juice.pop(this.handBall.visible && this.packed ? this.handBall : this.pile.find((b) => b.visible) ?? this.handBall, 0.15);
      this.sfx('tap', { volume: 0.25 });
      return;
    }
    if (this.throws >= this.ballLimit || (this.levelEnd && this.gt >= this.levelEnd)) return;
    if (!this.packed) this.pack();
    else { this.juice.pop(this.handBall, 0.1); this.sfx('snowstep', { volume: 0.25, pitch: 1.3 }); }
    this.down = { x: p.x, y: p.y, maxPull: clamp(H - 30 - p.y, 120, this.aimCfg.maxPull) };
    this.armed = false;
  }

  private onMove(p: Phaser.Input.Pointer): void {
    if (!this.down || !p.isDown) return;
    const dx = p.x - this.down.x, dy = p.y - this.down.y;
    // the ball follows the finger like a slingshot pouch (clamped)
    const len = Math.hypot(dx, dy), k = len > 200 ? 200 / len : 1;
    this.handBall.setPosition(this.hand.x + dx * k * 0.8, this.hand.y + dy * k * 0.8);
    this.aim = aimFromPull({ ...this.aimCfg, maxPull: this.down.maxPull }, dx, dy);
    if (this.aim && !this.armed) { this.armed = true; this.sfx('tick', { volume: 0.25 }); }
    if (!this.aim && this.armed) this.armed = false;
    this.drawPreview();
  }

  private onUp(p: Phaser.Input.Pointer): void {
    if (!this.down) return;
    const dx = p.x - this.down.x, dy = p.y - this.down.y;
    const aim = aimFromPull({ ...this.aimCfg, maxPull: this.down.maxPull }, dx, dy);
    this.down = null;
    this.aim = null;
    this.hidePreview();
    if (aim && this.packed && this.state === 'play') this.throwAt(aim);
    else this.tweens.add({ targets: this.handBall, x: this.hand.x, y: this.hand.y, duration: 260, ease: 'Back.easeOut' });
  }

  private pack(): void {
    this.packed = true;
    const first = !this.everPacked;
    this.everPacked = true;
    this.sfx('crunch', { volume: 0.55, pitch: 0.9 + this.rand() * 0.2 });
    this.time.delayedCall(110, () => this.sfx('crunch', { volume: 0.35, pitch: 1.2 }));
    this.syncPile();
    this.puffFx.explode(6, W / 2, this.fortTop - 70);
    this.tweens.killTweensOf(this.handBall);
    this.handBall.setPosition(this.hand.x, this.fortTop - 80).setScale((HAND_K * 0.5) / RES).setAngle(this.rand() * 360).setVisible(true);
    this.tweens.add({ targets: this.handBall, y: this.hand.y, scale: HAND_K / RES, duration: 150, ease: 'Back.easeOut' });
    this.tweens.add({ targets: this.handBall, scaleY: (HAND_K * 0.9) / RES, duration: 70, delay: 160, yoyo: true });
    if (first) this.setHint(this.tt('pull'));
  }

  /** Visible pile balls = what's left to pack, 2 throws per pile ball. */
  private syncPile(): void {
    const left = this.ballLimit === Infinity ? PILE_SLOTS * 2 : this.ballLimit - this.throws - (this.packed ? 1 : 0);
    const n = Math.ceil(left / 2);
    this.pile.forEach((b, i) => {
      const show = i >= PILE_SLOTS - n;
      if (b.visible && !show) {
        this.tweens.add({ targets: b, y: b.y - 30, alpha: 0, scale: 0.3 / RES, duration: 180, onComplete: () => b.setVisible(false) });
      }
    });
  }

  private drawPreview(): void {
    const a = this.aim;
    if (!a) { this.hidePreview(); return; }
    // modes: on «Легко» the preview already bends with the wind; otherwise you aim off yourself (watch the wind arrow)
    const wx = this.mode !== 'normal' && this.diff === 'easy' ? this.windDrift(a.p) : 0;
    const lx = a.x + wx;
    const s = this.classify(lx, a.y, this.padNow(this.giantLeft > 0));
    const z1 = this.zOf(s, a.y);
    const f: Flight = { x0: this.hand.x, y0: this.hand.y, x1: lx, y1: a.y, z1, lift: liftFor(this.hand.y, a.y) };
    const n = this.dots.length;
    for (let i = 0; i < n; i++) {
      const t = (i + 1) / (n + 1);
      const q = flightAt(f, t);
      this.dots[i].setVisible(true).setPosition(q.x - wx * t * (1 - t), q.y).setScale((0.5 + 0.5 * q.s) / RES).setAlpha(0.95 - 0.35 * t);
    }
    const onTarget = s.kind === 'target';
    this.ring.setVisible(true).setPosition(lx, a.y).setScale(clamp(1.1 / z1, 0.4, 1) * 0.55)
      .setTint(onTarget ? (s.t.friend ? 0xff8a9a : FOCAL.gold) : 0xffffff);
  }

  private hidePreview(): void {
    for (const d of this.dots) d.setVisible(false);
    this.ring.setVisible(false);
  }

  // ════════════════════════════════════ throwing ════════════════════════════════════

  private classify(x: number, y: number, pad = 0): Surface {
    // targets, nearest first (modes: `pad` widens the boxes — difficulty window / giant snowball)
    let best: Target | undefined;
    for (const t of this.targets) {
      if (t.state !== 'up') continue;
      const b = t.box();
      if (b.h > 4 && (pad ? inRect({ x: b.x - pad, y: b.y - pad, w: b.w + 2 * pad, h: b.h + 2 * pad }, x, y) : inRect(b, x, y)) && (!best || t.z < best.z)) best = t;
    }
    if (best) return { kind: 'target', t: best };
    let surf: { z: number; depth: number } | undefined;
    for (const s of this.surfaces) if (inRect(s.r, x, y) && (!surf || s.z < surf.z)) surf = s;
    const groundZ = y >= this.fenceBase - 2 ? zAtY(this.P, y) : Infinity;
    if (surf && surf.z <= groundZ) return { kind: 'surface', z: surf.z, depth: surf.depth, ground: false };
    if (groundZ < Infinity) return { kind: 'surface', z: groundZ, depth: depthAt(groundZ) - 0.4, ground: true };
    return { kind: 'over' };
  }

  private zOf(s: Surface, y: number): number {
    if (s.kind === 'target') return s.t.z;
    if (s.kind === 'surface') return s.z;
    return Math.max(Z.fence + 0.4, zAtY(this.P, Math.max(y, this.P.yHor + 30)));
  }

  private throwAt(a: Aim): void {
    if (this.mode !== 'normal') { this.throwMode(a); return; }
    this.packed = false;
    this.throws++;
    this.updateHud();
    const img = this.flyPool.find((b) => !b.visible) ?? this.flyPool[0];
    const s = this.classify(a.x, a.y);
    const z1 = this.zOf(s, a.y);
    const from = { x: this.handBall.x, y: this.handBall.y };
    this.handBall.setVisible(false).setScale(0).setPosition(this.hand.x, this.hand.y);
    img.setVisible(true).setDepth(D.fly).setAlpha(1).setPosition(from.x, from.y);
    this.flying.push({
      img, start: this.gt, dur: flightMs(a.p), spin: (this.rand() - 0.5) * 900, over: s.kind === 'over',
      f: { x0: from.x, y0: from.y, x1: a.x, y1: a.y, z1, lift: liftFor(from.y, a.y) },
    });
    this.sfx('whoosh', { volume: 0.4, pitch: 1.1 - a.p * 0.2 });
    this.syncPile();
    if (this.kid) {
      this.kid.lookAt(a.x < this.kid.x ? this.kid.x - 10 : W);
      this.tweens.add({ targets: this.kid, y: H - 162, duration: 110, yoyo: true, ease: 'Sine.easeOut' });
    }
    if (this.hintStage === 0) { this.hintStage = 1; this.setHint(this.tt('targets')); }
    else if (this.hintStage === 1 && this.throws >= 4) { this.hintStage = 2; this.setHint(''); }
    if (this.throws === ROUND_BALLS - 1) this.setHint(this.tt('last'));
    if (this.throws === ROUND_BALLS) this.setHint('');
  }

  /** Kids throw back a harmless puff that always lands short of the fort. */
  private throwBack(x: number, y: number): void {
    if (this.state !== 'play' || this.flying.some((f) => f.friendly)) return;
    const img = this.flyPool.find((b) => !b.visible);
    if (!img) return;
    const tx = clamp(x + (W / 2 - x) * 0.5 + (this.rand() - 0.5) * 160, 80, W - 80);
    const ty = groundAt(this.P, Z.kidsReturn + 0.04);
    img.setVisible(true).setDepth(D.kids + 0.5).setAlpha(1).setPosition(x, y);
    this.flying.push({
      img, start: this.gt, dur: 900, spin: 300, over: false, friendly: true,
      f: { x0: x, y0: y, x1: tx, y1: ty, z1: Z.kidsReturn, lift: 150 },
    });
    this.sfx('whoosh', { volume: 0.18, pitch: 1.3 });
  }

  private tick(now: number): void {
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const fl = this.flying[i];
      const t = clamp((now - fl.start) / fl.dur, 0, 1);
      if (fl.friendly) {
        // coming towards us: perspective grows from the fence depth to near
        const x = lerp(fl.f.x0, fl.f.x1, t);
        const y = lerp(fl.f.y0, fl.f.y1, t) - 4 * fl.f.lift * t * (1 - t);
        const z = lerp(Z.fence, fl.f.z1, t);
        fl.img.setPosition(x, y).setScale(BALL_K * 0.8 / z).setAngle(fl.spin * t);
        if (t > 0.25) fl.img.setDepth(D.fly);
      } else {
        const q = flightAt(fl.f, t);
        if (fl.wx) q.x -= fl.wx * t * (1 - t);
        fl.img.setPosition(q.x, q.y).setScale(BALL_K * q.s * (fl.giant ? 1.9 : 1)).setAngle(fl.spin * t);
        if (fl.over && t > 0.8) { fl.img.setDepth(D.kids - 1); fl.img.setAlpha(clamp((1 - t) * 5, 0, 1)); }
        // soft ground shadow along the straight track under the arc (fades in once it leaves the hand)
        const sh = this.flyShadows[this.flyPool.indexOf(fl.img)];
        if (sh) {
          const a = clamp(t * 4, 0, 1) * (fl.over ? clamp((0.85 - t) * 6, 0, 1) : 1);
          sh.setVisible(a > 0).setAlpha(a).setScale(q.s * 0.6).setPosition(q.x, lerp(fl.f.y0, fl.f.y1, t) + 10 * q.s);
        }
      }
      if (t >= 1) {
        this.flying.splice(i, 1);
        fl.img.setVisible(false);
        this.flyShadows[this.flyPool.indexOf(fl.img)]?.setVisible(false);
        this.land(fl);
      }
    }
  }

  private land(fl: Flying): void {
    const { x1: x, y1: y } = fl.f;
    if (this.mode !== 'normal' && !fl.friendly) { this.landMode(fl); return; }
    if (fl.friendly) {
      this.splat(x, y, Z.kidsReturn, depthAt(Z.kidsReturn), true);
      this.puffFx.explode(6, x, y);
      this.sfx('splat', { volume: 0.25, pitch: 1.2 });
      return;
    }
    if (fl.over) {
      this.sfx('snowstep', { volume: 0.12, pitch: 0.8 });
    } else {
      const s = this.classify(x, y);
      if (s.kind === 'target') {
        this.hits++;
        this.combo++;
        this.bestCombo = Math.max(this.bestCombo, this.combo);
        this.updateHud(true);
        this.puffFx.explode(8, x, y);
        this.sparkFx.explode(6, x, y);
        this.sfx('splat', { volume: 0.35 });
        s.t.hit(x, y);
        this.float(x, y - 20, this.tt('plus'), FOCAL.gold, 40);
        if (this.combo >= 2) {
          this.time.delayedCall(180, () => this.float(x, y - 70, this.tt('combo', { n: this.combo }), 0xffe9a8, 30));
          this.sfx('ding', { volume: 0.22, pitch: 1 + Math.min(this.combo, 6) * 0.08 });
        }
      } else {
        this.combo = 0;
        if (s.kind === 'surface') {
          this.splat(x, y, s.z, s.depth, s.ground);
          this.puffFx.explode(s.ground ? 7 : 5, x, y);
          this.sfx(s.ground ? 'splat' : 'thud', { volume: s.ground ? 0.3 : 0.25, pitch: 1.1 - (s.z - 1) * 0.1 });
        } else {
          this.sfx('snowstep', { volume: 0.12, pitch: 0.8 });
        }
      }
    }
    if (this.throws >= ROUND_BALLS && !this.flying.some((f) => !f.friendly)) this.endRound();
  }

  private splat(x: number, y: number, z: number, depth: number, ground: boolean): void {
    const img = this.splats[this.splatIdx];
    this.splatIdx = (this.splatIdx + 1) % this.splats.length;
    this.tweens.killTweensOf(img);
    const k = (0.9 / z) / RES;
    img.setVisible(true).setPosition(x, y).setDepth(depth + 0.2).setAlpha(1)
      .setAngle(ground ? 0 : this.rand() * 360).setScale(k * 0.4, k * (ground ? 0.18 : 0.4));
    this.tweens.add({ targets: img, scaleX: k, scaleY: ground ? k * 0.42 : k, duration: 140, ease: 'Back.easeOut' });
    this.tweens.add({ targets: img, alpha: 0, delay: 3200, duration: 1400, onComplete: () => img.setVisible(false) });
  }

  private float(x: number, y: number, text: string, color: number, size: number): void {
    const t = this.texts[this.textIdx];
    this.textIdx = (this.textIdx + 1) % this.texts.length;
    this.tweens.killTweensOf(t);
    t.setText(text).setColor(hex(color)).setFontSize(size).setPosition(clamp(x, 90, W - 90), y).setAlpha(1).setVisible(true).setScale(0.6);
    this.tweens.add({ targets: t, scale: 1, duration: 200, ease: 'Back.easeOut' });
    this.tweens.add({ targets: t, y: y - 80, alpha: 0, duration: 1100, delay: 150, ease: 'Cubic.easeOut', onComplete: () => t.setVisible(false) });
  }

  /** Little speech bubble-ish word ("Хи-хи!") above a target. */
  private bubble(x: number, y: number, text: string): void {
    this.float(x, y, text, FOCAL.snow, 28);
  }

  // ════════════════════════════════════ end ════════════════════════════════════

  private endRound(): void {
    if (this.state !== 'play') return;
    this.state = 'ending';
    this.time.delayedCall(450, () => {
      for (const t of this.targets) if (t.state === 'up' && t.kind !== 'icicle' && t.kind !== 'can') t.leave();
      const q = qualityOf(this.hits, this.throws);
      this.kid?.lookAt(this.kid.x);
      this.kid?.cheer();
      this.sfx('magic', { volume: 0.4 });
      if (this.kid) this.juice.sparkle(this.kid.x, this.kid.y - 200, FOCAL.gold, 12);
      this.float(W / 2, this.fenceTop - 60, this.tt('fight'), FOCAL.snow, 40);
      this.time.delayedCall(1300, () => {
        this.state = 'done';
        const prev = store.chore('snowball').state;
        this.complete({ quality: q }, {
          ...(prev && typeof prev === 'object' ? prev : {}), hits: this.hits, throws: this.throws, bestCombo: this.bestCombo, day: dayKey(),
        });
        this.time.delayedCall(700, () => this.showTally());
      });
    });
  }

  private showTally(): void {
    const y = H / 2 - 300;
    const c = this.add.container(W / 2, y).setDepth(3002).setAlpha(0);
    const label = this.add.text(22, 1, this.tt('tally', { hits: this.hits, throws: this.throws }), {
      fontFamily: FONT_UI, fontSize: '32px', color: hex(FOCAL.snow), fontStyle: 'bold',
    }).setOrigin(0.5);
    const w = label.width + 110;
    const g = this.add.graphics();
    g.fillStyle(FOCAL.ink, 0.72);
    g.fillRoundedRect(-w / 2, -36, w, 72, 36);
    const icon = this.add.image(-w / 2 + 44, 0, 'snowball.ring').setScale(0.3).setTint(FOCAL.gold);
    c.add([g, icon, label]);
    this.tweens.add({ targets: c, alpha: 1, y: y - 10, duration: 380, ease: 'Back.easeOut' });
  }

  // ════════════════════════════════════ modes: menus ════════════════════════════════════

  private closeMenu(): void {
    this.menu?.destroy();
    this.menu = undefined;
    this.ui = {};
    this.screen = 'other';
  }

  private showPicker(): void {
    this.closeMenu();
    const m = modePicker(this, this.tt, this.prog, this.diff,
      (mode) => (mode === 'normal' ? this.startNormal() : mode === 'levels' ? this.showGrid() : this.startEndless()),
      (d) => this.setDiff(d));
    this.menu = m.c; this.ui = m.ui;
    this.screen = 'picker';
  }

  private showGrid(): void {
    this.closeMenu();
    this.mode = 'levels';
    const m = levelGrid(this, this.tt, this.prog, this.diff, (i) => this.startLevel(i), () => { this.mode = 'normal'; this.showPicker(); }, (d) => this.setDiff(d));
    this.menu = m.c; this.ui = m.ui;
    this.screen = 'grid';
  }

  private setDiff(d: Diff): void {
    this.diff = d;
    this.prog.diff = d;
    this.saveProgress();
  }

  /** Progress lives next to the normal round's tally in save.chores.snowball.state.sb (no stars here). */
  private saveProgress(): void {
    const prev = store.chore('snowball').state;
    store.setChoreState('snowball', { ...(prev && typeof prev === 'object' ? prev : {}), sb: this.prog });
  }

  /** No mode → the picker. */
  private restartWith(mode?: Mode, level?: number): void {
    this.scene.restart({ mode, level, diff: this.diff, sessQ: this.sessQ });
  }

  // ════════════════════════════════════ modes: setup ════════════════════════════════════

  private enterMode(mode: Mode, cfg: PlayCfg): void {
    this.closeMenu();
    this.mode = mode;
    this.cfg = cfg;
    this.rand = rng((Math.random() * 4294967296) >>> 0);
    this.hudBox.setVisible(false);
    this.mh.box.setVisible(true);
    this.applyStatics(cfg);
    this.setHint('');
  }

  private startLevel(i: number): void {
    const L = LEVELS[i], d = DIFF[this.diff];
    this.enterMode('levels', L);
    this.level = i;
    this.need = this.fast ? Math.min(L.need, 2) : L.need;
    this.ballLimit = L.balls ? Math.round(L.balls * d.time) : Infinity;
    this.setWind(L.wind * (Math.random() < 0.5 ? -1 : 1));
    this.mh.subBox.setVisible(L.time > 0 || L.balls > 0);
    this.updateModeHud();
    if (L.time) this.mh.sub.setText(`⏱ ${Math.round(L.time * d.time)}`);
    this.state = 'menu';
    this.menu = levelIntro(this, i, this.tt(`lv.${L.key}`), this.goalLines(L));
    this.time.delayedCall(this.fast ? 500 : 2300, () => {
      if (this.state !== 'menu' || this.mode !== 'levels') return;
      this.closeMenu();
      this.state = 'play';
      this.levelEnd = L.time ? this.gt + L.time * d.time * 1000 : 0;
      this.nextSpawn = this.gt + 500;
      this.nextCan = this.gt + 300;
      this.sfx('jingle', { volume: 0.35 });
      if (!this.everPacked) this.setHint(this.tt('pack'));
    });
  }

  private goalLines(L: LevelDef): string[] {
    const t = this.tt;
    const main = L.goal === 'combo' ? t('g.combo', { n: this.need }) : t(`g.${L.count?.length === 1 ? L.count[0] : 'any'}`, { n: this.need });
    const lim = L.time ? t('g.time', { n: Math.round(L.time * DIFF[this.diff].time) }) : L.balls ? t('g.balls', { n: this.ballLimit }) : '';
    return [main, lim, L.friend ? t('g.friend') : '', L.wind ? t('g.wind') : ''].filter(Boolean);
  }

  private startEndless(): void {
    this.enterMode('endless', waveCfg(1));
    this.ballLimit = Infinity;
    this.hearts = this.fast ? 1 : 3;
    this.mh.hearts.forEach((h, i) => h.setVisible(i < 3));
    this.state = 'play';
    this.nextWave();
    if (!this.everPacked) this.setHint(this.tt('pack'));
  }

  private nextWave(): void {
    this.wave++;
    this.waveHits = 0;
    this.cfg = waveCfg(this.wave);
    this.applyStatics(this.cfg);
    this.setWind(this.cfg.wind * (this.rand() < 0.5 ? -1 : 1));
    this.nextSpawn = this.gt + 900;
    this.float(W / 2, this.fenceTop - 70, this.tt('m.wave', { n: this.wave }), 0xffe9a8, 54);
    this.sfx('chime', { volume: 0.35, pitch: 1 + Math.min(this.wave, 10) * 0.03 });
    if (this.wave >= 2) this.time.delayedCall(1500, () => this.spawnPower());
    this.updateModeHud();
  }

  /** Static props for a level / wave: cans off if unused, icicles hidden or (in endless) growing back. */
  private applyStatics(cfg: PlayCfg): void {
    if (cfg.cans === 0) for (const c of this.cansT) if (c.state !== 'hidden') this.hideCan(c);
    for (const t of this.iciclesT) {
      if (!cfg.icicles && t.state !== 'gone') t.hide?.();
      else if (cfg.icicles && t.state === 'gone' && this.mode === 'levels') t.regrow?.();
    }
  }

  private hideCan(t: Target): void {
    const img = (t as unknown as { img: Img }).img;
    this.tweens.killTweensOf(img);
    img.setVisible(false);
    t.state = 'hidden';
  }

  private setWind(w01: number): void {
    this.windBase = w01 * WIND_MAX * DIFF[this.diff].wind;
    this.wind = this.windBase;
    this.mh.wind.setVisible(this.windBase !== 0);
    this.mh.warrow.setScale(Math.sign(this.windBase) || 1, 1);
  }

  /** Sideways drift for a throw with pull strength p (longer throws drift more). */
  private windDrift(p: number): number { return this.wind * (0.45 + 0.55 * p); }

  private padNow(giant: boolean): number { return this.mode === 'normal' ? 0 : DIFF[this.diff].pad + (giant ? 44 : 0); }

  private freePerch(not = -1): number {
    const used = new Set([...this.crowsT, ...(this.fastCrowT ? [this.fastCrowT] : [])].filter((c) => c.state !== 'hidden').map((c) => c.perch));
    used.add(not);
    const free = this.perches().map((_, i) => i).filter((i) => !used.has(i));
    return free.length ? free[Math.floor(this.rand() * free.length)] : 0;
  }

  // ════════════════════════════════════ modes: new targets ════════════════════════════════════

  /** A ring target on a little sled sliding across the yard between the picket fence and the near drift. */
  private makeSled(): void {
    const z = 1.55;
    const base = Math.round(groundAt(this.P, z)) + 4;
    const img = this.add.image(-200, base, 'snowball.sled').setOrigin(0.5, 1).setScale(1 / RES).setDepth(depthAt(z)).setTint(this.ext).setVisible(false);
    let mv: Phaser.Tweens.Tween | undefined;
    const t: Target = this.addTarget({
      id: 'sled', kind: 'sled' as Kind, tag: 'sled' as Tag, z, state: 'hidden' as TState, until: Infinity,
      box: () => {
        const cx = img.x + (SLED.cx - SLED.w / 2) * (img.flipX ? -1 : 1), cy = img.y - SLED.h + SLED.cy;
        return { x: cx - SLED.r - 2, y: cy - SLED.r - 2, w: SLED.r * 2 + 4, h: SLED.r * 2 + 4 };
      },
      hit: () => {
        t.state = 'busy';
        this.bubble(img.x, img.y - SLED.h - 10, this.tt('m.boom'));
        this.sfx('thud', { volume: 0.45 });
        this.sfx('clink', { volume: 0.3, pitch: 0.7 });
        this.tweens.add({ targets: img, angle: { from: img.flipX ? 12 : -12, to: 0 }, duration: 700, ease: 'Elastic.easeOut' });
        if (mv) mv.timeScale = 2.6;
      },
      leave: () => { /* slides off by itself */ },
    });
    t.show = (speedK: number) => {
      const dir = this.rand() < 0.5 ? 1 : -1;
      img.setFlipX(dir > 0).setPosition(dir > 0 ? -100 : W + 100, base).setAngle(0).setVisible(true);
      t.state = 'up';
      t.until = Infinity;
      this.sfx('scrape', { volume: 0.18 });
      mv = this.tweens.add({
        targets: img, x: dir > 0 ? W + 100 : -100, duration: ((W + 200) / (SLED_SPEED * speedK)) * 1000,
        onUpdate: () => { img.y = base + Math.sin(img.x * 0.05) * 2; },
        onComplete: () => { img.setVisible(false); t.state = 'hidden'; mv = undefined; },
      });
    };
    this.sledT = t;
  }

  /** Endless power-up bubble floating over the yard: giant snowball, triple shot, slow motion, hot tea. */
  private makePower(): void {
    const glow = this.add.image(0, 0, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(0xbfe6ff).setAlpha(0).setDepth(D.snowman + 1.4);
    const img = this.add.image(0, 0, 'snowball.pw.giant').setScale(0.5).setDepth(D.snowman + 1.5).setVisible(false);
    const z = 1.6;
    const vanish = (popped: boolean) => {
      this.tweens.killTweensOf([img, glow]);
      t.state = 'busy';
      this.tweens.add({ targets: glow, alpha: 0, duration: 250 });
      this.tweens.add({
        targets: img, scale: popped ? 0.9 : 0.01, alpha: 0, duration: popped ? 260 : 380, ease: popped ? 'Cubic.easeOut' : 'Back.easeIn',
        onComplete: () => { img.setVisible(false); t.state = 'hidden'; },
      });
    };
    const t = this.addTarget({
      id: 'power', kind: 'power' as Kind, tag: 'power' as Tag, z, state: 'hidden' as TState, until: Infinity, power: 'giant' as Power,
      box: () => ({ x: img.x - 44, y: img.y - 44, w: 88, h: 88 }),
      hit: () => { this.sparkFx.explode(10, img.x, img.y); this.sfx('pop', { volume: 0.5, pitch: 1.4 }); vanish(true); },
      leave: () => vanish(false),
    });
    t.show = (pi: number) => {
      t.power = POWERS[pi];
      const x = 150 + this.rand() * 420, y = groundAt(this.P, z) - 150;
      img.setTexture(`snowball.pw.${t.power}`).setPosition(x, y).setScale(0.01).setAlpha(1).setVisible(true);
      glow.setPosition(x, y).setScale(1.1);
      t.state = 'up';
      t.until = this.gt + 6500 * DIFF[this.diff].stay;
      this.tweens.add({ targets: img, scale: 0.5, duration: 420, ease: 'Back.easeOut' });
      this.tweens.add({ targets: glow, alpha: 0.55, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      this.tweens.add({ targets: [img, glow], y: y - 14, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: 420 });
      this.sfx('sparkle', { volume: 0.4 });
      this.puffFx.explode(6, x, y);
    };
    this.powerT = t;
  }

  private spawnPower(): void {
    const t = this.powerT;
    if (!t || t.state !== 'hidden' || this.state !== 'play' || this.mode !== 'endless') return;
    const opts = POWERS.filter((p) => p !== 'tea' || this.hearts < 3);
    t.show?.(POWERS.indexOf(opts[Math.floor(this.rand() * opts.length)]));
  }

  // ════════════════════════════════════ modes: director ════════════════════════════════════

  private directMode(): void {
    const c = this.cfg;
    if (this.state !== 'play' || !c) return;
    const d = DIFF[this.diff], now = this.gt;
    for (const t of this.targets) if (t.state === 'up' && now >= t.until) t.leave();
    if (c.cans > 0 && now >= this.nextCan && this.cansT.filter((k) => k.state === 'up').length < c.cans) {
      const free = this.cansT.filter((k) => k.state === 'hidden');
      if (free.length) this.showCan(free[Math.floor(this.rand() * free.length)]);
      this.nextCan = now + 1800;
    }
    if (this.mode === 'endless' && c.icicles && now >= this.nextIcicle) {
      this.iciclesT.find((t) => t.state === 'gone')?.regrow?.();
      this.nextIcicle = now + 5000;
    }
    const poppers = [...this.kidsT, ...this.crowsT, this.snowmanT, this.fastCrowT, this.sledT].filter((t): t is Target => !!t);
    if (poppers.filter((t) => t.state !== 'hidden').length >= c.budget || now < this.nextSpawn) return;
    const count = this.mode === 'levels' ? LEVELS[this.level].count : undefined;
    const opts: Spawn[] = [];
    const free = (t?: Target) => t?.state === 'hidden';
    for (const s of c.spawn) {
      const ok = s === 'kid' ? this.kidsT.some(free) : s === 'crow' ? this.crowsT.some(free)
        : free(s === 'snowman' ? this.snowmanT : s === 'sled' ? this.sledT : this.fastCrowT);
      if (!ok) continue;
      // the level's goal target shows up more often
      const w = (s === 'kid' ? 2 : 1) + (count?.includes(s as Tag) ? 2 : 0);
      for (let k = 0; k < w; k++) opts.push(s);
    }
    if (!opts.length) return;
    const pick = opts[Math.floor(this.rand() * opts.length)];
    const stay = c.stay * d.stay;
    if (pick === 'kid') {
      const ks = this.kidsT.filter(free);
      ks[Math.floor(this.rand() * ks.length)].show?.(stay, this.rand() < c.friend ? 1 : 0);
    } else if (pick === 'crow') this.crowsT.find(free)?.show?.(this.freePerch(), stay * 1.7);
    else if (pick === 'snowman') this.snowmanT?.show?.(stay * 1.25);
    else if (pick === 'sled') this.sledT?.show?.((c.sled ?? 1) * d.speed);
    else this.fastCrowT?.show?.(this.freePerch(), (1150 * d.stay) / d.speed, 3);
    this.nextSpawn = now + c.gap * (0.8 + 0.4 * this.rand());
  }

  // ════════════════════════════════════ modes: throwing & scoring ════════════════════════════════════

  private throwMode(a: Aim): void {
    this.packed = false;
    this.throws++;
    const from = { x: this.handBall.x, y: this.handBall.y };
    this.handBall.setVisible(false).setScale(0).setPosition(this.hand.x, this.hand.y);
    const giant = this.giantLeft > 0, triple = !giant && this.tripleLeft > 0;
    if (giant) this.giantLeft--;
    if (triple) this.tripleLeft--;
    const offs = triple ? [-95, 0, 95] : [0];
    const gid = ++this.groupSeq;
    this.groups.set(gid, { left: offs.length, hit: false, friend: false });
    for (const o of offs) {
      const x = clamp(a.x + o, 24, W - 24), wx = this.windDrift(a.p), lx = x + wx;
      const s = this.classify(lx, a.y, this.padNow(giant));
      const img = this.flyPool.find((b) => !b.visible) ?? this.flyPool[0];
      img.setVisible(true).setDepth(D.fly).setAlpha(1).setPosition(from.x, from.y);
      this.flying.push({
        img, start: this.gt, dur: flightMs(a.p), spin: (this.rand() - 0.5) * 900, over: s.kind === 'over', g: gid, giant, wx,
        f: { x0: from.x, y0: from.y, x1: lx, y1: a.y, z1: this.zOf(s, a.y), lift: liftFor(from.y, a.y) },
      });
    }
    this.sfx('whoosh', { volume: giant ? 0.55 : 0.4, pitch: (giant ? 0.8 : 1.1) - a.p * 0.2 });
    if (triple) this.sfx('whoosh', { volume: 0.25, pitch: 1.4 });
    this.syncPile();
    if (this.kid) {
      this.kid.lookAt(a.x < this.kid.x ? this.kid.x - 10 : W);
      this.tweens.add({ targets: this.kid, y: H - 162, duration: 110, yoyo: true, ease: 'Sine.easeOut' });
    }
    this.setHint('');
    this.updateModeHud();
  }

  private landMode(fl: Flying): void {
    const { x1: x, y1: y } = fl.f;
    const grp = this.groups.get(fl.g ?? -1);
    if (fl.over) this.sfx('snowstep', { volume: 0.12, pitch: 0.8 });
    else if (this.state !== 'play') this.surfaceFx(x, y);
    else {
      const pad = this.padNow(!!fl.giant);
      const hit: Target[] = [];
      if (fl.giant) {
        // a giant ball can bowl over up to 3 targets at once
        for (const t of this.targets) {
          if (t.state !== 'up') continue;
          const b = t.box();
          if (b.h > 4 && inRect({ x: b.x - pad, y: b.y - pad, w: b.w + 2 * pad, h: b.h + 2 * pad }, x, y)) hit.push(t);
        }
        hit.sort((p, q) => p.z - q.z).splice(3);
        this.puffFx.explode(14, x, y);
        this.cameras.main.shake(140, 0.004);
      } else {
        const s = this.classify(x, y, pad);
        if (s.kind === 'target') hit.push(s.t);
      }
      if (!hit.length) this.surfaceFx(x, y);
      for (const t of hit) {
        if (t.friend) { if (grp) grp.friend = true; this.friendHit(t, x, y); } else { if (grp) grp.hit = true; this.modeHit(t, x, y); }
      }
    }
    if (grp && --grp.left <= 0) {
      this.groups.delete(fl.g!);
      this.resolveThrow(grp.hit, grp.friend);
    }
  }

  private surfaceFx(x: number, y: number): void {
    const s = this.classify(x, y);
    if (s.kind === 'surface') {
      this.splat(x, y, s.z, s.depth, s.ground);
      this.puffFx.explode(s.ground ? 7 : 5, x, y);
      this.sfx(s.ground ? 'splat' : 'thud', { volume: s.ground ? 0.3 : 0.25, pitch: 1.1 - (s.z - 1) * 0.1 });
    } else this.sfx('snowstep', { volume: 0.12, pitch: 0.8 });
  }

  private modeHit(t: Target, x: number, y: number): void {
    this.hits++;
    this.combo++;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    const tag = t.tag ?? (t.kind as Tag);
    this.puffFx.explode(8, x, y);
    this.sparkFx.explode(6, x, y);
    this.sfx('splat', { volume: 0.35 });
    t.hit(x, y);
    if (this.mode === 'levels') {
      const L = LEVELS[this.level];
      if (L.goal === 'combo') this.got = Math.max(this.got, this.combo);
      else if (!L.count || L.count.includes(tag)) this.got++;
      this.float(x, y - 20, L.goal === 'combo' ? this.tt('combo', { n: this.combo }) : `${Math.min(this.got, this.need)}/${this.need}`, FOCAL.gold, 40);
      if (this.combo >= 2) this.sfx('ding', { volume: 0.22, pitch: 1 + Math.min(this.combo, 6) * 0.08 });
      this.updateModeHud(true);
      if (this.got >= this.need && !this.result) {
        this.result = 'win';
        this.state = 'ending';
        this.time.delayedCall(500, () => this.endLevel());
      }
      return;
    }
    // endless: points × combo multiplier
    const m = multOf(this.combo), before = multOf(this.combo - 1);
    const pts = POINTS[tag] * m;
    this.score += pts;
    this.waveHits++;
    this.float(x, y - 20, `+${pts}`, FOCAL.gold, 40);
    if (m > before) {
      this.time.delayedCall(180, () => this.float(x, y - 75, this.tt('m.mult', { n: m }), 0xffe9a8, 36));
      this.sfx('ding', { volume: 0.3, pitch: 1 + m * 0.1 });
      this.juice.sparkle(this.mh.mult.x, this.mh.mult.y, FOCAL.gold, 6);
    }
    if (t.kind === 'power') this.applyPower((t as Target & { power: Power }).power, x, y);
    if (this.combo > 0 && this.combo % 6 === 0) this.time.delayedCall(600, () => this.spawnPower());
    this.updateModeHud(true);
    if (this.waveHits === waveNeed(this.wave)) this.time.delayedCall(450, () => { if (this.state === 'play') this.nextWave(); });
  }

  private friendHit(t: Target, x: number, y: number): void {
    this.combo = 0;
    this.puffFx.explode(8, x, y);
    this.sfx('splat', { volume: 0.3 });
    this.sfx('wrong', { volume: 0.35 });
    t.hit(x, y);
    if (this.mode === 'levels') {
      if (!this.result) { this.result = 'friend'; this.state = 'ending'; this.time.delayedCall(900, () => this.endLevel()); }
    } else this.loseHeart();
  }

  /** Called once per throw (all balls of a triple shot landed). */
  private resolveThrow(hit: boolean, friend: boolean): void {
    if (hit) this.missStreak = 0;
    else {
      this.combo = 0;
      if (!friend && this.mode === 'endless' && this.state === 'play') {
        this.missStreak++;
        const need = this.fast ? 2 : DIFF[this.diff].streak;
        if (this.missStreak >= need) { this.missStreak = 0; this.loseHeart(); }
        else if (this.missStreak === need - 1 && this.hearts > 0) this.juice.wobble(this.mh.hearts[this.hearts - 1], 14);
      }
    }
    this.updateModeHud();
    if (this.mode === 'levels' && this.state === 'play' && this.throws >= this.ballLimit && !this.flying.some((f) => !f.friendly)) {
      this.result = 'balls';
      this.state = 'ending';
      this.time.delayedCall(400, () => this.endLevel());
    }
  }

  private loseHeart(): void {
    if (this.hearts <= 0 || this.state !== 'play') return;
    this.hearts--;
    const h = this.mh.hearts[this.hearts];
    this.tweens.killTweensOf(h);
    h.setAngle(0);
    h.setScale(0.55);
    this.tweens.add({ targets: h, scale: 0.9, duration: 140, yoyo: true, ease: 'Sine.easeOut' });
    this.juice.puff(h.x, h.y, 0xff9aa8, 8);
    this.cameras.main.shake(200, 0.006);
    this.sfx('wrong', { volume: 0.4, pitch: 0.8 });
    this.float(W / 2, this.fenceTop - 40, this.tt('m.heart'), 0xff8a9a, 46);
    this.updateModeHud();
    if (this.hearts <= 0) {
      this.state = 'ending';
      this.time.delayedCall(700, () => this.gameOver());
    }
  }

  private applyPower(p: Power, x: number, y: number): void {
    this.float(x, y - 60, this.tt(`p.${p}`), 0xbfe6ff, 34);
    this.sfx('magic', { volume: 0.45 });
    this.juice.sparkle(x, y, 0xbfe6ff, 12);
    if (p === 'giant') { this.giantLeft = 3; this.tripleLeft = 0; }
    else if (p === 'triple') { this.tripleLeft = 3; this.giantLeft = 0; }
    else if (p === 'slow') {
      this.slowLeft = 6000;
      this.tweens.timeScale = 0.5;
      this.time.timeScale = 0.5;
      this.tweens.killTweensOf(this.mh.slow);
      this.tweens.add({ targets: this.mh.slow, alpha: 1, duration: 200 });
    } else {
      if (this.hearts < 3) {
        const h = this.mh.hearts[this.hearts];
        this.hearts++;
        this.tweens.add({ targets: h, scale: { from: 0.2, to: 0.55 }, duration: 420, ease: 'Back.easeOut' });
        this.puffFx.explode(6, h.x, h.y - 20);
      } else this.score += 50;
      this.sfx('pour', { volume: 0.3 });
    }
    this.updateModeHud();
  }

  /** Per frame (cheap): slow-mo countdown, gusts, level clock. `dt` is real time. */
  private tickMode(dt: number): void {
    if (this.slowLeft > 0) {
      this.slowLeft -= dt;
      if (this.slowLeft <= 0) {
        this.slowLeft = 0;
        this.tweens.timeScale = 1;
        this.time.timeScale = 1;
        this.tweens.add({ targets: this.mh.slow, alpha: 0, duration: 400 });
      }
    }
    if (this.cfg?.gust && this.windBase) {
      const k = 0.55 + 0.45 * Math.sin(this.gt / 1100);
      this.wind = this.windBase * k;
      this.mh.warrow.setScale(Math.sign(this.windBase) * (0.6 + 0.5 * k), 0.6 + 0.5 * k);
    }
    if (this.mode === 'levels' && this.state === 'play' && this.levelEnd) {
      const left = this.levelEnd - this.gt, sec = Math.max(0, Math.ceil(left / 1000));
      if (sec !== this.lastSec) {
        this.lastSec = sec;
        this.mh.sub.setText(`⏱ ${sec}`).setColor(hex(sec <= 5 ? 0xff9a9a : FOCAL.snow));
        if (sec <= 5 && sec > 0) { this.sfx('tick', { volume: 0.3 }); this.juice.pop(this.mh.sub, 0.2); }
      }
      if (left <= 0 && !this.flying.some((f) => !f.friendly)) {
        this.result = 'time';
        this.state = 'ending';
        this.endLevel();
      }
    }
  }

  // ════════════════════════════════════ modes: endings ════════════════════════════════════

  private leaveAll(): void {
    this.hidePreview();
    this.down = null;
    for (const t of this.targets) if (t.state === 'up' && t.kind !== 'icicle' && t.kind !== 'can') t.leave();
  }

  private endLevel(): void {
    this.state = 'ending';
    this.leaveAll();
    const won = this.result === 'win';
    const flakes = flakesOf(won, this.hits, this.throws);
    const acc = this.throws ? Math.round((this.hits / this.throws) * 100) : 0;
    if (won) {
      const lv = this.prog.lv[this.diff];
      lv[this.level] = Math.max(lv[this.level], flakes);
      this.saveProgress();
      this.sessQ = Math.max(this.sessQ, levelQuality(this.level, flakes, this.diff));
      this.kid?.lookAt(this.kid.x);
      this.kid?.cheer();
      this.sfx('magic', { volume: 0.4 });
    }
    const last = this.level >= LEVELS.length - 1;
    this.time.delayedCall(won ? 900 : 500, () => {
      const buttons: { key: string; text: string; fill: number; onTap: () => void }[] = [{ key: 'again', text: this.tt('m.again'), fill: FOCAL.tangerine, onTap: () => this.restartWith('levels', this.level) }];
      if (won && !last) buttons.push({ key: 'next', text: this.tt('m.next'), fill: FOCAL.pine, onTap: () => this.restartWith('levels', this.level + 1) });
      buttons.push({ key: 'levels', text: this.tt('m.levels'), fill: 0x3f6fb0, onTap: () => this.restartWith('levels') });
      const r = resultCard(this, {
        head: won ? this.tt('m.win') : this.tt('m.lose'),
        lines: won ? [this.tt('m.acc', { n: acc }), this.tt(`lv.${LEVELS[this.level].key}`)] : [this.tt(`m.lose.${this.result}`), this.tt('m.acc', { n: acc })],
        flakes, buttons,
      }, (x, y, c) => this.juice.sparkle(x, y, c, 10));
      this.menu = r.c; this.ui = r.ui;
      this.state = 'done';
    });
  }

  private gameOver(): void {
    if (this.state === 'done') return;
    this.state = 'ending';
    this.leaveAll();
    this.slowLeft = Math.min(this.slowLeft, 1);
    const rec = this.saveBest();
    this.time.delayedCall(800, () => {
      if (rec) { this.kid?.cheer(); this.juice.sparkle(W / 2, H / 2 - 120, FOCAL.gold, 16); }
      const r = resultCard(this, {
        head: this.tt('m.over'), big: String(this.score), record: rec ? this.tt('m.record') : undefined,
        lines: [this.tt('m.waveN', { n: this.wave }), this.tt('m.best', { n: this.prog.best[this.diff] })],
        buttons: [
          { key: 'again', text: this.tt('m.again'), fill: FOCAL.tangerine, onTap: () => this.restartWith('endless') },
          { key: 'done', text: this.tt('m.done'), fill: FOCAL.pine, onTap: () => this.restartWith() },
        ],
      }, (x, y, c) => this.juice.sparkle(x, y, c, 10));
      this.menu = r.c; this.ui = r.ui;
      this.state = 'done';
    });
  }

  /** Endless: save the best score; true on a new record. Also folds the run into the session quality. */
  private saveBest(): boolean {
    const rec = this.score > this.prog.best[this.diff];
    if (rec) this.prog.best[this.diff] = this.score;
    this.saveProgress();
    this.sessQ = Math.max(this.sessQ, endlessQuality(this.score, this.diff));
    return rec;
  }

  /**
   * ← (and the system back, src/core/back.ts) steps back one screen: a level / its result → the level grid, an
   * endless run / the normal round / their result → the mode picker, the grid → the picker, the picker → home.
   * Leaving from the picker pays this visit's best mode quality through ChoreScene.complete() exactly once (stars
   * once per day, a replay only pays the improvement); the normal round already paid when it ended.
   */
  protected exitToHub(): void {
    if (this.paid) { super.exitToHub(); return; }
    if (this.mode === 'endless' && this.state === 'play' && this.score > 0) this.saveBest();
    if (this.screen === 'grid') { this.mode = 'normal'; this.showPicker(); return; }
    if (this.screen !== 'picker') { this.restartWith(this.mode === 'levels' ? 'levels' : undefined); return; }
    if (this.sessQ > 0) {
      this.paid = true;
      this.state = 'done';
      this.closeMenu();
      this.complete({ quality: this.sessQ });
      return;
    }
    super.exitToHub();
  }

  // ════════════════════════════════════ modes: HUD ════════════════════════════════════

  private buildModeHud(): void {
    const R = this.rows;
    const style = { fontFamily: FONT_UI, fontSize: '32px', color: hex(FOCAL.snow), fontStyle: 'bold' };
    const bg = (w: number, h: number) => {
      const g = this.add.graphics();
      g.fillStyle(FOCAL.ink, 0.55);
      g.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
      return g;
    };
    const box = this.add.container(R.right - 130, R.top + 38).setDepth(D.hud).setVisible(false);
    const icon = this.add.image(-92, 0, 'snowball.ring').setScale(0.3).setTint(FOCAL.gold);
    const main = this.add.text(-66, 1, '', style).setOrigin(0, 0.5);
    box.add([bg(260, 76), icon, main]);
    const subBox = this.add.container(R.right - 130, R.top + 116).setDepth(D.hud).setVisible(false);
    const sub = this.add.text(0, 1, '', { ...style, fontSize: '28px' }).setOrigin(0.5);
    subBox.add([bg(190, 60), sub]);
    const hearts = [0, 1, 2].map((i) => this.add.image(R.right - 182 + i * 52, R.top + 116, 'snowball.heart').setScale(0.55).setDepth(D.hud).setVisible(false));
    const mult = this.add.text(R.right - 130, R.top + 172, '', {
      fontFamily: FONT_ROUND, fontSize: '40px', color: hex(FOCAL.gold), fontStyle: 'bold', stroke: hex(FOCAL.ink), strokeThickness: 6,
    }).setOrigin(0.5).setDepth(D.hud).setVisible(false);
    const wind = this.add.container(W / 2, R.top + 38).setDepth(D.hud).setVisible(false);
    const a = this.add.graphics();
    a.fillStyle(0xdff0ff, 1); a.fillRoundedRect(-30, -5, 48, 10, 5); a.fillTriangle(14, -15, 36, 0, 14, 15);
    a.fillStyle(0xdff0ff, 0.5); a.fillRoundedRect(-48, -17, 24, 6, 3); a.fillRoundedRect(-44, 11, 20, 6, 3);
    const warrow = this.add.container(0, -8, [a]);
    wind.add([bg(170, 76), warrow, this.add.text(0, 24, this.tt('m.wind'), { fontFamily: FONT_UI, fontSize: '20px', color: hex(0xdff0ff) }).setOrigin(0.5)]);
    this.tweens.add({ targets: a, x: 6, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const slow = this.add.rectangle(W / 2, H / 2, W, H, 0x9fd0ff, 0.16).setAlpha(0).setDepth(1985);
    const pw = this.add.container(W - 96, this.fortTop - 118).setDepth(D.hud - 1).setVisible(false);
    const pwIcon = this.add.image(0, 0, 'snowball.pw.giant').setScale(0.42);
    const pwN = this.add.text(30, 22, '', { ...style, fontSize: '26px', stroke: hex(FOCAL.ink), strokeThickness: 5 }).setOrigin(0.5);
    pw.add([pwIcon, pwN]);
    this.mh = { box, icon, main, subBox, sub, hearts, mult, wind, warrow, slow, pw, pwIcon, pwN };
  }

  private updateModeHud(pop = false): void {
    const m = this.mh;
    if (this.mode === 'levels') {
      m.main.setText(`${Math.min(this.got, this.need)} / ${this.need}`);
      if (!this.levelEnd && this.ballLimit !== Infinity) m.sub.setText(`● ${Math.max(0, this.ballLimit - this.throws)}`);
    } else if (this.mode === 'endless') {
      m.main.setText(String(this.score));
      m.hearts.forEach((h, i) => h.setTint(i < this.hearts ? 0xffffff : 0x4a5266).setAlpha(i < this.hearts ? 1 : 0.55));
      const k = multOf(this.combo);
      m.mult.setVisible(k > 1).setText(`×${k}`);
    }
    if (pop) this.juice.pop(m.main, 0.25);
    const n = this.giantLeft || this.tripleLeft;
    m.pw.setVisible(n > 0);
    if (n > 0) { m.pwIcon.setTexture(this.giantLeft ? 'snowball.pw.giant' : 'snowball.pw.triple'); m.pwN.setText(`×${n}`); }
  }

  // ════════════════════════════════════ tests ════════════════════════════════════

  private exposeDebug(): void {
    const scene = this;
    (window as unknown as { __snowball?: unknown }).__snowball = {
      info: () => ({
        state: scene.state,
        mode: scene.mode,
        diff: scene.diff,
        ui: { ...scene.ui },
        level: scene.mode === 'levels' ? {
          idx: scene.level, need: scene.need, got: scene.got, result: scene.result,
          timeLeft: scene.levelEnd ? Math.max(0, Math.round(scene.levelEnd - scene.gt)) : -1,
          ballsLeft: scene.ballLimit === Infinity ? -1 : scene.ballLimit - scene.throws, wind: Math.round(scene.wind),
        } : null,
        endless: scene.mode === 'endless' ? {
          score: scene.score, hearts: scene.hearts, wave: scene.wave, mult: multOf(scene.combo), missStreak: scene.missStreak,
          giant: scene.giantLeft, triple: scene.tripleLeft, slow: Math.round(scene.slowLeft), wind: Math.round(scene.wind),
        } : null,
        progress: scene.prog,
        sessionQuality: scene.sessQ,
        throws: scene.throws,
        hits: scene.hits,
        left: scene.ballLimit === Infinity ? -1 : scene.ballLimit - scene.throws,
        combo: scene.combo,
        packed: scene.packed,
        flying: scene.flying.filter((f) => !f.friendly).length,
        phase: scene.ph,
        H,
        pile: { ...scene.pileTouch },
        hand: { ...scene.hand },
        targets: scene.targets.filter((t) => t.state === 'up').map((t) => {
          const b = t.box();
          return {
            id: t.id, kind: t.kind, tag: t.tag ?? t.kind, friend: !!t.friend, z: t.z, x: Math.round(b.x + b.w / 2), y: Math.round(b.y + b.h / 2), w: Math.round(b.w), h: Math.round(b.h),
            timeLeft: t.until === Infinity ? -1 : Math.round(t.until - scene.gt),
          };
        }),
      }),
      /** finger path (game units) that throws at (x, y): press on the pile, pull to `to`, release */
      pullFor: (x: number, y: number) => {
        const d = pullFor(scene.aimCfg, x, y);
        return { from: [scene.pileTouch.x, scene.pileTouch.y], to: [scene.pileTouch.x + d.dx, scene.pileTouch.y + d.dy] };
      },
      /** jump into a mode (restarts the scene): start('levels', 0) · start('levels') → grid · start('endless') */
      start: (mode: Mode, level?: number, diff?: Diff) => scene.scene.restart({ mode, level, diff: diff ?? scene.diff, sessQ: scene.sessQ }),
      /** endless: grant a power-up right now */
      power: (p: Power) => scene.applyPower(p, W / 2, H / 2),
    };
  }
}
