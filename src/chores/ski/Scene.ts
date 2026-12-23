import { audio } from '../../core/audio';
import { ChoreScene } from '../../core/ChoreScene';
import { applyCinematicLook } from '../../core/look';
import { store } from '../../core/save';
import { FOCAL, H, W } from '../../core/style';
import { glassPanel } from '../../forest';
import { preloadKid } from '../../kid';
import { readSave, starsOf, type Medal, type RouteId } from './course';
import { preloadFolk } from './folk';
import { ICON, Menu, medal, mmss, snowOf, text, type Setup } from './menu';
import { Run, type Result } from './run';

/**
 * «ЛЫЖНЯ» — side-on cross-country skiing where rhythm is everything (room 'forest').
 *   left / right thumb in turn, as the feet pass (the ring closes): every stride glides longer and plays the tune ·
 *   both thumbs together = double-pole burst · hold = tuck / duck · let go = hop (bigger at a jump's lip) ·
 *   the middle button is «Лыжню!», the shortcut or Petrovna's tea.
 * Files: course (terrain + rules, pure) · run (one run) · world (camera, parallax, ground) · rig + folk (skiers) ·
 *   fauna · art (baked paintings) · menu · sound. State: SkiSave in save.chores.ski.state.
 * Opening always lands on the trail choice; results return there; stars are paid once, on leaving (best run of the visit).
 * URL: ?skiGo=birch|evening|ridge (straight into a run) &skiRival=vaska|semyon|ghost &skiSeed=3 &skiWax=0..2 &skiHard=1
 *   &skiFast=1 (≈ 25 s trail) &skiSpeed=4 (time × 4) &skiAuto=1 (autopilot, 0.6 = sloppy) &skiMeet=elk. Hook: window.__ski.
 */
interface Data { go?: Setup; q?: number; done?: Result }
export default class SkiScene extends ChoreScene {
  private arg: Data = {}; private run?: Run; private menu?: Menu; private bestQ = 0; private paid = false; private card = false; private btn: Record<string, [number, number]> = {};
  constructor() { super('ski'); }
  init(d?: Data): void { this.arg = d && (d.go || d.q !== undefined) ? d : {}; }
  preload(): void { preloadKid(this); preloadFolk(this); }

  protected build(): void {
    this.run = undefined; this.menu = undefined; this.paid = false; this.card = false; this.btn = {}; this.bestQ = this.arg.q ?? 0;
    const q = new URLSearchParams(typeof location === 'undefined' ? '' : location.search), sv = readSave(store.chore('ski').state), num = (k: string, d: number) => (q.has(k) ? Number(q.get(k)) : d);
    let go = this.arg.go; const seed = num('skiSeed', 0) || (Math.floor(Math.random() * 9000) + 1);
    if (!go && this.arg.q === undefined && q.has('skiGo')) { const route = q.get('skiGo') as RouteId; go = { route, wax: num('skiWax', snowOf(seed, route).snow) as 0 | 1 | 2, rival: (q.get('skiRival') ?? 'vaska') as Setup['rival'], hard: q.get('skiHard') === '1', seed, ...snowOf(seed, route) }; }
    if (go) {
      const gh = sv.ghost[go.route]; if (go.rival === 'ghost' && !gh) go.rival = 'vaska'; audio.stopMusic();
      const run = (this.run = new Run(this, { rows: this.rows, tt: this.tt, hint: (t) => this.setHint(t), done: (r) => this.finish(r), veteran: sv.runs }, go, { auto: num('skiAuto', 0), speed: num('skiSpeed', 1), fast: q.get('skiFast') === '1', meet: q.get('skiMeet') ?? undefined }, go.rival === 'ghost' ? gh : undefined));
      const tick = (_t: number, dt: number) => { if (!this.paid) run.update(dt / 1000); }; this.events.on('update', tick); this.events.once('shutdown', () => this.events.off('update', tick)); applyCinematicLook(this, { phase: run.P.phase, grain: 0.08, vignette: 0.95 });
    } else {
      audio.playMusic('hub'); this.menu = new Menu(this, this.tt, sv, this.rows.top, this.rows.bottom, seed, (s) => { this.sfx('whoosh'); this.leave({ go: s, q: this.bestQ }); }, (n) => this.sfx(n, { volume: 0.5 })); applyCinematicLook(this, { phase: 'night', grain: 0.08, vignette: 0.8, grade: false });
    }
    const self = this; (window as unknown as { __ski?: unknown }).__ski = { get mode() { return self.card ? 'result' : self.run ? 'run' : 'menu'; }, get run() { return self.run?.info(); }, get raw() { return self.run; }, get pos() { return { ...self.menu?.pos, ...self.btn }; }, get sheet() { return !!self.menu?.sheet; }, H };
  }
  private leave(d: Data): void { if (this.paid) return; this.cameras.main.fadeOut(220, 27, 36, 64); this.time.delayedCall(240, () => this.scene.restart(d)); }

