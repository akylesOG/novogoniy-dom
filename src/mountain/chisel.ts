import { canvas, rgba, type Ctx } from '../forest/paint';
import type { MountainPalette } from './palette';

/**
 * CHISEL — stone, ice, snow, cloud and sky are not drawn stroke by stroke: a small off-screen GPU pass carves them, pixel by pixel, into an
 * ordinary 2D canvas, a few milliseconds a tile. What you draw is only a rough GUIDE (soft shapes at quarter size): the shader breaks
 * its edges into rock, cuts planes, lays snow on what looks up, hangs a shadow under every ledge. Runs only while baking.
 */
export const GUIDE_K = 0.25;
/** The rough shape of a place in world coordinates. Red = there is rock, green = a floor of snow, blue = bulges towards us. */
export class Guide {
  readonly cv: HTMLCanvasElement; readonly c: Ctx;
  constructor(readonly w: number, readonly h: number) { [this.cv, this.c] = canvas(w * GUIDE_K, h * GUIDE_K); this.c.fillStyle = '#000'; this.c.fillRect(0, 0, this.cv.width, this.cv.height); this.c.scale(GUIDE_K, GUIDE_K); this.c.lineJoin = this.c.lineCap = 'round'; }
  private poly(p: number[], col: string, mode: GlobalCompositeOperation = 'lighter', round = 0): this { const c = this.c; c.globalCompositeOperation = mode; c.fillStyle = c.strokeStyle = col; c.beginPath(); for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.closePath(); c.fill(); if (round) { c.lineWidth = round * 2; c.stroke(); } return this; }
  /** a mass of rock (polygon) */
  rock(p: number[], round = 0): this { return this.poly(p, '#f00', 'lighter', round); }
  /** rock in front of snow that is already there */
  bare(p: number[]): this { return this.poly(p, '#f0f', 'multiply').poly(p, '#f00'); }
  /** a floor of snow (polygon). Its lower edge becomes a hanging lip */
  snow(p: number[], round = 0): this { return this.poly(p, '#ff0', 'lighter', round); }
  /** a narrow snowy shelf along a line: a path cut into the wall */
  shelf(p: number[], w = 40): this { const c = this.c; c.globalCompositeOperation = 'lighter'; c.strokeStyle = '#ff0'; c.lineWidth = w; c.beginPath(); for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.stroke(); return this; }
  /** hollow (cave mouth, niche): nothing there, paint your own */
  hole(p: number[]): this { return this.poly(p, '#000', 'source-over'); }
  /** push the wall out (a > 0) or in, in a soft ellipse */
  bulge(x: number, y: number, rx: number, ry: number, a = 0.5): this { const c = this.c; c.save(); c.globalCompositeOperation = a > 0 ? 'lighter' : 'multiply'; c.translate(x, y); c.scale(1, ry / rx); const g = c.createRadialGradient(0, 0, 0, 0, 0, rx); if (a > 0) { g.addColorStop(0, `rgba(0,0,255,${a})`); g.addColorStop(1, 'rgba(0,0,255,0)'); } else { const v = Math.round(255 * (1 + a)); g.addColorStop(0, `rgb(255,255,${v})`); g.addColorStop(1, '#fff'); } c.fillStyle = g; c.fillRect(-rx, -rx, rx * 2, rx * 2); c.restore(); return this; }
  /** soften the drawing once it is complete (the shader puts the detail back) */
  done(): this { const [t, q] = canvas(this.cv.width / 3, this.cv.height / 3); q.drawImage(this.cv, 0, 0, t.width, t.height); const c = this.c; c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 0.62; c.imageSmoothingEnabled = true; c.drawImage(t, 0, 0, this.cv.width, this.cv.height); c.restore(); return this; }
}

