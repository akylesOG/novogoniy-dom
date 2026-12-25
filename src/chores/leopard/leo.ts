import Phaser from 'phaser';
import { audio } from '../../core/audio';
import { LOOK_TEX } from '../../core/look';
import { blob, clamp, line, mix, rgba, rnd, type Ctx, type Mountain } from '../../mountain';
import { Atlas } from './art';

/**
 * THE SNOW LEOPARD, a jointed animal. One pose = a row of numbers; every number is on its own spring, so she flows from any pose into any other.
 * Legs are solved to their paws, the tail is a chain with a will of its own, a leap is crouch → wiggle → flight → heavy landing.
 * Local space: she looks to the right, (0, 0) is the snow under her belly.
 */
//                     hip x y a       chest x y a      head x y a       near fore  far fore   near hind  far hind   tail: base, curl, tip (degrees)
export const POSES = {
  stand:   [-56, -82, 0,     50, -86, 0,      97, -117, 0,     60, 0,     42, 0,     -46, 0,    -68, 0,    172, -7, 11],
  sit:     [-26, -42, -38,   24, -94, -44,    50, -148, 0,     42, 0,     57, 0,     12, 0,     26, -1,    150, -7, 13],
  lie:     [-54, -37, 0,     40, -41, 0,      84, -78, 0,      92, -3,    106, -2,   -14, -2,   -26, -3,   150, -8, 14],
  sleep:   [-52, -35, 0,     38, -36, 4,      92, -38, 6,      94, -3,    108, -2,   -14, -2,   -26, -3,   150, -8, 14],
  crouch:  [-54, -64, 7,     44, -44, 6,      92, -58, 0,      74, 0,     58, 0,     -36, 0,    -56, 0,    184, -2, 4],
  sneak:   [-58, -62, 0,     48, -56, 0,      102, -66, 0,     66, 0,     46, 0,     -44, 0,    -66, 0,    178, -4, 8],
  sniff:   [-58, -82, 4,     46, -76, 12,     108, -58, 8,     58, 0,     40, 0,     -48, 0,    -70, 0,    196, -3, 8],
  air:     [-64, -72, -4,    56, -80, -4,     108, -104, 0,    134, -70,  120, -52,  -134, -44, -120, -28, 178, 2, 0],
  tuck:    [-50, -78, 10,    46, -84, 0,      96, -106, 4,     84, -34,   70, -22,   -10, -30,  -26, -20,  196, 3, -2],
  land:    [-44, -76, 16,    46, -50, 14,     90, -66, 8,      78, 0,     60, 0,     -28, 0,    -52, 0,    214, -2, 6],
  stretch: [-56, -92, 14,    34, -42, 18,     82, -50, -8,     118, 0,    102, 0,    -48, 0,    -68, 0,    216, -5, 14],
  lick:    [-26, -42, -38,   24, -92, -42,    56, -140, 14,    74, -122,  57, 0,     12, 0,     26, -1,    150, -7, 13],
  bat:     [-30, -44, -32,   28, -92, -34,    60, -140, 4,     112, -108, 57, 0,     8, 0,      24, -1,    188, -5, 12],
  offer:   [-28, -42, -36,   26, -92, -40,    56, -142, 6,     100, -36,  57, 0,     10, 0,     26, -1,    150, -7, 13],
  hug:     [-86, -36, 0,     58, -44, -4,     104, -92, 0,     112, -3,   126, -2,   -44, -2,   -58, -3,   78, -7, -3],
  dangle:  [-54, -37, 0,     40, -41, 0,      92, -52, 6,      100, 34,   84, 46,    -14, -2,   -26, -3,   150, -8, 14],
  tug:     [-66, -66, -6,    34, -58, 8,      84, -78, -12,    76, 0,     58, 0,     -30, 0,    -52, 0,    200, -3, 9],
} satisfies Record<string, number[]>;
export type Pose = keyof typeof POSES;
export type Mood3 = 'open' | 'happy' | 'wide' | 'half' | 'shut';
const N = 20, D2R = Math.PI / 180, S1 = 45, S2 = 41, H1 = 47, H2 = 45;

