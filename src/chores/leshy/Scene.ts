import Phaser from 'phaser';
import { ChoreScene } from '../../core/ChoreScene';
import { phase } from '../../core/clock';
import { applyCinematicLook } from '../../core/look';
import { store } from '../../core/save';
import { FONT_UI, H, W } from '../../core/style';
import { addForest, addHare, lightKid, mix, paintLeshyGate, rng, shedSnow, type Forest, type Hare } from '../../forest';
import { createKid, preloadKid, type Kid } from '../../kid';
import { bakeHouse, bakeThings, BEASTS, paintArch, DARK, DARK_R, FLOOR, freeArt, HOLD, MOSS, SHELF, SHELF_Y, TRICKS, type Beast, type Kind } from './art';
import { board, Case, COLS, deal, PROBES, ROWS, shuffle, type Board, type Tool, type Trick } from './hunt';
import { bakeLeshy, Leshy } from './leshy';
import { buzz, registerLeshySfx } from './sfx';
import { ALL, FR_MAX, ITEMS, mood, readMemory, type ItemId, type Memory } from './state';

type Img = Phaser.GameObjects.Image; type Box = Phaser.GameObjects.Container;
type GType = 'hide' | 'riddle'; type Zone = 'fir' | 'birch' | 'bog' | 'up';
interface Pt { x: number; y: number }
interface Thing {
  kind: Kind; tex: string; /** its number in the Case; −1 = not a suspect */ i: number; x: number; y: number; im: Img; sh: Img; ring: Img; lit: number; on: boolean;
  tilt: number; up: boolean; seed: number; n: number; hare?: Hare; cap?: Img; pips: Partial<Record<Trick, Img>>; lodger?: Img;
  /** answering a trick: somersault, a failed somersault, leaning to the gingerbread */
  act?: { k: 'flip' | 'stuck' | 'lean'; t: number; d: number }; walk?: { x0: number; y0: number; x1: number; y1: number; t: number }; part?: { x0: number; dx: number; t: number };
}
interface Tree { im: Img; sh: Img; x: number; y: number; part?: { x0: number; dx: number; t: number } }
interface Glade { type: GType; zone: Zone; board: Board; kinds: Kind[]; exit: number; item?: ItemId; deal?: ReturnType<typeof deal>; mush?: Pt; pools: Pt[] }
interface ToolBtn { id: Tool; x: number; y: number; box: Box; left: number; dots: Img[]; leaf: Img }

const KY = 0.9, D = { shadow: 2, print: 3, item: 60, thing: 100, dark: 500, beam: 505, glow: 520, him: 540, say: 2100 } as const;
const NIGHT = 0x03202c, WITCH = 0x1c0c34, VEIL = 0.76, WARM = 0xffd9a0;
const SUSPECTS: Kind[] = ['fir', 'birch', 'stump', 'hay', 'snowman', 'bush'];
const TOOLS: Tool[] = [...PROBES, 'count', 'yarn', 'whistle'];
const MISSES = 3;

export default class LeshyScene extends ChoreScene {
  private F!: Forest; private kid!: Kid; private rig!: Box; private seat!: { sync(d?: number): void }; private R: () => number = Math.random; private level = 0; private mem!: Memory; private fast = 1; private clock = 0;
  private glades: Glade[] = []; private gi = 0; private st: 'enter' | 'play' | 'leave' | 'house' | 'end' = 'enter'; private T = 0; private rs = 0; private ox = 0;
  // the light
  private L: Pt = { x: 0, y: 0 }; private Lt: Pt = { x: 0, y: 0 }; private rad = 0; private r0 = 146; private radTo = 146; private out = 0; private dark!: Img; private shade: Img[] = []; private rim!: Img; private warm!: Img; private core!: Img; private held!: Img; private cone!: Img; private lamp!: Img; private press?: { x: number; y: number; t: number; far: boolean }; private finger?: Pt;
  // the glade
  private things: Thing[] = []; private bits: Phaser.GameObjects.GameObject[] = []; private hedge: Tree[] = []; private open = false; private auto = false; private notes = 0; private gate!: Img; private him?: Leshy; private prints: { im: Img; t: number }[] = []; private pi = 0; private eyes: { a: Img; b: Img; k: number; x: number; y: number; t: number; on: boolean }[] = [];
  // the hunt
  private hunt?: Case; private busy = false; private wrongs = 0; private pick?: { t: Thing; box: Box; x: number; y: number }; private voiceIn = 0; private lending = false; private plays = 0;
  private ghosts!: { ring: Img; hand: Img }; private idle = 0; private learnt = new Set<string>();
  private riddles: string[] = []; private rq = 0; private rWrong = 0; private rLock = false; private hintsShown = 0; private bubbles: { box: Box; who: string; w: number; h: number }[] = []; private btns: ToolBtn[] = []; private got: ItemId[] = []; private lost = 0; private bad = 0; private misses = 0; private choices: { id: string; x: number; y: number; box: Box }[] = []; private quality = 1; private upSnow!: Phaser.GameObjects.Particles.ParticleEmitter; private downSnow: Phaser.GameObjects.Particles.ParticleEmitter[] = []; private shelf: Record<string, Img> = {};
  private kv = 0; private ph = 0; private walkT = 0; private skipSay?: () => void;

  constructor() { super('leshy'); }
  preload(): void { preloadKid(this); }

