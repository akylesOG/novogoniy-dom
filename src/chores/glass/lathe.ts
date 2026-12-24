import Phaser from 'phaser';
import { canvas } from '../../fair';
import { clamp, N, PIPE, type Glass } from './sim';

/**
 * LATHE — one glass body of revolution, drawn by a fragment shader on a single quad (origin = the neck, axis = down the quad).
 * Everything the player did is data for it: the profile, the bend, heat and pressed ribs per slice (a 64 × 4 texture), silver, glitter, varnish
 * and dyed lacquer on the unrolled wall (128 × 64 bands), enamel (a 512 × 256 canvas). Turning is only an offset, so 60 fps is cheap.
 */
export const QW = 460, QH = 620, PAD = 24, GU = 128, GV = 64, PU = 512, PV = 256;
/** What the body looks like, in px of its own size */
export interface Body { L: number; /** N samples, evenly spaced */ q: ArrayLike<number>; ox: ArrayLike<number>; oy: ArrayLike<number>; T?: ArrayLike<number>; thin?: ArrayLike<number>; rib: ArrayLike<number>; ribs: { n: number; tw: number; dia: number } }

const FRAG = `
#pragma phaserTemplate(shaderName)
#pragma phaserTemplate(extensions)
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uProf, uPaint, uData;
uniform float uL, uZoom, uRot, uSpin, uWarm, uTime, uFade, uShard, uLow;
uniform vec4 uPool; uniform vec3 uRib;
varying vec2 outTexCoord;
const float TAU = 6.2831853;
float dec(vec2 c) { return (c.x * 255.0 * 256.0 + c.y * 255.0) / 65535.0; }
vec4 row(float i, float r) { return texture2D(uProf, vec2((clamp(i, 0.0, 63.0) + 0.5) / 64.0, 1.0 - (r + 0.5) / 4.0)); }
float hash(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
vec3 room(vec3 d) { // what a mirror sees in the workshop: fire on the left, the blue window on the right, lamps, the bench
  vec3 c = mix(vec3(0.10, 0.055, 0.10), vec3(0.26, 0.15, 0.20), smoothstep(-0.7, 0.9, -d.y));
  c = mix(c, vec3(0.42, 0.18, 0.09), smoothstep(0.1, 0.9, d.y) * 0.8);
  float f = smoothstep(0.55, 0.0, length((d.xy - vec2(-0.72, 0.16)) * vec2(1.0, 0.8))); c += vec3(1.5, 0.62, 0.18) * f * f;
  vec2 w = d.xy - vec2(0.55, -0.34); float win = smoothstep(0.03, 0.0, abs(w.x) - 0.19) * smoothstep(0.03, 0.0, abs(w.y) - 0.25); win *= 0.35 + 0.65 * smoothstep(0.008, 0.022, abs(w.x)) * smoothstep(0.008, 0.022, abs(w.y + 0.04)); c += vec3(0.42, 0.62, 1.15) * win;
  vec2 l = d.xy - vec2(-0.30, -0.56); c += vec3(1.7, 1.5, 1.15) * smoothstep(0.13, 0.05, length(l * vec2(1.0, 1.5)));
  float g = abs(d.y + 0.80 - 0.10 * d.x * d.x); c += vec3(1.3, 0.85, 0.35) * smoothstep(0.03, 0.0, g) * smoothstep(0.5, 0.95, sin(d.x * 44.0));
  float z = smoothstep(0.03, 0.0, abs(d.y - 0.52)); c += vec3(0.8, 0.35, 0.12) * z * 0.5;
  return c;
}
vec3 burn(float h) { vec3 c = mix(vec3(0.42, 0.03, 0.02), vec3(0.98, 0.20, 0.03), smoothstep(0.16, 0.60, h)); c = mix(c, vec3(1.0, 0.47, 0.06), smoothstep(0.55, 0.86, h)); c = mix(c, vec3(1.0, 0.74, 0.24), smoothstep(0.82, 1.04, h)); return mix(c, vec3(1.0, 0.95, 0.72), smoothstep(1.02, 1.24, h)); }
vec4 band(float b, vec2 uv) { return texture2D(uData, vec2(uv.x, 1.0 - (b + clamp(uv.y, 0.01, 0.99)) / 3.0)); }
void main() {
  vec2 p = vec2((outTexCoord.x - 0.5) * ${QW}.0, (1.0 - outTexCoord.y) * ${QH}.0 - ${PAD}.0) / uZoom;
  float px = 1.0 / uZoom, t = p.y / uL;
  gl_FragColor = vec4(0.0);
  if (t < 0.0 || p.y > uL + 1.0) return;
  float fi = t * 63.0, i0 = floor(fi), fr = fi - i0;
  vec4 a0 = row(i0 - 1.0, 0.0), a1 = row(i0, 0.0), a2 = row(i0 + 1.0, 0.0), a3 = row(i0 + 2.0, 0.0);
  float q0 = dec(a0.xy), q1 = dec(a1.xy), q2 = dec(a2.xy), q3 = dec(a3.xy);
  if (i0 < 0.5) q0 = q1; if (i0 > 61.5) { q3 = 2.0 * q2 - q1; }
  float m1 = (q2 - q0) * 0.5, m2 = (q3 - q1) * 0.5, f2 = fr * fr, f3 = f2 * fr, SC = 62500.0;
  float q = ((2.0 * f3 - 3.0 * f2 + 1.0) * q1 + (f3 - 2.0 * f2 + fr) * m1 + (3.0 * f2 - 2.0 * f3) * q2 + (f3 - f2) * m2) * SC;
  float dq = ((6.0 * f2 - 6.0 * fr) * q1 + (3.0 * f2 - 4.0 * fr + 1.0) * m1 + (6.0 * fr - 6.0 * f2) * q2 + (3.0 * f2 - 2.0 * fr) * m2) * SC * 63.0 / uL;
  vec4 b1 = row(i0, 1.0), b2 = row(i0 + 1.0, 1.0);
  float off = (mix(dec(b1.xy), dec(b2.xy), fr) - 0.5) * 400.0, x = p.x - off, R = sqrt(max(q, 0.01));
  float slope = dq * 0.5 / R, edge = (R - abs(x)) / sqrt(1.0 + slope * slope); // distance to the outline, px
  if (edge < -1.5 * px) return;
  float aa = clamp(edge / (1.5 * px) + 0.6, 0.0, 1.0); if (p.y > uL - 1.0) aa *= clamp(uL + 1.0 - p.y, 0.0, 1.0);
  float nx = clamp(x / R, -1.0, 1.0), nz = sqrt(max(0.0, 1.0 - nx * nx)), phi = atan(nx, nz);
  vec3 n = normalize(vec3(nx * R, -dq * 0.5, nz * R + 0.02));
  float ribA = mix(b1.z, b2.z, fr), u = fract((phi + uSpin) / TAU), ub = fract((3.14159265 - phi + uSpin) / TAU);
  if (ribA > 0.01 && uRib.x > 0.5) {
    float al = phi + uSpin, k = ribA * smoothstep(8.0, 40.0, R) * 0.62;
    if (uRib.z < 0.5) { float w = sin(uRib.x * al + uRib.y * t * 6.2831853); n += vec3(nz, 0.0, -nx) * w * k; }
    else { float w1 = uRib.x * 0.5 * al + t * 20.0, w2 = uRib.x * 0.5 * al - t * 20.0; float s1 = sin(w1) * abs(cos(w2)), s2 = sin(w2) * abs(cos(w1)); n += vec3(nz, 0.0, -nx) * (s1 + s2) * k * 0.7 + vec3(0.0, 1.0, 0.0) * (s1 - s2) * k * 0.8; }
    n = normalize(n);
  }
  float cr = cos(uRot), sr = sin(uRot);
  vec3 nw = vec3(n.x * cr - n.y * sr, n.x * sr + n.y * cr, n.z), rf = vec3(2.0 * nw.z * nw.x, 2.0 * nw.z * nw.y, 2.0 * nw.z * nw.z - 1.0);
  float fres = pow(1.0 - clamp(nw.z, 0.0, 1.0), 2.6), heat = mix(a1.z, a2.z, fr) * 1.25, thin = mix(row(i0, 2.0).x, row(i0 + 1.0, 2.0).x, fr);
  vec4 D = band(0.0, vec2(u, t)), Db = band(0.0, vec2(ub, t)); vec3 tint = band(2.0, vec2(u, t)).rgb, tintB = band(2.0, vec2(ub, t)).rgb;
  float dye = clamp(3.0 - tint.r - tint.g - tint.b, 0.0, 1.0), dyeB = clamp(3.0 - tintB.r - tintB.g - tintB.b, 0.0, 1.0);
  vec3 env = room(rf), wn = vec3(-nw.x, -nw.y, nw.z), envB = room(vec3(2.0 * wn.z * wn.x, 2.0 * wn.z * wn.y, 2.0 * wn.z * wn.z - 1.0));
  // the far wall, seen through whatever is clear in front
  vec3 col = vec3(0.0); float A = 0.0;
  vec4 pb = texture2D(uPaint, vec2(ub, 1.0 - t)); float sb = Db.r;
  vec3 far = envB * mix(vec3(1.0), tintB, dyeB) * (0.35 + 0.25 * sb); float fa = max(sb * 0.92, dyeB * 0.42);
  far = mix(far * max(sb, 0.25), tintB * 0.35, dyeB * (1.0 - sb) * 0.6); far = mix(far, pb.a > 0.0 ? pb.rgb / max(pb.a, 0.01) * 0.36 : vec3(0.0), pb.a * (1.0 - sb)); fa = max(fa, pb.a * 0.75);
  col = far; A = fa;
  // clear wall: almost nothing but a cool rim and reflections
  float refl = max(env.r, max(env.g, env.b)); float ga = 0.10 + fres * 0.74 + smoothstep(0.35, 1.2, refl) * 0.42; vec3 gc = env * (0.75 + fres) + vec3(0.42, 0.62, 0.72) * (fres * 0.95 + 0.06);
  if (thin > 0.02) { vec3 film = 0.5 + 0.5 * cos(TAU * (vec3(0.0, 0.33, 0.67) + thin * 1.7 + fres * 1.6 + 0.25 * sin(p.y * 0.05 + uTime * 1.7) + 0.2 * sin(p.x * 0.06 - uTime))); gc += film * thin * 0.42; ga = max(ga, thin * 0.3); }
  gc = mix(gc, gc * tint * 0.6 + tint * (0.30 + 0.25 * nw.z), dye); ga = mix(ga, 0.62 + 0.3 * fres, dye);
  // silver: a real mirror under the lacquer
  float sil = smoothstep(0.35, 0.6, D.r); vec3 mir = env * 1.12 + 0.10; mir *= mix(vec3(0.96, 0.98, 1.04), tint * 1.12, dye); mir += tint * dye * 0.13;
  mir *= 0.62 + 0.38 * nw.z; mir += vec3(0.55, 0.30, 0.16) * fres * 0.5;
  if (uPool.w < 900.0) { vec3 P = vec3(x, p.y, nz * R); float lv = dot(P, uPool.xyz) - uPool.w; float in1 = smoothstep(0.0, 2.0, lv); vec3 liq = env * 0.85 + vec3(0.30, 0.33, 0.40) + vec3(0.25) * smoothstep(0.2, 0.9, nw.x * 0.5 - nw.y); mir = mix(mir, liq, in1); sil = max(sil, in1); mir += vec3(0.9) * smoothstep(3.0, 0.0, abs(lv - 1.0)); }
  gc = mix(gc, mir, sil); ga = mix(ga, 1.0, sil);
  // spots of light on the skin
  vec3 hv = normalize(vec3(-0.42, -0.62, 0.95)); float sp = pow(max(0.0, dot(nw, hv)), 90.0), sp2 = pow(max(0.0, dot(nw, normalize(vec3(-0.9, 0.12, 0.8)))), 26.0);
  float spec = sp * 0.95; vec3 sc = vec3(1.0, 0.96, 0.86) * spec + vec3(1.0, 0.5, 0.18) * sp2 * 0.32 * uWarm;
  // enamel: thick paint, lit softly, with its own little relief
  vec4 pt = texture2D(uPaint, vec2(u, 1.0 - t)); float pa = pt.a;
  if (pa > 0.004) { vec3 pc = pt.rgb / pa; float rel = 0.0; if (uLow < 0.5) rel = pa - texture2D(uPaint, vec2(u + 0.004, 1.0 - t - 0.008)).a; float df = 0.52 + 0.5 * max(0.0, dot(nw, normalize(vec3(-0.45, -0.5, 0.75)))) + rel * 0.55; vec3 pl = pc * df * vec3(1.06, 0.98, 0.92) + env * 0.10 + fres * 0.10; gc = mix(gc, pl, pa); ga = mix(ga, 1.0, pa); }
  if (D.b > 0.02) { float v = smoothstep(0.1, 0.5, D.b); gc = gc * (1.0 + 0.10 * v) + vec3(0.10, 0.11, 0.13) * v; ga = max(ga, 0.22 * v); sc += vec3(1.0) * pow(max(0.0, dot(nw, normalize(vec3(-0.3, -0.75, 0.8)))), 30.0) * 0.35 * v; }
  // glitter: every grain is a tiny mirror with its own tilt
  if (D.g > 0.02) {
    vec2 cell = vec2(floor(u * 170.0), floor(p.y / 3.1)), fc = vec2(fract(u * 170.0), fract(p.y / 3.1)) - 0.5; float h1 = hash(cell), h2 = hash(cell + 17.3), h3 = hash(cell + 41.9);
    if (h3 < D.g * 1.15) { vec3 gl = band(1.0, vec2(u, t)).rgb; vec3 gn = normalize(nw + vec3(h1 - 0.5, h2 - 0.5, 0.0) * 1.5); float w = pow(max(0.0, dot(gn, hv)), 7.0) + pow(max(0.0, dot(gn, normalize(vec3(0.7, -0.3, 0.7)))), 16.0); gl = mix(gl, 0.55 + 0.45 * cos(TAU * (h1 + vec3(0.0, 0.33, 0.67))), uShard); float cov = smoothstep(0.62, 0.36, length(fc) + (h1 - 0.5) * 0.25); gc = mix(gc, gl * (0.42 + 1.9 * w), cov); ga = mix(ga, 1.0, cov); sc += gl * pow(w, 5.0) * cov * 0.8; }
  }
  col = mix(col, gc, ga); A = A + ga * (1.0 - A); col *= 1.0; vec3 outc = col * A;
  // heat shines from inside: thickest at the rim, so it reads as a volume
  if (heat > 0.13) { float hh = heat + (0.10 - fres * 0.16) * step(0.3, heat); float cord = sin(u * 37.7 + sin(t * 9.0) * 1.6) * 0.5 + sin(u * 81.7 - t * 14.0) * 0.3 + sin(u * 18.85 + t * 5.0) * 0.5; hh += cord * 0.055; vec3 e = burn(hh); float ea = smoothstep(0.13, 0.42, heat) * (0.93 - 0.45 * thin * (1.0 - fres)); outc = mix(outc, e * (0.90 + 0.22 * nw.z) , ea); A = mix(A, 1.0, ea); outc += e * smoothstep(0.8, 1.2, heat) * 0.08; }
  outc += sc * (1.0 - 0.5 * smoothstep(0.4, 0.9, heat)); A = clamp(max(A, max(sc.r, sc.b) * 0.9), 0.0, 1.0);
  gl_FragColor = vec4(min(outc, vec3(1.0)), A) * aa * uFade;
}`;

