import Phaser from 'phaser';
import { quality } from '../../core/quality';
import { bakeM, blob, clamp, glow, mix, rgba, rnd, snowLoad, vgrad, type Ctx, type Mountain } from '../../mountain';
import { outA, type Gem, type GemKind } from './optics';

/**
 * CRYSTALS THAT TURN. Every facet is its own little painted sprite; while the crystal turns, each one is lit by its own slope, so faces flash and
 * go dark as they would in the hand. Two wheels of light flecks run over the walls around a lit crystal, one with the hand and one against it.
 */
const ADD = Phaser.BlendModes.ADD, K = 1.4;
/** colour of light by its bits: 1 red, 2 green, 4 blue; 7 = evening sun */
export const LIGHT = [0x000000, 0xff3f58, 0x3cff86, 0xffd62e, 0x3f86ff, 0xff52d2, 0x32ecff, 0xffdf9e] as const;
interface Shape { v: [number, number, number][]; f: number[][]; deep: number; pale: number; turn: number }
const ring = (n: number, r: number, z: number, o = 0, sx = 1): [number, number, number][] => Array.from({ length: n }, (_, i) => { const a = ((i + o) / n) * Math.PI * 2; return [Math.cos(a) * r * sx, Math.sin(a) * r, z]; });
const fan = (n: number, a: number, b: number): number[][] => Array.from({ length: n }, (_, i) => [a + i, a + ((i + 1) % n), b + ((i + 1) % n), b + i]);
const SHAPES: Partial<Record<GemKind, Shape>> = {
  // a blade of polished ice; its face looks along +y, the light glances off it
  mirror: { v: [[-74, 0, 0], [-56, -21, 0], [56, -21, 0], [74, 0, 0], [56, 21, 0], [-56, 21, 0], [-52, -7, 22], [-8, -8, 24], [34, -6, 23], [52, 7, 22], [6, 8, 24], [-36, 6, 23]], f: [[0, 1, 6], [1, 2, 8, 7, 6], [2, 3, 9, 8], [3, 4, 9], [4, 5, 11, 10, 9], [5, 0, 6, 11], [6, 7, 10, 11], [7, 8, 9, 10]], deep: 0x2a6cc8, pale: 0xf4fdff, turn: -Math.PI / 2 },
  // a long clear crystal that points where the light goes
  wedge: { v: [[70, 0, 0], [30, 34, 0], [-30, 36, 0], [-60, 14, 0], [-60, -14, 0], [-30, -36, 0], [30, -34, 0], [42, 0, 26], [16, 17, 30], [-24, 18, 30], [-40, 0, 26], [-24, -18, 30], [16, -17, 30]], f: [[0, 1, 8, 7], [1, 2, 9, 8], [2, 3, 10, 9], [3, 4, 10], [4, 5, 11, 10], [5, 6, 12, 11], [6, 0, 7, 12], [7, 8, 9, 10], [10, 11, 12, 7]], deep: 0x1f8fae, pale: 0xeafff8, turn: 0 },
  prism: { v: [[-64, 0, 0], [40, -58, 0], [40, 58, 0], [-32, 0, 28], [22, -29, 28], [22, 29, 28], [6, 0, 34]], f: [[0, 1, 4, 3], [1, 2, 5, 4], [2, 0, 3, 5], [3, 4, 6], [4, 5, 6], [5, 3, 6]], deep: 0x5a48c8, pale: 0xffffff, turn: 0 },
  heart: { v: [...ring(8, 58, 0, 0.5), ...ring(8, 38, 26), ...ring(8, 20, 34, 0.5), [84, 0, 0], [54, -15, 0], [54, 15, 0]], f: [...Array.from({ length: 8 }, (_, i) => [i, (i + 1) % 8, 8 + ((i + 1) % 8)]), ...Array.from({ length: 8 }, (_, i) => [i, 8 + ((i + 1) % 8), 8 + i]), ...fan(8, 8, 16), [16, 17, 18, 19, 20, 21, 22, 23], [24, 25, 26]], deep: 0xb04a86, pale: 0xfff4fa, turn: 0 },
};
interface Facet { im: Phaser.GameObjects.Image; nx: number; ny: number; nz: number }
const facetKey = (M: Mountain, s: Phaser.Scene, k: string, S: Shape, i: number): { key: string; ox: number; oy: number } => {
  const p = S.f[i].map((j) => S.v[j]), x0 = Math.min(...p.map((q) => q[0])) - 3, y0 = Math.min(...p.map((q) => q[1])) - 3, w = Math.max(...p.map((q) => q[0])) + 3 - x0, h = Math.max(...p.map((q) => q[1])) + 3 - y0;
  const key = bakeM(M, s, `f.${k}.${i}`, Math.ceil(w), Math.ceil(h), (c) => {
    c.translate(-x0, -y0); const path = () => { c.beginPath(); p.forEach(([x, y]) => c.lineTo(x, y)); c.closePath(); }; path(); const g = c.createLinearGradient(x0, y0, x0 + w * 0.7, y0 + h); g.addColorStop(0, '#ffffff'); g.addColorStop(0.55, '#d4dcec'); g.addColorStop(1, '#a4b2d2'); c.fillStyle = g; c.strokeStyle = '#d8e2f4'; c.lineWidth = 1.1; c.lineJoin = 'round'; c.fill(); c.stroke();
    c.save(); path(); c.clip(); const r = rnd(i * 7 + k.length); for (let n = 0; n < 4; n++) { const a = x0 + r() * w, q = 2 + r() * 7; c.fillStyle = `rgba(255,255,255,${0.12 + r() * 0.24})`; c.beginPath(); c.moveTo(a, y0); c.lineTo(a + q, y0); c.lineTo(a + q - h * 0.5, y0 + h); c.lineTo(a - h * 0.5, y0 + h); c.fill(); } c.restore();
    path(); c.strokeStyle = 'rgba(255,255,255,0.95)'; c.lineWidth = 1.5; c.stroke();
  }, K); return { key, ox: -x0 / Math.ceil(w), oy: -y0 / Math.ceil(h) };
};
const normal = (S: Shape, f: number[]): [number, number, number] => { const [a, b, c] = [S.v[f[0]], S.v[f[1]], S.v[f[2]]], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; if (n[2] < 0) n = n.map((q) => -q); const l = Math.hypot(n[0], n[1], n[2]) || 1; return [n[0] / l, n[1] / l, n[2] / l]; };

