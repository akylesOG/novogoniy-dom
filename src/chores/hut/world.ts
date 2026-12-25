import Phaser from 'phaser';
import { LOOK_TEX } from '../../core/look';
import { quality } from '../../core/quality';
import { H, W, FONT_UI } from '../../core/style';
import { addMountain, every, paintPathLamp, paintSteps, type Mountain } from '../../mountain';
import { SPOTS, type Room, type Up } from './data';
import { houseJobs, minis, PAD } from './house';

type Img = Phaser.GameObjects.Image; type Box = Phaser.GameObjects.Container;
/** the way of the lost ones, up to the lamp of the hut: x, y as shares of the slope screen */
export const TRAIL = [150, 0.93, 420, 0.86, 610, 0.77, 470, 0.68, 200, 0.6, 110, 0.5, 300, 0.42, 560, 0.35, 600, 0.26, 420, 0.17, 368, 0.05];
export interface World {
  M: Mountain; s: number; ox: number; oy: number;
  /** layers in house units, back to front */ back: Box; pads: Box; dolls: Box; front: Box; top: Box; fxl: Box;
  im(key: string, x: number, y: number, k?: number): Img; hx(x: number): number; hy(y: number): number; ux(x: number): number; uy(y: number): number;
  fx(key: string, x: number, y: number, o?: { vx?: number; vy?: number; g?: number; life?: number; s0?: number; s1?: number; a?: number; tint?: number; spin?: number; sway?: number }): void;
  puff(x: number, y: number, n: number, tint: number, sp?: number, s?: number): void;
  /** live state of the house, eased by itself */ fire: number; cold: Record<Room, number>; shut: number; doorOpen: number; storm: number; dark: number; dawn: number; lampLit: number; swing: number;
  door: Img; quilts: Record<string, Img>; shutter: Img; lamp: Img;
}