function furry(c: Ctx, pts: number[], col: number, r: () => number, len = 6): void {
  c.fillStyle = rgba(col); const n = pts.length / 2, P = (i: number): [number, number] => [pts[((i + n) % n) * 2], pts[((i + n) % n) * 2 + 1]]; c.beginPath(); for (let i = 0; i <= n; i++) { const a = P(i), b = P(i + 1), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2; if (!i) c.moveTo(mx, my); else c.quadraticCurveTo(a[0], a[1], mx, my); } c.fill();
  let cx = 0, cy = 0; for (let i = 0; i < n; i++) { cx += pts[i * 2] / n; cy += pts[i * 2 + 1] / n; } c.strokeStyle = rgba(col); c.lineWidth = 2; for (let i = 0; i < n; i++) for (let k = 0; k < 8; k++) { const t = k / 8, a = P(i), b = P(i + 1), e = P(i + 2), m1 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], m2 = [(b[0] + e[0]) / 2, (b[1] + e[1]) / 2], u = 1 - t, x = u * u * m1[0] + 2 * u * t * b[0] + t * t * m2[0], y = u * u * m1[1] + 2 * u * t * b[1] + t * t * m2[1], q = Math.atan2(y - cy, x - cx) + 0.7 + (r() - 0.5) * 0.5; c.beginPath(); c.moveTo(x - Math.cos(q) * 3, y - Math.sin(q) * 3); c.lineTo(x + Math.cos(q) * len, y + Math.sin(q) * len * 0.8); c.stroke(); }
}
const spots = (c: Ctx, r: () => number, list: number[][], ink: number): void => { for (const [x, y, s] of list) { c.fillStyle = rgba(ink, 0.13); blob(c, x, y, s, s * 0.8, 0.3); c.strokeStyle = rgba(ink, 0.76); c.lineWidth = s * 0.44; for (let k = 0; k < 3; k++) { const a = r() * 6 + k * 2.1; c.beginPath(); c.ellipse(x, y, s, s * 0.8, 0.3, a, a + 1.25); c.stroke(); } } };

