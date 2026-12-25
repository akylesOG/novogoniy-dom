import Phaser from 'phaser';
import { audio } from '../core/audio';
import { LOOK_TEX } from '../core/look';
import { quality } from '../core/quality';
import { W } from '../core/style';
import { FD, type Fair } from './backdrop';
import type { FairFigure, FairShell } from './living';
import { blob, canvas, clamp, glow, hgrad, mix, rgba, taper, type Ctx } from './paint';
import { PERSON, paintPerson, personStamp, type PersonLook } from './people';
import { MORTARS, RIDE, SIZE, STAGE, WHEEL, figureStamp, paintCarouselBack, paintCarouselFront, petrushkaStamp } from './places';
import type { TownWindow } from './town';

const ADD = Phaser.BlendModes.ADD;
const loop = (scene: Phaser.Scene, f: (t: number, dt: number) => void): void => { const g = (_: number, dt: number) => f(scene.time.now, Math.min(dt, 50) / 1000); scene.events.on('update', g); scene.events.once('shutdown', () => scene.events.off('update', g)); };
/** Bake once under the scene's prefix, reuse by name. */
export function bake(scene: Phaser.Scene, F: Fair, name: string, w: number, h: number, draw: (c: Ctx) => void, k = 1): string { const key = `fair.${F.id}.${name}`; if (!scene.textures.exists(key)) { const [cv, c] = canvas(w * k, h * k); c.scale(k, k); c.lineCap = 'round'; c.lineJoin = 'round'; draw(c); F.texture(name, cv); } return key; }

// ───────────────────────────── townsfolk ─────────────────────────────
export type Folk = Phaser.GameObjects.Image & { hop(): void; stroll(a: number, b: number, speed?: number): void; stand(): void };
let folkN = 0;
/** A townsperson as one sprite: breathes, waddles when strolling, hops with joy. (x, y) = feet; s = scale (grown-up 230 high at 1). */
export function addFolk(scene: Phaser.Scene, F: Fair, look: PersonLook, x: number, y: number, s: number, o: { light?: number; depth?: number; res?: number } = {}): Folk {
  const k = o.res ?? clamp(s * 1.15, 0.4, 1.6), name = `folk.${look.seed ?? 0}.${look.coat.toString(16)}.${look.hat}.${look.hold ?? 0}.${look.back ? 'b' : 'f'}${o.light ?? 1}.${k.toFixed(2)}`, key = `fair.${F.id}.${name}`;
  if (!scene.textures.exists(key)) { const st = personStamp(F.P, look, k, o.light ?? 1), c = st.getContext('2d')!; c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'destination-over'; c.save(); c.translate(PERSON.w / 2 * k, PERSON.base * k); c.scale(1, 0.17); const g = c.createRadialGradient(0, 0, 0, 0, 0, 62 * k * (look.size ?? 1)); g.addColorStop(0, rgba(F.P.snowDeep, 0.75)); g.addColorStop(1, rgba(F.P.snowDeep, 0)); c.fillStyle = g; c.fillRect(-75 * k, -70 * k, 150 * k, 140 * k); c.restore(); F.texture(name, st); }
  const im = scene.add.image(x, y, key).setOrigin(0.5, PERSON.base / PERSON.h).setScale(s / k).setDepth(o.depth ?? Math.round(y / 10)) as Folk, S = s / k, ph = (folkN++ * 1.7) % 6; F.tinted(im);
  let walk: { a: number; b: number; v: number; d: number; wait: number } | null = null, hop = 0, st = 0;
  im.hop = () => { hop = 0.62; }; im.stand = () => { walk = null; }; im.stroll = (a, b, v = 34) => { walk = { a, b, v, d: ph > 3 ? 1 : -1, wait: ph / 2 }; };
  loop(scene, (t, dt) => {
    if (!im.active) return; let up = 0, ang = Math.sin(t / 1300 + ph) * 0.9;
    if (walk) { if (walk.wait > 0) walk.wait -= dt; else { im.x += walk.d * walk.v * dt; st += dt * (3.2 + walk.v / 14); up = Math.abs(Math.sin(st)) * 4 * s; ang = Math.sin(st) * 3; im.setFlipX(walk.d < 0); if (im.x > walk.b || im.x < walk.a) { walk.d = im.x > walk.b ? -1 : 1; walk.wait = 1.5 + (t % 3000) / 1000; } } }
    if (hop > 0) { hop -= dt; up += Math.abs(Math.sin(hop * 10.1)) * 20 * s; }
    im.setOrigin(0.5, (PERSON.base + up / s) / PERSON.h).setAngle(ang).setScale(S, S * (1 + Math.sin(t / 820 + ph) * 0.007));
  });
  return im;
}

