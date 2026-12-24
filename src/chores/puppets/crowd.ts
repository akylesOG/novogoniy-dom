import Phaser from 'phaser';
import { say } from '../../fair';
import { W } from '../../core/style';
import { BUST, T, type Art, type Seat } from './art';
import { audio } from '../../core/audio';

type Img = Phaser.GameObjects.Image;
type Face = 'calm' | 'smile' | 'laugh' | 'gasp' | 'bored' | 'cry' | 'sour' | 'clap';
interface One { k: Seat; c: Phaser.GameObjects.Container; eyes: Img[]; mouth: Img; mits: Img[]; hat: number; x: number; y: number; s: number; ph: number; f: Face; ft: number; lag: number; next: Face | null; nt: number; blink: number; pop: number; quiet: number }
const FX: Record<Seat, { ex: number; ey: number; my: number; mk: number; base: Face }> = { girl: { ex: 17, ey: -5, my: 28, mk: 0.8, base: 'smile' }, boy: { ex: 17, ey: -5, my: 28, mk: 0.8, base: 'smile' }, granny: { ex: 16, ey: -3, my: 27, mk: 0.7, base: 'calm' }, baby: { ex: 15, ey: 0, my: 25, mk: 0.6, base: 'smile' }, grump: { ex: 16, ey: -7, my: 34, mk: 0.55, base: 'sour' }, dog: { ex: 19, ey: -8, my: 30, mk: 0.62, base: 'smile' }, coach: { ex: 17, ey: -7, my: 27, mk: 0.7, base: 'calm' }, lady: { ex: 17, ey: -4, my: 27, mk: 0.66, base: 'calm' }, red: { ex: 17, ey: -4, my: 28, mk: 0.8, base: 'smile' }, tall: { ex: 17, ey: -7, my: 27, mk: 0.7, base: 'calm' }, twin: { ex: 16, ey: -3, my: 27, mk: 0.7, base: 'calm' }, tea: { ex: 16, ey: -3, my: 27, mk: 0.7, base: 'smile' } };
const ROW2: Seat[] = ['coach', 'red', 'lady', 'tall', 'twin', 'tea'], X2 = [168, 556, 300, 436, 40, 690];

