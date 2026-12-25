import Phaser from 'phaser';
import { quality } from '../../core/quality';
import { H, W } from '../../core/style';
import { addMountain, at, bakeM, blob, clamp, glow, icicles, line, mix, poly, rgba, rnd, settle, snowLoad, taper, vgrad, type Ctx, type Fixture, type Guide, type Mountain, type MountainPalette } from '../../mountain';
import { paintFir } from '../../fair/fir';
import { openRoom, TOP, type HallDef, type RoomDef } from './rooms';

/** THE CAVE: halls carved from ice one under another; each has a mood of its own. Everything here is static and painted once. */
export interface Mood { deep: number; mid: number; air: number; glint: number; key: number }
export const MOODS: Record<string, Mood> = {
  mouth: { deep: 0x04103c, mid: 0x1560c0, air: 0x6fd4ff, glint: 0xd4f8ff, key: 0 },
  organ: { deep: 0x0e0a3c, mid: 0x4a46c4, air: 0xa8a4ff, glint: 0xe8e2ff, key: -3 },
  lake: { deep: 0x02202c, mid: 0x0c8a86, air: 0x6cf0cc, glint: 0xd8fff0, key: 2 },
  rainbow: { deep: 0x1a0a3a, mid: 0x8a3cae, air: 0xf0a0e8, glint: 0xffe6fa, key: 5 },
  heart: { deep: 0x0a0c38, mid: 0x3a4ccc, air: 0x9ac0ff, glint: 0xeef4ff, key: 0 },
  deep: { deep: 0x061430, mid: 0x1c6a9c, air: 0x8ae0e8, glint: 0xe0fbff, key: -2 },
};
export const HALL_IDS = ['mouth', 'organ', 'lake', 'rainbow', 'heart'] as const;
/** y of the snow the kid stands on, inside a room */
export const SNOW = H - 118;
const TAU = Math.PI * 2;