/** The place: sky, storm, the slope below and the cut-open hut with everything in it that moves by itself */
export function buildWorld(scene: Phaser.Scene, up: readonly Up[], fir: boolean): World {
  const s = Math.min(1, (H - 206) / 1112), ox = (W - 720 * s) / 2, oy = H - 1104 * s - Math.min(44, H * 0.028), py = (k: number) => H + H * k;
  const M = addMountain(scene, {
    id: 'hut', seed: 57, time: 'night', height: H * 2, horizon: H * 0.6, far: 0.5, snow: 0.6, clouds: 2, village: true, aurora: { mood: 'emerald', y: H * 0.26, h: H * 0.32, energy: 0.8 }, snowfall: 0.7,
    sculpt: (g) => {
      const b = oy + 1080 * s; g.rock([-60, b - 260, 40, b - 60, 40, b + 40, 690, b + 40, 690, b - 30, W + 60, b - 330, W + 60, H * 2 + 60, -60, H * 2 + 60]); g.snow([-60, b - 280, 24, b - 60, 10, b + 26, -60, b + 40]).snow([W + 60, b - 350, W - 14, b - 90, W - 8, b + 26, W + 60, b + 40]).snow([-60, b + 16, W + 60, b + 14, W + 60, b + 60, 500, b + 52, 240, b + 66, -60, b + 56]);
      const p: number[] = []; for (let i = 0; i < TRAIL.length; i += 2) p.push(TRAIL[i], py(TRAIL[i + 1]) + 26); g.shelf(p, 92); for (const [x, y, rx] of [[620, 0.55, 200], [60, 0.75, 180], [380, 0.55, 160], [90, 0.3, 200], [660, 0.12, 170], [360, 0.78, 150]] as const) g.bulge(x, py(y), rx, 170, 0.65); for (const [x, y, w] of [[560, 0.52, 190], [60, 0.32, 200], [640, 0.92, 170]] as const) g.shelf([x - w / 2, py(y), x + w / 2, py(y) - 14], 40);
    },
    fixtures: [{ y0: py(0.0), y1: py(0.2), paint: (c, P) => { paintPathLamp(c, P, 368, py(0.075), 1.1); } }, { y0: py(0), y1: py(1), paint: (c, P) => { const p: number[] = []; for (let j = 0; j < TRAIL.length; j += 2) p.push(TRAIL[j], py(TRAIL[j + 1]) + 10); paintSteps(c, P, p); } }], lights: [{ x: 380, y: py(0.03), r: 300 }],
  });
  const layer = (d: number): Box => scene.add.container(ox, oy).setScale(s).setDepth(d).setBlendMode(Phaser.BlendModes.NORMAL), back = layer(100), pads = layer(150), dolls = layer(200), front = layer(300), fxl = layer(400), top = layer(500);
  const im = (key: string, x: number, y: number, k = 0.5): Img => scene.add.image(x, y, M.key(key)).setScale(k);
  const w = { M, s, ox, oy, back, pads, dolls, front, top, fxl, im, hx: (x: number) => ox + x * s, hy: (y: number) => oy + y * s, ux: (x: number) => (x - ox) / s, uy: (y: number) => (y - oy) / s, fire: 2, cold: { attic: 0, up: 0, hall: 0, cellar: 0 }, shut: 0, doorOpen: 0, storm: 0, dark: 0, dawn: 0, lampLit: 1, swing: 0, quilts: {} } as unknown as World;
  // sky under the storm, and the rose of the morning
  const gloom = scene.add.image(0, 0, 'px').setOrigin(0).setDisplaySize(W, H).setTint(0x0a1030).setScrollFactor(0).setDepth(-870).setAlpha(0), white = scene.add.image(0, 0, 'px').setOrigin(0).setDisplaySize(W, H).setTint(0x8aa4d0).setScrollFactor(0).setDepth(1290).setAlpha(0);
  const house = houseJobs(M.P, up, fir); for (const [n, f] of minis(M.P)) M.job(() => { M.texture(n, f()); }); house.jobs.forEach((j) => M.job(j));
  M.job(() => { const c = document.createElement('canvas'); c.width = 4; c.height = 128; const q = c.getContext('2d')!, g = q.createLinearGradient(0, 0, 0, 128); for (const [o, col] of [[0, '#8a70c0'], [0.22, '#e088ac'], [0.45, '#ffa898'], [0.7, '#ffd09a'], [1, '#ffe8c0']] as const) g.addColorStop(o, col); q.fillStyle = g; q.fillRect(0, 0, 4, 128); rose = scene.add.image(0, 0, M.texture('rose', c)).setOrigin(0).setDisplaySize(W, H * 0.75).setScrollFactor(0).setDepth(-865).setAlpha(0); });
  let rose: Img | undefined, flames: Img[] = [], glows: Img[] = [], halo: Img, rays: Img; const chill: [Room, Phaser.GameObjects.Graphics][] = [];
  M.job(() => {
    // behind the pane: night; in front of the house painting: everything that lives
    back.add([im('pane', 372, 465, 0.5), scene.add.image(-PAD.x, -PAD.y, M.texture('house', house.cv)).setOrigin(0)]);
    const pane = im('pane', 372, 465); back.add(pane); back.add(im('cross', 372, 465)); w.shutter = im('shutter', 431, 412).setOrigin(1, 0).setScale(0.16, 0.52); back.add(w.shutter);
    w.door = im('door', 596, 729).setOrigin(0, 0).setScale(0.475, 0.5); back.add(w.door);
    for (let i = 0; i < 3; i++) { const f = im('flame', 356 + i * 24, 890).setOrigin(0.5, 0.97); flames.push(f); back.add(f); }
    for (const r of ['attic', 'up', 'hall', 'cellar'] as Room[]) { const g = scene.add.graphics().fillStyle(0x2a58d8, 1); if (r === 'attic') g.fillTriangle(360, 66, 676, 334, 44, 334); else g.fillRect(38, r === 'up' ? 347 : r === 'hall' ? 630 : 918, 644, r === 'up' ? 266 : r === 'hall' ? 272 : 168); g.setAlpha(0); back.add(g); chill.push([r, g]); }
    for (const [x, y, r, a] of [[380, 850, 230, 0.55], [476, 480, 190, 0.3], [476, 270, 150, 0.25]] as const) { const g = scene.add.image(x, y, LOOK_TEX.bloom).setDisplaySize(r * 2, r * 2).setTint(0xff9436).setBlendMode(Phaser.BlendModes.ADD); g.setData('a', a); glows.push(g); back.add(g); }
    SPOTS.filter((q) => q.kind === 'lie' && (!q.need || up.includes(q.need))).forEach((q, i) => { const b = im('quilt' + (i % 4), q.x + 14 * q.dir, q.y + 7).setOrigin(0.5, 0.93).setFlipX(q.dir < 0); w.quilts[q.id] = b; front.add(b); });
    back.add([im('pot', 545, 822, up.includes('pot') ? 0.6 : 0.46), im('logs', 606, 1056)]);
    w.lamp = im('lamp', 548, 628).setOrigin(0.5, 0); front.add(w.lamp); halo = scene.add.image(548, 692, LOOK_TEX.bloom).setDisplaySize(420, 420).setTint(0xffb050).setBlendMode(Phaser.BlendModes.ADD); front.add(halo);
    rays = scene.add.image(372, 480, LOOK_TEX.bloom).setDisplaySize(760, 520).setTint(0xff9aa8).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0); front.add(rays);
  });
  const dark = scene.add.image(0, 0, 'px').setOrigin(0).setDisplaySize(W, H).setTint(0x0a0c34).setDepth(600).setAlpha(0), ember = scene.add.image(w.hx(380), w.hy(850), LOOK_TEX.bloom).setDisplaySize(620 * s, 560 * s).setTint(0xff7a2a).setBlendMode(Phaser.BlendModes.ADD).setDepth(601).setAlpha(0);
  // one pool for every small thing that flies
  interface F { i: Img; t: number; l: number; vx: number; vy: number; g: number; a: number; s0: number; s1: number; spin: number; sway: number; x: number }
  const pool: F[] = [], free: F[] = []; const cap = (): number => (quality.level === 2 ? 46 : 110);
  w.fx = (key, x, y, o = {}) => { let f = free.pop(); if (!f) { if (pool.length >= cap()) return; f = { i: scene.add.image(0, 0, 'dot') } as F; fxl.add(f.i); pool.push(f); } const own = key.startsWith('hut:'); f.i.setTexture(own ? M.key(key.slice(4)) : key).setPosition(x, y).setVisible(true).setTint(o.tint ?? 0xffffff).setAngle(0); Object.assign(f, { t: 0, l: o.life ?? 0.9, vx: o.vx ?? 0, vy: o.vy ?? 0, g: o.g ?? 0, a: o.a ?? 1, s0: o.s0 ?? 0.5, s1: o.s1 ?? o.s0 ?? 0.5, spin: o.spin ?? 0, sway: o.sway ?? 0, x }); f.i.setAlpha(0); };
  w.puff = (x, y, n, tint, sp = 90, z = 0.5) => { for (let i = 0; i < n; i++) { const a = -Math.PI * Math.random(), v = sp * (0.4 + Math.random()); w.fx('dot', x + (Math.random() - 0.5) * 26, y, { vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 260, life: 0.45 + Math.random() * 0.4, s0: z * (0.5 + Math.random() * 0.6), s1: 0.05, tint }); } };
  let gust = 2, ex: Record<Room, number> = { attic: 0, up: 0, hall: 0, cellar: 0 }, fi = 2, gl = 0, da = 0, dw = 0, sh = 0, dr = 0, ll = 1, sw = 0, sv = 0;
  const streaks = scene.add.particles(0, 0, LOOK_TEX.streak, { x: { min: -60, max: W + 260 }, y: -40, speedX: { min: -420, max: -260 }, speedY: { min: 520, max: 820 }, rotate: 28, scaleX: { min: 0.2, max: 0.5 }, scaleY: { min: 0.5, max: 1.3 }, alpha: { start: 0.55, end: 0.25 }, lifespan: 2600, frequency: 40, tint: 0xdfeaff } as Phaser.Types.GameObjects.Particles.ParticleEmitterConfig).setScrollFactor(0).setDepth(90); streaks.emitting = false; const near = scene.add.particles(0, 0, LOOK_TEX.streak, { x: { min: -60, max: W + 300 }, y: -60, speedX: { min: -620, max: -420 }, speedY: { min: 760, max: 1150 }, rotate: 29, scaleX: { min: 0.4, max: 0.9 }, scaleY: { min: 1, max: 2.4 }, alpha: { min: 0.12, max: 0.34 }, lifespan: 2200, frequency: 90, tint: 0xeaf2ff } as Phaser.Types.GameObjects.Particles.ParticleEmitterConfig).setScrollFactor(0).setDepth(1280); near.emitting = false;
  every(scene, (t, dt) => {
    for (const f of pool) if (f.i.visible) { f.t += dt; const k = f.t / f.l; if (k >= 1) { f.i.setVisible(false); free.push(f); continue; } f.vy += f.g * dt; f.x += f.vx * dt; f.i.setPosition(f.x + Math.sin(f.t * 5) * f.sway, f.i.y + f.vy * dt).setAlpha(f.a * Math.min(1, k * 7, (1 - k) * 2.6)).setScale(f.s0 + (f.s1 - f.s0) * k); f.i.angle += f.spin * dt; }
    if (!w.door) return; const e = (v: number, to: number, k: number) => v + (to - v) * Math.min(1, dt * k);
    fi = e(fi, w.fire, 2.4); flames.forEach((f, i) => { const k = Phaser.Math.Clamp(fi - i * 0.75, 0, 1.25) * (0.78 + 0.14 * Math.sin(t * 9 + i * 2) + 0.08 * Math.sin(t * 23 + i)); f.setScale(0.5 * (0.7 + k * 0.4), 0.62 * k).setAngle(Math.sin(t * 6 + i * 1.7) * 4).setAlpha(k > 0.05 ? 1 : 0); }); glows.forEach((g, i) => g.setAlpha((g.getData('a') as number) * (0.35 + fi * 0.26) * (0.93 + 0.07 * Math.sin(t * 7 + i)))); ember.setAlpha(da * (0.3 + fi * 0.12) * (0.92 + 0.08 * Math.sin(t * 5)));
    for (const [r, g] of chill) { ex[r] = e(ex[r], w.cold[r], 1.6); g.setAlpha(ex[r]); }
    gl = e(gl, w.storm, 0.7); gloom.setAlpha(gl * 0.62); white.setAlpha(gl * 0.1 * (1 + 0.4 * Math.sin(t * 0.9))); streaks.emitting = gl > 0.12 && quality.level < 2; near.emitting = gl > 0.4 && quality.level < 2; streaks.frequency = 90 - gl * 72; if (M.sky) M.sky.energy = 0.85 * (1 - gl * 0.85) * (1 - dw); da = e(da, w.dark, 1.4); dark.setAlpha(da); dw = e(dw, w.dawn, 0.7); rose?.setAlpha(dw * 0.94); rays.setAlpha(dw * 0.5); ll = e(ll, w.lampLit, 5); halo.setAlpha(0.42 * ll * (0.96 + 0.04 * Math.sin(t * 4)));
    gust -= dt * (0.25 + gl); if (gust < 0 && gl > 0.2) { gust = 2 + Math.random() * 2.4; M.gust(-1, 0.5 + gl * 0.5); sv += 70 * gl; w.swing += gl * 40; }
    sv += (-sw * 14 - sv * 0.9 + M.wind * 24) * dt + w.swing * 0.2; w.swing *= 0.8; sw += sv * dt; w.lamp.setAngle(sw); halo.x = 548 - Math.sin(sw / 57) * 64; if (w.lampLit < 0.5) w.lamp.setTint(0x5a5a80); else w.lamp.clearTint();
    sh = e(sh, w.shut, 14); w.shutter.setScale(0.15 + 0.85 * sh, 0.52);
    dr = e(dr, w.doorOpen, 9); w.door.setScale(0.475 * (1 - dr * 0.8), 0.5);
    for (const q of Object.values(w.quilts)) { const on = !!q.getData('on'), k = e(q.getData('k') ?? 0, on ? 1 : 0, 12); q.setData('k', k); q.setScale(0.5 * (1 + k * 0.12), 0.5 * (0.42 + 0.72 * k) * (1 + (on ? Math.sin(t * 1.7 + q.x) * 0.025 : 0))); }
  });
  return w;
}

