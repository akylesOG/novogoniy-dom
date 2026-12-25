import Phaser from 'phaser';
import { H, W } from '../../core/style';
import { PERSON, clamp, lerp, personStamp, say, type Fair, type PersonLook } from '../../fair';
import { T } from './art';
import type { Drum, Mood } from './music';
import { ASKER, GUESTS, guest, suits, type Guest, type Wish } from './people';
import type { Stops } from './voice';

/** THE SQUARE IN FRONT OF THE ORGAN: who stops, what they wish for, how they move. All dancing hangs on the drum's own beat. */
export interface Music { /** moods the player can play */ have?: readonly Mood[]; bpm: number; wind: number; beat: number; bar: number; stops: Stops; drum: Drum; back: boolean }
type State = 'come' | 'listen' | 'joy' | 'go' | 'ring' | 'ask';
const SLOTS = [112, 280, 446, 612], K = 1.3, BIG = 1.32;
interface Body { im: Phaser.GameObjects.Image; dx: number; s: number }
export class Listener {
  x: number; slot: number; st: State = 'come'; m = 0.3; fit = 0; wish: Wish = null; joyT = 0; age = 0; private wishT = 0; private shown = ''; /** the wish now drawn over the head */ showing: Wish = null; private bubIm: Phaser.GameObjects.Image; bodies: Body[] = []; bub: Phaser.GameObjects.Container; private icon; private cross; private heart; private side: number; paid = false; hop = 0; ph = Math.random() * 6; happy = false; y = 0; turn = 0;
  constructor(private c: Crowd, readonly g: Guest | null, slot: number) {
    const s = c.scene, looks = g ? g.looks : [ASKER]; this.slot = slot; this.side = slot < 2 ? -1 : 1; this.x = this.side < 0 ? -110 : W + 110; looks.forEach((l, i) => { const kid = (l.size ?? 1) < 0.8; this.bodies.push({ im: s.add.image(0, 0, c.stamp(l)).setOrigin(0.5, PERSON.base / PERSON.h).setDepth(20 + i), dx: looks.length > 1 ? (i ? 46 : -46) : 0, s: (kid ? 1.16 : 0.98) * BIG }); });
    this.icon = s.add.image(0, -6, T('wish'), 'note').setScale(0.92); this.cross = s.add.image(17, 10, T('wish'), 'cross').setScale(0.5).setVisible(false); this.bubIm = s.add.image(0, 0, T('bubble')); this.bub = s.add.container(0, 0, [this.bubIm, this.icon, this.cross]).setDepth(400).setScale(0).setBlendMode(Phaser.BlendModes.NORMAL); this.heart = s.add.image(0, 0, T('wish'), 'heart').setDepth(399).setScale(0);
  }
  get slotX(): number { return SLOTS[this.slot]; }
  get headY(): number { return this.y - 282; }
  private setWish(w: Wish | 'joy' | 'ask'): void {
    const k = w === null ? '' : w === 'joy' ? 'joy' : w === 'ask' ? 'ask' : JSON.stringify(w); if (k === this.shown) return; this.shown = k; this.showing = w && w !== 'joy' && w !== 'ask' ? w : null; const s = this.c.scene; s.tweens.killTweensOf(this.bub);
    if (!w || w === 'joy') { s.tweens.add({ targets: this.bub, scale: 0, duration: 160 }); return; } this.cross.setVisible(false); this.cross.clearTint();
    if (w === 'ask') this.icon.setTexture(T('wish'), 'note').setScale(1); else if (w.kind === 'mood') { this.icon.setTexture(T('wish'), w.mood).setScale(0.8); this.cross.setTexture(T('wish'), 'note').setScale(0.6).setPosition(26, 14).setTint(0x7a2434).setVisible(true); } else if (w.kind === 'on' || w.kind === 'off') { this.icon.setTexture(T('stops'), `${w.stop}.on`).setScale(0.68); this.cross.setTexture(T('wish'), w.kind === 'off' ? 'cross' : 'plus').setScale(w.kind === 'off' ? 0.95 : 0.6).setPosition(w.kind === 'off' ? 0 : 28, w.kind === 'off' ? -6 : 16).setVisible(true); } else this.icon.setTexture(T('wish'), w.kind).setScale(0.92);
    s.tweens.add({ targets: this.bub, scale: { from: 0.4, to: 0.82 }, duration: 260, ease: 'Back.easeOut' });
  }
  leave(): void { if (this.st === 'go') return; this.st = 'go'; this.setWish(null); this.bubIm.clearTint(); this.side = this.x < W / 2 ? -1 : 1; }
  destroy(): void { this.bodies.forEach((b) => b.im.destroy()); this.bub.destroy(); this.heart.destroy(); }

