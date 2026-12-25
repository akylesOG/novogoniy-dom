import Phaser from 'phaser';
import { audio } from '../../core/audio';
import { ChoreScene } from '../../core/ChoreScene';
import { applyCinematicLook } from '../../core/look';
import { quality } from '../../core/quality';
import { store } from '../../core/save';
import { H, W } from '../../core/style';
import { addDog, addFair, clamp, flurry, lacquerButton, lacquerLabel, lerp, type Fair } from '../../fair';
import { Art, PANEL_H, T, bakeAll, colX } from './art';
import { Crank } from './crank';
import { Crowd, type Listener, type Music } from './crowd';
import { Machine } from './machine';
import { backing, DRUMS, type Mood, fragment, LOST, MEL0, MELS, melodyPins, type Drum, type Pin } from './music';
import { OrganView } from './organview';
import { ASKER } from './people';
import { book, rack, result, shop, words, type Sheet, type Spots } from './sheets';
import { drumOf, FIGURES, hasStop, lostDrum, pack, readSave, setSquare, starsOf, type FigureId, type Good, type OrganSave } from './state';
import { STOPS, Voice, type Stop, type Stops } from './voice';

/**
 * «ШАРМАНКА» — you stand behind the organ: its open back below, the square in front above.
 *   circle near the crank = turn it (heavy, runs on) · circle back = it plays backwards · knobs = its voices · drum: drag = turn it by hand, tap = pull / set a pin
 * Files: music (drums, combs) · crank, machine (physics and mechanism, pure) · voice (live synth) · organview (what turns) · crowd, people (who listens) · sheets · art · state.
 * Modes: home → play (one evening, a candle long) → result → home; own = your drums; ask = a tune found by ear. ← steps back one.
 * URL: ?orgSeed= · orgFast=3 (time × 3) · orgAll=1 (everything owned) · orgAsk=silent (asked at once) · orgMood=key|groove|pipe|leak · orgGo=own|play · orgKop=200. Hook: window.__organ.
 */
type Mode = 'load' | 'home' | 'play' | 'own' | 'ask' | 'result';
type Trouble = 'key' | 'groove' | 'pipe' | 'leak';
type Touch = { t: 'crank' } | { t: 'pipe'; k: number } | { t: 'drum'; x: number; y: number; lx: number; ly: number; pin: Pin | null; how: '' | 'spin' | 'slide' | 'move'; s: number; k: number; vy: number };
const EVENING = 150, HAPPY = 7;

export default class OrganScene extends ChoreScene {
  private mode: Mode = 'load'; private F!: Fair; private art!: Art; private m!: Machine; private crank!: Crank; private voice!: Voice; private view!: OrganView; private crowd!: Crowd; private sv!: OrganSave; private q = new URLSearchParams();
  private stops: Stops = { flute: true, viola: false, bass: true, drum: false, piccolo: false, bells: false }; private knobs = {} as Record<Stop, Phaser.GameObjects.Image>; private wheel!: Phaser.GameObjects.Container; private bellows!: Phaser.GameObjects.Image; private arrow!: Phaser.GameObjects.Image; private turnText!: Phaser.GameObjects.Container; private patch!: Phaser.GameObjects.Image; private patched!: Phaser.GameObjects.Image; private cat!: Phaser.GameObjects.Container; private catSnow!: Phaser.GameObjects.Image; private tail!: Phaser.GameObjects.Image; private figs = new Map<FigureId, Phaser.GameObjects.Image>(); private figA: Record<string, number> = {}; private hat!: Phaser.GameObjects.Container; private pile!: Phaser.GameObjects.Image; private candle!: Phaser.GameObjects.Image; private flame!: Phaser.GameObjects.Image; private notes!: Phaser.GameObjects.Particles.ParticleEmitter;
  private lidStuff: { o: Phaser.GameObjects.Image | Phaser.GameObjects.Container; dy: number }[] = []; private ui: Phaser.GameObjects.Container[] = []; private swap?: Phaser.GameObjects.Container; private purseText!: Phaser.GameObjects.Text; private sheet: Sheet | null = null; private spots: Spots = {};
  private panelTop = 0; private low: Phaser.GameObjects.Container | null = null; private touch: Touch | null = null; private wind = 0; private bpm = 0; private spin = 0; private clock = 0; private kop = 0; private happy: string[] = []; private story = false; private found?: string; private nextGuest = 0; private nextTrouble = 0; private trouble: { k: Trouble; key: number; t: number; pin?: Pin } | null = null; private lastTrouble = ''; private asked = false; private asker: Listener | null = null; private backT = 0; private turned = 0; private bestQ = 0; private paid = false; private last = false; private rnd: () => number = Math.random; private speed = 1; private tuts = new Set<string>();
  private slot = 0; private tool = 1; private undo: Pin[][] = []; private tools: Phaser.GameObjects.Container[] = []; private askId = ''; private targets: number[] = []; private askBox: Phaser.GameObjects.Container | null = null; private askDots: Phaser.GameObjects.Image[] = []; private before = ''; private dog?: ReturnType<typeof addDog>; private dogAt = 0; private askDone = false; private steps = 0; private ring!: Phaser.GameObjects.Image; private still = 0;

  constructor() { super('organ'); }
  private save(): void { store.setChoreState('organ', pack(this.sv)); }
  private get spt(): number { const b = this.m.drum.bar; return b < 6 ? 8 : b; }

  protected build(): void {
    this.q = new URLSearchParams(typeof location === 'undefined' ? '' : location.search); this.mode = 'load'; this.sv = readSave(store.chore('organ').state); this.speed = Number(this.q.get('orgFast')) || 1; let seed = Number(this.q.get('orgSeed')) || Math.floor(Math.random() * 1e6); this.rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    if (this.q.get('orgAll') === '1') { this.sv.drums = [...new Set([...this.sv.drums, ...LOST.map((l) => l.id)])]; this.sv.goods = ['dancer', 'piccolo', 'bear', 'bells', 'lights', 'hussar', 'goose', 'ringer']; } if (this.q.has('orgKop')) this.sv.kop = Number(this.q.get('orgKop'));
    this.stops = { flute: true, viola: false, bass: true, drum: false, piccolo: false, bells: false }; this.lidStuff = []; this.low = null; this.ui = []; this.swap = undefined; this.sheet = null; this.touch = null; this.figs.clear(); this.trouble = null; this.bestQ = 0; this.paid = false; this.kop = 0; this.happy = []; this.wind = 0; this.bpm = 0; this.asker = null; this.askBox = null; this.tools = []; this.tuts.clear(); this.turned = 0; this.spots = {}; this.steps = 0;
    audio.stopMusic(); const tall = clamp((H - 1207) / 354), lid = Math.max(this.rows.top + 366, lerp(402, 622, tall)); this.panelTop = H - PANEL_H - Math.max(0, H - this.rows.bottom - 52);
    this.F = addFair(this, { id: 'organ', seed: 41, ground: lid - 96, fir: { x: 372, h: Math.max(260, lid - 96 - this.rows.top - 74) }, market: 0.5, garlands: 1, frame: true, snowfall: 1, lights: [{ x: 360, y: lid, r: 420 }] });
    for (const o of this.children.list) { const q = o as Phaser.GameObjects.Image; if (q.depth >= 1200 && q.depth < 1250) { q.setDepth(12); q.y -= 120 * (1 - tall); } } // the garland belongs to the square, the lid rises in front of it
    this.art = new Art(this, this.F.P); this.m = new Machine(); this.m.load(this.fresh(this.sv.last)); this.voice = new Voice(); this.crowd = new Crowd(this, this.F); this.crank = new Crank(556, this.panelTop + 186);
    const bake = bakeAll(this.art, H); let ready = false, paint: Generator<void> | null = null, tick2 = 0;
    const tick = (_t: number, dt: number): void => { if (!ready) { const t0 = performance.now(); while (performance.now() - t0 < 14) if (bake.next().done) { ready = true; this.assemble(lid); paint = this.crowd.paint(); break; } return; } if (paint && ++tick2 % 3 === 0 && paint.next().done) paint = null; this.tick(Math.min(dt, 60) / 1000); };
    this.events.on('update', tick); this.events.once('shutdown', () => { this.events.off('update', tick); this.voice.close(); this.sheet = null; }); this.hook();
  }
  private fresh(id: string): Drum { const d = drumOf(this.sv, id); return { ...d, pins: d.pins.map((p) => ({ ...p })) }; }

