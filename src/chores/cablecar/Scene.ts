import { audio } from '../../core/audio';
import { ChoreScene } from '../../core/ChoreScene';
import { dayKey } from '../../core/clock';
import { applyCinematicLook } from '../../core/look';
import { store } from '../../core/save';
import { H } from '../../core/style';
import { addMountain, type Mountain } from '../../mountain';
import { registerMountainMusic } from '../../scenes/mountain/music';
import { bakeBits } from './art';
import { dailyRide, FREE, grade, readSave, RIDES, starsFor, toState, type Ride, type Save } from './data';
import { RideRun, type Outcome } from './ride';
import { AlbumPage, FREE_REF, MapPage, ResultPage, ShopPage, type Ctl } from './screens';
import { sound } from './sound';
import { World } from './world';

/**
 * «КАНАТНАЯ ДОРОГА» — a swinging cabin full of odd people and one brass lever (room 'mountain').
 * toy (rigid bodies) · data (cast, rides, line, driving, save) · crew (who is in the cabin, moods) · rig (cabin, photographs) · world (what goes by) · ride (one ride) · screens · art · sound
 * URL: ?ccGo=2 (straight into a ride) &ccAll=9 (rides open) &ccX=4000 (start there) &ccFree=1 &ccDaily=5 (seed) &ccLoad=1 (everybody aboard) &ccTickets=30 &ccSpeed=2. Hook: window.__cablecar.
 */
