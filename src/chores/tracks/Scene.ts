import Phaser from 'phaser';
import { ChoreScene } from '../../core/ChoreScene';
import { phase } from '../../core/clock';
import { applyCinematicLook } from '../../core/look';
import { store } from '../../core/save';
import { FONT_TITLE, FONT_UI, H, W } from '../../core/style';
import { addForest, addGlow, glassLabel, lightKid, mix, rng, shedSnow, type Forest } from '../../forest';
import { canvas } from '../../forest/paint';
import { createKid, preloadKid, type Kid } from '../../kid';
import { bakeAnimal, freeAnimals, portrait, Rig, type Pose, type SpeciesId } from './animals';
import { bakeArt, FORE, freeArt, pencil, printFrame, STAGE, type PrintId } from './art';
import { MOMENTS, PAGE_TOTAL, PAGES, pagesDone, readBook, type Book } from './book';
import { calm, gallop, lerpPose, showFront, showPose, SHOWS, tell, watch } from './clips';
import { buzz, registerTracksSfx } from './sfx';

type Img = Phaser.GameObjects.Image;
type Quarry = Exclude<SpeciesId, 'grouse'>;
type St = 'track' | 'walk' | 'stealth' | 'flee' | 'show' | 'page' | 'end';
type Night = 'calm' | 'frost' | 'snow' | 'moon';
interface Pt { x: number; y: number }
interface Print { x: number; y: number; hol: Img; rim: Img; fresh: number; own?: boolean }
interface Clue { x: number; y: number; im: Img; text: string; found: boolean; story?: boolean }
interface Chip { sp: SpeciesId; x: number; y: number; box: Phaser.GameObjects.Container; out: boolean }
interface Cover { x: number; y: number; im: Img; r: number }
interface Result { sp: Quarry; read: number; close: number; moment: number; fled: boolean; sketches: { key: string; id: string; stars: number }[]; steps: number }
/** senses 0..1.5, calm / watch times (s), half angle of sight, closest comfortable distance */
interface Nature { ear: number; eye: number; nose: number; calm: [number, number]; watch: [number, number]; half: number; size: number; stage: number; run: number; clues: string[] }

const D2 = Math.PI / 180;
const NATURE: Record<Quarry, Nature> = {
  hare: { ear: 1.35, eye: 0.75, nose: 0.5, calm: [2.0, 3.6], watch: [1.0, 1.9], half: 36 * D2, size: 0.52, stage: 1.55, run: 620, clues: ['twigs', 'nuts'] },
  fox: { ear: 1.15, eye: 0.9, nose: 0.9, calm: [2.1, 3.9], watch: [1.1, 2.0], half: 30 * D2, size: 0.52, stage: 1.3, run: 520, clues: ['hole', 'tuftred'] },
  squirrel: { ear: 0.7, eye: 1.25, nose: 0.3, calm: [1.7, 3.0], watch: [0.9, 1.8], half: 40 * D2, size: 0.5, stage: 1.6, run: 560, clues: ['cone', 'hole'] },
  elk: { ear: 0.9, eye: 0.6, nose: 1.4, calm: [2.6, 4.4], watch: [1.4, 2.4], half: 32 * D2, size: 0.5, stage: 0.92, run: 420, clues: ['bark', 'nuts'] },
  lynx: { ear: 1.0, eye: 1.4, nose: 0.4, calm: [2.0, 3.4], watch: [1.4, 2.6], half: 28 * D2, size: 0.52, stage: 1.25, run: 580, clues: ['claws', 'tuft'] },
  wolf: { ear: 1.1, eye: 0.9, nose: 1.25, calm: [2.1, 3.6], watch: [1.2, 2.2], half: 30 * D2, size: 0.52, stage: 1.12, run: 540, clues: ['tuftgrey', 'dig'] },
  badger: { ear: 0.9, eye: 0.45, nose: 1.3, calm: [2.4, 4.4], watch: [1.0, 1.8], half: 34 * D2, size: 0.52, stage: 1.3, run: 330, clues: ['dig', 'claws'] },
  leshy: { ear: 0, eye: 0, nose: 0, calm: [99, 99], watch: [1, 1], half: 0.3, size: 0.6, stage: 1.75, run: 260, clues: ['cone', 'twigs'] },
};
/** stride along the trail, half track width, print scale */
const GAIT: Record<string, [number, number, number]> = { hare: [138, 0, 1], squirrel: [92, 0, 1], fox: [56, 1, 1], wolf: [82, 2, 1.02], elk: [96, 12, 1.15], lynx: [74, 9, 1.02], badger: [60, 15, 0.98], grouse: [38, 3, 0.9], leshy: [104, 21, 1.25] };
const SPAN = 1300;
const TIER = [640, 420, 240], TOUCH = 135;
const DEP = { print: 2, wedge: 3, ring: 4, crust: 1, dark: 400, fear: 420, ui: 1995, stage: 800, page: 2400 } as const;
const COMMON: Quarry[] = ['hare', 'fox', 'squirrel', 'elk'], RARE: [Quarry, number][] = [['lynx', 0.16], ['wolf', 0.18], ['badger', 0.15], ['leshy', 0.07]];
const INK = '#3a2c3e';

/**
 * «ЧЬИ СЛЕДЫ?» Three trails a night, each: READ the prints by raking lantern light (fork / crossing / old trail / a hare's side leap) →
 * CREEP up: hold = creep, let go = lift two boughs and be a fir tree; the animal really sees (wedge with shadows behind the firs), hears (rings
 * from your steps) and smells (puffs carried by the wind) → choose when to stop pressing your luck → the close-up: 1–3 sheets of paper, tap to
 * catch the moment. Everything lands in the notebook (book.ts).
 * URL: trkSeq=fox,hare,leshy (quarry, also the number of trails) · trkNight=calm|frost|snow|moon · trkSeed=5 · trkFast=1 (gentle senses, quick walks)
 * · trkAntler=1 · trkGrouse=1. Hook: window.__tracks.
 */
export default class TracksScene extends ChoreScene {
  private F!: Forest; private kid!: Kid; private kidRig!: Phaser.GameObjects.Container; private shadow!: { sync(d?: number): void };
  private R: () => number = Math.random; private fast = false; private st: St = 'walk'; private level = 0; private night: Night = 'calm'; private data_!: Book;
  private seq: Quarry[] = []; private qi = 0; private sec = 0; private T = 0; private B = 0; private ky = 1; private ox = 0;
  private field: Phaser.GameObjects.GameObject[] = []; private prints: Print[] = []; private pool: Print[] = []; private own: Print[] = []; private ownI = 0; private stepD = 0; private stepSide = 1;
  private holding = false; private finger: Pt = { x: 0, y: 0 }; private speed = 0; private froze = 0; private clock = 0;
  private lampX = 0; private lampY = 0; private lamp!: Img; private lampHalo!: Img; private lampPool!: Img; private lampWarm!: Img; private dark!: Img; private boughs!: Img; private lampOn = 1; private treeK = 0; private treeS = 1; private hintN = 0;
  // tracking
  private exits: { x: number; ok: boolean; why: 'old' | 'other'; sp?: SpeciesId; closed: boolean; glow: Img }[] = []; private clues: Clue[] = []; private chips: Chip[] = []; private guessed: '' | 'right' | 'wrong' = ''; private wrongs = 0; private clueN = 0; private early = 1; private loupe!: Phaser.GameObjects.Container; private loupeIm!: Img; private loupeKey = ''; private trailPts: Pt[] = [];
  // stealth
  private an?: Rig; private a: Pt = { x: 0, y: 0 }; private covers: Cover[] = []; private crusts: { x: number; y: number; rx: number; ry: number }[] = []; private twigs: { x: number; y: number; im: Img; done: boolean }[] = []; private mound?: { x: number; y: number; im: Img };
  private mode: 'calm' | 'tell' | 'watch' = 'calm'; private modeT = 0; private modeEnd = 2; private aim = Math.PI / 2; private aim0 = Math.PI / 2; private fear = 0; private seen = false; private cause = ''; private causeT = 0; private peakFear = 0; private wind = 1; private windPow = 0.6; private gustT = 0; private gustIn = 8; private gustWarn = false; private puffT = 0; private heartT = 0; private tier = 0; private knows = false; private finchDone = false; private pose: Pose = {}; private hidden = false;
  private puffs: { im: Img; x: number; y: number; t: number; hot: boolean }[] = []; private rings: { im: Img; t: number; r: number; x: number; y: number }[] = [];
  private wedge!: Phaser.GameObjects.Graphics; private zone!: Phaser.GameObjects.Graphics; private fearG!: Phaser.GameObjects.Graphics; private fearIm!: Img; private btn!: Phaser.GameObjects.Container; private btnG!: Phaser.GameObjects.Graphics; private pens: Img[] = []; private gustFx!: Phaser.GameObjects.Particles.ParticleEmitter; private danger!: Img;
  private grouse?: { rig: Rig; t: number; got: boolean; x: number; y: number }; private slow = 1; private fleeDir = 1; private grouseDone = false;
  // close-up
  private stage: Phaser.GameObjects.GameObject[] = []; private showT = 0; private sheets = 0; private shots: Result['sketches'] = []; private evI = 0; private slots: Pt[] = []; private slotS = 1; private freezeT = 0; private extra: Record<string, Img | undefined> = {}; private antler = false; private skN = 0; private ending = false; private flash!: Phaser.GameObjects.Rectangle;
  private results: Result[] = []; private noteBox?: Phaser.GameObjects.Container; private bookBtn!: Phaser.GameObjects.Container; private bookTxt!: Phaser.GameObjects.Text; private overlay?: Phaser.GameObjects.Container; private tut = new Set<string>(); private onTap?: () => void; private paused = false; private steps = 0; private q01?: number; private lampK = 1;

  constructor() { super('tracks'); }
  preload(): void { preloadKid(this); }

