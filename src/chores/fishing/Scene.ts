import Phaser from 'phaser';
import { ChoreScene } from '../../core/ChoreScene';
import { dayKey } from '../../core/clock';
import { addLampGlow, addLightSpill, addSnowStreaks, applyCinematicLook, ensureLookTextures, LOOK_TEX } from '../../core/look';
import { store } from '../../core/save';
import { FOCAL, FONT_UI, H, W, hex } from '../../core/style';
import { pill, type Pill } from '../../core/ui';
import {
  BAITS, FINDS, HOLE_X, SPECIES, baitKey, bakeFish, bakeProps, bakeScene, findKey, fishKey, floorAt, geoFor, sceneKey, slabKey,
  type Bait, type Find, type Geo, type Species,
} from './art';

type Img = Phaser.GameObjects.Image;
type Txt = Phaser.GameObjects.Text;
type Kind = Species | Find;
type St = 'drill' | 'idle' | 'wait' | 'bite' | 'reel' | 'busy' | 'end';
type Dest = 'bucket' | 'crate' | 'hole';

/** Saved state — v1 was { book, last }; everything else is optional so old saves keep working. */
export interface Book {
  /** times caught per species (the hub badge counts the keys > 0) */
  book: Partial<Record<Species, number>>;
  /** this session's catch */
  last: Kind[];
  /** record size per species, cm */
  best?: Partial<Record<Species, number>>;
  finds?: Partial<Record<Find | 'wish', number>>;
  /** lifetime fish → tackle upgrades */
  total?: number;
}
interface Loose { img: Img; tag: Txt; kind: Species; cm: number; dest: Dest; age: number; rx: number; ry: number; wig?: Phaser.Tweens.Tween; glow?: Img }
interface Hole { x: number; drilled: boolean; w: number }

const D = { sky: 1, sun: 2, deco: 4, spill: 6, fish: 8, slab: 12, hole: 13, line: 14.5, float: 14.6, cat: 14.8, box: 15, loose: 16, auger: 17, drag: 40, meter: 1500 } as const;
const BIG = 25;
const BUCKET_CAP = 12;
const UP_LINE = 12, UP_LURE = 25;
const BOX_X = { bucket: 66, crate: 654 } as const;
const SIZE: Record<Species, [number, number]> = { perch: [12, 38], ruffe: [8, 18], roach: [12, 30], bream: [25, 55], pike: [40, 95], catfish: [60, 140], gold: [16, 24] };
const SCALE: Record<Kind, number> = { perch: 0.8, ruffe: 0.8, roach: 0.8, bream: 0.72, pike: 0.72, catfish: 0.66, gold: 0.85, boot: 0.6, mitten: 0.55, bottle: 0.55 };
/** which fish each bait attracts */
const BAIT_W: Record<Bait, Partial<Record<Species, number>>> = {
  worm: { perch: 40, ruffe: 35, roach: 15, bream: 10, catfish: 7, pike: 2 },
  bread: { roach: 50, bream: 32, ruffe: 10, perch: 6, catfish: 2 },
  lure: { perch: 45, pike: 24, roach: 12, ruffe: 10, catfish: 3 },
};
/** interest per second: [idle, extra while jigging] — the lure only works when you play it */
const BAIT_RATE: Record<Bait, [number, number]> = { worm: [0.16, 0.16], bread: [0.22, 0.05], lure: [0.03, 0.5] };
/** hole multipliers: shallow reeds / middle / deep pit */
const HOLE_M: Partial<Record<Species, number>>[] = [
  { perch: 1, ruffe: 1.2, roach: 1.6, bream: 0.4, pike: 0.9, catfish: 0 },
  { perch: 1.4, ruffe: 1, roach: 1, bream: 1, pike: 0.6, catfish: 0.4 },
  { perch: 0.8, ruffe: 0.7, roach: 0.5, bream: 1.5, pike: 1.3, catfish: 1.5 },
];
/** reel fight: [steady pull, side-run eagerness, reel speed (depth fraction / s)] */
const FIGHT: Record<Kind, [number, number, number]> = {
  perch: [0.15, 0, 0.42], ruffe: [0.1, 0, 0.5], roach: [0.12, 0, 0.45], bream: [0.3, 0.35, 0.3], pike: [0.36, 1, 0.26],
  catfish: [0.46, 1, 0.2], gold: [0.2, 0.3, 0.36], boot: [0.3, 0, 0.3], mitten: [0.08, 0, 0.55], bottle: [0.14, 0, 0.45],
};
const isFind = (k: Kind): k is Find => (FINDS as string[]).includes(k);

/**
 * ICE FISHING on the pond (room 'pond') — a sunset session, not a fixed count.
 *   drill (swirl) → the line drops → hold to jig, fish swim up in the under-ice view → nibbles (don't tap!) → the
 *   float dives: tap → hold to reel, let go when the tension meter goes red (pike / catfish make side runs)
 *   → the fish flops onto the ice → DRAG it: small (<25 cm) → bucket, big → crate, golden fish → back into a hole (a wish!).
 * Extras: 3 hole spots (shallow / middle / deep) you can drill, 3 baits, finds (boot, mitten, message bottle),
 * Murka the cat steals fish left on the ice, a thermos tea break (+time), fish of the day, size records, tackle upgrades.
 * Ends when the sun sets or the bucket is full. Saved state = the fish book (see Book).
 * URL: ?fishFast=1 (short everything, long bite window) · ?fishSeq=perch,pike,bottle,gold (forced catches) · ?fishTime=45 (s).
 */
export default class FishingScene extends ChoreScene {
  private G!: Geo;
  private st: St = 'drill';
  private fast = false;
  private seq: Kind[] = [];
  private seqIdx = 0;
  private data_: Book = { book: {}, last: [] };
  private holes: Hole[] = [];
  private active = -1;
  private drillIdx = 1;
  private swirl = 0;
  private swirlNeed = 15.7;
  private lastA = 0;
  private lastY = 0;
  private sndT = 0;
  private augerPhase = 0;
  private bait: Bait = 'worm';
  // wait / bite
  private waterT = 0;
  private interest = 0;
  private bites: { t: number; real: boolean }[] = [];
  private evIdx = 0;
  private nibT = 0;
  private biteEnd = 0;
  private nudged = false;
  private target: Kind = 'perch';
  private cm = 20;
  private side = 1;
  private fish?: Img;
  private glow?: Img;
  private depthY = 0;
  private hookY = 0;
  // reel
  private reelProg = 0;
  private tension = 0;
  private danger = 0;
  private inRun = false;
  private runT = 0;
  private runDir = 1;
  private runOff = 0;
  // input
  private jigHold = false;
  private reelHold = false;
  private dragging?: Loose;
  private hover?: Img;
  // session
  private duration = 150;
  private timeLeft = 150;
  private started = false;
  private dusk = false;
  private paused = false;
  private frenzyT = 0;
  private teaUsed = false;
  private escapes = 0;
  private snaps = 0;
  private caught: Kind[] = [];
  private loose: Loose[] = [];
  private bucketN = 0;
  private crateN = 0;
  private score = 0;
  private records = 0;
  private biggest: { sp: Species; cm: number } | null = null;
  private dayFish: Species = 'perch';
  private goldSeen = false;
  private foundOnce: Partial<Record<Find, boolean>> = {};
  private isNew = false;
  private card = false;
  private hintKey = '';
  // cat
  private catState: 'sit' | 'walk' | 'away' = 'sit';
  private catSteals = 0;
  // drawing
  private bob = 0;
  private dive = 0;
  private tipJit = 0;
  private lineOn = false;
  private holeG!: Phaser.GameObjects.Graphics;
  private augerG!: Phaser.GameObjects.Graphics;
  private lineG!: Phaser.GameObjects.Graphics;
  private rodG!: Phaser.GameObjects.Graphics;
  private meterG!: Phaser.GameObjects.Graphics;
  private trayG!: Phaser.GameObjects.Graphics;
  private floatImg!: Img;
  private slabs: Img[] = [];
  private shaft!: Img;
  private chips!: Phaser.GameObjects.Particles.ParticleEmitter;
  private sun!: Phaser.GameObjects.Arc;
  private sunGlow!: Img;
  private skyDim!: Phaser.GameObjects.Rectangle;
  private bucket!: Img;
  private crate!: Img;
  private bucketTxt!: Txt;
  private crateTxt!: Txt;
  private peeks: { bucket: Img[]; crate: Img[] } = { bucket: [], crate: [] };
  private cat!: Img;
  private thermos!: Img;
  private count!: Pill;
  private clock!: Pill;
  private clockS = -1;
  private bang?: Txt;
  private baitBtns: { b: Bait; icon: Img; txt: Txt; x: number }[] = [];
  private decor: { img: Img; vx: number }[] = [];
  private overlay?: Phaser.GameObjects.Container;

  constructor() { super('fishing'); }

  protected build(): void {
    Object.assign(this, {
      st: 'drill', swirl: 0, evIdx: 0, bites: [], nibT: 0, escapes: 0, snaps: 0, caught: [], isNew: false, bob: 0, dive: 0, lineOn: false,
      fish: undefined, glow: undefined, bang: undefined, reelProg: 0, tension: 0, danger: 0, decor: [], waterT: 0, sndT: 0, augerPhase: 0,
      tipJit: 0, seqIdx: 0, active: -1, drillIdx: 1, interest: 0, jigHold: false, reelHold: false, dragging: undefined, hover: undefined,
      started: false, dusk: false, paused: false, frenzyT: 0, teaUsed: false, loose: [], bucketN: 0, crateN: 0, score: 0, records: 0,
      biggest: null, goldSeen: false, foundOnce: {}, card: false, hintKey: '', catState: 'sit', catSteals: 0, clockS: -1, baitBtns: [],
      overlay: undefined, slabs: [], peeks: { bucket: [], crate: [] }, inRun: false, runOff: 0, nudged: false, bait: 'worm',
    });
    const q = new URLSearchParams(location.search);
    this.fast = q.get('fishFast') === '1';
    this.swirlNeed = this.fast ? 4 : 15.7;
    const all = [...SPECIES, ...FINDS] as string[];
    this.seq = (q.get('fishSeq') ?? '').split(',').filter((s): s is Kind => all.includes(s));
    this.duration = Number(q.get('fishTime')) || (this.fast ? 45 : 150);
    this.timeLeft = this.duration;
    const saved = store.chore('fishing').state as Partial<Book> | undefined;
    this.data_ = {
      book: { ...(saved?.book ?? {}) }, last: [], best: { ...(saved?.best ?? {}) }, finds: { ...(saved?.finds ?? {}) },
      total: saved?.total ?? Object.values(saved?.book ?? {}).reduce((s: number, n) => s + (Number(n) || 0), 0),
    };
    // fish of the day: same for everyone all day, changes daily
    const pool: Species[] = ['perch', 'ruffe', 'roach', 'bream', 'pike', 'catfish'];
    this.dayFish = pool[[...dayKey()].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7) % pool.length];
    this.G = geoFor(H);
    const G = this.G;
    this.holes = HOLE_X.map((x) => ({ x, drilled: false, w: 0 }));