/** textures shared by all crystals */
export function bakeGems(M: Mountain, s: Phaser.Scene): void {
  const J = (f: () => void) => M.job(f);
  for (const k of Object.keys(SHAPES) as GemKind[]) J(() => { const S = SHAPES[k]!; S.f.forEach((_, i) => facetKey(M, s, k, S, i)); });
  J(() => flecks(M, s, 0)); J(() => flecks(M, s, 1)); J(() => socketKey(M, s)); J(() => dropKey(M, s)); J(() => blockKey(M, s)); J(() => frostKey(M, s));
}
const flecks = (M: Mountain, s: Phaser.Scene, n: number): string => bakeM(M, s, 'fleck' + n, 360, 360, (c) => { const r = rnd(40 + n * 13), N = 34; c.translate(180, 180); for (let i = 0; i < N; i++) { const a = (i / N) * 6.283 + r() * 0.12, d = 62 + r() * 108, w = 3 + r() * 10, h = 1.6 + r() * 4.4, q = clamp((176 - d) / 60) * (0.35 + r() * 0.65); c.save(); c.rotate(a); c.translate(d, 0); c.rotate((r() - 0.5) * 1.4); glow(c, 0, 0, w * 2.4, 0xffffff, q * 0.3); c.fillStyle = `rgba(255,255,255,${q})`; c.beginPath(); c.moveTo(-w, 0); c.quadraticCurveTo(0, -h * 1.6, w, -h * 0.2); c.quadraticCurveTo(0, h * 0.7, -w, 0); c.fill(); c.restore(); } }, 1);
/** snowy nest in which a crystal turns */
const socketKey = (M: Mountain, s: Phaser.Scene): string => bakeM(M, s, 'socket', 190, 190, (c) => {
  const P = M.P, r = rnd(4); c.translate(95, 95); const dk = c.createRadialGradient(0, 4, 30, 0, 4, 92); dk.addColorStop(0, 'rgba(4,12,46,0.8)'); dk.addColorStop(0.75, 'rgba(4,12,46,0.55)'); dk.addColorStop(1, 'rgba(4,12,46,0)'); c.fillStyle = dk; c.fillRect(-95, -95, 190, 190); c.lineWidth = 9; c.strokeStyle = vgrad(c, -80, 80, 0x16356f, 0x2f68b4, 0x7fc4ee); c.beginPath(); c.arc(0, 0, 76, 0, 6.3); c.stroke(); c.lineWidth = 1.6; c.strokeStyle = 'rgba(200,240,255,0.65)'; c.beginPath(); c.arc(0, 0, 81, 0.2, 2.9); c.stroke(); c.beginPath(); c.arc(0, 0, 71.5, 3.3, 6.1); c.stroke();
  for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.283, l = i % 6 ? 4 : 9; c.strokeStyle = `rgba(210,244,255,${i % 6 ? 0.4 : 0.85})`; c.lineWidth = i % 6 ? 1.6 : 2.6; c.beginPath(); c.moveTo(Math.cos(a) * (76 - l / 2), Math.sin(a) * (76 - l / 2)); c.lineTo(Math.cos(a) * (76 + l / 2), Math.sin(a) * (76 + l / 2)); c.stroke(); }
  snowLoad(c, r, P, Array.from({ length: 9 }, (_, i) => { const a = Math.PI * (0.2 + 0.6 * (i / 8)); return [Math.cos(Math.PI - a + Math.PI * 0) * 78, Math.sin(a) * 78] as [number, number]; }).sort((a, b) => a[0] - b[0]), (k) => 5 + 9 * Math.sin(k * Math.PI));
}, 1.2);
const dropKey = (M: Mountain, s: Phaser.Scene): string => bakeM(M, s, 'drop', 120, 120, (c) => { c.translate(60, 60); const g = c.createRadialGradient(-12, -16, 4, 0, 0, 48); g.addColorStop(0, 'rgba(255,255,255,0.75)'); g.addColorStop(0.4, 'rgba(120,214,255,0.42)'); g.addColorStop(0.82, 'rgba(60,150,240,0.62)'); g.addColorStop(1, 'rgba(210,248,255,0.95)'); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 46, 0, 6.3); c.fill(); c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = 2.4; c.stroke(); c.fillStyle = 'rgba(255,255,255,0.95)'; blob(c, -17, -21, 11, 6.5, -0.7); blob(c, 19, 22, 5, 3, -0.7); c.strokeStyle = 'rgba(255,255,255,0.6)'; c.lineWidth = 4; c.beginPath(); c.arc(0, 0, 37, 0.35, 1.35); c.stroke(); }, K);
const blockKey = (M: Mountain, s: Phaser.Scene): string => bakeM(M, s, 'block', 140, 130, (c) => { const r = rnd(8), p: [number, number][] = [[-58, -34], [-30, -52], [40, -50], [60, -22], [56, 36], [20, 54], [-42, 50], [-62, 14]]; c.translate(70, 66); c.beginPath(); p.forEach(([x, y]) => c.lineTo(x, y)); c.closePath(); c.fillStyle = vgrad(c, -52, 54, 0x8fd4f4, 0x2f74bc, 0x173a7c); c.fill(); c.save(); c.clip(); for (let i = 0; i < 12; i++) { c.fillStyle = `rgba(${r() < 0.5 ? '220,248,255' : '14,40,110'},${0.1 + r() * 0.2})`; const x = -60 + r() * 110, y = -50 + r() * 90; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 20 + r() * 40, y + r() * 20); c.lineTo(x + r() * 30, y + 24 + r() * 30); c.fill(); } c.restore(); c.strokeStyle = 'rgba(215,246,255,0.75)'; c.lineWidth = 2.6; c.stroke(); snowLoad(c, r, M.P, [[-56, -36], [-30, -52], [40, -50], [58, -26]], () => 15); // two mittens have pushed it before
  c.fillStyle = 'rgba(10,30,90,0.35)'; for (const d of [-1, 1]) { blob(c, d * 17, 6, 10, 13); blob(c, d * 6, 9, 5, 7, d * 0.6); } }, K);
