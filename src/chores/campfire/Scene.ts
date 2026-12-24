import Phaser from 'phaser';
import { ChoreScene } from '../../core/ChoreScene';
import { audio } from '../../core/audio';
import type { Juice } from '../../core/juice';
import type { uiRows } from '../../core/layout';
import { applyCinematicLook } from '../../core/look';
import { store } from '../../core/save';
import { FONT_UI, H, W } from '../../core/style';
import { canvas, glassPanel, mix, rng } from '../../forest';
import { createKid, preloadKid, type Kid } from '../../kid';
import { openBook } from './book';
import { Camp, FX, FY } from './camp';
import { FireView } from './fireview';
import { Bubble, Guest, GUESTS, guestDef, moodOf, readTime, woodIcon, type Give, type Look, type Mood } from './guests';
import { HERBS, IK, item, kettle, mat, sledIcon, stones, tripod, type Herb } from './items';
import { BASS, WALTZ } from './sfx';
import { Fire, KINDS, type Kind, type Piece } from './sim';
import { addTex, bake, Q, T } from './tex';
import { Woods } from './woods';

export interface Album { v: 1; nights: number; /** happy visits */ seen: Record<string, number>; gifts: Record<string, boolean>; /** good logs saved for tomorrow */ keep: number; taught: Record<string, number>; best?: number }
type Weather = 'calm' | 'wind' | 'sleet' | 'wet' | 'match';
type Stock = Kind | Herb | 'match' | 'toast' | 'feather' | 'go';
interface Slot { key: Stock; x: number; y: number; n: number; wet: number; box: Phaser.GameObjects.Container; icon: Phaser.GameObjects.Image; label: Phaser.GameObjects.Text; frost?: Phaser.GameObjects.Image }
type Drag = { kind: 'air'; still: number; hard: number } | { kind: 'piece'; p: Piece; ox: number; oy: number; from?: Stock; tx: number; ty: number } | { kind: 'item'; key: Stock; im: Phaser.GameObjects.Image; wet: boolean } | { kind: 'match'; im: Phaser.GameObjects.Image } | { kind: 'toast'; ox: number; oy: number } | { kind: 'kettle' } | { kind: 'poker' };
const NIGHT = 190, KX = FX, KY = FY - 262, LIFT = 74;

/**
 * CAMPFIRE. One night (≈ 190 s after the first flame) at a fire that is really simulated (sim.ts, no scripting per build).
 *   drag wood in (sticks hang from the upper end, logs lie) · drag a match to it · slow drag in the air = breath · a still finger = a palm against the wind · poker, potatoes, bread, kettle
 *   How bright, how smoky, how quiet the fire is decides who comes (guests.ts); the sled goes into the dark for more wood (woods.ts); the guest book (book.ts) is the collection.
 * URL: cfSeed=7 (deterministic) · cfNight=0..n · cfWeather=wind|sleet|wet|match|calm · cfLen=40 (seconds) · cfSpeed=3 · cfGifts=1 (every gift) · cfMet=8 · cfGuest=wolf (comes at once) · cfBuild=tent|well|nodya|heap
 * Test hook: window.__campfire (see expose()).
 */
export default class CampfireScene extends ChoreScene {
  sim!: Fire; fv!: FireView; camp!: Camp; album!: Album; q!: URLSearchParams; rnd!: () => number; met: Record<string, boolean> = {};
  private kid!: Kid; private kidTints: { im: Phaser.GameObjects.Image; c: number }[] = []; private kidBub!: Bubble; private slots: Slot[] = []; private drag: Drag | null = null; private px = 0; private py = 0; private vx = 0; private vy = 0; private hist: { x: number; y: number; t: number }[] = [];
  private guests: Guest[] = []; private charge: Record<string, number> = {}; private visited: Record<string, boolean> = {}; private fresh: Record<string, boolean> = {}; private w!: Look; private lastGuest = -6; private maxGuests = 4;
  private t = 0; private lit = false; private everLit = false; private dead = 0; private over = false; private alive = 0; private care: number[] = []; private happyN = 0; private weather: Weather = 'calm'; private gusts: number[] = []; private gust = 0; private gustDir = 1; private sleetAt = 0; private speed = 1; private len = NIGHT;
  private tea = { heat: 0.12, herb: null as Herb | null, cool: 0 }; private kc!: Phaser.GameObjects.Container; private kLit!: Phaser.GameObjects.Image; private kHerb!: Phaser.GameObjects.Image; private toast: { c: Phaser.GameObjects.Container; im: Phaser.GameObjects.Image; stick: Phaser.GameObjects.Graphics; cook: number; char: number; x: number; y: number; held: boolean; rang: boolean } | null = null; private steam!: Phaser.GameObjects.Particles.ParticleEmitter; private puffs!: Phaser.GameObjects.Particles.ParticleEmitter; private wind!: Phaser.GameObjects.Particles.ParticleEmitter; private sleet!: Phaser.GameObjects.Particles.ParticleEmitter; private spark2!: Phaser.GameObjects.Particles.ParticleEmitter;
  private lits: Phaser.GameObjects.Image[] = []; private palm!: Phaser.GameObjects.Image; private poker!: Phaser.GameObjects.Image; private pokeHome = { x: 262, y: FY + 88 }; private woods!: Woods; private moon!: Phaser.GameObjects.Image; private moodTxt!: Phaser.GameObjects.Text; private mood: Mood = 'dark'; private hintKey = ''; private hintHold = 0; private blown = 0; private ghost?: { im: Phaser.GameObjects.Image; key: string }; private eyes: { a: Phaser.GameObjects.Image; b: Phaser.GameObjects.Image; on: number }[] = []; private potDone = new Set<number>(); private roarT = 0; private boilT = 0; private breathT = 0; private tintT = 0; private book: ReturnType<typeof openBook> | null = null; private bookBtn = { x: 0, y: 0 }; private waltzed = false; private lastSnap = 0; private saved = 0;
  constructor() { super('campfire'); }
  preload(): void { preloadKid(this); }

  tr = (k: string, v?: Record<string, string | number>): string => this.tt(k, v);
  snd(n: string, volume = 1, pitch = 1): void { this.sfx(n, { volume, pitch }); }
  get ui(): ReturnType<typeof uiRows> { return this.rows; }
  get fx(): Juice { return this.juice; }
  has(id: string): boolean { return !!this.album.gifts[id]; }