/** a cluster of grown crystals; `lit` 0…1 */
export function cluster(c: Ctx, x: number, y: number, s: number, rot: number, col: number, seed: number, lit = 0.5): void {
  const r = rnd(seed); at(c, x, y, s, () => { c.rotate(rot); if (lit > 0) glow(c, 0, -30, 90, col, 0.42 * lit); const n = 5 + Math.floor(r() * 3), L = Array.from({ length: n }, (_, i) => ({ a: (i - (n - 1) / 2) * 0.32 + (r() - 0.5) * 0.2, h: 34 + r() * 52 - Math.abs(i - (n - 1) / 2) * 7, w: 8 + r() * 8 })).sort((p, q) => Math.abs(q.a) - Math.abs(p.a));
    for (const { a, h, w } of L) { c.save(); c.translate(a * 34, 0); c.rotate(a); const d = mix(col, 0x0a1c58, 0.62 - lit * 0.25), m = mix(col, 0x2a5cb8, 0.3), l = mix(col, 0xffffff, 0.45 + lit * 0.3); poly(c, [-w, 6, -w * 0.9, -h * 0.76, 0, -h, 0, 8], vgrad(c, -h, 6, m, d)); poly(c, [0, 8, 0, -h, w * 0.9, -h * 0.76, w, 6], vgrad(c, -h, 6, l, m, d)); poly(c, [-w * 0.9, -h * 0.76, 0, -h, w * 0.9, -h * 0.76, w * 0.1, -h * 0.66], rgba(mix(col, 0xffffff, 0.8))); line(c, [w * 0.1, -h * 0.66, w * 0.1, 4], 0xffffff, 1.4, 0.55); c.restore(); } });
}
/** ledge of old dark ice in the way of the light: cut planes, snow on its back, icicles under it */
export function paintMass(c: Ctx, P: MountainPalette, p: number[], mood: Mood, seed: number): void {
  const r = rnd(seed), n = p.length / 2, x0 = Math.min(...p.filter((_, i) => !(i % 2))), x1 = Math.max(...p.filter((_, i) => !(i % 2))), y0 = Math.min(...p.filter((_, i) => i % 2)), y1 = Math.max(...p.filter((_, i) => i % 2)), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const q: number[] = []; for (let i = 0; i < n; i++) { const j = (i + 1) % n, L = Math.hypot(p[j * 2] - p[i * 2], p[j * 2 + 1] - p[i * 2 + 1]), k = Math.max(1, Math.round(L / 34)); for (let e = 0; e < k; e++) { const t = e / k, z = e ? 7 : 2; q.push(p[i * 2] + (p[j * 2] - p[i * 2]) * t + (r() - 0.5) * z, p[i * 2 + 1] + (p[j * 2 + 1] - p[i * 2 + 1]) * t + (r() - 0.5) * z); } }
  c.save(); c.shadowColor = 'rgba(2,6,30,0.85)'; c.shadowBlur = 34; c.shadowOffsetY = 16; const d = mix(mood.deep, P.rockDark, 0.5), b = mix(mood.mid, P.rock, 0.55), l = mix(mood.air, P.iceGlint, 0.4); poly(c, q, vgrad(c, y0, y1, mix(b, l, 0.32), b, d)); c.restore();
  c.save(); c.beginPath(); for (let i = 0; i < q.length; i += 2) c.lineTo(q[i], q[i + 1]); c.closePath(); c.clip(); const m = q.length / 2; void cx; void cy;
  // cut planes: leaning columns of light and dark, broken across
  for (let x = x0 - 30; x < x1 + 30; ) { const w = 16 + r() * 34, lean = 10 + r() * 16; let y = y0 - 10; while (y < y1 + 10) { const hh = 22 + r() * (y1 - y0) * 0.6, t = clamp((y - y0) / Math.max(30, y1 - y0)), v = r(); poly(c, [x + lean, y, x + w + lean, y - 6 + r() * 12, x + w, y + hh, x, y + hh - 6 + r() * 12], rgba(v < 0.5 ? mix(b, l, (1 - t) * (0.25 + v)) : mix(b, d, 0.25 + t * 0.6 * v), 0.8)); if (v < 0.3) line(c, [x + lean + 1, y + 2, x + 1, y + hh], mood.glint, 1.6, 0.4); y += hh; } x += w; }
  for (let i = 0; i < 7; i++) { const x = x0 + r() * (x1 - x0), y = y0 + r() * (y1 - y0) * 0.7; line(c, [x, y, x + (r() - 0.5) * 50, y + 14 + r() * 30], l, 1.2, 0.35); } c.restore();
  // rim, snow above, icicles below
  c.strokeStyle = rgba(mood.glint, 0.4); c.lineWidth = 2; c.beginPath(); for (let i = 0; i < q.length; i += 2) c.lineTo(q[i], q[i + 1]); c.closePath(); c.stroke();
  const top: [number, number][] = [], low: [number, number][] = []; for (let i = 0; i <= 12; i++) { const x = x0 + ((x1 - x0) * (0.4 + i * 0.94)) / 12.2; let a = Infinity, z = -Infinity; for (let k = 0; k < m; k++) { const j = (k + 1) % m, ax = q[k * 2], bx = q[j * 2]; if ((ax - x) * (bx - x) > 0 || ax === bx) continue; const y = q[k * 2 + 1] + ((q[j * 2 + 1] - q[k * 2 + 1]) * (x - ax)) / (bx - ax); a = Math.min(a, y); z = Math.max(z, y); } if (a < Infinity) { top.push([x, a + 2]); low.push([x, z - 4]); } }
  if (low.length > 2) icicles(c, r, P, low, 34, 17, 0); if (top.length > 2 && x1 - x0 > 60) snowLoad(c, r, P, top, (k) => 6 + 12 * Math.abs(Math.sin(k * 5 + seed)));
}
/** fluted column of ice from ceiling to floor: a pipe of the organ */
export function column(c: Ctx, P: MountainPalette, x: number, y0: number, y1: number, w: number, m: Mood, seed: number, k = 1): void {
  const r = rnd(seed), g = c.createLinearGradient(x - w / 2, 0, x + w / 2, 0); [[0, m.deep], [0.22, mix(m.mid, m.deep, 0.4)], [0.55, mix(m.mid, m.air, 0.35)], [0.7, m.glint], [0.8, mix(m.mid, m.air, 0.5)], [1, m.deep]].forEach(([o, q]) => g.addColorStop(o, rgba(q, k))); c.fillStyle = g; c.beginPath(); c.moveTo(x - w * 0.75, y0); c.quadraticCurveTo(x - w * 0.42, y0 + 60, x - w * 0.45, (y0 + y1) / 2); c.quadraticCurveTo(x - w * 0.5, y1 - 40, x - w * 0.8, y1); c.lineTo(x + w * 0.8, y1); c.quadraticCurveTo(x + w * 0.5, y1 - 40, x + w * 0.45, (y0 + y1) / 2); c.quadraticCurveTo(x + w * 0.42, y0 + 60, x + w * 0.75, y0); c.closePath(); c.fill();
  for (let i = 0; i < 5; i++) line(c, [x - w * 0.34 + i * w * 0.17, y0 + 30 + r() * 40, x - w * 0.32 + i * w * 0.16, y1 - 20 - r() * 60], i % 2 ? m.glint : m.deep, 1.6, 0.3 * k); void P;
}
/** what is far behind: the hall goes on, gallery behind gallery */
function distance(c: Ctx, cx: number, cy: number, rx: number, ry: number, m: Mood, seed: number): void {
  const r = rnd(seed); for (let j = 0; j < 4; j++) {
    const k = 1 - j * 0.21, col = mix(mix(m.deep, m.mid, 0.3 + j * 0.16), m.air, j * j * 0.022), sw = Math.sin(seed * 1.7), X = cx + j * 26 * sw, Y = cy + j * 16, n = 30, pt: [number, number][] = []; let z = 1; for (let i = 0; i < n; i++) { const a = (i / n) * TAU; z += (0.84 + r() * 0.32 - z) * 0.55; const fl = Y + ry * k * 0.74; pt.push([X + Math.cos(a) * rx * k * z, Math.min(fl + r() * 34 + 22 * Math.abs(Math.cos(a)), Y + Math.sin(a) * ry * k * z)]); }
    // the opening, its broken rim of ice, planes on the rim that catch the light from inside
    c.save(); c.globalAlpha = j ? 0.85 : 0.6; c.fillStyle = vgrad(c, Y - ry * k, Y + ry * k, mix(col, m.deep, 0.45), col, mix(col, m.air, 0.12)); c.shadowColor = rgba(m.deep, 0.9); c.shadowBlur = 30 - j * 4; c.beginPath(); pt.forEach(([a, b]) => c.lineTo(a, b)); c.closePath(); c.fill(); c.restore();
    for (let i = 0; i < n; i++) { const [ax, ay] = pt[i], [bx, by] = pt[(i + 1) % n], q = 0.05 + r() * 0.07, u = r(); poly(c, [ax, ay, bx, by, bx + (X - bx) * q * (0.4 + u), by + (Y - by) * q, ax + (X - ax) * q, ay + (Y - ay) * q * (0.4 + u)], rgba(mix(mix(col, m.deep, 0.35), m.air, clamp(r() * 0.4 + (ay > Y ? 0.14 : 0))), 0.34)); }
    if (j < 4) for (let i = 0; i < 9; i++) { const a = Math.PI * (1.14 + 0.72 * r()), x = X + Math.cos(a) * rx * k * 0.95, y = Y + Math.sin(a) * ry * k * 0.96; c.fillStyle = vgrad(c, y, y + ry * 0.2, mix(col, m.deep, 0.5), mix(col, m.air, 0.35)); taper(c, [x, y - 12, x + 2, y + ry * (0.05 + r() * 0.15)], 14 - j * 2, 1); }
  }
  glow(c, cx + 14, cy - 40, Math.max(rx, ry) * 0.62, m.air, 0.5); c.save(); c.globalCompositeOperation = 'lighter'; for (let i = 0; i < 5; i++) { const x = cx - 60 + i * 34 + r() * 20, w = 12 + r() * 26; const g = c.createLinearGradient(0, cy - ry * 0.5, 0, cy + ry * 0.7); g.addColorStop(0, rgba(m.air, 0.16)); g.addColorStop(1, rgba(m.air, 0)); poly(c, [x, cy - ry * 0.5, x + w, cy - ry * 0.5, x + w * 2.6 - 40, cy + ry * 0.7, x - w - 40, cy + ry * 0.7], g); } c.restore();
}