export function bakeLeopard(scene: Phaser.Scene, M: Mountain): string {
  const key = M.key('leo'); if (scene.textures.exists(key)) return key; const P = M.P, A = new Atlas(1024), K = 1.7, t = 0.1, fur = mix(0xe2dce8, P.snow, t), lt = mix(0xfffaf4, P.snowLit, 0.15), sh = mix(0x9a94b8, P.snowShade, 0.3), ink = mix(0x3a3350, P.rockDark, 0.25);
  const body = (c: Ctx, w: number, h: number, seed: number, list: number[][]) => { const r = rnd(seed), x = w / 2, y = h / 2, a = w / 2 - 9, b = h / 2 - 9, el = (kx: number, ky: number, dy = 0) => Array.from({ length: 12 }, (_, i) => { const q = (i / 12) * 6.283; return [x + Math.cos(q) * a * kx * 1.08, y + dy + Math.sin(q) * b * ky * 1.08]; }).flat(); furry(c, el(0.94, 0.95, b * 0.06), mix(sh, fur, 0.25), r, 6); furry(c, el(1, 0.93, -b * 0.08), fur, r, 6); c.save(); c.globalAlpha = 0.22; furry(c, el(0.9, 0.62, -b * 0.3), lt, r, 6); c.globalAlpha = 0.3; furry(c, el(0.74, 0.36, -b * 0.5), lt, r, 6); c.restore(); spots(c, r, list, ink); };
  A.add('chest', 118, 106, K, (c) => body(c, 118, 106, 3, [[42, 28, 6.5], [62, 24, 6.5], [82, 34, 6], [34, 46, 6], [54, 44, 7], [74, 52, 6.5], [92, 52, 5.5], [44, 64, 6], [64, 70, 5.5]]));
  A.add('belly', 128, 90, K, (c) => { body(c, 128, 90, 5, [[34, 26, 7], [54, 22, 7], [76, 24, 7], [96, 28, 6.5], [44, 42, 7], [66, 42, 7], [88, 44, 6.5], [54, 58, 5], [76, 60, 5]]); });
  A.add('hip', 118, 110, K, (c) => body(c, 118, 110, 8, [[36, 30, 6.5], [56, 24, 7], [78, 30, 6.5], [30, 52, 6], [50, 46, 7], [72, 52, 7], [90, 50, 5.5], [42, 70, 6], [62, 74, 5.5]]));
  A.add('ruff', 92, 84, K, (c) => { const r = rnd(12); furry(c, [10, 44, 20, 18, 46, 9, 72, 18, 82, 44, 70, 68, 46, 76, 22, 68], sh, r, 8); furry(c, [14, 40, 24, 18, 46, 12, 70, 18, 78, 40, 66, 60, 46, 66, 26, 60], fur, r, 8); furry(c, [30, 44, 46, 36, 62, 44, 58, 66, 46, 72, 34, 66], lt, r, 7); spots(c, r, [[26, 32, 4.5], [68, 32, 4.5]], ink); });
  A.add('arm', 46, 74, K, (c) => { const r = rnd(14); furry(c, [6, 18, 14, 5, 32, 5, 40, 18, 37, 48, 30, 68, 16, 68, 9, 48], mix(sh, fur, 0.4), r, 4); furry(c, [8, 17, 15, 6, 31, 6, 37, 17, 33, 46, 27, 64, 17, 64, 11, 46], fur, r, 3); spots(c, r, [[21, 24, 4.6], [28, 38, 4], [18, 44, 3.6], [24, 56, 3]], ink); });
  A.add('fore', 36, 66, K, (c) => { const r = rnd(15); furry(c, [7, 12, 18, 4, 29, 12, 28, 40, 27, 60, 10, 60, 8, 40], sh, r, 3); furry(c, [9, 12, 17, 5, 27, 12, 25, 40, 24, 58, 11, 58, 10, 40], fur, r, 3); for (const [x, y] of [[14, 20], [22, 27], [15, 36], [22, 45]]) { c.fillStyle = rgba(ink, 0.68); blob(c, x, y, 2.8, 2.2); } });
  A.add('thigh', 74, 86, K, (c) => { const r = rnd(16); furry(c, [8, 34, 18, 9, 44, 6, 64, 24, 62, 50, 48, 74, 28, 78, 14, 58], mix(sh, fur, 0.45), r, 5); furry(c, [11, 33, 20, 11, 43, 8, 60, 25, 57, 48, 44, 68, 29, 72, 17, 55], fur, r, 5); spots(c, r, [[30, 24, 6], [46, 30, 6], [32, 42, 5.5], [46, 48, 5], [34, 60, 4]], ink); });
  A.add('paw', 58, 34, K, (c) => { const r = rnd(17); furry(c, [5, 21, 9, 8, 26, 4, 46, 8, 54, 20, 50, 30, 28, 32, 9, 30], sh, r, 3); furry(c, [7, 20, 11, 8, 26, 5, 44, 9, 51, 19, 47, 28, 28, 29, 11, 27], lt, r, 3); for (const x of [30, 39, 47]) line(c, [x, 20, x + 0.6, 28], sh, 2); });
  // slices of the tail: shaded only across, so that a row of them is one soft rope of fur
  for (const [n, k] of [['tail', 0], ['band', 1], ['tip', 2]] as const) A.add(n, 44, 44, K, (c) => { const r = rnd(20 + k), q = c.createLinearGradient(0, 5, 0, 39), top = k ? mix(ink, fur, k === 1 ? 0.22 : 0.12) : lt, mid = k ? mix(ink, fur, 0.06) : fur, low = k ? mix(ink, 0x100c20, 0.3) : sh; q.addColorStop(0, rgba(top)); q.addColorStop(0.45, rgba(mid)); q.addColorStop(1, rgba(low)); c.fillStyle = q; blob(c, 22, 22, k === 1 ? 8 : 15.5, 15.5); c.strokeStyle = q; c.lineWidth = 2.2; for (let i = 0; i < 26; i++) { const a = r() * 6.283, R = 14, x = 22 + Math.cos(a) * R * (k === 1 ? 0.5 : 1), y = 22 + Math.sin(a) * R; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 3 + r() * 3, y + Math.sign(Math.sin(a)) * (2 + r() * 3)); c.stroke(); } });
  A.add('ear', 40, 42, K, (c) => { const r = rnd(23); furry(c, [5, 38, 4, 18, 14, 5, 28, 7, 36, 22, 35, 38], sh, r, 3); furry(c, [10, 36, 10, 20, 17, 11, 26, 13, 31, 24, 30, 36], mix(ink, 0xd08a9a, 0.45), r, 2); c.fillStyle = rgba(lt); blob(c, 20, 38, 13, 7); });
  A.add('head', 116, 100, K, (c) => { const r = rnd(9), o = (p: number[]) => p.map((v, i) => (i % 2 ? v - 6 : v + 3)); furry(c, o([9, 64, 11, 44, 25, 27, 55, 19, 85, 27, 99, 44, 101, 64, 89, 83, 55, 95, 21, 83]), sh, r, 7); furry(c, o([12, 62, 13, 44, 26, 28, 55, 21, 84, 28, 97, 44, 98, 62, 87, 80, 55, 91, 23, 80]), fur, r, 7); for (const p of [[15, 66, 26, 58, 38, 66, 40, 80, 26, 80], [95, 66, 84, 58, 72, 66, 70, 80, 84, 80], [36, 72, 42, 58, 55, 53, 68, 58, 74, 72, 66, 85, 44, 85]]) furry(c, o(p), lt, r, 5); c.save(); c.translate(3, -6);
    for (const [a, b, w] of [[55, 29, 2.8], [46, 31, 2.6], [64, 31, 2.6], [38, 35, 2.8], [72, 35, 2.8], [50.5, 38, 2.1], [59.5, 38, 2.1], [22, 51, 3], [88, 51, 3], [19, 60, 2.6], [91, 60, 2.6]]) { c.fillStyle = rgba(ink, 0.82); blob(c, a, b, w, w * 1.45); }
    for (const d of [-1, 1]) { c.fillStyle = rgba(ink); blob(c, 55 + d * 19.5, 52, 11.4, 10, d * 0.24); line(c, [55 + d * 11, 58, 55 + d * 9, 67], ink, 2.4, 0.7); } c.fillStyle = rgba(0xe08496); c.beginPath(); c.moveTo(47, 64); c.quadraticCurveTo(55, 60, 63, 64); c.quadraticCurveTo(61, 72, 55, 73); c.quadraticCurveTo(49, 72, 47, 64); c.fill(); c.fillStyle = 'rgba(255,255,255,.5)'; blob(c, 52, 65, 3, 1.4); for (const d of [-1, 1]) for (let i = 0; i < 3; i++) line(c, [55 + d * 16, 72 + i * 3, 55 + d * 46, 67 + i * 6.5], 0xffffff, 1.1, 0.8); c.restore(); });
  const mouth = (n: string, f: (c: Ctx) => void) => A.add(n, 40, 30, K, f); mouth('m.shut', (c) => { c.strokeStyle = rgba(ink); c.lineWidth = 2.1; c.beginPath(); c.moveTo(20, 4); c.lineTo(20, 8); c.moveTo(10, 10); c.quadraticCurveTo(16, 14, 20, 8); c.quadraticCurveTo(24, 14, 30, 10); c.stroke(); });
  mouth('m.open', (c) => { c.fillStyle = rgba(mix(ink, 0x7a2030, 0.4)); c.beginPath(); c.moveTo(9, 7); c.quadraticCurveTo(20, 11, 31, 7); c.quadraticCurveTo(31, 28, 20, 28); c.quadraticCurveTo(9, 28, 9, 7); c.fill(); c.fillStyle = rgba(0xf08a9a); blob(c, 20, 23, 7, 4.5); c.fillStyle = '#fff'; for (const x of [13, 27]) { c.beginPath(); c.moveTo(x - 2, 8.6); c.lineTo(x + 2, 8.8); c.lineTo(x, 14); c.fill(); } });
  A.add('eyes', 68, 28, K, (c) => { for (const d of [-1, 1]) { const g = c.createLinearGradient(0, 5, 0, 23); g.addColorStop(0, '#7fd0a0'); g.addColorStop(1, '#eafaa4'); c.fillStyle = g; blob(c, 34 + d * 19.5, 14, 8.8, 8.2); } });
  A.add('pupils', 68, 28, K, (c) => { for (const d of [-1, 1]) { c.fillStyle = '#141026'; blob(c, 34 + d * 18.5, 14, 3.9, 5.8); c.fillStyle = '#fff'; blob(c, 34 + d * 18.5 + 2.8, 10.8, 2.2, 2.2); blob(c, 34 + d * 18.5 - 2, 17, 1, 1); } });
  A.add('lids', 68, 28, K, (c) => { for (const d of [-1, 1]) { c.fillStyle = rgba(mix(fur, sh, 0.25)); blob(c, 34 + d * 19.5, 14, 10.4, 9.4); c.strokeStyle = rgba(ink); c.lineWidth = 2.8; c.beginPath(); c.arc(34 + d * 19.5, 9, 8.4, 0.35, Math.PI - 0.35); c.stroke(); } });
  A.add('scarf', 96, 60, K, (c) => { c.strokeStyle = 'rgba(40,20,50,.45)'; c.lineWidth = 17; c.beginPath(); c.moveTo(13, 14); c.quadraticCurveTo(46, 44, 82, 14); c.stroke(); c.strokeStyle = '#fff'; c.lineWidth = 13; c.stroke(); c.strokeStyle = 'rgba(60,30,60,.22)'; c.lineWidth = 3; for (let i = 0; i < 6; i++) { const x = 22 + i * 10; c.beginPath(); c.moveTo(x, 16 + Math.sin(i * 0.6) * 12); c.lineTo(x + 3, 30 + Math.sin(i * 0.6) * 12); c.stroke(); } });
  A.done(scene, M, 'leo'); return key;
}

