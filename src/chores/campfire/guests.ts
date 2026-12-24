import Phaser from 'phaser';
import { W, FONT_UI } from '../../core/style';
import { mix } from '../../forest';
import { FX, FY } from './camp';
import { FOOT, GH, GW, paintGuest, TOP } from './folk';
import { IK, item, type Herb } from './items';
import type CampfireScene from './Scene';
import { bakeLit, Q, T } from './tex';

/** Slow averages of the fire: this is what the forest sees. */
export interface Look { light: number; embers: number; smoke: number; height: number; cones: number; t: number; met: number }
export type Mood = 'dark' | 'embers' | 'quiet' | 'big' | 'smoky';
export const moodOf = (w: Look): Mood => (w.light < 0.07 && w.embers < 0.14 ? 'dark' : w.smoke > 0.52 && w.smoke > w.light * 0.85 ? 'smoky' : w.light < 0.27 && w.embers > 0.28 ? 'embers' : w.light > 0.66 ? 'big' : 'quiet');
export type Want = 'potato' | 'toast' | 'tea' | 'warm' | 'clear' | 'cone' | 'rowan' | 'still';
export interface GuestDef { id: string; clue: string; want: Want; when: (w: Look) => boolean; /** seconds of the right fire before they dare */ shy: number; animal?: boolean; wonder?: boolean; band?: [number, number]; voice: number }
const m = (...k: Mood[]) => (w: Look) => k.includes(moodOf(w));
export const GUESTS: GuestDef[] = [
  { id: 'hedgehog', clue: 'quiet', want: 'potato', when: m('quiet', 'embers'), shy: 3, animal: true, voice: 2.1 },
  { id: 'hare', clue: 'quiet', want: 'toast', when: m('quiet'), shy: 4, animal: true, voice: 2.4 },
  { id: 'fox', clue: 'quiet', want: 'tea', when: m('quiet'), shy: 5, animal: true, voice: 1.6 },
  { id: 'wolf', clue: 'embers', want: 'warm', when: m('embers'), shy: 4, animal: true, band: [0.04, 0.5], voice: 0.7 },
  { id: 'forester', clue: 'big', want: 'tea', when: m('big'), shy: 6, voice: 0.75 },
  { id: 'skier', clue: 'big', want: 'warm', when: m('big'), shy: 5, band: [0.42, 9], voice: 1.7 },
  { id: 'musician', clue: 'big', want: 'potato', when: m('big'), shy: 6, voice: 1 },
  { id: 'teller', clue: 'big', want: 'tea', when: m('big'), shy: 7, voice: 1.35 },
  { id: 'badger', clue: 'smoky', want: 'clear', when: m('smoky'), shy: 3, animal: true, voice: 0.6 },
  { id: 'spark', clue: 'cones', want: 'cone', when: (w) => w.cones >= 3.4, shy: 0.6, wonder: true, voice: 2.8 },
  { id: 'firebird', clue: 'tall', want: 'rowan', when: (w) => w.height > 385, shy: 1.6, wonder: true, voice: 1.9 },
  { id: 'snow', clue: 'still', want: 'still', when: (w) => w.light < 0.2 && w.embers > 0.34, shy: 15, wonder: true, voice: 1.8 },
  { id: 'moroz', clue: 'late', want: 'tea', when: (w) => w.met >= 10 && w.t > 70 && w.light > 0.14 && w.smoke < 0.5, shy: 5, wonder: true, voice: 0.55 },
];
export const guestDef = (id: string): GuestDef => GUESTS.find((g) => g.id === id)!;

