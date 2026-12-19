import { addSnowStreaks, applyCinematicLook } from '../../core/look';
import Phaser from 'phaser';
import { ChoreScene } from '../../core/ChoreScene';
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

type Img = Phaser.GameObjects.Image;
type Txt = Phaser.GameObjects.Text;
type Kind = 'kid' | 'crow' | 'can' | 'icicle' | 'snowman';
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
  private state: 'play' | 'ending' | 'done' = 'play';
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

  preload(): void {
    preloadKid(this);
  }

  protected build(): void {
    this.resetState();
    bakeAll(this);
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
    this.buildHud();

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.onDown(p));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.onMove(p));
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => this.onUp(p));
    const onUpdate = (_t: number, dt: number) => { this.gt += Math.min(dt, 100); this.tick(this.gt); };
    this.events.on('update', onUpdate);
    this.events.once('shutdown', () => this.events.off('update', onUpdate));
    this.time.addEvent({ delay: 350, loop: true, callback: () => this.direct() });

    this.nextSpawn = this.gt + 1400;
    this.nextCan = this.gt + 3000;
    this.setHint(this.tt('pack'));
    this.exposeDebug();
  }

  private resetState(): void {
    Object.assign(this, {
      state: 'play', gt: 0, throws: 0, hits: 0, combo: 0, bestCombo: 0, packed: false, everPacked: false, down: null, aim: null,
      armed: false, hintStage: 0, pile: [], dots: [], flyPool: [], flyShadows: [], flying: [], splats: [], splatIdx: 0, texts: [], textIdx: 0,
      targets: [], kidsT: [], crowsT: [], cansT: [], snowmanT: undefined, kid: undefined, surfaces: [],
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
    for (let i = 0; i < 5; i++) {
      this.flyPool.push(this.add.image(0, 0, 'snowball.ballFly').setVisible(false).setDepth(D.fly).setTint(this.ext));
      this.flyShadows.push(this.add.image(0, 0, 'snowball.shadow').setVisible(false).setDepth(D.dots - 0.5));
    }
    for (let i = 0; i < 16; i++) this.splats.push(this.add.image(0, 0, 'snowball.splat').setVisible(false).setTint(this.ext));
    for (let i = 0; i < 6; i++) {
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
    const c = this.add.container(x, y).setDepth(D.hud);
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

  private addTarget<T extends Target>(t: T): T {
    this.targets.push(t);
    return t;
  }

  private makeKid(i: number, x: number, look: number): void {
    const hiddenY = this.fenceTop + SIZE.kid.h + 6;
    const upY = this.fenceTop + 30;
    const c = this.add.container(x, hiddenY).setDepth(D.kids);
    const face = this.add.image(0, 0, `snowball.kid${look}`).setOrigin(0.5, 1).setScale(1 / RES).setTint(this.ext);
    const splat = this.add.image(0, 0, 'snowball.splat').setScale(0.3 / RES).setVisible(false).setTint(this.ext);
    c.add([face, splat]);
    const mitts = this.add.image(x, this.fenceTop + 2, `snowball.mitt${look}`).setScale(1 / RES).setDepth(D.mitts).setTint(this.ext).setAlpha(0);
    let throwTimer: Phaser.Time.TimerEvent | undefined;
    const t = this.addTarget({
      id: `kid${i}`, kind: 'kid' as Kind, z: Z.fence, state: 'hidden' as TState, until: Infinity, x,
      box: () => ({ x: x - 44, y: c.y - SIZE.kid.h + 4, w: 88, h: Math.max(0, this.fenceTop + 6 - (c.y - SIZE.kid.h + 4)) }),
      hit: (hx: number, hy: number) => {
        t.state = 'busy';
        throwTimer?.remove(false);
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
          onComplete: () => { t.state = 'hidden'; face.setTexture(`snowball.kid${look}`); splat.setVisible(false); },
        });
      },
    });
    const show = (ms: number) => {
      t.state = 'up';
      t.until = this.gt + ms;
      this.tweens.killTweensOf(c);
      this.tweens.add({ targets: c, y: upY, duration: 320, ease: 'Back.easeOut' });
      this.tweens.add({ targets: mitts, alpha: 1, duration: 200, delay: 120 });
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

  private makeCrow(i: number): void {
    const img = this.add.image(-100, -100, 'snowball.crow').setOrigin(0.5, 1).setScale(0.8 / RES).setTint(this.ext).setVisible(false);
    let s = 0.8;
    let bob: Phaser.Tweens.Tween | undefined;
    const flyOff = (indignant: boolean) => {
      bob?.remove(); bob = undefined;
      t.state = 'busy';
      img.setTexture('snowball.crowFly');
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
      id: `crow${i}`, kind: 'crow' as Kind, z: Z.fence as number, state: 'hidden' as TState, until: Infinity, perch: -1,
      box: () => ({ x: img.x - 44 * s, y: img.y - 74 * s - 6, w: 88 * s, h: 74 * s + 8 }),
      hit: (hx: number, hy: number) => {
        this.bubble(img.x, img.y - 80 * s, this.tt('caw'));
        this.featherFx.explode(7, hx, hy);
        this.sfx('paper', { volume: 0.5, pitch: 1.3 });
        this.sfx('caw', { volume: 0.35, pitch: 0.7 });
        flyOff(true);
      },
      leave: () => flyOff(false),
    });
    (t as unknown as { show: (p: number, ms: number) => void }).show = (pi: number, ms: number) => {
      const p = this.perches()[pi];
      t.perch = pi; t.z = p.z; s = p.s;
      t.state = 'busy';
      t.until = Infinity;
      const fromX = p.x < W / 2 ? -60 : W + 60;
      img.setVisible(true).setPosition(fromX, p.y - 240).setTexture('snowball.crowFly').setDepth(p.depth).setFlipX(fromX > p.x)
        .setScale(s / RES).setAngle(0);
      this.tweens.add({ targets: img, scaleY: { from: (s * 0.75) / RES, to: (s * 1.05) / RES }, duration: 140, yoyo: true, repeat: 4 });
      this.tweens.add({
        targets: img, x: p.x, y: p.y, duration: 900, ease: 'Sine.easeOut',
        onComplete: () => {
          img.setTexture('snowball.crow').setScale(s / RES).setFlipX(p.flip);
          this.juice.squash(img, 0.08);
          t.state = 'up';
          t.until = this.gt + ms;
          bob = this.tweens.add({ targets: img, angle: { from: -3, to: 4 }, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: 300 });
        },
      });
    };
    this.crowsT.push(t);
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
    this.tweens.add({ targets: img, angle: { from: -1.5, to: 1.5 }, duration: 1600 + i * 130, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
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
    if (this.throws >= ROUND_BALLS) return;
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
    const left = ROUND_BALLS - this.throws - (this.packed ? 1 : 0);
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
    const s = this.classify(a.x, a.y);
    const z1 = this.zOf(s, a.y);
    const f: Flight = { x0: this.hand.x, y0: this.hand.y, x1: a.x, y1: a.y, z1, lift: liftFor(this.hand.y, a.y) };
    const n = this.dots.length;
    for (let i = 0; i < n; i++) {
      const t = (i + 1) / (n + 1);
      const q = flightAt(f, t);
      this.dots[i].setVisible(true).setPosition(q.x, q.y).setScale((0.5 + 0.5 * q.s) / RES).setAlpha(0.95 - 0.35 * t);
    }
    const onTarget = s.kind === 'target';
    this.ring.setVisible(true).setPosition(a.x, a.y).setScale(clamp(1.1 / z1, 0.4, 1) * 0.55)
      .setTint(onTarget ? FOCAL.gold : 0xffffff);
  }

  private hidePreview(): void {
    for (const d of this.dots) d.setVisible(false);
    this.ring.setVisible(false);
  }

  // ════════════════════════════════════ throwing ════════════════════════════════════

  private classify(x: number, y: number): Surface {
    // targets, nearest first
    let best: Target | undefined;
    for (const t of this.targets) {
      if (t.state !== 'up') continue;
      const b = t.box();
      if (b.h > 4 && inRect(b, x, y) && (!best || t.z < best.z)) best = t;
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
        fl.img.setPosition(q.x, q.y).setScale(BALL_K * q.s).setAngle(fl.spin * t);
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
        this.complete({ quality: q }, { hits: this.hits, throws: this.throws, bestCombo: this.bestCombo, day: dayKey() });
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

  // ════════════════════════════════════ tests ════════════════════════════════════

  private exposeDebug(): void {
    const scene = this;
    (window as unknown as { __snowball?: unknown }).__snowball = {
      info: () => ({
        state: scene.state,
        throws: scene.throws,
        hits: scene.hits,
        left: ROUND_BALLS - scene.throws,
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
            id: t.id, kind: t.kind, z: t.z, x: Math.round(b.x + b.w / 2), y: Math.round(b.y + b.h / 2), w: Math.round(b.w), h: Math.round(b.h),
            timeLeft: t.until === Infinity ? -1 : Math.round(t.until - scene.gt),
          };
        }),
      }),
      /** finger path (game units) that throws at (x, y): press on the pile, pull to `to`, release */
      pullFor: (x: number, y: number) => {
        const d = pullFor(scene.aimCfg, x, y);
        return { from: [scene.pileTouch.x, scene.pileTouch.y], to: [scene.pileTouch.x + d.dx, scene.pileTouch.y + d.dy] };
      },
    };
  }
}