  // ───────────────────────────── building ─────────────────────────────
  protected build(): void {
    registerLeshySfx();
    const q = new URLSearchParams(location.search), rec = store.chore('leshy');
    Object.assign(this, { glades: [], gi: 0, st: 'enter', clock: 0, things: [], bits: [], hedge: [], open: false, auto: false, him: undefined, hunt: undefined, busy: false, pick: undefined, lending: false, plays: 0, prints: [], pi: 0, eyes: [], idle: 0, hintsShown: 0, learnt: new Set(), riddles: [], bubbles: [], btns: [], got: [], lost: 0, bad: 0, misses: 0, choices: [], quality: 1, downSnow: [], shelf: {}, press: undefined, finger: undefined, out: 0, rad: 0, kv: 0, ph: 0, rLock: false, skipSay: undefined });
    this.fast = q.get('lshFast') === '1' ? 2.4 : 1; this.R = q.has('lshSeed') ? rng(Number(q.get('lshSeed')) * 7919 + 11) : Math.random;
    this.mem = readMemory(rec.state); if (q.has('lshFr')) this.mem.fr = Number(q.get('lshFr'));
    // everybody gets the first lesson once; whoever has been here before finds the old tools back in the pocket on the next night
    this.level = q.has('lshVisit') ? Number(q.get('lshVisit')) : this.mem.nights === 0 ? 0 : Math.max(this.mem.nights, Math.min(4, rec.timesDone - 1));
    const G = Math.round(Math.max(322, H * 0.35)); this.T = G + 104; this.rs = Math.min(162, (this.rows.bottom - 196 - this.T) / (ROWS - 1)); this.r0 = this.radTo = Math.round(Phaser.Math.Clamp(this.rs * 0.96, 138, 150));
    this.plan(q.get('lshTypes')?.split(',') as GType[] | undefined, q.get('lshZone') as Zone | null);

    const time = phase() === 'dusk' ? 'dusk' : 'night', gl = this.glades, z = gl[0].zone, last = gl.length - 1, seed = 41 + Math.floor(this.R() * 4), ex = (i: number) => i * W + gl[i].exit;
    this.F = addForest(this, {
      id: 'leshy', seed, width: W * gl.length, ground: G, density: 1.5, time, orb: { x: 0.79, y: Math.max(0.2, 268 / H) }, clearings: gl.map((_, i) => ({ x: ex(i), w: i === last ? 230 : 150 })), species: z === 'birch' ? { birch: 5, spruce: 1.6 } : z === 'bog' ? { dead: 2, spruce: 3, birch: 1 } : { spruce: 4, pine: 1.2, birch: 0.8 }, snowfall: 0.8,
      lights: gl.map((_, i) => ({ x: ex(i), y: G + 6, r: 230, color: 0x5fffc0, power: 0.34, glow: false })),
      paint: (c, P, r) => gl.forEach((_, i) => { if (i === last) paintLeshyGate(c, P, ex(i), G + 26, 0.6, 3); else paintArch(c, P, ex(i), G + 26, r); }),
    });
    const P = this.F.P; bakeThings(this, P, seed, this.tt('auIcon')); bakeLeshy(this, P); this.events.once('shutdown', () => freeArt(this));
    this.children.list.forEach((o) => { if (o instanceof Phaser.GameObjects.Particles.ParticleEmitter && (o.depth >= 1000 || o.depth < -600)) this.downSnow.push(o); });
    this.upSnow = this.add.particles(0, H + 20, 'glow', { x: { min: 0, max: W }, speedY: { min: -170, max: -70 }, speedX: { min: -20, max: 20 }, scale: { min: 0.03, max: 0.11 }, alpha: { start: 0.9, end: 0.1 }, lifespan: 9000, frequency: 55, tint: [0xd8ff9a, 0x9affd0, 0xffffff], blendMode: 'ADD', emitting: false }).setScrollFactor(0).setDepth(D.glow);

    this.warm = this.add.image(0, 0, 'leshy.warm').setTint(0xffb878).setDepth(1).setAlpha(0.56); this.core = this.add.image(0, 0, 'leshy.warm').setTint(0xff8a3c).setBlendMode('ADD').setDepth(1.5).setAlpha(0.16); this.held = this.add.image(0, 0, 'look.bloom').setTint(0xffa850).setBlendMode('ADD').setDepth(D.beam + 1).setAlpha(0.5);
    // moonlight that the darkness does not eat: the disc, its halo, a glowing mist along the edge of the trees
    { const o = this.F.orb, sky = (key: string, x: number, y: number, w: number, h: number, col: number, a: number) => this.add.image(x, y, key).setDisplaySize(w, h).setTint(col).setAlpha(a).setBlendMode('ADD').setScrollFactor(0).setDepth(D.beam - 1); sky('look.bloom', o.x, o.y, 900, 900, P.halo, 0.3); sky('look.bloom', o.x, o.y, 330, 330, P.halo, 0.45); this.add.image(o.x, o.y, 'forest.leshy.orb').setScrollFactor(0).setDepth(D.beam - 1).setAlpha(0.7);
      for (const [x, dy, w, h, a] of [[150, -30, 900, 190, 0.34], [600, -70, 800, 240, 0.26], [360, 20, 1200, 110, 0.2]]) { const m = sky('forest.fog', x, G + dy, w, h, 0x2f9a86, a); this.tweens.add({ targets: m, x: x + 90, alpha: a * 0.6, duration: 7000 + w * 3, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }); } }
    this.dark = this.add.image(0, 0, 'leshy.dark').setDepth(D.dark).setTint(NIGHT).setAlpha(VEIL);
    this.shade = [0, 1, 2, 3].map(() => this.add.image(0, 0, 'px').setOrigin(0).setDepth(D.dark).setAlpha(VEIL));
    this.rim = this.add.image(0, 0, 'leshy.rim').setBlendMode('ADD').setDepth(D.beam + 1).setTint(MOSS).setAlpha(0.16);
    this.cone = this.add.image(0, 0, 'leshy.cone').setOrigin(0.5, 0).setBlendMode('ADD').setTint(0xffc27a).setAlpha(0.1).setDepth(D.beam);
    this.gate = this.add.image(0, 0, 'look.bloom').setBlendMode('ADD').setTint(0x6fffc0).setDepth(D.glow).setAlpha(0);
    for (let i = 0; i < 40; i++) this.prints.push({ im: this.add.image(0, 0, 'leshy.print').setOrigin(HOLD.print.ox, HOLD.print.oy).setScale(HOLD.print.s * 0.8).setDepth(D.print).setVisible(false), t: 0 });
    for (let i = 0; i < 1; i++) { const e = () => this.add.image(0, 0, 'leshy.eye').setBlendMode('ADD').setDepth(D.glow + 2).setScale(0.62).setVisible(false); this.eyes.push({ a: e(), b: e(), k: 0, x: 0, y: 0, t: 2 + i * 2, on: false }); }
    this.ghosts = { ring: this.add.image(0, 0, 'leshy.rim').setBlendMode('ADD').setDepth(D.glow + 5).setTint(0xffe2a0).setAlpha(0), hand: this.add.image(0, 0, 'spark').setBlendMode('ADD').setDepth(D.glow + 6).setTint(0xfff0c0).setAlpha(0).setScale(1.6) };
    const kid = createKid(this, W / 2, H + 200, { scale: 0.36 }).setDepth(D.thing); this.kid = kid; this.rig = kid.list[1] as Box; this.seat = lightKid(this, P, kid); this.lamp = this.add.image(0, 0, 'leshy.lamp').setOrigin(0.5, 0.05).setScale(0.52);

    applyCinematicLook(this, { phase: P.phase, grain: 0.1, vignette: 1.05 });
    const me = this as unknown as { hintBox: Box; backPill?: Box }; me.hintBox.setScrollFactor(0, 0, true); this.time.delayedCall(0, () => me.backPill?.setScrollFactor(0, 0, true));
    this.input.on('pointerdown', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => this.down(p, over));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => { if (!this.press) return; if (Math.hypot(p.x - this.press.x, p.y - this.press.y) > 16) this.press.far = true; if (this.press.far) this.aim(p); });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => this.upAt(p)); this.input.on('pointerupoutside', () => { this.press = undefined; });
    this.startGlade(0);
  }

  private plan(types: GType[] | undefined, zone: Zone | null): void {
    const v = this.level, r = this.R, valid = types?.filter((t) => t === 'hide' || t === 'riddle'), all: GType[] = valid?.length ? valid : v === 0 ? ['hide', 'hide'] : ['hide', 'riddle', 'hide'];
    const zones: Zone[] = ['fir', 'birch', 'bog', 'up'], pool = ITEMS.filter((i) => !this.mem.items[i]), bag = shuffle(pool.length >= 3 ? [...pool] : [...pool, ...shuffle(ITEMS.filter((i) => !pool.includes(i)), r)], r), later = zones[Math.floor(r() * 4)]; let hunt = 0;
    all.forEach((type, g) => {
      const z = zone ?? (v < 4 ? zones[v] : later), exit = this.colX(1 + Math.floor(r() * 3)); let kinds: Kind[], b: Board, dl: Glade['deal'];
      if (type === 'hide') { dl = deal(r, v, hunt++, this.mem.habits, !this.mem.items.whistle); b = board(r, dl.cfg.n, this.colX, this.T, this.rs, this.r0); kinds = [...shuffle([...SUSPECTS], r), ...shuffle([...SUSPECTS], r)].slice(0, dl.cfg.n); }
      else { kinds = ['fir', 'birch', 'stump', 'snowman', 'mush', 'hay']; b = board(r, 6, this.colX, this.T + this.rs * 0.6, this.rs * 0.88, this.r0); }
      const free = shuffle(Array.from({ length: COLS * (ROWS - 1) }, (_, i) => i).filter((c) => !b.cells.includes(c)), r).map((c) => ({ x: this.colX(c % COLS), y: this.T + Math.floor(c / COLS) * this.rs }));
      this.glades.push({ type, zone: z, board: b, kinds, exit, item: bag[g % bag.length], deal: dl, mush: type === 'hide' && v > 0 ? free.splice(Math.max(0, free.findIndex((p) => !b.spots.some((q) => Math.abs(q.x - p.x) < 60 && q.y > p.y && q.y - p.y < this.rs * 1.4))), 1)[0] : undefined, pools: z === 'bog' && type === 'hide' ? free.slice(0, 2) : [] });
    });
  }

  private colX = (c: number) => W / 2 + (c - (COLS - 1) / 2) * 129;
  private exitPt = (): Pt => ({ x: this.ox + this.glade.exit, y: this.T - 80 });
  private get glade(): Glade { return this.glades[this.gi]; }
  private keep<T extends Phaser.GameObjects.GameObject>(o: T): T { this.bits.push(o); return o; }
  private ms(x: number): number { return x / this.fast; }
  private later(ms: number, f: () => void): void { const g = this.gi; this.time.delayedCall(this.ms(ms), () => { if (this.gi === g && (this.st === 'play' || this.st === 'enter')) f(); }); }
  private pan = (x: number) => Phaser.Math.Clamp((x - this.ox - W / 2) / (W / 2), -0.8, 0.8);

  private hold(im: Img, tex: string, up: boolean): void { const q = HOLD[tex], th = im.setTexture(q.key).height, tip = q.oy - q.h / q.s / th; im.setFlipY(up).setOrigin(q.ox, up ? 1 - tip : q.oy).setScale(q.s); }
  private mk(kind: Kind, p: Pt, n: number, i: number): Thing {
    const x = this.ox + p.x, tex = kind === 'mush' ? 'mush1' : kind === 'fir' || kind === 'birch' ? kind + (n % (kind === 'fir' ? 3 : 2)) : kind + '0', im = this.keep(this.add.image(x, p.y, 'leshy.' + tex)), sh = this.keep(this.add.image(x, p.y, 'glow').setTint(0x081230).setDepth(D.shadow)), ring = this.keep(this.add.image(x, p.y, 'leshy.rim').setBlendMode('ADD').setTint(WARM).setDepth(D.print).setDisplaySize(150, 58).setAlpha(0));
    const t: Thing = { kind, tex, i, x, y: p.y, im, sh, ring, lit: 0, on: false, tilt: 0, up: false, n: 1, seed: this.R() * 9, pips: {} }; this.hold(im, tex, false); im.setDepth(D.thing + p.y * 0.1); this.things.push(t); return t;
  }

  private startGlade(i: number): void {
    this.bits.forEach((b) => b.destroy()); this.him?.destroy(); this.him = undefined; this.dropPick();
    Object.assign(this, { bits: [], things: [], hedge: [], gi: i, ox: i * W, st: 'enter', open: false, auto: false, notes: 0, hunt: undefined, busy: true, wrongs: 0, idle: 0, hintsShown: 0, plays: 0, lending: false, out: 0, rLock: false, press: undefined, finger: undefined });
    this.cameras.main.scrollX = this.ox; const g = this.glade; this.mood(g.zone === 'up', true); this.prints.forEach((p) => { p.t = 0; p.im.setVisible(false); });
    g.kinds.forEach((k, n) => this.mk(k, g.board.spots[n], n, g.type === 'hide' ? n : -1)); if (g.mush) this.mk('mush', g.mush, 0, -1);
    g.pools.forEach((p, n) => { const im = this.keep(this.add.image(this.ox + p.x, p.y, 'leshy.pool' + n)); this.hold(im, 'pool' + n, false); im.setDepth(D.print - 0.5); const l = this.keep(this.add.image(im.x, p.y - 26, 'look.bloom').setTint(0x3fe0a0).setBlendMode('ADD').setDisplaySize(170, 110).setAlpha(0.35).setDepth(D.glow)); this.tweens.add({ targets: l, alpha: 0.18, duration: 1700 + n * 180, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }); });
    // the way on is shut: firs shoulder to shoulder in front of the gate
    for (let n = 0; n < 10; n++) { const x = this.ox + 18 + n * 76 + (this.R() - 0.5) * 22, y = this.T - 74 + (n % 2) * 17, tex = 'fir' + (n % 3), im = this.keep(this.add.image(x, y, 'leshy.' + tex)), sh = this.keep(this.add.image(x, y, 'glow').setTint(0x081230).setDepth(D.shadow).setDisplaySize(100, 34).setAlpha(0.45)); this.hold(im, tex, false); im.setScale(HOLD[tex].s * 0.66).setDepth(D.thing + y * 0.1).setTint(this.F.P.sprite); this.hedge.push({ im, sh, x, y }); }
    const e = this.exitPt(); this.tweens.killTweensOf(this.gate); this.gate.setPosition(e.x, e.y - 40).setDisplaySize(330, 380).setAlpha(0.14);
    if (g.type === 'hide') { this.hunt = new Case(this.R, g.board.spots.map((p) => ({ ...p })), g.deal!.cfg); this.things.forEach((t) => this.show(t, false)); }
    else {
      const s = g.exit <= W / 2 ? 1 : -1; this.him = new Leshy(this, e.x + s * 178, this.T - 20, 0.46, D.him); this.keep(this.add.image(e.x + s * 178, this.T - 74, 'look.bloom').setTint(MOSS).setBlendMode('ADD').setDisplaySize(330, 300).setAlpha(0.42).setDepth(D.him - 1));
      if (this.level > 1) { const p = { x: this.colX(2) + 60, y: this.T + this.rs * 3.35 }, h = addHare(this, this.F.P, this.ox + p.x, p.y, 0.8, D.thing + p.y * 0.1); h.disableInteractive(); this.keep(h); const t = this.mk('mush', p, 0, -1); t.im.setVisible(false); t.hare = h; }
      const has = new Set<string>(this.things.map((t) => (t.hare ? 'hare' : t.kind))), old = ['fir', 'birch', 'stump', 'snowman', 'hay', 'mush', 'hare'].filter((k) => has.has(k)); this.riddles = shuffle(old, this.R).slice(0, 2); if (this.level >= 2 && this.R() < 0.6) this.riddles[1] = this.R() < 0.5 ? 'moon' : 'kid'; if (this.level === 1 || this.R() < 0.35) this.riddles.push('leshy'); this.rq = 0; this.rWrong = 0;
    }
    this.eyes.forEach((q, n) => { q.on = false; q.t = 3 + n * 2.2; }); this.buildTools();
    // the kid comes out of the dark with a lantern, and stays put: the light does the walking
    const kx = this.ox + W / 2, ky = this.T + this.rs * 4; this.kid.setPosition(kx, ky + 170).setAlpha(1).setScale(0.36); this.L = { x: kx, y: ky + 130 }; this.Lt = { x: kx, y: ky - 60 }; this.rad = 0; this.radTo = this.r0; this.setHint('');
    this.later(850, () => this.intro());
  }
  private show(t: Thing, on: boolean): void { t.im.setVisible(on); t.sh.setVisible(on); }
  private intro(): void {
    if (this.st !== 'enter') return; this.st = 'play'; const g = this.glade;
    if (g.type === 'riddle') { this.busy = false; this.setHint(this.tt('riddleHint')); this.him?.set('joy').jump(); this.say(this.tt('hi.' + mood(this.mem.fr)), 'him', 2300, () => this.ask()); return; }
    // he shows the stake, brags, and is gone the moment the light blinks
    const x = this.ox + W / 2, y = this.T + this.rs * 1.9, him = (this.him = new Leshy(this, x, y, 0.56, D.him)), c = this.hunt!, sly = this.level >= 5; this.Lt = { x, y: y - 60 }; him.set('joy').jump(); him.gaze = { x: this.kid.x, y: this.kid.y }; this.tweens.add({ targets: him.box, scale: { from: 0.1, to: 0.56 }, duration: this.ms(380), ease: 'Back.easeOut' }); this.puff(x, y); this.sfx('leshy.giggle', { volume: 0.7 });
    const it = g.item ? this.keep(this.add.image(x + 118, y - 128, 'leshy.items', g.item).setScale(0.1).setDepth(D.him + 1)) : undefined; if (it) { this.tweens.add({ targets: it, scale: 0.85, duration: this.ms(420), delay: this.ms(200), ease: 'Back.easeOut' }); this.tweens.add({ targets: it, y: it.y - 12, angle: 8, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }); }
    this.say(this.tt(c.learnt ? 'learnt.' + c.learnt : c.poker ? 'poker' : 'brag.' + (this.gi ? 1 : mood(this.mem.fr))), 'him', sly ? 3000 : 2300, () => {
      this.out = 1.7; him.set('sly').jump(); this.sfx('leshy.hush'); buzz(20);
      this.later(420, () => { this.puff(x, y); him.destroy(); if (this.him === him) this.him = undefined; it?.destroy(); this.things.forEach((t) => this.show(t, true)); [0, 220, 460].forEach((d, i) => this.later(d, () => this.sfx('leshy.patter', { volume: 0.7, pan: [-0.6, 0.7, 0][i], pitch: 0.9 + i * 0.12 }))); });
      this.later(1250, () => { this.out = 0; this.Lt = { x, y: this.T + this.rs * 2.8 }; this.busy = false; this.voiceIn = 7 + this.R() * 3; this.idle = 0; this.sfx('leshy.giggle', { volume: 0.35, pitch: 1.1 }); this.introHint(); });
    });
  }
  private introHint(): void {
    const c = this.hunt!, first = this.btns.find((b) => b.left > 0 && !(b.id in this.mem.habits) && b.id !== 'whistle') ?? (this.level < 1 && this.gi === 0 ? this.btns[0] : undefined);
    this.btns.forEach((b) => b.box.setVisible(true)); if (this.level === 0 && this.gi === 0) this.setHint(this.tt('lead')); else this.setHint(this.tt(c.learnt ? 'learntHint' : c.poker ? 'pokerHint' : first ? 'tool.' + first.id : 'other'));
    if (first) { this.pulse(first); if ((c.learnt || c.poker) && this.level > 0) this.later(3600, () => { if (!this.plays) this.setHint(this.tt('tool.' + first.id)); }); }
    if (this.level === 0 && this.gi === 0) this.later(1400, () => { if (!this.press && !this.plays) { const s = this.things.find((t) => t.i >= 0)!; this.ghost([this.L, { x: s.x, y: s.y - 30 }]); } });
  }
  private pulse(b: ToolBtn): void { this.tweens.add({ targets: b.box, scale: 1.2, duration: 380, yoyo: true, repeat: 3, ease: 'Sine.easeInOut' }); }

  // ───────────────────────────── the light, the finger ─────────────────────────────
  private aim(p: Pt): void { this.finger = { x: p.x, y: p.y }; if (this.busy && !this.open) return; const off = p.y > H - 250 ? Math.max(0, (H - 12 - p.y) / 238) * 122 : 122; this.auto = false; this.Lt = { x: Phaser.Math.Clamp(p.x, 0, W) + this.ox, y: Phaser.Math.Clamp(p.y - off, this.T - 130, this.T + 4 * this.rs + 100) }; }
  private down(p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]): void {
    if (this.skipSay && !(this.st === 'house' && this.choices.length)) { this.skipSay(); } if (this.st === 'house') { this.houseTap(p); return; } if (this.st !== 'play' || over.length) return;
    const k = this.pick; if (k && Math.abs(p.x + this.ox - k.x) < 130 && Math.abs(p.y - k.y) < 48) { this.dropPick(); this.accuse(k.t); return; }
    const b = this.btns.find((q) => q.box.visible && Math.abs(q.x - p.x) < 49 && Math.abs(q.y - p.y) < 56); if (b) { this.useTool(b); return; }
    this.press = { x: p.x, y: p.y, t: this.clock, far: false };
  }
  private upAt(p: Phaser.Input.Pointer): void { const q = this.press; this.press = undefined; this.finger = undefined; if (q && !q.far && this.st === 'play' && !this.busy && this.clock - q.t < 0.45 * this.fast) this.tap({ x: p.x + this.ox, y: p.y }); }
  private tap(p: Pt): void {
    if (this.him && this.glade.type === 'riddle' && Math.abs(p.x - this.him.box.x) < 75 && p.y < this.him.box.y + 24 && p.y > this.him.box.y - 170) { this.answer('leshy'); return; }
    const o = this.F.orb; if (Math.hypot(p.x - this.ox - o.x, p.y - o.y) < 90) { this.juice.sparkle(p.x, p.y, 0xfff4d0, 6); this.answer('moon'); return; }
    let best: Thing | undefined, bd = 1e9; if (!this.open) for (const t of this.things) { const h = HOLD[t.tex].h, dx = Math.abs(p.x - t.x), dy = p.y - t.y; if (dx > 66 || dy > 44 || dy < -Math.max(90, h * 0.9)) continue; const d = dx + Math.abs(dy + h * 0.35) * 0.55; if (d < bd) { bd = d; best = t; } }
    if (Math.abs(p.x - this.kid.x) < 48 && p.y < this.kid.y + 14 && p.y > this.kid.y - 130 && bd > 40) { this.dropPick(); if (this.glade.type === 'riddle' && !this.rLock) this.answer('kid'); else this.kid.wave(); return; }
    if (!best) { this.dropPick(); this.Lt = { x: p.x, y: Phaser.Math.Clamp(p.y, this.T - 130, this.T + 4 * this.rs + 100) }; return; }
    if (!best.on) { this.dropPick(); this.Lt = { x: best.x, y: best.y - 34 }; this.sfx('tap', { volume: 0.4 }); if (this.glade.type === 'riddle') { this.kid.lookAt(best.x); best.tilt = 6; if (!this.rLock) this.answer(best.hare ? 'hare' : best.kind); } else if (best.i >= 0) this.choose1(best); return; }
    this.kid.lookAt(best.x); best.tilt = 6; this.sfx('leshy.bump', { volume: 0.7 }); buzz(10);
    if (this.glade.type === 'riddle') { if (!this.rLock) this.answer(best.hare ? 'hare' : best.kind); return; }
    if (best.i < 0) { this.say(this.tt('p.mush.' + best.n), 'kid', 1900); return; }
    if (this.pick?.t === best) { this.dropPick(); this.accuse(best); } else this.choose1(best);
  }

  private lit(p: Pt, k = 1): boolean { return Math.hypot(p.x - this.L.x, (p.y - 30 - this.L.y) / KY) < this.rad * k; }

  private stepThings(dt: number): void {
    const P = this.F.P, hunting = !!this.hunt && !this.open;
    for (const t of this.things) {
      const was = t.on; t.on = this.lit(t, was ? 0.97 : 0.94); t.lit += ((t.on ? 1 : 0) - t.lit) * Math.min(1, dt * 9);
      if (was && !t.on && t.kind === 'mush' && !t.hare && hunting && !this.busy && t.n < 7) { t.n++; t.tex = 'mush' + t.n; this.hold(t.im, t.tex, false); this.sfx('leshy.mush', { volume: 0.4, pitch: 0.8 + t.n * 0.12, pan: this.pan(t.x) }); } else if (t.on && !was && t.kind === 'mush' && t.n === 7) this.seven(t);
      let hop = 0, ang = 0, sy = 1, ox = 0;
      if (t.walk) { const w = t.walk; w.t = Math.min(1, w.t + dt / 0.95); const k = Phaser.Math.Easing.Sine.InOut(w.t); t.x = w.x0 + (w.x1 - w.x0) * k; t.y = w.y0 + (w.y1 - w.y0) * k; hop = Math.abs(Math.sin(w.t * Math.PI * 5)) * 9; if (w.t >= 1) t.walk = undefined; }
      if (this.open && t.on && !t.part) this.partOne(t);
      if (t.part) { const q = this.glide(t.part, dt); t.x = q.x; hop += q.hop; ang += q.ang; }
      if (t.act) {
        const a = t.act; a.t += dt / (a.k === 'lean' ? 1.9 : 1.7); const k = Math.min(1, a.t);
        if (a.k === 'flip') { const up = k > 0.14 && k < 0.8; if (up !== t.up) { t.up = up; this.hold(t.im, t.tex, up); } sy = k < 0.28 ? Math.abs(Math.cos((k / 0.28) * Math.PI)) : k > 0.66 ? Math.abs(Math.cos(((k - 0.66) / 0.28) * Math.PI)) : 1; if (k > 0.94) sy = 1; }
        else if (a.k === 'stuck') { const p = k < 0.35 ? Phaser.Math.Easing.Back.Out(k / 0.35) : k < 0.72 ? 1 : 1 - Phaser.Math.Easing.Bounce.Out((k - 0.72) / 0.28); ang += a.d * 72 * p + (k > 0.35 && k < 0.72 ? Math.sin(this.clock * 26) * 5 : 0); }
        else { const p = Math.sin(k * Math.PI); ang += a.d * 21 * p + Math.sin(this.clock * 15) * 2 * p; ox = a.d * 24 * p; sy = 1 + 0.08 * p; }
        if (a.t >= 1) { t.act = undefined; if (t.up) { t.up = false; this.hold(t.im, t.tex, false); } }
      }
      t.tilt *= Math.pow(0.02, dt); ang += t.tilt * Math.sin(this.clock * 22);
      const h = HOLD[t.tex]; t.im.setPosition(t.x + ox, t.y - hop).setAngle(ang).setScale(h.s, h.s * Math.max(0.02, sy)).setDepth(D.thing + t.y * 0.1).setTint(mix(P.sprite, 0xffe2b8, t.lit)); if (t.hare) t.hare.setPosition(t.x, t.y);
      if (t.cap) { const r = Phaser.Math.DegToRad(ang), H1 = h.h * 0.95; t.cap.setVisible(t.im.visible && !t.up && sy > 0.9).setPosition(t.x + ox + Math.sin(r) * H1, t.y - hop - Math.cos(r) * H1).setAngle(ang).setDepth(t.im.depth + 0.01).setTint(mix(P.sprite, 0xffe2b8, t.lit)); }
      const isPick = this.pick?.t === t; t.ring.setPosition(t.x, t.y + 2).setTint(isPick ? 0xffb43c : WARM).setAlpha(hunting && t.i >= 0 && t.im.visible ? (isPick ? 0.95 : 0.55 * t.lit) : 0);
      this.setPips(t);
      const dx = t.x - this.L.x, dy = (t.y - this.L.y) / KY, d = Math.hypot(dx, dy) || 1, len = 40 + Math.min(80, d * 0.5), a = Math.atan2(dy * KY, dx); t.sh.setPosition(t.x + Math.cos(a) * len * 0.62, t.y - 2 + Math.sin(a) * len * 0.5).setRotation(a).setDisplaySize(95 + len * 1.5, 58).setAlpha(0.3 + t.lit * 0.55);
    }
    for (const t of this.hedge) { const on = this.lit({ x: t.x, y: t.y }, 1.12); if (this.open && on && !t.part) this.partOne(t); if (t.part) { const q = this.glide(t.part, dt); t.x = q.x; t.im.setPosition(q.x, t.y - q.hop).setAngle(q.ang); t.sh.setPosition(q.x, t.y); } }
  }
  private setPips(t: Thing): void { const ps = TRICKS.flatMap((k) => (t.pips[k] ? [t.pips[k]!] : [])); ps.forEach((p, i) => p.setPosition(t.x + (i - (ps.length - 1) / 2) * 40, t.y + 28).setVisible(t.im.visible && !t.walk && !this.open)); }
  private puff(x: number, y: number): void { this.juice.puff(x, y - 4, this.F.P.snowLit, 7); }
  private seven(t: Thing): void {
    t.n = 6; t.tilt = 18; this.sfx('leshy.giggle', { pitch: 1.8 }); this.juice.sparkle(t.x, t.y - 40, 0xffb0a0, 14); this.say(this.tt('p.mush.7'), 'kid', 1500);
    if (!this.mem.items.cap && !this.got.includes('cap')) this.collect('cap', t.x, t.y - 30); else { t.n = 1; t.tex = 'mush1'; this.hold(t.im, t.tex, false); }
  }

  // ───────────────────────────── the tricks ─────────────────────────────
  private buildTools(): void {
    this.btns.forEach((b) => b.box.destroy()); this.btns = []; const own = this.glade.deal?.tools; if (!own) return; const ids = TOOLS.filter((t) => own[t]), y = this.rows.bottom - 46, n = ids.length, gap = Math.min(116, 640 / n);
    ids.forEach((id, i) => {
      const x = W / 2 + (i - (n - 1) / 2) * gap, bg = this.add.graphics(); bg.fillStyle(mix(this.F.P.ink, 0x0c3a3c, 0.5), 0.86).fillCircle(0, 0, 47).lineStyle(2.5, MOSS, 0.55).strokeCircle(0, 0, 47);
      const ic = id === 'whistle' ? this.add.image(0, -5, 'leshy.items', 'whistle').setScale(0.7) : id === 'yarn' ? this.add.image(0, -4, 'leshy.yarn').setScale(0.72) : this.add.image(0, -6, 'leshy.ic.' + id).setScale(HOLD['ic.' + id].s * 0.92);
      const dots = [0, 1, 2, 3].map(() => this.add.image(0, 35, 'dot').setScale(0.28).setTint(0xffd98a)), leaf = this.add.image(33, -33, 'leshy.leaf').setScale(HOLD.leaf.s * 1.05).setVisible(this.hunt?.learnt === id), box = this.add.container(x, y, [bg, ic, ...dots, leaf]).setDepth(2000).setScrollFactor(0, 0, true).setBlendMode(Phaser.BlendModes.NORMAL).setVisible(false); const b: ToolBtn = { id, x, y, box, left: own[id]!, dots, leaf }; this.btns.push(b); this.paintBtn(b);
    });
  }
  private paintBtn(b: ToolBtn): void { const n = Math.min(4, b.left); b.dots.forEach((d, i) => d.setVisible(i < n).setX((i - (n - 1) / 2) * 16)); b.box.setAlpha(b.left > 0 ? 1 : 0.4); }
  private useTool(b: ToolBtn): void {
    if (this.busy || this.open || !this.hunt) return; this.dropPick(); this.idle = 0; this.tweens.add({ targets: b.box, scale: { from: 0.86, to: 1 }, duration: 260, ease: 'Back.easeOut' });
    if (b.left <= 0) { this.floatText(b.x + this.ox, b.y - 70, this.tt('empty'), '#ffe0b0'); return; }
    if (b.id === 'whistle') { b.left--; this.paintBtn(b); this.whistle(); return; }
    const group = this.things.filter((t) => t.i >= 0 && this.lit(t, (0.94 * this.r0) / Math.max(1, this.rad))).sort((p, q) => p.x - q.x), k = b.id; if (k !== 'yarn' && k !== 'count' && !group.length) { this.setHint(this.tt('unlit')); this.sfx('leshy.bump', { volume: 0.4 }); return; }
    b.left--; this.paintBtn(b); this.plays++; this.mem.habits[k] = (this.mem.habits[k] ?? 0) + 1; this.busy = true; this.Lt = { ...this.L };
    if (k === 'yarn') this.rollYarn(); else if (k === 'count') this.countOut(); else this.probe(k, group);
  }
  /** one trick, everybody in the light answers in turn; a mark under each remembers the answer */
  private probe(k: Trick, group: Thing[]): void {
    const odd = this.hunt!.probe(k, group.map((t) => t.i)), gap = k === 'au' ? 560 : 170; let start = 700;
    if (k === 'au') { this.kid.wave(); this.sfx('leshy.au'); this.say(this.tt('au'), 'kid', 800); this.wave(this.kid.x, this.kid.y - 60, 2.4); start = 950; }
    else if (k === 'snow') { const b = this.add.image(this.kid.x, this.kid.y - 90, 'leshy.ic.snow').setScale(0.5).setDepth(D.him); this.kid.wave(); this.sfx('pop'); this.tweens.add({ targets: b, x: this.L.x, y: this.T - 150, scale: 0.25, angle: 300, duration: this.ms(480), ease: 'Quad.easeOut', onComplete: () => { b.destroy(); shedSnow(this, this.F.P, this.L.x, this.T - 150, this.L.y, 190); this.sfx('leshy.hush', { volume: 0.5 }); } }); }
    else if (k === 'coat') { this.mood(true); this.later(2350, () => this.mood(this.glade.zone === 'up')); start = 420; }
    else { const g = this.keep(this.add.image(this.kid.x, this.kid.y - 60, 'leshy.ginger').setScale(0.4).setDepth(D.him)); this.juice.arcTo(g, this.L.x, this.L.y + 40, 110, this.ms(420)); this.sfx('pop'); this.later(2500, () => { this.sfx('leshy.munch', { volume: 0.7 }); this.juice.puff(g.x, g.y, 0xc88a50, 10); g.destroy(); this.mem.fr = Math.min(FR_MAX, this.mem.fr + 0.25); }); }
    group.forEach((t, n) => this.later(start + n * gap, () => this.react(k, t, odd[n])));
    const end = start + (group.length - 1) * gap + (k === 'au' ? 750 : k === 'snow' ? 1500 : 1750); this.later(end, () => { group.forEach((t, n) => this.pip(t, k, odd[n], n * 90)); this.settled(odd); });
  }
  private react(k: Trick, t: Thing, odd: boolean): void {
    const top = t.y - HOLD[t.tex].h, pan = this.pan(t.x);
    if (k === 'au') { this.sfx(odd ? 'leshy.ua' : 'leshy.au', { volume: odd ? 0.65 : 0.35, pan, pitch: odd ? 0.9 : 1.05 }); this.floatText(t.x, Math.max(top - 6, this.T - 110), this.tt(odd ? 'echo.' + Math.floor(t.seed % 4) : 'echo.ok'), odd ? '#ffd98a' : '#eaffd8', odd ? 36 : 31); this.wave(t.x, t.y - 50, 0.9); t.tilt = odd ? 9 : 3; }
    else if (k === 'snow') {
      t.cap?.destroy(); const c = (t.cap = this.keep(this.add.image(t.x, top - 90, 'leshy.cap').setOrigin(HOLD.cap.ox, HOLD.cap.oy))), s = HOLD.cap.s * (t.kind === 'fir' || t.kind === 'birch' ? 0.62 : t.kind === 'bush' ? 0.95 : 0.8); c.setScale(s); this.puff(t.x, top); this.sfx('leshy.bump', { volume: 0.6, pan, pitch: 1.3 }); t.tilt = 7; this.tweens.add({ targets: c, scaleY: { from: s * 1.5, to: s }, scaleX: { from: s * 0.7, to: s }, duration: 260, ease: 'Back.easeOut' });
      if (odd) this.later(480, () => { this.floatText(t.x, top - 10, this.tt('melt'), '#ffd98a', 31); this.sfx('leshy.hush', { volume: 0.5, pitch: 1.7, pan }); t.cap = undefined; c.setAngle(0); this.tweens.add({ targets: c, scaleY: 0.03, scaleX: s * 1.25, alpha: 0.2, duration: this.ms(800), ease: 'Cubic.easeIn', onComplete: () => c.setVisible(false) }); for (let i = 0; i < 6; i++) { const b = this.add.image(t.x + (this.R() - 0.5) * 44, top + 12, 'bokeh').setDepth(D.glow).setScale(0.25).setAlpha(0.75).setTint(0xffffff); this.tweens.add({ targets: b, x: b.x + (this.R() - 0.5) * 50, y: b.y - 60 - this.R() * 60, scale: 1.1, alpha: 0, delay: i * 90, duration: 1100, onComplete: () => b.destroy() }); } });
    } else if (k === 'coat') { t.act = { k: odd ? 'stuck' : 'flip', t: 0, d: t.seed % 2 > 1 ? 1 : -1 }; this.sfx(odd ? 'leshy.bump' : 'leshy.mush', { volume: 0.5, pan, pitch: odd ? 0.7 : 1.4 }); if (odd) this.later(420, () => this.floatText(t.x, top + 20, this.tt('oops'), '#ffd98a', 33)); }
    else { if (odd) { t.act = { k: 'lean', t: 0, d: this.L.x + 2 >= t.x ? 1 : -1 }; this.sfx('leshy.talk', { volume: 0.5, pitch: 0.5, pan }); this.floatText(t.x, top + 10, this.tt('sniff'), '#ffd98a', 33); } else t.tilt = 2; }
    if (odd) buzz([14, 40, 14]);
  }
  private wave(x: number, y: number, s: number): void { const w = this.add.image(x, y, 'leshy.rim').setBlendMode('ADD').setDepth(D.glow + 4).setTint(0xeaffd8).setScale(0.1).setAlpha(0.9); this.tweens.add({ targets: w, scale: s, alpha: 0, duration: 800, ease: 'Cubic.easeOut', onComplete: () => w.destroy() }); }
  private pip(t: Thing, k: Trick, odd: boolean, delay = 0): void { if (t.pips[k]) return; const key = `pip.${k}.${odd ? 1 : 0}`, s = HOLD[key].s, p = (t.pips[k] = this.keep(this.add.image(t.x, t.y + 28, 'leshy.' + key).setDepth(D.glow + 1).setScale(0))); this.tweens.add({ targets: p, scale: odd ? s * 1.12 : s * 0.86, delay: this.ms(delay), duration: this.ms(260), ease: 'Back.easeOut' }); if (odd) this.sfx('leshy.mush', { pitch: 1.6, volume: 0.4 }); }

  /** the trick is over: the light is yours again, and the first nights think aloud with you */
  private settled(odd: boolean[]): void {
    this.busy = false; this.idle = 0; if (this.finger && this.press?.far) this.aim(this.finger); const c = this.hunt; if (!c) return; const once = (k: string) => { if (this.learnt.has(k)) return false; this.learnt.add(k); this.setHint(this.tt(k)); return true; };
    if (this.level < 3) { if (this.things.some((t) => t.i >= 0 && c.odd(t.i) > 1)) once('two'); else if (odd.includes(true)) { if (once('one')) this.later(3400, () => { if (!this.busy && !this.open && this.plays < 3) this.setHint(this.tt('other')); }); } else if (odd.length) once('clean'); }
  }
  private countOut(): void {
    const c = this.hunt!, ids = c.swap(), ts = ids.map((i) => this.things.find((t) => t.i === i)!), to = ts.map((_, n) => ({ x: ts[(n + 1) % ts.length].x, y: ts[(n + 1) % ts.length].y })); this.say(this.tt('one2three'), 'kid', 2100); this.out = 2.7; this.sfx('leshy.hush'); this.kid.cheer();
    ts.forEach((t, n) => this.later(650 + n * 170, () => { t.walk = { x0: t.x, y0: t.y, x1: to[n].x, y1: to[n].y, t: 0 }; this.sfx('leshy.patter', { volume: 0.8, pan: this.pan(t.x), pitch: 0.85 + n * 0.12 }); const a = Math.atan2(to[n].y - t.y, to[n].x - t.x), d = Math.hypot(to[n].x - t.x, to[n].y - t.y), m = Math.max(2, Math.min(8, Math.floor(d / 48))); for (let i = 1; i < m; i++) this.print(t.x + (to[n].x - t.x) * (i / m), t.y + (to[n].y - t.y) * (i / m), a); }));
    this.later(3000, () => { const at = this.things.filter((t) => t.i >= 0).sort((p, q) => p.i - q.i).map((t) => ({ x: t.x - this.ox, y: t.y })); c.settle(at); this.things.filter((t) => t.i >= 0).forEach((t) => this.pip(t, 'count', ids.includes(t.i))); this.settled([]); });
  }
  private rollYarn(): void {
    const c = this.hunt!, x = this.L.x, right = c.yarn(x - this.ox), s = right ? 1 : -1, y0 = this.T + this.rs * 3.75, mid = this.T + this.rs * 1.2, pts: Pt[] = [{ x: this.kid.x, y: this.kid.y }, { x, y: y0 }, { x, y: this.T - 24 }], g = this.keep(this.add.graphics().setDepth(D.print + 0.5)), g2 = this.keep(this.add.graphics().setDepth(D.glow - 2)), ball = this.keep(this.add.image(pts[0].x, pts[0].y, 'leshy.yarn').setOrigin(0.5, 0.8).setScale(0.62).setDepth(D.glow)), q = { t: 0 }; this.sfx('leshy.roll');
    for (let i = 1; i <= 14; i++) { const a = (i / 14) * Math.PI; pts.push({ x: x + s * (46 - Math.cos(a) * 46), y: this.T - 24 - Math.sin(a) * 26 + (i / 14) * (mid - this.T) * 0.5 }); }
    const len = pts.slice(1).map((p, i) => Math.hypot(p.x - pts[i].x, p.y - pts[i].y)), all = len.reduce((a, b) => a + b, 0);
    this.tweens.add({ targets: q, t: all, duration: this.ms(2300), ease: 'Sine.easeInOut', onUpdate: () => { let d = q.t, i = 0; while (i < len.length - 1 && d > len[i]) d -= len[i++]; const k = Math.min(1, d / (len[i] || 1)), X = pts[i].x + (pts[i + 1].x - pts[i].x) * k, Y = pts[i].y + (pts[i + 1].y - pts[i].y) * k; ball.setPosition(X, Y).setAngle(q.t * 1.4 * s); for (const [o, a] of [[g, 0.9], [g2, 0.45]] as const) { o.clear().lineStyle(4, 0xff8a5a, a).beginPath().moveTo(pts[0].x, pts[0].y); for (let j = 1; j <= i; j++) o.lineTo(pts[j].x, pts[j].y); o.lineTo(X, Y).strokePath(); } }, onComplete: () => { if (this.st !== 'play') return; this.sfx('leshy.mush', { pitch: 0.8 }); this.tweens.add({ targets: ball, y: ball.y - 16, duration: 170, yoyo: true, repeat: 2, ease: 'Quad.easeOut' }); this.setHint(this.tt('gave')); this.settled([]); } });
  }
  private whistle(): void {
    this.sfx('leshy.whistle'); buzz([30, 30, 80]); this.mem.whistles++; this.bad += 0.05; this.mem.fr = Math.max(0, this.mem.fr - 1); const n = this.mem.whistles; this.out = 2.2; this.busy = true; this.clearSay();
    this.later(700, () => { this.say(this.tt(n >= 3 ? 'whistled3' : n === 2 ? 'whistled2' : 'whistled'), { x: this.ox + W / 2, y: this.T + 40 }, 2200); this.sfx('leshy.talk', { pitch: 0.6 }); this.things.forEach((t) => { t.tilt = 14; }); this.cameras.main.shake(260, 0.004); });
    this.later(n >= 3 ? 3200 : 2300, () => { this.busy = false; if (n >= 3 && !this.mem.items.whistle && !this.got.includes('whistle')) { this.collect('whistle', this.kid.x, this.kid.y - 80); this.btns.find((b) => b.id === 'whistle')?.box.setVisible(false); } });
  }
  /** the giggle never comes from where he sits */
  private giggle(): void { const c = this.hunt, t = c && this.things.find((q) => q.i === c.voice); if (!c || !t || this.open) return; c.heard = true; this.sfx('leshy.giggle', { volume: 0.7, pan: this.pan(t.x) }); this.floatText(t.x, t.y - HOLD[t.tex].h * 0.8, this.tt('hihi')); if (this.level < 4 && !this.learnt.has('voice')) { this.learnt.add('voice'); this.later(700, () => { if (!this.open) this.setHint(this.tt('voice')); }); } }

  // ───────────────────────────── the accusation ─────────────────────────────
  private choose1(t: Thing): void {
    this.dropPick(); this.idle = 0; const tx = this.add.text(0, -2, this.tt('accuse'), { fontFamily: FONT_UI, fontSize: '32px', fontStyle: 'bold', color: '#3a1c08' }).setOrigin(0.5), g = this.add.graphics(), x = Phaser.Math.Clamp(t.x, this.ox + 136, this.ox + W - 136), y = Math.max(this.rows.top + 220, t.y - HOLD[t.tex].h - 52), tail = Phaser.Math.Clamp(t.x - x, -90, 90);
    g.fillStyle(0x04161a, 0.45).fillRoundedRect(-117, -35, 234, 78, 39).fillStyle(0xffc25a, 1).fillRoundedRect(-117, -40, 234, 76, 38).fillTriangle(tail - 14, 34, tail + 14, 34, tail, 54).fillStyle(0xfff0c0, 0.5).fillRoundedRect(-100, -35, 200, 18, 9);
    const box = this.add.container(x, y, [g, tx]).setDepth(D.say).setScale(0.5).setBlendMode(Phaser.BlendModes.NORMAL); this.tweens.add({ targets: box, scale: 1, duration: 220, ease: 'Back.easeOut', onComplete: () => { if (this.pick?.box === box) this.tweens.add({ targets: box, scale: 1.09, duration: 480, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }); } }); this.pick = { t, box, x, y };
    if (!this.learnt.has('sure')) { this.learnt.add('sure'); this.setHint(this.tt('sure')); }
    this.later(1300, () => { if (this.pick?.box === box && !this.busy) this.tapGhost(x, y); });
  }
  /** a ghost finger presses the «Попался!» bubble twice */
  private tapGhost(x: number, y: number): void { const h = this.ghosts.hand; this.tweens.killTweensOf(h); h.setPosition(x + 40, y + 70).setAngle(0).setAlpha(0); this.tweens.add({ targets: h, alpha: 0.8, duration: 200 }); this.tweens.add({ targets: h, x: x + 14, y: y + 26, duration: 260, delay: 160, yoyo: true, repeat: 1, ease: 'Sine.easeInOut', onComplete: () => this.tweens.add({ targets: h, alpha: 0, duration: 250 }) }); }
  private dropPick(): void { const p = this.pick; this.pick = undefined; if (p) this.tweens.killTweensOf(p.box); if (p) this.tweens.add({ targets: p.box, scale: 0.6, alpha: 0, duration: 120, onComplete: () => p.box.destroy() }); }
  /** the light closes in, everything holds its breath … */
  private accuse(t: Thing): void {
    const c = this.hunt; if (!c || this.busy || this.open) return; this.busy = true; this.idle = 0; this.setHint(''); this.Lt = { x: t.x, y: t.y - 46 }; this.radTo = 92; this.kid.lookAt(t.x); this.sfx('leshy.hush', { pitch: 0.7 }); [0, 260, 520, 740].forEach((d, i) => this.later(d + 150, () => { t.tilt = 3 + i * 2; this.sfx('leshy.bump', { volume: 0.3 + i * 0.12, pitch: 0.7 + i * 0.12, pan: this.pan(t.x) }); buzz(8 + i * 4); }));
    this.later(1250, () => { this.radTo = this.r0; if (t.i === c.him) this.caught(t); else this.innocent(t); });
  }
  private lodger(t: Thing): void {
    if (t.lodger) return; const tree = t.kind === 'fir' || t.kind === 'birch' || t.kind === 'bush', from: Beast[] = tree ? ['owl', 'squirrel'] : BEASTS.filter((q) => q !== 'owl' && q !== 'squirrel'), b = from[Math.floor(t.seed * 7) % from.length], q = HOLD['b.' + b], y = t.y - HOLD[t.tex].h * (tree ? 0.36 : 0.7), im = (t.lodger = this.keep(this.add.image(t.x, y + 30, 'leshy.b.' + b).setOrigin(q.ox, q.oy).setScale(q.s * 0.2).setDepth(t.im.depth + (tree ? 0.02 : -0.01)).setTint(this.F.P.sprite)));
    this.tweens.add({ targets: im, y, scale: q.s * (tree ? 0.72 : 0.85), duration: this.ms(300), ease: 'Back.easeOut' }); this.tweens.add({ targets: im, angle: { from: -5, to: 5 }, duration: 420, yoyo: true, repeat: 3, ease: 'Sine.easeInOut' }); this.puff(t.x, y); this.say(this.tt('b.' + b), { x: t.x, y: y - 10 }, 2300, undefined, 'l' + t.i); this.sfx('pop', { pitch: 1.2 });
  }
  private innocent(t: Thing): void {
    const c = this.hunt!, had = c.odd(t.i) > 0, clean = c.cleared(t.i); c.out.add(t.i); this.wrongs++; this.misses++; this.bad += 0.22; this.sfx('wrong', { volume: 0.4 }); t.tilt = 16;
    if (had) this.lodger(t); else this.say(this.tt('w.none', { who: this.tt('n.' + t.kind) }), { x: t.x, y: t.y - 60 }, 2300);
    if (t.kind === 'fir') shedSnow(this, this.F.P, t.x, t.y - 130, t.y, 60); this.setHint(this.tt(had ? 'w.beast' : clean ? 'w.clean' : 'w.blind'));
    if (this.wrongs >= MISSES) { this.later(2500, () => this.gaveUp()); return; }
    this.later(1900, () => { const ps = shuffle(this.btns.filter((b) => (PROBES as Tool[]).includes(b.id) && b.id !== c.learnt), this.R).slice(0, 1); ps.forEach((b) => { b.left++; this.paintBtn(b); this.pulse(b); }); this.busy = false; this.voiceIn = 1.2; });
  }
  /** three misses: he cannot sit still any longer, and keeps his treasure */
  private gaveUp(): void { const c = this.hunt!, t = this.things.find((q) => q.i === c.him)!; this.lost++; this.Lt = { x: t.x, y: t.y - 46 }; this.later(500, () => this.reveal(t, false)); }
  private caught(t: Thing): void { this.mem.caught++; if (!this.wrongs) this.mem.clean++; this.reveal(t, true); }
  private reveal(t: Thing, won: boolean): void {
    const c = this.hunt!, sure = c.suspects().length === 1, luck = won && !sure; this.sfx(won ? 'leshy.caught' : 'leshy.giggle'); buzz([20, 40, 30]); this.clearSay(); this.setHint(''); this.juice.sparkle(t.x, t.y - 60, MOSS, 22); this.puff(t.x, t.y - 20); this.show(t, false); t.cap?.destroy(); t.cap = undefined; if (won) this.kid.cheer();
    const him = (this.him = new Leshy(this, t.x, t.y, 0.12, D.him)); him.gaze = { x: this.kid.x, y: this.kid.y - 90 }; him.set(won ? 'wow' : 'joy').jump(); const glow = this.keep(this.add.image(t.x, t.y - 60, 'look.bloom').setTint(MOSS).setBlendMode('ADD').setDisplaySize(330, 300).setAlpha(0.4).setDepth(D.him - 1)); this.tweens.add({ targets: him.box, scale: 0.54, duration: this.ms(480), ease: 'Back.easeOut' });
    // what gave him away hangs over his head …
    const odd = TRICKS.filter((k) => c.seen[t.i][k]); if (won && odd.length) odd.forEach((k, n) => { const key = `pip.${k}.1`, p = this.keep(this.add.image(t.x, t.y - 90, 'leshy.' + key).setDepth(D.him + 6).setScale(0)), s = HOLD[key].s; this.tweens.add({ targets: p, x: Phaser.Math.Clamp(t.x, this.ox + 130, this.ox + W - 130) + (n - (odd.length - 1) / 2) * 78, y: t.y + 52, scale: s * 1.7, delay: this.ms(300 + n * 160), duration: this.ms(420), ease: 'Back.easeOut' }); this.tweens.add({ targets: p, alpha: 0, delay: this.ms(3700), duration: 300 }); });
    // … and whoever was odd for a reason of its own looks out
    this.things.filter((q) => q.i >= 0 && q !== t && !q.lodger && PROBES.some((k) => c.seen[q.i][k])).slice(0, 3).forEach((q, n) => this.later(1500 + n * 450, () => this.lodger(q)));
    this.later(650, () => { him.set(!won ? 'joy' : mood(this.mem.fr) > 1 ? 'joy' : 'sulk'); this.say(this.tt(!won ? 'gaveup' : luck ? 'c.luck' : 'c.' + (this.mem.caught % 4)), 'him', 2900, () => {
      const it = this.glade.item, bye = () => { him.jump().set('sly'); this.sfx('leshy.giggle'); this.tweens.add({ targets: him.box, scaleY: 0.02, scaleX: 0.7, alpha: 0, duration: this.ms(360), ease: 'Back.easeIn', onComplete: () => { this.puff(t.x, t.y); him.destroy(); if (this.him === him) this.him = undefined; glow.destroy(); } }); this.things = this.things.filter((q) => { if (q !== t) return true; Object.values(q.pips).forEach((p) => p.setVisible(false)); q.ring.setVisible(false); return false; }); this.unbar(); };
      if (won && it) { him.set('shy'); this.collect(it, t.x + 60, t.y - 40); this.say(this.tt('drop'), 'him', 1900, bye); } else bye();
    }); });
  }

  // ───────────────────────────── the forest parts ─────────────────────────────
  private unbar(): void { this.open = true; this.busy = false; this.idle = 0; this.auto = false; this.dropPick(); this.things.forEach((t) => { const l = t.lodger; if (l) this.tweens.add({ targets: l, y: l.y + 26, alpha: 0, duration: 260, ease: 'Back.easeIn' }); }); this.btns.forEach((b) => this.tweens.add({ targets: b.box, alpha: 0, duration: 250, onComplete: () => b.box.setVisible(false) })); this.setHint(this.tt('out')); this.sfx('leshy.wonder', { volume: 0.7 }); this.tweens.killTweensOf(this.gate); this.tweens.add({ targets: this.gate, alpha: 0.62, duration: 700, onComplete: () => this.tweens.add({ targets: this.gate, alpha: 0.36, duration: 1500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }) }); if (this.finger && this.press?.far) this.aim(this.finger); }
  /** whatever the light touches bows and steps out of the way for good, a note higher each time */
  private partOne(t: Thing | Tree): void { const near = t.x - this.L.x, d = near >= 0 ? 1 : -1; t.part = { x0: t.x, dx: d * (62 + Math.max(0, 150 - Math.abs(near)) * 0.75), t: 0 }; const n = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24][Math.min(10, this.notes++)]; this.sfx('leshy.mush', { volume: 0.5, pitch: 0.9 * Math.pow(2, n / 12), pan: this.pan(t.x) }); this.puff(t.x, t.y); if (this.notes % 3 === 1) shedSnow(this, this.F.P, t.x, t.y - 90, t.y, 50); this.juice.sparkle(t.x, t.y - 50, MOSS, 4); buzz(8); }
  private glide(p: { x0: number; dx: number; t: number }, dt: number): { x: number; hop: number; ang: number } { p.t = Math.min(1, p.t + dt / 0.5); const k = Phaser.Math.Easing.Back.Out(p.t), s = Math.sin(p.t * Math.PI); return { x: p.x0 + p.dx * k, hop: s * 22, ang: Math.sign(p.dx) * s * 24 }; }
  private stepKid(dt: number): void {
    const k = this.kid, v = 460; let mv = 0; const ky = this.T + this.rs * 4, e = this.exitPt(), to = (x: number, y: number) => { const dx = x - k.x, dy = y - k.y, d = Math.hypot(dx, dy); if (d < 6) return true; const s = Math.min(d, v * dt); k.x += (dx / d) * s; k.y += (dy / d) * s; mv = 1; if (Math.abs(dx) > 12) this.rig.scaleX = Math.abs(this.rig.scaleX) * (dx > 0 ? 1 : -1); return false; };
    if (this.st === 'enter' || (this.st === 'play' && !this.open)) { if (k.y > ky) to(this.ox + W / 2, ky); }
    else if (this.st === 'play') {
      if (!this.press?.far) { if (this.idle > 3 || this.auto) { this.auto = true; this.Lt = { x: this.Lt.x + Phaser.Math.Clamp(e.x - this.Lt.x, -300 * dt, 300 * dt), y: Math.max(e.y - 6, this.Lt.y - 430 * dt) }; } }
      if (this.press?.far || this.auto) to(Phaser.Math.Clamp(this.L.x, this.ox + 60, this.ox + W - 60), Phaser.Math.Clamp(this.L.y + 86, this.T - 20, ky)); k.setScale(0.36 - 0.05 * Phaser.Math.Clamp((ky - k.y) / (ky - this.T), 0, 1));
      if (this.L.y < this.T - 26 && k.y < this.T + this.rs * 1.6) this.leave();
    } else if (this.st === 'leave') { const there = to(e.x, e.y + 14); k.setScale(Math.max(0.27, k.scaleY - dt * 0.07)); if (Math.hypot(k.x - e.x, k.y - e.y) < 70) this.radTo = 0; if (there) { if (this.gi + 1 < this.glades.length) this.startGlade(this.gi + 1); else this.enterHouse(); return; } }
    this.kv += (mv - this.kv) * Math.min(1, dt * 12); const L = this.rig.list as Box[]; if (this.kv > 0.05) { this.ph += dt * 11; const s = Math.sin(this.ph); this.rig.y = -Math.abs(s) * 9 * this.kv; L[0].angle = s * 16 * this.kv; L[1].angle = -s * 16 * this.kv; this.walkT -= dt * mv; if (this.walkT <= 0 && mv) { this.walkT = 0.28; this.sfx('snowstep', { volume: 0.3, pitch: 0.95 + Math.random() * 0.15 }); } } else { this.rig.y *= 0.6; L[0].angle *= 0.6; L[1].angle *= 0.6; }
    k.setDepth(D.thing + k.y * 0.1 + 0.02); this.seat.sync();
  }
  private leave(): void { this.st = 'leave'; this.press = undefined; const e = this.exitPt(); this.Lt = { x: e.x, y: e.y - 10 }; this.setHint(''); this.clearSay(); for (const t of this.hedge) if (!t.part && Math.abs(t.x - e.x) < 90) this.partOne(t); this.sfx('leshy.wonder', { volume: 0.7 }); this.later(500, () => this.sfx('leshy.hush')); }

  // ───────────────────────────── riddles: answer with the lantern ─────────────────────────────
  private ask(): void { if (this.st !== 'play') return; this.rLock = false; this.rWrong = 0; this.idle = 0; const k = this.riddles[this.rq]; this.him?.set(k === 'leshy' ? 'shy' : 'sly'); this.say(this.tt('r.' + k), 'him', 0); }
  private answer(k: string): void {
    if (this.glade.type !== 'riddle' || this.rLock || this.open) { if (k === 'leshy' && this.him) { this.him.set('joy').jump(); this.sfx('leshy.giggle'); } return; } const want = this.riddles[this.rq], him = this.him; if (!him) return; this.rLock = true;
    if (k === want) { this.sfx('leshy.find', { volume: 0.7 }); this.mem.fr = Math.min(FR_MAX, this.mem.fr + 0.5); him.set(k === 'leshy' ? 'shy' : this.rq % 2 ? 'sulk' : 'wow').jump(); this.say(this.tt(k === 'leshy' ? 'ok.leshy' : 'ok.' + (this.rq % 3)), 'him', 1800, () => { this.rq++; if (this.rq < this.riddles.length) { this.ask(); return; } him.set('joy'); this.say(this.tt('pass'), 'him', 2000); const it = this.glade.item; if (it) this.collect(it, him.box.x, him.box.y - 60); this.unbar(); }); }
    else { this.bad += 0.06; this.rWrong++; him.set('joy').jump(); this.sfx('leshy.giggle'); this.say(this.tt('no.' + (this.rWrong % 2 ? 0 : 1)), 'him', 1500, () => { him.set('sly'); this.rLock = false; this.say(this.tt('r.' + want), 'him', 0); if (this.rWrong > 1) this.glance(); }); }
  }
  /** he is a bad liar: his eyes go to the answer */
  private glance(): void { const him = this.him, k = this.riddles[this.rq]; if (!him || this.open) return; const t = this.things.find((q) => (q.hare ? 'hare' : q.kind) === k); him.gaze = k === 'moon' ? { x: this.ox + this.F.orb.x, y: 0 } : k === 'kid' ? { x: this.kid.x, y: this.kid.y } : t ? { x: t.x, y: t.y } : undefined; const p = him.gaze; if (p) { const y = k === 'moon' ? this.F.orb.y : p.y - 60; this.time.delayedCall(700, () => { if (this.riddles[this.rq] === k && this.st === 'play') this.juice.sparkle(p.x, y, MOSS, 9); }); } }

  private print(x: number, y: number, a: number): void { const p = this.prints[this.pi++ % this.prints.length]; p.t = 15; const off = this.pi % 2 ? 9 : -9; p.im.setPosition(x - Math.sin(a) * off, y + Math.cos(a) * off * 0.5).setRotation(Math.abs(Math.cos(a)) > 0.5 ? 0 : a).setFlipX(Math.cos(a) < -0.5).setVisible(true).setAlpha(1); }
  private floatText(x: number, y: number, s: string, col = '#c8ffb0', size = 30): void { const o = this.add.text(Phaser.Math.Clamp(x, this.ox + 90, this.ox + W - 90), y, s, { fontFamily: FONT_UI, fontSize: `${size}px`, fontStyle: 'bold italic', color: col, stroke: '#04161a', strokeThickness: 6 }).setOrigin(0.5).setDepth(D.him + 20).setAlpha(0); this.tweens.chain({ targets: o, tweens: [{ alpha: 1, y: y - 16, duration: 260 }, { alpha: 0, y: y - 60, duration: 1300, delay: 500 }], onComplete: () => o.destroy() }); }
  private collect(id: ItemId, x: number, y: number): void {
    this.got.push(id); this.sfx('leshy.find'); buzz(20); const im = this.add.image(x, y, 'leshy.items', id).setScale(0.3).setDepth(D.say + 5), cy = this.him && this.him.box.y > this.T + this.rs * 2.4 ? this.T + 10 : Math.min(this.T + this.rs * 3, this.kid.y - 330); this.juice.sparkle(x, y, 0xffe08a, 14);
    const tx = this.add.text(this.ox + W / 2, cy + 92, this.tt('i.' + id), { fontFamily: FONT_UI, fontSize: '29px', fontStyle: 'bold', color: '#ffedc0', stroke: '#04161a', strokeThickness: 7, align: 'center', wordWrap: { width: 560 } }).setOrigin(0.5).setDepth(D.say + 5).setAlpha(0);
    this.tweens.add({ targets: im, x: this.ox + W / 2, y: cy, scale: 1.5, duration: this.ms(520), ease: 'Back.easeOut' }); this.tweens.add({ targets: tx, alpha: 1, duration: 300, delay: this.ms(300) }); this.time.delayedCall(this.ms(2300), () => { this.tweens.add({ targets: [im, tx], alpha: 0, y: '-=70', duration: 420, onComplete: () => { im.destroy(); tx.destroy(); } }); });
  }
  /** the coat inside out: the night turns violet and the snow falls up */
  private mood(on: boolean, now = false): void {
    const coat = on && !now; const r = on, col = r ? WITCH : NIGHT; if (now) this.dark.setTint(col); else { this.sfx('leshy.flip'); buzz(25); const f = { k: 0 }, from = this.dark.tintTopLeft; this.tweens.add({ targets: f, k: 1, duration: 700, onUpdate: () => this.dark.setTint(mix(from, col, f.k)) }); const w = this.add.image(this.kid.x, this.kid.y - 50, 'leshy.rim').setBlendMode('ADD').setDepth(D.glow + 8).setTint(r ? 0xd0a0ff : MOSS).setScale(0.2); this.tweens.add({ targets: w, scale: 9, alpha: 0, duration: 1000, ease: 'Cubic.easeOut', onComplete: () => w.destroy() }); this.tweens.add({ targets: this.rig, scaleX: { from: 0.05, to: 1 }, duration: 420, ease: 'Back.easeOut' }); }
    this.rim.setTint(r ? 0xc89aff : MOSS); this.upSnow.emitting = r; if (r) this.upSnow.fastForward(now ? 6000 : 1500, 40); this.downSnow.forEach((e) => e.setVisible(!r));
    const L = this.rig.list, lining = 0xf6e2c0; for (const i of [2, 3, 4]) { const o = L[i]; for (const q of o instanceof Phaser.GameObjects.Container ? o.list.slice(1) : [o]) (q as Img).setTint(coat ? mix(lining, this.F.P.sprite, 0.3) : this.F.P.sprite).setTintMode(coat ? Phaser.TintModes.FILL : Phaser.TintModes.MULTIPLY); } (L[0] as Box).scaleX = coat ? -1 : 1; (L[1] as Box).scaleX = coat ? 1 : -1;
  }

  private say(text: string, who: 'him' | 'kid' | Pt, dur: number, then?: () => void, chan = 'at'): void {
    const id = typeof who === 'string' ? who : chan; this.bubbles.filter((b) => b.who === id).forEach((b) => b.box.destroy()); this.bubbles = this.bubbles.filter((b) => b.who !== id); const him = who === 'him'; if (him) { this.him?.talk(Math.min(2, 0.5 + text.length * 0.035)); this.sfx('leshy.talk', { volume: 0.8 }); }
    const house = this.st === 'house' || this.st === 'end', p: Pt = who === 'him' ? { x: this.him?.box.x ?? 0, y: (this.him?.box.y ?? 0) - 345 * Math.max(0.46, this.him?.box.scaleY || 0.5) } : who === 'kid' ? { x: this.kid.x, y: this.kid.y - 365 * this.kid.scaleY } : { x: who.x, y: who.y - 100 };
    const tx = this.add.text(0, 0, text, { fontFamily: FONT_UI, fontSize: him ? '31px' : '27px', fontStyle: 'bold', color: him ? '#17352e' : '#fff4e2', align: 'center', wordWrap: { width: him ? 400 : 360 }, lineSpacing: -1 }).setOrigin(0.5), w = tx.width + 46, h = tx.height + 28, g = this.add.graphics();
    const x = Phaser.Math.Clamp(p.x, this.ox + w / 2 + 16, this.ox + W - w / 2 - 16); let y = Math.max(house ? 150 : this.rows.top + 96 + h / 2, p.y - h / 2 - 16); for (let n = 0; n < 3; n++) { const o = this.bubbles.find((b) => Math.abs(b.box.x - x) < (b.w + w) / 2 + 6 && Math.abs(b.box.y - y) < (b.h + h) / 2 + 6); if (!o) break; const up = o.box.y - (o.h + h) / 2 - 10; y = up - h / 2 > (house ? 110 : this.rows.top + 40) ? up : o.box.y + (o.h + h) / 2 + 10; } const tail = Phaser.Math.Clamp(p.x - x, -w / 2 + 30, w / 2 - 30); g.fillStyle(him ? 0xeaf8d4 : mix(this.F.P.ink, 0x0c3a3c, 0.45), him ? 0.97 : 0.88).fillRoundedRect(-w / 2, -h / 2, w, h, 24).fillTriangle(tail - 13, h / 2 - 2, tail + 13, h / 2 - 2, tail, h / 2 + 17); tx.y = -1;
    const box = this.add.container(x, y, [g, tx]).setDepth(D.say).setScale(0.6).setAlpha(0).setBlendMode(Phaser.BlendModes.NORMAL); this.tweens.add({ targets: box, scale: 1, alpha: 1, duration: 230, ease: 'Back.easeOut' }); const rec = { box, who: id, w, h }; this.bubbles.push(rec); if (dur <= 0) return;
    let done = false; const end = () => { if (done || !this.scene.isActive()) return; done = true; if (this.skipSay === skip) this.skipSay = undefined; if (this.bubbles.includes(rec)) { this.bubbles = this.bubbles.filter((b) => b !== rec); this.tweens.add({ targets: box, alpha: 0, scale: 0.9, duration: 160, onComplete: () => box.destroy() }); } then?.(); }, t0 = this.clock, skip = () => { if (this.clock - t0 > 0.45) end(); }; if (then) this.skipSay = skip; this.time.delayedCall(this.ms(dur), end);
  }
  private clearSay(): void { this.bubbles.forEach((b) => b.box.destroy()); this.bubbles = []; }

  // ───────────────────────────── never lost ─────────────────────────────
  private help(dt: number): void {
    if (this.st !== 'play') return; this.idle += this.busy ? 0 : dt; const g = this.glade; if (this.open || this.busy) return;
    if (g.type === 'riddle') { if (this.idle > 14) { this.idle = 5; if (!this.rLock) { this.hintsShown++; this.glance(); if (this.hintsShown === 2) this.floatText(this.him!.box.x, this.him!.box.y - 160, this.tt('no.moonlook'), '#c8ffb0', 26); } } return; }
    const c = this.hunt; if (!c) return; const S = c.suspects(), helps = (b: ToolBtn) => (PROBES as Tool[]).includes(b.id) && b.id !== c.learnt && S.some((i) => c.seen[i][b.id as Trick] === undefined), left = this.btns.some((b) => b.left > 0 && (b.id === 'count' || b.id === 'yarn' || helps(b)));
    if (this.level > 0 || this.wrongs) { this.voiceIn -= dt; if (this.voiceIn <= 0) { this.voiceIn = 17 + this.R() * 6; this.giggle(); } }
    // nothing in the pocket can tell the rest apart: he is too curious to let you go
    if (!left && S.length > 1 && this.idle > 2 && !this.lending) { this.lending = true; this.bad += 0.04; this.say(this.tt('lent'), { x: this.ox + W / 2, y: this.T + 20 }, 2400); this.sfx('leshy.talk'); this.later(700, () => { shuffle(this.btns.filter(helps), this.R).slice(0, 2).forEach((b) => { b.left++; this.paintBtn(b); this.pulse(b); }); this.lending = false; }); return; }
    if (this.idle > (this.level === 0 ? 9 : 16)) { this.idle = 0; const known = S.length === 1; this.setHint(this.tt(known && c.odd(S[0]) > 1 ? 'two' : known ? 'pickHint' : c.learnt && this.plays < 2 ? 'learntHint' : c.poker && this.plays < 3 ? 'pokerHint' : S.some((i) => c.odd(i)) ? 'other' : 'lead')); }
  }
  private ghost(pts: Pt[]): void { if (pts.length < 2) return; const { ring, hand } = this.ghosts, s = { t: 0 }, show = () => { const i = Math.min(pts.length - 2, Math.floor(s.t)), k = s.t - i, x = pts[i].x + (pts[i + 1].x - pts[i].x) * k, y = pts[i].y + (pts[i + 1].y - pts[i].y) * k; ring.setPosition(x, y); hand.setPosition(x, y).setAngle(s.t * 60); }; ring.setDisplaySize(this.r0 * 2.3, this.r0 * 2.3 * KY); show(); this.tweens.add({ targets: [ring, hand], alpha: 0.75, duration: 250 }); this.tweens.add({ targets: s, t: pts.length - 1, duration: 620 * (pts.length - 1), ease: 'Sine.easeInOut', onUpdate: show, onComplete: () => this.tweens.add({ targets: [ring, hand], alpha: 0, duration: 350, }) }); }

  // ───────────────────────────── under the roots ─────────────────────────────
  private enterHouse(): void {
    this.st = 'house'; this.bits.forEach((b) => b.destroy()); this.bits = []; this.things = []; this.hedge = []; this.him?.destroy(); this.clearSay(); this.mood(false, true); this.upSnow.emitting = false; this.upSnow.setVisible(false); this.downSnow.forEach((e) => e.setVisible(false)); this.btns.forEach((b) => b.box.setVisible(false)); this.eyes.forEach((e) => { e.k = 0; this.showEyes(e, 0, 0); }); this.prints.forEach((p) => p.im.setVisible(false)); [this.dark, ...this.shade, this.rim, this.cone, this.warm, this.core, this.held, this.gate, this.lamp].forEach((o) => o.setVisible(false)); this.tweens.killTweensOf(this.gate);
    this.ox = 0; this.cameras.main.scrollX = 0; this.children.list.forEach((o) => { if (o instanceof Phaser.GameObjects.Image && o.texture.key === 'forest.leshy.frame') o.setVisible(false); });
    const m = mood(this.mem.fr); bakeHouse(this, this.F.P, m === 0 ? 0 : this.mem.fr); this.add.image(this.ox, 0, 'leshy.house').setOrigin(0).setDepth(600); this.cameras.main.fadeIn(500, 4, 16, 18); this.sfx('leshy.wonder');
    ALL.forEach((id, i) => { const x = this.ox + SHELF.x0 + (i % SHELF.n) * SHELF.dx, y = SHELF_Y[Math.floor(i / SHELF.n)] - 27, have = !!this.mem.items[id], im = this.add.image(x, y, 'leshy.items', id).setScale(0.6).setDepth(610); if (!have) im.setTint(0x0e0a16).setTintMode(Phaser.TintModes.FILL).setAlpha(0.42); this.shelf[id] = im; });
    const fire = this.add.image(this.ox + W / 2, FLOOR - 120, 'look.bloom').setBlendMode('ADD').setTint(0xffa04a).setDisplaySize(620, 520).setAlpha(0.35).setDepth(605); this.tweens.add({ targets: fire, alpha: 0.24, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }); this.add.particles(this.ox + W / 2 + 4, FLOOR - 140, 'bokeh', { speedY: { min: -40, max: -20 }, speedX: { min: -6, max: 12 }, scale: { start: 0.15, end: 0.9 }, alpha: { start: 0.35, end: 0 }, lifespan: 2600, frequency: 300, tint: 0xffe6c8 }).setDepth(622); this.add.particles(this.ox, 0, 'glow', { x: { min: 20, max: W - 20 }, y: { min: H * 0.3, max: H }, speedY: { min: -16, max: -4 }, speedX: { min: -8, max: 8 }, scale: { start: 0.03, end: 0.1 }, alpha: { onEmit: () => 0, onUpdate: (_p: unknown, _k: string, t: number) => Math.sin(t * Math.PI) * 0.8 }, lifespan: 4000, frequency: 260, tint: [MOSS, 0xffd98a], blendMode: 'ADD' }).setDepth(640);
    const him = (this.him = new Leshy(this, this.ox + 172, FLOOR + 74, 0.92, 620)), k = this.kid; k.setPosition(this.ox + W + 80, FLOOR + 80).setScale(0.62).setDepth(621).setAlpha(1); k.list.forEach(() => 0); this.rig.scaleX = -1; him.gaze = { x: k.x, y: k.y - 150 }; him.set(m > 1 ? 'joy' : m ? 'sly' : 'calm');
    k.walkTo(this.ox + 560, () => { this.kid.lookAt(this.ox + 170); this.say(this.tt('h.' + m), 'him', 2700, () => this.gifts(0)); }, 420 * this.fast);
  }
  private gifts(i: number): void {
    const him = this.him!; if (i === 0) { if (!this.got.length) { him.set('wow'); this.say(this.tt('give0'), 'him', 2100, () => this.choose()); return; } him.set('shy'); this.say(this.tt('give'), 'him', 2300, () => this.gifts(1)); return; }
    const id = this.got[i - 1]; if (!id) { this.choose(); return; } const s = this.shelf[id], im = this.add.image(him.box.x + 90, him.box.y - 120, 'leshy.items', id).setDepth(900).setScale(0.4), n = this.mem.items[id] ?? 0; this.mem.items[id] = n + 1;
    this.tweens.add({ targets: im, x: this.ox + W / 2, y: FLOOR - 260, scale: 1.7, duration: this.ms(360), ease: 'Back.easeOut', onComplete: () => { this.sfx('leshy.find', { pitch: 1 + i * 0.08 }); this.floatText(this.ox + W / 2, FLOOR - 340, n ? `×${n + 1}` : '★', '#ffe08a', 40); this.tweens.add({ targets: im, x: s.x, y: s.y, scale: 0.6, delay: this.ms(480), duration: this.ms(480), ease: 'Cubic.easeInOut', onComplete: () => { im.destroy(); s.clearTint().setTintMode(Phaser.TintModes.MULTIPLY).setAlpha(1); this.juice.sparkle(s.x, s.y, 0xffe08a, 8); this.sfx('pop', { volume: 0.5 }); this.gifts(i + 1); } }); } });
  }
  private choose(): void {
    const gin = this.btns.find((b) => b.id === 'ginger'), a = ['thanks', this.R() < 0.5 ? 'tease' : 'boo']; if (gin && gin.left > 0) a.push('gift'); else if (this.level > 0) a.push('tea'); this.him?.set('calm'); const top = Math.min(FLOOR + 170, this.rows.bottom - 40 - (a.length - 1) * 88);
    a.forEach((id, i) => { const tx = this.add.text(0, 0, this.tt('a.' + id), { fontFamily: FONT_UI, fontSize: '30px', fontStyle: 'bold', color: '#fff4e2' }).setOrigin(0.5), g = this.add.graphics(); g.fillStyle(0x12302c, 0.94).fillRoundedRect(-215, -38, 430, 76, 38).lineStyle(2.5, id === 'gift' ? 0xffc06a : MOSS, 0.7).strokeRoundedRect(-215, -38, 430, 76, 38); const x = W / 2, y = top + i * 88, box = this.add.container(this.ox + x, y + 40, [g, tx]).setDepth(D.say).setAlpha(0).setBlendMode(Phaser.BlendModes.NORMAL); this.tweens.add({ targets: box, y, alpha: 1, duration: 300, delay: i * 90, ease: 'Back.easeOut' }); this.choices.push({ id, x, y, box }); });
  }
  private houseTap(p: Pt): void {
    const c = this.choices.find((q) => Math.abs(q.x - p.x) < 215 && Math.abs(q.y - p.y) < 42); if (!c) { const h = this.him; if (h && Math.abs(p.x + this.ox - h.box.x) < 110 && Math.abs(p.y - h.box.y + 150) < 170) { h.jump(); this.sfx('leshy.giggle', { volume: 0.5 }); } return; }
    this.sfx('tap'); this.choices.forEach((q) => this.tweens.add({ targets: q.box, alpha: 0, duration: 200, onComplete: () => q.box.destroy() })); this.choices = []; const him = this.him!, was = mood(this.mem.fr), d = { thanks: 1, tease: 0, boo: 0.5, gift: 2, tea: 1 }[c.id] ?? 0; this.mem.fr = Math.min(FR_MAX, this.mem.fr + d + 0.5);
    if (c.id === 'gift') { const im = this.add.image(this.kid.x - 40, this.kid.y - 110, 'leshy.ginger').setDepth(900).setScale(0.7); this.juice.arcTo(im, him.box.x + 40, him.box.y - 170, 120, 520, () => { im.destroy(); this.sfx('leshy.munch'); this.juice.puff(him.box.x + 30, him.box.y - 170, 0xc88a50, 10); }); }
    him.set(({ thanks: 'wow', tease: 'sulk', boo: 'sulk', gift: 'joy', tea: 'joy' } as const)[c.id as 'tea']).jump(); this.say(this.tt('e.' + c.id), 'him', 2500, () => {
      const now = mood(this.mem.fr); him.set('joy').jump(); if (now === 3 && !this.mem.items.heart) { this.mem.items.heart = 1; this.collect('heart', him.box.x, him.box.y - 120); this.shelf.heart.clearTint().setAlpha(1); }
      if (now > was) { this.sfx('leshy.wonder'); this.setHint(this.tt('fr.' + now)); this.kid.cheer(); } this.time.delayedCall(this.ms(now > was ? 2900 : 500), () => this.finish());
    });
  }
  private finish(): void { this.st = 'end'; this.mem.nights++; for (const k of Object.keys(this.mem.habits)) this.mem.habits[k] = Math.round(this.mem.habits[k] * 70) / 100; this.quality = Phaser.Math.Clamp(1 - Math.min(0.42, this.bad) - this.lost * 0.12, 0.2, 1); this.complete({ quality: this.quality }, this.mem); }

  // ───────────────────────────── every frame ─────────────────────────────
  update(_t: number, ms: number): void {
    if (!this.F) return; const dt = Math.min(0.05, ms / 1000) * this.fast; this.clock += dt; this.him?.update(dt);
    if (this.st === 'house' || this.st === 'end') { if (this.lamp.visible) this.lamp.setVisible(false); this.hook(); return; }
    // the light glides after the finger, never jumps: whatever it leaves, it leaves in a clear direction
    const dx = this.Lt.x - this.L.x, dy = this.Lt.y - this.L.y, d = Math.hypot(dx, dy), v = Math.min(d, Math.min(1150, d * 9 + 20) * dt); if (d > 0.5) { this.L.x += (dx / d) * v; this.L.y += (dy / d) * v; } if (this.out > 0) this.out -= dt;
    const want = this.out > 0 ? 26 : this.radTo; this.rad += (want - this.rad) * Math.min(1, dt * (this.st === 'leave' ? 9 : 5));
    const r = this.rad * (1 + Math.sin(this.clock * 7.3) * 0.008 + Math.sin(this.clock * 19) * 0.005), S = (r / DARK_R) * DARK; 
    const dw = Math.max(60, S), dh = Math.max(50, S * KY), x0 = this.L.x - dw / 2, y0 = this.L.y - dh / 2, x1 = x0 + dw, y1 = y0 + dh, bar = (i: number, x: number, y: number, w: number, h: number) => this.shade[i].setVisible(w > 0 && h > 0).setPosition(x, y).setDisplaySize(Math.max(1, w), Math.max(1, h)).setTint(this.dark.tintTopLeft); this.dark.setPosition(this.L.x, this.L.y).setDisplaySize(dw, dh); bar(0, this.ox, 0, W, y0); bar(1, this.ox, y1, W, H - y1); bar(2, this.ox, y0, x0 - this.ox, dh); bar(3, x1, y0, this.ox + W - x1, dh); this.rim.setPosition(this.L.x, this.L.y).setDisplaySize(r * 2.42, r * 2.42 * KY); this.warm.setPosition(this.L.x, this.L.y + 10).setDisplaySize(r * 2.5, r * 2.5 * KY); this.core.setPosition(this.L.x, this.L.y + 24).setDisplaySize(r * 2.4, r * 2 * KY);
    this.stepThings(dt); this.stepKid(dt); if (this.st === 'house' as string) return;
    // lantern in the hand, its beam reaching for the pool of light
    const k = this.kid, s = k.scaleY, dir = this.rig.scaleX > 0 ? 1 : -1, X = k.x + dir * 72 * s, Y = k.y - 122 * s + this.rig.y * s; this.lamp.setVisible(true).setPosition(X, Y).setDepth(D.beam + 2).setAngle(Math.sin(this.clock * 3) * 4); this.held.setPosition(X, Y + 18).setDisplaySize(210, 210).setAlpha(this.out > 0 ? 0 : 0.42 + Math.sin(this.clock * 9) * 0.03); const bx = this.L.x - X, by = this.L.y - Y - 16, bl = Math.hypot(bx, by); this.cone.setPosition(X, Y + 16).setRotation(Math.atan2(by, bx) - Math.PI / 2).setDisplaySize(Math.max(8, r * 1.5), Math.max(4, bl)).setAlpha(this.out > 0 ? 0 : 0.13 * Math.min(1, bl / 120));
    for (const p of this.prints) if (p.t > 0) { p.t -= dt; p.im.setAlpha(Math.min(1, p.t / 4)); if (p.t <= 0) p.im.setVisible(false); }
    this.stepEyes(dt); this.help(dt);
    this.hook();
  }  /** pairs of eyes in the dark. Look closer: fireflies */
  private stepEyes(dt: number): void {
    for (const e of this.eyes) {
      e.t -= dt; if (!e.on && e.t <= 0 && this.st === 'play') { const x = this.ox + 40 + this.R() * (W - 80), y = this.T - 60 + this.R() * this.rs * 4; if (Math.hypot(x - this.L.x, y - this.L.y) > this.rad * 1.5 && !this.things.some((q) => Math.abs(q.x - x) < 70 && Math.abs(q.y - 50 - y) < 70)) { e.on = true; e.x = x; e.y = y; e.t = 5 + this.R() * 5; } else e.t = 0.4; }
      if (e.on && Math.hypot(e.x - this.L.x, e.y - this.L.y) < this.rad * 0.95) { e.on = false; e.k = 0; e.t = 5 + this.R() * 6; for (const s of [-1, 1]) { const f = this.add.image(e.x + s * 13, e.y, 'leshy.eye').setBlendMode('ADD').setDepth(D.glow + 2).setScale(0.45); this.tweens.add({ targets: f, x: f.x + s * (60 + this.R() * 90), duration: 1700, ease: 'Sine.easeOut' }); this.tweens.add({ targets: f, y: f.y - 90 - this.R() * 80, alpha: 0, scale: 0.15, duration: 1700, ease: 'Sine.easeInOut', onComplete: () => f.destroy() }); } this.sfx('leshy.mush', { pitch: 3, volume: 0.2, pan: this.pan(e.x) }); } else if (e.on && e.t <= 0) { e.on = false; e.t = 3 + this.R() * 6; }
      e.k += ((e.on ? 1 : 0) - e.k) * Math.min(1, dt * 7); this.showEyes(e, e.x, e.y);
    }
  }
  private showEyes(e: { a: Img; b: Img; k: number }, x: number, y: number): void { const v = e.k > 0.04, bl = Math.sin(this.clock * 1.7 + x) > 0.985 ? 0.1 : 1; e.a.setVisible(v).setPosition(x - 13, y).setScale(0.62, 0.62 * e.k * bl); e.b.setVisible(v).setPosition(x + 13, y).setScale(0.62, 0.62 * e.k * bl); }

  private hook(): void {
    const me = this; (window as unknown as { __leshy?: unknown }).__leshy = { get state() { return me.st; }, get glade() { return me.gi; }, get type() { return me.st === 'house' || me.st === 'end' ? '' : me.glade.type; }, get zone() { return me.glade.zone; }, get level() { return me.level; }, H, KY, R: this.r0, get light() { return { x: me.L.x - me.ox, y: me.L.y, r: me.rad }; }, get kid() { return { x: me.kid.x - me.ox, y: me.kid.y }; }, get open() { return me.open; }, get busy() { return me.busy; },
      get exit() { const e = me.exitPt(); return { x: e.x - me.ox, y: e.y }; }, get things() { return me.things.map((t) => ({ kind: t.hare ? 'hare' : t.kind, i: t.i, x: t.x - me.ox, y: t.y, on: t.on, moving: !!t.walk, lodger: !!t.lodger })); },
      /** how each suspect is drawn right now: a bot that hunts for a flaw looks here */
      get looks() { return me.things.filter((t) => t.i >= 0).map((t) => ({ i: t.i, kind: t.kind, v: [t.im.angle, t.im.scaleX / HOLD[t.tex].s, t.im.scaleY / HOLD[t.tex].s, t.im.alpha, t.im.flipX ? 1 : 0, t.im.flipY ? 1 : 0, t.im.x - t.x, t.im.y - t.y, t.im.visible ? 1 : 0], key: t.im.texture.key })); },
      /** the evidence, exactly what the marks on the snow say; `him` is for asserts only */
      get hunt() { const c = me.hunt; return c && !me.open ? { him: c.him, n: c.n, suspects: c.suspects(), odd: c.seen.map((_, i) => c.odd(i)), seen: c.seen, learnt: c.learnt ?? '', poker: c.poker, wrongs: me.wrongs } : null; }, get pick() { return me.pick ? { i: me.pick.t.i, x: me.pick.x - me.ox, y: me.pick.y } : null; }, get plays() { return me.plays; }, get misses() { return me.misses; },
      get riddle() { return me.glade.type === 'riddle' && !me.rLock && !me.open ? me.riddles[me.rq] : ''; }, get him() { return me.him ? { x: me.him.box.x - me.ox, y: me.him.box.y } : null; }, moon: this.F.orb, get choices() { return me.choices.map((c) => ({ id: c.id, x: c.x, y: c.y })); }, get tools() { return me.btns.filter((b) => b.box.visible).map((b) => ({ id: b.id, x: b.x, y: b.y, left: b.left })); }, get got() { return me.got; }, get memory() { return me.mem; }, get quality() { return me.quality; }, get done() { return me.st === 'end'; },
      /** finger position that puts the light on (x, y) */
      finger: (x: number, y: number) => { let p = y + 122; if (p > H - 250) { const k = 122 / 238; p = (y + (H - 12) * k) / (1 + k); } return { x: Phaser.Math.Clamp(x, 3, W - 3), y: Math.min(H - 6, p) }; } };
  }
}