const cream = 0xfff6e4, inkC = '#3a2c40';
/** One speech bubble per speaker, clamped to the screen. */
export class Bubble {
  c: Phaser.GameObjects.Container; private g: Phaser.GameObjects.Graphics; private t: Phaser.GameObjects.Text; private ev?: Phaser.Time.TimerEvent;
  constructor(private s: Phaser.Scene) { this.g = s.add.graphics(); this.t = s.add.text(0, 0, '', { fontFamily: FONT_UI, fontSize: '27px', fontStyle: 'bold', color: inkC, align: 'center', wordWrap: { width: 380 }, lineSpacing: -3 }).setOrigin(0.5); this.c = s.add.container(0, 0, [this.g, this.t]).setDepth(1650).setAlpha(0).setBlendMode(Phaser.BlendModes.NORMAL); }
  say(text: string, x: number, y: number, secs: number, left = 0): void {
    this.t.setText(text); const w = this.t.width + 44, h = this.t.height + 26, cx = Phaser.Math.Clamp(x, left + w / 2 + 14, left + W - w / 2 - 14), tx = Phaser.Math.Clamp(x - cx, -w / 2 + 34, w / 2 - 34);
    this.g.clear().fillStyle(0x140c28, 0.25).fillRoundedRect(-w / 2 + 2, -h / 2 + 5, w, h, 24).fillStyle(cream, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 24).fillTriangle(tx - 13, h / 2 - 2, tx + 13, h / 2 - 2, x - cx, h / 2 + 20);
    this.s.tweens.killTweensOf(this.c); this.c.setPosition(cx, y - h / 2 - 20).setScale(0.8); this.s.tweens.add({ targets: this.c, alpha: 1, scale: 1, duration: 200, ease: 'Back.easeOut' }); this.ev?.remove(); this.ev = this.s.time.delayedCall(secs * 1000, () => this.hide());
  }
  hide(): void { this.ev?.remove(); this.s.tweens.killTweensOf(this.c); this.s.tweens.add({ targets: this.c, alpha: 0, duration: 180 }); }
  destroy(): void { this.ev?.remove(); this.c.destroy(); }
}
export const readTime = (s: string): number => 1.5 + s.length * 0.055;

export const guestTex = (s: Phaser.Scene, id: string): [string, string] => bakeLit(s, 'g.' + id, GW, GH, -60, FOOT - 70, (c) => paintGuest(c, id), 1.6);

export type Give = { type: 'potato' | 'toast'; cook: number } | { type: 'tea'; herb: Herb } | { type: 'rowan' } | { type: 'cone' };
export const SEATS = [{ x: 606, y: FY + 46, side: 1, depth: 500, k: 0.92 }, { x: 142, y: FY - 66, side: -1, depth: 40, k: 0.84 }];

