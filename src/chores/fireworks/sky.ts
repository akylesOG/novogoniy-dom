import Phaser from 'phaser';
import { LOOK_TEX } from '../../core/look';
import { quality } from '../../core/quality';
import { H, W } from '../../core/style';
import { addDog, addFair, addFolk, FD, FOLK, type Fair, type Folk } from '../../fair';
import { T } from './art';
import { climb, mixc, open, RAD, spit } from './burst';
import { K, type Design, type Pellet, unpack } from './data';
import { Sparks } from './sparks';

const ADD = Phaser.BlendModes.ADD; type Im = Phaser.GameObjects.Image;
export const G = H - 326, FEET = G + 52, MUZZLE = G + 96;
interface Lamp { x: number; y: number; r: number; g: number; b: number; p: number; t: number; life: number; im: Im; R: number }
interface Puff { im: Im; x: number; y: number; t: number; life: number; r: number; a: number }
export interface Shot { d: Design; ps: Pellet[]; x: number; y: number; R: number; /** s to the opening */ t: number; quick: boolean; rot: number; loud: number; done?: (o: OpenEvent) => void; run?: { x: number; y: number; t: number; dir: number } }
export interface OpenEvent { d: Design; x: number; y: number; R: number; at: number; hidden: number; pierced: boolean; life: number }
export interface FireOpts { quick?: boolean; loud?: number; R?: number; T?: number; done?: (o: OpenEvent) => void; crooked?: boolean }

/**
 * The square on a winter night with the lamps put out. Every burst is a lamp of its own colour: the snow, the domes, the market and the faces
 * are drawn a second time in additive light and tinted by it, column by column; smoke stays, drifts, glows and hides what opens behind it.
 */
