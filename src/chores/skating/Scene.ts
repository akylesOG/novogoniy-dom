import { addLightSpill, addSnowStreaks, applyCinematicLook } from '../../core/look';
import Phaser from 'phaser';
import { ChoreScene } from '../../core/ChoreScene';
import { dayKey, phase as clockPhase, type DayPhase } from '../../core/clock';
import { store } from '../../core/save';
import { FOCAL, FONT_UI, H, PALETTES, W, hex, lerpColor } from '../../core/style';
import { pill } from '../../core/ui';
import { createKid, preloadKid, type Kid } from '../../kid';
import { canvasTex, css } from '../../scenes/map/canvas';
import { EXTERIOR_TINT } from '../../scenes/hub/paint';
import { addBackdrop, addSnow } from '../../world';
import { bakeHoop, bakeLantern, bakeNet, bakePuck, bakeScene, geoFor, sceneKey, type Geo } from './art';
import {
  PHYS, figurePath, planFor, qualityOf, ringPoints, rng, stepSkater, type GoalKind, type Plan, type Pt, type Skater, type Variant,
} from './rink';

type Img = Phaser.GameObjects.Image;
type State = 'play' | 'end' | 'done';

interface Ring { x: number; y: number; img: Img; shadow: Img; done: boolean }
interface StarObj { x: number; y: number; img: Img; glow: Img; got: boolean; ph: number }
interface Lantern { x: number; y: number; post: Img; glass: Img; glow: Img; lit: boolean }
interface Villager { kid: Kid; a: number; v: number; cx: number; cy: number; rx: number; ry: number }

/** Kid scale at perspective 1. */
const KS = 0.24;
const SPIN_T = 0.95;
const D = { scene: 0, trail: 2, guide: 3, shadow: 4, y: 10, hud: 2000 } as const;
const depthAt = (y: number) => D.y + y * 0.01;

/**
 * SKATING on the village pond (room 'pond', reached from the village map).
 *   Hold a finger on the ice → the kid pushes off and curves towards it; let go → glides on (low friction).
 *   Goals (seeded by day): skate through the hoops in order to draw a figure (circle / eight / heart / snowflake),
 *   pick up stars round the rink, double-tap for a twirl. Replays unlock: eight + twirl → pair → night lanterns → hockey.
 *   Never fails; ends when every goal is done, on «Хватит кататься», or after a calm time cap.
 */
export default class SkatingScene extends ChoreScene {
  private plan!: Plan;
  private G!: Geo;
  private ph: DayPhase = 'day';
  private state: State = 'play';
  private gt = 0;
  private acc = 0;
  private sk: Skater = { x: 0, y: 0, heading: -Math.PI / 2, speed: 0, turn: 0 };
  private inp = { down: false, tx: 0, ty: 0 };
  private lastDown = { t: -9999, x: 0, y: 0 };
  private spinT = 0;
  private spins = 0;
  private lean = 0;
  private kid!: Kid;
  private kidBaseScale = 1;
  private trail!: Phaser.Textures.DynamicTexture;
  private trailTop = 0;
  private lastStamp: Pt = { x: 0, y: 0 };
  private stamped = false;
  private guide!: Img;
  private rings: Ring[] = [];
  private ringIdx = 0;
  private ringR = 48;
  private figureDone = false;
  private stars: StarObj[] = [];
  private starsGot = 0;
  private lanterns: Lantern[] = [];
  private lit = 0;
  private puck?: { x: number; y: number; vx: number; vy: number; img: Img; away: number };
  private net = { x: 0, y: 0, mx: 0, my: 0 };
  private goals = 0;
  private friend?: Kid;
  private friendJoined = false;
  private friendA = 0;
  private hands?: Phaser.GameObjects.Graphics;
  private villagers: Villager[] = [];
  private hudText!: Phaser.GameObjects.Text;
  private hudBg!: Phaser.GameObjects.Graphics;
  private hudC!: Phaser.GameObjects.Container;
  private finishPill?: Phaser.GameObjects.Container;
  private hintStage = 0;
  private hintAt = 0;
  private sndT = 0;
  private bumpT = 0;
  private endAt = 0;
  private exposeT = 0;

  constructor() { super('skating'); }

  preload(): void {
    preloadKid(this);
  }

