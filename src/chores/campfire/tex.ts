import Phaser from 'phaser';
import { blob, canvas, mix, rgba, rng, snowLoad, taper, warmLight, type ForestPalette } from '../../forest';
import { KINDS, type Kind } from './sim';

export type Ctx = CanvasRenderingContext2D;
export const T = 'campfire.';
/** Bake a texture once per scene; it is freed when the scene shuts down. */
export function addTex(s: Phaser.Scene, name: string, cv: HTMLCanvasElement): string {
  const key = T + name; if (s.textures.exists(key)) s.textures.remove(key);
  s.textures.addCanvas(key, cv); s.events.once('shutdown', () => { if (s.textures.exists(key)) s.textures.remove(key); }); return key;
}
export function bake(s: Phaser.Scene, name: string, w: number, h: number, draw: (c: Ctx) => void, k = 1.5): string {
  if (s.textures.exists(T + name)) return T + name;
  const [cv, c] = canvas(w * k, h * k); c.scale(k, k); c.lineCap = c.lineJoin = 'round'; draw(c); return addTex(s, name, cv);
}
/** The same painting twice: in moonlight and by the fire (light from (lx, ly), in drawing units). Cross-fading them is what makes firelight real. */
export function bakeLit(s: Phaser.Scene, name: string, w: number, h: number, lx: number, ly: number, draw: (c: Ctx) => void, k = 1.6): [string, string] {
  if (s.textures.exists(T + name)) return [T + name, T + name + '.lit'];
  const [cv, c] = canvas(w * k, h * k); c.scale(k, k); c.lineCap = c.lineJoin = 'round'; draw(c);
  const [lv, l] = canvas(w * k, h * k); l.drawImage(cv, 0, 0); shade(c, 0x7f93d2, 0x2a3570, w * k * 0.5, 0); fireSide(l, lx * k, ly * k, Math.hypot(w, h) * k);
  return [addTex(s, name, cv), addTex(s, name + '.lit', lv)];
}
function over(c: Ctx, fn: (t: Ctx) => void): void { const w = c.canvas.width, h = c.canvas.height, [t, tc] = canvas(w, h); tc.drawImage(c.canvas, 0, 0); fn(tc); tc.globalCompositeOperation = 'destination-in'; tc.globalAlpha = 1; tc.drawImage(c.canvas, 0, 0); c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, w, h); c.drawImage(t, 0, 0); c.restore(); }
/** thin bright edge of the silhouette on the side (dx, dy) */
function rim(c: Ctx, dx: number, dy: number, col: string): HTMLCanvasElement { const [r, q] = canvas(c.canvas.width, c.canvas.height); q.drawImage(c.canvas, 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = col; q.fillRect(0, 0, r.width, r.height); q.globalCompositeOperation = 'destination-out'; q.drawImage(c.canvas, -dx, -dy); return r; }
function shade(c: Ctx, top: number, low: number, lx: number, ly: number): void {
  const e = rim(c, 2.5, -4, 'rgba(214,232,255,0.8)');
  over(c, (t) => { const w = t.canvas.width, h = t.canvas.height, g = t.createLinearGradient(lx, ly, w * 0.35, h); g.addColorStop(0, rgba(top)); g.addColorStop(1, rgba(low)); t.globalCompositeOperation = 'multiply'; t.fillStyle = g; t.fillRect(0, 0, w, h); t.globalCompositeOperation = 'source-over'; t.globalAlpha = 0.8; t.drawImage(e, 0, 0); });
}
function fireSide(c: Ctx, lx: number, ly: number, r: number): void {
  const w = c.canvas.width, h = c.canvas.height, dx = lx - w / 2, dy = ly - h * 0.55, d = Math.hypot(dx, dy) || 1, e = rim(c, (dx / d) * 6, (dy / d) * 5, 'rgba(255,214,140,0.95)');
  over(c, (t) => {
    // away from the fire the figure stays in deep warm shadow
    const g = t.createLinearGradient(w / 2 + (dx / d) * w * 0.5, h / 2 + (dy / d) * h * 0.4, w / 2 - (dx / d) * w * 0.55, h / 2 - (dy / d) * h * 0.5); g.addColorStop(0, 'rgba(255,238,206,1)'); g.addColorStop(0.45, 'rgba(255,212,164,1)'); g.addColorStop(1, 'rgba(128,92,136,1)');
    t.globalCompositeOperation = 'multiply'; t.fillStyle = g; t.fillRect(0, 0, w, h);
    const q = t.createRadialGradient(lx, ly, 0, lx, ly, r); q.addColorStop(0, 'rgba(255,140,50,0.42)'); q.addColorStop(0.6, 'rgba(255,120,50,0.15)'); q.addColorStop(1, 'rgba(255,110,50,0)'); t.globalCompositeOperation = 'lighter'; t.fillStyle = q; t.fillRect(0, 0, w, h);
    t.globalCompositeOperation = 'source-over'; t.globalAlpha = 0.9; t.drawImage(e, 0, 0);
  });
}
/** Firelit twin of a baked forest layer: snow goes peach, trunks copper. */
export function litLayer(s: Phaser.Scene, src: string, name: string, lights: { x: number; y: number; r: number; power: number }[], squash: number): string {
  const im = s.textures.get(src).getSourceImage() as HTMLCanvasElement, [cv, c] = canvas(im.width, im.height); c.drawImage(im, 0, 0);
  for (const l of lights) warmLight(c, l, squash); return addTex(s, name, cv);
}

// ───────────────────────────── wood ─────────────────────────────
export const LOOKS = 3, Q = 1.5;
const strip = (k: Kind) => ({ w: KINDS[k].L + KINDS[k].r * 2 + 8, h: KINDS[k].r * 2 + 14 });
/** One atlas for every piece: frames `kind.look.node` (wood), `….h` (glowing cracks) and `….w` (snow crust); whole pieces for the pile: `kind.look`. */
export function woodAtlas(s: Phaser.Scene, P: ForestPalette): string {
  const key = T + 'wood'; if (s.textures.exists(key)) return key;
  const [cv, c] = canvas(1530, 1100); let X = 4, Y = 4, row = 0; const fr: [string, number, number, number, number][] = [];
  const put = (w: number, h: number, fn: (c: Ctx) => void): [number, number] => { const W = w * Q, Hh = h * Q; if (X + W > 1526) { X = 4; Y += row + 4; row = 0; } c.save(); c.translate(X, Y); c.scale(Q, Q); c.beginPath(); c.rect(0, 0, w, h); c.clip(); c.lineCap = c.lineJoin = 'round'; fn(c); c.restore(); const at: [number, number] = [X, Y]; X += W + 4; row = Math.max(row, Hh); return at; };
  for (const kind of Object.keys(KINDS) as Kind[]) for (let look = 0; look < LOOKS; look++) {
    const { w, h } = strip(kind), d = KINDS[kind], n = d.n;
    const wood = (q: Ctx) => { q.translate(w / 2, h / 2); paintWood(q, kind, look, P); };
    for (const [suf, fn] of [['', wood], ['.h', (q: Ctx) => { q.translate(w / 2, h / 2); paintHot(q, kind, look); }], ['.w', (q: Ctx) => { q.translate(w / 2, h / 2); const L = d.L / 2 + d.r * 0.5, r = rng(look + 5); snowLoad(q, r, P, d.L ? [[-L, -d.r * 0.7], [0, -d.r * 0.8], [L, -d.r * 0.7]] : [[-d.r * 0.6, -d.r * 0.6], [d.r * 0.6, -d.r * 0.6]], () => d.r * 0.95, 1, 0); }]] as [string, (q: Ctx) => void][]) {
      const [x, y] = put(w, h, fn); fr.push([`${kind}.${look}${suf}`, x, y, w * Q, h * Q]);
      for (let k = 0; k < n; k++) { const a = Math.round((w * Q * k) / n), b = Math.round((w * Q * (k + 1)) / n); fr.push([`${kind}.${look}.${k}${suf}`, x + a, y, b - a, h * Q]); }
    }
  }
  for (let i = 0; i < 4; i++) { // lumps of ember: ash-grey body + its glow
    const [x, y] = put(26, 20, (q) => { q.translate(13, 11); const r = rng(i + 3); for (const [col, m] of [[0x17131c, 1], [0x3a3036, 0.8]] as const) { q.fillStyle = rgba(col); q.beginPath(); for (let a = 0; a < 7; a++) { const g = (a / 7) * 6.28, R = (7.5 + r() * 3.5) * m; q.lineTo(Math.cos(g) * R * 1.15, Math.sin(g) * R * 0.75 - (1 - m) * 6); } q.fill(); } }); fr.push([`coal.${i}`, x, y, 26 * Q, 20 * Q]);
    const [x2, y2] = put(26, 20, (q) => { q.translate(13, 11); const r = rng(i + 3), g = q.createRadialGradient(0, 2, 0, 0, 0, 11); g.addColorStop(0, 'rgba(255,214,110,1)'); g.addColorStop(0.45, 'rgba(255,112,28,0.95)'); g.addColorStop(1, 'rgba(210,30,10,0)'); q.fillStyle = g; q.beginPath(); for (let a = 0; a < 7; a++) { const e = (a / 7) * 6.28, R = 9 + r() * 3.5; q.lineTo(Math.cos(e) * R * 1.15, Math.sin(e) * R * 0.75); } q.fill(); }); fr.push([`coal.${i}.h`, x2, y2, 26 * Q, 20 * Q]);
  }
  if (Y + row > cv.height) console.error('campfire wood atlas overflow', Y + row);
  addTex(s, 'wood', cv); const t = s.textures.get(key); for (const [n, x, y, w, h] of fr) t.add(n, 0, x, y, w, h); return key;
}
export const stripSize = strip;

function paintWood(c: Ctx, kind: Kind, look: number, P: ForestPalette): void {
  const d = KINDS[kind], r = rng(look * 17 + kind.length * 7 + 1), L = d.L / 2, R = d.r, pale = 0xe8bd84;
  const tube = (col: number, wob: number, face: boolean) => {
    const pts: number[] = [], n = 8; for (let i = 0; i <= n; i++) pts.push(-L - R * 0.6 + ((2 * L + R * 1.1) * i) / n, Math.sin(i * 1.7 + look * 2) * wob);
    for (const [q, w, dy] of [[mix(col, P.dark, 0.7), 1, 0], [mix(col, P.dark, 0.3), 0.82, -0.08], [col, 0.55, -0.2], [mix(col, 0xffe2c0, 0.35), 0.18, -0.34]] as const) { c.fillStyle = rgba(q); taper(c, pts.map((v, i) => (i % 2 ? v + dy * R * 2 : v)), R * 2 * w, R * 2 * w * (kind === 'stick' ? 0.72 : 0.94)); }
    for (let i = 0; i < d.L / 5; i++) { const x = (r() * 2 - 1) * L * 0.95, y = (r() - 0.5) * R * 1.5, l = 5 + r() * 16; c.strokeStyle = rgba(r() < 0.6 ? P.dark : mix(col, 0xffe2c0, 0.4), 0.2 + r() * 0.3); c.lineWidth = 0.7 + r() * R * 0.08; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + l / 2, y + (r() - 0.5) * 3, x + l, y); c.stroke(); }
    if (face) { const X = L + R * 0.45; c.fillStyle = rgba(mix(col, P.dark, 0.5)); blob(c, X, 0, R * 0.52, R * 0.97); c.fillStyle = rgba(pale); blob(c, X, 0, R * 0.42, R * 0.84); c.strokeStyle = rgba(mix(pale, 0x8a4a28, 0.65), 0.75); c.lineWidth = 1; for (const q of [0.25, 0.5, 0.75]) { c.beginPath(); c.ellipse(X, 0, R * 0.42 * q, R * 0.84 * q, 0, 0, 7); c.stroke(); } }
  };
  if (kind === 'stick') { tube([0x8a5a42, 0x76584e, 0x94683e][look], 2.4, false); for (let i = 0; i < 3; i++) { const x = (r() * 1.4 - 0.7) * L, s = r() < 0.5 ? -1 : 1; c.fillStyle = rgba(0x6d4636); taper(c, [x, 0, x + 9, s * (R + 3)], 4, 1.6); } }
  else if (kind === 'log') { tube([0x9a6040, 0xc9d3dd, 0x8c5236][look], 1, true); if (look === 1) for (let i = 0; i < 15; i++) { c.fillStyle = rgba(0x2a2a38, 0.8); const x = (r() * 2 - 1) * L * 0.9; blob(c, x, (r() - 0.5) * R * 1.5, 3 + r() * 7, 1 + r() * 1.1); } }
  else if (kind === 'big') { tube([0xa8623c, 0x9c5a3a, 0xb06a42][look], 0.8, true); for (let i = 0; i < 26; i++) { c.fillStyle = rgba(mix(0x6a3626, 0xd08a58, r()), 0.55); blob(c, (r() * 2 - 1) * L * 0.95, (r() - 0.6) * R * 1.4, 6 + r() * 11, 3 + r() * 3); } }
  else if (kind === 'round') { const b = [0x8a5338, 0xc4cdd8, 0x7a4a36][look]; c.fillStyle = rgba(mix(b, P.dark, 0.45)); blob(c, 0, 0, R, R); c.fillStyle = rgba(mix(b, 0xffe2c0, 0.2)); blob(c, 1, -1.5, R * 0.95, R * 0.93); c.fillStyle = rgba(pale); blob(c, 0, 0, R * 0.8, R * 0.8); c.strokeStyle = rgba(0x9a5a34, 0.65); c.lineWidth = 1.2; for (let q = 0.18; q < 0.8; q += 0.15) { c.beginPath(); c.ellipse(1.5, 0, R * q, R * q * 0.95, 0, 0, 7); c.stroke(); } c.strokeStyle = rgba(0x7a4226, 0.8); c.lineWidth = 1.5; for (let i = 0; i < 3; i++) { const a = i * 2.1 + look; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a) * R * 0.7, Math.sin(a) * R * 0.7); c.stroke(); } }
  else if (kind === 'bark') { // a curl of birch bark
    c.fillStyle = rgba(0xb87a4a); taper(c, [-L, 2, -L * 0.4, 5, L * 0.4, 4, L, -1], R * 1.7, R * 1.5); c.fillStyle = rgba(0xf2efe8); taper(c, [-L, -1, -L * 0.4, 2, L * 0.4, 1, L, -4], R * 1.5, R * 1.3); c.fillStyle = rgba(0xcdbfae); taper(c, [-L, 3, 0, 6, L, 0], 3, 3);
    for (let i = 0; i < 7; i++) { c.fillStyle = rgba(0x33303a, 0.85); blob(c, (r() * 2 - 1) * L * 0.8, (r() - 0.4) * 7, 2 + r() * 5, 0.9); }
    c.strokeStyle = rgba(0xf7f3ec); c.lineWidth = 4; c.beginPath(); c.arc(L * 0.95, -1, 5, -2, 2.6); c.stroke(); c.strokeStyle = rgba(0xb87a4a); c.lineWidth = 2; c.beginPath(); c.arc(L * 0.95, -1, 2.5, -2, 2.6); c.stroke();
  } else if (kind === 'cone') { // an open spruce cone: rows of scales overlapping downwards, a stalk on top
    c.save(); c.rotate(0.35); c.fillStyle = '#4a2a22'; c.beginPath(); c.ellipse(0, 0, R * 0.62, R * 1.02, 0, 0, 7); c.fill(); c.fillRect(-R * 0.08, -R * 1.22, R * 0.16, R * 0.3);
    for (let i = 6; i >= 0; i--) { const y = R * (-0.8 + i * 0.27), w = R * 0.86 * Math.sqrt(Math.max(0.1, 1 - ((i - 2.6) / 4.6) ** 2)), n = i % 2 ? 4 : 3; for (let j = 0; j < n; j++) { const u = (j - (n - 1) / 2) / 1.5, x = u * w * 0.72, sw = w * 0.36, sh = R * 0.3; c.save(); c.translate(x, y); c.rotate(-u * 0.5); c.fillStyle = '#3a201c'; c.beginPath(); c.ellipse(0, sh * 0.35, sw, sh, 0, 0, 7); c.fill(); c.fillStyle = rgba(mix(0x8a5234, 0xc98f58, 0.25 + 0.35 * r() + (u < 0 ? 0.2 : 0))); c.beginPath(); c.moveTo(-sw * 0.9, -sh * 0.5); c.quadraticCurveTo(-sw, sh * 0.8, 0, sh * 1.05); c.quadraticCurveTo(sw, sh * 0.8, sw * 0.9, -sh * 0.5); c.fill(); c.fillStyle = rgba(0xf0c48a, 0.55); c.beginPath(); c.ellipse(0, sh * 0.78, sw * 0.42, sh * 0.14, 0, 0, 7); c.fill(); c.restore(); } }
    c.restore(); }
  else if (kind === 'resin') { tube(0xb0602e, 1.4, true); for (let i = 0; i < 9; i++) { const x = (r() * 2 - 1) * L, y = (r() - 0.5) * R * 1.2; c.fillStyle = 'rgba(255,170,40,0.9)'; blob(c, x, y, 2.5 + r() * 4, 2 + r() * 2.5); c.fillStyle = 'rgba(255,240,180,0.95)'; blob(c, x + 1, y - 1, 1.2, 0.9); } }
  else if (kind === 'bough') { c.fillStyle = rgba(0x5a3c34); taper(c, [-L, 2, 0, 0, L, -2], 6, 2); for (let i = 0; i < 130; i++) { const x = -L * 0.8 + (i / 130) * L * 1.8, s = i % 2 ? 1 : -1, l = R * (0.9 + r() * 0.5); c.strokeStyle = rgba(mix(0x1f5a4a, 0x7fb58a, r() * 0.8), 0.95); c.lineWidth = 1.7; c.beginPath(); c.moveTo(x, 0); c.lineTo(x + 9 + r() * 5, s * l); c.stroke(); } }
  else if (kind === 'potato') { c.fillStyle = rgba(0x8a6038); blob(c, 0, 1, R * 1.05, R * 0.84, 0.2); c.fillStyle = rgba(0xc79a5e); blob(c, 1, -1, R * 0.96, R * 0.74, 0.2); c.fillStyle = rgba(0xe2bd84, 0.8); blob(c, 4, -5, R * 0.45, R * 0.24, 0.2); c.fillStyle = rgba(0x7a5230); for (let i = 0; i < 6; i++) blob(c, (r() - 0.5) * R * 1.4, (r() - 0.5) * R, 1.6, 0.9); }
}
/** Glowing cracks: painted warm on transparent, drawn additively over charred wood. */
function paintHot(c: Ctx, kind: Kind, look: number): void {
  const d = KINDS[kind], r = rng(look * 31 + 5), L = d.L / 2 + d.r * 0.5, R = d.r * 0.92; if (kind === 'potato') return;
  c.save(); c.beginPath(); if (d.L) c.roundRect(-L, -R, L * 2, R * 2, R * 0.8); else c.ellipse(0, 0, R, R, 0, 0, 7); c.clip();
  const g = c.createLinearGradient(0, -R, 0, R); g.addColorStop(0, 'rgba(255,60,10,0.15)'); g.addColorStop(0.55, 'rgba(255,70,12,0.55)'); g.addColorStop(1, 'rgba(255,150,50,0.95)'); c.fillStyle = g; c.fillRect(-L, -R, L * 2, R * 2);
  // alligator plates: dark islands, bright seams
  const cell = Math.max(6, d.r * 0.8); for (let x = -L; x < L; x += cell) for (let y = -R; y < R; y += cell * 0.8) { const w = cell * (0.62 + r() * 0.25); c.fillStyle = 'rgba(40,6,4,0.8)'; c.beginPath(); c.roundRect(x + r() * 2, y + r() * 2, w, w * 0.72, 2); c.fill(); }
  c.globalCompositeOperation = 'lighter'; for (let i = 0; i < (L * R) / 60; i++) { c.fillStyle = 'rgba(255,190,80,0.6)'; blob(c, (r() * 2 - 1) * L, (r() * 2 - 1) * R, 0.8 + r() * 1.4, 0.8 + r()); }
  c.restore();
}