  private assemble(lid: number): void {
    const P = this.F.P, top = this.panelTop, A = (x: number, y: number, k: string, d: number, f?: string) => this.add.image(x, y, T(k), f).setDepth(d); this.view = new OrganView(this, this.F, this.m, lid, this.rows.top + 296, top); this.m.onLift = (l) => this.lifted(l.pin, l.ago); this.m.onUp = (_k, p) => this.voice.drop(p); this.m.onGroove = (k) => { if (k === 'skip') { this.voice.tick(3, 0.6); this.view.show = 0.8; if ((this.m.groove?.hits ?? 0) > 5) { this.m.groove = null; this.fixed(false); } } else this.fixed(true); };
    A(0, top, 'panel', 140).setOrigin(0).setDisplaySize(W, PANEL_H); this.add.rectangle(W / 2, top + PANEL_H, W, H - top - PANEL_H + 2, 0x74161f).setOrigin(0.5, 0).setDepth(140); this.bellows = A(556, top + 288, 'bellows', 142).setOrigin(0.5, 1).setScale(1 / 0.9);
    this.wheel = this.add.container(this.crank.x, this.crank.y, [this.add.image(0, 0, T('wheel')), this.add.image(108, 0, T('knob'))]).setDepth(155).setBlendMode(Phaser.BlendModes.NORMAL); this.arrow = A(this.crank.x, this.crank.y, 'arrow', 156).setScale(1.3); this.turnText = lacquerLabel(this, P, this.crank.x, top - 26, this.tt('turn'), { size: 26 }).setDepth(157); if (!this.textures.exists(T('ring'))) { const g = this.make.graphics({}, false); g.lineStyle(7, 0xffe08a, 1).strokeCircle(66, 66, 58).lineStyle(14, 0xffd060, 0.25).strokeCircle(66, 66, 58); g.generateTexture(T('ring'), 132, 132); g.destroy(); } this.ring = A(0, 0, 'ring', 151).setVisible(false); this.patch = A(448, top + 78, 'patch', 158).setVisible(false); this.patched = A(448, top + 78, 'patched', 158).setVisible(false);
    STOPS.forEach((s, i) => { const x = 78 + (i % 3) * 128, y = top + 86 + Math.floor(i / 3) * 102; this.knobs[s] = this.add.image(x, y, T('stops'), s).setDepth(150); this.spots[`stop.${s}`] = [x, y]; }); this.drawStops();
    // on the lid
    const on = (o: Phaser.GameObjects.Image | Phaser.GameObjects.Container, dy: number, d: number) => { o.setDepth(d); this.lidStuff.push({ o, dy }); return o; };
    this.tail = A(52, 0, 'tail', 164).setOrigin(0.92, 0.8); on(this.tail, 20, 164); this.catSnow = this.add.image(0, -112, T('snowplug')).setScale(0.9).setAlpha(0); this.cat = this.add.container(82, 0, [this.add.image(0, 0, T('cat')).setOrigin(0.5, 122 / 130).setScale(0.86), this.catSnow]).setBlendMode(Phaser.BlendModes.NORMAL); on(this.cat, 22, 166);
    this.pile = this.add.image(0, -44, T('coins')).setScale(0.9, 0.9).setVisible(false); this.hat = this.add.container(640, 0, [this.add.image(0, -36, T('hat')), this.pile]).setBlendMode(Phaser.BlendModes.NORMAL); on(this.hat, 24, 166); this.candle = A(556, 0, 'candle', 165).setOrigin(0.5, 1); on(this.candle, 22, 165); this.flame = A(556, 0, 'flame', 166).setOrigin(0.5, 0.75); this.setFigures();
    this.notes = this.add.particles(0, 0, T('wish'), { frame: 'note', speedY: { min: -110, max: -60 }, speedX: { min: -26, max: 26 }, scale: { start: 0.42, end: 0.62 }, alpha: { start: 0.85, end: 0 }, rotate: { min: -14, max: 14 }, lifespan: 1900, emitting: false }).setDepth(168); this.dog = addDog(this, this.F, lid + 26, 0.95, 60);
    this.purseText = words(this, 26, 0, '0', 30, { left: true }); this.add.container(this.rows.right - 96, this.rows.top + 38, [this.add.image(0, 0, T('wish'), 'coin').setScale(0.8), this.purseText]).setDepth(2000).setBlendMode(Phaser.BlendModes.NORMAL);
    applyCinematicLook(this, { phase: P.phase, grain: 0.07, vignette: 0.95 }); this.input.on('pointerdown', (p: Phaser.Input.Pointer, over: unknown[]) => { if (!over.length) this.down(p.x, p.y); }); this.input.on('pointermove', (p: Phaser.Input.Pointer) => { if (p.isDown) this.moved(p.x, p.y); }); this.input.on('pointerup', () => this.up()); this.input.on('pointerupoutside', () => this.up());
    const go = this.q.get('orgGo'); this.home(); if (go === 'own') this.openOwn(0); if (go === 'play' || this.q.has('orgAsk') || this.q.has('orgMood')) this.startEvening();
  }
  private setFigures(): void { const mine = FIGURES.filter((f) => this.sv.goods.includes(f)); mine.forEach((f, i) => { const x = 372 + (i - (mine.length - 1) / 2) * 74; let im = this.figs.get(f); if (!im) { im = this.add.image(x, 0, T('figs'), f).setOrigin(0.5, 104 / 110).setDepth(163).setScale(1 / 1.15); this.figs.set(f, im); this.lidStuff.push({ o: im, dy: 20 }); } im.setX(x); }); this.view.lights = this.sv.goods.includes('lights'); }

