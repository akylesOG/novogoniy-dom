import Phaser from 'phaser';
import { H, W } from '../../core/style';
import {
  blob, bough, bury, canvas, forestPalette, gouache, mix, paintBush, paintLanternPost, paintTree, rgba, rng, snowLoad, taper, trunk, warmLight, LANTERN, type ForestPalette, type Species, type TreeStamp,
} from '../../forest';
import { lerp, type Ctx, type Rng } from '../../forest/paint';
import type { RouteId } from './course';

/** Everything painted for the trail. Baked once per run with the forest kit's brushes, freed on shutdown. */
export type Baker = { P: ForestPalette; put(name: string, src: HTMLCanvasElement): string; key(name: string): string };

export function baker(scene: Phaser.Scene, P: ForestPalette): Baker {
  const made: string[] = [];
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => made.forEach((k) => scene.textures.exists(k) && scene.textures.remove(k)));
  return { P, key: (n) => `ski.${n}`, put(name, src) { const k = `ski.${name}`; if (scene.textures.exists(k)) scene.textures.remove(k); scene.textures.addCanvas(k, src); made.push(k); return k; } };
}

export function routePalette(route: RouteId): ForestPalette {
  if (route === 'birch') return forestPalette('day');
  if (route === 'evening') return forestPalette('night');
  const P = forestPalette('dusk'); // a storm rolling over a low sun
  return { ...P, sky: [0x232a58, 0x4b4a86, 0x9a7aa0, 0xe8b49c], haze: 0x9c8fb8, snow: 0xb2a9da, stars: 0.12, haloA: 0.6 };
}

const SPECIES: Record<RouteId, [Species, number, number][]> = { // species, height, spread
  birch: [['birch', 820, 0], ['birch', 900, 0], ['birch', 760, 0], ['spruce', 640, 0.2], ['pine', 880, 0]],
  evening: [['spruce', 900, 0.17], ['spruce', 760, 0.2], ['pine', 920, 0], ['spruce', 600, 0.23], ['birch', 820, 0]],
  ridge: [['spruce', 700, 0.2], ['spruce', 520, 0.24], ['dead', 520, 0], ['pine', 760, 0], ['spruce', 860, 0.17]],
};
const WEIGHT: Record<RouteId, number[]> = { birch: [4, 4, 4, 1.4, 1], evening: [4, 4, 2, 3, 0.8], ridge: [3, 4, 2, 1.6, 2] };

const pick = (r: Rng, w: number[]) => { let t = r() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < w.length; i++) { t -= w[i]; if (t <= 0) return i; } return 0; };
/** hills that repeat every `w` px */
const wave = (w: number, r: Rng) => { const p = [r() * 7, r() * 7, r() * 7], k = (Math.PI * 2) / w; return (x: number) => Math.sin(x * k * 2 + p[0]) * 0.5 + Math.sin(x * k * 3 + p[1]) * 0.3 + Math.sin(x * k * 7 + p[2]) * 0.2; };

export function paintSky(P: ForestPalette, seed: number, w: number, h: number, orb: { x: number; y: number }, disc = true): HTMLCanvasElement {
  const [cv, c] = canvas(w, h), r = rng(seed * 31 + 7), g = c.createLinearGradient(0, 0, 0, h), ox = orb.x * w, oy = orb.y * h, R = (P.orbR * w) / W;
  g.addColorStop(0, rgba(P.sky[0])); g.addColorStop(0.36, rgba(P.sky[1])); g.addColorStop(0.7, rgba(P.sky[2])); g.addColorStop(1, rgba(P.sky[3])); c.fillStyle = g; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 26; i++) {
    const y = h * (0.08 + r() * 0.75), x = r() * w, l = w * (0.16 + r() * 0.34), near = Math.max(0, 1 - Math.hypot(x - ox, y - oy) / (w * 0.8));
    c.fillStyle = rgba(mix(mix(P.sky[2], P.sky[1], r()), P.halo, near * 0.75), 0.1 + near * 0.08);
    for (let k = -4; k <= 4; k++) blob(c, x + k * l * 0.2, y + (r() - 0.5) * 7, l * 0.24, h * 0.012 * (5 - Math.abs(k)) * 0.6);
  }
  gouache(c, 0, 0, w, h, { n: Math.round((w * h) / 90), size: 17, angle: -0.12, spread: 0.5, jitter: 0.045, alpha: 0.34, seed });
  c.globalCompositeOperation = 'lighter';
  for (const [k, a] of [[9, 0.42], [4.2, 0.4], [2, 0.5]]) { const q = c.createRadialGradient(ox, oy, 0, ox, oy, R * k); q.addColorStop(0, rgba(P.halo, a * P.haloA)); q.addColorStop(0.4, rgba(P.halo, a * 0.3 * P.haloA)); q.addColorStop(1, rgba(P.halo, 0)); c.fillStyle = q; c.fillRect(0, 0, w, h); }
  c.globalCompositeOperation = 'source-over';
  if (disc) { const m = c.createRadialGradient(ox + R * 0.2, oy - R * 0.24, R * 0.07, ox, oy, R); m.addColorStop(0, rgba(mix(P.orb, 0xffffff, 0.5))); m.addColorStop(0.75, rgba(P.orb)); m.addColorStop(1, rgba(mix(P.orb, P.halo, 0.45))); c.fillStyle = m; blob(c, ox, oy, R, R); }
  return cv;
}