/** Steam or smoke, warm where it leaves the light. */
export function addSteam(scene: Phaser.Scene, F: Fair, x: number, y: number, s = 1, depth = 60): { puff(): void } {
  const e = scene.add.particles(x, y, 'bokeh', { speedY: { min: -44 * s, max: -24 * s }, speedX: { min: -4, max: 15 }, scale: { start: 0.16 * s, end: 1.25 * s }, alpha: { start: 0.4, end: 0 }, lifespan: 3600, frequency: 430, tint: [0xffe0bc, mix(F.P.snowLit, 0xffd8c0, 0.4)] }).setDepth(depth).fastForward(3000);
  quality.bind(scene, (l) => { e.frequency = l === 2 ? 900 : 430; }); return { puff: () => { e.explode(14); } };
}
/** Gold motes rising and drifting through the light. */
export function addMotes(scene: Phaser.Scene, x: number, y: number, w: number, h: number, depth: number, tint: number[] = [0xffd890, 0xffb860, 0xfff2d0], factor = 1): void {
  const e = scene.add.particles(0, 0, 'glow', { x: { min: x - w / 2, max: x + w / 2 }, y: { min: y - h, max: y }, speedX: { min: -9, max: 9 }, speedY: { min: -20, max: -5 }, scale: { min: 0.035, max: 0.11 }, alpha: { onEmit: () => 0, onUpdate: (_p: unknown, _k: string, t: number) => Math.sin(t * Math.PI) }, lifespan: 3800, frequency: 170, tint, blendMode: 'ADD' }).setDepth(depth).setScrollFactor(factor, 1).fastForward(3000); quality.bind(scene, (l) => e.setVisible(l < 2));
}

// ───────────────────────────── the carousel ─────────────────────────────
export interface Carousel { boost(): void; speed: number }
/** The old carousel, turning. Restored figures ride in colour, the rest wait in bare wood. (x, y) = middle of its foot. */
export function addCarousel(scene: Phaser.Scene, F: Fair, x: number, y: number, s = 1, o: { figures?: FairFigure[]; lights?: number; depth?: number; seats?: number } = {}): Carousel {
  const P = F.P, z = SIZE.carousel, d = o.depth ?? 10, L = o.lights ?? 0, back = F.stamp('car.back', z, paintCarouselBack, x, y, s, { depth: d }), key = back.texture.key, t = scene.textures.get(key), fx = (z.w / 2 - 63) * s, fy = (z.base - 346) * s; t.add('col', 0, Math.round(fx), Math.round(fy), Math.round(126 * s), Math.round(290 * s));
  F.tinted(scene.add.image(x - 63 * s, y - 346 * s, key, 'col').setOrigin(0).setDepth(d + 0.4)); const front = F.stamp('car.front', z, paintCarouselFront, x, y, s, { depth: d + 0.9 }); void front;
  if (L < 1) { const dim = mix(0xa79cc4, 0xffffff, L); F.onLight(x, y - 300, (k) => front.setTint(mix(P.asleep, dim, k))); }
  const figs = [...(o.figures ?? [])], n = Math.max(o.seats ?? 6, figs.length), kinds = ['horse', 'deer', 'swan', 'bear', 'hare', 'fox'] as const; for (let i = figs.length; i < n; i++) figs.push({ k: kinds[i % 6], c: -1 });
  const ims = figs.map((f, i) => { const worn = f.c < 0, k = `car.f${i}`; return scene.add.image(x, y, F.texture(k, figureStamp(P, f.k, worn ? 0xa8968c : f.c, f.d ?? P.red, worn))).setOrigin(95 / 170, 0.97); }); let a = 0.6, v = 0.32, kick = 0, on = 1; F.onLight(x, y - 150, (k) => { on = k; });
  const api: Carousel = { boost: () => { kick = 1; audio.play('jingle', { volume: 0.4 }); }, speed: v };
  loop(scene, (T, dt) => {
    v = api.speed * on; kick = Math.max(0, kick - dt * 0.35); a += dt * (v + kick * 1.5);
    ims.forEach((im, i) => { const q = a + (i / n) * Math.PI * 2, sn = Math.sin(q), cs = Math.cos(q), k = (0.97 + 0.17 * sn) * s, turn = Math.max(0.34, Math.min(1, Math.abs(sn) * 1.5)); im.setPosition(x + cs * RIDE.rx * s, y + (RIDE.y + 40 + sn * RIDE.ry) * s + Math.sin(T / 420 + i * 2.2) * 8 * s * (0.3 + on * 0.7)).setScale(k * turn * (sn > 0 ? -1 : 1), k).setDepth(d + (sn < 0 ? 0.2 : 0.5) + sn * 0.1).setTint(mix(P.asleep, mix(0xa88cb0, 0xffffff, clamp((sn + 1) * 0.75)), on)); });
  });
  return api;
}

