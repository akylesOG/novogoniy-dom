import { at, blob, canvas, glow, hgrad, inside, mix, rgba, rnd, rosette, taper, vgrad, type Ctx, type Rng } from './paint';
import type { FairPalette } from './palette';

export type Hat = 'shawl' | 'ushanka' | 'papakha' | 'bobble' | 'cap' | 'kokoshnik' | 'jester';
export type Hold = 'none' | 'bublik' | 'parcel' | 'lantern' | 'cup' | 'balloons' | 'tray' | 'pipe' | 'crank';
export interface PersonLook { coat: number; trim?: number; hat: Hat; hatCol?: number; beard?: number; hold?: Hold; apron?: number; /** 1 = grown-up, 0.7 = child */ size?: number; skirt?: boolean; seed?: number; /** seen from behind (looking at the tree) */ back?: boolean; glasses?: boolean }
export const PERSON = { w: 150, h: 270, base: 258 } as const;

/** Ready townsfolk; vary with `{ ...FOLK.x, coat }`. */
export const FOLK: Record<string, PersonLook> = {
  baker: { coat: 0xb8342c, hat: 'shawl', hatCol: 0xe8b04a, apron: 0xf4e6d0, hold: 'bublik', skirt: true, seed: 1 },
  tea: { coat: 0x2f6a78, hat: 'shawl', hatCol: 0xc23048, apron: 0xf4e6d0, hold: 'cup', skirt: true, seed: 2 },
  merchant: { coat: 0x5a3a7a, hat: 'papakha', hatCol: 0x4a3440, beard: 0x8a5a3a, trim: 0xd8c4b0, seed: 3 },
  coachman: { coat: 0x27507a, hat: 'ushanka', hatCol: 0x8a6448, beard: 0xe8e0dc, seed: 4 },
  lady: { coat: 0x9a2850, hat: 'papakha', hatCol: 0xf0e4e0, trim: 0xf4ece8, skirt: true, hold: 'parcel', seed: 5 },
  girl: { coat: 0xe0a03a, hat: 'bobble', hatCol: 0xc8322e, size: 0.72, hold: 'lantern', skirt: true, seed: 6 },
  boy: { coat: 0x2f7a5a, hat: 'ushanka', hatCol: 0x6a4a38, size: 0.72, hold: 'bublik', seed: 7 },
  granny: { coat: 0x6a4a5a, hat: 'shawl', hatCol: 0x2a7a78, skirt: true, size: 0.9, hold: 'parcel', seed: 8 },
  glassblower: { coat: 0xe8dcc8, hat: 'cap', hatCol: 0x7a3a2a, beard: 0xb0683a, apron: 0x7a4a30, hold: 'pipe', seed: 9 },
  organist: { coat: 0x7a2438, hat: 'papakha', hatCol: 0x2a2440, beard: 0xd8d0d0, trim: 0xe8b85a, hold: 'crank', seed: 10 },
  pyro: { coat: 0x2a3474, hat: 'ushanka', hatCol: 0x5a3a30, trim: 0xe8b85a, beard: 0xc88a4a, glasses: true, seed: 11 },
};

