import Phaser from 'phaser';
import { lowEnd } from '../../core/device';
import { mix, rng, type ForestPalette } from '../../forest';
import { canvas } from '../../forest/paint';
import { BINS, BX0, CELL, Fire, KINDS, NX, NY, type Piece } from './sim';
import { addTex, Q, stripSize, T, woodAtlas } from './tex';

/** The flame is not drawn, it is READ: the air grid of the simulation goes to the GPU as a 32 × 64 texture and this turns it into gouache fire. */
const FRAG = `
#pragma phaserTemplate(shaderName)
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uGrid; uniform sampler2D uNoise; uniform float uTime; uniform vec2 uSize; uniform vec2 uUsed; uniform float uGain; uniform vec3 uTint;
varying vec2 outTexCoord;
float grid(vec2 p) { vec2 h = 0.5 / uSize; p = clamp(p, vec2(0.0), vec2(1.0)) * uUsed; return (texture2D(uGrid, p + vec2(h.x, h.y)).r + texture2D(uGrid, p + vec2(-h.x, h.y)).r + texture2D(uGrid, p + vec2(h.x, -h.y)).r + texture2D(uGrid, p + vec2(-h.x, -h.y)).r) * 0.25; }
void main() {
  vec2 uv = outTexCoord; float t = uTime;
  vec2 q = uv * vec2(1.25, 1.0);
  float n1 = texture2D(uNoise, fract(q * vec2(1.6, 0.95) + vec2(0.03 * sin(t * 0.7), -t * 0.62))).r;
  float n2 = texture2D(uNoise, fract(q * vec2(4.2, 2.1) + vec2(0.37, -t * 1.25))).g;
  float lift = smoothstep(0.0, 0.3, uv.y);
  vec2 w = vec2((n1 - 0.5) * 0.11 + (n2 - 0.5) * 0.05, (n2 - 0.5) * 0.06) * (0.25 + lift * 1.25);
  float f = grid(uv + w) * 2.2 * uGain;
  // licks: tear the edge with stretched noise, more the higher it gets
  float tear = mix(0.16, 0.62, smoothstep(0.02, 0.42, uv.y));
  f = f * (1.0 + tear * 0.8) - tear * (0.32 + 0.9 * (1.0 - n1) * (0.55 + 0.45 * n2)) * min(1.0, f * 2.4);
  float a0 = smoothstep(0.045, 0.16, f), a1 = smoothstep(0.2, 0.31, f), a2 = smoothstep(0.42, 0.56, f), a3 = smoothstep(0.78, 1.0, f);
  vec3 c = vec3(0.93, 0.27, 0.05); c = mix(c, vec3(1.0, 0.38, 0.07), a1); c = mix(c, vec3(1.0, 0.67, 0.17), a2); c = mix(c, vec3(1.0, 0.93, 0.62), a3);
  c = mix(c, uTint * (0.35 + 0.9 * a2 + 0.5 * a3), step(0.001, uTint.r + uTint.g + uTint.b) * 0.8);
  float a = a0 * 0.42 + a1 * 0.24 + a2 * 0.2 + a3 * 0.1;
  float edge = smoothstep(0.0, 0.06, uv.x) * smoothstep(1.0, 0.94, uv.x) * smoothstep(1.0, 0.86, uv.y);
  gl_FragColor = vec4(c * a * 1.1, min(1.0, a * mix(1.18, 0.8, a2))) * edge;
}`;
const TW = 32, TH = 64;

interface Vis { p: Piece; base: Phaser.GameObjects.Image[]; hot: Phaser.GameObjects.Image[]; snow: Phaser.GameObjects.Image[] }

