import Phaser from 'phaser';
import { quality } from '../core/quality';
import { H, W } from '../core/style';
import { canvas, clamp, lerp, mix, noise1, rng } from '../forest/paint';
import { MOODS, PHASE_MOOD, type Mood, type MountainPalette } from './palette';

/**
 * AURORA — curtains hung in the sky. Each one is a ribbon folded in depth: its lower hem is a curve that doubles back on itself, light rises from
 * the hem in fine vertical rays, folds overlap and flare. Drawn as a few additive strips (two draw calls, no full-screen shader), so it runs anywhere.
 * It is also the lamp of the whole place: `lit()` lets snow, ice, people take its colour, `colorAt(x)` tells the colour above x.
 * A game can steer it (mood, energy, wind, pulse, ignite) and paint into it: `ribbon(points)` hangs a new curtain along a finger's stroke.
 */
export interface AuroraOpts {
  mood?: Mood;
  /** y of the hems (screen) and height of the rays */
  y?: number; h?: number;
  /** natural curtains, 0…3 */
  curtains?: number;
  energy?: number; depth?: number; seed?: number;
  /** scroll factor (0 = fixed to the screen); a sky is far away */
  factor?: number;
}
export type Colors = readonly [number, number, number];
export interface RibbonOpts { mood?: Mood; colors?: Colors; h?: number; alpha?: number; /** how much the hem sways, px */ sway?: number }
export interface Ribbon {
  /** hem of the curtain, in screen coordinates; push points while a finger draws, then call `touch()` */
  points: { x: number; y: number }[]; colors: Colors; h: number; alpha: number; sway: number;
  extend(x: number, y: number): void; touch(): void; fade(ms?: number, done?: () => void): void; destroy(): void;
}
export interface Aurora {
  readonly mood: Mood; setMood(m: Mood, ms?: number): void;
  /** 0 = dark sky, 1 = a good night, up to 1.6 */
  energy: number;
  /** −1…1: which way the rays run, how fast */
  wind: number;
  /** strength of the natural curtains, 0…1 (put it to 0 to paint on an empty sky) */
  calm: number;
  /** a ring of brighter light runs through the curtains from (x, y) */
  pulse(x: number, y?: number, power?: number): void;
  /** the sky catches fire from x outwards */
  ignite(ms: number, x?: number, done?: () => void): void; douse(): void; finish(): void;
  /** hang a curtain along a line of points */
  ribbon(points: { x: number; y: number }[], o?: RibbonOpts): Ribbon;
  readonly ribbons: readonly Ribbon[]; clear(ms?: number): void;
  /** the colour of the light under x, already dimmed by how bright it is there */
  colorAt(x: number): number;
  /** overall brightness now, 0…1 */
  readonly glow: number;
  /** let an image take the light: `add` = an ADD copy laid over the art, otherwise a multiply tint for sprites */
  lit(im: Phaser.GameObjects.Image, k?: number, o?: { add?: boolean; base?: number }): () => void;
}

