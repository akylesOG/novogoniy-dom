import Phaser from 'phaser';
import { audio } from '../../core/audio';
import { FONT_UI, W } from '../../core/style';
import { iceButton } from '../../mountain';
import { FLOOR, guest, roomAt, SECRETS, spotOf, type GuestDef, type Id, type NightDef, type Room, type Save, type Spot, type Wish } from './data';
import { Doll, dollTex } from './doll';
import { Lost } from './lost';
import { feels, heat, mates, moved, newHouse, noisy, roomOf, spots, unmet, wishOk, type House } from './sim';
import { LULLABY, say } from './sound';
import { Talk, type World } from './world';

type Img = Phaser.GameObjects.Image; type Box = Phaser.GameObjects.Container;
interface G { /** the bubble pops when he stops being comfy */ pop: number; id: Id; def: GuestDef; doll: Doll; spot: string | null; /** where on the floor he waits when he has no place */ wait: number; snow: number; wet: number; T: number; calm: number; bad: number; tick: number; chip: Box; icons: Img[]; oks: Img[]; bg: Phaser.GameObjects.Graphics; push: boolean; asleep: boolean; loved: boolean; gone: boolean; plaid?: Img; sat: number }
export interface Outcome { slept: Id[]; all: Id[]; secrets: string[]; quality: number }
export interface NightEnv { tt: (k: string, v?: Record<string, string | number>) => string; hint: (t: string) => void; done: (o: Outcome) => void; fast: boolean; save: Save }
type Mode = 'calm' | 'knock' | 'wind' | 'lost' | 'door' | 'feast' | 'lamp' | 'silence' | 'dawn' | 'over';
const MAT = [634, 594, 556, 520], HEAT = [0x5a8cff, 0xa6d0ff, 0xffc050, 0xff7430], buzz = (ms: number): void => { try { navigator.vibrate?.(ms); } catch { /* not here */ } };

/** One night in the hut: who knocks, what the storm does, and everybody's life in between. */
export class Night {
  readonly h: House; readonly gs: G[] = []; mode: Mode = 'calm'; step = -1; readonly talk: Talk; private cat!: Doll; private catSpot: string | null = null; private catT = 0; private calmT = 0; private pads: Record<string, Img> = {}; private t = 0; private soups: number; private plaids: number; private readonly maxPlaid: number; private bowls: Img[] = []; private folds: Img[] = [];
  held: G | null = null; private heldCat = false; private grab: { g: G | null; x: number; y: number; t: number } | null = null; private item: { k: 'log' | 'soup' | 'plaid'; im: Img } | null = null; private shut: { x: number; k: number } | null = null; private px = 0; private py = 0; private lastVx = 0; private shakes = 0; private over: string | null = null; private queue: Id[] = []; private knockT = 0; private doorT = 0; private pushT = 0; private lampBtn?: Phaser.GameObjects.Container; private count!: Phaser.GameObjects.Text; private countBox!: Box; private readonly secrets: string[] = []; private secT = 0; private secId = ''; private evT = 0; private windT = 0; private fireT = 0; private noteI = 0; private noteT = 0; private lost?: Lost; private leaving = 0; private leaveT = 0; private told = new Set<string>(); private scarfDone = false; private goatT = 0; private feastT = 0; private slept: Id[] = []; private hintT = 0; private stopped = false; private askLog = 0;
  btn: Record<string, [number, number]> = {};
  constructor(readonly s: Phaser.Scene, readonly w: World, readonly def: NightDef, readonly env: NightEnv, cat: Doll) {
    this.h = newHouse(env.save.up); this.talk = new Talk(s); this.cat = cat; this.soups = env.save.up.includes('pot') ? 5 : 3; this.plaids = this.maxPlaid = env.save.up.includes('plaid') ? 4 : 2;
    for (const q of spots(this.h.up)) { const p = w.im('pad', q.x, q.y + (q.kind === 'sit' ? 3 : 0), 1).setAlpha(0).setBlendMode(Phaser.BlendModes.ADD); this.pads[q.id] = p; w.pads.add(p); }
    for (let i = 0; i < this.soups; i++) { const b = w.im('bowl', 522 + (i % 3) * 23, 893 - Math.floor(i / 3) * 17, 0.3); w.back.add(b); this.bowls.push(b); } for (let i = 0; i < this.maxPlaid; i++) { const f = w.im('fold', 78 + (i % 2) * 62, 731 - Math.floor(i / 2) * 25, 0.48); w.back.add(f); this.folds.push(f); }
    const g = s.add.graphics().fillStyle(0x1d2333, 0.6).fillRoundedRect(-66, -34, 132, 68, 34); this.count = s.add.text(14, 0, '0', { fontFamily: FONT_UI, fontSize: '32px', fontStyle: 'bold', color: '#ffffff' }).setOrigin(0.5); this.countBox = s.add.container(W - 100, 0, [g, w.im('w.heart', -38, 0, 0.5), this.count]).setDepth(2000).setScrollFactor(0, 0, true).setAlpha(0).setBlendMode(Phaser.BlendModes.NORMAL);
  }
  start(top: number): void { this.countBox.y = top + 38; this.w.lampLit = 1; this.s.input.on('pointerdown', this.down, this); this.s.input.on('pointermove', this.move, this); this.s.input.on('pointerup', this.up, this); this.s.input.on('pointerupoutside', this.up, this); for (const st of this.def.steps) if ('who' in st) for (const id of st.who) this.w.M.job(() => { if (!this.stopped) dollTex(this.s, this.w.M, id); }); this.calmT = -0.6; this.catTo(this.warmest()); }
  stop(): void { this.stopped = true; this.s.input.off('pointerdown', this.down, this); this.s.input.off('pointermove', this.move, this); this.s.input.off('pointerup', this.up, this); this.s.input.off('pointerupoutside', this.up, this); }