  update(dt: number, M: Music, frozen: boolean): void {
    this.age += dt; const c = this.c, playing = M.wind > 0.25, base = c.floor; let dance = 0, bob = 0;
    if (this.st === 'come') { const d = this.slotX - this.x; this.x += Math.sign(d) * Math.min(Math.abs(d), 150 * dt); if (Math.abs(d) < 2) { this.st = this.g ? 'listen' : 'ask'; this.age = 0; } }
    else if (this.st === 'go') { this.x += this.side * (this.happy ? 130 : 170) * dt; }
    else if (this.st === 'ask') { this.setWish('ask'); if (this.age % 2.6 < dt && this.age > 1) this.hop = 0.75; /* a little bounce: «come, touch me» */ }
    else if (this.st === 'listen' && this.g && !frozen) {
      const f = suits(this.g, M.bpm, M.stops, M.drum, M.have); this.fit += ((playing ? f.fit : 0.4) - this.fit) * (1 - Math.exp(-dt / 0.5));
      const k = this.fit - 0.6; this.m = clamp(this.m + (playing ? (k > 0 ? k * 0.26 : k * 0.12 * c.patience) : -0.012) * dt * c.speed); this.wish = playing ? f.wish : { kind: 'play' }; this.wishT += dt;
      if (this.wishT > 0.9) { this.wishT = 0; this.setWish(this.age < 1.2 || (this.fit > 0.84 && playing) ? null : this.wish); }
      if (this.m >= 1) { this.st = 'joy'; this.joyT = 0; this.happy = true; this.setWish('joy'); c.onJoy(this); } else if (this.m <= 0) { c.onBored(this); this.leave(); }
    } else if (this.st === 'joy' && !frozen) { this.joyT += playing ? dt : dt * 0.4; if (this.joyT > 11 / c.speed && !c.ring) this.leave(); }
    // the body hears the beat
    const b = M.beat, w = clamp(M.wind * 1.3), beat = Math.abs(Math.sin(b * Math.PI)); this.hop = Math.max(0, this.hop - dt * 1.6);
    if (this.st === 'listen' || this.st === 'ask') { bob = clamp((this.m - 0.38) * 2.2) * w; dance = bob * 0.5; } else if (this.st === 'joy' || this.st === 'ring') { bob = w; dance = w; }
    const walk = this.st === 'come' || this.st === 'go'; this.y = base; const j = this.g?.joy ?? 'hum', full = this.st === 'joy' || this.st === 'ring';
    this.bodies.forEach((q, i) => {
      const s = q.s / K; let dx = q.dx, up = 0, an = Math.sin(this.age * 0.9 + this.ph + i) * 1.1, sy = 1, flip = false; const o = i ? 1 : -1;
      if (walk) { up = Math.abs(Math.sin(this.age * 7 + i)) * 7; an = Math.sin(this.age * 7 + i) * 4; flip = this.st === 'go' ? this.side < 0 : this.side > 0; }
      else if (full && this.st !== 'ring' && j === 'waltz') { const a = (b * Math.PI) / (M.bar === 6 ? 3 : 2) * 1; dx = Math.cos(a + (i ? Math.PI : 0)) * 36 * (this.bodies.length > 1 ? 1 : 0.3); up = beat * 7 * dance; an = Math.sin(a) * 6; q.im.setDepth(20 + (Math.sin(a + (i ? Math.PI : 0)) > 0 ? 2 : 0)); }
      else if (full && (j === 'hop' || j === 'dance' || this.st === 'ring')) { up = beat * (j === 'hop' ? 40 : 24) * dance; an = Math.sin(b * Math.PI) * (j === 'dance' ? 11 : 6) * dance * o; dx += Math.sin((b * Math.PI) / 2) * 10 * dance; sy = 1 - (1 - beat) * 0.05 * dance; flip = j === 'dance' && Math.floor(b / 4) % 2 === 1; }
      else if (full) { an = Math.sin((b * Math.PI) / 2) * 7 * dance; up = beat * 3; } else { up = beat * 9 * bob; an += Math.sin((b * Math.PI) / 2 + this.ph) * 3.4 * bob; sy = 1 - (1 - beat) * 0.025 * bob; }
      if (this.hop > 0) up += Math.abs(Math.sin(this.hop * 9)) * 22; q.im.setPosition(this.x + dx * (this.st === 'ring' ? 0.8 : 1), this.y - up + (this.bodies.length > 1 && !i ? -8 : 0)).setAngle(an).setScale(s, s * sy).setFlipX(flip);
    });
    const fed = this.st === 'listen' && this.m < 0.24 && this.shown !== '' ? clamp((0.24 - this.m) / 0.18) : 0; this.bub.setPosition(clamp(this.x, 62, W - 62) + Math.sin(this.age * 31) * 5 * fed, this.headY - 58 + Math.sin(this.age * 2.4) * 3); if (fed > 0) this.bubIm.setTint(Phaser.Display.Color.GetColor(255, Math.round(255 - 90 * fed), Math.round(255 - 110 * fed))); else if (this.bubIm.isTinted) this.bubIm.clearTint(); const hs = this.st === 'listen' && this.shown === '' && playing ? 0.18 + 0.42 * this.m : full ? 0.6 + 0.12 * (1 - beat) : 0; this.heart.setPosition(this.x, this.headY - 30).setScale(lerp(this.heart.scale, hs, 1 - Math.exp(-dt / 0.12))); this.heart.setTexture(T('wish'), full && j === 'tear' ? 'sad' : full && j === 'hum' ? 'note' : 'heart');
  }
}

