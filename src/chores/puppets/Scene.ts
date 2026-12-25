import Phaser from 'phaser';
import { audio } from '../../core/audio';
import { ChoreScene } from '../../core/ChoreScene';
import { applyCinematicLook } from '../../core/look';
import { store } from '../../core/save';
import { H, W } from '../../core/style';
import { addMotes, lacquerButton, rnd } from '../../fair';
import { Art, geo } from './art';
import { Crowd } from './crowd';
import { audience, finish, has, load, save, type PupSave } from './data';
import { GESTS, Hand, type Gest } from './gest';
import { Bill, bakePosters, Lobby, type Desk } from './lobby';
import { starsOf } from './mood';
import { ALL_ENDS, PLAYS } from './plays';
import { Puppet } from './puppet';
import type { Who } from './sim';
import { Show, type Env } from './show';
import { Booth } from './stage';

/**
 * «ПЕТРУШКА». A glove puppet lives over your thumb; how you move it is what it says (gest.ts), and the others answer (plays.ts, show.ts).
 * Files: sim (body, acting; pure) · gest (reading the hand; pure) · mood (the house: timing, freshness; pure) · plays (all beats and endings) · show (director) · puppet, things, stage, crowd (views) · lobby (playbills, results) · art, sfx, data, i18n.
 * Screens: lobby (playbills; the stage above is already a toy) → playbill sheet → show → new playbill → lobby. «Просто так» = free stage. ← goes back one screen; stars of the best show of the visit are paid on leaving.
 * URL: ppShows=9 · ppEnds=12 (progress) · ppSeed=3 · ppPlay=fir|ded|doc|star|gala|free (start at once) · ppBeat=cop (jump there) · ppSpeed=2 · ppWho=G. Hook: window.__puppets.
 */
