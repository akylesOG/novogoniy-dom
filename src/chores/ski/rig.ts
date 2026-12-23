import Phaser from 'phaser';
import { blob, canvas, mix, rgba, taper } from '../../forest';
import type { Ctx } from '../../forest/paint';
import type { Baker } from './art';
import { RES, lookOf, type Layer, type Look, type Who } from './folk';

/**
 * A side-on skier made from the paper doll: every painted piece is wrapped round a cylinder and turned ~35° towards
 * travel, limbs are split into two bones and solved by IK, the scarf is a real little rope. Poses are plain numbers,
 * so any two blend. Local frame: ski sole at (0, 0), y up is negative, facing +x, doll units (≈ 350 tall).
 */
const K = 1.35, TURN = 0.3, THIGH = 52, SHIN = 60, UPPER = 40, FORE = 44, D2R = Math.PI / 180;
export const SKI_LEN = 300, POLE = 176;

export interface Foot { x: number; y: number; a: number }
export interface Hand { x: number; y: number; p: number }
/** hx/hy hip · lean torso degrees · head degrees (world) · near/far foot (x, lift, ski angle) · near/far hand from the shoulder + pole angle (0 = down, + = swung back) */
export interface Pose { hx: number; hy: number; lean: number; head: number; nf: Foot; ff: Foot; nh: Hand; fh: Hand; sx: number }
export const pose = (o: Partial<Pose> = {}): Pose => ({ hx: 0, hy: -106, lean: 10, head: 0, nf: { x: 4, y: 0, a: 0 }, ff: { x: -4, y: 0, a: 0 }, nh: { x: 26, y: 56, p: 28 }, fh: { x: 30, y: 54, p: 28 }, sx: 1, ...o });

const img = (s: Phaser.Scene, k: string) => s.textures.get(k).getSourceImage() as HTMLImageElement;
const draw = (s: Phaser.Scene, c: Ctx, l: Layer | undefined) => { if (l && s.textures.exists(l.key)) c.drawImage(img(s, l.key), l.box[0], l.box[1], l.box[2], l.box[3]); };

/** wrap a front view of half-width R round a cylinder turned by `t` */
function turned(src: HTMLCanvasElement, cx: number, R: number, t: number, squeeze: number): HTMLCanvasElement {
  const [o, c] = canvas(src.width, src.height), step = 1.5;
  for (let x = 0; x < src.width; x += step) {
    const v = (x - cx) / squeeze / R; let u = v;
    if (Math.abs(v) < 1) u = (1 - Math.sqrt(Math.max(0, 1 - 4 * t * (v - t)))) / (2 * t);
    const v2 = (x + step - cx) / squeeze / R, u2 = Math.abs(v2) < 1 ? (1 - Math.sqrt(Math.max(0, 1 - 4 * t * (v2 - t)))) / (2 * t) : v2, sx = cx + u * R, w = Math.max(0.6, (u2 - u) * R);
    if (sx < 0 || sx > src.width) continue; c.drawImage(src, sx, 0, w, src.height, x, 0, step + 0.35, src.height);
  }
  return o;
}
const HB: [number, number, number, number] = [-110, -404, 220, 300]; // head canvas frame

interface Baked { look: Look; torso: string; head: string; braid?: string; upper: string; fore: string; thigh: string; shin: string; ski: string; wrap?: string; tail?: string }
const baked = new WeakMap<Phaser.Scene, Map<string, Baked>>();