const base = (m: Mood, i: number, d: RoomDef | null, last: boolean, oy: number, seed: number): ((c: Ctx, P: MountainPalette) => void) => (c) => {
  const r = rnd(seed), y = oy; c.save(); c.globalCompositeOperation = 'color'; c.fillStyle = rgba(m.mid, 0.9); c.fillRect(0, y, W, H); c.globalCompositeOperation = 'multiply'; c.fillStyle = vgrad(c, y, y + H, mix(m.mid, m.deep, 0.35), mix(m.mid, 0xffffff, 0.5), mix(m.mid, 0xffffff, 0.35)); c.globalAlpha = 0.8; c.fillRect(0, y, W, H); c.restore();
  distance(c, 360 + (r() - 0.5) * 90, y + H * 0.45, 300, H * 0.33, m, seed + 3);
  // the walls close in at the sides, the ceiling hangs low
  for (const d1 of [-1, 1]) { const X = d1 < 0 ? 0 : W, g = c.createLinearGradient(X, 0, X - d1 * 170, 0); g.addColorStop(0, rgba(m.deep, 0.92)); g.addColorStop(1, rgba(m.deep, 0)); c.fillStyle = g; c.fillRect(d1 < 0 ? 0 : W - 170, y, 170, H); }
  c.fillStyle = vgrad(c, y - 10, y + 240, m.deep, mix(m.deep, m.mid, 0.12)); c.beginPath(); c.moveTo(-10, y - 10); for (let k = 0; k <= 24; k++) c.lineTo(k * 30, y + 92 + 60 * Math.abs(k / 12 - 1) ** 2 + (r() - 0.5) * 36); c.lineTo(W + 10, y - 10); c.closePath(); c.fill(); for (let k = 0; k < 40; k++) { const x = k * 18.6 + r() * 10, u = Math.abs(x / 360 - 1), l = 26 + r() * r() * 130 * (0.5 + u), yy = y + 82 + 60 * u * u; c.fillStyle = vgrad(c, yy, yy + l, mix(m.deep, m.mid, 0.35), mix(m.mid, m.air, 0.45), m.glint); taper(c, [x, yy - 14, x + (r() - 0.5) * 4, yy + l], 9 + l * 0.1, 0.8); c.fillStyle = rgba(m.glint, 0.5); taper(c, [x + 2, yy, x + 1, yy + l * 0.8], 1.8, 0.4); }
  if (d?.fir === undefined) for (let k = 0; k < 4; k++) { const s = k % 2 ? 1 : -1, yy = y + H * (0.26 + k * 0.17 + r() * 0.05); cluster(c, s < 0 ? 4 : W - 4, yy, 0.8 + r() * 0.5, s < 0 ? 1.2 : -1.2, k % 3 ? m.air : mix(m.air, 0xffffff, 0.3), seed + k, 0.55); }
  // the floor keeps its own snow, only tinted by the air of the hall
  c.save(); c.globalCompositeOperation = 'source-over'; const fg = c.createLinearGradient(0, y + SNOW - 60, 0, y + H); fg.addColorStop(0, rgba(m.mid, 0)); fg.addColorStop(0.4, rgba(mix(m.air, m.mid, 0.4), 0.3)); fg.addColorStop(1, rgba(m.deep, 0.75)); c.fillStyle = fg; c.fillRect(0, y + SNOW - 60, W, H - SNOW + 60); c.restore(); void i; void last;
};
/** water of the lake: from its line down, with the hall upside down in it */
function paintWater(c: Ctx, y: number, y1: number, m: Mood, seed: number): void {
  const r = rnd(seed); c.fillStyle = vgrad(c, y, y1, mix(m.mid, m.air, 0.45), mix(m.mid, m.deep, 0.35), m.deep); c.fillRect(0, y, W, y1 - y); c.fillStyle = rgba(m.glint, 0.75); c.fillRect(0, y - 1, W, 2.4); for (let i = 0; i < 70; i++) { const k = r(), yy = y + 5 + k * k * (y1 - y), w = 14 + r() * 70 * (0.4 + k); c.fillStyle = rgba(r() < 0.6 ? m.glint : m.deep, 0.1 + r() * 0.25); blob(c, r() * W, yy, w, 1.2 + k * 2.4); }
}