  protected build(): void {
    registerTracksSfx();
    const q = new URLSearchParams(location.search), rec = store.chore('tracks');
    Object.assign(this, { st: 'walk', qi: 0, sec: 0, field: [], prints: [], pool: [], own: [], ownI: 0, stepD: 0, holding: false, speed: 0, froze: 0, clock: 0, exits: [], clues: [], chips: [], covers: [], crusts: [], twigs: [], mound: undefined, an: undefined, puffs: [], rings: [], pens: [], stage: [], shots: [], extra: {}, results: [], noteBox: undefined, overlay: undefined, tut: new Set(), onTap: undefined, paused: false, grouse: undefined, slow: 1, finchDone: false, skN: 0, grouseDone: false, lampOn: 1, treeK: 0, loupeKey: '', ending: false, tier: 0, fear: 0, gustT: 0, q01: undefined, lampK: 1 });
    this.fast = q.get('trkFast') === '1'; const seed = Number(q.get('trkSeed')); this.R = q.has('trkSeed') ? rng(seed * 7919 + 3) : Math.random;
    this.level = Math.min(6, rec.timesDone); this.data_ = readBook(rec.state);
    const nights: Night[] = ['calm', 'frost', 'snow', 'moon'], nq = q.get('trkNight') as Night;
    this.night = nights.includes(nq) ? nq : this.level === 0 ? 'calm' : nights[Math.floor(this.R() * 4)];
    const forced = (q.get('trkSeq') ?? '').split(',').filter((s): s is Quarry => s in NATURE);
    this.seq = forced.length ? forced : this.pickSeq();

    const G = Math.round(Math.max(330, H * 0.36)); this.T = G + 74; this.B = this.rows.bottom - 178; this.ky = SPAN / (this.B - this.T);
    const time = phase() === 'night' || phase() === 'dawn' ? 'night' : 'dusk'; // winter dusk comes early
    const clear = [0, 1, 2].flatMap((s) => [0.16, 0.5, 0.84].map((u) => ({ x: s * W + u * W, w: 88 })));
    this.F = addForest(this, { id: 'tracks', seed: 23 + Math.floor(this.R() * 3), width: W * 3, ground: G, density: 1.35, clearings: clear, time, orb: this.night === 'moon' ? { x: 0.6, y: 0.17 } : { x: 0.7, y: 0.15 }, snowfall: this.night === 'snow' ? 3 : this.night === 'frost' ? 0.35 : 1, frame: true });
    const P = this.F.P; bakeArt(this, P);
    this.events.once('shutdown', () => { freeAnimals(this); freeArt(this); });
    if (this.night === 'moon') this.add.image(this.F.orb.x, this.F.orb.y, 'glow').setDisplaySize(620, 620).setTint(P.halo).setBlendMode('ADD').setAlpha(0.5).setScrollFactor(0).setDepth(-997);

    for (let i = 0; i < 230; i++) this.pool.push(this.newPrint());
    for (let i = 0; i < 46; i++) { const p = this.newPrint(); p.own = true; this.own.push(p); }
    this.wedge = this.add.graphics().setDepth(DEP.wedge); this.zone = this.add.graphics().setDepth(DEP.wedge); this.fearG = this.add.graphics().setDepth(DEP.fear);
    this.fearIm = this.add.image(0, 0, 'tracks.sense', 'eye').setDepth(DEP.fear + 1).setScale(0.62).setVisible(false);
    for (let i = 0; i < 14; i++) this.rings.push({ im: this.add.image(0, 0, 'tracks.ring').setDepth(DEP.ring).setVisible(false), t: 9, r: 0, x: 0, y: 0 });
    for (let i = 0; i < 12; i++) this.puffs.push({ im: this.add.image(0, 0, 'bokeh').setDepth(300).setVisible(false), x: 0, y: 0, t: 9, hot: false });
    this.gustFx = this.add.particles(0, 0, 'look.streak', { x: { min: -80, max: W + 80 }, y: { min: G - 180, max: H }, speedX: { min: 900, max: 1500 }, speedY: { min: -20, max: 60 }, scaleX: { min: 1, max: 2.2 }, scaleY: { min: 0.4, max: 0.9 }, rotate: 90, alpha: { start: 0.55, end: 0 }, lifespan: 620, frequency: 16, tint: P.snowLit, emitting: false }).setScrollFactor(0).setDepth(405);
    this.dark = this.add.image(0, 0, 'tracks.dark').setDisplaySize(4000, 3400).setDepth(DEP.dark).setAlpha(0);
    this.danger = this.add.image(W / 2, H / 2, 'look.vignette').setDisplaySize(W, H).setTint(0xb8301c).setAlpha(0).setScrollFactor(0).setDepth(DEP.dark + 10);

    // the kid: lantern in one hand, two fir boughs ready in the other
    const s = 0.4, kid = createKid(this, W / 2, H + 180, { scale: s }); this.kid = kid; this.kidRig = kid.list[1] as Phaser.GameObjects.Container; this.shadow = lightKid(this, P, kid);
    { const cd = this.textures.get('tracks.fir1').customData as { cx: number; cy: number }; this.boughs = this.add.image(0, 34, 'tracks.fir1').setOrigin(cd.cx, cd.cy).setVisible(false); this.treeS = 325 / (this.boughs.height * cd.cy); kid.add(this.boughs); }
    this.lampPool = addGlow(this, 0, 0, 250, 0xff9438, 0.42, 3); this.tweens.killTweensOf(this.lampPool); this.lampPool.setDisplaySize(560, 330);
    this.lampWarm = this.add.image(0, 0, 'look.bloom').setDisplaySize(760, 460).setTint(0xffa65c).setDepth(1.2);
    this.lamp = this.add.image(0, 0, 'tracks.lantern').setOrigin(0.5, 0.06).setScale(0.52); this.lampHalo = addGlow(this, 0, 0, 74, 0xffb050, 0.8, 200); this.tweens.killTweensOf(this.lampHalo);

    this.buildHud(P);
    applyCinematicLook(this, { phase: P.phase, grain: 0.1, vignette: 1.15 });
    this.flash = this.add.rectangle(W / 2, H / 2, W, H, 0xfffaf0).setScrollFactor(0).setDepth(1990).setAlpha(0);
    const me = this as unknown as { hintBox: Phaser.GameObjects.Container; backPill?: Phaser.GameObjects.Container }; me.hintBox.setScrollFactor(0, 0, true);
    this.time.delayedCall(0, () => me.backPill?.setScrollFactor(0, 0, true));

    this.input.on('pointerdown', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => this.down(p, over));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => { if (this.holding) this.finger = { x: p.x, y: p.y }; });
    const up = () => { this.holding = false; }; this.input.on('pointerup', up); this.input.on('pointerupoutside', up); this.input.on('gameout', up);
    this.setupTrack(); this.enterField(() => { this.st = 'track'; });
    if (this.level > 0 || this.night !== 'calm') this.time.delayedCall(500, () => this.note(this.tt('n.' + this.night), 2600));
  }

  private pickSeq(): Quarry[] {
    if (this.level === 0) return ['fox', 'hare', 'squirrel'];
    const need = (s: Quarry) => MOMENTS[s].filter((m) => !this.data_.sk[`${s}.${m}`]).length, bag = [...COMMON], out: Quarry[] = [];
    for (let i = 0; i < 2; i++) { const w = bag.map((b) => 1 + need(b)); let r = this.R() * w.reduce((a, b) => a + b, 0), k = 0; while (k < bag.length - 1 && (r -= w[k]) > 0) k++; out.push(bag.splice(k, 1)[0]); }
    // the third trail is where the rare ones walk
    let r = this.R(), third: Quarry | undefined; for (const [s, c] of RARE) { const k = c * (need(s) ? 1.35 : 0.8) + (s === 'leshy' && need(s) && this.level >= 4 ? 0.2 : 0); if (r < k) { third = s; break; } r -= k; }
    out.push(third ?? bag[Math.floor(this.R() * bag.length)]); return out;
  }
  private rnd(a: number, b: number): number { return a + this.R() * (b - a); }
  private uv(u: number, v: number): Pt { return { x: this.ox + 50 + u * (W - 100), y: this.T + v * (this.B - this.T) }; }
  private sc(y: number): number { return Phaser.Math.Clamp(Phaser.Math.Linear(0.66, 1.06, (y - this.T) / (this.B - this.T)), 0.5, 1.12); }
  private dist(a: Pt, b: Pt): number { return Math.hypot(a.x - b.x, (a.y - b.y) * this.ky); }
  private get q(): Quarry { return this.seq[this.qi]; }
  private depthAt(y: number): number { return 10 + y * 0.1; }
  private keep<T extends Phaser.GameObjects.GameObject>(o: T): T { this.field.push(o); return o; }

  // ───────────────────────────── HUD ─────────────────────────────
  private buildHud(P: Forest['P']): void {
    const y = this.rows.top + 38; this.bookTxt = this.add.text(18, 0, '', { fontFamily: FONT_UI, fontSize: '28px', fontStyle: 'bold', color: '#fff4e2' }).setOrigin(0.5);
    const g = this.add.graphics(); g.fillStyle(mix(P.ink, P.snowDeep, 0.22), 0.7).fillRoundedRect(-76, -38, 152, 76, 38);
    this.bookBtn = this.add.container(this.rows.right - 76, y, [g, this.add.image(-44, 0, 'tracks.sense', 'pen').setScale(0.6).setTint(0xffd98a), this.bookTxt]).setDepth(2000).setScrollFactor(0, 0, true).setSize(170, 92).setInteractive({ useHandCursor: true });
    this.bookBtn.on('pointerup', () => { if (this.st === 'track' && !this.overlay) this.openBook(); }); this.refreshBook();
    // magnifier: the print under the lantern, big
    const lg = this.add.graphics(); lg.fillStyle(0x1d2333, 0.55).fillCircle(0, 0, 66).fillStyle(mix(P.snow, P.snowLit, 0.4), 1).fillCircle(0, 0, 58).lineStyle(6, 0xd9a55a, 1).strokeCircle(0, 0, 59); lg.lineStyle(13, 0x7a4a2c, 1).lineBetween(-44, 44, -70, 72);
    this.loupeIm = this.add.image(0, 0, 'tracks.big', 'fox').setTint(P.snowDeep); this.loupe = this.add.container(W - 84, this.rows.top + 292, [lg, this.loupeIm]).setDepth(DEP.ui).setScrollFactor(0, 0, true).setAlpha(0);
    // draw button
    this.btnG = this.add.graphics(); const txt = this.add.text(-14, -16, this.tt('draw'), { fontFamily: FONT_UI, fontSize: '33px', fontStyle: 'bold', color: '#fff4e2' }).setOrigin(0.5);
    this.pens = [0, 1, 2].map((i) => this.add.image(-46 + i * 46, 26, 'tracks.sense', 'pen').setScale(0.58));
    this.btn = this.add.container(W / 2, this.rows.bottom - 56, [this.btnG, txt, ...this.pens]).setDepth(2000).setScrollFactor(0, 0, true).setSize(330, 124).setInteractive({ useHandCursor: true }).setAlpha(0).setVisible(false);
    txt.setX(0); this.btn.on('pointerdown', () => { if (this.st === 'stealth' && this.tier > 0 && !this.grouse) this.startShow(); });
    this.drawBtn();
  }
  private drawBtn(): void { const g = this.btnG; g.clear().fillStyle(mix(this.F.P.ink, 0x7a4a18, 0.35), 0.88).fillRoundedRect(-160, -56, 320, 112, 46).lineStyle(4, 0xffb45a, 0.35 + this.tier * 0.2).strokeRoundedRect(-160, -56, 320, 112, 46); this.pens.forEach((p, i) => p.setTint(i < this.tier ? 0xffd66a : 0x5a6488).setAlpha(i < this.tier ? 1 : 0.6)); }
  private refreshBook(): void { this.bookTxt.setText(`${pagesDone(this.data_)}/${PAGE_TOTAL}`); }
  /** a strip of paper with a pencilled remark */
  private note(text: string, ms = 2400, tone: 'plain' | 'good' | 'bad' = 'plain'): void {
    this.noteBox?.destroy(); const t = this.add.text(0, 0, text, { fontFamily: FONT_TITLE, fontSize: '37px', color: tone === 'good' ? '#2f6b4f' : tone === 'bad' ? '#9a3a3a' : INK, align: 'center', wordWrap: { width: 560 }, lineSpacing: -6 }).setOrigin(0.5), w = t.width + 60, h = t.height + 26, g = this.add.graphics();
    g.fillStyle(0x0c1230, 0.28).fillRoundedRect(-w / 2 + 4, -h / 2 + 7, w, h, 12).fillStyle(0xf6ecd8, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 12).fillStyle(0xd8b98a, 0.75).fillRect(-34, -h / 2 - 9, 68, 20);
    const y = this.rows.bottom - 170 - h / 2, c = this.noteBox = this.add.container(W / 2, y + 30, [g, t]).setDepth(DEP.ui).setScrollFactor(0).setAngle(this.R() * 2.4 - 1.2).setAlpha(0);
    this.tweens.add({ targets: c, alpha: 1, y, duration: 240, ease: 'Back.easeOut' }); this.tweens.add({ targets: c, alpha: 0, y: y - 16, delay: ms, duration: 260, onComplete: () => { c.destroy(); if (this.noteBox === c) this.noteBox = undefined; } }); this.sfx('paper', { volume: 0.3 });
  }
  private teach(key: string): void { if (this.tut.has(key)) return; this.tut.add(key); this.say(key, key === 'freeze' || key === 'crust' ? 2000 : key === 'follow' ? 7000 : 3200); }
  /** a hint that leaves by itself */
  private say(key: string, ms: number): void { this.setHint(this.tt(key)); const n = ++this.hintN; this.time.delayedCall(ms, () => { if (n === this.hintN) this.setHint(''); }); }

  // ───────────────────────────── input ─────────────────────────────
  private down(p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]): void {
    if (this.overlay || this.paused) return;
    if (this.onTap) { const f = this.onTap; this.onTap = undefined; f(); return; }
    if (this.grouse && !this.grouse.got) { this.catchGrouse(); return; }
    if (this.st === 'show') { if (!over.length) this.snap(); return; }
    if (over.length) return;
    this.holding = true; this.finger = { x: p.x, y: p.y };
  }

  // ───────────────────────────── field: shared ─────────────────────────────
  private newPrint(): Print { const mk = () => this.add.image(0, 0, 'tracks.prints', 'fox.0.0').setVisible(false).setDepth(DEP.print); const rim = mk(), hol = mk(); return { x: 0, y: 0, hol, rim, fresh: 1 }; }
  private setPrint(p: Print, kind: PrintId, x: number, y: number, ang: number, fresh: number, k: number): void {
    const f = printFrame(kind, ang, fresh < 0.6), s = this.sc(y) * k * 0.86; p.x = x; p.y = y; p.fresh = fresh; p.hol.setFrame(f).setPosition(x, y).setScale(s).setVisible(true).setTint(mix(this.F.P.snowDeep, this.F.P.ink, 0.35)); p.rim.setFrame(f).setPosition(x, y).setScale(s).setVisible(true).setTint(this.F.P.snowLit);
  }
  private clearField(): void {
    this.field.forEach((o) => { this.tweens.killTweensOf(o); o.destroy(); }); this.field = []; for (const p of this.prints) { p.hol.setVisible(false); p.rim.setVisible(false); this.pool.push(p); } this.prints = []; for (const p of this.own) { p.hol.setVisible(false); p.rim.setVisible(false); }
    this.exits = []; this.clues = []; this.chips = []; this.covers = []; this.crusts = []; this.twigs = []; this.mound = undefined; this.an?.destroy(); this.an = undefined; this.wedge.clear(); this.zone.clear(); this.fearG.clear(); this.fearIm.setVisible(false); this.rings.forEach((r) => { r.t = 9; r.im.setVisible(false); }); this.puffs.forEach((r) => { r.t = 9; r.im.setVisible(false); });
  }
  /** Lay a trail through uv points. gaps = [from, to] fractions without prints. */
  private trail(kind: SpeciesId, pts: [number, number][], fresh: number, gaps: [number, number][] = []): Pt[] {
    const P = pts.map(([u, v]) => this.uv(u, v)), curve = new Phaser.Curves.Spline(P.map((p) => new Phaser.Math.Vector2(p.x, p.y))), [stride, half, k] = GAIT[kind], L = curve.getLength(), out: Pt[] = []; let d = 10, side = 1;
    while (d < L) {
      const t = d / L, p = curve.getPointAt(t), n = curve.getPointAt(Math.min(1, t + 0.012)), pr = curve.getPointAt(Math.max(0, t - 0.012)), a = Math.atan2((n.y - pr.y) / FORE, n.x - pr.x), s = this.sc(p.y);
      if (!gaps.some(([g0, g1]) => t > g0 && t < g1)) { const o = half * side * s, kid: PrintId = kind === 'leshy' ? (side > 0 ? 'leshyR' : 'leshyL') : kind, pp = this.pool.pop(); if (pp) { this.setPrint(pp, kid, p.x - Math.sin(a) * o + this.rnd(-1.5, 1.5), p.y + Math.cos(a) * o * FORE + this.rnd(-1, 1), a + this.rnd(-0.06, 0.06), fresh, k); this.prints.push(pp); } }
      out.push({ x: p.x, y: p.y }); d += stride * s * (0.55 + 0.45 * Math.abs(Math.cos(a)) + 0.0) * (1 + (this.R() - 0.5) * 0.08); side = -side;
    }
    return out;
  }
  private fir(u: number, v: number, k = 1): Cover {
    const p = this.uv(u, v), i = Math.floor(this.R() * 3), key = 'tracks.fir' + i, cd = this.textures.get(key).customData as { cx: number; cy: number }, s = this.sc(p.y) * k, im = this.keep(this.add.image(p.x, p.y, key).setOrigin(cd.cx, cd.cy).setScale(s).setDepth(this.depthAt(p.y)).setFlipX(this.R() < 0.5)); if (im.flipX) im.setOrigin(1 - cd.cx, cd.cy);
    return { x: p.x, y: p.y, im, r: 52 * k };
  }
  private enterField(done: () => void): void {
    const s = this.uv(0.5, 0.97); this.kid.setPosition(s.x, H + 170).setVisible(true).setAlpha(1).setScale(0.4 * 1.12); this.lampX = s.x; this.lampY = s.y;
    this.tweens.add({ targets: this.kid, y: s.y, duration: this.fast ? 300 : 900, ease: 'Sine.easeOut', onUpdate: () => this.walkAnim(0.016, 260), onComplete: done });
  }
  private walkAnim(dt: number, v: number): void {
    const r = this.kidRig, L = r.list as Phaser.GameObjects.Container[]; this.stepD += v * dt; const ph = (this.stepD / 46) * Math.PI, k = Math.min(1, v / 200);
    r.y = -Math.abs(Math.sin(ph)) * (5 + 8 * k); r.angle = Math.sin(ph) * (2.4 + k); L[0].angle = Math.sin(ph) * (10 + 8 * k); L[1].angle = -Math.sin(ph) * (10 + 8 * k);
  }
  private restAnim(): void { const r = this.kidRig, L = r.list as Phaser.GameObjects.Container[]; r.y *= 0.7; r.angle *= 0.7; L[0].angle *= 0.7; L[1].angle *= 0.7; }
  private ownPrint(): void {
    const p = this.own[this.ownI++ % this.own.length], a = Math.atan2((this.finger.y - this.kid.y) / FORE, this.finger.x + this.cameras.main.scrollX - this.kid.x), s = this.sc(this.kid.y); this.stepSide = -this.stepSide;
    this.setPrint(p, 'boot', this.kid.x - Math.sin(a) * 11 * this.stepSide * s, this.kid.y + 4 + Math.cos(a) * 11 * this.stepSide * s * FORE, a, 1, 0.92);
  }
  /** finger → movement. Returns metric speed. */
  private moveKid(dt: number, max: number, creepy: boolean): number {
    const kid = this.kid, tx = this.finger.x + this.cameras.main.scrollX, ty = this.finger.y, d = this.dist({ x: tx, y: ty }, kid); let v = 0;
    if (this.holding && d > 26) { const far = Phaser.Math.Clamp((d - 60) / 420, 0, 1); v = creepy ? Phaser.Math.Linear(70, max, Math.pow(far, 1.15)) : Phaser.Math.Linear(170, max, far); }
    this.speed += (v - this.speed) * Math.min(1, dt * (v > this.speed ? 9 : 22)); if (this.speed < 6) this.speed = 0;
    if (v > 0) {
      const a = Math.atan2((ty - kid.y) * this.ky, tx - kid.x), st = Math.min(d, this.speed * dt), before = Math.floor(this.stepD / 46);
      kid.x = Phaser.Math.Clamp(kid.x + Math.cos(a) * st, this.ox + 44, this.ox + W - 44); kid.y = Phaser.Math.Clamp(kid.y + (Math.sin(a) * st) / this.ky, this.T - 18, this.B + 40);
      if (Math.abs(tx - kid.x) > 24) kid.lookAt(tx); this.walkAnim(dt, this.speed); if (Math.floor(this.stepD / 46) !== before) { this.ownPrint(); this.onStep(); }
    } else this.restAnim();
    kid.setScale(0.4 * this.sc(kid.y)).setDepth(this.depthAt(kid.y)); return this.speed;
  }

  // ───────────────────────────── 1. reading the trail ─────────────────────────────
  private setupTrack(): void {
    this.ox = this.sec * W; this.clearField(); freeAnimals(this, []); const sp = this.q, first = this.level === 0 && this.qi === 0, R = this.R;
    this.guessed = ''; this.wrongs = 0; this.clueN = 0; this.early = 1; this.knows = false; this.loupeKey = '';
    const U = [0.12, 0.5, 0.88], order = [0, 1, 2]; for (let i = 2; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    const [e, w1, w2] = order, fade = this.night === 'snow' ? 0.8 : 1, others = (['hare', 'fox', 'squirrel', 'elk', 'wolf', 'badger', 'lynx', 'grouse'] as SpeciesId[]).filter((o) => o !== sp), other = sp === 'hare' ? (R() < 0.5 ? 'fox' : 'squirrel') : sp === 'fox' ? (R() < 0.5 ? 'wolf' : 'hare') : others[Math.floor(R() * others.length)];
    const side = R() < 0.5 ? 0 : 1, mir = (u: number) => (side ? 1 - u : u), exits: Record<number, { ok: boolean; why: 'old' | 'other'; sp?: SpeciesId }> = { [e]: { ok: true, why: 'old' }, [w1]: { ok: false, why: 'other', sp: other }, [w2]: { ok: false, why: 'old' } };
    const clueAt: [number, number][] = []; let story: [number, number] | undefined;
    const kind = sp === 'leshy' ? 'leshy' : first ? 'cross' : sp === 'hare' ? (this.level === 0 || R() < 0.65 ? 'leap' : 'meet') : sp === 'squirrel' ? 'trees' : sp === 'fox' && R() < 0.4 ? 'meet' : R() < 0.5 ? 'fresh' : 'cross';
    if (kind === 'cross') {
      this.trailPts = this.trail(sp, [[0.5, 0.93], [mir(0.34), 0.76], [0.5, 0.52], [(U[e] + 0.5) / 2, 0.26], [U[e], -0.03]], 1);
      this.trail(other, [[mir(1.03), 0.66], [mir(0.72), 0.58], [0.46, 0.42], [(U[w1] + 0.46) / 2, 0.2], [U[w1], -0.03]], 1);
      if (!first) this.trail(sp, [[0.52, 0.5], [(U[w2] + 0.5) / 2 + 0.06, 0.3], [U[w2], -0.03]], 0.35 * fade); clueAt.push([mir(0.2), 0.64], [(U[e] + 0.5) / 2 + (U[e] > 0.5 ? -0.14 : 0.16), 0.2]);
    } else if (kind === 'fresh') {
      this.trailPts = this.trail(sp, [[0.5, 0.93], [mir(0.6), 0.74], [0.5, 0.56], [(U[e] + 0.5) / 2, 0.3], [U[e], -0.03]], 1);
      this.trail(sp, [[0.5, 0.57], [(U[w2] + 0.5) / 2, 0.36], [U[w2], -0.03]], 0.35 * fade); this.trail(other, [[mir(-0.03), 0.42], [mir(0.3), 0.36], [(U[w1] + 0.4) / 2, 0.18], [U[w1], -0.03]], 0.9); clueAt.push([mir(0.8), 0.68], [U[e] * 0.7 + 0.15 + (U[e] > 0.5 ? -0.16 : 0.18), 0.22]);
    } else if (kind === 'leap') { // «сдвойка и скидка»: runs on, doubles back in its own prints, then one huge jump aside
      const px = U[w2] * 0.6 + 0.2; this.trailPts = [...this.trail(sp, [[0.5, 0.93], [mir(0.42), 0.74], [0.5, 0.56], [px, 0.36]], 1), ...this.trail(sp, [[px < 0.5 ? 0.83 : 0.17, 0.42], [px < 0.5 ? 0.8 : 0.2, 0.3], [U[e], -0.03]], 1)];
      this.trail(sp, [[px + 0.02, 0.37], [0.51, 0.55]], 0.9); this.trail(other, [[mir(1.03), 0.24], [0.5, 0.2], [U[w1], -0.03]], 0.9); this.trail(sp, [[px, 0.17], [U[w2], -0.03]], 0.35); clueAt.push([px, 0.28], [mir(0.2), 0.62]);
    } else if (kind === 'trees') { // up one fir, over the tops, down another
      const A: [number, number] = [mir(0.3), 0.6], B1: [number, number] = [mir(0.78), 0.42], C1: [number, number] = [mir(0.24), 0.3]; this.fir(A[0], A[1] - 0.012, 1.05); this.fir(B1[0], B1[1] - 0.012, 1.05); this.fir(C1[0], C1[1] - 0.012, 1);
      this.trailPts = [...this.trail(sp, [[0.5, 0.93], [mir(0.46), 0.78], [A[0], A[1] + 0.03]], 1), ...this.trail(sp, [[B1[0], B1[1] + 0.02], [mir(0.66), 0.32], [(U[e] + 0.6) / 2, 0.16], [U[e], -0.03]], 1)]; this.trail(sp, [[C1[0], C1[1] + 0.02], [mir(0.36), 0.2], [U[w2], -0.03]], 0.35 * fade); this.trail(other, [[mir(-0.03), 0.5], [mir(0.4), 0.45], [(U[w1] + 0.4) / 2, 0.2], [U[w1], -0.03]], 0.9); clueAt.push([B1[0] + (B1[0] > 0.5 ? -0.13 : 0.13), B1[1] + 0.05], [mir(0.62), 0.66]);
    } else if (kind === 'meet') {
      const foe: SpeciesId = sp === 'fox' ? 'hare' : 'fox'; exits[w1].sp = foe; this.trailPts = this.trail(sp, [[0.5, 0.93], [mir(0.3), 0.74], [0.48, 0.47], [(U[e] + 0.5) / 2, 0.24], [U[e], -0.03]], 1);
      this.trail(foe, [[mir(1.03), 0.74], [mir(0.74), 0.62], [0.52, 0.47], [(U[w1] + 0.5) / 2, 0.22], [U[w1], -0.03]], 1); story = [0.5, 0.46]; clueAt.push([mir(0.22), 0.52], [(U[e] + 0.5) / 2 + (U[e] > 0.5 ? -0.15 : 0.16), 0.18]);
    } else { // bare feet walk straight THROUGH a fir
      this.trailPts = this.trail(sp, [[0.5, 0.93], [mir(0.4), 0.7], [0.5, 0.46], [(U[e] + 0.5) / 2, 0.22], [U[e], -0.03]], 1); const m = this.trailPts[Math.floor(this.trailPts.length * 0.46)]; this.fir((m.x - this.ox - 50) / (W - 100), (m.y - this.T) / (this.B - this.T), 1.05);
      this.trail('hare', [[mir(-0.03), 0.3], [0.4, 0.2], [U[w1], -0.03]], 0.9); this.trail('fox', [[mir(1.03), 0.36], [0.66, 0.2], [U[w2], -0.03]], 0.35); exits[w1].sp = 'hare'; exits[w2] = { ok: false, why: 'old' }; clueAt.push([mir(0.24), 0.52], [0.72, 0.3]);
    }
    U.forEach((u, i) => { const p = this.uv(u, -0.02), glow = this.keep(this.add.image(p.x, p.y - 24, 'glow').setDisplaySize(210, 150).setTint(this.F.P.halo).setBlendMode('ADD').setAlpha(0.2).setDepth(1)); this.tweens.add({ targets: glow, alpha: 0.38, duration: 1100 + i * 170, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }); this.exits.push({ x: p.x, ...exits[i], closed: false, glow }); });
    NATURE[sp].clues.forEach((n, i) => this.addClue(n, clueAt[i], this.tt(`c.${sp}.${n}`)));
    if (story) { const p = this.uv(...story), im = this.keep(this.add.image(p.x, p.y, 'tracks.clue.scuffle').setScale(this.sc(p.y)).setDepth(1.5)); this.clues.push({ x: p.x, y: p.y, im, text: this.tt('scuffle'), found: false, story: true }); }
    // three suspects
    const names = (['hare', 'fox', 'squirrel', 'elk', 'wolf', 'badger', 'lynx'] as SpeciesId[]).filter((o) => o !== sp && o !== other), pickN: SpeciesId[] = [sp, other === 'grouse' ? names.splice(Math.floor(R() * names.length), 1)[0] : other, names[Math.floor(R() * names.length)]]; for (let i = 2; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [pickN[i], pickN[j]] = [pickN[j], pickN[i]]; }
    pickN.forEach((s, i) => this.time.delayedCall(i * 130 + 60, () => { if (this.st === 'track' || this.st === 'walk') this.addChip(s, i); }));
    this.lampOn = 1; this.treeK = 0; this.boughs.setVisible(false); this.setHint(''); if (first) this.teach('follow'); else this.say('followN', 4000);
  }
  private addClue(n: string, [u, v]: [number, number], text: string): void {
    const p = this.uv(Phaser.Math.Clamp(u, 0.07, 0.93), v), tall = n === 'bark' || n === 'claws', im = this.keep(this.add.image(p.x, p.y, 'tracks.clue.' + n).setOrigin(0.5, tall ? 0.93 : 0.66).setScale(this.sc(p.y) * (tall ? 1.05 : 0.95)).setDepth(tall ? this.depthAt(p.y) : 5)); this.clues.push({ x: p.x, y: p.y, im, text, found: false });
  }
  private addChip(sp: SpeciesId, i: number): void {
    const x = 128 + i * 232, y = this.rows.bottom - 56, P = this.F.P, g = this.add.graphics(); g.fillStyle(mix(P.ink, P.snowDeep, 0.25), 0.84).fillRoundedRect(-108, -60, 216, 120, 30).lineStyle(2.5, mix(P.halo, 0xffffff, 0.2), 0.45).strokeRoundedRect(-108, -60, 216, 120, 30);
    const s = sp === 'elk' ? 0.36 : sp === 'hare' ? 0.52 : sp === 'leshy' ? 0.36 : 0.62, face = portrait(this, P, sp, 0, sp === 'leshy' ? 14 : sp === 'elk' ? -8 : sp === 'hare' ? 2 : -14, s), t = this.add.text(0, 42, this.tt('sp.' + sp), { fontFamily: FONT_UI, fontSize: '23px', fontStyle: 'bold', color: '#fff4e2' }).setOrigin(0.5);
    const box = this.keep(this.add.container(x, y + 170, [g, face, t]).setDepth(2000).setScrollFactor(0, 0, true).setSize(224, 132).setInteractive({ useHandCursor: true })); this.tweens.add({ targets: box, y, duration: 380, delay: 200, ease: 'Back.easeOut' });
    const chip: Chip = { sp, x, y, box, out: false }; this.chips.push(chip); box.on('pointerdown', () => this.guess(chip));
  }
  private guess(c: Chip): void {
    if (this.st !== 'track' || this.guessed === 'right' || c.out || this.overlay) return;
    if (c.sp === this.q) { const late = this.guessed === 'wrong'; this.guessed = 'right'; this.knows = true; this.early = late ? 0.4 : Math.max(0.6, 1 - this.clueN * 0.2); this.note(this.tt('right', { k: this.tt('k.' + this.q) }), 3000, 'good'); this.sfx('sparkle'); this.juice.sparkle(c.x + this.cameras.main.scrollX, c.y - 20, 0xffd66a, 14); buzz(20); this.tweens.add({ targets: c.box, scale: 1.1, duration: 160, yoyo: true, ease: 'Back.easeOut' }); this.chips.filter((o) => o !== c).forEach((o) => this.dropChip(o)); }
    else { this.guessed = 'wrong'; this.note(this.tt('wrong.' + Math.floor(this.R() * 3), { a: this.tt('sp.' + c.sp) }), 2200, 'bad'); this.sfx('wrong', { volume: 0.7 }); this.juice.wobble(c.box as never, 8); this.dropChip(c); }
    this.setHint('');
  }
  private dropChip(c: Chip): void { if (c.out) return; c.out = true; this.tweens.add({ targets: c.box, alpha: 0.28, scale: 0.9, duration: 260 }); }

  private stepTrack(dt: number): void {
    const v = this.moveKid(dt, 470, false), k = this.kid; if (v > 0 && !this.tut.has('guess') && this.clock > 7) { this.teach('guess'); }
    for (const c of this.clues) if (!c.found && this.dist(c, { x: this.lampX, y: k.y }) < 118) {
      c.found = true; this.clueN += c.story ? 0 : 1; this.note(c.text, 2600); this.sfx('ding', { volume: 0.5, pitch: 1.2 }); this.juice.sparkle(c.x, c.y - 14, 0xffe2a0, 7); this.tweens.add({ targets: c.im, scale: c.im.scale * 1.14, duration: 160, yoyo: true });
      if (!c.story && this.guessed !== 'right') { const bad = this.chips.filter((q) => !q.out && q.sp !== this.q); if (bad.length > 1) { const b = bad[Math.floor(this.R() * bad.length)]; this.time.delayedCall(500, () => this.dropChip(b)); } }
    }
    // magnifier
    let best: Print | undefined, bd = 96; for (const p of this.prints) { const d = this.dist(p, { x: this.lampX, y: k.y - 6 }); if (d < bd) { bd = d; best = p; } }
    const key = best ? best.hol.frame.name.split('.')[0] + (best.fresh < 0.6 ? 'o' : '') : ''; if (key && key !== this.loupeKey) { this.loupeKey = key; this.loupeIm.setFrame(key.replace(/o$/, (m) => (best!.fresh < 0.6 ? '' : m))).setAlpha(best!.fresh < 0.6 ? 0.34 : 0.92).setScale(0.62); this.tweens.add({ targets: this.loupeIm, scale: 0.72, duration: 160, ease: 'Back.easeOut' }); }
    this.loupe.setAlpha(this.loupe.alpha + ((best ? 1 : 0) - this.loupe.alpha) * Math.min(1, dt * 7));
    if (k.y < this.T + 14) { const e = this.exits.find((q) => !q.closed && Math.abs(q.x - k.x) < 96); if (e) this.takeExit(e); }
  }
  private takeExit(e: TracksScene['exits'][number]): void {
    if (e.ok) { this.st = 'walk'; this.holding = false; this.setHint(''); this.sfx('chime', { volume: 0.6 }); this.leaveField(() => { this.setupStealth(); }); return; }
    e.closed = true; this.wrongs++; this.holding = false; this.tweens.killTweensOf(e.glow); this.tweens.add({ targets: e.glow, alpha: 0, duration: 300 }); this.st = 'walk'; const r = this.R();
    const text = e.why === 'old' ? this.tt('out.old') : e.sp && r < 0.6 ? this.tt('out.other', { a: this.tt('sp.' + e.sp) }) : this.tt(r < 0.8 ? 'out.dump' : 'out.owl');
    if (r >= 0.8 && e.why === 'other') this.sfx('hoot'); else { shedSnow(this, this.F.P, this.kid.x, this.kid.y - 190, this.kid.y - 20, 80); const cap = this.add.image(0, -318, 'tracks.cap').setScale(0.001); this.time.delayedCall(620, () => { this.kid.add(cap); this.tweens.add({ targets: cap, scale: 1, duration: 200, ease: 'Back.easeOut' }); buzz(30); }); this.time.delayedCall(2600, () => { this.sfx('snowstep'); this.juice.puff(this.kid.x, this.kid.y - 130, 0xffffff, 12); cap.destroy(); }); }
    this.note(text, 2600); const b = this.kid.y + 150 / this.ky * 1.3 + 60;
    this.time.delayedCall(900, () => this.tweens.add({ targets: this.kid, y: b, duration: 620, ease: 'Sine.easeInOut', onUpdate: () => { this.walkAnim(0.016, 150); this.kid.setScale(0.4 * this.sc(this.kid.y)).setDepth(this.depthAt(this.kid.y)); }, onComplete: () => { this.st = 'track'; } }));
  }
  /** out between the trees, camera glides deeper into the forest, in at the front of the next glade */
  private leaveField(next: () => void): void {
    this.tweens.add({ targets: this.kid, y: this.T - 58, alpha: 0, scale: 0.2, duration: this.fast ? 250 : 620, ease: 'Sine.easeIn', onUpdate: () => this.walkAnim(0.016, 220), onComplete: () => this.pan(next) }); this.tweens.add({ targets: this.loupe, alpha: 0, duration: 200 });
  }
  private pan(next: () => void): void {
    const old = this.field; this.field = []; for (const c of this.chips) this.tweens.add({ targets: c.box, y: c.y + 190, duration: 260 }); this.chips = [];
    const cam = this.cameras.main, wrap = this.sec === 2, go = () => { this.sec = (this.sec + 1) % 3; if (wrap) { cam.scrollX = 0; } };
    const fin = () => { old.forEach((o) => { this.tweens.killTweensOf(o); o.destroy(); }); next(); };
    if (wrap) { this.tweens.add({ targets: this.flash.setFillStyle(0x1b2440), alpha: 1, duration: 260, onComplete: () => { go(); fin(); this.tweens.add({ targets: this.flash, alpha: 0, duration: 380 }); } }); }
    else { go(); this.tweens.add({ targets: cam, scrollX: this.sec * W, duration: this.fast ? 300 : 1050, ease: 'Sine.easeInOut', onComplete: fin }); this.sfx('whoosh', { volume: 0.2, pitch: 0.7 }); }
  }

  // ───────────────────────────── 2. creeping up ─────────────────────────────
  private setupStealth(): void {
    this.ox = this.sec * W; this.clearField(); const sp = this.q, N = NATURE[sp], R = this.R, L = this.level, first = L === 0 && this.qi === 0;
    this.a = this.uv(0.5 + (R() < 0.5 ? -1 : 1) * this.rnd(0.03, 0.17), 0.035); this.an = new Rig(this, this.F.P, sp, this.a.x, this.a.y, N.size); this.an.box.setDepth(this.depthAt(this.a.y)); this.an.flip = R() < 0.5 ? 1 : -1; this.pose = calm(sp, 0);
    Object.assign(this, { mode: 'calm', modeT: 0, modeEnd: this.rnd(...N.calm) + 0.8, fear: 0, peakFear: 0, seen: false, cause: '', causeT: 0, wind: R() < 0.5 ? 1 : -1, windPow: this.rnd(0.35, 0.9), gustT: 0, gustIn: this.rnd(6, 10), gustWarn: false, puffT: 0, heartT: 0, tier: 0, froze: 0, hidden: false, ending: false, lampOn: 0 });
    // firs in a loose zigzag: always one within a dash of the next
    const au = (this.a.x - this.ox - 50) / (W - 100), flip = au < 0.5, m = (u: number) => (flip ? 1 - u : u), n = L > 3 && R() < 0.5 ? 4 : 5; ([[0.26, 0.74], [0.72, 0.6], [0.3, 0.43], [0.74, 0.33], [0.2, 0.25]] as const).slice(0, n).forEach(([u, v]) => this.covers.push(this.fir(m(u + this.rnd(-0.07, 0.07)), v + this.rnd(-0.03, 0.03), this.rnd(0.92, 1.1))));
    const spot = (r: number, v0: number, v1: number): Pt | undefined => { for (let i = 0; i < 24; i++) { const p = this.uv(this.rnd(0.1, 0.9), this.rnd(v0, v1)); if ([...this.covers, ...this.twigs, ...this.crusts].every((q) => this.dist(p, q) > r)) return p; } return undefined; };
    if (sp !== 'leshy') {
      const nc = first ? 1 : Math.min(4, (this.night === 'frost' ? 3 : 2) + (L > 2 ? 1 : 0)), nt = first ? 2 : Math.min(6, 3 + Math.floor(L / 2));
      for (let i = 0; i < nc; i++) { const p = i === 0 ? this.uv(0.5 + this.rnd(-0.05, 0.05), 0.5) : spot(170, 0.18, 0.72); if (!p) continue; const s = this.sc(p.y) * this.rnd(0.85, 1.05); this.keep(this.add.image(p.x, p.y, 'tracks.crust').setScale(s).setDepth(DEP.crust).setFlipX(R() < 0.5)); this.crusts.push({ x: p.x, y: p.y, rx: 116 * s, ry: 54 * s }); }
      for (let i = 0; i < nt; i++) { const p = spot(120, 0.16, 0.86); if (p) this.twigs.push({ ...p, done: false, im: this.keep(this.add.image(p.x, p.y, 'tracks.twig').setScale(this.sc(p.y) * 0.85).setDepth(5).setFlipX(R() < 0.5)) }); }
      if (!this.grouseDone && (new URLSearchParams(location.search).get('trkGrouse') === '1' || (!first && R() < (this.data_.sk['grouse.boom'] ? 0.22 : 0.42)))) { const p = spot(105, 0.34, 0.68); if (p) { this.mound = { ...p, im: this.keep(this.add.image(p.x, p.y, 'tracks.mound').setOrigin(0.5, 0.75).setScale(this.sc(p.y) * 0.72).setDepth(this.depthAt(p.y - 20))) }; this.time.delayedCall(900, () => bakeAnimal(this, this.F.P, 'grouse')); } }
    }
    // rings of patience around the animal
    const z = this.zone; z.clear(); TIER.forEach((r, i) => { for (let k = 0; k < 60; k++) { const a = (k / 60) * Math.PI * 2, x = this.a.x + Math.cos(a) * r, y = this.a.y + (Math.sin(a) * r) / this.ky; if (y < this.T - 10 || y > this.B + 60 || x < this.ox + 8 || x > this.ox + W - 8) continue; z.fillStyle(0xffd98a, 0.3 + i * 0.16).fillEllipse(x, y, 8, 4.6); } });
    this.prints.length = 0; this.trail(sp, [[0.5, 1.1], [0.5 + (this.R() - 0.5) * 0.3, 0.6], [(this.a.x - this.ox - 50) / (W - 100), 0.07]], 0.9);
    this.btn.setVisible(true).setAlpha(0); this.drawBtn(); this.setHint('');
    this.enterField(() => { this.st = 'stealth'; if (sp === 'leshy') this.teach('leshyHint'); else if (this.level < 2 || !this.tut.has('creep')) { this.tut.add('creep'); this.say('creep', 4800); this.time.delayedCall(5000, () => { if (this.st === 'stealth' && this.level < 2 && this.mode !== 'watch') this.teach('creep2'); }); } });
  }
  private scare(k: number, why: 'ear' | 'eye' | 'nose', dt = 1): void { if (this.q === 'leshy') return; const N = NATURE[this.q]; this.fear += k * dt * N[why] * (this.knows ? 0.72 : 1) * (this.fast ? 0.25 : 1) * (0.86 + this.level * 0.05); if (this.fear > 0.05) { this.cause = why; this.causeT = 0.9; } }
  private onStep(): void {
    const k = this.kid; if (this.st !== 'stealth') { this.sfx('snowstep', { volume: this.speed > 300 ? 0.5 : 0.35, pitch: this.rnd(0.9, 1.1) }); return; }
    const v = Phaser.Math.Clamp((this.speed - 60) / 170, 0, 1), crust = this.crusts.some((c) => ((k.x - c.x) / c.rx) ** 2 + ((k.y - c.y) / c.ry) ** 2 < 1), tw = this.twigs.find((t) => !t.done && this.dist(t, k) < 58); let loud = 0.14 + Math.pow(v, 1.5) * 0.72;
    if (this.night === 'frost') loud *= 1.3; else if (this.night === 'snow') loud *= 0.65; if (crust) { loud = loud * 1.5 + 0.34; if (this.gustT <= 0) this.teach('crust'); }
    if (tw) { tw.done = true; loud = Math.max(loud, 1.15); tw.im.setAlpha(0.55).setAngle(8); this.sfx('tracks.snap'); buzz([12, 30, 22]); this.juice.floatText(k.x, k.y - 170, this.tt('crack'), 0xffc9a0); } else this.sfx(crust ? 'tracks.crust' : 'snowstep', { volume: 0.18 + loud * 0.55, pitch: this.rnd(0.88, 1.12) });
    if (this.gustT > 0) loud *= 0.12; const rad = loud * 720, r = this.rings.reduce((a, b) => (a.t > b.t ? a : b)); r.t = 0; r.r = rad; r.x = k.x; r.y = k.y; r.im.setTint(loud > 0.8 ? 0xff8a5a : loud > 0.45 ? 0xffd27a : 0xdcecff);
    const d = this.dist(k, this.a), reach = rad * NATURE[this.q].ear; if (d < reach) { this.scare(0.035 + 0.13 * (1 - d / reach) * (0.4 + loud), 'ear'); if (loud > 0.55 && this.mode === 'calm' && this.q !== 'leshy') this.alertTo(tw ? 0.16 : 0.34); }
  }
  /** it heard something: ears up, then a look straight at you */
  private alertTo(delay: number): void { this.mode = 'tell'; this.modeT = 0; this.modeEnd = delay; this.aim0 = Math.atan2((this.kid.y - this.a.y) * this.ky, this.kid.x - this.a.x); this.sfx('tracks.ears'); }
  private occluded(): boolean {
    const k = this.kid, A = { x: this.a.x, y: this.a.y * this.ky }, B = { x: k.x, y: k.y * this.ky }, L = Math.hypot(B.x - A.x, B.y - A.y) || 1; return this.covers.some((c) => { const cx = c.x - A.x, cy = c.y * this.ky - A.y, t = (cx * (B.x - A.x) + cy * (B.y - A.y)) / L; if (t < 0 || t > L + 12) return false; return Math.abs(cx * (B.y - A.y) - cy * (B.x - A.x)) / L < c.r; });
  }
  private stepStealth(dt: number): void {
    const N = NATURE[this.q], k = this.kid, an = this.an!, v = this.moveKid(dt, 235, true), d = this.dist(k, this.a), leshy = this.q === 'leshy'; this.modeT += dt; this.causeT -= dt; const still = v === 0 && !this.holding; this.froze = still ? this.froze + dt : 0;
    // disguise
    const tk = still ? 1 : 0; if (tk && this.treeK < 0.05 && this.froze < dt * 2) this.sfx('snowstep', { volume: 0.25, pitch: 1.5 }); this.treeK += (tk - this.treeK) * Math.min(1, dt * (tk ? 15 : 11)); this.boughs.setVisible(this.treeK > 0.03).setScale(this.treeS * 1.25 * (1.25 - 0.25 * this.treeK), this.treeS * this.treeK * (1 + Math.sin(this.clock * 3) * 0.012)).setAngle(this.mode === 'watch' && this.seen ? Math.sin(this.clock * 46) * this.fear * 2.5 : 0);
    // its mind
    if (!leshy) {
      if (this.mode === 'calm' && this.modeT > this.modeEnd) { this.mode = 'tell'; this.modeT = 0; this.modeEnd = this.level > 2 ? 0.5 : 0.62; this.aim0 = Math.PI / 2 + this.rnd(-0.55, 0.55); if (this.R() < 0.35) this.aim0 = Math.atan2((k.y - this.a.y) * this.ky, k.x - this.a.x) + this.rnd(-0.3, 0.3); this.sfx('tracks.ears', { volume: 0.8 }); }
      else if (this.mode === 'tell' && this.modeT > this.modeEnd) { this.mode = 'watch'; this.modeT = 0; this.modeEnd = this.rnd(...N.watch) * (0.85 + this.level * 0.05); an.look(true); an.flip = Math.cos(this.aim0) >= 0 ? 1 : -1; if (this.level < 2) this.teach('freeze'); if (this.holding) buzz(18); }
      else if (this.mode === 'watch' && this.modeT > this.modeEnd && !(this.seen && this.cause === 'eye' && this.causeT > 0.6)) { this.mode = 'calm'; this.modeT = 0; an.look(false); const twice = this.level > 0 && this.R() < 0.24; this.modeEnd = twice ? 0.5 : this.rnd(...N.calm) * (1 - this.level * 0.035); }
    }
    const sweep = this.mode === 'watch' ? Math.sin(this.modeT * 1.5) * 0.3 : 0; this.aim = this.aim0 + sweep;
    // sight
    const ang = Math.atan2((k.y - this.a.y) * this.ky, k.x - this.a.x), inW = Math.abs(Phaser.Math.Angle.Wrap(ang - this.aim)) < N.half, occ = this.occluded(); this.hidden = occ; const see = this.mode === 'watch' && inW && !occ, was = this.seen; this.seen = see;
    if (see && !was) { this.heartT = 0; if (!still) { this.sfx('tracks.sting', { volume: 0.6 }); buzz(35); } }
    const nearK = Phaser.Math.Clamp(1.75 - d / 700, 0.55, 1.6), moon = this.night === 'moon' ? 1.15 : 1; if (see && this.modeT > 0.16) { if (v > 0) this.scare((0.42 + (v / 235) * 0.85) * nearK * moon, 'eye', dt); else if (d < 330 && this.froze > 0.25) this.scare(0.11 * nearK, 'eye', dt); }
    // smell: visible breath drifting with the wind
    this.puffT -= dt; if (this.puffT < 0 && !leshy) { this.puffT = 0.42; const p = this.puffs.reduce((a, b) => (a.t > b.t ? a : b)); p.t = 0; p.x = k.x; p.y = k.y - 50; p.hot = false; p.im.setTint(0xe8f0ff); }
    const wv = this.wind * (70 + this.windPow * 90) * (this.gustT > 0 ? 3 : 1); for (const p of this.puffs) { if (p.t > 4) { p.im.setVisible(false); continue; } p.t += dt; p.x += wv * dt; p.y -= (26 + 22 * Math.sin(p.t)) * dt; const q = p.t / 3.4; p.im.setVisible(q < 1).setPosition(p.x, p.y + Math.sin(p.t * 3) * 5).setScale(0.35 + q * 1.15).setAlpha((1 - q) * (p.hot ? 0.75 : 0.3)); if (!p.hot && q < 1 && Math.hypot(p.x - this.a.x, (p.y - this.a.y + 26) * 1.2) < 74) { p.hot = true; p.im.setTint(0xffa25a); this.scare(0.095, 'nose'); this.sfx('tracks.sniff', { volume: 0.8 }); this.teach('smell'); } }
    // gusts: nobody hears anything
    this.gustIn -= dt; if (!this.gustWarn && this.gustIn < 0.9 && !leshy) { this.gustWarn = true; this.sfx('tracks.gust'); } if (this.gustIn < 0 && !leshy) { this.gustIn = this.rnd(9, 14); this.gustWarn = false; this.gustT = 2.5; this.gustFx.setParticleSpeed(this.wind * 1200, 20); this.gustFx.start(); if (this.level < 3) this.teach('gust'); buzz(15); }
    if (this.gustT > 0) { this.gustT -= dt; if (this.gustT <= 0) { this.gustFx.stop(); if (this.tut.has('gust')) this.setHint(''); if (this.R() < 0.4) this.wind = -this.wind; } } const sway = this.gustT > 0 ? this.wind * (4 + Math.sin(this.clock * 17) * 2.2) : Math.sin(this.clock * 0.9) * 0.5; for (const c of this.covers) c.im.angle += (sway - c.im.angle) * Math.min(1, dt * 6);
    // nerves
    this.fear = Math.max(0, this.fear - dt * (see ? 0 : this.mode === 'calm' ? 0.055 : 0.02)); this.peakFear = Math.max(this.peakFear, this.fear);
    if (this.froze > 4.2 && !this.finchDone && this.q !== 'leshy' && this.R() < dt * 0.35) this.finch();
    // its body
    const tgt = leshy ? (v > 0 ? gallop('leshy', this.clock * 0.7) : {}) : this.mode === 'calm' ? calm(this.q, this.clock) : this.mode === 'tell' ? tell(this.q, this.modeT) : watch(this.q, this.modeT, this.fear); this.pose = lerpPose(this.pose, tgt, Math.min(1, dt * (leshy ? 14 : this.mode === 'watch' ? 16 : 11))); an.pose = this.pose; an.update(dt);
    if (leshy && v > 0) { this.a.x = Phaser.Math.Clamp(this.a.x + Math.sin(this.clock * 0.8) * 60 * dt, this.ox + 130, this.ox + W - 130); this.a.y = Math.min(this.a.y + 9 * dt, this.T + 130); an.box.setPosition(this.a.x, this.a.y).setDepth(this.depthAt(this.a.y)); this.drawZone(); }
    this.drawSenses(dt, see);
    // press your luck
    const tier = d < TIER[2] ? 3 : d < TIER[1] ? 2 : d < TIER[0] ? 1 : 0; if (tier !== this.tier) { if (tier > this.tier) { this.sfx('chime', { volume: 0.45, pitch: 0.85 + tier * 0.18 }); buzz(12); this.tweens.add({ targets: this.pens[tier - 1], scale: 0.95, duration: 130, yoyo: true }); if (tier === 1) this.teach('drawNear'); } this.tier = tier; this.drawBtn(); } this.btn.setAlpha(this.btn.alpha + ((tier ? 1 : 0) - this.btn.alpha) * Math.min(1, dt * 9));
    // someone sleeps under the snow
    if (this.mound && this.dist(this.mound, k) < 74) this.boom();
    if (this.fear >= 1) this.flee(); else if (d < TOUCH && !this.grouse) this.startShow();
  }
  private drawZone(): void { const z = this.zone; z.clear(); TIER.forEach((r, i) => { for (let k = 0; k < 48; k++) { const a = (k / 48) * Math.PI * 2, x = this.a.x + Math.cos(a) * r, y = this.a.y + (Math.sin(a) * r) / this.ky; if (y < this.T - 10 || y > this.B + 60) continue; z.fillStyle(0xb8ffb0, 0.28 + i * 0.14).fillEllipse(x, y, 8, 4.6); } }); }
  private drawSenses(dt: number, see: boolean): void {
    const g = this.wedge, N = NATURE[this.q]; g.clear();
    if (this.q !== 'leshy' && (this.mode === 'watch' || this.mode === 'tell')) {
      const open = this.mode === 'watch' ? Math.min(1, this.modeT * 7) : 0.06, col = mix(0xfff0bc, 0xff5a38, Math.min(1, this.fear * 1.15)), al = this.mode === 'watch' ? 0.22 + (see ? 0.1 : 0) : 0.2 * (0.5 + 0.5 * Math.sin(this.modeT * 40)), n = 34, ax = this.a.x, ay = this.a.y * this.ky, RAN = 1700;
      for (const part of [1, 0.55]) { const pts: Phaser.Math.Vector2[] = [new Phaser.Math.Vector2(ax, this.a.y)]; for (let i = 0; i <= n; i++) { const a = this.aim + (i / n - 0.5) * 2 * N.half * open * part, cx = Math.cos(a), cy = Math.sin(a); let L = RAN; for (const c of this.covers) { const dx = c.x - ax, dy = c.y * this.ky - ay, t = dx * cx + dy * cy, off = Math.abs(dx * cy - dy * cx); if (t > 0 && off < c.r) L = Math.min(L, t); } pts.push(new Phaser.Math.Vector2(ax + cx * L, (ay + cy * L) / this.ky)); } g.fillStyle(col, al * (part < 1 ? 0.8 : 1)).fillPoints(pts, true); }
    }
    for (const r of this.rings) { if (r.t > 0.62) { if (r.im.visible) r.im.setVisible(false); continue; } r.t += dt; const q = Math.min(1, r.t / 0.6), e = 1 - (1 - q) * (1 - q), R = r.r * e; r.im.setVisible(true).setPosition(r.x, r.y).setDisplaySize(R * 2, (R * 2) / this.ky).setAlpha((1 - q) * 0.75); }
    // the worry dial over its head
    const f = this.fearG, on = this.fear > 0.03 || this.mode !== 'calm'; f.clear(); this.fearIm.setVisible(on); if (on && this.q !== 'leshy') {
      const top = this.q === 'elk' ? 218 : this.q === 'hare' || this.q === 'squirrel' ? 118 : 138, x = this.a.x, y = this.a.y - top + Math.sin(this.clock * 30) * (this.fear > 0.7 ? 2.5 : 0), col = mix(0xffe3a0, 0xff3c28, this.fear); f.fillStyle(0x0b1230, 0.62).fillCircle(x, y, 33).lineStyle(7, 0xffffff, 0.16).strokeCircle(x, y, 28); if (this.fear > 0.01) { f.lineStyle(8, col, 1).beginPath(); f.arc(x, y, 28, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, this.fear), false); f.strokePath(); }
      this.fearIm.setFrame(this.causeT > 0 && this.cause ? this.cause : this.mode === 'watch' ? 'eye' : 'ear').setPosition(x, y).setTint(this.causeT > 0 ? col : 0xffffff).setScale(0.52 + (this.causeT > 0.7 ? 0.14 : 0));
    } else this.fearIm.setVisible(false);
    // heartbeat
    const tense = Math.max(see ? 0.42 : 0, this.fear); this.danger.setAlpha(this.danger.alpha + (Math.max(0, tense - 0.25) * 0.75 + (see ? 0.06 : 0) - this.danger.alpha) * Math.min(1, dt * 5)); this.heartT -= dt; if (tense > 0.28 && this.heartT <= 0) { this.heartT = Phaser.Math.Linear(0.95, 0.36, Math.min(1, tense)); this.sfx('tracks.heart', { volume: 0.4 + tense * 0.5, pitch: 1 + tense * 0.25 }); if (tense > 0.5) buzz(14); this.danger.setAlpha(this.danger.alpha + 0.12); }
  }
  private finch(): void {
    this.finchDone = true; const b = this.add.image(this.kid.x + 420 * -this.wind, this.kid.y - 420, 'tracks.finch').setScale(0.72).setDepth(this.kid.depth + 2).setFlipX(this.wind < 0); this.sfx('tracks.squeak', { volume: 0.8, pitch: 0.7 });
    this.tweens.add({ targets: b, x: this.kid.x, y: this.kid.y - 168 * this.kid.scaleY / 0.42, duration: 620, ease: 'Cubic.easeOut', onComplete: () => { this.note(this.tt('finch'), 2300, 'good'); this.fear = Math.max(0, this.fear - 0.35); this.juice.puff(b.x, b.y + 10, 0xffffff, 5); this.tweens.add({ targets: b, y: b.y - 5, duration: 220, yoyo: true, repeat: 3 }); const wait = this.time.addEvent({ delay: 60, loop: true, callback: () => { if (this.froze > 0 && this.st === 'stealth') return; wait.remove(); this.sfx('whoosh', { volume: 0.15, pitch: 1.8 }); this.tweens.add({ targets: b, x: b.x + 420 * this.wind, y: b.y - 380, duration: 620, ease: 'Sine.easeIn', onComplete: () => b.destroy() }); } }); } });
  }
  private boom(): void {
    const m = this.mound!; this.mound = undefined; this.grouseDone = true; m.im.setVisible(false); const rig = new Rig(this, this.F.P, 'grouse', m.x, m.y, 0.85); rig.box.setDepth(390); rig.flip = m.x > this.ox + W / 2 ? -1 : 1; this.grouse = { rig, t: 0, got: false, x: m.x, y: m.y };
    this.sfx('tracks.wings'); this.sfx('thud', { volume: 0.8, pitch: 0.7 }); buzz([60, 30, 60]); this.burst(m.x, m.y - 10, 46, 1.5); this.slow = 0.22; this.holding = false; this.setHint(this.tt('boom')); this.kid.scaleY *= 0.9; this.tweens.add({ targets: this.kidRig, y: -60, duration: 150, yoyo: true, ease: 'Sine.easeOut' });
  }
  private stepGrouse(raw: number): void {
    const G = this.grouse!; G.t += raw; const slow = G.t < 1.5 && !G.got ? 0.22 : 1; this.slow = slow; const k = raw * (slow < 1 ? 0.3 : 1.4); G.rig.pose = gallop('grouse', this.clock * (slow < 1 ? 0.35 : 1)); G.rig.box.x += G.rig.flip * 250 * k; G.rig.box.y -= 330 * k; G.rig.update(raw);
    if (G.t > (G.got ? 1.4 : 2.6)) { G.rig.destroy(); if (!G.got) this.note(this.tt('boomMiss'), 2000); this.grouse = undefined; this.slow = 1; this.setHint(''); if (this.st === 'stealth') { this.scare(0.16, 'ear'); this.mode = 'tell'; this.modeT = 0; this.modeEnd = 0.2; this.aim0 = G.rig.flip > 0 ? 0.12 : Math.PI - 0.12; this.time.delayedCall(700, () => this.note(this.tt('boomEh'), 1900)); } }
  }
  private catchGrouse(): void {
    const G = this.grouse!; if (G.t < 0.12) return; G.got = true; G.t = 0; const key = this.sketch(G.rig, 0.8), card = this.add.graphics(), im = this.add.container(W / 2, H * 0.42, [card, this.add.image(0, 0, key)]).setScrollFactor(0).setDepth(2100).setScale(0.4).setAngle(-6), stars = 3; card.fillStyle(0x0c1230, 0.3).fillRoundedRect(-108, -100, 226, 218, 10).fillStyle(0xf6ecd8, 1).fillRoundedRect(-113, -109, 226, 218, 10); this.pop(); this.data_.sk['grouse.boom'] = Math.max(this.data_.sk['grouse.boom'] ?? 0, stars); this.data_.seen.grouse = (this.data_.seen.grouse ?? 0) + 1; this.setHint(''); this.note(this.tt('boomGot'), 1700, 'good');
    this.tweens.add({ targets: im, scale: 1.25, angle: 3, duration: 260, ease: 'Back.easeOut' }); this.tweens.add({ targets: im, x: this.bookBtn.x, y: this.bookBtn.y, scale: 0.1, delay: 900, duration: 420, ease: 'Cubic.easeIn', onComplete: () => { im.destroy(); this.refreshBook(); this.sfx('star'); this.juice.pop(this.bookBtn as never); } });
  }
  private burst(x: number, y: number, n: number, k = 1): void {
    const P = this.F.P, a = this.add.particles(x, y, 'dot', { speed: { min: 60 * k, max: 430 * k }, angle: { min: 205, max: 335 }, gravityY: 620, scale: { start: 0.9 * k, end: 0.1 }, lifespan: { min: 500, max: 1000 }, tint: [P.snowLit, P.snow, 0xffffff], emitting: false }).setDepth(this.st === 'show' ? DEP.stage + 40 : 395), b = this.add.particles(x, y, 'bokeh', { speed: { min: 20, max: 150 * k }, angle: { min: 180, max: 360 }, scale: { start: 0.5 * k, end: 2.3 * k }, alpha: { start: 0.5, end: 0 }, lifespan: 900, tint: P.snowLit, emitting: false }).setDepth(this.st === 'show' ? DEP.stage + 41 : 396);
    if (this.st === 'show') { a.setScrollFactor(0); b.setScrollFactor(0); } a.explode(n); b.explode(Math.ceil(n / 3)); this.time.delayedCall(1200, () => { a.destroy(); b.destroy(); });
  }
  private flee(): void {
    const an = this.an!, sp = this.q; this.st = 'flee'; this.holding = false; this.setHint(''); this.zone.clear(); this.wedge.clear(); this.fearG.clear(); this.fearIm.setVisible(false); this.tweens.add({ targets: [this.btn, this.danger], alpha: 0, duration: 200 }); an.look(false); this.fleeDir = this.a.x > this.ox + W / 2 ? -1 : 1; if (Math.abs(this.a.x - this.kid.x) > 60) this.fleeDir = this.a.x > this.kid.x ? 1 : -1; an.flip = this.fleeDir; this.modeT = 0;
    this.sfx('whoosh', { volume: 0.5, pitch: 1.2 }); this.sfx('tracks.sting'); buzz([40, 40, 40]); this.burst(this.a.x, this.a.y - 6, 20); this.note(this.tt('fl.' + sp), 2300); this.boughs.setVisible(false); this.treeK = 0; this.data_.seen[sp] = (this.data_.seen[sp] ?? 0) + 1; this.data_.tails++;
    // a tail is still a page
    const key = this.sketchPose(sp, gallop(sp, 0.12), false, 1, true); this.time.delayedCall(this.fast ? 700 : 1700, () => this.finishQuarry({ sp, read: this.readScore(), close: 0.15, moment: 0.2, fled: true, steps: 0, sketches: [{ key, id: 'tail', stars: 0 }] }));
  }
  private stepFlee(dt: number): void { const an = this.an; if (!an) return; this.modeT += dt; const N = NATURE[this.q], k = Math.min(1, this.modeT * 3); an.pose = lerpPose(an.pose, gallop(this.q, this.modeT), Math.min(1, dt * 18)); an.update(dt); an.box.x += this.fleeDir * N.run * k * dt; an.box.y -= 26 * k * dt; if (Math.floor(this.modeT * 7) !== Math.floor((this.modeT - dt) * 7) && this.modeT < 1.3) this.juice.puff(an.box.x - this.fleeDir * 40, this.a.y, this.F.P.snowLit, 6); this.restAnim(); }
  private readScore(): number { return Math.max(0, (this.guessed === 'right' ? 0.45 * this.early : this.guessed === 'wrong' ? 0.05 : 0.12) + 0.55 * Math.max(0, 1 - this.wrongs * 0.45)); }

  // ───────────────────────────── 3. the close-up ─────────────────────────────
  private startShow(): void {
    if (this.ending) return; this.ending = true; const sp = this.q, tier = Math.max(1, this.tier), N = NATURE[sp], P = this.F.P, first = !this.tut.has('shoot'); this.st = 'show'; this.holding = false; this.setHint(''); this.sheets = tier; this.shots = []; this.showT = -0.7; this.evI = 0; this.freezeT = 0; this.extra = {}; this.gustFx.stop(); this.gustT = 0; this.sfx('tracks.wonder'); this.tweens.add({ targets: [this.btn, this.danger], alpha: 0, duration: 200 }); this.noteBox?.destroy(); this.noteBox = undefined;
    this.steps = Math.max(1, Math.round(this.dist(this.kid, this.a) / 34));
    this.antler = sp === 'elk' && (new URLSearchParams(location.search).get('trkAntler') === '1' || this.R() < 0.34);
    const S = (o: Phaser.GameObjects.Image | Phaser.GameObjects.Rectangle | Phaser.GameObjects.Container, d: number) => { o.setScrollFactor(0).setDepth(DEP.stage + d); this.stage.push(o); return o; }, hh = STAGE, foot = hh - 92, bt = hh + 6, left = sp === 'elk';
    S(this.add.rectangle(W / 2, H / 2, W, H, mix(P.snowShade, P.snowDeep, 0.4)), 0); S(this.add.image(0, 0, 'tracks.stage').setOrigin(0), 1);
    if (this.night === 'moon' && (sp === 'hare' || sp === 'wolf')) { S(this.add.image(W * 0.47, foot - 300, 'glow').setDisplaySize(900, 900).setTint(P.halo).setBlendMode('ADD').setAlpha(0.75), 2); S(this.add.image(W * 0.47, foot - 290, 'forest.tracks.orb').setDisplaySize(400, 400), 2); }
    if (sp === 'elk') this.extra.trunk = S(this.add.image(W - 96, hh - 110, 'tracks.trunk').setOrigin(0.5, (STAGE - 110) / STAGE), 4) as Img;
    const s = N.stage * Math.min(1.12, H / 1400) * [0.82, 0.93, 1.04][tier - 1], rig = this.an!; this.an = undefined; rig.destroy(); const an = this.an = new Rig(this, P, sp, left ? W * 0.36 : W * 0.47, foot, s); an.flip = 1; an.box.setScrollFactor(0, 0, true).setDepth(DEP.stage + 10); an.pose = showPose(sp, 0); an.update(0.01);
    S(this.add.image(0, hh - 118, 'tracks.drift').setOrigin(0), 20); S(this.add.image(0, bt, 'tracks.book').setOrigin(0), 30);
    const w = 196, room = Math.min(250, H - this.rows.bottom + (this.rows.bottom - bt) - 40), sc = this.slotS = Math.min(1, room / 230); this.slots = []; for (let i = 0; i < tier; i++) { const x = W / 2 + (i - (tier - 1) / 2) * 214, y = bt + 30 + 118 * sc; this.slots.push({ x, y }); const g = this.add.graphics({ x, y }); g.lineStyle(3, 0x7a5a48, 0.5); for (let q = 0; q < 12; q++) { g.lineBetween(-w / 2 * sc + (q * w * sc) / 12, -100 * sc, -w / 2 * sc + ((q + 0.55) * w * sc) / 12, -100 * sc); g.lineBetween(-w / 2 * sc + (q * w * sc) / 12, 100 * sc, -w / 2 * sc + ((q + 0.55) * w * sc) / 12, 100 * sc); g.lineBetween(-w / 2 * sc, -100 * sc + (q * 200 * sc) / 12, -w / 2 * sc, -100 * sc + ((q + 0.55) * 200 * sc) / 12); g.lineBetween(w / 2 * sc, -100 * sc + (q * 200 * sc) / 12, w / 2 * sc, -100 * sc + ((q + 0.55) * 200 * sc) / 12); } g.setScrollFactor(0).setDepth(DEP.stage + 31); this.stage.push(g); }
    this.flash.setFillStyle(0xfffaf0).setAlpha(0.9); this.tweens.add({ targets: this.flash, alpha: 0, duration: 420 }); this.boughs.setVisible(false); this.treeK = 0; this.kid.setVisible(false); this.dark.setVisible(false); this.loupe.setAlpha(0);
    if (first) this.teach('shoot'); else this.setHint(this.tt('shoot')); this.time.delayedCall(4200, () => { if (this.st === 'show') this.setHint(''); });
  }
  private stepShow(dt: number): void {
    const an = this.an!, sp = this.q, sh = SHOWS[sp]; if (this.freezeT > 0) { this.freezeT -= dt; return; } this.showT += dt; const t = this.showT; const p = t < 0 ? calm(sp, t + 1) : showPose(sp, Math.min(t, sh.dur)); if (this.extra.antler) { p['af1.s'] = 0.001; p['an1.s'] = 0.001; } an.pose = t < 0 ? lerpPose(p, showPose(sp, 0), Math.max(0, 1 + t / 0.7)) : p; an.look(showFront(sp, t)); an.update(dt);
    while (this.evI < sh.ev.length && sh.ev[this.evI][0] <= t) this.cue(sh.ev[this.evI++][1]);
    const at = (im: Img | undefined, id: string, dx: number, dy: number) => { if (im) { const w = an.world(id, dx, dy); im.setPosition(w.x, w.y); } }; at(this.extra.nose, 'face', 0, sp === 'fox' ? 34 : 14); at(this.extra.cap, 'face', 0, -46); at(this.extra.mouse, 'face', 2, -48); at(this.extra.flakeN, 'face', 0, 20);
    if (t > sh.dur + 0.2 && !this.paused) { if (!this.shots.length) this.snap(true); this.endShow(); }
  }
  private cue(e: string): void {
    const an = this.an!, S = (key: string, d: number, frame?: string) => { const im = this.add.image(0, 0, key, frame).setScrollFactor(0).setDepth(DEP.stage + d); this.stage.push(im); return im; }, foot = an.box.y, x = an.box.x, sz = an.size;
    switch (e) {
      case 'squeak': this.sfx('tracks.squeak', { volume: 0.7 }); break;
      case 'leap': this.sfx('whoosh', { volume: 0.5 }); this.burst(x - 60, foot, 14, 0.8); buzz(15); break;
      case 'plunge': this.sfx('thud', { volume: 0.7 }); this.sfx('crunch', { volume: 0.8 }); this.burst(x + 40, foot - 4, 40, 1.4); buzz(45); break;
      case 'burst': this.sfx('pop'); this.sfx('crunch', { volume: 0.5 }); this.burst(x + 20, foot, 30, 1.2); break;
      case 'nosecap': this.extra.nose = S('tracks.cap', 12).setScale(0.36 * sz); break;
      case 'mouse': if (this.R() < 0.55) { this.extra.mouse = S('tracks.mouse', 12).setScale(0.95 * sz).setOrigin(0.5, 0.85); this.sfx('tracks.squeak', { pitch: 1.2 }); } break;
      case 'drum': this.sfx('tracks.drum'); buzz([8, 60, 8, 60, 8]); break;
      case 'rub': this.sfx('stir', { volume: 0.25, pitch: 1.4 }); break;
      case 'gnaw': this.sfx('tracks.gnaw'); for (let i = 0; i < 4; i++) { const w = an.world('nfl', 10, 10), c = S('dot', 13).setPosition(w.x, w.y).setTint(0xa56a40).setScale(0.28, 0.16); this.tweens.add({ targets: c, x: w.x + 20 + this.R() * 60, y: foot + 6, angle: 200, delay: i * 90, duration: 520, ease: 'Quad.easeIn' }); } break;
      case 'dig': this.sfx('snowstep', { volume: 0.7, pitch: 1.2 }); this.burst(an.world('nfl').x, foot - 4, 12, 0.7); break;
      case 'pat': this.sfx('tap', { volume: 0.6, pitch: 0.7 }); this.juice.puff(an.world('nfl').x, foot - 6, 0xffffff, 4); break;
      case 'what': { const q = this.add.text(an.world('face').x + 74, an.world('face').y - 74, '?', { fontFamily: FONT_TITLE, fontSize: '92px', color: '#fff4d0', stroke: INK, strokeThickness: 8 }).setOrigin(0.5).setScrollFactor(0).setDepth(DEP.stage + 13).setScale(0); this.stage.push(q); this.tweens.add({ targets: q, scale: 1, angle: 12, duration: 300, ease: 'Back.easeOut' }); this.tweens.add({ targets: q, alpha: 0, delay: 1700, duration: 200 }); this.sfx('pop', { pitch: 1.4 }); break; }
      case 'scrape': this.sfx('scrape', { volume: 0.6, pitch: 0.7 }); if (this.extra.trunk) this.tweens.add({ targets: this.extra.trunk, angle: { from: 0.7, to: 0 }, duration: 380, ease: 'Elastic.easeOut' }); this.juice.puff(W - 130, foot - 240, 0xffffff, 8); buzz(10); break;
      case 'dump': { this.sfx('whoosh', { pitch: 0.6 }); this.time.delayedCall(170, () => { if (this.st !== 'show') return; const w = an.world('face'); this.burst(w.x, w.y - 40, 40, 1.2); this.sfx('thud'); buzz(60); this.extra.cap = S('tracks.cap', 12).setScale(1.15 * sz, 0.2).setOrigin(0.5, 0.8); this.tweens.add({ targets: this.extra.cap, scaleY: 1.25 * sz, duration: 260, ease: 'Back.easeOut' }); }); break; }
      case 'shake': this.sfx('crunch'); if (this.extra.cap) { this.extra.cap.setVisible(false); const w = an.world('face'); this.burst(w.x, w.y - 40, 34, 1.3); } break;
      case 'antler': if (this.antler) { const w = an.world('face', -30, -60), im = S('tracks.antler', 14).setPosition(w.x - 40, w.y - 40).setScale(1.05 * sz).setFlipX(true); this.extra.antler = im; this.sfx('clink', { pitch: 0.5 }); this.tweens.add({ targets: im, y: foot - 20, angle: -118, duration: 620, ease: 'Bounce.easeOut', onComplete: () => this.burst(im.x, foot, 12, 0.7) }); this.time.delayedCall(340, () => { this.sfx('thud', { volume: 0.7 }); buzz(35); }); } break;
      case 'lick': this.sfx('stir', { volume: 0.22, pitch: 1.6 }); break;
      case 'purr': this.sfx('roll', { volume: 0.3, pitch: 0.5 }); break;
      case 'flake': { const f = S('spark', 13).setPosition(x + 210 * sz, foot - 460 * sz).setScale(1.3).setTint(0xffffff); this.extra.flake = f; this.tweens.add({ targets: f, y: foot - 268 * sz, x: x + 168 * sz, angle: 200, duration: 2300, ease: 'Sine.easeInOut' }); break; }
      case 'swipe': this.sfx('whoosh', { volume: 0.3, pitch: 1.5 }); if (this.extra.flake) this.tweens.add({ targets: this.extra.flake, x: '+=26', duration: 160, yoyo: true }); break;
      case 'flakenose': if (this.extra.flake) { this.tweens.killTweensOf(this.extra.flake); this.extra.flakeN = this.extra.flake; this.extra.flake = undefined; this.sfx('ding', { volume: 0.4, pitch: 1.6 }); } break;
      case 'howl': case 'howl2': this.sfx('tracks.howl', { volume: 1, pitch: e === 'howl' ? 1 : 1.12 }); for (let i = 0; i < 6; i++) this.time.delayedCall(200 + i * 190, () => { if (this.st !== 'show') return; const w = an.world('head', 100, 0), b = S('bokeh', 9).setPosition(w.x, w.y).setTint(0xe8f2ff).setAlpha(0.45).setScale(0.4); this.tweens.add({ targets: b, x: w.x + 40 + this.R() * 40, y: w.y - 90, scale: 2, alpha: 0, duration: 1300 }); }); if (e === 'howl2') this.time.delayedCall(700, () => this.sfx('tracks.howl', { volume: 0.25, pitch: 1.3 })); break;
      case 'scratch': this.sfx('grate', { volume: 0.25, pitch: 1.2 }); break;
      case 'yawn': this.sfx('tracks.yawn'); break;
      case 'plop': this.sfx('thud', { volume: 0.6, pitch: 0.8 }); this.burst(x - 20, foot, 22, 0.9); buzz(30); break;
      case 'creak': this.sfx('tracks.leshy', { volume: 0.5, pitch: 1.4 }); break;
      case 'leshy': this.sfx('tracks.leshy'); this.burst(x, foot, 20, 0.9); buzz([30, 60, 30]); break;
      case 'wink': this.sfx('magic'); this.juice.sparkle(x + 40, foot - 170, 0xb8ff8c, 14); break;
      case 'step': this.sfx('thud', { volume: 0.4 }); this.juice.puff(x, foot, 0xffffff, 5); break;
    }
   
  }
  private pop(): void { this.sfx('tracks.pencil'); buzz(22); this.flash.setFillStyle(0xfffaf0).setAlpha(0.55); this.tweens.add({ targets: this.flash, alpha: 0, duration: 260 }); }
  /** TAP: this instant goes on paper */
  private snap(auto = false): void {
    if (this.showT < 0.1 || this.freezeT > 0 || this.shots.length >= this.sheets || !this.an) return; const sp = this.q, t = Math.min(this.showT, SHOWS[sp].dur - 0.1), m = SHOWS[sp].moments.find((q) => t >= q.a && t <= q.b && (q.id !== 'antler' || this.antler)); let stars = 1, id = 'portrait';
    if (m) { const off = Math.abs(t - m.peak); stars = off <= m.tol ? 3 : 2; id = m.id === 'drum' && this.night === 'moon' ? 'moon' : m.id; }
    const dup = this.shots.find((q) => q.id === id && id !== 'portrait'); if (dup) { if (stars > dup.stars) { dup.id = 'portrait'; dup.stars = 1; } else { id = 'portrait'; stars = 1; } }
    const i = this.shots.length, slot = this.slots[i], key = this.sketch(this.an, 1), im = this.add.image(slot.x, slot.y, key).setScale(this.slotS).setScrollFactor(0).setDepth(DEP.stage + 33), w = im.width, h = im.height, pen = this.add.image(slot.x, slot.y, 'tracks.sense', 'pen').setTint(0x5a3a2c).setScale(0.9).setScrollFactor(0).setDepth(DEP.stage + 35).setOrigin(0.2, 0.8); this.stage.push(im, pen); this.shots.push({ key, id, stars }); this.pop(); this.freezeT = auto ? 0 : 0.42;
    const st = { k: 0 }; im.setCrop(0, 0, 0, h); this.tweens.add({ targets: st, k: 1, duration: 480, onUpdate: () => { im.setCrop(0, 0, w * st.k, h); pen.setPosition(slot.x + (st.k - 0.5) * w * this.slotS, slot.y + Math.sin(st.k * 60) * 60 * this.slotS); }, onComplete: () => pen.destroy() });
    const txt = this.add.text(W / 2, STAGE - 34, this.tt(auto ? 'auto' : id !== 'portrait' ? (stars === 3 ? 'good' : 'ok') : 'portrait'), { fontFamily: FONT_TITLE, fontSize: '40px', color: stars === 3 ? '#ffe08a' : '#fff4e2', stroke: INK, strokeThickness: 7 }).setOrigin(0.5).setScrollFactor(0).setDepth(DEP.stage + 45).setScale(0.4); this.stage.push(txt); this.tweens.add({ targets: txt, scale: 1, y: txt.y - 30, duration: 260, ease: 'Back.easeOut' }); this.tweens.add({ targets: txt, alpha: 0, delay: 1000, duration: 260 });
    if (stars === 3) { this.sfx('star'); this.juice.sparkle(slot.x + this.cameras.main.scrollX, slot.y, 0xffd66a, 12); }
    if (!auto && this.shots.length >= this.sheets) { this.paused = true; this.time.delayedCall(this.fast ? 500 : 1100, () => { this.paused = false; if (this.st === 'show') this.endShow(); }); }
  }
  private sketch(rig: Rig, k: number): string {
    const [cv, c] = canvas(200, 196), sp = rig.sp, b = rig.at('body'), s = (sp === 'elk' ? 0.355 : sp === 'hare' ? 0.6 : sp === 'squirrel' ? 0.58 : sp === 'leshy' ? 0.72 : sp === 'badger' ? 0.58 : sp === 'grouse' ? 0.62 : 0.5) * k, dy = sp === 'elk' ? -40 : sp === 'hare' ? -58 : sp === 'squirrel' ? -52 : sp === 'leshy' ? -90 : sp === 'fox' && b.y > -60 ? -50 : -16, dx = sp === 'squirrel' ? -20 : sp === 'hare' ? 34 : sp === 'elk' ? 54 : 22;
    rig.draw(c, 100 - (b.x + dx) * s * rig.flip, 104 - (b.y + dy) * s, s);
    // the snow cap, the mouse and the shed antler belong in the picture too
    if (rig === this.an) for (const n of ['cap', 'nose', 'mouse', 'antler', 'flakeN']) { const e = this.extra[n]; if (!e?.active || !e.visible) continue; const f = e.frame, q = s / rig.size; c.save(); c.translate(100 - (b.x + dx) * s * rig.flip + (e.x - rig.box.x) * q, 104 - (b.y + dy) * s + (e.y - rig.box.y) * q); c.rotate(e.rotation); c.scale(e.scaleX * q * (e.flipX ? -1 : 1), e.scaleY * q); c.drawImage(f.source.image as CanvasImageSource, f.cutX, f.cutY, f.cutWidth, f.cutHeight, -e.originX * f.realWidth + f.x, -e.originY * f.realHeight + f.y, f.cutWidth, f.cutHeight); c.restore(); }
    if (sp === 'fox' && b.y > -60) { c.globalCompositeOperation = 'destination-out'; c.fillRect(0, 104 - (b.y + dy) * s - 4, 200, 200); c.globalCompositeOperation = 'source-over'; }
    const gy = Math.min(186, 104 - (b.y + dy) * s); c.strokeStyle = 'rgba(70,80,120,0.6)'; c.lineWidth = 2; c.beginPath(); c.moveTo(12, gy); c.quadraticCurveTo(100, gy + 7, 188, gy - 1); c.stroke();
    const key = 'tracks.sk.' + this.skN++; this.textures.addCanvas(key, pencil(cv, this.skN)); return key;
  }
  private sketchPose(sp: SpeciesId, pose: Pose, front: boolean, k = 1, away = false): string { const r = new Rig(this, this.F.P, sp, -900, -900, 1); r.pose = pose; if (front) r.look(true); r.update(0.2); if (away) { r.flip = -1; } r.update(0); (r as unknown as { blinkT: number }).blinkT = 9; r.update(0); const key = this.sketch(r, k); r.destroy(); return key; }
  private endShow(): void {
    if (this.st !== 'show') return; this.st = 'page'; this.setHint(''); const sp = this.q, best = this.shots.reduce((a, b) => (b.stars > a ? b.stars : a), 1), tier = this.sheets; this.data_.seen[sp] = (this.data_.seen[sp] ?? 0) + 1;
    this.finishQuarry({ sp, read: this.readScore(), close: [0.45, 0.75, 1][tier - 1], moment: [0.35, 0.72, 1][best - 1], fled: false, steps: this.steps, sketches: this.shots });
  }

  // ───────────────────────────── the notebook ─────────────────────────────
  private finishQuarry(r: Result): void {
    this.st = 'page'; this.results.push(r); const fresh = new Set<string>(); for (const s of r.sketches) if (s.id !== 'portrait' && s.id !== 'tail') { const k = `${r.sp}.${s.id}`; if (!this.data_.sk[k]) fresh.add(s.id); this.data_.sk[k] = Math.max(this.data_.sk[k] ?? 0, s.stars); }
    const rec = !r.fled && r.sp !== 'leshy' && (this.data_.near === undefined || r.steps < this.data_.near); if (rec) this.data_.near = r.steps; this.refreshBook();
    this.showPage(r, fresh, rec && this.level > 0, () => { this.stage.forEach((o) => { this.tweens.killTweensOf(o); o.destroy(); }); this.stage = []; this.an?.destroy(); this.an = undefined; this.btn.setVisible(false); for (const s of r.sketches) this.textures.remove(s.key); this.nextQuarry(); });
  }
  private sheet(): { c: Phaser.GameObjects.Container; k: number } {
    const k = Math.min(1, (H - 230) / 860), c = this.add.container(W / 2, H / 2 + 40).setDepth(DEP.page).setScrollFactor(0), shade = this.add.rectangle(0, 0, W * 3, H * 3, 0x0a1026, 0.62); c.add([shade, this.add.image(0, 0, 'tracks.page').setScale(k)]); return { c, k };
  }
  private ink(c: Phaser.GameObjects.Container, x: number, y: number, s: string, size: number, col = INK, w = 520): Phaser.GameObjects.Text { const t = this.add.text(x, y, s, { fontFamily: FONT_TITLE, fontSize: `${size}px`, color: col, align: 'center', wordWrap: { width: w }, lineSpacing: -8 }).setOrigin(0.5); c.add(t); return t; }
  private showPage(r: Result, fresh: Set<string>, rec: boolean, done: () => void): void {
    const { c, k } = this.sheet(); c.y += H; this.tweens.add({ targets: c, y: H / 2 + 40, duration: 420, ease: 'Cubic.easeOut' }); this.sfx('paper'); const n = r.sketches.length;
    this.ink(c, 0, -372 * k, this.tt('sp.' + r.sp), 74 * k); const pr = this.add.image(214 * k, -372 * k, 'tracks.big', r.sp === 'leshy' ? 'leshyR' : r.sp).setScale(0.62 * k).setTint(0x8a7a9a).setAlpha(0.65).setAngle(14); c.add(pr);
    const spots = n === 1 ? [[0, -110]] : n === 2 ? [[-140, -164], [140, -8]] : [[-144, -204], [144, -110], [-128, 98]], sc = n === 1 ? 1.75 : n === 2 ? 1.3 : 1.12;
    r.sketches.forEach((s, i) => { const [x, y] = spots[i].map((v) => v * k), im = this.add.image(x, y, s.key).setScale(0.01).setAngle(i % 2 ? 3 : -3); c.add(im); this.tweens.add({ targets: im, scale: sc * k, delay: 260 + i * 170, duration: 320, ease: 'Back.easeOut' });
      const cap = s.id === 'tail' ? this.tt(['elk', 'leshy'].includes(r.sp) ? 'tail.' + r.sp : 'tail') : s.id === 'portrait' ? this.tt('portrait') : this.tt(`m.${r.sp}.${s.id}`), ty = y + (n === 1 ? 196 : n === 2 ? 150 : 140) * k, t = this.ink(c, x, ty, cap, (n === 1 ? 44 : 31) * k, INK, n === 1 ? 520 * k : 264 * k);
      for (let q = 0; q < 3 && s.stars > 0; q++) { const st = this.add.image(x + (q - 1) * 30 * k, ty + t.height / 2 + 12 * k, 'star').setScale(0.4 * k).setTint(q < s.stars ? 0xe0a030 : 0xc8b898); c.add(st); }
      if (fresh.has(s.id)) this.time.delayedCall(700 + i * 200, () => { if (!c.active) return; const b = this.ink(c, x + (n === 1 ? 150 : i === 2 ? 124 : 84) * k, y - (n === 1 ? 150 : 116) * k, this.tt('new'), (n === 1 ? 40 : 34) * k, '#c23a3a').setAngle(14).setScale(2.2).setAlpha(0); this.tweens.add({ targets: b, scale: 1, alpha: 1, duration: 180, ease: 'Cubic.easeIn', onComplete: () => { this.sfx('thud', { volume: 0.5, pitch: 1.4 }); buzz(20); } }); }); });
    if (rec) this.ink(c, n === 3 ? 140 * k : 0, (n === 3 ? 190 : n === 1 ? 250 : 276) * k, this.tt('record', { n: r.steps }), 34 * k, '#2f6b4f', (n === 3 ? 250 : 520) * k); this.ink(c, 0, 336 * k, this.tt('f.' + r.sp), 33 * k, '#6a5a7a'); this.ink(c, 226 * k, 392 * k, this.tt('tap'), 32 * k, '#8a5a3a');
    let over = false; const close = () => { if (over) return; over = true; this.onTap = undefined; this.sfx('paper', { volume: 0.5 }); this.tweens.add({ targets: c, y: -H, duration: 320, ease: 'Cubic.easeIn', onComplete: () => { c.destroy(); done(); } }); }; this.time.delayedCall(this.fast ? 300 : 800, () => { this.onTap = close; }); this.time.delayedCall(this.fast ? 1500 : 9000, close);
  }
  private nextQuarry(): void {
    if (this.qi + 1 >= this.seq.length) { this.finish(); return; } this.qi++; this.st = 'walk'; this.kid.setVisible(true).setAlpha(0); this.dark.setVisible(true); this.pan(() => { this.setupTrack(); this.enterField(() => { this.st = 'track'; }); });
  }
  private finish(): void {
    this.st = 'end'; const n = this.results.length, q = this.results.reduce((a, r) => a + 0.25 * r.read + 0.35 * r.close + 0.4 * r.moment, 0) / n; this.clearField(); this.cameras.main.scrollX = 0; this.kid.setPosition(W / 2, this.B - 40).setScale(0.62).setAlpha(1).setVisible(true).setDepth(200); this.lampOn = 1; this.kid.cheer(); this.q01 = q;
    this.note(this.tt('bookN', { n: pagesDone(this.data_), m: PAGE_TOTAL }), 5000, 'good'); this.complete({ quality: q }, { sk: this.data_.sk, seen: this.data_.seen, tails: this.data_.tails, near: this.data_.near } satisfies Book);
  }
  private openBook(): void {
    this.holding = false; const { c, k } = this.sheet(); this.overlay = c; this.sfx('paper'); this.ink(c, 0, -388 * k, this.tt('book'), 31 * k, INK, 640); this.noteBox?.setVisible(false); const all = PAGES.flatMap((p) => MOMENTS[p].map((m) => [p, m] as const)), keys: string[] = [];
    all.forEach(([p, m], i) => { const x = (-190 + (i % 3) * 190) * k, y = (-294 + Math.floor(i / 3) * 124) * k, st = this.data_.sk[`${p}.${m}`]; const g = this.add.graphics({ x, y }); g.lineStyle(2, 0x8a6a58, 0.35).strokeRoundedRect(-88 * k, -54 * k, 176 * k, 108 * k, 10); c.add(g);
      if (!st) { c.add(this.add.image(x, y, 'tracks.big', p === 'leshy' ? 'leshyL' : p).setScale(0.52 * k).setTint(0x9a8aa4).setAlpha(p === 'leshy' && this.level < 3 ? 0 : 0.34)); this.ink(c, x + 60 * k, y - 28 * k, '?', 38 * k, '#a08a9a'); return; }
      this.time.delayedCall(60 + i * 45, () => { if (this.overlay !== c) return; const mm = p === 'grouse' ? undefined : SHOWS[p].moments.find((z) => z.id === (m === 'moon' ? 'drum' : m)), key = this.sketchPose(p, mm && p !== 'grouse' ? showPose(p, mm.peak) : gallop('grouse', 0.1), !!mm && p !== 'grouse' && showFront(p, mm.peak)); keys.push(key); const im = this.add.image(x, y, key).setScale(0.2 * k); c.add(im); this.tweens.add({ targets: im, scale: 0.56 * k, duration: 200, ease: 'Back.easeOut' }); for (let q = 0; q < st; q++) c.add(this.add.image(x + (-70 + q * 17) * k, y + 42 * k, 'star').setScale(0.24 * k).setTint(0xe0a030)); }); });
    const b = glassLabel(this, this.F.P, 0, 458 * k, this.tt('close'), { size: 30 }); b.setSize(240, 92).setInteractive({ useHandCursor: true }); c.add(b); b.on('pointerup', () => { keys.forEach((q) => this.time.delayedCall(30, () => this.textures.remove(q))); c.destroy(); this.overlay = undefined; this.sfx('paper', { volume: 0.5 }); }); c.setScrollFactor(0, 0, true);
  }

  // ───────────────────────────── frame ─────────────────────────────
  update(_t: number, ms: number): void {
    if (!this.F || !this.kid) return; const raw = Math.min(0.05, ms / 1000), dt = raw * (this.grouse ? this.slow : 1); this.clock += dt; if (this.overlay) { this.expose(); return; }
    if (this.grouse) this.stepGrouse(raw);
    if (this.st === 'track') this.stepTrack(dt); else if (this.st === 'stealth') this.stepStealth(dt); else if (this.st === 'flee') this.stepFlee(dt); else if (this.st === 'show') this.stepShow(dt); else if (this.st === 'page' && this.an) this.an.update(dt);
    this.light(dt); this.expose();
  }
  private light(dt: number): void {
    const k = this.kid, s = k.scaleY, vis = k.visible && this.st !== 'show' && this.st !== 'page', on = this.lampOn; const lk = this.lampK += (on - this.lampK) * Math.min(1, dt * 4); const dir = (this.kidRig.scaleX || 1) > 0 ? 1 : -1;
    const X = k.x + dir * 72 * s, Y = k.y - 112 * s + this.kidRig.y * s, fl = 1 + Math.sin(this.clock * 9) * 0.03 + Math.sin(this.clock * 23) * 0.02; this.lampX += (X - this.lampX) * Math.min(1, dt * 14); this.lampY = k.y - 6; this.shadow.sync();
    this.lamp.setPosition(X, Y).setScale(s * 1.35).setDepth(k.depth + 0.5).setVisible(vis && lk > 0.3).setAlpha(k.alpha).setAngle(Math.sin(this.clock * 5) * Math.min(12, this.speed / 22)); this.lampHalo.setPosition(X, Y + 46 * s).setAlpha(0.85 * lk * fl * k.alpha).setVisible(vis).setDepth(k.depth + 0.6);
    this.lampPool.setPosition(this.lampX, k.y).setAlpha(0.5 * lk * fl * k.alpha).setVisible(vis); this.lampWarm.setPosition(this.lampX, k.y).setAlpha(0.5 * lk * fl * k.alpha).setVisible(vis); this.dark.setPosition(this.lampX, k.y - 8).setAlpha(Math.min(1, lk * (this.night === 'moon' ? 0.78 : 1)) * (this.st === 'end' ? 0.5 : 1));
    // raking light: the far wall of each print lights up, the near one falls into shadow
    const track = lk > 0.3, base = this.night === 'moon' ? 0.4 : 0.27; const lit = (p: Print) => { if (!p.hol.visible) return; const dx = p.x - this.lampX, dy = (p.y - this.lampY) * 1.45, d = Math.hypot(dx, dy) || 1, q = track ? Math.max(0, 1 - d / 330) : 0, z = p.hol.scale * 3.4, m = Math.min(1, d / 40); p.rim.setPosition(p.x + (track ? (dx / d) * z * m : z * 0.5), p.y + (track ? (dy / d) * z * 0.75 * m : z * 0.8)).setAlpha((track ? 0.12 + Math.pow(q, 0.8) * 0.95 : 0.55) * (p.fresh < 0.6 ? 0.55 : 1)); if (track) p.rim.setTint(mix(this.F.P.snowLit, 0xffd9a0, Math.min(1, q * 1.6))); p.hol.setAlpha((track ? base + Math.pow(q, 0.7) * 0.75 : 0.5) * (p.own ? 0.6 : p.fresh < 0.6 ? 0.42 : 1)); };
    if (vis) { this.prints.forEach(lit); this.own.forEach(lit); if (track) for (const c of this.clues) { const d = Math.hypot(c.x - this.lampX, (c.y - this.lampY) * 1.4); c.im.setTint(mix(mix(this.F.P.sprite, this.F.P.snowDeep, 0.4), 0xffe6c4, Phaser.Math.Clamp(1.25 - d / 300, 0, 1))); } }
  }
  private expose(): void {
    const sx = this.cameras.main.scrollX, p = (o: Pt) => ({ x: Math.round(o.x - sx), y: Math.round(o.y) }), sh = this.st === 'show' ? SHOWS[this.q].moments.filter((m) => m.id !== 'antler' || this.antler) : [];
    (window as unknown as { __tracks?: unknown }).__tracks = {
      state: this.overlay ? 'book' : this.st, done: this.st === 'end', H, T: this.T, B: this.B, qi: this.qi, target: this.q, seq: this.seq, night: this.night, level: this.level, kid: p(this.kid), exits: this.exits.map((e) => ({ x: e.x - sx, y: this.T - 16, ok: e.ok, closed: e.closed })), trail: this.st === 'track' ? this.trailPts.map(p) : [], clues: this.clues.map((c) => ({ ...p(c), found: c.found })), guessed: this.guessed, chips: this.chips.map((c) => ({ sp: c.sp, x: c.x, y: c.y, ok: c.sp === this.q, out: c.out })),
      animal: p(this.a), covers: this.covers.map(p), twigs: this.twigs.filter((t) => !t.done).map(p), crusts: this.crusts.map(p), mound: this.mound ? p(this.mound) : null, mode: this.mode, fear: Math.round(this.fear * 100) / 100, seen: this.seen, hidden: this.hidden, dist: this.a ? Math.round(this.dist(this.kid, this.a)) : 0, tier: this.tier, gust: this.gustT > 0, grouse: !!this.grouse && !this.grouse.got, btn: { x: W / 2, y: this.rows.bottom - 56 },
      showT: this.showT, sheets: this.sheets, shots: this.shots.map((s) => [s.id, s.stars]), moments: sh.map((m) => ({ id: m.id, peak: m.peak, a: m.a, b: m.b })), tap: !!this.onTap, wrongs: this.wrongs, results: this.results.map((r) => ({ sp: r.sp, read: r.read, close: r.close, moment: r.moment, fled: r.fled })), quality: this.q01, book: this.data_, bookBtn: { x: this.bookBtn?.x, y: this.bookBtn?.y }, closeBtn: { x: W / 2, y: H / 2 + 40 + 458 * Math.min(1, (H - 230) / 860) },
    };
  }
}