function bake(scene: Phaser.Scene, b: Baker, who: Who): Baked {
  let m = baked.get(scene); if (!m) baked.set(scene, (m = new Map())); const was = m.get(who); if (was && scene.textures.exists(was.head)) return was;
  const L = lookOf(who), P = b.P, n = (q: string) => `rig.${who}.${q}`;
  const frame = (box: readonly number[], fn: (c: Ctx) => void): [HTMLCanvasElement, Ctx] => { const [cv, c] = canvas(box[2] * K, box[3] * K); c.scale(K, K); c.translate(-box[0], -box[1]); fn(c); return [cv, c]; };
  // light from behind: a cool rim over the back edge, warm wash off
  const rim = (cv: HTMLCanvasElement, k = 0.5) => { const c = cv.getContext('2d')!; const [e, ec] = canvas(cv.width, cv.height); ec.drawImage(cv, 0, 0); ec.globalCompositeOperation = 'source-in'; ec.fillStyle = rgba(P.snowLit, k); ec.fillRect(0, 0, cv.width, cv.height); ec.globalCompositeOperation = 'destination-out'; ec.drawImage(cv, -2.6, 2.2); c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-atop'; c.drawImage(e, 0, 0); c.restore(); return cv; };
  const head = turned(frame(HB, (c) => { [...L.back, ...L.head].forEach((l) => draw(scene, c, l)); })[0], 110 * K, 80 * K, TURN, 0.97);
  if (who === 'vaska') { const [t, tc] = canvas(head.width, head.height); tc.translate(110 * K, 190 * K); tc.rotate(-0.1); tc.drawImage(head, -110 * K, -190 * K); b.put(n('head'), rim(t)); } else b.put(n('head'), rim(head));
  const TB = [-100, -222, 200, 160];
  const torso = turned(frame(TB, (c) => { L.torso.forEach((l) => draw(scene, c, l)); if (L.scarf) { const [sv, sc] = canvas(200 * K, 60 * K); sc.scale(K, K); sc.translate(100, 222); draw(scene, sc, L.scarf); sc.globalCompositeOperation = 'destination-in'; sc.fillStyle = '#000'; sc.beginPath(); sc.ellipse(-2, -192, 62, 24, 0, 0, 7); sc.fill(); c.drawImage(sv, -100, -222, 200, 60); } })[0], 100 * K, 84 * K, 0.34, 0.8); b.put(n('torso'), rim(torso));
  if (L.pack) { const [cv, c] = canvas(110 * K, 130 * K); c.scale(K, K); const col = who === 'moroz' ? 0xb8323f : 0x7d7146, g = c.createLinearGradient(10, 0, 100, 0); g.addColorStop(0, rgba(mix(col, P.dark, 0.55))); g.addColorStop(1, rgba(mix(col, 0xffffff, 0.12))); c.fillStyle = g; if (who === 'moroz') { c.beginPath(); c.ellipse(56, 72, 50, 54, 0, 0, 7); c.fill(); c.beginPath(); c.moveTo(38, 26); c.lineTo(28, 2); c.lineTo(80, 4); c.lineTo(70, 28); c.fill(); c.strokeStyle = '#f2c14e'; c.lineWidth = 6; c.beginPath(); c.moveTo(36, 24); c.lineTo(72, 24); c.stroke(); } else { c.beginPath(); c.roundRect(14, 16, 84, 104, 26); c.fill(); c.fillStyle = rgba(mix(col, P.dark, 0.3)); c.beginPath(); c.roundRect(20, 20, 74, 40, 18); c.fill(); c.fillStyle = '#3a2f28'; c.fillRect(52, 42, 8, 32); c.fillStyle = '#d9b26a'; c.fillRect(50, 66, 12, 8); c.fillStyle = '#c0c8d0'; c.beginPath(); c.roundRect(70, 74, 22, 40, 8); c.fill(); c.fillStyle = '#c8414b'; c.fillRect(70, 84, 22, 8); } b.put(n('pack'), rim(cv)); }
  // limbs: two bones each, rounded joints
  const part = (l: Layer | undefined, y0: number, y1: number, len: number, w: number): HTMLCanvasElement => {
    const pad = 12, [cv, c] = canvas(w * K, (len + pad * 2) * K); c.scale(K, K); c.beginPath(); c.roundRect(w / 2 - 18, 0, 36, len + pad * 2, 16); c.clip(); c.translate(w / 2, pad); c.scale(1, len / (y1 - y0)); c.translate(0, -y0); draw(scene, c, l); return cv;
  };
  b.put(n('upper'), rim(part(L.sleeve, -2, 36, UPPER, 44), 0.28));
  { const pad = 12, [cv, c] = canvas(56 * K, (FORE + 40) * K); c.scale(K, K); c.translate(28, pad - 40); draw(scene, c, L.mitten); c.save(); c.beginPath(); c.roundRect(-18, 27, 36, 60, 16); c.clip(); draw(scene, c, L.sleeve); c.restore(); b.put(n('fore'), rim(cv, 0.28)); }
  b.put(n('thigh'), rim(part(L.pants, 0, 44, THIGH, 40)));
  { const pad = 12, [cv, c] = canvas(76 * K, (SHIN + pad + 8) * K); c.scale(K, K); c.translate(34, pad - (96 - SHIN)); c.save(); c.beginPath(); c.roundRect(-20, 96 - SHIN - pad, 40, 60, 14); c.clip(); draw(scene, c, L.pants); c.restore(); if (L.boot) { const x = L.boot.box, [f, fc] = canvas(x[2] * K, x[3] * K); fc.drawImage(img(scene, L.boot.key), 0, 0, f.width, f.height); c.scale(-1, 1); c.drawImage(f, x[0], x[1], x[2], x[3]); } b.put(n('shin'), rim(cv, 0.3)); }
  if (L.braid) { const [cv, c] = canvas(40 * K, 100 * K); c.scale(K, K); c.translate(86, 252); draw(scene, c, L.braid); b.put(n('braid'), rim(cv)); }
  if (L.scarf) { // the tail, laid flat and lengthened for the wind
    const w = 150, h = 30, [cv, c] = canvas(w, h), s = img(scene, L.scarf.key), bx = L.scarf.box; c.save(); c.translate(0, h); c.rotate(-Math.PI / 2); c.drawImage(s, (14 - bx[0]) * RES, (-186 - bx[1]) * RES, 31 * RES, (bx[1] + bx[3] + 186) * RES, 0, 0, h, w); c.restore(); b.put(n('tail'), cv); }
  { // the ski: birch wood, painted side, a proper curl at the tip
    const [cv, c] = canvas((SKI_LEN + 20) * K, 54 * K); c.scale(K, K); const col = mix(L.ski, P.dark, 0.08), top = (o: number, w: number, st: string) => { c.strokeStyle = st; c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.moveTo(8, 43 + o); c.quadraticCurveTo(140, 38 + o, SKI_LEN - 60, 43 + o); c.bezierCurveTo(SKI_LEN - 22, 44 + o, SKI_LEN - 4, 32 + o, SKI_LEN + 4, 13 + o); c.stroke(); };
    top(1.5, 9, rgba(mix(0x7a4a28, P.dark, 0.3))); top(0, 7.5, rgba(col)); top(-2.4, 2.4, rgba(mix(col, 0xffffff, 0.55))); c.fillStyle = '#fff4e2'; for (const x of [196, 206, 216]) { c.save(); c.translate(x, 41.6); c.rotate(0.785); c.fillRect(-2.6, -2.6, 5.2, 5.2); c.restore(); } c.fillStyle = '#2b2430'; c.fillRect(112, 35, 48, 5.5); c.fillStyle = '#b9c3cf'; c.fillRect(150, 31, 12, 7); b.put(n('ski'), cv); }
  if (!scene.textures.exists('ski.rig.pole')) {
    const [cv, c] = canvas(46 * K, (POLE + 22) * K); c.scale(K, K); c.translate(23, 14); c.fillStyle = '#d9bb84'; taper(c, [0, -8, 0, POLE], 6.4, 4.2); c.fillStyle = 'rgba(255,248,225,0.7)'; taper(c, [1.6, -8, 1.2, POLE - 8], 1.6, 1.2); c.fillStyle = '#9a7340'; for (let i = 1; i < 6; i++) c.fillRect(-3, i * 28, 6, 2.6); c.fillStyle = '#b8323f'; c.beginPath(); c.roundRect(-5, -12, 10, 26, 5); c.fill(); c.strokeStyle = '#4b3226'; c.lineWidth = 3.4; c.beginPath(); c.ellipse(0, POLE - 14, 17, 5.2, 0, 0, 7); c.stroke(); c.lineWidth = 1.6; c.beginPath(); c.moveTo(-17, POLE - 14); c.lineTo(17, POLE - 14); c.stroke(); b.put('rig.pole', cv);
    for (const [k, fn] of [['smile', (q: Ctx) => { q.strokeStyle = '#a8463a'; q.lineWidth = 4; q.lineCap = 'round'; q.beginPath(); q.arc(16, 8, 9, 0.6, Math.PI - 0.6); q.stroke(); }], ['open', (q: Ctx) => { q.fillStyle = '#8f3a34'; q.beginPath(); q.arc(16, 9, 11, 0, Math.PI); q.fill(); q.fillStyle = '#f28b8b'; blob(q, 16, 17, 6, 3.4); }], ['oh', (q: Ctx) => { q.fillStyle = '#8f3a34'; blob(q, 16, 15, 7, 9.5); q.fillStyle = '#f28b8b'; blob(q, 16, 20, 4.6, 3.4); }], ['puff', (q: Ctx) => { q.strokeStyle = '#a8463a'; q.lineWidth = 4; q.beginPath(); q.ellipse(16, 14, 4, 5, 0, 0, 7); q.stroke(); }], ['grit', (q: Ctx) => { q.fillStyle = '#8f3a34'; q.beginPath(); q.roundRect(5, 8, 22, 10, 5); q.fill(); q.fillStyle = '#fff'; q.fillRect(7, 10, 18, 5); }]] as [string, (q: Ctx) => void][]) { const [mv, q] = canvas(48, 45); q.scale(1.5, 1.5); fn(q); b.put(`rig.m.${k}`, mv); }
    const [ev, e] = canvas(30, 36); e.fillStyle = '#1d2333'; blob(e, 15, 18, 11, 13.5); e.fillStyle = '#fff'; blob(e, 18.5, 12, 4.2, 4.6); b.put('rig.eye', ev);
  }
  const k = (q: string) => `ski.${n(q)}`, out: Baked = { look: L, torso: k('torso'), head: k('head'), braid: L.braid && k('braid'), upper: k('upper'), fore: k('fore'), thigh: k('thigh'), shin: k('shin'), ski: k('ski'), tail: L.scarf && k('tail') };
  m.set(who, out); return out;
}

const mul = (a: number, b: number) => { let r = 0; for (const q of [16, 8, 0]) r |= Math.round((((a >> q) & 255) * ((b >> q) & 255)) / 255) << q; return r; };
const wrapX = (u: number) => (u + TURN * (1 - u * u)) * 80 * 0.97;

export type Mouth = 'smile' | 'open' | 'oh' | 'puff' | 'grit';
export class Skier {
  readonly root: Phaser.GameObjects.Container;
  readonly body: Phaser.GameObjects.Container;
  cur = pose();
  look: Look;
  private far: { upper: Phaser.GameObjects.Image; fore: Phaser.GameObjects.Image; thigh: Phaser.GameObjects.Image; shin: Phaser.GameObjects.Image; ski: Phaser.GameObjects.Image; pole: Phaser.GameObjects.Image };
  private near: Skier['far'];
  private torso: Phaser.GameObjects.Image; private head: Phaser.GameObjects.Container; private braid?: Phaser.GameObjects.Image; private pack?: Phaser.GameObjects.Image;
  private eyes: Phaser.GameObjects.Image[]; private mouthIm: Phaser.GameObjects.Image; private cap: Phaser.GameObjects.Image; private snow: Phaser.GameObjects.Image[] = [];
  private tail?: Phaser.GameObjects.Rope; private pts: { x: number; y: number; px: number; py: number }[] = [];
  private blinkAt = 1; private t = Math.random() * 9; private headA = 0; private bv = 0; private ba = 0;
  /** world position of the scarf root, for the wind */
  speed = 0; airborne = false; snowy = 0;
  private parts: Phaser.GameObjects.Image[] = [];

  constructor(scene: Phaser.Scene, b: Baker, who: Who, readonly scale: number, opts: { poles?: boolean; skis?: boolean } = {}) {
    const B = bake(scene, b, who); this.look = B.look; const s = 1 / K, tint = b.P.sprite, farT = mul(tint, mix(b.P.snowShade, 0xffffff, 0.45));
    const mk = (k: string, ox: number, oy: number, t = tint) => { const i = scene.add.image(0, 0, k).setScale(s).setTint(t), f = i.frame; i.setOrigin((ox * K) / f.width, (oy * K) / f.height); this.parts.push(i); return i; };
    const limb = (t: number) => ({ pole: mk('ski.rig.pole', 23, 14, t).setVisible(opts.poles !== false), upper: mk(B.upper, 22, 12, t), fore: mk(B.fore, 28, 12, t), ski: mk(B.ski, 138, 48, t).setVisible(opts.skis !== false), thigh: mk(B.thigh, 20, 12, t), shin: mk(B.shin, 34, 12, t) });
    this.far = limb(farT); this.near = limb(tint);
    this.torso = mk(B.torso, 100, 122); if (B.look.pack) this.pack = mk(`ski.rig.${who}.pack`, 92, 112);
    this.head = scene.add.container(0, 0).setBlendMode(Phaser.BlendModes.NORMAL);
    const hd = mk(B.head, 110, 199); if (B.braid) { this.braid = mk(B.braid, 20, 8); }
    this.eyes = [-22, 22].map((x) => scene.add.image(wrapX(x / 80), -53, 'ski.rig.eye').setScale(0.6).setTint(tint)); this.eyes[1].scaleX *= 0.9;
    this.mouthIm = scene.add.image(wrapX(0.02), -26, 'ski.rig.m.smile').setScale(0.66).setVisible(!B.look.hideMouth);
    this.cap = scene.add.image(4, -140, 'ski.cap').setScale(0.95).setAlpha(0);
    this.head.add([hd, ...this.eyes, this.mouthIm, this.cap]);
    if (B.tail) { const N = 8; for (let i = 0; i < N; i++) this.pts.push({ x: -i * 14, y: 0, px: -i * 14, py: 0 }); this.tail = scene.add.rope(0, 0, B.tail, undefined, this.pts.map((p) => ({ x: p.x, y: p.y })), true); this.tail.setColors(tint); }
    const F = this.far, N = this.near;
    this.body = scene.add.container(0, 0, [F.pole, F.upper, F.fore, F.ski, F.thigh, F.shin, ...(this.tail ? [this.tail] : []), ...(this.pack ? [this.pack] : []), ...(this.braid ? [this.braid] : []), N.thigh, this.torso, this.head, N.ski, N.shin, N.pole, N.upper, N.fore] as Phaser.GameObjects.GameObject[]).setBlendMode(Phaser.BlendModes.NORMAL);
    // the coat's hem covers the thigh, the shin stays in front
    this.snow = [scene.add.image(-20, -96, 'ski.cap').setScale(0.7, 0.5).setAlpha(0)]; this.body.add(this.snow);
    this.root = scene.add.container(0, 0, [this.body]).setBlendMode(Phaser.BlendModes.NORMAL).setScale(scale * (B.look.small ?? 1)); this.apply();
  }
  set mouth(m: Mouth) { this.mouthIm.setTexture(`ski.rig.m.${m}`); }
  /** squeeze the eyes shut for effort or fear (0 open … 1 shut) */
  squint = 0; glance = 0;
  tintTo(k: number, c: number): void { for (const p of this.parts) p.setTintMode(k > 0 ? Phaser.TintModes.FILL : Phaser.TintModes.MULTIPLY).setTint(c); }

  /** move towards a pose; k = 1 snaps */
  to(p: Pose, k: number): void {
    const c = this.cur, f = (a: number, b: number) => a + (b - a) * k;
    c.hx = f(c.hx, p.hx); c.hy = f(c.hy, p.hy); c.lean = f(c.lean, p.lean); c.head = f(c.head, p.head); c.sx = f(c.sx, p.sx);
    for (const q of ['nf', 'ff'] as const) { c[q].x = f(c[q].x, p[q].x); c[q].y = f(c[q].y, p[q].y); c[q].a = f(c[q].a, p[q].a); }
    for (const q of ['nh', 'fh'] as const) { c[q].x = f(c[q].x, p[q].x); c[q].y = f(c[q].y, p[q].y); c[q].p = f(c[q].p, p[q].p); }
  }
  private bone(a: Phaser.GameObjects.Image, b: Phaser.GameObjects.Image, x: number, y: number, tx: number, ty: number, l1: number, l2: number, bend: number): { x: number; y: number; a: number } {
    let dx = tx - x, dy = ty - y, d = Math.hypot(dx, dy) || 1; const m = l1 + l2 - 0.5; if (d > m) { dx *= m / d; dy *= m / d; d = m; } if (d < Math.abs(l1 - l2) + 6) d = Math.abs(l1 - l2) + 6;
    const base = Math.atan2(dy, dx), A = Math.acos(Phaser.Math.Clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1)), a1 = base + bend * A, kx = x + Math.cos(a1) * l1, ky = y + Math.sin(a1) * l1, ex = x + dx, ey = y + dy, a2 = Math.atan2(ey - ky, ex - kx);
    a.setPosition(x, y).setRotation(a1 - Math.PI / 2); b.setPosition(kx, ky).setRotation(a2 - Math.PI / 2); return { x: kx + Math.cos(a2) * l2, y: ky + Math.sin(a2) * l2, a: a2 };
  }
  apply(): void {
    const c = this.cur, L = c.lean * D2R, sn = Math.sin(L), cs = Math.cos(L), at = (x: number, y: number): [number, number] => [c.hx + x * cs - y * sn, c.hy + x * sn + y * cs];
    this.torso.setPosition(c.hx, c.hy).setRotation(L); if (this.pack) { const [x, y] = at(-22, -14); this.pack.setPosition(x, y).setRotation(L); }
    const [nx, ny] = at(6, -98); this.head.setPosition(nx, ny).setRotation(this.headA = c.head * D2R);
    if (this.braid) { const ca = Math.cos(this.headA), sa = Math.sin(this.headA), bx = -44, by = -30; this.braid.setPosition(nx + bx * ca - by * sa, ny + bx * sa + by * ca).setRotation(this.ba); }
    const leg = (q: Skier['far'], f: Foot, ox: number) => { const [hx, hy] = at(ox, -4), ay = -9 - f.y, r = f.a * D2R; this.bone(q.thigh, q.shin, hx, hy, f.x - Math.sin(r) * 6, ay, THIGH, SHIN, -1); q.shin.setRotation(q.shin.rotation * 0.75 + r * 0.25); q.ski.setPosition(f.x, -f.y).setRotation(r).setScale(c.sx / K, 1 / K); };
    leg(this.near, c.nf, -4); leg(this.far, c.ff, 10);
    const arm = (q: Skier['far'], h: Hand, ox: number, oy: number) => { const [sx, sy] = at(ox, oy), e = this.bone(q.upper, q.fore, sx, sy, sx + h.x, sy + h.y, UPPER, FORE, 1); q.pole.setPosition(e.x, e.y).setRotation(h.p * D2R); };
    arm(this.near, c.nh, -6, -84); arm(this.far, c.fh, 22, -84);
    if (this.tail) { const [x, y] = at(-20, -92); this.tail.setPosition(x, y); }
  }
  /** secondary motion: scarf, braid, blinking, snow melting off */
  live(dt: number): void {
    const t = (this.t += dt), v = this.speed;
    if (this.tail) {
      const p = this.pts, wind = 260 + v * 2.6, g = 900 - Math.min(620, v); p[0].x = p[0].y = 0;
      for (let i = 1; i < p.length; i++) { const q = p[i], vx = (q.x - q.px) * 0.9, vy = (q.y - q.py) * 0.9; q.px = q.x; q.py = q.y; q.x += vx + (-wind + Math.sin(t * 7 + i) * v * 0.3) * dt * dt * 3; q.y += vy + (g + Math.sin(t * (6 + v * 0.012) - i * 0.95) * (180 + v * 3.4)) * dt * dt * 3; }
      for (let k = 0; k < 3; k++) for (let i = 1; i < p.length; i++) { const a = p[i - 1], q = p[i], dx = q.x - a.x, dy = q.y - a.y, d = Math.hypot(dx, dy) || 1, e = (d - 23) / d; if (i === 1) { q.x -= dx * e; q.y -= dy * e; } else { q.x -= dx * e * 0.5; q.y -= dy * e * 0.5; a.x += dx * e * 0.5; a.y += dy * e * 0.5; } }
      const o = this.tail.points as { x: number; y: number }[]; for (let i = 0; i < p.length; i++) { o[i].x = p[i].x; o[i].y = p[i].y; } this.tail.setDirty();
    }
    if (this.braid) { const want = Math.min(1.25, 0.12 + v / 620) + Math.sin(t * 9) * 0.08 * Math.min(1, v / 300); this.bv += (want - this.ba) * 60 * dt - this.bv * 7 * dt; this.ba += this.bv * dt; }
    this.blinkAt -= dt; const shut = this.blinkAt < 0.09 ? 1 : this.squint; if (this.blinkAt < 0) this.blinkAt = 1.6 + Math.random() * 3; this.eyes.forEach((e, i) => { e.scaleY = 0.6 * (1 - 0.86 * shut); e.x = wrapX((i ? 22 : -22) / 80) + this.glance * 4; });
    const s = this.snowy; this.cap.setAlpha(Math.min(1, s * 1.4)).setScale(0.75 + s * 0.25, 0.6 + s * 0.5); this.snow.forEach((q) => { const [x, y] = [this.torso.x + Math.sin(this.torso.rotation) * 84 - 22, this.torso.y - Math.cos(this.torso.rotation) * 84]; q.setPosition(x, y).setAlpha(Math.min(1, s * 1.2)).setRotation(this.torso.rotation * 0.7).setScale(0.6 * s + 0.1, 0.5 * s); });
  }
  setVisible(v: boolean): void { this.root.setVisible(v); }
  destroy(): void { this.root.destroy(); }
}