    bakeFish(this);
    bakeProps(this);
    bakeScene(this, H, G);
    ensureLookTextures(this);
    this.add.image(0, 0, sceneKey(H)).setOrigin(0).setDepth(0);

    // sunset: the sun sinks toward the hills as the session runs out, the sky dims
    this.skyDim = this.add.rectangle(W / 2, (G.S - 80) / 2, W, G.S - 80, 0x141a44, 1).setAlpha(0).setDepth(D.sky);
    this.sunGlow = this.add.image(0, 0, LOOK_TEX.bloom).setDisplaySize(260, 260).setTint(0xffb35a).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.6).setDepth(D.sun);
    this.sun = this.add.circle(0, 0, 30, 0xffd27a).setDepth(D.sun);

    // ice slab cross-section, cut into segments at the drilled holes
    for (let i = 0; i < 4; i++) this.slabs.push(this.add.image(0, G.S, slabKey).setOrigin(0).setDepth(D.slab));
    this.setGaps();

    // underwater: light from the hole, bubbles, shy background fish
    this.shaft = addLightSpill(this, G.holeX, G.waterTop, 300, G.floor - G.waterTop, 0xb8e4ff, 0, D.spill);
    this.add.particles(0, 0, 'dot', {
      x: { min: 0, max: W }, y: { min: G.floor - 20, max: G.floor }, speedY: { min: -46, max: -80 }, speedX: { min: -8, max: 8 },
      lifespan: 7000, scale: { start: 0.12, end: 0.3 }, alpha: { start: 0.3, end: 0 }, frequency: 420, tint: 0xbfe8ff,
    }).setDepth(D.deco);
    (['roach', 'perch', 'ruffe', 'bream', 'perch', 'pike'] as Species[]).forEach((s, i) => {
      const x = Phaser.Math.Between(0, W), y = G.waterTop + 100 + i * ((G.floor - G.waterTop - 200) / 6);
      const img = this.add.image(x, y, fishKey(s)).setScale(0.28 + (i % 3) * 0.05).setTint(0x2e5f80).setAlpha(0.42).setDepth(D.deco);
      const vx = (i % 2 ? -1 : 1) * (10 + i * 4);
      img.setFlipX(vx < 0);
      this.decor.push({ img, vx });
    });

    // surface props: lantern, thermos, cat, bucket + crate
    this.add.image(440, G.S - 92, 'fishing.lantern').setOrigin(0.5, 1).setScale(0.85).setDepth(D.hole - 0.5);
    addLampGlow(this, 440, G.S - 92 - 86, 0xffa646, 150, { depth: 18 });
    addLightSpill(this, 440, G.S - 92, 360, 100, 0xffa646, 0.3, D.hole - 1);
    this.thermos = this.add.image(282, G.S - 88, 'fishing.thermos').setOrigin(0.5, 1).setScale(0.8).setDepth(D.hole - 0.5).setInteractive({ useHandCursor: true });
    this.thermos.on('pointerdown', () => this.teaBreak());
    this.cat = this.add.image(136, G.S - 84, 'fishing.cat').setOrigin(0.5, 1).setScale(0.72).setDepth(D.cat).setInteractive({ useHandCursor: true });
    this.cat.on('pointerdown', () => this.petCat());
    this.tweens.add({ targets: this.cat, scaleY: 0.74, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.bucket = this.add.image(BOX_X.bucket, G.S - 2, 'fishing.bucket').setOrigin(0.5, 1).setDepth(D.box);
    this.crate = this.add.image(BOX_X.crate, G.S - 2, 'fishing.crate').setOrigin(0.5, 1).setScale(0.9).setDepth(D.box);
    const lbl = (x: number) => this.add.text(x, G.S - 136, '', { fontFamily: FONT_UI, fontSize: '22px', fontStyle: 'bold', color: hex(FOCAL.snow), stroke: hex(FOCAL.ink), strokeThickness: 5 }).setOrigin(0.5).setDepth(D.loose);
    this.bucketTxt = lbl(BOX_X.bucket); this.crateTxt = lbl(BOX_X.crate);
    HOLE_X.forEach((x, i) => this.add.text(x, G.S - 7, this.tt(`hole.${i}`), { fontFamily: FONT_UI, fontSize: '17px', fontStyle: 'bold', color: hex(0x4d5f88) }).setOrigin(0.5).setAlpha(0.8).setDepth(D.hole + 0.1));

    this.holeG = this.add.graphics().setDepth(D.hole);
    this.lineG = this.add.graphics().setDepth(D.line);
    this.rodG = this.add.graphics().setDepth(D.loose - 0.5);
    this.augerG = this.add.graphics().setDepth(D.auger);
    this.meterG = this.add.graphics().setDepth(D.meter);
    this.floatImg = this.add.image(G.holeX, G.waterTop, 'fishing.float').setOrigin(0.5, 0.78).setDepth(D.float).setVisible(false).setScale(0.8);
    this.chips = this.add.particles(0, 0, 'dot', {
      speedX: { min: -170, max: 170 }, speedY: { min: -300, max: -100 }, gravityY: 760, lifespan: 650, scale: { start: 0.55, end: 0.1 },
      tint: [0xf4f7fb, 0xcfe6f6, 0x9fd0ee], emitting: false,
    }).setDepth(D.auger + 1);

    addSnowStreaks(this);
    applyCinematicLook(this);
    this.buildHud();
    this.drawHoles();
    this.drawAuger();
    this.updateSun();
    this.say('drill');

    this.input.on('pointerdown', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => this.onDown(p, over));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.onMove(p));
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => this.onUp(p));
  }

  // ── helpers ──────────────────────────────────────────────────────────────────────────────────
  private hx(): number { return HOLE_X[Math.max(0, this.active)]; }
  private rnd(a: number, b: number): number { return Phaser.Math.FloatBetween(a, b); }
  private strongLine(): boolean { return (this.data_.total ?? 0) >= UP_LINE; }
  private goldLure(): boolean { return (this.data_.total ?? 0) >= UP_LURE; }
  private say(key: string, vars?: Record<string, string | number>): void {
    const k = key + JSON.stringify(vars ?? {});
    if (k === this.hintKey) return;
    this.hintKey = k;
    this.setHint(key ? this.tt(key, vars) : '');
  }
  private setGaps(): void {
    const hs = this.holes.filter((h) => h.w > 0).sort((a, b) => a.x - b.x);
    const hh = this.slabs[0].height;
    let x0 = 0;
    this.slabs.forEach((s, i) => {
      const h = hs[i], x1 = h ? h.x - h.w / 2 : W;
      if (i <= hs.length) s.setVisible(true).setCrop(x0, 0, Math.max(0, x1 - x0), hh); else s.setVisible(false);
      if (h) x0 = h.x + h.w / 2;
    });
  }
  private angleOf(p: { x: number; y: number }): number { return Math.atan2(p.y - this.G.holeY, p.x - HOLE_X[this.drillIdx]); }
  private holeAt(p: { x: number; y: number }): number {
    return HOLE_X.findIndex((x) => Math.abs(p.x - x) < 78 && Math.abs(p.y - this.G.holeY) < 70);
  }
  private sizeFrac(): number { return isFind(this.target) ? 0.5 : (this.cm - SIZE[this.target][0]) / (SIZE[this.target][1] - SIZE[this.target][0]); }
  private waterScale(): number { return SCALE[this.target] * (isFind(this.target) ? 1 : 0.7 + 0.6 * this.sizeFrac()); }

  private pickCatch(): Kind {
    const forced = this.seq[this.seqIdx];
    if (forced) return forced;
    const n = Math.min(store.chore('fishing').timesDone, 10);
    if (!this.goldSeen && Math.random() < 0.02 + n * 0.004 + (this.frenzyT > 0 ? 0.03 : 0)) return 'gold';
    const r0 = Math.random();
    if (!this.foundOnce.bottle && r0 < 0.035) return 'bottle';
    if (!this.foundOnce.mitten && r0 > 0.97) return 'mitten';
    if (r0 > 0.94 && r0 <= 0.97) return 'boot';
    const m = HOLE_M[Math.max(0, this.active)];
    const w = Object.entries(BAIT_W[this.bait]).map(([sp, v]) => [sp, (v as number) * (m[sp as Species] ?? 1) * (sp === 'catfish' ? 1 + n * 0.08 : 1)] as [Species, number]);
    let r = Math.random() * w.reduce((s, x) => s + x[1], 0);
    for (const [sp, wt] of w) { if ((r -= wt) <= 0) return sp; }
    return 'perch';
  }
  private rollSize(k: Kind): number {
    if (isFind(k)) return 0;
    const [a, b] = SIZE[k];
    const bonus = (this.active === 2 ? 0.2 : 0) + (this.bait === 'lure' && this.goldLure() ? 0.3 : 0) + (this.frenzyT > 0 ? 0.35 : 0);
    return Math.round(a + (b - a) * Math.pow(Math.random(), Math.max(0.6, 1.7 - bonus)));
  }

  // ── HUD ──────────────────────────────────────────────────────────────────────────────────────
  private buildHud(): void {
    this.count = pill(this, this.rows.right - 70, this.rows.top + 38, '0', undefined, { icon: '🐟', width: 140 });
    this.clock = pill(this, W / 2 + 40, this.rows.top + 38, '', undefined, { icon: '☀', width: 170 });
    const by = this.rows.bottom - 50;
    this.trayG = this.add.graphics().setDepth(2000);
    BAITS.forEach((b, i) => {
      const x = 98 + i * 124;
      const icon = this.add.image(x, by - 12, baitKey(b)).setScale(0.8).setDepth(2002);
      const txt = this.add.text(x, by + 30, this.tt(`bait.${b}`), { fontFamily: FONT_UI, fontSize: '17px', fontStyle: 'bold', color: hex(FOCAL.snow) }).setOrigin(0.5).setDepth(2002);
      this.add.zone(x, by, 118, 104).setInteractive({ useHandCursor: true }).setDepth(2003).on('pointerdown', () => this.setBait(b));
      this.baitBtns.push({ b, icon, txt, x });
    });
    // fish of the day
    const dx = 480;
    const di = this.add.image(dx, by - 12, fishKey(this.dayFish)).setDepth(2002);
    di.setScale(Math.min(96 / di.width, 56 / di.height));
    this.add.text(dx, by + 30, '★ ' + this.tt('day'), { fontFamily: FONT_UI, fontSize: '19px', fontStyle: 'bold', color: hex(FOCAL.gold) }).setOrigin(0.5).setDepth(2002);
    pill(this, 626, by, '', () => this.openBook(), { icon: '📖', width: 110, height: 92, alpha: 0.35, fontSize: 40 }).setDepth(2002);
    this.drawTray();
    this.refreshHud();
  }
  private drawTray(): void {
    const by = this.rows.bottom - 50, g = this.trayG;
    g.clear();
    g.fillStyle(FOCAL.ink, 0.45); g.fillRoundedRect(24, by - 54, W - 48, 108, 36);
    for (const bb of this.baitBtns) {
      const on = bb.b === this.bait;
      if (on) { g.fillStyle(FOCAL.gold, 0.28); g.fillRoundedRect(bb.x - 56, by - 48, 112, 96, 28); g.lineStyle(3, FOCAL.gold, 0.9); g.strokeRoundedRect(bb.x - 56, by - 48, 112, 96, 28); }
      bb.txt.setColor(hex(on ? FOCAL.gold : FOCAL.snow));
      if (bb.b === 'lure' && this.goldLure()) bb.icon.setTint(0xffe08a);
    }
  }
  private refreshHud(): void {
    this.count.setLabel(String(this.caught.filter((k) => !isFind(k)).length));
    this.bucketTxt.setText(`${this.bucketN}/${BUCKET_CAP}`);
    this.crateTxt.setText(String(this.crateN));
  }
  private setBait(b: Bait): void {
    if (this.st === 'end' || this.paused || b === this.bait) return;
    this.bait = b;
    this.sfx('tap', { pitch: 1.1 });
    const bb = this.baitBtns.find((x) => x.b === b);
    if (bb) this.juice.pop(bb.icon, 0.25);
    this.drawTray();
    this.toastSmall(this.tt('baitSet', { b: this.tt(`bait.${b}`) }), W / 2, this.rows.bottom - 150);
    if (this.st === 'wait') { this.retract(); this.time.delayedCall(350, () => { if (this.st === 'idle') this.dropLine(); }); }
  }

  // ── input ────────────────────────────────────────────────────────────────────────────────────
  private onDown(p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]): void {
    if (over && over.length) return;
    if (this.paused || this.st === 'end') return;
    this.lastY = p.y; this.lastA = this.angleOf(p);
    const hi = this.holeAt(p);
    if (hi >= 0 && hi !== this.active && (this.st === 'idle' || this.st === 'wait')) {
      if (this.holes[hi].drilled) this.switchHole(hi); else this.startDrill(hi);
      return;
    }
    if (this.st === 'idle') this.dropLine();
    else if (this.st === 'wait') { if (this.nibT > 0) this.escape('early'); else this.jigHold = true; }
    else if (this.st === 'bite') this.hooked();
    else if (this.st === 'reel') this.reelHold = true;
  }
  private onMove(p: Phaser.Input.Pointer): void {
    if (!p.isDown) return;
    if (this.dragging) { this.moveDrag(p); return; }
    const dy = this.lastY - p.y; this.lastY = p.y;
    if (this.st === 'drill') this.onSwirl(p);
    else if (this.st === 'bite' && dy > 14) this.hooked();
  }
  private onUp(p: Phaser.Input.Pointer): void {
    this.jigHold = false; this.reelHold = false;
    if (this.dragging) this.dropDrag(p);
  }

  // ── 1. drill ─────────────────────────────────────────────────────────────────────────────────
  private startDrill(i: number): void {
    this.retract();
    this.st = 'drill'; this.drillIdx = i; this.swirl = 0;
    this.augerG.setAlpha(1).setY(0);
    this.drawAuger(); this.drawHoles();
    this.sfx('whoosh', { pitch: 0.8 });
    this.say('drillMore');
  }
  private onSwirl(p: Phaser.Input.Pointer): void {
    const hx = HOLE_X[this.drillIdx], dx = p.x - hx, dy = p.y - this.G.holeY, r = Math.hypot(dx, dy);
    if (r < 24 || r > 320) { this.lastA = this.angleOf(p); return; }
    const a = this.angleOf(p);
    let da = a - this.lastA;
    if (da > Math.PI) da -= Math.PI * 2; else if (da < -Math.PI) da += Math.PI * 2;
    this.lastA = a;
    if (Math.abs(da) > 1.5) return;
    this.swirl += Math.abs(da);
    this.augerPhase += Math.abs(da) * 1.4;
    const h = this.holes[this.drillIdx];
    h.w = 100 * Math.min(1, this.swirl / this.swirlNeed);
    this.setGaps();
    if (this.time.now - this.sndT > 140) {
      this.sndT = this.time.now;
      this.sfx('scrape', { pitch: 0.8 + (this.swirl / this.swirlNeed) * 0.5, volume: 0.5 });
      this.chips.explode(3, hx, this.G.holeY);
    }
    this.drawHoles(); this.drawAuger();
    if (this.swirl >= this.swirlNeed) this.drilled();
  }
  private drilled(): void {
    const i = this.drillIdx, h = this.holes[i], hx = HOLE_X[i];
    h.w = 100; h.drilled = true; this.setGaps(); this.drawHoles();
    this.st = 'busy';
    this.sfx('crunch'); this.chips.explode(16, hx, this.G.holeY); this.juice.sparkle(hx, this.G.holeY, 0xcfeaff, 8);
    this.tweens.add({ targets: this.augerG, y: -260, alpha: 0, duration: 600, ease: 'Cubic.easeIn', delay: 250 });
    this.started = true;
    this.time.delayedCall(500, () => { if (this.st !== 'busy') return; this.active = i; this.st = 'idle'; this.drawHoles(); this.dropLine(); });
  }
  private switchHole(i: number): void {
    this.retract();
    this.active = i;
    this.drawHoles();
    this.sfx('snowstep');
    this.st = 'busy';
    this.time.delayedCall(250, () => { if (this.st === 'busy') { this.st = 'idle'; this.dropLine(); } });
  }

  // ── 2. drop the line / wait ──────────────────────────────────────────────────────────────────
  private retract(): void {
    if (this.st !== 'wait' && this.st !== 'bite' && this.st !== 'idle') return;
    this.clearBang();
    const f = this.fish, gl = this.glow;
    if (f) this.tweens.add({ targets: [f, gl].filter(Boolean), alpha: 0, duration: 400, onComplete: () => { f.destroy(); gl?.destroy(); } });
    this.fish = undefined; this.glow = undefined;
    this.lineOn = false; this.floatImg.setVisible(false);
    this.st = 'idle';
  }
  private dropLine(): void {
    if (this.st !== 'idle' || this.active < 0) return;
    this.st = 'wait';
    const G = this.G, hx = this.hx();
    this.depthY = floorAt(G, hx) - this.rnd(70, 110);
    this.hookY = this.depthY;
    this.lineOn = true; this.dive = 0; this.bob = 0;
    this.floatImg.setVisible(true).setScale(0.01);
    this.tweens.add({ targets: this.floatImg, scale: 0.8, duration: 350, ease: 'Back.easeOut' });
    this.sfx('pop', { pitch: 0.8 }); this.juice.puff(hx, G.waterTop - 10, 0xcfeaff, 6);
    this.shaft.setX(hx).setAlpha(this.frenzyT > 0 ? 0.4 : 0.22);
    this.newTarget();
    this.say(this.bait === 'lure' ? 'wait' : 'waitWorm');
  }
  private newTarget(): void {
    this.target = this.pickCatch();
    this.cm = this.rollSize(this.target);
    this.interest = 0; this.waterT = 0; this.evIdx = 0; this.nibT = 0; this.bites = []; this.nudged = false;
    this.spawnFish();
  }
  private spawnFish(): void {
    this.fish?.destroy(); this.glow?.destroy(); this.glow = undefined;
    const hx = this.hx(), k = this.target;
    this.side = hx > 420 ? -1 : hx < 300 ? 1 : (Math.random() < 0.5 ? 1 : -1);
    const tex = isFind(k) ? findKey(k) : fishKey(k);
    if (isFind(k)) {
      // junk just lies on the bottom by the hook — you can see what's coming
      this.fish = this.add.image(hx + this.side * 40, this.depthY + 30, tex).setScale(SCALE[k]).setAngle(this.side * 70).setTint(0x9fc0d8).setAlpha(0.9).setDepth(D.fish);
    } else {
      this.fish = this.add.image(hx - this.side * 460, this.hookY, tex).setScale(this.waterScale()).setDepth(D.fish).setFlipX(this.side < 0);
      if (k === 'gold') this.glow = this.add.image(0, 0, LOOK_TEX.bloom).setDisplaySize(300, 300).setTint(0xffd45a).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.5).setDepth(D.fish - 1);
    }
  }
  private schedule(): void {
    const nFake = this.fast ? 1 : Phaser.Math.Between(0, 2);
    let t = this.waterT + (this.fast ? 0.4 : this.rnd(0.6, 1.4));
    this.bites = [];
    for (let i = 0; i < nFake; i++) { this.bites.push({ t, real: false }); t += this.fast ? 0.9 : this.rnd(1.1, 1.9); }
    this.bites.push({ t: t + (this.fast ? 0.2 : 0.4), real: true });
    this.evIdx = 0;
  }
  private nibble(): void {
    this.nibT = 0.75;
    this.sfx('tap', { pitch: 1.3, volume: 0.4 });
    this.juice.puff(this.hx(), this.G.waterTop - 6, 0xcfeaff, 3);
    this.say('nibble');
  }
  private openBite(): void {
    this.st = 'bite';
    this.biteEnd = this.time.now + (this.fast ? 9000 : 1500);
    this.sfx('bell', { pitch: 1.2, volume: 0.7 });
    this.say('bite');
    const hx = this.hx();
    this.bang = this.add.text(hx + 70, this.G.waterTop - 90, '!', { fontFamily: FONT_UI, fontSize: '76px', fontStyle: 'bold', color: hex(FOCAL.gold), stroke: hex(FOCAL.ink), strokeThickness: 8 })
      .setOrigin(0.5).setDepth(D.auger).setScale(0.1);
    this.tweens.add({ targets: this.bang, scale: 1, duration: 260, ease: 'Back.easeOut' });
    this.juice.puff(hx, this.G.waterTop - 6, 0xcfeaff, 8);
  }
  private clearBang(): void { this.bang?.destroy(); this.bang = undefined; }

  private escape(why: 'early' | 'missed'): void {
    if (this.st !== 'wait' && this.st !== 'bite') return;
    this.st = 'busy';
    this.clearBang();
    this.escapes++;
    this.sfx('pop', { pitch: 0.6, volume: 0.6 });
    this.say(why);
    this.swimOff();
    this.time.delayedCall(this.fast ? 500 : 1500, () => {
      if (this.st !== 'busy') return;
      if (this.dusk) { this.finish('sunset'); return; }
      this.st = 'wait';
      this.interest = 0; this.waterT = 0; this.bites = []; this.nibT = 0;
      this.spawnFish();
      this.say(this.bait === 'lure' ? 'wait' : 'waitWorm');
    });
  }
  private swimOff(): void {
    const f = this.fish, gl = this.glow;
    if (f) this.tweens.add({ targets: f, x: f.x - this.side * 500, alpha: 0, duration: 900, ease: 'Cubic.easeIn', onComplete: () => f.destroy() });
    gl?.destroy();
    this.fish = undefined; this.glow = undefined;
  }

  private stepWait(dt: number, now: number): void {
    const f = this.fish, hx = this.hx();
    this.waterT += dt;
    if (this.st === 'wait') {
      if (this.interest < 1) {
        const [base, jig] = BAIT_RATE[this.bait];
        let rate = base + (this.jigHold ? jig * (this.bait === 'lure' && this.goldLure() ? 1.4 : 1) : 0);
        if (this.frenzyT > 0) rate *= 2.5;
        if (this.fast) rate *= 3;
        if (isFind(this.target)) rate = Math.max(rate, 0.2 * (this.fast ? 3 : 1));
        this.interest = Math.min(1, this.interest + rate * dt);
        if (this.interest >= 1) this.schedule();
        if (this.bait === 'lure' && !this.jigHold && this.waterT > 3 && !this.nudged) { this.nudged = true; this.say('lureIdle'); }
      } else {
        const ev = this.bites[this.evIdx];
        if (ev && this.waterT >= ev.t && this.nibT <= 0) { this.evIdx++; if (ev.real) this.openBite(); else this.nibble(); }
      }
    } else if (this.time.now > this.biteEnd) this.escape('missed');
    if (this.nibT > 0) this.nibT -= dt;
    // float: little dips on a nibble, a big dive on a bite
    const dip = this.nibT > 0 ? Math.abs(Math.sin(this.nibT * 9)) * 9 : 0;
    const want = this.st === 'bite' ? 34 + Math.sin(now * 14) * 3 : dip;
    this.dive += (want - this.dive) * Math.min(1, dt * 14);
    const jig = this.jigHold && this.st === 'wait' ? Math.sin(now * 16) : 0;
    this.tipJit = this.st === 'bite' ? Math.sin(now * 40) * 3 : dip * 0.3 + jig * 9;
    this.hookY = this.depthY + jig * 14;
    if (!f || isFind(this.target)) return;
    const near = this.interest >= 1;
    const mouthX = hx - this.side * (f.displayWidth / 2 - 8);
    const dist = near ? 0 : 30 + (1 - this.interest) * 400;
    const tx = mouthX - this.side * dist + (near ? 0 : Math.sin(now * 0.8) * 30);
    f.x += (tx - f.x) * Math.min(1, dt * (near ? 4 : 1.5));
    f.y += (this.hookY - 6 + (near ? 0 : Math.sin(now * 1.3) * (16 + 40 * (1 - this.interest))) - f.y) * Math.min(1, dt * 3);
    f.setFlipX(this.side < 0);
    f.setAngle(Math.sin(now * (near ? 6 : 3)) * 3);
  }

  // ── 3. reel (tension) ───────────────────────────────────────────────────────────────────────
  private hooked(): void {
    if (this.st !== 'bite') return;
    this.st = 'reel';
    this.clearBang();
    this.reelProg = 0; this.tension = 0.3; this.danger = 0; this.inRun = false; this.runOff = 0;
    this.runT = this.rnd(1, 2);
    this.reelHold = true; // the strike tap keeps reeling while held
    this.sfx('whoosh', { pitch: 1.1 });
    this.juice.puff(this.hx(), this.G.waterTop - 6, 0xcfeaff, 10);
    this.floatImg.setVisible(false);
    if (this.fish && isFind(this.target)) this.fish.clearTint().setAngle(0);
    if (this.target === 'gold') { this.sfx('sparkle'); this.juice.sparkle(this.hx(), this.hookY, FOCAL.gold, 14); }
    this.say('reel');
  }
  private stepReel(dt: number, now: number): void {
    const G = this.G, f = this.fish, hx = this.hx(), [pull0, runs, reel] = FIGHT[this.target], fk = this.fast ? 2.5 : 1;
    if (runs > 0) {
      this.runT -= dt * (this.fast ? 1.4 : 1);
      if (this.runT <= 0) {
        this.inRun = !this.inRun;
        if (this.inRun) {
          this.runT = this.rnd(0.8, 1.3); this.runDir = Math.random() < 0.5 ? -1 : 1;
          this.sfx('whoosh', { pitch: 0.7, volume: 0.6 }); this.say('run');
        } else { this.runT = this.rnd(1.4, 3) / runs; this.say('reel'); }
      }
    }
    const pull = pull0 * (0.8 + 0.4 * this.sizeFrac()) + (this.inRun ? 0.55 : 0) + Math.sin(now * 7) * 0.03;
    const lineK = this.strongLine() ? 0.85 : 1;
    const want = this.reelHold ? (0.32 + pull * 0.95) * lineK : pull * 0.3;
    this.tension += (want - this.tension) * Math.min(1, dt * (this.reelHold ? 4 : 6));
    if (this.reelHold) this.reelProg += reel * dt * (1 - Math.min(0.85, pull)) * fk;
    else this.reelProg = Math.max(0, this.reelProg - pull * 0.12 * dt);
    if (this.tension >= 1) this.danger += dt; else this.danger = Math.max(0, this.danger - dt * 2);
    if (this.reelHold && this.time.now - this.sndT > 170) {
      this.sndT = this.time.now; this.sfx('tick', { pitch: 0.8 + this.reelProg * 0.6, volume: 0.35 });
    }
    this.hookY = this.depthY + (G.waterTop - 6 - this.depthY) * Math.min(1, this.reelProg);
    this.tipJit = Math.sin(now * 30) * (2 + this.tension * 5);
    this.runOff += ((this.inRun ? this.runDir * 130 : Math.sin(now * 5) * 8) - this.runOff) * Math.min(1, dt * 3);
    if (f) {
      if (isFind(this.target)) f.setPosition(hx, this.hookY + f.displayHeight / 2 - 4).setAngle(Math.sin(now * 3) * 8);
      else {
        const hang = this.side > 0 ? -90 : 90;
        const tug = Math.sin(now * 9) * 10 * (1 + pull);
        f.setFlipX(this.side < 0);
        f.angle += (hang + tug + (this.inRun ? this.runDir * 40 : 0) - f.angle) * Math.min(1, dt * 10);
        f.setPosition(hx + this.runOff, this.hookY + f.displayWidth / 2 - 8);
      }
    }
    if (this.danger > (this.fast ? 0.6 : 0.45)) this.snap();
    else if (this.reelProg >= 1) this.land();
  }
  private snap(): void {
    this.st = 'busy';
    this.snaps++;
    this.tension = 0; this.danger = 0; this.lineOn = false;
    this.sfx('pop', { pitch: 1.7 }); this.sfx('whoosh', { pitch: 1.3, volume: 0.5 });
    this.cameras.main.shake(160, 0.004);
    this.say('snap');
    this.swimOff();
    this.time.delayedCall(this.fast ? 600 : 1600, () => {
      if (this.st !== 'busy') return;
      if (this.dusk) { this.finish('sunset'); return; }
      this.st = 'idle'; this.dropLine();
    });
  }

  // ── 4. landing ───────────────────────────────────────────────────────────────────────────────
  private land(): void {
    const f = this.fish;
    if (!f) return;
    this.st = 'busy';
    this.lineOn = false; this.tension = 0;
    const kind = this.target, cm = this.cm, hx = this.hx();
    const n = this.loose.length;
    const tx = Phaser.Math.Clamp(hx + (this.active === 2 ? -1 : 1) * (95 + (n % 3) * 34), 150, 570), ty = this.G.S - 36 + (n % 2) * 8;
    const dw = isFind(kind) ? 96 : Math.min(210, 70 + cm * 1.6);
    const s0 = f.scale, s1 = dw / f.width, a0 = f.angle, a1 = (n % 2 ? -1 : 1) * 6;
    f.setDepth(D.loose); this.glow?.setDepth(D.loose - 0.1);
    this.sfx('whoosh', { pitch: 1.4 }); this.sfx('splat', { volume: 0.5 });
    this.juice.puff(hx, this.G.holeY, 0xcfeaff, 12);
    const o = { t: 0 }, sx = hx, sy = this.G.holeY;
    f.setPosition(sx, sy);
    this.fish = undefined;
    this.tweens.add({
      targets: o, t: 1, duration: 750, ease: 'Sine.easeInOut',
      onUpdate: () => {
        f.x = sx + (tx - sx) * o.t;
        f.y = sy + (ty - sy) * o.t - Math.sin(Math.PI * o.t) * 240;
        f.setScale(s0 + (s1 - s0) * o.t);
        f.setAngle(a0 + (a1 - a0 + 360 * (tx > sx ? 1 : -1)) * o.t);
        this.glow?.setPosition(f.x, f.y);
      },
      onComplete: () => this.landed(f, kind, cm, tx, ty),
    });
  }
  private landed(f: Img, kind: Kind, cm: number, x: number, y: number): void {
    f.setAngle(f.angle % 360);
    this.sfx('thud'); this.juice.puff(x, y + 10, 0xffffff, 10);
    this.juice.squash(f, 0.14);
    this.seqIdx++;
    this.caught.push(kind);
    this.data_.last = [...this.caught];
    const gl = this.glow; this.glow = undefined;
    if (isFind(kind)) { this.foundFind(f, kind, x); return; }
    const sp = kind;
    // book, records, fish of the day
    this.isNew = !(this.data_.book[sp] ?? 0);
    this.data_.book[sp] = (this.data_.book[sp] ?? 0) + 1;
    const prevTotal = this.data_.total ?? 0;
    this.data_.total = prevTotal + 1;
    const best = this.data_.best!, rec = !this.isNew && cm > (best[sp] ?? 0);
    if (cm > (best[sp] ?? 0)) best[sp] = cm;
    if (rec) { this.records++; this.score += 1; }
    if (!this.biggest || cm > this.biggest.cm) this.biggest = { sp, cm };
    if (sp === 'gold') this.goldSeen = true;
    const isDay = sp === this.dayFish;
    if (isDay) this.score += 2;
    store.setChoreState('fishing', this.data_);
    this.refreshHud();
    // it lies on the ice, flopping, with its size tag — drag it into the right place
    const dest: Dest = sp === 'gold' ? 'hole' : cm >= BIG ? 'crate' : 'bucket';
    const tag = this.add.text(x, y - 46, this.tt('bestCm', { cm }), { fontFamily: FONT_UI, fontSize: '24px', fontStyle: 'bold', color: hex(dest === 'crate' ? FOCAL.gold : FOCAL.snow), stroke: hex(FOCAL.ink), strokeThickness: 5 }).setOrigin(0.5).setDepth(D.loose + 0.2);
    const l: Loose = { img: f, tag, kind: sp, cm, dest, age: 0, rx: x, ry: y, glow: gl };
    f.setInteractive({ hitArea: new Phaser.Geom.Rectangle(-f.width * 0.25, -f.height * 0.5, f.width * 1.5, f.height * 2), hitAreaCallback: Phaser.Geom.Rectangle.Contains, useHandCursor: true });
    f.on('pointerdown', (p: Phaser.Input.Pointer) => this.startDrag(l, p));
    this.loose.push(l);
    this.wiggle(l);
    this.toast(sp, x, this.isNew, rec ? cm : 0, isDay);
    if (sp === 'gold') { this.sfx('sparkle'); this.juice.sparkle(x, y, FOCAL.gold, 24); }
    if (prevTotal < UP_LINE && this.data_.total >= UP_LINE) this.time.delayedCall(1700, () => this.unlock('upLine'));
    if (prevTotal < UP_LURE && this.data_.total >= UP_LURE) this.time.delayedCall(1700, () => { this.unlock('upLure'); this.drawTray(); });
    this.say(dest === 'hole' ? 'sortGold' : dest === 'crate' ? 'sortBig' : 'sortSmall');
    this.afterCatch();
  }
  private afterCatch(): void {
    if (this.dusk) { this.finish('sunset'); return; }
    this.st = 'idle';
  }
  private wiggle(l: Loose): void {
    l.wig?.stop();
    l.wig = this.tweens.add({ targets: l.img, angle: l.img.angle + 9, y: l.ry - 10, duration: 140, yoyo: true, repeat: 2, repeatDelay: 0, loop: -1, loopDelay: 1400, ease: 'Sine.easeOut' });
  }
  private foundFind(f: Img, k: Find, x: number): void {
    this.foundOnce[k] = true;
    const fd = this.data_.finds!;
    fd[k] = (fd[k] ?? 0) + 1;
    store.setChoreState('fishing', this.data_);
    this.score += k === 'boot' ? 0.5 : 1;
    this.toastSmall(this.tt(`find.${k}`), Phaser.Math.Clamp(x, 200, 520), this.G.S - 200, 0xffe08a);
    if (k === 'bottle') {
      this.sfx('chime');
      this.time.delayedCall(700, () => this.openCard(() => this.tossFind(f)));
      this.st = 'busy';
      return;
    }
    this.sfx(k === 'boot' ? 'squish' : 'paper');
    this.juice.wobble(f, 10);
    this.time.delayedCall(1400, () => this.tossFind(f));
    this.afterCatch();
  }
  private tossFind(f: Img): void {
    this.sfx('whoosh', { pitch: 1.2 });
    this.tweens.add({ targets: f, x: f.x < 360 ? -80 : W + 80, y: this.G.S - 200, angle: f.angle + 360, scale: f.scale * 0.6, duration: 650, ease: 'Cubic.easeIn', onComplete: () => f.destroy() });
    if (this.st === 'busy' && !this.fish) { if (this.dusk) this.finish('sunset'); else this.st = 'idle'; }
    if (this.st === 'idle') this.say('drop');
  }

  // ── 5. sorting by drag ───────────────────────────────────────────────────────────────────────
  private startDrag(l: Loose, p: Phaser.Input.Pointer): void {
    if (this.paused || this.st === 'end' || this.dragging || !this.loose.includes(l)) return;
    this.dragging = l;
    l.wig?.stop(); l.wig = undefined;
    this.tweens.killTweensOf(l.img);
    l.img.setDepth(D.drag).setAngle(0);
    l.tag.setDepth(D.drag + 0.1);
    l.glow?.setDepth(D.drag - 0.1);
    this.tweens.add({ targets: l.img, scale: l.img.scale * 1.12, duration: 120, ease: 'Back.easeOut' });
    this.sfx('tap', { pitch: 0.9 });
    this.moveDrag(p);
  }
  private moveDrag(p: { x: number; y: number }): void {
    const l = this.dragging;
    if (!l) return;
    l.img.setPosition(p.x, p.y - 20).setAngle(Math.sin(this.time.now / 90) * 8);
    l.tag.setPosition(p.x, p.y - 20 - 46);
    l.glow?.setPosition(l.img.x, l.img.y);
    const t = this.targetAt(p);
    const img = t === 'bucket' ? this.bucket : t === 'crate' ? this.crate : undefined;
    if (img !== this.hover) {
      if (this.hover) this.tweens.add({ targets: this.hover, scaleX: this.hover === this.crate ? 0.9 : 1, scaleY: this.hover === this.crate ? 0.9 : 1, duration: 120 });
      if (img) this.tweens.add({ targets: img, scaleX: (img === this.crate ? 0.9 : 1) * 1.08, scaleY: (img === this.crate ? 0.9 : 1) * 1.08, duration: 120 });
      this.hover = img;
    }
  }
  private targetAt(p: { x: number; y: number }): Dest | null {
    const S = this.G.S;
    if (Math.hypot(p.x - BOX_X.bucket, p.y - (S - 60)) < 120) return 'bucket';
    if (Math.hypot(p.x - BOX_X.crate, p.y - (S - 60)) < 125) return 'crate';
    if (this.holes.some((h) => h.drilled && Math.abs(p.x - h.x) < 80 && Math.abs(p.y - this.G.holeY) < 80)) return 'hole';
    return null;
  }
  private dropDrag(p: { x: number; y: number }): void {
    const l = this.dragging!;
    this.dragging = undefined;
    if (this.hover) { this.tweens.add({ targets: this.hover, scaleX: this.hover === this.crate ? 0.9 : 1, scaleY: this.hover === this.crate ? 0.9 : 1, duration: 120 }); this.hover = undefined; }
    const t = this.targetAt(p);
    if (t && t === l.dest) { this.accept(l, p); return; }
    if (t) {
      // gentle bounce-back with a friendly hint
      this.sfx('pop', { pitch: 0.7, volume: 0.6 });
      const box = t === 'bucket' ? this.bucket : t === 'crate' ? this.crate : undefined;
      if (box) this.juice.wobble(box, 5);
      if (l.dest === 'hole') this.say('goldAsk');
      else if (t !== 'hole') this.say(l.dest === 'crate' ? 'wrongBig' : 'wrongSmall', { cm: l.cm });
    }
    this.restLoose(l, !!t);
  }
  private restLoose(l: Loose, bounce: boolean): void {
    const sc = Math.min(210, 70 + l.cm * 1.6) / l.img.width;
    l.img.setDepth(D.loose); l.tag.setDepth(D.loose + 0.2); l.glow?.setDepth(D.loose - 0.1);
    this.tweens.add({
      targets: l.img, x: l.rx, y: l.ry, scale: sc, angle: 0, duration: bounce ? 520 : 300, ease: bounce ? 'Back.easeOut' : 'Cubic.easeOut',
      onUpdate: () => { l.tag.setPosition(l.img.x, l.img.y - 46); l.glow?.setPosition(l.img.x, l.img.y); },
      onComplete: () => this.wiggle(l),
    });
  }
  private accept(l: Loose, p: { x: number; y: number }, auto = false): void {
    this.loose = this.loose.filter((x) => x !== l);
    l.wig?.stop(); this.tweens.killTweensOf(l.img); l.img.disableInteractive();
    l.tag.destroy();
    const S = this.G.S;
    if (l.dest === 'hole') {
      const h = this.holes.filter((x) => x.drilled).sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0];
      const hx = h ? h.x : this.hx();
      this.tweens.add({
        targets: l.img, x: hx, y: this.G.holeY, scale: l.img.scale * 0.4, alpha: 0.2, duration: 450, ease: 'Cubic.easeIn',
        onComplete: () => {
          l.img.destroy(); l.glow?.destroy();
          this.sfx('splat'); this.sfx('magic'); this.juice.puff(hx, this.G.holeY, 0xcfeaff, 14); this.juice.sparkle(hx, this.G.holeY - 40, FOCAL.gold, 30);
          this.score += 3;
          const fd = this.data_.finds!; fd.wish = (fd.wish ?? 0) + 1; store.setChoreState('fishing', this.data_);
          if (!auto) {
            this.frenzyT = this.fast ? 8 : 25;
            this.shaft.setTint(0xffe7a0).setAlpha(0.45);
            this.toastSmall(this.tt('wish'), W / 2, S - 210, FOCAL.gold);
            this.say('wish');
          }
        },
      });
      return;
    }
    const box = l.dest === 'bucket' ? this.bucket : this.crate;
    const bx = box.x, top = S - (l.dest === 'bucket' ? 118 : 104);
    this.tweens.add({
      targets: l.img, x: bx, y: top - 30, angle: l.dest === 'bucket' ? 80 : 0, scale: l.img.scale * 0.8, duration: auto ? 420 : 200, ease: 'Sine.easeOut',
      onComplete: () => {
        this.tweens.add({
          targets: l.img, y: top + 30, alpha: 0.3, duration: 160, ease: 'Cubic.easeIn',
          onComplete: () => {
            l.img.destroy();
            this.sfx(l.dest === 'bucket' ? 'splat' : 'thud', { pitch: 1.1 }); this.sfx('drop', { volume: 0.5 });
            if (l.dest === 'bucket') this.juice.puff(bx, top, 0x9fd0ee, 8); else this.juice.puff(bx, top, 0xffffff, 6);
            this.juice.squash(box, 0.1);
            this.peek(l.dest as 'bucket' | 'crate', l.kind, l.cm);
            if (l.dest === 'bucket') this.bucketN++; else this.crateN++;
            this.score += l.dest === 'crate' ? 2 : 1;
            this.refreshHud();
            this.juice.pop(l.dest === 'bucket' ? this.bucketTxt : this.crateTxt, 0.3);
            if (!auto && this.bucketN >= BUCKET_CAP) { this.finish('full'); return; }
            if (!auto && this.st === 'idle' && !this.loose.length) this.say('drop');
          },
        });
      },
    });
  }
  /** a tail or head sticking out of the bucket / crate */
  private peek(where: 'bucket' | 'crate', sp: Species, cm: number): void {
    const list = this.peeks[where], box = where === 'bucket' ? this.bucket : this.crate, i = list.length;
    const img = this.add.image(box.x - 30 + (i % 3) * 30, this.G.S - (where === 'bucket' ? 104 : 92), fishKey(sp))
      .setScale(Math.min(0.5, (60 + cm) / 400)).setAngle(where === 'bucket' ? -70 - (i % 3) * 15 : (i % 2 ? 8 : -8)).setDepth(D.box - 0.1);
    if (where === 'crate') img.setY(this.G.S - 96 - (i % 2) * 6).setScale(Math.min(0.55, (40 + cm) / 360));
    list.push(img);
    if (list.length > 3) list.shift()!.destroy();
  }

  // ── extras: cat, tea, wish frenzy, card, book ───────────────────────────────────────────────
  private stepLoose(dt: number): void {
    for (const l of this.loose) {
      l.age += dt;
      if (this.dragging !== l) { l.tag.setPosition(l.img.x, l.img.y - 46); l.glow?.setPosition(l.img.x, l.img.y); }
    }
    if (this.catState === 'sit' && this.catSteals < 2 && this.st !== 'end') {
      const v = this.loose.find((l) => l.kind !== 'gold' && l.age > (this.fast ? 7 : 9) && this.dragging !== l);
      if (v) this.catSteal(v);
    }
  }
  private catSteal(v: Loose): void {
    this.catState = 'walk'; this.catSteals++;
    this.loose = this.loose.filter((x) => x !== v);
    v.wig?.stop(); v.img.disableInteractive();
    const cat = this.cat, home = cat.x;
    this.tweens.killTweensOf(cat);
    cat.setScale(0.72);
    cat.setFlipX(v.rx < cat.x);
    const dur = Math.abs(v.rx - cat.x) * 4 + 300;
    this.tweens.add({ targets: cat, y: cat.y - 10, duration: 160, yoyo: true, repeat: Math.ceil(dur / 320) });
    this.tweens.add({
      targets: cat, x: v.rx - 30, duration: dur, ease: 'Sine.easeInOut',
      onComplete: () => {
        this.sfx('squish'); this.sfx('giggle', { volume: 0.5 });
        v.tag.destroy();
        this.say('cat');
        cat.setFlipX(true);
        const f = v.img;
        f.setDepth(D.cat + 0.1);
        this.tweens.add({
          targets: cat, x: -90, duration: 1600, ease: 'Sine.easeIn',
          onUpdate: () => f.setPosition(cat.x - 34, cat.y - 40).setAngle(-80),
          onComplete: () => {
            f.destroy();
            this.catState = 'away';
            this.time.delayedCall(5000, () => {
              cat.setFlipX(false);
              this.tweens.add({ targets: cat, x: home, duration: 1800, ease: 'Sine.easeOut', onComplete: () => {
                this.catState = 'sit';
                this.tweens.add({ targets: cat, scaleY: 0.74, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
              } });
            });
          },
        });
      },
    });
  }
  private petCat(): void {
    if (this.catState !== 'sit' || this.paused) return;
    this.sfx('squish', { pitch: 0.7, volume: 0.5 });
    this.juice.wobble(this.cat, 6);
    this.juice.puff(this.cat.x, this.cat.y - 90, 0xffb0c0, 6);
    this.toastSmall(this.tt('catPet'), this.cat.x + 40, this.cat.y - 130);
  }
  private teaBreak(): void {
    if (this.teaUsed || this.paused || this.st === 'end' || !this.started) return;
    this.teaUsed = true;
    const add = this.fast ? 5 : 20;
    this.timeLeft += add;
    this.sfx('pour'); this.sfx('chime', { pitch: 0.8, volume: 0.5 });
    const t = this.thermos;
    this.juice.squash(t, 0.12);
    const steam = this.add.particles(t.x, t.y - 90, 'dot', {
      speedY: { min: -60, max: -30 }, speedX: { min: -10, max: 10 }, lifespan: 1400, scale: { start: 0.4, end: 1.1 }, alpha: { start: 0.5, end: 0 }, frequency: 90, tint: 0xffffff,
    }).setDepth(D.auger);
    this.time.delayedCall(2200, () => { steam.stop(); this.time.delayedCall(1500, () => steam.destroy()); });
    this.tweens.add({ targets: t, alpha: 0.55, duration: 800, delay: 1500 });
    t.disableInteractive();
    this.toastSmall(this.tt('tea', { s: add }), W / 2, this.G.S - 210, 0xffd9a0);
  }
  private unlock(key: string): void {
    this.sfx('chime'); this.juice.sparkle(W / 2, this.G.S - 220, FOCAL.gold, 16);
    this.toastSmall(this.tt(key), W / 2, this.G.S - 260, FOCAL.gold);
  }

  private openCard(onClose: () => void): void {
    this.paused = true; this.card = true;
    const c = this.add.container(W / 2, H / 2).setDepth(2600);
    const shade = this.add.rectangle(0, 0, W, H, FOCAL.ink, 0.45).setInteractive();
    const g = this.add.graphics();
    g.fillStyle(0xfff6e2, 1); g.fillRoundedRect(-250, -190, 500, 380, 26);
    g.lineStyle(10, FOCAL.ornamentRed, 1); g.strokeRoundedRect(-236, -176, 472, 352, 18);
    g.lineStyle(3, FOCAL.gold, 1); g.strokeRoundedRect(-222, -162, 444, 324, 12);
    for (let i = 0; i < 9; i++) { g.fillStyle(i % 2 ? FOCAL.pine : FOCAL.gold, 1); g.fillCircle(-200 + i * 50, -150 + (i % 2) * 6, 7); }
    const n = Phaser.Math.Between(0, 4);
    const ttl = this.add.text(0, -100, this.tt('cardTitle'), { fontFamily: FONT_UI, fontSize: '30px', fontStyle: 'bold', color: hex(FOCAL.ornamentRed) }).setOrigin(0.5);
    const body = this.add.text(0, 10, this.tt(`card.${n}`), { fontFamily: FONT_UI, fontSize: '34px', fontStyle: 'bold', color: hex(FOCAL.ink), align: 'center', wordWrap: { width: 400 } }).setOrigin(0.5);
    const hint = this.add.text(0, 140, this.tt('bookHint'), { fontFamily: FONT_UI, fontSize: '20px', color: hex(0x7a6a5a) }).setOrigin(0.5);
    c.add([shade, g, ttl, body, hint]);
    c.setScale(0.6).setAlpha(0);
    this.tweens.add({ targets: c, scale: 1, alpha: 1, duration: 380, ease: 'Back.easeOut' });
    this.juice.sparkle(W / 2, H / 2 - 120, FOCAL.gold, 18);
    this.time.delayedCall(400, () => shade.once('pointerdown', () => {
      this.sfx('paper');
      this.tweens.add({ targets: c, scale: 0.8, alpha: 0, duration: 220, onComplete: () => c.destroy() });
      this.paused = false; this.card = false;
      onClose();
    }));
  }

  private openBook(): void {
    if (this.overlay || this.card || this.st === 'end') return;
    this.paused = true; this.jigHold = false; this.reelHold = false;
    this.sfx('paper');
    const c = this.add.container(W / 2, H / 2).setDepth(2600);
    this.overlay = c;
    const shade = this.add.rectangle(0, 0, W, H, FOCAL.ink, 0.5).setInteractive();
    const ph = 210 + SPECIES.length * 82 + 140;
    const g = this.add.graphics();
    g.fillStyle(FOCAL.ink, 0.92); g.fillRoundedRect(-320, -ph / 2, 640, ph, 36);
    c.add([shade, g]);
    const y0 = -ph / 2;
    c.add(this.add.text(0, y0 + 50, '📖 ' + this.tt('book'), { fontFamily: FONT_UI, fontSize: '44px', fontStyle: 'bold', color: hex(FOCAL.gold) }).setOrigin(0.5));
    SPECIES.forEach((sp, i) => {
      const y = y0 + 130 + i * 82, n = this.data_.book[sp] ?? 0, known = n > 0;
      const img = this.add.image(-220, y, fishKey(sp));
      img.setScale(Math.min(120 / img.width, 64 / img.height));
      if (!known) img.setTint(0x0a1424).setAlpha(0.7);
      const name = this.add.text(-140, y, known ? this.tt(`sp.${sp}`) : '???', { fontFamily: FONT_UI, fontSize: '28px', fontStyle: 'bold', color: hex(known ? FOCAL.snow : 0x8794b4) }).setOrigin(0, 0.5);
      const cnt = this.add.text(140, y, known ? this.tt('timesN', { n }) : '', { fontFamily: FONT_UI, fontSize: '26px', color: hex(FOCAL.snow) }).setOrigin(1, 0.5);
      const best = this.data_.best?.[sp];
      const bst = this.add.text(280, y, best ? '🏆 ' + this.tt('bestCm', { cm: best }) : '', { fontFamily: FONT_UI, fontSize: '24px', fontStyle: 'bold', color: hex(FOCAL.gold) }).setOrigin(1, 0.5);
      if (sp === this.dayFish) c.add(this.add.text(-292, y, '★', { fontFamily: FONT_UI, fontSize: '28px', color: hex(FOCAL.gold) }).setOrigin(0.5));
      c.add([img, name, cnt, bst]);
    });
    const yf = y0 + 130 + SPECIES.length * 82;
    const fd = this.data_.finds ?? {};
    [...FINDS, 'wish' as const].forEach((k, i) => {
      const x = -210 + i * 140;
      if (k === 'wish') c.add(this.add.text(x - 20, yf, '✨', { fontSize: '40px' }).setOrigin(0.5));
      else c.add(this.add.image(x - 20, yf, findKey(k)).setScale(0.36).setAlpha((fd[k] ?? 0) > 0 ? 1 : 0.35));
      c.add(this.add.text(x + 24, yf, `×${fd[k] ?? 0}`, { fontFamily: FONT_UI, fontSize: '24px', color: hex(FOCAL.snow) }).setOrigin(0, 0.5));
    });
    const tot = this.data_.total ?? 0, next = tot < UP_LINE ? UP_LINE : tot < UP_LURE ? UP_LURE : 0;
    c.add(this.add.text(0, yf + 62, next ? this.tt('upNext', { n: `${tot}/${next}` }) : this.tt('upDone'), { fontFamily: FONT_UI, fontSize: '24px', color: hex(0xcfe0ff) }).setOrigin(0.5));
    c.add(this.add.text(0, ph / 2 - 30, this.tt('bookHint'), { fontFamily: FONT_UI, fontSize: '20px', color: hex(0x8794b4) }).setOrigin(0.5));
    c.setAlpha(0); this.tweens.add({ targets: c, alpha: 1, duration: 220 });
    this.time.delayedCall(250, () => shade.once('pointerdown', () => {
      this.tweens.add({ targets: c, alpha: 0, duration: 180, onComplete: () => c.destroy() });
      this.overlay = undefined; this.paused = false;
    }));
  }

  // ── end of the session ──────────────────────────────────────────────────────────────────────
  private finish(why: 'sunset' | 'full'): void {
    if (this.st === 'end') return;
    this.st = 'end';
    this.clearBang();
    this.lineOn = false; this.floatImg.setVisible(false);
    this.swimOff();
    if (this.dragging) { this.dragging = undefined; }
    this.jigHold = false; this.reelHold = false;
    this.say('');
    // fish still on the ice hop into their places by themselves
    this.loose.slice().forEach((l, i) => this.time.delayedCall(i * 160, () => this.accept(l, { x: l.rx, y: l.ry }, true)));
    this.loose = [];
    this.sfx(why === 'full' ? 'cheer' : 'chime');
    this.time.delayedCall(900, () => this.summary(why));
  }
  private summary(why: 'sunset' | 'full'): void {
    const fishN = this.caught.filter((k) => !isFind(k)).length;
    const c = this.add.container(W / 2, this.G.S - 230).setDepth(2100).setAlpha(0);
    const lines = [this.tt(why), this.tt('sum', { n: fishN, r: this.records })];
    if (this.biggest) lines.push(this.tt('sumBest', { name: this.tt(`sp.${this.biggest.sp}`), cm: this.biggest.cm }));
    const txt = this.add.text(0, 0, lines.join('\n'), { fontFamily: FONT_UI, fontSize: '32px', fontStyle: 'bold', color: hex(FOCAL.snow), align: 'center', lineSpacing: 6, stroke: hex(FOCAL.ink), strokeThickness: 4 }).setOrigin(0.5);
    const g = this.add.graphics();
    const w = Math.max(420, txt.width + 70), h = txt.height + 44;
    g.fillStyle(FOCAL.ink, 0.6); g.fillRoundedRect(-w / 2, -h / 2, w, h, 34);
    c.add([g, txt]);
    this.tweens.add({ targets: c, alpha: 1, y: c.y + 10, duration: 360, ease: 'Back.easeOut' });
    if (fishN >= 6) this.juice.sparkle(W / 2, this.G.S - 230, FOCAL.gold, 20);
    store.setChoreState('fishing', this.data_);
    this.time.delayedCall(2600, () => this.complete({ quality: this.quality() }, this.data_));
  }
  private goal(): number { return Math.max(4, Math.round(14 * this.duration / 150)); }
  private quality(): number { return Math.min(1, this.score / this.goal()); }
  private onDusk(): void {
    if (this.st === 'reel' || this.st === 'busy' || this.card) return; // finish after this fish
    this.finish('sunset');
  }

  // ── toasts ───────────────────────────────────────────────────────────────────────────────────
  private toast(sp: Species, x: number, isNew: boolean, record: number, isDay: boolean): void {
    const cx = Phaser.Math.Clamp(x, 200, 520), cy = this.G.S - 200;
    const c = this.add.container(cx, cy).setDepth(2100).setAlpha(0);
    const tags: [string, number][] = [];
    if (isNew) tags.push([this.tt('newTag'), FOCAL.gold]);
    if (record) tags.push([this.tt('record', { cm: record }), 0xffe08a]);
    if (isDay) tags.push([this.tt('dayFish'), 0xffb35a]);
    const name = this.add.text(0, tags.length ? 22 : 0, this.tt('sp.' + sp), { fontFamily: FONT_UI, fontSize: '42px', fontStyle: 'bold', color: hex(FOCAL.snow), stroke: hex(FOCAL.ink), strokeThickness: 7 }).setOrigin(0.5);
    const g = this.add.graphics();
    const tag = tags.length ? this.add.text(0, -24, tags.map((t) => t[0]).join(' · '), { fontFamily: FONT_UI, fontSize: '28px', fontStyle: 'bold', color: hex(tags[0][1]), stroke: hex(FOCAL.ink), strokeThickness: 5 }).setOrigin(0.5) : undefined;
    const w = Math.max(name.width + 60, (tag?.width ?? 0) + 60, 240), h = tags.length ? 124 : 76;
    g.fillStyle(FOCAL.ink, 0.55); g.fillRoundedRect(-w / 2, -h / 2, w, h, 36);
    c.add([g, name]); if (tag) c.add(tag);
    if (tags.length) { this.sfx('chime'); this.juice.sparkle(cx, cy, FOCAL.gold, 12); }
    this.tweens.add({ targets: c, alpha: 1, y: cy - 10, duration: 320, ease: 'Back.easeOut' });
    this.tweens.add({ targets: c, alpha: 0, duration: 400, delay: 1600, onComplete: () => c.destroy() });
  }
  private toastSmall(text: string, x: number, y: number, color: number = FOCAL.snow): void {
    const t = this.add.text(x, y, text, { fontFamily: FONT_UI, fontSize: '30px', fontStyle: 'bold', color: hex(color), stroke: hex(FOCAL.ink), strokeThickness: 6, align: 'center', wordWrap: { width: 600 } })
      .setOrigin(0.5).setDepth(2100).setAlpha(0);
    this.tweens.add({ targets: t, alpha: 1, y: y - 16, duration: 300, ease: 'Back.easeOut' });
    this.tweens.add({ targets: t, alpha: 0, y: y - 40, duration: 500, delay: 1700, onComplete: () => t.destroy() });
  }

  // ── drawing ──────────────────────────────────────────────────────────────────────────────────
  private drawHoles(): void {
    const g = this.holeG, y = this.G.holeY;
    g.clear();
    this.holes.forEach((h, i) => {
      const x = h.x, w = h.w;
      if (w <= 0) {
        if (this.st === 'drill' && i === this.drillIdx) return;
        // a "drill here" mark: dashed ring
        g.lineStyle(3, 0x7f9ccc, 0.55);
        for (let k = 0; k < 12; k += 2) { g.beginPath(); g.arc(x, y, 44, (k / 12) * Math.PI * 2, ((k + 1) / 12) * Math.PI * 2); g.strokePath(); }
        g.fillStyle(0x7f9ccc, 0.5); g.fillRect(x - 10, y - 2, 20, 4); g.fillRect(x - 2, y - 10, 4, 20);
        return;
      }
      g.fillStyle(0xffffff, 0.55); g.fillEllipse(x, y + 2, w * 1.3, w * 0.42);
      g.fillStyle(0x6fa6c8, 1); g.fillEllipse(x, y, w * 1.12, w * 0.36);
      g.fillStyle(0x0f3050, 1); g.fillEllipse(x, y + 2, w * 0.96, w * 0.3);
      g.fillStyle(i === this.active ? 0x9fdcff : 0x6fc0e8, i === this.active ? 0.5 : 0.35); g.fillEllipse(x - w * 0.14, y - 1, w * 0.36, w * 0.08);
    });
  }
  private drawAuger(): void {
    const g = this.augerG, x = HOLE_X[this.drillIdx], y = this.G.holeY, p = this.augerPhase;
    g.clear();
    const top = -210, sink = Math.min(1, this.swirl / this.swirlNeed) * 16;
    g.setPosition(0, sink);
    g.fillStyle(0xb9c4d6, 1); g.fillRect(x - 7, y + top, 14, -top - 6);
    g.fillStyle(0xffffff, 0.45); g.fillRect(x - 4, y + top, 4, -top - 6);
    g.lineStyle(10, 0xe8eef8, 1);
    g.beginPath();
    for (let k = 0; k <= 40; k++) { const yy = y - 110 + k * 3.5, xx = x + Math.sin(p * 1.2 + k * 0.5) * 22; if (k === 0) g.moveTo(xx, yy); else g.lineTo(xx, yy); }
    g.strokePath();
    g.fillStyle(0xe8eef8, 1); g.fillTriangle(x - 12, y - 8, x + 12, y - 8, x, y + 14);
    const hx = Math.cos(p) * 62, hy = y + top;
    g.lineStyle(10, FOCAL.woodDark, 1); g.lineBetween(x - hx, hy, x + hx, hy);
    g.fillStyle(FOCAL.wood, 1); g.fillCircle(x - hx, hy, 14); g.fillCircle(x + hx, hy, 14);
  }
  private rodGeo(): { bx: number; by: number; tx: number; ty: number } {
    const x = this.hx(), dir = x > 420 ? -1 : 1, S = this.G.S;
    return { bx: x + dir * 250, by: S - 6, tx: x + dir * 12, ty: S - 175 + this.tipJit };
  }
  private drawRodLine(now: number): void {
    const G = this.G, g = this.rodG, lg = this.lineG;
    g.clear(); lg.clear();
    if (this.active < 0 || this.st === 'drill') { this.floatImg.setVisible(false); return; }
    const r = this.rodGeo(), hx = this.hx();
    // rod bends a little under tension
    const bend = this.st === 'reel' ? this.tension * 26 : 0, mx = (r.bx + r.tx) / 2, my = (r.by + r.ty) / 2 + bend;
    for (const [w, c] of [[9, FOCAL.woodDark], [5, this.strongLine() ? 0x3f6fb0 : FOCAL.wood]] as [number, number][]) {
      g.lineStyle(w, c, 1); g.beginPath(); g.moveTo(r.bx, r.by); g.lineTo(mx, my); g.lineTo(r.tx, r.ty + bend * 0.6); g.strokePath();
    }
    g.fillStyle(0x6a7a96, 1); g.fillCircle(r.bx + (r.tx - r.bx) * 0.15, r.by + (r.ty - r.by) * 0.15, 14);
    if (!this.lineOn) return;
    const tip = { x: r.tx, y: r.ty + bend * 0.6 };
    this.bob = Math.sin(now * 2.2) * 1.6;
    const fy = G.waterTop - 2 + this.bob + this.dive;
    this.floatImg.setPosition(hx, fy);
    const hot = this.st === 'reel' && this.tension > 0.85;
    lg.lineStyle(2.5, hot ? 0xffb0a0 : 0xf4f7fb, 0.9);
    const hookX = this.st === 'reel' ? hx + this.runOff : hx;
    if (this.st === 'reel') lg.lineBetween(tip.x, tip.y, hookX, this.hookY);
    else { lg.lineBetween(tip.x, tip.y, hx, fy - 54); lg.lineBetween(hx, fy + 14, hx, this.hookY); }
    // the bait on the hook
    const y = this.hookY + 8;
    if (this.st !== 'reel') {
      if (this.bait === 'worm') { lg.lineStyle(5, 0xd86a7a, 1); lg.beginPath(); lg.moveTo(hx - 2, y - 6); lg.lineTo(hx + 7, y + 2); lg.lineTo(hx - 3, y + 10); lg.lineTo(hx + 5, y + 16); lg.strokePath(); }
      else if (this.bait === 'bread') { lg.fillStyle(0xf6e6c0, 1); lg.fillCircle(hx + 4, y + 4, 8); }
      else { lg.fillStyle(this.goldLure() ? 0xffe07a : 0xd9a23a, 1); lg.fillEllipse(hx + 2, y, 12, 18); lg.fillStyle(0xd8434e, 1); lg.fillCircle(hx + 2, y - 2, 3); }
    }
    lg.lineStyle(4, 0xc9d3e6, 1); lg.beginPath(); lg.arc(hookX + 6, y, 8, -0.6, 3.2, false); lg.strokePath();
  }
  private drawMeter(): void {
    const g = this.meterG;
    g.clear();
    if (this.st !== 'reel') return;
    const x = W - 46, top = this.G.waterTop + 70, h = 300;
    g.fillStyle(FOCAL.ink, 0.55); g.fillRoundedRect(x - 22, top - 14, 44, h + 28, 22);
    const zones: [number, number, number][] = [[0, 0.6, 0x5fbf7a], [0.6, 0.85, 0xf2c14e], [0.85, 1, 0xe0564a]];
    for (const [a, b, c] of zones) { g.fillStyle(c, 0.35); g.fillRect(x - 10, top + h * (1 - b), 20, h * (b - a)); }
    const v = Math.min(1, this.tension), col = v > 0.85 ? 0xe0564a : v > 0.6 ? 0xf2c14e : 0x5fbf7a;
    g.fillStyle(col, 1); g.fillRect(x - 10, top + h * (1 - v), 20, h * v);
    const shake = v > 0.85 ? Math.sin(this.time.now / 25) * 3 : 0;
    g.fillStyle(FOCAL.snow, 1); g.fillTriangle(x - 26 + shake, top + h * (1 - v) - 8, x - 26 + shake, top + h * (1 - v) + 8, x - 14 + shake, top + h * (1 - v));
    // depth progress dots on the left of the meter
    g.fillStyle(FOCAL.snow, 0.8); g.fillCircle(x - 34, top + h * (1 - Math.min(1, this.reelProg)), 5);
  }
  private updateSun(): void {
    const p = 1 - Math.max(0, this.timeLeft) / this.duration, S = this.G.S;
    const y0 = Math.min(this.rows.top + 230, S - 200), x = 590 + p * 40, y = y0 + (S - 140 - y0) * p;
    const a = p > 0.85 ? Math.max(0, 1 - (p - 0.85) / 0.15) : 1;
    this.sun.setPosition(x, y).setAlpha(a).setFillStyle(p > 0.6 ? 0xffa25a : 0xffd27a);
    this.sunGlow.setPosition(x, y).setAlpha(0.6 * a);
    this.skyDim.setAlpha(p * 0.42);
  }

  // ── frame loop ───────────────────────────────────────────────────────────────────────────────
  update(_t: number, dtMs: number): void {
    const dt = Math.min(0.1, dtMs / 1000), now = this.time.now / 1000;
    for (const d of this.decor) {
      d.img.x += d.vx * dt;
      if (d.img.x > W + 120) d.img.x = -120; else if (d.img.x < -120) d.img.x = W + 120;
    }
    if (this.st === 'drill') this.drawAuger();
    if (!this.paused) {
      if (this.started && this.st !== 'end' && !this.dusk) {
        this.timeLeft -= dt;
        if (this.timeLeft <= 0) { this.timeLeft = 0; this.dusk = true; this.onDusk(); }
      } else if (this.dusk && !this.card && (this.st === 'idle' || this.st === 'wait' || this.st === 'bite' || this.st === 'drill')) this.finish('sunset');
      if (this.frenzyT > 0) { this.frenzyT -= dt; if (this.frenzyT <= 0) this.shaft.clearTint().setAlpha(0.22); }
      if (this.st === 'wait' || this.st === 'bite') this.stepWait(dt, now);
      if (this.st === 'reel') this.stepReel(dt, now);
      this.stepLoose(dt);
    }
    const s = Math.ceil(this.timeLeft);
    if (s !== this.clockS) { this.clockS = s; this.clock.setLabel(`${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`); this.updateSun(); }
    this.drawRodLine(now);
    this.drawMeter();
    if (this.glow && this.fish) this.glow.setPosition(this.fish.x, this.fish.y).setAlpha(0.4 + Math.sin(now * 4) * 0.12);
    this.expose();
  }

  private expose(): void {
    const f = this.fish, S = this.G.S;
    const hx = this.st === 'drill' ? HOLE_X[this.drillIdx] : this.active >= 0 ? this.hx() : HOLE_X[this.drillIdx];
    (window as unknown as { __fishing?: unknown }).__fishing = {
      state: this.st, done: this.st === 'end', H, holeX: hx, holeY: this.G.holeY, waterTop: this.G.waterTop, S,
      holes: this.holes.map((h) => ({ x: h.x, y: this.G.holeY, drilled: h.drilled })), active: this.active,
      swirl: Math.round(this.swirl * 100) / 100, swirlNeed: this.swirlNeed,
      target: this.target, cm: this.cm, nibbling: this.nibT > 0, biteOpen: this.st === 'bite', interest: Math.round(this.interest * 100) / 100,
      reelProg: Math.round(this.reelProg * 100) / 100, tension: Math.round(this.tension * 100) / 100, inRun: this.inRun,
      caught: this.caught.slice(), escapes: this.escapes, snaps: this.snaps, book: this.data_.book, best: this.data_.best, finds: this.data_.finds,
      isNew: this.isNew, bait: this.bait, timeLeft: Math.round(this.timeLeft * 10) / 10, paused: this.paused, card: this.card, book_open: !!this.overlay,
      loose: this.loose.map((l) => ({ kind: l.kind, cm: l.cm, dest: l.dest, x: Math.round(l.img.x), y: Math.round(l.img.y) })),
      targets: { bucket: { x: BOX_X.bucket, y: S - 60 }, crate: { x: BOX_X.crate, y: S - 60 } },
      bucketN: this.bucketN, crateN: this.crateN, score: this.score, quality: Math.round(this.quality() * 100) / 100,
      thermos: { x: this.thermos.x, y: this.thermos.y - 40, used: this.teaUsed }, cat: { x: Math.round(this.cat.x), state: this.catState },
      baits: this.baitBtns.map((b) => ({ b: b.b, x: b.x, y: this.rows.bottom - 50 })), dayFish: this.dayFish, frenzy: this.frenzyT > 0,
      fish: f ? { x: Math.round(f.x), y: Math.round(f.y) } : null,
    };
  }
}