type Mode = 'load' | 'map' | 'shop' | 'album' | 'ride' | 'result';
export default class CablecarScene extends ChoreScene {
  private M!: Mountain; private sv!: Save; private mode: Mode = 'load'; private run: RideRun | null = null; private page: MapPage | ShopPage | AlbumPage | ResultPage | null = null; private best = 0; private paid = false; private busy = false; private q = new URLSearchParams(); private show: number | undefined;
  constructor() { super('cablecar'); }
  protected build(): void {
    this.q = new URLSearchParams(typeof location === 'undefined' ? '' : location.search); const q = this.q; this.run = null; this.page = null; this.best = 0; this.paid = false; this.busy = false; this.mode = 'load'; this.show = undefined; this.sv = readSave(store.chore('cablecar').state); const all = Number(q.get('ccAll') ?? 0); if (all) { this.sv.done = Math.max(this.sv.done, Math.min(all, RIDES.length)); this.sv.runs = Math.max(this.sv.runs, all); for (const r of RIDES.slice(0, all)) this.sv.best[r.id] ??= 2; } if (q.has('ccTickets')) this.sv.tickets = Number(q.get('ccTickets')); FREE_REF.ride = FREE;
    registerMountainMusic(); const M = (this.M = addMountain(this, { id: 'cablecar', seed: 23, corner: 'sky', horizon: false, clouds: 0, snowfall: 0.7, village: false, aurora: { y: H * 0.3, h: H * 0.4, energy: 0.7 }, hold: true })); const oj = M.job.bind(M); let jn = 0; const J: string[] = ((window as unknown as { __jobs: string[] }).__jobs = []); M.job = (f) => { const n = jn++; oj(() => { const a = performance.now(); f(); J.push(n + ':' + Math.round(performance.now() - a)); }); }; World.bake(M, this); M.job(() => bakeBits(M, this));
    M.ready(() => { const go = q.get('ccGo'); if (go !== null) this.launch(RIDES[Number(go)] ?? RIDES[0], true); else if (q.get('ccFree')) this.launch(FREE, true); else if (q.get('ccDaily')) this.launch(dailyRide(Number(q.get('ccDaily'))), true); else this.openMap(); M.lift(); });
    applyCinematicLook(this, { phase: M.P.phase, grain: 0.06, vignette: 0.85 }); let t = 0; const tick = (_t: number, d: number) => { t += d / 1000; this.run?.update(d / 1000); this.page?.update(t); }; this.events.on('update', tick); this.events.once('shutdown', () => { this.events.off('update', tick); this.clear(); sound.stop(); });
    const self = this; (window as unknown as { __cablecar?: unknown }).__cablecar = { get mode() { return self.busy ? 'busy' : self.mode; }, get info() { return self.run?.info ?? null; }, get run() { return self.run; }, get pos() { return self.page?.pos ?? {}; }, get save() { return self.sv; } };
  }
  private seed(): number { let h = 7; for (const c of dayKey()) h = (h * 31 + c.charCodeAt(0)) % 99991; return h; }
  private ctl(): Ctl { return { s: this, M: this.M, tt: this.tt, rows: this.rows, sv: this.sv, seed: this.seed(), persist: () => this.persist() }; }
  private persist(): void { store.setChoreState('cablecar', toState(this.sv)); }
  private clear(): void { this.run?.destroy(); this.run = null; this.page?.destroy(); this.page = null; }
  private swap(f: () => void): void { if (this.busy || this.paid) return; this.busy = true; const c = this.cameras.main; c.fadeOut(240, 27, 36, 64); this.time.delayedCall(270, () => { this.clear(); f(); this.busy = false; c.fadeIn(380, 27, 36, 64); }); }
  private openMap(): void { this.mode = 'map'; this.setHint(''); if (this.M.sky) this.M.sky.energy = 0.9; audio.playMusic('mountain'); const go = (m: 'shop' | 'album') => this.swap(() => { this.mode = m; this.page = m === 'shop' ? new ShopPage(this.ctl()) : new AlbumPage(this.ctl()); }); this.page = new MapPage(this.ctl(), { go: (r) => this.swap(() => this.launch(r)), shop: () => go('shop'), album: () => go('album') }, this.show); this.show = undefined; }
  private launch(r: Ride, test = false): void {
    this.mode = 'ride'; audio.stopMusic(); const run = (this.run = new RideRun(this, this.M, r, { tt: this.tt, hint: (t) => this.setHint(t), rows: this.rows, cab: this.sv.cabins[this.sv.cur], gear: this.sv.gear, runs: this.sv.runs, done: (o) => this.finish(o) }, this.sv.runs)); if (!test) return; run.speed = Number(this.q.get('ccSpeed') ?? 1); if (this.q.get('ccLoad')) { run.loadAll(); if (this.q.get('ccX')) { run.go(); run.jump(Number(this.q.get('ccX'))); } }
  }
  private finish(o: Outcome): void {
    const sv = this.sv, i = RIDES.findIndex((r) => r.id === o.ride.id), g = grade(o.happy.length, o.happy.length + o.sad.length), st = starsFor(g); this.best = Math.max(this.best, g); let fresh: string | null = null; if (i >= 0 && i === sv.done) { sv.done++; if (RIDES[sv.done]) { fresh = this.tt('r.' + RIDES[sv.done].id); } if (i === RIDES.length - 1) sv.gala = true; } const t = o.happy.length + (st === 3 && (sv.best[o.ride.id] ?? 0) < 3 ? 1 : 0); sv.best[o.ride.id] = Math.max(sv.best[o.ride.id] ?? 0, st); sv.runs++; sv.tickets += t; for (const q of [o.view, o.shot]) if (q) { const same = sv.shots.findIndex((z) => z.r === q.r && z.k === q.k); if (same >= 0) sv.shots.splice(same, 1); sv.shots.push(q); } sv.shots = sv.shots.slice(-12); this.persist(); this.mode = 'result'; this.show = i >= 0 ? Math.min(sv.done, RIDES.length - 1) : undefined; audio.play('success', { volume: 0.6 });
    this.page = new ResultPage(this.ctl(), o, t, fresh, { map: () => this.swap(() => this.openMap()), again: () => this.swap(() => this.launch(o.ride)) });
  }
  /** ← one screen back; the best ride of the visit is paid when leaving the map */
  protected exitToHub(): void {
    if (this.paid || this.mode === 'load') { super.exitToHub(); return; } if (this.busy) return; if (this.mode !== 'map') { this.swap(() => this.openMap()); return; }
    if (this.best > 0) { this.paid = true; this.complete({ quality: this.best }, toState(this.sv)); return; } super.exitToHub();
  }
}