type Name = 'lobby' | 'show' | 'free' | 'bill';
export default class PuppetsScene extends ChoreScene {
  private art!: Art; private sv!: PupSave; private booth!: Booth; private crowd!: Crowd; private show!: Show; private hero!: Puppet; private name: Name = 'lobby'; private lobby: Lobby | null = null; private bill: Bill | null = null; private desk!: Desk; private hand = new Hand(); private ready = false; private finger: { id: number; x: number; y: number; tx: number; ty: number } | null = null; private tx = W / 2; private ty = 0; private clock = 0; private best = 0; private paid = false; private speed = 1; private free: Phaser.GameObjects.GameObject[] = []; private bakeMs: number[] = []; private jobs: { gen: Generator<void>; done: () => void } | null = null; private rnd: () => number = Math.random; private idle = 0; private last: { play: string; end: string; stars: number; q: number } | null = null; private seen: Gest[] = []; private auto: { g: Gest; t: number; x: number; y: number; fired: boolean } | null = null; private ghost!: Phaser.GameObjects.Graphics;
  constructor() { super('puppets'); }
  protected build(): void {
    Object.assign(this, { name: 'lobby', lobby: null, bill: null, ready: false, finger: null, clock: 0, best: 0, paid: false, free: [], bakeMs: [], jobs: null, idle: 0, last: null, seen: [], hand: new Hand(), auto: null }); const q = new URLSearchParams(location.search), num = (k: string): number => Number(q.get(k)) || 0; this.sv = load(); if (q.has('ppShows')) this.sv.shows = num('ppShows'); if (q.has('ppEnds')) this.sv.ends = ALL_ENDS.slice(0, num('ppEnds')).map(([p, e]) => `${p}.${e}`); const w = q.get('ppWho') as Who | null; if (w && has(this.sv, w)) this.sv.who = w; this.speed = num('ppSpeed') || 1; this.rnd = num('ppSeed') ? rnd(num('ppSeed')) : Math.random;
    audio.stopMusic(); const g = geo(H, this.rows.top); this.art = new Art(this, g); const veil = this.add.rectangle(0, 0, W, H, 0x1b2440).setOrigin(0).setDepth(1900), sv = this.sv, A = this.art; let skip = 0; const first = function* (): Generator<void> { yield* A.all(); for (const [x] of [['G'], ['X'], ['B'], ['M']] as [Who][]) if (has(sv, x)) yield* A.puppet(x); bakePosters(A); yield; };
    this.jobs = { gen: first(), done: () => { this.start(q); this.tweens.add({ targets: veil, alpha: 0, duration: 320, onComplete: () => veil.destroy() }); } };
    const tick = (_: number, ms: number): void => { if (this.jobs) { if (skip++ < 2) return; const t = performance.now(), j = this.jobs; do { if (j.gen.next().done) { this.jobs = null; j.done(); break; } } while (performance.now() - t < 9); this.bakeMs.push(Math.round(performance.now() - t)); if (!this.ready) return; } this.frame(Math.min(0.045, ms / 1000) * this.speed); };
    this.events.on('update', tick); const down = (p: Phaser.Input.Pointer, over: unknown[]): void => { if (this.finger || !this.ready || over.length) return; this.finger = { id: p.id, x: p.x, y: p.y, tx: this.tx, ty: this.ty }; this.hand.down(p.x, p.y, this.clock); }, move = (p: Phaser.Input.Pointer): void => { const f = this.finger; if (!f || !p.isDown || p.id !== f.id) return; const z = g.z; f.tx += (p.x - f.x) * 1.22; f.ty += (p.y - f.y) * 1.22; f.x = p.x; f.y = p.y; f.tx = Phaser.Math.Clamp(f.tx, g.L + 52, g.R - 52); f.ty = Phaser.Math.Clamp(f.ty, g.edge - 215 * z, g.edge + 265 * z); this.tx = f.tx; this.ty = f.ty; this.sense(this.hand.move(p.x, p.y, this.clock, this.hero.out)); }, up = (p: Phaser.Input.Pointer): void => { if (!this.finger || p.id !== this.finger.id) return; this.finger = null; this.sense(this.hand.up(this.clock)); };
    this.input.on('pointerdown', down).on('pointermove', move).on('pointerup', up).on('pointerupoutside', up);
    this.events.once('shutdown', () => { this.events.off('update', tick); this.input.off('pointerdown', down).off('pointermove', move).off('pointerup', up).off('pointerupoutside', up); this.show?.clear(); this.crowd?.destroy(); this.ready = false; this.jobs = null; this.art.free(); });
    const self = this; (window as unknown as { __puppets?: unknown }).__puppets = { get ready() { return self.ready && !self.jobs; }, get stage() { return self.name; }, get pos() { return self.desk?.pos ?? {}; }, get save() { return self.sv; }, get bake() { return self.bakeMs; }, get last() { return self.last; }, get seen() { return self.seen; }, get info() { const s = self.show, b = self.hero?.body; return { state: s?.state, beat: s?.beat, play: s?.play, mode: s?.mode, end: s?.end, mirror: s?.mirror, log: s?.log, cast: s ? [...s.cast.keys()] : [], at: s ? s.all().map((p) => [p.who, Math.round(p.x), p.out]) : [], x: b?.hx, y: b?.hy, tx: self.tx, ty: self.ty, held: self.hero?.held?.k ?? null, worn: self.hero?.worn.map((w2) => w2.k), house: s ? { warm: s.house.warm, bored: s.house.bored, rains: s.house.rains, taste: s.house.taste, grump: s.house.grumpLaughed, q: s.house.quality } : null, things: s?.things.list.map((t) => [t.k, Math.round(t.x), Math.round(t.y), t.rest]), sheet: self.lobby?.sheetOpen }; }, gest: (x: Gest) => self.sense(x), finish: (e: string) => self.show.finish(e), geo: g, gests: GESTS, H, W };
  }
  private start(q: URLSearchParams): void {
    const A = this.art, g = A.g; this.booth = new Booth(this, A); this.crowd = new Crowd(this, A, audience(this.sv), (k) => this.tt(k)); this.hero = new Puppet(this, A, this.sv.who, W / 2, g.edge + 300 * g.z, 40); this.tx = W / 2; this.ty = g.edge + 6 * g.z; const env: Env = { s: this, art: A, booth: this.booth, crowd: this.crowd, tt: (k, v) => this.tt(k, v), hint: (t) => this.setHint(t), buzz: (ms) => { try { navigator.vibrate?.(ms); } catch { /* not allowed */ } }, rnd: this.rnd }; this.booth.onMedal = (q) => this.demo(q); this.booth.name = (q) => this.tt('g.' + q); this.ghost = this.add.graphics().fillStyle(0xffffff, 0.28).fillCircle(0, 0, 40).lineStyle(5, 0xffffff, 0.9).strokeCircle(0, 0, 40).fillStyle(0xffffff, 0.7).fillCircle(0, 0, 12).setAlpha(0).setDepth(120); this.show = new Show(env, this.hero); this.show.speed = this.speed; this.show.onEnd = (e) => this.ended(e);
    this.desk = { s: this, art: A, sv: this.sv, tt: (k, v) => this.tt(k, v), pos: {}, snd: (n, v = 1, p = 1) => this.sfx(n, { volume: v, pitch: p }), rows: this.rows }; addMotes(this, g.L, g.top + 60, g.R - g.L, g.edge - g.top - 120, 61); this.booth.curtains(false, 1, false); applyCinematicLook(this, { phase: 'night', grain: 0.06, vignette: 0.8 }); this.ready = true; const p = q.get('ppPlay'); if (p === 'free') this.toFree(); else if (p) this.toShow(p, q.get('ppBeat')); else this.toLobby(true);
  }
  // ── screens
  private toLobby(first = false): void { this.drop(); this.name = 'lobby'; this.show.clear(); this.crowd.visible = false; this.booth.curtains(false, first ? 1 : 500, false); this.lobby = new Lobby(this.desk, { play: (id) => this.toShow(id), free: () => this.toFree(), who: (w) => this.dress(w) }); audio.playMusic('puppets'); if (this.sv.shows === 0) { this.setHint(this.tt('drag')); this.time.delayedCall(4000, () => { if (this.name === 'lobby' && !this.seen.length) this.booth.wave = 1; }); } }
  private drop(): void { this.setHint(''); this.booth.wave = 0; this.auto = null; this.ghost.setAlpha(0); this.lobby?.destroy(); this.lobby = null; this.bill?.destroy(); this.bill = null; this.free.forEach((o) => o.destroy()); this.free = []; this.desk.pos = {}; if (this.name !== 'lobby') this.show.hush(); }
  private dress(w: Who): void { if (w === this.sv.who) return; this.sv.who = w; save(this.sv); const y = this.hero.body.hy, x = this.hero.body.hx; this.hero.destroy(); this.hero = new Puppet(this, this.art, w, x, y + 260, 40); this.show.hero = this.hero; this.sfx('pp.swish'); this.hero.feel('laugh', 1); audio.play(`pp.v.${w}.hey`, { volume: 0.8 }); this.lobby?.destroy(); this.lobby = new Lobby(this.desk, { play: (id) => this.toShow(id), free: () => this.toFree(), who: (v) => this.dress(v) }); }
  private prepare(set: string, who: readonly Who[], then: () => void): void { const A = this.art; this.booth.strip(); this.jobs = { gen: (function* (): Generator<void> { yield* A.scenery(set); for (const w of who) yield* A.puppet(w); })(), done: then }; }
  private people(): void { this.crowd.destroy(); this.crowd = new Crowd(this, this.art, audience(this.sv), (k) => this.tt(k)); (this.show as unknown as { e: Env }).e.crowd = this.crowd; }
  private toShow(id: string, beat: string | null = null): void {
    if (this.jobs) return; this.drop(); this.name = 'show'; this.show.clear(); this.people(); audio.stopMusic(); audio.play('pp.roll', { volume: 0.6 }); this.crowd.feel('gasp', 1.4); const p = PLAYS.find((x) => x.id === id), cast: Who[] = id === 'gala' ? ['M', 'D', 'G', 'C', 'X', 'B', 'S', 'H'] : id === 'doc' ? ['S', 'D', 'G', 'M', 'H'] : id === 'star' ? ['G', 'B', 'M', 'H'] : ['M', 'X', 'G', 'C', 'H'];
    this.prepare(p?.set ?? 'square', cast, () => { this.booth.scene(); this.booth.curtains(true, 900 / this.speed, false); this.tx = 200; this.time.delayedCall(700 / this.speed, () => { if (this.name !== 'show') return; this.show.begin(id === 'gala' ? 'gala' : 'play', id); if (beat) this.show.skip(beat); }); });
  }
  private toFree(): void { if (this.jobs) return; this.drop(); this.name = 'free'; this.show.clear(); this.people(); const set = (['square', 'forest', 'ward', 'sky'] as const)[Math.floor(this.rnd() * 4)]; this.prepare(set, ['M', 'D', 'G', 'C', 'X', 'B', 'S'], () => { this.booth.scene(); this.booth.curtains(true, 800, false); this.show.begin('free'); const y = this.rows.bottom - 16; this.free.push(lacquerButton(this, this.art.P, W - 128, y, this.tt('other'), () => { if (this.show.mode === 'free') this.show.newGuest(); }, { size: 27, minW: 210, quiet: true })); this.desk.pos.other = [W - 128, y]; }); }
  private ended(end: string): void {
    const s = this.show, h = s.house, q = h.quality, stars = starsOf(q), play = s.play, before = audience(this.sv), n = finish(this.sv, play, end, stars); save(this.sv); this.best = Math.max(this.best, q); this.last = { play, end, stars, q }; const top = (Object.entries(h.count) as [Gest, number][]).sort((a, b) => b[1] - a[1])[0]?.[0], lines = [top ? this.tt('best', { what: this.tt('g.' + top) }) : '', this.tt(h.grumpLaughed ? 'grump' : 'grumpno'), ...n.plays.map((p) => this.tt('newplay', { name: this.tt('t.' + p) })), ...n.who.map((w) => this.tt('newpuppet', { who: this.tt('n.' + w) }))].filter(Boolean); if (lines.length < 3) lines.push(this.tt('crowd', { n: audience(this.sv) * 4 + this.sv.shows + before * 0 }));
    s.clear(); this.name = 'bill'; this.setHint(''); this.tx = W / 2; const A = this.art; this.jobs = { gen: (function* (): Generator<void> { for (const w of n.who) yield* A.puppet(w); yield; })(), done: () => { this.bill = new Bill(this.desk, play, end, { stars, fresh: n.fresh, lines }, () => this.toLobby()); } };
  }
  /** a medal was tapped: the puppet acts the move out by itself and a ghost finger shows how a thumb would do it. It counts as the real move. */
  private demo(q: Gest): void {
    if (!this.ready || this.jobs || this.name === 'bill' || this.auto || this.finger || this.lobby?.sheetOpen) return; this.booth.wave = 0;
    if (q === 'whack') { this.ghost.setPosition(this.hero.body.hx, this.hero.body.hy + 30).setAlpha(0.8); this.tweens.add({ targets: this.ghost, alpha: 0, duration: 380 }); this.sense('whack'); return; }
    this.auto = { g: q, t: 0, x: this.tx, y: this.ty, fired: false };
  }
  /** one step of the move shown from a medal: offsets in screen units, when it counts, how long it takes */
  private steer(dt: number): void {
    const a = this.auto!, g = this.art.g, z = g.z, T = (a.t += dt), P = Math.PI * 2; let dx = 0, dy = 0, at = 0.5, end = 1;
    switch (a.g) {
      case 'nod': dy = T < 1 ? 36 * Math.sin(T * P * 3) : 0; at = 0.55; end = 1.05; break;
      case 'shake': dx = T < 0.9 ? 48 * Math.sin(T * P * 4) : 0; end = 0.95; break;
      case 'dance': dx = 80 * Math.sin((T * P) / 1.2); dy = 60 * (Math.cos((T * P) / 1.2) - 1); at = 0.9; end = 1.2; break;
      case 'jump': dy = T < 0.22 ? (-230 * T) / 0.22 : -230 * Math.max(0, 1 - (T - 0.22) / 0.6); at = 0.2; end = 0.85; break;
      case 'faint': dy = T < 0.2 ? (200 * T) / 0.2 : T < 0.8 ? 200 : 200 * Math.max(0, 1 - (T - 0.8) / 0.6); at = 0.2; end = 1.4; break;
      case 'hide': dy = T < 0.35 ? (320 * T) / 0.35 : T < 1.5 ? 320 : 320 * Math.max(0, 1 - (T - 1.5) / 0.5); at = 0.6; end = 2; break;
      case 'still': at = 1; end = 1.4; break;
    }
    this.tx = Phaser.Math.Clamp(a.x + dx, g.L + 52, g.R - 52); this.ty = Phaser.Math.Clamp(a.y + dy, g.edge - 215 * z, g.edge + 265 * z); this.idle = 0;
    this.ghost.setPosition(this.tx, Math.min(this.ty - 40 * z, g.edge - 20)).setAlpha(Math.min(0.75, T * 5, (end - T) * 5));
    if (!a.fired && T >= at) { a.fired = true; this.sense(a.g); } if (T >= end) { this.auto = null; this.ghost.setAlpha(0); }
  }
  // ── every frame
  private sense(q: Gest | null): void { if (!q || !this.ready || this.name === 'bill') return; this.seen.push(q); if (this.seen.length > 40) this.seen.shift(); this.show.gest(q); }
  private frame(dt: number): void {
    this.clock += dt; const g = this.art.g, home = g.edge + 6 * g.z; if (this.finger) { this.auto = null; this.ghost.setAlpha(0); } if (this.auto) this.steer(dt); else if (this.finger) { this.idle = 0; this.sense(this.hand.rest(this.clock, this.hero.out)); } else { this.idle += dt; if (this.idle > 0.7) { const far = this.ty - home; this.ty -= far * Math.min(1, dt * (Math.abs(far) > 70 ? 2.6 : 0.6)); } }
    this.show.update(dt, this.tx, this.ty, !!this.finger || !!this.auto); const [x, y] = this.hero.body.headAt(0, -70); if (this.name !== 'lobby') this.crowd.update(dt, x, y);
  }
  /** ← sheet → playbills; show → playbills; from the playbills the best show is paid */
  protected exitToHub(): void {
    if (this.paid || !this.ready) { super.exitToHub(); return; } if (this.jobs) return; if (this.lobby?.sheetOpen) { this.lobby.close(); return; } if (this.name !== 'lobby') { this.toLobby(); return; } if (this.best > 0) { this.paid = true; this.lobby?.destroy(); store.setChoreState('puppets', this.sv); this.complete({ quality: this.best }, this.sv); return; } super.exitToHub();
  }
}
