import { audio } from '../../core/audio';
import { ChoreScene } from '../../core/ChoreScene';
import { applyCinematicLook } from '../../core/look';
import { store } from '../../core/save';
import { H, W } from '../../core/style';
import { preloadKid } from '../../kid';
import { every } from '../../mountain';
import { MOODS } from '../../mountain/palette';
import { castFor, FREE, NIGHTS, readSave, type Wish } from './data';
import { SkyMap } from './map';
import { Night } from './night';
import { sound } from './sound';
import { buildPlace } from './world';

/**
 * «СИЯНИЕ» — the player wakes the northern lights and plays them like an instrument (room 'mountain').
 * Files: curtain (one living curtain, pure) · sky (finger, light, solar wind that plays the folds) · sound (instrument, choir of the awake) · data (colours, dreams,
 *   nights, save, reading of shapes; pure) · beings (who sleeps below) · wish (a dream drawn in stars, how it is judged) · night (one night) · map (chooser, book) · world (the place).
 * Chooser and nights are restarts of this scene; `next` carries where to go and what is still to be paid. Stars: best night of the visit, once, on leaving.
 * URL: ?auGo=0…5 | 6 (free sky) &auOpen=1 (all nights and colours) &auFast=1 (short night, short finale) &auSpeed=4 (clock of the night) &auSight=meteor|steve|storm. Hook: window.__aurora.
 */
let next: { night: number | null; best: number; sel?: number } | null = null;
export default class AuroraScene extends ChoreScene {
  private best = 0; private paid = false; private go: number | null = null; private sel?: number; private map?: SkyMap; private night?: Night; private moving = false;
  constructor() { super('aurora'); }
  init(): void { const q = new URLSearchParams(location.search).get('auGo'), n = next; next = null; this.best = n?.best ?? 0; this.sel = n?.sel; this.go = n ? n.night : q !== null && !(window as unknown as { __auroraGone?: 1 }).__auroraGone ? Number(q) : null; if (!n && q !== null) (window as unknown as { __auroraGone?: 1 }).__auroraGone = 1; this.paid = false; this.map = undefined; this.night = undefined; this.moving = false; }
  preload(): void { preloadKid(this); }

  protected build(): void {
    const q = Object.fromEntries(new URLSearchParams(location.search)), sv = readSave(store.chore('aurora').state), n = this.go; let cast: Wish[] = [];
    if (n !== null) cast = n === FREE ? Night.guests(sv, q.auOpen === '1') : castFor(n, sv, Math.random); const W0 = buildPlace(this, n === null ? 21 : n === FREE ? 21 + (sv.plays % 5) * 9 : NIGHTS[n].seed, cast, n === null), { M } = W0;
    if (n === null) {
      audio.playMusic('mountain'); M.sky!.calm = sv.mountain.ribbons.length ? 0.35 : 0.6; for (const r of sv.mountain.ribbons) if (Array.isArray(r?.p) && r.p.length > 3 && r.m in MOODS) M.sky!.ribbon(Array.from({ length: r.p.length >> 1 }, (_, i) => ({ x: r.p[i * 2] * W, y: H * (0.13 + 0.4 * r.p[i * 2 + 1]) })), { mood: r.m, h: H * 0.2, alpha: 0.55 }); W0.dark.setAlpha(0.42);
      this.map = new SkyMap(this, M, sv, this.tt, this.rows, (i) => this.to(i), (t) => this.setHint(t), q.auOpen === '1', this.sel); M.ready(() => this.setHint(this.tt('map.hint')));
    } else {
      audio.stopMusic(); this.night = new Night(this, M, n, cast, { tt: this.tt, rows: this.rows, hint: (t) => this.setHint(t), done: (k) => { this.best = Math.max(this.best, k); }, leave: (to) => this.to(to === 'map' ? null : n) }, W0, q); every(this, (_t, dt) => this.night!.update(dt)); M.ready(() => this.night!.start()); this.events.once('shutdown', () => sound.stop());
    }
    applyCinematicLook(this, { phase: 'night', grain: 0.07, vignette: 0.85 });
    (window as unknown as { __aurora: unknown }).__aurora = { get ready() { return M.done; }, mode: n === null ? 'map' : 'night', n, H, W, map: this.map, night: this.night, M };
  }
  /** chooser ⇄ night */
  private to(night: number | null): void { if (this.moving || this.paid) return; this.moving = true; const c = this.cameras.main; c.resetFX(); c.fadeOut(260, 27, 36, 64); this.time.delayedCall(290, () => { next = { night, best: this.best, sel: this.go ?? undefined }; this.scene.restart(); }); }
  /** ← : book → stars; night → stars; stars → pay the best night of this visit → mountain */
  protected exitToHub(): void { if (this.paid) { super.exitToHub(); return; } if (this.moving || this.map?.close()) return; if (this.night) { this.to(null); return; } if (this.best > 0) { this.paid = true; this.complete({ quality: this.best }); return; } super.exitToHub(); }
}