  // ───────────────────────────── screens ─────────────────────────────
  private clearUi(): void { this.ui.forEach((o) => o.destroy()); this.ui = []; for (const k of Object.keys(this.spots)) if (!k.startsWith('stop.')) delete this.spots[k]; this.swap?.destroy(); this.swap = undefined; this.tools.forEach((o) => o.destroy()); this.tools = []; this.setHint(''); }
  private btn(n: string, x: number, y: number, t: string, fn: () => void, o: { size?: number; quiet?: boolean; minW?: number; max?: number } = {}): Phaser.GameObjects.Container { const c = lacquerButton(this, this.F.P, x, y, t, () => { if (!this.sheet) fn(); }, o); if (o.max && c.width > o.max) c.list.forEach((q) => { if (q instanceof Phaser.GameObjects.Text) q.setScale(1); }); this.spots[n] = [x, y]; this.ui.push(c); return c; }
  private drawSwap(): void {
    this.swap?.destroy(); const n = this.tt(`d.${this.sv.last}`), x = 206, y = this.panelTop + 286, t = words(this, 14, 0, n, 25, { wrap: 1000 }); if (t.width > 296) t.setScale(296 / t.width); const P = this.F.P, g = this.add.graphics(); g.fillStyle(P.ink, 0.3).fillRoundedRect(-176, -31, 352, 68, 26).fillStyle(P.red, 1).fillRoundedRect(-176, -34, 352, 68, 26).lineStyle(3, P.gold, 1).strokeRoundedRect(-176, -34, 352, 68, 26);
    const c = this.add.container(x, y, [g, this.add.image(-148, 0, T('wish'), this.m.drum.mood).setScale(0.5), t]).setSize(352, 88).setDepth(152).setInteractive({ useHandCursor: true }).setBlendMode(Phaser.BlendModes.NORMAL); c.on('pointerup', () => { if (!this.sheet) this.openRack(); }); this.swap = c; this.spots.swap = [x, y];
  }
  private home(): void {
    this.clearUi(); this.closeAsk(); this.mode = 'home'; this.crank.w = 0; this.crank.release(); this.touch = null; this.view.work(false); this.view.asked = null; this.view.ghost = null; this.crowd.clear(); this.crowd.alpha = 1; this.fixed(false); this.turned = 0; this.found = undefined; this.asker = null; this.mount(this.sv.last); this.drawSwap(); this.purseText.setText(String(this.sv.kop)); this.pile.setVisible(this.sv.kop > 0); this.candle.setScale(1).setVisible(true);
    const y = this.view.lidPlay; /* where the lid will be: it may still be coming down */ this.ui.push(lacquerLabel(this, this.F.P, W / 2 - 8, this.rows.top + 38, this.tt('title'), { size: 34 }).setDepth(2000)); this.btn('own', 188, y - 258, this.tt('own'), () => this.openOwn(this.slot), { size: 27, minW: 316 }); this.btn('drums', 540, y - 258, this.tt('drums'), () => this.openRack(), { size: 27, minW: 300 }); this.btn('book', 188, y - 158, this.tt('book'), () => this.openBook(0), { size: 27, minW: 316, quiet: true }); this.btn('shop', 540, y - 158, this.tt('shop'), () => this.openShop(), { size: 27, minW: 300, quiet: true }); this.arrow.setVisible(true); this.turnText.setVisible(true);
  }
  private startEvening(): void {
    this.clearUi(); this.mode = 'play'; this.drawSwap(); this.arrow.setVisible(false); this.turnText.setVisible(false); this.clock = 0; this.kop = 0; this.happy = []; this.story = false; this.found = undefined; this.last = false; this.asked = false; this.asker = null; this.nextGuest = 1.2; this.nextTrouble = this.sv.runs ? 30 : 46; this.dogAt = this.rnd() < 0.35 ? 40 + this.rnd() * 70 : 1e9; this.crowd.clear(); this.crowd.speed = this.speed; this.crowd.patience = this.sv.runs ? 1 : 0.6; this.still = 0; this.purseText.setText('0'); this.pile.setVisible(false); this.steps = 0;
    this.crowd.onJoy = (l) => this.joy(l); this.crowd.onBored = (l) => { this.crowd.say(l, this.tt('say.bye'), 1300); }; this.crowd.onRing = () => this.ringDance(); this.teach('h.first', 200); if (this.q.get('orgMood')) this.nextTrouble = 3; if (this.q.has('orgAsk')) { this.asked = true; this.asker = this.crowd.ask(); }
  }
  private teach(k: string, delay = 0, ms = 6500): void { if (this.tuts.has(k) || (this.sv.seen[k] ?? 0) >= 2) return; this.tuts.add(k); this.sv.seen[k] = (this.sv.seen[k] ?? 0) + 1; this.time.delayedCall(delay, () => { if (this.mode !== 'play') return; this.setHint(this.tt(k)); this.time.delayedCall(ms, () => { if (this.mode === 'play') this.setHint(''); }); }); }
  private mount(id: string): void { this.voice.silence(); for (let k = 0; k < 16; k++) this.voice.mute(k, false); this.m.load(this.fresh(id)); this.view.held = null; this.view.show = 0; if (id !== this.sv.last) { this.sv.last = id; this.save(); } }
  private shut = (): void => { this.sheet = null; };
  private openRack(): void { this.sfx('paper', { volume: 0.5 }); this.sheet = rack(this, this.F.P, this.tt, this.sv, this.wanted().moods, (id) => { this.fixed(false); this.mount(id); this.drawSwap(); this.sfx('thud', { volume: 0.5 }); this.voice.tick(2, 0.7); }, this.shut); }
  private openBook(p: number): void { this.sfx('paper', { volume: 0.5 }); this.sheet = book(this, this.F.P, this.tt, this.sv, (l) => this.crowd.stamp(l), p, (n) => this.openBook(n), this.shut); }
  private openShop(): void { this.sfx('paper', { volume: 0.5 }); this.sheet = shop(this, this.F.P, this.tt, this.sv, (g) => this.buy(g), this.shut); }
  private buy(g: Good): void { const price = { dancer: 15, piccolo: 25, bear: 30, bells: 40, lights: 45, hussar: 50, goose: 60, ringer: 70 }[g]; if (this.sv.kop < price) { this.sfx('wrong'); this.setHint(this.tt('shop.poor', { n: price - this.sv.kop })); this.time.delayedCall(1600, () => this.setHint('')); return; } this.sv.kop -= price; this.sv.goods.push(g); this.save(); this.setFigures(); this.drawStops(); this.purseText.setText(String(this.sv.kop)); this.sfx('magic', { volume: 0.7 }); if (g === 'piccolo' || g === 'bells') { this.stops[g] = true; this.drawStops(); } this.sheet?.close(); flurry(this, W / 2, H / 2, [0xffd890, 0xff9a80, 0xffffff], 24, 2200); this.time.delayedCall(180, () => { if (!this.sheet && this.mode === 'home') this.openShop(); }); }
  private endEvening(): void {
    if (this.mode !== 'play') return; this.mode = 'result'; const e = { quality: this.quality(), kop: this.kop, happy: this.happy, drum: this.found, story: this.story }; this.bestQ = Math.max(this.bestQ, e.quality); this.sv.runs++; this.sv.best = Math.max(this.sv.best, e.quality); if (!this.sv.square && this.happy.length) setSquare(this.sv, this.sv.last); this.save();
    this.setHint(''); this.crowd.list.forEach((l) => l.leave()); this.sfx('success', { volume: 0.7 }); this.sheet = result(this, this.F.P, this.tt, e, (l) => this.crowd.stamp(l), { again: () => { this.sheet?.close(); this.sheet = null; this.home(); this.startEvening(); this.crank.w = 0; }, home: () => { this.sheet?.close(); this.sheet = null; this.home(); } }, (i, on) => { if (on) this.sfx('star', { pitch: 1 + i * 0.12 }); });
  }
  private quality(): number { return clamp(0.15 + (0.85 * this.happy.length) / HAPPY); }

