import Phaser from 'phaser';
import { audio } from '../../core/audio';
import { ChoreScene } from '../../core/ChoreScene';
import { applyCinematicLook } from '../../core/look';
import { quality as pic } from '../../core/quality';
import { store } from '../../core/save';
import { H, W } from '../../core/style';
import { addMotes } from '../../fair';
import { Art, GY, T } from './art';
import { CAB, gift, load, ORDERS, quality, save, SET, starsOf, type GlassSave, type Order } from './data';
import { Dip, freeze, Paint, Silver } from './finish';
import { emptyBody, Lathe, liveBody } from './lathe';
import { Master } from './master';
import { nameOf, pack, read, toFair, type Op, type Orn } from './orn';
import './sfx';
import { Shape } from './shape';
import { Cabinet, Lobby, Result, Thumbs, wishChip } from './shop';
import { Glass, MOULDS } from './sim';
import type { Host, Stage } from './stage';

/**
 * «СТЕКЛОДУВ». You blow glass ornaments on a real soft body (sim.ts), then silver, dip, paint and cap them.
 *   shape: stroke up/down = turn the pipe · rest the finger = breathe · pull the tail · drag burner, tongs, moulds from the bench
 *   silver: tilt · dip: lower into the vat · paint: the brush works above the thumb while the ball turns
 * Files: sim (molten glass, pure) · lathe (shader view, wall textures) · orn (saved piece, strokes, reading it) · data (orders, gifts, save) · shape, finish, shop (screens) · art, master, sfx.
 * State: GlassSave in save.chores.glass.state, `fair.ornaments` for the great fir. Stars: best piece of the visit, paid on leaving.
 * URL: glMade=9 (progress) · glSeed=3 · glOrder=cat (first in line) · glStage=shape|silver|dip|paint|cabinet (with a ready ball) · glMould=onion · glShelf=12 (random cabinet) · glSpeed=2. Hook: window.__glass.
 */
type Name = 'lobby' | 'shape' | 'silver' | 'dip' | 'paint' | 'result' | 'cabinet';
export default class GlassScene extends ChoreScene {
  private art!: Art; private master!: Master; private lathe!: Lathe; private thumbs!: Thumbs; private stage: (Stage & { info?: object }) | null = null; private name: Name = 'lobby'; private host!: Host; private sv!: GlassSave; private bestQ = 0; private paid = false; private ready = false; private lastMade: { o: Orn; r: { mood: 'love' | 'ok' | 'odd'; gift?: string; set?: number } } | null = null; private seed = 1; private visit = 0; private finger = false; private queue: Name | null = null; private bakeMs: number[] = []; private lobbySeen = false;
  constructor() { super('glass'); }