  // ───────────── people ─────────────
  private add(id: Id, i: number): G {
    const { s, w } = this, d = new Doll(s, w.M, id), def = guest(id), bg = s.add.graphics(), icons = def.wish.map((q) => w.im('w.' + q, 0, 0, 0.5)), oks = def.wish.map(() => w.im('ok', 0, 0, 0.42)), n = icons.length; bg.fillStyle(0x140c28, 0.3).fillRoundedRect(-n * 23 - 5, -22, n * 46 + 10, 50, 20).fillStyle(0xfff6e4, 1).fillRoundedRect(-n * 23 - 5, -25, n * 46 + 10, 50, 20).fillTriangle(-9, 24, 9, 24, 0, 36); icons.forEach((q, k) => q.setPosition((k - (n - 1) / 2) * 44, 0)); oks.forEach((q, k) => q.setPosition((k - (n - 1) / 2) * 44 + 15, 14));
    const chip = s.add.container(0, 0, [bg, ...icons, ...oks]).setBlendMode(Phaser.BlendModes.NORMAL).setAlpha(0); w.fxl.add(chip); w.dolls.add(d.box); const g: G = { pop: 0, id, def, doll: d, spot: null, wait: this.mat(), snow: 0.25, wet: 0, T: 0.4, calm: 0, bad: 0, tick: Math.random() * 2, chip, icons, oks, bg, push: false, asleep: false, loved: false, gone: false, sat: 0 }; d.set('stand', 690, 900); d.box.setAlpha(0); s.tweens.add({ targets: d.box, alpha: 1, duration: 220 }); d.walkIn = true; d.go('stand', g.wait, FLOOR.hall, 520 + i * 90, 26, () => { d.walkIn = false; }); this.gs.push(g); return g;
  }
  /** a free place on the doormat */
  private mat(but?: G): number { return MAT.find((x) => !this.gs.some((q) => q !== but && !q.gone && !q.spot && q.wait === x)) ?? MAT[3]; }
  private g(id: Id): G | undefined { return this.gs.find((q) => q.id === id && !q.gone); }
  mouth = (g: { doll: Doll }): [number, number] => [this.w.hx(g.doll.x), this.w.hy(g.doll.y - 62 * g.doll.z)];
  private speak(g: G, key: string, now = false, ms?: number): void { this.talk.say(this.env.tt(key), () => this.mouth(g), { now, ms, go: () => this.voice(g) }); }
  private voice(g: G, v = 0.5): void { if (g.id === 'dog') say('woof', v); else if (g.id === 'goat') say('baa', v); else say('voice', v, g.def.voice); }
  private name(g: G): string { return this.env.tt('g.' + g.id); }
  wishText(id: Id, w: readonly Wish[]): string { void id; return w.map((q) => this.env.tt(q.startsWith('not:') ? 'w.not' : 'w.' + q)).join(', '); }
  /** put a guest on a place; whoever is there flies out to the place he came from */
  place(g: G, id: string): void {
    const q = spotOf(id), o = this.gs.find((x) => x !== g && x.spot === id && !x.gone), from = g.spot; g.spot = id; g.push = false; this.h.at[g.id] = id; this.wake(g); this.sit(g, q, 240, 26);
    if (o) { o.spot = from; if (from) { this.h.at[o.id] = from; this.wake(o); this.sit(o, spotOf(from), 560, 150); } else { delete this.h.at[o.id]; o.wait = this.mat(o); this.wake(o); o.doll.go('stand', o.wait, FLOOR.hall, 620, 170); this.w.dolls.add(o.doll.box); } say('yoink', 0.4, 1.3); this.speak(o, ['x.kick', 'x.kick1', 'x.kick2'][Math.floor(Math.random() * 3)], true, 1200); if (this.h.lap === o.id) this.catOff(); }
    if (this.catSpot === id) this.catOff(); if (this.h.lap === g.id) this.h.cat = q.room; this.calmT = 0; g.sat = 0;
  }
  private wake(g: G): void { g.asleep = false; g.calm = 0; g.loved = false; }
  private sit(g: G, q: Spot, ms: number, arc: number): void { const d = g.doll; d.flip = q.dir; d.go(q.kind, q.x, q.y, ms, arc, () => { this.w.dolls.add(d.box); say('plop', 0.5, 0.8 + Math.random() * 0.4); buzz(8); this.w.puff(q.x, q.y, 5, q.room === 'cellar' || q.id === 'hay' ? 0xf0d080 : 0xfff0e0, 60, 0.35); const f = feels(this.h, g.id, q); if (f >= 3 && !g.def.wish.includes('cool')) this.steam(d.x, d.y, 3); }); this.w.dolls.add(d.box); }
  private steam(x: number, y: number, n: number): void { for (let i = 0; i < n; i++) this.w.fx('dot', x + (Math.random() - 0.5) * 40, y, { vy: -40 - Math.random() * 30, life: 1.5, s0: 0.5, s1: 1.5, a: 0.3, sway: 8, tint: 0xffffff }); say('steam', 0.4); }
  private floorDrop(g: G, x: number, y: number): void { const r = roomAt(y), fx = Phaser.Math.Clamp(x, r === 'attic' ? 130 : 70, r === 'attic' ? 590 : 650), back = g.spot; g.doll.go('stand', fx, FLOOR[r], 260, 0, () => { say('plop', 0.6, 0.6); g.doll.land(1.6); this.w.puff(fx, FLOOR[r], 6, 0xffffff, 70, 0.3); this.s.time.delayedCall(420, () => { if (this.held === g || g.gone || g.spot !== back || g.push) return; if (back) this.sit(g, spotOf(back), 520, 90); else { g.doll.go('stand', g.wait, FLOOR.hall, 520, 80); } }); }); this.w.dolls.add(g.doll.box); }

  // ───────────── the cat, who runs the place ─────────────
  private warmest(): string { const f = spots(this.h.up).filter((q) => !Object.values(this.h.at).includes(q.id)); return (f.sort((a, b) => heat(this.h, b) - heat(this.h, a) + (Math.random() - 0.5) * 0.4)[0] ?? spotOf('chair')).id; }
  private catTo(id: string): void { const q = spotOf(id), taken = Object.values(this.h.at).includes(id); this.catSpot = taken ? null : id; this.h.lap = null; this.h.cat = q.room; this.cat.go('sit', taken ? 470 : q.x + (q.kind === 'lie' ? 26 : 0), taken ? FLOOR[q.room] - 4 : q.y, 520, 80, () => { this.w.dolls.add(this.cat.box); }); this.w.top.add(this.cat.box); this.catT = 14 + Math.random() * 8; }
  private catOff(): void { say('meow', 0.4, 1 + Math.random() * 0.3); this.h.lap = null; this.cat.mood = 'grump'; this.catTo(this.warmest()); }
  private catLap(g: G): void { this.catSpot = null; this.h.lap = g.id; this.h.cat = roomOf(this.h, g.id); const lie = spotOf(g.spot!).kind === 'lie'; this.cat.go('sit', g.doll.x + (lie ? 62 * g.doll.flip : 3), g.doll.y + (lie ? 0 : 46), 260, 30, () => { this.cat.mood = 'happy'; say('purr', 0.7); this.w.fx('hut:w.heart', this.cat.x, this.cat.y - 50, { vy: -50, life: 1.1, s0: 0.3, s1: 0.45 }); }); this.w.top.add(this.cat.box); this.wake(g); }