interface Leg { up: Phaser.GameObjects.Image; lo: Phaser.GameObjects.Image; paw: Phaser.GameObjects.Image; l1: number; l2: number; far: boolean; fore: boolean }
export interface LeoOpts { depth?: number; cub?: boolean; flip?: boolean; pose?: Pose; scarf?: number }
export class Leopard {
  readonly root: Phaser.GameObjects.Container; /** drawn apart, so it can lie over a guest */ readonly tailC: Phaser.GameObjects.Container; s: number; dir = 1; pose: Pose = 'stand'; x: number; y: number; busy = false; gone = false;
  private p: Float32Array = new Float32Array(N); private v: Float32Array = new Float32Array(N); private want: Float32Array = new Float32Array(N); private legs: Leg[] = []; private tail: Phaser.GameObjects.Image[] = []; private im: Record<string, Phaser.GameObjects.Image> = {}; private t = Math.random() * 20;
  private stiff = 90; private nextBlink = 2; private lid = 0; private lidT = 0; private lookX = 0; private lookY = 0; private lx = 0; private ly = 0; private ear = 0; private earT = 0; private walk: { tx: number; v: number; ph: number; done?: () => void; base: Pose } | null = null; private fly: { x0: number; y0: number; x1: number; y1: number; t: number; T: number; h: number; stage: number; wait: number; done?: () => void } | null = null; private wig = 0; private purrT = 0; private shake = 0; private tint = 0xffffff; private tintT = 0; private hs: number; private rot = 0; private mouthT = 0; wag = 1; tailTip = 0; vis = 1; private roll = 0;
  constructor(private scene: Phaser.Scene, private M: Mountain, x: number, y: number, s: number, o: LeoOpts = {}) {
    const key = bakeLeopard(scene, M), K = 1.7, cub = !!o.cub; this.x = x; this.y = y; this.s = s; this.hs = cub ? 1.5 : 1.06; this.dir = o.flip ? -1 : 1;
    const mk = (f: string, ox: number, oy: number, k = 1) => { const i = scene.add.image(0, 0, key, f); i.setOrigin(ox, oy).setScale(k / K); return i; }, I = this.im;
    const n = cub ? 10 : 17; for (let i = 0; i < n; i++) this.tail.push(mk(i >= n - 2 ? 'tip' : i > 2 && i % 3 === 1 ? 'band' : 'tail', 0.5, 0.5, cub ? 0.9 : 0.86 + 0.2 * Math.sin((i / n) * 2.6))); this.tail.reverse();
    const leg = (far: boolean, fore: boolean): Leg => ({ up: mk(fore ? 'arm' : 'thigh', 0.5, fore ? 0.2 : 0.3), lo: mk('fore', 0.5, 0.14, fore ? 1 : 0.98), paw: mk('paw', 0.4, 0.62, fore ? 1 : 0.94), l1: fore ? S1 : H1, l2: fore ? S2 : H2, far, fore }); this.legs = [leg(false, true), leg(true, true), leg(false, false), leg(true, false)];
    I.belly = mk('belly', 0.5, 0.5); I.hip = mk('hip', 0.5, 0.5); I.chest = mk('chest', 0.5, 0.5); I.ruff = mk('ruff', 0.5, 0.5); I.scarf = mk('scarf', 0.5, 0.35, 1.05).setTint(o.scarf ?? 0xc8322e).setVisible(o.scarf !== undefined); I.earL = mk('ear', 0.5, 0.86, this.hs); I.earR = mk('ear', 0.5, 0.86, this.hs); I.head = mk('head', 0.5, 0.56, this.hs); I.mouth = mk('m.shut', 0.5, 0.1, this.hs); I.eyes = mk('eyes', 0.5, 0.5, this.hs); I.pupils = mk('pupils', 0.5, 0.5, this.hs); I.lids = mk('lids', 0.5, 0.5, this.hs).setVisible(false);
    const [f1, f2, b1, b2] = this.legs, all = [b2.up, b2.lo, b2.paw, f2.up, f2.lo, f2.paw, I.belly, I.hip, b1.lo, b1.paw, b1.up, I.chest, f1.up, f1.lo, f1.paw, I.ruff, I.scarf, I.earL, I.earR, I.head, I.mouth, I.eyes, I.pupils, I.lids];
    this.tailC = scene.add.container(x, y, this.tail).setBlendMode(Phaser.BlendModes.NORMAL).setDepth((o.depth ?? 300) - 0.1); this.root = scene.add.container(x, y, all).setBlendMode(Phaser.BlendModes.NORMAL).setDepth(o.depth ?? 300);
    this.set(o.pose ?? 'stand', true); this.update(0.001);
  }
  setDepth(d: number, tail = d - 0.1): this { this.root.setDepth(d); this.tailC.setDepth(tail); return this; }
  setScarf(c?: number): void { this.im.scarf.setVisible(c !== undefined); if (c !== undefined) this.im.scarf.setTint(c); }
  show(a: number): void { this.vis = a; }
  /** only a part of her is seen over the snow: 'tail' or 'head' */
  part(k: 'all' | 'tail' | 'head'): void { const head = new Set(['earL', 'earR', 'head', 'mouth', 'eyes', 'pupils', 'lids']); for (const n of Object.keys(this.im)) this.im[n].setAlpha(k === 'all' || (k === 'head' && head.has(n)) ? 1 : 0); for (const l of this.legs) for (const i of [l.up, l.lo, l.paw]) i.setAlpha(k === 'all' ? 1 : 0); this.tailC.setVisible(k !== 'head'); }
  set(p: Pose, now = false, stiff = 90): this { this.pose = p; this.want.set(POSES[p]); this.stiff = stiff; if (now) { this.p.set(this.want); this.v.fill(0); } return this; }
  look(x: number, y: number): void { const hx = this.x + this.p[6] * this.s * this.dir, hy = this.y + this.p[7] * this.s; this.lookX = clamp((x - hx) / 260, -1, 1) * this.dir; this.lookY = clamp((y - hy) / 300, -1, 1); }
  /** −1 flat back (offended), 0 calm, 1 all ears */
  ears(v: number): void { this.earT = v; }
  /** eyes: a slow blink, or a mood that stays */
  slowBlink(ms = 900): void { this.lidT = 1; this.scene.time.delayedCall(ms, () => { this.lidT = 0; }); }
  eyes(m: Mood3): void { this.lidT = m === 'shut' || m === 'happy' ? 1 : m === 'half' ? 0.45 : 0; this.nextBlink = this.t + 3; }
  mouth(ms: number): void { this.mouthT = ms / 1000; }
  purr(s = 2): void { this.purrT = Math.max(this.purrT, s); audio.play('leo.purr', { volume: 0.5 }); }
  shiver(): void { this.shake = 0.7; }
  face(d: number): void { this.dir = d < 0 ? -1 : 1; }
  get headX(): number { return this.x + this.p[6] * this.s * this.dir; } get headY(): number { return this.y + this.p[7] * this.s; }
  pawPoint(o: { x: number; y: number }): void { o.x = this.x + this.p[9] * this.s * this.dir; o.y = this.y + this.p[10] * this.s; }
  mouthPoint(o: { x: number; y: number }): void { o.x = this.headX + 2 * this.dir * this.s; o.y = this.headY + 22 * this.s * this.hs; }
  setPos(x: number, y: number): void { this.x = x; this.y = y; }
  stop(): void { this.walk = null; this.fly = null; this.busy = false; this.rot = 0; }
  walkTo(x: number, done?: () => void, v = 150, base: Pose = 'stand'): void { if (Math.abs(x - this.x) < 4) { done?.(); return; } this.dir = Math.sign(x - this.x); this.walk = { tx: x, v, ph: 0, done, base }; this.set(base); }
  /** crouch, wiggle, fly, land. h = height of the arc over the higher end */
  leap(x: number, y: number, done?: () => void, o: { h?: number; wait?: number; T?: number } = {}): void { const d = Math.hypot(x - this.x, y - this.y); if (Math.abs(x - this.x) > 12) this.dir = Math.sign(x - this.x); this.walk = null; this.busy = true; this.fly = { x0: this.x, y0: this.y, x1: x, y1: y, t: 0, T: o.T ?? clamp(0.42 + d / 1150, 0.4, 0.95), h: o.h ?? clamp(40 + d * 0.16, 30, 130), stage: 0, wait: o.wait ?? 0.42, done }; this.set('crouch', false, 160); this.ears(1); }
  get flying(): boolean { return !!this.fly && this.fly.stage === 1; }
  tumble(): void { this.roll = 1; }

