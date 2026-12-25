import Phaser from 'phaser';
import { ghost } from './ghost';
import { audio, type PlayOpts } from '../../core/audio';
import { ChoreScene } from '../../core/ChoreScene';
import { applyCinematicLook } from '../../core/look';
import { store } from '../../core/save';
import { H, W } from '../../core/style';
import { addFair, createMoroz, flurry, lacquerButton, lacquerPanel, say, type Fair, type Moroz } from '../../fair';
import { DISTRICTS, LEVELS, SKY, giftsFor } from './levels';
import { BIT, allLit, cleared, has, kindsFor, lit, load, seedOf, unlocked, worth, type Save } from './data';
import { Flight } from './flight';
import { FrostView } from './frostview';
import { Hero } from './hero';
import { Hud, text } from './hud';
import { buildMap } from './map';
import './sfx';
import { semi } from './sfx';
import { Sim, STEP, type Ev, type Gift, type Kind, type LevelDef, type Mood } from './sim';
import { Stage, Y0 } from './stage';
import { T, bake, frostAtlas, paintMoon, paintRidge } from './art';
import { giftScene, medal, type Medal } from './window';

type View = 'map' | 'run' | 'sky' | 'flight';
interface Go { view?: View; d?: number; l?: number; open?: number }
const URLQ = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
const LINE: Partial<Record<Ev['e'], [string, string?, number?]>> = { edge: ['g.edge', 'm.edge', 0.55], slip: ['g.slip', 'm.slip', 1], back: ['m.fall', 'g.fall', 0.9], topple: ['g.topple', 'm.topple', 1], creak: ['g.creak', 'm.creak', 0.5], catEye: ['g.catEye', undefined, 1], catWake: ['m.cat', 'g.cat', 1], star: ['g.star', 'm.star', 0.8], secret: ['g.secret', 'm.secret', 1], bell: ['g.bell', 'm.bell', 0.8], pile: ['m.pile', undefined, 1], gust: ['g.wind', 'm.wind', 0.4], steam: ['g.steam', 'm.steam', 0.7], rev: ['g.rev', 'm.rev', 1], revHome: ['r.thanks', undefined, 1], ballLost: ['g.ball', undefined, 0.7], blocked: ['g.back', undefined, 0.3] };
export const buzz = (p: number | number[]): void => { try { navigator.vibrate?.(p); } catch { /* not every phone can */ } };

