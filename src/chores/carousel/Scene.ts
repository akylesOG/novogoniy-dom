import Phaser from 'phaser';
import { audio } from '../../core/audio';
import { ChoreScene } from '../../core/ChoreScene';
import { applyCinematicLook } from '../../core/look';
import { store } from '../../core/save';
import { H, W } from '../../core/style';
import type { FigureKind } from '../../fair';
import { preloadKid } from '../../kid';
import { Art } from './art';
import { defaults, KINDS } from './figures';
import { LEVELS } from './levels';
import { Book, Corner, Lobby } from './lobby';
import { Machine } from './machine';
import { PaintShop } from './paint';
import { Ride } from './ride';
import './sfx';
import type { Host, Stage } from './stage';
import { load, missing, nextLevel, save, waiting, type CarouselSave } from './state';

/**
 * «КАРУСЕЛЬ». Under the painted floor of a hundred-year-old carousel is a clockwork you can touch.
 *   machine: carry cogs, cams and belts to the axles; everything is alive at once (sim.ts). Turn any cog by its rim, take it by the hub. The golden double above shows what the figure dreams of.
 *   paint: wipe the dust, colour the pieces, print folk patterns · ride: sit on your own figure; lever = speed, a finger in the air = sparks that light the lanterns · workshop: any machine you like.
 * Files: sim (clockwork, pure) · levels · figures (carved art by zones) · art · theatre (the carousel above) · machine, paint, ride, lobby (screens) · state · sfx.
 * State: CarouselSave in save.chores.carousel.state, `fair.figures` / `fair.lights` for the square. Stars: best thing of the visit, paid on leaving.
 * URL: caDone=5 (mechanisms done and their figures painted) · caStage=level|free|paint|ride|book · caLevel=3 · caFig=swan · caFly=1. Hook: window.__carousel.
 */