  protected build(): void {
    Object.assign(this, { stage: null, name: 'lobby', bestQ: 0, paid: false, ready: false, lastMade: null, visit: 0, finger: false, queue: null, bakeMs: [], lobbySeen: false }); const q = new URLSearchParams(location.search), num = (k: string): number => Number(q.get(k)) || 0; this.sv = load(); if (q.has('glMade')) this.sv.made = num('glMade'); this.seed = num('glSeed') || Math.floor(Math.random() * 9000) + 1; const speed = num('glSpeed') || 1;
    audio.stopMusic(); this.art = new Art(this); const veil = this.add.rectangle(0, 0, W, H, 0x1b2440).setOrigin(0).setDepth(1900), gen = this.art.bake(); let step = 0;
    const tick = (_: number, ms: number): void => {
      if (!this.ready) { const t = performance.now(); if (step++ > 1 && gen.next().done) { this.start(q); this.tweens.add({ targets: veil, alpha: 0, duration: 320, onComplete: () => veil.destroy() }); } this.bakeMs.push(Math.round(performance.now() - t)); return; }
      if (this.queue) { const n = this.queue; this.queue = null; this.enter(n); } const dt = Math.min(0.05, ms / 1000) * speed; this.stage?.update(Math.max(0.001, dt)); if (this.name === 'lobby' || this.name === 'cabinet') this.thumbs.tick();
    };
    this.events.on('update', tick); const down = (p: Phaser.Input.Pointer, over: unknown[]): void => { if (this.finger || !this.ready || over.length) return; this.finger = true; this.stage?.down(p.x, p.y); }, move = (p: Phaser.Input.Pointer): void => { if (this.finger && p.isDown) this.stage?.move(p.x, p.y); }, up = (p: Phaser.Input.Pointer): void => { if (!this.finger) return; this.finger = false; this.stage?.up(p.x, p.y); };
    this.input.on('pointerdown', down).on('pointermove', move).on('pointerup', up).on('pointerupoutside', up);
    this.events.once('shutdown', () => { this.events.off('update', tick); this.input.off('pointerdown', down).off('pointermove', move).off('pointerup', up).off('pointerupoutside', up); this.stage?.destroy(); this.stage = null; this.thumbs?.free(); this.art.free(); this.ready = false; });
    const self = this; (window as unknown as { __glass?: unknown }).__glass = { get ready() { return self.ready; }, get stage() { return self.name; }, get pos() { return self.host?.pos ?? {}; }, get info() { return self.stage?.info ?? {}; }, get save() { return self.sv; }, get bake() { return self.bakeMs; }, get lathe() { const l = self.lathe; return { x: l.go.x, y: l.go.y, L: l.body.L * l.zoom, zoom: l.zoom, spin: l.spin }; }, get last() { return self.lastMade; }, get look() { return read(self.lathe, self.host.ops); }, get raw() { return self.stage; }, H, W };
  }
  private start(q: URLSearchParams): void {
    const A = this.art, sv = this.sv; this.add.image(0, 0, T('room')).setOrigin(0).setDepth(-10); this.add.image(0, H, T('bench')).setOrigin(0, 1).setDepth(50); const tw = [0, 1, 2].map((i) => { const g = this.add.graphics().setDepth(-8).setBlendMode(Phaser.BlendModes.ADD); A.bulbs.forEach((b, j) => { if (j % 3 === i) g.fillStyle(b.c, 0.4).fillCircle(b.x, b.y, b.r * 1.7); }); return g; }); tw.forEach((g, i) => this.tweens.add({ targets: g, alpha: 0.1, duration: 900 + i * 260, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }));
    const fire = this.add.image(104, GY - 190, 'glow').setTint(0xff8428).setBlendMode(Phaser.BlendModes.ADD).setDepth(-7); this.tweens.add({ targets: fire, displayWidth: { from: 470, to: 540 }, displayHeight: { from: 450, to: 520 }, alpha: { from: 0.42, to: 0.62 }, duration: 760, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }); addMotes(this, 200, GY + 100, 360, 420, 15);
    this.lathe = new Lathe(this, 150, GY); this.lathe.go.setVisible(false); pic.bind(this, (l) => { this.lathe.low = l === 2 ? 1 : 0; }); this.thumbs = new Thumbs(this); this.master = new Master(this, A, (k) => this.tt(k), (n, v, p) => this.sfx(n, { volume: v, pitch: p }));
    this.host = { s: this, art: A, P: A.P, master: this.master, lathe: this.lathe, sv, order: null, ops: [], rows: this.rows, q, speed: 1, pos: {}, tt: (k, v) => this.tt(k, v), hint: (t) => this.setHint(t), snd: (n, v = 1, p = 1) => this.sfx(n, { volume: v, pitch: p }), buzz: (ms) => { try { navigator.vibrate?.(ms); } catch { /* not allowed */ } }, go: (n) => { this.queue = n as Name; }, put: () => this.put(), thumb: (id) => { const o = this.sv.orn.find((x) => x.id === id); if (!o) return null; this.thumbs.ask([o]); return this.thumbs.keys.get(id) ?? null; } };
    if (q.get('glShelf')) for (let i = 0; i < Number(q.get('glShelf')); i++) this.sample(i); applyCinematicLook(this, { phase: 'night', grain: 0.07, vignette: 0.95 }); this.ready = true; const st = q.get('glStage') as Name | null; if (st && ['silver', 'dip', 'paint'].includes(st)) { this.ball(q.get('glMould') ?? ''); this.host.order = ORDERS.find((o) => o.id === q.get('glOrder')) ?? null; } this.enter(st ?? 'lobby');
  }
  /** a ready ball for tests and for jumping into a later screen */
  private ball(m: string): void { const g = new Glass(), M = MOULDS[m as 'ribs'] ?? null; for (let i = 0; i < 110; i++) { g.omega = 4; g.step(1 / 60, { flame: null, breath: 1, pull: 0, pinch: null, mould: M }); if (!M && g.maxR > 104) break; } const b = emptyBody(); liveBody(g, b); this.lathe.clean(); this.lathe.setBody(b); freeze(this.lathe); (this.lathe.body.T as Float32Array).fill(0); this.lathe.go.setVisible(true).setPosition(150, GY).setRotation(-Math.PI / 2); this.host.ops = []; }
  private sample(i: number): void { this.ball(['', 'ribs', 'onion', 'cone', 'bell', 'snow'][i % 6]); const l = this.lathe, ops: Op[] = this.host.ops; if (i % 4) l.silver.fill(1); const c = [[0.8, 0.12, 0.2], [0.12, 0.3, 0.85], [0.95, 0.62, 0.1], [0.06, 0.55, 0.3]][i % 4]; for (let j = 0; j < l.tint.length; j++) if (j / l.tint.length > (i % 3) * 0.25) l.tint[j] = c[j % 3]; for (let k = 0; k < 3; k++) { const p: number[] = []; for (let u = 0; u <= 520; u += 8) p.push(u, 90 + k * 38 + (k === 1 ? Math.sin(u / 26) * 14 : 0)); ops.push({ b: [0, 1, 2, 3][(i + k) % 4], c: (i + k) % 5, k: 1, p }); } const look = read(l, ops); this.sv.orn.push({ id: 1000 + i, n: nameOf(look, i * 7), st: 1 + (i % 3), ...pack(l, ops), f: toFair(look, l, ops) }); l.clean(); this.host.ops = []; }

