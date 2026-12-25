import type Phaser from 'phaser';
import { audio } from '../../core/audio';
import { ChoreScene } from '../../core/ChoreScene';
import { applyCinematicLook } from '../../core/look';
import { dayKey } from '../../core/clock';
import { store } from '../../core/save';
import { H } from '../../core/style';
import { preloadKid } from '../../kid';
import { addMountain, type Mountain } from '../../mountain';
import { registerMountainMusic } from '../../scenes/mountain/music';
import { known, paradeOpen, readSave, toState, type Save } from './data';
import { type Outcome, type Plan, Run } from './flight';
import { bakePlanet, card, Chart, type Ctl, grade, Log, Shop } from './screens';
import { World } from './world';

/**
 * «ВОЗДУШНЫЙ ШАР» — you hold the flame, the wind does the rest (room 'mountain').
 * data (world, people, save, forecast) · sim (the flight, pure) · pilot (test autopilot) · world (carved ring of mountains) · rig (one balloon)
 * flight (a flight with everything that answers) · screens (map, workshop, logbook, result) · art · sound.
 * Everything is carved once behind the veil; map ⇄ flight only swaps objects.
 * URL: ?blGo=0,1 (straight into a flight to these huts) &blAt=x,y (start in the air) &blSeed=3 &blAll=4 (huts known) &blParade=1 &blFront=8 &blRider=0 (a passenger to hut 0) &blCloud=1 &blSpeed=3. Hook: window.__balloon.
 */
