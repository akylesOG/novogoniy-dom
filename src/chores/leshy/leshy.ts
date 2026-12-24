import Phaser from 'phaser';
import { blob, canvas, mix, noise1, rgba, rng, snowLoad, taper, type Ctx } from '../../forest/paint';
import { gnarl, mushroom, type ForestPalette } from '../../forest';
import { MOSS, put, strokes } from './art';

/**
 * The Leshy, live. A knee-high grandfather of the forest who is really a spoilt child: a haystack of moss and lichen with
 * a fir-cone nose, twig horns with a nest in them, somebody else's odd mittens, bast shoes on the wrong feet and his
 * coat buttoned the wrong way round (that is how one tells a Leshy). Origin = feet; ≈ 250 × 330 at scale 1.
 */
export type Face = 'calm' | 'joy' | 'sulk' | 'sly' | 'wow' | 'shy';
const K = 1.7;
const at = (scene: Phaser.Scene, name: string, w: number, h: number, ox: number, oy: number, fn: (c: Ctx) => void) => { const [cv, c] = canvas(w * K, h * K); c.scale(K, K); c.translate(ox, oy); c.lineCap = 'round'; c.lineJoin = 'round'; fn(c); put(scene, name, cv); ORG[name] = [ox / w, oy / h]; };
const ORG: Record<string, [number, number]> = {};
const MOSSES = [0x0d2a2c, 0x1d4a3e, 0x3d7a52, 0x84b468, 0xd4e29a];

