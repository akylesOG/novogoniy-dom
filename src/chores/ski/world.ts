import Phaser from 'phaser';
import { H, W } from '../../core/style';
import { lowEnd } from '../../core/device';
import { mix } from '../../forest';
import { addBeams, addFog, addForestSnow, addSnowSparkle } from '../../forest/backdrop';
import { hash01 } from '../../world/rng';
import { bakeWorld, LOW_H, TRACK_H, TRACK_UP, TRACK_W, type Baker, type WorldArt } from './art';
import type { Course, RouteId } from './course';

const CH = 512, STEP = 16, N = CH / STEP + 1;
type C = Phaser.GameObjects.Container;
/** ribbon of ground hung on the terrain: vertical extrusion, so neighbouring chunks meet without a seam */
class Strip { ropes: { r: Phaser.GameObjects.Rope; i: number }[] = [];
  constructor(scene: Phaser.Scene, box: C, tex: string, private top: (x: number) => number, private h: number, n = 4) {
    for (let k = 0; k < n; k++) { const r = scene.add.rope(0, 0, tex, undefined, N as unknown as Phaser.Types.Math.Vector2Like[], true); (r as unknown as { updateVertices(): void }).updateVertices = function (this: Phaser.GameObjects.Rope) { this.dirty = false; }; r.setVisible(false); box.add(r); this.ropes.push({ r, i: NaN }); }
  }
  invalidate(from: number): void { for (const q of this.ropes) if ((q.i + 1) * CH >= from) q.i = NaN; }
  update(x0: number, x1: number): void {
    const a = Math.floor(x0 / CH), b = Math.floor(x1 / CH), n = this.ropes.length;
    for (let i = a; i <= b; i++) {
      const q = this.ropes[((i % n) + n) % n]; if (q.i === i) continue; q.i = i; q.r.setVisible(true); const fr = q.r.frame, v = q.r.vertices, uv = q.r.uv, u0 = (((i % 2) + 2) % 2) * (CH / TRACK_W);
      q.r.x = i * CH; for (let k = 0; k < N; k++) { const x = i * CH + k * STEP, y = this.top(x), j = k * 4; v[j] = v[j + 2] = k * STEP; v[j + 1] = y; v[j + 3] = y + this.h; uv[j] = uv[j + 2] = u0 + (k * STEP) / TRACK_W; uv[j + 1] = fr.v0; uv[j + 3] = fr.v1; } q.r.dirty = false;
    }
  }
}

/** Sky, parallax ranks, terrain, near trees and foreground. Everything is recycled; nothing is created while skiing. */
export class World {
  readonly art: WorldArt;
  /** world-space layers, back to front */
  readonly back: C; readonly actors: C; readonly front: C; private ground: C; private all: C[];
  private strips: { a: Phaser.GameObjects.Image; b: Phaser.GameObjects.Image }[] = []; private ribbons: Strip[]; private trees: { im: Phaser.GameObjects.Image; i: number }[] = []; private fg: { im: Phaser.GameObjects.Image; i: number }[] = [];
  private slow = 0; private S: number; dark?: Phaser.GameObjects.Image; private beam?: Phaser.GameObjects.Image; private aur: Phaser.GameObjects.Image[] = []; private auroraT = -1; haze: Phaser.GameObjects.Image;
  clear: { x: number; w: number }[] = [];
  /** the near bushes step aside while aiming */ fgFade = 1;
  z = 1; sx = 0; sy = 0;