  // ───────────── finger ─────────────
  private near(x: number, y: number, r: number, but?: G): G | null { let b: G | null = null, m = r; for (const g of this.gs) { if (g.gone || g === but || g.doll.flying) continue; const a = (g.doll.angle * Math.PI) / 180, k = g.doll.pose === 'lie' ? 6 : 2, d = Math.hypot(x - (g.doll.x - Math.sin(a) * k), (y - (g.doll.y + Math.cos(a) * k)) * 0.85); if (d < m) { m = d; b = g; } } return b; }
  private down(p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]): void {
    if (this.lost || over?.length || this.held || this.item) return; const x = (this.px = this.w.ux(p.worldX)), y = (this.py = this.w.uy(p.worldY)), M = this.mode; if (M === 'dawn') { this.leaveT = Math.min(this.leaveT, 0.05); this.talk.skip(); return; } if (M === 'silence' || M === 'over') return;
    if (M === 'wind' && Math.hypot(x - 420, y - 465) < 120) { this.shut = { x, k: this.w.shut }; say('creak', 0.7); return; }
    if (M === 'knock' && x > 560 && y > 690 && y < 930) { this.openDoor(); return; }
    const g = this.near(x, y, 64); if (Math.hypot(x - this.cat.x, y - this.cat.y - 14) < (g ? 26 : 58)) { this.heldCat = true; this.cat.hold(); this.cat.mood = 'grump'; this.h.lap = null; this.h.cat = null; this.catSpot = null; this.w.top.add(this.cat.box); say('meow', 0.5); this.move(p); return; }
    if (g) { this.grab = { g, x, y, t: this.t }; return; }
    if (x > 520 && x < 690 && y > 1000) { this.take('log', x, y); return; }
    if (x > 500 && x < 590 && y > 780 && y < 912) { if (this.soups > 0) this.take('soup', x, y); else { this.tell(this.env.tt('h.nosoup'), true); say('latch', 0.3); } return; }
    if (x > 30 && x < 190 && y > 680 && y < 768) { if (this.plaids > 0) this.take('plaid', x, y); else this.callPlaids(); return; }
    if (this.mode === 'lamp' && Math.hypot(x - 548, y - 690) < 60) this.goodnight();
    if (y > 756 && y < 900 && x > 250 && x < 500) { say('crackle', 1); this.w.puff(380, 850, 6, 0xffb040, 120, 0.25); }
  }
  private take(k: 'log' | 'soup' | 'plaid', x: number, y: number): void { const im = this.w.im(k === 'soup' ? 'bowl' : k === 'plaid' ? 'fold' : 'log', x, y - 60, 0.62); this.w.top.add(im); this.item = { k, im }; say(k === 'log' ? 'latch' : 'plop', 0.4, 1.4); buzz(6); if (k === 'soup') this.soups--; if (k === 'plaid') this.plaids--; }
  private callPlaids(): void { const spare = (g: G) => { if (!this.h.blanket.has(g.id) || !g.spot) return false; this.h.blanket.delete(g.id); const ok = !unmet(this.h, g.id).includes('warm'); this.h.blanket.add(g.id); return ok; }, some = this.gs.some(spare), back = this.gs.filter((g) => this.h.blanket.has(g.id) && (!some || spare(g))); for (const g of back) if (this.h.blanket.delete(g.id)) { g.doll.cover = false; g.plaid?.destroy(); g.plaid = undefined; this.wake(g); g.doll.poke(); const f = this.w.im('fold', g.doll.x, g.doll.y + 20, 0.5); this.w.top.add(f); this.s.tweens.add({ targets: f, x: 110, y: 731, angle: 360, duration: 620, ease: 'Sine.easeInOut', onComplete: () => { f.destroy(); this.plaids++; say('plop', 0.4, 1.2); } }); } say('yoink', 0.5); }
  private move(p: Phaser.Input.Pointer): void {
    const x = (this.px = this.w.ux(p.worldX)), y = (this.py = this.w.uy(p.worldY)); if (this.shut) { return; }
    const g = this.grab?.g; if (this.grab && g) { const d = Math.hypot(x - this.grab.x, y - this.grab.y), cosy = g.spot && spotOf(g.spot).kind === 'lie', lim = cosy ? 54 : 15; g.doll.pull = Math.min(1, d / lim) * (cosy ? 1 : 0.3); if (cosy && Math.random() < 0.18) say('stretch', 0.35, 0.8 + d / 90); if (d > lim) this.lift(g); }
    if (this.held) { this.held.doll.tx = Phaser.Math.Clamp(x, 26, 694); this.held.doll.ty = Math.max(-20, y - 112); } if (this.heldCat) { this.cat.tx = x; this.cat.ty = y - 100; } if (this.item) this.item.im.setPosition(x, y - 62);
  }
  private lift(g: G): void { this.grab = null; this.held = g; g.doll.pull = 0; g.push = false; const cosy = g.asleep; this.wake(g); if (this.h.lap === g.id) this.catOff(); g.doll.hold(); g.doll.kick = 1; this.w.top.add(g.doll.box); say('yoink', 0.7, g.def.voice > 1.2 ? 1.25 : 0.9); buzz(12); if (cosy && Math.random() < 0.6) this.speak(g, Math.random() < 0.5 ? 'x.kick1' : 'x.kick2', true, 1000); this.tell(this.env.tt('w.want', { name: this.name(g), list: this.wishText(g.id, g.def.wish) }), true); this.shakes = 0; this.move({ worldX: this.w.hx(this.px), worldY: this.w.hy(this.py) } as Phaser.Input.Pointer); }
  /** the place the held one would land on */
  private target(): string | null { const d = this.held?.doll ?? this.cat, x = d.x, y = d.y + 34; let b: string | null = null, m = 104; for (const q of spots(this.h.up)) { const k = Math.hypot((x - q.x) * 0.8, y - (q.y - (q.kind === 'lie' ? 22 : 30))); if (k < m) { m = k; b = q.id; } } return b; }
  private up(): void {
    if (this.shut) { this.shut = null; return; }
    if (this.grab?.g) { const g = this.grab.g; g.doll.pull = 0; g.doll.poke(); this.grab = null; this.wake(g); this.voice(g, 0.45); const u = unmet(this.h, g.id); this.tell(g.spot && !u.length ? this.env.tt('w.fine', { name: this.name(g) }) : this.env.tt('w.want', { name: this.name(g), list: this.wishText(g.id, u.length ? u : g.def.wish) }), true); return; } this.grab = null;
    if (this.heldCat) { const g = this.near(this.cat.x, this.cat.y + 20, 86), t = this.target(); this.heldCat = false; if (g?.spot) this.catLap(g); else this.catTo(t ?? this.warmest()); return; }
    if (this.item) { const { k, im } = this.item, x = im.x, y = im.y; this.item = null; let ok = false; if (k === 'log') { if (x > 230 && x < 520 && y > 660 && y < 930) { if (this.h.logs < 3) { ok = true; this.h.logs++; this.s.tweens.add({ targets: im, x: 380, y: 868, scale: 0.35, duration: 200, onComplete: () => { im.destroy(); say('flare', 0.9); buzz(10); this.w.puff(380, 850, 14, 0xffb040, 190, 0.3); this.calmT = Math.min(this.calmT, 0); } }); } else this.tell(this.env.tt('h.full'), true); } } else { const g = this.near(x, y + 20, 92); if (g && !(k === 'soup' ? this.h.soup : this.h.blanket).has(g.id)) { ok = true; im.destroy(); this.give(g, k); } }
      if (!ok) { if (k === 'soup') this.soups++; if (k === 'plaid') this.plaids++; this.s.tweens.add({ targets: im, x: k === 'log' ? 610 : k === 'soup' ? 545 : 110, y: k === 'log' ? 1060 : k === 'soup' ? 830 : 730, alpha: 0, duration: 240, onComplete: () => im.destroy() }); } return; }
    const g = this.held; if (!g) return; const t = this.target(); this.held = null; g.doll.kick = 0; if (g.doll.caked < 0.3) g.snow = 0; const x = g.doll.x, y = g.doll.y + 60;
    if (this.mode === 'door' && x > 490 && roomAt(y - 30) === 'hall') { this.toDoor(g); return; } if (t) this.place(g, t); else this.floorDrop(g, x, y);
  }
  private give(g: G, k: 'soup' | 'plaid'): void { this.calmT = 0; if (k === 'soup') { this.h.soup.add(g.id); g.doll.eat = 2.2; say('munch', 0.5, 0.7); this.steam(g.doll.x, g.doll.y - 40, 4); this.speak(g, 'x.soup'); g.T += 0.6; } else { this.h.blanket.add(g.id); this.wake(g); g.doll.poke(); say('snow', 0.5, 0.5); if (g.spot && spotOf(g.spot).kind === 'lie') g.plaid = undefined; g.doll.cover = true; } }

  // ───────────── the night goes on ─────────────
  private next(): void {
    this.step++; const q = this.def.steps[this.step]; this.calmT = 0; if (!q) { this.mode = 'lamp'; this.tell(this.env.tt('h.lamp')); return; }
    if (this.step > 1 && q.k !== 'feast') { const was = this.h.logs; if (q.k !== 'come' || this.step % 2) this.h.logs = Math.max(1, this.h.logs - 1); if (this.h.logs === 1 && was > 1) this.askLog = 2.2; }
    this.w.storm = Math.min(1, [0.1, 0.18, 0.3, 0.65, 0.8, 0.95, 1, 1][Math.min(7, this.step)]);
    if (q.k === 'come') { this.queue = [...q.who]; this.mode = 'knock'; this.knockT = 0; this.tell(this.env.tt('h.knock')); }
    else if (q.k === 'wind') { this.mode = 'wind'; this.evT = 0; this.w.M.gust(-1, 1); this.w.storm = 0.8; this.h.shutter = true; say('bang', 1); buzz(30); this.w.swing += 60; for (const g of this.gs) { g.doll.land(1.2); if (g.spot && spotOf(g.spot).room === 'up') this.wake(g); } this.tell(this.env.tt('h.wind')); }
    else if (q.k === 'lost') { this.queue = [...q.who]; this.mode = 'lost'; this.tell(this.env.tt('h.lost')); this.s.time.delayedCall(this.env.fast ? 300 : 1500, () => { if (this.stopped) return; this.lost = new Lost(this.s, this.w, q.who, { ...this.env, hint: (t: string) => this.tell(t) }, () => { this.lost = undefined; this.mode = 'knock'; this.openDoor(true); }, this.h.up.includes('lamp') ? 0.25 : 0.165); }); }
    else if (q.k === 'door') { this.mode = 'door'; this.pushT = 0; this.evT = 0; this.w.M.gust(-1, 1.2); say('bang', 1, 0.8); buzz(40); this.h.door = true; this.w.doorOpen = 1; this.w.swing += 90; this.gs.forEach((g) => { g.doll.land(1.4); }); this.tell(this.env.tt('h.door')); }
    else { this.mode = 'feast'; this.feastT = 0; this.tell(this.env.tt('h.feast')); }
  }
  private openDoor(caked = false): void {
    this.mode = 'calm'; this.calmT = -1; this.w.doorOpen = 1; this.doorT = 1.5; this.h.door = true; say('creak', 0.8); this.w.M.gust(-1, 0.6 + this.w.storm * 0.4); for (let i = 0; i < 16; i++) this.w.fx('dot', 630, 780 + Math.random() * 110, { vx: -90 - Math.random() * 230, vy: 20 + Math.random() * 60, life: 0.9, s0: 0.2 + Math.random() * 0.3, s1: 0.1, tint: 0xeaf4ff });
    this.queue.forEach((id, i) => this.s.time.delayedCall(180 + i * 420, () => { if (this.stopped) return; const g = this.add(id, this.gs.filter((q) => !q.spot && !q.gone).length); g.snow = g.doll.caked = caked ? 1 : this.step === 0 ? 0.2 : 0.5; g.wet = caked ? 1 : 0.4; if (id === 'moroz') { g.wet = g.snow = g.doll.caked = 0; audio.play('jingle', { volume: 0.6 }); } this.speak(g, `g.${id}.in${Math.min(2, this.env.save.met[id] ?? 0)}`); })); this.queue = [];
    this.s.time.delayedCall(1500, () => { if (!this.stopped && !this.held) this.tell(this.env.tt(caked ? 'h.shake' : 'h.take')); });
  }
  private toDoor(g: G): void { g.push = true; const n = this.gs.filter((q) => q.push && q !== g).length; g.doll.go('push', 594 - n * 46, FLOOR.hall, 220, 20); this.w.dolls.add(g.doll.box); say('plop', 0.5); this.speak(g, 'x.push', true, 900); const arm = this.gs.filter((q) => q.push).reduce((a, q) => a + q.def.arm, 0); if (arm < 2) this.tell(this.env.tt('h.door2')); }
  /** lamp out: the night is what it is now */
  goodnight(): void {
    if (this.mode !== 'lamp') return; this.mode = 'silence'; this.evT = 0; this.noteI = 0; this.noteT = 1; this.lampBtn?.destroy(); this.lampBtn = undefined; delete this.btn.lamp; say('latch', 0.6); this.w.lampLit = 0; this.w.dark = 0.6; this.w.storm = 0; this.tell(this.env.tt('h.silence')); this.slept = this.gs.filter((g) => !g.gone && g.spot && !unmet(this.h, g.id).length).map((g) => g.id); this.talk.clear(); if (!this.h.lap && !(this.h.at.olya && roomOf(this.h, 'olya') === this.h.cat)) { const g = this.gs.find((q) => q.spot && !this.slept.includes(q.id)) ?? this.gs[Math.floor(Math.random() * this.gs.length)]; if (g?.spot) this.catLap(g); }
  }
  private dawn(): void { this.mode = 'dawn'; this.w.dark = 0; this.w.dawn = 1; this.w.lampLit = 1; this.leaving = -1; this.leaveT = this.env.fast ? 0.4 : 2; this.tell(this.env.tt('h.dawn')); audio.play('chime', { volume: 0.4 }); for (const g of this.gs) { this.wake(g); } }
  private farewell(): void {
    this.leaving++; const g = this.gs[this.leaving]; if (!g) { this.mode = 'over'; this.w.doorOpen = 0; this.stop(); this.s.tweens.add({ targets: this.countBox, alpha: 0, duration: 300 }); const all = this.gs.map((q) => q.id); this.s.time.delayedCall(500, () => this.env.done({ slept: this.slept, all, secrets: this.secrets, quality: all.length ? (this.slept.length + (all.length - this.slept.length) * 0.35) / all.length : 1 })); return; }
    this.w.doorOpen = 1; const ok = this.slept.includes(g.id); if (this.h.lap === g.id) this.catOff(); if (g.spot) delete this.h.at[g.id]; g.spot = null; g.doll.cover = false; g.doll.mood = ok ? 'happy' : 'grump'; g.doll.shiver = 0; g.doll.ears = false; this.w.top.add(g.doll.box); say('plop', 0.4); g.doll.go('stand', 560, FLOOR.hall, 480, 110, () => { if (ok) g.doll.joy = 0.7; this.speak(g, ok ? `g.${g.id}.book${Math.min(2, this.env.save.met[g.id] ?? 0)}` : `g.${g.id}.bad`, true, this.env.fast ? 200 : undefined); if (ok) for (let i = 0; i < 3; i++) this.w.fx('hut:w.heart', g.doll.x + i * 14 - 14, g.doll.y - 60, { vy: -60 - i * 20, life: 1.3, s0: 0.25, s1: 0.4, sway: 6 }); }); this.leaveT = this.env.fast ? 0.7 : 2.7;
    const prev = this.gs[this.leaving - 1]; if (prev) this.out(prev);
  }
  private out(g: G): void { g.gone = true; g.chip.setVisible(false); g.doll.walkIn = true; g.doll.go('stand', 640, FLOOR.hall - 6, 300, 20); this.s.tweens.add({ targets: g.doll.box, alpha: 0, delay: 220, duration: 220 }); }

  /** one hint at a time: a new one waits until the last was readable (~3 s), unless the player's own action asked for it */
  private lastOk = 0; private hintUntil = 0; private hintNext: string | null = null;
  private tell(t: string, now = false): void { if (!t) { this.hintUntil = 0; if (this.hintNext === null) this.env.hint(''); return; } if (!now && this.t < this.hintUntil) { this.hintNext = t; return; } this.hintNext = null; this.env.hint(t); this.hintUntil = this.t + 3.2; }
  // ───────────── every frame ─────────────
  update(dt: number): void {
    if (this.stopped && this.mode !== 'over') return; this.t += dt; if (this.hintNext !== null && this.t >= this.hintUntil) { const n = this.hintNext; this.hintNext = null; this.tell(n); } const { h, w, gs } = this; this.talk.update(dt); this.lost?.update(dt);
    w.fire = this.mode === 'over' ? 1 : h.logs; this.windT -= dt; if (this.windT < 0) { this.windT = 2.5; if (w.storm > 0.05) say('wind', 0.25 + w.storm * 0.6, 0.8 + w.storm * 0.4); } this.fireT -= dt; if (this.fireT < 0) { this.fireT = 1.5; say('crackle', 0.2 + h.logs * 0.14); }
    if (this.doorT > 0 && this.mode !== 'door') { this.doorT -= dt; if (this.doorT <= 0) { w.doorOpen = 0; h.door = false; say('bang', 0.4, 1.2); } }
    for (const r of ['attic', 'up', 'hall', 'cellar'] as Room[]) { const q = spots(h.up).filter((x) => x.room === r), a = q.reduce((n, x) => n + heat(h, x), 0) / q.length; w.cold[r] = this.mode === 'dawn' || this.mode === 'over' ? 0 : Phaser.Math.Clamp(0.3 - a * 0.14, 0, 0.3) + ((r === 'up' && h.shutter) || (r === 'hall' && h.door) ? 0.12 : 0); }
    this.held && this.carry(dt); this.showPads(); for (const g of gs) if (!g.gone) this.life(g, dt); for (const id in w.quilts) w.quilts[id].setData('on', gs.some((g) => g.spot === id && !g.gone && g !== this.held && !g.push && !g.doll.flying)); this.catLife(dt); this.stock(dt); if (this.lost) return;
    if (this.mode !== 'dawn' && this.mode !== 'silence' && this.mode !== 'over') { this.chains(dt); this.tellSecrets(dt); }
    const all = gs.filter((g) => !g.gone), waiting = all.some((g) => !g.spot), ok = all.filter((g) => g.spot && !unmet(h, g.id).length).length; this.count.setText(`${ok}/${all.length}`); if (ok < this.lastOk && !this.held && !this.lost) { this.count.setColor('#ff8a7a'); this.s.tweens.killTweensOf(this.countBox); this.countBox.x = W - 100; this.s.tweens.add({ targets: this.countBox, x: W - 92, duration: 60, yoyo: true, repeat: 3, onComplete: () => this.count.setColor('#ffffff') }); } this.lastOk = ok; this.countBox.setAlpha(all.length && this.mode !== 'dawn' && this.mode !== 'over' ? 1 : 0);
    if (this.askLog > 0 && !waiting && !this.held && (this.mode === 'calm' || this.mode === 'lamp')) { this.askLog -= dt; if (this.askLog <= 0 && h.logs === 1) this.tell(this.env.tt('h.logs')); }
    switch (this.mode) {
      case 'calm': if (waiting || this.held || this.grab || this.item || this.talk.busy) { this.calmT = Math.min(this.calmT, 0.4); break; } this.calmT += dt * (this.env.fast ? 4 : 1); if (this.calmT > (ok === all.length ? 1.6 : 7)) this.next(); break;
      case 'knock': this.knockT -= dt; if (this.knockT < 0) { this.knockT = 2.6; say('knock', 0.9); w.door.setAngle(1.4); this.s.tweens.add({ targets: w.door, angle: 0, duration: 340, ease: 'Elastic.easeOut' }); for (let i = 0; i < 3; i++) w.fx('hut:boom', 588, 790 + i * 6, { vx: -50, vy: -20 + i * 20, life: 0.5, s0: 0.4, s1: 0.8, a: 0.9 }); } this.btn.door = [w.hx(634), w.hy(815)]; break;
      case 'wind': this.shutter(dt); break;
      case 'door': this.hold(dt); break;
      case 'feast': this.feast(dt); break;
      case 'lamp': { if (!this.lampBtn && !this.talk.busy) { const y = Math.max(w.hy(-76), 268); this.lampBtn = iceButton(this.s, w.M.P, W / 2, y, this.env.tt('h.lampgo'), () => this.goodnight(), { minW: 340 }).setDepth(1450); this.btn.lamp = [W / 2, y]; } this.hintT -= dt; if (ok < all.length && this.hintT < 0) { this.hintT = 14; this.tell(this.env.tt('h.lampbad')); } break; }
      case 'silence': this.evT += dt; this.noteT -= dt; if (this.noteT < 0 && this.noteI < LULLABY.length) { this.noteT = 0.33; const n = LULLABY[this.noteI++]; if (n !== null) { say('hum', 0.55, Math.pow(2, n / 12)); if (this.noteI % 6 === 1) say('breath', 0.8, Math.pow(2, [0, -4, 3, -2][Math.floor(this.noteI / 12) % 4] / 12)); const g = all[this.noteI % all.length]; if (g) w.fx('hut:zz', g.doll.x + 6, g.doll.y - 34, { vy: -46, life: 1.6, s0: 0.35, s1: 0.75, sway: 9 }); } } if (this.evT > (this.env.fast ? 2 : 8)) this.dawn(); break;
      case 'dawn': this.leaveT -= dt; if (this.leaveT < 0) this.farewell(); break;
      default:
    }
  }
  private carry(dt: number): void {
    const g = this.held!, d = g.doll, vx = d.vx; if (Math.abs(vx) > 420 && Math.sign(vx) !== Math.sign(this.lastVx)) { this.lastVx = vx; this.shakes++; if (d.caked > 0.05 && this.shakes > 1) { d.caked = Math.max(0, d.caked - 0.24); g.wet = Math.max(0.3, g.wet - 0.16); g.snow = d.caked; say('snow', 0.9, 0.8 + Math.random() * 0.4); buzz(8); w8(this.w, d.x, d.y); for (const o of mates(this.h, roomAt(d.y + 40), g.id)) { const q = this.g(o); if (q && Math.hypot(q.doll.x - d.x, q.doll.y - d.y) < 170) { q.doll.poke(); q.asleep = false; } } if (d.caked <= 0.05) { d.caked = 0; g.wet = 0; say('good', 0.5, 1.2); this.w.puff(d.x, d.y, 10, 0xffffff, 200, 0.4); } } else if (this.shakes > 7 && this.shakes % 4 === 0) this.voice(g, 0.3); } void dt;
  }
  private showPads(): void {
    const on = !!this.held || this.heldCat, t = on ? this.target() : null; if (t !== this.over) { this.over = t; if (t) say('latch', 0.12, 2); } const taken = Object.values(this.h.at);
    for (const q of spots(this.h.up)) { const p = this.pads[q.id], a = on ? (t === q.id ? 1 : taken.includes(q.id) ? 0.18 : 0.5 + Math.sin(this.t * 4 + q.x) * 0.12) : 0; p.alpha += (a - p.alpha) * 0.25; if (on) p.setTint(HEAT[heat(this.h, q, this.held?.id)]).setScale(t === q.id ? 1.12 : 1); }
  }
  /** one guest: warmth, wishes, sleep, noise, face */
  private life(g: G, dt: number): void {
    const { h, w } = this, d = g.doll, held = this.held === g, t = held ? this.target() : null, v = held && t ? moved(h, g.id, t) : h, spot = v.at[g.id] ? spotOf(v.at[g.id]!) : null, night = this.mode === 'silence', day = this.mode === 'dawn' || this.mode === 'over';
    g.sat += dt; if (g.wet > 0.5) h.wet.add(g.id); else h.wet.delete(g.id); const s = g.spot && !held ? spotOf(g.spot) : null;
    if (s && g.wet > 0) { const f = heat(h, s, g.id); g.wet = Math.max(0, g.wet - dt * (0.04 + f * 0.05)); if (d.caked > 0) { d.caked = Math.max(0, d.caked - dt * (0.03 + f * 0.06)); if (Math.random() < dt * 5) w.fx('dot', d.x + (Math.random() - 0.5) * 34, d.y + 30, { vy: 30, g: 300, life: 0.5, s0: 0.16, s1: 0.1, tint: 0x9ad0ff }); } if (f >= 2 && Math.random() < dt * 5) w.fx('dot', d.x + (Math.random() - 0.5) * 36, d.y - 10, { vy: -38, life: 1.5, s0: 0.35, s1: 1.2, a: 0.26, sway: 7 }); }
    const F = s ? feels(h, g.id, s) : g.push || held ? 1 : 0.5; g.T += (F - g.T) * Math.min(1, dt * 1.1); const coolOne = g.def.wish.includes('cool'), bad = s ? unmet(h, g.id) : g.def.wish, fine = !!s && !bad.length;
    if (day) { d.blue = 0; d.cover = false; g.chip.setAlpha(0); if (!g.gone && d.mood === 'sleep') d.mood = 'ok'; if (g.spot) d.mood = 'ok'; d.shiver = 0; d.ears = d.fan = d.strum = false; d.update(dt); return; }
    const cold = !coolOne && g.T < (g.def.wish.includes('warm') ? 1.45 : 0.55), hot = coolOne ? g.T > 1.5 : g.T > 3.6, noise = !!s && g.def.wish.includes('quiet') && !wishOk(h, g.id, 'quiet', s);
    if (fine) { g.bad = 0; g.calm += dt; if (!g.loved && g.calm > 0.45 && !d.flying) { g.loved = true; say('good', 0.6, 0.9 + this.gs.filter((q) => q.loved).length * 0.09); for (let i = 0; i < 3; i++) w.fx('hut:w.heart', d.x + (i - 1) * 16, d.y - 56, { vy: -55 - i * 16, life: 1.1, s0: 0.28, s1: 0.42, sway: 5 }); d.joy = s!.kind === 'lie' ? 0 : 0.5; } } else { if (g.loved && s && !held && !this.lost && this.mode !== 'silence') { g.pop = 1; d.poke(); say('latch', 0.35, 0.7); } g.calm = 0; g.loved = false; g.asleep = false; g.bad += dt; }
    const busy = (g.id === 'gosha' && !night) || (g.id === 'granny' && !night && mates(h, roomOf(h, g.id), g.id).includes('timka') && this.g('timka')?.asleep === false); if (fine && g.calm > (night ? 0.3 : 2.4) && !busy) g.asleep = true;
    d.shiver = cold && !held ? 1 : 0; d.blue += ((cold ? 0.8 : 0) - d.blue) * Math.min(1, dt * 2); d.fan = hot && !held; d.ears = noise && !held; d.strum = g.id === 'gosha' && !!s && !night && !this.talk.busy; d.mood = held ? (spot && !g.def.wish.some((q) => !wishOk(v, g.id, q, spot)) ? 'happy' : 'whoa') : g.asleep ? (g.id === 'potap' ? 'snore' : 'sleep') : fine ? (d.strum ? 'sing' : 'happy') : cold ? 'cold' : hot ? 'hot' : s && g.bad > 1 ? 'grump' : 'ok';
    // sounds of life
    g.tick -= dt; if (s && !held && g.tick < 0 && !this.lost) this.habit(g, s, night);
    if (cold && s && Math.random() < dt * 1.4) w.fx('dot', d.x + 10, d.y - 24, { vx: 16, vy: -14, life: 1.1, s0: 0.25, s1: 0.8, a: 0.35 });
    // wish bubble
    const show = held || (!fine && !d.flying && !g.push && !night && (g.bad > 0.5 || !s)); g.chip.alpha += ((show ? 1 : 0) - g.chip.alpha) * Math.min(1, dt * 12); if (g.chip.alpha > 0.02) { const lie = d.pose === 'lie', cy = d.y - (held ? 104 : lie ? 66 : 92) * d.z; g.chip.setVisible(true).setPosition(Phaser.Math.Clamp(d.x + (lie ? -4 : 0), 58, 662), Math.max(w.uy(214), cy)).setScale((held ? 1.12 : 0.74) * (1 + g.pop * 0.5)); g.pop = Math.max(0, g.pop - dt * 1.6); g.def.wish.forEach((q, i) => { const good = !!spot && wishOk(v, g.id, q, spot); g.icons[i].setAlpha(good || !spot ? 1 : 0.62); const o = g.oks[i], z = good ? (held ? 0.5 : 0.42) : 0; o.setScale(o.scaleX + (z - o.scaleX) * 0.3); }); } else g.chip.setVisible(false);
    if (s) d.cover = h.blanket.has(g.id);
    d.update(dt);
  }
  private habit(g: G, s: Spot, night: boolean): void {
    const { h, w } = this, d = g.doll, shake = (k: number) => { for (const o of mates(h, s.room, g.id)) this.g(o)?.doll.land(k); };
    if (g.id === 'potap' && g.asleep) { g.tick = 3.3; say('snore', night ? 0.25 : 0.6); for (let i = 0; i < 3; i++) this.s.time.delayedCall(i * 260, () => w.fx('hut:zz', d.x + 10, d.y - 30, { vx: 20 + i * 8, vy: -50, life: 1.4, s0: 0.4, s1: 0.9, sway: 8 })); shake(0.35); d.land(0.5); }
    else if (g.id === 'gosha' && !night) { if (h.ate.has('song')) { g.tick = 0.42; const n = LULLABY[this.noteI++ % LULLABY.length]; if (n !== null) { say('hum', 0.32, Math.pow(2, n / 12)); if (this.noteI % 4 === 0) w.fx('hut:nt', d.x + 20, d.y - 30, { vx: 14, vy: -38, life: 1.6, s0: 0.35, s1: 0.5, sway: 9 }); } } else { g.tick = 0.27; if (Math.random() < 0.8) { say('pluck', 0.5, Math.pow(2, [0, 3, 5, 7, 10, 12, 15][Math.floor(Math.random() * 7)] / 12)); if (Math.random() < 0.5) w.fx('hut:nt', d.x + (Math.random() - 0.3) * 50, d.y - 20, { vx: (Math.random() - 0.4) * 60, vy: -70, life: 1.2, s0: 0.5, s1: 0.7, spin: 40 }); } } }
    else if (g.id === 'olya' && noisy(h, 'olya')) { g.tick = 3; if (!night) { say('waa', 0.55); for (let i = 0; i < 2; i++) w.fx('hut:boom', d.x - 26, d.y + 24, { vx: -50, vy: -30 + i * 40, life: 0.6, s0: 0.4, s1: 0.9 }); shake(0.3); } }
    else if (g.id === 'dog' && g.wet > 0.05) { g.tick = 4; g.wet = 0; d.caked = 0; d.poke(); d.land(1.5); say('snow', 0.8, 0.6); for (let i = 0; i < 16; i++) w.fx('dot', d.x, d.y + 20, { vx: (Math.random() - 0.5) * 420, vy: -Math.random() * 220, g: 500, life: 0.6, s0: 0.24, s1: 0.1, tint: 0x9ad0ff }); shake(1.2); }
    else if (g.asleep) { g.tick = 2.2 + Math.random() * 2; w.fx('hut:zz', d.x + 8, d.y - 30, { vx: 8, vy: -34, life: 1.6, s0: 0.24, s1: 0.5, sway: 6, a: 0.85 }); }
    else if (g.id === 'granny' && !night) { g.tick = 1.6; if (mates(h, s.room, 'granny').includes('timka')) w.fx('hut:w.story', d.x + 26, d.y - 40, { vy: -34, life: 1.5, s0: 0.3, s1: 0.45, sway: 6 }); }
    else g.tick = 1.5; }
  /** the little chains of cause and effect */
  private chains(dt: number): void {
    const { h } = this, goat = this.g('goat'), here = (a: Id): G | undefined => { const g = this.g(a); return g && goat && g.spot && goat.spot && this.held !== g && this.held !== goat && g.sat > 1 && goat.sat > 1 && roomOf(h, a) === roomOf(h, 'goat') ? g : undefined; }, song = !h.ate.has('song') ? here('gosha') : undefined, map = !h.peace ? here('lev') ?? here('semyon') : undefined;
    if (goat && (song || map)) { this.goatT += dt; if (this.goatT > 1.5) { this.goatT = 0; const g = (song ?? map)!; this.wake(goat); this.wake(g); goat.doll.eat = 2.4; goat.doll.poke(); say('munch', 0.9); g.doll.land(1.5); for (let i = 0; i < 12; i++) this.s.time.delayedCall(i * 110, () => this.w.fx('hut:note', goat.doll.x + (Math.random() - 0.5) * 30, goat.doll.y - 8, { vx: (Math.random() - 0.5) * 130, vy: -90, g: 330, life: 0.8, s0: 0.16, s1: 0.1, spin: 300 })); if (song) { h.ate.add('song'); this.noteI = 0; } else h.peace = true; this.speak(g, song ? 'x.song' : 'x.map', true); this.tell(this.env.tt(song ? 'h.goat' : 'h.goatmap')); this.calmT = -1; } } else this.goatT = 0;
    const gr = this.g('granny'); if (gr?.spot && !this.scarfDone && gr.sat > 7 && this.held !== gr) { const o = mates(h, roomOf(h, 'granny'), 'granny').map((q) => this.g(q)!).filter((q) => q && !q.doll.beast && q.id !== 'valera' && q.id !== 'moroz' && q !== this.held).sort((a, b) => a.T - b.T)[0]; if (o) { this.scarfDone = true; h.scarf.add(o.id); o.doll.tieScarf([0xe8443a, 0xf0b030, 0x3a9ad0][Math.floor(Math.random() * 3)]); o.doll.poke(); this.speak(gr, 'x.scarf'); say('good', 0.4, 1.4); } }
    const sv = this.g('seva'); if (sv?.spot && this.held !== sv && !sv.push && this.mode !== 'door' && !wishOk(h, 'seva', 'company', spotOf(sv.spot)) && sv.bad > 6.5) { const f = spots(h.up).filter((q) => !Object.values(h.at).includes(q.id)); if (f.length) { const q = f[Math.floor(Math.random() * f.length)]; sv.bad = 0; sv.sat = 0; sv.spot = q.id; h.at.seva = q.id; if (this.catSpot === q.id) this.catOff(); sv.doll.walkIn = true; sv.doll.go('push', q.x, q.y + 20, 2100, 30, () => { sv.doll.walkIn = false; if (this.held !== sv) this.sit(sv, q, 200, 14); }); if (!this.told.has('walk')) { this.told.add('walk'); this.tell(this.env.tt('h.walk')); } } }
    if (!this.told.has('empty') && this.told.has('soup') && (this.mode === 'calm' || this.mode === 'lamp') && this.plaids === 0 && this.gs.some((g) => g.spot && g.bad > 4 && g.def.wish.includes('warm') && !this.h.blanket.has(g.id) && this.held !== g)) { this.told.add('empty'); this.tell(this.env.tt('h.empty')); for (const o of this.folds) this.s.tweens.add({ targets: o, scale: o.scale * 1.4, duration: 300, yoyo: true, repeat: 3 }); }
    // the first time somebody stays cold: show the pot and the blankets
    if (!this.told.has('soup') && (this.mode === 'calm' || this.mode === 'lamp') && this.gs.some((g) => g.spot && g.bad > 5 && g.T < 1.4 && g.def.wish.includes('warm') && this.held !== g)) { this.told.add('soup'); this.tell(this.env.tt('h.soup')); for (const o of [...this.bowls, ...this.folds]) this.s.tweens.add({ targets: o, scale: o.scale * 1.35, duration: 260, yoyo: true, repeat: 3 }); }
  }
  /** two with a secret both seated, but in different rooms: once a night, one of them keeps glancing at the other */
  private pairT = 0;
  private nudge(dt: number): void {
    if (this.told.has('pair') || this.held || this.talk.busy || (this.mode !== 'calm' && this.mode !== 'lamp')) return;
    const p = SECRETS.find((s) => !this.secrets.includes(s.id) && !this.env.save.sec.includes(s.id) && this.g(s.a)?.spot && this.g(s.b)?.spot && roomOf(this.h, s.a) !== roomOf(this.h, s.b));
    if (!p) { this.pairT = 0; return; } this.pairT += dt; if (this.pairT < 5) return;
    this.told.add('pair'); const a = this.g(p.a)!, b = this.g(p.b)!; a.doll.hop(); say('secret', 0.4, 1.3); this.w.fx('hut:w.sec', a.doll.x, a.doll.y - 70, { vy: -30, life: 1.6, s0: 0.4, s1: 0.6 });
    this.tell(this.env.tt(p.soup ? 'h.pair2' : 'h.pair', { a: this.name(a), b: this.name(b) }));
  }
  private tellSecrets(dt: number): void {
    const { h } = this, q = SECRETS.find((s) => { if (this.secrets.includes(s.id) || this.env.save.sec.includes(s.id)) return false; const a = this.g(s.a), b = this.g(s.b); if (!a?.spot || !b?.spot || this.held === a || this.held === b || roomOf(h, s.a) !== roomOf(h, s.b)) return false; if (s.id === 'song' && !h.ate.has('song')) return false; if (s.soup && !(h.soup.has(s.a) && h.soup.has(s.b))) return false; return [s.a, s.b].every((x) => unmet(h, x).every((w) => w.startsWith('not:') || (!!s.soup && w !== 'warm'))); });
    if (!q) this.nudge(dt);
    if (!q || this.talk.busy || this.mode === 'door' || this.mode === 'wind') { this.secT = 0; return; } if (q.id !== this.secId) { this.secId = q.id; this.secT = 0; } this.secT += dt; if (this.secT < 1.8) return;
    this.secrets.push(q.id); const a = this.g(q.a)!, b = this.g(q.b)!; this.wake(a); this.wake(b); a.doll.hop(); say('secret', 0.7); if (q.id === 'map') h.peace = true; this.speak(a, `s.${q.id}.a`); this.talk.say(this.env.tt(`s.${q.id}.b`), () => this.mouth(b), { go: () => { this.voice(b); b.doll.hop(); for (let i = 0; i < 7; i++) this.w.fx('spark', (a.doll.x + b.doll.x) / 2 + (Math.random() - 0.5) * 120, (a.doll.y + b.doll.y) / 2 - 30, { vy: -60 - Math.random() * 50, life: 1.3, s0: 0.5, s1: 0.1, tint: 0xffd870, spin: 120 }); this.w.fx('hut:w.sec', (a.doll.x + b.doll.x) / 2, (a.doll.y + b.doll.y) / 2 - 50, { vy: -46, life: 2, s0: 0.5, s1: 0.8 }); this.tell(this.env.tt('h.sec', { name: this.env.tt('s.' + q.id) }), true); } });
  }
  private catLife(dt: number): void {
    const { h, w, cat } = this; if (this.heldCat) { cat.kick = 0.5; cat.update(dt); return; } cat.kick = 0; const g = h.lap ? this.g(h.lap) : undefined; if (h.lap && !g) h.lap = null; if (g && !cat.flying && g.spot) { const lie = spotOf(g.spot).kind === 'lie'; cat.x += (g.doll.x + (lie ? 62 * g.doll.flip : 3) - cat.x) * 0.2; cat.y += (g.doll.y + (lie ? 0 : 46) - cat.y) * 0.2; }
    if (!cat.flying) cat.mood = h.lap || this.mode === 'silence' ? 'sleep' : this.t % 9 < 6 ? 'sleep' : 'ok'; this.catT -= dt; if (this.catT < 0) { this.catT = 12 + Math.random() * 8; if (h.lap) say('purr', 0.4); else if (this.mode !== 'dawn' && this.mode !== 'over' && Math.random() < 0.6) this.catTo(this.warmest()); } if (h.lap && Math.random() < dt * 0.5) w.fx('hut:w.heart', cat.x, cat.y - 46, { vy: -30, life: 1.2, s0: 0.16, s1: 0.26 }); cat.update(dt);
  }
  private stock(dt: number): void { void dt; this.bowls.forEach((b, i) => b.setVisible(i < this.soups)); this.folds.forEach((b, i) => b.setAlpha(i < this.plaids ? 1 : 0.16)); }
  private shutter(dt: number): void {
    const { w } = this; this.evT += dt; if (Math.random() < dt * 34) w.fx('dot', 330 + Math.random() * 90, 440 + Math.random() * 60, { vx: (Math.random() - 0.5) * 420, vy: 40 + Math.random() * 120, g: 120, life: 1.1, s0: 0.2 + Math.random() * 0.3, s1: 0.1, tint: 0xeaf4ff });
    if (this.shut) { const k = Phaser.Math.Clamp(this.shut.k + (this.shut.x - this.px) / 118 - Math.max(0, Math.sin(this.evT * 5)) * 0.1, 0, 1.02); w.shut = k; if (k > 0.82) { w.shut = 1; this.shut = null; this.h.shutter = false; this.mode = 'calm'; this.calmT = -0.8; say('latch', 1); say('bang', 0.5, 1.3); buzz(24); w.puff(372, 470, 12, 0xffffff, 160, 0.4); this.tell(''); } } else w.shut = Math.max(0, 0.13 + Math.sin(this.evT * 7) * 0.13);
    if (this.mode === 'wind' && this.evT > 1 && Math.floor(this.evT * 0.7) !== Math.floor((this.evT - dt) * 0.7)) { say('bang', 0.3, 1.4); for (const o of mates(this.h, 'up')) this.g(o)?.doll.land(0.4); }
  }
  private hold(dt: number): void {
    const { w, gs } = this; this.evT += dt; if (Math.random() < dt * 44) w.fx('dot', 640, 760 + Math.random() * 130, { vx: -160 - Math.random() * 380, vy: (Math.random() - 0.5) * 120, g: 60, life: 1.1, s0: 0.2 + Math.random() * 0.35, s1: 0.1, tint: 0xeaf4ff }); this.btn.push = [w.hx(560), w.hy(900)];
    const p = gs.filter((g) => g.push), arm = p.reduce((a, g) => a + g.def.arm, 0); if (arm < 2 && !(gs.length < 2)) { w.doorOpen = p.length ? 0.6 + Math.sin(this.evT * 6) * 0.14 : 0.92 + Math.sin(this.evT * 5) * 0.08; if (Math.floor(this.evT / 6) !== Math.floor((this.evT - dt) / 6)) { const g = gs.find((q) => q.spot && spotOf(q.spot).room === 'hall') ?? gs[0]; if (g) this.speak(g, 'x.brr'); } return; }
    this.pushT += dt; w.doorOpen = Math.max(0, 0.6 - this.pushT * 0.45 + Math.sin(this.pushT * 11) * 0.07); p.forEach((g) => { g.doll.y += Math.sin(this.t * 22) * 0.4; }); if (this.pushT > 1.4) { this.mode = 'calm'; this.calmT = -1; w.doorOpen = 0; this.h.door = false; say('bang', 0.9); say('latch', 1); buzz(30); w.puff(634, 880, 14, 0xffffff, 180, 0.45); this.tell(''); p.forEach((g, i) => { g.push = false; g.doll.joy = 0.6; this.s.time.delayedCall(700 + i * 160, () => { if (this.held !== g && g.spot && !g.gone) this.sit(g, spotOf(g.spot), 520, 100); else if (!g.spot && this.held !== g) g.doll.go('stand', g.wait, FLOOR.hall, 300, 30); }); }); }
  }
  private feast(dt: number): void {
    const a = this.feastT; this.feastT += dt; if (Math.floor(a * 1.4) !== Math.floor(this.feastT * 1.4) && this.feastT < 6) { say('bigbell', 0.35, 0.8); for (const g of this.gs) { this.wake(g); g.doll.joy = 0.7; } for (let i = 0; i < 9; i++) this.w.fx('spark', 80 + Math.random() * 560, 360 + Math.random() * 520, { vy: -50, vx: (Math.random() - 0.5) * 60, life: 1.1, s0: 0.7, s1: 0.1, tint: [0xffd870, 0xff8a7a, 0x8ae0ff, 0xb0ff9a][i % 4], spin: 200 }); this.w.M.shootingStar(); }
    if (this.feastT > 6.5) { audio.play('cheer', { volume: 0.4 }); this.mode = 'calm'; this.calmT = 0; }
  }
  // for tests
  get info(): object { const w = this.w; return { mode: this.mode, step: this.step, busy: this.talk.busy, logs: this.h.logs, soups: this.soups, plaids: this.plaids, secrets: this.secrets, btn: this.btn, lost: this.lost?.info, slept: this.slept, shut: w.shut, cat: [w.hx(this.cat.x), w.hy(this.cat.y + 14)], gs: this.gs.filter((g) => !g.gone).map((g) => ({ id: g.id, spot: g.spot, x: w.hx(g.doll.x), y: w.hy(g.doll.y), pose: g.doll.pose, bad: unmet(this.h, g.id), asleep: g.asleep, caked: g.doll.caked, push: g.push, fly: g.doll.flying, arm: g.def.arm, T: +g.T.toFixed(1) })) }; }
}
const w8 = (w: World, x: number, y: number): void => { for (let i = 0; i < 9; i++) w.fx('dot', x + (Math.random() - 0.5) * 40, y - 20 + Math.random() * 40, { vx: (Math.random() - 0.5) * 460, vy: -40 - Math.random() * 120, g: 620, life: 0.75, s0: 0.3 + Math.random() * 0.5, s1: 0.2, tint: 0xf4faff }); };
