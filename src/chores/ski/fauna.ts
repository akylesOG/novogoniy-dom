import Phaser from 'phaser';
import { blob, canvas, mix, rgba, rng, snowLoad, taper as taper0 } from '../../forest';
import type { Baker } from './art';

/** kit's tapered stroke through a smoothed line */
function taper(c: CanvasRenderingContext2D, p: number[], a: number, b: number): void {
  const n = p.length / 2; if (n < 3) { taper0(c, p, a, b); return; } const o: number[] = [], q = (i: number, k: number) => p[Math.max(0, Math.min(n - 1, i)) * 2 + k];
  for (let i = 0; i < n - 1; i++) for (let s = 0; s < 6; s++) { const t = s / 6; for (const k of [0, 1]) o.push(0.5 * (2 * q(i, k) + (q(i + 1, k) - q(i - 1, k)) * t + (2 * q(i - 1, k) - 5 * q(i, k) + 4 * q(i + 1, k) - q(i + 2, k)) * t * t + (3 * q(i, k) - q(i - 1, k) - 3 * q(i + 1, k) + q(i + 2, k)) * t * t * t)); }
  o.push(p[p.length - 2], p[p.length - 1]); taper0(c, o, a, b);
}
/** Forest folk that run on their own legs: elk, fox, hare; and a flock of bullfinches. Facing +x, feet at y = 0. */
interface Leg { top: Phaser.GameObjects.Image; low: Phaser.GameObjects.Image; ph: number; x: number; y: number; l: number; back: boolean }
export class Beast {
  readonly root: Phaser.GameObjects.Container; private legs: Leg[] = []; private t = 0; private body: Phaser.GameObjects.Image; private tail?: Phaser.GameObjects.Image; private by: number;
  constructor(scene: Phaser.Scene, b: Baker, readonly kind: 'elk' | 'fox' | 'hare', scale: number) {
    bakeBeast(scene, b, kind); const S = SPEC[kind], im = (n: string, ox: number, oy: number) => scene.add.image(0, 0, `ski.${kind}.${n}`).setOrigin(ox, oy).setScale(1 / 1.3);
    this.body = im('body', S.ax, S.ay); this.by = -S.h; this.body.y = this.by; const kids: Phaser.GameObjects.Image[] = [];
    S.legs.forEach(([x, ph, back], i) => { const far = i < 2, top = im('top', 0.5, 0.08), low = im('low', 0.5, 0.06); if (far) { top.setTint(0x9aa0c0); low.setTint(0x9aa0c0); } this.legs.push({ top, low, ph, x, y: -S.h + S.hip, l: S.l1, back }); kids.push(low, top); });
    if (kind === 'fox') this.tail = im('tail', 0.95, 0.5).setPosition(-46, -S.h - 4);
    this.root = scene.add.container(0, 0, [...kids.slice(0, 4), ...(this.tail ? [this.tail] : []), this.body, ...kids.slice(4)]).setScale(scale).setBlendMode(Phaser.BlendModes.NORMAL);
  }
  /** v = 0 stands and breathes */
  step(dt: number, v: number): void {
    const S = SPEC[this.kind], run = Math.min(1, v / 260); this.t += dt * (run ? S.rate * (0.55 + 0.45 * Math.min(1.3, v / 600)) : 1); const w = this.t * Math.PI * 2, bound = S.bound * run;
    this.body.y = this.by - Math.abs(Math.sin(w)) * bound - (run ? 0 : Math.sin(this.t * 2) * 1.2); this.body.rotation = Math.sin(w * (S.bound > 12 ? 1 : 2) + 0.6) * 0.055 * run * (S.bound > 12 ? 2 : 1);
    if (this.tail) { this.tail.y = this.body.y - 2; this.tail.rotation = -0.12 + Math.sin(w + 1) * 0.16; }
    for (const g of this.legs) { const a = Math.sin(w + g.ph) * S.swing * run, up = Math.max(0, Math.cos(w + g.ph)) * run, k = g.back ? 1 : -1, y = g.y + (this.body.y - this.by); g.top.setPosition(g.x, y).setRotation(-a); const bend = g.back ? -(0.16 + up * 0.75) : 0.04 + up * 1.15; const kx = g.x + Math.sin(a) * g.l, ky = y + Math.cos(a) * g.l; g.low.setPosition(kx, ky).setRotation(-a + bend * (g.back ? -1 : 1)); void k; }
  }
}
type Spec = { h: number; hip: number; ax: number; ay: number; l1: number; legs: [number, number, boolean][]; rate: number; bound: number; swing: number };
const P2 = Math.PI;
const SPEC: Record<'elk' | 'fox' | 'hare', Spec> = {
  elk: { h: 172, hip: 24, ax: 0.42, ay: 245 / 360, l1: 74, legs: [[-74, P2, true], [66, 0, false], [-88, 0, true], [52, P2, false]], rate: 1.7, bound: 10, swing: 0.62 },
  fox: { h: 44, hip: 6, ax: 0.44, ay: 0.6, l1: 20, legs: [[-34, 0.5, true], [30, P2 + 0.4, false], [-40, 0, true], [24, P2, false]], rate: 2.7, bound: 16, swing: 0.95 },
  hare: { h: 26, hip: 4, ax: 0.46, ay: 0.62, l1: 13, legs: [[-22, 0.3, true], [20, P2 + 0.3, false], [-26, 0, true], [16, P2, false]], rate: 3.2, bound: 34, swing: 1.1 },
};
function bakeBeast(scene: Phaser.Scene, b: Baker, kind: 'elk' | 'fox' | 'hare'): void {
  if (scene.textures.exists(`ski.${kind}.body`)) return;
  const P = b.P, q = 1.3, mk = (n: string, w: number, h: number, fn: (c: CanvasRenderingContext2D) => void) => { const [cv, c] = canvas(w * q, h * q); c.scale(q, q); c.lineCap = 'round'; fn(c); b.put(`${kind}.${n}`, cv); };
  const lit = (c: number, k: number) => rgba(mix(c, P.snowLit, k)), dk = (c: number, k: number) => rgba(mix(c, P.dark, k));
  if (kind === 'elk') {
    const col = mix(0x5a4034, P.dark, 0.18), pale = mix(0xb9a894, P.snowShade, 0.25), r = rng(4);
    mk('body', 400, 360, (c) => { // origin (168, 245)
      c.translate(168, 245);
      c.fillStyle = dk(col, 0.45); blob(c, -4, 4, 112, 48); blob(c, 62, -20, 52, 56, -0.3); // belly mass + hump
      c.fillStyle = rgba(col); blob(c, -6, -6, 106, 42); blob(c, 60, -30, 46, 46, -0.35); blob(c, -76, 0, 38, 42);
      c.fillStyle = lit(col, 0.2); blob(c, 0, -28, 92, 17, -0.04); blob(c, 64, -58, 32, 15, 0.1);
      c.fillStyle = dk(col, 0.35); taper(c, [84, -36, 122, -66, 146, -92], 66, 42); c.fillStyle = rgba(col); taper(c, [84, -46, 124, -76, 148, -98], 48, 34);
      c.fillStyle = dk(col, 0.3); taper(c, [142, -98, 176, -86, 208, -66], 44, 33); blob(c, 206, -64, 20, 17, 0.3); c.fillStyle = rgba(col); taper(c, [142, -104, 178, -92, 204, -74], 32, 24); c.fillStyle = rgba(mix(col, pale, 0.35)); blob(c, 210, -66, 14, 12, 0.4); c.fillStyle = rgba(P.dark); blob(c, 218, -70, 3, 4); // muzzle
      c.fillStyle = dk(col, 0.4); taper(c, [150, -70, 146, -44, 150, -22], 16, 5); // the bell
      c.fillStyle = rgba(mix(col, pale, 0.2)); taper(c, [134, -112, 118, -136, 108, -146], 17, 4); c.fillStyle = dk(col, 0.2); taper(c, [146, -114, 142, -140, 136, -152], 13, 3); c.fillStyle = '#14101c'; blob(c, 164, -100, 4.6, 5); c.fillStyle = '#fff'; blob(c, 165.6, -102, 1.5, 1.6);
      const ant = (dx: number, k: number, colr: string) => { c.fillStyle = colr; taper(c, [148 + dx, -118, 134 + dx, -150, 112 + dx, -166], 9, 11); c.beginPath(); c.ellipse(94 + dx, -176, 40 * k, 17, 0.35, 0, 7); c.fill(); for (let i = 0; i < 6; i++) { const a = -2.7 + i * 0.36; taper(c, [94 + dx + Math.cos(a) * 24, -178 + Math.sin(a) * 11, 94 + dx + Math.cos(a) * 52 * k, -184 + Math.sin(a) * 38], 9, 2.4); } };
      ant(18, 0.85, rgba(mix(pale, P.dark, 0.35))); ant(0, 1, rgba(pale)); c.fillStyle = lit(pale, 0.55); taper(c, [64, -188, 92, -184, 122, -168], 4, 2);
      c.fillStyle = rgba(pale); taper(c, [-108, -14, -118, 4, -114, 18], 13, 6); snowLoad(c, r, P, [[-70, -40], [-30, -44], [10, -46], [44, -66]], (k) => 12 + 5 * Math.sin(k * 7), 1, 0.05);
      for (let i = 0; i < 70; i++) { c.strokeStyle = rgba(r() < 0.5 ? P.dark : mix(col, P.snowLit, 0.3), 0.22); c.lineWidth = 1.4; const x = -100 + r() * 180, y = -28 + r() * 60; c.beginPath(); c.moveTo(x, y); c.lineTo(x - 9, y + 5); c.stroke(); }
    });
    mk('top', 56, 96, (c) => { c.fillStyle = dk(col, 0.3); taper(c, [28, 8, 28, 40, 28, 84], 42, 17); c.fillStyle = rgba(col); taper(c, [31, 8, 31, 40, 30, 82], 28, 10); }); mk('low', 40, 104, (c) => { c.fillStyle = rgba(mix(pale, P.dark, 0.25)); taper(c, [20, 6, 20, 50, 20, 88], 15, 10); c.fillStyle = rgba(pale); taper(c, [22, 6, 22, 50, 22, 86], 8, 5); c.fillStyle = '#1d1a26'; c.beginPath(); c.moveTo(13, 86); c.lineTo(28, 86); c.lineTo(32, 98); c.lineTo(12, 98); c.fill(); });
  } else {
    const hare = kind === 'hare', col = hare ? mix(0xf4f4f6, P.snow, 0.2) : mix(0xdd6a26, P.dark, 0.08), sh = hare ? mix(P.snow, P.snowShade, 0.55) : mix(0x9b3f18, P.dark, 0.15), w = hare ? 0.62 : 1;
    mk('body', 170 * w, 120 * w, (c) => { c.translate(170 * w * SPEC[kind].ax, 120 * w * SPEC[kind].ay); c.scale(w, w);
      c.fillStyle = rgba(sh); blob(c, 0, 4, 52, hare ? 21 : 17); blob(c, -28, 2, 24, hare ? 24 : 18); c.fillStyle = rgba(col); blob(c, 2, -1, 49, hare ? 18 : 13); blob(c, -26, -2, 20, hare ? 20 : 14); c.fillStyle = rgba(sh); taper(c, [32, 0, 54, -18], 30, 24); c.fillStyle = rgba(col); taper(c, [32, -4, 54, -21], 22, 18);
      c.fillStyle = rgba(col); blob(c, 62, -26, 18, 15, 0.1); if (hare) { c.fillStyle = rgba(sh); blob(c, 34, -52, 28, 6.4, 0.5); c.fillStyle = rgba(col); blob(c, 38, -46, 27, 6.4, 0.34); c.fillStyle = rgba(P.dark); blob(c, 12, -66, 6, 4, 0.5); blob(c, 13, -56, 5, 3.6, 0.3); c.fillStyle = rgba(col); blob(c, -52, -10, 10, 9); }
      else { taper(c, [66, -26, 84, -20, 94, -16], 21, 6); c.fillStyle = '#fbf3ea'; taper(c, [58, -14, 78, -14, 92, -14], 12, 4); taper(c, [38, 8, 52, -4], 16, 12); c.fillStyle = rgba(sh); taper(c, [56, -36, 52, -58], 14, 2); c.fillStyle = rgba(col); taper(c, [64, -36, 64, -60], 14, 2); c.fillStyle = '#1b1420'; blob(c, 52.6, -55, 2.6, 5); blob(c, 64, -56, 2.6, 5); }
      c.fillStyle = '#15111c'; blob(c, hare ? 67 : 70, -28, 3, 3.6); blob(c, hare ? 79 : 94, hare ? -24 : -16, 2.8, 2.6); c.fillStyle = '#fff'; blob(c, hare ? 68 : 71, -29.4, 1.1, 1.2); });
    mk('top', 24, hare ? 24 : 30, (c) => { c.fillStyle = rgba(hare ? sh : col); taper(c, [12, 2, 12, hare ? 18 : 24], hare ? 16 : 15, 8); }); mk('low', 24, hare ? 22 : 30, (c) => { c.fillStyle = hare ? rgba(col) : '#2c1a1c'; taper(c, [12, 2, 12, hare ? 14 : 23], 7, 5); blob(c, 15, hare ? 15 : 24, hare ? 8 : 5, 3.4); });
    if (!hare) mk('tail', 90, 44, (c) => { c.fillStyle = rgba(sh); taper(c, [84, 22, 52, 26, 16, 24], 12, 28); c.fillStyle = rgba(col); taper(c, [84, 20, 52, 21, 18, 20], 10, 22); c.fillStyle = '#fdf6ee'; blob(c, 13, 22, 13, 11); });
  }
}

