import type Phaser from 'phaser';
import { audio } from '../../core/audio';
import { ChoreScene } from '../../core/ChoreScene';
import { applyCinematicLook } from '../../core/look';
import { store } from '../../core/save';
import { H } from '../../core/style';
import { preloadKid } from '../../kid';
import { freeWall, gearAfter, qualityOf, readDiary, trustOf, WALLS, type Diary, type RunStats, type WallDef } from './data';
import { LeoMap } from './map';
import { showResult, type ResultInfo } from './result';
import { Run } from './run';
import { sound } from './sound';

/**
 * «СНЕЖНЫЙ БАРС» — climbing with one thumb (room 'mountain').
 *   drag a hand to a hold · feet look for support by themselves · ice: the axe bites where it glitters · pull the backpack and let go = a jump on the rope.
 * Files: wall (what grows where, pure) · climb (the body, pure) · data (walls, gear, save) · run (one climb) · moments (seven scenes of the friendship)
 *   · leo (the leopard's rig) · rig (you) · art · map (choice of walls, notebook) · result · sound.
 * Map and climb are separate starts of this scene (`scene.restart({ go })`), so each frees its paintings. Stars: the best climb of the visit, paid once on leaving.
 * URL: ?leoWall=0…6 | free (straight on the wall) &leoAt=camp|top (start just below it) &leoDone=0…7 (story so far) &leoFast=1 (short scenes) &leoSalt=0…4. Hook: window.__leopard
 */
const visit = { q: 0, on: false };
export default class LeopardScene extends ChoreScene {
  private run?: Run; private map?: LeoMap; private paid = false; private leaving = false; private res: Record<string, [number, number]> = {}; private q = new URLSearchParams(); private go: number | 'free' | null = null;
  constructor() { super('leopard'); }
  preload(): void { preloadKid(this); }
  private get diary(): Diary { const d = readDiary(store.chore('leopard').state), n = this.q.get('leoDone'); if (n) { d.done = Math.max(d.done, Math.min(7, Number(n))); d.mountain.trust = trustOf(d); } return d; }

  protected build(): void {
    this.q = new URLSearchParams(location.search); const data = this.scene.settings.data as { go?: number | 'free'; back?: boolean; show?: number } | undefined, url = this.q.get('leoWall'); this.run = undefined; this.map = undefined; this.paid = false; this.leaving = false; this.res = {};
    if (!data?.back && data?.go === undefined) { visit.q = 0; visit.on = true; } this.go = data?.go ?? (!data?.back && url !== null ? (url === 'free' ? 'free' : Number(url)) : null); this.scene.settings.data = {};
    const d = this.diary; if (this.go === null) { audio.playMusic('night'); this.map = new LeoMap(this, d, { tt: this.tt, rows: this.rows, go: (n) => this.restart({ go: n }) }, data?.show); applyCinematicLook(this, { phase: this.map.M.P.phase, grain: 0.08, vignette: 0.9 }); }
    else { audio.stopMusic(); const n = this.go, story = n !== 'free', day = Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 864e5), def: WallDef = n === 'free' ? freeWall(day, d.free % 5) : WALLS[n]; const salt = Number(this.q.get('leoSalt') ?? (story && d.done > (n as number) ? d.runs % 5 : 0)); this.run = new Run(this, def, d, { tt: this.tt, hint: (t) => this.setHint(t), done: (r) => this.finish(def, n, r), taught: (k) => this.taught(k), uiHit: (x, y) => x < this.rows.left + 110 && y < this.rows.top + 92 }, story, salt, this.q.get('leoFast') === '1'); applyCinematicLook(this, { phase: this.run.M.P.phase, grain: 0.08, vignette: 0.95 }); const at = this.q.get('leoAt'); if (at) this.run.M.ready(() => this.jump(at)); }
    const tick = (_t: number, dt: number) => { this.run?.update(dt / 1000); this.map?.update(dt / 1000); }; this.events.on('update', tick); this.events.once('shutdown', () => { this.events.off('update', tick); this.run?.destroy(); sound.end(); }); this.events.once('update', () => { for (const o of this.children.list) { const q = o as Phaser.GameObjects.Image; if (q.depth >= 2000 && q.setScrollFactor) q.setScrollFactor(0); } }); // the camera climbs, the buttons do not
    const self = this; (window as unknown as { __leopard?: unknown }).__leopard = { get mode() { return self.map ? (self.map.sheet ? 'book' : 'map') : Object.keys(self.res).length ? 'result' : 'climb'; }, get run() { return self.run; }, get info() { return self.run?.info(); }, get pos() { return self.map ? self.map.pos : self.res; }, get diary() { return self.diary; }, H };
  }
  private jump(at: string): void { const r = this.run!, q = at === 'top' ? r.w.top : r.w.camp, below = r.w.holds.find((k) => k.kind === 'piton' && k.sec === q.i - 1); if (below) r.c.anchor = below; const n = r.w.sections[q.i].nub; r.c.stand(n.x, n.y); r.c.y = n.y - 150; r.camY = r.c.y - H * 0.6; }
  private taught(k: string): boolean { const d = readDiary(store.chore('leopard').state); if (d.taught[k]) return true; d.taught[k] = 1; store.setChoreState('leopard', d); return false; }
  private restart(data: object): void { if (this.leaving) return; this.leaving = true; const c = this.cameras.main; c.fadeOut(240, 27, 36, 64); this.time.delayedCall(250, () => this.scene.restart(data)); }

  private finish(def: WallDef, n: number | 'free', r: RunStats): void {
    const d = this.diary, first = n !== 'free' && d.done === n, was = trustOf(d), q = qualityOf(r); visit.q = Math.max(visit.q, q); d.runs++; d.best = Math.max(d.best, q); for (const f of r.finds) d.finds[f] = (d.finds[f] ?? 0) + 1; d.kind = Math.min(0.12, d.kind + (r.scares ? 0 : 0.015) + r.followed * 0.002); if (n === 'free') d.free++; const bits = (r.falls ? 0 : 1) | (r.scares ? 0 : 2) | (r.finds.length >= 2 ? 4 : 0); if (n !== 'free') d.marks[def.id] = (d.marks[def.id] ?? 0) | bits; if (first) d.done = (n as number) + 1; if (def.moment === 'summit') d.scarf = this.run!.rig.L.scarf;
    d.mountain = { trust: trustOf(d), ...(d.scarf !== undefined ? { scarf: d.scarf } : {}) }; store.setChoreState('leopard', d); const info: ResultInfo = { id: def.id, q, bits, gear: first ? gearAfter(n as number) : undefined, first, was, now: trustOf(d), finds: r.finds, ny: def.moment === 'summit' }; this.res = showResult(this, this.run!.M.P, this.tt, info, { next: () => this.restart({ back: true, show: first ? Math.min(6, d.done) : n === 'free' ? 7 : n }), again: () => this.restart({ go: n }) });
  }
  /** ← one step back: notebook → map · wall → map · map → the mountain (the best climb of the visit is paid here) */
  protected exitToHub(): void {
    if (this.paid) { super.exitToHub(); return; } if (this.leaving) return; if (this.map?.close()) return; if (this.go !== null) { this.restart({ back: true, show: this.go === 'free' ? 7 : this.go }); return; }
    if (visit.q > 0) { this.paid = true; const q = visit.q; visit.q = 0; this.complete({ quality: q }, this.diary); return; } this.leaving = true; super.exitToHub();
  }
}