// ───────────────────────────── fireworks ─────────────────────────────
/** Points of a shell figure on the unit disc. */
function figure(k: FairShell['k'], n: number): [number, number][] {
  return Array.from({ length: n }, (_, i): [number, number] => { const u = i / n, a = u * Math.PI * 2;
    if (k === 'ring') return [Math.cos(a), Math.sin(a) * 0.9]; if (k === 'heart') { const t = a; return [Math.pow(Math.sin(t), 3), -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16]; }
    if (k === 'star') { const p = u * 10, j = Math.floor(p), f = p - j, R = (m: number) => (m % 2 ? 0.45 : 1), A = (m: number) => -Math.PI / 2 + (m * Math.PI) / 5; return [Math.cos(A(j)) * R(j) * (1 - f) + Math.cos(A(j + 1)) * R(j + 1) * f, Math.sin(A(j)) * R(j) * (1 - f) + Math.sin(A(j + 1)) * R(j + 1) * f]; }
    if (k === 'snowflake') { const arm = i % 6, m = Math.floor(i / 6), L = Math.floor(n / 6), q = (arm * Math.PI) / 3 + Math.PI / 6, f = (m + 1) / L; if (m % 4 === 3) { const b = m % 8 === 3 ? 1 : -1; return [Math.cos(q) * f * 0.75 + Math.cos(q + b) * 0.2, Math.sin(q) * f * 0.75 + Math.sin(q + b) * 0.2]; } return [Math.cos(q) * f, Math.sin(q) * f]; }
    const R = Math.sqrt((i * 0.618) % 1) * 0.45 + 0.55, g = i * 2.39996; return [Math.cos(g) * R, Math.sin(g) * R]; });
}
/** One shell opening at (x, y): a single blitter, gone after two seconds. `from` = where its rocket starts. */
export function burstShell(scene: Phaser.Scene, F: Fair, shell: FairShell, x: number, y: number, o: { r?: number; depth?: number; factor?: number; from?: { x: number; y: number }; quiet?: boolean } = {}): void {
  const key = bake(scene, F, 'spk', 22, 22, (c) => { glow(c, 11, 11, 11, 0xffffff, 1); c.fillStyle = '#fff'; blob(c, 11, 11, 2.2, 2.2); }), f = o.factor ?? 0.3, D = o.depth ?? FD.skyline + 2, R = (o.r ?? 130) * (shell.z ?? 1);
  const open = () => {
    const n = quality.level === 2 ? 42 : 78, pts = figure(shell.k, n), b = scene.add.blitter(0, 0, key).setBlendMode(ADD).setDepth(D).setScrollFactor(f, 1), willow = shell.k === 'willow', bobs = pts.map((_, i) => { const q = b.create(x - 11, y - 11); q.setTint(shell.c[(shell.k === 'peony' ? (i % 3 ? 0 : 1) : Math.floor(i / 6)) % shell.c.length]); return q; });
    const fl = scene.add.image(x, y, LOOK_TEX.bloom).setDisplaySize(R * 6, R * 6).setTint(shell.c[0]).setBlendMode(ADD).setDepth(D - 1).setScrollFactor(f, 1).setAlpha(0.6), st = { t: 0 }; scene.tweens.add({ targets: fl, alpha: 0, duration: 900, onComplete: () => fl.destroy() }); if (!o.quiet) audio.play('firework', { volume: 0.22 });
    scene.tweens.add({ targets: st, t: 1, duration: willow ? 2600 : 2000, onUpdate: () => { const t = st.t, e = 1 - Math.pow(1 - Math.min(1, t * 1.5), 3), drop = (willow ? 130 : 46) * t * t; bobs.forEach((q, i) => { q.x = x - 11 + pts[i][0] * R * e; q.y = y - 11 + pts[i][1] * R * e + drop * (willow ? 0.6 + (i % 5) * 0.16 : 1); q.alpha = clamp((1 - t) * 1.7) * (0.65 + 0.35 * Math.sin(t * 40 + i * 1.9)); }); }, onComplete: () => b.destroy() });
  };
  if (!o.from) { open(); return; }
  const r = scene.add.image(o.from.x, o.from.y, key).setBlendMode(ADD).setScale(1.2, 2.4).setTint(0xffe0a0).setDepth(D).setScrollFactor(f, 1); scene.tweens.add({ targets: r, x, y, duration: 760, ease: 'Quad.easeOut', onComplete: () => { r.destroy(); open(); } });
}
/** The Catherine wheel of the pyrotechnician spitting sparks for a moment. (x, y, s) as in paintFireworks. */
export function spinWheel(scene: Phaser.Scene, x: number, y: number, s = 1, depth = 60): void {
  const cx = x + WHEEL.x * s, cy = y + WHEEL.y * s, st = { a: 0 }, e = scene.add.particles(0, 0, 'dot', { lifespan: 620, speed: { min: 60, max: 210 }, scale: { start: 0.2, end: 0 }, gravityY: 180, tint: [0xffe6a0, 0xffb040, 0xff7a4a], blendMode: 'ADD', emitting: false }).setDepth(depth);
  audio.play('fizz', { volume: 0.4 }); scene.tweens.add({ targets: st, a: 24, duration: 2300, ease: 'Sine.easeInOut', onUpdate: () => { for (const q of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) e.emitParticleAt(cx + Math.cos(st.a + q) * 46 * s, cy + Math.sin(st.a + q) * 46 * s, 1); }, onComplete: () => scene.time.delayedCall(700, () => e.destroy()) });
}
export const mortarAt = (x: number, y: number, s: number, i: number) => ({ x: x + MORTARS[i % 3].x * s, y: y + MORTARS[i % 3].y * s });