  private enter(n: Name): void {
    if (this.paid || !this.scene.isActive()) return; const h = this.host; this.stage?.destroy(); this.stage = null; h.pos = {}; this.setHint(''); this.name = n; const p = this.input.activePointer;
    if (n !== 'lobby' && n !== 'cabinet') audio.stopMusic(); else audio.playMusic('hub');
    if (n === 'lobby') { this.stage = new Lobby(h, this.seed + this.visit++ * 17, !this.lobbySeen); this.lobbySeen = true; }
    if (n === 'shape') { h.ops = []; this.stage = new Shape(h); } if (n === 'silver') this.stage = new Silver(h); if (n === 'dip') this.stage = new Dip(h); if (n === 'paint') this.stage = new Paint(h); if (n === 'cabinet') this.stage = new Cabinet(h);
    if (n === 'result') { const m = this.judge(); this.stage = new Result(h, m.o, m.r); } if (h.order && this.stage && ['shape', 'silver', 'dip', 'paint'].includes(n)) wishChip(h, this.stage, h.order); if (this.finger && p.isDown) this.stage?.down(p.x, p.y);
  }
  /** the piece is read, named, put in the cabinet and hung on the great fir */
  private judge(): NonNullable<GlassScene['lastMade']> {
    const { sv, host: h, lathe: l } = this, look = read(l, h.ops), ord: Order | null = h.order, q = quality(look, ord, sv), st = starsOf(q), id = Date.now() % 1e10, o: Orn = { id, n: nameOf(look, (sv.made * 5 + Math.round(look.R + look.L)) % 997), st, ...pack(l, h.ops), ...(ord ? { who: ord.who } : {}), f: toFair(look, l, h.ops) }; let set: number | undefined;
    if (ord) { if (st > 1 || !sv.done[ord.id]) sv.done[ord.id] = (sv.done[ord.id] ?? 0) + 1; if (ord.id === 'theatre') { if (!sv.set.ref) sv.set = { ref: look, n: 1, id }; else if (st > 1) sv.set.n++; set = sv.set.n; if (sv.set.n >= SET) sv.set = { ref: null, n: 0, id: 0 }; } }
    sv.made++; sv.best = Math.max(sv.best, q); sv.orn.push(o); while (sv.orn.length > CAB) { const old = sv.orn.filter((x) => x.id !== sv.fav && x !== o).reduce((a, b) => (b.st < a.st ? b : a)); sv.orn = sv.orn.filter((x) => x !== old); this.thumbs.drop(old.id); }
    this.put(); this.bestQ = Math.max(this.bestQ, q); const moon = ord?.id === 'lunar' && sv.done.lunar === 1; this.lastMade = { o, r: { mood: st === 3 ? 'love' : st === 2 ? 'ok' : 'odd', gift: moon ? 'moon' : gift(sv.made), set } }; return this.lastMade;
  }
  private put(): void { const sv = this.sv, f = sv.orn.filter((o) => o.f); f.sort((a, b) => Number(a.id === sv.fav) - Number(b.id === sv.fav)); sv.fair = { ornaments: f.map((o) => o.f!) }; save(sv); }

  /** ← one screen back: a shelf → the cabinet → the workshop; work in progress is put aside; from the workshop the best piece is paid */
  protected exitToHub(): void {
    if (this.paid) { super.exitToHub(); return; } if (this.stage?.back()) return; if (this.name !== 'lobby') { this.queue = 'lobby'; return; } if (this.bestQ > 0) { this.paid = true; store.setChoreState('glass', this.sv); this.complete({ quality: this.bestQ }); return; } super.exitToHub();
  }
}