/** NIGHT OF PRESENTS. Map → a district of four windows → the city glows a little more; when all glows, the flight. */
export default class MorozScene extends ChoreScene {
  save!: Save; F!: Fair; view: View = 'map'; stage: Stage | null = null; sim: Sim | null = null; frost: FrostView | null = null; hero!: Hero; ded!: Moroz; hud: Hud | null = null; flight: Flight | null = null; mode: 'play' | 'pan' | 'gift' | 'end' | 'idle' = 'idle'; idx = 0; district = 0; speed = 1; readonly Y0 = Y0;
  private go: Go = {}; private won = new Map<string, number>(); private paid = false; private acc = 0; private ox = 0; private press: { x: number; y: number; t: number; drew: boolean } | null = null; private growT = 0; private quietT = 0; private idleT = 0; private nudge = 0; private raised = false; private run: number[] = []; private gifts: Gift[] = []; private mood: Mood = 'clear'; private slideT = 0; private kind: Kind = 'ice'; private teach: (() => void) | null = null;
  constructor() { super('moroz'); }
  init(data?: Go): void { this.go = data ?? {}; if (!this.go.view) { this.won.clear(); this.paid = false; const v = URLQ.get('mz'); if (v) { const l = LEVELS.findIndex((q) => q.id === v); this.go = l >= 0 ? { view: 'run', d: Math.floor(l / 4), l: l % 4 } : { view: v as View, d: Number(URLQ.get('mzd') ?? 0) }; } } }
  protected build(): void {
    this.save = load(store.chore('moroz').state); if (URLQ.has('mzall') && !this.go.open && !lit(this.save)) { const n = Number(URLQ.get('mzall')) || 24; LEVELS.slice(0, n).forEach((l, i) => { this.save.m[l.id] = i % 3 ? 7 : 3; }); this.save.fair.windows = n; }
    this.view = this.go.view ?? 'map'; this.stage = null; this.sim = null; this.frost = null; this.flight = null; this.hud = null; this.press = null; this.mode = 'idle'; this.acc = 0; this.ox = 0; this.raised = false; this.quietT = 1.2; this.idleT = 0; this.run = []; this.speed = Number(URLQ.get('mzspeed') ?? 1);
    const d = this.district = this.go.d ?? 0; this.F = addFair(this, { id: 'moroz', seed: this.view === 'map' ? 3 : 11 + d * 7, time: 'night', width: this.view === 'run' ? 2880 : this.view === 'flight' ? 2600 : 720, ground: Math.round(this.view === 'map' ? H * 0.34 : H * 0.86), fir: this.view === 'map' ? { x: 360, h: 230, factor: 0.2 } : { x: 430, h: 400, factor: 0.2 }, market: 0, garlands: 0, frame: false, snowfall: 0.8, town: true }); this.cameras.main.setScroll(0, 0).setBounds(-4000, 0, 90000, H);
    if (this.view !== 'map') { const y = Math.max(230, H * 0.19); this.add.image(560, y, 'glow').setTint(0xb8ccff).setBlendMode(Phaser.BlendModes.ADD).setDisplaySize(560, 560).setAlpha(0.42).setScrollFactor(0.02, 1).setDepth(-960); this.add.image(560, y, bake(this, 'moon', 160, 160, (c) => paintMoon(c), 1.5)).setScale(1 / 1.5).setScrollFactor(0.02, 1).setDepth(-959); }
    audio.playMusic('moroz.night'); this.input.on('pointerdown', this.down, this); this.input.on('pointermove', this.move, this); this.input.on('pointerup', this.up, this); this.input.on('pointerupoutside', this.up, this); this.events.on('mz.flap', () => { this.sfx('mz.flap', { volume: 0.5 }); if (Math.random() < 0.4) this.sfx('mz.coo', { volume: 0.6 }); }); this.events.once('shutdown', () => { this.events.off('mz.flap'); this.input.off('pointerdown', this.down, this); this.input.off('pointermove', this.move, this); this.input.off('pointerup', this.up, this); this.input.off('pointerupoutside', this.up, this); });
    if (this.view === 'map') buildMap(this, this.F, this.save, { d: this.go.open, tt: this.tt, rows: this.rows, play: (dd, l) => this.travel({ view: 'run', d: dd, l }), sky: () => this.travel({ view: 'sky' }), fly: () => this.travel({ view: 'flight' }) }); else if (this.view === 'flight') this.flight = new Flight(this, this.F, { tt: this.tt, best: this.save.best, end: (n, q) => this.landed(n, q), again: () => this.travel({ view: 'flight' }), map: () => this.travel({ view: 'map' }) }); else this.roofs();
    this.time.delayedCall(0, () => { const u = this as unknown as Record<string, Phaser.GameObjects.Container | undefined>; for (const k of ['backPill', 'hintBox']) u[k]?.setScrollFactor(0, 0, true); }); this.bub = null; this.lastN = 0;
    applyCinematicLook(this, { phase: this.F.P.phase, grain: 0.08, vignette: 1.1 }); (window as unknown as { __moroz: unknown }).__moroz = this;
  }
  sfx(n: string, o?: PlayOpts): void { super.sfx(n, o); }
  travel(go: Go): void { if (this.mode === 'end' && !go.view) return; this.input.enabled = false; this.cameras.main.fadeOut(260, 27, 36, 64); this.cameras.main.once('camerafadeoutcomplete', () => { this.input.enabled = true; this.scene.restart(go); }); }
  protected exitToHub(): void {
    if (this.paid) { super.exitToHub(); return; } if (this.view !== 'map') { this.travel({ view: 'map', open: undefined }); return; }
    const w = [...this.won.values()].sort((a, b) => b - a).slice(0, 4), q = w.reduce((a, b) => a + b, 0) / 4; if (q > 0) { this.paid = true; this.complete({ quality: q }, this.save); return; } super.exitToHub();
  }
  private keep(): void { this.save.fair.windows = lit(this.save); store.setChoreState('moroz', this.save); }