const inkC = '#3a2440';
/** One bubble at a time; what cannot be said now waits in a short line. */
export class Talk {
  private c: Box; private g: Phaser.GameObjects.Graphics; private tail: Phaser.GameObjects.Graphics; private t: Phaser.GameObjects.Text; private q: { text: string; at: () => [number, number]; ms: number; go?: () => void }[] = []; private left = 0; private at?: () => [number, number]; private h = 0; private w = 0;
  constructor(private s: Phaser.Scene, depth = 1500) { this.g = s.add.graphics(); this.tail = s.add.graphics().fillStyle(0xfff6e4, 1).fillTriangle(-12, -2, 12, -2, 0, 18); this.t = s.add.text(0, 0, '', { fontFamily: FONT_UI, fontSize: '27px', fontStyle: 'bold', color: inkC, align: 'center', wordWrap: { width: 400 }, lineSpacing: -2 }).setOrigin(0.5); this.c = s.add.container(0, 0, [this.g, this.tail, this.t]).setDepth(depth).setAlpha(0).setBlendMode(Phaser.BlendModes.NORMAL); }
  /** `at` gives the mouth in screen units every frame; now = push others aside */
  say(text: string, at: () => [number, number], o: { ms?: number; now?: boolean; go?: () => void } = {}): void { const it = { text, at, ms: o.ms ?? 1300 + text.length * 46, go: o.go }; if (o.now) { this.q.length = 0; this.show(it); } else if (this.left <= 0 && !this.q.length) this.show(it); else if (this.q.length < 4) this.q.push(it); }
  get busy(): boolean { return this.left > 0 || this.q.length > 0; }
  skip(): void { this.left = Math.min(this.left, 0.01); }
  private show(it: (typeof this.q)[number]): void { this.t.setText(it.text); const w = (this.w = this.t.width + 42), h = (this.h = this.t.height + 24); this.at = it.at; this.left = it.ms / 1000; const [x, y] = it.at(), X = Phaser.Math.Clamp(x, w / 2 + 12, W - w / 2 - 12); this.tail.setPosition(Phaser.Math.Clamp(x - X, -w / 2 + 30, w / 2 - 30), h / 2); this.g.clear().fillStyle(0x140c28, 0.28).fillRoundedRect(-w / 2 + 2, -h / 2 + 5, w, h, 22).fillStyle(0xfff6e4, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 22); this.c.setPosition(X, y - h / 2 - 16).setScale(0.7); this.s.tweens.killTweensOf(this.c); this.s.tweens.add({ targets: this.c, scale: 1, alpha: 1, duration: 190, ease: 'Back.easeOut' }); it.go?.(); }
  update(dt: number): void { if (this.left <= 0) return; this.left -= dt; if (this.at) { const [x, y] = this.at(); this.c.setPosition(Phaser.Math.Clamp(x, this.w / 2 + 12, W - this.w / 2 - 12), Math.max(this.h / 2 + 150, y - this.h / 2 - 16)); this.tail.x = Phaser.Math.Clamp(x - this.c.x, -this.w / 2 + 30, this.w / 2 - 30); } if (this.left <= 0) { const n = this.q.shift(); if (n) this.show(n); else this.s.tweens.add({ targets: this.c, alpha: 0, duration: 160 }); } }
  clear(): void { this.q.length = 0; this.left = Math.min(this.left, 0.02); }
}