// ───────────────────────────── small theatre ─────────────────────────────
/** Petrushka alive on the booth's stage (cropped by it). `say()` = a burst of antics. */
export function addPetrushka(scene: Phaser.Scene, F: Fair, x: number, y: number, s = 1, depth = 12): { act(): void } {
  const key = F.texture('petrushka', petrushkaStamp(F.P)), bot = y + STAGE.y * s, im = scene.add.image(x, bot, key).setOrigin(0.5, 1).setScale(0.8 * s).setDepth(depth); F.tinted(im); let act = 0;
  loop(scene, (t, dt) => { act = Math.max(0, act - dt); const w = act > 0 ? 2.6 : 1, dip = Math.max(0, Math.sin(t / 3100) - 0.93) * 900, hide = clamp(dip + Math.abs(Math.sin(t / (act > 0 ? 130 : 420))) * 8 * w, 0, 120); im.setPosition(x + Math.sin(t / (act > 0 ? 260 : 900)) * 42 * s, bot).setAngle(Math.sin(t / (act > 0 ? 120 : 380)) * 6 * w).setScale(0.8 * s * (Math.cos(t / 900) > 0 ? 1 : -1), 0.8 * s); im.setCrop(0, 0, 130, 150 - hide); im.y = bot + hide * 0.8 * s; });
  return { act: () => { act = 2.4; } };
}
/** A couple waltzing on the ice with their reflection. Ellipse centre and radii as the ice. */
export function addSkaters(scene: Phaser.Scene, F: Fair, x: number, y: number, rx: number, ry: number, s: number, o: { depth?: number; a?: PersonLook; b?: PersonLook; name?: string } = {}): { spin(): void; image: Phaser.GameObjects.Image } {
  const w = 230, h = 250, k = s * 1.1, [cv, c] = canvas(w * k, h * k); c.scale(k, k); c.lineCap = 'round'; paintPerson(c, F.P, 82, 232, 0.86, o.a ?? { coat: 0x27507a, hat: 'ushanka', hatCol: 0x7a5a48, seed: 71 }, 1); paintPerson(c, F.P, 146, 232, 0.82, o.b ?? { coat: 0xc23a52, hat: 'papakha', hatCol: 0xf4ece8, trim: 0xffffff, skirt: true, seed: 72 }, -1); c.fillStyle = rgba(0xf0e2d2); blob(c, 114, 154, 9, 8); c.strokeStyle = rgba(0xdce8ff); c.lineWidth = 3; for (const q of [66, 98, 131, 161]) { c.beginPath(); c.moveTo(q - 13, 237); c.lineTo(q + 13, 237); c.stroke(); }
  const key = F.texture(o.name ?? 'skaters', cv), d = o.depth ?? 6, im = scene.add.image(x, y, key).setOrigin(0.5, 0.95).setDepth(d), re = scene.add.image(x, y, key).setOrigin(0.5, 0.95).setFlipY(true).setDepth(d - 1); F.tinted(im); F.tinted(re); let a = 1, sp = 0;
  loop(scene, (_t, dt) => { a += dt * 0.42; sp = Math.max(0, sp - dt); const sn = Math.sin(a), px = x + Math.cos(a) * rx * 0.72, py = y + sn * ry * 0.5 + ry * 0.12, z = (1 + sn * 0.09) / 1.1, f = sp > 0 ? Math.cos(sp * 13) : clamp(-sn * 3, -1, 1) || 1, sx = Math.sign(f) * Math.max(0.3, Math.abs(f)) * z; im.setPosition(px, py).setScale(sx, z).setAngle(sp > 0 ? 0 : sn * 5); re.setPosition(px, py + 3).setOrigin(0.5, 0.05).setScale(sx, z * 0.5).setAlpha(0.24); });
  return { spin: () => { sp = 1.45; }, image: im };
}
function paintDog(c: Ctx, pose: number): void {
  const A = 0xc8803c, D = 0x7a4420, L = 0xffd8a0; const leg = (...p: number[]) => { c.fillStyle = rgba(D); taper(c, p, 13, 8); }; if (pose === 0) { leg(44, 66, 26, 84, 10, 90); leg(52, 66, 34, 88, 22, 96); leg(98, 64, 122, 78, 136, 78); leg(92, 66, 112, 88, 126, 92); } else { leg(44, 66, 58, 86, 72, 96); leg(50, 66, 48, 90, 60, 100); leg(98, 64, 88, 88, 76, 98); leg(92, 66, 80, 86, 68, 90); }
  c.fillStyle = hgrad(c, 20, 140, D, A, L); blob(c, 70, 56, 38, 19, pose ? 0.06 : -0.08); c.beginPath(); c.moveTo(36, 48); c.bezierCurveTo(14, 44, 6, 26, 22, 16); c.bezierCurveTo(16, 32, 30, 36, 44, 44); c.fill(); for (let i = 0; i < 26; i++) { c.strokeStyle = rgba(i % 2 ? L : D, 0.5); c.lineWidth = 2; const x = 38 + (i * 17) % 62, y = 46 + (i * 7) % 24; c.beginPath(); c.moveTo(x, y); c.lineTo(x - 7, y + 4); c.stroke(); }
  c.fillStyle = rgba(A); blob(c, 112, 38, 19, 17); c.fillStyle = rgba(D); blob(c, 98, 34, 8, 15, 0.5); c.fillStyle = rgba(L); blob(c, 126, 45, 13, 8); c.fillStyle = '#241430'; blob(c, 137, 42, 4.4, 3.6); blob(c, 116, 34, 2.8, 3.6); c.fillStyle = '#fff'; blob(c, 117, 32.6, 1, 1.2); c.fillStyle = '#c8322e'; taper(c, [97, 50, 104, 58, 112, 60], 8, 7);
  for (let i = 0; i < 5; i++) { const x = 128 - i * 17, y = 58 + Math.sin(i * 0.9 + pose) * 8 + i * 3; c.save(); c.translate(x, y); c.rotate(-0.3 + (i % 2) * 0.6); c.fillStyle = rgba(0x9a2c1c); c.beginPath(); c.roundRect(-9, -5, 18, 11, 5); c.fill(); c.fillStyle = rgba(0xe86a48); c.beginPath(); c.roundRect(-7, -4, 13, 4, 2); c.fill(); c.restore(); }
}
/** The dog that has stolen a string of sausages. `run()` = across the square and away. */
export function addDog(scene: Phaser.Scene, F: Fair, y: number, s = 1, depth = 125): { image: Phaser.GameObjects.Image; run(from: number, to: number, done?: () => void): void; readonly busy: boolean } {
  const [cv, c] = canvas(300, 108); c.lineCap = 'round'; paintDog(c, 0); c.translate(150, 0); paintDog(c, 1); const key = F.texture('dog', cv), t = scene.textures.get(key); t.add('0', 0, 0, 0, 150, 108); t.add('1', 0, 150, 0, 150, 108); const im = scene.add.image(-400, y, key, '0').setOrigin(0.5, 0.95).setDepth(depth).setVisible(false); let busy = false;
  return { image: im, get busy() { return busy; }, run(from, to, done) { if (busy) return; busy = true; im.setVisible(true).setPosition(from, y); const d = Math.sign(to - from), q = { t: 0 }; scene.tweens.add({ targets: q, t: 1, duration: (Math.abs(to - from) / 430) * 1000, onUpdate: () => { const p = q.t * Math.abs(to - from) / 74; im.x = from + (to - from) * q.t; im.y = y - Math.abs(Math.sin(p)) * 17; im.setFrame(Math.sin(p * 2) > 0 ? '0' : '1').setScale(s * d, s).setAngle(Math.cos(p * 2) * 5 * d); }, onComplete: () => { busy = false; im.setVisible(false); done?.(); } }); } };
}