// ───────────────────────────── the moves ─────────────────────────────
const cl = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v)), out = (t: number) => 1 - (1 - t) * (1 - t), io = (t: number) => t * t * (3 - 2 * t);
/** back and return: 0 → 1 at `m` → 0 at 1 */
const arc = (t: number, m: number) => (t < m ? out(cl(t / m)) : 1 - io(cl((t - m) / (1 - m))));

/** Diagonal stride. p = 0 kick … 1 feet pass again. near = the near leg kicks. The better the flow, the longer the line of the body. */
export function stride(p: number, near: boolean, flow: number): Pose {
  const q = cl(p), b = arc(q, 0.36), g = arc(q, 0.42), dip = Math.exp(-Math.pow(p / 0.13, 2)) + (p > 0.86 ? io(cl((p - 0.86) / 0.16)) * 0.55 : 0), amp = 0.72 + 0.4 * flow;
  const kick: Foot = { x: -62 * b * amp, y: 20 * b * Math.sin(Math.PI * cl(q * 1.15)) , a: 15 * b * amp }, glide: Foot = { x: 36 * g * amp, y: 0, a: 0 };
  const fw: Hand = { x: 14 + 54 * g * amp, y: 58 - 26 * g * amp, p: 18 - 12 * g + 34 * io(q) * (1 - g) }, bk: Hand = { x: 14 - 62 * b * amp, y: 58 - 8 * b, p: 34 + 44 * b };
  return { hx: 4 + 12 * g * amp, hy: -108 + 13 * dip + 7 * g, lean: 15 + 10 * flow + 9 * g * amp + 5 * dip, head: 4 + 5 * dip - 6 * g, nf: near ? kick : glide, ff: near ? glide : kick, nh: near ? fw : bk, fh: near ? bk : fw, sx: 1 };
}
/** Double poling: reach, fold, swing through. */
export function double(p: number, k = 1): Pose {
  const q = cl(p), f = arc(q, 0.34), up = q < 0.12 ? 1 - q / 0.12 : io(cl((q - 0.62) / 0.38)), x = 58 * up - 70 * f * k, y = 20 + 36 * (1 - up) - 6 * f;
  return { hx: -2 - 10 * f, hy: -106 + 22 * f, lean: 12 + 50 * f * k, head: 6 + 12 * f, nf: { x: 8, y: 0, a: 0 }, ff: { x: -4, y: 0, a: 0 }, nh: { x, y, p: -4 + 82 * f }, fh: { x: x + 6, y: y - 2, p: -2 + 80 * f }, sx: 1 };
}
/** Herringbone: short high steps with the ski tips turned out, chest over the hill. */
export function herring(p: number, near: boolean, tired: number): Pose {
  const q = cl(p), s = Math.sin(Math.PI * q), up: Foot = { x: -24 + 52 * io(q), y: 34 * s, a: -20 - 8 * s }, dn: Foot = { x: 26 - 48 * io(q), y: 0, a: -7 };
  const a: Hand = { x: 48 * io(q) - 4, y: 44 - 16 * s, p: 8 + 10 * s }, b: Hand = { x: 34 - 58 * io(q), y: 58, p: 24 + 26 * q };
  return { hx: 6, hy: -98 + 6 * s + tired * 8, lean: 26 + 5 * s + tired * 16, head: -4 + tired * 20 + Math.sin(q * Math.PI * 2) * 3, nf: near ? up : dn, ff: near ? dn : up, nh: near ? b : a, fh: near ? a : b, sx: 0.66 };
}
export const tuck = (t: number, deep = 0): Pose => pose({ hx: -12, hy: -58 + Math.sin(t * 17) * 1.4 + deep * 8, lean: 66 + deep * 6, head: 2 + deep * 4, nf: { x: 12, y: 0, a: 0 }, ff: { x: -10, y: 0, a: 0 }, nh: { x: 40, y: 34, p: 84 }, fh: { x: 44, y: 30, p: 82 } });
export const glideDown = (t: number): Pose => pose({ hx: -2, hy: -92 + Math.sin(t * 9) * 2, lean: 22, head: 2, nf: { x: 14, y: 0, a: 0 }, ff: { x: -10, y: 0, a: 0 }, nh: { x: 40, y: 42 + Math.sin(t * 5) * 4, p: 52 }, fh: { x: 44, y: 34 - Math.sin(t * 5) * 4, p: 50 } });
/** in the air: k = height of the feeling 0..1, tw = wave */
export const flight = (t: number, k: number): Pose => pose({ hx: 0, hy: -96 + 16 * k, lean: 24 + 12 * k, head: -12 * k, nf: { x: 26 * k + 6, y: 12 * k, a: -12 * k }, ff: { x: -18 * k, y: 2 * k, a: 4 * k }, nh: { x: 8 - 50 * k, y: 30 - 62 * k + Math.sin(t * 13) * 7, p: 70 }, fh: { x: 36 + 30 * k, y: 10 - 44 * k + Math.sin(t * 13 + 1) * 7, p: -30 } });
export const flail = (t: number): Pose => pose({ hx: Math.sin(t * 13) * 9, hy: -98, lean: 4 + Math.sin(t * 11) * 24, head: Math.sin(t * 15) * 16, nf: { x: 22 + Math.sin(t * 17) * 16, y: 8 + 8 * Math.sin(t * 19), a: Math.sin(t * 16) * 14 }, ff: { x: -20 - Math.sin(t * 17) * 14, y: 0, a: -6 }, nh: { x: Math.cos(t * 19) * 58, y: Math.sin(t * 19) * 58 - 8, p: t * 700 % 360 }, fh: { x: Math.cos(t * 17 + 2) * 56, y: Math.sin(t * 17 + 2) * 56 - 8, p: -40 } });
export const stand = (t: number): Pose => pose({ hy: -108 + Math.sin(t * 2.4) * 2.4, lean: 5, head: Math.sin(t * 1.1) * 3, nh: { x: 32, y: 60, p: 6 }, fh: { x: 40, y: 56, p: 2 } });
export const cheer = (t: number): Pose => { const s = Math.abs(Math.sin(t * 7)); return pose({ hy: -108 - s * 8, lean: -4, head: -8 + Math.sin(t * 7) * 6, nh: { x: 16 + Math.sin(t * 9) * 8, y: -72 - s * 8, p: 196 }, fh: { x: 34 + Math.sin(t * 9) * 8, y: -72 - s * 8, p: 166 } }); };
export const drink = (k: number): Pose => pose({ hy: -106, lean: 2 - 8 * k, head: -4 - 14 * k, nh: { x: 36, y: 58 - 82 * k, p: 20 }, fh: { x: 40, y: 54, p: 6 } });
/** k: 0 = wound up, 1 = released */
export const toss = (k: number): Pose => pose({ hy: -104, lean: k < 0.5 ? -10 + 60 * k : 20 - 10 * (k - 0.5), head: -10, nf: { x: 16, y: 0, a: 0 }, ff: { x: -14, y: 0, a: 0 }, nh: { x: -44 + 116 * io(cl(k * 1.6)), y: -34 - 30 * Math.sin(Math.PI * cl(k * 1.6)) + 30 * cl(k * 1.4 - 0.4), p: 60 }, fh: { x: 46, y: 20, p: 8 } });
export { cl, io };
