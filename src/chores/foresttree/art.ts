import Phaser from 'phaser';
import { FONT_UI, W } from '../../core/style';
import { audio } from '../../core/audio';
import { blob, canvas, logBar, mix, rgba, rng, snowLoad, taper, type ForestPalette } from '../../forest';
import { masked } from '../../forest/paint';
import type { Kid } from '../../kid';

type Ctx = CanvasRenderingContext2D;
export const T = 'foresttree.';
const CREAM = 0xf3e6cf, FUR = 0x7d7a8c, COAT = 0x767a45, SASH = 0xc23d38, FELT = 0x9698a8, SKIN = 0xf3bf9f;

/** Bake a texture once per scene; it is freed when the scene shuts down. */
export function bake(s: Phaser.Scene, name: string, w: number, h: number, draw: (c: Ctx) => void, k = 1, vol = 0): string {
  const key = T + name;
  if (s.textures.exists(key)) return key;
  const [cv, c] = canvas(w * k, h * k); c.scale(k, k); c.lineCap = 'round'; c.lineJoin = 'round'; draw(c);
  if (vol) volume(c, vol);
  addTex(s, name, cv); return key;
}
export function addTex(s: Phaser.Scene, name: string, cv: HTMLCanvasElement): string {
  const key = T + name; if (s.textures.exists(key)) s.textures.remove(key);
  s.textures.addCanvas(key, cv); s.events.once('shutdown', () => { if (s.textures.exists(key)) s.textures.remove(key); }); return key;
}
/** Soft round shading plus a thin moonlit rim, to match the paper-doll kid. */
function volume(c: Ctx, a: number): void {
  const w = c.canvas.width, h = c.canvas.height, [rim, r] = canvas(w, h);
  r.drawImage(c.canvas, 0, 0); r.globalCompositeOperation = 'source-in'; r.fillStyle = '#dbe8ff'; r.fillRect(0, 0, w, h); r.globalCompositeOperation = 'destination-out'; r.drawImage(c.canvas, -4, 1);
  masked(c, 0, 0, w, h, (t) => {
    t.globalCompositeOperation = 'multiply'; const g = t.createLinearGradient(w * 0.75, h * 0.1, w * 0.15, h); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, rgba(0x5a5f9a, 0.7 * a)); t.fillStyle = g; t.fillRect(0, 0, w, h);
    t.globalCompositeOperation = 'source-over'; t.globalAlpha = 0.75 * a; t.drawImage(rim, 0, 0);
  });
}
const strands = (c: Ctx, seed: number, n: number, col: number[], fn: (r: () => number) => number[], w: number) => { const r = rng(seed); for (let i = 0; i < n; i++) { c.fillStyle = rgba(col[Math.floor(r() * col.length)], 0.75); taper(c, fn(r), w * (0.6 + r() * 0.8), 1); } };
const fur = (c: Ctx, seed: number, pts: [number, number][], R: number, a: number, b: number) => { const r = rng(seed); for (const [x, y] of pts) { c.fillStyle = rgba(mix(a, b, 0.6)); blob(c, x, y, R, R); } for (const [x, y] of pts) for (let i = 0; i < 9; i++) { const q = r() * 6.3, d = R * (0.5 + r() * 0.6); c.fillStyle = rgba(mix(a, b, r()), 0.8); taper(c, [x + Math.cos(q) * d * 0.4, y + Math.sin(q) * d * 0.4, x + Math.cos(q) * d, y + Math.sin(q) * d], R * 0.34, 1); } };