type Name = 'lobby' | 'level' | 'free' | 'paint' | 'ride' | 'book';
export default class CarouselScene extends ChoreScene {
  private art!: Art; private host!: Host; private sv!: CarouselSave; private stage: (Stage & { info?: object }) | null = null; private name: Name = 'lobby'; private arg: string | number | undefined; private queue: { n: string; a?: string | number } | null = null; private ready = false; private busy = true; private veil!: Phaser.GameObjects.Rectangle; private gen: Generator<void> | null = null; private after: (() => void) | null = null; private finger = false; private best = 0; private paid = false; private corner: Corner | null = null; private bakeMs: number[] = []; private first = true; private from: Name = 'lobby';
  constructor() { super('carousel'); }
  preload(): void { preloadKid(this); }
  protected build(): void {
    Object.assign(this, { stage: null, name: 'lobby', queue: null, ready: false, busy: true, gen: null, after: null, finger: false, best: 0, paid: false, corner: null, bakeMs: [], first: true, from: 'lobby' }); const q = new URLSearchParams(location.search); this.sv = load(); const nd = Number(q.get('caDone')) || 0; if (nd) this.pretend(nd); this.art = new Art(this); this.veil = this.add.rectangle(0, 0, W, H, 0x140a2a).setOrigin(0).setDepth(1950);
    this.host = { s: this, art: this.art, P: this.art.P, sv: this.sv, rows: this.rows, q, pos: {}, tt: (k, v) => this.tt(k, v), hint: (t) => this.setHint(t), snd: (n, v = 1, p = 1, pan = 0) => this.sfx(n, { volume: v, pitch: p, pan }), buzz: (ms) => { try { navigator.vibrate?.(ms); } catch { /* not allowed */ } }, go: (n, a) => { this.queue ??= { n, a }; }, put: () => save(this.sv), earn: (v) => { this.best = Math.max(this.best, v); } };
    audio.stopMusic(); const st = (q.get('caStage') ?? 'lobby') as Name, a = st === 'level' ? Number(q.get('caLevel')) || 0 : st === 'paint' ? q.get('caFig') ?? 'horse' : st === 'ride' && q.has('caFly') ? 'fly' : undefined; this.gen = this.art.parts(); this.after = () => { this.ready = true; this.busy = false; this.enter(st, a); }; let step = 0;
    const tick = (_: number, ms: number): void => {
      if (step++ < 2) return; if (this.gen) { const t = performance.now(); while (this.gen && performance.now() - t < 24) if (this.gen.next().done) { this.gen = null; const f = this.after; this.after = null; f?.(); break; } this.bakeMs.push(Math.round(performance.now() - t)); return; }
      if (this.queue && !this.busy) { const n = this.queue; this.queue = null; this.route(n.n, n.a); } this.stage?.update(Math.max(0.001, Math.min(0.045, ms / 1000)));
    };
    this.events.on('update', tick); const down = (p: Phaser.Input.Pointer, over: unknown[]): void => { if (this.finger || !this.ready || this.busy || over.length) return; this.finger = true; this.stage?.down(p.x, p.y); }, move = (p: Phaser.Input.Pointer): void => { if (this.finger && p.isDown) this.stage?.move(p.x, p.y); }, up = (p: Phaser.Input.Pointer): void => { if (!this.finger) return; this.finger = false; this.stage?.up(p.x, p.y); };
    this.input.on('pointerdown', down).on('pointermove', move).on('pointerup', up).on('pointerupoutside', up);
    this.events.once('shutdown', () => { this.events.off('update', tick); this.input.off('pointerdown', down).off('pointermove', move).off('pointerup', up).off('pointerupoutside', up); this.stage?.destroy(); this.stage = null; this.art.free(); this.ready = false; });
    applyCinematicLook(this, { phase: 'night', grain: 0.07, vignette: 0.8 });
    const self = this; (window as unknown as { __carousel?: unknown }).__carousel = { get ready() { return self.ready && !self.busy && !self.gen; }, get stage() { return self.name; }, get arg() { return self.arg; }, get pos() { return self.host.pos; }, get info() { return self.stage?.info ?? {}; }, get save() { return self.sv; }, get bake() { return self.bakeMs; }, get best() { return self.best; }, get raw() { return self.stage; }, go: (n: string, a?: string | number) => self.host.go(n, a), H, W };
  }
  /** a save as it is after n mechanisms (tests, screenshots) */
  private pretend(n: number): void { LEVELS.slice(0, n).forEach((l) => { this.sv.done[l.id] = { s: 3, w: l.sol.slice(0, 1) }; if (l.gives) { this.sv.figs[l.gives] ??= { k: l.gives, z: defaults(l.gives), st: [] }; if (!this.sv.order.includes(l.gives)) this.sv.order.push(l.gives); } if (l.box) this.sv.boxes.push(l.box.n); }); void KINDS; }
  private route(n: string, a?: string | number): void {
    if (n === 'next') { const w = waiting(this.sv), i = nextLevel(this.sv); if (w) this.go('paint', w); else if (i >= 0) this.go('level', i); else this.go('lobby'); return; }
    if (n === 'level') { const m = missing(this.sv, Number(a)); if (m) { this.go('paint', m); return; } } this.go(n as Name, a);
  }
  /** through the dark: old screen out, heavy pictures painted a little per frame, new screen in */
  private go(n: Name, a?: string | number): void { if (this.busy || this.paid) return; this.busy = true; this.setHint(''); this.sfx('ca.creak', { volume: 0.5, pitch: 0.8 }); this.tweens.add({ targets: this.veil, alpha: 1, duration: 190, onComplete: () => { this.stage?.destroy(); this.stage = null; if (n === 'ride') { this.gen = Ride.bake(this.art); this.after = () => { this.busy = false; this.enter(n, a); }; } else { this.busy = false; this.enter(n, a); } } }); }
  private enter(n: Name, a?: string | number): void {
    if (n === 'ride' && !this.art.has('ride.mid')) { this.gen = Ride.bake(this.art); this.busy = true; this.after = () => { this.busy = false; this.enter(n, a); }; return; } if (n === 'lobby' && !this.corner) { const c = new Corner(); this.gen = c.build(this.host); this.busy = true; this.after = () => { this.corner = c; this.busy = false; this.enter(n, a); }; return; } const h = this.host; h.pos = {}; this.from = this.name; this.name = n; this.arg = a; const t = performance.now();
    if (n === 'lobby') { this.stage = new Lobby(h, this.corner!, this.first); this.first = false; audio.playMusic('hub'); } else audio.stopMusic();
    if (n === 'level') this.stage = new Machine(h, Number(a) || 0); if (n === 'free') this.stage = new Machine(h, -1); if (n === 'paint') this.stage = new PaintShop(h, (a as FigureKind) ?? 'horse'); if (n === 'ride') this.stage = new Ride(h, a === 'fly'); if (n === 'book') this.stage = new Book(h, Number(a) || 0); this.bakeMs.push(-Math.round(performance.now() - t));
    this.tweens.add({ targets: this.veil, alpha: 0, duration: 300, delay: 40 }); const p = this.input.activePointer; if (this.finger && p.isDown) this.stage?.down(p.x, p.y);
  }
  /** ← one screen back; from the square the best thing of the visit is paid */
  protected exitToHub(): void {
    if (this.paid) { super.exitToHub(); return; } if (this.busy) return; if (this.stage?.back()) return; if (this.name !== 'lobby') { const book = this.name !== 'book' && this.from === 'book'; this.host.go(book ? 'book' : 'lobby', book && this.name === 'paint' ? 1 : undefined); return; } save(this.sv); if (this.best > 0) { this.paid = true; store.setChoreState('carousel', this.sv); this.complete({ quality: this.best }, this.sv); return; } super.exitToHub();
  }
}