export class Sky {
  F: Fair; sparks!: Sparks; wind = 0; folk: { im: Folk; lit: Im; y: number }[] = []; pyro!: Folk; shots: Shot[] = []; /** 0…1, how brightly the square is lit right now */ glare = 0; clouds: { im: Im; lit: Im; x: number; y: number; w: number; h: number; open: number }[] = [];
  private lamps: Lamp[] = []; private pool: Im[] = []; private twins: { im: Im; x0: number; x1: number; k: number; a: [number, number, number]; b: [number, number, number] }[] = []; private puffs: Puff[] = []; private dog!: ReturnType<typeof addDog>;; t = 0; private col: [number, number, number] = [0, 0, 0];
  constructor(private s: Phaser.Scene, private snd: (n: string, v?: number, p?: number, pan?: number) => void) {
    this.F = addFair(s, { id: 'fireworks', seed: 23, time: 'night', ground: G, fir: { x: 596, h: Math.min(430, G - 330) }, garlands: 0, frame: false, snowfall: 0.35, lights: [{ x: 360, y: G + 70, r: 460, power: 0.5 }], market: 1 }); void FD; }
  /** people, sparks, smoke: one step per frame, so that opening never freezes */
  *settle(): Generator<void> {
    const s = this.s, F = this.F;
    // the second, additive coat of everything that can catch light
    const LIT: [string, number][] = [['skyline', 0.75], ['town', 0.85], ['row', 0.7], ['ground', 1], ['fir', 0.5]]; for (const o of [...s.children.list]) if (o instanceof Phaser.GameObjects.Image && o.blendMode !== ADD) { const hit = LIT.find(([k]) => o.texture.key === 'fair.fireworks.' + k); if (hit) this.twin(o, hit[1]); }
    const looks = [{ ...FOLK.coachman, back: true, seed: 71 }, { ...FOLK.granny, back: true, seed: 72 }, { ...FOLK.girl, seed: 73, hold: 'none' as const }, { ...FOLK.lady, back: true, seed: 74 }, { ...FOLK.boy, back: true, seed: 75 }, { ...FOLK.tea, seed: 76, hold: 'none' as const }, { ...FOLK.merchant, back: true, seed: 77 }, { ...FOLK.boy, coat: 0x8a3a6a, seed: 78, hold: 'none' as const }];
    for (let i = 0; i < looks.length; i++) { const l = looks[i], x = 40 + i * 78 + (i % 3) * 9, y = FEET - 16 + (i % 2) * 20 + ((i * 7) % 5) * 3, im = addFolk(s, F, l, x, y, 0.56, { depth: 100 + (i % 2) }); this.folk.push({ im, lit: this.shade(im), y }); if (i % 2) yield; }
    this.pyro = addFolk(s, F, { ...FOLK.pyro, seed: 80 }, 676, FEET + 60, 0.72, { depth: 118 }); this.folk.push({ im: this.pyro, lit: this.shade(this.pyro), y: FEET + 60 });
    this.sparks = new Sparks(s, 200); const n = [7, 6, 4][quality.level]; for (let i = 0; i < n; i++) this.pool.push(s.add.image(0, 0, LOOK_TEX.bloom).setBlendMode(ADD).setDepth(-880).setVisible(false));
    const m = [26, 18, 9][quality.level]; for (let i = 0; i < m; i++) this.puffs.push({ im: s.add.image(0, 0, T('puff')).setDepth(i % 3 ? 190 : 205).setVisible(false), x: 0, y: 0, t: 9, life: 0, r: 0, a: 0 });
    this.dog = addDog(s, F, FEET + 92, 0.95, 130);
  }
  private shade(im: Im): Im { return this.s.add.image(im.x, im.y, im.texture.key).setOrigin(im.originX, im.originY).setBlendMode(ADD).setDepth(im.depth + 0.5).setAlpha(0); }
  private twin(o: Im, k: number): void { const t = this.s.add.image(o.x, o.y, o.texture.key, o.frame.name).setOrigin(o.originX, o.originY).setScale(o.scaleX, o.scaleY).setDepth(o.depth + 0.05).setBlendMode(ADD).setVisible(false); this.twins.push({ im: t, x0: o.x - o.displayWidth * o.originX, x1: o.x + o.displayWidth * (1 - o.originX), k, a: [0, 0, 0], b: [0, 0, 0] }); }
  /** the lamps of the fair go out; the show can begin */
  private off = false;
  dark(on: boolean): void { if (on === this.off) return; this.off = on; if (on) { this.snd('fw.lamps', 0.8); this.F.sleep(); } else this.F.wake(900); }
  // ───────────── light ─────────────
  lamp(x: number, y: number, c: number, p: number, life: number, R: number): void {
    let im = this.pool.find((q) => !q.visible); if (!im) { const old = this.lamps.reduce((a, b) => (a.t / a.life > b.t / b.life ? a : b)); im = old.im; this.lamps.splice(this.lamps.indexOf(old), 1); }
    im.setVisible(true).setPosition(x, y).setTint(c).setAlpha(0).setDisplaySize(R * 5, R * 5); const m = Math.max((c >> 16) & 255, (c >> 8) & 255, c & 255, 1); this.lamps.push({ x, y, r: ((c >> 16) & 255) / m, g: ((c >> 8) & 255) / m, b: (c & 255) / m, p, t: 0, life, im, R });
  }
  /** colour of the light falling at x: summed, then softened in time, so that nothing ever flashes */
  private at(x: number, y: number, out: [number, number, number]): void { out[0] = out[1] = out[2] = 0; for (const l of this.lamps) { const dx = (x - l.x) / 300, dy = (y - l.y) / 900, q = (l.p * this.env(l)) / (1 + dx * dx + dy * dy); out[0] += l.r * q; out[1] += l.g * q; out[2] += l.b * q; } const m = Math.max(out[0], out[1], out[2]); if (m > 1) for (let i = 0; i < 3; i++) out[i] /= m; }
  private env(l: Lamp): number { const a = Math.min(1, l.t / 0.24), k = Math.max(0, 1 - l.t / l.life); return a * a * (3 - 2 * a) * Math.pow(k, 1.5); }
  // ───────────── smoke ─────────────
  private smoke(x: number, y: number, R: number, n: number): void { for (let i = 0; i < n; i++) { const p = this.puffs.reduce((a, b) => (a.life - a.t < b.life - b.t ? a : b)); p.x = x + (Math.random() - 0.5) * R * 1.1; p.y = y + (Math.random() - 0.5) * R * 0.8; p.t = 0; p.life = 8 + Math.random() * 4; p.r = R * (0.75 + Math.random() * 0.45); p.a = 0.3 + Math.random() * 0.14; p.im.setVisible(true).setAngle(Math.random() * 360).setFlipX(Math.random() < 0.5); } }
  /** 0…1: how much of a burst here would drown in smoke or cloud */
  haze(x: number, y: number): number { let q = 0; for (const p of this.puffs) if (p.t < p.life) { const d = Math.hypot(p.x - x, p.y - y) / (p.r * 0.9 + 1); if (d < 1) q += (1 - d) * p.im.alpha * 1.3; } return Math.min(1, q); }
  cloudAt(x: number, y: number): Sky['clouds'][0] | undefined { return this.clouds.find((c) => c.open < 0.4 && Math.abs(x - c.x) < c.w * 0.5 && Math.abs(y - c.y) < c.h * 0.62); }
  addCloud(x: number, y: number): void { const im = this.s.add.image(x, y, T('cloud')).setDepth(207).setAlpha(0), lit = this.s.add.image(x, y, T('cloud')).setDepth(207.5).setBlendMode(ADD).setAlpha(0); this.clouds.push({ im, lit, x, y, w: 400, h: 170, open: 0 }); this.s.tweens.add({ targets: im, alpha: 0.93, duration: 1600 }); }
  clearSky(): void { for (const c of this.clouds) { this.s.tweens.killTweensOf(c.im); this.s.tweens.add({ targets: [c.im, c.lit], alpha: 0, duration: 700, onComplete: () => { c.im.destroy(); c.lit.destroy(); } }); } this.clouds = []; }
  // ───────────── shells ─────────────
  fire(d: Design, x0: number, y0: number, x: number, y: number, o: FireOpts = {}): void {
    const T = o.T ?? (o.quick ? 0.62 : 0.95 + (y0 - y) / 1900), ps = unpack(d.p), quick = !!o.quick; this.snd('fw.thump', quick ? 0.4 : 0.9, 1.25 - d.w * 0.13, (x0 - 360) / 500); if (!quick) this.puffUp(x0, y0);
    const sh: Shot = { d, ps, x, y, R: o.R ?? RAD[d.w - 1], t: T, quick, rot: (Math.random() - 0.5) * 0.14, loud: o.loud ?? 1, done: o.done }; this.shots.push(sh);
    if (o.crooked) { sh.run = { x: x0, y: y0, t: 0, dir: x0 > 360 ? -1 : 1 }; sh.t = 3.1; this.dog.run(x0 + sh.run.dir * 60, sh.run.dir > 0 ? W + 180 : -180); this.snd('fw.whirl', 0.8); this.s.time.delayedCall(260, () => this.snd('fw.yap', 0.7)); return; }
    climb(this.sparks, x0, y0, x, y, T); if (!quick || Math.random() < 0.4) this.snd('fw.rise', quick ? 0.35 : 0.7, 0.9 + Math.random() * 0.25, (x - 360) / 500);
  }
  private puffUp(x: number, y: number): void { this.smoke(x, y - 26, 56, 1); spit(this.sparks, x, y - 8, 9, 130, 0xffd080, 90); this.lamp(x, y, 0xffa850, 0.3, 0.5, 60); }
  spit(x: number, y: number, n: number, v?: number, c?: number): void { spit(this.sparks, x, y, n, v, c); }
  private burst(q: Shot): void {
    const ps = q.ps, far = Math.max(0.12, (MUZZLE - q.y) / 2300), cl = this.cloudAt(q.x, q.y), strong = q.d.w === 3 || ps.filter((p) => p.k === K.comet).length > ps.length * 0.4, veil = cl && !strong ? 0.4 : 1, pan = (q.x - 360) / 500, hidden = Math.max(this.haze(q.x, q.y), cl && !strong ? 0.7 : 0), few = ps.length < 6;
    const o = open(this.sparks, ps, q.x, q.y, q.R, { rot: q.rot, wind: this.wind, lum: veil, rich: q.quick ? 0.7 : 1, flap: q.d.f === 'bird' }), pw = few ? 0.25 : 0.34 + 0.3 * Math.min(1, ps.length / 80) + q.d.w * 0.09; this.lamp(q.x, q.y, o.color, pw * veil, Math.min(3.2, o.life * 0.85), q.R); this.smoke(q.x, q.y, q.R, quality.level === 2 || q.quick ? 1 : 2);
    if (cl && strong) { cl.open = 0.5; this.s.tweens.add({ targets: [cl.im, cl.lit], scaleX: 1.9, scaleY: 1.5, duration: 1500, ease: 'Cubic.easeOut' }); this.s.tweens.add({ targets: cl, open: 1, duration: 1300 }); }
    const loud = q.loud * (few ? 0.35 : [0.5, 0.78, 1][q.d.w - 1]); this.s.time.delayedCall(far * 1000, () => this.snd(few ? 'fw.pfft' : 'fw.boom', loud, 1.3 - q.d.w * 0.16 + (Math.random() - 0.5) * 0.1, pan)); const cr = ps.filter((p) => p.k === K.crackle).length / ps.length, sp = ps.filter((p) => p.k === K.split).length / ps.length, wl = ps.filter((p) => p.k === K.willow).length / ps.length;
    if (cr > 0.08) this.s.time.delayedCall((1.16 + far) * 1000, () => this.snd('fw.crackle', Math.min(1, 0.35 + cr), 1, pan)); if (sp > 0.08) this.s.time.delayedCall((0.88 + far) * 1000, () => this.snd('fw.pops', Math.min(1, 0.4 + sp), 1, pan)); if (wl > 0.3) this.s.time.delayedCall((0.5 + far) * 1000, () => this.snd('fw.sizzle', 0.6, 1, pan)); if (!few) this.s.time.delayedCall(far * 1000 + 340, () => this.snd('fw.chime', 0.25 + 0.2 * Math.random(), [1, 1.125, 1.25, 1.5, 1.667][Math.floor(Math.random() * 5)], pan));
    q.done?.({ d: q.d, x: q.x, y: q.y, R: q.R, at: this.t, hidden, pierced: !!cl && strong, life: o.life });
  }
  cheer(k = 1): void { this.folk.forEach((f) => { if (Math.random() < k) this.s.time.delayedCall(Math.random() * 350, () => f.im.hop()); }); }
  update(dt: number): void {
    this.t += dt; this.sparks.tick(dt);
    for (let i = this.shots.length - 1; i >= 0; i--) { const q = this.shots[i]; q.t -= dt; if (q.run) { const r = q.run; r.t += dt; const u = r.t / 3.1, along = Math.min(1, u / 0.45); if (Math.floor(r.t * 3) !== Math.floor((r.t - dt) * 3)) this.lamp(r.x, r.y - 30, 0xffb060, 0.3, 0.9, 120); r.x += r.dir * 405 * dt * (u < 0.45 ? 1 : 0.1 - (u - 0.45) * 1.2); r.x = Math.max(60, Math.min(W - 60, r.x)); r.y = FEET + 46 + Math.sin(r.t * 11) * 22 - Math.pow(Math.max(0, u - 0.45) / 0.55, 1.4) * 520 + (1 - Math.min(1, along * 8)) * -30; spit(this.sparks, r.x + Math.sin(r.t * 23) * 8, r.y, quality.level === 2 ? 2 : 5, 105); q.x = r.x; q.y = r.y; } if (q.t <= 0) { this.shots.splice(i, 1); this.burst(q); } }
    for (let i = this.lamps.length - 1; i >= 0; i--) { const l = this.lamps[i]; l.t += dt; if (l.t >= l.life) { l.im.setVisible(false); this.lamps.splice(i, 1); } else l.im.setAlpha(Math.min(0.62, this.env(l) * l.p * 0.95)); }
    const ease = 1 - Math.exp(-dt * 9), O = this.col, hexOf = (a: [number, number, number], k: number): number => (Math.round(Math.min(1, a[0] * k) * 255) << 16) | (Math.round(Math.min(1, a[1] * k) * 255) << 8) | Math.round(Math.min(1, a[2] * k) * 255); let sum = 0;
    for (const w of this.twins) { this.at(w.x0, G, O); let m = 0; for (let i = 0; i < 3; i++) { w.a[i] += (O[i] - w.a[i]) * ease; m = Math.max(m, w.a[i]); } this.at(w.x1, G, O); for (let i = 0; i < 3; i++) { w.b[i] += (O[i] - w.b[i]) * ease; m = Math.max(m, w.b[i]); } sum = Math.max(sum, m); if (m < 0.012) { w.im.setVisible(false); continue; } const p = hexOf(w.a, w.k), q = hexOf(w.b, w.k); w.im.setVisible(true).setTint(p, q, p, q); }
    this.glare = sum; for (const f of this.folk) { this.at(f.im.x, G, O); const m = Math.max(O[0], O[1], O[2]); f.lit.setPosition(f.im.x, f.im.y).setScale(f.im.scaleX, f.im.scaleY).setAngle(f.im.angle).setFlipX(f.im.flipX).setVisible(f.im.visible && m > 0.01).setTint(hexOf(O, 1 / Math.max(m, 0.01))); f.lit.alpha += (Math.min(0.85, m * 1.1) - f.lit.alpha) * ease; }
    for (const p of this.puffs) { if (p.t >= p.life) { if (p.im.visible) p.im.setVisible(false); continue; } p.t += dt; const k = p.t / p.life; p.x += this.wind * 0.55 * dt; p.y -= 5 * dt; this.at(p.x, p.y, O); const L = Math.max(O[0], O[1], O[2]); p.im.setPosition(p.x, p.y).setScale((p.r * (1 + k * 0.9)) / 80).setAlpha(p.a * Math.min(1, p.t / 0.9) * Math.pow(1 - k, 1.2)).setTint(mixc(0x343860, hexOf(O, 1), Math.min(0.75, L))); }
    for (const c of this.clouds) { c.x += this.wind * 0.12 * dt; if (c.x < 150) c.x = 150; if (c.x > W - 150) c.x = W - 150; this.at(c.x, c.y, O); const m = Math.max(O[0], O[1], O[2]); c.im.setPosition(c.x, c.y); if (c.open > 0) c.im.setAlpha(0.93 * (1 - c.open)); c.lit.setPosition(c.x, c.y).setTint(hexOf(O, 1 / Math.max(0.01, m))).setAlpha(Math.min(0.8, m) * (1 - c.open)); }
  }
}