/** Frost flowers over the ice (shown by `run`, then they melt). */
export function addFrost(scene: Phaser.Scene, F: Fair, x: number, y: number, rx: number, ry: number, depth = 4): { run(): void } {
  const k = 0.6, [cv, c] = canvas(rx * 2 * k, rx * 2 * k), R = rx * k; c.translate(R, R); c.lineCap = 'round'; const br = (px: number, py: number, a: number, L: number, w: number, d: number) => { const X = px + Math.cos(a) * L, Y = py + Math.sin(a) * L; c.strokeStyle = rgba(0xe4f6ff, 0.85); c.lineWidth = w; c.beginPath(); c.moveTo(px, py); c.lineTo(X, Y); c.stroke(); if (d > 0) for (const f of [0.35, 0.6, 0.85]) for (const q of [-1, 1]) br(px + (X - px) * f, py + (Y - py) * f, a + q * 0.95, L * 0.36 * (1.2 - f * 0.6), w * 0.6, d - 1); }; for (let i = 0; i < 8; i++) br(0, 0, (i * Math.PI) / 4, R * 0.93, 3, 2); glow(c, 0, 0, R, 0x8ad0ff, 0.35);
  const im = scene.add.image(x, y, F.texture('frost', cv)).setBlendMode(ADD).setDepth(depth).setAlpha(0); const sx = (rx * 2) / cv.width, sy = (ry * 2) / cv.height;
  return { run() { scene.tweens.killTweensOf(im); im.setScale(sx * 0.1, sy * 0.1).setAlpha(1); audio.play('sparkle', { volume: 0.6, pitch: 1.2 }); scene.tweens.add({ targets: im, scaleX: sx * 0.97, scaleY: sy * 0.97, duration: 900, ease: 'Cubic.easeOut' }); scene.tweens.add({ targets: im, alpha: 0, delay: 2600, duration: 1800 }); } };
}
/** A small burst of snowflakes / stars from a point. */
export function flurry(scene: Phaser.Scene, x: number, y: number, tint: number[], n = 16, depth = 1300, v = 150): void {
  const e = scene.add.particles(x, y, 'spark', { speed: { min: v * 0.3, max: v }, angle: { min: 0, max: 360 }, gravityY: 70, scale: { start: 0.85, end: 0 }, rotate: { min: 0, max: 180 }, lifespan: { min: 700, max: 1500 }, tint, blendMode: 'ADD', emitting: false }).setDepth(depth); e.explode(n); scene.time.delayedCall(1700, () => e.destroy());
}