export class Guest {
  state: 'in' | 'want' | 'happy' | 'out' | 'gone' = 'in'; prog = 0; patience = 80; herb: Herb = 'rowan'; box: Phaser.GameObjects.Container; body: Phaser.GameObjects.Container; private lit: Phaser.GameObjects.Image; private shadow: Phaser.GameObjects.Image; private want!: Phaser.GameObjects.Container; private ring!: Phaser.GameObjects.Graphics;
  bub: Bubble; x: number; y: number; top: number; visit: number; k: number; private lines: (() => void)[] = []; private lineEv?: Phaser.Time.TimerEvent; private fed = 0; private wob = 0;
  constructor(readonly s: CampfireScene, readonly def: GuestDef, readonly seat: number) {
    const inFire = def.id === 'spark', q = SEATS[seat], [a, b] = guestTex(s, def.id), k = (this.k = inFire ? 0.62 : def.animal && def.id !== 'wolf' ? q.k * 0.92 : q.k);
    this.x = inFire ? FX : q.x; this.y = inFire ? FY - 10 : q.y; this.top = this.y - (TOP[def.id] ?? 252) * k - 4; this.visit = Math.min(2, s.album.seen[def.id] ?? 0);
    const im = (key: string) => s.add.image(0, 0, key).setOrigin(0.5, FOOT / GH).setScale(k / 1.6 * (q.side < 0 && !inFire ? -1 : 1), k / 1.6);
    const base = im(a); this.lit = im(b); this.body = s.add.container(0, 0, [base, this.lit]);
    this.shadow = s.add.image(q.side * 46, 4, 'glow').setTint(0x120c30).setDisplaySize(250 * k, 56 * k).setAlpha(inFire ? 0 : 0.7);
    this.box = s.add.container(this.x, this.y, [this.shadow, this.body]).setDepth(inFire ? 134 : q.depth); if (def.wonder) this.lit.setAlpha(1);
    s.tweens.add({ targets: this.body, scaleY: 1.018, duration: 1300 + seat * 170, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.bub = new Bubble(s); this.enter();
  }
  private enter(): void {
    const { s, def, x, y } = this, side = SEATS[this.seat].side, go = () => { this.state = 'want'; this.speak(s.tr('hi.' + def.id)); s.time.delayedCall(2300, () => { if (this.state === 'want') { this.speak(this.ask()); this.showWant(); } }); };
    if (def.id === 'spark') { this.box.setScale(0.1); s.snd('cf.shimmer', 0.9, 1.3); s.fv.burst(0, -60, 40); s.tweens.add({ targets: this.box, scale: 1, duration: 700, ease: 'Back.easeOut', onComplete: go }); s.tweens.add({ targets: this.box, x: x + 34, y: y - 26, angle: 7, duration: 420, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }); return; }
    if (def.id === 'firebird') { this.box.setPosition(FX + 520, -160).setDepth(800); s.snd('cf.shimmer', 1, 0.8); const p = { t: 0 }; s.tweens.add({ targets: p, t: 1, duration: 3000, ease: 'Sine.easeInOut', onUpdate: () => { const t = p.t; this.box.setPosition(FX + 520 + (x - FX - 520) * t - Math.sin(t * 3.14) * 330, -160 + (y + 160) * t).setAngle(Math.sin(t * 6.3) * 14); if (Math.random() < 0.5) s.fv.sparks.emitParticleAt(this.box.x + 40, this.box.y - 60, 1); }, onComplete: () => { this.box.setDepth(SEATS[this.seat].depth).setAngle(0); go(); } }); return; }
    const from = side > 0 ? W + 150 : -150; this.box.x = from; s.snd('cf.steps', def.animal ? 0.5 : 1, def.animal ? 1.5 : 1); if (def.id === 'moroz' || def.id === 'snow') s.snd('cf.shimmer', 0.7, 1);
    const p = { t: 0 }, hop = def.animal ? 16 : 6; s.tweens.add({ targets: p, t: 1, duration: def.id === 'snow' ? 3400 : 2300, ease: 'Sine.easeOut', onUpdate: () => { this.box.x = from + (x - from) * p.t; this.body.y = -Math.abs(Math.sin(p.t * Math.PI * 5)) * hop * (1 - p.t * 0.6); this.body.angle = Math.sin(p.t * Math.PI * 5) * 2.5; }, onComplete: () => { this.body.setY(0).setAngle(0); go(); } });
  }
  private ask(): string { return this.s.tr('a.' + this.def.want, { h: this.s.tr('i.' + this.herb) }); }
  speak(text: string): void { const { s } = this; this.bub.say(text, this.x + (this.def.id === 'spark' ? 0 : -SEATS[this.seat].side * 18), this.top, readTime(text)); this.s.time.delayedCall(40, () => { for (let i = 0; i < Math.min(5, 1 + text.length / 9); i++) s.time.delayedCall(i * 95, () => s.snd('cf.voice', 0.8, this.def.voice)); }); if (this.def.id !== 'spark') s.tweens.add({ targets: this.body, y: -7, duration: 110, yoyo: true, repeat: 1, ease: 'Sine.easeOut' }); }
  private showWant(): void {
    const { s, def } = this, side = SEATS[this.seat].side, g = s.add.graphics(); g.fillStyle(0x140c28, 0.3).fillCircle(1, 4, 40).fillStyle(cream, 1).fillCircle(0, 0, 38); this.ring = s.add.graphics(); const ic: Phaser.GameObjects.GameObject[] = [], put = (key: string, x: number, y: number, size: number, frame?: string) => { const i = s.add.image(x, y, key, frame); i.setScale(size / Math.max(i.width, i.height)); ic.push(i); };
    const w = def.want; if (w === 'potato') put(T + 'wood', 0, 0, 62, 'potato.0'); else if (w === 'toast') put(item(s, 'toast'), 0, 1, 56); else if (w === 'tea') { put(item(s, 'mug'), -4, 6, 46); put(item(s, this.herb), 16, -14, 36); } else if (w === 'warm') put(item(s, 'sun'), 0, 0, 76); else if (w === 'clear') put(item(s, 'nosmoke'), 0, 0, 56); else if (w === 'cone') put(T + 'wood', 0, 0, 50, 'cone.0'); else if (w === 'rowan') put(item(s, 'rowan'), 0, 0, 56); else put(T + 'wood', 0, 2, 52, 'coal.1.h');
    const x = def.id === 'spark' ? this.x - 128 : this.x - side * (def.animal ? 88 : 98); this.want = s.add.container(x, def.id === 'spark' ? FY - 34 : this.top + (def.animal ? 6 : 34), [g, this.ring, ...ic]).setDepth(1600).setScale(0).setBlendMode(Phaser.BlendModes.NORMAL); s.tweens.add({ targets: this.want, scale: 1, duration: 320, ease: 'Back.easeOut' }); s.snd('cf.plop', 0.7); s.tweens.add({ targets: this.want, y: '-=5', duration: 1100, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }
  private hideWant(): void { const w = this.want as Phaser.GameObjects.Container | undefined; if (w) { this.s.tweens.killTweensOf(w); this.s.tweens.add({ targets: w, scale: 0, duration: 200, onComplete: () => w.destroy() }); this.want = undefined as unknown as Phaser.GameObjects.Container; } }
  hit(x: number, y: number): boolean { return this.state !== 'gone' && this.state !== 'out' && Math.abs(x - this.x) < 104 && y > this.top - 50 && y < this.y + 40; }

  /** Is the fire what this guest came for? Only for wishes about the fire itself. */
  private fireOk(w: Look): boolean { const d = this.def; return d.want === 'warm' ? w.light >= d.band![0] && w.light <= d.band![1] && (w.light > 0.1 || w.embers > 0.2) : d.want === 'clear' ? w.smoke < 0.3 && (w.light > 0.05 || w.embers > 0.15) : d.want === 'still' ? w.light < 0.3 && w.embers > 0.12 : false; }
  update(dt: number, level: number, w: Look): void {
    if (!this.def.wonder || this.def.id === 'snow' || this.def.id === 'moroz') this.lit.setAlpha(Math.min(1, level * 1.45 + w.embers * 0.2)); this.shadow.setAlpha(this.def.id === 'spark' ? 0 : Math.min(0.8, 0.45 + level * 0.4)); this.shadow.scaleX = (250 * this.k / 128) * (1 + level * 0.25);
    if (this.state !== 'want' || !(this.want as unknown)) return;
    const d = this.def, timed = ['warm', 'clear', 'still'].includes(d.want); this.ring.clear();
    if (timed) { if (this.fireOk(w)) { this.prog += dt / (d.want === 'clear' ? 7 : 13); this.patience += dt * 0.7; } this.ring.lineStyle(6, 0xf29a34, 1).beginPath().arc(0, 0, 41, -Math.PI / 2, -Math.PI / 2 + Math.min(1, this.prog) * Math.PI * 2).strokePath(); if (this.prog >= 1) this.happy(1, d.id === 'skier' ? 'y.skier' : 'y.' + d.want); }
    else this.ring.lineStyle(4, mix(0xe8a04a, 0x8a86b0, 1 - Math.min(1, this.patience / 30)), 0.9).beginPath().arc(0, 0, 41, -Math.PI / 2, -Math.PI / 2 + Math.min(1, this.patience / 80) * Math.PI * 2).strokePath();
    this.patience -= dt; this.wob += dt; if (this.patience < 12 && this.wob > 5) { this.wob = 0; this.speak(this.ask()); }
    if (this.patience <= 0 && this.state === 'want') { this.speak(this.s.tr('next')); this.leave(2); }
  }
  /** What the player brings. Returns false when it is refused (raw, or nobody is asking). */
  take(g: Give): boolean {
    if (this.state !== 'want' || !(this.want as unknown)) return false; const w = this.def.want, s = this.s;
    if ((g.type === 'potato' || g.type === 'toast') && g.cook < 0.7) { this.speak(s.tr('k.raw')); return false; }
    if (g.type === 'cone') { if (w !== 'cone') return false; s.snd('cf.pop', 1); if (++this.fed < 2) { this.speak(s.tr('a.cone')); return true; } this.happy(1, 'y.cone'); return true; }
    if ((g.type === 'rowan') !== (w === 'rowan') || w === 'cone') return false;
    if (w === 'warm' || w === 'clear' || w === 'still') { s.snd('cf.munch', 0.9); this.prog += 0.4; this.speak(s.tr('y.' + g.type)); return true; }
    s.snd(g.type === 'tea' ? 'cf.pour' : 'cf.munch', 0.9); const burnt = 'cook' in g && g.cook > 1.75, right = g.type === w && (g.type !== 'tea' || g.herb === this.herb);
    this.happy(burnt ? 0.45 : right ? 1 : 0.65, burnt ? 'y.burnt' : right ? 'y.' + w : 'y.other'); return true;
  }
  private happy(q: number, line: string): void {
    const { s, def } = this; this.state = 'happy'; this.hideWant(); s.guestHappy(this, q); s.snd('cf.chime', 0.9); this.hearts();
    const L = s.tr(`s.${def.id}.${this.visit}`).split('|'), say = (t: string) => () => this.speak(t); this.lines = [say(s.tr(line)), ...L.map(say)]; const gift = s.giftFrom(def.id); if (gift) this.lines.push(() => { this.speak(s.tr('gift', { g: s.tr('g.' + def.id) })); s.showGift(this); });
    this.lines.push(() => this.leave(0.2)); this.nextLine();
    if (def.id === 'musician') s.waltz(1);
  }
  private nextLine(): void { this.lineEv?.remove(); const f = this.lines.shift(); if (!f) return; f(); if (this.lines.length) this.lineEv = this.s.time.delayedCall((readTime(this.bub ? 'x'.repeat(26) : '') + 0.25) * 1000, () => this.nextLine()); }
  tap(): void { if (this.state === 'happy' && this.lines.length) this.nextLine(); else if (this.state === 'want' && (this.want as unknown)) this.speak(this.ask()); }
  private hearts(): void { for (let i = 0; i < 4; i++) { const h = this.s.add.image(this.x + (Math.random() - 0.5) * 110, this.top + 40, item(this.s, 'heart')).setTint(0xff6a5a).setScale(0).setDepth(1640); this.s.tweens.add({ targets: h, y: h.y - 90 - Math.random() * 50, x: h.x + (Math.random() - 0.5) * 50, scale: IK * (0.7 + Math.random() * 0.5), duration: 700, delay: i * 130, ease: 'Sine.easeOut' }); this.s.tweens.add({ targets: h, alpha: 0, delay: 900 + i * 130, duration: 400, onComplete: () => h.destroy() }); } }
  leave(after: number): void {
    if (this.state === 'out' || this.state === 'gone') return; const { s, def } = this; this.state = 'out'; this.hideWant(); this.lineEv?.remove(); const side = SEATS[this.seat].side;
    s.time.delayedCall(after * 1000, () => { this.bub.hide(); const end = () => { this.state = 'gone'; this.box.destroy(); this.bub.destroy(); };
      if (def.id === 'spark') { s.tweens.killTweensOf(this.box); s.fv.burst(0, -90, 50); s.snd('cf.shimmer', 0.8, 1.5); s.tweens.add({ targets: this.box, y: -120, x: this.x + 60, scale: 0.12, duration: 1500, ease: 'Sine.easeIn', onComplete: end }); return; }
      if (def.id === 'firebird') { this.box.setDepth(800); s.snd('cf.shimmer', 0.8, 0.7); s.tweens.add({ targets: this.box, y: -260, x: this.x - 420, angle: -16, duration: 2200, ease: 'Sine.easeIn', onUpdate: () => { if (Math.random() < 0.5) s.fv.sparks.emitParticleAt(this.box.x + 40, this.box.y - 60, 1); }, onComplete: end }); return; }
      const p = { t: 0 }, x0 = this.box.x, to = side > 0 ? W + 170 : -170; this.body.scaleX = -1; s.snd('cf.steps', 0.5, def.animal ? 1.5 : 1); s.tweens.add({ targets: p, t: 1, duration: 2300, ease: 'Sine.easeIn', onUpdate: () => { this.box.x = x0 + (to - x0) * p.t; this.body.y = -Math.abs(Math.sin(p.t * Math.PI * 5)) * (def.animal ? 16 : 6); }, onComplete: end }); });
  }
}
export const woodIcon = (s: Phaser.Scene, kind: string, look = 0): Phaser.GameObjects.Image => { const i = s.add.image(0, 0, T + 'wood', `${kind}.${look}`); return i.setScale(Math.min(1 / Q, 84 / i.width)); };