  private finish(r: Result): void {
    const sv = readSave(store.chore('ski').state), route = r.setup.route, was = (sv.medals[route] ?? 0) as Medal, old = sv.best[route], rec = !old || r.time < old; this.bestQ = Math.max(this.bestQ, r.q); sv.runs++; sv.rival = r.setup.rival; const fresh = r.met.filter((k) => !sv.met[k]); r.met.forEach((k) => (sv.met[k] = (sv.met[k] ?? 0) + 1));
    const m = Math.max(was, r.medal) as Medal; sv.medals[route] = m; if (rec) { sv.best[route] = Math.round(r.time * 10) / 10; sv.ghost[route] = r.ghost; } store.setChoreState('ski', sv); this.card = true; this.setHint('');
    const P = this.run!.P, tt = this.tt, hh = 640, box = this.add.container(W / 2, H / 2 + 60).setDepth(1900).setAlpha(0), won = r.setup.rival === 'ghost' ? rec && !!old : r.win, T = (x: number, y: number, t: string, z: number, o = {}) => { const q = text(this, x, y, t, z, o); box.add(q); return q; };
    box.add(glassPanel(this, P, 0, 0, 640, hh)); T(0, -hh / 2 + 50, tt(`res.${won ? 'win' : 'lose'}.${r.setup.rival}`), 46, { title: true, wrap: 600 });
    const md = medal(this, 0, -166, r.medal, 0.01); box.add(md); this.tweens.add({ targets: md, scale: 2.1, duration: 520, delay: 380, ease: 'Back.easeOut', onStart: () => this.sfx('star') }); T(0, -88, tt(`medal.${r.medal}`), 28, { col: 0xffe2a0 });
    const row = (x: number, y: number, k: string, v: string, hot = false) => { T(x, y, tt(k), 21, { col: 0xb9cdf4 }); T(x, y + 33, v, 33, { col: hot ? 0xffd27a : 0xfff4e2 }); };
    row(-200, -36, 'res.time', mmss(r.time), rec); row(0, -36, 'res.best', rec && old ? tt('res.new') : mmss(Math.min(old ?? r.time, r.time)), rec && !!old); row(200, -36, 'res.flow', `${Math.round(r.rhythm * 100)}%`, r.rhythm > 0.95); row(-200, 46, 'res.shots', `${r.shots}/5`, r.shots === 5); row(0, 46, 'res.jump', r.jump ? tt('res.m', { m: Math.round(r.jump) }) : '–'); for (let i = 0; i < 3; i++) box.add(this.add.image(148 + i * 52, 78, 'star').setScale(0.7).setTint(i < starsOf(r.q) ? FOCAL.gold : 0x4a5678));
    const line = r.met.length ? r.met.map((k) => ICON[k]).join('  ') + (fresh.length ? `   ${tt('meet.new')}` : '') : tt(`next.${m}`); T(0, 146, line, 25, { col: 0xdbe8ff, wrap: 580 });
    const b = (x: number, t: string, col: number, fn: () => void, id: string) => { const g = this.add.graphics().fillStyle(col, 0.96).fillRoundedRect(-140, -42, 280, 84, 42).fillStyle(0xffffff, 0.15).fillRoundedRect(-128, -36, 256, 34, 17), c = this.add.container(x, hh / 2 - 74, [g, text(this, 0, 0, t, 32)]).setSize(280, 92).setInteractive({ useHandCursor: true }); c.on('pointerdown', () => c.setScale(0.95)).on('pointerout', () => c.setScale(1)).on('pointerup', () => { this.sfx('tap'); fn(); }); box.add(c); this.btn[id] = [W / 2 + x, H / 2 + hh / 2 - 74]; };
    b(-150, tt('again'), 0xe2703a, () => { const ghost = r.setup.rival === 'ghost', sd = ghost ? r.ghost.seed : Math.floor(Math.random() * 9000) + 1; this.leave({ q: this.bestQ, go: { ...r.setup, seed: ghost ? r.setup.seed : sd, ...(ghost ? {} : { wax: snowOf(sd, route).snow, ...snowOf(sd, route) }) } }); }, 'again'); b(150, tt('routes'), 0x35568f, () => this.leave({ q: this.bestQ }), 'routes');
    this.tweens.add({ targets: box, alpha: 1, y: H / 2, duration: 420, ease: 'Back.easeOut' }); this.sfx(won ? 'success' : 'chime', { volume: 0.6 });
  }

  /** ← steps back one screen: sheet → trails, run / result → trails, trails → pay the best run of this visit → forest. */
  protected exitToHub(): void {
    if (this.paid) { super.exitToHub(); return; }
    if (this.menu?.close()) return; if (this.run) { this.leave({ q: this.bestQ }); return; }
    if (this.bestQ > 0) { this.paid = true; this.complete({ quality: this.bestQ }); return; } super.exitToHub();
  }
}