  constructor(scene: Phaser.Scene, readonly b: Baker, private course: Course, route: RouteId, seed: number) {
    const A = (this.art = bakeWorld(b, route, seed)), P = b.P, s = scene;
    s.add.image(0, 0, 'ski.sky').setOrigin(0).setDisplaySize(W, H * 0.72).setDepth(-1000);
    s.add.rectangle(0, H * 0.5, W, H * 0.5, mix(P.snow, P.haze, 0.4)).setOrigin(0).setDepth(-999);
    A.strips.forEach((q, i) => { const mk = () => s.add.image(0, 0, q.key).setOrigin(0).setScale(1 / q.k).setDepth(-900 + i * 100); this.strips.push({ a: mk(), b: mk() }); });
    addBeams(s, P, { x: A.orb.x * W, y: A.orb.y * H }, H * 0.55, route === 'ridge' ? 0.5 : 1); addFog(s, P, H * 0.53, route === 'ridge' ? 1.5 : 1);
    const box = (d: number) => s.add.container(0, 0).setDepth(d).setBlendMode(Phaser.BlendModes.NORMAL), c = course;
    const hillBox = box(9); this.back = box(10); this.ground = box(20); this.actors = box(30); this.front = box(40); this.all = [hillBox, this.back, this.ground, this.actors, this.front];
    this.ribbons = [new Strip(s, hillBox, 'ski.hill', (x) => c.base(x) - 122 + Math.sin(x / 420) * 20 + Math.sin(x / 173) * 7, 250), new Strip(s, this.ground, 'ski.track', (x) => c.y(x) - TRACK_UP, TRACK_H), new Strip(s, this.ground, 'ski.low', (x) => c.base(x) + 62, LOW_H)];
    this.S = route === 'birch' ? 215 : route === 'evening' ? 235 : 330; for (let i = 0; i < Math.ceil(1700 / this.S) + 1; i++) { const im = s.add.image(0, 0, A.trees[0].key); this.back.add(im); this.trees.push({ im, i: NaN }); }
    for (let i = 0; i < 3; i++) this.fg.push({ im: s.add.image(0, 0, 'ski.fg0').setDepth(60), i: NaN });
    addForestSnow(s, route === 'birch' ? 0.35 : route === 'ridge' ? 1.6 : 0.9); addSnowSparkle(s, P, H * 0.62);
    this.haze = s.add.image(W / 2, H / 2, 'px').setDisplaySize(W, H).setTint(mix(P.haze, P.snowLit, 0.45)).setAlpha(0).setDepth(70);
    if (route === 'evening') {
      this.dark = s.add.image(0, 0, 'ski.dark').setOrigin(0.4, 0.5).setScale(5.4).setDepth(80); this.beam = s.add.image(0, 0, 'ski.beam').setOrigin(0, 0.5).setScale(2.7, 2.7).setDepth(81).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.34);
      this.aur = [0, 1, 2].map((i) => s.add.image(W * (0.3 + i * 0.24), H * (0.12 + i * 0.07), 'ski.aurora').setDisplaySize(1300, 420).setAngle(-9 + i * 8).setBlendMode(Phaser.BlendModes.ADD).setDepth(83).setAlpha(0));
    }
  }
  aurora(): void { this.auroraT = 0; }
  relay(from: number): void { this.ribbons.forEach((r) => r.invalidate(from)); this.trees.forEach((t) => (t.i = NaN)); }
  toScreen(x: number, y: number): [number, number] { return [this.sx + x * this.z, this.sy + y * this.z]; }

  /** camera: world point (x, y) sits at screen (ax, ay), zoom z */
  update(x: number, y: number, ax: number, ay: number, z: number, dt: number): void {
    this.z = z; this.sx = ax - x * z; this.sy = ay - y * z; for (const c of this.all) c.setPosition(this.sx, this.sy).setScale(z);
    const x0 = x - ax / z - 30, x1 = x + (W - ax) / z + 30; this.ribbons.forEach((r) => r.update(x0, x1));
    this.slow += (y - this.slow) * (1 - Math.exp(-dt / 2.2)); const dy = Phaser.Math.Clamp(y - this.slow, -420, 420);
    this.art.strips.forEach((q, i) => { const o = (((x * q.f) % q.w) + q.w) % q.w, yy = H * 0.5 - q.base - dy * q.vy * 0.9 + (ay - H * 0.6) * 0.4 * (i + 1) * 0.33, s = this.strips[i]; s.a.setPosition(-o, yy); s.b.setPosition(-o + q.w - 0.5, yy); });
    const S = this.S, a = Math.floor((x0 - 330) / S), n = this.trees.length;
    for (let i = a; i < a + n; i++) {
      const t = this.trees[((i % n) + n) % n]; if (t.i === i) continue; t.i = i; const h = (k: number) => hash01(i * 7 + this.course.seed, k), tx = i * S + (h(1) - 0.5) * S * 0.8, A = this.art; let w = h(2) * A.weights.reduce((p, q) => p + q, 0), j = 0; while (j < A.weights.length - 1 && (w -= A.weights[j]) > 0) j++;
      const T = A.trees[j]; t.im.setVisible(!this.clear.some((q) => Math.abs(q.x - tx) < q.w) && h(6) > 0.1).setTexture(T.key).setOrigin(T.cx, T.base).setScale(T.sc * (0.82 + h(3) * 0.34)).setFlipX(h(4) < 0.35).setPosition(tx, this.course.base(tx) - 58 - h(5) * 40);
    }
    // foreground sweeps past the lens
    const F = 1.55, fx = x * F, G = 1150, b = Math.floor((fx - 500) / G);
    for (let i = b; i < b + 3; i++) { const f = this.fg[((i % 3) + 3) % 3], h = (k: number) => hash01(i * 13 + 5, k); if (f.i !== i) { f.i = i; const lens = h(1) < 0.24 && i > 1; f.im.setTexture(lens ? 'ski.lens' : `ski.fg${Math.floor(h(2) * 3)}`).setOrigin(0.5, lens ? 0 : 1).setScale(lens ? 1.1 : 1.5 + h(3) * 0.5, lens ? H / 512 : 1.5 + h(3) * 0.4); (f.im as unknown as { lens: boolean }).lens = lens; } f.im.setAlpha(((f.im as unknown as { lens: boolean }).lens ? 0.82 : 1) * this.fgFade); const X = i * G + h(4) * 500 - fx + ax; f.im.setPosition(X, (f.im as unknown as { lens: boolean }).lens ? 0 : H + 74 - Phaser.Math.Clamp(dy * 0.12, -30, 30)); }
    if (this.auroraT >= 0) { this.auroraT += dt; const k = Math.min(1, this.auroraT / 2.5) * Math.min(1, Math.max(0, (24 - this.auroraT) / 4)); this.aur.forEach((q, i) => { q.setAlpha(k * (0.62 + 0.28 * Math.sin(this.auroraT * 0.9 + i * 2))); q.x = W * (0.3 + i * 0.24) + Math.sin(this.auroraT * 0.35 + i) * 60; q.scaleY = 2.1 + Math.sin(this.auroraT * 0.6 + i * 1.7) * 0.35; }); if (this.auroraT > 24) this.auroraT = -1; }
  }
  lamp(x: number, y: number, a: number): void { this.dark?.setPosition(x, y).setRotation(a); this.beam?.setPosition(x, y).setRotation(a + 0.1); }
  readonly weak = lowEnd;
}