  // ───────────── a night on the roofs ─────────────
  private roofs(): void {
    const sky = this.view === 'sky', P = this.F.P; this.idx = sky ? 0 : this.go.l ?? 0; const again = !sky && cleared(this.save, DISTRICTS[this.district]), n = store.chore('moroz').timesDone + this.save.flights + medals3(this.save), r = Math.floor(Math.random() * 97);
    this.mood = (URLQ.get('mzmood') as Mood) ?? (again ? (['clear', 'windy', 'thaw', 'frost'] as Mood[])[(n + r) % 4] : 'clear'); this.gifts = (sky ? [SKY] : DISTRICTS[this.district].levels).map((l, i) => { const g = giftsFor(l); return again ? g[(n + i + r) % g.length] : l.gift; });
    this.add.image(0, H - 230, bake(this, 'ridge', 720, 230, (c) => paintRidge(c, P, 230), 1)).setOrigin(0).setScrollFactor(0).setDepth(1100); this.ded = createMoroz(this, P, 104, H - Math.max(44, H - this.rows.bottom - 20), { scale: 0.62 }); this.ded.setScrollFactor(0, 0, true).setDepth(1110);
    this.hud = new Hud(this, P, this.rows.bottom, this.rows.right - 38, this.rows.top + 38, (k) => { this.kind = k; this.sfx('mz.snap', { pitch: 1.2 }); buzz(8); this.hint(`k.${k}`, 1600); }, sky ? kindsFor(this.save, 0) : kindsFor(this.save, this.district)); this.kind = this.hud.kind; const own = DISTRICTS[this.district].kind; if (own && !sky && this.idx === 0) { this.kind = own; this.hud.pick(own); } this.hud.time(this.clockAt(), true);
    this.hero = new Hero(this, P); this.frost = new FrostView(this, () => this.ox, Y0); this.open(0); this.mode = 'play'; if (this.mood !== 'clear') { this.hint(`mood.${this.mood}`, 2600); }
    this.time.delayedCall(700, () => { this.talk('m.start', 'm'); this.time.delayedCall(1900, () => this.talk('g.start', 'g')); });
  }
  private clockAt(): number { return this.view === 'sky' ? 0.4 : Math.min(1, (this.district * 4 + this.idx) / 24); }
  private get level(): LevelDef { return this.view === 'sky' ? SKY : DISTRICTS[this.district].levels[this.idx]; }
  private open(ox: number): void { const l = this.level; this.ox = ox; this.stage = new Stage(this, this.F, l, ox, has(this.save, l.id, BIT.gift)); this.start(); }
  private start(): void { const l = this.level; this.sim = new Sim(l, { gift: this.gifts[this.idx], mood: this.mood, seed: seedOf(l) + 7 }); this.hero.give(this.sim.gift); this.hero.hidden = false; this.idleT = 0; this.nudge = 0; this.press = null; const key = l.sky ? 'h.sky' : l.hint; if (key && (this.mood === 'clear' || this.idx)) this.setHint(this.tt(key)); this.teach?.(); this.teach = null; if (!l.sky && (l.id === 'b1' || l.id === 'b2') && !this.save.m[l.id]) this.time.delayedCall(1200, () => this.show()); }
  /** the first two windows: a ghost finger draws the bridge from her roof to the window */
  private show(): void { const l = this.level, s = this.sim; if (!s || s.strokes.length || this.mode !== 'play' || this.teach) return; const a = l.roofs[0], b = l.roofs[l.goal.roof], x = this.ox; this.teach = ghost(this, [[x + a.x1 - 30, Y0 + a.y - 6], [x + (a.x1 + b.x0) / 2, Y0 + (a.y + b.y) / 2 + 14], [x + b.x0 + 30, Y0 + b.y - 6]], 1500); }
  private hint(k: string, ms: number): void { this.setHint(this.tt(k)); this.time.delayedCall(ms, () => { if (this.mode === 'play' && this.sim) this.setHint(this.tt(this.level.sky ? 'h.sky' : this.level.hint ?? 'h.draw')); }); }

