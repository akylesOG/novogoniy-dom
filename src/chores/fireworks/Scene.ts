import Phaser from 'phaser';
import { audio } from '../../core/audio';
import { ChoreScene } from '../../core/ChoreScene';
import { applyCinematicLook } from '../../core/look';
import { store } from '../../core/save';
import { H, W } from '../../core/style';
import { canvas } from '../../fair';
import { Art, BENCH, T } from './art';
import { Bench, design, fresh, type Tray } from './bench';
import { photo } from './burst';
import { gift, keep, load, NIGHT_AT, read, unpack, WISHES, type Design, type Pellet, type Save, type Wish } from './data';
import { TPL, type FigId } from './figures';
import { Master } from './master';
import { Album, Home, Shot } from './screens';
import './sfx';
import { Show } from './show';
import { G, MUZZLE, Sky } from './sky';
import type { Host, Stage } from './stage';

/**
 * «МАСТЕР САЛЮТОВ». You lay pellets into a paper shell, and the arrangement IS the burst; then you conduct a show with your own shells.
 *   bench: pour with the scoop (above the thumb) · turntable repeats the hand · another salt over a pellet coats it · keg = powder · broom, undo · tap the master = chalk outline
 *   show: drag the ghosts into a picture, tap a mortar to reload, run the taper along the fuses (its speed is the rhythm) · finale: the sky opens where the finger goes
 * The world: the square is at scroll 0, the table lies one BENCH lower and the camera tilts between them.
 * Files: sparks (GPU light, one draw call) · burst (pellets → sparks, photographs) · sky (square, lamps, smoke, clouds) · figures (what shape is it) · data (salts, wishes, save) · acts (wishes of the show)
 *        bench, screens (home, shot, album), show · art, master, sfx.
 * URL: fwMade=9 · fwShows=3 · fwWish=heart-person id (first in line) · fwStage=bench|show|album · fwShelf=1 (all figures in the album) · fwAct=cloud · fwSeed=3 · fwBalloon=1 · fwSpeed=2. Hook: window.__fireworks.
 */
type Name = 'home' | 'bench' | 'fix' | 'copy' | 'test' | 'view' | 'album' | 'show';
export default class FireworksScene extends ChoreScene {
  private art!: Art; private sky!: Sky; private master!: Master; private stage: (Stage & { info?: object }) | null = null; private name: Name = 'home'; private host!: Host; private sv!: Save; private tray!: Tray; private queue: Name | null = null; private ready = false; private paid = false; private bestQ = 0; private finger = false; private seed = 1; private visit = 0; private design: Design | null = null; private bakeMs: number[] = []; private photos: string[] = []; private down = false; private speed = 1; private frames = { n: 0, ms: 0, worst: 0 };
  constructor() { super('fireworks'); }

