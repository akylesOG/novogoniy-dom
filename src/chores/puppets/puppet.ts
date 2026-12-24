import Phaser from 'phaser';
import { ARM, FACES, HEAD, Q, ROBE, T, THINGS, type Art } from './art';
import { say as voice } from './sfx';
import { ACTS, BUILD, Body, REST, cl, type Mood, type Pose, type Who } from './sim';

type Img = Phaser.GameObjects.Image; type Rope = Phaser.GameObjects.Rope;
const N = Phaser.BlendModes.NORMAL;
export interface Worn { k: string; im: Img; a: number; v: number }
const EYES: Record<Mood, 'open' | 'happy' | 'shut' | 'cross'> = { smile: 'open', laugh: 'happy', o: 'open', flat: 'open', sad: 'open', grit: 'open', chew: 'open', dizzy: 'cross', shy: 'open', sleep: 'shut', proud: 'open' };
const LID: Partial<Record<Mood, number>> = { flat: 0.42, proud: 0.5, shy: 0.32, sad: 0.25 }, BROW: Record<Mood, [number, number]> = { smile: [0, 0], laugh: [-0.1, -6], o: [-0.24, -9], flat: [0, 1], sad: [-0.42, -3], grit: [0.46, 5], chew: [0.05, -1], dizzy: [-0.3, -4], shy: [-0.25, -5], sleep: [-0.05, 2], proud: [0.12, -7] };