const LIB = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uOrg, uSize, uWorld; uniform float uSeed, uK, uA, uB, uC; uniform sampler2D uGuide; uniform vec3 uCol[8];
varying vec2 vUv;
float h1(vec2 p) { p = mod(p, 289.0); vec3 q = fract(vec3(p.xyx) * 0.1031 + uSeed * 0.013); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 h2(vec2 p) { p = mod(p, 289.0); vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973) + uSeed * 0.017); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * vn(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3; a *= 0.5; } return s / 0.9375; }
float ridge(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * (1.0 - abs(vn(p) * 2.0 - 1.0)); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.1; a *= 0.5; } return s / 0.97; }
// nearest cell: x = distance, y = distance to the border, zw = its random pair
vec4 cell(vec2 p) { vec2 i = floor(p), f = fract(p); float a = 9.0, b = 9.0; vec2 id = vec2(0.0); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)), o = h2(i + g), r = g + o - f; float d = dot(r, r); if (d < a) { b = a; a = d; id = i + g; } else if (d < b) b = d; } return vec4(sqrt(a), sqrt(b) - sqrt(a), h2(id + 17.0)); }
float puff(vec2 p) { float s = 0.0, a = 0.62; for (int i = 0; i < 4; i++) { float d = cell(p).x; s += a * (1.0 - d * d); p = p * 2.07 + 5.7; a *= 0.36; } return s; }
vec3 tone(vec3 a, vec3 b, vec3 c, vec3 d, float t) { t = clamp(t, 0.0, 1.0) * 3.0; return t < 1.0 ? mix(a, b, t) : t < 2.0 ? mix(b, c, t - 1.0) : mix(c, d, t - 2.0); }
float steps(float v, float n, float k) { float q = v * n, f = fract(q); return mix(v, (floor(q) + smoothstep(0.32, 0.68, f)) / n, k); }
`;
const HEAD = 'attribute vec2 p; varying vec2 vUv; void main() { vUv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }';

/** colours: 0 rockDark 1 rock 2 rockLit 3 snowDeep 4 snowShade 5 snow 6 snowLit 7 haze.  uA = snow on the rock, uB = ice instead of stone, uC = haze */
const STONE = LIB + `
vec3 G(vec2 q) { return texture2D(uGuide, q / uWorld).rgb; }
void main() {
  vec2 p = uOrg + vec2(vUv.x, 1.0 - vUv.y) * uSize;
  float big = fbm(p * 0.011), w1 = fbm(p * 0.03 + 40.0), w2 = vn(p * 0.13 + 9.0);
  vec2 q = p + vec2(big - 0.5, w1 - 0.5) * vec2(46.0, 30.0) + (w2 - 0.5) * 7.0, qs = p + vec2(0.0, (vn(p * vec2(0.018, 0.0)) - 0.5) * 12.0 + (vn(vec2(p.x * 0.06, 3.0)) - 0.5) * 5.0);
  vec3 g = G(q), s0 = G(qs); float rockM = smoothstep(0.46, 0.54, g.r), snowM = smoothstep(0.455, 0.53, s0.g);
  // ---- stone: two sizes of cut planes, stretched down the wall
  mat2 R = mat2(0.95, -0.31, 0.31, 0.95);
  vec2 u = R * (p + vec2(w1 - 0.5, big - 0.5) * 34.0); vec4 A = cell(u * vec2(0.0125, 0.0056)), B = cell(u * vec2(0.034, 0.017) + 31.0), C = cell(u * vec2(0.085, 0.05) + 5.0);
  vec2 n = (A.zw - 0.5) * 1.5 + (B.zw - 0.5) * 0.8 + (C.zw - 0.5) * 0.3; float e = 9.0; n += vec2(G(q - vec2(e, 0)).b - G(q + vec2(e, 0)).b, G(q - vec2(0, e)).b - G(q + vec2(0, e)).b) * 7.0 + vec2(G(q - vec2(e, 0)).r - G(q + vec2(e, 0)).r, G(q - vec2(0, e)).r - G(q + vec2(0, e)).r) * -0.85;
  float L = 0.42 + dot(n, vec2(0.34, -0.52)) + (w1 - 0.5) * 0.22; L = steps(L, 5.0, 0.7);
  float crack = smoothstep(0.075, 0.0, A.y) * 0.55 + smoothstep(0.07, 0.0, B.y) * 0.22, edge = smoothstep(0.12, 0.04, A.y) * smoothstep(0.03, 0.07, A.y);
  vec3 stone = L < 0.5 ? mix(uCol[0], uCol[1], clamp(L * 2.0, 0.0, 1.0)) : mix(uCol[1], uCol[2], clamp(L * 2.0 - 1.0, 0.0, 1.0));
  stone = mix(stone, uCol[0], crack * (1.0 - uB * 0.6)); stone = mix(stone, uCol[2], edge * 0.35 * clamp(L + 0.2, 0.0, 1.0)); stone *= 0.93 + 0.14 * vn(p * vec2(0.09, 0.3)); stone = mix(stone, uCol[7], (g.b * 0.0 + 0.1 * (1.0 - g.r)));
  if (uB > 0.0) { float vein = pow(1.0 - abs(vn(p * vec2(0.012, 0.004) + big * 2.0) * 2.0 - 1.0), 9.0), deep = fbm(p * vec2(0.008, 0.005) + 3.0); vec3 ice = mix(uCol[0], uCol[1], clamp(L * 0.9 + deep * 0.6 - 0.15, 0.0, 1.0)); ice = mix(ice, uCol[2], clamp(pow(max(L, 0.0), 3.2) * 0.85 + vein * 0.4 + edge * 0.5, 0.0, 1.0)); stone = mix(stone, ice, uB); }
  // snow on every plane that looks up, and driven into the cracks
  float up = -n.y * 0.62 + (fbm(p * 0.021 + 70.0) - 0.5) * 1.1 + (w2 - 0.5) * 0.25 + uA - 0.62, lay = smoothstep(0.0, 0.07, up);
  vec3 dust = tone(uCol[3], uCol[4], uCol[5], uCol[6], steps(0.2 + L * 0.62 + smoothstep(0.0, 0.3, up) * 0.2, 5.0, 0.5)); dust = mix(dust, uCol[4], smoothstep(0.05, 0.0, up) * 0.8); dust = mix(dust, mix(stone, uCol[4], 0.55), 0.5 - 0.3 * smoothstep(0.0, 0.35, up)); vec3 wall = mix(stone, dust, lay * (1.0 - uB * 0.75));
  // the ledge above throws a shadow, thin and dark, then long and soft
  float over = max(smoothstep(0.42, 0.6, G(qs - vec2(0.0, 16.0)).g), 0.0), over2 = smoothstep(0.35, 0.7, G(qs - vec2(0.0, 46.0)).g), over3 = smoothstep(0.35, 0.7, G(qs - vec2(0.0, 92.0)).g);
  wall = mix(wall, mix(uCol[0], uCol[3], 0.45), max(over * 0.72, max(over2 * 0.5, over3 * 0.25))); wall = mix(wall, uCol[7], uC);
  // ---- the floor of snow
  float gy = G(qs + vec2(0.0, 15.0)).g - G(qs - vec2(0.0, 15.0)).g, front = clamp(-gy * 1.7, 0.0, 1.0), back = clamp(gy * 1.4, 0.0, 1.0);
  float drift = vn(p * vec2(0.0042, 0.0135) + 11.0) * 0.7 + vn(p * vec2(0.011, 0.036) + 4.0) * 0.3, wind = vn(vec2(p.x * 0.007, p.y * 0.085 + drift * 5.0)); wind = (smoothstep(0.55, 0.78, wind) - smoothstep(0.78, 0.81, wind)) * smoothstep(0.45, 0.7, vn(p * vec2(0.006, 0.02) + 50.0));
  float S = 0.6 + (drift - 0.5) * 0.46 + (w1 - 0.5) * 0.1 + wind * 0.07 - back * 0.1; float d = smoothstep(0.5, 0.95, s0.g);
  S = mix(S, S + 0.24, front * smoothstep(0.62, 0.86, s0.g)); S = mix(S, 0.13 + (w1 - 0.5) * 0.25, front * (1.0 - smoothstep(0.52, 0.8, s0.g))); S = steps(S, 9.0, 0.4);
  vec3 floorC = tone(uCol[3], uCol[4], uCol[5], uCol[6], S); float sp = h1(floor(p * 0.5)); floorC += step(0.9965, sp) * 0.3 * d;
  vec3 col = mix(wall, floorC, snowM); float a = max(rockM, snowM); col += (h1(p + 3.0) - 0.5) * 0.018;
  gl_FragColor = vec4(col * a, a);
}`;

/** A bank of cloud, lit from above. 0 shade 1 body 2 lit.  uA = height of the top edge (share of the canvas), uB = how ragged, uC = scale of the puffs */
const CLOUD = LIB + `
void main() {
  vec2 p = uOrg + vec2(vUv.x, 1.0 - vUv.y) * uSize; float f = 0.0095 * uC; vec2 w = vec2(fbm(p * 0.006) - 0.5, 0.0) * 70.0;
  float P0 = puff((p + w) * f), P1 = puff((p + w + vec2(7.0, -15.0) / uC) * f), roll = fbm(vec2(p.x * 0.0052 * uC, 2.0)) - 0.5;
  float top = uSize.y * uA + roll * uSize.y * uB, y = p.y - uOrg.y, a = smoothstep(-0.03, 0.05, (y - top) / uSize.y * 1.35 + (P0 - 0.62) * 0.55), k = clamp((y - top) / (uSize.y - top), 0.0, 1.0);
  a *= 1.0 - smoothstep(0.38, 0.97, k + (P0 - 0.6) * 0.35); float side = smoothstep(0.0, 0.16, vUv.x + (P0 - 0.6) * 0.1) * smoothstep(1.0, 0.84, vUv.x - (P0 - 0.6) * 0.1); a *= side * smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x);
  float L = 0.86 + (P0 - P1) * 2.1 + (P0 - 0.62) * 0.8 - k * 0.75; L = steps(L, 6.0, 0.3); vec3 c = L < 0.5 ? mix(uCol[0], uCol[1], clamp(L * 2.0, 0.0, 1.0)) : mix(uCol[1], uCol[2], clamp(L * 2.0 - 1.0, 0.0, 1.0));
  gl_FragColor = vec4(c * a, a);
}`;

/** The far world: ranges standing in the sea of clouds. uA = horizon (share), uB = amount of village light.  0 cloudShade 1 cloud 2 cloudLit 3 farShade 4 farLit 5 haze 6 sky at the horizon 7 lamp */
const SEA = LIB + `
void main() {
  vec2 p = vec2(vUv.x, 1.0 - vUv.y) * uSize; float hy = uSize.y * uA, x = p.x; vec4 o = vec4(0.0);
  for (int i = 0; i < 3; i++) { float k = float(i), z = 1.0 + k * 0.75, X = x * 0.0042 / z * (1.0 + 0.0) + k * 13.7 + uSeed, H = 0.0; float a = ridge(vec2(X, k * 5.0)); H = (a - 0.45) * uSize.y * (0.34 + k * 0.16); float pk = 1.0 - abs(fract(X * 0.55 + 0.23 * k) * 2.0 - 1.0); H += pk * pk * uSize.y * (0.10 + 0.07 * k); H *= 0.72; float top = hy + 6.0 + k * 12.0 - H; if (p.y > top - 2.0) { float m = smoothstep(-1.2, 1.2, p.y - top); vec2 q = vec2(x * 0.0125, (p.y - top) * 0.0085 + x * 0.004) / (0.7 + z * 0.35) + vec2(k * 9.0, 0.0); float r0 = ridge(q), r1 = ridge(q + vec2(0.055, -0.03)); float L = 0.46 + (r0 - r1) * 3.4 + (0.5 - (p.y - top) / (uSize.y * 0.6)) * 0.25; L = steps(L, 5.0, 0.6); vec3 c = mix(uCol[3], uCol[4], clamp(L, 0.0, 1.0)); float far = 0.66 - k * 0.24; c = mix(c, uCol[5], far); c = mix(c, uCol[6], (1.0 - smoothstep(0.0, uSize.y * 0.3, hy + 20.0 - p.y + 30.0)) * (0.55 - k * 0.12)); o = mix(o, vec4(c, 1.0), m); } }
  float dy = p.y - hy + (fbm(vec2(x * 0.011, 1.0)) - 0.5) * 24.0; if (dy > -26.0) { float z = 130.0 / (max(dy, 0.0) + 24.0); vec2 q = vec2((x - uSize.x * 0.5) * z * 0.0085, z * 1.75) + uSeed; float a0 = puff(q), a1 = puff(q + vec2(0.05, -0.12)); float L = 0.44 + (a0 - a1) * 2.1 + (a0 - 0.62) * 1.0; L = steps(L + 0.08, 6.0, 0.25); vec3 c = L < 0.5 ? mix(uCol[0], uCol[1], clamp(L * 2.0, 0.0, 1.0)) : mix(uCol[1], uCol[2], clamp(L * 2.0 - 1.0, 0.0, 1.0)); float f = clamp(z * 0.24 - 0.06, 0.0, 1.0); c = mix(c, mix(uCol[6], uCol[2], 0.35), f * 0.85);
    // a tear in the clouds, and the village at its bottom
    vec2 v = (p - vec2(uSize.x * 0.3, hy + uSize.y * 0.2)) / vec2(uSize.x * 0.2, uSize.y * 0.055); float hole = smoothstep(1.0, 0.55, length(v) + (fbm(p * 0.045) - 0.5) * 0.9) * step(0.01, uB); vec3 val = mix(uCol[0] * 0.4, uCol[3] * 0.62, vn(p * 0.09)); val = mix(val, uCol[2] * 0.5, smoothstep(0.55, 0.7, vn(p * vec2(0.03, 0.12)))); vec2 lp = p * vec2(0.13, 0.26); vec4 lc = cell(lp); val += uCol[7] * uB * (smoothstep(0.26, 0.05, lc.x) * step(0.35, lc.z) * 1.5 + 0.35 * smoothstep(1.1, 0.0, length(v))); c = mix(c, val, hole);
    float a = smoothstep(-26.0, 8.0, dy + (fbm(p * vec2(0.021, 0.05)) - 0.5) * 80.0 - 14.0); o = mix(o, vec4(c, 1.0), a); }
  o.rgb += (h1(p) - 0.5) * 0.012 * o.a; gl_FragColor = vec4(o.rgb * o.a, o.a);
}`;

/** 0…3 sky from top to horizon, 4 star colour. uA = stars, uB = horizon (share), uC = milky way */
const SKY = LIB + `
void main() {
  vec2 p = vec2(vUv.x, 1.0 - vUv.y) * uSize; float y = p.y / uSize.y, t = clamp(y / uB, 0.0, 1.0), n = fbm(p * vec2(0.004, 0.011) / uK); t = clamp(t + (n - 0.5) * 0.07 * smoothstep(0.1, 0.6, t), 0.0, 1.0);
  vec3 c = t < 0.42 ? mix(uCol[0], uCol[1], t / 0.42) : t < 0.78 ? mix(uCol[1], uCol[2], (t - 0.42) / 0.36) : mix(uCol[2], uCol[3], pow((t - 0.78) / 0.22, 1.3));
  vec2 m = (p / uSize.x - vec2(0.62, 0.35)) * mat2(0.8, 0.6, -0.6, 0.8); float band = exp(-m.x * m.x * 16.0) * (0.35 + fbm(p * 0.016 / uK) * 1.1) * uC * smoothstep(0.75, 0.2, t); c += band * vec3(0.10, 0.13, 0.24);
  for (int i = 0; i < 3; i++) { float k = float(i), f = (0.045 + k * 0.035) / uK; vec2 q = p * f + k * 31.0; vec4 s = cell(q); float on = step(0.62 - band * 0.8, s.z), R = (0.030 + 0.050 * s.w * s.w * s.w) * (1.0 - k * 0.2) ; float a = smoothstep(R * 1.6 + 0.02, R * 0.3, s.x) * on * (0.35 + 0.65 * s.w); c += a * uA * smoothstep(0.95, 0.35, t) * mix(vec3(0.75, 0.86, 1.0), vec3(1.0, 0.88, 0.72), step(0.8, fract(s.z * 7.0))); }
  c += (h1(p) - 0.5) * 0.014; gl_FragColor = vec4(c, 1.0);
}`;

const SRC = { stone: STONE, cloud: CLOUD, sea: SEA, sky: SKY };
type Kind = keyof typeof SRC;
export interface ChiselJob { seed?: number; cols: number[]; a?: number; b?: number; c?: number; k?: number; guide?: Guide; org?: [number, number]; world?: [number, number] }

/** One small WebGL context, kept for the length of a bake. Without WebGL the same call lays down flat colour, so nothing breaks. */
export class Chisel {
  private gl: WebGLRenderingContext | null; private cv: HTMLCanvasElement; private prog = new Map<Kind, { p: WebGLProgram; u: Map<string, WebGLUniformLocation | null> }>(); private tex: { g: Guide; t: WebGLTexture } | null = null;
  constructor() {
    this.cv = document.createElement('canvas'); this.cv.width = this.cv.height = 4; const gl = (this.gl = this.cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, preserveDrawingBuffer: true }));
    if (!gl) return; const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  }
  /** compile ahead of time: one shader per frame keeps the frames short */
  warm(k: Kind): void {
    const gl = this.gl; if (!gl || this.prog.has(k)) return; const p = gl.createProgram()!; for (const [ty, s] of [[gl.VERTEX_SHADER, HEAD], [gl.FRAGMENT_SHADER, SRC[k]]] as const) { const sh = gl.createShader(ty)!; gl.shaderSource(sh, s); gl.compileShader(sh); gl.attachShader(p, sh); }
    gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p); this.prog.set(k, { p, u: new Map() });
  }
  /** true while the driver still compiles in the background: come back next frame instead of blocking this one */
  get pending(): boolean { const gl = this.gl, x = gl?.getExtension('KHR_parallel_shader_compile'); return !!gl && !!x && !gl.isContextLost() && [...this.prog.values()].some((q) => !gl.getProgramParameter(q.p, x.COMPLETION_STATUS_KHR)); }
  /** carve w × h pixels into c at (x, y), in pixels of that canvas */
  paint(c: Ctx, kind: Kind, x: number, y: number, w: number, h: number, o: ChiselJob): void {
    const gl = this.gl; w = Math.ceil(w); h = Math.ceil(h);
    if (gl) { this.warm(kind); const P = this.prog.get(kind)!; const LS = gl.getProgramParameter(P.p, gl.LINK_STATUS); if (gl.isContextLost() || !LS) { if (!gl.isContextLost()) console.warn('[mountain] ' + kind, gl.getAttachedShaders(P.p)?.map((s) => gl.getShaderInfoLog(s)).join(' ')); this.gl = null; return this.flat(c, x, y, w, h, o); }
      if (this.cv.width !== w || this.cv.height !== h) { this.cv.width = w; this.cv.height = h; } gl.viewport(0, 0, w, h); gl.useProgram(P.p); const U = (n: string) => { if (!P.u.has(n)) P.u.set(n, gl.getUniformLocation(P.p, n)); return P.u.get(n)!; }, k = o.k ?? 1;
      gl.uniform2f(U('uOrg'), o.org?.[0] ?? 0, o.org?.[1] ?? 0); gl.uniform2f(U('uSize'), w / k, h / k); gl.uniform1f(U('uSeed'), o.seed ?? 1); gl.uniform1f(U('uK'), kind === 'sky' ? k : 1); gl.uniform1f(U('uA'), o.a ?? 0); gl.uniform1f(U('uB'), o.b ?? 0); gl.uniform1f(U('uC'), o.c ?? 0); if (kind === 'sky') gl.uniform2f(U('uSize'), w, h);
      gl.uniform3fv(U('uCol[0]'), new Float32Array(Array.from({ length: 8 }, (_, i) => o.cols[i] ?? 0).flatMap((q) => [(q >> 16) / 255, ((q >> 8) & 255) / 255, (q & 255) / 255])));
      if (o.guide) { if (this.tex?.g !== o.guide) { if (this.tex) gl.deleteTexture(this.tex.t); const t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, o.guide.cv); for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b); this.tex = { g: o.guide, t }; } gl.uniform2f(U('uWorld'), o.guide.w, o.guide.h); gl.uniform1i(U('uGuide'), 0); }
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3); c.drawImage(this.cv, x, y); return; }
    this.flat(c, x, y, w, h, o);
  }
  private flat(c: Ctx, x: number, y: number, w: number, h: number, o: ChiselJob): void { if (o.guide) { const k = GUIDE_K, [ox, oy] = o.org ?? [0, 0], [t, q] = canvas(w, h); q.drawImage(o.guide.cv, ox * k, oy * k, (w / (o.k ?? 1)) * k, (h / (o.k ?? 1)) * k, 0, 0, w, h); const im = q.getImageData(0, 0, w, h), d = im.data; for (let i = 0; i < d.length; i += 4) { const s = d[i + 1] > 128, r = d[i] > 128, col = o.cols[s ? 5 : 1]; d[i] = col >> 16; d[i + 1] = (col >> 8) & 255; d[i + 2] = col & 255; d[i + 3] = r || s ? 255 : 0; } q.putImageData(im, 0, 0); c.drawImage(t, x, y); return; } const g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, rgba(o.cols[0], o.a && !o.world ? 0 : 1)); g.addColorStop(0.6, rgba(o.cols[1])); g.addColorStop(1, rgba(o.cols[2])); c.fillStyle = g; c.fillRect(x, y, w, h); }
  free(): void { this.gl?.getExtension('WEBGL_lose_context')?.loseContext(); this.gl = null; this.prog.clear(); this.tex = null; }
}
export const stoneCols = (P: MountainPalette): number[] => [P.rockDark, P.rock, P.rockLit, P.snowDeep, P.snowShade, P.snow, P.snowLit, P.haze];
export const iceCols = (P: MountainPalette): number[] => [P.iceDeep, P.iceBody, P.iceGlint, P.snowDeep, P.snowShade, P.snow, P.snowLit, P.haze];
export const cloudCols = (P: MountainPalette): number[] => [P.cloudShade, P.cloud, P.cloudLit];