let serial = 0;
export class Lathe {
  readonly go: Phaser.GameObjects.Shader; body: Body; zoom = 1; spin = 0; warm = 1; fade = 1; shard = 0; low = 0;
  /** liquid inside: plane nx, ny, nz, d in body px; w ≥ 999 = none */
  pool: [number, number, number, number] = [0, 0, 0, 999];
  readonly paintCv: HTMLCanvasElement; readonly paint: CanvasRenderingContext2D;
  /** silver 0…1, glitter, varnish, glitter colour, lacquer colour: one cell per GU × GV */
  silver = new Float32Array(GU * GV); glit = new Float32Array(GU * GV); varn = new Float32Array(GU * GV); gcol = new Uint8Array(GU * GV * 3).fill(255); tint = new Float32Array(GU * GV * 3).fill(1);
  private pcv: HTMLCanvasElement; private pc: CanvasRenderingContext2D; private pd: ImageData; private dcv: HTMLCanvasElement; private dc: CanvasRenderingContext2D; private dd: ImageData; private keys: string[]; private dirtyP = true; private dirtyD = true; private dirtyB = true;
  constructor(private scene: Phaser.Scene, x: number, y: number) {
    const id = serial++; this.keys = ['prof', 'paint', 'data'].map((k) => `glass.lathe.${k}.${id}`);
    [this.pcv, this.pc] = canvas(64, 4); this.pd = this.pc.createImageData(64, 4); [this.paintCv, this.paint] = canvas(PU, PV); [this.dcv, this.dc] = canvas(GU, GV * 3); this.dd = this.dc.createImageData(GU, GV * 3); this.pd.data.fill(255); this.dd.data.fill(255);
    [this.pcv, this.paintCv, this.dcv].forEach((c, i) => scene.textures.addCanvas(this.keys[i], c)); const z = new Float32Array(N); this.body = { L: 100, q: z, ox: z, oy: z, rib: z, ribs: { n: 0, tw: 0, dia: 0 } };
    this.go = scene.add.shader({ name: 'glassLathe', fragmentSource: FRAG, setupUniforms: (set: (n: string, v: unknown) => void) => {
      const g = this.go, r = this.body.ribs; set('uProf', 0); set('uPaint', 1); set('uData', 2); set('uL', this.body.L); set('uZoom', this.zoom); set('uRot', g.rotation); set('uSpin', this.spin); set('uWarm', this.warm); set('uTime', (scene.time.now / 1000) % 600); set('uFade', this.fade); set('uShard', this.shard); set('uLow', this.low); set('uPool', this.pool); set('uRib', [r.n, r.tw, r.dia]);
    } } as unknown as Phaser.Types.GameObjects.Shader.ShaderQuadConfig, x, y, QW, QH, this.keys).setOrigin(0.5, PAD / QH);
    const sync = (): void => this.flush(); scene.events.on('prerender', sync); this.go.once('destroy', () => { scene.events.off('prerender', sync); this.keys.forEach((k) => scene.textures.remove(k)); });
  }
  setBody(b: Body): this { this.body = b; this.dirtyB = true; return this; }
  touchPaint(): void { this.dirtyP = true; } touchData(): void { this.dirtyD = true; } touchBody(): void { this.dirtyB = true; }
  /** forget everything on the wall */
  clean(): void { this.silver.fill(0); this.glit.fill(0); this.varn.fill(0); this.tint.fill(1); this.paint.clearRect(0, 0, PU, PV); this.pool = [0, 0, 0, 999]; this.shard = 0; this.dirtyD = this.dirtyP = true; }
  /** uploads what changed */
  flush(): void {
    const up = (i: number): void => { (this.scene.textures.get(this.keys[i]) as Phaser.Textures.CanvasTexture).refresh(); };
    { // the bend turns with the glass, so this small one goes up whenever it is bent
      const b = this.body, d = this.pd.data, cs = Math.cos(this.spin), sn = Math.sin(this.spin), n = b.q.length;
      if (this.dirtyB || this.bends()) { this.dirtyB = false; for (let i = 0; i < 64; i++) { const f = (i / 63) * (n - 1), k = Math.min(n - 2, Math.floor(f)), t = f - k, at = (a: ArrayLike<number>): number => a[k] + (a[k + 1] - a[k]) * t, q = Math.round(clamp(at(b.q) / 62500) * 65535), o = Math.round(clamp((at(b.ox) * cs - at(b.oy) * sn) / 400 + 0.5) * 65535); d[i * 4] = q >> 8; d[i * 4 + 1] = q & 255; d[i * 4 + 2] = b.T ? clamp(at(b.T) / 1.25) * 255 : 0; const j = 256 + i * 4; d[j] = o >> 8; d[j + 1] = o & 255; d[j + 2] = at(b.rib) * 255; d[512 + i * 4] = b.thin ? clamp(at(b.thin)) * 255 : 0; } this.pc.putImageData(this.pd, 0, 0); up(0); }
    }
    if (this.dirtyP) { this.dirtyP = false; up(1); }
    if (this.dirtyD) { this.dirtyD = false; const d = this.dd.data, B = GU * GV * 4; for (let i = 0; i < GU * GV; i++) { const j = i * 4; d[j] = this.silver[i] * 255; d[j + 1] = this.glit[i] * 255; d[j + 2] = this.varn[i] * 255; for (let c = 0; c < 3; c++) { d[B + j + c] = this.gcol[i * 3 + c]; d[2 * B + j + c] = this.tint[i * 3 + c] * 255; } } this.dc.putImageData(this.dd, 0, 0); up(2); }
  }
  private bends(): boolean { const b = this.body, n = b.ox.length; for (let i = 0; i < n; i += 5) if (Math.abs(b.ox[i]) + Math.abs(b.oy[i]) > 0.3) return true; return false; }
  /** screen (or parent) point → place on the front wall; null = missed. t 0…1 along the axis, u 0…1 around */
  pick(x: number, y: number): { u: number; t: number; R: number } | null {
    const g = this.go, a = -g.rotation, dx = (x - g.x) / g.scaleX, dy = (y - g.y) / g.scaleY, lx = (dx * Math.cos(a) - dy * Math.sin(a)) / this.zoom, ly = (dx * Math.sin(a) + dy * Math.cos(a)) / this.zoom, t = ly / this.body.L; if (t < 0.02 || t > 0.995) return null; const R = this.radius(t), k = (lx - this.offset(t)) / R; if (Math.abs(k) > 0.97) return null; const u = (Math.asin(k) + this.spin) / (Math.PI * 2); return { u, t, R };
  }
  radius(t: number): number { const q = this.body.q, f = clamp(t) * (q.length - 1), k = Math.min(q.length - 2, Math.floor(f)); return Math.sqrt(Math.max(1, q[k] + (q[k + 1] - q[k]) * (f - k))); }
  offset(t: number): number { const { ox, oy } = this.body, i = Math.round(clamp(t) * (ox.length - 1)); return ox[i] * Math.cos(this.spin) - oy[i] * Math.sin(this.spin); }
  /** every wall cell with its place inside the (unbent) body: for silver and dipping */
  eachCell(f: (i: number, x: number, y: number, z: number) => void): void { for (let v = 0; v < GV; v++) { const t = (v + 0.5) / GV, R = this.radius(t), y = t * this.body.L; for (let u = 0; u < GU; u++) { const a = (u / GU) * Math.PI * 2 - this.spin; f(v * GU + u, Math.sin(a) * R, y, Math.cos(a) * R); } } }
  destroy(): void { this.go.destroy(); }
}