/** Windows of the houses behind that have received a present: a lit tree or a waving child. */
export function addGiftWindows(scene: Phaser.Scene, F: Fair, n: number, near: number): Phaser.GameObjects.Image[] {
  if (n <= 0 || !F.windows.length) return []; const P = F.P, w = 64, h = 96, [cv, c] = canvas(w * 2, h);
  for (let i = 0; i < 2; i++) { c.save(); c.translate(i * w, 0); glow(c, 32, 50, 32, 0xffb850, 0.75, 46); c.fillStyle = rgba(P.goldLit); c.beginPath(); c.moveTo(14, 78); c.lineTo(14, 36); c.arc(32, 36, 18, Math.PI, 0); c.lineTo(50, 78); c.fill(); const g = c.createLinearGradient(0, 18, 0, 76); g.addColorStop(0, '#ffb040'); g.addColorStop(1, '#fff3c0'); c.fillStyle = g; c.beginPath(); c.moveTo(17, 76); c.lineTo(17, 36); c.arc(32, 36, 15, Math.PI, 0); c.lineTo(47, 76); c.fill();
    if (!i) { for (let k = 0; k < 4; k++) { c.fillStyle = rgba(mix(0x1f6a48, 0x3a9a5a, k / 3)); c.beginPath(); c.moveTo(32, 30 + k * 7); c.lineTo(22 - k * 1.6, 46 + k * 9); c.lineTo(42 + k * 1.6, 46 + k * 9); c.fill(); } for (let k = 0; k < 12; k++) { c.fillStyle = ['#ff5a4a', '#ffe27a', '#7ad8ff'][k % 3]; blob(c, 32 + Math.sin(k * 2.3) * (3 + k * 0.8), 40 + k * 2.9, 1.9, 1.9); } c.fillStyle = '#fff2a0'; blob(c, 32, 30, 3.4, 3.4); }
    else { c.fillStyle = '#c8322e'; c.beginPath(); c.roundRect(22, 58, 20, 20, 7); c.fill(); taper(c, [40, 62, 45, 50], 5.5, 4.5); c.fillStyle = '#ffd8b8'; blob(c, 32, 50, 9, 9); blob(c, 45.5, 48, 3, 3); c.fillStyle = '#7a4426'; c.beginPath(); c.ellipse(32, 46.5, 9.4, 6.5, 0, Math.PI, 0); c.fill(); c.fillStyle = '#2a1c34'; blob(c, 29, 51, 1.2, 1.5); blob(c, 35, 51, 1.2, 1.5); c.strokeStyle = '#a83a3a'; c.lineWidth = 1.3; c.beginPath(); c.arc(32, 53, 2.6, 0.2, 2.9); c.stroke(); } c.restore(); }
  const key = F.texture('gift', cv), t = scene.textures.get(key); t.add('0', 0, 0, 0, w, h); t.add('1', 0, w, 0, w, h);
  const f = F.townFactor || 1, nx = W / 2 + (near - W / 2) * f, order = [...F.windows].sort((a, b) => Math.abs(a.x - nx) + ((a.x * 7.3) % 190) - Math.abs(b.x - nx) - ((b.x * 7.3) % 190)), pick: TownWindow[] = []; for (const q of order) { if (pick.length >= n) break; if (pick.every((z) => Math.hypot(z.x - q.x, z.y - q.y) > 46)) pick.push(q); }
  return pick.map((q, i) => { const im = scene.add.image(q.x, q.y + 3, key, i % 3 === 1 ? '1' : '0').setOrigin(0.5, 0.8).setScale((q.h * 1.3) / 60).setScrollFactor(F.townFactor, 1).setDepth(FD.town + 1); F.onLight(near, q.y - 200, (k) => im.setAlpha(k)); if (i % 3 === 1) scene.tweens.add({ targets: im, angle: { from: -3, to: 3 }, duration: 420, yoyo: true, repeat: -1, repeatDelay: 300 }); return im; });
}