/** Bullfinches: red-breasted puffballs that burst off a bush and follow the skier for a moment. */
export class Flock {
  private birds: { im: Phaser.GameObjects.Image; vx: number; vy: number; ph: number }[] = []; alive = true; go = false; said = false; private t = 0;
  constructor(scene: Phaser.Scene, b: Baker, box: Phaser.GameObjects.Container, x: number, y: number) {
    const P = b.P; if (!scene.textures.exists('ski.finch')) { const [cv, c] = canvas(72, 60); c.fillStyle = '#2a2c3c'; taper(c, [24, 34, 4, 40], 11, 6); c.fillStyle = rgba(mix(0x8b95a8, P.snowShade, 0.2)); blob(c, 34, 28, 21, 16, -0.2); c.fillStyle = rgba(mix(0xe2443c, P.dark, 0.05)); blob(c, 41, 33, 16, 14, -0.2); c.fillStyle = 'rgba(255,190,170,0.5)'; blob(c, 46, 30, 7, 6); c.fillStyle = '#20202e'; blob(c, 52, 18, 10.5, 9.5); taper(c, [58, 19, 67, 23], 8, 1.5); c.fillStyle = '#fff'; blob(c, 55, 16, 1.6, 1.6); b.put('finch', cv); const [wv, w] = canvas(44, 34); w.fillStyle = '#2f3346'; w.beginPath(); w.moveTo(40, 28); w.quadraticCurveTo(24, 2, 2, 2); w.quadraticCurveTo(10, 24, 40, 32); w.fill(); w.fillStyle = 'rgba(240,244,250,0.9)'; taper(w, [30, 20, 14, 10], 4, 2); b.put('wing', wv); }
    for (let i = 0; i < 7; i++) { const im = scene.add.image(x + (i - 3) * 24, y - 14 - ((i * 37) % 50), 'ski.finch').setScale(0.62).setTint(P.sprite); box.add(im); this.birds.push({ im, vx: 160 + i * 34 + Math.random() * 90, vy: -190 - Math.random() * 150, ph: Math.random() * 6 }); }
  }
  step(dt: number, v: number): void { this.t += dt; for (const b of this.birds) { b.vy += 50 * dt; b.im.x += (b.vx + v * 0.55) * dt; b.im.y += b.vy * dt + Math.sin(this.t * 6 + b.ph) * 1.4; b.im.scaleY = 0.62 * (0.8 + 0.34 * Math.sin(this.t * 34 + b.ph)); b.im.rotation = -0.2 + Math.sin(this.t * 5 + b.ph) * 0.12; } if (this.t > 5) this.destroy(); }
  destroy(): void { this.birds.forEach((b) => b.im.destroy()); this.birds = []; this.alive = false; }
}
