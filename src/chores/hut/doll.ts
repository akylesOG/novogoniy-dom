import Phaser from 'phaser';
import type { Mountain } from '../../mountain';
import type { Id } from './data';
import { ATLAS, bakeFaces, bakeGuest, CELL, FACE, K, LOOKS, MOODS, type Cell, type Mood } from './dollart';

type Img = Phaser.GameObjects.Image;
/** textures of a guest: painted on first use, freed with the mountain */
export function dollTex(scene: Phaser.Scene, M: Mountain, id: Id | 'cat'): string {
  const key = M.key('g.' + id); if (!scene.textures.exists(key)) { M.texture('g.' + id, bakeGuest(id)); const t = scene.textures.get(key); for (const k of Object.keys(CELL) as Cell[]) { const [x, y, w, h] = CELL[k]; t.add(k, 0, x * K, y * K, w * K, h * K); } void ATLAS; }
  const f = M.key('faces'); if (!scene.textures.exists(f)) { M.texture('faces', bakeFaces()); const t = scene.textures.get(f); MOODS.forEach((m, i) => { t.add(m, 0, i * FACE.w * K, 0, FACE.w * K, FACE.h * K); t.add('b.' + m, 0, i * FACE.w * K, FACE.h * K, FACE.w * K, FACE.h * K); }); }
  return key;
}
/** a head with a face, for books and cards */
export function portrait(scene: Phaser.Scene, M: Mountain, id: Id, x: number, y: number, s: number, mood: Mood = 'ok'): Phaser.GameObjects.Container {
  const key = dollTex(scene, M, id), L = LOOKS[id], im = (t: string, f: string, py: number, oy = 0.5) => scene.add.image(0, py, t, f).setScale(1 / K).setOrigin(0.5, oy); return scene.add.container(x, y, [im(key, 'head', 0, 58 / 112), im(M.key('faces'), (L.animal ? 'b.' : '') + mood, 0), im(key, 'over', 0, 16 / 40)]).setScale(s).setBlendMode(Phaser.BlendModes.NORMAL);
}

export type Pose = 'stand' | 'sit' | 'lie' | 'held' | 'push';
/**
 * A doll on strings. It hangs from the scruff of its neck (x, y); body, head, arms and legs are loose and swing after it.
 * The game only says which pose and where; everything between is springs.
 */
export class Doll {
  readonly box: Phaser.GameObjects.Container; private readonly in: Phaser.GameObjects.Container; private readonly headBox: Phaser.GameObjects.Container; readonly head: Img; private readonly face: Img; private readonly body: Img; private readonly arms: Img[]; private readonly legs: Img[]; private readonly thing?: Img; private readonly tail?: Img; private readonly cape: Img; private readonly snow: Img; private readonly scarf: Img;
  pose: Pose = 'stand'; mood: Mood = 'ok'; readonly z: number; readonly beast: boolean;
  /** neck */ x = 0; y = 0; vx = 0; vy = 0; private a = 0; private va = 0; private la = [0, 0, 0, 0, 0]; private lv = [0, 0, 0, 0, 0]; tx = 0; ty = 0; private want = 0; private fly = 0; private flyT = 1; private fx = 0; private fy = 0; private arc = 60; private done?: () => void; private squash = 0; private t = Math.random() * 9; private blinkT = 2; private stretch = 0; private hopT = 0;
  /** things the game sets every frame */ cover = false; joy = 0; ears = false; shiver = 0; fan = false; strum = false; walkIn = false; caked = 0; blue = 0; flip = 1; kick = 0; pull = 0; eat = 0;
  constructor(readonly scene: Phaser.Scene, M: Mountain, readonly id: Id | 'cat') {
    const L = LOOKS[id], key = dollTex(scene, M, id), I = (k: Cell, x = 0, y = 0) => { const [, , w, h, px, py] = CELL[k]; return scene.add.image(x, y, key, k).setOrigin(px / w, py / h).setScale(1 / K); }; this.z = (L.size ?? 1) * 1.13; this.beast = !!L.animal;
    const w = (L.wide ?? 1) * (this.beast ? 0.86 : 1); this.arms = [I('arm', -18 * w, 8), I('arm', 18 * w, 8)]; this.arms[0].setFlipX(true); this.legs = [I('leg', -9.5 * w, 46), I('leg', 9.5 * w, 46)]; this.legs[0].setFlipX(true); this.body = I('body'); this.head = I('head'); this.face = scene.add.image(0, -28, M.key('faces'), 'ok').setScale(1 / K); const over = I('over', 0, -28);
    this.cape = scene.add.image(0, 0, M.key('cape')).setScale(1 / K * w, 1 / K).setOrigin(0.5, 0.08).setVisible(false); this.snow = scene.add.image(0, -27, M.key('caked')).setScale(1 / K).setVisible(false); this.scarf = scene.add.image(0, 2, M.key('scarf')).setScale(1 / K).setOrigin(0.5, 0.25).setVisible(false);
    this.headBox = scene.add.container(0, 0, [this.head, this.face, over, this.snow]); if (L.thing) this.thing = I('thing', 0, 30); if (this.beast) this.tail = I('tail', 12, 48);
    this.in = scene.add.container(0, 0, [...(this.tail ? [this.tail] : []), ...this.legs, ...(this.beast ? [] : [this.arms[0], this.arms[1]]), this.body, ...(this.beast ? this.arms : []), ...(this.thing ? [this.thing] : []), this.cape, this.scarf, this.headBox]);
    this.box = scene.add.container(0, 0, [this.in]).setBlendMode(Phaser.BlendModes.NORMAL); this.in.setScale(this.z);
  }
  /** neck of this doll in a pose at a place: feet, seat or mattress at (x, y) */
  neck(p: Pose, x: number, y: number): [number, number] { return p === 'lie' ? [x - 45 * this.z * this.flip, y - 19 * this.z] : p === 'sit' ? [x, y - 47 * this.z] : p === 'held' ? [x, y] : [x, y - 71 * this.z]; }
  private angleOf(p: Pose): number { return p === 'lie' ? -90 * this.flip : p === 'push' ? 14 : 0; }
  /** jump there in an arc and settle into the pose */
  go(p: Pose, x: number, y: number, ms = 300, arc = 50, done?: () => void): void { this.pose = p; [this.tx, this.ty] = this.neck(p, x, y); this.want = this.angleOf(p); this.fx = this.x; this.fy = this.y; this.fly = 0; this.flyT = ms / 1000; this.arc = arc; this.done = done; }
  set(p: Pose, x: number, y: number): void { this.pose = p; [this.tx, this.ty] = this.neck(p, x, y); this.x = this.tx; this.y = this.ty; this.want = this.a = this.angleOf(p); this.fly = this.flyT = 1; this.done = undefined; }
  hold(): void { this.pose = 'held'; this.want = 0; this.fly = this.flyT = 1; this.done = undefined; this.va += (Math.random() < 0.5 ? -1 : 1) * 160; }
  get flying(): boolean { return this.fly < this.flyT; }
  get angle(): number { return this.a; }
  hop(): void { this.hopT = 1; }
  land(k = 1): void { this.squash = Math.max(this.squash, k); for (let i = 0; i < 5; i++) this.lv[i] += (Math.random() - 0.5) * 420 * k; }
  poke(): void { this.squash = 0.8; this.va += (Math.random() - 0.5) * 120; this.lv[4] += 260 * (Math.random() < 0.5 ? -1 : 1); }