  // ───────────── one finger ─────────────
  private down(p: Phaser.Input.Pointer): void { if (this.flight) { this.flight.down(p.x, p.y); return; } if (this.mode !== 'play' || this.hud?.hit(p.x, p.y) || (p.x < this.rows.left + 100 && p.y < this.rows.top + 90)) return; this.press = { x: p.x, y: p.y, t: this.time.now, drew: false }; }
  private move(p: Phaser.Input.Pointer): void {
    if (this.flight) { if (p.isDown) this.flight.down(p.x, p.y); return; } if (!p.isDown || this.mode !== 'play' || !this.sim) return; if (!this.press) { this.press = { x: p.x, y: p.y, t: this.time.now, drew: false }; return; }
    const q = this.press; if (!q.drew) { if (Math.hypot(p.x - q.x, p.y - q.y) < 15) return; if (q.x < 205 && q.y > H - 270) return; q.drew = true; if (!this.sim.begin(this.kind, q.x, q.y - Y0)) { this.sfx('wrong', { volume: 0.35 }); if (this.sim.magic < 20) this.hint('h.melt', 2400); return; } this.lift(true); buzz(6); this.teach?.(); this.teach = null; }
    this.sim.move(p.x, p.y - Y0);
  }
  private up(p: Phaser.Input.Pointer): void {
    if (this.flight) { this.flight.up(); return; } const q = this.press, s = this.sim; this.press = null; if (!q || !s || this.mode !== 'play') return; if (q.drew) { s.end(); this.lift(false); return; }
    if (q.x < 205 && q.y > H - 270) { if (s.strokes.length) { s.reset(); this.sfx('mz.melt'); this.sfx('mz.hum'); } else this.ded.strike(); return; }
    const x = p.x, y = p.y - Y0; if (Math.hypot(x - s.a.x, y - s.a.y + 26) < 52) { s.turn(); this.sfx('mz.voice', { pitch: 1.2, volume: 0.6 }); this.hero.say(500); return; } if (s.melt(x, y)) buzz(12);
  }
  private lift(on: boolean): void { if (on !== this.raised) { this.raised = on; this.ded.raise(on); } }

  // ───────────── words ─────────────
  talk(key: string, who: 'm' | 'g' | 'r', force = false): boolean {
    if (this.quietT > 0 && !force) return false; const all = this.tt(key).split('|'), line = all[Math.floor(Math.random() * all.length)]; this.quietT = 2.3 + line.length * 0.03; const sx = this.cameras.main.scrollX, ms = 1300 + line.length * 38; if (who === 'm') { this.ded.talk(ms * 0.7); this.sfx('mz.hum', { volume: 0.5 }); say(this, this.F.P, sx + 130, this.ded.y - 222, line, ms, 1400, [sx, sx + W]); } else if (who === 'g') { this.hero.say(ms * 0.7); this.sfx('mz.voice', { volume: 0.45 }); const c = say(this, this.F.P, this.hero.rig.x, this.hero.rig.y - (this.sim?.gift === 'light' || this.sim?.gift === 'tower' ? 150 : 118), line, ms, 1400, [sx, sx + W]); this.bub = { c, x: this.hero.rig.x, y: this.hero.rig.y }; } else if (this.sim?.rev) say(this, this.F.P, this.ox + this.sim.rev.x, Y0 + this.sim.rev.y - 100, line, ms, 1400, [sx, sx + W]); return true;
  }
  private chat(e: Ev['e']): void { const l = LINE[e]; if (!l || Math.random() > (l[2] ?? 1)) return; const who = l[0][0] as 'm' | 'g' | 'r'; if (this.talk(l[0], who) && l[1]) { const b = l[1]; this.time.delayedCall(1500, () => { if (this.mode === 'play') this.talk(b, b[0] as 'm' | 'g', true); }); } }