  protected build(): void {
    Object.assign(this, { stage: null, name: 'home', queue: null, ready: false, paid: false, bestQ: 0, finger: false, visit: 0, design: null, bakeMs: [], photos: [], down: false }); const q = new URLSearchParams(location.search), num = (k: string): number => Number(q.get(k)) || 0; this.sv = load(); if (q.has('fwMade')) this.sv.made = num('fwMade'); if (q.has('fwShows')) this.sv.shows = num('fwShows'); this.seed = num('fwSeed') || Math.floor(Math.random() * 9000) + 1; this.speed = num('fwSpeed') || 1;
    audio.stopMusic(); this.art = new Art(this); const veil = this.add.rectangle(0, 0, W, H, 0x1b2440).setOrigin(0).setScrollFactor(0).setDepth(1900), gen = this.prepare(q); let step = 0;
    const tick = (_: number, ms: number): void => {
      if (!this.ready) { const t = performance.now(); if (step++ > 1 && gen.next().done) { this.ready = true; this.tweens.add({ targets: veil, alpha: 0, duration: 350, onComplete: () => veil.destroy() }); } this.bakeMs.push(Math.round(performance.now() - t)); return; }
      this.frames.n++; this.frames.ms += ms; this.frames.worst = Math.max(this.frames.worst, ms); if (this.queue) { const n = this.queue; this.queue = null; this.enter(n); } const dt = Math.max(0.001, Math.min(0.05, ms / 1000)) * this.speed; this.sky.update(dt); this.master.update(dt); this.stage?.update(dt);
    };
    this.events.on('update', tick); const dn = (p: Phaser.Input.Pointer, over: unknown[]): void => { if (this.finger || !this.ready || over.length) return; this.finger = true; this.stage?.down(p.x, p.y); }, mv = (p: Phaser.Input.Pointer): void => { if (this.finger && p.isDown) this.stage?.move(p.x, p.y); }, up = (p: Phaser.Input.Pointer): void => { if (!this.finger) return; this.finger = false; this.stage?.up(p.x, p.y); };
    this.input.on('pointerdown', dn).on('pointermove', mv).on('pointerup', up).on('pointerupoutside', up);
    this.events.once('shutdown', () => { this.events.off('update', tick); this.input.off('pointerdown', dn).off('pointermove', mv).off('pointerup', up).off('pointerupoutside', up); this.stage?.destroy(); this.stage = null; this.art.free(); this.photos.forEach((k) => this.textures.remove(k)); this.ready = false; });
    const self = this; (window as unknown as { __fireworks?: unknown }).__fireworks = { get ready() { return self.ready && !self.queue; }, get stage() { return self.name; }, get pos() { return self.host?.pos ?? {}; }, get info() { return self.stage?.info ?? {}; }, get save() { return self.sv; }, get bake() { return self.bakeMs; }, get tray() { return self.tray; }, get raw() { return self.stage; }, get sky() { return self.sky; }, get live() { return self.sky.sparks.live; }, get tilting() { return self.cameras.main.scrollY !== (self.down ? BENCH : 0); }, fps() { const f = self.frames, r = { fps: (1000 * f.n) / f.ms, worst: f.worst }; self.frames = { n: 0, ms: 0, worst: 0 }; return r; }, design: (ps: Pellet[], w: 1 | 2 | 3) => design(ps, w, 9001), try: (d: Design) => { self.host.wish = null; self.design = d; self.queue = 'test'; }, make: (f: FigId, c: number, k: number, w = 2, i = 0, c2 = -1) => self.sample(f, c, k, w as 2, i, c2), fire: (d: Design, x: number, y: number) => self.sky.fire(d, 360, MUZZLE, x, y), H, W, G };
  }
  private *prepare(q: URLSearchParams): Generator<void> { yield* this.art.bake(); yield; const sv = this.sv; this.sky = new Sky(this, (n, v = 1, p = 1, pan = 0) => this.sfx(n, { volume: v, pitch: p, pan })); yield; yield* this.sky.settle(); yield; this.master = new Master(this, this.art, (k) => this.tt(k), (n, v, p) => this.sfx(n, { volume: v, pitch: p }));
    // the hint and ← stay on the screen while the camera tilts
    const own = this as unknown as { hintBox?: Phaser.GameObjects.Container; backPill?: Phaser.GameObjects.Container }; own.hintBox?.setScrollFactor(0, 0, true); own.backPill?.setScrollFactor(0, 0, true);
    this.host = { s: this, art: this.art, P: this.art.P, sky: this.sky, master: this.master, sv, wish: null, rows: this.rows, q, pos: {}, night: false, tt: (k, v) => this.tt(k, v), line: (k) => this.tt(k), hint: (t) => this.setHint(t), snd: (n, v = 1, p = 1, pan = 0) => this.sfx(n, { volume: v, pitch: p, pan }), buzz: (ms) => { try { navigator.vibrate?.(ms); } catch { /* not allowed */ } }, go: (n) => { this.queue = n as Name; }, put: () => store.setChoreState('fireworks', sv), photo: (d) => this.photo(d), tilt: (d, f, ms) => this.tilt(d, f, ms), judge: (d, quality) => this.judge(d, quality), showDone: (s) => this.showDone(s) };
    if (q.has('fwShelf')) { let i = 0; for (const t of TPL) if (sv.figs[t.f] === undefined) keep(sv, { ...this.sample(t.f, i % 5, [0, 0, 1, 2, 4, 3][i % 6], ((i % 3) + 1) as 2), id: 9000 + i++, st: 1 + (i % 3) }); }
    applyCinematicLook(this, { phase: 'night', grain: 0.06, vignette: 0.85 }); yield; const st = q.get('fwStage') as Name | null; if (st === 'bench' && q.get('fwWish')) this.host.wish = WISHES.find((w) => w.id === q.get('fwWish')) ?? null; this.host.night = q.has('fwNight'); this.enter(st ?? 'home');
  }
  private sample(f: FigId, c: number, k: number, w: 1 | 2 | 3 = 2, i = 0, c2 = -1): Design { const ps: Pellet[] = TPL.filter((t) => t.f === f)[i].pts.map(([x, y]) => ({ x: x * 88, y: y * 88, c, k, c2 })); return design(ps, w, 9000); }
  private tilt(down: boolean, done?: () => void, ms = 780): void { const cam = this.cameras.main, y = down ? BENCH : 0; this.down = down; this.tweens.killTweensOf(cam); if (cam.scrollY === y) { done?.(); return; } this.tweens.add({ targets: cam, scrollY: y, duration: ms, ease: 'Cubic.easeInOut', onComplete: () => done?.() }); }
  /** a photograph of the burst, developed once and kept until you leave */
  private photo(d: Design): string { const key = T('ph.' + d.id + '.' + d.w); if (!this.textures.exists(key)) { const [cv, c] = canvas(256, 256); photo(c, d, 128, 122, 98); this.textures.addCanvas(key, cv); this.photos.push(key); } return key; }