const frostKey = (M: Mountain, s: Phaser.Scene): string => bakeM(M, s, 'frost', 150, 150, (c) => { const r = rnd(12); c.translate(75, 75); glow(c, 0, 0, 72, 0xe8f6ff, 0.62); c.lineCap = 'round'; for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283 + r() * 0.2, L = 42 + r() * 26; c.save(); c.rotate(a); c.strokeStyle = `rgba(255,255,255,${0.6 + r() * 0.35})`; c.lineWidth = 2; c.beginPath(); c.moveTo(4, 0); c.lineTo(L, 0); for (let k = 12; k < L; k += 7) for (const d of [-1, 1]) { const q = (L - k) * 0.34; c.moveTo(k, 0); c.lineTo(k + q * 0.8, d * q); } c.stroke(); c.restore(); } for (let i = 0; i < 70; i++) { c.fillStyle = `rgba(255,255,255,${0.25 + r() * 0.6})`; const a = r() * 6.3, d = Math.sqrt(r()) * 64; blob(c, Math.cos(a) * d, Math.sin(a) * d, 1 + r() * 2.4, 1 + r() * 2.4); } }, K);

/** the groove a sliding thing runs in */
export function addGroove(s: Phaser.Scene, M: Mountain, g: Gem, oy: number): Phaser.GameObjects.Image {
  const [a, b, c1, d] = g.rail!, L = Math.hypot(c1 - a, d - b), key = bakeM(M, s, `groove.${Math.round(L)}`, L + 60, 44, (c) => { c.lineCap = 'round'; const bar = (w: number, col: string, dy = 0) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(30, 22 + dy); c.lineTo(30 + L, 22 + dy); c.stroke(); }; bar(34, 'rgba(6,16,54,0.55)'); bar(26, 'rgba(150,216,250,0.75)', 2); bar(20, 'rgb(12,34,92)'); bar(4, 'rgba(120,200,250,0.5)', 5); for (const x of [30, 30 + L]) { c.fillStyle = 'rgba(200,240,255,0.9)'; blob(c, x, 22, 4, 4); } }, 1);
  return s.add.image((a + c1) / 2, (b + d) / 2 + oy, key).setRotation(Math.atan2(d - b, c1 - a)).setDepth(18);
}