  // ───────────── what happens ─────────────
  private hear(e: Ev): void {
    const f = this.frost!, S = this.sfx.bind(this); this.stage?.on(e); switch (e.e) {
      case 'snap': S('mz.snap'); f.flower(e.x, e.y); f.sparkle(e.x, e.y, 6, this.kind); break;
      case 'set': S('mz.set', { pitch: 0.94 + Math.random() * 0.12 }); buzz(18); f.sparkle(e.x, e.y, 10, this.kind); for (const s of this.sim!.strokes.slice(-1)) for (const n of [s.nodes[0], s.nodes[s.nodes.length - 1]]) if (n?.root) f.flower(n.x, n.y, 1.25); if ((e.v ?? 0) > 22) this.chance('m.nice', 'g.nice', 0.3); break;
      case 'melt': S('mz.melt', { volume: e.v ? 0.5 : 0.9 }); break; case 'break': S(e.v ? 'mz.break' : 'mz.thaw', { volume: e.v ? 1 : 0.6 }); f.shatter(e.x, e.y, e.v ? 12 : 3); if (e.v) { buzz([20, 30, 20]); this.chance('m.break', '', 0.8); } else this.chance('g.melt', 'm.melt', 0.4); break;
      case 'creak': S('mz.creak', { pitch: 0.9 + (e.v ?? 0) * 0.5, volume: 0.5 + (e.v ?? 0) * 0.5 }); this.chat('creak'); break; case 'land': S('snowstep', { pitch: 0.8 }); this.hero.thump(); buzz(10); flurry(this, this.ox + e.x, Y0 + e.y, [0xffffff, 0xdce6ff], 5, 61, 70); break;
      case 'step': S(this.sim!.a.ground === 'fluff' ? 'crunch' : this.sim!.a.ground === 'roof' ? 'snowstep' : 'mz.snap', { volume: this.sim!.a.ground === 'fluff' ? 0.12 : 0.24, pitch: 0.95 + Math.random() * 0.2 }); break;
      case 'fall': S('mz.whirl'); f.sparkle(e.x, Math.min(e.y, 740), 24, 'fluff'); flurry(this, this.ox + e.x, Y0 + Math.min(e.y, 730), [0xffffff, 0xbfe4ff], 22, 62, 240); buzz(30); break; case 'back': f.sparkle(e.x, e.y, 16, 'fluff'); this.hero.thump(); this.chat('back'); break;
      case 'bounce': if (e.v || this.sim!.a.ground === 'ring') { S('mz.ring', { pitch: semi((e.v ?? 0) % 13) }); f.sparkle(e.x, e.y + 14, 9, 'ring'); } else S('mz.cloth'); this.hero.thump(); buzz(12); break;
      case 'slide': if (this.sim!.a.mode === 'slide') this.chance('g.whee', 'm.whee', 0.45); break; case 'loop': if (this.sim!.a.air === 0 && this.quietT < 0) { S('mz.whee'); this.talk('g.loop', 'g'); this.time.delayedCall(1600, () => this.talk('m.loop', 'm', true)); } break;
      case 'star': S('sparkle'); S('ding', { pitch: 1.3 }); buzz(15); this.chat('star'); break; case 'secret': S('chime'); this.chat('secret'); break; case 'topple': S('drop'); S('splat', { volume: 0.4 }); this.chat('topple'); break; case 'catEye': S('mz.purr', { pitch: 1.4 }); this.chat('catEye'); break; case 'catWake': S('mz.meow'); this.chat('catWake'); break;
      case 'bell': S('mz.bell'); buzz(25); this.chat('bell'); break; case 'freeze': S('mz.set', { pitch: 1.3 }); S('mz.creak', { pitch: 1.5, volume: 0.5 }); break; case 'ledge': S('mz.creak', { pitch: 0.6 }); break; case 'pile': S('mz.poof'); buzz(35); this.chat('pile'); this.cameras.main.shake(160, 0.004); break;
      case 'hop': S('whoosh', { volume: 0.22, pitch: 1.4 }); if (e.v === 1) { S('mz.meow', { volume: 0.55, pitch: 1.25 }); this.chance('g.mew', 'm.mew', 0.35); } break; case 'steam': S('mz.steam'); this.chat('steam'); break; case 'water': S('mz.splash', { volume: e.v ? 0.9 : 0.35 }); if (!e.v) this.chance('g.water', '', 0.5); break; case 'gust': S('mz.wind'); this.chat('gust'); break;
      case 'rev': case 'revHome': S('mz.squeeze', { pitch: e.e === 'rev' ? 1 : 1.33 }); this.time.delayedCall(260, () => S('mz.squeeze', { pitch: 1.5 })); this.chat(e.e); break; case 'ballLost': this.chat('ballLost'); S('mz.poof', { volume: 0.5 }); break; case 'slip': this.chat(e.e); this.hint('h.steep', 3600); this.frost?.sparkle(e.x, e.y, 14, 'fluff'); break; case 'edge': case 'blocked': this.chat(e.e); break; case 'deliver': this.deliver(); break; default: break; }
  }
  private chance(a: string, b: string, p: number): void { if (this.quietT <= 0 && Math.random() < p && this.talk(a, a[0] as 'm' | 'g') && b) this.time.delayedCall(1500, () => { if (this.mode === 'play') this.talk(b, b[0] as 'm' | 'g', true); }); }
  private deliver(): void {
    const s = this.sim!, l = this.level, i = this.idx; this.mode = 'gift'; this.press = null; this.lift(false); this.setHint(''); this.stage!.light(); this.sfx('mz.set', { pitch: 1.5 }); this.sfx('jingle', { volume: 0.5 }); buzz([15, 40, 15]);
    const wish = l.quiet ? !s.cat.awake : s.star, thrift = l.magic - s.low <= l.par, bits = 1 | (thrift ? 2 : 0) | (wish ? 4 : 0) | (s.secret ? 8 : 0); this.save.m[l.id] = (this.save.m[l.id] ?? 0) | bits; this.won.set(l.id, Math.max(this.won.get(l.id) ?? 0, worth(bits))); this.run[i] = bits; this.keep(); this.hud?.time(Math.min(1, (this.district * 4 + i + 1) / 24));
    const h = this.hero.hand(); this.time.delayedCall(900, () => { this.hero.drop(); const m: Medal[] = [{ icon: 'gift', on: true, label: this.tt('md.0') }, { icon: 'thrift', on: thrift, label: this.tt('md.1') }, { icon: l.quiet ? 'quiet' : 'star', on: wish, label: this.tt(l.quiet ? 'md.quiet' : 'md.star') }], c = this.tt(`c.${s.gift}`).split('|');
      giftScene(this, this.F, { seed: seedOf(l), gift: h.key, line: c[(seedOf(l) + (this.save.m[l.id] >> 1)) % c.length], tap: '', medals: m, from: { x: h.x - this.cameras.main.scrollX, y: h.y }, quote: () => { const k = Math.random() < 0.5 ? 'm.gift' : 'g.gift', a = this.tt(k).split('|'), sx = this.cameras.main.scrollX, line = a[Math.floor(Math.random() * a.length)]; if (k === 'm.gift') this.ded.talk(1500); this.sfx(k === 'm.gift' ? 'mz.hum' : 'mz.voice', { volume: 0.5 }); say(this, this.F.P, sx + (k === 'm.gift' ? 150 : 480), H - 262, line, 2300, 1945, [sx, sx + W]); }, done: () => this.onward() }); });
  }
  private onward(): void {
    if (this.idx >= 3) { this.finish(); return; } this.mode = 'pan'; const old = this.stage!; this.frost!.clear(); this.sim!.strokes.length = 0; this.idx++; this.hero.hidden = true; this.frost!.sparkle(this.sim!.a.x, this.sim!.a.y - 30, 26, 'fluff'); this.sfx('mz.whirl'); this.time.delayedCall(60, () => { this.open(this.ox + W); this.hero.hidden = true; this.tweens.add({ targets: this.cameras.main, scrollX: this.ox, duration: 1150, ease: 'Sine.easeInOut', onComplete: () => { old.destroy(); this.hero.hidden = false; this.frost!.sparkle(this.level.start, this.sim!.a.y - 30, 24, 'fluff'); this.hero.thump(); this.mode = 'play'; if (Math.random() < 0.6) this.time.delayedCall(500, () => this.talk(Math.random() < 0.5 ? 'g.start' : 'm.start', Math.random() < 2 ? 'g' : 'm')); } }); });
  }
  /** the district glows: medals, new magic, where to next */
  private finish(): void {
    this.mode = 'end'; this.hud?.dismiss(); const P = this.F.P, D = DISTRICTS[this.district], sx = this.cameras.main.scrollX, cx = sx + W / 2, cy = H * 0.42, done = cleared(this.save, D), next = DISTRICTS[this.district + 1], fresh = done && next?.kind && !has(this.save, next.levels[0].id, 1), box = this.add.container(0, 26).setBlendMode(Phaser.BlendModes.NORMAL).setDepth(1960).setAlpha(0); this.sfx('success'); this.sfx('cheer', { volume: 0.35 });
    box.add(lacquerPanel(this, P, cx, cy, 640, fresh ? 660 : 560)); const top = cy - (fresh ? 330 : 280); box.add(text(this, cx, top + 62, this.tt('res.title', { name: this.tt(`d.${D.id}`) }), 38)); const all = D.levels.every((l) => (this.save.m[l.id] & 7) === 7); box.add(text(this, cx, top + 112, this.tt(all ? 'res.all' : 'res.more'), 25, '#ffd98a'));
    D.levels.forEach((l, i) => { const x = cx - 222 + i * 148, b = this.save.m[l.id] ?? 0; box.add(this.add.image(x, top + 300, bakeDormer(this, this.F, l)).setOrigin(0.5, 182 / 196).setScale(0.86 / 1.8)); (['gift', 'thrift', l.quiet ? 'quiet' : 'star'] as const).forEach((k, j) => box.add(medal(this, this.F, x + (j - 1) * 42, top + 336 + (j === 1 ? 8 : 0), { icon: k, on: !!(b & (1 << j)), label: '' }, 21))); });
    box.add(text(this, cx, top + 400, this.tt('res.windows', { n: lit(this.save), m: LEVELS.length }), 26)); if (fresh) { const im = this.add.image(cx - 232, top + 500, frostAtlas(this), `${next.kind}.f1`).setOrigin(0.5, 1).setScale(0.75); box.add([im, text(this, cx + 34, top + 462, this.tt(`n.${next.kind}`), 25, '#dff2ff', 440)]); }
    const by = cy + (fresh ? 330 : 280) - 74, fly = this.district === 5 && allLit(this.save), b1 = lacquerButton(this, P, cx - 150, by, this.tt('res.again'), () => this.travel({ view: 'run', d: this.district, l: 0 }), { size: 28, quiet: true, minW: 240 }), b2 = lacquerButton(this, P, cx + 150, by, this.tt(fly ? 'map.fly' : 'res.map'), () => this.travel(fly ? { view: 'flight' } : { view: 'map' }), { size: 28, minW: 240 }); box.add([b1, b2]); if (fly) box.add(text(this, cx, by - 74, this.tt('res.fly'), 27, '#ffd98a'));
    this.tweens.add({ targets: box, alpha: 1, y: 0, duration: 420, ease: 'Back.easeOut' }); this.ded.joy(); flurry(this, cx, cy - 200, [0xffe08a, 0xff9a8a, 0xbfe4ff], 30, 1970, 330);
  }
  private landed(n: number, q: number): void { this.save.flights++; this.save.best = Math.max(this.save.best, n); this.won.set('flight', q); for (let i = 1; i < 4; i++) this.won.set(`flight${i}`, q); this.keep(); }