export default class BalloonScene extends ChoreScene {
  private M!: Mountain; private w!: World; private mode: 'load' | 'map' | 'shop' | 'log' | 'run' | 'result' = 'load'; private sv!: Save; private run: Run | null = null; private chart: Chart | null = null; private shop: Shop | null = null; private log: Log | null = null; private res: ReturnType<typeof card> | null = null; private best = 0; private paid = false; private busy = false; private q = new URLSearchParams();
  constructor() { super('balloon'); }
  preload(): void { preloadKid(this); }
  protected build(): void {
    this.q = new URLSearchParams(typeof location === 'undefined' ? '' : location.search); const q = this.q; this.run = null; this.chart = null; this.shop = null; this.log = null; this.res = null; this.best = 0; this.paid = false; this.busy = false; this.mode = 'load'; this.sv = readSave(store.chore('balloon').state); const all = Number(q.get('blAll') ?? 0); if (all && !known(this.sv)) { this.sv.huts = this.sv.huts.map((_, i) => (i < all ? 1 : 0)); this.sv.flights = Math.max(this.sv.flights, all); this.sv.cloth = 30; }
    registerMountainMusic(); const M = (this.M = addMountain(this, { id: 'balloon', seed: 5, corner: 'sky', horizon: false, clouds: 0, snowfall: 0, village: false, aurora: { y: H * 0.36, h: H * 0.42, energy: 0.8 }, hold: true })); this.w = new World(this, M, this.sv.huts, this.sv.lamps); bakePlanet(M, this.w.mini);
    M.ready(() => { const base = this as unknown as { backPill?: Phaser.GameObjects.Container; hintBox?: Phaser.GameObjects.Container }; base.backPill?.setScrollFactor(0, 0, true); base.hintBox?.setScrollFactor(0, 0, true); const go = q.get('blGo'); if (go !== null || q.get('blParade')) this.launch((go ?? '').split(',').filter(Boolean).map(Number), !!q.get('blParade'), true); else this.openMap(); M.lift(); });
    applyCinematicLook(this, { phase: M.P.phase, grain: 0.07, vignette: 0.9 });
    const tick = (_t: number, d: number) => { const dt = d / 1000; if (this.run) this.run.update(dt); this.chart?.update(); this.shop?.update(); }; this.events.on('update', tick); this.events.once('shutdown', () => { this.events.off('update', tick); this.clear(); });
    const self = this; (window as unknown as { __balloon?: unknown }).__balloon = { get mode() { return self.mode; }, get info() { return self.run?.info; }, get run() { return self.run; }, get sim() { const f = self.run?.f; return f ? { ...f, ev: [], pad: f.pad } : null; }, get pos() { return self.chart?.pos ?? self.shop?.pos ?? self.res?.pos ?? {}; }, get load() { return self.chart?.load; }, get save() { return self.sv; } };
  }
  private ctl(): Ctl { return { s: this, M: this.M, tt: this.tt, rows: this.rows, sv: this.sv, persist: () => this.persist() }; }
  private persist(): void { store.setChoreState('balloon', toState(this.sv)); }
  /** another sky every day, another breeze every flight; the very first one is kind */
  private seed(): number { const f = Number(this.q.get('blSeed')); if (this.q.has('blSeed')) return f; if (!this.sv.flights) return 0; let h = 7; for (const c of dayKey()) h = (h * 31 + c.charCodeAt(0)) % 99991; return h + Math.floor(this.sv.flights / 2) * 13 + 1; }
  private clear(): void { this.run?.destroy(); this.run = null; this.chart?.destroy(); this.chart = null; this.shop?.destroy(); this.shop = null; this.log?.destroy(); this.log = null; this.res?.destroy(); this.res = null; }
  private swap(f: () => void): void { if (this.busy || this.paid) return; this.busy = true; const c = this.cameras.main; c.fadeOut(260, 27, 36, 64); this.time.delayedCall(290, () => { this.clear(); f(); this.busy = false; c.fadeIn(420, 27, 36, 64); }); }
  private openMap(): void { this.clear(); this.mode = 'map'; this.setHint(''); this.cameras.main.setScroll(0, 0); this.w.update(0, () => 0); this.w.shine(0, -9000, 0); if (this.M.sky) this.M.sky.energy = 0.8; audio.playMusic('mountain'); const go = (k: 'shop' | 'log') => this.swap(() => { this.mode = k; if (k === 'shop') this.shop = new Shop(this.ctl(), () => undefined); else this.log = new Log(this.ctl()); }); this.chart = new Chart(this.ctl(), this.seed(), { go: (to) => this.swap(() => this.launch(to)), parade: () => { if (paradeOpen(this.sv)) this.swap(() => this.launch([], true)); }, shop: () => go('shop'), log: () => go('log') }); }
  private launch(to: number[], parade = false, test = false): void {
    this.mode = 'run'; audio.stopMusic(); const q = this.q, at = test && q.get('blAt')?.split(',').map(Number), plan: Plan = { seed: this.seed(), to, parade, start: at ? [at[0], at[1]] : parade ? [690, 1900] : undefined, front: q.has('blFront') ? Number(q.get('blFront')) : undefined, rider: q.has('blRider') ? Number(q.get('blRider')) : undefined, cloud: q.has('blCloud') ? true : undefined };
    this.run = new Run(this, this.M, this.w, { tt: this.tt, hint: (t) => this.setHint(t), rows: this.rows, sv: this.sv, persist: () => this.persist(), done: (o) => this.finish(o, plan) }, plan); this.run.speed = Number(q.get('blSpeed') ?? 1);
  }
  private finish(o: Outcome, plan: Plan): void { this.best = Math.max(this.best, grade(o)); this.mode = 'result'; const again = () => this.swap(() => { if (plan.parade) this.launch([], true); else { this.openMap(); const to = this.chart!.load; this.clear(); this.launch([...to]); } }); this.res = card(this.ctl(), o, { map: () => this.swap(() => this.openMap()), again }); audio.play('success', { volume: 0.6 }); }
  /** ← one screen back; from the map the best flight of this visit is paid */
  protected exitToHub(): void {
    if (this.paid) { super.exitToHub(); return; } if (this.busy) return; if (this.mode === 'load') { super.exitToHub(); return; }
    if (this.mode !== 'map') { if (this.mode === 'run' && this.run) { const o = this.run.finish(); if (o.given || o.awake) this.best = Math.max(this.best, grade(o)); } this.swap(() => this.openMap()); return; }
    if (this.best > 0) { this.paid = true; this.complete({ quality: this.best }, toState(this.sv)); return; } super.exitToHub();
  }
}