/** The people of the square, face to face with you. Their eyes never leave the puppet; every face answers a joke at its own speed. */
export class Crowd {
  all: One[] = []; private bub: Phaser.GameObjects.Container[] = []; k: number; crying = 0; private t = 0; talkAt = 0;
  constructor(private s: Phaser.Scene, private art: Art, n: number, private tt: (k: string) => string) {
    const g = art.g, h = g.H - g.crowd; this.k = Math.max(0.74, Math.min(1.12, h / 560)); const k = this.k, y1 = g.H - 138 * k, y2 = g.H - 288 * k; for (let i = 0; i < Math.min(6, Math.max(0, n - 6)); i++) this.seat(ROW2[i], X2[i], y2 + (i % 2) * 14, k * 0.84, 120); this.seat('grump', 222, y1 + 6, k, 130); this.seat('granny', 368, y1 - 8, k, 130); this.seat('girl', 82, y1 + 8, k * 0.98, 131); this.seat('boy', 520, y1 + 10, k * 0.98, 131); this.seat('dog', 652, y1 + 34, k * 0.86, 132); this.seat('baby', 428, y1 + 82 * k, k * 0.66, 133);
  }
  private seat(kind: Seat, x: number, y: number, s: number, d: number): void {
    const S = this.s, F = FX[kind], im = (n: string, X: number, Y: number, z = 1): Img => S.add.image(X, Y, T(n)).setScale(z / 1.3), body = S.add.image(0, 0, T('seat.' + kind)).setOrigin(BUST.x / BUST.w, BUST.y / BUST.h).setScale(1 / 1.15), eyes = [im('pup', -F.ex, F.ey, 0.9), im('pup', F.ex, F.ey, 0.9)], mouth = im('mouth.smile', kind === 'dog' ? 0 : 1, F.my, F.mk), mits = kind === 'dog' || kind === 'baby' ? [] : [im('mit', -50, 96), im('mit', 50, 96).setFlipX(true)]; mits.forEach((m) => m.setTint({ girl: 0xe0584a, boy: 0x4a8ac8, granny: 0xf0b44a, grump: 0x8a8098, coach: 0xc8a070, lady: 0xffffff, red: 0xe06a3a, tall: 0x9a7ab8, twin: 0xf0d08a, tea: 0xe0586a }[kind as 'girl']));
    this.all.push({ k: kind, c: S.add.container(x, y, [body, ...eyes, mouth, ...mits]).setScale(s).setDepth(d).setBlendMode(Phaser.BlendModes.NORMAL), eyes, mouth, mits, hat: 0, x, y, s, ph: Math.random() * 6, f: F.base, ft: 0, lag: 0, next: null, nt: 0, blink: Math.random() * 3, pop: 0, quiet: 0 });
  }
  one(k: Seat): One | undefined { return this.all.find((o) => o.k === k); }
  /** everybody makes a face, one after another */
  feel(f: Face, sec: number, part = 1, spread = 0.35): void { for (const o of this.all) { if (o.k === 'grump' && f !== 'gasp') { if (o.f !== 'laugh') continue; } if (o.k === 'baby' && this.crying > 0) continue; if (Math.random() > part) continue; o.next = f; o.nt = Math.random() * spread; o.lag = sec * (0.75 + Math.random() * 0.5); } }
  laugh(level: number): void { if (level <= 0) { this.feel('bored', 1.8, 0.8); audio.play('pp.cricket', { volume: 0.9 }); return; } this.feel(level === 1 ? 'smile' : 'laugh', 0.9 + level * 0.5, 0.5 + level * 0.2); audio.play('pp.laugh' + level, { volume: 0.4 + level * 0.12 }); if (level === 3) this.clap(1.6, 0.35); }
  clap(sec = 2, part = 1): void { this.feel('clap', sec, part, 0.2); }
  gasp(): void { this.feel('gasp', 1.3, 1, 0.12); audio.play('pp.gasp', { volume: 0.7 }); }
  twitch(): void { const o = this.one('grump'); if (o) { o.pop = 0.6; audio.play('pp.harrumph', { volume: 0.7 }); } }
  burst(): void { const o = this.one('grump'); if (o) { o.next = 'laugh'; o.nt = 0.15; o.lag = 3.4; o.pop = 1.5; audio.play('pp.grump', { volume: 0.9 }); } }
  cry(on: boolean): void { this.crying = on ? 99 : 0; const b = this.one('baby'); if (!b) return; if (on) audio.play('pp.waa', { volume: 0.7 }); else { b.next = 'laugh'; b.nt = 0; b.lag = 2.2; audio.play('pp.coo', { volume: 0.8 }); } }
  shout(key: string, who?: Seat, ms = 1500): void { const o = this.one(who ?? (['girl', 'boy'] as const)[Math.floor(Math.random() * 2)]); if (!o || !o.c.visible) return; this.bub = this.bub.filter((b) => b.active); if (this.bub.length > 1) this.bub.shift()?.destroy(); this.bub.push(say(this.s, this.art.P, o.x, o.y - 74 * o.s, this.tt('k.' + key), ms, 1390, [0, W])); o.pop = 1; o.next = 'gasp'; o.nt = 0; o.lag = 0.8; audio.play(o.k === 'dog' ? 'pp.bark' : 'pp.kid', { volume: 0.55, pitch: o.k === 'boy' ? 0.86 : 1.05 }); this.talkAt = this.t; }
  set visible(v: boolean) { this.all.forEach((o) => o.c.setVisible(v)); if (!v) this.bub.forEach((b) => b.active && b.destroy()); }
  update(dt: number, px: number, py: number): void {
    this.t += dt; if (this.crying > 0 && Math.floor(this.t / 1.7) !== Math.floor((this.t - dt) / 1.7)) audio.play('pp.waa', { volume: 0.4 });
    for (const o of this.all) {
      const F = FX[o.k]; if (o.next && (o.nt -= dt) <= 0) { o.f = o.next; o.ft = o.lag; o.next = null; if (o.f === 'laugh') o.pop = Math.max(o.pop, 0.7); } if (o.ft > 0 && (o.ft -= dt) <= 0) o.f = F.base; let f = o.f; if (o.k === 'baby' && this.crying > 0) f = 'cry'; o.pop = Math.max(0, o.pop - dt * 1.4); o.blink -= dt; if (o.blink < -0.12) o.blink = 1.4 + Math.random() * 3;
      const T0 = this.t + o.ph, jolly = f === 'laugh', up = jolly ? Math.abs(Math.sin(T0 * 11)) * 9 : f === 'clap' ? Math.abs(Math.sin(T0 * 6)) * 5 : 0, dx = px - o.x, tilt = dx * 0.00012 + Math.sin(T0 * 0.9) * 0.018 + (jolly ? Math.sin(T0 * 11) * 0.05 : 0) + (f === 'bored' ? 0.09 : 0); o.c.setPosition(o.x, o.y - up - o.pop * 16 * Math.abs(Math.sin(o.pop * 7)) + (f === 'bored' ? 9 : 0)).setRotation(tilt).setScale(o.s, o.s * (1 + Math.sin(T0 * 1.6) * 0.007));
      const shut = o.blink < 0 && !jolly, tex = jolly ? 'happy' : f === 'cry' ? 'shut' : f === 'bored' ? 'shut' : shut ? 'shut' : 'pup', d = Math.hypot(dx, py - o.y) || 1, ex = (dx / d) * 6, ey = ((py - o.y) / d) * 5; for (let i = 0; i < 2; i++) o.eyes[i].setTexture(T(tex)).setPosition((i ? F.ex : -F.ex) + (tex === 'pup' ? ex : 0), F.ey + (tex === 'pup' ? ey : 0)).setScale((tex === 'pup' ? (f === 'gasp' ? 1.15 : 0.92) : 0.8) / 1.3);
      const m = f === 'laugh' || f === 'clap' ? 'laugh' : f === 'gasp' ? 'o' : f === 'bored' ? (Math.sin(T0 * 0.7) > 0.4 ? 'o' : 'flat') : f === 'cry' ? 'sad' : f === 'sour' ? 'sad' : f === 'calm' ? 'shy' : 'smile'; o.mouth.setTexture(T('mouth.' + m)).setScale(F.mk / 1.3, (F.mk / 1.3) * (f === 'cry' ? 1.2 + 0.2 * Math.sin(T0 * 20) : 1)); if (o.k === 'grump') o.mouth.setVisible(f === 'laugh' || f === 'gasp');
      if (o.mits.length) { const c = f === 'clap', g2 = f === 'gasp', q = Math.abs(Math.sin(T0 * 12)); for (let i = 0; i < 2; i++) { const s = i ? 1 : -1, X = c ? s * (13 + q * 26) : g2 ? s * 40 : s * 52, Y = c ? 66 : g2 ? 34 : 118; const M = o.mits[i]; M.x += (X - M.x) * Math.min(1, dt * 22); M.y += (Y - M.y) * Math.min(1, dt * 14); } }
    }
  }
  destroy(): void { this.bub.forEach((b) => b.active && b.destroy()); this.all.forEach((o) => o.c.destroy()); this.all = []; }
}