const small = new WeakMap<TreeStamp, HTMLCanvasElement>();
export function plant(c: Ctx, s: TreeStamp, x: number, base: number, h: number, flip = false): void {
  const k = h / s.h; let img: HTMLCanvasElement = s.img, q = 1;
  if (k < 0.55) { q = 0.5; let m = small.get(s); if (!m) { const [a, ac] = canvas(s.img.width / 2, s.img.height / 2); ac.drawImage(s.img, 0, 0, a.width, a.height); small.set(s, (m = a)); } img = m; }
  c.save(); c.translate(x, base); c.scale(flip ? -k / q : k / q, k / q); c.drawImage(img, -s.cx * q, -s.base * q); c.restore();
}
export const bank = (route: RouteId, P: ForestPalette, seed: number, k = 1): TreeStamp[] => SPECIES[route].map(([s, h, spread], i) => paintTree(s, P, { h: h * k, seed: seed * 10 + i, spread: spread || undefined, snow: route === 'ridge' ? 1 : 0.86 }));

function wash(c: Ctx, col: number, a0: number, a1: number, y0: number, y1: number): void {
  const g = c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, rgba(col, a0)); g.addColorStop(1, rgba(col, a1));
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-atop'; c.fillStyle = g; c.fillRect(0, 0, c.canvas.width, c.canvas.height); c.restore();
}
/** crossfade the overhang [w, w+m] into the start so the strip repeats without a seam */
function seamless(src: HTMLCanvasElement, w: number, m: number): HTMLCanvasElement {
  const [o, c] = canvas(w, src.height); c.drawImage(src, 0, 0);
  const [e, ec] = canvas(m, src.height); ec.drawImage(src, -w, 0); ec.globalCompositeOperation = 'destination-in'; const g = ec.createLinearGradient(0, 0, m, 0); g.addColorStop(0, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)'); ec.fillStyle = g; ec.fillRect(0, 0, m, src.height);
  c.drawImage(e, 0, 0); return o;
}

export interface Strip { key: string; w: number; k: number; f: number; base: number; vy: number }
export interface TreeTex { key: string; cx: number; base: number; w: number; h: number; species: Species; sc: number }
export interface WorldArt { strips: Strip[]; trees: TreeTex[]; weights: number[]; stamps: TreeStamp[]; orb: { x: number; y: number } }

const TRACK_K = 1, LOW_K = 0.5;
export const TRACK_W = 1024, TRACK_H = 170, TRACK_UP = 44, LOW_H = 1150;

export function bakeWorld(b: Baker, route: RouteId, seed: number): WorldArt {
  const P = b.P, r = rng(seed * 104729 + 17), stamps = bank(route, P, seed), orb = route === 'birch' ? { x: 0.72, y: 0.2 } : route === 'evening' ? { x: 0.62, y: 0.17 } : { x: 0.76, y: 0.4 };
  b.put('sky', paintSky(P, seed, W * 0.5, H * 0.72 * 0.5, { x: orb.x, y: orb.y / 0.72 }));
  const w = WEIGHT[route], strips: Strip[] = [];
  for (const [n, f, W0, k, h0, h1, step, haze, vy] of [['far', 0.05, 1300, 0.5, 170, 290, 24, 0.82, 0.05], ['mid', 0.15, 1500, 0.5, 300, 470, 58, 0.6, 0.1], ['near', 0.36, 1700, 0.6, 470, 700, 128, 0.36, 0.2]] as const) {
    const top = h1 * 1.12, under = 330, th = top + under, [cv, c] = canvas(W0 * k, th * k), hill = wave(W0, r); c.scale(k, k);
    const edge = (x: number) => top + hill(x) * 26, list: [number, number, number, number, boolean][] = [], ph = r() * 7;
    for (let x = 0; x < W0; x += step * (0.6 + r() * 0.9)) { const thick = 0.62 + 0.38 * Math.sin((x / W0) * Math.PI * 6 + ph); if (r() > 0.5 + 0.55 * thick) continue; list.push([x, edge(x) + r() * 18, lerp(h0, h1, r() * (0.55 + 0.45 * thick)), pick(r, w), r() < 0.35]); }
    list.sort((a, q) => a[1] - q[1]);
    for (const [x, y, h, i, fl] of list) for (const o of x < 350 ? [0, W0] : x > W0 - 350 ? [0, -W0] : [0]) plant(c, stamps[i], x + o, y, Math.min(h, y - 4), fl);
    wash(c, P.haze, haze * 0.78, haze, 0, top * k); wash(c, mix(P.haze, P.halo, 0.6), 0, 0.42 * haze + 0.12, (top - 280) * k, top * k);
    const g = c.createLinearGradient(0, top - 26, 0, th); g.addColorStop(0, rgba(mix(mix(P.snow, P.halo, 0.35), P.haze, haze * 0.75))); g.addColorStop(1, rgba(mix(P.snowShade, P.haze, haze * 0.5)));
    c.fillStyle = g; c.beginPath(); c.moveTo(0, th); for (let x = 0; x <= W0 + 16; x += 16) c.lineTo(x, edge(x) + 4); c.lineTo(W0 + 16, th); c.fill();
    if (n === 'near') { c.fillStyle = rgba(P.snowLit, 0.5); for (let i = 0; i < 40; i++) { const x = r() * W0, l = 40 + r() * 90; taper(c, [x, edge(x) + 14 + i * 5, x + l / 2, edge(x + l / 2) + 12 + i * 5, x + l, edge(x + l) + 14 + i * 5], 0.6, 3); } }
    b.put(n, cv); strips.push({ key: `ski.${n}`, w: W0, k, f, base: top, vy });
  }
  // the snowbank the near trees stand on
  hillTex(b, seed); trackTex(b, seed);
  const trees = stamps.map((s, i): TreeTex => {
    const [cv, c] = canvas(s.img.width, s.img.height + 26); c.drawImage(s.img, 0, 0); bury(c, P, s.cx, s.base, s.species === 'spruce' ? s.h * 0.26 : 96);
    b.put(`tree${i}`, cv); return { key: `ski.tree${i}`, cx: s.cx / cv.width, base: s.base / cv.height, w: cv.width, h: cv.height, species: s.species, sc: s.species === 'dead' ? 1 : 1.12 };
  });
  return { strips, trees, weights: w, stamps, orb };
}

