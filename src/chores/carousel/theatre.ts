import Phaser from 'phaser';
import { W } from '../../core/style';
import type { FigureKind } from '../../fair';
import type { Art } from './art';
import { T } from './art';
import { FH, FW, hasWing, pivotOf, POLE, type Painted } from './figures';
import type { Act, Level, Rider } from './levels';
import { ADD, near, TAU, type Host, type Stage } from './stage';

export interface Pose { up: number; ang: number; spin: number; wing: number }
/** One carved figure on its pole: body and wing as two pictures moved together. (x, y) = where the pole goes through its belly. */
export class Puppet {
  body: Phaser.GameObjects.Image; wing: Phaser.GameObjects.Image | null = null; x = 0; y = 0; private px: number; private py: number;
  constructor(add: (o: Phaser.GameObjects.Image) => void, private art: Art, public k: FigureKind, private pt: Painted | null, public s: number, private res = s, depth = 10) {
    const mk = (part: 'body' | 'wing', ox: number, oy: number): Phaser.GameObjects.Image => { const im = art.s.add.image(0, 0, art.figure(k, pt, res, part)).setOrigin(ox / FW, oy / FH).setDepth(depth); add(im); return im; }, p = pivotOf(k); this.px = p[0] - POLE; this.py = p[1] - 210; this.body = mk('body', POLE, 210); if (hasWing(k)) this.wing = mk('wing', p[0], p[1]);
  }
  set(k: FigureKind, pt: Painted | null): void { if (this.k === k) return; this.k = k; this.pt = pt; const p = pivotOf(k); this.px = p[0] - POLE; this.py = p[1] - 210; this.body.setTexture(this.art.figure(k, pt, this.res, 'body')); if (this.wing && !hasWing(k)) this.wing.setVisible(false); if (hasWing(k)) { this.wing ??= this.art.s.add.image(0, 0, '__DEFAULT').setDepth(this.body.depth); this.wing.setTexture(this.art.figure(k, this.pt, this.res, 'wing')).setOrigin(p[0] / FW, p[1] / FH).setVisible(true); } }
  /** `ang` radians nose up, `spin` radians round the pole, `wing` 0…1 raised */
  pose(x: number, y: number, ang: number, spin: number, wing: number, k = 1): void {
    this.x = x; this.y = y; const c = Math.cos(spin), sx = Math.sign(c || 1) * Math.max(0.1, Math.abs(c)), z = (this.s / this.res) * k; this.body.setPosition(x, y).setScale(z * sx, z).setRotation(-ang * Math.sign(sx)); const w = this.wing;
    if (w) { const a = -ang, X = this.px * this.s * k, Y = this.py * this.s * k, qx = X * Math.cos(a) - Y * Math.sin(a), qy = X * Math.sin(a) + Y * Math.cos(a); w.setPosition(x + qx * sx, y + qy).setScale(z * sx, z).setRotation((a + (this.k === 'swan' ? -0.12 + wing * 0.8 : -0.72 + wing * 1.05)) * Math.sign(sx)); }
  }
  /** lights the picture; turned away = darker */
  shade(col: number): void { this.body.setTint(col); this.wing?.setTint(col); }
  ghost(col: number, a: number): void { for (const q of [this.body, this.wing]) q?.setTint(col).setTintMode(Phaser.TintModes.FILL).setBlendMode(ADD).setAlpha(a); }
  alpha(a: number): void { this.body.setAlpha(a); this.wing?.setAlpha(a); }
  depth(d: number): void { this.body.setDepth(d); this.wing?.setDepth(d + 0.01); }
  destroy(): void { this.body.destroy(); this.wing?.destroy(); }
}
/** how a figure answers its rod: `l` = height of the rod 0…1, `v` = its speed */
export function poseOf(act: Act, l: number, v: number, s: number): { y: number; ang: number; wing: number } {
  if (act === 'rock') return { y: -10 * s * l, ang: (l - 0.5) * 0.5, wing: 0.25 }; if (act === 'flap') return { y: -16 * s * (1 - l), ang: 0.05, wing: l };
  return { y: -78 * s * l, ang: Math.max(-0.2, Math.min(0.2, v * 0.05)), wing: 0.2 + l * 0.4 };
}
interface Seat { id: 'r0' | 'r1' | 'r2'; r: Rider; pup: Puppet; gh: Puppet | null; x: number; last: number; v: number; gph: number; pole: Phaser.GameObjects.Image; hop: number }
/** The carousel above the clockwork: riders, turning platform, turning roof and the golden wishes. */
export class Theatre {
  seats: Seat[] = []; private rose: Phaser.GameObjects.Image[] = []; private stars: Phaser.GameObjects.Image[] = []; private swag: Phaser.GameObjects.TileSprite; private wishF: Phaser.GameObjects.Image[] = []; private wishR: Phaser.GameObjects.Image[] = []; private bulbs: Phaser.GameObjects.Image[] = []; private glowR: Phaser.GameObjects.Image; light = 0; private shown = -1; s: number; private t = 0; roofY: number;
  constructor(private h: Host, st: Stage, public rim: number, riders: Level['riders'], at: (r: Rider, id: string) => number, ghosts: boolean) {
    const A = h.art, S = h.s; st.img(0, 0, A.theatre(rim), -20).setOrigin(0); this.roofY = Math.max(96, Math.min(150, rim * 0.2)); const list = Object.entries(riders) as ['r0' | 'r1' | 'r2', Rider][], room = rim - this.roofY - 120; this.s = Math.min(list.length > 2 ? 0.72 : list.length > 1 ? 0.9 : 1.2, room / 330); const s = this.s;
    // roof edge
    this.swag = st.add(S.add.tileSprite(0, this.roofY, W, 84, T('swag')).setOrigin(0).setDepth(24)); for (let i = 0; i < 13; i++) { const b = st.img(30 + i * 55, this.roofY + 6, T('lampon'), 25).setScale(0.36).setBlendMode(ADD).setAlpha(0.16); this.bulbs.push(b); } this.glowR = st.img(W / 2, (this.roofY + rim) / 2, 'look.bloom', 23).setDisplaySize(W * 1.7, rim * 1.1).setTint(0xffa850).setBlendMode(ADD).setAlpha(0);
    for (const [id, r] of list) {
      const x = at(r, id), pole = st.img(x, this.roofY + 40, T('rod'), 9).setOrigin(0.5, 0).setDisplaySize(12, rim - 8 - this.roofY - 40), pt = h.sv.figs[r.k] ?? null, own = (o: Phaser.GameObjects.Image): void => { st.add(o); }; let gh: Puppet | null = null; if (ghosts) { gh = new Puppet(own, A, r.k, pt, s, s, 9.5); gh.ghost(0xffc860, 0); }
      this.seats.push({ id, r, x, pole, gh, pup: new Puppet(own, A, r.k, pt, s, s, 12), last: 0, v: 0, gph: 0, hop: 0 });
    }
    st.img(0, rim - 14, A.rim(), 30).setOrigin(0); for (let i = 0; i < 12; i++) { this.rose.push(st.img(0, 0, T(i % 2 ? 'rose' : 'lampon'), 31)); this.stars.push(st.img(0, 0, T('starplate'), 1)); } this.rose.forEach((q, i) => { if (i % 2 === 0) q.setBlendMode(ADD); });
    if (ghosts) for (let i = 0; i < 9; i++) { this.wishF.push(st.img(0, 0, T('gold'), 33).setBlendMode(ADD).setVisible(false)); this.wishR.push(st.img(0, 0, T('gold'), 33).setBlendMode(ADD).setVisible(false)); }
    this.floor(0); this.roof(0); this.setLight(0);
  }
  get base(): number { return this.rim - 34 - 118 * this.s; }
  private onRim(a: number, dy = 0): { x: number; y: number; k: number } { const sn = Math.sin(a), c = Math.cos(a); return { x: W / 2 + sn * 430, y: this.rim + 23 + dy + (c - 0.6) * 14, k: c }; }
  floor(a: number): void { this.rose.forEach((q, i) => { const p = this.onRim(a + (i / 12) * TAU), z = i % 2 ? 0.62 : 0.3; q.setVisible(p.k > 0.06).setPosition(p.x, p.y).setScale(z * (0.35 + 0.65 * p.k), z).setAlpha(i % 2 ? 1 : 0.35 + 0.65 * this.light); }); this.stars.forEach((q, i) => { const b = a + ((i + 0.5) / 12) * TAU, c = Math.cos(b); q.setVisible(c < 0.55 || true).setPosition(W / 2 + Math.sin(b) * 330, this.rim - 6 - 60 + c * 34 + 14).setScale(0.8, 0.28).setAlpha(c > 0.5 ? 0 : 0.9); }); }
  roof(a: number): void { this.swag.tilePositionX = -a * 260; }
  /** golden sparks run along the edge as fast as the edge should run; k = how well it is met */
  wish(which: 'floor' | 'roof', a: number, k: number): void { const L = which === 'floor' ? this.wishF : this.wishR; L.forEach((q, i) => { const b = a + (i / L.length) * TAU; if (which === 'floor') { const p = this.onRim(b, -26); q.setVisible(p.k > 0.1).setPosition(p.x, p.y).setAlpha((0.45 + 0.55 * k) * Math.min(1, p.k * 2)).setScale(0.75 + k * 0.35); } else { const x = ((((a * 260 + i * (W + 80) / L.length) % (W + 80)) + W + 80) % (W + 80)) - 40; q.setVisible(true).setPosition(x, this.roofY + 88).setAlpha(0.45 + 0.55 * k).setScale(0.75 + k * 0.35); } }); }
  /** `l` 0…1 rod height or null when the shaft only turns by `spin` */
  seat(st: Seat, l: number | null, spin: number, dt: number): void { const s = this.s; if (l !== null) { st.v = near(st.v, (l - st.last) / Math.max(dt, 1e-3), 12, dt); st.last = l; } else { st.v = 0; st.last = near(st.last, 0, 6, dt); } if (st.hop > 0) st.hop = Math.max(0, st.hop - dt * 1.6); const p = poseOf(st.r.act, st.last, st.v, s), c = Math.cos(spin), hop = Math.sin(st.hop * Math.PI) * 26 * s; st.pup.pose(st.x, this.base + p.y - hop, p.ang + Math.sin(st.hop * 9) * st.hop * 0.12, spin, st.hop > 0 ? 0.5 + 0.5 * Math.sin(st.hop * 20) : p.wing); const k = 0.72 + 0.28 * this.light, f = c < 0 ? 0.72 : 1, q = Math.round(255 * k * f); st.pup.shade((q << 16) | (Math.round(q * 0.96) << 8) | Math.min(255, Math.round(q * 1.04))); }
  /** the golden double shows what the figure dreams of */
  dream(st: Seat, l: number | null, v: number, spin: number, a: number): void { const g = st.gh; if (!g) return; const p = poseOf(st.r.act, l ?? 0, v, this.s), k = 1.04; g.pose(st.x, this.base + p.y, p.ang, spin, p.wing, k); g.alpha(a); }
  setLight(k: number): void { this.light = k; const n = Math.round(k * 13); this.glowR.setAlpha(0.34 * k); if (n !== this.shown) { this.bulbs.forEach((b, i) => { const on = i < n; if (on && this.shown >= 0 && i >= this.shown) this.h.snd('ca.bulb', 0.7, 1 + i * 0.06); b.setAlpha(on ? 1 : 0.16); }); this.shown = n; } }
  tick(dt: number): void { this.t += dt; if (this.light > 0.98) this.bulbs.forEach((b, i) => b.setAlpha(0.72 + 0.28 * Math.sin(this.t * 5 + i * 1.7))); }
  /** a tap on a figure: it answers in its own voice */
  poke(x: number, y: number): Seat | null { const q = this.seats.find((e) => Math.abs(e.pup.x - x) < 120 * this.s && Math.abs(e.pup.y - y) < 130 * this.s); if (q && q.hop === 0) { q.hop = 1; this.h.snd('ca.v.' + q.r.k, 1); } return q ?? null; }
}
