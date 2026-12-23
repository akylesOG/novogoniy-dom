import Phaser from 'phaser';
import { audio } from '../core/audio';
import { H } from '../core/style';
import { addGlow } from './backdrop';
import { blob, canvas, mix, rgba, taper, type Ctx } from './paint';
import type { ForestPalette } from './palette';
import { lantern } from './props';

/** Live things: fire, falling bough snow, owl, hare, lantern in the hand. Textures are shared and tiny. */
function tex(scene: Phaser.Scene, key: string, w: number, h: number, draw: (c: Ctx) => void, k = 1): string {
  if (!scene.textures.exists(key)) { const [cv, c] = canvas(w * k, h * k); c.scale(k, k); c.lineCap = 'round'; draw(c); scene.textures.addCanvas(key, cv); }
  return key;
}

audio.registerSfx('hoot', (ctx, out, { volume, pitch }) => {
  const t0 = ctx.currentTime;
  for (const [at, len, f] of [[0, 0.2, 1], [0.32, 0.1, 1.03], [0.5, 0.46, 0.97]]) {
    const o = ctx.createOscillator(), g = ctx.createGain(), t = t0 + at; o.type = 'sine';
    o.frequency.setValueAtTime(330 * f * pitch, t); o.frequency.linearRampToValueAtTime(352 * f * pitch, t + len * 0.4); o.frequency.linearRampToValueAtTime(318 * f * pitch, t + len);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.2 * volume, t + 0.05); g.gain.linearRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(out); o.start(t); o.stop(t + len + 0.02);
  }
});