function hillTex(b: Baker, seed: number): void {
  const P = b.P, m = 90, w = TRACK_W, h = 240, [cv, c] = canvas(w + m, h), r = rng(seed + 5), n = wave(w * 1.7, r);
  const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, rgba(mix(mix(P.snow, P.snowLit, 0.45), P.haze, 0.25))); g.addColorStop(0.35, rgba(mix(P.snow, P.haze, 0.1))); g.addColorStop(1, rgba(mix(P.snow, P.snowShade, 0.7)));
  c.fillStyle = g; c.beginPath(); c.moveTo(0, h); for (let x = 0; x <= w + m; x += 12) c.lineTo(x, 16 + n(x) * 11); c.lineTo(w + m, h); c.fill();
  gouache(c, 0, 26, w + m, h - 26, { n: 2600, size: 22, angle: 0.04, spread: 0.36, jitter: 0.05, alpha: 0.3, seed: seed + 3, aspect: 0.17 });
  for (let i = 0; i < 26; i++) { const x = r() * w, l = 60 + r() * 150, y = 30 + r() * 130; c.fillStyle = rgba(P.snowLit, 0.25 + r() * 0.35); taper(c, [x, y, x + l / 2, y - 3 - r() * 4, x + l, y], 0.6, 3); }
  b.put('hill', seamless(cv, w, m));
}

