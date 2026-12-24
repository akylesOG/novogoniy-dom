import Phaser from 'phaser';
import { ChoreScene } from '../../core/ChoreScene';
import { phase } from '../../core/clock';
import { applyCinematicLook } from '../../core/look';
import { store } from '../../core/save';
import { FONT_UI, H, W } from '../../core/style';
import { addForest, addHare, lightKid, mix, paintLeshyGate, rng, shedSnow, type Forest, type Hare } from '../../forest';
import { createKid, preloadKid, type Kid } from '../../kid';
import { bakeHouse, bakeThings, paintArch, DARK, DARK_R, FLOOR, freeArt, HOLD, MOSS, SHELF, SHELF_Y, type Kind } from './art';
import { cell, CELLS, colOf, COLS, DX, DY, lesson, makePath, route, rowOf, ROWS, shuffle, solve, solveFar, step, type Dir, type Level, type Move } from './grid';
import { bakeLeshy, Leshy } from './leshy';
import { buzz, registerLeshySfx } from './sfx';
import { ALL, FR_MAX, ITEMS, mood, readMemory, type ItemId, type Memory } from './state';

type Img = Phaser.GameObjects.Image; type Box = Phaser.GameObjects.Container;
type GType = 'path' | 'hide' | 'riddle'; type Zone = 'fir' | 'birch' | 'bog' | 'up';
type Tool = 'coat' | 'au' | 'ginger' | 'yarn' | 'whistle';
type Tell = 'breath' | 'eyes' | 'bare' | 'shadow';
interface Pt { x: number; y: number }
/** seconds of light before a tree notices it is being looked at */
const NOTICE = 0.38;
interface Thing {
  kind: Kind; tex: string; cell: number; x: number; y: number; im: Img; sh: Img; feet: [Img, Img]; lit: number; on: boolean;
  /** just left by the light: which way it went, and how long ago */
  /** how long the light has rested on it: a tree the light only brushes past does not notice */
  seen: number;
  /** it stepped after the light went this way and arrived inside it: only the same gesture, carried on, moves it again */
  tame?: Dir; went: Dir;
  pend?: { d: Dir; t: number }; walk?: { x0: number; y0: number; x1: number; y1: number; t: number }; tilt: number; up: boolean; turn: number; leshy?: boolean; hare?: Hare; n: number; seed: number; bump?: { d: Dir; t: number };
}
interface Wisp { x: number; y: number; cell: number; glow: Img; core: Img; hot: number; rest: number }
interface Glade { type: GType; zone: Zone; lv: Level; things: { kind: Kind; cell: number; leshy?: boolean }[]; walls: { cell: number; tex: string }[]; wisps: number[]; item?: ItemId; side: number }
interface ToolBtn { id: Tool; x: number; y: number; box: Box; ring: Phaser.GameObjects.Graphics; left: number; dots: Img[] }

const KY = 0.9, D = { shadow: 2, print: 3, item: 60, thing: 100, dark: 500, beam: 505, glow: 520, him: 540, say: 2100 } as const;
const NIGHT = 0x03202c, WITCH = 0x1c0c34, VEIL = 0.76;
const PLAIN: Kind[] = ['stump', 'hay', 'snowman', 'bush'];
const TOOLS: Tool[] = ['coat', 'au', 'ginger', 'yarn', 'whistle'];

export default class LeshyScene extends ChoreScene {
  private F!: Forest; private kid!: Kid; private rig!: Box; private seat!: { sync(d?: number): void }; private R: () => number = Math.random; private visit = 0; private mem!: Memory; private fast = 1; private clock = 0;
  private glades: Glade[] = []; private gi = 0; private st: 'enter' | 'play' | 'leave' | 'house' | 'end' = 'enter'; private T = 0; private rs = 0; private ox = 0;
  // the light
  private L: Pt = { x: 0, y: 0 }; private Lt: Pt = { x: 0, y: 0 }; private rad = 0; private r0 = 160; private radTo = 160; private out = 0; private dark!: Img; private shade: Img[] = []; private rim!: Img; private warm!: Img; private core!: Img; private held!: Img; private cone!: Img; private lamp!: Img; private press?: { x: number; y: number; t: number; far: boolean };
  // the glade
  private things: Thing[] = []; private walls: { cell: number; tex: string; im: Img; th?: Thing }[] = []; private wisps: Wisp[] = []; private bits: Phaser.GameObjects.GameObject[] = []; private kc = 0; private kn = -1; private open = false; private gate!: Img; private bar?: Img; private him?: Leshy; private himThing?: Thing; private escapes = 0; private wrongs = 0; private item?: { id: ItemId; x: number; y: number; cell: number; im: Img; star: Img };
  private pinned = new Set<number>(); private bait = -1; private baitIm?: Img; private tells: Tell[] = ['breath', 'eyes']; private hopIn = 0; private hopCool = 0; private costume = 0; private prints: { im: Img; t: number }[] = []; private pi = 0; private eyes: { a: Img; b: Img; k: number; x: number; y: number; t: number; on: boolean }[] = []; private ownEyes!: { a: Img; b: Img; k: number };
  private flipT = 0; private flipped = false; private ghosts!: { ring: Img; hand: Img }; private ghostBusy = false; private idle = 0; private far = 9; private check = 0; private hintsShown = 0; private steps = 0; private learnt = new Set<string>();
  private riddles: string[] = []; private rq = 0; private rWrong = 0; private rLock = false; private bubbles: { box: Box; who: string }[] = []; private btns: ToolBtn[] = []; private got: ItemId[] = []; private lost = 0; private bad = 0; private choices: { id: string; x: number; y: number; box: Box }[] = []; private quality = 1; private upSnow!: Phaser.GameObjects.Particles.ParticleEmitter; private downSnow: Phaser.GameObjects.Particles.ParticleEmitter[] = []; private shelf: Record<string, Img> = {};
  private litFor = 0; private kv = 0; private ph = 0; private walkT = 0; private leaveT = 0; private skipSay?: () => void;

  constructor() { super('leshy'); }
  preload(): void { preloadKid(this); }

