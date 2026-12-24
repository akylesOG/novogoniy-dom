import { audio } from '../../core/audio';
import { ChoreScene } from '../../core/ChoreScene';
import { applyCinematicLook } from '../../core/look';
import { store } from '../../core/save';
import { H } from '../../core/style';
import { preloadKid } from '../../kid';
import { Art, bakeRegion, regionPalette } from './art';
import { bakeDog, bakeWho } from './critters';
import { CHAPTERS, isOpen, readSave, REGIONS, starsOf, trustLevel, type MailSave, type RegionId, type Who } from './data';
import { preloadFolk } from './folk';
import { PostMap } from './map';
import { bakePostman } from './postman';
import { showResult } from './result';
import { Ride, type Result } from './ride';
import type { RouteOpts } from './route';
import { sound } from './sound';

/**
 * «ЛЕСНАЯ ПОЧТА» — skijoring with a post bag (room 'forest'). You swing on a rope behind Pelmen the dog:
 *   drag sideways = lean and swing · let go = glide · swipe up = hop / «go!» · pull down = brake.
 * Files: rope (the swing, pure) · route (what lies ahead, pure) · data (story chapters, gear, trust, save) · ride (one
 *   ride) · view (pseudo-3D forest) · art, critters, postman, folk, fauna (paintings, rigs) · map, result · sound.
 * Everything runs in one scene start: map ⇄ ride only swap objects, paintings of the last region stay until you leave.
 * State: MailSave in save.chores.ski.state (older ski-race saves are read safely). Stars: best ride of the visit, paid
 * once on leaving. URL: ?skiGo=birch:0 | river:2 | night (straight into a ride) &skiSeed=3 &skiFast=1 (short route)
 *   &skiSpeed=4 (time × 4) &skiAuto=1 (autopilot, 0.6 = sloppy) &skiOpen=1 (all regions) &skiSight=elk. Hook: window.__ski.
 */
const T0 = () => performance.now();
export default class SkiScene extends ChoreScene {
  private mode: 'map' | 'load' | 'run' | 'result' = 'map'; private ride?: Ride; private map?: PostMap; private art?: Art; private mapArt?: Art; private keep = new Set<Phaser.GameObjects.GameObject>(); private bestQ = 0; private paid = false; private btn: Record<string, [number, number]> = {}; private busy = false; private bakeMs: number[] = [];
  constructor() { super('ski'); }
  preload(): void { preloadKid(this); preloadFolk(this); }
  private get sv(): MailSave { const s = readSave(store.chore('ski').state); if (this.q.get('skiOpen') === '1') for (const r of REGIONS) s.mail[r] = Math.max(2, s.mail[r] ?? 0); return s; }
  private q = new URLSearchParams();

  protected build(): void {
    this.q = new URLSearchParams(typeof location === 'undefined' ? '' : location.search); this.ride = undefined; this.map = undefined; this.art = undefined; this.mapArt = undefined; this.bestQ = 0; this.paid = false; this.busy = false; this.btn = {}; this.keep.clear();
    const tick = (_t: number, dt: number) => { if (this.mode === 'run' || this.mode === 'result') this.ride?.update(dt / 1000); else this.map?.update(dt / 1000); }; this.events.on('update', tick);
    this.events.once('shutdown', () => { this.events.off('update', tick); this.ride?.destroy(); this.ride = undefined; this.art?.free(); this.mapArt?.free(); });
    const self = this; (window as unknown as { __ski?: unknown }).__ski = { get mode() { return self.mode; }, get run() { return self.ride?.info(); }, get raw() { return self.ride; }, get pos() { return { ...self.map?.pos, ...self.btn }; }, get sheet() { return self.map?.sheet ?? ''; }, get save() { return self.sv; }, get bake() { return self.bakeMs; }, H };
    // one frame later the base UI exists: whatever is on the list now survives every change of mode
    this.time.delayedCall(1, () => { this.children.list.forEach((c) => this.keep.add(c)); this.openMap(); const go = this.q.get('skiGo'); if (go) { const [r, n] = go.split(':'); void this.launch(r === 'night' ? { region: 'pines', n: 1, seed: this.seed(), endless: true } : { region: r as RegionId, n: Number(n ?? 0), seed: this.seed() }); } });
  }
  private seed(): number { return Number(this.q.get('skiSeed')) || Math.floor(Math.random() * 9000) + 1; }
  private clear(): void {
    this.ride?.destroy(); this.ride = undefined; this.map = undefined; this.btn = {}; this.setHint(''); this.tweens.killAll(); this.time.removeAllEvents(); for (const o of [...this.children.list]) if (!this.keep.has(o)) o.destroy();
    const f = (this.cameras.main as unknown as { filters?: { external?: { clear(): void } } }).filters?.external; f?.clear(); this.cameras.main.setRotation(0);
  }
  private openMap(show?: RegionId): void {
    this.clear(); this.mode = 'map'; sound.stop(); audio.playMusic('hub'); this.mapArt ??= new Art(this, regionPalette('birch'), 'map', 'map.');
    this.map = new PostMap(this, this.mapArt, { tt: this.tt, rows: this.rows, save: () => this.sv, put: (s) => store.setChoreState('ski', s), sfx: (n, o) => this.sfx(n, o), go: (r) => { void this.launch({ ...r, seed: this.seed() }); } }, show); applyCinematicLook(this, { phase: 'night', grain: 0.08, vignette: 0.75, grade: false });
  }