const N = 46, RAYS = 'mountain.sky.rays', VEIL = 'mountain.sky.veil', BINS = 9;
/** rays: 512 columns of light, each with its own length and brightness, sharp at the hem and fading upwards. Tiles sideways. */
export function ensureAuroraTextures(scene: Phaser.Scene): void {
  if (!scene.textures.exists(RAYS)) {
    const w = 512, h = 256, [cv, c] = canvas(w, h), im = c.createImageData(w, h), d = im.data, r = rng(77), per = (n: number) => { const a = Array.from({ length: n }, () => r()); return (x: number) => { const q = (x / w) * n, i = Math.floor(q), f = q - i, s = f * f * (3 - 2 * f); return a[i % n] * (1 - s) + a[(i + 1) % n] * s; }; }, o1 = per(9), o2 = per(27), o3 = per(74), o4 = per(170), l1 = per(13), l2 = per(48);
    for (let x = 0; x < w; x++) {
      const b = 0.16 + 1.7 * Math.pow(clamp(o1(x) * 0.3 + o2(x) * 0.3 + o3(x) * 0.28 + o4(x) * 0.2), 2.1), L = 0.15 + 0.34 * l1(x) + 0.26 * l2(x), hem = 0.06 + 0.06 * o3(x);
      for (let y = 0; y < h; y++) { const t = 1 - (y + 0.5) / h, rise = t < hem ? Math.pow(t / hem, 1.6) : 1, u = Math.max(0, t - hem), a = rise * (0.62 * Math.exp(-u / (L * 0.42)) + 0.38 * Math.exp(-u / L)) * b * clamp((1 - t) * 5), i = (y * w + x) * 4, v = clamp(a) * 255; d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = v; }
    }
    c.putImageData(im, 0, 0); scene.textures.addCanvas(RAYS, cv);
  }
  if (!scene.textures.exists(VEIL)) {
    const w = 64, h = 128, [cv, c] = canvas(w, h), im = c.createImageData(w, h), d = im.data; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const t = 1 - (y + 0.5) / h, a = Math.pow(Math.sin(Math.PI * Math.pow(t, 0.62)), 2) * (0.86 + 0.14 * Math.sin((x / w) * Math.PI * 2)), i = (y * w + x) * 4; d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = a * 255; } c.putImageData(im, 0, 0); scene.textures.addCanvas(VEIL, cv);
  }
}
interface Strip { rope: Phaser.GameObjects.Rope; rep: number; run: number; k: number; veil: boolean }
const rgbMix = mix;
/** catmull-rom through the finger's points, evenly spaced */
function smooth(p: { x: number; y: number }[], n: number): Float32Array {
  const out = new Float32Array(n * 2); if (!p.length) return out; const L = [0]; for (let i = 1; i < p.length; i++) L.push(L[i - 1] + Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y)); const T = L[L.length - 1] || 1; let k = 0;
  for (let i = 0; i < n; i++) { const d = (i / (n - 1)) * T; while (k < p.length - 2 && L[k + 1] < d) k++; const b = p[k], c = p[Math.min(k + 1, p.length - 1)], a = p[Math.max(0, k - 1)], e = p[Math.min(p.length - 1, k + 2)], t = clamp((d - L[k]) / (L[Math.min(k + 1, p.length - 1)] - L[k] || 1)), f = (q: number, r: number, s: number, u: number) => 0.5 * (2 * r + (s - q) * t + (2 * q - 5 * r + 4 * s - u) * t * t + (3 * r - q - 3 * s + u) * t * t * t); out[i * 2] = f(a.x, b.x, c.x, e.x); out[i * 2 + 1] = f(a.y, b.y, c.y, e.y); }
  // two passes of smoothing: a trembling finger still hangs a calm curtain
  for (let q = 0; q < 2; q++) for (let i = 1; i < n - 1; i++) for (const j of [0, 1]) out[i * 2 + j] = out[i * 2 + j] * 0.5 + (out[i * 2 - 2 + j] + out[i * 2 + 2 + j]) * 0.25;
  return out;
}