/** One figure, about 230 high at size 1. (x, y) = between the feet. `light` 1 = lit from the right, −1 from the left. */
export function paintPerson(c: Ctx, P: FairPalette, x: number, y: number, s: number, o: PersonLook, light = 1): void {
  const r = rnd(o.seed ?? 1), z = s * (o.size ?? 1), kid = (o.size ?? 1) < 0.8, coat = mix(o.coat, P.snowDeep, 0.12), dk = mix(coat, 0x140a2c, 0.55), lt = mix(coat, 0xffd9a0, 0.35), trim = o.trim ?? 0xf0e2d2, skin = 0xf6cfae;
  at(c, x, y, z, () => {
    c.lineCap = 'round'; const hw = o.skirt ? 52 : 43, hy = o.skirt ? -14 : -30;
    // felt boots
    for (const d of [-1, 1]) { c.fillStyle = hgrad(c, d * 17 - 14, d * 17 + 14, 0x5a5468, 0xa8a0ac, 0x7a7284); c.beginPath(); c.roundRect(d * 17 - 11, -40, 22, 36, 6); c.fill(); blob(c, d * 18 + d * 2, -7, 15, 8); }
    const body = (q: Ctx) => { q.moveTo(-27, -152); q.bezierCurveTo(-44, -130, -38, -90, -hw, hy); q.quadraticCurveTo(0, hy + 14, hw, hy); q.bezierCurveTo(38, -90, 44, -130, 27, -152); q.quadraticCurveTo(0, -164, -27, -152); };
    inside(c, body, () => {
      c.fillStyle = hgrad(c, -hw, hw, dk, coat, coat, lt); c.fillRect(-60, -170, 120, 190); c.fillStyle = vgrad(c, -160, 0, mix(coat, 0xffffff, 0.05), coat, dk); c.globalAlpha = 0.4; c.fillRect(-60, -170, 120, 190); c.globalAlpha = 1;
      c.strokeStyle = rgba(dk, 0.6); c.lineWidth = 2; for (const k of [-0.55, 0.5, 0.75]) { c.beginPath(); c.moveTo(k * 26, -96); c.quadraticCurveTo(k * 34, -50, k * hw, hy + 6); c.stroke(); }
      if (o.apron) { c.fillStyle = hgrad(c, -30, 30, mix(o.apron, 0x5a3a70, 0.4), o.apron, mix(o.apron, 0xffffff, 0.2)); c.beginPath(); c.moveTo(-18, -138); c.lineTo(18, -138); c.quadraticCurveTo(24, -80, 32, -20); c.lineTo(-32, -20); c.quadraticCurveTo(-24, -80, -18, -138); c.fill(); if (o.skirt) for (let i = -2; i <= 2; i++) rosette(c, i * 13, -34, 5.5, P.red, P.gold); }
      else if (!o.back) { c.fillStyle = rgba(trim); c.fillRect(-4.5, -150, 9, 150); c.fillStyle = rgba(P.gold); for (let i = 0; i < 4; i++) blob(c, 9, -132 + i * 24, 2.8, 2.8); }
      c.fillStyle = rgba(mix(P.red, dk, o.apron ? 0.1 : 0.4)); c.fillRect(-46, -98, 92, 8); // sash
    });
    c.fillStyle = rgba(mix(trim, P.snowShade, 0.25)); for (let i = -7; i <= 7; i++) blob(c, i * (hw / 7.4), hy + 7 - Math.abs(i) * 0.9, 6.5, 5.5); c.fillStyle = rgba(trim); for (let i = -7; i <= 7; i++) blob(c, i * (hw / 7.4) + 1, hy + 5 - Math.abs(i) * 0.9, 5, 3.8);
    // arms
    const arm = (d: number, hx: number, hyy: number) => { c.fillStyle = rgba(mix(coat, dk, d * light > 0 ? 0.12 : 0.6)); taper(c, [d * 29, -142, d * 43, -116, (d * 40 + hx) / 2, (hyy - 100) / 2 - 2, hx, hyy], 22, 16); c.fillStyle = rgba(trim); blob(c, hx, hyy, 9.5, 8); c.fillStyle = rgba(mix(P.red, 0x2a0a20, d < 0 ? 0.3 : 0.1)); blob(c, hx - d * 5, hyy + 1, 9, 8); };
    const hold = o.back ? 'none' : o.hold ?? 'none';
    if (hold === 'none') { arm(-1, -34, -88); arm(1, 34, -88); } else if (hold === 'pipe') { arm(-1, -22, -124); arm(1, 24, -112); } else if (hold === 'crank') { arm(-1, -30, -92); arm(1, 44, -96); } else if (hold === 'bublik' || hold === 'cup') { arm(-1, -24, -90); arm(1, 26, -112); } else { arm(-1, -22, -96); arm(1, 22, -96); }
    if (hold === 'bublik') { c.strokeStyle = rgba(0x8a4a1c); c.lineWidth = 9; c.beginPath(); c.arc(24, -126, 11, 0, 7); c.stroke(); c.strokeStyle = rgba(0xe09a48); c.lineWidth = 6.5; c.beginPath(); c.arc(23.5, -127, 11, 0, 7); c.stroke(); c.fillStyle = rgba(0xffe9b8); for (let i = 0; i < 8; i++) blob(c, 23.5 + Math.cos(i * 0.8) * 11, -128 + Math.sin(i * 0.8) * 11, 1.2, 1.2); }
    if (hold === 'cup') { c.fillStyle = rgba(P.cream); c.beginPath(); c.roundRect(12, -130, 22, 17, [2, 2, 9, 9]); c.fill(); c.strokeStyle = rgba(P.cream); c.lineWidth = 3; c.beginPath(); c.arc(35, -122, 5, -1.5, 1.6); c.stroke(); rosette(c, 23, -121, 5, P.red, P.gold, 5); }
    if (hold === 'parcel') { c.fillStyle = hgrad(c, -22, 22, 0x7a2030, P.red, 0xe8584a); c.beginPath(); c.roundRect(-21, -116, 42, 32, 4); c.fill(); c.fillStyle = rgba(P.goldLit); c.fillRect(-3, -116, 6, 32); c.fillRect(-21, -103, 42, 5); blob(c, -7, -119, 8, 4.5, 0.5); blob(c, 7, -119, 8, 4.5, -0.5); }
    if (hold === 'lantern') { c.strokeStyle = rgba(P.iron); c.lineWidth = 2.5; c.beginPath(); c.moveTo(24, -92); c.lineTo(28, -78); c.stroke(); glow(c, 28, -62, 60, 0xffa840, 0.9); c.fillStyle = rgba(0xfff0b0); c.beginPath(); c.roundRect(19, -76, 18, 26, 4); c.fill(); c.fillStyle = rgba(P.redDeep); c.fillRect(17, -79, 22, 4); c.fillRect(17, -51, 22, 4); c.fillRect(27, -76, 2, 26); }
    if (hold === 'tray') { c.fillStyle = rgba(P.woodDeep); c.beginPath(); c.roundRect(-44, -96, 88, 10, 3); c.fill(); c.fillStyle = rgba(P.wood); c.fillRect(-42, -97, 84, 4); }
    // collar
    c.fillStyle = rgba(mix(trim, P.snowShade, 0.3)); for (let i = -4; i <= 4; i++) blob(c, i * 7, -150 + Math.abs(i) * -1.2, 8, 8); c.fillStyle = rgba(trim); for (let i = -4; i <= 4; i++) blob(c, i * 7 + 1.5, -152 - Math.abs(i) * 1.2, 6, 5.5);
    head(c, P, r, o, kid ? 32 : 28, kid ? -184 : -182, skin);
    // light: the tree side warm, the far side blue
    void light;
  }, light < 0);
}
function head(c: Ctx, P: FairPalette, r: Rng, o: PersonLook, R: number, y: number, skin: number): void {
  const H = o.hatCol ?? P.red, hd = mix(H, 0x140a2c, 0.5), hl = mix(H, 0xffe0b0, 0.4);
  const fur = (x0: number, y0: number, rx: number, ry: number, col: number, n = 60) => { c.fillStyle = rgba(mix(col, 0x140a2c, 0.35)); blob(c, x0, y0, rx, ry); for (let i = 0; i < n; i++) { const a = r() * 6.3, d = Math.sqrt(r()), fx = x0 + Math.cos(a) * rx * d, fy = y0 + Math.sin(a) * ry * d; c.strokeStyle = rgba(mix(mix(col, 0x140a2c, 0.3), mix(col, 0xffe8c8, 0.5), Math.min(1, Math.max(0, 0.5 + (fx - x0) / rx * 0.3 - (fy - y0) / ry * 0.3 + (r() - 0.5) * 0.4)))); c.lineWidth = 2.2; c.beginPath(); c.moveTo(fx, fy); c.lineTo(fx + (r() - 0.5) * 5, fy - 1.5 - r() * 2.5); c.stroke(); } };
  if (o.back) { c.fillStyle = hgrad(c, -R, R, hd, H, hl); blob(c, 0, y, R + 4, R + 5); if (o.hat === 'shawl') { c.beginPath(); c.moveTo(-R - 4, y + 4); c.lineTo(R + 4, y + 4); c.lineTo(0, y + 74); c.fill(); for (const [a, b] of [[0, 34], [-12, 14], [12, 14], [0, -8]]) rosette(c, a, y + b, 7, 0xf4e2c0, P.red); } else { fur(0, y + 4, R + 6, 13, H); fur(0, y - R * 0.4, R + 2, R * 0.8, H); } return; }
  if (o.hat === 'shawl') { c.fillStyle = hgrad(c, -R - 8, R + 8, hd, H, hl); blob(c, 0, y - 1, R + 8, R + 9); c.beginPath(); c.moveTo(-R - 8, y + 4); c.quadraticCurveTo(-44, y + 40, -40, y + 52); c.quadraticCurveTo(0, y + 74, 40, y + 52); c.quadraticCurveTo(44, y + 40, R + 8, y + 4); c.fill(); }
  if (o.hat === 'ushanka') for (const d of [-1, 1]) { fur(d * (R + 1), y + 10, 11, 20, H, 40); }
  if (o.hat === 'bobble' || o.hat === 'cap') { c.fillStyle = rgba(o.beard ?? 0x7a4226); blob(c, 0, y - 2, R + 2, R + 1); }
  // face
  const g = c.createRadialGradient(R * 0.3, y - R * 0.2, 2, 0, y, R * 1.15); g.addColorStop(0, rgba(mix(skin, 0xfff0d8, 0.5))); g.addColorStop(0.7, rgba(skin)); g.addColorStop(1, rgba(mix(skin, 0xa0506a, 0.45))); c.fillStyle = g; blob(c, 0, y + 1, R, R * 0.96);
  c.fillStyle = 'rgba(236,96,92,0.42)'; blob(c, -R * 0.56, y + R * 0.34, R * 0.24, R * 0.17); blob(c, R * 0.56, y + R * 0.34, R * 0.24, R * 0.17);
  c.fillStyle = rgba(0x241a34); for (const d of [-1, 1]) { blob(c, d * R * 0.36, y + R * 0.06, R * 0.115, R * 0.15); c.fillStyle = '#fff'; blob(c, d * R * 0.36 + 1.2, y + R * 0.0, R * 0.04, R * 0.045); c.fillStyle = rgba(0x241a34); }
  c.strokeStyle = rgba(o.beard ?? 0x7a4a3a); c.lineWidth = 2.4; for (const d of [-1, 1]) { c.beginPath(); c.moveTo(d * R * 0.52, y - R * 0.2); c.quadraticCurveTo(d * R * 0.36, y - R * 0.3, d * R * 0.2, y - R * 0.21); c.stroke(); }
  if (o.beard) { c.fillStyle = rgba(mix(o.beard, 0x2a1430, 0.3)); c.beginPath(); c.moveTo(-R * 0.94, y + R * 0.1); c.quadraticCurveTo(-R * 0.9, y + R * 1.5, 0, y + R * 1.85); c.quadraticCurveTo(R * 0.9, y + R * 1.5, R * 0.94, y + R * 0.1); c.quadraticCurveTo(R * 0.4, y + R * 0.75, 0, y + R * 0.52); c.quadraticCurveTo(-R * 0.4, y + R * 0.75, -R * 0.94, y + R * 0.1); c.fill(); c.strokeStyle = rgba(mix(o.beard, 0xffffff, 0.25), 0.8); c.lineWidth = 1.8; for (let i = -4; i <= 4; i++) { c.beginPath(); c.moveTo(i * R * 0.17, y + R * 0.75); c.quadraticCurveTo(i * R * 0.16, y + R * 1.2, i * R * 0.08, y + R * 1.6); c.stroke(); } c.fillStyle = rgba(mix(o.beard, 0xffffff, 0.12)); blob(c, -R * 0.27, y + R * 0.52, R * 0.32, R * 0.13, -0.25); blob(c, R * 0.27, y + R * 0.52, R * 0.32, R * 0.13, 0.25); }
  c.strokeStyle = rgba(0xa03a3a); c.lineWidth = 2.4; c.beginPath(); c.arc(0, y + R * (o.beard ? 0.56 : 0.36), R * 0.2, 0.25, Math.PI - 0.25); c.stroke(); c.fillStyle = 'rgba(226,120,100,0.75)'; blob(c, 0, y + R * 0.27, R * 0.13, R * 0.1);
  if (o.glasses) { c.strokeStyle = rgba(P.gold); c.lineWidth = 2.6; for (const d of [-1, 1]) { c.beginPath(); c.arc(d * R * 0.38, y + R * 0.06, R * 0.29, 0, 7); c.stroke(); } c.fillStyle = 'rgba(255,220,150,0.25)'; for (const d of [-1, 1]) blob(c, d * R * 0.38, y + R * 0.06, R * 0.27, R * 0.27); }
  // hats
  if (o.hat === 'shawl') { c.save(); c.beginPath(); c.ellipse(0, y - 1, R + 8, R + 9, 0, 0, 7); c.ellipse(0, y + 3, R * 0.9, R * 0.92, 0, 0, 7); c.clip('evenodd'); c.fillStyle = hgrad(c, -R - 8, R + 8, hd, H, hl); c.fillRect(-60, y - 60, 120, 120); for (let i = 0; i < 7; i++) { const a = Math.PI + (i / 6) * Math.PI; rosette(c, Math.cos(a) * (R + 3), y - 1 + Math.sin(a) * (R + 4), 5, i % 2 ? 0xf6e4c4 : P.red, P.gold, 5); } c.restore(); for (const [a, b] of [[-26, 48], [-13, 56], [0, 59], [13, 56], [26, 48]]) rosette(c, a, y + b, 5.5, a % 2 ? 0xf6e4c4 : P.red, P.gold, 5); c.fillStyle = rgba(mix(H, 0xffffff, 0.12)); blob(c, -6, y + R + 8, 8, 5, 0.5); blob(c, 7, y + R + 8, 8, 5, -0.5); c.strokeStyle = rgba(P.gold, 0.8); c.lineWidth = 1.6; for (let i = -9; i <= 9; i++) { c.beginPath(); c.moveTo(i * 4.2, y + 65 - Math.abs(i) * 1.5); c.lineTo(i * 4.4, y + 71 - Math.abs(i) * 1.5); c.stroke(); } }
  else if (o.hat === 'ushanka') { c.fillStyle = hgrad(c, -R, R, hd, H, hl); c.beginPath(); c.ellipse(0, y - R * 0.55, R + 2, R * 0.85, 0, Math.PI, 0); c.fill(); fur(0, y - R * 0.55, R + 6, 11, mix(H, 0xffffff, 0.12)); }
  else if (o.hat === 'papakha') { fur(0, y - R * 0.95, R + 4, R * 0.62, H, 110); c.fillStyle = rgba(P.gold); }
  else if (o.hat === 'bobble') { c.fillStyle = hgrad(c, -R, R, hd, H, hl); c.beginPath(); c.moveTo(-R - 2, y - R * 0.3); c.bezierCurveTo(-R, y - R * 1.7, R, y - R * 1.7, R + 2, y - R * 0.3); c.fill(); c.fillStyle = rgba(P.cream); c.beginPath(); c.roundRect(-R - 4, y - R * 0.55, R * 2 + 8, 13, 6); c.fill(); fur(0, y - R * 1.5, 11, 11, 0xf4ece4, 30); }
  else if (o.hat === 'cap') { c.fillStyle = hgrad(c, -R, R, hd, H, hl); c.beginPath(); c.ellipse(0, y - R * 0.6, R + 6, R * 0.6, 0, Math.PI, 0); c.fill(); c.fillStyle = rgba(hd); c.beginPath(); c.ellipse(4, y - R * 0.56, R + 1, 6, 0, 0, Math.PI); c.fill(); }
  else if (o.hat === 'kokoshnik') { c.fillStyle = hgrad(c, -R, R, hd, H, hl); c.beginPath(); c.moveTo(-R - 8, y - 2); c.quadraticCurveTo(-R - 6, y - R * 1.4, 0, y - R * 2); c.quadraticCurveTo(R + 6, y - R * 1.4, R + 8, y - 2); c.quadraticCurveTo(R * 0.6, y - R * 1.05, 0, y - R * 0.85); c.quadraticCurveTo(-R * 0.6, y - R * 1.05, -R - 8, y - 2); c.fill(); rosette(c, 0, y - R * 1.4, 8, P.goldLit, P.red); c.fillStyle = rgba(0xffffff); for (let i = -5; i <= 5; i++) blob(c, i * 6, y - R * 0.86 + i * i * 0.8, 2.4, 2.4); }
  else if (o.hat === 'jester') { for (const d of [-1, 1]) { c.fillStyle = rgba(d < 0 ? P.red : P.gold); c.beginPath(); c.moveTo(0, y - R * 0.3); c.lineTo(d * (R + 3), y - R * 0.25); c.quadraticCurveTo(d * R * 1.2, y - R * 1.7, d * R * 1.7, y - R * 0.9); c.quadraticCurveTo(d * R * 1.1, y - R * 2.5, 0, y - R * 1.3); c.fill(); bulb0(c, d * R * 1.7, y - R * 0.85); } }
}
const bulb0 = (c: Ctx, x: number, y: number) => { c.fillStyle = '#ffe08a'; blob(c, x, y, 5, 5); c.fillStyle = '#fff8dc'; blob(c, x - 1, y - 1.5, 1.8, 1.8); };