export function bakeLeshy(scene: Phaser.Scene, P: ForestPalette): void {
  const r = rng(12);
  at(scene, 'l.body', 280, 270, 140, 250, (c) => {
    // shaggy coat: a bell of moss, tuft over tuft
    c.fillStyle = rgba(MOSSES[0]); c.beginPath(); c.moveTo(-104, -12); c.bezierCurveTo(-116, -90, -84, -196, 0, -204); c.bezierCurveTo(84, -196, 116, -90, 104, -12); c.quadraticCurveTo(0, 14, -104, -12); c.fill();
    const flow = (u: number, v: number): [number, number, number] => { const w = 40 + 66 * Math.pow(v, 0.7); return [u * w, -196 + v * 172, Math.PI / 2 - u * 0.4]; };
    strokes(c, 3, 1500, flow, MOSSES, 34, 2.8);
    // the flap, buttoned the wrong way
    c.strokeStyle = rgba(0x0d2a2c, 0.75); c.lineWidth = 5; c.beginPath(); c.moveTo(-10, -150); c.quadraticCurveTo(-34, -90, -28, -14); c.stroke(); c.strokeStyle = rgba(0xd4e29a, 0.35); c.lineWidth = 2; c.beginPath(); c.moveTo(-5, -150); c.quadraticCurveTo(-29, -90, -23, -14); c.stroke();
    for (const [x, y, q] of [[-8, -112, 0xf0d8b0], [-14, -76, 0xd8434e], [-13, -40, 0x7fc8ff]] as const) { c.fillStyle = rgba(0x0d2a2c, 0.8); blob(c, x - 1, y + 2, 10, 10); c.fillStyle = rgba(q); blob(c, x, y, 9, 9); c.fillStyle = rgba(0x20202e, 0.8); blob(c, x - 2.6, y, 1.6, 1.6); blob(c, x + 2.6, y, 1.6, 1.6); }
    // rope belt, a birch-bark cup and a bunch of rowan on it
    c.strokeStyle = '#b98a52'; c.lineWidth = 9; c.beginPath(); c.moveTo(-92, -62); c.quadraticCurveTo(0, -46, 92, -62); c.stroke(); c.strokeStyle = 'rgba(70,40,30,0.7)'; c.lineWidth = 1.8; for (let i = -9; i < 10; i++) { c.beginPath(); c.moveTo(i * 9.6 - 3, -50 - Math.abs(i) * 0.9); c.lineTo(i * 9.6 + 4, -59 - Math.abs(i) * 0.9); c.stroke(); }
    c.fillStyle = '#e9dcc6'; c.beginPath(); c.roundRect(48, -58, 26, 30, 5); c.fill(); c.fillStyle = '#4a3a3a'; for (const [x, y] of [[54, -48], [64, -41], [58, -34]]) c.fillRect(x, y, 7, 2.4); for (const [x, y] of [[-62, -44], [-54, -38], [-66, -34], [-57, -28], [-70, -42]]) { c.fillStyle = '#c42f3a'; blob(c, x, y, 5, 5); c.fillStyle = '#ffb0a0'; blob(c, x + 1.6, y - 1.6, 1.4, 1.4); }
    for (const [x, y, s] of [[82, -108, 0.5], [92, -92, 0.36]]) mushroom(c, P, x, y, s); for (let i = 0; i < 26; i++) { c.fillStyle = rgba(MOSS, 0.5 + r() * 0.4); blob(c, (r() - 0.5) * 170, -20 - r() * 130, 1.6 + r() * 1.8, 1.6 + r()); }
    snowLoad(c, r, P, [[-78, -148], [-64, -164], [-50, -176]], () => 16, 1, 0.1); snowLoad(c, r, P, [[52, -176], [66, -163], [80, -146]], () => 18, 1, 0);
  });
  at(scene, 'l.scarf', 200, 110, 100, 30, (c) => { // somebody's mustard scarf
    const y1 = 0xe8a93a, dk = 0x9a5a24; c.fillStyle = rgba(dk); taper(c, [-76, -4, 0, 20, 76, -4], 34, 34); c.fillStyle = rgba(y1); taper(c, [-74, -8, 0, 15, 74, -8], 27, 27); c.fillStyle = '#7a2a3a'; for (const x of [-54, -22, 12, 46]) taper(c, [x, -14 + (1 - Math.abs(x) / 76) * 14, x + 3, 13 + (1 - Math.abs(x) / 76) * 14], 7, 7);
    c.fillStyle = rgba(dk); c.beginPath(); c.roundRect(32, 6, 32, 58, 5); c.fill(); c.fillStyle = rgba(y1); c.beginPath(); c.roundRect(34, 6, 27, 56, 5); c.fill(); c.fillStyle = '#7a2a3a'; c.fillRect(34, 24, 27, 7); c.fillRect(34, 42, 27, 7); c.strokeStyle = rgba(y1); c.lineWidth = 3; for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(37 + i * 5.4, 62); c.lineTo(36 + i * 5.8, 74); c.stroke(); }
  });
  at(scene, 'l.head', 330, 290, 165, 230, (c) => {
    const Q: ForestPalette = { ...P, bark: 0x4a3538, barkLit: 0xa8826a, dark: 0x1c1424 };
    for (const s of [-1, 1]) gnarl(c, r, Q, s * 40, -120, -Math.PI / 2 + s * 0.62, 74, 15, 2, 0.8, 0.5);
    // the nest, with a very patient bird
    c.fillStyle = '#4a3020'; blob(c, 6, -140, 34, 15); for (let i = 0; i < 60; i++) { const a = r() * 6.28; c.strokeStyle = rgba(r() < 0.5 ? 0xa87a4a : 0x5a3a28); c.lineWidth = 2; c.beginPath(); c.moveTo(6 + Math.cos(a) * 28, -140 + Math.sin(a) * 9); c.lineTo(6 + Math.cos(a + 0.7) * 34, -140 + Math.sin(a + 0.5) * 13); c.stroke(); }
    c.fillStyle = '#b8c4d8'; blob(c, 8, -156, 15, 14); c.fillStyle = '#e8584a'; blob(c, 12, -151, 10, 9); c.fillStyle = '#22222e'; blob(c, 8, -166, 10, 6); blob(c, 15, -161, 2, 2.4); c.fillStyle = '#f0a83a'; c.beginPath(); c.moveTo(20, -161); c.lineTo(28, -158); c.lineTo(20, -156); c.fill();
    // mop of moss
    c.fillStyle = rgba(MOSSES[0]); c.beginPath(); c.ellipse(0, -62, 92, 82, 0, 0, 7); c.fill();
    strokes(c, 9, 1000, (u, v) => { const a = -Math.PI * (0.5 - u * 0.62), R = 0.45 + v * 0.55; return [Math.cos(a) * 88 * R, -62 + Math.sin(a) * 78 * R, Math.PI / 2 - u * 1.25]; }, MOSSES, 36, 2.8);
    // face of soft wood
    const g = c.createRadialGradient(18, -66, 6, 0, -48, 74); g.addColorStop(0, '#f0c898'); g.addColorStop(0.6, '#c8906a'); g.addColorStop(1, '#8a5650'); c.fillStyle = g; c.beginPath(); c.ellipse(0, -44, 65, 53, 0, 0, 7); c.fill();
    c.strokeStyle = 'rgba(110,60,50,0.32)'; c.lineWidth = 2; for (const q of [0.94, 0.8]) { c.beginPath(); c.ellipse(2, -44, 62 * q, 50 * q, 0, 0.4, 2.6); c.stroke(); }
    for (const s of [-1, 1]) { const b = c.createRadialGradient(s * 42, -26, 1, s * 42, -26, 17); b.addColorStop(0, 'rgba(240,96,80,0.6)'); b.addColorStop(1, 'rgba(240,96,80,0)'); c.fillStyle = b; c.fillRect(s * 42 - 17, -43, 34, 34); }
    strokes(c, 21, 260, (u, v) => [u * 72, -92 - (1 - u * u) * 10 + v * 6, Math.PI / 2 - u * 0.9], MOSSES, 24, 3);
    snowLoad(c, r, P, [[-56, -124], [-34, -139], [-18, -146]], () => 20, 1, 0.08); snowLoad(c, r, P, [[38, -138], [56, -126], [72, -108]], () => 21, 1, 0);
  });
  at(scene, 'l.beard', 170, 130, 85, 22, (c) => { const nz = noise1(4); for (let p = 0; p < 2; p++) for (let i = 0; i < 90; i++) { const u = r() * 2 - 1, l = (54 + 40 * (1 - u * u)) * (0.6 + r() * 0.5), x = u * 58, y = 4 + (1 - u * u) * 10 - Math.abs(u) * 14; c.strokeStyle = rgba(mix(p ? 0xa8c890 : 0x3f6a52, p ? 0xf0f6d8 : 0x6a9a70, r()), 0.9); c.lineWidth = 2.4 + r() * 2.4; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x * 1.05 + nz(i) * 9, y + l * 0.6, x * 0.72 + nz(i + 9) * 14, y + l); c.stroke(); } });
  at(scene, 'l.nose', 50, 44, 25, 20, (c) => { c.fillStyle = '#5a2f22'; blob(c, 0, 0, 19, 16); for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const x = -13 + i * 8.6 + (j % 2) * 4, y = -9 + j * 6.4; if (x * x / 340 + y * y / 230 > 1) continue; c.fillStyle = rgba(mix(0x9a5a38, 0xe8a868, i / 4)); blob(c, x, y, 5.4, 4); } c.fillStyle = 'rgba(255,240,210,0.7)'; blob(c, 6, -7, 4, 2.6, -0.4); });
  at(scene, 'l.eye', 56, 56, 28, 28, (c) => { c.fillStyle = 'rgba(40,24,34,0.55)'; blob(c, 0, 1.5, 24, 24); const g = c.createRadialGradient(3, 5, 2, 0, 0, 22); g.addColorStop(0, '#fbffd0'); g.addColorStop(0.45, '#c8f07a'); g.addColorStop(0.85, '#58b86a'); g.addColorStop(1, '#1f6a52'); c.fillStyle = g; blob(c, 0, 0, 22, 22); });
  at(scene, 'l.pupil', 32, 32, 16, 16, (c) => { c.fillStyle = '#14101c'; blob(c, 0, 0, 10, 12); c.fillStyle = '#fff'; blob(c, 4, -5, 3.8, 3.8); blob(c, -4, 5, 1.8, 1.8); });
  at(scene, 'l.lid', 60, 56, 30, 28, (c) => { const g = c.createLinearGradient(0, -24, 0, 24); g.addColorStop(0, '#d8a078'); g.addColorStop(1, '#b87c60'); c.fillStyle = g; blob(c, 0, 0, 25, 24.5); c.strokeStyle = '#6a3c38'; c.lineWidth = 3.4; c.beginPath(); c.arc(0, -8, 22, 0.55, Math.PI - 0.55); c.stroke(); });
  at(scene, 'l.brow', 76, 40, 38, 24, (c) => { c.fillStyle = rgba(MOSSES[1]); taper(c, [-28, 4, 0, -5, 28, 3], 13, 13); strokes(c, 31, 90, (u) => [u * 29, 3 - (1 - u * u) * 8, -Math.PI / 2 + u * 1.1], MOSSES.slice(1), 13, 3); });
  const mouth = (n: string, f: (c: Ctx) => void) => at(scene, 'l.m.' + n, 70, 46, 35, 18, (c) => { c.strokeStyle = '#5a2a30'; c.lineWidth = 4.6; f(c); });
  mouth('calm', (c) => { c.beginPath(); c.moveTo(-15, 0); c.quadraticCurveTo(0, 9, 15, 0); c.stroke(); });
  mouth('sulk', (c) => { c.beginPath(); c.moveTo(-14, 7); c.quadraticCurveTo(0, -5, 14, 7); c.stroke(); c.beginPath(); c.moveTo(-6, 13); c.lineTo(6, 13); c.lineWidth = 3; c.stroke(); });
  mouth('sly', (c) => { c.beginPath(); c.moveTo(-18, 3); c.quadraticCurveTo(4, 12, 20, -7); c.stroke(); c.fillStyle = '#fff6e0'; c.fillRect(5, 0, 7, 8); });
  mouth('joy', (c) => { c.fillStyle = '#5a1f2c'; c.beginPath(); c.moveTo(-21, -5); c.quadraticCurveTo(0, 2, 21, -5); c.quadraticCurveTo(15, 23, 0, 23); c.quadraticCurveTo(-15, 23, -21, -5); c.fill(); c.fillStyle = '#e8707a'; blob(c, 0, 16, 10, 5); c.fillStyle = '#fff6e0'; c.fillRect(-9, -2, 8, 8); c.fillRect(3, -2, 7, 6); });
  mouth('wow', (c) => { c.fillStyle = '#5a1f2c'; blob(c, 0, 6, 10, 13); });
  mouth('shy', (c) => { c.beginPath(); c.moveTo(-9, 2); c.quadraticCurveTo(-4, 9, 0, 3); c.quadraticCurveTo(4, 9, 9, 2); c.stroke(); });
  for (const [n, a, b] of [['L', 0xd8434e, 0x7a1a34], ['R', 0x3f8fd8, 0x1c3f7a]] as const) at(scene, 'l.arm' + n, 70, 150, 35, 16, (c) => { strokes(c, 7, 260, (u, v) => [u * (16 - v * 3), -6 + v * 74, Math.PI / 2 - u * 0.3], MOSSES, 26, 2.8); const g = c.createLinearGradient(16, 80, -16, 124); g.addColorStop(0, rgba(mix(a, 0xffffff, 0.2))); g.addColorStop(1, rgba(b)); c.fillStyle = g; blob(c, 0, 104, 18, 22); blob(c, n === 'L' ? 16 : -16, 98, 7, 12, n === 'L' ? 0.5 : -0.5); c.fillStyle = '#fff0dc'; c.beginPath(); c.roundRect(-17, 78, 34, 11, 5); c.fill(); for (const [x, y] of [[0, 98], [-6, 105], [6, 105], [0, 112]]) blob(c, x, y, 2.4, 2.4); });
  at(scene, 'l.shoe', 80, 50, 36, 24, (c) => { c.fillStyle = '#6a4428'; c.beginPath(); c.moveTo(-24, -14); c.lineTo(4, -14); c.quadraticCurveTo(38, -10, 38, 8); c.quadraticCurveTo(10, 18, -26, 12); c.fill(); c.save(); c.clip(); c.strokeStyle = '#e8c07a'; c.lineWidth = 3.4; for (let i = -8; i < 10; i++) { c.beginPath(); c.moveTo(i * 9, -18); c.lineTo(i * 9 + 26, 20); c.stroke(); } c.strokeStyle = 'rgba(200,150,80,0.9)'; for (let i = -8; i < 12; i++) { c.beginPath(); c.moveTo(i * 9, -18); c.lineTo(i * 9 - 26, 20); c.stroke(); } c.restore(); });
}