function trackTex(b: Baker, seed: number): void {
  const P = b.P, r = rng(seed + 77), m = 90, w = TRACK_W;
  { // the groomed trail: far lip, two grooves, near lip
    const [cv, c] = canvas((w + m) * TRACK_K, TRACK_H * TRACK_K), y0 = TRACK_UP, n = wave(w * 1.3, r); c.scale(TRACK_K, TRACK_K);
    const g = c.createLinearGradient(0, 0, 0, TRACK_H); g.addColorStop(0, rgba(mix(P.snow, P.snowLit, 0.75))); g.addColorStop(0.16, rgba(mix(P.snow, P.snowLit, 0.2))); g.addColorStop(0.45, rgba(P.snow)); g.addColorStop(1, rgba(mix(P.snow, P.snowShade, 0.3)));
    c.fillStyle = g; c.beginPath(); c.moveTo(0, TRACK_H); for (let x = 0; x <= w + m; x += 10) c.lineTo(x, 9 + n(x) * 6); c.lineTo(w + m, TRACK_H); c.fill();
    gouache(c, 0, 16, w + m, TRACK_H - 18, { n: 2400, size: 15, angle: 0.02, spread: 0.3, jitter: 0.055, alpha: 0.32, seed: seed + 9, aspect: 0.16 });
    // corduroy left by the groomer: broken, soft, fading
    for (let i = 0; i < 260; i++) { const x = r() * (w + m), y = y0 - 24 + r() * 74, l = 14 + r() * 60; c.fillStyle = rgba(r() < 0.5 ? P.snowShade : P.snowLit, 0.12 + r() * 0.16); taper(c, [x, y, x + l, y + (r() - 0.5) * 2], 1, 2.4); }
    for (const [dy, s] of [[-15, 0.8], [1, 1]] as const) {
      const q = c.createLinearGradient(0, y0 + dy - 7 * s, 0, y0 + dy + 9 * s); q.addColorStop(0, rgba(P.snowDeep, 0)); q.addColorStop(0.32, rgba(mix(P.snowDeep, P.snowShade, 0.15), 0.78)); q.addColorStop(0.6, rgba(P.snowShade, 0.8)); q.addColorStop(0.74, rgba(P.snowLit, 0.95)); q.addColorStop(1, rgba(P.snowLit, 0));
      c.fillStyle = q; c.fillRect(0, y0 + dy - 7 * s, w + m, 16 * s);
      for (let i = 0; i < 90; i++) { const x = r() * (w + m); c.fillStyle = rgba(r() < 0.6 ? P.snowLit : P.snowShade, 0.35 + r() * 0.4); blob(c, x, y0 + dy + (r() - 0.35) * 11 * s, 3 + r() * 9, 1 + r() * 1.7); }
    }
    // pole pricks beside the grooves
    for (let x = 30; x < w + m; x += 58 + r() * 40) { const y = y0 + 22 + r() * 6; c.fillStyle = rgba(P.snowDeep, 0.42); blob(c, x, y, 3.4, 1.9); c.fillStyle = rgba(P.snowLit, 0.8); blob(c, x + 1, y + 3, 4, 1.2); }
    b.put('track', seamless(cv, w * TRACK_K, m * TRACK_K));
  }
  { // the snow towards us: drifts, cold tree shadows
    const h = LOW_H, [cv, c] = canvas((w + m) * LOW_K, h * LOW_K); c.scale(LOW_K, LOW_K);
    const g = c.createLinearGradient(0, 0, 0, h * 0.62); g.addColorStop(0, rgba(mix(P.snow, P.snowShade, 0.3))); g.addColorStop(0.3, rgba(mix(P.snow, P.snowShade, 0.66))); g.addColorStop(0.75, rgba(mix(P.snowShade, P.snowDeep, 0.5))); g.addColorStop(1, rgba(mix(P.snowShade, P.snowDeep, 0.86))); c.fillStyle = g; c.fillRect(0, 0, w + m, h);
    for (let i = 0; i < 7; i++) {
      const y = 70 + i * i * 9 + i * 58, n = wave(w * (1.3 + i * 0.4), r), a = 10 + i * 5;
      for (let x = 0; x < w + m; x += 8) { const yy = y + n(x) * a * 1.5, lift = 0.55 + n(x * 1.7 + 200) * 0.6; const q = c.createLinearGradient(0, yy, 0, yy + 46 + i * 12); q.addColorStop(0, rgba(P.snowLit, Math.max(0, 0.5 - i * 0.05) * lift)); q.addColorStop(1, rgba(P.snowLit, 0)); c.fillStyle = q; c.fillRect(x, yy, 8.6, 46 + i * 12); const s = c.createLinearGradient(0, yy - 40, 0, yy); s.addColorStop(0, rgba(P.snowDeep, 0)); s.addColorStop(1, rgba(P.snowDeep, 0.26)); c.fillStyle = s; c.fillRect(x, yy - 40, 8.6, 40); }
    }
    for (let i = 0; i < 5; i++) { const x = (i + r() * 0.6) * (w / 5) + 60; c.fillStyle = rgba(P.snowDeep, 0.2); taper(c, [x, -10, x - 90, 170, x - 210, 420], 36, 12); }
    gouache(c, 0, 0, w + m, h, { n: 5200, size: 26, angle: 0.05, spread: 0.4, jitter: 0.045, alpha: 0.32, seed: seed + 4, aspect: 0.17 });
    for (let i = 0; i < 260; i++) { c.fillStyle = rgba(P.snowLit, 0.3 + r() * 0.6); const z = 0.8 + r() * 1.8; blob(c, r() * w, r() * 520, z, z); }
    c.globalCompositeOperation = 'destination-out'; const f = c.createLinearGradient(0, 0, 0, 70); f.addColorStop(0, '#000'); f.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = f; c.fillRect(0, 0, w + m, 70);
    b.put('low', seamless(cv, w * LOW_K, m * LOW_K));
  }
}