  // ───────────────────────────── building ─────────────────────────────
  protected build(): void {
    registerLeshySfx();
    const q = new URLSearchParams(location.search), rec = store.chore('leshy');
    Object.assign(this, { glades: [], gi: 0, st: 'enter', clock: 0, things: [], walls: [], wisps: [], bits: [], kn: -1, open: false, bar: undefined, him: undefined, himThing: undefined, item: undefined, pinned: new Set(), bait: -1, baitIm: undefined, prints: [], pi: 0, eyes: [], flipT: 0, flipped: false, ghostBusy: false, idle: 0, hintsShown: 0, steps: 0, learnt: new Set(), riddles: [], bubbles: [], btns: [], got: [], lost: 0, bad: 0, choices: [], quality: 1, downSnow: [], shelf: {}, press: undefined, out: 0, rad: 0, kv: 0, ph: 0, rLock: false, skipSay: undefined });
    this.fast = q.get('lshFast') === '1' ? 2.4 : 1; this.R = q.has('lshSeed') ? rng(Number(q.get('lshSeed')) * 7919 + 11) : Math.random;
    this.visit = q.has('lshVisit') ? Number(q.get('lshVisit')) : rec.timesDone; this.mem = readMemory(rec.state); if (q.has('lshFr')) this.mem.fr = Number(q.get('lshFr'));
    const G = Math.round(Math.max(322, H * 0.35)); this.T = G + 98; this.rs = Math.min(162, (this.rows.bottom - 196 - this.T) / (ROWS - 1)); this.r0 = this.radTo = Math.round(Phaser.Math.Clamp(this.rs * 1.06, 156, 172));
    this.plan(q.get('lshTypes')?.split(',') as GType[] | undefined, q.get('lshZone') as Zone | null);

    const time = phase() === 'dusk' ? 'dusk' : 'night', gl = this.glades, z = gl[0].zone, last = gl.length - 1, seed = 41 + Math.floor(this.R() * 4), ex = (i: number) => i * W + this.colX(colOf(gl[i].lv.exit));
    this.F = addForest(this, {
      id: 'leshy', seed, width: W * gl.length, ground: G, density: 1.5, time, orb: { x: 0.79, y: Math.max(0.2, 268 / H) }, clearings: gl.map((_, i) => ({ x: ex(i), w: i === last ? 230 : 150 })), species: z === 'birch' ? { birch: 5, spruce: 1.6 } : z === 'bog' ? { dead: 2, spruce: 3, birch: 1 } : { spruce: 4, pine: 1.2, birch: 0.8 }, snowfall: 0.8,
      lights: gl.map((_, i) => ({ x: ex(i), y: G + 6, r: 230, color: 0x5fffc0, power: 0.34, glow: false })),
      paint: (c, P, r) => gl.forEach((_, i) => {
        const x = ex(i); if (i === last) { paintLeshyGate(c, P, x, G + 26, 0.6, 3); return; }
        paintArch(c, P, x, G + 26, r);
      }),
    });
    const P = this.F.P; bakeThings(this, P, seed); bakeLeshy(this, P); this.events.once('shutdown', () => freeArt(this));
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
    for (let i = 0; i < 26; i++) this.prints.push({ im: this.add.image(0, 0, 'leshy.print').setOrigin(HOLD.print.ox, HOLD.print.oy).setScale(HOLD.print.s * 0.8).setDepth(D.print).setVisible(false), t: 0 });
    const pair = (): { a: Img; b: Img; k: number } => { const e = () => this.add.image(0, 0, 'leshy.eye').setBlendMode('ADD').setDepth(D.glow + 2).setScale(0.62).setVisible(false); return { a: e(), b: e(), k: 0 }; }; this.ownEyes = pair(); for (let i = 0; i < 3; i++) this.eyes.push({ ...pair(), x: 0, y: 0, t: 2 + i * 2, on: false });
    this.ghosts = { ring: this.add.image(0, 0, 'leshy.rim').setBlendMode('ADD').setDepth(D.glow + 5).setTint(0xffe2a0).setAlpha(0), hand: this.add.image(0, 0, 'spark').setBlendMode('ADD').setDepth(D.glow + 6).setTint(0xfff0c0).setAlpha(0).setScale(1.6) };
    const kid = createKid(this, W / 2, H + 200, { scale: 0.36 }).setDepth(D.thing); this.kid = kid; this.rig = kid.list[1] as Box; this.seat = lightKid(this, P, kid); this.lamp = this.add.image(0, 0, 'leshy.lamp').setOrigin(0.5, 0.05).setScale(0.52);

    this.buildTools();
    applyCinematicLook(this, { phase: P.phase, grain: 0.1, vignette: 1.05 });
    const me = this as unknown as { hintBox: Box; backPill?: Box }; me.hintBox.setScrollFactor(0, 0, true); this.time.delayedCall(0, () => me.backPill?.setScrollFactor(0, 0, true));
    this.input.on('pointerdown', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => this.down(p, over));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => { if (!this.press) return; if (Math.hypot(p.x - this.press.x, p.y - this.press.y) > 16) this.press.far = true; if (this.press.far) { this.aim(p); } });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => this.upAt(p)); this.input.on('pointerupoutside', () => { this.press = undefined; });
    this.startGlade(0);
  }

  private plan(types: GType[] | undefined, zone: Zone | null): void {
    const v = this.visit, r = this.R, valid = types?.filter((t) => ['path', 'hide', 'riddle'].includes(t)), all: GType[] = valid?.length ? valid : v === 0 ? ['path', 'path', 'hide'] : v === 1 ? ['path', 'hide', 'riddle'] : r() < 0.65 ? ['path', ...shuffle<GType>(['hide', 'riddle'], r)] : ['hide', 'path', 'riddle'];
    const zones: Zone[] = ['fir', 'birch', 'bog', 'up'], pool = ITEMS.filter((i) => !this.mem.items[i]), bag = shuffle(pool.length >= 3 ? [...pool] : [...pool, ...shuffle(ITEMS.filter((i) => !pool.includes(i)), r)], r), later = shuffle([...zones], r);
    all.forEach((type, g) => {
      const z = zone ?? (v < 4 ? zones[v] : later[g % 4]), birch = z === 'fir' ? 0 : 0.5, side = 0; let lv: Level; const things: Glade['things'] = [], walls: Glade['walls'] = [];
      const wall = (c: number) => walls.push({ cell: c, tex: (z === 'bog' ? 'pool' : r() < 0.45 ? 'snag' : 'rock') + Math.floor(r() * 2) });
      if (type === 'path') {
        lv = v === 0 && g === 0 && !types ? lesson() : makePath(r, v === 0 ? { barriers: 1, trees: 3, birch: 0, lo: 1, hi: 2 } : v === 1 ? { barriers: 1, trees: 4, birch, lo: 2, hi: 3 } : v < 4 ? { barriers: 2, trees: 5, birch, lo: 2, hi: 3 } : { barriers: 2, trees: 6, birch: 0.5, lo: 3, hi: 4 });
        lv.movers.forEach((m) => things.push({ ...m })); lv.walls.forEach(wall);
        if (v > 0 && z !== 'bog' && walls.length) walls[Math.floor(r() * walls.length)].tex = 'mush1';
      } else {
        for (let t = 0; ; t++) {
          things.length = 0; const start = cell(1 + Math.floor(r() * 3), ROWS - 1), exit = cell(Math.floor(r() * COLS), 0), ban = [start, start - COLS, exit, ...(type === 'riddle' ? Array.from({ length: COLS }, (_, i) => i) : [])], free = shuffle(Array.from({ length: CELLS }, (_, i) => i).filter((i) => !ban.includes(i)), r);
          const put = (kind: Kind, leshy = false) => things.push({ kind, cell: free.pop()!, leshy });
          if (type === 'hide') {
            const two = shuffle([...PLAIN], r), a = v === 0 ? 'stump' : two[0]; put(a as Kind, true); put(a as Kind); put((v === 0 ? 'snowman' : two[1]) as Kind); put((v === 0 ? 'hay' : two[2]) as Kind); if (v > 1) { put(a as Kind); put(two[1]); }
            for (let i = 0; i < (v === 0 ? 2 : 3); i++) put((r() < birch ? 'birch' : 'fir') as Kind);
          } else { put('fir'); put('birch'); put('stump'); put('snowman'); put('mush'); put('hay'); if (v > 1) put('fir'); }
          lv = { walls: [], movers: [], start, exit, item: -1, moves: 0 }; const busy = new Set(things.map((q) => q.cell)); if (route((i) => busy.has(i), start, exit) || t > 60) break;
        }
      }
      const wisps = z === 'bog' ? shuffle(things.filter((q) => q.kind === 'fir' || q.kind === 'birch').map((q) => q.cell), r).slice(0, 1) : [];
      this.glades.push({ type, zone: z, lv, things, walls, wisps, item: v === 0 && g === 0 && !types ? undefined : bag[g % bag.length], side });
    });
  }

  private colX = (c: number) => W / 2 + (c - (COLS - 1) / 2) * 129;
  private at = (i: number): Pt => ({ x: this.ox + this.colX(colOf(i)), y: this.T + rowOf(i) * this.rs });
  private exitPt = (): Pt => ({ x: this.ox + this.colX(colOf(this.glade.lv.exit)), y: this.T - 74 });
  private get glade(): Glade { return this.glades[this.gi]; }
  private get reversed(): boolean { return this.flipped !== (this.glade.zone === 'up'); }
  private keep<T extends Phaser.GameObjects.GameObject>(o: T): T { this.bits.push(o); return o; }

  private hold(im: Img, tex: string, up: boolean): void { const q = HOLD[tex], th = im.setTexture(q.key).height, tip = q.oy - q.h / q.s / th; im.setFlipY(up).setOrigin(q.ox, up ? 1 - tip : q.oy).setScale(q.s); }
  private mk(kind: Kind, c: number, n = 0): Thing {
    const p = this.at(c), tex = kind === 'mush' ? 'mush1' : kind === 'bush' || kind === 'stump' || kind === 'hay' || kind === 'snowman' ? kind + '0' : kind + (n % (kind === 'fir' ? 3 : 2)), im = this.keep(this.add.image(p.x, p.y, 'leshy.' + tex)), sh = this.keep(this.add.image(p.x, p.y, 'glow').setTint(0x081230).setDepth(D.shadow)), foot = (s: number) => this.keep(this.add.image(p.x, p.y, 'leshy.foot').setOrigin(HOLD.foot.ox, HOLD.foot.oy).setScale(HOLD.foot.s * s, HOLD.foot.s).setVisible(false));
    const t: Thing = { kind, tex, cell: c, x: p.x, y: p.y, im, sh, feet: [foot(-1), foot(1)], lit: 0, on: false, tilt: 0, seen: 0, went: 0, up: this.reversed, turn: 0, n: 1, seed: this.R() * 9 }; this.hold(im, tex, t.up); im.setDepth(D.thing + p.y * 0.1); return t;
  }

  private startGlade(i: number): void {
    this.bits.forEach((b) => b.destroy()); this.him?.destroy(); this.him = undefined; this.himThing = undefined; this.item = undefined; this.bar = undefined; this.baitIm = undefined; this.bait = -1;
    Object.assign(this, { bits: [], things: [], walls: [], wisps: [], pinned: new Set(), gi: i, ox: i * W, st: 'enter', kn: -1, open: false, wrongs: 0, idle: 0, far: 9, hintsShown: 0, flipT: 0, flipped: false, out: 0, rLock: false, hopIn: 0, hopCool: 1, press: undefined, holding: false });
    this.cameras.main.scrollX = this.ox; const g = this.glade, lv = g.lv; this.setFlip(false, true);
    g.walls.forEach((w, n) => { const p = this.at(w.cell); if (w.tex.startsWith('mush')) { const th = this.mk('mush', w.cell, n); this.walls.push({ ...w, im: th.im, th }); return; } const im = this.keep(this.add.image(p.x, p.y, 'leshy.' + w.tex)); this.hold(im, w.tex, false); im.setDepth(w.tex.startsWith('pool') ? D.print - 0.5 : D.thing + p.y * 0.1); if (w.tex.startsWith('pool')) { const l = this.keep(this.add.image(p.x, p.y - 26, 'look.bloom').setTint(0x3fe0a0).setBlendMode('ADD').setDisplaySize(170, 110).setAlpha(0.35).setDepth(D.glow)); this.tweens.add({ targets: l, alpha: 0.18, duration: 1700 + n * 180, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }); } this.walls.push({ ...w, im }); });
    g.things.forEach((q, n) => { const t = this.mk(q.kind, q.cell, n); if (q.leshy) { t.leshy = true; this.himThing = t; } this.things.push(t); });
    g.wisps.forEach((c) => { const p = this.at(c), w = this.keep(this.add.image(p.x, p.y, 'look.bloom').setTint(0x7fffc8).setBlendMode('ADD').setDepth(D.glow).setDisplaySize(250, 200)), core = this.keep(this.add.image(p.x, p.y, 'glow').setTint(0xe8ffd0).setBlendMode('ADD').setDepth(D.glow + 1).setScale(0.42)); this.wisps.push({ x: p.x, y: p.y, cell: c, glow: w, core, hot: 0, rest: 1 }); });
    if (g.type === 'path' && g.item && lv.item >= 0) this.dropItem(g.item, lv.item);
    const e = this.exitPt(); this.gate.setPosition(e.x, e.y - 40).setDisplaySize(330, 380).setAlpha(0); if (g.type !== 'path') { this.bar = this.keep(this.add.image(e.x, e.y + 34, 'leshy.snag0')); this.hold(this.bar, 'snag0', false); this.bar.setDepth(90); } else this.unbar(true);
    if (g.type === 'hide') { const v = this.visit; this.escapes = v < 2 ? 0 : 1; this.tells = v === 0 ? ['breath', 'eyes'] : v === 1 ? ['bare', 'eyes'] : shuffle<Tell>(['bare', 'shadow', 'breath'], this.R).slice(0, 2); this.costume = 0; this.dress(); }
    if (g.type === 'riddle') { const s = colOf(lv.exit) < 2 ? 1 : colOf(lv.exit) > 2 ? -1 : this.R() < 0.5 ? 1 : -1; this.him = new Leshy(this, e.x + s * 178, this.T - 36, 0.46, D.him); this.keep(this.add.image(e.x + s * 178, this.T - 90, 'look.bloom').setTint(MOSS).setBlendMode('ADD').setDisplaySize(330, 300).setAlpha(0.42).setDepth(D.him - 1)); if (this.visit > 1) { const free = this.freeCells().filter((c) => rowOf(c) > 0 && c !== lv.start && c !== lv.start - COLS); if (free.length) { const c = free[Math.floor(this.R() * free.length)], p = this.at(c), h = addHare(this, this.F.P, p.x, p.y, 0.8, D.thing + p.y * 0.1); h.disableInteractive(); this.keep(h); const t = this.mk('mush', c); t.im.setVisible(false); t.hare = h; this.things.push(t); } }
      const has = new Set<string>(this.things.map((t) => (t.hare ? 'hare' : t.kind))), old = ['fir', 'birch', 'stump', 'snowman', 'hay', 'mush', 'hare'].filter((k) => has.has(k)); this.riddles = [...shuffle(old, this.R).slice(0, this.visit < 2 ? 2 : 3)]; if (this.visit >= 2 && this.R() < 0.6) this.riddles[1] = this.R() < 0.5 ? 'moon' : 'kid'; if (this.visit === 1 || this.R() < 0.35) this.riddles.push('leshy'); this.rq = 0; this.rWrong = 0; }
    this.eyes.forEach((q, n) => { q.on = false; q.t = 1.5 + n * 2.2; });
    this.btns.forEach((b) => this.resetBtn(b));
    // the kid comes out of the dark with a lantern
    const s = this.at(lv.start); this.kc = lv.start; this.kid.setPosition(s.x, s.y + 190).setAlpha(1).setScale(0.36); this.L = { x: s.x, y: s.y + 150 }; this.Lt = { x: s.x, y: s.y - 26 }; this.rad = 0; this.radTo = this.r0; this.leaveT = 0; this.setHint('');
    this.time.delayedCall(this.ms(1100), () => this.intro());
  }
  private ms(x: number): number { return x / this.fast; }
  private intro(): void {
    if (this.st !== 'enter') return; this.st = 'play'; const g = this.glade, v = this.visit;
    if (g.type === 'path') this.setHint(this.tt(v === 0 && this.gi === 0 ? 'lead' : g.zone === 'birch' ? 'shy' : g.zone === 'bog' ? 'bog' : g.zone === 'up' ? 'up' : 'lure'));
    else if (g.type === 'hide') { this.setHint(this.tt('hide')); this.giggle(); if (v === 0) this.time.delayedCall(this.ms(5200), () => { if (this.st === 'play' && !this.open) this.setHint(this.tt('hideT')); }); }
    else { this.setHint(this.tt('riddleHint')); this.him?.set('joy').jump(); this.say(this.tt('hi.' + mood(this.mem.fr)), 'him', 2300, () => this.ask()); }
    if (v > 0 && this.gi === 0) { const t = TOOLS[Math.min(v - 1, 4)]; if (v <= 5) this.time.delayedCall(this.ms(3600), () => { if (this.st === 'play') { this.showTool(t); } }); }
  }

  // ───────────────────────────── the light, the finger ─────────────────────────────
  /** the outer 90 px of glass carry the light right off the screen, so a tree in the edge column can be left sideways too */
  private wide(x: number): number { return x < 90 ? 90 - (90 - x) * 2.4 : x > W - 90 ? W - 90 + (x - W + 90) * 2.4 : x; }
  private aim(p: Pt): void { const off = p.y > H - 250 ? Math.max(0, (H - 12 - p.y) / 238) * 122 : 122; this.Lt = { x: Phaser.Math.Clamp(this.wide(p.x), -122, W + 122) + this.ox, y: Phaser.Math.Clamp(p.y - off, this.T - 130, this.T + 4 * this.rs + 175) }; }
  private down(p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]): void {
    this.skipSay?.(); if (this.st === 'house') { this.houseTap(p); return; } if (this.st !== 'play' || over.length) return;
    const b = this.btns.find((q) => Math.hypot(q.x - p.x, q.y - p.y) < 52); if (b) { this.useTool(b); return; }
    this.press = { x: p.x, y: p.y, t: this.clock, far: false };
  }
  private upAt(p: Phaser.Input.Pointer): void { const q = this.press; this.press = undefined; if (q && !q.far && this.st === 'play' && this.clock - q.t < 0.45 * this.fast) this.tap({ x: p.x + this.ox, y: p.y }); }
  private tap(p: Pt): void {
    if (this.him && this.glade.type === 'riddle' && Math.abs(p.x - this.him.box.x) < 75 && p.y < this.him.box.y + 24 && p.y > this.him.box.y - 170) { this.answer('leshy'); return; }
    const o = this.F.orb; if (Math.hypot(p.x - this.ox - o.x, p.y - o.y) < 90) { this.juice.sparkle(p.x, p.y, 0xfff4d0, 6); this.answer('moon'); return; }
    let best: Thing | undefined, bd = 1e9; for (const t of [...this.things, ...this.walls.flatMap((w) => (w.th ? [w.th] : []))]) { const h = HOLD[t.tex].h, dx = Math.abs(p.x - t.x), dy = p.y - t.y; if (dx > 66 || dy > 34 || dy < -Math.max(90, h * 0.86)) continue; const d = dx + Math.abs(dy + h * 0.35) * 0.55 - (t.on ? 25 : 0); if (d < bd) { bd = d; best = t; } }
    if (Math.abs(p.x - this.kid.x) < 48 && p.y < this.kid.y + 14 && p.y > this.kid.y - 130 && bd > 40) { if (this.glade.type === 'riddle' && !this.rLock) this.answer('kid'); else { this.kid.wave(); } return; }
    if (best) { if (!best.on) { this.Lt = { x: best.x, y: best.y - 40 }; this.sfx('tap', { volume: 0.4 }); } else this.poke(best); return; }
    const w = this.walls.find((q) => { const a = this.at(q.cell); return Math.abs(a.x - p.x) < 62 && p.y < a.y + 26 && p.y > a.y - 80; }); if (w && this.lit(this.at(w.cell))) { this.say(this.tt('p.rock.' + (w.tex.startsWith('rock') ? 0 : w.tex.startsWith('snag') ? 1 : 2)), 'kid', 1700); this.sfx('leshy.bump', { volume: 0.5 }); return; }
    this.Lt = { x: p.x, y: Phaser.Math.Clamp(p.y, this.T - 130, this.T + 4 * this.rs + 175) };
  }
  private poke(t: Thing): void {
    this.kid.lookAt(t.x); t.tilt = 9; this.sfx('leshy.bump'); buzz(12);
    if (t.kind === 'fir') shedSnow(this, this.F.P, t.x, t.y - 130, t.y, 60);
    if (this.glade.type === 'riddle' && !this.rLock) { this.answer(t.hare ? 'hare' : t.kind); return; }
    if (this.glade.type === 'hide' && !this.open) {
      if (t.leshy) { this.caught(t); return; }
      this.wrongs++; this.bad += 0.07; this.sfx('wrong', { volume: 0.4 }); this.time.delayedCall(this.ms(650), () => this.giggle());
    }
    this.say(this.tt(t.hare ? 'p.hare' : t.kind === 'mush' ? 'p.mush.' + t.n : `p.${t.kind}.${this.R() < 0.5 ? 0 : 1}`), 'kid', 1900);
  }

  private lit(p: Pt, k = 1): boolean { return Math.hypot(p.x - this.L.x, (p.y - 30 - this.L.y) / KY) < this.rad * k; }
  private freeCells(): number[] { return Array.from({ length: CELLS }, (_, i) => i).filter((i) => this.free(i)); }
  private free(i: number): boolean { return i >= 0 && i !== this.kc && i !== this.kn && !this.walls.some((w) => w.cell === i) && !this.things.some((t) => t.cell === i); }

  // ───────────────────────────── the one rule ─────────────────────────────
  private isMover = (t: Thing) => (t.kind === 'fir' || t.kind === 'birch') && !t.leshy;
  /** curious trees go where the light went, shy ones the other way; inside out it is the reverse */
  private sign = (k: Kind) => (k === 'birch' ? -1 : 1) * (this.reversed ? -1 : 1);
  private turnD = (d: Dir, s: number): Dir => (s > 0 ? d : (((d + 2) % 4) as Dir));
  private go(t: Thing, d: Dir): boolean {
    const to = step(t.cell, d); this.kid.lookAt(t.x);
    if (to >= 0 && this.kn >= 0 && (to === this.kc || to === this.kn) && this.st === 'play') { t.pend = { d: this.turnD(d, this.sign(t.kind)), t: -0.2 }; return true; } // waits for the kid to pass
    if (to >= 0 && to === this.kc && this.kn < 0 && this.st === 'play') { const c = ([0, 2, 1, 3] as Dir[]).map((q) => step(to, q)).find((q) => q >= 0 && this.free(q)); if (c !== undefined) { this.kn = c; this.litFor = 0; t.pend = { d: this.turnD(d, this.sign(t.kind)), t: -0.35 }; return true; } } // the kid politely steps aside
    if (to < 0 || !this.free(to) || this.pinned.has(to)) { t.bump = { d, t: 0 }; this.sfx('leshy.bump', { volume: 0.35, pan: this.pan(t.x) }); return false; }
    this.moveTo(t, to); return true;
  }
  private moveTo(t: Thing, to: number): void {
    const p = this.at(to); t.cell = to; t.walk = { x0: t.x, y0: t.y, x1: p.x, y1: p.y, t: 0 }; this.steps++; this.check = 0.75; this.sfx('leshy.patter', { volume: 0.8, pitch: t.kind === 'birch' ? 1.35 : 1, pan: this.pan(p.x) });
    if (this.visit === 0 && !this.learnt.has('aha') && this.isMover(t)) { this.learnt.add('aha'); this.time.delayedCall(500, () => { if (this.st === 'play') this.setHint(this.tt('aha')); }); }
  }
  private pan = (x: number) => Phaser.Math.Clamp((x - this.ox - W / 2) / (W / 2), -0.8, 0.8);
  private left(t: Thing): void {
    const dx = (this.L.x - t.x) / 129, dy = (this.L.y - (t.y - 30)) / this.rs, d: Dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 0 : 2) : dy > 0 ? 1 : 3; if (t.seen > NOTICE && (t.tame === undefined || t.tame === d)) t.pend = { d, t: 0 }; t.seen = 0; t.tame = undefined;
    if (t.kind === 'mush' && !t.hare && this.glade.type === 'path' && t.n < 7) { t.n++; t.tex = 'mush' + t.n; this.hold(t.im, t.tex, false); this.sfx('leshy.mush', { volume: 0.4, pitch: 0.8 + t.n * 0.12, pan: this.pan(t.x) }); }
  }

  private stepThings(dt: number): void {
    const P = this.F.P, lights = this.wisps.filter((w) => w.rest >= 0);
    for (const t of [...this.things, ...this.walls.flatMap((w) => (w.th ? [w.th] : []))]) {
      const was = t.on, byLamp = this.lit(t, was ? 1.04 : 0.9), byWisp = lights.some((w) => Math.hypot(w.x - t.x, (w.y - t.y) / KY) < 105); t.on = byLamp; t.lit += ((byLamp ? 1 : 0) - t.lit) * Math.min(1, dt * 9);
      if (byLamp) { const s0 = t.seen; t.seen += dt; if (s0 <= NOTICE && t.seen > NOTICE && this.isMover(t) && !t.walk) t.tilt = Math.max(t.tilt, 5); }
      if (was && !byLamp) { if (this.st === 'play') this.left(t); else { t.seen = 0; t.tame = undefined; } } if (byLamp) { if (t.pend) t.pend = undefined; if (t.walk && !was) { t.walk.t = Math.max(t.walk.t, 0.72); t.tilt = 13; this.sfx('leshy.bump', { volume: 0.4, pitch: 1.3 }); } if (t.kind === 'mush' && t.n === 7 && !was && this.st === 'play') this.seven(t); }
      if (t.pend && !byWisp) { t.pend.t += dt; if (t.pend.t > 0.24 && !t.walk) { const d = t.pend.d; t.pend = undefined; t.went = d; if (this.isMover(t)) this.go(t, this.turnD(d, this.sign(t.kind))); } } else if (byWisp && t.pend) t.pend = undefined;
      let hop = 0, ang = 0;
      if (t.walk) { const w = t.walk; w.t = Math.min(1, w.t + dt / 0.62); const k = Phaser.Math.Easing.Sine.InOut(w.t); t.x = w.x0 + (w.x1 - w.x0) * k; t.y = w.y0 + (w.y1 - w.y0) * k; hop = Math.abs(Math.sin(w.t * Math.PI * 4)) * 9; ang = Math.sin(w.t * Math.PI * 4) * 5; t.feet.forEach((f, i) => f.setVisible(!t.up).setPosition(t.x + (i ? 17 : -17), t.y + 5 - Math.max(0, Math.sin(w.t * Math.PI * 4 + i * Math.PI)) * 11).setDepth(t.im.depth - 0.05)); if (w.t >= 1) { t.walk = undefined; t.feet.forEach((f) => f.setVisible(false)); if (t.on) { this.puff(t.x, t.y); t.tame = t.went; } } }
      if (t.bump) { t.bump.t += dt / 0.45; const k = Math.sin(Math.min(1, t.bump.t) * Math.PI); ang += k * 5 * (DX[t.bump.d] || 0.5); if (t.bump.t >= 1) t.bump = undefined; }
      t.tilt *= Math.pow(0.02, dt); ang += t.tilt * Math.sin(this.clock * 22);
      // the coat turned: everything honest turns with it
      const want = t.hare ? false : t.leshy ? this.glade.zone === 'up' : this.reversed; if (want !== t.up && t.turn === 0) t.turn = 0.001 + t.seed * 0.03; let sy = 1; if (t.turn > 0) { t.turn += dt * 2.2; if (t.turn >= 0.5 && want !== t.up) { t.up = want; this.hold(t.im, t.tex, t.up); } sy = Math.abs(Math.cos(Math.min(1, t.turn) * Math.PI)); if (t.turn >= 1) { t.turn = 0; sy = 1; } }
      const h = HOLD[t.tex]; let sx = 1; if (t.leshy && this.tells.includes('breath')) { const b = Math.sin(this.clock * 2.7), a = this.visit < 2 ? 0.05 : 0.032; sy *= 1 + b * a; sx = 1 - b * a * 0.8; } if (t.leshy && t.on && Math.sin(this.clock * 0.9 + t.seed) > 0.97) ang += Math.sin(this.clock * 40) * 1.4;
      t.im.setPosition(t.x, t.y - hop - (t.up ? 0 : 0)).setAngle(ang).setScale(h.s * sx, h.s * Math.max(0.02, sy)).setDepth(D.thing + t.y * 0.1).setTint(mix(P.sprite, 0xffe2b8, t.lit)); if (t.hare) t.hare.setPosition(t.x, t.y);
      // shadows run away from the lantern. His own forgets to
      const dx = t.x - this.L.x, dy = (t.y - this.L.y) / KY, d = Math.hypot(dx, dy) || 1, back = t.leshy && this.tells.includes('shadow') ? -1 : 1, len = 40 + Math.min(80, d * 0.5), a = Math.atan2(dy * KY * back, dx * back); t.sh.setPosition(t.x + Math.cos(a) * len * 0.62, t.y - 2 + Math.sin(a) * len * 0.5).setRotation(a).setDisplaySize(95 + len * 1.5, 58).setAlpha(0.3 + t.lit * 0.55);
    }
  }
  private puff(x: number, y: number): void { this.juice.puff(x, y - 4, this.F.P.snowLit, 7); }
  private seven(t: Thing): void {
    t.n = 6; t.tilt = 18; this.sfx('leshy.giggle', { pitch: 1.8 }); this.juice.sparkle(t.x, t.y - 40, 0xffb0a0, 14); this.say(this.tt('p.mush.7'), 'kid', 1500);
    if (!this.mem.items.cap && !this.got.includes('cap')) this.collect('cap', t.x, t.y - 30); else { t.n = 1; t.tex = 'mush1'; this.hold(t.im, t.tex, false); }
  }

  // ───────────────────────────── the Leshy in disguise ─────────────────────────────
  private dress(): void { const t = this.himThing; if (!t) return; if (this.tells.includes('bare') && t.kind === 'bush') { const o = this.things.find((q) => !q.leshy && PLAIN.includes(q.kind) && q.kind !== 'bush'); if (o) t.kind = o.kind; } t.tex = t.kind + (this.tells.includes('bare') && t.kind !== 'bush' ? '.bare' : '0'); this.hold(t.im, t.tex, t.up); }
  private hide(dt: number): void {
    const t = this.himThing, e = this.ownEyes; if (!t || this.open || this.st !== 'play') { e.k = Math.max(0, e.k - dt * 6); this.showEyes(e, e.a.x + 11, e.a.y); return; }
    this.hopCool -= dt; this.hopIn = t.on ? 0 : this.hopIn + dt;
    if (this.tells.includes('eyes')) { const w = !t.on && this.hopIn > 0.7 && Math.sin(this.clock * 0.8) > -0.75; e.k += ((w ? 1 : 0) - e.k) * Math.min(1, dt * 9); this.showEyes(e, t.x, t.y - HOLD[t.tex].h * 0.52); }
    const tied = this.pinned.has(t.cell); if (!t.on && !t.walk && !tied && this.hopIn > (this.bait >= 0 ? 0.7 : 1.5) && this.hopCool <= 0) {
      const near = ([0, 1, 2, 3] as Dir[]).map((d) => step(t.cell, d)).filter((c) => this.free(c) && !this.lit(this.at(c), 1.1)); let to = -1;
      if (this.bait >= 0) { const dist = (c: number) => Math.abs(colOf(c) - colOf(this.bait)) + Math.abs(rowOf(c) - rowOf(this.bait)); near.sort((a, b) => dist(a) - dist(b)); if (near.length && dist(near[0]) < dist(t.cell)) to = near[0]; else if (dist(t.cell) <= 1 && this.baitIm?.visible) { this.baitIm.setVisible(false); this.bait = -1; this.sfx('leshy.munch', { pan: this.pan(t.x) }); this.floatText(t.x, t.y - 110, this.tt('hihi')); this.mem.fr = Math.min(FR_MAX, this.mem.fr + 1); this.pinned.add(t.cell); } }
      else if (near.length) to = near[Math.floor(this.R() * near.length)];
      this.hopCool = this.bait >= 0 ? 0.8 : 3.4 + this.R() * 2.6; if (to >= 0) { const a = this.at(t.cell), b = this.at(to); for (let i = 1; i <= 4; i++) this.print(a.x + (b.x - a.x) * (i / 5), a.y + (b.y - a.y) * (i / 5), Math.atan2(b.y - a.y, b.x - a.x)); this.print(a.x, a.y, Math.atan2(b.y - a.y, b.x - a.x));
        if (this.visit > 0 && ++this.costume % 2 === 0) { const ks = [...new Set(this.things.filter((q) => !q.leshy && PLAIN.includes(q.kind)).map((q) => q.kind))].filter((k) => k !== t.kind); if (ks.length) { t.kind = ks[Math.floor(this.R() * ks.length)]; this.dress(); } } this.moveTo(t, to); }
    }
    if (t.on && this.tells.includes('breath') && Math.floor(this.clock / 2.3) !== Math.floor((this.clock - dt) / 2.3)) { const b = this.add.image(t.x + 10, t.y - HOLD[t.tex].h * 0.7, 'bokeh').setDepth(t.im.depth + 1).setScale(0.3).setAlpha(0.6).setTint(0xfff0dc); this.tweens.add({ targets: b, x: b.x + 34, y: b.y - 40, scale: 1, alpha: 0, duration: 1500, onComplete: () => b.destroy() }); }
  }
  private showEyes(e: { a: Img; b: Img; k: number }, x: number, y: number): void { const v = e.k > 0.04, bl = Math.sin(this.clock * 1.7 + x) > 0.985 ? 0.1 : 1; e.a.setVisible(v).setPosition(x - 13, y).setScale(0.62, 0.62 * e.k * bl); e.b.setVisible(v).setPosition(x + 13, y).setScale(0.62, 0.62 * e.k * bl); }
  private print(x: number, y: number, a: number): void { const p = this.prints[this.pi++ % this.prints.length]; p.t = 15; const off = this.pi % 2 ? 9 : -9; p.im.setPosition(x - Math.sin(a) * off, y + Math.cos(a) * off * 0.5).setRotation(Math.abs(Math.cos(a)) > 0.5 ? 0 : a).setFlipX(Math.cos(a) < -0.5).setVisible(true).setAlpha(1); }
  private giggle(): void { const t = this.himThing; if (!t || this.open) return; this.sfx('leshy.giggle', { volume: 0.7, pan: this.pan(t.x) }); this.floatText(t.x + (this.R() - 0.5) * 60, t.y - 100, this.tt('hihi')); }
  private floatText(x: number, y: number, s: string, col = '#c8ffb0', size = 30): void { const o = this.add.text(Phaser.Math.Clamp(x, this.ox + 90, this.ox + W - 90), y, s, { fontFamily: FONT_UI, fontSize: `${size}px`, fontStyle: 'bold italic', color: col, stroke: '#04161a', strokeThickness: 6 }).setOrigin(0.5).setDepth(D.him + 20).setAlpha(0); this.tweens.chain({ targets: o, tweens: [{ alpha: 1, y: y - 16, duration: 260 }, { alpha: 0, y: y - 60, duration: 1300, delay: 500 }], onComplete: () => o.destroy() }); }

  private caught(t: Thing): void {
    this.sfx('leshy.caught'); buzz([20, 40, 30]); this.juice.sparkle(t.x, t.y - 60, MOSS, 22); this.puff(t.x, t.y - 20); const again = this.escapes-- > 0; this.open = true; t.im.setVisible(false); t.sh.setVisible(false); this.ownEyes.k = 0; this.mem.caught++;
    const him = (this.him = new Leshy(this, t.x, t.y, 0.12, D.him)); him.gaze = { x: this.kid.x, y: this.kid.y - 90 }; him.set('wow').jump(); this.keep(this.add.image(t.x, t.y - 60, 'look.bloom').setTint(MOSS).setBlendMode('ADD').setDisplaySize(330, 300).setAlpha(0.4).setDepth(D.him - 1)); const glow = this.bits[this.bits.length - 1];
    this.tweens.add({ targets: him.box, scale: 0.5, duration: this.ms(480), ease: 'Back.easeOut' });
    this.time.delayedCall(this.ms(650), () => {
      him.set(again ? 'sulk' : mood(this.mem.fr) > 1 ? 'joy' : 'sulk'); this.say(this.tt(again ? 'again' : 'c.' + (this.mem.caught % 4)), 'him', 2300, () => {
        const gone = () => { him.jump().set('sly'); this.sfx('leshy.giggle'); this.tweens.add({ targets: him.box, scaleY: 0.02, scaleX: 0.7, alpha: 0, duration: this.ms(360), ease: 'Back.easeIn', onComplete: () => { this.puff(t.x, t.y); him.destroy(); if (this.him === him) this.him = undefined; glow.destroy(); } }); };
        if (again) { gone(); this.time.delayedCall(this.ms(500), () => { this.hopCool = 1.2; const far = this.freeCells().filter((c) => !this.lit(this.at(c), 1.1) && c !== this.glade.lv.exit); if (far.length) t.cell = far[Math.floor(this.R() * far.length)]; const p = this.at(t.cell); t.x = p.x; t.y = p.y; const ks = PLAIN.filter((k) => this.things.some((q) => !q.leshy && q.kind === k)); t.kind = ks[Math.floor(this.R() * ks.length)]; this.tells = shuffle<Tell>(['bare', 'shadow', 'breath', 'eyes'], this.R).slice(0, 2); this.dress(); t.im.setVisible(true); t.sh.setVisible(true); this.open = false; this.idle = 0; this.giggle(); this.setHint(this.tt('hide')); }); return; }
        const it = this.glade.item; if (it && this.wrongs < 3) { him.set('shy'); this.say(this.tt('drop'), 'him', 2100, () => { gone(); this.finishHide(t); }); this.collect(it, t.x + 60, t.y - 40); } else { if (it) this.lost++; gone(); this.finishHide(t); }
      });
    });
  }
  private finishHide(t: Thing): void { this.things = this.things.filter((q) => q !== t); this.himThing = undefined; this.unbar(); this.setHint(this.tt('out')); }
  private unbar(now = false): void { this.open = true; const b = this.bar; this.bar = undefined; if (b) { this.puff(b.x, b.y); this.tweens.add({ targets: b, x: b.x + 150, angle: 40, alpha: 0, duration: 700, ease: 'Cubic.easeIn' }); this.sfx('leshy.wonder', { volume: 0.8 }); } this.tweens.killTweensOf(this.gate); this.tweens.add({ targets: this.gate, alpha: 0.62, duration: now ? 1200 : 700, onComplete: () => this.tweens.add({ targets: this.gate, alpha: 0.36, duration: 1500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }) }); }

  // ───────────────────────────── riddles: answer with the lantern ─────────────────────────────
  private ask(): void { if (this.st !== 'play') return; this.rLock = false; this.rWrong = 0; this.idle = 0; const k = this.riddles[this.rq]; this.him?.set(k === 'leshy' ? 'shy' : 'sly'); this.say(this.tt('r.' + k), 'him', 0);
    if (this.visit >= 2 && this.rq > 0 && k !== 'leshy') { const m = this.things.filter((t) => !t.on && !t.walk && !t.hare); if (m.length > 1) { const a = m[0], b = m[m.length - 1], c = a.cell; this.moveTo(a, b.cell); this.moveTo(b, c); this.him?.jump(); this.sfx('leshy.giggle', { volume: 0.5 }); } } } // he cheats
  private answer(k: string): void {
    if (this.glade.type !== 'riddle' || this.rLock || this.open) { if (k === 'leshy' && this.him) { this.him.set('joy').jump(); this.sfx('leshy.giggle'); } return; } const want = this.riddles[this.rq], him = this.him; if (!him) return; this.rLock = true;
    if (k === want) { this.sfx('leshy.find', { volume: 0.7 }); this.mem.fr = Math.min(FR_MAX, this.mem.fr + 0.5); him.set(k === 'leshy' ? 'shy' : this.rq % 2 ? 'sulk' : 'wow').jump(); this.say(this.tt(k === 'leshy' ? 'ok.leshy' : 'ok.' + (this.rq % 3)), 'him', 1800, () => { this.rq++; if (this.rq < this.riddles.length) { this.ask(); return; } him.set('joy'); this.say(this.tt('pass'), 'him', 2000); const it = this.glade.item; if (it) this.collect(it, him.box.x, him.box.y - 60); this.unbar(); this.setHint(this.tt('out')); }); }
    else { this.bad += 0.06; this.rWrong++; him.set('joy').jump(); this.sfx('leshy.giggle'); this.say(this.tt('no.' + (this.rWrong % 2 ? 0 : 1)), 'him', 1500, () => { him.set('sly'); this.rLock = false; this.say(this.tt('r.' + want), 'him', 0); if (this.rWrong > 1) this.glance(); }); }
  }
  /** he is a bad liar: his eyes go to the answer */
  private glance(): void { const him = this.him, k = this.riddles[this.rq]; if (!him || this.open) return; const t = this.things.find((q) => (q.hare ? 'hare' : q.kind) === k); him.gaze = k === 'moon' ? { x: this.ox + this.F.orb.x, y: 0 } : k === 'kid' ? { x: this.kid.x, y: this.kid.y } : t ? { x: t.x, y: t.y } : undefined; const p = him.gaze; if (p) { const y = k === 'moon' ? this.F.orb.y : p.y - 60; this.time.delayedCall(700, () => { if (this.riddles[this.rq] === k && this.st === 'play') this.juice.sparkle(p.x, y, MOSS, 9); }); } }

  // ───────────────────────────── things to find ─────────────────────────────
  private dropItem(id: ItemId, c: number): void { const p = this.at(c), im = this.keep(this.add.image(p.x, p.y - 20, 'leshy.items', id).setScale(0.62).setDepth(D.item)), star = this.keep(this.add.image(p.x + 16, p.y - 30, 'spark').setBlendMode('ADD').setTint(0xffe08a).setDepth(D.glow + 3)); this.tweens.add({ targets: star, scale: 0.35, angle: 90, alpha: 0.35, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }); this.item = { id, x: p.x, y: p.y, cell: c, im, star }; }
  private collect(id: ItemId, x: number, y: number): void {
    this.got.push(id); this.sfx('leshy.find'); buzz(20); const im = this.add.image(x, y, 'leshy.items', id).setScale(0.3).setDepth(D.say + 5), cy = Math.max(this.T - 20, y - 150); this.juice.sparkle(x, y, 0xffe08a, 14);
    const tx = this.add.text(this.ox + W / 2, cy + 92, this.tt('i.' + id), { fontFamily: FONT_UI, fontSize: '29px', fontStyle: 'bold', color: '#ffedc0', stroke: '#04161a', strokeThickness: 7, align: 'center', wordWrap: { width: 560 } }).setOrigin(0.5).setDepth(D.say + 5).setAlpha(0);
    this.tweens.add({ targets: im, x: this.ox + W / 2, y: cy, scale: 1.5, duration: this.ms(520), ease: 'Back.easeOut' }); this.tweens.add({ targets: tx, alpha: 1, duration: 300, delay: this.ms(300) }); this.time.delayedCall(this.ms(2300), () => { this.tweens.add({ targets: [im, tx], alpha: 0, y: '-=70', duration: 420, onComplete: () => { im.destroy(); tx.destroy(); } }); });
  }

  // ───────────────────────────── the kid ─────────────────────────────
  private stepKid(dt: number): void {
    const k = this.kid, v = 265; let mv = 0;
    if (this.st === 'enter') { const s = this.at(this.kc); if (k.y > s.y) { k.y = Math.max(s.y, k.y - v * dt); mv = 1; } }
    else if (this.st === 'leave') { this.leaveT += dt; const e = this.exitPt(); k.x += Phaser.Math.Clamp(e.x - k.x, -v * dt, v * dt); k.y = Math.max(e.y + 14, k.y - v * 0.55 * dt); k.setScale(Math.max(0.27, k.scaleY - dt * 0.07)); mv = 1; if (this.leaveT > 0.75) this.radTo = 0; if (this.leaveT > 1.25) { if (this.gi + 1 < this.glades.length) this.startGlade(this.gi + 1); else this.enterHouse(); return; } }
    else if (this.st === 'play') {
      // the light takes the kid by the hand when it comes close, and lets go when it runs away
      const near = Math.hypot(k.x - this.L.x, k.y - 30 - this.L.y); this.litFor = this.out > 0 || !this.lit(k, 1.22) ? 0 : this.litFor > 0.22 || near < 105 ? this.litFor + dt : Math.hypot(this.Lt.x - this.L.x, this.Lt.y - this.L.y) < 24 ? this.litFor + dt * 0.5 : 0; if (this.kn < 0 && this.litFor > 0.22) {
        // gives way to a tree that is about to tiptoe
        const due = new Set(this.things.flatMap((t) => (t.pend && this.isMover(t) ? [step(t.cell, this.turnD(t.pend.d, this.sign(t.kind)))] : [])));
        // follows the light, but only over ground it can see
        const seen = new Set([this.kc]), q = [this.kc]; let best = this.kc, bd = this.dist(this.kc); for (let h = 0; h < q.length; h++) for (let d = 0; d < 4; d++) { const c = step(q[h], d as Dir); if (c < 0 || seen.has(c) || !this.free(c) || due.has(c) || !this.lit(this.at(c), 1.12)) continue; seen.add(c); q.push(c); const e = this.dist(c); if (e < bd - 8) { bd = e; best = c; } }
        if (best !== this.kc) { const w = route((i) => !seen.has(i), this.kc, best); if (w && w.length > 1) this.kn = w[1]; }
        if (this.kc === this.glade.lv.exit && this.open && this.kn < 0) this.leave();
      }
      if (this.kn >= 0) { const p = this.at(this.kn), dx = p.x - k.x, dy = p.y - k.y, d = Math.hypot(dx, dy), s = v * dt; mv = 1; if (Math.abs(dx) > 4) this.rig.scaleX = Math.abs(this.rig.scaleX) * (dx > 0 ? 1 : -1); if (d <= s) { k.setPosition(p.x, p.y); this.kc = this.kn; this.kn = -1; this.arrived(); } else { k.x += (dx / d) * s; k.y += (dy / d) * s; } }
    }
    this.kv += (mv - this.kv) * Math.min(1, dt * 12); const L = this.rig.list as Box[]; if (this.kv > 0.05) { this.ph += dt * 11; const s = Math.sin(this.ph); this.rig.y = -Math.abs(s) * 9 * this.kv; L[0].angle = s * 16 * this.kv; L[1].angle = -s * 16 * this.kv; this.walkT -= dt * mv; if (this.walkT <= 0 && mv) { this.walkT = 0.28; this.sfx('snowstep', { volume: 0.3, pitch: 0.95 + Math.random() * 0.15 }); } } else { this.rig.y *= 0.6; L[0].angle *= 0.6; L[1].angle *= 0.6; }
    k.setDepth(D.thing + k.y * 0.1 + 0.02); this.seat.sync();
  }
  private dist(c: number): number { const p = this.at(c); return Math.hypot(p.x - this.L.x, (p.y - 30 - this.L.y) / KY); }
  private arrived(): void { this.idle = Math.min(this.idle, 2); const it = this.item; if (it && it.cell === this.kc) { this.item = undefined; it.im.destroy(); it.star.destroy(); this.collect(it.id, it.x, it.y - 20); } }
  private leave(): void { this.st = 'leave'; this.leaveT = 0; this.press = undefined; const e = this.exitPt(); this.Lt = { x: e.x, y: e.y - 10 }; this.setHint(''); this.clearSay(); if (this.item) this.lost++; this.sfx('leshy.wonder', { volume: 0.7 }); this.time.delayedCall(this.ms(700), () => this.sfx('leshy.hush')); }

  // ───────────────────────────── old tricks ─────────────────────────────
  private buildTools(): void {
    const v = this.visit, own = TOOLS.filter((t, i) => v > i || (t === 'whistle' && v > 1)).filter((t) => t !== 'whistle' || !this.mem.items.whistle), y = this.rows.bottom - 46, n = own.length;
    own.forEach((id, i) => {
      const x = W / 2 + (i - (n - 1) / 2) * 116, bg = this.add.graphics(); bg.fillStyle(mix(this.F.P.ink, 0x0c3a3c, 0.5), 0.82).fillCircle(0, 0, 47).lineStyle(2.5, MOSS, 0.55).strokeCircle(0, 0, 47); const ring = this.add.graphics();
      const ic = id === 'au' ? this.add.text(0, -4, this.tt('au').replace(/-.*/, '!'), { fontFamily: FONT_UI, fontSize: '32px', fontStyle: 'bold', color: '#eaffd8' }).setOrigin(0.5) : id === 'whistle' ? this.add.image(0, -3, 'leshy.items', 'whistle').setScale(0.7) : this.add.image(0, -2, 'leshy.' + id).setScale(id === 'coat' ? 0.55 : 0.68);
      const dots = [0, 1].map((k) => this.add.image((k - 0.5) * 18, 34, 'dot').setScale(0.28).setTint(0xffd98a)), box = this.add.container(x, y, [bg, ring, ic, ...dots]).setDepth(2000).setScrollFactor(0, 0, true); this.btns.push({ id, x, y, box, ring, left: 1, dots });
    });
  }
  private resetBtn(b: ToolBtn): void { if (b.id === 'coat') b.left = this.glade.zone === 'up' ? 2 : 1; else if (b.id === 'au') b.left = 2; else if (this.gi === 0) b.left = 1; this.paintBtn(b); }
  private paintBtn(b: ToolBtn): void { b.dots.forEach((d, i) => d.setVisible(i < b.left).setX(b.left > 1 ? (i - 0.5) * 18 : 0)); b.box.setAlpha(b.left > 0 ? 1 : 0.4); }
  private showTool(id: Tool): void { this.setHint(this.tt('tool.' + id)); const b = this.btns.find((q) => q.id === id); if (b) this.tweens.add({ targets: b.box, scale: 1.22, duration: 380, yoyo: true, repeat: 3, ease: 'Sine.easeInOut' }); }
  private useTool(b: ToolBtn): void {
    if (this.st !== 'play' || this.out > 0) return; this.tweens.add({ targets: b.box, scale: { from: 0.88, to: 1 }, duration: 260, ease: 'Back.easeOut' });
    if (b.left <= 0 || (b.id === 'coat' && this.flipT > 0)) { if (b.left <= 0) this.floatText(b.x + this.ox, b.y - 70, this.tt('empty'), '#ffe0b0'); return; }
    if (!this.learnt.has(b.id)) { this.learnt.add(b.id); this.setHint(this.tt('tool.' + b.id)); } this.idle = 0;
    if (b.id === 'coat') { b.left--; this.flipT = 13; this.setFlip(true); if (this.glade.type === 'hide' && !this.open) this.time.delayedCall(1300, () => { const t = this.himThing; if (t && !this.open && this.flipT > 0) this.floatText(this.kid.x, this.kid.y - 170, this.tt('dizzy'), '#c8ffb0', 26); }); }
    else if (b.id === 'au') { b.left--; this.callAu(); }
    else if (b.id === 'ginger') { const c = this.freeCells().filter((q) => this.lit(this.at(q), 1.2)).sort((p, q) => this.dist(p) - this.dist(q))[0]; if (c === undefined) return; b.left--; this.giveGinger(c); }
    else if (b.id === 'yarn') { b.left--; this.rollYarn(); }
    else { b.left--; this.whistle(); }
    this.paintBtn(b);
  }
  private setFlip(on: boolean, now = false): void {
    this.flipped = on; const r = this.reversed, col = r ? WITCH : NIGHT; if (now) this.dark.setTint(col); else { this.sfx('leshy.flip'); buzz(25); const f = { k: 0 }, from = this.dark.tintTopLeft; this.tweens.add({ targets: f, k: 1, duration: 700, onUpdate: () => this.dark.setTint(mix(from, col, f.k)) }); const w = this.add.image(this.kid.x, this.kid.y - 50, 'leshy.rim').setBlendMode('ADD').setDepth(D.glow + 8).setTint(r ? 0xd0a0ff : MOSS).setScale(0.2); this.tweens.add({ targets: w, scale: 9, alpha: 0, duration: 1000, ease: 'Cubic.easeOut', onComplete: () => w.destroy() }); this.tweens.add({ targets: this.rig, scaleX: { from: 0.05, to: 1 }, duration: 420, ease: 'Back.easeOut' }); }
    this.rim.setTint(r ? 0xc89aff : MOSS); this.upSnow.emitting = r; if (r) this.upSnow.fastForward(now ? 6000 : 1500, 40); this.downSnow.forEach((e) => e.setVisible(!r));
    const L = this.rig.list, lining = 0xf6e2c0; for (const i of [2, 3, 4]) { const o = L[i]; for (const q of o instanceof Phaser.GameObjects.Container ? o.list.slice(1) : [o]) (q as Img).setTint(on ? mix(lining, this.F.P.sprite, 0.3) : this.F.P.sprite).setTintMode(on ? Phaser.TintModes.FILL : Phaser.TintModes.MULTIPLY); } (L[0] as Box).scaleX = on ? -1 : 1; (L[1] as Box).scaleX = on ? 1 : -1;
  }
  private callAu(): void {
    this.kid.wave(); this.sfx('leshy.au'); this.say(this.tt('au'), 'kid', 900); const him = this.himThing, spots: { p: Pt; ok: boolean }[] = [], free = shuffle(this.freeCells(), this.R).map(this.at).filter((p) => Math.hypot(p.x - this.kid.x, p.y - this.kid.y) > 230);
    if (him && !this.open) { spots.push({ p: him, ok: false }); free.slice(0, 2).forEach((p) => spots.push({ p, ok: true })); } else { spots.push({ p: this.item ?? this.exitPt(), ok: true }); if (free[0]) spots.push({ p: free[0], ok: false }); }
    shuffle(spots, this.R).forEach((s, i) => this.time.delayedCall(this.ms(1000 + i * 850), () => { if (this.st !== 'play') return; this.sfx(s.ok ? 'leshy.au' : 'leshy.ua', { volume: s.ok ? 0.35 : 0.6, pan: this.pan(s.p.x), pitch: s.ok ? 1 : 0.9 }); this.floatText(s.p.x, s.p.y - 90, this.tt(s.ok ? 'echo.ok' : 'echo.' + Math.floor(this.R() * 4)), '#eaffd8', 34); const w = this.add.image(s.p.x, s.p.y - 50, 'leshy.rim').setBlendMode('ADD').setDepth(D.glow + 4).setTint(0xeaffd8).setScale(0.1); this.tweens.add({ targets: w, scale: 1.1, alpha: 0, duration: 900, onComplete: () => w.destroy() }); }));
    // the price: everyone unlit has heard you and comes a step closer
    this.time.delayedCall(this.ms(700), () => { for (const t of this.things) if (this.isMover(t) && !t.on && !t.walk) { const dx = (this.kid.x - t.x) / 129, dy = (this.kid.y - t.y) / this.rs; this.go(t, Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 0 : 2) : dy > 0 ? 1 : 3); } });
  }
  private giveGinger(c: number): void {
    const p = this.at(c), im = (this.baitIm = this.keep(this.add.image(this.kid.x, this.kid.y - 60, 'leshy.ginger').setScale(0.4).setDepth(D.item + 1))); this.juice.arcTo(im, p.x, p.y - 12, 70, 420); this.sfx('pop');
    if (this.glade.type === 'hide' && !this.open) { this.bait = c; this.hopCool = 0.3; return; }
    this.time.delayedCall(this.ms(1500), () => { if (this.st !== 'play') return; this.sfx('leshy.munch'); this.floatText(p.x, p.y - 60, this.tt('ate'), '#c8ffb0', 27); im.setVisible(false); this.juice.puff(p.x, p.y - 10, 0xc88a50, 10); this.mem.fr = Math.min(FR_MAX, this.mem.fr + 1); if (this.glade.type === 'riddle') { this.him?.set('joy'); this.glance(); return; } for (const [i, m] of (this.way() ?? []).slice(0, 2).entries()) this.time.delayedCall(500 + i * 800, () => { const t = m.t; if ( this.free(step(t.cell, m.d))) this.moveTo(t, step(t.cell, m.d)); }); });
  }
  private rollYarn(): void {
    let way: number[] | null, end: Pt | undefined; const hidden = this.himThing && !this.open ? this.himThing : undefined, w = new Set(this.walls.map((q) => q.cell));
    if (hidden) { way = route((i) => w.has(i), this.kc, hidden.cell); } else if (this.glade.type === 'riddle' && !this.open) { const k = this.riddles[this.rq], t = this.things.find((q) => (q.hare ? 'hare' : q.kind) === k); way = t ? route((i) => w.has(i), this.kc, t.cell) : [this.kc]; } else { way = route((i) => w.has(i), this.kc, this.glade.lv.exit); end = this.exitPt(); }
    if (!way) return; const pts = [{ x: this.kid.x, y: this.kid.y }, ...way.slice(1).map(this.at), ...(end ? [end] : [])], g = this.keep(this.add.graphics().setDepth(D.glow - 2)), ball = this.keep(this.add.image(pts[0].x, pts[0].y, 'leshy.yarn').setOrigin(0.5, 0.8).setScale(0.6).setDepth(D.glow)), s = { t: 0 }; this.sfx('leshy.roll');
    const go = way; this.tweens.add({ targets: s, t: pts.length - 1, duration: this.ms(320 * pts.length), ease: 'Sine.easeInOut', onUpdate: () => { const i = Math.min(pts.length - 2, Math.floor(s.t)), k = s.t - i, a = pts[i], b = pts[i + 1] ?? a; if (i < 0) return; ball.setPosition(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k).setAngle(s.t * 260); g.clear().lineStyle(3.5, 0xff8a5a, 0.85).beginPath().moveTo(pts[0].x, pts[0].y); for (let j = 1; j <= i; j++) g.lineTo(pts[j].x, pts[j].y); g.lineTo(ball.x, ball.y).strokePath(); }, onComplete: () => { if (hidden) this.floatText(hidden.x, hidden.y - 120, this.tt('tangled')); } });
    go.forEach((c, i) => { if (!hidden || c === hidden.cell) this.pinned.add(c); if (hidden || i === 0) return; const t = this.things.find((q) => q.cell === c && this.isMover(q)); if (t && end) this.time.delayedCall(this.ms(300 * i), () => { const to = ([0, 2, 1, 3] as Dir[]).map((d) => step(t.cell, d)).filter((q) => this.free(q) && !go.includes(q)); const any = to[0] ?? this.freeCells().filter((q) => !go.includes(q))[0]; if (any !== undefined) this.moveTo(t, any); }); });
  }
  private whistle(): void {
    this.sfx('leshy.whistle'); buzz([30, 30, 80]); this.mem.whistles++; this.bad += 0.05; this.mem.fr = Math.max(0, this.mem.fr - 1); const n = this.mem.whistles; this.out = 2.4; this.clearSay(); const him = this.himThing; const spot = him && !this.open ? him : { x: this.exitPt().x, y: this.T };
    this.time.delayedCall(this.ms(700), () => { this.say(this.tt(n >= 3 ? 'whistled3' : n === 2 ? 'whistled2' : 'whistled'), spot, 2200); this.sfx('leshy.talk', { pitch: 0.6 }); for (const t of this.things) if (this.isMover(t) && !t.walk) { const to = ([0, 1, 2, 3] as Dir[]).map((d) => step(t.cell, d)).filter((c) => this.free(c)); if (to.length) this.moveTo(t, to[Math.floor(this.R() * to.length)]); } });
    if (n >= 3 && !this.mem.items.whistle && !this.got.includes('whistle')) this.time.delayedCall(this.ms(3200), () => this.collect('whistle', this.kid.x, this.kid.y - 80));
  }

  // ───────────────────────────── speech ─────────────────────────────
  private say(text: string, who: 'him' | 'kid' | Pt, dur: number, then?: () => void): void {
    const id = typeof who === 'string' ? who : 'at'; this.bubbles.filter((b) => b.who === id).forEach((b) => b.box.destroy()); this.bubbles = this.bubbles.filter((b) => b.who !== id); const him = who === 'him'; if (him) { this.him?.talk(Math.min(2, 0.5 + text.length * 0.035)); this.sfx('leshy.talk', { volume: 0.8 }); }
    const house = this.st === 'house' || this.st === 'end', p: Pt = who === 'him' ? { x: this.him?.box.x ?? 0, y: (this.him?.box.y ?? 0) - 345 * (this.him?.box.scaleY || 0.5) } : who === 'kid' ? { x: this.kid.x, y: this.kid.y - 365 * this.kid.scaleY } : { x: who.x, y: who.y - 100 };
    const tx = this.add.text(0, 0, text, { fontFamily: FONT_UI, fontSize: him ? '31px' : '27px', fontStyle: 'bold', color: him ? '#17352e' : '#fff4e2', align: 'center', wordWrap: { width: him ? 400 : 360 }, lineSpacing: -1 }).setOrigin(0.5), w = tx.width + 46, h = tx.height + 28, g = this.add.graphics();
    const x = Phaser.Math.Clamp(p.x, this.ox + w / 2 + 16, this.ox + W - w / 2 - 16), y = Math.max(house ? 150 : this.rows.top + 96 + h / 2, p.y - h / 2 - 16), tail = Phaser.Math.Clamp(p.x - x, -w / 2 + 30, w / 2 - 30); g.fillStyle(him ? 0xeaf8d4 : mix(this.F.P.ink, 0x0c3a3c, 0.45), him ? 0.97 : 0.88).fillRoundedRect(-w / 2, -h / 2, w, h, 24).fillTriangle(tail - 13, h / 2 - 2, tail + 13, h / 2 - 2, tail, h / 2 + 17); tx.y = -1;
    const box = this.add.container(x, y, [g, tx]).setDepth(D.say).setScale(0.6).setAlpha(0).setBlendMode(Phaser.BlendModes.NORMAL); this.tweens.add({ targets: box, scale: 1, alpha: 1, duration: 230, ease: 'Back.easeOut' }); const rec = { box, who: id }; this.bubbles.push(rec); if (dur <= 0) return;
    let done = false; const end = () => { if (done || !this.scene.isActive()) return; done = true; if (this.skipSay === skip) this.skipSay = undefined; if (this.bubbles.includes(rec)) { this.bubbles = this.bubbles.filter((b) => b !== rec); this.tweens.add({ targets: box, alpha: 0, scale: 0.9, duration: 160, onComplete: () => box.destroy() }); } then?.(); }, t0 = this.clock, skip = () => { if (this.clock - t0 > 0.45) end(); }; if (then) this.skipSay = skip; this.time.delayedCall(this.ms(dur), end);
  }
  private clearSay(): void { this.bubbles.forEach((b) => b.box.destroy()); this.bubbles = []; }

  // ───────────────────────────── never lost ─────────────────────────────
  private way(): (Move & { t: Thing })[] | null { const m = this.things.filter(this.isMover), w = [...this.walls.map((q) => q.cell), ...this.things.filter((t) => !this.isMover(t)).map((t) => t.cell)]; const at = m.map((t) => t.cell), e = this.glade.lv.exit; return (solve(w, at, this.kc, e, 3, 9000) ?? solveFar(w, at, this.kc, e))?.map((q) => ({ ...q, t: m[q.i] })) ?? null; }
  private help(dt: number): void {
    if (this.st !== 'play') return; this.idle += dt; const g = this.glade;
    if (this.check > 0 && (this.check -= dt) <= 0) { const n = g.type === 'path' ? (this.way()?.length ?? 5) : 0; if (n < this.far) this.idle = 0; if (n === 0 && this.far > 0 && g.type === 'path') { this.sfx('leshy.wonder', { volume: 0.45, pitch: 1.3 }); if (this.visit < 2) this.time.delayedCall(1900, () => { if (this.st === 'play') this.setHint(this.tt('now')); }); } this.far = n; }
    const wait = g.type === 'path' ? (this.visit === 0 && this.gi === 0 ? 2.2 : this.visit === 0 ? 9 : 15) : 14; if (this.idle < wait || this.ghostBusy) return; this.idle = wait - (this.visit === 0 && this.gi === 0 ? 4.5 : 9); this.hintsShown++;
    if (g.type === 'hide' && !this.open) { this.giggle(); return; } if (g.type === 'riddle' && !this.open) { if (!this.rLock) { this.glance(); if (this.hintsShown === 2) this.floatText(this.him!.box.x, this.him!.box.y - 160, this.tt('no.moonlook'), '#c8ffb0', 26); } return; }
    const w = this.way(); if (!w) return;
    if (!w.length) { const p = route((i) => i !== this.kc && !this.free(i), this.kc, g.lv.exit); if (p) this.ghost([...p.map(this.at), this.exitPt()]); return; }
    const m = w[0], t = m.t, d = this.turnD(m.d, this.sign(t.kind)), a = { x: t.x + DX[d] * 65, y: t.y - 30 + DY[d] * 60 }; if (this.visit === 0 && !this.learnt.has('lure')) { this.learnt.add('lure'); this.setHint(this.tt('lure')); } this.ghost([a, a, { x: a.x + DX[d] * 260, y: a.y + DY[d] * 230 }]);
  }
  /** a pale ring shows the very gesture to make */
  private ghost(pts: Pt[]): void { if (pts.length < 2) return; this.ghostBusy = true; const { ring, hand } = this.ghosts, s = { t: 0 }, show = () => { const i = Math.min(pts.length - 2, Math.floor(s.t)), k = s.t - i, x = pts[i].x + (pts[i + 1].x - pts[i].x) * k, y = pts[i].y + (pts[i + 1].y - pts[i].y) * k; ring.setPosition(x, y); hand.setPosition(x, y).setAngle(s.t * 60); }; ring.setDisplaySize(this.r0 * 2.3, this.r0 * 2.3 * KY); show(); this.tweens.add({ targets: [ring, hand], alpha: 0.75, duration: 250 }); this.tweens.add({ targets: s, t: pts.length - 1, duration: 620 * (pts.length - 1), ease: 'Sine.easeInOut', onUpdate: show, onComplete: () => this.tweens.add({ targets: [ring, hand], alpha: 0, duration: 350, onComplete: () => { this.ghostBusy = false; } }) }); }

  // ───────────────────────────── under the roots ─────────────────────────────
  private enterHouse(): void {
    this.st = 'house'; this.bits.forEach((b) => b.destroy()); this.bits = []; this.things = []; this.walls = []; this.wisps = []; this.him?.destroy(); this.clearSay(); this.setFlip(false, true); this.upSnow.emitting = false; this.upSnow.setVisible(false); this.downSnow.forEach((e) => e.setVisible(false)); this.btns.forEach((b) => b.box.setVisible(false)); this.eyes.forEach((e) => { e.k = 0; this.showEyes(e, 0, 0); }); this.prints.forEach((p) => p.im.setVisible(false)); [this.dark, ...this.shade, this.rim, this.cone, this.warm, this.core, this.held, this.gate, this.lamp].forEach((o) => o.setVisible(false)); this.tweens.killTweensOf(this.gate);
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
    const gin = this.btns.find((b) => b.id === 'ginger'), a = ['thanks', this.R() < 0.5 ? 'tease' : 'boo']; if (gin && gin.left > 0) a.push('gift'); else if (this.visit > 0) a.push('tea'); this.him?.set('calm'); const top = Math.min(FLOOR + 170, this.rows.bottom - 40 - (a.length - 1) * 88);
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
  private finish(): void { this.st = 'end'; this.quality = Phaser.Math.Clamp(1 - Math.min(0.42, this.bad) - this.lost * 0.12, 0.2, 1); this.complete({ quality: this.quality }, this.mem); }

  // ───────────────────────────── every frame ─────────────────────────────
  update(_t: number, ms: number): void {
    if (!this.F) return; const dt = Math.min(0.05, ms / 1000) * this.fast; this.clock += dt; this.him?.update(dt);
    if (this.st === 'house' || this.st === 'end') { if (this.lamp.visible) this.lamp.setVisible(false); this.hook(); return; }
    // the light glides after the finger, never jumps: whatever it leaves, it leaves in a clear direction
    const dx = this.Lt.x - this.L.x, dy = this.Lt.y - this.L.y, d = Math.hypot(dx, dy), v = Math.min(d, Math.min(1150, d * 9 + 20) * dt); if (d > 0.5) { this.L.x += (dx / d) * v; this.L.y += (dy / d) * v; } if (this.out > 0) this.out -= dt;
    const want = this.out > 0 ? 26 : this.radTo * (this.flipT > 0 ? 0.88 : 1); this.rad += (want - this.rad) * Math.min(1, dt * (this.st === 'leave' ? 9 : 5)); if (this.flipT > 0 && (this.flipT -= dt) <= 0) this.setFlip(false);
    const r = this.rad * (1 + Math.sin(this.clock * 7.3) * 0.008 + Math.sin(this.clock * 19) * 0.005), S = (r / DARK_R) * DARK; 
    const dw = Math.max(60, S), dh = Math.max(50, S * KY), x0 = this.L.x - dw / 2, y0 = this.L.y - dh / 2, x1 = x0 + dw, y1 = y0 + dh, bar = (i: number, x: number, y: number, w: number, h: number) => this.shade[i].setVisible(w > 0 && h > 0).setPosition(x, y).setDisplaySize(Math.max(1, w), Math.max(1, h)).setTint(this.dark.tintTopLeft); this.dark.setPosition(this.L.x, this.L.y).setDisplaySize(dw, dh); bar(0, this.ox, 0, W, y0); bar(1, this.ox, y1, W, H - y1); bar(2, this.ox, y0, x0 - this.ox, dh); bar(3, x1, y0, this.ox + W - x1, dh); this.rim.setPosition(this.L.x, this.L.y).setDisplaySize(r * 2.42, r * 2.42 * KY); this.warm.setPosition(this.L.x, this.L.y + 10).setDisplaySize(r * 2.5, r * 2.5 * KY); this.core.setPosition(this.L.x, this.L.y + 24).setDisplaySize(r * 2.4, r * 2 * KY);
    this.stepThings(dt); this.hide(dt); this.stepKid(dt); if (this.st === 'house' as string) return;
    // lantern in the hand, its beam reaching for the pool of light
    const k = this.kid, s = k.scaleY, dir = this.rig.scaleX > 0 ? 1 : -1, X = k.x + dir * 72 * s, Y = k.y - 122 * s + this.rig.y * s; this.lamp.setVisible(true).setPosition(X, Y).setDepth(D.beam + 2).setAngle(Math.sin(this.clock * 3) * 4); this.held.setPosition(X, Y + 18).setDisplaySize(210, 210).setAlpha(this.out > 0 ? 0 : 0.42 + Math.sin(this.clock * 9) * 0.03); const bx = this.L.x - X, by = this.L.y - Y - 16, bl = Math.hypot(bx, by); this.cone.setPosition(X, Y + 16).setRotation(Math.atan2(by, bx) - Math.PI / 2).setDisplaySize(Math.max(8, r * 1.5), Math.max(4, bl)).setAlpha(this.out > 0 ? 0 : 0.13 * Math.min(1, bl / 120));
    for (const p of this.prints) if (p.t > 0) { p.t -= dt; p.im.setAlpha(Math.min(1, p.t / 4)); if (p.t <= 0) p.im.setVisible(false); }
    for (const w of this.wisps) this.stepWisp(w, dt); this.stepEyes(dt); this.help(dt);
    const cb = this.btns.find((b) => b.id === 'coat'); if (cb) { cb.ring.clear(); if (this.flipT > 0) cb.ring.lineStyle(6, 0xd0a0ff, 0.95).beginPath().arc(0, 0, 50, -Math.PI / 2, -Math.PI / 2 + (this.flipT / 13) * Math.PI * 2).strokePath(); }
    this.hook();
  }
  private stepWisp(w: Wisp, dt: number): void {
    const p = this.at(w.cell); w.x += (p.x - w.x) * Math.min(1, dt * 4); w.y += (p.y - w.y) * Math.min(1, dt * 4); w.rest += dt; const bob = Math.sin(this.clock * 2.1 + w.cell) * 9; w.glow.setPosition(w.x, w.y - 40).setAlpha(0.5 + Math.sin(this.clock * 3) * 0.08); w.core.setPosition(w.x + Math.sin(this.clock * 1.3) * 14, w.y - 62 + bob);
    if (this.lit(w, 0.8) && w.rest > 0.9) { w.hot += dt; if (w.hot > 0.3) { w.hot = 0; w.rest = 0; const dx = (w.x - this.L.x) / 129, dy = (w.y - this.L.y) / this.rs, a: Dir = dx > 0 ? 0 : 2, b: Dir = dy > 0 ? 1 : 3, o = Math.abs(dx) > Math.abs(dy) ? [a, b] : [b, a], to = [...o, (o[0] + 2) % 4].map((d) => step(w.cell, d as Dir)).find((c) => c >= 0); if (to !== undefined) { w.cell = to; this.sfx('leshy.mush', { pitch: 2.2, volume: 0.4, pan: this.pan(w.x) }); } } } else w.hot = Math.max(0, w.hot - dt);
  }
  /** pairs of eyes in the dark. Look closer: fireflies */
  private stepEyes(dt: number): void {
    for (const e of this.eyes) {
      e.t -= dt; if (!e.on && e.t <= 0 && this.st === 'play') { const x = this.ox + 40 + this.R() * (W - 80), y = this.T - 60 + this.R() * this.rs * 4; if (Math.hypot(x - this.L.x, y - this.L.y) > this.rad * 1.5 && !this.things.some((q) => Math.abs(q.x - x) < 70 && Math.abs(q.y - 50 - y) < 70)) { e.on = true; e.x = x; e.y = y; e.t = 5 + this.R() * 5; } else e.t = 0.4; }
      if (e.on && Math.hypot(e.x - this.L.x, e.y - this.L.y) < this.rad * 0.95) { e.on = false; e.k = 0; e.t = 5 + this.R() * 6; for (const s of [-1, 1]) { const f = this.add.image(e.x + s * 13, e.y, 'leshy.eye').setBlendMode('ADD').setDepth(D.glow + 2).setScale(0.45); this.tweens.add({ targets: f, x: f.x + s * (60 + this.R() * 90), duration: 1700, ease: 'Sine.easeOut' }); this.tweens.add({ targets: f, y: f.y - 90 - this.R() * 80, alpha: 0, scale: 0.15, duration: 1700, ease: 'Sine.easeInOut', onComplete: () => f.destroy() }); } this.sfx('leshy.mush', { pitch: 3, volume: 0.2, pan: this.pan(e.x) }); } else if (e.on && e.t <= 0) { e.on = false; e.t = 3 + this.R() * 6; }
      e.k += ((e.on ? 1 : 0) - e.k) * Math.min(1, dt * 7); this.showEyes(e, e.x, e.y);
    }
  }

  private hook(): void {
    const me = this; (window as unknown as { __leshy?: unknown }).__leshy = { get state() { return me.st; }, get glade() { return me.gi; }, get type() { return me.st === 'house' || me.st === 'end' ? '' : me.glade.type; }, get zone() { return me.glade.zone; }, H, KY, R: this.r0, get light() { return { x: me.L.x - me.ox, y: me.L.y, r: me.rad }; }, get kid() { return { x: me.kid.x - me.ox, y: me.kid.y, cell: me.kc }; }, get open() { return me.open; }, get ready() { return me.st === 'play' && !me.rLock && !me.him?.box.getData('busy'); },
      get exit() { const e = me.exitPt(); return { x: e.x - me.ox, y: e.y }; }, at: (c: number) => { const p = me.at(c); return { x: p.x - me.ox, y: p.y }; }, get things() { return me.things.map((t) => ({ kind: t.hare ? 'hare' : t.kind, cell: t.cell, x: t.x - me.ox, y: t.y, on: t.on, him: !!t.leshy, moving: !!t.walk, up: t.up })); }, get item() { return me.item ? { id: me.item.id, x: me.item.x - me.ox, y: me.item.y } : null; },
      /** next useful thing to do: lure tree i so that the light leaves towards d, or walk */
      get next() { if (me.st !== 'play') return null; const w = me.way(); if (!w) return null; if (!w.length) return { walk: route((i) => i !== me.kc && !me.free(i), me.kc, me.glade.lv.exit) }; const t = w[0].t, d = me.turnD(w[0].d, me.sign(t.kind)); return { lure: { x: t.x - me.ox, y: t.y - 30 }, dx: DX[d], dy: DY[d], left: w.length, kind: t.kind }; },
      get riddle() { return me.glade.type === 'riddle' && !me.rLock && !me.open ? me.riddles[me.rq] : ''; }, get him() { return me.him ? { x: me.him.box.x - me.ox, y: me.him.box.y } : null; }, moon: this.F.orb, get choices() { return me.choices.map((c) => ({ id: c.id, x: c.x, y: c.y })); }, get tools() { return me.btns.map((b) => ({ id: b.id, x: b.x, y: b.y, left: b.left })); }, get steps() { return me.steps; }, get flipped() { return me.flipped; }, get reversed() { return me.reversed; }, get got() { return me.got; }, get memory() { return me.mem; }, get quality() { return me.quality; }, get done() { return me.st === 'end'; }, get tells() { return me.tells; }, get wrongs() { return me.wrongs; },
      /** finger position that puts the light on (x, y) */
      finger: (x: number, y: number) => { let p = y + 122; if (p > H - 250) { const k = 122 / 238; p = (y + (H - 12) * k) / (1 + k); } const fx = x < 90 ? 90 - (90 - x) / 2.4 : x > W - 90 ? W - 90 + (x - W + 90) / 2.4 : x; return { x: Phaser.Math.Clamp(fx, 3, W - 3), y: Math.min(H - 6, p) }; } };
  }
}