  protected build(): void {
    // Phaser keeps the instance between visits: start clean
    Object.assign(this, { slots: [], drag: null, guests: [], charge: {}, visited: {}, fresh: {}, lastGuest: -6, t: 0, lit: false, everLit: false, dead: 0, over: false, alive: 0, care: [], happyN: 0, gusts: [], gust: 0, sleetAt: 0, tea: { heat: 0.12, herb: null, cool: 0 }, toast: null, lits: [], mood: 'dark', hintKey: '', hintHold: 0, blown: 0, ghost: undefined, eyes: [], roarT: 0, boilT: 0, tintT: 0, book: null, waltzed: false, met: {}, kidTints: [], hist: [], lastSnap: 0 }); this.potDone = new Set();
    const q = (this.q = new URLSearchParams(location.search)), s = store.chore('campfire').state as Partial<Album> | undefined; this.album = { v: 1, nights: s?.nights ?? 0, seen: { ...s?.seen }, gifts: { ...s?.gifts }, keep: s?.keep ?? 0, taught: { ...s?.taught }, best: s?.best };
    if (q.get('cfNight')) this.album.nights = Number(q.get('cfNight')); if (q.get('cfGifts')) for (const g of GUESTS) this.album.gifts[g.id] = true; for (const g of GUESTS.slice(0, Number(q.get('cfMet')) || 0)) this.album.seen[g.id] = Math.max(1, this.album.seen[g.id] ?? 0);
    const night = this.album.nights, seed = Number(q.get('cfSeed')) || Math.floor(Math.random() * 1e9) + 1; this.rnd = rng(seed); this.speed = Number(q.get('cfSpeed')) || 1; this.len = Number(q.get('cfLen')) || NIGHT; this.tweens.timeScale = this.time.timeScale = this.speed;
    const r = this.rnd, pool: Weather[] = night === 0 ? ['calm'] : night === 1 ? ['wind'] : night === 2 ? ['wet'] : ['calm', 'wind', 'sleet', 'wet', 'match', 'wind']; this.weather = (q.get('cfWeather') as Weather) ?? pool[Math.floor(r() * pool.length)];
    if (this.weather === 'wind') for (let t = 26; t < this.len - 15; t += 24 + r() * 14) this.gusts.push(t); if (this.weather === 'sleet') { this.sleetAt = this.len * (0.32 + r() * 0.15); this.gusts.push(this.sleetAt + 8); }
    this.maxGuests = night === 0 ? 3 : 4; this.w = { light: 0, embers: 0, smoke: 0, height: 0, cones: 0, t: 0, met: 0 };
    audio.stopMusic();
    this.camp = new Camp(this, 5 + (night % 3) * 2, () => {}); const P = this.camp.P; this.sim = new Fire(r); this.fv = new FireView(this, this.sim, P, FX, FY);
    const pair = (k: [string, string], x: number, y: number, ox: number, oy: number, sc: number, d: number) => { const a = this.add.image(x, y, k[0]).setOrigin(ox, oy).setScale(sc).setDepth(d), b = this.add.image(x, y, k[1]).setOrigin(ox, oy).setScale(sc).setDepth(d); this.lits.push(b); return [a, b] as const; };
    pair(stones(this, P, false), FX, FY - 2, 0.5, 0.5, 0.98 / 1.3, 90); pair(stones(this, P, true), FX, FY + 2, 0.5, 0.5, 0.98 / 1.3, 136); pair(tripod(this, P), KX, KY - 128, 0.5, 0, 1 / 1.2, 60);
    this.buildKettle(); this.buildKid(); this.buildTray(); this.buildTop(); this.buildAir(); this.woods = new Woods(this);
    this.poker = this.add.image(this.pokeHome.x, this.pokeHome.y, bake(this, 'poker', 190, 26, (c) => { c.fillStyle = '#20263c'; c.beginPath(); c.roundRect(10, 10, 160, 7, 3); c.fill(); c.beginPath(); c.moveTo(12, 17); c.quadraticCurveTo(0, 16, 4, 2); c.lineTo(9, 4); c.quadraticCurveTo(8, 10, 16, 10); c.fill(); c.fillStyle = '#8c98bc'; c.fillRect(16, 10.5, 126, 1.8); c.fillStyle = '#8a5638'; c.beginPath(); c.roundRect(142, 7, 44, 13, 6); c.fill(); c.fillStyle = '#c08a5c'; c.fillRect(148, 8.5, 32, 3); })).setScale(IK).setAngle(-9).setDepth(610);
    if (night === 0 && !q.get('cfBuild')) this.tent([-74, -46, 46, 74]); const B = q.get('cfBuild'); if (B) this.prebuild(B);
    this.wire(); applyCinematicLook(this, { phase: 'night', grain: 0.1, vignette: 0.9 });
    this.kidSay(this.tr('night', { n: night + 1 }) + '. ' + this.tr('w.' + this.weather), 2.6);
    if (this.album.keep) this.time.delayedCall(3200, () => this.kidSay(this.tr('k.saved'), 1.8));
    this.events.once('update', () => this.pin()); this.events.on('update', this.frame, this); this.events.once('shutdown', () => { this.events.off('update', this.frame, this); this.tweens.timeScale = this.time.timeScale = 1; }); this.expose();
    const want = q.get('cfGuest'); if (want) this.time.delayedCall(700, () => { if (guestDef(want)) this.invite(want); });
  }