export const BOUGH = { w: 470, h: 330, ax: 440, ay: 62, sc: 1 } as const;
/** props of the trail; the (x, y) origin of each is its foot unless noted */
export function bakeProps(b: Baker, route: RouteId, seed: number): void {
  const P = b.P, r = rng(seed + 900), wood = mix(P.pineBark, 0x9a6240, 0.45);
  { // the snow-laden bough you duck under; hangs from (ax, ay) at the right
    for (const [name, snow] of [['bough', 1], ['boughBare', 0.12]] as const) {
      const [cv, c] = canvas(BOUGH.w, BOUGH.h), q = rng(seed + 31); c.lineCap = 'round';
      for (const [x1, y1, th] of [[120, 120, 50], [56, 214, 62], [30, 262, 50], [210, 246, 50]] as const) bough(c, q, P, BOUGH.ax + 26, BOUGH.ay, x1, y1, th, snow, -0.8, 0.8);
      b.put(name, cv);
    }
    const [tv, t] = canvas(190, 1100); trunk(t, r, P, (k) => [95 + Math.sin(k * 4 + 1) * 10, 1080 - k * 1080], (k) => lerp(96, 66, k) + 40 * Math.pow(1 - k, 12), (k) => mix(P.bark, P.pineBark, 0.25 + k * 0.5), 1, 2); bury(t, P, 95, 1066, 130); b.put('trunk', tv);
  }
  { const [cv, c] = canvas(190, 84); const g = c.createLinearGradient(0, 28, 0, 74); g.addColorStop(0, rgba(mix(wood, P.snowLit, 0.2))); g.addColorStop(0.3, rgba(mix(P.bark, wood, 0.5))); g.addColorStop(1, rgba(P.dark));
    c.fillStyle = rgba(P.snowDeep, 0.4); blob(c, 92, 74, 88, 9); c.fillStyle = g; c.beginPath(); c.roundRect(14, 30, 158, 40, 18); c.fill(); c.fillStyle = rgba(mix(wood, 0xf2d2a0, 0.5)); blob(c, 160, 50, 13, 20); c.strokeStyle = rgba(mix(P.bark, wood, 0.4), 0.7); c.lineWidth = 2; for (const q of [5, 10, 15]) { c.beginPath(); c.ellipse(160, 50, q * 0.62, q, 0, 0, 7); c.stroke(); }
    for (let i = 0; i < 26; i++) { c.fillStyle = rgba(P.dark, 0.3); const x = 20 + r() * 120; taper(c, [x, 40 + r() * 26, x + 12 + r() * 16, 40 + r() * 26], 2, 1); }
    c.fillStyle = rgba(mix(P.bark, wood, 0.3)); taper(c, [54, 36, 46, 12, 40, 6], 9, 4); snowLoad(c, r, P, [[22, 32], [60, 27], [100, 28], [146, 32]], (k) => 24 + 6 * Math.sin(k * 6), 1, 0); b.put('log', cv); }
  { // jump marker: two spruce twigs stuck into the lip
    const [cv, c] = canvas(80, 120); c.lineCap = 'round'; bough(c, r, P, 40, 116, 34, 14, 20, 0.6, 0.5, 0.4); c.fillStyle = rgba(P.bark); taper(c, [40, 118, 36, 20], 5, 2); c.fillStyle = '#d8434e'; c.beginPath(); c.moveTo(36, 30); c.lineTo(74, 40); c.lineTo(38, 54); c.fill(); c.fillStyle = 'rgba(255,255,255,0.35)'; c.beginPath(); c.moveTo(36, 30); c.lineTo(74, 40); c.lineTo(37, 38); c.fill(); b.put('twig', cv);
    const [lv, l] = canvas(210, 70); const g = l.createLinearGradient(0, 0, 0, 64); g.addColorStop(0, rgba(P.snowLit)); g.addColorStop(0.25, rgba(P.snowLit, 0.5)); g.addColorStop(1, rgba(P.snowLit, 0)); l.fillStyle = g; l.beginPath(); l.moveTo(0, 60); for (let i = 0; i <= 17; i++) l.lineTo(i * 10, 58 - 52 * Math.pow(i / 17, 2)); l.lineTo(174, 64); l.fill(); const s = l.createLinearGradient(168, 0, 206, 0); s.addColorStop(0, rgba(P.snowDeep, 0.75)); s.addColorStop(1, rgba(P.snowDeep, 0)); l.fillStyle = s; l.beginPath(); l.moveTo(170, 6); l.lineTo(206, 62); l.lineTo(170, 66); l.fill(); b.put('lip', lv);
  }
  { // forked signpost
    const [cv, c] = canvas(230, 260); c.translate(100, 246); const p = mix(P.bark, P.pineBark, 0.5); c.fillStyle = rgba(mix(p, P.dark, 0.3)); taper(c, [0, 0, 2, -212], 17, 13); bury(c, P, 0, 0, 74);
    for (const [Y, a, col] of [[-180, -0.13, 0xb4553f], [-124, 0.1, 0x4f7fa8]] as const) { c.save(); c.translate(0, Y); c.rotate(a); c.fillStyle = rgba(mix(col, P.dark, 0.18)); c.beginPath(); c.moveTo(-42, -20); c.lineTo(80, -20); c.lineTo(106, 0); c.lineTo(80, 20); c.lineTo(-42, 20); c.fill(); c.fillStyle = 'rgba(255,255,255,0.18)'; c.fillRect(-42, -20, 122, 5); c.strokeStyle = rgba(0xfff4e2, 0.9); c.lineWidth = 5; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); if (Y < -150) { c.moveTo(-22, 8); c.lineTo(0, -8); c.lineTo(16, 8); c.lineTo(36, -8); c.lineTo(58, 5); } else { c.moveTo(-22, 0); c.lineTo(60, 0); } c.stroke(); c.restore(); snowLoad(c, r, P, [[-36, Y - 20 - a * -30], [20, Y - 22], [74, Y - 20 + a * 74]], () => 15, 1, 0); }
    b.put('sign', cv); }
  if (route === 'evening') { const [cv, c] = canvas(260, 260); paintLanternPost(c, P, 110, 236, 1.05, 3); warmLight(c, { x: 110 + LANTERN.x * 1.05, y: 236 + LANTERN.y * 1.05, r: 150, power: 0.9 }); b.put('post', cv); }
  { // finish gate
    const [cv, c] = canvas(420, 430); for (const x of [40, 380]) { c.fillStyle = rgba(mix(P.bark, P.pineBark, 0.55)); taper(c, [x, 420, x + 2, 26], 20, 15); c.fillStyle = rgba(P.snowLit, 0.4); taper(c, [x + 7, 420, x + 8, 30], 4, 3); bury(c, P, x, 416, 80); snowLoad(c, r, P, [[x - 8, 24], [x + 2, 20], [x + 12, 24]], () => 20, 1, 0); }
    const y = (x: number) => 62 + Math.sin(((x - 40) / 340) * Math.PI) * 18; c.fillStyle = '#c93a46'; c.beginPath(); c.moveTo(40, y(40)); for (let x = 40; x <= 380; x += 10) c.lineTo(x, y(x)); for (let x = 380; x >= 40; x -= 10) c.lineTo(x, y(x) + 88); c.fill();
    const g = c.createLinearGradient(0, 60, 0, 170); g.addColorStop(0, 'rgba(255,230,200,0.3)'); g.addColorStop(0.5, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(30,20,60,0.4)'); c.fillStyle = g; c.fillRect(40, 60, 340, 112);
    for (let i = 0; i < 17; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2) { c.fillStyle = 'rgba(255,248,236,0.92)'; c.fillRect(40 + i * 20, y(50 + i * 20) + 66 + j * 10, 20, 10); }
    snowLoad(c, r, P, Array.from({ length: 9 }, (_, i) => [46 + i * 41, y(46 + i * 41) + 2] as [number, number]), () => 15, 1, 0); b.put('gate', cv); }
  { // fence of the range: a log on trestles
    const [cv, c] = canvas(560, 150); const g = c.createLinearGradient(0, 40, 0, 84); g.addColorStop(0, rgba(mix(wood, P.snowLit, 0.35))); g.addColorStop(0.3, rgba(wood)); g.addColorStop(1, rgba(mix(wood, P.dark, 0.7)));
    for (const x of [70, 280, 490]) for (const s of [-1, 1]) { c.fillStyle = rgba(mix(P.bark, wood, 0.4)); taper(c, [x + s * 34, 142, x - s * 12, 40], 15, 12); } c.fillStyle = g; c.beginPath(); c.roundRect(8, 44, 544, 38, 19); c.fill(); for (const x of [70, 280, 490]) bury(c, P, x, 138, 120);
    snowLoad(c, r, P, Array.from({ length: 12 }, (_, i) => [20 + i * 47, 45] as [number, number]), (k) => 15 + 4 * Math.sin(k * 22), 1, 0); b.put('rail', cv);
    const [tv, t] = canvas(70, 86); const m = t.createLinearGradient(8, 0, 62, 0); m.addColorStop(0, '#5d6a80'); m.addColorStop(0.35, '#a9b7c6'); m.addColorStop(0.55, '#f2f6f8'); m.addColorStop(0.7, '#a7b3c2'); m.addColorStop(1, '#4c576d'); t.fillStyle = m; t.beginPath(); t.roundRect(9, 10, 52, 70, 6); t.fill(); t.fillStyle = '#c8414b'; t.fillRect(9, 26, 52, 36); t.fillStyle = 'rgba(255,255,255,0.3)'; t.fillRect(36, 26, 8, 36); t.fillStyle = '#fff4d6'; blob(t, 34, 44, 13, 13); t.fillStyle = '#3f79b8'; blob(t, 34, 44, 7, 7); t.fillStyle = 'rgba(20,20,50,0.35)'; t.fillRect(9, 26, 9, 36); t.fillStyle = '#dfe7ec'; blob(t, 35, 12, 26, 5); t.fillStyle = '#77859a'; blob(t, 35, 12, 21, 3.4); b.put('can', tv);
    const [kv, k] = canvas(70, 110); for (let j = 0; j < 8; j++) for (let i = -2; i <= 2; i++) { const y = 22 + j * 10, wd = 25 * Math.sin(Math.PI * (0.16 + j * 0.095)), x = 35 + (i + (j % 2) * 0.5) * wd * 0.46; k.fillStyle = rgba(mix(mix(0x8a5230, 0xd6955a, Math.max(0, i + 1.6) / 4), P.dark, 0.05 + j * 0.02)); blob(k, x, y, 8, 7.5); k.fillStyle = 'rgba(40,20,20,0.3)'; blob(k, x - 1, y + 5, 7, 2.6); } snowLoad(k, r, P, [[20, 20], [35, 15], [50, 20]], () => 13, 1, 0); b.put('cone', kv); }
  { const [cv, c] = canvas(64, 64); c.lineWidth = 5; c.strokeStyle = 'rgba(255,255,255,0.95)'; c.beginPath(); c.arc(32, 32, 24, 0, 7); c.stroke(); c.strokeStyle = 'rgba(255,170,70,1)'; c.lineWidth = 4; for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2; c.beginPath(); c.moveTo(32 + Math.cos(a) * 16, 32 + Math.sin(a) * 16); c.lineTo(32 + Math.cos(a) * 30, 32 + Math.sin(a) * 30); c.stroke(); } c.fillStyle = '#fff'; blob(c, 32, 32, 3, 3); b.put('aim', cv); }
  { const [cv, c] = canvas(80, 80); c.fillStyle = '#c93a46'; c.fillRect(10, 26, 60, 48); c.fillStyle = 'rgba(30,10,50,0.28)'; c.fillRect(10, 26, 18, 48); c.fillStyle = '#e8626b'; c.fillRect(6, 20, 68, 14); c.fillStyle = '#f2c14e'; c.fillRect(35, 20, 11, 54); c.strokeStyle = '#f2c14e'; c.lineWidth = 6; for (const s of [-1, 1]) { c.beginPath(); c.ellipse(40 + s * 11, 12, 11, 7, s * 0.5, 0, 7); c.stroke(); } c.fillStyle = 'rgba(255,255,255,0.35)'; c.fillRect(6, 20, 68, 4); b.put('gift', cv);
    const [rv, q] = canvas(200, 200); q.lineWidth = 9; q.strokeStyle = 'rgba(255,255,255,0.95)'; q.beginPath(); q.arc(100, 100, 92, 0, 7); q.stroke(); b.put('ring', rv);
    const [pv, p] = canvas(200, 200); const pg = p.createRadialGradient(100, 100, 10, 100, 100, 98); pg.addColorStop(0, 'rgba(255,255,255,0.3)'); pg.addColorStop(0.8, 'rgba(255,255,255,0.12)'); pg.addColorStop(1, 'rgba(255,255,255,0)'); p.fillStyle = pg; p.fillRect(0, 0, 200, 200); p.lineWidth = 5; p.strokeStyle = 'rgba(255,255,255,0.75)'; p.beginPath(); p.arc(100, 100, 76, 0, 7); p.stroke(); p.fillStyle = 'rgba(255,255,255,0.92)'; p.save(); p.translate(100, 100); p.rotate(0.5); p.beginPath(); p.roundRect(-7, -58, 14, 116, 7); p.fill(); p.beginPath(); p.moveTo(-7, -46); p.quadraticCurveTo(-8, -66, 8, -72); p.quadraticCurveTo(12, -58, 7, -44); p.fill(); p.fillStyle = 'rgba(60,80,140,0.8)'; p.fillRect(-9, -8, 18, 20); p.restore(); b.put('pad', pv); }
  { // Petrovna's tea: table, samovar, glasses
    const [cv, c] = canvas(300, 270); c.translate(150, 250); c.fillStyle = rgba(mix(wood, P.dark, 0.35)); for (const x of [-92, 92]) taper(c, [x, 0, x * 0.94, -86], 13, 12); bury(c, P, -92, 0, 60); bury(c, P, 92, 0, 60);
    c.fillStyle = '#f3ead8'; c.beginPath(); c.moveTo(-122, -96); c.lineTo(122, -96); c.lineTo(128, -46); for (let i = 0; i <= 8; i++) c.quadraticCurveTo(128 - i * 32 + 16, -36, 128 - i * 32, -48); c.lineTo(-122, -96); c.fill(); c.fillStyle = '#c8414b'; for (let i = 0; i < 12; i++) c.fillRect(-116 + i * 20, -62, 9, 5); c.fillStyle = 'rgba(40,40,90,0.24)'; c.fillRect(-126, -96, 70, 52);
    const g = c.createLinearGradient(-34, 0, 40, 0); g.addColorStop(0, '#7a4a1c'); g.addColorStop(0.3, '#d79a3e'); g.addColorStop(0.62, '#fff0b8'); g.addColorStop(0.78, '#dfa448'); g.addColorStop(1, '#8a5420'); c.fillStyle = g; c.fillRect(-20, -112, 44, 14); c.beginPath(); c.moveTo(-22, -114); c.bezierCurveTo(-46, -140, -46, -180, -28, -196); c.lineTo(32, -196); c.bezierCurveTo(50, -180, 50, -140, 26, -114); c.fill(); c.fillRect(-18, -208, 40, 12); blob(c, 2, -214, 17, 8); c.fillRect(-6, -238, 16, 24); c.strokeStyle = '#8a5420'; c.lineWidth = 6; for (const s of [-1, 1]) { c.beginPath(); c.arc(2 + s * 44, -166, 11, 0, 7); c.stroke(); } c.fillStyle = '#6b3f1a'; taper(c, [-34, -132, -54, -134, -58, -122], 7, 5);
    for (const x of [-92, -66, 66, 94]) { c.fillStyle = 'rgba(196,96,30,0.95)'; c.beginPath(); c.roundRect(x - 9, -118, 18, 22, 3); c.fill(); c.fillStyle = 'rgba(255,240,210,0.5)'; c.fillRect(x + 3, -118, 3, 20); c.fillStyle = 'rgba(230,240,250,0.8)'; c.fillRect(x - 9, -122, 18, 4); } for (let i = 0; i < 5; i++) { c.fillStyle = i % 2 ? '#c98a45' : '#b67434'; blob(c, 64 + i * 13 - 26, -126 - (i % 3) * 5, 10, 6); }
    if (route === 'evening') warmLight(c, { x: 150, y: 90, r: 190, power: 0.6 });
    b.put('tea', cv);
  }
  { const [cv, c] = canvas(150, 150); const g = c.createRadialGradient(94, 48, 8, 74, 76, 72); g.addColorStop(0, rgba(P.snowLit)); g.addColorStop(0.45, rgba(P.snow)); g.addColorStop(1, rgba(P.snowShade)); c.fillStyle = g; blob(c, 75, 75, 66, 66); for (let i = 0; i < 90; i++) { const a = r() * 7, d = r() * 62; c.fillStyle = rgba(r() < 0.5 ? P.snowLit : P.snowShade, 0.35); blob(c, 75 + Math.cos(a) * d, 75 + Math.sin(a) * d, 4 + r() * 9, 3 + r() * 5, a); } b.put('ball', cv);
    const [hv, h] = canvas(180, 110); snowLoad(h, r, P, [[20, 84], [50, 52], [90, 40], [130, 52], [160, 84]], (k) => 46 + 22 * Math.sin(k * Math.PI), 1, 0); b.put('cap', hv);
    const [dv, d] = canvas(150, 40); d.strokeStyle = rgba(P.snowDeep, 0.6); d.lineWidth = 7; d.lineCap = 'round'; d.beginPath(); d.moveTo(14, 8); d.lineTo(66, 26); d.moveTo(134, 8); d.lineTo(84, 26); d.stroke(); d.strokeStyle = rgba(P.snowLit, 0.7); d.lineWidth = 2; d.beginPath(); d.moveTo(14, 13); d.lineTo(66, 31); d.moveTo(134, 13); d.lineTo(84, 31); d.stroke(); b.put('herring', dv); }
  for (const [n, k, s, h] of [['fg0', 'bush', 4, 190], ['fg1', 'grass', 7, 170], ['fg2', 'sapling', 3, 210], ['sap', 'sapling', 6, 150]] as const) {
    const s0 = paintBush(k, n[0] === 'f' ? { ...P, needle: mix(P.needle, P.ink, 0.5), needleLit: P.needle, dark: P.ink, bark: P.ink, barkLit: P.bark, snowLit: P.snow, snow: P.snowShade, snowShade: P.snowDeep } : P, s, h); const [cv, c] = canvas(s0.img.width, s0.img.height + 20); c.drawImage(s0.img, 0, 0); if (n === 'sap') bury(c, P, s0.cx, s0.base, 90); b.put(n, cv);
  }
  { // out-of-focus trunk that sweeps past the lens
    const [cv, c] = canvas(170, 512), Q = P.ink; const g = c.createLinearGradient(20, 0, 150, 0); g.addColorStop(0, rgba(Q, 0)); g.addColorStop(0.16, rgba(Q, 0.93)); g.addColorStop(0.72, rgba(mix(Q, P.bark, 0.6), 0.96)); g.addColorStop(0.86, rgba(mix(P.snowShade, Q, 0.35), 0.9)); g.addColorStop(1, rgba(P.snowShade, 0)); c.fillStyle = g; c.fillRect(20, 0, 130, 512); b.put('lens', cv); }
  { // headlamp: darkness with a cone cut out of it (anchor = lamp at 40 %, 50 %)
    const w = 420, h = 420, [cv, c] = canvas(w, h), im = c.createImageData(w, h), ax = w * 0.4, ay = h * 0.5, ink = [6, 12, 34];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const dx = x - ax, dy = y - ay, d = Math.hypot(dx, dy) || 1, a = Math.abs(Math.atan2(dy, dx) - 0.1), cone = Math.max(0, 1 - Math.pow(a / 0.52, 3.2)) * Math.max(0, 1 - Math.pow(d / 235, 2.4)) * Math.min(1, d / 16), near = Math.exp(-(d * d) / 2100) * 0.72, i = (y * w + x) * 4; im.data[i] = ink[0]; im.data[i + 1] = ink[1]; im.data[i + 2] = ink[2]; im.data[i + 3] = 255 * 0.7 * (1 - Math.min(1, cone * 0.95 + near)); }
    c.putImageData(im, 0, 0); b.put('dark', cv);
    const [bv, q] = canvas(300, 200), bm = q.createImageData(300, 200); for (let y = 0; y < 200; y++) for (let x = 0; x < 300; x++) { const d = Math.hypot(x, y - 100) || 1, a = Math.abs(Math.atan2(y - 100, x)), v = Math.max(0, 1 - Math.pow(a / 0.31, 2)) * Math.pow(Math.max(0, 1 - d / 298), 1.5), i = (y * 300 + x) * 4; bm.data[i] = 255; bm.data[i + 1] = 236; bm.data[i + 2] = 190; bm.data[i + 3] = v * 175; } q.putImageData(bm, 0, 0); b.put('beam', bv); }
  if (route === 'evening') { const [cv, c] = canvas(512, 200), im = c.createImageData(512, 200); for (let x = 0; x < 512; x++) { const u = x / 511, ray = 0.5 + 0.24 * Math.sin(u * 21) + 0.16 * Math.sin(u * 47 + 1) + 0.1 * Math.sin(u * 98 + 2), end = Math.pow(Math.sin(Math.PI * u), 1.2), hem = 170 + 12 * Math.sin(u * 9); for (let y = 0; y < 200; y++) { const v = (hem - y) / (90 + 80 * ray), a = v < 0 ? Math.exp(-Math.pow((y - hem) / 9, 2)) : v > 1 ? 0 : Math.pow(1 - v, 1.7), i = (y * 512 + x) * 4, m = Math.min(1, Math.max(0, v * 1.4)); im.data[i] = 96 + 70 * m; im.data[i + 1] = 250 - 140 * m; im.data[i + 2] = 190 + 60 * m; im.data[i + 3] = 235 * a * end * ray; } } c.putImageData(im, 0, 0); b.put('aurora', cv); }
}