  protected build(): void {
    Object.assign(this, {
      state: 'play', gt: 0, acc: 0, spinT: 0, spins: 0, lean: 0, rings: [], ringIdx: 0, figureDone: false, stars: [], starsGot: 0,
      lanterns: [], lit: 0, puck: undefined, goals: 0, friend: undefined, friendJoined: false, friendA: 0, hands: undefined,
      villagers: [], finishPill: undefined, hintStage: 0, hintAt: 0, sndT: 0, bumpT: 0, endAt: 0, exposeT: 0, stamped: false,
      inp: { down: false, tx: 0, ty: 0 }, lastDown: { t: -9999, x: 0, y: 0 },
    });
    const q = new URLSearchParams(location.search);
    const fast = q.get('skateFast') === '1';
    const force = (q.get('skateVariant') ?? undefined) as Variant | undefined;
    const runs = q.get('skateRun');
    const timesDone = runs !== null && /^\d+$/.test(runs) ? Number(runs) : store.chore('skating').timesDone;
    this.plan = planFor(timesDone, dayKey(), fast, force);
    this.G = geoFor(H);
    this.ph = this.plan.variant === 'night' ? 'night' : clockPhase();
    const G = this.G;

    addBackdrop(this, { kind: 'outdoor', snow: false, phase: this.plan.variant === 'night' ? 'night' : undefined,
      horizon: Phaser.Math.Clamp(1 - (G.bankTop - 130) / H, 0.6, 0.95) });
    const anchors = bakeScene(this, H, G);
    const ext = EXTERIOR_TINT[this.ph];
    this.add.image(0, G.bankTop, sceneKey(H)).setOrigin(0).setDepth(D.scene).setTint(ext);
    this.sceneLights(anchors);

    // ice scratches: a dynamic texture over the ice, stamped as the blades cut
    this.trailTop = G.ice.cy - G.ice.ry;
    const tKey = 'skating.trail';
    if (this.textures.exists(tKey)) this.textures.remove(tKey);
    this.trail = this.textures.addDynamicTexture(tKey, W, G.ice.ry * 2 + 4)!;
    this.add.image(0, this.trailTop, tKey).setOrigin(0).setDepth(D.trail).setTint(lerpColor(0xffffff, ext, 0.5));

    // start position: bottom middle of the rink
    this.sk = { x: 360, y: G.bounds.cy + G.bounds.ry * 0.9, heading: -Math.PI / 2, speed: 0, turn: 0 };
    this.lastStamp = { x: this.sk.x, y: this.sk.y };

    this.buildFigure();
    if (this.plan.goals.includes('stars')) this.buildStars();
    if (this.plan.goals.includes('lanterns')) this.buildLanterns();
    if (this.plan.goals.includes('puck')) this.buildHockey();
    this.buildVillagers();
    this.buildKid();
    if (this.plan.variant === 'pair') this.buildFriend();
    addSnow(this, { density: this.plan.variant === 'night' ? 0.4 : 0.5, depth: 900 });
    addSnowStreaks(this);
    applyCinematicLook(this);
    this.buildHud();

    this.input.on('pointerdown', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (over && over.length) return; // back button / finish pill / result card
      if (this.state !== 'play') return;
      const now = p.downTime || performance.now(); // wall-clock event time: a slow frame must not split a double tap
      if (now - this.lastDown.t < 340 && Math.hypot(p.x - this.lastDown.x, p.y - this.lastDown.y) < 110) {
        this.spin();
        this.lastDown.t = -9999;
      } else this.lastDown = { t: now, x: p.x, y: p.y };
      this.inp = { down: true, tx: p.x, ty: p.y };
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => { if (this.inp.down) { this.inp.tx = p.x; this.inp.ty = p.y; } });
    const up = () => { this.inp.down = false; };
    this.input.on('pointerup', up);
    this.input.on('pointerupoutside', up);
    const onUpdate = (_t: number, dt: number) => this.tick(Math.min(dt, 100) / 1000);
    this.events.on('update', onUpdate);
    this.events.once('shutdown', () => this.events.off('update', onUpdate));

    this.setHint(this.tt('start'));
    if (this.plan.isNew) this.time.delayedCall(700, () => this.newBanner());
    this.expose();
  }

  // ════════════════════════════ build ════════════════════════════

  private sceneLights(a: ReturnType<typeof bakeScene>): void {
    const glow = PALETTES[this.ph].windowGlow;
    if (glow > 0.3) {
      for (const w of a.windows) {
        const x0 = w[0], y0 = w[1], ww = w[2] - w[0], hh = w[5] - w[1];
        this.add.image(x0, y0, 'px').setOrigin(0).setDisplaySize(ww, hh).setTint(0xffd27a).setAlpha(Math.min(1, (glow - 0.2) / 0.8)).setDepth(D.scene + 0.5);
        this.add.image(x0 + ww / 2, y0 + hh / 2, 'glow').setTint(FOCAL.warmWindow).setBlendMode(Phaser.BlendModes.ADD).setScale(0.45).setAlpha(0.55 * glow).setDepth(D.scene + 0.6);
      }
      this.add.image(a.lamp.x, a.lamp.y, 'glow').setTint(FOCAL.warmWindow).setBlendMode(Phaser.BlendModes.ADD).setScale(1.2).setAlpha(0.8 * glow).setDepth(D.scene + 0.6);
      addLightSpill(this, a.lamp.x, a.lamp.y + 10, 240, 160, FOCAL.warmWindow, 0.3 * glow, D.scene + 0.55);
      this.add.image(a.lamp.x - 30, a.lamp.y + 140, 'glow').setTint(FOCAL.warmWindow).setBlendMode(Phaser.BlendModes.ADD).setScale(2.2, 0.5).setAlpha(0.3 * glow).setDepth(D.scene + 0.6);
    }
    const groups: Img[][] = [[], [], []], glows: Img[][] = [[], [], []];
    const ga = Math.max(0.3, glow);
    a.bulbs.forEach((b, i) => {
      groups[i % 3].push(this.add.image(b.x, b.y, 'dot').setTint(b.c).setScale(0.32).setDepth(D.scene + 0.7));
      glows[i % 3].push(this.add.image(b.x, b.y, 'glow').setTint(b.c).setBlendMode(Phaser.BlendModes.ADD).setScale(0.22).setAlpha(ga).setDepth(D.scene + 0.6));
    });
    for (let i = 0; i < 3; i++) {
      const common = { duration: 1000, delay: i * 470, yoyo: true, repeat: -1, hold: 260, ease: 'Sine.easeInOut' };
      this.tweens.add({ targets: groups[i], alpha: { from: 1, to: 0.5 }, ...common });
      this.tweens.add({ targets: glows[i], alpha: { from: ga, to: ga * 0.2 }, ...common });
    }
    const tint = this.ph === 'night' ? 0x9aa6c4 : this.ph === 'dusk' ? 0xc4bcd8 : 0xe8ecf3;
    this.add.particles(a.chimney.x, a.chimney.y, 'bokeh', {
      speedY: { min: -22, max: -14 }, speedX: { min: 3, max: 10 }, accelerationX: 3,
      scale: { start: 0.3, end: 1.1 }, alpha: { start: 0.65, end: 0 }, lifespan: 5600, frequency: 650, tint,
    }).setDepth(D.scene + 0.4).fastForward(5000);
  }