  // ───────────── things in the clearing ─────────────
  private tent(xs: number[]): void { for (const x of xs) { const p = this.sim.make('stick', x * 0.6, -70, x < 0 ? -1.1 + Math.abs(x) / 600 : Math.PI + 1.1 - Math.abs(x) / 600); p.asleep = p.planted = true; } }
  prebuild(b: string): void {
    const m = this.sim.make.bind(this.sim); if (b === 'tent') { m('bark', 0, -8); m('bark', 10, -20); this.tent([-80, -55, -32, 32, 55, 80]); if (this.has('badger')) { m('resin', -10, -30); m('resin', 10, -50, 1.2); } }
    if (b === 'well') { m('bark', 0, -8); m('bark', 20, -8); m('round', -75, -20); m('round', 75, -20); m('stick', 0, -20); m('stick', 10, -30); m('log', 0, -60); m('round', -60, -100); m('round', 60, -100); m('log', 0, -140); }
    if (b === 'nodya') { m('bark', 0, -8); m('resin', 0, -14); m('resin', 50, -14); m('big', 0, -30); m('big', 0, -90); m('stick', -30, -130); }
    if (b === 'heap') { m('bark', 0, -8); for (let i = 0; i < 9; i++) m('stick', ((i % 3) - 1) * 14, -30 - i * 18, (i % 2) * 0.2, i < 4 ? 0.5 : 0); }
  }
  private buildKettle(): void {
    const [a, b] = kettle(this, this.has('teller')), k = 0.8 / 1.6; const base = this.add.image(0, 0, a).setOrigin(62 / 130, 16 / 130).setScale(k); this.kLit = this.add.image(0, 0, b).setOrigin(62 / 130, 16 / 130).setScale(k); this.kHerb = this.add.image(0, 62, item(this, 'mint')).setScale(IK * 0.5).setVisible(false);
    this.kc = this.add.container(KX, KY, [base, this.kLit, this.kHerb]).setDepth(135).setBlendMode(Phaser.BlendModes.NORMAL);
    this.steam = this.add.particles(0, 0, 'bokeh', { speedY: { min: -70, max: -40 }, speedX: { min: -14, max: 20 }, scale: { start: 0.18, end: 1.1 }, alpha: { start: 0.5, end: 0 }, lifespan: 1300, tint: 0xe8f0ff, emitting: false, maxParticles: 40 }).setDepth(900);
  }
  private kidY(): number { return Math.min(FY + 158, this.rows.bottom - 26 - 116 - 62); }
  private buildKid(): void {
    const P = this.camp.P, x = 74, y = this.kidY(), k = 0.45; this.add.image(x - 34, y + 6, 'glow').setTint(P.snowDeep).setDisplaySize(140, 40).setAlpha(0.8).setDepth(618); this.kid = createKid(this, x, y, { scale: k }).setDepth(620);
    const walk = (g: Phaser.GameObjects.GameObject) => { if (g instanceof Phaser.GameObjects.Container) g.list.forEach(walk); else if (g instanceof Phaser.GameObjects.Image) this.kidTints.push({ im: g, c: g.tintTopLeft }); }; walk(this.kid); this.kidBub = new Bubble(this); this.kid.lookAt(FX);
  }
  kidSay(text: string, secs = readTime(text)): void { this.kidBub.say(text, 100, this.kidY() - 330 * 0.45 - 6, secs); }
  /** The base puts the back pill and the hint into the world; the camera walks into the woods, so they are pinned. */
  private pin(): void { for (const o of this.children.list) { const q = o as Phaser.GameObjects.Image; if (q.depth >= 2000 && q.setScrollFactor) q.setScrollFactor(0); } }
  private buildTop(): void {
    const P = this.camp.P, y = this.rows.top + 38, x = this.rows.right - 92 - 12 - 130, g = glassPanel(this, P, x, y, 250, 76).setDepth(2000).setScrollFactor(0); void g;
    const arc = this.add.graphics().setDepth(2001).setScrollFactor(0); for (let i = 0; i <= 18; i++) { const a = Math.PI * (1 - i / 18); arc.fillStyle(0xbfd8ff, 0.5).fillCircle(x + Math.cos(a) * 98, y + 8 - Math.sin(a) * 28, i % 3 ? 1.3 : 2.4); }
    this.moon = this.add.image(x - 98, y + 8, 'dot').setTint(0xfff2cc).setScale(0.75).setDepth(2002).setScrollFactor(0); this.moonAt = { x, y };
    this.moodTxt = this.add.text(x, y + 20, '', { fontFamily: FONT_UI, fontSize: '22px', fontStyle: 'bold', color: '#ffe6b8' }).setOrigin(0.5).setDepth(2002).setScrollFactor(0);
    const bx = this.rows.right - 42; this.bookBtn = { x: bx, y }; glassPanel(this, P, bx, y, 84, 76).setDepth(2000).setScrollFactor(0); this.add.image(bx, y, item(this, 'book')).setScale(IK * 0.9).setDepth(2001).setScrollFactor(0); const z = this.add.zone(bx, y, 100, 100).setInteractive().setDepth(2003).setScrollFactor(0); z.on('pointerup', () => { if (!this.over && !this.book) { this.book = openBook(this, {}, () => { this.book = null; }, false); this.endDrag(true); } });
  }
  private moonAt = { x: 0, y: 0 };
  private buildAir(): void {
    this.palm = this.add.image(0, 0, item(this, 'mitten')).setScale(IK * 1.05).setDepth(930).setAlpha(0);
    this.puffs = this.add.particles(0, 0, 'bokeh', { speedX: { onEmit: () => this.vx * 0.55 + (Math.random() - 0.5) * 40 }, speedY: { onEmit: () => this.vy * 0.55 + (Math.random() - 0.5) * 40 }, scale: { start: 0.2, end: 0.9 }, alpha: { start: 0.26, end: 0 }, lifespan: 520, tint: 0xe8f2ff, emitting: false, maxParticles: 30 } as Phaser.Types.GameObjects.Particles.ParticleEmitterConfig).setDepth(145);
    this.wind = this.add.particles(0, 0, 'dot', { x: { min: -80, max: W + 80 }, y: { min: 160, max: FY + 120 }, speedX: { onEmit: () => this.gustDir * (620 + Math.random() * 420) }, speedY: { min: -20, max: 50 }, scaleX: { min: 0.9, max: 2.4 }, scaleY: 0.05, alpha: { start: 0.5, end: 0 }, lifespan: 700, tint: 0xeaf4ff, emitting: false, maxParticles: 60 } as Phaser.Types.GameObjects.Particles.ParticleEmitterConfig).setDepth(710);
    this.sleet = this.add.particles(0, 0, 'dot', { x: { min: -40, max: W + 160 }, y: -20, speedY: { min: 720, max: 960 }, speedX: { min: -130, max: -70 }, scaleX: 0.08, scaleY: { min: 0.35, max: 0.7 }, rotate: 7, alpha: { min: 0.35, max: 0.7 }, lifespan: 1900, tint: 0xcfe2ff, emitting: false, maxParticles: 170 }).setDepth(705);
    this.spark2 = this.add.particles(0, 0, 'spark', { speed: { min: 20, max: 70 }, scale: { start: 0.45, end: 0 }, lifespan: 700, tint: 0xffe2a0, blendMode: 'ADD', emitting: false, maxParticles: 40 }).setDepth(940);
    for (let i = 0; i < 4; i++) { const m = () => this.add.image(0, 0, 'dot').setTint(0xffe27a).setBlendMode(Phaser.BlendModes.ADD).setScale(0.36, 0).setDepth(-380); this.eyes.push({ a: m(), b: m(), on: 0 }); }
    // dawn
    const [dv, d] = canvas(8, 128), g = d.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, 'rgba(120,120,220,0.35)'); g.addColorStop(0.35, 'rgba(255,150,140,0.55)'); g.addColorStop(0.55, 'rgba(255,196,130,0.7)'); g.addColorStop(1, 'rgba(255,170,140,0.12)'); d.fillStyle = g; d.fillRect(0, 0, 8, 128); this.dawn = this.add.image(0, 0, addTex(this, 'dawn', dv)).setOrigin(0).setDisplaySize(W, H).setBlendMode(Phaser.BlendModes.ADD).setDepth(702).setAlpha(0).setScrollFactor(0);
  }
  private dawn!: Phaser.GameObjects.Image;

  // ───────────── the supplies ─────────────
  private supplies(): Partial<Record<Stock, [number, number]>> {
    const n = this.album.nights, wet = this.weather === 'wet', r = this.rnd, h = (id: string, a: number) => (this.has(id) ? a : 0), v = (a: number, b: number) => a + Math.floor(r() * (b - a + 1)), W2 = (k: number, q = 0.6): [number, number] => [k, wet ? Math.ceil(k * q) : 0];
    const o: Partial<Record<Stock, [number, number]>> = { bark: [(n === 0 || wet ? 4 : 3) + h('hedgehog', 2), 0], stick: W2(v(8, 10), 0.4), cone: [v(4, 5) + h('spark', 4), 0], log: W2(3 + this.album.keep + h('wolf', 2) - (n > 0 ? v(0, 1) : 0), 0.5), round: W2(v(3, 4), 0.4), bough: [2, 0] };
    if (h('badger', 1)) o.resin = [2, 0]; if (h('forester', 1)) o.big = [2, 0];
    o.match = [this.weather === 'match' ? 1 : 3, 0]; o.potato = [2, 0]; o.toast = [2, 0]; o.rowan = [2, 0]; o.mint = [2, 0]; if (h('hare', 1)) o.currant = [1, 0]; if (h('fox', 1)) o.thyme = [1, 0]; if (h('skier', 1)) o.honey = [1, 0]; if (h('firebird', 1)) o.feather = [1, 0]; o.go = [1, 0]; return o;
  }
  private rowY: [number, number] = [0, 0];
  private buildTray(): void {
    const S = this.supplies(), y2 = this.rows.bottom - 26, y1 = y2 - 116; this.rowY = [y1, y2]; const A = (['bark', 'stick', 'cone', 'log', 'round', 'bough', 'resin', 'big'] as Stock[]).filter((k) => S[k]), B = (['match', 'potato', 'toast', ...HERBS, 'feather', 'go'] as Stock[]).filter((k) => S[k]);
    [y1, y2].forEach((y, i) => this.add.image(W / 2, y, mat(this, 704, 100, i + 3)).setDepth(790));
    [A, B].forEach((L, i) => L.forEach((key, j) => { const cw = 676 / L.length, x = 22 + cw * (j + 0.5), y = i ? y2 : y1, [n, wet] = S[key]!; this.addSlot(key, x, y, n, wet, cw); }));
  }
  private addSlot(key: Stock, x: number, y: number, n: number, wet: number, cw: number): void {
    const wood = key in KINDS, sz = Math.min(cw - 10, key === 'potato' ? 58 : key === 'cone' || key === 'round' ? 56 : 92), parts: Phaser.GameObjects.GameObject[] = [], one = (dx: number, dy: number, a: number, look: number) => { const i = woodIcon(this, key, look).setPosition(dx, dy).setAngle(a); i.setScale(sz / i.width); return i; };
    let icon: Phaser.GameObjects.Image, frost: Phaser.GameObjects.Image | undefined; if (wood) { const single = ['cone', 'round', 'potato'].includes(key); parts.push(single ? one(-14, 9, 20, 1) : one(0, 13, key === 'big' ? 0 : 5, 1)); icon = one(single ? 9 : 0, single ? -4 : -5, key === 'stick' ? -10 : key === 'big' ? 0 : -6, 0); parts.push(icon); frost = this.add.image(icon.x, icon.y, T + 'wood', `${key}.0.w`).setScale(icon.scale).setAngle(icon.angle); parts.push(frost); }
    else { icon = this.add.image(0, -4, key === 'go' ? sledIcon(this) : item(this, key)); icon.setScale(Math.min(IK * 1.12, (cw - 8) / icon.width)); parts.push(icon); }
    const label = this.add.text(cw / 2 - 8, 40, '', { fontFamily: FONT_UI, fontSize: '23px', fontStyle: 'bold', color: '#fff2dc', stroke: '#241a34', strokeThickness: 5 }).setOrigin(1, 0.8); parts.push(label);
    const box = this.add.container(x, y, parts).setDepth(800).setBlendMode(Phaser.BlendModes.NORMAL), q: Slot = { key, x, y, n, wet, box, icon, label, frost }; this.slots.push(q); this.refresh(q);
  }
  private refresh(q: Slot): void { q.label.setText(q.key === 'go' ? '' : `${q.n}`); q.box.setAlpha(q.n > 0 ? 1 : 0.35); q.frost?.setVisible(q.wet > 0 && q.wet >= q.n); q.box.list.forEach((o, i) => { if (i === 0 && q.key in KINDS) (o as Phaser.GameObjects.Image).setVisible(q.n > 1); }); }
  slot(k: Stock): Slot | undefined { return this.slots.find((q) => q.key === k); }
  addStock(k: Stock | Kind | Herb, n = 1, wet = false): void {
    let q = this.slot(k); if (!q) { const row = k in KINDS ? 0 : 1, L = this.slots.filter((o) => (o.key in KINDS && o.key !== 'potato') === (row === 0)); const keep = L.map((o) => ({ key: o.key, n: o.n, wet: o.wet })); L.forEach((o) => o.box.destroy()); this.slots = this.slots.filter((o) => !L.includes(o)); keep.splice(row ? Math.max(0, keep.length - 1) : keep.length, 0, { key: k, n: 0, wet: 0 }); const cw = 676 / keep.length; keep.forEach((o, j) => this.addSlot(o.key, 22 + cw * (j + 0.5), this.rowY[row], o.n, o.wet, cw)); q = this.slot(k)!; }
    q.n += n; if (wet) q.wet += n; this.refresh(q); this.tweens.add({ targets: q.box, scale: 1.18, duration: 130, yoyo: true }); this.snd('cf.wood', 0.5, 1.2);
  }

  // ───────────── one thumb ─────────────
  private wire(): void {
    this.input.on('pointerdown', (p: Phaser.Input.Pointer, over: unknown[]) => { if (over.length || this.over || this.book) return; this.px = p.worldX; this.py = p.worldY; this.vx = this.vy = 0; this.hist = [{ x: p.worldX, y: p.worldY, t: this.time.now }]; if (this.woods.open) this.woods.pointer('down', p.worldX, p.worldY); else if (this.cameras.main.scrollX < 5) this.press(p.worldX, p.worldY); });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => { if (!p.isDown) return; if (this.woods.open) return this.woods.pointer('move', p.worldX, p.worldY); this.px = p.worldX; this.py = p.worldY; });
    const up = (p: Phaser.Input.Pointer) => { if (this.woods.open) return this.woods.pointer('up', p.worldX, p.worldY); this.endDrag(false); }; this.input.on('pointerup', up); this.input.on('pointerupoutside', up);
  }
  private press(x: number, y: number): void {
    const s = this.slots.filter((q) => Math.abs(q.y - y) < 58).sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0];
    if (s) { if (s.key === 'go') { this.snd('tap'); this.woods.enter(); return; } if (s.n <= 0) { this.fx.wobble(s.box as never, 5); if (s.key in KINDS) this.kidSay(this.tr('k.nothing')); return; } if (s.key === 'match') return this.strike(s); const wet = s.wet > 0 && s.wet >= s.n; s.n--; if (wet) s.wet--; this.refresh(s); this.snd('cf.twig', 0.6); this.carry(s.key, x, y, wet); return; }
    const t = this.toast; if (t && Math.hypot(t.x - x, t.y - y) < 62) { t.held = true; this.drag = { kind: 'toast', ox: t.x - x, oy: t.y - y }; return; }
    const lx = x - FX, ly = y - FY; let best: Piece | null = null, bd = 40; for (const p of this.sim.pieces) for (const n of p.nodes) { const d = Math.hypot(n.x - lx, n.y - ly) - p.r - (p.kind === 'potato' ? 16 : 0); if (d < bd) { bd = d; best = p; } }
    if (best && best.kind === 'potato' && bd < 24) { this.drag = { kind: 'piece', p: best, ox: best.ax - lx, oy: best.ay - ly, tx: best.ax, ty: best.ay }; return; }
    if (Math.abs(x - KX) < 56 && y > KY - 20 && y < KY + 104) { this.drag = { kind: 'kettle' }; return; }
    const G = this.guests.find((g) => g.hit(x, y)); if (G) { G.tap(); return; }
    if (Math.abs(x - this.pokeHome.x) < 92 && Math.abs(y - this.pokeHome.y) < 40) { this.drag = { kind: 'poker' }; this.snd('cf.twig', 0.5, 0.6); return; }
    if (best && bd < 14) { if (this.sim.burning(best) > 0 || this.sim.heat(best) > 0.34) { /* hot: the finger is a breath here */ } else { const p = best; if (KINDS[p.kind].hold === 'end' && p.L && p.by < p.ay) this.sim.flip(p); const top = KINDS[p.kind].hold === 'end' && p.L > 0; this.drag = { kind: 'piece', p, ox: (top ? p.ax : (p.ax + p.bx) / 2) - lx, oy: (top ? p.ay : (p.ay + p.by) / 2) - ly, tx: p.ax, ty: p.ay }; this.snd('cf.twig', 0.6); return; } }
    this.drag = { kind: 'air', still: 0, hard: 0 };
  }
  private carry(key: Stock, x: number, y: number, wet: boolean): void { const im = key in KINDS ? woodIcon(this, key).setScale(1 / Q) : this.add.image(0, 0, item(this, key)).setScale(IK); im.setPosition(x, y - LIFT).setDepth(920); if (key === 'stick') im.setOrigin(0.04, 0.5).setAngle(80); if (key === 'bough') im.setAngle(-8); this.tweens.add({ targets: im, scale: { from: im.scale * 0.6, to: im.scale }, duration: 160, ease: 'Back.easeOut' }); if (key === 'toast') { this.startToast(x, y - LIFT); im.destroy(); return; } this.drag = { kind: 'item', key, im, wet }; }
  private strike(s: Slot): void { s.n--; this.refresh(s); const im = this.add.image(this.px, this.py - LIFT - 14, item(this, 'lit')).setScale(IK).setOrigin(0.5, 0.08).setDepth(921).setAngle(14); this.drag = { kind: 'match', im }; this.matchT = 0; this.windOn = 0; this.snd('cf.match'); }
  private matchT = 0; private windOn = 0;
  private startToast(x: number, y: number): void { const stick = this.add.graphics().setDepth(148), im = this.add.image(0, 0, item(this, 'toast')).setScale(IK * 0.86), c = this.add.container(x, y, [im]).setDepth(149).setBlendMode(Phaser.BlendModes.NORMAL); if (this.toast) { this.toast.c.destroy(); this.toast.stick.destroy(); } this.toast = { c, im, stick, cook: 0, char: 0, x, y, held: true, rang: false }; this.drag = { kind: 'toast', ox: 0, oy: -LIFT }; }

  private give(x: number, y: number, g: Give): boolean { const G = this.guests.filter((q) => q.state === 'want').find((q) => Math.hypot(q.x - x, (q.y + q.top) / 2 - y) < 130); if (!G) return false; if (!G.take(g)) return false; if (this.album.taught[g.type] !== undefined || g.type !== 'cone') this.album.taught[g.type] = (this.album.taught[g.type] ?? 0) + 1; return true; }
  private endDrag(cancel: boolean): void {
    const d = this.drag; this.drag = null; this.sim.shield.on = false; if (!d) return; const x = this.px, y = this.py, h = this.hist, a = h[Math.max(0, h.length - 5)], b = h[h.length - 1], dt = a && b ? Math.max(16, b.t - a.t) / 1000 : 1, vx = a && b ? (b.x - a.x) / dt : 0, vy = a && b ? (b.y - a.y) / dt : 0;
    if (d.kind === 'item') {
      const key = d.key, done = () => d.im.destroy(), back = () => { const s = this.slot(key)!; this.tweens.add({ targets: d.im, x: s.x, y: s.y, scale: d.im.scale * 0.5, duration: 220, ease: 'Sine.easeIn', onComplete: () => { done(); s.n++; if (d.wet) s.wet++; this.refresh(s); } }); };
      if (cancel) return back(); const X = d.im.x, Y = d.im.y;
      if ((HERBS as readonly string[]).includes(key)) { if (key === 'rowan' && this.give(x, y - LIFT / 2, { type: 'rowan' })) return done(); if (Math.hypot(X - KX, Y - (KY + 50)) < 120) { if (this.tea.herb) this.addStock(this.tea.herb); this.tea.herb = key as Herb; this.tweens.add({ targets: d.im, x: KX, y: KY + 40, scale: 0.1, duration: 180, onComplete: () => { done(); this.snd('cf.plop'); this.puff(KX, KY + 20, 4); } }); return; } return back(); }
      if (key === 'feather') { if (Math.abs(X - FX) < 170 && Y > FY - 330 && this.lit) { done(); this.tintT = 26; this.snd('cf.shimmer', 1, 1.1); this.snd('cf.flare'); this.fv.burst(0, -90, 60); this.kidSay(this.tr('k.feather')); return; } return back(); }
      return back();
    }
    if (d.kind === 'match') { this.dropMatch(d.im); return; }
    if (d.kind === 'piece') {
      const p = d.p; if (p.kind === 'potato' && p.cook > 0.05 && !cancel && this.give(x, y - 40, { type: 'potato', cook: p.cook + p.ash })) { this.sim.remove(p); this.care.push(p.cook + p.ash > 1.75 ? 0.4 : 1); return; }
      this.sim.release(p, cancel ? 0 : vx, cancel ? 0 : vy); if (Math.hypot(vx, vy) > 700) this.snd('whoosh', 0.2, 1.3); return;
    }
    if (d.kind === 'toast') { const t = this.toast!; t.held = false; if (!cancel && this.give(x, y - 40, { type: 'toast', cook: t.cook + t.char })) { this.care.push(t.cook + t.char > 1.75 ? 0.4 : 1); t.c.destroy(); t.stick.destroy(); this.toast = null; } else if (t.y > FY + 40 || Math.abs(t.x - FX) > 250) { t.c.destroy(); t.stick.destroy(); this.toast = null; if (t.cook + t.char < 0.1) this.addStock('toast'); } return; }
    if (d.kind === 'kettle') { this.pour(); this.tweens.add({ targets: this.kc, x: KX, y: KY, angle: 0, duration: 340, ease: 'Back.easeOut' }); return; }
    if (d.kind === 'poker') { this.tweens.add({ targets: this.poker, x: this.pokeHome.x, y: this.pokeHome.y, angle: -9, duration: 300, ease: 'Sine.easeOut' }); return; }
    if (d.kind === 'air') this.tweens.add({ targets: this.palm, alpha: 0, duration: 150 });
  }
  private pour(): void { const G = this.guests.find((q) => q.state === 'want' && Math.hypot(q.x - this.kc.x, (q.y + q.top) / 2 - this.kc.y - 40) < 150); if (!G) return; if (this.tea.heat < 1) return this.kidSay(this.tr('k.early')); if (!this.tea.herb) return this.kidSay(this.tr('k.empty')); if (G.take({ type: 'tea', herb: this.tea.herb })) { this.puff(this.kc.x, this.kc.y + 30, 8); this.tea = { heat: 0.5, herb: null, cool: 0 }; this.care.push(1); this.album.taught.tea = (this.album.taught.tea ?? 0) + 1; } }
  private dropMatch(im: Phaser.GameObjects.Image): void { this.sim.match.on = false; this.tweens.add({ targets: im, y: im.y + 60, alpha: 0, angle: 80, duration: 400, onComplete: () => im.destroy() }); }
  private puff(x: number, y: number, n: number): void { this.steam.emitParticleAt(x, y, n); }

  private dragFrame(dt: number): void {
    const d = this.drag; if (!d) return; const x = this.px, y = this.py, last = this.hist[this.hist.length - 1], dx = x - last.x, dy = y - last.y, sim = this.sim; this.hist.push({ x, y, t: this.time.now }); if (this.hist.length > 12) this.hist.shift(); this.vx += (dx / dt - this.vx) * 0.3; this.vy += (dy / dt - this.vy) * 0.3;
    if (d.kind === 'item') { d.im.setPosition(d.im.x + (x - d.im.x) * 0.5, d.im.y + (y - LIFT - d.im.y) * 0.5); if (d.key in KINDS && d.im.y < FY + 34) { const p = sim.make(d.key as Kind, d.im.x - FX, d.im.y - FY + (d.key === 'stick' ? 66 : 0), d.key === 'stick' ? 1.4 : 0, d.wet ? 0.36 : 0); d.im.destroy(); this.drag = { kind: 'piece', p, ox: 0, oy: -LIFT, from: d.key, tx: p.ax, ty: p.ay }; sim.hold(p, x - FX, y - LIFT - FY); } }
    else if (d.kind === 'piece') {
      const p = d.p; d.oy += (-LIFT - d.oy) * Math.min(1, dt * 4); d.ox *= 1 - Math.min(1, dt * 4); const X = x - FX + d.ox, Y = y - FY + d.oy; sim.hold(p, X, Y);
      if (Y > 84 && sim.fuel(p) > 0.97 && p.cook < 0.05 && this.slot(p.kind)) { const wet = p.nodes[0].m > 0.2; sim.remove(p); const im = woodIcon(this, p.kind).setScale(1 / Q).setPosition(x, y - LIFT).setDepth(920); if (p.kind === 'stick') im.setOrigin(0.04, 0.5).setAngle(80); this.drag = { kind: 'item', key: p.kind, im, wet }; }
      else if (sim.heat(p) > 0.88 && p.kind !== 'potato') { sim.release(p, 0, 0); this.drag = null; this.kidSay(this.tr('k.hot'), 1.2); this.snd('cf.hiss', 0.7); }
    } else if (d.kind === 'match') {
      const X = x, Y = y - LIFT - 24; d.im.setPosition(d.im.x + (X - d.im.x) * 0.6, d.im.y + (Y - d.im.y) * 0.6); sim.match.x = d.im.x - FX; sim.match.y = d.im.y - FY; sim.match.on = sim.match.y < 24; if (Math.random() < 0.5) this.fv.sparks.emitParticleAt(d.im.x, d.im.y, 1); this.matchT += dt; this.matchFlame(d.im.x, d.im.y);
      this.windOn = Math.abs(sim.wind) > 90 ? this.windOn + dt : 0; if (this.windOn > 1.5) { this.kidSay(this.tr('k.match')); this.snd('cf.puffout'); this.puff(d.im.x, d.im.y, 5); this.dropMatch(d.im); this.drag = null; } else if (this.matchT > 9) { this.snd('cf.puffout', 0.6); this.dropMatch(d.im); this.drag = null; }
    } else if (d.kind === 'toast') { const t = this.toast!; t.x += (x + d.ox - t.x) * 0.5; t.y += (Math.min(FY - 26, y + d.oy) - t.y) * 0.5; if (y > FY + 60) t.y = y + d.oy; d.oy += (-LIFT - d.oy) * Math.min(1, dt * 4); }
    else if (d.kind === 'kettle') { const X = Phaser.Math.Clamp(x, 50, W - 50); this.kc.setPosition(this.kc.x + (X - this.kc.x) * 0.4, this.kc.y + (y - 96 - this.kc.y) * 0.4).setAngle(Phaser.Math.Clamp(dx * 1.4, -16, 16)); }
    else if (d.kind === 'poker') {
      const X = x - 8, Y = y - 46, tip = { x: X - 60, y: Y - 40 }; this.poker.setPosition(this.poker.x + (X - this.poker.x) * 0.6, this.poker.y + (Y - this.poker.y) * 0.6).setAngle(34); const hit = sim.poke(tip.x - FX, tip.y - FY, dx, dy); if (hit > 0.05 && Math.hypot(dx, dy) > 1.5) { if (Math.random() < hit * 0.5) this.fv.burst(tip.x - FX, tip.y - FY, 2 + Math.round(hit * 4)); if (this.time.now - this.lastSnap > 170) { this.lastSnap = this.time.now; this.snd('cf.wood', 0.35, 0.8 + Math.random() * 0.5); this.snd('cf.pop', 0.6); } }
    } else { // breath and palm
      const sp = Math.hypot(dx, dy) / dt, nearFire = Math.abs(x - FX) < 330 && y > FY - 420 && y < FY + 90; d.still = sp < 40 ? d.still + dt : Math.max(0, d.still - dt * 5);
      const palm = d.still > 0.22; sim.shield.on = palm; sim.shield.x = x - FX; this.palm.setPosition(x, y - 30).setFlipX(x < FX).setAlpha(this.palm.alpha + ((palm ? 0.95 : 0) - this.palm.alpha) * 0.25);
      if (!palm && sp > 45 && nearFire) { const r = sim.blow(x - FX, y - FY, dx, dy, dt); if (Math.random() < 0.6) this.puffs.emitParticleAt(x, y, 1); this.breathT -= dt; if (this.breathT <= 0) { this.breathT = 0.26; this.snd('cf.breath', r === 'hard' ? 1.6 : 0.9, r === 'hard' ? 1.5 : 1); } this.blown += dt; if (r === 'hard') { d.hard += dt; if (d.hard > 0.22 && this.lit && sim.light < 0.5) { d.hard = -3; this.kidSay(this.tr('k.soft'), 1.2); } } if (sim.embers > 0.2 && Math.random() < sim.embers * 0.25 && y > FY - 90) this.fv.burst((Math.random() - 0.5) * 180, -8, 1); }
    }
  }
  private mf?: Phaser.GameObjects.Image; private mfT = 0;
  private matchFlame(x: number, y: number): void { if (!this.mf?.active) this.mf = this.add.image(0, 0, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(0xffb050).setDepth(922); const lean = Phaser.Math.Clamp(this.sim.wind * 0.06, -16, 16); this.mf.setPosition(x + lean, y - 9).setDisplaySize(30 + Math.random() * 8, 58 + Math.random() * 14).setAlpha(1); this.mfT = 0.1; }

  // ───────────── the night ─────────────
  private frame(_: number, ms: number): void {
    const dt = Math.min(ms, 50) / 1000; if (this.book && !this.over) { this.view(dt); return; }
    for (let i = 0; i < this.speed; i++) this.logic(dt); this.dragFrame(dt); this.view(dt);
  }
  private logic(dt: number): void {
    const { sim, w } = this; sim.step(dt); const e = (a: number, b: number, k: number) => a + (b - a) * Math.min(1, dt * k);
    w.light = e(w.light, sim.light, 0.55); w.embers = e(w.embers, sim.embers, 0.7); w.smoke = e(w.smoke, sim.smoke, 0.8); w.height = e(w.height, sim.height, 1.1); w.cones = e(w.cones, sim.cones, 1.6); w.t = this.t; w.met = GUESTS.filter((g) => this.album.seen[g.id]).length;
    for (const ev of sim.ev) { if (ev.t === 'snap') { this.fv.burst(ev.x, ev.y, 24); this.snd('cf.snap', 0.5 + ev.v * 0.4, 1.2 - ev.v * 0.25); } else if (ev.t === 'pop') { this.fv.burst(ev.x, ev.y, ev.v > 0.8 ? 5 : 2); this.snd('cf.pop', 0.3 + ev.v * 0.5); } else if (ev.t === 'catch') { this.fv.burst(ev.x, ev.y, 3); if (ev.kind === 'bark' || ev.kind === 'resin' || ev.kind === 'bough') this.snd('cf.flare', 0.6); } else if (ev.t === 'gone') this.fv.burst(ev.x, ev.y, 10); else if (ev.t === 'hiss') this.snd('cf.hiss', 0.5); else if (ev.t === 'land') { if (this.time.now - this.lastSnap > 60) { this.lastSnap = this.time.now; this.snd('cf.wood', Math.min(0.9, ev.v / 14), ev.kind === 'big' ? 0.6 : ev.kind === 'log' || ev.kind === 'round' ? 0.85 : ev.kind === 'stick' ? 1.3 : 1.5); if (sim.embers > 0.15 && ev.y > -60) this.fv.burst(ev.x, -6, Math.round(ev.v)); } if (ev.kind === 'cone') this.coneIn(ev.x); } else if (ev.t === 'burnt') this.kidSay(this.tr('k.burnt')); } sim.ev = [];
    const was = this.lit; this.lit = sim.pieces.some((p) => p.nodes.some((n) => n.on)); if (this.lit && !was) { if (!this.everLit) { this.everLit = true; this.kid.cheer(); this.snd('cf.flare'); } this.dead = this.saved = 0; }
    if (this.over) return;
    if (this.everLit) { this.t += dt; if (this.lit || sim.embers > 0.12) this.alive += dt; }
    // weather
    if (this.gusts.length && this.t > this.gusts[0]) { this.gusts.shift(); this.gust = 6.5; this.gustDir = this.rnd() < 0.5 ? -1 : 1; this.snd('cf.gust'); } this.gust = Math.max(0, this.gust - dt); const gk = this.gust > 0 ? Math.sin((Math.min(1, (6.5 - this.gust) / 1.6) * Math.PI) / 2) * Math.min(1, this.gust) : 0; sim.wind = e(sim.wind, gk * this.gustDir * (this.has('snow') ? 125 : 230) + Math.sin(this.t * 0.31) * 14, 3); if (this.gust > 0 && Math.random() < dt * 45 * gk) this.wind.emitParticleAt(this.gustDir > 0 ? -60 + Math.random() * W * 0.8 : W + 60 - Math.random() * W * 0.8, 160 + Math.random() * FY, 1);
    const sl = this.sleetAt && this.t > this.sleetAt && this.t < this.sleetAt + 26; if (sl && !sim.sleet) this.kidSay(this.tr('k.sleet')); sim.sleet = sl ? 1 : 0; if (sl) this.sleet.emitParticle(2);
    // the kettle and the bread cook in the simulation's own air
    const hk = this.drag?.kind === 'kettle' ? 0 : sim.heatAt(0, KY + 84 - FY) + sim.heatAt(0, KY + 110 - FY) * 0.4, T0 = this.tea; T0.heat = Phaser.Math.Clamp(T0.heat + dt * (hk * (this.has('teller') ? 0.085 : 0.05) - 0.005 * T0.heat), 0, 1.25); if (T0.heat >= 1) { this.boilT -= dt; if (this.boilT <= 0) { this.boilT = 0.9; this.snd('cf.boil', 0.8); if (T0.cool < 1) { T0.cool = 1; this.snd('cf.whistle'); } } }
    const b = this.toast; if (b) { const h = sim.heatAt(b.x - FX, b.y + 14 - FY), f = sim.flameAt(b.x - FX, b.y + 8 - FY); if (b.y < FY + 20) { const ray = Math.min(1, Math.sqrt(sim.light) * 0.9 + sim.embers * 0.4) * Math.max(0, 1 - Math.hypot(b.x - FX, b.y + 30 - FY) / 270) * 0.1; b.cook += dt * Phaser.Math.Clamp((h - 0.1) * 0.19 + ray, 0, 0.13); b.char += dt * Math.max(0, f - 0.35) * 0.055; } if (!b.rang && b.cook + b.char >= 1) { b.rang = true; this.snd('cf.ready'); this.spark2.emitParticleAt(b.x, b.y, 7); } }
    for (const p of sim.pieces) if (p.kind === 'potato' && p.cook >= 1 && !this.potDone.has(p.id)) { this.potDone.add(p.id); this.snd('cf.ready', 1, 0.8); this.spark2.emitParticleAt(FX + p.ax, FY + p.ay - 10, 8); }
    this.direct(dt);
    // a dead fire can always be saved
    if (this.everLit && !this.lit && sim.embers < 0.35) { this.dead += dt; if (this.dead - dt < 1.6 && this.dead >= 1.6) { this.kidSay(this.tr('k.out')); } } if (!this.lit && this.slot('match')!.n === 0 && this.drag?.kind !== 'match' && !sim.match.on) { this.dead += dt * 0.5; if (this.dead > 4) { this.dead = 2; this.kidSay(this.tr('k.lastmatch')); this.addStock('match'); if (!this.slot('bark')!.n && !sim.pieces.some((p) => p.kind === 'bark')) this.addStock('bark', 2); if ((this.slot('stick')!.n + sim.pieces.length) < 3) this.addStock('stick', 3); } }
    if (this.everLit && !this.lit && sim.embers < 0.35 && !this.slot('bark')!.n && !this.drag) { this.saved += dt; if (this.saved > 5) { this.saved = 0; this.addStock('bark', 2); this.addStock('stick', 2); } }
    if (this.everLit && this.has('musician') && !this.waltzed && this.t > this.len * 0.45 && moodOf(w) !== 'dark') { this.waltzed = true; this.waltz(0.6); }
    if (this.has('moroz')) for (let i = 0; i < sim.E.length; i++) if (sim.E[i] > 0.08 && sim.E[i] < 0.7) sim.E[i] += dt * 0.006;
    if (this.t > this.len) this.endNight();
  }
  private coneIn(x: number): void { if (this.lit) this.guests.find((g) => g.def.id === 'spark')?.take({ type: 'cone' }); void x; }
  /** Who dares to come: each guest watches the slow averages of the fire and gathers courage while it is to their taste. */
  private direct(dt: number): void {
    const { w } = this; this.guests = this.guests.filter((g) => g.state !== 'gone'); if (!this.everLit || this.t < 7) return; const here = this.guests.filter((g) => g.def.id !== 'spark'), n = Object.keys(this.visited).length;
    for (const g of GUESTS) { if (this.visited[g.id]) continue; const ok = g.when(w); this.charge[g.id] = Math.max(0, (this.charge[g.id] ?? 0) + (ok ? dt / (1 + (this.album.seen[g.id] ?? 0) * 1.1) : -dt * 0.35));
      if (this.charge[g.id] < g.shy) continue; if (g.id === 'spark') { this.invite(g.id); continue; } const gap = this.t - this.lastGuest > (here.length ? 15 : 7), room = here.length < 2 && this.t < this.len - 32 && (g.wonder ? !GUESTS.some((q) => q.wonder && q.id !== 'spark' && this.visited[q.id]) : n < this.maxGuests); if (room && gap) { const other = GUESTS.filter((q) => !this.visited[q.id] && q.id !== 'spark' && !!q.wonder === !!g.wonder && (this.charge[q.id] ?? 0) >= q.shy).sort((a, b) => (a.wonder ? -5 : 0) + (this.album.seen[a.id] ?? 0) - (b.wonder ? -5 : 0) - (this.album.seen[b.id] ?? 0) || (this.rnd() - 0.5)); this.invite(other[0].id); return; } }
  }
  invite(id: string): Guest { const used = this.guests.filter((g) => g.def.id !== 'spark' && g.state !== 'gone').map((g) => g.seat), seat = id === 'spark' ? 0 : used.includes(0) ? 1 : 0, g = new Guest(this, guestDef(id), seat), have = HERBS.filter((h) => (this.slot(h)?.n ?? 0) > 0); g.herb = have[Math.floor(this.rnd() * have.length)] ?? 'rowan'; this.visited[id] = true; if (id !== 'spark') this.lastGuest = this.t; this.guests.push(g); return g; }
  giftFrom(id: string): boolean { if (this.album.gifts[id]) return false; this.album.gifts[id] = true; store.setChoreState('campfire', this.album); return true; }
  guestHappy(g: Guest, q: number): void { this.happyN += q; this.fresh[g.def.id] = true; this.album.seen[g.def.id] = (this.album.seen[g.def.id] ?? 0) + 1; store.setChoreState('campfire', this.album); this.kid.cheer(); }
  showGift(g: Guest): void { const id = g.def.id, MAP: Record<string, [Stock, number]> = { hedgehog: ['bark', 2], hare: ['currant', 1], wolf: ['log', 2], fox: ['thyme', 1], forester: ['big', 2], skier: ['honey', 1], badger: ['resin', 2], spark: ['cone', 3], firebird: ['feather', 1] }, m = MAP[id]; this.snd('cf.shimmer', 0.7, 1.2); const key = m ? m[0] : null, im = key ? (key in KINDS ? woodIcon(this, key) : this.add.image(0, 0, item(this, key)).setScale(IK)) : this.add.image(0, 0, item(this, id === 'snow' ? 'mitten' : id === 'moroz' ? 'sun' : 'heart')).setScale(IK); im.setPosition(g.x, g.top + 70).setDepth(1700); this.fx.arcTo(im as never, key ? (this.slot(key)?.x ?? W / 2) : 84, key ? this.rowY[key in KINDS ? 0 : 1] : FY + 20, 190, 900, () => { im.destroy(); if (m) this.addStock(m[0], m[1]); this.spark2.emitParticleAt(im.x, im.y, 10); }); if (id === 'teller') { this.time.delayedCall(700, () => { const [a, b] = kettle(this, true); (this.kc.list[0] as Phaser.GameObjects.Image).setTexture(a); this.kLit.setTexture(b); this.spark2.emitParticleAt(KX, KY + 50, 16); this.snd('cf.chime', 0.6, 1.3); }); } }
  /** «Potato in the Ashes»: the tempo follows the fire. */
  waltz(v: number): void { let i = 0; const next = () => { if (i >= WALTZ.length || this.over) return; const n = WALTZ[i], bar = Math.floor(i / 3), b = BASS[bar % BASS.length]; if (n !== null) this.snd('cf.reed', v, Math.pow(2, (n + 12) / 12)); if (i % 3 === 0) this.snd('cf.oom', v, Math.pow(2, (b - 12) / 12)); else { this.snd('cf.oom', v * 0.5, Math.pow(2, (b + 3) / 12)); this.snd('cf.oom', v * 0.5, Math.pow(2, (b + 7) / 12)); } i++; this.time.delayedCall(395 - Math.min(90, this.sim.light * 80), next); }; next(); }

  private endNight(): void {
    if (this.over) return; this.endDrag(true); if (this.woods.open || this.cameras.main.scrollX > 5) this.woods.leave(); this.over = true; this.setHint(''); this.hintKey = ''; this.killGhost(); this.sim.wind = 0; this.sim.sleet = 0; this.guests.forEach((g, i) => { if (g.state !== 'happy') g.leave(0.5 + i * 0.4); });
    this.kidSay(this.tr('k.dawn'), 2.4); this.tweens.add({ targets: this.dawn, alpha: 0.52, duration: 4200, ease: 'Sine.easeInOut' }); for (const t of [1.2, 2.3, 3.6]) this.time.delayedCall(t * 1000, () => this.snd('cf.bird', 1, 0.9 + Math.random() * 0.3)); this.time.delayedCall(5200, () => { this.guests.forEach((g) => g.leave(0)); this.finale(); });
  }
  private finale(): void {
    const a = this.album, need = a.nights === 0 ? 2 : 2.6, care = this.care.length ? this.care.reduce((s, v) => s + v, 0) / this.care.length : 0.6, quality = 0.2 + 0.45 * Math.min(1, this.happyN / need) + 0.22 * Math.min(1, this.alive / (this.len * 0.9)) + 0.13 * care;
    a.nights++; a.keep = Math.min(2, this.slot('log')?.n ?? 0); a.best = Math.max(a.best ?? 0, Object.keys(this.fresh).length); this.quality = quality;
    this.book = openBook(this, this.fresh, () => { this.book = null; this.closing = true; this.complete({ quality }, a); }, true);
  }
  private quality = 0; private closing = false;

  // ───────────── drawing and words ─────────────
  private view(dt: number): void {
    const { sim, w } = this, L = sim.light, t = sim.t; this.fv.update(dt * this.speed); this.camp.update(dt, L, sim.embers, t, Phaser.Math.Clamp(this.cameras.main.scrollX / W, 0, 1)); const lv = this.camp.level;
    for (const im of this.lits) im.setAlpha(Math.min(1, lv * 1.6 + sim.embers * 0.35)); this.kLit.setAlpha(Math.min(1, lv * 1.5)); const kt = mix(0xa4b2dc, 0xffe6c8, Math.min(1, lv * 1.3)), mul = (a: number, b: number) => { let r = 0; for (const q of [16, 8, 0]) r |= Math.round((((a >> q) & 255) * ((b >> q) & 255)) / 255) << q; return r; }; if (this.game.loop.frame % 4 === 0) for (const k of this.kidTints) k.im.setTint(mul(k.c, kt));
    for (const g of this.guests) if (g.state !== 'gone') g.update(this.over || this.woods.open ? 0 : dt * this.speed, lv, w); this.woods.update(dt, L);
    if (this.tea.heat > 0.55 && Math.random() < dt * (this.tea.heat - 0.5) * 22) this.puff(this.kc.x + 36, this.kc.y + 34, 1); if (this.drag?.kind !== 'kettle' && this.tea.heat >= 1) this.kc.setAngle(Math.sin(t * 38) * 1.1); this.kHerb.setVisible(!!this.tea.herb); if (this.tea.herb) this.kHerb.setTexture(item(this, this.tea.herb));
    const b = this.toast; if (b) { b.c.setPosition(b.x, b.y); const c = b.cook + b.char; b.im.setTint(c < 1 ? mix(mix(0xb8c0e0, 0xffffff, Math.min(1, lv * 1.4)), 0xe8a860, c) : mix(0xe8a860, 0x2a1c1c, Math.min(1, (c - 1) / 1.1))); const side = b.x < FX ? -1 : 1, gx = FX + side * 232, gy = FY + 34; b.stick.clear().lineStyle(6, mix(0x3a2a34, 0x9a6a44, Math.min(1, lv)), 1).beginPath().moveTo(b.held ? this.px : gx, b.held ? this.py : gy).lineTo(b.x - side * 14, b.y).strokePath(); if (c >= 1 && c < 1.75 && Math.random() < dt * 6) this.puff(b.x, b.y - 20, 1); if (c > 1.8 && Math.random() < dt * 8) this.fv.smoke.emitParticleAt(b.x, b.y, 1); }
    for (const p of sim.pieces) if (p.kind === 'potato' && p.cook >= 1 && p.cook < 1.75 && Math.random() < dt * 4) this.puff(FX + p.ax, FY + p.ay - 12, 1);
    this.mfT -= dt; if (this.mf?.active && this.mfT < 0) this.mf.setAlpha(0);
    this.tintT = Math.max(0, this.tintT - dt * this.speed); if (this.tintT > 0) { const c = Phaser.Display.Color.HSVToRGB((t * 0.06) % 1, 0.75, 1) as Phaser.Types.Display.ColorObject; this.fv.tint = [c.r / 255, c.g / 255, c.b / 255]; } else this.fv.tint = [0, 0, 0];
    this.roarT -= dt; if (this.roarT <= 0 && (L > 0.03 || sim.embers > 0.2)) { this.roarT = 1.0; this.snd('cf.roar', Math.min(1.3, 0.25 + L * 1.1 + sim.embers * 0.2), 0.9 + L * 0.3); }
    const k = Math.min(1, this.t / this.len), a = Math.PI * (1 - k); this.moon.setPosition(this.moonAt.x + Math.cos(a) * 98, this.moonAt.y + 8 - Math.sin(a) * 28).setTint(k > 0.86 ? 0xffb070 : 0xfff2cc); const m = moodOf(w); if (m !== this.mood || !this.moodTxt.text) { this.mood = m; this.moodTxt.setText(this.tr('m.' + m)).setScale(1.25); this.tweens.add({ targets: this.moodTxt, scale: 1, duration: 260 }); }
    this.watchers(dt); if (!this.over) this.hints(dt);
  }
  /** Eyes at the edge of the light: somebody is almost brave enough. */
  private watchers(dt: number): void {
    const near = GUESTS.filter((g) => g.animal && !this.visited[g.id] && (this.charge[g.id] ?? 0) > 0.6).length; this.eyes.forEach((e, i) => { const want = !this.over && i < near ? 1 : 0; if (want && e.on < 0.02 && Math.random() < dt * 0.8) { const x = [70, 660, 250, 500][i] + (Math.random() - 0.5) * 60, y = FY - 176 + Math.random() * 20; e.a.setPosition(x, y); e.b.setPosition(x + 21, y); e.on = 0.03; } else if (e.on > 0.02) e.on = Phaser.Math.Clamp(e.on + (want ? dt * 1.6 : -dt * 2), 0, 1); const blink = Math.sin(this.time.now / 600 + i * 2) > 0.96 ? 0.1 : 1, v = e.on > 0.02 ? e.on * 0.34 * blink : 0; e.a.scaleY = e.b.scaleY = v; });
  }
  private hints(dt: number): void {
    const { sim, album: A } = this, first = A.nights === 0, want = this.guests.find((g) => g.state === 'want'), W0 = want?.def.want, taught = (k: string) => (A.taught[k] ?? 0) >= 2, bark = sim.pieces.some((p) => p.kind === 'bark' || p.kind === 'resin'), near = (g: Guest | undefined): g is Guest => !!g; let k = '', v: Record<string, string> | undefined;
    if (this.woods.open) k = 'h.woods'; else if (!this.everLit) k = first ? (bark ? 'h.match' : 'h.bark') : sim.pieces.filter((p) => !p.held).length < 3 ? 'h.build' : 'h.match';
    else if (this.gust > 1.2 && !sim.shield.on && Math.abs(sim.wind) > 80 && (A.taught.shield ?? 0) < 4) k = 'h.shield'; else if (!this.lit && sim.embers < 0.3) k = 'h.relight'; else if (first && !want && this.blown < 0.7 && this.t < 16) k = 'h.blow'; else if (first && this.t < 24 && !want) k = 'h.feed';
    else if (near(want)) { if (W0 === 'potato' && !taught('potato')) k = sim.pieces.some((p) => p.kind === 'potato' && p.cook >= 1) ? 'h.give' : sim.pieces.some((p) => p.kind === 'potato') ? '' : 'h.potato'; else if (W0 === 'toast' && !taught('toast')) k = this.toast && this.toast.cook + this.toast.char >= 1 ? 'h.give' : this.toast ? '' : 'h.toast'; else if (W0 === 'tea' && !taught('tea')) { if (!this.tea.herb) { k = 'h.tea'; v = { h: this.tr('i.' + want.herb) }; } else k = this.tea.heat >= 1 ? 'h.kettle' : sim.heatAt(0, KY + 90 - FY) < 0.12 ? 'h.hotkettle' : ''; } }
    this.hintHold -= dt; if (k === this.hintKey || (this.hintHold > 0 && k === '')) return; if (this.hintKey === 'h.shield') A.taught.shield = (A.taught.shield ?? 0) + 1; this.hintKey = k; this.hintHold = 0.6; this.setHint(k ? this.tt(k, v) : ''); this.pin(); this.showGhost(k);
  }
  private killGhost(): void { if (this.ghost) { this.tweens.killTweensOf(this.ghost.im); this.ghost.im.destroy(); this.ghost = undefined; } }
  private showGhost(k: string): void {
    this.killGhost(); const s = (q: Stock) => { const o = this.slot(q)!; return [o.x, o.y]; }, P: Record<string, number[][]> = { 'h.bark': [s('bark'), [FX, FY + 40]], 'h.match': [s('match'), [FX, FY + 74]], 'h.blow': [[FX - 190, FY + 30], [FX - 20, FY - 10]], 'h.potato': [s('potato'), [FX, FY + 60]], 'h.toast': [s('toast'), [FX + 60, FY - 30]], 'h.shield': [[FX - this.gustDir * 230, FY - 20], [FX - this.gustDir * 215, FY - 20]] }, p = P[k]; if (!p) return;
    const im = this.add.image(p[0][0], p[0][1], item(this, 'mitten')).setScale(IK * 0.62).setOrigin(0.5, 0.1).setDepth(1500).setAlpha(0); this.ghost = { im, key: k }; this.tweens.chain({ targets: im, loop: -1, loopDelay: 500, tweens: [{ alpha: 0.9, duration: 250 }, { x: p[1][0], y: p[1][1], duration: k === 'h.blow' ? 1500 : 1000, ease: 'Sine.easeInOut' }, { alpha: 0, duration: 250, delay: 250 }, { x: p[0][0], y: p[0][1], duration: 10 }] });
  }
  private expose(): void {
    const me = this, O = { get H() { return H; }, FX, FY, get t() { return me.t; }, get len() { return me.len; }, get lit() { return me.lit; }, get over() { return me.over; }, get mood() { return moodOf(me.w); }, get look() { return { ...me.w }; }, get light() { return me.sim.light; }, get embers() { return me.sim.embers; }, get weather() { return me.weather; }, get hint() { return me.hintKey; }, get drag() { return me.drag?.kind ?? null; }, get tea() { return { heat: me.tea.heat, herb: me.tea.herb }; }, get toast() { return me.toast ? { cook: me.toast.cook + me.toast.char, x: me.toast.x, y: me.toast.y } : null; }, get potatoes() { return me.sim.pieces.filter((p) => p.kind === 'potato').map((p) => ({ cook: p.cook + p.ash, x: FX + p.ax, y: FY + p.ay })); }, get pieces() { return me.sim.pieces.length; }, get slots() { return Object.fromEntries(me.slots.map((s) => [s.key, { x: s.x, y: s.y, n: s.n, wet: s.wet }])); }, get guests() { return me.guests.map((g) => ({ id: g.def.id, state: g.state, want: g.def.want, herb: g.herb, x: g.x, y: (g.y + g.top) / 2, prog: g.prog })); }, get visited() { return Object.keys(me.visited); }, get fresh() { return { ...me.fresh }; }, get quality() { return me.quality; }, get book() { return me.book ? { btn: me.book.btn } : null; }, bookBtn: me.bookBtn, get closing() { return me.closing; }, get woods() { return { open: me.woods.open, back: me.woods.back, scroll: me.cameras.main.scrollX, bag: me.woods.bag.length, finds: me.woods.finds.filter((f) => !f.taken).map((f) => ({ what: f.what, x: f.im.x - W, y: f.im.y })) }; }, kettle: { x: KX, y: KY + 50 }, invite: (id: string) => { me.invite(id); }, build: (b: string) => me.prebuild(b), light1: () => { me.sim.match = { x: 0, y: -14, on: true }; me.time.delayedCall(2600, () => (me.sim.match.on = false)); }, end: () => { me.t = me.len + 0.1; }, sim: me.sim, scene: me };
    (window as unknown as { __campfire: object }).__campfire = O;
  }
}