/** A figure on its own canvas, for a sprite. Foot at (75, 258)·k. */
export function personStamp(P: FairPalette, look: PersonLook, k = 1, light = 1): HTMLCanvasElement {
  const [cv, c] = canvas(PERSON.w * k, PERSON.h * k); c.scale(k, k); paintPerson(c, P, PERSON.w / 2, PERSON.base, 1, look, light);
  c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-atop'; const g = c.createLinearGradient(0, 0, cv.width, 0); g.addColorStop(light > 0 ? 0 : 1, rgba(P.snowDeep, 0.36)); g.addColorStop(0.5, rgba(P.snowShade, 0.06)); g.addColorStop(light > 0 ? 1 : 0, 'rgba(255,168,80,0.34)'); c.fillStyle = g; c.fillRect(0, 0, cv.width, cv.height); return cv;
}
/** Far crowd: rim-lit silhouettes watching the tree. */
export function paintCrowd(c: Ctx, P: FairPalette, x0: number, x1: number, y: number, s: number, seed: number, dens = 1): void {
  const r = rnd(seed), coats = [0x8a2a3c, 0x2f4a84, 0x6a3a70, 0x2a6464, 0x9a6a34, 0x4a3a5a], hats: Hat[] = ['shawl', 'ushanka', 'papakha', 'shawl', 'bobble', 'ushanka'];
  for (let x = x0; x < x1;) { if (r() < 0.75) paintPerson(c, P, x, y + (r() - 0.5) * 12 * s, s * (0.9 + r() * 0.16), { coat: mix(coats[Math.floor(r() * 6)], P.snowDeep, 0.25), hat: hats[Math.floor(r() * 6)], hatCol: [0xb8403c, 0x7a5a48, 0xd8c8c0, 0xc8923a, 0x3a6a7a][Math.floor(r() * 5)], skirt: r() < 0.5, back: r() < 0.6, size: r() < 0.2 ? 0.7 : 1, seed: Math.floor(r() * 999) }, x < (x0 + x1) / 2 ? 1 : -1); x += (38 + r() * 70) * s * 1.6 / dens; }
}