  /** Map unit figure space to the ice. */
  private figMap = (p: Pt): Pt => {
    const G = this.G;
    return { x: G.ice.cx + p.x * 228, y: G.bounds.cy - 16 + p.y * G.bounds.ry * 0.62 };
  };

  private buildFigure(): void {
    const P = this.plan, G = this.G;
    this.ringR = P.variant === 'pair' ? 62 : P.rings <= 4 ? 56 : 50;
    // the dotted guide of the whole figure, faint on the ice
    const gk = `skating.guide.${P.figure}.${H}`;
    const path = figurePath(P.figure, 160).map(this.figMap);
    canvasTex(this, gk, W, G.ice.ry * 2 + 4, (c) => {
      c.fillStyle = css(0xffffff, 0.9);
      let acc = 0;
      for (let i = 0; i < path.length; i++) {
        const a = path[i], b = path[(i + 1) % path.length];
        acc += Math.hypot(b.x - a.x, b.y - a.y);
        if (acc >= 15) { acc = 0; c.beginPath(); c.arc(a.x, a.y, 3.2 * G.s(a.y), 0, Math.PI * 2); c.fill(); }
      }
    }, 0, this.trailTop);
    this.guide = this.add.image(0, this.trailTop, gk).setOrigin(0).setDepth(D.guide).setAlpha(0.62);
    // hoops along the figure, starting nearest the skater
    const hk = bakeHoop(this);
    const pts = ringPoints(P.figure, P.rings, this.figMap, { x: this.sk.x, y: this.sk.y - 120 });
    for (const p of pts) {
      const s = G.s(p.y);
      const shadow = this.add.image(p.x, p.y, 'dot').setTint(0x5d86a8).setAlpha(0.35).setScale(2.2 * s, 0.6 * s).setDepth(D.shadow);
      const img = this.add.image(p.x, p.y + 2, hk).setOrigin(0.5, 88 / 92).setScale(0.86 * s * (this.ringR / 50)).setDepth(depthAt(p.y) - 0.002);
      this.rings.push({ x: p.x, y: p.y, img, shadow, done: false });
    }
    this.styleRings();
  }