/** The great fir mirrored in a sheet of ice: rippled gold, faded at the shore. Needs `fir` and an `ice` given to addFair. */
export function addMirror(scene: Phaser.Scene, F: Fair, ice: { x: number; y: number; rx: number; ry: number }, alpha = 0.85): Phaser.GameObjects.Image | null {
  const fir = F.fir; if (!fir) return null; const k = 0.5, w = Math.min(ice.rx * 1.5, 470), h = ice.ry * 1.96, [out] = canvas(w * k, h * k), key = F.texture('mirror', out), st = fir.stamp;
  F.whenBaked(() => { const [cv, c] = canvas(w * k, h * k); let src = st.img; for (let i = 0; i < 2; i++) { const [a, ac] = canvas(src.width / 2, src.height / 2); ac.drawImage(src, 0, 0, a.width, a.height); src = a; }
  const H0 = cv.height, sc = src.height / st.img.height, top = (st.base - st.h) * sc, bot = (st.base - 26) * sc;
  for (let y = 0; y < H0; y++) { const u = y / H0, sy = bot - (bot - top) * Math.pow(u, 0.92), z = 0.84 + u * 0.3, dx = Math.sin(y * 1.1) * (1 + u * 3) + Math.sin(y * 0.37) * 2; c.drawImage(src, 0, Math.max(0, sy - 1), src.width, 2, (cv.width - cv.width * z) / 2 + dx, y, cv.width * z, 1.6); }
  glow(c, cv.width / 2, H0 * 0.4, cv.width * 0.36, 0xffa840, 0.5, H0 * 0.7); glow(c, cv.width / 2, H0 * 0.93, 12, 0xffe0a0, 1, 9);
  c.globalCompositeOperation = 'destination-in'; const g = c.createLinearGradient(0, 0, 0, H0); g.addColorStop(0, 'rgba(0,0,0,0.9)'); g.addColorStop(0.8, 'rgba(0,0,0,0.62)'); g.addColorStop(1, 'rgba(0,0,0,0.25)'); c.fillStyle = g; c.beginPath(); c.ellipse(cv.width / 2, H0 / 2, ice.rx * 0.99 * k, H0 / 2, 0, 0, 7); c.fill(); out.getContext('2d')!.drawImage(cv, 0, 0); (scene.textures.get(key) as Phaser.Textures.CanvasTexture).refresh(); }); // the fir is painted over the first frames: mirror it once it is there
  const im = scene.add.image(fir.x, ice.y - ice.ry * 0.98, key).setOrigin(0.5, 0).setScale(1 / k).setBlendMode(ADD).setDepth(2).setScrollFactor(fir.factor, 1); let on = 1; F.onLight(ice.x, ice.y, (q) => { on = q; });
  loop(scene, (t) => { const off = Math.abs(fir.x - scene.cameras.main.scrollX * fir.factor - (ice.x - scene.cameras.main.scrollX)); im.setAlpha(alpha * on * clamp(1.7 - off / (ice.rx * 0.4)) * (0.9 + 0.1 * Math.sin(t / 640))).setScale((1 / k) * (1 + Math.sin(t / 900) * 0.012), 1 / k); }); return im;
}