/** Burning flame + sparks + glow. (x, y) = the embers. */
export function addFire(scene: Phaser.Scene, x: number, y: number, s = 1, depth = 10): Phaser.GameObjects.Container {
  const key = tex(scene, 'forest.flame', 64, 96, (c) => {
    const g = c.createRadialGradient(32, 70, 2, 32, 58, 44); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.5, 'rgba(255,255,255,0.75)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.beginPath(); c.moveTo(32, 2); c.quadraticCurveTo(40, 30, 54, 54); c.quadraticCurveTo(62, 88, 32, 94); c.quadraticCurveTo(2, 88, 10, 54); c.quadraticCurveTo(26, 34, 32, 2); c.fill();
  });
  const box = scene.add.container(x, y).setScale(s).setDepth(depth).setBlendMode(Phaser.BlendModes.NORMAL);
  for (const [dx, w, h, col, a] of [[-21, 26, 44, 0xff4a14, 0.75], [22, 28, 50, 0xff4a14, 0.75], [-7, 32, 66, 0xff5c18, 0.8], [9, 30, 58, 0xff6a1c, 0.8], [0, 24, 46, 0xff9a30, 0.8], [3, 15, 26, 0xffe08a, 0.9]] as const) {
    const f = scene.add.image(dx, 8, key).setOrigin(0.5, 1).setDisplaySize(w, h).setTint(col).setAlpha(a).setBlendMode(Phaser.BlendModes.ADD);
    box.add(f);
    scene.tweens.add({ targets: f, scaleY: f.scaleY * 1.22, scaleX: f.scaleX * 0.86, angle: dx % 2 ? 5 : -5, duration: 210 + h * 3, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }
  scene.add.particles(x, y - 24 * s, 'dot', { x: { min: -16 * s, max: 16 * s }, speedY: { min: -150 * s, max: -70 * s }, speedX: { min: -26, max: 30 }, scale: { start: 0.17 * s, end: 0 }, alpha: { start: 1, end: 0 }, lifespan: 1700, frequency: 170, tint: [0xffd27a, 0xff8a3c], blendMode: 'ADD' }).setDepth(depth + 1);
  addGlow(scene, x, y - 30 * s, 170 * s, 0xff7a28, 0.42, depth + 2);
  return box;
}

/** Smoke / steam column. */
export function addSmoke(scene: Phaser.Scene, P: ForestPalette, x: number, y: number, s = 1, depth = 5): void {
  scene.add.particles(x, y, 'bokeh', { speedY: { min: -34 * s, max: -20 * s }, speedX: { min: 2, max: 14 }, scale: { start: 0.25 * s, end: 1.5 * s }, alpha: { start: 0.42, end: 0 }, lifespan: 5200, frequency: 420, tint: mix(P.haze, P.snowLit, 0.4) }).setDepth(depth).fastForward(5000);
}

/** A bough lets its snow go: clumps, then powder drifting down to `floor`. */
export function shedSnow(scene: Phaser.Scene, P: ForestPalette, x: number, y: number, floor: number, w = 70): void {
  const d = Math.max(120, floor - y), T = Math.sqrt((2 * d) / 620) * 1000;
  const clump = scene.add.particles(x, y, 'dot', { x: { min: -w * 0.5, max: w * 0.5 }, y: { min: -10, max: 10 }, speedX: { min: -16, max: 16 }, gravityY: 620, scale: { min: 0.25, max: 0.95 }, lifespan: { min: T * 0.85, max: T }, tint: [P.snowLit, P.snow, mix(P.snow, P.snowLit, 0.5)], emitting: false }).setDepth(60);
  const powder = scene.add.particles(x, y, 'bokeh', { x: { min: -w * 0.7, max: w * 0.7 }, speedY: { min: 40, max: d / 2.2 }, speedX: { min: -26, max: 34 }, scale: { start: 0.35, end: 1.5 }, alpha: { start: 0.42, end: 0 }, lifespan: { min: 1100, max: 2400 }, tint: P.snowLit, emitting: false }).setDepth(61);
  clump.explode(22); powder.explode(20);
  audio.play('snowstep', { volume: 0.25, pitch: 0.8 });
  scene.time.delayedCall(T * 0.93, () => { audio.play('thud', { volume: 0.12, pitch: 1.3 }); const p = scene.add.particles(x, floor, 'dot', { x: { min: -w * 0.5, max: w * 0.5 }, speed: { min: 20, max: 110 }, angle: { min: 200, max: 340 }, gravityY: 260, scale: { start: 0.5, end: 0 }, lifespan: 600, tint: P.snowLit, emitting: false }).setDepth(61); p.explode(16); scene.time.delayedCall(800, () => p.destroy()); });
  scene.time.delayedCall(2600, () => { clump.destroy(); powder.destroy(); });
}

/** Owl on a perch. Turns its head by itself, follows a look, blinks; tap → hoots and shuffles. (x, y) = its feet. */
export function addOwl(scene: Phaser.Scene, P: ForestPalette, x: number, y: number, s = 1, depth = 20): Phaser.GameObjects.Container {
  const N = P.phase, a = mix(0x8d7460, P.snowShade, 0.28), dk = mix(a, P.dark, 0.6), lt = mix(0xe9dcc8, P.snow, 0.3);
  const body = tex(scene, `forest.owl.b.${N}`, 76, 96, (c) => {
    c.fillStyle = rgba(dk); taper(c, [30, 74, 27, 94], 12, 8); blob(c, 38, 48, 30, 40); c.fillStyle = rgba(a); blob(c, 41, 47, 26, 37); c.fillStyle = rgba(lt); blob(c, 43, 50, 18, 29);
    for (let j = 0; j < 6; j++) for (let i = 0; i < 4; i++) { c.fillStyle = rgba(a, 0.9); blob(c, 31 + i * 8 + (j % 2) * 4, 32 + j * 8, 2.5, 3.6); }
    c.fillStyle = rgba(dk); blob(c, 15, 52, 10, 29, 0.14); blob(c, 64, 52, 9, 28, -0.14); c.fillStyle = rgba(mix(a, P.snowLit, 0.4)); blob(c, 68, 46, 3, 20, -0.14); c.fillStyle = '#e0a24a'; for (const q of [31, 46]) blob(c, q, 87, 6, 4);
  }, 1.5);
  const head = tex(scene, `forest.owl.h.${N}`, 76, 64, (c) => {
    c.fillStyle = rgba(dk); taper(c, [16, 24, 9, 4], 14, 2); taper(c, [60, 24, 67, 4], 14, 2); blob(c, 38, 36, 32, 25); c.fillStyle = rgba(a); blob(c, 40, 34, 29, 22); c.fillStyle = rgba(P.snowLit, 0.9); blob(c, 40, 12, 17, 4.5);
  }, 1.5);
  const face = tex(scene, `forest.owl.f.${N}`, 60, 44, (c) => { c.fillStyle = rgba(lt); blob(c, 18, 21, 17, 18); blob(c, 42, 21, 17, 18); c.fillStyle = rgba(a, 0.7); for (const q of [18, 42]) { c.beginPath(); c.arc(q, 21, 14, 0, 7); c.lineWidth = 1.6; c.strokeStyle = rgba(a, 0.6); c.stroke(); } c.fillStyle = '#ffb52e'; blob(c, 18, 21, 10.5, 10.5); blob(c, 42, 21, 10.5, 10.5); c.fillStyle = '#15121f'; blob(c, 18, 21, 6, 6); blob(c, 42, 21, 6, 6); c.fillStyle = '#fff'; blob(c, 20.5, 18, 2, 2); blob(c, 44.5, 18, 2, 2); c.fillStyle = '#e39a3a'; c.beginPath(); c.moveTo(26, 24); c.lineTo(34, 24); c.lineTo(30, 35); c.fill(); }, 1.5);
  const lids = tex(scene, `forest.owl.l.${N}`, 60, 44, (c) => { c.fillStyle = rgba(a); blob(c, 18, 21, 12, 12); blob(c, 42, 21, 12, 12); c.strokeStyle = rgba(dk); c.lineWidth = 2; for (const q of [18, 42]) { c.beginPath(); c.arc(q, 18, 9, 0.5, Math.PI - 0.5); c.stroke(); } }, 1.5);
  const k = 1 / 1.5, b = scene.add.image(0, 0, body).setOrigin(0.5, 0.94).setScale(k), h = scene.add.image(0, 0, head).setScale(k), f = scene.add.image(0, 0, face).setScale(k), l = scene.add.image(0, 0, lids).setScale(k).setVisible(false);
  const hd = scene.add.container(0, -84, [h, f, l]).setBlendMode(Phaser.BlendModes.NORMAL), c = scene.add.container(x, y, [b, hd]).setScale(s).setDepth(depth).setBlendMode(Phaser.BlendModes.NORMAL);
  const st = { t: 0 };
  const show = () => { const q = st.t; f.x = l.x = q * 19; f.scaleX = l.scaleX = k * (1 - Math.abs(q) * 0.42); f.y = l.y = 2 + Math.abs(q) * 2; hd.angle = q * 7; };
  show();
  const turn = (to: number) => scene.tweens.add({ targets: st, t: to, duration: 420, ease: 'Cubic.easeInOut', onUpdate: show });
  const blink = () => { l.setVisible(true); scene.time.delayedCall(150, () => l.setVisible(false)); };
  scene.time.addEvent({ delay: 2300, loop: true, callback: () => { const q = Math.random(); if (q < 0.55) turn([-1, 0, 1, 0.5][Math.floor(Math.random() * 4)]); if (q > 0.3) blink(); } });
  scene.tweens.add({ targets: b, scaleY: k * 1.025, duration: 1700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  c.setSize(110, 150).setInteractive({ hitArea: new Phaser.Geom.Rectangle(0, -60, 110, 170), hitAreaCallback: Phaser.Geom.Rectangle.Contains, useHandCursor: true });
  let busy = false;
  c.on('pointerup', () => { if (busy) return; busy = true; audio.play('hoot', { volume: 0.7 }); turn(0); blink(); scene.tweens.add({ targets: hd, y: -90, duration: 160, yoyo: true, repeat: 2, ease: 'Sine.easeInOut', onComplete: () => { busy = false; turn(Math.random() < 0.5 ? -1 : 1); } }); });
  return c;
}

export type Hare = Phaser.GameObjects.Container & { dart(dir?: number): void };
/** White winter hare: sniffs, wiggles its ears; dart() → bounds off between the trees and peeks out again later. */
export function addHare(scene: Phaser.Scene, P: ForestPalette, x: number, y: number, s = 1, depth = 30): Hare {
  const N = P.phase, w = mix(0xf6f4f2, P.snow, 0.35), sh = mix(P.snow, P.snowShade, 0.65), ink = P.dark;
  const sit = tex(scene, `forest.hare.s.${N}`, 96, 90, (c) => { c.fillStyle = rgba(P.snowDeep, 0.4); blob(c, 46, 84, 36, 5); c.fillStyle = rgba(sh); blob(c, 40, 60, 28, 24); blob(c, 14, 70, 8, 7); c.fillStyle = rgba(w); blob(c, 43, 57, 25, 21); blob(c, 60, 52, 14, 20, -0.3); c.fillStyle = rgba(sh); blob(c, 34, 72, 17, 11); c.fillStyle = rgba(w); blob(c, 36, 69, 15, 9); blob(c, 48, 81, 15, 4.5); blob(c, 66, 80, 8, 4); c.fillStyle = rgba(sh); blob(c, 69, 37, 16, 13); c.fillStyle = rgba(w); blob(c, 70, 35, 15, 12); c.fillStyle = rgba(ink); blob(c, 74, 33, 2.8, 3.4); blob(c, 84.5, 37, 2.2, 1.7); c.fillStyle = '#fff'; blob(c, 75, 32, 1, 1); c.fillStyle = rgba(0xf0a8a0, 0.5); blob(c, 74, 41, 4, 2.4); }, 1.5);
  const ear = tex(scene, `forest.hare.e.${N}`, 20, 48, (c) => { c.fillStyle = rgba(sh); blob(c, 9, 25, 7, 22); c.fillStyle = rgba(w); blob(c, 11, 25, 6, 21); c.fillStyle = rgba(0xe6a7a4, 0.55); blob(c, 11, 28, 2.6, 13); c.fillStyle = rgba(ink); blob(c, 10, 6, 4, 5); }, 1.5);
  const run = tex(scene, `forest.hare.r.${N}`, 130, 70, (c) => { c.fillStyle = rgba(sh); taper(c, [36, 44, 14, 56, 2, 60], 14, 6); taper(c, [88, 44, 108, 54, 122, 56], 10, 5); blob(c, 60, 38, 38, 15, -0.08); blob(c, 22, 34, 7, 6); c.fillStyle = rgba(w); blob(c, 62, 35, 36, 13, -0.08); blob(c, 40, 38, 18, 13); taper(c, [40, 46, 20, 60, 8, 64], 12, 5); blob(c, 98, 27, 14, 11); c.fillStyle = rgba(w); blob(c, 80, 14, 17, 4.5, 0.35); blob(c, 78, 19, 16, 4.5, 0.2); c.fillStyle = rgba(ink); blob(c, 66, 9, 4, 3, 0.35); blob(c, 102, 25, 2.6, 3); blob(c, 111, 29, 2, 1.6); }, 1.5);
  const k = 1 / 1.5, body = scene.add.image(0, 0, sit).setOrigin(0.5, 0.96).setScale(k), e1 = scene.add.image(14, -60, ear).setOrigin(0.5, 0.92).setScale(k).setAngle(-16), e2 = scene.add.image(20, -61, ear).setOrigin(0.5, 0.92).setScale(k).setAngle(2), rn = scene.add.image(0, 0, run).setOrigin(0.5, 1).setScale(k).setVisible(false);
  const c = scene.add.container(x, y, [e1, e2, body, rn]).setScale(s).setDepth(depth).setBlendMode(Phaser.BlendModes.NORMAL) as Hare;
  scene.tweens.add({ targets: e1, angle: -30, duration: 170, yoyo: true, repeat: -1, repeatDelay: 1900, ease: 'Sine.easeInOut' }); scene.tweens.add({ targets: e2, angle: 14, duration: 150, yoyo: true, repeat: -1, repeatDelay: 2700, ease: 'Sine.easeInOut' });
  scene.tweens.add({ targets: body, scaleY: k * 1.035, duration: 260, yoyo: true, repeat: -1, repeatDelay: 500, ease: 'Sine.easeInOut' });
  let away = false; const pose = (r: boolean) => { rn.setVisible(r); [body, e1, e2].forEach((i) => i.setVisible(!r)); };
  c.dart = (dir = 1) => {
    if (away) return; away = true; pose(true); c.scaleX = s * dir; audio.play('whoosh', { volume: 0.12, pitch: 1.6 });
    const st = { t: 0 };
    scene.tweens.add({ targets: st, t: 1, duration: 1500, ease: 'Sine.easeIn', onUpdate: () => { const t = st.t, hop = Math.abs(Math.sin(t * Math.PI * 6)); c.x = x + dir * 420 * t; c.y = y - 34 * t - hop * 38 * s; rn.angle = dir * -Math.cos(t * Math.PI * 12) * 9; c.setScale(s * dir * (1 - 0.35 * t), s * (1 - 0.35 * t)); c.setAlpha(t > 0.85 ? (1 - t) / 0.15 : 1); },
      onComplete: () => scene.time.delayedCall(9000, () => { pose(false); rn.angle = 0; c.setPosition(x, y).setScale(s).setAlpha(0); scene.tweens.add({ targets: c, alpha: 1, duration: 900, onComplete: () => { away = false; } }); }) });
    for (let i = 0; i < 4; i++) scene.time.delayedCall(i * 210, () => { const p = scene.add.particles(c.x, y - i * 8, 'dot', { speed: { min: 20, max: 80 }, angle: { min: 200, max: 340 }, gravityY: 200, scale: { start: 0.35, end: 0 }, lifespan: 450, tint: P.snowLit, emitting: false }).setDepth(depth); p.explode(7); scene.time.delayedCall(600, () => p.destroy()); });
  };
  c.setSize(130, 120).setInteractive({ hitArea: new Phaser.Geom.Rectangle(0, -45, 130, 130), hitAreaCallback: Phaser.Geom.Rectangle.Contains, useHandCursor: true }).on('pointerup', () => c.dart());
  return c;
}

/** Leshy's eyes opening in the dark + drifting green wisps, at the gate painted by paintLeshyGate(x, y, s). */
export function addLeshyLife(scene: Phaser.Scene, x: number, y: number, s = 1, depth = 12): { peek(): void } {
  const key = tex(scene, 'forest.eye', 32, 32, (c) => { const g = c.createRadialGradient(16, 16, 1, 16, 16, 16); g.addColorStop(0, 'rgba(255,255,225,1)'); g.addColorStop(0.35, 'rgba(190,255,150,1)'); g.addColorStop(0.55, 'rgba(110,235,160,0.4)'); g.addColorStop(1, 'rgba(80,220,160,0)'); c.fillStyle = g; c.fillRect(0, 0, 32, 32); });
  const eyes = [-1, 1].map((d) => scene.add.image(x + d * 19 * s, y - 168 * s, key).setDisplaySize(40 * s, 40 * s).setBlendMode(Phaser.BlendModes.ADD).setDepth(depth)), sy = eyes[0].scaleY;
  eyes.forEach((e) => (e.scaleY = 0));
  const peek = () => { scene.tweens.killTweensOf(eyes); scene.tweens.chain({ targets: eyes, tweens: [{ scaleY: sy, duration: 420, ease: 'Sine.easeOut' }, { scaleY: sy * 0.08, duration: 80, delay: 1500, yoyo: true }, { x: '+=9', duration: 500, ease: 'Sine.easeInOut' }, { x: '-=9', duration: 500, delay: 700 }, { scaleY: 0, duration: 420, delay: 500 }] }); };
  scene.time.addEvent({ delay: 7200, loop: true, callback: peek }); scene.time.delayedCall(500, peek);
  scene.add.particles(x, y - 90 * s, 'glow', { x: { min: -210 * s, max: 210 * s }, y: { min: -150 * s, max: 70 * s }, speedX: { min: -14, max: 14 }, speedY: { min: -22, max: -4 }, scale: { start: 0.05, end: 0.2, ease: 'Sine.easeInOut' }, alpha: { onEmit: () => 0, onUpdate: (_p: unknown, _k: string, t: number) => Math.sin(t * Math.PI) * 0.95 }, lifespan: 3600, frequency: 300, tint: [0x8dffc4, 0xd8ff9a, 0x6fe8ff], blendMode: 'ADD' }).setDepth(depth + 1).fastForward(3000);
  return { peek };
}

type KidLike = Phaser.GameObjects.Container;
/** Seat the paper-doll kid in the forest light: multiply tint, long shadow, optional lantern in the hand. Call after createKid(). */
export function lightKid(scene: Phaser.Scene, P: ForestPalette, kid: KidLike, o: { lantern?: boolean } = {}): { sync(dir?: number): void } {
  const m = (a: number, b: number) => { let r = 0; for (const q of [16, 8, 0]) r |= Math.round((((a >> q) & 255) * ((b >> q) & 255)) / 255) << q; return r; };
  const walk = (g: Phaser.GameObjects.GameObject) => { if (g instanceof Phaser.GameObjects.Container) g.list.forEach(walk); else if (g instanceof Phaser.GameObjects.Image) g.setTint(m(g.tintTopLeft, P.sprite)); };
  walk(kid);
  const s = Math.abs(kid.scaleY), shadow = scene.add.image(0, 0, 'glow').setTint(P.snowDeep).setDisplaySize(230 * s, 70 * s).setAlpha(0.75).setAngle(-14).setDepth(kid.depth - 1);
  if (!o.lantern) { const sync = () => shadow.setPosition(kid.x - 60 * s, kid.y + 14 * s); sync(); return { sync }; }
  const key = tex(scene, 'forest.lantern', 40, 60, (c) => lantern(c, 20, 32, 1.05), 1.5);
  const im = scene.add.image(0, 0, key).setOrigin(0.5, 0.06).setScale((s * 1.9) / 1.5).setDepth(kid.depth + 1), pool = addGlow(scene, 0, 0, 330 * s, 0xff9438, 0.42 * P.warmth, kid.depth - 0.5), halo = addGlow(scene, 0, 0, 150 * s, 0xffb050, 0.75 * P.warmth, kid.depth + 2);
  let side = 1, px = kid.x, sw = 0;
  const sync = (dir?: number) => { if (dir) side = dir; const v = kid.x - px; px = kid.x; sw += (Phaser.Math.Clamp(-v * 5, -24, 24) + Math.sin(scene.time.now / 130) * Math.min(6, Math.abs(v) * 3) - sw) * 0.12; const X = kid.x + side * 74 * s, Y = kid.y - 118 * s; im.setPosition(X, Y).setAngle(sw); halo.setPosition(X, Y + 50 * s); pool.setPosition(X, kid.y - 10 * s); shadow.setPosition(kid.x - side * 50 * s, kid.y + 12 * s); };
  sync(); return { sync };
}

/** Floor used by shedSnow when you have nothing better. */
export const defaultFloor = H * 0.7;