  update(dt: number): void {
    const { p, v, want, s, im: I } = this; dt = Math.min(dt, 0.05); this.t += dt; const t = this.t; let bob = 0;
    // ---- flight
    const f = this.fly; if (f) {
      if (f.stage === 0) { f.wait -= dt; this.wig = f.wait < 0.3 ? 1 : 0.3; if (f.wait <= 0) { f.stage = 1; f.t = 0; this.wig = 0; this.set('air', false, 420); audio.play('leo.leap', { volume: 0.45 * Math.min(1, s * 1.2) }); } }
      else if (f.stage === 1) { f.t += dt / f.T; const q = Math.min(1, f.t), up = Math.min(f.y0, f.y1) - f.h, a = Math.sqrt(Math.max(1, f.y0 - up)), b = Math.sqrt(Math.max(1, f.y1 - up)), k = a / (a + b), u = (q - k) * (a + b), ny = up + u * u, nx = f.x0 + (f.x1 - f.x0) * q; const an = Math.atan2(ny - this.y, Math.abs(nx - this.x) + 60 * dt); this.rot += (clamp(an, -1.15, 0.95) * 0.8 - this.rot) * Math.min(1, dt * 14); this.x = nx; this.y = ny; if (q > 0.42 && this.pose === 'air') this.set('tuck', false, 170); if (q > 0.78 && this.pose === 'tuck') this.set('land', false, 380);
        if (q >= 1) { this.x = f.x1; this.y = f.y1; f.stage = 2; f.wait = 0.34; this.set('land', false, 300); v[1] += 340; v[4] += 420; v[7] += 300; this.rot *= 0.4; audio.play('leo.land', { volume: 0.55 * Math.min(1, s * 1.2) }); this.onLand?.(this); } }
      else { f.wait -= dt; this.rot *= Math.exp(-dt * 14); if (f.wait <= 0) { this.fly = null; this.busy = false; this.rot = 0; this.ears(0); this.set('stand'); f.done?.(); } }
    } else this.rot *= Math.exp(-dt * 12);
    // ---- walk
    const w = this.walk; if (w && !f) { const d = w.tx - this.x, go = Math.min(Math.abs(d), w.v * dt); this.x += Math.sign(d) * go; w.ph += (go / s) / 118; const base = POSES[w.base], cyc = (ph: number): [number, number] => { ph = ph - Math.floor(ph); return ph < 0.62 ? [28 - (ph / 0.62) * 56, 0] : [-28 + ((ph - 0.62) / 0.38) * 56, -Math.sin(((ph - 0.62) / 0.38) * Math.PI) * 17]; }; [[9, 0], [11, 0.5], [13, 0.75], [15, 0.25]].forEach(([i, o]) => { const [a, b] = cyc(w.ph + o); want[i] = base[i] + a; want[i + 1] = base[i + 1] + b; p[i] = want[i]; p[i + 1] = want[i + 1]; }); bob = Math.sin(w.ph * 12.57) * 2.4; want[1] = base[1] + bob; want[4] = base[4] - bob; want[7] = base[7] - bob * 0.6; if (Math.abs(w.tx - this.x) < 1) { this.walk = null; this.set(w.base === 'sneak' ? 'sneak' : 'stand'); w.done?.(); } }
    // ---- springs
    const k = this.stiff, c = 2 * Math.sqrt(k) * 0.72; for (let i = 0; i < N; i++) { const kk = i >= 9 && i <= 16 ? k * 1.7 : k, cc = i >= 9 && i <= 16 ? c * 1.4 : c; v[i] += ((want[i] - p[i]) * kk - v[i] * cc) * dt; p[i] += v[i] * dt; }
    // ---- paint the joints
    const br = Math.sin(t * 1.7), sh = this.shake > 0 ? Math.sin(t * 46) * 5 * this.shake : 0; this.shake = Math.max(0, this.shake - dt); this.purrT = Math.max(0, this.purrT - dt); const pu = this.purrT > 0 ? Math.sin(t * 74) * 0.8 : 0, wg = this.wig ? Math.sin(t * 25) * 4.2 * this.wig : 0;
    const hx = p[0], hy = p[1] + br * 0.5 + wg * 0.4, ha = p[2] * D2R + sh * 0.02 + wg * 0.012, cx = p[3], cy = p[4] + br * 0.9 + pu, ca = p[5] * D2R + sh * 0.025; I.hip.setPosition(hx, hy).setRotation(ha); I.chest.setPosition(cx, cy).setRotation(ca); const dx = cx - hx, dy = cy - hy, L = Math.hypot(dx, dy); I.belly.setPosition(hx + dx * 0.5, hy + dy * 0.5 + 1).setRotation(Math.atan2(dy, dx)).setScale(clamp(L / 104, 0.72, 1.3) * 1.06 / 1.7, (1.07 + br * 0.012) / 1.7);
    this.lx += (this.lookX - this.lx) * Math.min(1, dt * 4); this.ly += (this.lookY - this.ly) * Math.min(1, dt * 4); const nx = p[6] + this.lx * 5, ny = p[7] + br * 0.7 + this.ly * 5 + pu * 0.6, na = p[8] * D2R + this.lx * 0.09 + Math.sin(t * 0.6) * 0.02 + sh * 0.035, h = this.hs, cs = Math.cos(na) * h, sn = Math.sin(na) * h, put = (i: Phaser.GameObjects.Image, a: number, b: number, r = 0) => i.setPosition(nx + a * cs - b * sn, ny + a * sn + b * cs).setRotation(na + r);
    const ax = cx + 20, ay = cy - 14; I.ruff.setPosition(ax + (nx - ax) * 0.42, ay + (ny - ay) * 0.4).setRotation(Math.atan2(ny - ay, nx - ax) + 0.75); I.scarf.setPosition(ax + (nx - ax) * 0.5 + 2, ay + (ny - ay) * 0.46 + 14).setRotation(na * 0.6);
    this.ear += (this.earT - this.ear) * Math.min(1, dt * 11); const e = this.ear, tw = Math.sin(t * 0.77) > 0.985 ? Math.sin(t * 40) * 0.2 : 0; put(I.earL, -30 - (e < 0 ? -e * 7 : 0), -26 + (e < 0 ? -e * 9 : -e * 2), -0.18 + (e < 0 ? e * 0.95 : 0) + tw); put(I.earR, 30 + (e < 0 ? -e * 7 : 0), -26 + (e < 0 ? -e * 9 : -e * 2), 0.18 - (e < 0 ? e * 0.95 : 0)); I.earR.setFlipX(true); put(I.head, 0, 0); put(I.mouth, 0, 17); this.mouthT = Math.max(0, this.mouthT - dt); I.mouth.setFrame(this.mouthT > 0 ? 'm.open' : 'm.shut', false, false);
    if (t > this.nextBlink) { this.nextBlink = t + 2.4 + Math.random() * 4; if (!this.lidT) { this.lid = 1; } } this.lid += (this.lidT - this.lid) * Math.min(1, dt * (this.lidT ? 7 : 11)); put(I.eyes, 0, -9.5); put(I.pupils, this.lx * 2.6, -9.5 + this.ly * 1.8); const cl = this.lid > 0.62; I.lids.setVisible(this.lid > 0.12); put(I.lids, 0, cl ? -9.5 : -9.5 - 7 * (1 - this.lid)); I.lids.scaleY = (h * (cl ? 1 : 0.35 + this.lid * 0.5)) / 1.7;
    this.leg(0, cx, cy, ca, 14, 16); this.leg(1, cx, cy, ca, 26, 12); this.leg(2, hx, hy, ha, -4, 14); this.leg(3, hx, hy, ha, 8, 10);
    // ---- the tail thinks for itself
    const n = this.tail.length, g = 10.6 * (n > 12 ? 1 : 0.92); let tx = hx + Math.cos(ha + Math.PI) * 44 + 3, ty = hy - 10 + Math.sin(ha + Math.PI) * 38; const lash = this.earT < 0 ? 2.6 : 1; for (let i = 0; i < n; i++) { const q = i / n, a = (p[17] + p[18] * i * (q < 0.62 ? 1 : 0.62 / q + (1 - 0.62 / q) * 0.2) + (q > 0.6 ? p[19] * (i - n * 0.6) : 0) + Math.sin(t * 1.35 * lash - i * 0.34) * (3 + i * 1.25) * this.wag * (lash > 1 ? 1.5 : 1) + this.tailTip * i * i * 0.12) * D2R, b = this.tail[n - 1 - i]; b.setPosition(tx, ty).setRotation(a); tx += Math.cos(a) * g; ty += Math.sin(a) * g; }
    // ---- light of the sky
    this.tintT -= dt; if (this.tintT <= 0) { this.tintT = 0.12; const sky = this.M.sky; this.tint = sky ? mix(0xffffff, mix(sky.colorAt(this.x), 0xffffff, 0.35), 0.3 * this.M.P.aurora) : 0xffffff; this.tint = mix(this.tint, this.M.P.sprite, 0.34); const far = mix(this.tint, this.M.P.snowDeep, 0.42); for (const n of ['belly', 'hip', 'chest', 'ruff', 'earL', 'earR', 'head']) I[n].setTint(this.tint); for (const l of this.legs) for (const i of [l.up, l.lo, l.paw]) i.setTint(l.far ? far : this.tint); for (const i of this.tail) i.setTint(this.tint); }
    if (this.roll > 0) this.roll = Math.max(0, this.roll - dt * 1.6); const rr = (this.rot + (this.roll ? (1 - this.roll) * Math.PI * 2 : 0)) * this.dir, cyy = 60 * s, ox = Math.sin(rr) * cyy, oy = -cyy + Math.cos(rr) * cyy; // turn about the middle of the body, not the paws
    for (const c2 of [this.root, this.tailC]) c2.setPosition(this.x - ox * -1 * 1, this.y + oy).setScale(s * this.dir, s).setRotation(rr).setAlpha(this.vis);
  }
  onLand?: (l: Leopard) => void;
  private leg(i: number, bx: number, by: number, ba: number, ox: number, oy: number): void {
    const l = this.legs[i], c = Math.cos(ba), n = Math.sin(ba), x0 = bx + ox * c - oy * n, y0 = by + ox * n + oy * c, k = 9 + i * 2, x1 = this.p[k], y1 = this.p[k + 1] - 9, dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1, m = Math.min(L, (l.l1 + l.l2) * 0.995), base = Math.atan2(dy, dx), A = Math.acos(clamp((l.l1 * l.l1 + m * m - l.l2 * l.l2) / (2 * l.l1 * m), -1, 1)), a0 = base + A, jx = x0 + Math.cos(a0) * l.l1, jy = this.p[k + 1] > -14 ? Math.min(y0 + Math.sin(a0) * l.l1, -9) : y0 + Math.sin(a0) * l.l1, a1 = Math.atan2(jy - y0, jx - x0), a2 = Math.atan2(y1 - jy, x1 - jx), st = Math.max(1, Math.hypot(x1 - jx, y1 - jy) / l.l2);
    l.up.setPosition(x0, y0).setRotation(a1 - Math.PI / 2); l.lo.setPosition(jx, jy).setRotation(a2 - Math.PI / 2); l.lo.scaleY = Math.min(st, 1.3) / 1.7; l.up.scaleY = Math.min(1, (Math.hypot(jx - x0, jy - y0) + 6) / l.l1) / 1.7; const flat = clamp(-this.p[k + 1] / 30); l.paw.setPosition(x1, y1 + 1).setRotation(flat * (l.fore ? (a2 - Math.PI / 2) * 0.7 : (a2 - Math.PI / 2) * 0.9));
  }
  destroy(): void { this.gone = true; this.root.destroy(); this.tailC.destroy(); }
}
export const eyeGlow = (scene: Phaser.Scene, x: number, y: number, w: number): Phaser.GameObjects.Image => scene.add.image(x, y, LOOK_TEX.bloom).setTint(0xb8ffb0).setBlendMode(Phaser.BlendModes.ADD).setDisplaySize(w, w * 0.5).setAlpha(0);