/** A puppet on the screen: soft strips (robe, sleeves, tail, the puppeteer's own arm) over the physics of sim.ts, and a face that shows what the movement means. */
export class Puppet {
  body: Body; c: Phaser.GameObjects.Container; mood: Mood = 'smile'; moodT = 0; base: Mood = 'smile'; private sleeve: Rope; private robe: Rope; private aL?: Rope; private aR?: Rope; private tail?: Rope; private head: Phaser.GameObjects.Container; private eye: Img[]; private pup: Img[]; private lid: Img[]; private brow: Img[]; private mouth: Img; private skull: Img; nose?: Img; worn: Worn[] = []; held: { k: string; im: Img } | null = null; private grip = 0; private gv = 0; private blink = 1; private side = 1; private t = Math.random() * 9;
  /** NPC life */
  act: string | null = null; actT = 0; home = 0; y = 0; follow = 13; on = true; lurk = false; hid = false; mirror = -1; air = 0; size = 1; private sz = 1; onAct?: () => void; look: [number, number] = [360, 900]; ghost = 0; limpK = 0; private halo?: Img;
  constructor(private s: Phaser.Scene, public art: Art, public who: Who, x: number, y: number, depth: number) {
    const z = art.g.z, F = FACES[who]; this.body = new Body(BUILD[who], z, x, y); this.home = x; this.y = y; const rope = (k: string, n: number): Rope => s.add.rope(0, 0, T(k), undefined, Array.from({ length: n }, (_, i) => ({ x: 0, y: i * 10 })), false).setScale(z / Q);
    this.sleeve = rope('sleeve', 2); this.robe = rope('robe.' + who, 6); if (who !== 'H') { this.aL = rope('arm.' + who, 5); this.aR = rope('arm.' + who, 5); } const b = BUILD[who]; if (b.tail) this.tail = rope('tail.' + who, b.tail.n); const im = (k: string, X: number, Y: number): Img => s.add.image(X, Y, T(k)).setScale(1 / Q);
    this.skull = im('head.' + who, 0, 0).setOrigin(HEAD.x / HEAD.w, HEAD.y / HEAD.h); const [e0, e1, ey] = F.eyes; this.eye = [im('eye', e0, ey), im('eye', e1, ey)]; this.pup = [im(who === 'G' ? 'pupg' : 'pup', e0, ey), im(who === 'G' ? 'pupg' : 'pup', e1, ey)]; this.lid = [im('lid', e0, ey - 13 * F.r), im('lid', e1, ey - 13 * F.r)].map((q) => q.setOrigin(0.5, 0.1).setTint(F.skin)); this.brow = [im('brow', e0 - 1, ey - 24 * F.r), im('brow', e1 + 1, ey - 24 * F.r).setFlipX(true)].map((q) => q.setTint(F.brow)); this.mouth = im('mouth.smile', F.mouth[0], F.mouth[1]).setScale(F.mouth[2] / Q); if (F.nose) { this.nose = im('th.carrot', F.nose[0], F.nose[1]).setOrigin(THINGS.carrot.x / THINGS.carrot.w, 0.5); }
    const snout = who === 'P' ? [im('nose', 0, 0).setOrigin(14 / 80, 85 / 60)] : []; this.head = s.add.container(0, 0, [this.skull, ...this.eye, ...this.pup, ...this.lid, ...this.brow, this.mouth, ...snout, ...(this.nose ? [this.nose] : [])]).setBlendMode(N); if (who === 'H') [...this.eye, ...this.pup, ...this.lid, ...this.brow, this.mouth].forEach((q) => q.setVisible(false));
    const order: Phaser.GameObjects.GameObject[] = [this.sleeve]; if (this.tail && who !== 'X') order.push(this.tail); if (this.aL) order.push(this.aL); order.push(this.robe, this.head); if (this.tail && who === 'X') order.push(this.tail); if (this.aR) order.push(this.aR); this.c = s.add.container(0, 0, order).setDepth(depth).setBlendMode(N); if (F.hat) this.wear(F.hat); this.draw(0.016);
  }
  get x(): number { return this.body.hx; }
  get out(): boolean { return this.body.ny > this.art.g.edge + 10; }
  topOf(): [number, number] { return this.body.headAt(0, FACES[this.who].hatY - 20 - this.worn.filter((w) => w.k !== 'beard').length * 34); }
  // ── acting
  play(name: string): number { const a = ACTS[name]; if (!a) return 0; this.act = name; this.actT = 0; if (a.voice) voice(this.who, a.voice, this.who === 'P' ? 0.7 : 0.8); if (name === 'whack') this.body.whack(); return a.d; }
  feel(m: Mood, sec = 0.9): void { this.mood = m; this.moodT = sec; }
  // ── things on the head and in the hand
  wear(k: string): void { const t = THINGS[k]; if (!t) return; const im = this.s.add.image(0, 0, T('th.' + k)).setOrigin(t.x / t.w, t.y / t.h).setScale(1 / Q); this.head.add(im); this.worn.push({ k, im, a: 0, v: 3 }); }
  /** the topmost thing leaves the head */
  doff(k?: string): string | null { let i = this.worn.length - 1; if (k) i = this.worn.findIndex((w) => w.k === k); const w = this.worn[i]; if (!w) return null; this.worn.splice(i, 1); w.im.destroy(); return w.k; }
  take(k: string): void { this.drop(); const t = THINGS[k]; if (!t) return; const im = this.s.add.image(0, 0, T('th.' + k)).setOrigin(t.x / t.w, t.y / t.h); this.c.add(im); this.held = { k, im }; this.gv = 9; }
  doffAll(): void { while (this.worn.length) this.doff(); const f = FACES[this.who].hat; if (f) this.wear(f); }
  drop(): string | null { const h = this.held; if (!h) return null; h.im.destroy(); this.held = null; return h.k; }
  setNose(k: string | null): void { if (!this.nose) return; if (!k) { this.nose.setVisible(false); return; } const t = THINGS[k] ?? THINGS.carrot, c = k === 'carrot'; this.nose.setTexture(T('th.' + (THINGS[k] ? k : 'carrot'))).setVisible(true).setOrigin(c ? t.x / t.w : 0.5, 0.5).setScale((c ? 1 : 0.62) / Q); }
  shine(): void { this.halo ??= this.s.add.image(0, 0, 'glow').setTint(0xffc84a).setBlendMode(Phaser.BlendModes.ADD); this.c.addAt(this.halo, 0); }
  // ── every frame
  /** NPC: wants (home, y) plus its act. The player passes a target and a tighter follow. */
  update(dt: number, tx?: number, ty?: number): void {
    this.t += dt; let p: Pose = REST; if (this.act) { const a = ACTS[this.act]; this.actT += dt; if (this.actT >= a.d) { this.act = null; const f = this.onAct; this.onAct = undefined; f?.(); } else { p = { ...REST, ...a.f(this.actT, this.actT / a.d) }; if (a.mood) this.feel(a.mood, 0.2); } }
    const g = this.art.g, me = tx !== undefined, H = this.who; this.sz += (this.size - this.sz) * (1 - Math.exp(-3.4 * dt)); this.body.z = g.z * this.sz; if (!me && !this.act) { const w = H === 'X' ? 3.1 : H === 'C' ? 0.8 : 1.5, q = this.t * w * 2; p = { ...REST, dy: Math.sin(q) * (H === 'C' ? 1.5 : 4), lean: 0.035 * Math.sin(q * 0.6), head: 0.05 * Math.sin(q * 0.43), arms: 0.08 * Math.sin(q * 0.8) }; }
    if (this.limpK > 0) p = { ...p, limp: 1 }; const X = tx ?? this.home, Y = ty ?? (this.hid ? g.edge + 300 * this.body.z : this.y) - this.air; this.body.step(dt, X, Y, me ? 24 : this.hid ? 11 : this.follow, p, g.edge); this.moodT -= dt; if (this.moodT <= 0) this.mood = this.base; this.draw(dt);
  }
  private strip(r: Rope, pts: number[]): void { const k = r.scaleX, q = r.points as { x: number; y: number }[]; for (let i = 0; i < q.length; i++) { q[i].x = pts[i * 2] / k; q[i].y = pts[i * 2 + 1] / k; } r.setDirty(); }
  private buf: number[] = [];
  private draw(dt: number): void {
    const b = this.body, z = b.z, k = z / Q, g = this.art.g, P = this.buf, F = FACES[this.who]; for (const r of [this.robe, this.sleeve, this.aL, this.aR, this.tail]) r?.setScale(k);
    // robe: from the neck through the wrist, hem below it
    const wx = b.hx, wy = b.hy, lx = b.nx - wx, ly = b.ny - wy, len = b.b.len * z, mx = wx + lx * 0.22, my = wy + ly * 0.55; P.length = 0; for (let i = 0; i < 5; i++) { const t = 1 - i / 4, u = 1 - t; P.push(u * u * wx + 2 * u * t * mx + t * t * b.nx, u * u * wy + 2 * u * t * my + t * t * (b.ny - 8 * z)); } const hem = (ROBE.h - 150) * z * (1 + b.sq), sway = cl(-b.vx * 0.022, -26, 26); P.push(wx + sway, wy + hem); this.strip(this.robe, P); void len;
    const deep = Math.max(wy + hem + 40, g.edge + 190); P.length = 0; P.push(wx + sway * 0.5, wy + hem - 34 * z, wx + (360 - wx) * 0.05, deep + 60); this.strip(this.sleeve, P); this.sleeve.setVisible(wy + hem < g.edge + 60);
    for (const s of [-1, 1]) { const r = s < 0 ? this.aL : this.aR, A = s < 0 ? b.L : b.R; if (!r) continue; let [x, y] = b.shoulder(s); P.length = 0; const n = 5, seg = (ARM.h * z) / (n - 1); P.push(x, y); for (let i = 1; i < n; i++) { const a = A.a + (A.b - A.a) * ((i - 0.5) / (n - 1)) * 1.6; x += s * Math.sin(a) * seg; y += Math.cos(a) * seg; P.push(x, y); } this.strip(r, P); if (s === (b.face < 0 ? -1 : 1) && this.held) { const h = this.held.im, w = b.swing, to = w > 0 ? (w < 0.1 ? -1.1 : 1.55) : 0.32; this.gv += ((to - this.grip) * (w > 0 ? 900 : 150) - this.gv * (w > 0 ? 34 : 9)) * Math.min(dt, 0.016); this.grip = cl(this.grip + this.gv * Math.min(dt, 0.016), -2, 2.4); h.setPosition(P[P.length - 2] - s * Math.sin(A.b) * 16 * z, P[P.length - 1] - Math.cos(A.b) * 16 * z).setScale(k * s, k).setRotation(s * this.grip + b.lean * 0.4); } }
    const f = b.face < 0 ? -1 : 1; if (f !== this.side && this.aL && this.aR) { this.side = f; const L = this.c.getIndex(this.aL), R = this.c.getIndex(this.aR); this.c.moveTo(f > 0 ? this.aL : this.aR, Math.min(L, R)); this.c.moveTo(f > 0 ? this.aR : this.aL, Math.max(L, R)); }
    if (this.tail) { P.length = 0; for (const q of b.tail) P.push(q.x, q.y); this.strip(this.tail, P); }
    const sx = Math.sign(b.face || 1) * Math.max(0.3, Math.abs(b.face)); this.head.setPosition(b.nx, b.ny).setRotation(b.ha).setScale(sx * z * (1 - b.sq * 0.6), z * (1 + b.sq)); if (this.halo) this.halo.setPosition(b.nx, b.ny - 40 * z).setDisplaySize(420 * z, 420 * z).setAlpha(0.55 + 0.2 * Math.sin(this.t * 6));
    if (this.who !== 'H') {
      this.blink -= dt; if (this.blink < -0.11) this.blink = 1.2 + Math.random() * 3; let e = EYES[this.mood]; if (e === 'open' && this.blink < 0) e = 'shut'; const open = e === 'open', [ex, ey] = b.headAt((F.eyes[0] + F.eyes[1]) / 2, F.eyes[2]), dx = this.look[0] - ex, dy = this.look[1] - ey, d = Math.hypot(dx, dy) || 1, R = 5.2 * F.r, ca = Math.cos(-b.ha), sa = Math.sin(-b.ha), ux = ((dx * ca - dy * sa) / d) * Math.sign(sx), uy = (dx * sa + dy * ca) / d, wide = this.mood === 'o' ? 1.16 : 1, lid = LID[this.mood] ?? 0;
      for (let i = 0; i < 2; i++) { const X = F.eyes[i], Y = F.eyes[2]; this.eye[i].setTexture(T(open ? 'eye' : e)).setScale((F.r * wide) / Q); this.pup[i].setVisible(open).setPosition(X + ux * R, Y + uy * R * 1.1).setScale((F.r * (this.mood === 'o' ? 0.82 : 1.05)) / Q); this.lid[i].setVisible(open && lid > 0).setScale(F.r / Q, (F.r * lid * 1.9) / Q); const [ba, by] = BROW[this.mood]; this.brow[i].setRotation((i ? -1 : 1) * ba).setY(Y - 24 * F.r + by); }
      const talk = this.act === 'talk' || this.ghost > 0; if (this.ghost > 0) this.ghost -= dt; const m = talk ? (Math.sin(this.t * 27) > -0.1 ? 'o' : 'smile') : this.mood; this.mouth.setTexture(T('mouth.' + m)).setScale(F.mouth[2] / Q, (F.mouth[2] / Q) * (this.mood === 'chew' ? 1 + 0.45 * Math.sin(this.t * 22) : 1));
    }
    let hy = F.hatY; const base = F.hatS ?? 1; for (const w of this.worn) { w.v += ((-b.hav * 0.055 - w.a) * 190 - w.v * 8) * Math.min(dt, 0.016); w.a = cl(w.a + w.v * Math.min(dt, 0.016), -0.6, 0.6); if (w.k === 'beard') { w.im.setPosition(F.beard[0], F.beard[1]).setRotation(w.a * 0.8); continue; } const big = w.k === 'fir' || w.k === 'bald'; w.im.setPosition(w.a * 12, hy + (big ? 30 : 0)).setRotation(w.a).setScale((w.k === F.hat ? base : Math.max(0.86, base * 0.95)) / Q); hy -= (big ? THINGS[w.k].y - 60 : THINGS[w.k].y * 0.56) * base; }
  }
  destroy(): void { this.c.destroy(true); }
}