  // ───────────── time ─────────────
  update(_t: number, ms: number): void {
    const dt = Math.min(0.05, ms / 1000) * this.speed; if (this.flight) { this.flight.update(dt); return; } const s = this.sim, f = this.frost; if (!s || !f || !this.stage) return; this.quietT -= dt;
    if (this.mode !== 'pan' && this.mode !== 'end') { this.acc += dt; while (this.acc >= STEP) { this.acc -= STEP; s.tick(); } } for (const e of s.ev.splice(0)) this.hear(e);
    this.hero.update(s, this.ox, Y0, dt); this.follow(); this.stage.update(s, dt); f.update(s, s.a.x); this.hud?.update(s.magic, s.d.magic, s.d.par, s.low);
    const l = s.drawing; if (l) { const n = l.nodes[l.nodes.length - 1], c = this.ded.crystal(), sx = this.cameras.main.scrollX; if ((this.growT -= dt) < 0) { this.growT = 0.085; const m = l.nodes.length; if (m !== this.lastN) { this.sfx('mz.grow', { pitch: 0.7 * semi(Math.round((640 - n.y) / 52)), volume: 0.75 }); f.sparkle(n.x, n.y, 1, l.k); this.lastN = m; } const q = Math.random(); f.sparkle(c.x + sx - this.ox + (n.x + this.ox - sx - c.x) * q, c.y - Y0 + (n.y + Y0 - c.y) * q - Math.sin(q * 3.14) * 60, 1, l.k); } }
    if (this.raised && !s.drawing) this.lift(false); if (s.a.mode === 'slide' && (this.slideT -= dt) < 0) { this.slideT = 0.24; const v = Math.hypot(s.a.vx, s.a.vy); if (v > 90) this.sfx('mz.slide', { volume: Math.min(1, v / 420), pitch: 0.8 + v / 900 }); f.sparkle(s.a.x, s.a.y + 14, v > 220 ? 3 : 1, 'ice'); }
    if (this.mode === 'play') { const wait = (s.a.mode === 'edge' || s.a.mode === 'blocked') && !s.drawing; this.idleT = wait ? this.idleT + dt : Math.max(0, this.idleT - dt * 2); if (this.idleT > 7) { this.idleT = 0; this.nudge++; if (this.level.sky) this.chance('g.doodle', 'm.doodle', 1); else if (s.strokes.length) this.hint(this.nudge % 2 ? 'h.reset' : 'h.turn', 4200); else this.chance('g.idle', 'm.idle', 1); } if (this.level.sky && Math.random() < dt * 0.06) this.chance('g.doodle', 'm.doodle', 1); }
  }
  private lastN = 0; private bub: { c: Phaser.GameObjects.Container; x: number; y: number } | null = null;
  /** her words run along with her */
  private follow(): void { const b = this.bub, r = this.hero.rig; if (!b) return; if (!b.c.active || !r.visible) { this.bub = null; return; } const sx = this.cameras.main.scrollX, w = (b.c.getAt(1) as Phaser.GameObjects.Text).width / 2 + 32; b.c.x = Phaser.Math.Clamp(b.c.x + r.x - b.x, sx + w, sx + W - w); b.c.y += r.y - b.y; b.x = r.x; b.y = r.y; }
  /** where a level point is on the screen: for the tests */
  at(x: number, y: number): [number, number] { return [x, y + Y0]; }
  get key(): string { return T; } get isOpen(): boolean[] { return DISTRICTS.map((_, i) => unlocked(this.save, i)); }
}
import { bakeDormer } from './map';
const medals3 = (s: Save): number => Object.values(s.m).reduce((a, b) => a + b, 0);