  private styleRings(): void {
    this.rings.forEach((r, i) => {
      if (r.done) return;
      const k = i - this.ringIdx;
      this.tweens.killTweensOf(r.img);
      const base = 0.86 * this.G.s(r.y) * (this.ringR / 50);
      r.img.setScale(base);
      if (k === 0) {
        r.img.setAlpha(1).clearTint();
        this.tweens.add({ targets: r.img, scale: base * 1.12, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
        r.shadow.setAlpha(0.5).setTint(FOCAL.gold);
      } else {
        r.img.setAlpha(k === 1 ? 0.5 : 0.2).setTint(0xdfe8f5);
        r.shadow.setAlpha(k === 1 ? 0.25 : 0.12).setTint(0x5d86a8);
      }
    });
  }

  private buildStars(): void {
    const G = this.G, r = rng(`skating-stars:${dayKey()}`);
    const n = this.plan.stars;
    for (let i = 0; i < n; i++) {
      let p: Pt = { x: 0, y: 0 };
      for (let tries = 0; tries < 30; tries++) {
        const a = ((i + r() * 0.7) / n) * Math.PI * 2;
        const k = 0.72 + r() * 0.22;
        p = { x: G.bounds.cx + Math.cos(a) * G.bounds.rx * k, y: G.bounds.cy + Math.sin(a) * G.bounds.ry * k };
        if (this.rings.every((q) => Math.hypot(q.x - p.x, q.y - p.y) > 70) && Math.hypot(p.x - this.sk.x, p.y - this.sk.y) > 90) break;
      }
      const s = G.s(p.y);
      const glow = this.add.image(p.x, p.y - 34 * s, 'glow').setTint(FOCAL.gold).setBlendMode(Phaser.BlendModes.ADD).setScale(0.5 * s).setAlpha(0.6).setDepth(depthAt(p.y) - 0.001);
      const img = this.add.image(p.x, p.y - 34 * s, 'star').setTint(FOCAL.gold).setScale(0.56 * s).setDepth(depthAt(p.y));
      this.add.image(p.x, p.y, 'dot').setTint(0x5d86a8).setAlpha(0.25).setScale(1.2 * s, 0.35 * s).setDepth(D.shadow);
      this.stars.push({ x: p.x, y: p.y, img, glow, got: false, ph: r() * 6 });
    }
  }

  private buildLanterns(): void {
    const G = this.G, key = bakeLantern(this);
    const n = this.plan.lanterns;
    const angles = n <= 3 ? [205, 335, 90] : [200, 245, 295, 340, 30, 150];
    for (let i = 0; i < n; i++) {
      const a = (angles[i] * Math.PI) / 180;
      const x = G.ice.cx + Math.cos(a) * (G.ice.rx - 4), y = G.ice.cy + Math.sin(a) * (G.ice.ry + 2);
      const s = G.s(y);
      const post = this.add.image(x, y + 4, key).setOrigin(0.5, 118 / 120).setScale(s * 0.95).setDepth(depthAt(y)).setTint(EXTERIOR_TINT[this.ph]);
      const gy = y + 4 - (118 - 24) * s * 0.95;
      const glass = this.add.image(x, gy, 'px').setDisplaySize(16 * s, 20 * s).setTint(0x8f98a8).setDepth(depthAt(y) + 0.0005);
      const glow = this.add.image(x, gy, 'glow').setTint(FOCAL.warmWindow).setBlendMode(Phaser.BlendModes.ADD).setScale(0).setAlpha(0).setDepth(depthAt(y) + 0.001);
      this.lanterns.push({ x, y, post, glass, glow, lit: false });
    }
  }

  private buildHockey(): void {
    const G = this.G;
    const nk = bakeNet(this);
    const nx = G.bounds.cx + G.bounds.rx - 92, ny = G.bounds.cy + 34;
    this.add.image(nx, ny, nk).setOrigin(0, 92 / 96).setDepth(depthAt(ny)).setTint(EXTERIOR_TINT[this.ph]);
    this.net = { x: nx, y: ny, mx: nx + 14, my: ny - 22 };
    const pk = bakePuck(this);
    const p = { x: G.ice.cx - 70, y: G.bounds.cy + 10 };
    this.puck = { ...p, vx: 0, vy: 0, img: this.add.image(p.x, p.y, pk).setOrigin(0.5, 0.65).setDepth(depthAt(p.y)), away: 0 };
  }

  private buildVillagers(): void {
    const G = this.G;
    const top = G.ice.cy - G.ice.ry;
    const looks: { body: 'boy' | 'girl'; outfit: Record<string, string> }[] = [
      { body: 'boy', outfit: { hat: 'hat.pompom.blue', coat: 'coat.padded.blue', scarf: 'scarf.stripe' } },
      { body: 'girl', outfit: { hat: 'hat.pompom.green', coat: 'coat.padded.red', scarf: 'scarf.green' } },
    ];
    looks.forEach((o, i) => {
      const kid = createKid(this, 360, top + 60, { scale: 0.15, override: o });
      kid.setAlpha(0.92);
      this.villagers.push({ kid, a: i * Math.PI, v: i ? -0.32 : 0.27, cx: 360 + (i ? 60 : -40), cy: top + 56 + i * 14, rx: 200 + i * 40, ry: 16 + i * 6 });
    });
  }

  private buildKid(): void {
    const s = this.G.s(this.sk.y);
    this.kid = createKid(this, this.sk.x, this.sk.y, { scale: KS * s });
    this.kidBaseScale = KS * s;
    // skate blades under the boots (kid-local units)
    const blades = this.add.graphics();
    blades.lineStyle(6, 0xc9d2de, 1);
    blades.lineBetween(-44, 6, -4, 6);
    blades.lineBetween(4, 6, 44, 6);
    blades.lineStyle(3, 0x8a96a8, 1);
    for (const x of [-30, -16, 16, 30]) blades.lineBetween(x, 6, x, -2);
    this.kid.add(blades);
    this.kid.setDepth(depthAt(this.sk.y));
  }

  private buildFriend(): void {
    const mine = store.get().kid?.body ?? 'girl';
    const body = mine === 'girl' ? 'boy' : 'girl';
    const p = { x: 540, y: this.G.bounds.cy - this.G.bounds.ry * 0.15 };
    this.friend = createKid(this, p.x, p.y, { scale: KS * this.G.s(p.y),
      override: { body, outfit: body === 'boy' ? { hat: 'hat.earflap', coat: 'coat.puffer', scarf: 'scarf.gold' } : { hat: 'hat.pompom.green', coat: 'coat.furcollar', scarf: 'scarf.blue' } } });
    const blades = this.add.graphics();
    blades.lineStyle(6, 0xc9d2de, 1).lineBetween(-44, 6, -4, 6).lineBetween(4, 6, 44, 6);
    this.friend.add(blades);
    this.friend.setDepth(depthAt(p.y));
    this.hands = this.add.graphics().setDepth(D.y + 50).setVisible(false);
    this.time.delayedCall(900, () => this.friend?.wave());
  }

  private buildHud(): void {
    this.hudBg = this.add.graphics();
    this.hudText = this.add.text(0, 0, '', { fontFamily: FONT_UI, fontSize: '27px', fontStyle: 'bold', color: hex(FOCAL.snow) }).setOrigin(0.5);
    this.hudC = this.add.container(0, this.rows.top + 38, [this.hudBg, this.hudText]).setDepth(D.hud);
    this.updateHud();
  }

  private updateHud(): void {
    const P = this.plan;
    const parts: string[] = [`◯ ${this.ringIdx}/${this.rings.length}`];
    if (P.goals.includes('stars')) parts.push(`★ ${this.starsGot}/${this.stars.length}`);
    if (P.goals.includes('lanterns')) parts.push(`✺ ${this.lit}/${this.lanterns.length}`);
    if (P.goals.includes('puck')) parts.push(`● ${this.goals}/${P.pucks}`);
    if (P.goals.includes('spin')) parts.push(`↻ ${Math.min(this.spins, P.spins)}/${P.spins}`);
    this.hudText.setText(parts.join('   '));
    const w = this.hudText.width + 44, h = 64;
    this.hudBg.clear().fillStyle(FOCAL.ink, 0.5).fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    this.hudC.setX(Math.min(this.rows.right - w / 2, W - w / 2 - 16));
  }

  private newBanner(): void {
    if (this.state !== 'play') return;
    const tag = this.add.text(0, -26, this.tt('newTag'), { fontFamily: FONT_UI, fontSize: '30px', fontStyle: 'bold', color: hex(FOCAL.gold) }).setOrigin(0.5);
    const txt = this.add.text(0, 16, this.tt(`new.${this.plan.variant}`), { fontFamily: FONT_UI, fontSize: '28px', fontStyle: 'bold', color: hex(FOCAL.snow) }).setOrigin(0.5);
    const w = Math.max(tag.width, txt.width) + 70, h = 112;
    const bg = this.add.graphics().fillStyle(FOCAL.ink, 0.72).fillRoundedRect(-w / 2, -h / 2, w, h, 36)
      .lineStyle(3, FOCAL.gold, 0.9).strokeRoundedRect(-w / 2, -h / 2, w, h, 36);
    const y = this.rows.top + 270;
    const c = this.add.container(W / 2, y + 20, [bg, tag, txt]).setDepth(D.hud + 1).setAlpha(0).setScale(0.85);
    this.tweens.add({ targets: c, alpha: 1, y, scale: 1, duration: 420, ease: 'Back.easeOut' });
    this.tweens.add({ targets: c, alpha: 0, y: y - 20, duration: 500, delay: 3400, onComplete: () => c.destroy() });
    this.sfx('magic', { volume: 0.3 });
    this.juice.sparkle(W / 2, y, FOCAL.gold, 14);
  }

  // ════════════════════════════ actions ════════════════════════════

  private spin(): void {
    if (this.spinT > 0 || this.state !== 'play') return;
    this.spinT = SPIN_T;
    this.spins++;
    this.sk.speed *= 0.55;
    this.sfx('whoosh', { volume: 0.18, pitch: 1.4 });
    this.time.delayedCall(250, () => this.sfx('sparkle', { volume: 0.3 }));
    const s = this.G.s(this.sk.y);
    this.juice.sparkle(this.sk.x, this.sk.y - 60 * s, FOCAL.gold, 14);
    this.juice.sparkle(this.sk.x, this.sk.y - 30 * s, 0xbfe6ff, 10);
    // a little circle scratched into the ice
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      this.stamp(this.sk.x + Math.cos(a) * 16 * s, this.sk.y + Math.sin(a) * 6 * s, a + Math.PI / 2, 0.5);
    }
    this.updateHud();
    if (this.hintStage >= 3 && this.plan.goals.includes('spin') && this.spins === this.plan.spins) this.nextHint();
  }

  // ════════════════════════════ per frame ════════════════════════════

  private tick(dt: number): void {
    if (this.state === 'done') return;
    this.acc += dt;
    let steps = 0;
    while (this.acc >= PHYS.STEP && steps < 16) {
      this.acc -= PHYS.STEP;
      steps++;
      this.step(PHYS.STEP);
    }
    this.render(dt);
    if (this.stamped) { this.trail.render(); this.stamped = false; }
    this.exposeT -= dt;
    if (this.exposeT <= 0) { this.exposeT = 0.1; this.expose(); }
  }

  private step(dt: number): void {
    this.gt += dt;
    const playing = this.state === 'play';
    const inp = playing && this.spinT <= 0 ? this.inp : { down: false, tx: 0, ty: 0 };
    const bumped = stepSkater(this.sk, dt, inp, this.G.bounds, this.friendJoined ? 0.92 : 1);
    if (this.state === 'end') this.sk.speed *= Math.exp(-2.5 * dt);
    this.bumpT -= dt;
    if (bumped && this.bumpT <= 0 && this.sk.speed > 40) {
      this.bumpT = 0.6;
      this.sfx('crunch', { volume: 0.22, pitch: 1.2 });
      this.juice.puff(this.sk.x, this.sk.y, FOCAL.snow, 8);
    }
    if (this.puck) this.stepPuck(dt);
    if (this.spinT > 0) this.spinT = Math.max(0, this.spinT - dt);
    // scratch the ice
    const s = this.G.s(this.sk.y);
    const d = Math.hypot(this.sk.x - this.lastStamp.x, this.sk.y - this.lastStamp.y);
    if (d >= 5 * s) {
      const nx = -Math.sin(this.sk.heading), ny = Math.cos(this.sk.heading) * PHYS.YK;
      for (const side of [-1, 1]) this.stamp(this.sk.x + nx * side * 5 * s, this.sk.y + ny * side * 2.5 * s, this.sk.heading, 0.32);
      this.lastStamp = { x: this.sk.x, y: this.sk.y };
    }
    if (!playing) {
      if (this.state === 'end' && this.gt >= this.endAt) this.done();
      return;
    }
    this.checkRings();
    this.checkStars();
    this.checkLanterns();
    this.checkFriend();
    this.hints();
    if (this.gt >= this.plan.cap) this.finish();
  }

  private stamp(x: number, y: number, rot: number, alpha: number): void {
    const s = this.G.s(y);
    this.trail.stamp('dot', undefined, x, y - this.trailTop, { rotation: rot, scaleX: 0.34 * s, scaleY: 0.07 * s, alpha, tint: 0xffffff });
    this.stamped = true;
  }

  private stepPuck(dt: number): void {
    const p = this.puck!, B = this.G.bounds;
    if (p.away > 0) { p.away -= dt; if (p.away <= 0) p.img.setVisible(true); else return; }
    p.x += p.vx * dt; p.y += p.vy * dt;
    const f = Math.exp(-0.55 * dt);
    p.vx *= f; p.vy *= f;
    // the bank
    const ex = (p.x - B.cx) / B.rx, ey = (p.y - B.cy) / B.ry, e = Math.hypot(ex, ey);
    if (e > 1) {
      const nx = ex / e, ny = ey / e;
      p.x = B.cx + nx * B.rx * 0.99; p.y = B.cy + ny * B.ry * 0.99;
      const gx = nx / B.rx, gy = ny / B.ry, gl = Math.hypot(gx, gy), mx = gx / gl, my = gy / gl;
      const dot = p.vx * mx + p.vy * my;
      if (dot > 0) { p.vx = (p.vx - 2 * dot * mx) * 0.7; p.vy = (p.vy - 2 * dot * my) * 0.7; this.sfx('tick', { volume: 0.2 }); }
    }
    // the skater pushes it
    const dx = p.x - this.sk.x, dy = (p.y - this.sk.y) / PHYS.YK, d = Math.hypot(dx, dy);
    if (d < 30 && this.state === 'play') {
      const ux = d > 0.01 ? dx / d : Math.cos(this.sk.heading), uy = d > 0.01 ? dy / d : Math.sin(this.sk.heading);
      const v = Math.max(200, this.sk.speed * 1.35);
      p.vx = ux * v * 0.7 + Math.cos(this.sk.heading) * this.sk.speed * 0.5;
      p.vy = (uy * v * 0.7 + Math.sin(this.sk.heading) * this.sk.speed * 0.5) * PHYS.YK;
      p.x = this.sk.x + ux * 31; p.y = this.sk.y + uy * 31 * PHYS.YK;
      // aim assist: a push roughly toward the net is bent into the mouth — little kids, big net
      const tx = this.net.mx + 12 - p.x, ty = this.net.my - p.y, tl = Math.hypot(tx, ty);
      const sp = Math.hypot(p.vx, p.vy);
      if (tl < 260 && sp > 1 && (p.vx * tx + p.vy * ty) / (sp * tl) > 0.2) {
        const k = 0.75, ax = p.vx / sp * (1 - k) + tx / tl * k, ay = p.vy / sp * (1 - k) + ty / tl * k, al = Math.hypot(ax, ay);
        p.vx = ax / al * Math.max(sp, 240); p.vy = ay / al * Math.max(sp, 240);
      }
      this.sfx('clink', { volume: 0.2, pitch: 0.7 });
    }
    // a soft pull near the mouth so a slow puck still rolls in
    { const tx = this.net.mx + 12 - p.x, ty = this.net.my - p.y, tl = Math.hypot(tx, ty);
      if (tl < 90 && tl > 1) { p.vx += tx / tl * 220 * dt; p.vy += ty / tl * 220 * dt; } }
    // goal — the whole mouth counts
    if (p.x > this.net.mx - 10 && p.x < this.net.mx + 44 && Math.abs(p.y - this.net.my) < 40 && this.state === 'play') {
      this.goals++;
      this.sfx('success', { volume: 0.3 });
      this.time.delayedCall(150, () => this.sfx('jingle', { volume: 0.25 }));
      this.juice.sparkle(this.net.mx + 20, this.net.my - 30, FOCAL.gold, 16);
      this.juice.floatText(this.net.mx, this.net.my - 70, this.tt('goal'), FOCAL.gold);
      p.img.setVisible(false);
      p.away = 0.8;
      p.vx = p.vy = 0;
      p.x = this.G.ice.cx - 60 - Math.random() * 80; p.y = this.G.bounds.cy + (Math.random() - 0.3) * 80;
      this.updateHud();
      if (this.goals >= this.plan.pucks) this.checkAllDone();
    }
    // keep the skater out of the net
    if (this.sk.x > this.net.mx - 6 && Math.abs(this.sk.y - this.net.my) < 46) this.sk.x = this.net.mx - 6;
  }

  private checkRings(): void {
    const r = this.rings[this.ringIdx];
    if (!r) return;
    const dx = this.sk.x - r.x, dy = (this.sk.y - r.y) / PHYS.YK;
    if (Math.hypot(dx, dy) > this.ringR) return;
    r.done = true;
    this.tweens.killTweensOf(r.img);
    this.tweens.add({ targets: r.img, scale: r.img.scale * 1.4, alpha: 0, duration: 380, ease: 'Cubic.easeOut', onComplete: () => r.img.setVisible(false) });
    this.tweens.add({ targets: r.shadow, alpha: 0, duration: 380 });
    this.ringIdx++;
    this.sfx('chime', { volume: 0.22, pitch: 1 + (this.ringIdx % 8) * 0.06 });
    this.juice.sparkle(r.x, r.y - 40 * this.G.s(r.y), FOCAL.gold, 8);
    this.styleRings();
    this.updateHud();
    if (this.ringIdx === 1 && this.hintStage === 0) { this.hintStage = 1; this.setHint(this.variantHint()); this.hintAt = this.gt; }
    if (this.ringIdx >= this.rings.length) this.onFigureDone();
  }

  private onFigureDone(): void {
    this.figureDone = true;
    this.sfx('magic', { volume: 0.35 });
    this.guide.setTint(FOCAL.gold).setAlpha(1);
    this.tweens.add({ targets: this.guide, alpha: 0.25, duration: 2200, delay: 900 });
    this.juice.sparkle(this.G.ice.cx, this.G.ice.cy, FOCAL.gold, 18);
    this.kid.cheer();
    this.setHint(`${this.tt('figureDone')}`);
    this.hintStage = 3;
    this.hintAt = this.gt;
    if (!this.finishPill) {
      this.finishPill = pill(this, W / 2, this.rows.bottom, this.tt('finish'), () => this.finish(), { width: 340, fill: FOCAL.pine, alpha: 0.9 });
      this.finishPill.setAlpha(0);
      this.tweens.add({ targets: this.finishPill, alpha: 1, duration: 400 });
    }
    this.checkAllDone();
  }

  private checkStars(): void {
    for (const st of this.stars) {
      if (st.got) continue;
      const dx = this.sk.x - st.x, dy = (this.sk.y - st.y) / PHYS.YK;
      if (Math.hypot(dx, dy) > 46) continue;
      st.got = true;
      this.starsGot++;
      this.sfx('star', { volume: 0.25, pitch: 1 + this.starsGot * 0.05 });
      this.tweens.add({ targets: [st.img, st.glow], x: this.hudC.x, y: this.hudC.y, scale: 0.3, alpha: 0, duration: 520, ease: 'Cubic.easeIn' });
      this.juice.sparkle(st.x, st.y - 30, FOCAL.gold, 8);
      this.updateHud();
      if (this.starsGot === this.stars.length) this.checkAllDone();
    }
  }

  private checkLanterns(): void {
    for (const l of this.lanterns) {
      if (l.lit) continue;
      const dx = this.sk.x - l.x, dy = (this.sk.y - l.y) / PHYS.YK;
      if (Math.hypot(dx, dy) > 96) continue;
      l.lit = true;
      this.lit++;
      l.glass.setTint(0xffd27a);
      this.tweens.add({ targets: l.glow, scale: 0.8 * this.G.s(l.y), alpha: 0.9, duration: 500, ease: 'Back.easeOut' });
      this.tweens.add({ targets: l.glow, alpha: 0.65, duration: 900, delay: 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      this.sfx('ding', { volume: 0.25, pitch: 1 + this.lit * 0.06 });
      this.juice.sparkle(l.glow.x, l.glow.y, FOCAL.warmWindow, 10);
      this.updateHud();
      if (this.lit === this.lanterns.length) this.checkAllDone();
    }
  }

  private checkFriend(): void {
    const f = this.friend;
    if (!f || this.friendJoined) return;
    const d = Math.hypot(this.sk.x - f.x, (this.sk.y - f.y) / PHYS.YK);
    if (d < 84) {
      this.friendJoined = true;
      this.hands?.setVisible(true);
      this.sfx('giggle', { volume: 0.3 });
      this.juice.sparkle(f.x, f.y - 60, 0xffffff, 10);
      this.setHint(this.tt('together'));
      this.hintAt = this.gt;
    }
  }

  private progress(): Partial<Record<GoalKind, number>> {
    const P = this.plan;
    return {
      rings: this.rings.length ? this.ringIdx / this.rings.length : 1,
      stars: this.stars.length ? this.starsGot / this.stars.length : 1,
      lanterns: this.lanterns.length ? this.lit / this.lanterns.length : 1,
      puck: P.pucks ? Math.min(1, this.goals / P.pucks) : 1,
      spin: Math.min(1, this.spins / P.spins),
    };
  }

  private checkAllDone(): void {
    const pr = this.progress();
    if (this.plan.goals.every((g) => (pr[g] ?? 0) >= 1)) this.time.delayedCall(900, () => this.finish());
  }

  private variantHint(): string {
    const v = this.plan.variant;
    if (v === 'pair' && !this.friendJoined) return this.tt(store.get().kid?.body === 'boy' ? 'pair' : 'pairBoy');
    if (v === 'night') return this.tt('lanterns');
    if (v === 'hockey') return this.tt('puck');
    return this.tt('rings');
  }

  private nextHint(): void {
    const pr = this.progress(), P = this.plan;
    this.hintAt = this.gt;
    if (P.goals.includes('spin') && (pr.spin ?? 0) < 1) { this.setHint(this.tt('spin')); this.hintStage = 4; return; }
    if (P.goals.includes('stars') && (pr.stars ?? 0) < 1) { this.setHint(this.tt('stars')); this.hintStage = 5; return; }
    if (P.goals.includes('lanterns') && (pr.lanterns ?? 0) < 1) { this.setHint(this.tt('lanterns')); this.hintStage = 5; return; }
    if (P.goals.includes('puck') && (pr.puck ?? 0) < 1) { this.setHint(this.tt('puck')); this.hintStage = 5; return; }
    this.setHint(''); this.hintStage = 6;
  }

  private hints(): void {
    const t = this.gt - this.hintAt;
    if (this.hintStage === 0 && this.gt > 9) { this.hintStage = 1; this.setHint(this.variantHint()); this.hintAt = this.gt; }
    else if (this.hintStage === 1 && t > 5) { this.setHint(''); this.hintStage = 2; }
    else if (this.hintStage === 3 && t > 2.6) this.nextHint();
    else if (this.hintStage === 5 && t > 5) { this.setHint(''); this.hintStage = 6; }
  }

  private render(dt: number): void {
    const sk = this.sk, G = this.G;
    const s = G.s(sk.y);
    // the kid: lean into curves, face the way we glide, a little push-off bob while the finger is down
    const target = Phaser.Math.Clamp(sk.turn * 7, -14, 14);
    this.lean += (target - this.lean) * Math.min(1, dt * 6);
    const pushing = this.inp.down && this.state === 'play' && this.spinT <= 0 && sk.speed > 20;
    const bob = pushing ? Math.abs(Math.sin(this.gt * 6.5)) * 5 * s : 0;
    this.kidBaseScale = KS * s;
    let sx = this.kidBaseScale;
    if (this.spinT > 0) {
      const k = 1 - this.spinT / SPIN_T;
      sx = this.kidBaseScale * Math.cos(k * Math.PI * 2 * 3);
    } else if (Math.abs(Math.cos(sk.heading)) > 0.25 && sk.speed > 25) this.kid.lookAt(this.kid.x + Math.cos(sk.heading) * 100);
    this.kid.setPosition(sk.x, sk.y - bob).setScale(sx, this.kidBaseScale).setAngle(this.spinT > 0 ? 0 : this.lean).setDepth(depthAt(sk.y));
    // sound: soft runner hiss now and then
    this.sndT -= dt;
    if (this.sndT <= 0 && sk.speed > 110 && this.state === 'play') { this.sfx('hiss', { volume: 0.04 + sk.speed / 9000, pitch: 1.5 + sk.speed / 1200 }); this.sndT = 0.6; }
    // stars bob
    for (const st of this.stars) {
      if (st.got) continue;
      const b = Math.sin(this.gt * 2.4 + st.ph) * 4;
      const ss = G.s(st.y);
      st.img.setY(st.y - 34 * ss + b).setAngle(Math.sin(this.gt * 1.6 + st.ph) * 10);
      st.glow.setY(st.y - 34 * ss + b);
    }
    if (this.puck) this.puck.img.setPosition(this.puck.x, this.puck.y).setDepth(depthAt(this.puck.y)).setScale(G.s(this.puck.y));
    // friend
    const f = this.friend;
    if (f) {
      if (!this.friendJoined) {
        this.friendA += dt * 0.7;
        const fx = 540 + Math.cos(this.friendA) * 60, fy = G.bounds.cy - G.bounds.ry * 0.15 + Math.sin(this.friendA) * 18;
        f.lookAt(fx + -Math.sin(this.friendA) * 100);
        f.setPosition(fx, fy).setScale(KS * G.s(fy)).setDepth(depthAt(fy)).setAngle(Math.cos(this.friendA) * 6);
      } else {
        let tx = sk.x + 62 * s, ty = sk.y + 4;
        if (this.spinT > 0) {
          const a = (1 - this.spinT / SPIN_T) * Math.PI * 2;
          tx = sk.x + Math.cos(a) * 62 * s; ty = sk.y + Math.sin(a) * 26 * s;
        }
        const k = Math.min(1, dt * 9);
        f.x += (tx - f.x) * k; f.y += (ty - f.y) * k;
        const fs = KS * G.s(f.y);
        f.setScale(this.spinT > 0 ? fs * Math.cos((1 - this.spinT / SPIN_T) * Math.PI * 6) : fs, fs).setDepth(depthAt(f.y)).setAngle(this.lean);
        if (this.spinT <= 0 && Math.abs(Math.cos(sk.heading)) > 0.25 && sk.speed > 25) f.lookAt(f.x + Math.cos(sk.heading) * 100);
        // holding hands
        const h = this.hands!;
        const ks = this.kidBaseScale;
        h.clear().lineStyle(7 * ks / 0.24, 0xd8434e, 1);
        h.lineBetween(sk.x + 58 * ks, sk.y - bob - 112 * ks, f.x - 58 * fs, f.y - 112 * fs);
        h.setDepth(Math.max(depthAt(sk.y), depthAt(f.y)) + 0.001).setVisible(this.spinT <= 0);
      }
    }
    for (const v of this.villagers) {
      v.a += dt * v.v;
      const x = v.cx + Math.cos(v.a) * v.rx, y = v.cy + Math.sin(v.a) * v.ry;
      v.kid.lookAt(x - Math.sin(v.a) * v.v * 100);
      v.kid.setPosition(x, y).setDepth(depthAt(y)).setAngle(-Math.cos(v.a) * 5 * Math.sign(v.v));
    }
  }

  // ════════════════════════════ the end ════════════════════════════

  private finish(): void {
    if (this.state !== 'play') return;
    this.state = 'end';
    this.inp.down = false;
    this.endAt = this.gt + 1.6;
    this.setHint('');
    this.finishPill?.destroy();
    this.finishPill = undefined;
    const s = this.G.s(this.sk.y);
    this.time.delayedCall(300, () => {
      this.kid.cheer();
      this.friend?.cheer();
      this.juice.sparkle(this.sk.x, this.sk.y - 80 * s, FOCAL.gold, 14);
      this.juice.floatText(Phaser.Math.Clamp(this.sk.x, 180, W - 180), this.sk.y - 120 * s, this.tt('cheer'), FOCAL.snow);
    });
  }

  private done(): void {
    if (this.state === 'done') return;
    this.state = 'done';
    const q = qualityOf(this.plan, this.progress());
    this.complete({ quality: q }, { variant: this.plan.variant, figure: this.plan.figure, day: dayKey(), quality: Math.round(q * 100) / 100 });
    this.expose();
  }

  // ════════════════════════════ tests ════════════════════════════

  private expose(): void {
    const next = this.rings[this.ringIdx];
    const P = this.plan;
    (window as unknown as { __skating?: unknown }).__skating = {
      state: this.state,
      done: this.state === 'done',
      variant: P.variant, figure: P.figure, isNew: P.isNew, goals: P.goals,
      x: Math.round(this.sk.x), y: Math.round(this.sk.y), speed: Math.round(this.sk.speed), heading: Math.round(this.sk.heading * 100) / 100,
      spinning: this.spinT > 0,
      ringsDone: this.ringIdx, ringsTotal: this.rings.length, nextRing: next ? { x: Math.round(next.x), y: Math.round(next.y) } : null,
      figureDone: this.figureDone,
      stars: this.stars.filter((s) => !s.got).map((s) => ({ x: Math.round(s.x), y: Math.round(s.y) })),
      starsGot: this.starsGot, starsTotal: this.stars.length,
      lanterns: this.lanterns.filter((l) => !l.lit).map((l) => ({ x: Math.round(l.x), y: Math.round(l.y) })),
      lit: this.lit, lanternsTotal: this.lanterns.length,
      puck: this.puck ? { x: Math.round(this.puck.x), y: Math.round(this.puck.y), away: this.puck.away > 0 } : null,
      net: this.puck ? { x: Math.round(this.net.mx), y: Math.round(this.net.my) } : null,
      goalsScored: this.goals, pucksNeed: P.pucks,
      spins: this.spins, spinsNeed: P.goals.includes('spin') ? P.spins : 0,
      friend: this.friend ? { x: Math.round(this.friend.x), y: Math.round(this.friend.y), joined: this.friendJoined } : null,
      quality: Math.round(qualityOf(P, this.progress()) * 100) / 100,
      bounds: this.G.bounds,
      gt: Math.round(this.gt * 100) / 100, cap: P.cap,
      H,
      /** tests: end the session now (as if «Хватит кататься» was tapped) */
      finishNow: () => this.finish(),
    };
  }
}