export class FireView {
  private vis = new Map<number, Vis>(); private pool: Phaser.GameObjects.Image[] = [];
  private grid: HTMLCanvasElement; private gx: CanvasRenderingContext2D; private img: ImageData; private gridTex: Phaser.Textures.CanvasTexture;
  private coals: { c: Phaser.GameObjects.Image; h: Phaser.GameObjects.Image; x: number; ph: number; row: number }[] = [];
  readonly sparks: Phaser.GameObjects.Particles.ParticleEmitter; readonly smoke: Phaser.GameObjects.Particles.ParticleEmitter; private bed: Phaser.GameObjects.Image; private core: Phaser.GameObjects.Image;
  tint: [number, number, number] = [0, 0, 0]; private wood: string; private smokeAcc = 0; private sparkAcc = 0;
  constructor(private s: Phaser.Scene, readonly sim: Fire, P: ForestPalette, readonly X: number, readonly Y: number) {
    this.wood = woodAtlas(s, P);
    [this.grid, this.gx] = canvas(TW, TH); this.img = this.gx.createImageData(TW, TH); addTex(s, 'grid', this.grid); this.gridTex = s.textures.get(T + 'grid') as Phaser.Textures.CanvasTexture;
    const [nv, nc] = canvas(128, 128), im = nc.createImageData(128, 128); // seamless two-channel value noise
    const oct = (seed: number) => { const r = rng(seed), g = (n: number) => { const a = Array.from({ length: n * n }, () => r()); return (x: number, y: number) => { const u = (x / 128) * n, v = (y / 128) * n, i = Math.floor(u), j = Math.floor(v), e = u - i, f = v - j, s = e * e * (3 - 2 * e), q = f * f * (3 - 2 * f), at = (p: number, o: number) => a[(p % n) + (o % n) * n]; return (at(i, j) * (1 - s) + at(i + 1, j) * s) * (1 - q) + (at(i, j + 1) * (1 - s) + at(i + 1, j + 1) * s) * q; }; }, A = g(6), B = g(13), C = g(28); return (x: number, y: number) => A(x, y) * 0.52 + B(x, y) * 0.31 + C(x, y) * 0.17; };
    const n1 = oct(5), n2 = oct(9), st = (v: number) => Math.max(0, Math.min(255, (v - 0.5) * 1.9 * 255 + 128)); for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) { const i = (y * 128 + x) * 4; im.data[i] = st(n1(x, y)); im.data[i + 1] = st(n2(x, y)); im.data[i + 3] = 255; } nc.putImageData(im, 0, 0); addTex(s, 'noise', nv);
    const flame = (depth: number, gain: number, k: number) => s.add.shader({ fragmentSource: FRAG, shaderName: 'campfireFlame', setupUniforms: (set: (n: string, v: unknown) => void) => { set('uGrid', 0); set('uNoise', 1); set('uTime', this.sim.t % 400); set('uSize', [TW, TH]); set('uUsed', [NX / TW, NY / TH]); set('uGain', gain); set('uTint', this.tint); } } as unknown as Phaser.Types.GameObjects.Shader.ShaderQuadConfig, X, Y + 6, NX * CELL * k, NY * CELL * k, [T + 'grid', T + 'noise']).setOrigin(0.5, 1).setDepth(depth);
    flame(99, 1.05, 1); if (!lowEnd) flame(131, 0.62, 0.985); else flame(131, 0.5, 0.985);
    // the bed of embers
    this.bed = s.add.image(X, Y - 4, 'glow').setDepth(97).setTint(0x0b0a16); const r = rng(4);
    for (let i = 0; i < 84; i++) { const x = (r() - 0.5) * 380, row = r(), f = `coal.${i % 4}`; const c = s.add.image(X + x, Y, this.wood, f).setDepth(98 + (row > 0.6 ? 34 : 0) + row * 0.1).setVisible(false), h = s.add.image(X + x, Y, this.wood, f + '.h').setDepth(c.depth + 0.05).setBlendMode(Phaser.BlendModes.ADD).setVisible(false); const a = r() * 0.8 - 0.4, z = (0.75 + r() * 0.6) / Q; for (const q of [c, h]) q.setRotation(a).setScale(z); this.coals.push({ c, h, x, ph: r() * 9, row }); }
    this.core = s.add.image(X, Y - 10, 'glow').setDepth(133).setBlendMode(Phaser.BlendModes.ADD).setTint(0xff5a1e).setAlpha(0);
    this.smoke = s.add.particles(0, 0, 'bokeh', { speedY: { min: -92, max: -52 }, speedX: { onEmit: () => this.sim.wind * 0.6 + (Math.random() - 0.5) * 34 }, scale: { start: 0.45, end: 3.4 }, alpha: { onEmit: () => 0, onUpdate: (_p: unknown, _k: string, t: number) => 0.34 * Math.min(1, t * 6) * (1 - t) }, lifespan: { min: 3000, max: 5200 }, tint: [mix(P.haze, 0x8a7a80, 0.6), mix(P.haze, 0xb0a098, 0.5)], emitting: false, maxParticles: lowEnd ? 40 : 80 } as Phaser.Types.GameObjects.Particles.ParticleEmitterConfig).setDepth(140);
    this.sparks = s.add.particles(0, 0, 'dot', { speedY: { min: -330, max: -120 }, speedX: { min: -70, max: 70 }, accelerationY: -30, scale: { start: 0.16, end: 0.02 }, alpha: { start: 1, end: 0, ease: 'Quad.easeIn' }, lifespan: { min: 900, max: 2600 }, tint: [0xffd27a, 0xffa040, 0xff7a2c], blendMode: 'ADD', emitting: false, maxParticles: lowEnd ? 70 : 150 }).setDepth(141);
  }
  private img0(frame: string): Phaser.GameObjects.Image { const q = this.pool.pop() ?? this.s.add.image(0, 0, this.wood); return q.setTexture(this.wood, frame).setVisible(true).setAlpha(1).setScale(1 / Q).setBlendMode(Phaser.BlendModes.NORMAL).clearTint(); }
  burst(x: number, y: number, n: number): void { this.sparks.emitParticleAt(this.X + x, this.Y + y, n); }
  private sync(p: Piece): Vis {
    let v = this.vis.get(p.id);
    if (v && v.base.length !== p.nodes.length) { this.drop(p.id); v = undefined; }
    if (!v) { v = { p, base: [], hot: [], snow: [] }; for (const n of p.nodes) { const f = `${p.kind}.${p.look}.${n.k}`; v.base.push(this.img0(f)); v.hot.push(this.img0(f + '.h').setBlendMode(Phaser.BlendModes.ADD)); v.snow.push(this.img0(f + '.w')); } this.vis.set(p.id, v); }
    return v;
  }
  private drop(id: number): void { const v = this.vis.get(id); if (!v) return; for (const q of [...v.base, ...v.hot, ...v.snow]) { q.setVisible(false); this.pool.push(q); } this.vis.delete(id); }

  update(dt: number): void {
    const { sim, X, Y } = this, L = Math.min(1, sim.light), t = sim.t, live = new Set<number>();
    for (const p of sim.pieces) {
      live.add(p.id); const v = this.sync(p), n = p.nodes.length, d = KINDS[p.kind], S = stripSize(p.kind), rr = p.r / d.r, a = p.L ? Math.atan2(p.by - p.ay, p.bx - p.ax) : p.rot, seg = p.L ? (p.L + (n === d.n ? d.r * 2 + 8 : d.r)) / n : S.w, cx = (p.ax + p.bx) / 2, cy = (p.ay + p.by) / 2, ca = Math.cos(a), sa = Math.sin(a), dep = (p.held ? 150 : 100) + (p.id % 200) * 0.1;
      const sx = p.L ? (seg + 0.8) / (S.w / d.n) / Q : 1 / Q;
      for (let i = 0; i < n; i++) {
        const q = p.nodes[i], o = (i - (n - 1) / 2) * seg, x = X + cx + ca * o, y = Y + cy + sa * o, near = Math.min(1, L * 0.75 * Math.max(0, 1 - Math.hypot(x - X, y - Y + 60) / 420) + sim.flameAt(q.x, q.y) * 0.5 + q.T * 0.25);
        let char = p.kind === 'potato' ? Math.min(0.85, Math.max(0, p.cook - 1.1) * 0.9 + p.ash) : Math.min(1, Math.max(q.T > 0.3 ? (q.T - 0.3) * 1.4 : 0, (1 - q.f) * 2.6)); if (p.kind !== 'potato') { q.crowd = 0; char = Math.max(char, (p.nodes[i] as { ch?: number }).ch ?? 0); (q as { ch?: number }).ch = char; }
        const tint = mix(mix(0x8494cc, 0xffd9ae, near), q.f < 0.18 && !q.on ? 0x8a8088 : 0x1c1418, char * 0.88);
        v.base[i].setPosition(x, y).setRotation(a).setScale(p.L ? sx : rr / Q, (p.L ? 0.35 + 0.65 * rr : rr) / Q).setTint(tint).setDepth(dep);
        const glow = q.on || q.T > 0.4 ? Math.min(1, (q.T - 0.25) * 1.5) * (0.62 + 0.38 * Math.sin(t * (3 + (p.id % 5) * 0.6) + q.k * 1.9 + p.id)) * (0.45 + 0.55 * Math.min(1, q.o)) : 0;
        v.hot[i].setPosition(x, y).setRotation(a).setScale(v.base[i].scaleX, v.base[i].scaleY).setAlpha(Math.max(0, glow)).setVisible(glow > 0.02).setDepth(dep + 0.03);
        v.snow[i].setPosition(x, y - 1).setRotation(p.L ? a : 0).setScale(v.base[i].scaleX, v.base[i].scaleY).setAlpha(Math.min(1, q.m * 2)).setVisible(q.m > 0.04).setTint(mix(0xb8c8ee, 0xffdcb8, near)).setDepth(dep + 0.05);
      }
    }
    for (const id of [...this.vis.keys()]) if (!live.has(id)) this.drop(id);
    // embers
    for (const k of this.coals) { const e = sim.emberAt(k.x), g = sim.glowAt(k.x), on = e > 0.04 + k.row * 0.3; k.c.setVisible(on); k.h.setVisible(on); if (!on) continue; const y = Y - 3 - k.row * Math.min(20, e * 22) + (k.row > 0.6 ? 6 : 0), a = Math.min(1, (e - 0.02) * 4); k.c.setY(y).setAlpha(a).setTint(mix(0xaab0d0, 0xffd0a0, Math.min(1, g))); k.h.setY(y).setAlpha(Math.min(1, a * g * (0.6 + 0.4 * Math.sin(t * 2.3 + k.ph)))); }
    const em = Math.min(1, sim.embers); this.bed.setDisplaySize(330 + em * 90, 46 + em * 20).setAlpha(0.75); this.core.setDisplaySize(330 + em * 120, 110).setAlpha(em * 0.32 * (0.85 + 0.15 * Math.sin(t * 5)));
    // grid → texture
    const D = this.img.data; for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const o = ((TH - 1 - j) * TW + i) * 4; D[o] = Math.min(255, sim.F[i + j * NX] * 115.9); D[o + 3] = 255; }
    this.gx.putImageData(this.img, 0, 0); this.gridTex.refresh?.(); if (!this.gridTex.refresh) this.gridTex.source[0].update();
    // smoke and sparks follow the numbers
    this.smokeAcc += dt * (sim.smoke * 15 + sim.light * 1.4); while (this.smokeAcc > 1) { this.smokeAcc--; this.smoke.emitParticleAt(X + (Math.random() - 0.5) * 120, Y - 40 - Math.max(20, sim.height * (0.45 + Math.random() * 0.4)), 1); }
    this.sparkAcc += dt * sim.light * 5; while (this.sparkAcc > 1) { this.sparkAcc--; this.burst((Math.random() - 0.5) * 110, -30 - Math.random() * 60, 1); }
  }
}
export const emberSpan = [BX0, BX0 + BINS * 16] as const;