  /** the map draws the route while the region is painted, one painting per frame */
  private async launch(o: Omit<RouteOpts, 'fast'>): Promise<void> {
    if (this.busy || this.paid) return; this.busy = true; this.mode = 'load'; const sv = this.sv, eve = o.region === 'ridge' && o.n === 2 && !o.endless, tag = `${o.region}${eve ? '*' : ''}${o.endless ? '~' : ''}`; if (!o.endless && !isOpen(sv, o.region) && !this.q.has('skiGo')) { this.busy = false; this.mode = 'map'; return; }
    audio.stopMusic(); const steps: (() => boolean)[] = [], fresh = this.art?.tag !== tag; if (fresh) { this.art?.free(); this.art = new Art(this, regionPalette(o.region, eve), tag); const it = bakeRegion(this.art, o.region, REGIONS.indexOf(o.region) + 3, o.region === 'pines' || !!o.endless); steps.push(() => !it.next().done); const dg = bakeDog(this.art); steps.push(() => !dg.next().done); }
    const A = this.art!, who: Who[] = o.endless ? ['petrovna', 'vaska', 'hare', 'fox', 'owl', 'alyona', 'mikhalych', 'hedgehog', 'kolya'] : CHAPTERS[o.region][o.n].stops.map((s) => s.who); const pm = bakePostman(this, A, sv.gear.bag, sv.gear.skis); steps.push(() => !pm.next().done); for (const w of new Set(who)) steps.push(() => { bakeWho(this, A, w); return false; });
    this.map?.travel(o.endless ? 'night' : o.region); this.bakeMs = []; const total = fresh ? 37 + who.length : 7 + who.length; let n = 0; const alive = () => this.scene.isActive();
    for (const st of steps) for (;;) { const t = T0(), more = st(); this.bakeMs.push(Math.round(T0() - t)); this.map?.progress(Math.min(1, ++n / total)); await new Promise((r) => requestAnimationFrame(() => r(0))); if (!alive()) return; if (!more) break; }
    this.map?.progress(1); await this.fade(true); if (!alive()) return; this.clear(); this.mode = 'run';
    this.ride = new Ride(this, { tt: this.tt, rows: this.rows, hint: (t) => this.setHint(t), done: (r) => this.finish(r), seen: (k) => this.seenOnce(k) }, A, { ...o, fast: this.q.get('skiFast') === '1' }, sv, { auto: Number(this.q.get('skiAuto') ?? 0), speed: Number(this.q.get('skiSpeed') ?? 1), sight: this.q.get('skiSight') ?? undefined }); applyCinematicLook(this, { phase: A.P.phase, grain: 0.07, vignette: 0.85 }); this.busy = false; void this.fade(false);
  }
  private seenOnce(k: string): boolean { const s = readSave(store.chore('ski').state); if (s.seen[k]) return true; s.seen[k] = 1; store.setChoreState('ski', s); return false; }
  private fade(out: boolean): Promise<void> { const c = this.cameras.main; c.resetFX(); if (out) c.fadeOut(200, 27, 36, 64); else c.fadeIn(320, 27, 36, 64); return new Promise((r) => { window.setTimeout(r, out ? 215 : 320); }); }

  private finish(r: Result): void {
    const s = this.sv, g = r.o.region, was = trustLevel(s.trust), fresh = !r.o.endless && (s.mail[g] ?? 0) === r.o.n, open0 = REGIONS.filter((q) => isOpen(s, q)); this.bestQ = Math.max(this.bestQ, r.q); s.rides++; s.cones += r.cones; s.trust = Math.min(100, s.trust + r.trust); for (const k of r.stamps) s.stamps[k] = (s.stamps[k] ?? 0) + 1; const rec = !!r.o.endless && r.hit > s.night;
    if (r.o.endless) s.night = Math.max(s.night, r.hit); else { const k = `${g}${r.o.n}`; s.stars[k] = Math.max(s.stars[k] ?? 0, starsOf(r.q)); if (fresh) s.mail[g] = r.o.n + 1; } store.setChoreState('ski', s);
    this.mode = 'result'; this.btn = showResult(this, this.art!, this.tt, r, { fresh, rec, trust0: was, save: s, opened: REGIONS.find((q) => isOpen(s, q) && !open0.includes(q)) }, { again: () => { void this.fade(true).then(() => { this.openMap(); void this.launch({ ...r.o, seed: this.seed() }); this.cameras.main.resetFX(); }); }, map: () => this.toMap(g) }, (n, o) => this.sfx(n, o));
  }
  private toMap(show?: RegionId): void { if (this.busy || this.paid) return; this.busy = true; void this.fade(true).then(() => { if (!this.scene.isActive()) return; this.openMap(show); this.busy = false; void this.fade(false); }); }

  /** ← steps back one screen: sheet → map, ride / result → map, map → pay the best ride of this visit → forest. */
  protected exitToHub(): void {
    if (this.paid) { super.exitToHub(); return; } if (this.busy) return; if (this.map?.close()) return; if (this.ride) { this.toMap(this.ride.route.o.region); return; }
    if (this.bestQ > 0) { this.paid = true; this.complete({ quality: this.bestQ }); return; } super.exitToHub();
  }
}