  update(dt: number): void {
    this.t += dt; const t = this.t, held = this.pose === 'held', lie = this.pose === 'lie', sit = this.pose === 'sit', px = this.x, py = this.y;
    if (this.flying) { this.fly = Math.min(this.flyT, this.fly + dt); const k = this.fly / this.flyT, e = k * k * (3 - 2 * k); this.x = this.fx + (this.tx - this.fx) * e; this.y = this.fy + (this.ty - this.fy) * e - Math.sin(k * Math.PI) * this.arc; if (k >= 1) { this.land(); const d = this.done; this.done = undefined; d?.(); } }
    else if (held) { const q = Math.min(1, dt * 19); this.x += (this.tx - this.x) * q; this.y += (this.ty - this.y) * q; }
    const ivx = dt > 0 ? (this.x - px) / dt : 0, ax = dt > 0 ? (ivx - this.vx) / dt : 0; this.vx = ivx; this.vy = dt > 0 ? (this.y - py) / dt : 0;
    // body: a pendulum when held, a stiff spring otherwise. Small steps keep the springs calm on slow phones
    const n = Math.max(1, Math.ceil(dt / 0.012)), h = dt / n, axx = Phaser.Math.Clamp(ax, -9000, 9000);
    for (let i = 0; i < n; i++) {
      const kk = held ? 46 : 210, cc = held ? 2.6 : 17; this.va += (-(this.a - this.want) * kk - this.va * cc + (held ? axx * 0.16 : this.flying ? -ivx * 0.5 : 0)) * h; this.a += this.va * h; if (held) { this.a = Phaser.Math.Clamp(this.a, -115, 115); }
      const drag = held || this.flying ? -this.va * 5.4 + axx * 0.05 : -this.va * 1.6; for (let j = 0; j < 5; j++) { const g = this.limb(j, held, lie, sit, t); this.lv[j] += (-(this.la[j] - g) * (j === 4 ? 150 : 95) - this.lv[j] * (j === 4 ? 9 : 5.5) + drag * (j === 4 ? 0.6 : j < 2 ? 1.5 : 1.15)) * h; this.la[j] = Phaser.Math.Clamp(this.la[j] + this.lv[j] * h, -165, 165); }
    }
    this.squash *= Math.exp(-dt * 7); this.stretch += (this.pull - this.stretch) * Math.min(1, dt * 22); if (this.hopT > 0) this.hopT = Math.max(0, this.hopT - dt * 2.6);
    const br = Math.sin(t * (lie ? 1.7 : 2.5)), sq = this.squash * Math.sin(this.squash * 9) * 0.22, sh = this.shiver ? Math.sin(t * 52) * 1.3 * this.shiver : 0, up = (this.joy > 0 ? Math.abs(Math.sin(t * 8)) * 13 : 0) + Math.sin(this.hopT * Math.PI) * 16; if (this.joy > 0) this.joy -= dt; if (this.eat > 0) this.eat -= dt;
    this.box.setPosition(this.x + sh, this.y - up); this.in.setAngle(this.a).setScale(this.z * (1 + sq - this.stretch * 0.12), this.z * (1 - sq + br * 0.012 + this.stretch * 0.42));
    // limbs
    this.arms.forEach((m, i) => m.setAngle(this.la[i]).setVisible(!lie || this.flying || this.beast)); this.legs.forEach((m, i) => { m.setAngle(this.la[2 + i]); m.scaleY = (sit ? 0.74 : 1) / K; });
    this.headBox.setAngle(this.la[4] - (lie ? this.a * 0.34 : held ? this.a * 0.25 : 0)); this.headBox.y = lie ? 2 : br * 0.5; if (this.tail) this.tail.setAngle(Math.sin(t * (this.id === 'dog' ? (this.mood === 'happy' ? 14 : 6) : 1.8)) * (this.id === 'cat' ? 9 : 16) + (held ? 40 : 0));
    if (this.thing) { this.thing.setVisible(!lie || this.id === 'olya').setPosition(this.id === 'moroz' ? 32 : this.id === 'makar' ? 6 : 0, this.id === 'makar' ? -8 : this.id === 'moroz' ? 26 : 30 + br * 0.6).setAngle(this.strum ? Math.sin(t * 5) * 3 : this.id === 'olya' ? Math.sin(t * 2) * 6 : 0); }
    // face
    this.blinkT -= dt; if (this.blinkT < -0.12) this.blinkT = 1.8 + Math.random() * 3.6; const m = held && this.mood !== 'happy' && this.mood !== 'snore' ? (Math.abs(this.va) > 90 ? 'whoa' : this.mood === 'sleep' ? 'ok' : this.mood) : this.mood; const f = this.blinkT < 0 && (m === 'ok' || m === 'grump' || m === 'cold') ? 'sleep' : this.eat > 0 && Math.sin(t * 16) > 0 ? 'sing' : m; if (this.face.frame.name !== (this.beast ? 'b.' : '') + f) this.face.setFrame((this.beast ? 'b.' : '') + f);
    this.cape.setVisible(this.cover); this.snow.setVisible(this.caked > 0.05).setAlpha(Math.min(1, this.caked * 1.4)); this.scarf.setAngle(this.la[4] * 0.3);
    const b = this.blue, c = b > 0.02 ? Phaser.Display.Color.GetColor(255 - 50 * b, 255 - 22 * b, 255) : 0xffffff; if (c !== this.lastTint) { this.lastTint = c; for (const i of [this.body, ...this.arms, ...this.legs]) i.setTint(c); }
  }
  private lastTint = 0xffffff;
  /** where a limb wants to be: 0, 1 arms · 2, 3 legs · 4 head */
  private limb(j: number, held: boolean, lie: boolean, sit: boolean, t: number): number {
    const s = j % 2 ? -1 : 1; if (j === 4) return this.ears ? Math.sin(t * 7) * 5 : this.strum ? Math.sin(t * 5) * 7 : this.eat > 0 ? Math.sin(t * 16) * 6 : 0;
    if (held) return j < 2 ? s * (26 + Math.sin(t * 9 + j * 2) * 14 * this.kick) - this.a * 0.35 : Math.sin(t * 13 + j * Math.PI) * 34 * this.kick - this.a * 0.2;
    if (this.flying) return s * (j < 2 ? 95 : 28); if (j < 2) { if (this.beast) return sit ? 0 : lie ? 12 * s : 0; if (this.joy > 0) return s * 150; if (this.ears) return s * 158; if (this.pose === 'push') return -95; if (this.shiver) return s * -34 + Math.sin(t * 40) * 4; if (this.fan) return j ? -110 + Math.sin(t * 17) * 22 : 16; if (this.id === 'gosha' && !lie) return j ? 30 + (this.strum ? Math.sin(t * 15) * 20 : 0) : -52; if (['olya', 'granny', 'lev', 'semyon', 'pasha', 'zina'].includes(this.id) && !lie) return s * -38 + (this.id === 'granny' ? Math.sin(t * 11 + j * 3) * 9 : 0); if (this.id === 'makar' && !lie && j) return -128; if (this.id === 'moroz' && !lie && j) return -42; return s * 13; }
    if (sit) return s * (this.beast ? 30 : 17) + (this.mood === 'happy' ? Math.sin(t * 5 + j * 3) * 12 : 0); return this.walkIn ? Math.sin(t * 15 + j * Math.PI) * 26 : lie ? s * 3 : s * 4;
  }
  tieScarf(tint: number): void { this.scarf.setVisible(true).setTint(tint); }
  destroy(): void { this.box.destroy(); }
}
