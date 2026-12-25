import Phaser from 'phaser';
import { audio } from '../../core/audio';
import { ChoreScene } from '../../core/ChoreScene';
import { applyCinematicLook } from '../../core/look';
import { store } from '../../core/save';
import { every } from '../../mountain';
import { everyone, NIGHTS, readSave, starsOf, UPS, type Id, type NightDef, type Save, type Up } from './data';
import { Doll } from './doll';
import { Home, noteCard, offers, result, type Card } from './home';
import { both, NOTE_COUNT } from './i18n';
import { Night, type Outcome } from './night';
import { anyNight, solve } from './sim';
import { say } from './sound';
import { buildWorld, type World } from './world';

/**
 * «ГОРНЫЙ ПРИЮТ» — a stormy night in a climbers' hut that is cut open like a doll's house (room 'mountain').
 * Files: data (guests, places, nights, save; pure) · sim (rules: warmth, wishes, noise, solver; pure) · i18n (all the words) · dollart, doll (painted people on strings) ·
 *   house (the painted hut) · world (sky, storm, layers, small flying things, speech) · night (one night) · lost (beam and bell on the slope) · home (evening, guestbook, morning card).
 * One rule for everything between people: «near» = in the same room. Evening and night share one scene; after the morning it restarts, with whatever was built.
 * URL: ?hutGo=0…6 (straight into a night) &hutAll=1 (all nights and furniture) &hutUp=bunk,sky &hutFast=1. Hook: window.__hut.
 */
let next: { best: number; sel?: number; go?: number; built?: Up } | null = null;
export default class HutScene extends ChoreScene {
  private best = 0; private paid = false; private moving = false; private night?: Night; private home?: Home; private sv!: Save; private w!: World; private from: typeof next = null; private note?: Card; private morning?: { btn: Record<string, [number, number]> }; private saved = false; private cur = 0;
  constructor() { super('hut'); }
  init(): void { const q = new URLSearchParams(location.search).get('hutGo'), g = window as unknown as { __hutGone?: 1 }; this.from = next ?? (q !== null && !g.__hutGone ? { best: 0, go: Number(q) } : null); g.__hutGone = 1; next = null; this.best = this.from?.best ?? 0; this.paid = this.moving = this.saved = false; this.night = this.home = this.note = this.morning = undefined; }