export type Forester = Phaser.GameObjects.Container & {
  armL: Phaser.GameObjects.Image; armR: Phaser.GameObjects.Image; head: Phaser.GameObjects.Container; hat: Phaser.GameObjects.Image; bird: Phaser.GameObjects.Image; snow: Phaser.GameObjects.Image; rig: Phaser.GameObjects.Container;
  pose(l: number, r: number, ms?: number): void; nod(): void; doff(): void; brows(v: number): void; hop(): void;
};
/** Grandpa Savely, forester: sheepskin coat, red sash, beard full of frost, one ear-flap that never stays down, and Frosya the titmouse on his hat. ≈ 470 units tall. */
export function createForester(s: Phaser.Scene, P: ForestPalette, x: number, y: number, scale: number): Forester {
  const K = 1.6;
  const body = bake(s, 'fo.body', 280, 390, (c) => {
    c.translate(140, 376);
    for (const q of [-1, 1]) { c.fillStyle = rgba(FELT); c.beginPath(); c.roundRect(q * 40 - 27, -110, 54, 100, 14); c.fill(); c.beginPath(); c.roundRect(q * 48 - 38, -38, 76, 40, 19); c.fill(); c.fillStyle = rgba(mix(FELT, 0x2b2f52, 0.35)); c.fillRect(q * 48 - 34, -6, 68, 7); }
    c.fillStyle = rgba(SASH); c.beginPath(); c.roundRect(20, -60, 24, 22, 4); c.fill(); c.strokeStyle = '#f7e3b8'; c.lineWidth = 2; c.setLineDash([4, 3]); c.strokeRect(22, -58, 20, 18); c.setLineDash([]);
    c.fillStyle = rgba(COAT); c.beginPath(); c.moveTo(-52, -346); c.quadraticCurveTo(-92, -330, -90, -260); c.quadraticCurveTo(-88, -190, -120, -84); c.quadraticCurveTo(0, -62, 120, -84); c.quadraticCurveTo(88, -190, 90, -260); c.quadraticCurveTo(92, -330, 52, -346); c.closePath(); c.fill();
    for (const [a, b, d, e] of [[-60, -180, -78, -96], [-34, -184, -40, -84], [36, -184, 46, -84], [66, -180, 84, -96]]) { c.strokeStyle = rgba(mix(COAT, 0x2b2438, 0.5), 0.7); c.lineWidth = 4; c.beginPath(); c.moveTo(a, b); c.quadraticCurveTo(a, (b + e) / 2, d, e); c.stroke(); }
    const hem: [number, number][] = []; for (let i = 0; i <= 12; i++) { const q = i / 6 - 1; hem.push([q * 116, -84 + (1 - q * q) * 13]); } fur(c, 3, hem, 15, CREAM, 0xc9b59c);
    fur(c, 4, Array.from({ length: 13 }, (_, i) => [4 + i * 0.5, -300 + i * 18] as [number, number]), 13, CREAM, 0xc9b59c);
    c.fillStyle = rgba(SASH); c.beginPath(); c.moveTo(-92, -214); c.quadraticCurveTo(0, -196, 92, -214); c.lineTo(94, -182); c.quadraticCurveTo(0, -164, -94, -182); c.fill(); c.strokeStyle = '#f2c14e'; c.lineWidth = 3; for (let i = -84; i < 88; i += 14) { c.beginPath(); c.moveTo(i, -203 + 8 * (1 - (i / 92) ** 2)); c.lineTo(i + 7, -189 + 8 * (1 - (i / 92) ** 2)); c.stroke(); }
    c.fillStyle = rgba(SASH); taper(c, [-40, -178, -48, -140, -42, -108], 17, 13); taper(c, [-26, -176, -24, -146, -30, -120], 15, 12);
    // the axe rides in the sash
    c.save(); c.translate(66, -200); c.rotate(0.32); c.fillStyle = '#d8a870'; c.fillRect(-5, -8, 10, 92); c.fillStyle = '#8d98ac'; c.beginPath(); c.moveTo(-10, -22); c.lineTo(16, -26); c.quadraticCurveTo(36, -8, 32, 14); c.quadraticCurveTo(18, 0, -10, 0); c.fill(); c.fillStyle = '#dbe6f2'; c.beginPath(); c.moveTo(24, -20); c.quadraticCurveTo(36, -6, 32, 14); c.quadraticCurveTo(28, -4, 20, -14); c.fill(); c.restore();
    fur(c, 7, [[-60, -334], [-42, -322], [-22, -314], [0, -311], [22, -314], [42, -322], [60, -334]], 24, CREAM, 0xc2ad95);
  }, K, 1);
  const head = bake(s, 'fo.head', 230, 260, (c) => {
    c.translate(115, 130);
    c.fillStyle = rgba(SKIN); blob(c, 0, -14, 57, 56); c.fillStyle = rgba(0xe98f7c, 0.55); blob(c, -34, 2, 16, 11); blob(c, 34, 2, 16, 11);
    // beard
    c.fillStyle = rgba(0xdfe5ee); c.beginPath(); c.moveTo(-58, -14); c.quadraticCurveTo(-74, 50, -40, 92); c.quadraticCurveTo(-18, 118, 4, 124); c.quadraticCurveTo(34, 112, 50, 84); c.quadraticCurveTo(74, 46, 58, -14); c.quadraticCurveTo(44, 16, 0, 14); c.quadraticCurveTo(-44, 16, -58, -14); c.fill();
    strands(c, 5, 64, [0xffffff, 0xc7d2e4, 0xeef3fa, 0xb3c1da], (r) => { const q = r() * 2 - 1, y = 14 + r() * 40; return [q * 50, y, q * 46 + (r() - 0.5) * 12, y + 24, q * 26, y + 46 + (1 - Math.abs(q)) * 22]; }, 8);
    c.fillStyle = 'rgba(210,238,255,0.92)'; for (const [a, b, l] of [[-24, 96, 20], [-4, 116, 24], [16, 110, 18], [34, 92, 15]]) taper(c, [a, b, a + 1, b + l], 8, 1);
    c.fillStyle = '#8c3f3a'; blob(c, 0, 24, 11, 5);
    for (const q of [-1, 1]) { c.fillStyle = rgba(0xf7fafd); c.beginPath(); c.moveTo(0, 6); c.quadraticCurveTo(q * 24, -4, q * 50, 22); c.quadraticCurveTo(q * 26, 28, 0, 20); c.fill(); c.strokeStyle = rgba(0xb9c6dc); c.lineWidth = 2; c.beginPath(); c.moveTo(q * 8, 12); c.quadraticCurveTo(q * 26, 8, q * 42, 21); c.stroke(); }
    c.fillStyle = rgba(0xdf7463); blob(c, 0, -4, 17, 14); c.fillStyle = rgba(0xf6a893); blob(c, 5, -9, 6, 4);
    // hanging ear-flap
    fur(c, 9, [[-60, -30], [-64, -10], [-64, 10], [-60, 28]], 18, FUR, 0x4c4964); c.strokeStyle = '#d8c7a4'; c.lineWidth = 3; c.beginPath(); c.moveTo(-60, 42); c.quadraticCurveTo(-68, 62, -60, 78); c.stroke();
  }, K, 0.8);
  const hat = bake(s, 'fo.hat', 230, 150, (c) => {
    c.translate(115, 120);
    c.fillStyle = rgba(0x6d4a3a); c.beginPath(); c.moveTo(-60, -20); c.quadraticCurveTo(-58, -88, 0, -92); c.quadraticCurveTo(58, -88, 60, -20); c.fill();
    fur(c, 11, [[60, -34], [78, -50], [92, -68]], 17, FUR, 0x4c4964); c.strokeStyle = '#d8c7a4'; c.lineWidth = 3; c.beginPath(); c.moveTo(94, -76); c.quadraticCurveTo(110, -78, 106, -58); c.stroke();
    fur(c, 10, [[-58, -20], [-44, -28], [-28, -33], [-10, -36], [8, -36], [26, -34], [42, -29], [57, -21]], 20, FUR, 0x4c4964);
    c.fillStyle = '#e2b04a'; blob(c, 0, -38, 8, 8); c.fillStyle = '#3f7a4e'; blob(c, 0, -38, 4.5, 4.5);
    snowLoad(c, rng(3), P, [[-34, -78], [-10, -90], [16, -91], [38, -78]], () => 17, 1, 0);
  }, K, 0.8);
  const arm = bake(s, 'fo.arm', 90, 190, (c) => {
    c.translate(45, 24); c.fillStyle = rgba(COAT); taper(c, [0, -6, 2, 50, 0, 104], 52, 44); blob(c, 0, -2, 26, 24);
    fur(c, 13, [[-15, 104], [0, 106], [15, 104]], 14, CREAM, 0xc9b59c); c.fillStyle = '#7a4632'; blob(c, 0, 132, 20, 24); blob(c, 17, 124, 8, 13, -0.5); c.fillStyle = 'rgba(255,235,210,0.25)'; blob(c, 6, 126, 6, 12);
  }, K, 0.8);
  const brow = bake(s, 'fo.brow', 46, 26, (c) => { c.fillStyle = '#f4f8fc'; blob(c, 23, 14, 19, 8, -0.1); strands(c, 8, 14, [0xffffff, 0xc7d2e4], (r) => { const q = 6 + r() * 32; return [q, 14, q + 6, 8 + r() * 12]; }, 5); }, K);
  const lump = bake(s, 'fo.snow', 230, 130, (c) => { snowLoad(c, rng(8), P, [[38, 96], [70, 62], [112, 44], [156, 60], [192, 96]], () => 78, 1, 0); snowLoad(c, rng(9), P, [[60, 100], [115, 92], [170, 100]], () => 58, 1, 0.1); }, 1.2);
  const k = 1 / K, img = (key: string, X: number, Y: number, ox: number, oy: number) => s.add.image(X, Y, key).setScale(k).setOrigin(ox, oy).setTint(P.sprite);
  const shadow = s.add.image(-30, 4, 'glow').setTint(P.snowDeep).setDisplaySize(360, 80).setAlpha(0.7);
  const hd = s.add.container(0, -330, []), eyes = [-20, 20].map((q) => s.add.ellipse(q, -21, 11, 15, 0x26233a)), gl = [-18, 22].map((q) => s.add.circle(q, -25, 2.6, 0xffffff));
  const h = img(head, 0, -22, 0.5, 0.5), ht = img(hat, 0, -36, 0.5, 0.8), b1 = img(brow, -22, -43, 0.5, 0.5), b2 = img(brow, 22, -43, 0.5, 0.5).setFlipX(true), bird = s.add.image(-14, -128, birdTex(s)).setScale(0.62).setOrigin(0.5, 0.95).setTint(P.sprite), sn = s.add.image(0, -58, lump).setScale(1 / 1.2).setVisible(false);
  hd.add([h, ...eyes, ...gl, b1, b2, ht, bird, sn]);
  const armL = img(arm, -74, -300, 0.5, 24 / 190), armR = img(arm, 74, -300, 0.5, 24 / 190).setFlipX(true), rig = s.add.container(0, 0, [img(body, 0, 0, 0.5, 376 / 390), armL, armR, hd]);
  const f = s.add.container(x, y, [shadow, rig]) as Forester; f.setScale(scale).setBlendMode(Phaser.BlendModes.NORMAL);
  Object.assign(f, { armL, armR, head: hd, hat: ht, bird, snow: sn, rig });
  f.pose = (l, r, ms = 260) => { s.tweens.killTweensOf([armL, armR]); if (!ms) { armL.angle = l; armR.angle = r; } else { s.tweens.add({ targets: armL, angle: l, duration: ms, ease: 'Back.easeOut' }); s.tweens.add({ targets: armR, angle: r, duration: ms, ease: 'Back.easeOut' }); } };
  f.nod = () => { s.tweens.add({ targets: hd, y: -322, angle: 3, duration: 130, yoyo: true, repeat: 1, ease: 'Sine.easeInOut' }); };
  f.brows = (v) => { s.tweens.add({ targets: [b1, b2], y: -43 - v * 9, duration: 140, yoyo: true, hold: 700, ease: 'Sine.easeOut' }); };
  f.hop = () => { s.tweens.add({ targets: rig, y: -34, duration: 170, yoyo: true, repeat: 1, ease: 'Sine.easeOut' }); };
  f.doff = () => { f.pose(8, -168, 320); s.tweens.add({ targets: ht, y: -104, x: 46, angle: 24, duration: 420, hold: 900, yoyo: true, ease: 'Sine.easeInOut', onComplete: () => f.pose(8, -8) }); s.tweens.add({ targets: bird, y: -196, x: 30, duration: 420, hold: 900, yoyo: true, ease: 'Sine.easeInOut' }); };
  f.pose(8, -8, 0);
  s.tweens.add({ targets: rig, scaleY: 1.014, duration: 1700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  const blink = () => { s.tweens.add({ targets: eyes, scaleY: 0.1, duration: 70, yoyo: true }); s.time.delayedCall(1800 + Math.random() * 3000, blink); }; s.time.delayedCall(1200, blink);
  const peck = () => { s.tweens.add({ targets: bird, angle: { from: -14, to: 0 }, duration: 160, yoyo: true, repeat: 1 }); s.time.delayedCall(2600 + Math.random() * 3000, peck); }; s.time.delayedCall(1500, peck);
  return f;
}
/** Kid arms, for grips (the paper doll has no pose API). Angles: 0 = down, negative = out to the right. */
export function kidArms(k: Kid, l: number, r: number): void { const rig = k.list[1] as Phaser.GameObjects.Container; (rig.list[3] as Phaser.GameObjects.Container).angle = l; (rig.list[4] as Phaser.GameObjects.Container).angle = r; }
export function kidLegs(k: Kid, a: number): void { const rig = k.list[1] as Phaser.GameObjects.Container; (rig.list[0] as Phaser.GameObjects.Container).angle = a; (rig.list[1] as Phaser.GameObjects.Container).angle = -a; }

export const birdTex = (s: Phaser.Scene): string => bake(s, 'bird', 84, 72, (c) => {
  c.fillStyle = '#3b5470'; taper(c, [30, 44, 14, 56, 2, 64], 12, 5); c.fillStyle = '#f0c93e'; blob(c, 42, 42, 22, 19, -0.3); c.fillStyle = '#6f9a5e'; blob(c, 34, 36, 21, 14, 0.25); c.fillStyle = '#4c6a88'; blob(c, 28, 42, 17, 9, 0.45); c.fillStyle = '#e8f2fa'; taper(c, [24, 40, 38, 47], 3, 2);
  c.fillStyle = '#1f2436'; blob(c, 56, 24, 15, 14); taper(c, [52, 34, 46, 46, 44, 58], 8, 3); c.fillStyle = '#fbfdff'; blob(c, 58, 28, 9, 6.5); c.fillStyle = '#1f2436'; taper(c, [69, 24, 79, 26], 6, 1); blob(c, 61, 21, 2.4, 2.6); c.fillStyle = '#fff'; blob(c, 62, 20, 0.9, 0.9);
  c.strokeStyle = '#5a5570'; c.lineWidth = 2.5; for (const q of [38, 47]) { c.beginPath(); c.moveTo(q, 58); c.lineTo(q + 1, 68); c.stroke(); }
}, 1.5);
export const squirrelTex = (s: Phaser.Scene): string => bake(s, 'squirrel', 130, 130, (c) => {
  const a = 0xb9704a, g = 0x8f8fa4; c.fillStyle = rgba(mix(a, g, 0.55)); taper(c, [44, 116, 14, 90, 16, 48, 44, 26], 26, 36); fur(c, 5, [[20, 92], [14, 70], [20, 48], [36, 32], [52, 28]], 17, mix(a, g, 0.4), 0x6b5a70);
  c.fillStyle = rgba(mix(a, g, 0.3)); blob(c, 68, 90, 27, 32); c.fillStyle = '#f5efe6'; blob(c, 78, 94, 15, 23); c.fillStyle = rgba(mix(a, g, 0.2)); blob(c, 80, 52, 22, 19); blob(c, 54, 114, 22, 9);
  for (const [x, t] of [[68, -5], [88, 4]]) { c.fillStyle = rgba(a); taper(c, [x, 42, x + t, 26, x + t * 1.8, 8], 12, 3); } c.fillStyle = '#f5efe6'; blob(c, 90, 58, 12, 8); c.fillStyle = '#231d30'; blob(c, 84, 48, 4.5, 5.5); c.fillStyle = '#fff'; blob(c, 86, 46, 1.6, 1.6); c.fillStyle = '#5b2f2a'; blob(c, 101, 54, 3.5, 3);
  c.fillStyle = rgba(a); taper(c, [70, 82, 88, 84, 98, 78], 10, 7); c.fillStyle = '#7a5238'; blob(c, 102, 76, 9, 12, 0.5); c.strokeStyle = '#a87b52'; c.lineWidth = 2; for (const q of [-5, 0, 5]) { c.beginPath(); c.moveTo(96, 76 + q); c.lineTo(108, 73 + q); c.stroke(); }
}, 1.5, 0.5);
export const eyesTex = (s: Phaser.Scene): string => bake(s, 'eyes', 60, 30, (c) => { for (const q of [16, 44]) { c.fillStyle = 'rgba(255,214,110,0.35)'; blob(c, q, 15, 14, 13); c.fillStyle = '#ffe9a0'; blob(c, q, 15, 9, 9); c.fillStyle = '#1a1426'; blob(c, q, 15, 4.5, 7); c.fillStyle = '#fff'; blob(c, q + 2, 11, 1.8, 1.8); } }, 1.5);
export const nestTex = (s: Phaser.Scene): string => bake(s, 'nest', 90, 60, (c) => { const r = rng(2); c.fillStyle = '#4a3530'; blob(c, 45, 38, 36, 18); for (let i = 0; i < 46; i++) { c.strokeStyle = rgba([0x7a5a42, 0xa88460, 0x3e2c30][i % 3]); c.lineWidth = 2; const a = r() * 6.3; c.beginPath(); c.moveTo(45 + Math.cos(a) * 36, 38 + Math.sin(a) * 14); c.lineTo(45 + Math.cos(a + 0.8) * 34, 38 + Math.sin(a + 0.8) * 15); c.stroke(); } c.fillStyle = '#fff'; for (const q of [34, 46, 57]) blob(c, q, 28, 8, 9); }, 1.5);

export const coneTex = (s: Phaser.Scene): string => bake(s, 'cone', 44, 60, (c) => { for (let i = 6; i >= 0; i--) { const q = i / 6, w = 17 * Math.sin(Math.PI * (0.16 + q * 0.74)); for (const x of [-0.6, 0.6, 0]) { c.fillStyle = rgba(mix(0x5a3626, 0xb98254, 0.25 + (1 - q) * 0.5 + x * 0.2)); blob(c, 22 + x * w, 10 + i * 6.8, w * 0.62, 6); } } c.fillStyle = 'rgba(255,255,255,0.9)'; blob(c, 24, 8, 9, 4); }, 1.4, 0.6);
export const pieTex = (s: Phaser.Scene): string => bake(s, 'pie', 100, 64, (c) => { c.fillStyle = '#dfe7f4'; blob(c, 50, 48, 47, 11); c.fillStyle = '#c67a34'; blob(c, 50, 40, 40, 16); c.fillStyle = '#e8a850'; blob(c, 50, 34, 39, 16); c.fillStyle = '#a8323c'; blob(c, 50, 32, 28, 10); c.strokeStyle = '#f2bf68'; c.lineWidth = 6; for (const q of [-16, 0, 16]) { c.beginPath(); c.moveTo(50 + q - 9, 23); c.lineTo(50 + q + 9, 42); c.moveTo(50 + q + 9, 23); c.lineTo(50 + q - 9, 42); c.stroke(); } }, 1.4, 0.5);
export const thermosTex = (s: Phaser.Scene): string => bake(s, 'lunch', 190, 120, (c) => {
  c.fillStyle = '#e8e4da'; c.beginPath(); c.moveTo(6, 100); c.lineTo(40, 78); c.lineTo(176, 80); c.lineTo(186, 104); c.fill(); c.fillStyle = 'rgba(200,60,56,0.8)'; for (let i = 0; i < 5; i++) c.fillRect(26 + i * 32, 80, 9, 22);
  c.fillStyle = '#c8433e'; c.beginPath(); c.roundRect(40, 18, 34, 74, 8); c.fill(); c.fillStyle = '#f3e2b4'; c.fillRect(40, 44, 34, 9); c.fillRect(40, 58, 34, 4); c.fillStyle = '#d7dee9'; c.beginPath(); c.roundRect(43, 4, 28, 20, 5); c.fill();
  c.fillStyle = '#c98b4c'; c.beginPath(); c.roundRect(92, 66, 62, 24, 10); c.fill(); c.fillStyle = '#f7f1e4'; c.beginPath(); c.roundRect(94, 60, 58, 11, 5); c.fill(); c.fillStyle = '#7fae58'; c.beginPath(); c.moveTo(160, 92); c.lineTo(178, 62); c.lineTo(184, 90); c.fill();
}, 1.4, 0.5);
export const snowmanTex = (s: Phaser.Scene, P: ForestPalette): string => bake(s, 'snowman', 150, 210, (c) => {
  const ball = (x: number, y: number, R: number) => { const g = c.createRadialGradient(x + R * 0.4, y - R * 0.5, 2, x, y, R * 1.1); g.addColorStop(0, rgba(P.snowLit)); g.addColorStop(0.5, rgba(P.snow)); g.addColorStop(1, rgba(P.snowShade)); c.fillStyle = g; blob(c, x, y, R, R * 0.94); };
  ball(75, 158, 48); c.fillStyle = '#5a4038'; taper(c, [40, 104, 14, 84, 4, 66], 6, 3); taper(c, [110, 104, 136, 90, 146, 72], 6, 3); ball(75, 98, 36); c.fillStyle = '#3f7a4e'; blob(c, 75, 72, 30, 8); taper(c, [90, 74, 96, 96, 92, 116], 13, 11); ball(75, 50, 27);
  c.fillStyle = '#23202f'; for (const [x, y] of [[66, 44], [85, 44], [75, 90], [75, 106]]) blob(c, x, y, 3.4, 3.6); c.fillStyle = '#ee8a34'; taper(c, [76, 52, 102, 57], 9, 1); fur(c, 6, [[52, 28], [66, 22], [82, 22], [97, 28]], 11, FUR, 0x4c4964); c.fillStyle = '#6d4a3a'; blob(c, 75, 14, 22, 12);
}, 1.3);
/** Old wooden sledge, side view, pulled to the right. */
export const sledTex = (s: Phaser.Scene, P: ForestPalette): string => bake(s, 'sled', 300, 84, (c) => {
  const w = mix(0xb87a48, P.snowDeep, 0.12), d = mix(w, P.dark, 0.5), r = rng(4);
  for (const [dy, col] of [[-6, d], [2, w]] as const) { c.strokeStyle = rgba(col); c.lineWidth = 8; c.beginPath(); c.moveTo(10, 72 + dy); c.lineTo(238, 72 + dy); c.quadraticCurveTo(284, 70 + dy, 286, 30 + dy); c.stroke(); c.strokeStyle = 'rgba(214,230,250,0.8)'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(12, 76 + dy); c.lineTo(238, 76 + dy); c.quadraticCurveTo(286, 75 + dy, 289, 34 + dy); c.stroke(); }
  for (const x of [46, 126, 206]) { c.fillStyle = rgba(d); c.fillRect(x - 5, 38, 11, 34); c.fillStyle = rgba(mix(w, 0xffe0b0, 0.3)); c.fillRect(x + 2, 38, 3, 34); }
  logBar(c, r, P, 16, 36, 250, 36, 14, 'both', w); snowLoad(c, r, P, [[24, 29], [44, 28], [60, 29]], () => 9, 1, 0.05);
}, 1.4);
export const wedgeTex = (s: Phaser.Scene): string => bake(s, 'wedge', 90, 40, (c) => { c.fillStyle = '#e2b176'; c.beginPath(); c.moveTo(2, 20); c.lineTo(74, 3); c.lineTo(86, 8); c.lineTo(86, 32); c.lineTo(74, 37); c.fill(); c.fillStyle = '#b57f48'; c.fillRect(74, 5, 12, 30); c.strokeStyle = 'rgba(120,76,40,0.5)'; c.lineWidth = 1.5; for (const q of [-6, 0, 6]) { c.beginPath(); c.moveTo(20, 20 + q * 0.4); c.lineTo(74, 20 + q); c.stroke(); } }, 2, 0.5);
export const axeTex = (s: Phaser.Scene): string => bake(s, 'axe', 180, 90, (c) => { c.fillStyle = '#d6a467'; taper(c, [172, 62, 110, 46, 30, 38], 15, 12); c.fillStyle = '#f0c890'; taper(c, [168, 58, 110, 42, 34, 34], 4, 3); const g = c.createLinearGradient(0, 0, 70, 90); g.addColorStop(0, '#eaf3fd'); g.addColorStop(0.4, '#8fa0b8'); g.addColorStop(1, '#4e5a78'); c.fillStyle = g; c.beginPath(); c.moveTo(20, 26); c.lineTo(56, 22); c.lineTo(56, 52); c.lineTo(30, 54); c.quadraticCurveTo(22, 74, 8, 84); c.quadraticCurveTo(-2, 50, 6, 10); c.quadraticCurveTo(12, 20, 20, 26); c.fill(); }, 2, 0.4);
export const mooseTex = (s: Phaser.Scene, P: ForestPalette): string => bake(s, 'moose', 380, 360, (c) => {
  const a = mix(0x5e4a4c, P.snowDeep, 0.25), d = mix(a, P.dark, 0.5), l = mix(a, P.snowLit, 0.22), leg = mix(0xb8a89c, P.snowShade, 0.35);
  for (const [x, col] of [[120, d], [250, d], [98, leg], [272, leg]] as const) { c.fillStyle = rgba(mix(col, d, 0.2)); taper(c, [x, 190, x + 5, 262, x - 2, 340], 34, 13); c.fillStyle = rgba(P.dark); taper(c, [x - 2, 338, x - 3, 354], 17, 22); }
  c.fillStyle = rgba(a); c.beginPath(); c.moveTo(76, 150); c.quadraticCurveTo(110, 112, 190, 128); c.quadraticCurveTo(236, 88, 286, 118); c.quadraticCurveTo(320, 160, 290, 214); c.quadraticCurveTo(200, 236, 110, 222); c.quadraticCurveTo(66, 210, 76, 150); c.fill();
  c.fillStyle = rgba(d); taper(c, [226, 116, 268, 112, 312, 92], 72, 54); c.fillStyle = rgba(a); taper(c, [286, 112, 320, 84], 66, 48); blob(c, 322, 86, 30, 27, 0.4); taper(c, [322, 90, 352, 116, 362, 136], 44, 36); blob(c, 360, 134, 19, 21, 0.3); c.fillStyle = rgba(l); taper(c, [330, 80, 356, 106], 12, 8); c.fillStyle = rgba(d); taper(c, [318, 118, 322, 150], 20, 6); blob(c, 366, 134, 4, 5);
  c.fillStyle = rgba(a); taper(c, [300, 70, 276, 58], 18, 6); c.fillStyle = '#17131f'; blob(c, 330, 80, 4.6, 5.4); c.fillStyle = '#fff'; blob(c, 331.5, 78, 1.7, 1.7);
  for (const q of [-1, 1]) { const col = q < 0 ? mix(0xc9a77c, P.snowDeep, 0.35) : 0xd9b98c; c.fillStyle = rgba(col); taper(c, [314, 62, 314 + q * 26, 44, 314 + q * 40, 34], 12, 24); blob(c, 314 + q * 48, 22, 27, 17, q * -0.5); for (let i = 0; i < 5; i++) taper(c, [314 + q * (30 + i * 9), 18 - i * 1.5, 314 + q * (30 + i * 13), -8 + Math.abs(i - 2) * 4 + 6], 9, 3); }
  snowLoad(c, rng(6), P, [[96, 134], [150, 126], [200, 124], [244, 108], [280, 112]], () => 20, 1, 0.05);
}, 1.3, 0.6);
/** Big trunk piece for the close-up: plated bark, lit from the right. (w/2, h) = middle of the cut. `flare` widens the foot. */
export function paintTrunkPiece(P: ForestPalette, w: number, h: number, k: number, seed: number, flare = 0): HTMLCanvasElement {
  const [cv, c] = canvas((w + 40) * k, h * k); c.scale(k, k); const cx = (w + 40) / 2, r = rng(seed), W2 = (y: number) => (w / 2) * (1 + flare * 0.32 * Math.pow(y / h, 3)), base = mix(P.bark, P.pineBark, 0.55);
  c.beginPath(); c.moveTo(cx - W2(0), 0); for (let y = 0; y <= h; y += 4) c.lineTo(cx - W2(y), y); c.lineTo(cx - W2(h), h); c.lineTo(cx + W2(h), h); for (let y = h; y >= 0; y -= 4) c.lineTo(cx + W2(y), y); c.closePath(); c.clip();
  const g = c.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0); g.addColorStop(0, rgba(mix(base, P.dark, 0.85))); g.addColorStop(0.45, rgba(mix(base, P.dark, 0.35))); g.addColorStop(0.82, rgba(mix(base, 0xffffff, 0.08))); g.addColorStop(1, rgba(mix(base, P.snowLit, 0.5))); c.fillStyle = g; c.fillRect(0, 0, w + 40, h);
  for (let y = -4; y < h + 6; y += 6) for (let x = -w * 0.65; x < w * 0.65; x += 6 + r() * 4) { const X = cx + x + r() * 4, Y = y + r() * 5, u = x / w + 0.5, a = 3.4 + r() * 2.6, b = 3 + r() * 3.2; c.fillStyle = rgba(mix(P.dark, base, 0.25), 0.55); blob(c, X, Y + 1.3, a, b); c.fillStyle = rgba(mix(mix(base, P.dark, 0.6 - u * 0.5), P.snowLit, Math.max(0, u - 0.62) * 0.9), 0.75); blob(c, X + 0.6, Y, a * 0.82, b * 0.75); }
  for (let i = 0; i < 7; i++) { const y = r() * h; c.fillStyle = rgba(P.snow, 0.8); blob(c, cx + w * (0.36 + r() * 0.12), y, 2.5 + r() * 3, 3 + r() * 5); }
  return cv;
}
/** The sawn face seen from above: year rings. */
export function paintRings(c: Ctx, R: number, years: number, seed: number): void {
  const r = rng(seed); c.fillStyle = '#5a3c30'; blob(c, 0, 0, R, R); c.fillStyle = '#e9c08a'; blob(c, 0, 0, R * 0.93, R * 0.93); const g = c.createRadialGradient(0, 0, 0, 0, 0, R * 0.93); g.addColorStop(0, 'rgba(196,122,62,0.65)'); g.addColorStop(0.6, 'rgba(230,170,110,0.15)'); g.addColorStop(1, 'rgba(255,236,196,0.5)'); c.fillStyle = g; blob(c, 0, 0, R * 0.93, R * 0.93);
  for (let i = 1; i <= years; i++) { const q = (i / (years + 0.6)) * R * 0.93; c.strokeStyle = rgba(0x9a6238, 0.5 + r() * 0.4); c.lineWidth = 1 + r() * 1.6; c.beginPath(); for (let a = 0; a <= 6.4; a += 0.2) { const rr = q * (1 + Math.sin(a * 3 + seed) * 0.02 + Math.sin(a + seed) * 0.03); c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } c.stroke(); }
}

/** Short spoken line in a paper bubble with a mumbling voice. One at a time. */
export class Talk {
  private box?: Phaser.GameObjects.Container; private off?: Phaser.Time.TimerEvent; last = '';
  constructor(private s: Phaser.Scene) {}
  say(text: string, x: number, y: number, ms = 0, voice: 'old' | 'none' = 'old'): void {
    this.hush(); this.last = text; const s = this.s;
    const t = s.add.text(0, 0, text, { fontFamily: FONT_UI, fontSize: '29px', fontStyle: 'bold', color: '#3a2a3c', align: 'center', wordWrap: { width: 420 }, lineSpacing: -3 }).setOrigin(0.5), w = t.width + 46, h = t.height + 28;
    const X = Phaser.Math.Clamp(x, w / 2 + 14, W - w / 2 - 14), Y = y - h / 2 - 22, g = s.add.graphics(), tip = Phaser.Math.Clamp(x - X, -w / 2 + 34, w / 2 - 34);
    g.fillStyle(0x1d2333, 0.25).fillRoundedRect(-w / 2 + 3, -h / 2 + 6, w, h, 26).fillStyle(0xfff4e0, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 26).fillTriangle(tip - 15, h / 2 - 2, tip + 15, h / 2 - 2, tip + 5, h / 2 + 22);
    const c = this.box = s.add.container(X, Y + 14, [g, t]).setDepth(2100).setScrollFactor(0).setScale(0.7).setAlpha(0).setBlendMode(Phaser.BlendModes.NORMAL);
    s.tweens.add({ targets: c, scale: 1, alpha: 1, y: Y, duration: 240, ease: 'Back.easeOut' });
    if (voice === 'old') { const n = Math.min(7, 2 + Math.floor(text.length / 9)); for (let i = 0; i < n; i++) s.time.delayedCall(i * 95, () => audio.play('ft.mumble', { pitch: 0.85 + ((text.charCodeAt((i * 5) % text.length) % 7) / 7) * 0.4, volume: 0.5 })); }
    this.off = s.time.delayedCall(ms || 1500 + text.length * 38, () => this.hush());
  }
  hush(): void { this.off?.remove(false); const b = this.box; this.box = undefined; if (b) this.s.tweens.add({ targets: b, alpha: 0, scale: 0.9, duration: 160, onComplete: () => b.destroy() }); }
}
export const buzz = (p: number | number[]): void => { try { navigator.vibrate?.(p); } catch { /* not supported */ } };