/** the living glass, resampled evenly for the shader */
export function liveBody(g: Glass, b: { L: number; q: Float32Array; ox: Float32Array; oy: Float32Array; T: Float32Array; thin: Float32Array; rib: Float32Array; ribs: Body['ribs'] }): void {
  b.L = g.L; b.ribs = g.ribs; let k = 0; const M = b.q.length;
  for (let j = 0; j < M; j++) {
    const s = (j / (M - 1)) * g.L; while (k < N - 2 && g.s[k + 1] < s) k++;
    const t = clamp((s - g.s[k]) / (g.s[k + 1] - g.s[k])), e = (a: Float32Array): number => a[k] + (a[k + 1] - a[k]) * t;
    b.q[j] = s < g.s[0] ? PIPE * PIPE : s > g.s[N - 1] ? (g.q[N - 1] * (g.L - s)) / (g.L - g.s[N - 1]) : e(g.q); b.ox[j] = e(g.ox); b.oy[j] = e(g.oy); b.T[j] = e(g.T); b.rib[j] = e(g.rib); b.thin[j] = clamp((0.42 - e(g.wall)) / 0.26);
  }
}
export const emptyBody = (M = 64) => { const f = (): Float32Array => new Float32Array(M); return { L: 100, q: f(), ox: f(), oy: f(), T: f(), thin: f(), rib: f(), ribs: { n: 0, tw: 0, dia: 0 } }; };