export class GemView {
  readonly bits: Phaser.GameObjects.Image[] = []; private facets: Facet[] = []; private body?: Phaser.GameObjects.Image; private sock?: Phaser.GameObjects.Image; private frost?: Phaser.GameObjects.Image; private halo: Phaser.GameObjects.Image; private w1: Phaser.GameObjects.Image; private w2: Phaser.GameObjects.Image; private shape?: Shape;
  /** a little life on top: squash of a tap, size while it arrives */ pop = 0; size = 1; private on = 0; private wob = 0; private px = 0; private py = 0; held = 0; x: number; y: number;
  constructor(s: Phaser.Scene, M: Mountain, readonly g: Gem, public oy: number, readonly look: 'gem' | 'fly' = 'gem') {
    const add = (k: string, d: number): Phaser.GameObjects.Image => { const im = s.add.image(0, 0, k).setDepth(d); this.bits.push(im); return im; }; this.x = this.px = g.x; this.y = this.py = g.y;
    this.w2 = add(flecks(M, s, 1), 14).setBlendMode(ADD).setAlpha(0); this.w1 = add(flecks(M, s, 0), 14).setBlendMode(ADD).setAlpha(0); const S = (this.shape = SHAPES[g.k]); if (S && !g.rail && look === 'gem') this.sock = add(socketKey(M, s), 16).setScale(1 / 1.2);
    this.halo = add('glow', 60).setBlendMode(ADD).setAlpha(0);
    if (look === 'fly') { /* the dragonfly draws itself */ } else if (S) S.f.forEach((f, i) => { const q = facetKey(M, s, g.k, S, i), [nx, ny, nz] = normal(S, f); this.facets.push({ im: add(q.key, 40 + S.v[f[0]][2] * 0.01).setOrigin(q.ox, q.oy), nx, ny, nz }); }); else this.body = add(g.k === 'drop' ? dropKey(M, s) : blockKey(M, s), 40);
    if (g.k === 'wedge') this.frost = add(frostKey(M, s), 46).setAlpha(0);
  }
  tick(t: number, dt: number): void {
    const { g } = this, z = this.size * (1 + Math.sin(this.pop * 9) * this.pop * 0.12 + this.held * 0.06), Y = this.y + this.oy; this.pop = Math.max(0, this.pop - dt * 1.6); this.on += ((g.lit ? 1 : 0) - this.on) * Math.min(1, dt * 7);
    const col = LIGHT[g.m] || LIGHT[7], S = this.shape, rot = (g.k === 'mirror' ? g.a : g.k === 'wedge' ? outA(g) : g.a) + (S?.turn ?? 0), cs = Math.cos(rot), sn = Math.sin(rot), lx = -Math.cos(g.inA), ly = -Math.sin(g.inA);
    for (const f of this.facets) {
      const nx = f.nx * cs - f.ny * sn, ny = f.nx * sn + f.ny * cs, amb = clamp(0.42 + nx * -0.35 + ny * -0.55 + f.nz * 0.12), hit = clamp(nx * lx + ny * ly) * this.on, fl = Math.pow(clamp(nx * -0.52 + ny * -0.6 + f.nz * 0.61), 26) + Math.pow(clamp(nx * 0.6 + ny * 0.35 + f.nz * 0.72), 40) * 0.8;
      let q = mix(mix(S!.deep, 0x0c2360, 0.35 * (1 - this.on)), S!.pale, clamp(amb + fl)); q = mix(q, col, this.on * (0.2 + 0.3 * f.nz)); q = mix(q, 0xffffff, clamp(hit * 0.7 + fl * this.on * 0.6)); f.im.setPosition(this.x, Y).setRotation(rot).setScale(z / K).setTint(q);
    }
    if (this.body) { const vx = (this.x - this.px) / Math.max(dt, 0.001), vy = (this.y - this.py) / Math.max(dt, 0.001); this.wob += (clamp((Math.abs(vx) + Math.abs(vy)) / 1400, 0, 0.22) - this.wob) * Math.min(1, dt * 8); const br = g.k === 'drop' ? Math.sin(t * 2.6) * 0.025 : 0, hz = Math.abs(vx) > Math.abs(vy) ? 1 : -1, e = g.k === 'drop' ? this.wob * hz : 0; this.body.setPosition(this.x, Y).setScale((z * (1 + e + br)) / K, (z * (1 - e - br)) / K); if (g.k === 'drop') this.body.setTint(mix(0xffffff, col, this.on * 0.35)); }
    this.px = this.x; this.py = this.y; this.sock?.setPosition(this.x, Y).setScale((this.size * (1 + this.held * 0.05)) / 1.2).setAlpha(this.size); if (this.frost) this.frost.setPosition(this.x, Y).setScale(z * (0.55 + 0.45 * g.fog) / K).setRotation(rot).setAlpha(g.fog);
    const flick = 0.94 + 0.06 * Math.sin(t * 7 + g.x); this.halo.setPosition(this.x, Y).setTint(col).setAlpha(this.on * 0.62 * flick + this.held * 0.12).setScale((2.6 + this.held * 0.4) * z);
    const lv = quality.level, a = this.on * (g.soft ? 0.22 : 0.5) * (1 + this.held * 0.5); this.w1.setVisible(a > 0.02).setPosition(this.x, Y).setTint(mix(col, 0xffffff, 0.35)).setRotation(rot * 2 + t * 0.05).setScale(1.25 * z).setAlpha(a); this.w2.setVisible(a > 0.02 && lv < 2).setPosition(this.x, Y).setTint(mix(col, 0x8fdcff, 0.4)).setRotation(-rot * 1.4 - t * 0.08).setScale(1.75 * z, 1.55 * z).setAlpha(a * 0.62);
  }
  show(v: boolean): void { this.bits.forEach((b) => b.setVisible(v)); }
  destroy(): void { this.bits.forEach((b) => b.destroy()); }
}
/** little pictures of the crystals for trays and pages */
export function paintGem(c: Ctx, k: GemKind, x: number, y: number, s: number, rot = -0.5): void { const S = SHAPES[k]; c.save(); c.translate(x, y); c.scale(s, s); if (S) { c.rotate(rot); S.f.forEach((f) => { const n = normal(S, f); c.beginPath(); f.forEach((i) => c.lineTo(S.v[i][0], S.v[i][1])); c.closePath(); c.fillStyle = rgba(mix(S.deep, S.pale, clamp(0.5 - n[0] * 0.4 - n[1] * 0.6))); c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = 1.6; c.fill(); c.stroke(); }); } else { const g = c.createRadialGradient(-14, -16, 3, 0, 0, 48); g.addColorStop(0, '#fff'); g.addColorStop(0.5, '#7fd4ff'); g.addColorStop(1, '#3f8ae0'); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 46, 0, 6.3); c.fill(); } c.restore(); }
