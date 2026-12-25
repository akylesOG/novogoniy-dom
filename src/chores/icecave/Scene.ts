import type Phaser from 'phaser';
import { audio } from '../../core/audio';
import { ChoreScene } from '../../core/ChoreScene';
import { applyCinematicLook } from '../../core/look';
import { store } from '../../core/save';
import { H, W } from '../../core/style';
import { lightKid } from '../../forest';
import { createKid, preloadKid } from '../../kid';
import { every, mix, type Mountain } from '../../mountain';
import { DEEP, GROTTO, readSave } from './data';
import { bakeGems } from './gems';
import { Grotto } from './grotto';
import { Hall } from './hall';
import { bakeLight } from './light';
import { CaveMap } from './map';
import { buildHall, HALL_IDS, MOODS, SNOW } from './place';
import { growRoom, HALLS, type HallDef } from './rooms';
import { sound } from './sound';

/**
 * «ЛЕДЯНАЯ ПЕЩЕРА» — one ray of evening sun falls into a frozen cave; you hold it by its end and wake the ice palace (room 'mountain').
 * Files: optics (light, pure) · rooms (halls as data, one step of time, grown grottoes; pure) · gems (crystals whose facets flash as they turn) · light (rays, dust, caustics) ·
 *   beings (who sleeps in the ice) · place (the halls) · hall (one descent) · grotto (free light) · map (chooser, book of finds) · data (save) · sound (glass music).
 * Chooser, halls and grotto are restarts of this scene; `next` carries where to go and what is still to be paid. Stars: the best hall of the visit, once, on leaving.
 * URL: ?icGo=0…4 | 5 (nameless) | 6 (my grotto) &icOpen=1 (all open) &icFast=1 (short pauses) &icFlip=1 (mirrored) &icSeed=n (nameless grottoes) &icRoom=n (start in this room). Hook: window.__icecave.
 */
let next: { go: number | null; best: number; sel?: number } | null = null;
export default class IceCaveScene extends ChoreScene {
  private best = 0; private paid = false; private go: number | null = null; private sel?: number; private map?: CaveMap; private hall?: Hall; private grotto?: Grotto; private moving = false;
  constructor() { super('icecave'); }
  init(): void { const w = window as unknown as { __icecaveGone?: 1 }, q = new URLSearchParams(location.search).get('icGo'), n = next; next = null; this.best = n?.best ?? 0; this.sel = n?.sel; this.go = n ? n.go : q !== null && !w.__icecaveGone ? Number(q) : null; if (!n && q !== null) w.__icecaveGone = 1; this.paid = false; this.map = undefined; this.hall = undefined; this.grotto = undefined; this.moving = false; }
  preload(): void { preloadKid(this); }

  protected build(): void {
    const q = Object.fromEntries(new URLSearchParams(location.search)), sv = readSave(store.chore('icecave').state), n = this.go, open = q.icOpen === '1'; let M: Mountain;
    if (n === null) {
      audio.playMusic('mountain'); const p = buildHall(this, 'mouth', { id: 'mouth', seed: 9, rooms: [{ src: [360, 'x'], gems: [], sleepers: [], spark: [0, 0], sol: {} }] }, false, { ...MOODS.mouth, mid: 0x2a4a90, air: 0x7ab0e8 }); M = p.M; p.dark[0].setAlpha(0.42); bakeLight(M, this); M.ready(() => { this.map = new CaveMap(this, M, sv, this.tt, this.rows, (i) => this.to(i), (t) => this.setHint(t), open, this.sel); if (!sv.plays) this.setHint(this.tt('map.hint')); M.lift(); });
    } else {
      audio.stopMusic(); let def: HallDef; const seed = q.icSeed ? Number(q.icSeed) : 1 + ((sv.deep * 7919 + sv.plays * 131) % 99991); if (n === DEEP) { const know = Math.max(open ? 5 : 1, sv.halls.filter((x) => x > 0).length); def = { id: 'deep', seed, rooms: [growRoom(seed, know, H), growRoom(seed + 1, know, H)] }; } else if (n === GROTTO) def = { id: 'heart', seed: 71, rooms: [{ src: [360, 'x'], gems: [], sleepers: [], spark: [0, 0], sol: {} }] }; else { def = HALLS[n]; if (q.icRoom) def = { ...def, rooms: def.rooms.slice(Number(q.icRoom)) }; }
      const flip = q.icFlip === '1' || (n < 5 && sv.halls[n] > 0 && sv.plays % 2 === 1), moods = HALL_IDS.map((h) => MOODS[h]), p = buildHall(this, def.id, def, flip, n === DEEP ? { ...MOODS.deep, ...[MOODS.deep, moods[0], moods[1], moods[2], moods[3]][seed % 5] } : MOODS[def.id]); M = p.M; bakeLight(M, this); bakeGems(M, this); sound.start(p.mood.key); this.events.once('shutdown', () => sound.stop());
      const host = { tt: this.tt, rows: this.rows, hint: (t: string) => this.setHint(t), done: (k: number) => { this.best = Math.max(this.best, k); }, leave: (to: 'map' | 'again') => this.to(to === 'map' ? null : n) }, kid = createKid(this, 120, SNOW + 40, { scale: 0.3 }); kid.setDepth(100); const shade = lightKid(this, { ...M.P, sprite: mix(M.P.sprite, 0xffe8d0, 0.5) }, kid);
      M.ready(() => { if (n === GROTTO) { p.dark[0].setAlpha(0.2); kid.setPosition(180, SNOW - 52); this.grotto = new Grotto(p, host, this, open); } else this.hall = new Hall(p, def, n, flip, host, kid, q.icFast === '1'); every(this, (t, dt) => { shade.sync(); this.hall?.update(t, dt); this.grotto?.update(t, dt); }); M.lift(); /* the ← and the hint stay on the glass while the camera goes down into the cave */ for (const o of this.children.list as Phaser.GameObjects.Container[]) if (o.depth >= 2000) { if (o.type === 'Container') o.setScrollFactor(0, 0, true); else o.setScrollFactor?.(0, 0); } this.time.delayedCall(260, () => { this.hall?.start(); this.grotto?.start(); }); });
    }
    applyCinematicLook(this, { phase: 'night', grain: 0.07, vignette: 0.8 });
    const me = this; (window as unknown as { __icecave: unknown }).__icecave = { get ready() { return M.done && !!(me.map ?? me.hall ?? me.grotto); }, mode: n === null ? 'map' : n === GROTTO ? 'grotto' : 'hall', n, H, W, get map() { return me.map; }, get hall() { return me.hall; }, get grotto() { return me.grotto; }, M };
  }
  private to(go: number | null): void { if (this.moving || this.paid) return; this.moving = true; const c = this.cameras.main; c.resetFX(); c.fadeOut(260, 10, 20, 56); this.time.delayedCall(290, () => { next = { go, best: this.best, sel: this.go ?? undefined }; this.scene.restart(); }); }
  /** ← : book → map; hall → map; map → pay the best hall of this visit → mountain */
  protected exitToHub(): void { if (this.paid) { super.exitToHub(); return; } if (this.moving || this.map?.close()) return; if (this.go !== null) { this.to(null); return; } if (this.best > 0) { this.paid = true; this.complete({ quality: this.best }); return; } super.exitToHub(); }
}