  // ───────────────────────────── your own drums ─────────────────────────────
  private openOwn(i: number): void {
    this.clearUi(); this.mode = 'own'; this.slot = i; this.arrow.setVisible(false); this.turnText.setVisible(false); this.crowd.alpha = 1; this.m.load(drumOf(this.sv, `own${i}`)); this.voice.silence(); this.view.show = 0; this.view.work(true); this.undo = []; this.m.pos = -3; const y1 = this.rows.top + 134, y2 = y1 + 94, t = this.sv.own[i];
    this.ui.push(lacquerLabel(this, this.F.P, W / 2 - 8, this.rows.top + 38, this.tt(`d.own${i}`), { size: 31 }).setDepth(2000)); [0, 1, 2].forEach((k) => this.btn(`slot${k}`, 76 + k * 104, y1, ['I', 'II', 'III'][k], () => { this.keep(); this.openOwn(k); }, { size: 28, minW: 92, quiet: k !== i })); const here = this.sv.square === `own${i}`; this.btn('square', 536, y1, here ? `♪ ${this.tt('own.onsquare')}` : this.tt('own.square'), () => this.toSquare(), { size: here ? 22 : 27, minW: 312, quiet: here });
    this.btn('scale', 132, y2, this.tt(`own.scale${t.scale}`), () => this.change(() => { t.scale = (t.scale + 1) % 3; }), { size: 25, minW: 216, quiet: true }); this.btn('bar', 360, y2, this.tt(`own.bar${t.bar}`), () => this.change(() => { t.bar = t.bar === 6 ? 8 : 6; this.rebuild(); }), { size: 25, minW: 200, quiet: true }); this.btn('len', 588, y2, this.tt(`own.len${t.bars}`), () => this.change(() => { const n = t.bar * t.bars; t.bars = t.bars === 4 ? 8 : 4; if (t.bars === 8) t.pins = [...t.pins, ...t.pins.map((p) => ({ ...p, s: p.s + n }))]; else t.pins = t.pins.filter((p) => p.s < t.bar * 4); }), { size: 25, minW: 200, quiet: true }); this.drawTools(); if (!melodyPins(t.pins)) this.sayOwn('own.hint');
  }
  /** on a short screen the usual line would lie on the wishes over people's heads: there it is shown low on the drum */
  protected setHint(text: string): void {
    if (H > 1420 || !this.panelTop) { super.setHint(text); return; } const old = this.low; this.low = null; if (old) this.tweens.add({ targets: old, alpha: 0, duration: 160, onComplete: () => old.destroy() }); if (!text) return;
    const c = lacquerLabel(this, this.F.P, W / 2, this.panelTop - 46, text.replace(/\n/g, ' '), { size: 25, quiet: true }).setDepth(2000).setAlpha(0), t = c.list[1] as Phaser.GameObjects.Text; if (t.width > 610) c.setScale(630 / t.width); this.low = c; this.tweens.add({ targets: c, alpha: 1, duration: 240 });
  }
  private sayOwn(k: string, ms = 5000): void { const c = lacquerLabel(this, this.F.P, W / 2, this.view.cy, this.tt(k), { size: 24, quiet: true }).setDepth(420).setAlpha(0); const t = c.list[1] as Phaser.GameObjects.Text; if (t.width > 600) c.setScale(620 / t.width); this.ui.push(c); this.tweens.add({ targets: c, alpha: 1, duration: 260, delay: 300, y: this.panelTop - 60 }); this.tweens.add({ targets: c, alpha: 0, duration: 300, delay: ms }); }
  private rebuild(): void { const t = this.sv.own[this.slot], n = t.bar * t.bars; t.pins = [...backing(t.bar, t.bars), ...t.pins.filter((p) => p.k >= MEL0 && p.s < n)]; }
  private change(f: () => void): void { this.keep(); f(); this.save(); this.voice.tick(2); this.openOwn(this.slot); }
  private keep(): void { if (this.mode !== 'own') return; const id = `own${this.slot}`; this.sv.own[this.slot].pins = this.m.drum.pins; if (this.sv.square === id) setSquare(this.sv, id); this.save(); }
  private toSquare(): void { this.keep(); const id = `own${this.slot}`; if (melodyPins(this.m.drum.pins) < 4 || !setSquare(this.sv, id)) { this.sfx('wrong'); this.sayOwn('own.few', 2200); return; } this.sv.last = id; this.save(); this.sfx('magic', { volume: 0.7 }); this.openOwn(this.slot); this.sayOwn('own.set', 3200); }
  private drawTools(): void {
    this.tools.forEach((o) => o.destroy()); this.tools = []; const P = this.F.P, y = this.panelTop + 286; [['own.short', 1], ['own.long', 3], ['own.undo', 0]].forEach(([k, l], i) => { const x = 82 + i * 124, on = this.tool === l && !!l, g = this.add.graphics(); g.fillStyle(on ? P.red : 0x3a1024, 1).fillRoundedRect(-57, -34, 114, 68, 20).lineStyle(on ? 4 : 2, on ? P.goldLit : P.gold, 1).strokeRoundedRect(-57, -34, 114, 68, 20); const t = words(this, 0, 0, this.tt(k as string), 23, { wrap: 200 }); if (t.width > 100) t.setScale(100 / t.width); const c = this.add.container(x, y, [g, t]).setSize(118, 88).setDepth(152).setInteractive().setBlendMode(Phaser.BlendModes.NORMAL); c.on('pointerup', () => { this.voice.tick(1.5, 1.2); if (l) this.tool = l as number; else { const u = this.undo.pop(); if (u) { this.m.drum.pins.splice(0, 1e4, ...u); this.m.sync(); this.keep(); } } this.drawTools(); }); this.tools.push(c); this.spots[k as string] = [x, y]; });
  }