export function addAurora(scene: Phaser.Scene, P: MountainPalette, o: AuroraOpts = {}): Aurora {
  ensureAuroraTextures(scene);
  const depth = o.depth ?? -960, factor = o.factor ?? 0, Y0 = o.y ?? H * 0.4, H0 = o.h ?? H * 0.42, seed = o.seed ?? 1, nz = noise1(seed * 7 + 3), nCur = o.curtains ?? 3;
  let mood: Mood = o.mood ?? PHASE_MOOD[P.phase], from: Colors = MOODS[mood], to: Colors = MOODS[mood], cur: [number, number, number] = [...MOODS[mood]], mt = 1, mms = 1, t = seed * 31, level: number = quality.level;
  const bins = new Float32Array(BINS * 3), binW = new Float32Array(BINS), bcol = new Uint32Array(BINS), sm = new Float32Array(BINS * 3); let total = 0;
  const pulses: { x: number; y: number; t: number; p: number }[] = []; let fire: { r: number; ms: number; x: number; done?: () => void } | null = null, dark = false, front = 9999;
  const strips = (specs: [number, number, number, boolean][]): Strip[] => specs.map(([rep, run, k, veil]) => { const rope = scene.add.rope(0, 0, veil ? VEIL : RAYS, undefined, Array.from({ length: N }, () => ({ x: 0, y: 0 }))).setBlendMode(Phaser.BlendModes.ADD).setDepth(depth + (veil ? 0 : 0.1)).setScrollFactor(factor); rope.updateVertices(); (rope as unknown as { preUpdate(): void }).preUpdate = () => undefined; return { rope, rep, run, k, veil }; });
  const hx = new Float32Array(N), hy = new Float32Array(N), hh = new Float32Array(N), ha = new Float32Array(N), hl = new Float32Array(N), ln = new Float32Array(N);

  /** hem (hx, hy), height hh, brightness ha → vertices of every strip */
  const lay = (ss: Strip[], cols: Colors, span: number, shine: number, lean = 0): void => {
    const fan = lean ? -0.05 : -0.16; // rays run together towards the zenith
    let len = 0;
    for (let i = 0; i < N; i++) { const a = Math.max(0, i - 1), b = Math.min(N - 1, i + 1), dx = hx[b] - hx[a], dy = hy[b] - hy[a], l = Math.hypot(dx, dy) || 1; if (i) len += Math.hypot(hx[i] - hx[i - 1], hy[i] - hy[i - 1]); ln[i] = len; const flat = Math.abs(dx) / l; hl[i] = (1 - flat) * (dx >= 0 ? 1 : -1) * (dy > 0 ? 1 : -1) * lean; ha[i] *= lean ? clamp(0.55 / (flat + 0.2), 0.62, 1.5) : 1.2 * clamp(Math.abs(dx) / 40 - 0.04) ** 2 * clamp(0.75 / (flat + 0.1), 0.8, 1.5); }
    const hem = rgbMix(cols[1], cols[0], 0.55), body = cols[1], top = cols[2];
    for (const s of ss) {
      const R = s.rope, v = R.vertices as unknown as Float32Array, uv = R.uv as unknown as Float32Array, c = R.colors as unknown as Uint32Array, al = R.alphas as unknown as Float32Array, sh = (t * s.run) % 1; R.dirty = false; if (!R.visible) continue;
      for (let i = 0; i < N; i++) { const h = hh[i] * (s.veil ? 1.25 : 1), dn = s.veil ? hh[i] * 0.3 : 0, j = i * 4, u = (ln[i] / span) * s.rep + sh; v[j] = hx[i] + hl[i] * h + (hx[i] - W / 2) * fan; v[j + 1] = hy[i] - h; v[j + 2] = hx[i]; v[j + 3] = hy[i] + dn; uv[j] = uv[j + 2] = u; uv[j + 1] = 0.998; uv[j + 3] = 0.002; const a = clamp(ha[i] * s.k * shine); al[i * 2] = a; al[i * 2 + 1] = a; c[i * 2] = s.veil ? body : top; c[i * 2 + 1] = s.veil ? body : hem; }
    }
    // what falls on the ground
    for (let i = 0; i < N; i++) { const b = Math.floor((hx[i] / W) * BINS); if (b < 0 || b >= BINS) continue; const a = ha[i] * shine; bins[b * 3] += ((body >> 16) & 255) * a; bins[b * 3 + 1] += ((body >> 8) & 255) * a; bins[b * 3 + 2] += (body & 255) * a; binW[b] += a; }
  };
  const lift = (x: number, y: number): number => { let a = 0; for (const q of pulses) { const d = Math.hypot(x - q.x, (y - q.y) * 0.6) - q.t * 560; a += q.p * Math.exp(-(d * d) / 9000) * Math.exp(-q.t * 1.1); } return a; };
  const lit0 = (x: number, y: number): number => (front > 9000 ? 1 : clamp((front - Math.hypot(x - (fire?.x ?? W / 2), (y - Y0) * 0.4)) / 210));

  interface Nat { ss: Strip[]; i: number }
  const nat: Nat[] = Array.from({ length: nCur }, (_, i) => ({ i, ss: strips([[1, 0, 0.3, true], [1.0, 0.0105 + i * 0.003, 0.95, false], [1.9, -0.0082 - i * 0.002, 0.6, false]]) }));
  const hang = (c: Nat): void => {
    const i = c.i, ph = i * 2.3 + seed, F = [1.25, 0.95, 1.8][i], A = [205, 250, 120][i], dy = [0, -H0 * 0.34, H0 * 0.2][i], T = t * (0.8 + i * 0.15), size = [1, 0.8, 0.6][i], k = [1.5, 1.0, 0.85][i], e = A_.energy;
    for (let j = 0; j < N; j++) {
      const s = j / (N - 1), a = s * F * Math.PI * 2 + ph + T * 0.11, x = lerp(-150, W + 150, s) + Math.sin(a) * A + Math.sin(a * 2.3 - T * 0.17) * 26, d = Math.cos(a);
      const y = Y0 + dy + (s - 0.5) * [-150, 120, -90][i] + d * [74, 60, 40][i] + Math.sin(s * 5.1 - T * 0.13 + i) * 40 + nz(s * 9 + T * 0.35) * 9, w = lift(x, y);
      hx[j] = x; hy[j] = y - w * 26; hh[j] = H0 * size * (0.8 + 0.34 * nz(s * 4 + T * 0.09 + i * 9) + 0.12 * d) * (0.72 + 0.28 * Math.min(1.3, e)) * (1 + w * 0.22) * (0.35 + 0.65 * lit0(x, y));
      const flow = 0.58 + 0.62 * nz(s * 3.4 - T * 0.16 + i * 17) + 0.2 * nz(s * 11 + T * 0.5); ha[j] = clamp(flow, 0.09, 1.35) * k * Math.sin(Math.PI * clamp(s * 1.02)) ** 0.35 * (1 + w * 1.5) * lit0(x, y);
    }
    lay(c.ss, cur, 1020, e * A_.calm * P.aurora);
  };

  const list: (Ribbon & { hem: Float32Array; ss: Strip[]; gain: number; born: number; len: number; ph: number })[] = [];
  const drape = (r: (typeof list)[number]): void => {
    const T = t * 0.9 + r.ph; for (let j = 0; j < N; j++) { const s = j / (N - 1), sw = r.sway, bx = r.hem[j * 2], by = r.hem[j * 2 + 1], w = lift(bx, by); hx[j] = bx + Math.sin(s * 7 + T * 0.6) * sw; hy[j] = by + Math.sin(s * 5 - T * 0.45) * sw * 0.7 - w * 22; hh[j] = r.h * (0.86 + 0.26 * nz(s * 5 + T * 0.13)) * (1 + w * 0.25) * (0.3 + 0.7 * r.born); ha[j] = (0.82 + 0.42 * nz(s * 4 - T * 0.3)) * clamp(Math.sin(Math.PI * clamp(s * 0.97 + 0.015)) * 2.6) * (1 + w * 1.4) * lit0(bx, by); }
    lay(r.ss, r.colors, 760, r.alpha * r.gain * Math.min(1.25, 0.35 + 0.65 * A_.energy) * r.born * Math.max(0.75, P.aurora), 0.34);
  };

  const lits: { im: Phaser.GameObjects.Image; k: number; add: boolean; base: number }[] = []; let fn = 0;
  const at = (x: number): [number, number, number] => { const q = clamp((x / W) * BINS - 0.5, 0, BINS - 1.001), i = Math.floor(q), f = q - i, g = (j: number) => sm[i * 3 + j] * (1 - f) + sm[i * 3 + 3 + j] * f; return [g(0), g(1), g(2)]; };
  const pack = (c: [number, number, number], k: number): number => (Math.min(255, c[0] * k) << 16) | (Math.min(255, c[1] * k) << 8) | Math.min(255, c[2] * k);
  const mul = (a: number, b: number): number => { let q = 0; for (const s of [16, 8, 0]) q |= Math.round((((a >> s) & 255) * ((b >> s) & 255)) / 255) << s; return q; };
  const shine = (l: (typeof lits)[number]): void => { const im = l.im, f = im.scrollFactorX, x = im.x - (f ? scene.cameras.main.scrollX * f : 0), w = im.displayWidth, x0 = x - w * im.originX; if (l.add) { const a = pack(at(x0), l.k), b = pack(at(x0 + w), l.k); im.setTint(a, b, a, b); return; } const c = at(x0 + w / 2), g = clamp((c[0] + c[1] + c[2]) / 420), m = Math.max(c[0], c[1], c[2], 1); im.setTint(mul(l.base, mix(P.sprite, pack(c, 255 / m), l.k * g))); };

  const A_ = {
    energy: o.energy ?? 1, wind: 0, calm: 1, get mood() { return mood; }, get glow() { return clamp(total); }, get ribbons() { return list; },
    setMood(m: Mood, ms = 1800) { mood = m; from = [...cur]; to = MOODS[m]; mt = ms <= 0 ? 1 : 0; mms = Math.max(1, ms); if (mt) cur = [...to]; },
    pulse(x: number, y = Y0, power = 1) { if (pulses.length > 5) pulses.shift(); pulses.push({ x, y, t: 0, p: power }); },
    ignite(ms: number, x = W / 2, done?: () => void) { dark = false; front = 0; fire = { r: 0, ms, x, done }; }, douse() { dark = true; front = 0; fire = null; },
    finish() { const d = fire?.done; fire = null; dark = false; front = 9999; d?.(); },
    ribbon(points: { x: number; y: number }[], q: RibbonOpts = {}): Ribbon {
      const ss = strips(level === 2 ? [[1, 0, 0.42, true], [1, 0.012, 1.15, false]] : [[1, 0, 0.36, true], [1, 0.012, 1.05, false], [2.1, -0.01, 0.55, false]]);
      const r = { points, colors: q.colors ?? MOODS[q.mood ?? mood], h: q.h ?? H0 * 0.62, alpha: q.alpha ?? 1, sway: q.sway ?? 7, hem: smooth(points, N), ss, gain: 1, born: 0, len: 0, ph: list.length * 1.9,
        extend(x: number, y: number) { const p = r.points[r.points.length - 1]; if (p && Math.hypot(p.x - x, p.y - y) < 7) return; r.points.push({ x, y }); r.touch(); }, touch() { r.hem = smooth(r.points, N); },
        fade(ms = 900, done?: () => void) { scene.tweens.add({ targets: r, gain: 0, duration: ms, onComplete: () => { r.destroy(); done?.(); } }); }, destroy() { ss.forEach((s) => s.rope.destroy()); const i = list.indexOf(r); if (i >= 0) list.splice(i, 1); } };
      list.push(r); return r;
    },
    clear(ms = 700) { [...list].forEach((r) => (ms ? r.fade(ms) : r.destroy())); },
    colorAt: (x: number) => pack(at(x), 1),
    lit(im: Phaser.GameObjects.Image, k = 0.7, q: { add?: boolean; base?: number } = {}) { const l = { im, k, add: !!q.add, base: q.base ?? 0xffffff }; lits.push(l); shine(l); const off = () => { const i = lits.indexOf(l); if (i >= 0) lits.splice(i, 1); }; im.once('destroy', off); return off; },
  };
  quality.bind(scene, (l) => { level = l; nat.forEach((c, i) => c.ss.forEach((s, j) => s.rope.setVisible(l < 2 || (i < 2 && j < 2)))); });
  const tick = (_: number, ms: number): void => {
    const dt = Math.min(ms, 60) / 1000; t += dt * (1 + Math.abs(A_.wind) * 2.2); fn++;
    if (mt < 1) { mt = Math.min(1, mt + (dt * 1000) / mms); const e = mt * mt * (3 - 2 * mt); cur = [0, 1, 2].map((i) => mix(from[i], to[i], e)) as typeof cur; }
    for (let i = pulses.length - 1; i >= 0; i--) if ((pulses[i].t += dt) > 3) pulses.splice(i, 1);
    if (fire) { fire.r += (dt * 1000) / fire.ms; const e = fire.r; front = (e * e * (3 - 2 * Math.min(1, e))) * 1050; if (e >= 1) A_.finish(); } else if (dark) front = 0;
    bins.fill(0); binW.fill(0); for (const c of nat) if (c.ss[0].rope.visible) hang(c); for (const r of list) { r.born = Math.min(1, r.born + dt * 1.6); drape(r); }
    total = 0; const q = Math.min(1, dt * 3.2); for (let b = 0; b < BINS; b++) { for (let j = 0; j < 3; j++) { const l = bins[b * 3 + Math.max(0, 0) + j], a = b ? bins[b * 3 - 3 + j] : l, z = b < BINS - 1 ? bins[b * 3 + 3 + j] : l, v = (l * 0.5 + (a + z) * 0.25) * 0.105; sm[b * 3 + j] += (v - sm[b * 3 + j]) * q; } total += Math.max(sm[b * 3], sm[b * 3 + 1], sm[b * 3 + 2]) / (190 * BINS); bcol[b] = 0; }
    if (fn % 2 === 0 || fire) for (const l of lits) if (l.im.visible) shine(l);
  };
  tick(0, 16); scene.events.on('update', tick); scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { scene.events.off('update', tick); for (const k of [RAYS, VEIL]) if (scene.textures.exists(k)) scene.textures.remove(k); });
  return A_ as Aurora;
}