export class Crowd {
  list: Listener[] = []; ring = 0; floor = 0; frozen = false; speed = 1; onJoy: (l: Listener) => void = () => {}; onBored: (l: Listener) => void = () => {}; onRing: () => void = () => {}; /** how fast a bored listener gives up: gentler on the very first evening */ patience = 1; private made = new Set<string>(); private last: string[] = []; private ringA = 0; alpha = 1; came = 0;
  constructor(readonly scene: Phaser.Scene, readonly F: Fair) {}
  stamp(l: PersonLook): string { const n = `folk.${l.seed}`, key = T(n); if (!this.scene.textures.exists(key)) { this.scene.textures.addCanvas(key, personStamp(this.F.P, l, K, 1)); this.made.add(key); } return key; }
  /** paint everyone who may come, one at a time while the evening is quiet */
  *paint(): Generator<void> { for (const g of GUESTS) for (const l of g.looks) { this.stamp(l); yield; } this.stamp(ASKER); yield; }
  get free(): number[] { return [1, 2, 0, 3].filter((s) => !this.list.some((l) => l.slot === s && l.st !== 'go')); }
  come(id?: string): Listener | null {
    const f = this.free; if (!f.length) return null; const here = this.list.map((l) => l.g?.id), pool = GUESTS.filter((g) => !here.includes(g.id) && !this.last.includes(g.id)), g = id ? guest(id) : pool[Math.floor(Math.random() * pool.length)]; if (!g) return null; this.last = [...this.last, g.id].slice(-8); const l = new Listener(this, g, f[0]); this.list.push(l); this.came++; return l;
  }
  ask(): Listener | null { const f = this.free; if (!f.length) return null; const l = new Listener(this, null, f[0]); this.list.push(l); return l; }
  at(x: number, y: number): Listener | null { const near = this.list.filter((l) => l.st !== 'go' && Math.abs(l.x - x) < 86 && y > l.headY - 130 && y < this.floor); return near.find((l) => l.st === 'ask') ?? near.sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0] ?? null; }
  say(l: Listener, t: string, ms = 1700): void { say(this.scene, this.F.P, l.x, l.headY - (l.g === null ? 104 : 10), t, ms, 420, [0, W]); }
  update(dt: number, M: Music, floor: number): void {
    this.floor = floor; for (const l of this.list) l.update(dt, M, this.frozen);
    if (!this.frozen && !this.ring && this.list.filter((l) => l.st === 'joy').length >= 3) { this.ring = 12; this.ringA = 0; for (const l of this.list) if (l.g && l.st !== 'go') { if (!l.happy) { l.happy = true; l.m = 1; this.onJoy(l); } l.st = 'ring'; } this.onRing(); }
    if (this.ring > 0 && !this.frozen) {
      if (M.wind > 0.2) this.ring -= dt; this.ringA += dt * 0.0; const R = this.list.filter((l) => l.st === 'ring'), turn = (M.beat * Math.PI) / 8; R.forEach((l, i) => { const a = turn + (i / R.length) * Math.PI * 2, x = W / 2 + Math.cos(a) * 262, z = Math.sin(a); l.x = lerp(l.x, x, 1 - Math.exp(-dt / 0.25)); l.bodies.forEach((b, q) => { b.im.y -= (1 - z) * 17; b.im.setDepth(20 + Math.round(z * 8) + q).setScale(b.im.scaleX * (0.93 + z * 0.06), b.im.scaleY * (0.93 + z * 0.06)); }); });
      if (this.ring <= 0) { this.ring = 0; for (const l of R) l.leave(); }
    }
    for (const l of this.list) { const a = this.alpha; l.bodies.forEach((b) => b.im.setAlpha(a)); l.bub.setAlpha(a); } this.list = this.list.filter((l) => { if (l.st !== 'go' || (l.x > -150 && l.x < W + 150)) return true; l.destroy(); return false; });
  }
  clear(): void { this.list.forEach((l) => l.destroy()); this.list = []; this.ring = 0; this.last = []; this.came = 0; void H; }
}
