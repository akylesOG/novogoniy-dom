import Phaser from 'phaser';
import { lowEnd } from '../../core/device';
import { H, W } from '../../core/style';
import type { ForestPalette } from '../../forest';
import type { Art } from './art';
import type { Route } from './route';

/**
 * The pseudo-3D forest: camera behind and slightly above, trail bending and rolling into depth.
 * Ground = Mesh2D bands (far → near); everything else = sprites with depth −s, so a crest hides what stands behind it.
 * Fog sheets lie between the bands: distance dissolves without touching a single tint.
 */
export const FAR = 112, KID_Z = 5.2;
const F = Math.min(660, H * 0.425), CAM_H = 3.55, HOR = Math.round(H * (H < 1300 ? 0.36 : 0.37)), TILE = 18, N = 58, STEP = 2;
const EDGE = [1.25, 6, 13, 25, 44, 72, FAR], FOG = [0, 0, 0.1, 0.17, 0.24, 0.3];
export interface P3 { x: number; y: number; k: number; z: number }
interface Band { field: Phaser.GameObjects.Mesh2D; trail: Phaser.GameObjects.Mesh2D; trail2: Phaser.GameObjects.Mesh2D; fog?: Phaser.GameObjects.Image; a: number; b: number }
interface Tree { im: Phaser.GameObjects.Image; s: number; x: number; h: number; base: number }
const tri = (v: number) => { v = Math.abs(v) % 2; return v > 1 ? 2 - v : v; };
const hash = (a: number, b: number) => { let h = (a * 374761393 + b * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

const orderCache = new Map<number, number[]>();
/** quads of `cols`+1 vertices, two rows each, already paired for the quad batch */
function order(rows: number, cols: number): number[] {
  const key = rows * 100 + cols; let o = orderCache.get(key); if (o) return o; o = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const a = r * (cols + 1) * 2 + c, b = a + 1, d = a + cols + 1, e = d + 1; o.push(a, b, d, 0, b, d, e, 0); }
  orderCache.set(key, o); return o;
}

export class View {
  camS = 0; camX = 0; camY = 0; private hx = new Float32Array(N + 1); private bands: Band[] = []; private trees: Tree[] = []; private free: Phaser.GameObjects.Image[] = []; private slot = -1;
  private cols: number[]; private tcols: number[]; private strips: { im: Phaser.GameObjects.Image[]; w: number; f: number; dy: number }[] = []; private yaw = 0; private flakes: { im: Phaser.GameObjects.Image; x: number; y: number; z: number }[] = []; readonly orb: { x: number; y: number };
  wind = 0; private lastS = 0; private farY = HOR;
  constructor(private scene: Phaser.Scene, readonly route: Route, private art: Art, readonly P: ForestPalette, private seed: number) {
    const river = route.o.region === 'river', add = scene.add;
    this.cols = [-34, -20, -15, -10, -7, -5, -3.6, -2, 0, 2, 3.6, 5, 7, 10, 15, 20, 34]; this.tcols = river ? [-8.8, -6, -3.6, -1.8, 0, 1.8, 3.6, 6, 8.8] : [-4, -2.7, -1.3, 0, 1.3, 2.7, 4];
    add.image(0, 0, art.key('sky')).setOrigin(0).setDisplaySize(W, H * 0.62).setDepth(-1e6); this.orb = { x: art.orb.x * W, y: art.orb.y * H * 0.62 };
    for (const q of art.strips) this.strips.push({ im: [0, 1].map(() => add.image(0, 0, art.key(q.name)).setOrigin(0, q.base).setScale(1 / q.k).setDepth(-9e5 + this.strips.length)), w: q.w, f: q.f, dy: q.dy });
    for (let i = EDGE.length - 2; i >= 0; i--) {
      const mk = (tex: string) => { const m = add.mesh2d(0, 0, art.key(tex), [], []); m.useOrderedIndices = true; m.indicesOrdered = []; return m; };
      const b: Band = { a: EDGE[i], b: EDGE[i + 1], field: mk('field'), trail: mk('trail'), trail2: mk('trail') };
      if (FOG[i]) b.fog = add.image(W / 2, 0, art.key('fog')).setOrigin(0.5, 1).setAlpha(Math.min(1, FOG[i] * 2.1 * (P.phase === 'day' ? 0.9 : 1.1)));
      this.bands.push(b);
    }
    for (let i = 0; i < (lowEnd ? 26 : 46); i++) this.flakes.push({ im: add.image(0, 0, 'dot').setTint(P.snowLit).setDepth(2), x: (Math.random() - 0.5) * 16, y: Math.random() * 8, z: Math.random() * 26 });
  }
  /** middle of the trail relative to the camera's straight line, z metres ahead */
  private off(z: number): number { const q = Math.max(0, Math.min(N - 0.001, z / STEP)), i = Math.floor(q); return this.hx[i] + (this.hx[i + 1] - this.hx[i]) * (q - i); }
  /** ground height */
  gy(s: number, x: number): number { return this.route.hill(s) + this.route.cross(x, s); }
  /** world → screen; `up` = metres above the snow */
  at(s: number, x: number, up = 0): P3 { const z = Math.max(0.6, s - this.camS), k = F / z; return { x: W / 2 + (x + this.off(z) - this.camX) * k, y: HOR + (this.camY - this.gy(s, x) - up) * k, k, z }; }

  update(s: number, x: number, dt: number, speed: number, mid = 0): void {
    const R = this.route, snap = dt === 0; this.camS = s;
    let h = 0, d = 0; this.hx[0] = 0; for (let i = 1; i <= N; i++) { h += R.curve(s + i * STEP) * STEP; d += h * STEP; this.hx[i] = d; }
    const ds = s - this.lastS; this.lastS = s; if (!snap && ds < 5) this.yaw += R.curve(s + 6) * ds;
    const kx = snap ? 1 : 1 - Math.exp(-dt * 5), want = mid + (x - mid) * 0.5; this.camX += (want - this.camX) * kx;
    const wy = R.hill(s + 4) * 0.8 + R.hill(s + 12) * 0.2 + CAM_H + R.cross(this.camX, s + 4) * 0.55; this.camY += (wy - this.camY) * (snap ? 1 : 1 - Math.exp(-dt * 6));
    this.ground(); this.wood(); this.sky(); this.air(dt, speed);
  }

  private ground(): void {
    const S = this.camS, R = this.route, cols = this.cols, nc = cols.length - 1, tc = this.tcols, nt = tc.length - 1, half = Math.abs(tc[0]), river = R.o.region === 'river';
    for (const b of this.bands) {
      const f = b.field.vertices, t = b.trail.vertices, t2 = b.trail2.vertices; let rows = 0, z = b.a, two = false;
      const st = b.b <= 6 ? 0.45 : b.b <= 25 ? 0.9 : b.b <= 44 ? 1.8 : 3.6;
      const row = (zz: number, v: number, o: number) => {
        const s = S + zz, k = F / zz, ox = this.off(zz) - this.camX, hy = this.camY - R.hill(s), ln = R.lane(s); if (ln > 0.02) two = true;
        let p = (rows * 2 + o) * (nc + 1) * 4; for (let c = 0; c <= nc; c++) { const X = cols[c]; f[p++] = W / 2 + (X + ox) * k; f[p++] = HOR + (hy - R.cross(X, s)) * k; f[p++] = tri(X / 15); f[p++] = v; }
        p = (rows * 2 + o) * (nt + 1) * 4; for (let c = 0; c <= nt; c++) { const X = tc[c] + ln, u = (tc[c] / half + 1) / 2, y = HOR + (hy - R.cross(X, s) - (river ? 0 : 0.01)) * k; t[p] = W / 2 + (X + ox) * k; t[p + 1] = y; t[p + 2] = u; t[p + 3] = v; const X2 = tc[c] - ln; t2[p] = W / 2 + (X2 + ox) * k; t2[p + 1] = HOR + (hy - R.cross(X2, s)) * k; t2[p + 2] = 1 - u; t2[p + 3] = v; p += 4; }
      };
      while (z < b.b - 0.001) {
        const w = S + z, next = Math.min(b.b, (Math.floor(w / st + 1e-4) + 1) * st - S), tile = Math.floor((w + 1e-4) / TILE) * TILE, v0 = (w - tile) / TILE, v1 = (S + next - tile) / TILE;
        row(next, Math.min(1, v1), 0); row(z, Math.max(0, v0), 1); rows++; z = next;
      }
      const dp = -(S + Math.max(13, b.b)); b.field.indicesOrdered = order(rows, nc); b.trail.indicesOrdered = order(rows, nt); b.field.depth = dp; b.trail.depth = dp + 0.01; b.trail2.setVisible(two); if (two) { b.trail2.indicesOrdered = order(rows, nt); b.trail2.depth = dp + 0.02; }
      if (b.fog) { const y = HOR + (this.camY - R.hill(S + b.a)) * (F / b.a); b.fog.setPosition(W / 2, y).setDisplaySize(W, Math.max(260, (y - HOR) + H * 0.3)); b.fog.depth = -(S + b.a) - 0.05; }
    }
    this.farY = HOR + (this.camY - R.hill(S + FAR)) * (F / FAR); this.scene.children.queueDepthSort();
  }

  private wood(): void {
    const S = this.camS, G = 2.5, top = Math.floor((S + FAR) / G);
    if (this.slot < 0) this.slot = Math.floor((S + 2) / G);
    for (; this.slot <= top; this.slot++) this.plant(this.slot, G);
    for (let i = this.trees.length - 1; i >= 0; i--) {
      const t = this.trees[i], z = t.s - S; if (z < 1.4) { t.im.setVisible(false); this.free.push(t.im); this.trees[i] = this.trees[this.trees.length - 1]; this.trees.pop(); continue; }
      const k = F / z, x = W / 2 + (t.x + this.off(z) - this.camX) * k, half = t.h * k * 0.45; if (x < -half || x > W + half) { t.im.visible = false; continue; }
      t.im.visible = true; t.im.x = x; t.im.y = HOR + (this.camY - t.base) * k; const sc = k * t.h; t.im.scaleX = t.im.scaleY = sc / (t.im as unknown as { th: number }).th; if (t.im.flipX !== t.x < 0) t.im.flipX = t.x < 0;
      t.im.alpha = z < 3 ? (z - 1.4) / 1.6 : z > FAR - 8 ? (FAR - z) / 8 : 1;
    }
  }
  private plant(i: number, G: number): void {
    const A = this.art, R = this.route;
    for (const sd of [-1, 1]) for (let rank = 0; rank < 3; rank++) {
      const q = (n: number) => hash(i * 7 + this.seed * 13, sd * 31 + rank * 101 + n * 977); if (rank === 2 && i & 1) continue; if (rank < 2 && q(1) > (rank ? 0.86 : 0.62)) continue;
      const s = (i + q(2)) * G, x = sd * (R.clear(s, sd) + [0.4 + q(3) * 2.4, 3.6 + q(3) * 6.5, 11 + q(3) * 14][rank]), small = rank === 0 && q(4) < 0.4, list = small ? A.bushes : A.trees; if (!list.length) continue;
      let w = q(5) * list.reduce((a, b) => a + b.weight, 0), t = list[0]; for (const o of list) { w -= o.weight; if (w <= 0) { t = o; break; } }
      const im = (this.free.pop() ?? this.scene.add.image(0, 0, A.key(t.name))).setTexture(A.key(t.name)).setOrigin(t.cx, t.base).setVisible(true).setDepth(-s).setAlpha(0); (im as unknown as { th: number }).th = t.h;
      this.trees.push({ im, s, x, h: t.m * (0.75 + q(6) * 0.55), base: this.gy(s, x) - 0.08 });
    }
  }
  private sky(): void {
    for (const q of this.strips) { let x = (-this.yaw * 700 * q.f - this.camX * 6 * q.f) % q.w; if (x > 0) x -= q.w; const y = this.farY + q.dy; q.im[0].setPosition(x, y); q.im[1].setPosition(x + q.w, y); }
  }
  private air(dt: number, v: number): void {
    for (const f of this.flakes) { f.z -= (v + 1.2) * dt; f.y -= 0.9 * dt; f.x += this.wind * 6 * dt; if (f.z < 0.8 || f.y < 0) { f.z += 24; if (f.z < 1) f.z = 24; f.x = (Math.random() - 0.5) * 18 - this.wind * 5; f.y = 0.4 + Math.random() * 8; } const k = F / f.z; f.im.setPosition(W / 2 + f.x * k, HOR + (CAM_H - f.y) * k).setScale(Math.min(0.55, (0.05 * k) / 32)).setAlpha(Math.min(0.8, 1.3 - f.z / 24)); }
  }
}
export { HOR };
