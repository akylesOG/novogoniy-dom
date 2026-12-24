import Phaser from 'phaser';
import { quality } from '../../core/quality';

/**
 * SPARKS — every light in the sky, in ONE draw call and with no work per frame on the CPU.
 * A spark is a closed formula (air drag, fall, wind, wobble), so the vertex shader finds where it is, and where its tail was, from the clock alone.
 * A burst only writes its sparks once into a ring buffer (instanced: 20 floats each); the mesh is a tapering ribbon plus a soft halo.
 * Additive light only: nothing here can cover anything.
 */
export interface Spark { x: number; y: number; /** seconds on the sparks' own clock; may lie in the future */ t0: number; life: number; vx: number; vy: number; /** air drag, 1/s: it flies v/drag far */ drag: number; /** fall it settles into, px/s */ fall: number; c1: number; c2: number; /** share of life at which c1 burns down to c2 */ turn: number; /** length of the tail, s */ tail: number; w: number; /** 0 plain · 1 glittering tail · 2 floating flake · 3 ember */ mode: number; seed: number; wob: number; wind: number; lum: number; halo: number }
const F = 20;
const CAP = [4200, 2600, 1300] as const, SEG = [11, 8, 5] as const;
const VERT = (n: number): string => `
precision highp float;
attribute vec3 aP; attribute vec4 aO, aV, aC, aM, aX;
uniform float uT; uniform vec4 uA; uniform vec4 uB; // uA: matrix a b c d · uB: e f, 2/w, 2/h
varying vec4 vC; varying vec4 vQ; varying float vH;
vec2 at(float t) { float e = (1.0 - exp(-aV.z * t)) / aV.z, q = t - e; vec2 p = aO.xy + aV.xy * e + vec2(aX.x, aV.w) * q;
  float w = aM.w * min(1.0, t * 1.6); return p + w * vec2(sin(t * 9.0 + aM.z * 40.0) + 0.5 * sin(t * 15.0 + aM.z * 9.0), cos(t * 7.6 + aM.z * 23.0)); }
vec3 rgb(float v) { float r = floor(v / 65536.0), g = floor((v - r * 65536.0) / 256.0); return vec3(r, g, v - r * 65536.0 - g * 256.0) / 255.0; }
void main() {
  float age = uT - aO.z, L = aO.w; vC = vec4(0.0); vQ = vec4(0.0); vH = aP.z;
  if (age <= 0.0 || age >= L) { gl_Position = vec4(3.0, 3.0, 0.0, 1.0); return; }
  float k = age / L, m = aM.y, fade = 1.0 - smoothstep(0.45, 1.0, k); fade *= smoothstep(0.0, aX.z, age);
  vec2 p; float side = aP.y;
  if (aP.z < 0.5) {
    float tl = min(age, aC.w), u = aP.x, a = age - u * tl; p = at(a); vec2 d = at(a + 0.012) - at(max(0.0, a - 0.012)); float l = length(d); d = l > 0.0001 ? d / l : vec2(0.0, -1.0);
    float w = aM.x * (1.0 - u * 0.72); if (u == 0.0) p += d * w; p += vec2(-d.y, d.x) * side * w; vQ = vec4(side, u, a, aM.z);
  } else { p = at(age) + aP.xy * aM.x * aX.w; vQ = vec4(aP.xy, 0.0, aM.z); if (aX.w <= 0.0) { gl_Position = vec4(3.0, 3.0, 0.0, 1.0); return; } }
  vec3 c = mix(rgb(aC.x), rgb(aC.y), smoothstep(aC.z - 0.07, aC.z + 0.07, k));
  float hot = exp(-age * 5.0); float tw = 1.0; if (m > 1.5 && m < 2.5) tw = 0.62 + 0.38 * sin(uT * (3.0 + aM.z * 3.0) + aM.z * 60.0);
  vC = vec4(mix(c, vec3(1.0, 0.96, 0.9), hot * 0.6) * fade * tw * aX.y, m);
  vec2 q = vec2(p.x * uA.x + p.y * uA.z + uB.x, p.x * uA.y + p.y * uA.w + uB.y); gl_Position = vec4(q.x * uB.z - 1.0, 1.0 - q.y * uB.w, 0.0, 1.0);
}
// ${n}`;
const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec4 vC; varying vec4 vQ; varying float vH; uniform float uT;
float hash(float n) { return fract(sin(n) * 43758.547); }
void main() {
  if (vH < 0.5) {
    float s = 1.0 - vQ.x * vQ.x, u = vQ.y, a = s * s * pow(1.0 - u, 1.35); float core = s * s * s * pow(1.0 - u, 5.0);
    if (vC.a > 0.5 && vC.a < 1.5) { float cell = floor(vQ.z * 46.0) + vQ.w * 311.0, h = hash(cell); a *= mix(1.0, 0.12 + 2.1 * step(0.55, fract(h + uT * (0.7 + h))), smoothstep(0.03, 0.3, u)); }
    gl_FragColor = vec4(vC.rgb * a + vec3(0.8, 0.74, 0.66) * core * max(vC.r, max(vC.g, vC.b)), 0.0);
  } else {
    float d = dot(vQ.xy, vQ.xy); if (d > 1.0) discard; float e = (1.0 - d), g = e * e * e * 0.20 + exp(-d * 42.0) * 0.55;
    gl_FragColor = vec4(vC.rgb * g, 0.0);
  }
}`;

export class Sparks {
  readonly go: Phaser.GameObjects.Extern; /** the clock, s */ now = 0; readonly cap: number; private data: Float32Array; private die: Float32Array; private head = 0; private tail = 0; private dirtyA = 0; private dirtyN = 0;
  private gl: WebGLRenderingContext; private ang: ANGLE_instanced_arrays; private prog: WebGLProgram | null = null; private vb: WebGLBuffer | null = null; private ib: WebGLBuffer | null = null; private mb: WebGLBuffer | null = null; private loc: number[] = []; private u: (WebGLUniformLocation | null)[] = []; private idx = 0; private dead = false;
  constructor(s: Phaser.Scene, depth: number) {
    const q = quality.level; this.cap = CAP[q]; this.data = new Float32Array(this.cap * F); this.die = new Float32Array(this.cap); const r = s.game.renderer as Phaser.Renderer.WebGL.WebGLRenderer; this.gl = r.gl as WebGLRenderingContext; this.ang = r.instancedArraysExtension as ANGLE_instanced_arrays; this.build(SEG[q]);
    this.go = s.add.extern().setDepth(depth); (this.go as unknown as { render: unknown }).render = (_r: unknown, ctx: { width: number; height: number }, m: Phaser.GameObjects.Components.TransformMatrix) => this.draw(ctx, m);
    const lost = (): void => { this.prog = null; }, back = (): void => { if (!this.dead) this.build(SEG[q]); }; r.on('losewebgl', lost); r.on('restorewebgl', back);
    s.events.once('shutdown', () => { this.dead = true; r.off('losewebgl', lost); r.off('restorewebgl', back); const g = this.gl; if (this.prog) { g.deleteProgram(this.prog); g.deleteBuffer(this.vb); g.deleteBuffer(this.ib); g.deleteBuffer(this.mb); this.prog = null; } });
  }
  private build(n: number): void {
    const g = this.gl, sh = (t: number, src: string): WebGLShader => { const o = g.createShader(t)!; g.shaderSource(o, src); g.compileShader(o); if (!g.getShaderParameter(o, g.COMPILE_STATUS) && !g.isContextLost()) throw new Error('sparks: ' + g.getShaderInfoLog(o)); return o; }, p = g.createProgram()!, a = sh(g.VERTEX_SHADER, VERT(n)), b = sh(g.FRAGMENT_SHADER, FRAG); g.attachShader(p, a); g.attachShader(p, b); g.linkProgram(p); g.deleteShader(a); g.deleteShader(b); this.prog = p;
    this.loc = ['aP', 'aO', 'aV', 'aC', 'aM', 'aX'].map((k) => g.getAttribLocation(p, k)); this.u = ['uT', 'uA', 'uB'].map((k) => g.getUniformLocation(p, k));
    const v: number[] = [], x: number[] = []; for (let i = 0; i <= n; i++) v.push(i / n, -1, 0, i / n, 1, 0); for (let i = 0; i < n; i++) x.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); const h = (n + 1) * 2; v.push(-1, -1, 1, 1, -1, 1, 1, 1, 1, -1, 1, 1); x.push(h, h + 1, h + 2, h, h + 2, h + 3); this.idx = x.length;
    this.mb = g.createBuffer(); this.ib = g.createBuffer(); this.vb = g.createBuffer(); this.dirtyA = 0; this.dirtyN = this.cap; this.raw(() => { g.bindBuffer(g.ARRAY_BUFFER, this.mb); g.bufferData(g.ARRAY_BUFFER, new Float32Array(v), g.STATIC_DRAW); g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, this.ib); g.bufferData(g.ELEMENT_ARRAY_BUFFER, new Uint16Array(x), g.STATIC_DRAW); g.bindBuffer(g.ARRAY_BUFFER, this.vb); g.bufferData(g.ARRAY_BUFFER, this.data.byteLength, g.DYNAMIC_DRAW); });
  }
  /** building happens outside of a frame: leave Phaser's bindings as they were */
  private raw(f: () => void): void { const g = this.gl, a = g.getParameter(g.ARRAY_BUFFER_BINDING) as WebGLBuffer | null, e = g.getParameter(g.ELEMENT_ARRAY_BUFFER_BINDING) as WebGLBuffer | null; f(); g.bindBuffer(g.ARRAY_BUFFER, a); g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, e); }
  get live(): number { return this.head - this.tail; }
  /** 0 = an empty sky, 1 = the budget is used up */
  get load(): number { return this.live / this.cap; }
  add(s: Spark): void {
    if (this.live >= this.cap) this.tail++; const i = this.head % this.cap, d = this.data, o = i * F; d[o] = s.x; d[o + 1] = s.y; d[o + 2] = s.t0; d[o + 3] = s.life; d[o + 4] = s.vx; d[o + 5] = s.vy; d[o + 6] = s.drag; d[o + 7] = s.fall; d[o + 8] = s.c1; d[o + 9] = s.c2; d[o + 10] = s.turn; d[o + 11] = s.tail; d[o + 12] = s.w; d[o + 13] = s.mode; d[o + 14] = s.seed; d[o + 15] = s.wob; d[o + 16] = s.wind; d[o + 17] = s.lum; d[o + 18] = 0.05; d[o + 19] = s.halo; this.die[i] = s.t0 + s.life; if (!this.dirtyN) this.dirtyA = this.head; this.dirtyN++; this.head++;
  }
  clear(): void { this.tail = this.head; this.dirtyN = 0; }
  tick(dt: number): void { this.now += dt; while (this.tail < this.head && this.die[this.tail % this.cap] <= this.now) this.tail++; if (this.tail === this.head && this.now > 600) { this.now = 0; } }
  private draw(ctx: { width: number; height: number }, m: Phaser.GameObjects.Components.TransformMatrix): void {
    const n = this.live; if (!this.prog || n <= 0) return; const g = this.gl, B = F * 4; g.useProgram(this.prog); g.bindBuffer(g.ARRAY_BUFFER, this.vb);
    if (this.dirtyN) { const a = this.dirtyA % this.cap, c = Math.min(this.dirtyN, this.cap), k = Math.min(c, this.cap - a); g.bufferSubData(g.ARRAY_BUFFER, a * B, this.data.subarray(a * F, (a + k) * F)); if (c > k) g.bufferSubData(g.ARRAY_BUFFER, 0, this.data.subarray(0, (c - k) * F)); this.dirtyN = 0; }
    g.enable(g.BLEND); g.blendEquation(g.FUNC_ADD); g.blendFuncSeparate(g.ONE, g.ONE, g.ZERO, g.ONE); g.uniform1f(this.u[0], this.now); g.uniform4f(this.u[1], m.a, m.b, m.c, m.d); g.uniform4f(this.u[2], m.e, m.f, 2 / ctx.width, 2 / ctx.height);
    g.bindBuffer(g.ARRAY_BUFFER, this.mb); g.enableVertexAttribArray(this.loc[0]); g.vertexAttribPointer(this.loc[0], 3, g.FLOAT, false, 12, 0); this.ang.vertexAttribDivisorANGLE(this.loc[0], 0); g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, this.ib); g.bindBuffer(g.ARRAY_BUFFER, this.vb); for (let i = 1; i < 6; i++) { g.enableVertexAttribArray(this.loc[i]); this.ang.vertexAttribDivisorANGLE(this.loc[i], 1); }
    const run = (a: number, c: number): void => { for (let i = 1; i < 6; i++) g.vertexAttribPointer(this.loc[i], 4, g.FLOAT, false, B, a * B + (i - 1) * 16); this.ang.drawElementsInstancedANGLE(g.TRIANGLES, this.idx, g.UNSIGNED_SHORT, 0, c); }, a = this.tail % this.cap, k = Math.min(n, this.cap - a); run(a, k); if (n > k) run(0, n - k);
    for (let i = 0; i < 6; i++) { this.ang.vertexAttribDivisorANGLE(this.loc[i], 0); g.disableVertexAttribArray(this.loc[i]); }
  }
}