export class Leshy {
  readonly box: Phaser.GameObjects.Container; readonly head: Phaser.GameObjects.Container; private body: Phaser.GameObjects.Image; private beard: Phaser.GameObjects.Image; private scarf: Phaser.GameObjects.Image;
  private arms: Phaser.GameObjects.Image[]; private eyes: { e: Phaser.GameObjects.Image; p: Phaser.GameObjects.Image; l: Phaser.GameObjects.Image; b: Phaser.GameObjects.Image; x: number }[]; private mouth: Phaser.GameObjects.Image; private t = Math.random() * 9; private blinkAt = 2; private lid = 0; private lidTo = 0; private talkT = 0; private armTo = [0, 0]; private arm = [0, 0]; private browTo = [0, 0]; private brow = [0, 0]; private gx = 0; private gy = 0; private hop = 0; private s: number;
  face: Face = 'calm'; gaze?: { x: number; y: number };
  constructor(scene: Phaser.Scene, x: number, y: number, s = 1, depth = 100) {
    const im = (n: string, X: number, Y: number) => scene.add.image(X, Y, 'leshy.' + n).setOrigin(...ORG[n]).setScale(1 / K);
    this.s = s; const sh = scene.add.image(0, 2, 'glow').setTint(0x0a1430).setDisplaySize(300, 70).setAlpha(0.8);
    // left shoe on the right foot and the other way round
    const f1 = im('l.shoe', -34, 0), f2 = im('l.shoe', 34, 0); f2.setFlipX(true).setOrigin(1 - ORG['l.shoe'][0], ORG['l.shoe'][1]);
    this.body = im('l.body', 0, 0); this.scarf = im('l.scarf', 0, -178); this.beard = im('l.beard', 0, -15); this.arms = [im('l.armL', -84, -146), im('l.armR', 84, -146)]; this.mouth = im('l.m.calm', 0, -11);
    this.eyes = [-26, 26].map((X) => ({ x: X, e: im('l.eye', X, -58), p: im('l.pupil', X, -58), l: im('l.lid', X, -58), b: im('l.brow', X, -87) })); this.eyes[1].b.setFlipX(true); const nose = im('l.nose', 0, -34);
    this.head = scene.add.container(0, -172, [im('l.head', 0, 0), this.beard, ...this.eyes.flatMap((q) => [q.e, q.p, q.l, q.b]), this.mouth, nose]).setBlendMode(Phaser.BlendModes.NORMAL);
    this.box = scene.add.container(x, y, [sh, f1, f2, this.body, this.scarf, this.head, ...this.arms]).setScale(s).setDepth(depth).setBlendMode(Phaser.BlendModes.NORMAL); this.set('calm'); this.pose();
  }
  set(f: Face): this { this.face = f; this.mouth.setTexture('leshy.l.m.' + f); this.lidTo = { calm: 0.12, joy: 0.3, sulk: 0.42, sly: 0.42, wow: 0, shy: 0.3 }[f]; const b = { calm: [0, 0], joy: [-5, -8], sulk: [6, 20], sly: [2, 14], wow: [-12, -6], shy: [-4, -20] }[f]; this.browTo = b; this.armTo = { calm: [0, 0], joy: [2.4, -2.4], sulk: [-0.95, 0.95], sly: [-0.75, 0.75], wow: [0.9, -0.9], shy: [-1.7, 1.7] }[f]; return this; }
  /** mouth and head bob while he speaks */
  talk(sec: number): this { this.talkT = sec; return this; }
  jump(): this { this.hop = 1; return this; }
  private pose(): void {
    const { t } = this, br = Math.sin(t * 1.9), h = this.hop > 0 ? Math.sin((1 - this.hop) * Math.PI) : 0; this.body.setScale((1 / K) * (1 - br * 0.008), (1 / K) * (1 + br * 0.016 + h * 0.05)); this.head.y = -172 - br * 2.6 - h * 7 + (this.talkT > 0 ? Math.sin(t * 17) * 2.2 : 0); this.head.angle = Math.sin(t * 0.8) * 1.6 + this.gx * 3 + (this.talkT > 0 ? Math.sin(t * 7) * 2.4 : 0) + (this.face === 'joy' ? Math.sin(t * 11) * 2.5 : 0); this.scarf.angle = br * 0.8; this.beard.setScale(1 / K, (1 / K) * (1 + br * 0.03 + (this.talkT > 0 ? Math.sin(t * 17) * 0.05 : 0))).setAngle(-this.head.angle * 0.6 + Math.sin(t * 1.3) * 2); if (this.talkT > 0) this.mouth.setScale(1 / K, (1 / K) * (0.7 + 0.5 * Math.abs(Math.sin(t * 12)))); else this.mouth.setScale(1 / K);
    this.eyes.forEach((q, i) => { q.p.setPosition(q.x + this.gx * 7, -58 + this.gy * 6); q.l.setScale(1 / K, (1 / K) * Math.max(0.001, this.lid)).setY(-58 - 24 * (1 - this.lid)).setVisible(this.lid > 0.05); q.b.setY(-87 + this.brow[0] + (this.talkT > 0 ? Math.sin(t * 5) * 2 : 0)).setAngle((i ? -1 : 1) * this.brow[1]); });
    this.arms.forEach((a, i) => { a.rotation = (i ? -0.24 : 0.24) + this.arm[i] + Math.sin(t * 1.6 + i) * 0.04 + (this.face === 'joy' ? Math.sin(t * 13 + i) * 0.22 : 0); });
  }
  update(dt: number): void {
    this.t += dt; this.talkT = Math.max(0, this.talkT - dt); const k = 1 - Math.pow(0.0015, dt); this.blinkAt -= dt; if (this.blinkAt < -0.13) this.blinkAt = 1.6 + Math.random() * 3; this.lid += ((this.blinkAt < 0 ? 1 : this.lidTo) - this.lid) * Math.min(1, dt * 26);
    const g = this.gaze ? { x: Phaser.Math.Clamp((this.gaze.x - this.box.x) / 220, -1, 1), y: Phaser.Math.Clamp((this.gaze.y - this.box.y + 200 * this.s) / 260, -1, 1) } : { x: Math.sin(this.t * 0.7) * 0.6, y: 0.2 }; this.gx += (g.x - this.gx) * k; this.gy += (g.y - this.gy) * k; for (const i of [0, 1]) { this.arm[i] += (this.armTo[i] - this.arm[i]) * k; this.brow[i] += (this.browTo[i] - this.brow[i]) * k; } if (this.hop > 0) this.hop = Math.max(0, this.hop - dt * 2.4); this.pose();
  }
  destroy(): void { this.box.destroy(); }
}