export interface Place { M: Mountain; dark: Phaser.GameObjects.Image[]; mood: Mood }
export const EYE = 360;
export function buildHall(s: Phaser.Scene, id: string, hall: HallDef, flip: boolean, first: Mood = MOODS[id] ?? MOODS.deep): Place {
  const n = hall.rooms.length, m = first, seed = hall.seed;
  const sculpt = (g: Guide): void => { g.rock([-60, -60, W + 60, -60, W + 60, n * H + 80, -60, n * H + 80]); for (let i = 0; i < n; i++) { const o = i * H; g.bulge(40, o + H * 0.34, 190, 330, 0.75).bulge(690, o + H * 0.6, 190, 360, 0.75).bulge(360, o + 20, 460, 150, 0.7).bulge(360, o + H * 0.5, 260, 420, -0.4); const w = hall.rooms[i].water, y = o + SNOW; if (w === undefined) g.snow([-60, y - 26, 110, y - 8, 250, y + 4, 420, y + 2, 600, y - 12, W + 60, y - 34, W + 60, o + H - 6, -60, o + H - 6]); else { g.snow([-60, y - 20, 90, y - 8, 190, y + 26, 240, o + H - 4, -60, o + H - 4]); g.snow([W + 60, y - 10, 640, y + 12, 560, o + H - 4, W + 60, o + H - 4]); } } };
  const fx: Fixture[] = []; hall.rooms.forEach((d, i) => {
    const o = i * H, R = openRoom(d, H, flip); fx.push({ y0: o, y1: o + H, paint: (c, P) => { base(m, i, d, i === n - 1, o, seed + i * 11)(c, P); } });
    if (id === 'organ') fx.push({ y0: o, y1: o + SNOW, paint: (c, P) => { const r = rnd(seed + i); for (const x of [40, 118, 250, 330, 455, 610, 690]) column(c, P, x + (r() - 0.5) * 20, o + 70, o + SNOW - 34 + r() * 16, 34 + r() * 26, m, seed + x, 0.62); } });
    if (R.water) fx.push({ y0: o + R.water - 10, y1: o + H, paint: (c) => { c.save(); c.globalCompositeOperation = 'source-over'; paintWater(c, o + R.water!, o + H - 8, m, seed); c.restore(); const g = c.createLinearGradient(0, o + H - 60, 0, o + H); g.addColorStop(0, rgba(m.deep, 0)); g.addColorStop(1, rgba(m.deep, 1)); c.fillStyle = g; c.fillRect(0, o + H - 60, W, 60); } });
    if (d.fir) fx.push({ y0: o, y1: o + H, paint: (c, P) => fir(c, P, 360, o + SNOW + 6, SNOW - (TOP + (H - TOP - 176) * 0.44), m) });
    const rocks = R.masses.filter((q) => q.k === 'rock'); if (rocks.length) fx.push({ y0: o + Math.min(...rocks.flatMap((q) => q.p.filter((_, k) => k % 2))) - 40, y1: o + Math.max(...rocks.flatMap((q) => q.p.filter((_, k) => k % 2))) + 70, paint: (c, P) => rocks.forEach((q, k) => paintMass(c, P, q.p.map((v, j) => (j % 2 ? v + o : v)), m, seed + k * 5 + i)) });
    fx.push({ y0: o + SNOW - 120, y1: o + H, paint: (c, P) => { // the floor: crystals in the corners, the eye through which light goes on down
      cluster(c, 24, o + SNOW + 12, 1.1, 0.25, m.air, seed + 60 + i, 0.8); cluster(c, W - 26, o + SNOW - 2, 1.25, -0.25, m.air, seed + 70 + i, 0.8); if (!R.water && !d.fir) { c.fillStyle = rgba(m.deep, 0.9); blob(c, EYE, o + SNOW + 30, 66, 17); c.strokeStyle = rgba(m.glint, 0.75); c.lineWidth = 5; c.beginPath(); c.ellipse(EYE, o + SNOW + 30, 66, 17, 0, 0, TAU); c.stroke(); settle(c, P, EYE - 70, o + SNOW + 36, 50); settle(c, P, EYE + 70, o + SNOW + 36, 50); } } });
  });
  const M = addMountain(s, { id: 'icecave', seed, time: 'night', sculpt, stone: 'ice', height: n * H, horizon: false, aurora: false, snowfall: 0, fixtures: fx, snow: 0.34, hold: true });
  // dusk that lifts while the hall wakes
  const dk = [] as Phaser.GameObjects.Image[]; for (let i = 0; i < n; i++) dk.push(s.add.image(0, i * H, 'px').setOrigin(0).setDisplaySize(W, H).setTint(mix(m.deep, 0x020618, 0.45)).setAlpha(0.52).setDepth(4)); void quality;
  return { M, dark: dk, mood: m };
}
/** the New Year fir that grew inside the ice */
export function fir(c: Ctx, P: MountainPalette, x: number, y: number, h: number, m: Mood): void {
  void m; glow(c, x, y - h * 0.5, h * 0.62, 0xffb060, 0.3); const f = paintFir({ ...P, warmth: 0 } as MountainPalette, { h, seed: 9, dress: 0, snow: 1.2, slots: 0 }); c.drawImage(f.img, x - f.cx, y - f.base); settle(c, P, x, y + 2, h * 0.3);
}
/** a mass that can go away: plug of clear ice, curtain of icicles */
export function massTexture(M: Mountain, s: Phaser.Scene, name: string, p: number[], k: 'ice' | 'veil', m: Mood): { key: string; x: number; y: number } {
  const xs = p.filter((_, i) => !(i % 2)), ys = p.filter((_, i) => i % 2), x0 = Math.min(...xs) - 24, y0 = Math.min(...ys) - 30, w = Math.max(...xs) + 24 - x0, h = Math.max(...ys) + (k === 'veil' ? 70 : 24) - y0;
  const key = bakeM(M, s, name, Math.ceil(w), Math.ceil(h), (c) => { c.translate(-x0, -y0); if (k === 'veil') { paintMass(c, M.P, p, { ...m, mid: mix(m.mid, 0x9adcff, 0.5) }, 9); return; } const r = rnd(name.length + 5); c.save(); c.shadowColor = 'rgba(190,240,255,0.8)'; c.shadowBlur = 16; poly(c, p, 'rgba(120,205,245,0.42)'); c.restore(); c.save(); c.beginPath(); for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.closePath(); c.clip(); for (let i = 0; i < 16; i++) { const x = x0 + r() * w, y = y0 + r() * h; poly(c, [x, y, x + 16 + r() * 30, y + r() * 20, x + r() * 24, y + 40 + r() * 60], `rgba(${r() < 0.6 ? '235,252,255' : '30,90,180'},${0.12 + r() * 0.22})`); } for (let i = 0; i < 26; i++) { c.strokeStyle = 'rgba(255,255,255,0.45)'; c.lineWidth = 1; const x = x0 + r() * w, y = y0 + r() * h, q = 1.5 + r() * 4; c.beginPath(); c.arc(x, y, q, 0, TAU); c.stroke(); } c.restore(); c.strokeStyle = 'rgba(235,252,255,0.85)'; c.lineWidth = 3; c.lineJoin = 'round'; c.beginPath(); for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.closePath(); c.stroke(); }, 1);
  return { key, x: x0, y: y0 };
}