  protected build(): void {
    const q = Object.fromEntries(new URLSearchParams(location.search)), sv = (this.sv = readSave(store.chore('hut').state)), all = q.hutAll === '1'; if (all) sv.up = [...UPS]; if (q.hutUp) sv.up = UPS.filter((u) => q.hutUp.split(',').includes(u));
    const go = this.from?.go, fir = !!sv.best.eve || NIGHTS[go ?? -1]?.id === 'eve', w = (this.w = buildWorld(this, sv.up, fir)), { M } = w; w.lampLit = 0; w.dark = 0.26; w.fire = 1; let cat: Doll | undefined; audio.playMusic('mountain');
    M.ready(() => {
      (this as unknown as { hintBox: Phaser.GameObjects.Container; backPill?: Phaser.GameObjects.Container }).hintBox.setScrollFactor(0, 0, true); (this as unknown as { backPill?: Phaser.GameObjects.Container }).backPill?.setScrollFactor(0, 0, true);
      cat = new Doll(this, M, 'cat'); w.dolls.add(cat.box); cat.set('sit', 345, 742); cat.mood = 'sleep'; this.cat = cat; if (sv.best.sledge) w.back.add(w.im('sack', 478, 872, 0.42)); this.putNote(q);
      if (go !== undefined) this.begin(go, q); else { this.home = new Home(this, w, sv, this.tt, (n) => { if (NIGHTS[n]?.id === 'eve' && !fir) this.to({ best: this.best, go: n }); else this.begin(n, q); }, this.from?.sel, all); this.home.onSave = () => this.keep(); this.home.quiet = () => this.setHint(''); this.setHint(this.tt('home.hint')); const b = this.from?.built; if (b) this.reveal(b); }
    });
    every(this, (_t, dt) => { if (this.night) this.night.update(dt); else cat?.update(dt); });
    applyCinematicLook(this, { phase: 'night', grain: 0.07, vignette: 0.8 }); const self = this;
    (window as unknown as { __hut: unknown }).__hut = { get ready() { return M.done; }, get mode() { return self.morning ? 'morning' : self.night ? 'night' : self.note ? 'note' : 'home'; }, get night() { return self.night?.info; }, get home() { return self.home && !self.night ? { btn: self.home.btn, sel: self.home.sel, book: self.home.bookOpen } : undefined; }, get morning() { return self.morning; }, get who() { return self.night ? everyone(self.night.def) : []; }, w, plan: (who: Id[], extra = 1) => solve(who, sv.up, extra)?.at, spot: (x: number, y: number) => [w.hx(x), w.hy(y)] };
  }
  private cat?: Doll;
  private keep(): void { store.setChoreState('hut', this.sv); }
  /** a page from the keeper before you, one for every new night */
  private putNote(q: Record<string, string>): void { const i = Math.min(this.sv.n, NOTE_COUNT - 1), { w } = this, im = w.im('note', 472, 690, 0.62); w.back.add(im); const tw = this.tweens.add({ targets: im, scale: 0.7, angle: 5, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }); void q; const z = this.add.zone(w.hx(472), w.hy(690), 92, 92).setInteractive().setDepth(1300); z.on('pointerup', () => { if (this.night || this.note || this.home?.card) return; tw.stop(); im.setScale(0.55).setAngle(0); this.setHint(''); this.note = noteCard(this, this.tt, i, () => { this.note = undefined; }); }); if (this.from?.go === undefined && this.sv.n < NOTE_COUNT) this.time.delayedCall(3400, () => { if (!this.night && !this.note && !this.home?.card && tw.isPlaying()) this.setHint(this.tt('h.note')); }); }
  private reveal(u: Up): void { const at: Record<Up, [number, number]> = { bunk: [592, 520], plaid: [110, 725], pot: [545, 830], stove2: [306, 1030], sky: [250, 170], phone: [545, 766], lamp: [336, 130] }, [x, y] = at[u]; this.time.delayedCall(500, () => { audio.play('magic', { volume: 0.5 }); for (let i = 0; i < 22; i++) this.w.fx('spark', x + (Math.random() - 0.5) * 130, y + (Math.random() - 0.5) * 110, { vy: -30 - Math.random() * 50, vx: (Math.random() - 0.5) * 60, life: 1 + Math.random(), s0: 0.8, s1: 0.1, tint: 0xffd870, spin: 140 }); this.setHint(this.tt('u.' + u) + '. ' + this.tt(`u.${u}.d`)); }); }
  private begin(n: number, q: Record<string, string>): void {
    const { sv, w } = this, def: NightDef = NIGHTS[n] ? withGuest(NIGHTS[n], sv.inv, sv.up) : anyNight(sv.met, sv.up, sv.inv, Math.random); this.cur = n; this.setHint(''); audio.stopMusic(); say('flare', 0.5, 1.4); w.dark = 0;
    this.night = new Night(this, w, def, { tt: this.tt, hint: (t) => this.setHint(t), done: (o) => this.finish(o, def), fast: q.hutFast === '1', save: sv }, this.cat!); this.night.start(this.rows.top);
  }
  private finish(o: Outcome, def: NightDef): void {
    if (this.saved) return; this.saved = true; const { sv } = this, k = starsOf(o.quality); this.best = Math.max(this.best, o.quality); const newNight = this.cur >= sv.n || def.id === 'any', fresh = !sv.best[def.id]; if (newNight) sv.n = Math.max(sv.n, this.cur) + 1;
    const lines = o.slept.map((id) => both(`g.${id}.book${Math.min(2, sv.met[id] ?? 0)}`)); if (lines.length) sv.mountain.book = [...sv.mountain.book, ...Phaser.Utils.Array.Shuffle(lines).slice(0, 2)].slice(-12); sv.mountain.guests = Math.min(6, Math.max(1, o.slept.length)); for (const id of o.all) sv.met[id] = (sv.met[id] ?? 0) + 1; sv.sec = [...new Set([...sv.sec, ...o.secrets])]; sv.best[def.id] = Math.max(sv.best[def.id] ?? 0, k); if (sv.inv && o.all.includes(sv.inv)) sv.inv = null; this.keep();
    const build = newNight ? offers(sv) : [], extra = fresh && def.id === 'eve' ? this.tt('r.fir') : fresh && def.id === 'sledge' ? this.tt('r.gift') : null; this.setHint(''); this.morning = result(this, this.w, this.tt, sv, o, extra, build, (u, again) => { if (u) { sv.up = UPS.filter((x) => x === u || sv.up.includes(x)); this.keep(); } this.to({ best: this.best, built: u ?? undefined, ...(again ? { go: Math.min(sv.n, NIGHTS.length) } : {}) }); });
  }
  /** evening ⇄ next evening: a restart, so that new furniture is painted into the house */
  private to(n: NonNullable<typeof next>): void { if (this.moving || this.paid) return; this.moving = true; this.night?.stop(); const c = this.cameras.main; c.resetFX(); c.fadeOut(260, 27, 36, 64); this.time.delayedCall(290, () => { next = n; this.scene.restart(); }); }
  /** ← : card → evening; night → evening; evening → pay the best night of this visit → mountain */
  protected exitToHub(): void { if (this.paid) { super.exitToHub(); return; } if (this.moving) return; if (this.note) { this.note.close(); return; } if (this.home && !this.night && this.home.close()) return; if (this.night) { this.to({ best: this.best, sel: this.morning ? undefined : this.cur }); return; } if (this.best > 0) { this.paid = true; this.complete({ quality: this.best }, this.sv); return; } super.exitToHub(); }
}
/** a told night with the guest invited by telephone: he knocks last (before the feast), if the night can still be solved with him */
function withGuest(n: NightDef, inv: Id | null, up: readonly Up[]): NightDef {
  if (!inv || everyone(n).includes(inv) || !solve([...everyone(n), inv], up)) return n;
  const steps = [...n.steps], at = steps.findIndex((q) => q.k === 'feast'); steps.splice(at < 0 ? steps.length : at, 0, { k: 'come', who: [inv] }); return { ...n, steps };
}