  private enter(n: Name): void {
    if (this.paid || !this.scene.isActive()) return; const h = this.host, old = this.stage; let next: (Stage & { info?: object }) | null = null; h.pos = {}; this.setHint(''); this.name = n; const p = this.input.activePointer, picked = old instanceof Album ? old.picked : null; const table = n === 'bench' || n === 'fix' || n === 'copy';
    if (old instanceof Bench && n === 'test') { this.design = design(old.t.ps, old.t.w, Date.now() % 1e10); } else if (picked && (n === 'view' || n === 'copy')) this.design = picked;
    if (n === 'home') audio.playMusic('night'); else audio.stopMusic();
    if (n === 'home') { this.tilt(false); old?.destroy(); this.tidy(); next = new Home(h, this.seed + this.visit++ * 17); }
    if (n === 'album') { this.tilt(false); old?.destroy(); next = new Album(h); } if (n === 'show') { this.tilt(false); old?.destroy(); h.wish = null; next = new Show(h, this.seed + this.sv.shows * 5); }
    if (table) { this.master.hush(); if (n === 'bench') this.tray = fresh(h); if (n === 'copy' && this.design) { h.wish = null; this.tray = { ...fresh(h), ps: unpack(this.design.p), w: this.design.w, turn: 1 }; } old?.destroy(); this.sky.dark(false); this.master.hide(false); next = new Bench(h, this.tray); this.name = 'bench'; this.tilt(true); }
    if ((n === 'test' || n === 'view') && this.design) { this.master.hush(); this.stage = null; const d = this.design; this.tilt(false, () => { if (old instanceof Bench) old.destroy(); }, n === 'test' ? 860 : 1); if (!(old instanceof Bench)) old?.destroy(); next = new Shot(h, n === 'test' ? d : { ...d }, n === 'view'); }
    this.stage = next; if (this.finger && p.isDown) this.finger = false;
  }
  /** photographs of shells that were not kept go back to the memory */
  private tidy(): void { const use = new Set(this.sv.shells.map((d) => T('ph.' + d.id + '.' + d.w))); this.photos = this.photos.filter((k) => { if (use.has(k) || k.includes('ph.-')) return true; this.textures.remove(k); return false; }); }
  private judge(d: Design, q: number): { fresh: boolean; gift?: string } {
    const sv = this.sv, w: Wish | null = this.host.wish; if (w) { d.who = w.id; if (d.st > 1 || !sv.done[w.id]) sv.done[w.id] = (sv.done[w.id] ?? 0) + 1; } d.f = read(unpack(d.p), d.w).f; const fresh = keep(sv, d); sv.made++; this.bestQ = Math.max(this.bestQ, q); this.host.wish = null; this.host.put(); return { fresh, gift: gift(sv.made) };
  }
  private showDone(s: number): { night: boolean } { const sv = this.sv; sv.shows++; sv.best = Math.max(sv.best, Math.round(s * 100)); if (this.host.night) sv.night = Math.max(sv.night, Math.round(s * 100)); this.bestQ = Math.max(this.bestQ, s); this.host.put(); return { night: sv.shows === NIGHT_AT }; }

  /** ← one screen back; from the square the best work of the evening is paid */
  protected exitToHub(): void {
    if (this.paid) { super.exitToHub(); return; } if (!this.ready || this.stage?.back()) return; if (this.name !== 'home') { this.queue = 'home'; return; } if (this.bestQ > 0) { this.paid = true; this.complete({ quality: this.bestQ }, this.sv); return; } super.exitToHub();
  }
}