  // ───────────────────────────── a tune found by ear ─────────────────────────────
  private openAsk(): void {
    const lost = this.q.get('orgAsk') ? LOST.find((l) => l.id === this.q.get('orgAsk')) ?? LOST[0] : lostDrum(this.sv); if (!lost) return; this.askId = lost.id; this.before = this.sv.last; this.mode = 'ask'; this.askDone = false; this.clearUi(); this.fixed(false); this.crowd.frozen = true; this.voice.silence(); const D = DRUMS[lost.id], fr = fragment(lost.id, lost.from, lost.n), s0 = fr[0].s; this.targets = fr.map((p) => p.k);
    const mid = MEL0 + Math.floor(MELS / 2), pins = fr.map((p, i) => ({ s: Math.round((p.s - s0) * 2) / 2, k: mid + (i % 2 ? 1 : 0) - (this.targets[i] === mid + (i % 2) ? 2 : 0), l: Math.max(1, Math.min(3, p.l)) })); for (let i = 1; i < pins.length; i++) if (pins[i].s - pins[i - 1].s < 1) for (let j = i; j < pins.length; j++) pins[j].s += 0.5; const end = pins[pins.length - 1], n = Math.max(16, Math.ceil((end.s + end.l + 3) / D.bar) * D.bar); this.crank.w = 0; this.m.load({ ...D, id: 'ask', n, pins }); this.m.pos = -2.5; this.view.show = 0; this.view.work(true); this.view.asked = pins.map((pin) => ({ pin, ok: false }));
    const P = this.F.P, y = this.rows.top + 180, g = this.add.graphics(); g.fillStyle(P.ink, 0.35).fillRoundedRect(-326, -102, 652, 218, 30).fillStyle(0x4a1c40, 0.97).fillRoundedRect(-326, -108, 652, 218, 30).lineStyle(3, P.gold, 1).strokeRoundedRect(-326, -108, 652, 218, 30); const im = this.add.image(-262, 6, this.crowd.stamp(ASKER)), h = im.frame.height; im.setCrop(0, h * 0.03, im.frame.width, h * 0.5).setOrigin(0.5, 0.28).setScale(150 / (h * 0.5)); this.askBox = this.add.container(W / 2, y, [g, im]).setDepth(500).setBlendMode(Phaser.BlendModes.NORMAL).setAlpha(0); this.tweens.add({ targets: this.askBox, alpha: 1, duration: 300 });
    const lo = Math.min(...this.targets), hi = Math.max(...this.targets), x0 = -150, x1 = 270, span = Math.max(1, end.s); g.lineStyle(2, P.gold, 0.25); this.askDots = pins.map((p, i) => this.add.image(lerp(x0, x1, p.s / span), lerp(34, -76, (this.targets[i] - lo) / Math.max(1, hi - lo)), T('pin.ask')).setScale(0.95)); for (let i = 1; i < pins.length; i++) g.lineBetween(this.askDots[i - 1].x, this.askDots[i - 1].y, this.askDots[i].x, this.askDots[i].y); this.askBox.add(this.askDots); const t = words(this, 60, 82, this.tt('ask.hum'), 23, { wrap: 520, col: '#ffe9c8' }); if (t.height > 48) t.setScale(48 / t.height); this.askBox.add(t); this.tweens.add({ targets: im, angle: 3, duration: 620, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const c = this.btn('hum', 206, this.panelTop + 286, this.tt('ask.again'), () => this.hum(), { size: 26, minW: 340 }); c.setDepth(152); this.time.delayedCall(700, () => this.hum());
  }
  private hum(): void { if (this.mode !== 'ask' || this.askDone) return; const D = DRUMS[this.askId], pins = this.m.drum.pins, st = 60 / Math.min(110, D.bpm) / 2; pins.forEach((p, i) => { const at = p.s * st; this.voice.hum(D.comb[this.targets[i] - MEL0], p.l * st * 0.95, at); this.time.delayedCall(at * 1000, () => { const d = this.askDots[i]; if (d?.active) { d.setScale(1.6); this.tweens.add({ targets: d, scale: 0.95, duration: 380 }); } }); }); }
  private checkAsk(pin: Pin): void {
    const a = this.view.asked, i = this.m.drum.pins.indexOf(pin), b = this.askBox; if (!a || i < 0 || !b) return; const e = a[i], d = this.targets[i] - pin.k;
    if (d === 0) { e.ok = true; this.askDots[i].setTexture(T('pin')); this.voice.bell(this.m.drum.comb[pin.k - MEL0] + 12, 0.08); this.juice.sparkle(colX(pin.k), this.view.yOf(this.view.dist(pin.s)) ?? this.view.cy, 0xffd890, 10); this.buzz(10); if (a.every((q) => q.ok)) this.askWon(); else this.askSay(this.tt('ask.yes'), pin); } else this.askSay(this.tt(d > 0 ? 'ask.up' : 'ask.down'), pin);
  }
  private askSay(t: string, pin?: Pin): void { const b = this.askBox; if (!b) return; const py = pin ? this.view.yOf(this.view.dist(pin.s)) : null, c = lacquerLabel(this, this.F.P, pin && py !== null ? clamp(colX(pin.k), 170, W - 170) : 60, pin && py !== null ? py - 84 : 82, t, { size: 26 }); if (pin && py !== null) { c.setDepth(520); this.ui.push(c); } else b.add(c); c.setScale(0.7); this.tweens.add({ targets: c, scale: 1, duration: 180, ease: 'Back.easeOut' }); this.tweens.add({ targets: c, alpha: 0, delay: 1300, duration: 250, onComplete: () => c.destroy() }); }
  private askWon(): void {
    this.askDone = true; const id = this.askId; if (!this.sv.drums.includes(id)) this.sv.drums.push(id); this.found = id; this.askSay(this.tt('ask.done')); this.sfx('magic', { volume: 0.6 });
    this.time.delayedCall(1300, () => { if (this.mode !== 'ask') return; this.backToPlay(id); const l = this.asker; this.asker = null; if (l) { l.happy = true; l.hop = 1; this.coins(l.x, l.headY + 60, 8); this.crowd.say(l, this.tt('ask.done'), 2200); this.time.delayedCall(2600, () => l.leave()); } flurry(this, W / 2, this.view.lidY, [0xffd890, 0xffffff, 0xff9a80], 26, 420); this.setHint(`♪ ${this.tt('ask.found')}: ${this.tt(`d.${id}`)}`); this.time.delayedCall(3200, () => { if (this.mode === 'play') this.setHint(''); }); });
  }
  private closeAsk(): void { this.askBox?.destroy(); this.askBox = null; this.askDots = []; this.view.asked = null; this.crowd.frozen = false; }
  private backToPlay(id: string): void { this.closeAsk(); this.clearUi(); this.mode = 'play'; this.view.work(false); this.mount(id); this.crank.w = Math.max(this.crank.w, 0.3); this.drawSwap(); }

  // ───────────────────────────── the evening ─────────────────────────────
  private joy(l: Listener): void { if (!l.g || l.paid) return; l.paid = true; this.happy.push(l.g.id); const n = this.sv.friends[l.g.id] ?? 0; this.sv.friends[l.g.id] = n + 1; if (n < 3) this.story = true; this.coins(l.x, l.headY + 70, l.g.coins); this.crowd.say(l, this.tt('say.thanks'), 1000); this.buzz(12); }
  private coins(x: number, y: number, n: number): void {
    for (let i = 0; i < n; i++) this.time.delayedCall(i * 130, () => { const c = this.add.image(x, y, T('wish'), 'coin').setScale(0.42).setDepth(300), tx = this.hat.x + (Math.random() - 0.5) * 34, ty = this.view.lidY - 24; this.tweens.add({ targets: c, angle: 540, duration: 640 }); this.juice.arcTo(c, tx, ty, 130 + i * 12, 640, () => { c.destroy(); this.kop++; this.sv.kop++; this.sv.total++; this.save(); this.voice.coin(); this.purseText.setText(String(this.mode === 'home' ? this.sv.kop : this.kop)); this.pile.setVisible(true).setScale(0.9, clamp(0.3 + this.kop / 30, 0.3, 1.1)); this.juice.pop(this.hat, 0.06); }); });
  }
  private ringDance(): void { this.setHint(this.tt('h.round')); this.sfx('cheer', { volume: 0.5 }); this.time.delayedCall(2600, () => this.setHint('')); this.crowd.list.forEach((l, i) => this.time.delayedCall(900 + i * 300, () => this.coins(l.x, l.headY + 60, 2))); flurry(this, W / 2, this.view.lidY - 180, [0xffd890, 0xffffff, 0xff9a80, 0x9fe0ff], 34, 420, 260); }
  private startTrouble(): void {
    const pool: Trouble[] = ['key', 'groove', 'pipe', 'leak'], want = this.q.get('orgMood') as Trouble | null, k = want && pool.includes(want) ? want : pool.filter((t) => t !== this.lastTrouble)[Math.floor(this.rnd() * 3)]; this.lastTrouble = k; const d = this.m.drum; let key = -1;
    if (k === 'key') { const root = d.chords[0].tones.map((t) => t % 12), at = d.comb.map((m, i) => (root.includes(m % 12) ? i : -1)).filter((i) => i >= 2 && i < 9); key = MEL0 + (at[Math.floor(this.rnd() * at.length)] ?? 4); this.view.stuck = key; const pin = { s: 1, k: key, l: 1.2 }; this.trouble = { k, key, t: 0, pin }; this.voice.lift(pin, d, { ...this.stops, bells: false }); }
    else if (k === 'groove') { this.m.groove = { at: this.m.mod(Math.ceil(this.m.pos / d.bar + 0.4) * d.bar), back: 0, hits: 0 }; this.trouble = { k, key, t: 0 }; }
    else if (k === 'pipe') { const used = d.pins.filter((p) => p.k >= MEL0).map((p) => p.k); key = used[Math.floor(this.rnd() * used.length)] ?? 9; this.voice.mute(key, true); this.view.plug(key, true); this.trouble = { k, key, t: 0 }; } else { this.trouble = { k, key, t: 0 }; this.patch.setVisible(true); this.sfx('hiss', { volume: 0.4 }); }
    this.tuts.delete(`h.${k}`); if ((this.sv.seen[`h.${k}`] ?? 0) >= 2) this.sv.seen[`h.${k}`] = 1; this.teach(`h.${k}`, k === 'groove' ? 2600 : 700, 16000);
  }
  private fixed(byHand: boolean): void {
    const t = this.trouble; this.trouble = null; if (!t) return; if (this.mode === 'play') this.setHint(''); if (t.k === 'key') { this.view.stuck = -1; if (t.pin) this.voice.drop(t.pin); } if (t.k === 'pipe') { this.voice.mute(t.key, false); this.view.plug(t.key, false); if (byHand) this.juice.puff(colX(t.key), this.view.pipeY - 110, 0xffffff, 14); } if (t.k === 'groove') this.m.groove = null; if (t.k === 'leak') { this.patch.setVisible(false); if (byHand) { this.patched.setVisible(true).setScale(1.4); this.tweens.add({ targets: this.patched, scale: 1, duration: 200, ease: 'Back.easeOut' }); } }
    if (byHand) { this.sfx('pop', { volume: 0.6 }); this.voice.tick(3, 1.4); this.buzz(16); this.setHint(''); for (const l of this.crowd.list) if (l.st === 'listen') { l.m = clamp(l.m + 0.1); l.hop = 0.35; } }
  }
  private buzz(ms: number): void { try { navigator.vibrate?.(ms); } catch { /* not here */ } }

  // ───────────────────────────── fingers ─────────────────────────────
  private down(x: number, y: number): void {
    if (this.sheet || this.mode === 'load' || this.mode === 'result') return; const top = this.panelTop, v = this.view;
    if (this.trouble?.k === 'leak' && Math.hypot(x - 448, y - top - 78) < 74) { this.fixed(true); return; }
    for (const s of STOPS) { const [a, b] = this.spots[`stop.${s}`]; if (Math.abs(x - a) < 62 && Math.abs(y - b) < 51) { this.toggle(s); return; } }
    if (y > top - 40 && x > 404) { this.touch = { t: 'crank' }; this.crank.grab(x, y); return; }
    if (y > v.keyY + 40 && y < top) { const h = v.hole(x, y); if (!h) return; const pin = this.pinAt(h.s, h.k, x); this.touch = { t: 'drum', x, y, lx: x, ly: y, pin, how: '', s: this.m.mod(Math.round(h.s)), k: h.k, vy: 0 }; return; }
    const k = v.pipeAt(x, y); if (k >= 0) { if (this.trouble && (this.trouble.k === 'key' || this.trouble.k === 'pipe') && Math.abs(k - this.trouble.key) <= 1) { this.fixed(true); return; } this.toot(k); this.touch = { t: 'pipe', k }; return; }
    if (this.mode !== 'play' && this.mode !== 'home') return;
    if (y > v.lidY - 100 && y < v.lidY + 40) { if (x < 150) { this.sfx('giggle', { volume: 0.2, pitch: 1.5 }); this.juice.squash(this.cat); this.crowd.say({ x: 90, headY: v.lidY - 84 } as Listener, this.tt('say.cat'), 900); return; } for (const [f, im] of this.figs) if (Math.abs(im.x - x) < 40) { this.figA[f] = 1; this.voice.bell(84 + FIGURES.indexOf(f) * 2, 0.06); return; } }
    const l = this.crowd.at(x, y); if (l) { if (!l.g && l.st === 'ask') this.openAsk(); else { l.hop = 0.35; this.voice.hum(60 + (l.g?.pitch ?? 1) * 6, 0.16); } }
  }
  private pinAt(s: number, k: number, x: number): Pin | null { let best: Pin | null = null, bd = 1; for (const p of this.m.drum.pins) { const n = this.m.drum.n; let ds = this.m.mod(s - p.s); if (ds > n / 2) ds -= n; const along = ds < 0 ? -ds : Math.max(0, ds - (p.l - 0.6)), dk = this.mode === 'ask' ? Math.abs(p.k - k) / 2.6 : Math.abs(colX(p.k) - x) / 30, d = Math.max(along / 0.62, dk); if (d < bd) { bd = d; best = p; } } return best; }
  private toot(k: number): void { this.voice.toot(k, this.m.drum); this.view.speakNow(k, k >= MEL0); this.buzz(5); }
  private moved(x: number, y: number): void {
    const t = this.touch; if (!t) return; if (t.t === 'crank') { this.crank.move(x, y); return; } if (t.t === 'pipe') { const k = this.view.pipeAt(x, y); if (k >= 0 && k !== t.k) { t.k = k; this.toot(k); } return; }
    const v = this.view, dx = x - t.x, dy = y - t.y;
    if (!t.how && Math.hypot(dx, dy) > 13) { if (t.pin && this.mode === 'ask') t.how = this.view.asked?.find((a) => a.pin === t.pin)?.ok ? 'spin' : 'slide'; else if (t.pin && this.mode === 'own') { t.how = 'move'; v.held = t.pin; this.voice.tick(1.4, 0.8); } else t.how = Math.abs(dy) >= Math.abs(dx) || this.mode !== 'own' ? 'spin' : 'slide'; }
    if (t.how === 'spin') { const d = v.drag(y, y - t.ly); this.crank.w = 0; this.m.advance(d, 1 / 60); this.crank.angle += (d / this.spt) * 2 * Math.PI; t.vy = lerp(t.vy, d * 60, 0.35); this.spin = 0.12; }
    else if (t.how === 'slide' || t.how === 'move') {
      const h = v.hole(x, t.how === 'move' ? y - 58 : t.y), k = h ? Math.max(this.mode === 'ask' ? MEL0 : 0, h.k) : t.k;
      if (this.mode === 'ask' && t.pin) { if (t.pin.k !== k) { t.pin.k = k; this.toot(k); this.voice.tick(0.8); } } else { const s = t.how === 'move' && h ? this.m.mod(Math.round(h.s)) : t.s; if (k !== t.k || !v.ghost) this.toot(k); t.k = k; t.s = s; v.ghost = { s, k, l: t.pin?.l ?? this.tool, warm: 0 }; if (t.how === 'move' && (!h || y > this.panelTop + 30)) v.ghost = null; }
    }
    t.lx = x; t.ly = y;
  }
  private up(): void {
    const t = this.touch; this.touch = null; if (!t) return; if (t.t === 'crank') { this.crank.release(); return; } if (t.t !== 'drum') return; const v = this.view;
    if (t.how === 'spin') { this.crank.w = clamp(t.vy / this.spt, -1.1, 1.1); return; } if (this.mode === 'ask') { if (t.pin && t.how === 'slide') this.checkAsk(t.pin); else if (t.pin) this.toot(t.pin.k); return; }
    const pins = this.m.drum.pins, own = this.mode === 'own'; if (own) { this.undo.push(pins.map((p) => ({ ...p }))); if (this.undo.length > 30) this.undo.shift(); }
    if (t.how === 'move' && t.pin) { const g = v.ghost; v.held = null; v.ghost = null; const i = pins.indexOf(t.pin); if (i >= 0) pins.splice(i, 1); if (g) this.setPin(g.s, g.k, g.l); else this.pull(t.pin); } else if (!t.how && t.pin) { const i = pins.indexOf(t.pin); if (i >= 0) pins.splice(i, 1); this.pull(t.pin); } else { v.ghost = null; this.setPin(t.s, t.k, own ? this.tool : 1); if (!t.how) this.toot(t.k); }
    this.m.sync(); if (own) this.keep();
  }
  private setPin(s: number, k: number, l: number): void { const pins = this.m.drum.pins, i = pins.findIndex((p) => p.s === s && p.k === k); if (i >= 0) pins.splice(i, 1); if (pins.length > 380) return; pins.push({ s, k, l: k === 0 ? 1 : l }); this.voice.tick(2, 1); this.buzz(8); const y = this.view.yOf(this.view.dist(s)); if (y !== null) this.juice.sparkle(colX(k), y, 0xffe0a0, 5); }
  private pull(p: Pin): void { this.voice.tick(2, 0.7); this.sfx('pop', { volume: 0.35, pitch: 1.4 }); this.buzz(8); const y = this.view.yOf(this.view.dist(p.s)) ?? this.view.cy, im = this.add.image(colX(p.k), y, T(p.k === 0 ? 'pin.drum' : p.k < MEL0 ? 'pin.bass' : 'pin')).setScale(0.7).setDepth(300); this.juice.arcTo(im, im.x + (Math.random() - 0.5) * 120, this.panelTop + 30, 110, 520, () => { im.destroy(); this.voice.coin(0.4); }); }
  private toggle(s: Stop): void { if (!hasStop(this.sv, s)) { this.voice.tick(2, 0.6); this.juice.wobble(this.knobs[s], 9); return; } this.stops[s] = !this.stops[s]; this.drawStops(); this.voice.tick(2.4, this.stops[s] ? 1.1 : 0.7); this.sfx('switch', { volume: 0.4 }); this.buzz(8); this.juice.pop(this.knobs[s], 0.14); this.sv.seen['h.stops'] = 9; }
  private drawStops(): void { for (const s of STOPS) this.knobs[s]?.setTexture(T('stops'), this.stops[s] ? `${s}.on` : s).setAlpha(hasStop(this.sv, s) ? 1 : 0.32); }

  // ───────────────────────────── every frame ─────────────────────────────
  private lifted(pin: Pin, ago: number): void {
    const d = this.m.drum; if (this.touch?.t === 'drum' && this.touch.how === 'spin') this.wind = Math.max(this.wind, 0.55); this.voice.lift(pin, d, this.stops, ago, this.dt); this.voice.tick(0.35, 0.9 + pin.k * 0.02); this.steps++; if (pin.k === 0 ? this.stops.drum : true) this.view.speakNow(pin.k, pin.k >= MEL0);
    if (pin.k >= MEL0) { this.figA.dancer = 1; if (pin.k > MEL0 + 6) this.figA.goose = 1; if (this.steps % 5 === 0 && quality.level < 2 && this.mode !== 'own') this.notes.emitParticleAt(colX(pin.k), this.view.lidY - 6, 1); } else if (pin.k) this.figA.hussar = 1; else { this.figA.bear = 1; if (pin.s % d.bar === 0) { this.figA.ringer = 1; if (this.crank.held) this.buzz(5); if (this.stops.drum && this.catSnow.alpha > 0.3) { this.juice.puff(this.cat.x, this.view.lidY - 90, 0xffffff, 8); this.catSnow.setAlpha(0); } } }
  }
  private dt = 0.016; private haveN = -1; private have: Mood[] = [];
  private moods(): Mood[] { const n = this.sv.drums.length; if (n !== this.haveN) { this.haveN = n; this.have = [...new Set(this.sv.drums.map((id) => drumOf(this.sv, id).mood))]; } return this.have; }
  private tick(dt: number): void {
    this.dt = dt; const v = this.view, frozen = !!this.sheet && this.sheet.kind !== 'result'; if (frozen) this.crank.w *= Math.exp(-dt / 0.4); const turns = this.crank.update(dt), d = turns * this.spt; this.spin = Math.max(0, this.spin - dt); if (!this.spin && d) this.m.advance(d, dt);
    const w = Math.abs(this.crank.w), leak = this.trouble?.k === 'leak' ? 1 : 0, spin = this.touch?.t === 'drum' && this.spin > 0 ? clamp(Math.abs(this.touch.vy) / 2.5) : 0, want = Math.max(clamp(w / 0.17), spin) * (leak ? 0.7 + 0.12 * Math.sin(this.time.now / 170) : 1); this.wind += (want - this.wind) * (1 - Math.exp(-dt / (want > this.wind ? 0.07 : 0.3))); this.voice.wind(this.wind, leak * this.wind); this.bpm += (w * this.spt * 30 - this.bpm) * (1 - Math.exp(-dt / 0.7));
    v.show += (1 - v.show) * (1 - Math.exp(-dt / 0.14)); v.update(dt, this.stops, this.wind);
    // the bottom: wheel, bellows
    this.wheel.setRotation(this.crank.angle); (this.wheel.list[1] as Phaser.GameObjects.Image).setRotation(-this.crank.angle); this.bellows.setScale(1 / 0.9, (1 / 0.9) * (0.86 + 0.16 * this.wind * (0.5 + 0.5 * Math.sin(this.crank.angle)) + 0.1 * this.wind)); if (this.arrow.visible) { this.arrow.setRotation(Math.sin(this.time.now / 700) * 0.35 + 0.2).setAlpha(0.75 + 0.25 * Math.sin(this.time.now / 350)); }
    // the lid and its crew
    const beat = this.m.beat, L = v.lidY; for (const q of this.lidStuff) q.o.setY(L + q.dy); this.tail.setAngle(Math.sin(beat * Math.PI) * 9 * this.wind + Math.sin(this.time.now / 900) * 3); this.cat.setAngle(Math.sin(beat * Math.PI) * 3.4 * this.wind).setScale(1, 1 + 0.012 * Math.sin(this.time.now / 800)); this.catSnow.setAlpha(clamp(this.catSnow.alpha + (this.wind > 0.3 ? -0.02 : 0.035) * dt));
    for (const [f, im] of this.figs) { const a = (this.figA[f] = Math.max(0, (this.figA[f] ?? 0) - dt / (f === 'dancer' ? 0.5 : 0.28))), s = 1 / 1.15; if (f === 'dancer') { const cs = Math.cos(beat * Math.PI); im.setScale(s * (cs < 0 ? -1 : 1) * Math.max(0.3, Math.abs(cs)), s * (1 + a * 0.06)); } else if (f === 'bear') im.setScale(s * (1 + a * 0.08), s * (1 - a * 0.1)); else if (f === 'hussar') im.setAngle(0).setY(im.y - a * 9); else if (f === 'goose') im.setScale(s, s * (1 + a * 0.16)); else im.setAngle(Math.sin(a * 9) * 11 * a); }
    const left = this.mode === 'play' ? clamp(1 - this.clock / EVENING) : 1; this.candle.setScale(1, 0.24 + 0.76 * left); this.flame.setPosition(556 + Math.sin(this.time.now / 130) * 0.8, L + 22 - 74 * this.candle.scaleY + 4).setScale(0.85, 0.85 + 0.09 * Math.sin(this.time.now / 90));
    const M: Music = { have: this.moods(), bpm: this.bpm, wind: this.wind, beat, bar: this.m.drum.bar, stops: this.stops, drum: this.m.drum, back: this.crank.w < -0.05 }; this.crowd.alpha = 1 - v.open; this.crowd.update(dt, M, L + 92);
    if (this.mode === 'home' && !this.sheet) { this.turned += Math.abs(d); if (this.turned > this.spt * 0.7) this.startEvening(); } if (this.mode === 'play' && !frozen) this.evening(dt * this.speed, M); this.guide(dt);
  }
  /** what the people in front wish for most, counted over the bubbles now shown */
  private wanted(): { stop: Stop | null; moods: string[]; tempo: boolean } {
    let stop: Stop | null = null, n = 0, tempo = false; const moods: string[] = [], c: Partial<Record<Stop, number>> = {};
    for (const l of this.crowd.list) { const w = l.st === 'listen' ? l.showing : null; if (!w) continue; if (w.kind === 'mood') moods.push(w.mood); else if (w.kind === 'on' || w.kind === 'off') { const k = (c[w.stop] = (c[w.stop] ?? 0) + 1); if (k > n && hasStop(this.sv, w.stop)) { n = k; stop = w.stop; } } else tempo = true; }
    return { stop, moods, tempo };
  }
  /** show, don't tell: the knob somebody asks for glows, the drum label breathes when a different tune is wanted, the arrow returns when the music stops */
  private guide(dt: number): void {
    const play = this.mode === 'play' && !this.sheet, w = play ? this.wanted() : { stop: null, moods: [], tempo: false }, t = this.time.now; this.still = play && this.wind < 0.2 ? this.still + dt : 0;
    if (w.stop) { const [x, y] = this.spots[`stop.${w.stop}`]; this.ring.setVisible(true).setPosition(x, y).setAlpha(0.55 + 0.4 * Math.sin(t / 170)).setScale(0.92 + 0.06 * Math.sin(t / 170)); } else this.ring.setVisible(false);
    if (this.swap && this.mode === 'play') this.swap.setScale(w.moods.length && !w.stop ? 1 + 0.045 * Math.max(0, Math.sin(t / 200)) : 1);
    if (this.mode === 'play') { const on = this.still > 2.2; this.arrow.setVisible(on); if (on) this.arrow.setRotation(Math.sin(t / 700) * 0.35 + 0.2).setAlpha(0.75 + 0.25 * Math.sin(t / 350)); }
  }
  private evening(dt: number, M: Music): void {
    const playing = this.wind > 0.25; this.clock += dt * (playing ? 1 : 0.45); this.nextGuest -= dt; const listeners = this.crowd.list.filter((l) => l.g && l.st !== 'go').length;
    if (this.nextGuest <= 0 && this.clock < EVENING - 16 && !this.crowd.ring) { if (listeners < (this.asker ? 3 : 4)) this.crowd.come(this.crowd.came === 0 && !this.sv.runs ? 'baker' : undefined); this.nextGuest = (listeners < 2 ? 6 : 11) + this.rnd() * 4; }
    if (this.crowd.came > 0 && this.clock > 9) this.teach('h.read'); if (this.clock > 22) this.teach('h.stops'); if (this.clock > 32 && this.crowd.list.some((l) => l.wish?.kind === 'mood')) this.teach('h.mood');
    if (!this.asked && this.clock > (this.sv.runs ? 44 : 58) && lostDrum(this.sv) && !this.trouble && !this.crowd.ring) { const l = this.crowd.ask(); if (l) { this.asked = true; this.asker = l; } } if (this.asker?.st === 'ask' && this.asker.age > 0.1 && !this.tuts.has('asked')) { this.tuts.add('asked'); this.crowd.say(this.asker, this.tt('ask.hello'), 2600); this.setHint(this.tt('h.ask')); this.time.delayedCall(5000, () => { if (this.mode === 'play') this.setHint(''); }); } if (this.asker && this.asker.st === 'ask' && this.asker.age > 45 / this.speed) { this.asker.leave(); this.asker = null; }
    if (this.trouble) { this.trouble.t += dt; if (this.trouble.t > (this.trouble.k === 'leak' ? 30 : 18)) this.fixed(false); } else { this.nextTrouble -= playing ? dt : 0; if (this.nextTrouble <= 0 && this.crank.w > 0.15 && !this.asker && !this.crowd.ring) { this.startTrouble(); this.nextTrouble = 42 + this.rnd() * 14; } }
    if (this.clock > this.dogAt) { this.dogAt = 1e9; this.dog?.run(-140, W + 140); this.crowd.list.forEach((l) => { l.hop = 0.5; }); this.sfx('giggle', { volume: 0.4 }); }
    if (M.back && playing) { this.backT += dt; if (this.backT > 1.6 && !this.trouble) { this.backT = -14; const l = this.crowd.list.find((q) => q.st === 'listen'); if (l) { this.crowd.say(l, this.tt('say.back'), 1500); l.m = clamp(l.m + 0.12); l.hop = 0.5; this.sfx('giggle', { volume: 0.4 }); } } } else this.backT = Math.min(0, this.backT + dt * 0.5);
    if (!this.last && this.clock > EVENING - 14) { this.last = true; this.setHint(this.tt('h.last')); this.time.delayedCall(3000, () => { if (this.mode === 'play') this.setHint(''); }); } if (this.clock >= EVENING && !this.crowd.ring) this.endEvening();
  }

  /** ← steps back: sheet, tune by ear, your drums, the evening → the organ at rest → pay the best evening → the fair */
  protected exitToHub(): void {
    if (this.paid || this.mode === 'load') { super.exitToHub(); return; } if (this.sheet?.kind === 'result') { this.sheet.close(); this.sheet = null; this.home(); return; } if (this.sheet) { this.sheet.close(); return; }
    if (this.mode === 'ask') { if (this.askDone) return; const l = this.asker; this.asker = null; this.backToPlay(this.before); l?.leave(); return; } if (this.mode === 'own') { this.keep(); this.home(); return; } if (this.mode === 'play') { if (this.happy.length) this.endEvening(); else this.home(); return; }
    if (this.bestQ > 0) { this.paid = true; this.crank.w = 0; this.mode = 'result'; this.complete({ quality: this.bestQ }); return; } super.exitToHub();
  }
  private hook(): void {
    const self = this; (window as unknown as { __organ?: unknown }).__organ = { raw: this, get mode() { return self.mode; }, get spots() { return { ...self.spots, ...self.sheet?.spots }; }, get sheet() { return self.sheet?.kind ?? ''; }, get crank() { return { x: self.crank.x, y: self.crank.y, w: self.crank.w, held: self.crank.held }; }, get bpm() { return self.bpm; }, get wind() { return self.wind; }, get pos() { return self.m.pos; }, get clock() { return self.clock; }, get kop() { return self.kop; }, get happy() { return self.happy; }, get stops() { return self.stops; }, get trouble() { return self.trouble ? { k: self.trouble.k, key: self.trouble.key } : null; }, get ring() { return self.crowd.ring; }, get save() { return self.sv; }, get spt() { return self.spt; }, get drum() { const d = self.m.drum; return { id: d.id, n: d.n, bar: d.bar, pins: d.pins.length, mel: melodyPins(d.pins) }; }, get lid() { return self.view?.lidY; }, get keyY() { return self.view?.keyY; }, get pipeY() { return self.view?.pipeY; }, panelTop: this.panelTop, H, colX,
      get people() { return self.crowd.list.map((l) => ({ id: l.g?.id ?? 'asker', st: l.st, m: l.m, fit: l.fit, wish: l.wish, x: l.x, y: l.headY + 80 })); }, get ask() { return self.mode === 'ask' ? self.m.drum.pins.map((p, i) => ({ x: colX(p.k), y: self.view.yOf(self.view.dist(p.s)), tx: colX(self.targets[i]), ok: self.view.asked?.[i].ok })) : null; }, yOf: (s: number) => self.view.yOf(self.view.dist(s)), get voice() { return self.voice.on; }, stars: () => starsOf(self.quality()) };
  }
}
