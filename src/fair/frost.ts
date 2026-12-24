import Phaser from 'phaser';
import { audio } from '../core/audio';
import { blob, canvas, flourish, glow, hgrad, inside, mix, rgba, rnd, taper, vgrad, type Ctx } from './paint';
import type { FairPalette } from './palette';

/**
 * DED MOROZ AND SNEGUROCHKA — jointed figures of our own design. He: sapphire velvet to the ground, gold and silver embroidery, a boyar hat, a staff with
 * a crystal star. She: ice-silk bell coat with silver frost, a pearl kokoshnik with fur, a long fair braid. Origin = between the feet.
 * He is 350 units high at scale 1, she is 262 (a grown-up of the crowd is 230).
 */
export type FrostFolk = Phaser.GameObjects.Container & {
  walkTo(x: number, onDone?: () => void, speed?: number): void;
  wave(): void; talk(ms?: number): void; joy(): void;
  /** 1 = looks to the right, −1 = to the left */
  face(dir: number): void;
  readonly walking: boolean;
};
export type Moroz = FrostFolk & {
  /** lifts the staff and strikes the ground; `onHit` at the blow */
  strike(onHit?: () => void): void;
  /** hold the staff up (true) or put it down: for drawing frost. `crystal()` = its tip in world coordinates */
  raise(on: boolean): void; crystal(): { x: number; y: number };
};
export type Snegurochka = FrostFolk & { curtsy(onDone?: () => void): void; /** hold a texture in her hands, null = empty */ carry(key: string | null, scale?: number): void };

interface Part { w: number; h: number; ox: number; oy: number; draw: (c: Ctx) => void }
const snowflake = (c: Ctx, x: number, y: number, R: number, col: number, a = 1): void => { c.strokeStyle = rgba(col, a); c.lineWidth = Math.max(0.8, R * 0.14); for (let i = 0; i < 6; i++) { const q = (i * Math.PI) / 3 + 0.52, X = Math.cos(q), Y = Math.sin(q); c.beginPath(); c.moveTo(x, y); c.lineTo(x + X * R, y + Y * R); for (const d of [-0.8, 0.8]) { c.moveTo(x + X * R * 0.55, y + Y * R * 0.55); c.lineTo(x + X * R * 0.55 + Math.cos(q + d) * R * 0.34, y + Y * R * 0.55 + Math.sin(q + d) * R * 0.34); } c.stroke(); } };
const fur = (c: Ctx, seed: number, pts: [number, number][], w: number, lit = 0xffffff, sh = 0xa9b6e0): void => {
  const r = rnd(seed), n = pts.length - 1; const at = (k: number): [number, number] => { const i = Math.min(n - 1, Math.floor(k * n)), f = k * n - i; return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f]; };
  let L = 0; for (let i = 0; i < n; i++) L += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); const m = Math.max(6, Math.round(L / (w * 0.3)));
  for (const [col, dx, dy, z] of [[sh, -0.05, 0.08, 0.56], [mix(sh, lit, 0.6), 0.03, -0.02, 0.48], [lit, 0.1, -0.12, 0.34]]) { c.fillStyle = rgba(col); for (let i = 0; i <= m; i++) { const [x, y] = at(i / m * 0.999); blob(c, x + dx * w + (r() - 0.5) * w * 0.16, y + dy * w + (r() - 0.5) * w * 0.16, w * z * (0.85 + r() * 0.3), w * z * (0.8 + r() * 0.3)); } }
  c.lineWidth = Math.max(0.8, w * 0.05); for (let i = 0; i < m * 3; i++) { const [x, y] = at(r() * 0.999), a = r() * 6.28; c.strokeStyle = rgba(r() < 0.5 ? lit : sh, 0.6); c.beginPath(); const X = x + Math.cos(a) * w * 0.4, Y = y + Math.sin(a) * w * 0.4; c.moveTo(X, Y); c.lineTo(X + Math.cos(a) * w * 0.17, Y + Math.sin(a) * w * 0.17 + 1); c.stroke(); }
};
const SKIN = 0xf8d2b4;
const face = (c: Ctx, R: number): void => { const g = c.createRadialGradient(R * 0.3, -R * 0.25, 2, 0, 0, R * 1.1); g.addColorStop(0, rgba(0xffe9d2)); g.addColorStop(0.7, rgba(SKIN)); g.addColorStop(1, rgba(mix(SKIN, 0xb05a78, 0.4))); c.fillStyle = g; blob(c, 0, 0, R, R * 0.97); };

// ───────────────────────────── Ded Moroz ─────────────────────────────
const V = 0x24479e, VD = 0x101f5c, VL = 0x4f80dc;
const morozParts = (P: FairPalette): Record<string, Part> => ({
  boot: { w: 60, h: 34, ox: 26, oy: 28, draw: (c) => { c.fillStyle = hgrad(c, 0, 56, 0x9aa4cc, 0xffffff, 0xc8d0ec); c.beginPath(); c.moveTo(8, 0); c.lineTo(34, 0); c.quadraticCurveTo(36, 12, 50, 15); c.quadraticCurveTo(60, 20, 54, 29); c.lineTo(10, 29); c.quadraticCurveTo(4, 14, 8, 0); c.fill(); c.strokeStyle = rgba(P.gold); c.lineWidth = 2; c.beginPath(); c.moveTo(12, 23); c.lineTo(52, 23); c.stroke(); } },
  body: { w: 230, h: 262, ox: 115, oy: 254, draw: (c) => {
    const p = (q: Ctx) => { q.moveTo(80, 18); q.bezierCurveTo(48, 50, 52, 130, 20, 240); q.quadraticCurveTo(115, 268, 210, 240); q.bezierCurveTo(178, 130, 182, 50, 150, 18); q.quadraticCurveTo(115, 4, 80, 18); };
    inside(c, p, () => {
      c.fillStyle = hgrad(c, 20, 210, VD, V, V, VL, mix(VL, 0xffc890, 0.3)); c.fillRect(0, 0, 230, 262); c.fillStyle = vgrad(c, 0, 262, mix(V, 0xffffff, 0.08), V, VD); c.globalAlpha = 0.35; c.fillRect(0, 0, 230, 262); c.globalAlpha = 1;
      c.lineWidth = 5; for (const [a, b] of [[70, 44], [90, 80], [142, 152], [160, 186]]) { c.strokeStyle = 'rgba(8,14,60,0.35)'; c.beginPath(); c.moveTo(a, 124); c.quadraticCurveTo((a + b) / 2, 180, b, 250); c.stroke(); c.strokeStyle = 'rgba(150,190,255,0.22)'; c.lineWidth = 3; c.beginPath(); c.moveTo(a + 6, 124); c.quadraticCurveTo((a + b) / 2 + 7, 180, b + 8, 250); c.stroke(); c.lineWidth = 5; }
      const r = rnd(7); for (let i = 0; i < 26; i++) { const x = 26 + r() * 180, y = 40 + r() * 140; if (Math.abs(x - 115) > 22) snowflake(c, x, y, 4 + r() * 5, 0xe4f0ff, 0.8); }
      // gold embroidery round the hem
      c.fillStyle = rgba(VD, 0.75); c.beginPath(); c.moveTo(0, 190); c.quadraticCurveTo(115, 212, 230, 190); c.lineTo(230, 262); c.lineTo(0, 262); c.fill(); c.strokeStyle = rgba(P.gold); c.lineWidth = 3; for (const y of [190, 232]) { c.beginPath(); c.moveTo(10, y); c.quadraticCurveTo(115, y + 22, 220, y); c.stroke(); }
      for (const d of [false, true]) { flourish(c, P, d ? 88 : 142, 220, 0.82, d, P.goldLit, 0xe4f0ff); flourish(c, P, d ? 58 : 172, 216, 0.6, d, P.goldLit, 0xe4f0ff); } for (const x of [90, 140, 46, 184]) snowflake(c, x, 214 + (x > 80 && x < 150 ? 4 : -2), 8, 0xffffff);
      // embroidered breast
      for (const d of [false, true]) { flourish(c, P, d ? 100 : 130, 96, 0.62, d, P.goldLit, 0xe4f0ff); }
    });
    fur(c, 3, [[112, 44], [113, 120], [113, 180], [113, 238]], 24); fur(c, 4, [[20, 240], [66, 251], [115, 255], [164, 251], [210, 240]], 25);
    // crimson sash with fringe
    c.fillStyle = vgrad(c, 118, 138, 0xe84a40, P.red, P.redDeep); c.beginPath(); c.moveTo(53, 116); c.quadraticCurveTo(115, 134, 177, 116); c.lineTo(180, 134); c.quadraticCurveTo(115, 153, 50, 134); c.fill(); c.strokeStyle = rgba(P.gold); c.lineWidth = 2; for (const y of [119, 132]) { c.beginPath(); c.moveTo(53, y); c.quadraticCurveTo(115, y + 17, 177, y); c.stroke(); } for (const [x, a] of [[92, -0.06], [104, 0.05]]) { c.save(); c.translate(x, 138); c.rotate(a); c.fillStyle = vgrad(c, 0, 58, P.red, P.redDeep); c.fillRect(-6, 0, 12, 52); c.fillStyle = rgba(P.gold); c.fillRect(-6, 40, 12, 3); c.strokeStyle = rgba(P.goldLit); c.lineWidth = 1.4; for (let i = -5; i <= 5; i += 2) { c.beginPath(); c.moveTo(i, 52); c.lineTo(i, 63); c.stroke(); } c.restore(); }
  } },
  arm: { w: 74, h: 128, ox: 36, oy: 16, draw: (c) => { c.fillStyle = hgrad(c, 6, 66, VD, V, VL); c.beginPath(); c.moveTo(18, 8); c.quadraticCurveTo(4, 50, 10, 92); c.lineTo(62, 92); c.quadraticCurveTo(66, 50, 54, 8); c.quadraticCurveTo(36, -4, 18, 8); c.fill(); for (const [x, y] of [[26, 32], [44, 48], [28, 62]]) snowflake(c, x, y, 6, 0xe4f0ff, 0.85); c.strokeStyle = rgba(P.gold); c.lineWidth = 2.4; c.beginPath(); c.moveTo(9, 78); c.quadraticCurveTo(36, 84, 64, 78); c.stroke(); c.fillStyle = hgrad(c, 18, 56, P.redDeep, P.red, 0xf06a54); c.beginPath(); c.roundRect(20, 92, 34, 34, 15); c.fill(); blob(c, 53, 104, 7, 10, -0.4); snowflake(c, 37, 111, 7, 0xffffff, 0.9); fur(c, 6, [[12, 90], [36, 95], [61, 90]], 21); } },
  head: { w: 130, h: 150, ox: 65, oy: 128, draw: (c) => {
    c.save(); c.translate(65, 92); c.fillStyle = rgba(0xdfe6f8); blob(c, 0, 4, 39, 34); face(c, 32); c.fillStyle = 'rgba(236,88,80,0.45)'; blob(c, -19, 9, 9, 6.5); blob(c, 19, 9, 9, 6.5);
    c.fillStyle = rgba(0xe89a84); blob(c, 1, 8, 7.4, 6.4); c.fillStyle = 'rgba(255,255,255,0.5)'; blob(c, 3, 5.5, 2.4, 1.8); c.strokeStyle = 'rgba(150,80,80,0.5)'; c.lineWidth = 1.4; for (const d of [-1, 1]) for (const a of [-0.35, 0, 0.35]) { c.beginPath(); c.moveTo(d * 22, 1 + a * 6); c.lineTo(d * 27, 0 + a * 13); c.stroke(); }
    // boyar hat: brocade crown flaring up, tall fur band
    c.fillStyle = hgrad(c, -44, 44, VD, V, VL, mix(VL, 0xffc890, 0.3)); c.beginPath(); c.moveTo(-34, -22); c.lineTo(-43, -72); c.quadraticCurveTo(0, -90, 43, -72); c.lineTo(34, -22); c.fill(); c.fillStyle = hgrad(c, -44, 44, VD, mix(V, VL, 0.4), mix(VL, 0xffffff, 0.2)); c.beginPath(); c.ellipse(0, -74, 43, 10, 0, 0, 7); c.fill(); c.strokeStyle = rgba(P.gold); c.lineWidth = 2.6; c.stroke(); flourish(c, P, 13, -50, 0.5, false, P.goldLit, 0xe4f0ff); flourish(c, P, -13, -50, 0.5, true, P.goldLit, 0xe4f0ff); c.fillStyle = rgba(P.goldLit); blob(c, 0, -54, 9.5, 11); c.fillStyle = rgba(0x7ac8ff); blob(c, 0, -54, 6.5, 8); c.fillStyle = '#fff'; blob(c, 2, -57, 2, 2.6);
    fur(c, 9, [[-37, -20], [-20, -26], [0, -28], [20, -26], [37, -20]], 27); c.restore();
  } },
  brows: { w: 70, h: 18, ox: 35, oy: 10, draw: (c) => { c.strokeStyle = '#f4f7ff'; c.lineCap = 'round'; c.lineWidth = 6.5; for (const d of [-1, 1]) { c.beginPath(); c.moveTo(35 + d * 26, 12); c.quadraticCurveTo(35 + d * 17, 4, 35 + d * 7, 10); c.stroke(); } } },
  eyes: { w: 50, h: 16, ox: 25, oy: 8, draw: (c) => { for (const x of [13, 37]) { c.fillStyle = '#1f2a5c'; blob(c, x, 8, 4, 5.2); c.fillStyle = '#fff'; blob(c, x + 1.4, 6, 1.5, 1.8); } } },
  mouth: { w: 26, h: 20, ox: 13, oy: 4, draw: (c) => { c.fillStyle = '#8a2a3a'; blob(c, 13, 9, 9, 8); c.fillStyle = '#e8737a'; blob(c, 13, 13, 6, 4); } },
  beard: { w: 124, h: 146, ox: 62, oy: 16, draw: (c) => {
    c.fillStyle = vgrad(c, 0, 146, 0xf4f8ff, 0xe4ebfb, 0xb8c6ea); c.beginPath(); c.moveTo(24, 6); c.bezierCurveTo(4, 40, 12, 86, 34, 108); c.bezierCurveTo(40, 128, 54, 132, 60, 144); c.bezierCurveTo(68, 130, 84, 126, 90, 108); c.bezierCurveTo(112, 86, 120, 40, 100, 6); c.quadraticCurveTo(86, 32, 62, 30); c.quadraticCurveTo(38, 32, 24, 6); c.fill();
    c.lineCap = 'round'; const r = rnd(5); for (let i = 0; i < 38; i++) { const u = i / 37 * 2 - 1, x0 = 62 + u * 38, y0 = 28 + Math.abs(u) * -14 + r() * 24, L = 40 + r() * 52; c.strokeStyle = rgba(r() < 0.5 ? 0xffffff : 0x9fb0de, 0.65); c.lineWidth = 1.4 + r() * 2; c.beginPath(); c.moveTo(x0, y0); c.bezierCurveTo(x0 + u * 14, y0 + L * 0.35, x0 - u * 4, y0 + L * 0.7, 62 + u * 20 + (r() - 0.5) * 9, y0 + L); c.stroke(); }
    snowflake(c, 48, 72, 5, 0xbfe0ff); snowflake(c, 78, 88, 4, 0xbfe0ff);
  } },
  stache: { w: 84, h: 34, ox: 42, oy: 10, draw: (c) => { for (const d of [-1, 1]) { c.fillStyle = d > 0 ? '#ffffff' : '#dfe7fa'; c.beginPath(); c.moveTo(42, 5); c.bezierCurveTo(42 + d * 16, 0, 42 + d * 34, 6, 42 + d * 40, 24); c.bezierCurveTo(42 + d * 30, 26, 42 + d * 12, 26, 42, 13); c.fill(); c.strokeStyle = 'rgba(140,160,215,0.6)'; c.lineWidth = 1.4; for (const q of [0.4, 0.7]) { c.beginPath(); c.moveTo(42 + d * 4, 9 + q * 4); c.quadraticCurveTo(42 + d * 20, 10 + q * 9, 42 + d * 34, 20 + q * 3); c.stroke(); } } } },
  staff: { w: 96, h: 376, ox: 48, oy: 242, draw: (c) => {
    c.fillStyle = hgrad(c, 43, 53, 0x5a78c0, 0xffffff, 0x9ab4e8); c.fillRect(43.5, 70, 9, 304); c.strokeStyle = rgba(0x4a68b8, 0.6); c.lineWidth = 3; for (let i = 0; i < 21; i++) { c.beginPath(); c.moveTo(43, 86 + i * 14); c.lineTo(53, 78 + i * 14); c.stroke(); } for (const y of [96, 368]) { c.fillStyle = rgba(P.gold); c.beginPath(); c.roundRect(40, y - 5, 16, 9, 3); c.fill(); }
    glow(c, 48, 44, 46, 0x9ad8ff, 0.9); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283, L = i % 2 ? 22 : 40; for (const d of [-1, 1]) { c.fillStyle = rgba(d < 0 ? 0xf4fcff : 0x8ac8ff, 0.95); c.beginPath(); c.moveTo(48, 44); c.lineTo(48 + Math.cos(a + d * 0.3) * 11, 44 + Math.sin(a + d * 0.3) * 11); c.lineTo(48 + Math.cos(a) * L, 44 + Math.sin(a) * L); c.fill(); } } c.fillStyle = '#ffffff'; blob(c, 48, 44, 8, 8); glow(c, 48, 44, 24, 0xffffff, 0.8);
    c.fillStyle = rgba(P.red); blob(c, 38, 104, 11, 6, 0.4); blob(c, 58, 104, 11, 6, -0.4); taper(c, [46, 106, 38, 136], 5, 8); taper(c, [50, 106, 59, 132], 5, 8);
  } },
});

// ───────────────────────────── Snegurochka ─────────────────────────────
const I = 0xbfdcfa, ID = 0x6a94d8, IL = 0xf4fbff, HAIR = 0xf0cf8a, HAIRD = 0xb8854a;
const snegParts = (_P: FairPalette): Record<string, Part> => ({
  boot: { w: 44, h: 28, ox: 18, oy: 23, draw: (c) => { c.fillStyle = hgrad(c, 0, 40, 0xa0b0dc, 0xffffff); c.beginPath(); c.moveTo(6, 0); c.lineTo(26, 0); c.quadraticCurveTo(28, 10, 36, 13); c.quadraticCurveTo(43, 18, 38, 24); c.lineTo(8, 24); c.quadraticCurveTo(3, 10, 6, 0); c.fill(); } },
  body: { w: 170, h: 176, ox: 85, oy: 164, draw: (c) => {
    const p = (q: Ctx) => { q.moveTo(62, 8); q.bezierCurveTo(48, 34, 60, 62, 52, 74); q.bezierCurveTo(40, 110, 22, 132, 14, 154); q.quadraticCurveTo(85, 176, 156, 154); q.bezierCurveTo(148, 132, 130, 110, 118, 74); q.bezierCurveTo(110, 62, 122, 34, 108, 8); q.quadraticCurveTo(85, 0, 62, 8); };
    inside(c, p, () => {
      c.fillStyle = hgrad(c, 14, 156, ID, I, IL, mix(IL, 0xffe0b8, 0.4)); c.fillRect(0, 0, 170, 176); c.fillStyle = vgrad(c, 60, 170, 0xffffff, I, 0x7aa4e4); c.globalAlpha = 0.4; c.fillRect(0, 60, 170, 116); c.globalAlpha = 1;
      for (const [a, b] of [[64, 36], [74, 62], [98, 112], [108, 136]]) { c.strokeStyle = 'rgba(80,120,200,0.32)'; c.lineWidth = 4; c.beginPath(); c.moveTo(a, 76); c.quadraticCurveTo((a + b) / 2, 116, b, 166); c.stroke(); c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = 2; c.beginPath(); c.moveTo(a + 5, 76); c.quadraticCurveTo((a + b) / 2 + 6, 116, b + 6, 166); c.stroke(); }
      const r = rnd(12); for (let i = 0; i < 24; i++) { const y = 20 + r() * 100, x = 85 + (r() - 0.5) * (70 + y * 0.6); snowflake(c, x, y, 3 + r() * 4, 0x5a90dc, 0.6); } for (let i = 0; i < 7; i++) snowflake(c, 28 + i * 19, 141 + Math.sin((i / 6) * Math.PI) * 9, 9, i % 2 ? 0xffffff : 0x4a80d4); c.strokeStyle = rgba(0xffffff, 0.95); c.lineWidth = 2.4; c.beginPath(); c.moveTo(14, 124); c.quadraticCurveTo(85, 146, 156, 124); c.stroke();
      c.fillStyle = vgrad(c, 68, 82, 0xffffff, 0x9ac0f4, 0x5a8ad4); c.beginPath(); c.moveTo(44, 68); c.quadraticCurveTo(85, 78, 126, 68); c.lineTo(128, 80); c.quadraticCurveTo(85, 92, 42, 80); c.fill(); c.fillStyle = '#fff'; blob(c, 85, 80, 7, 7); c.fillStyle = rgba(0x7ac8ff); blob(c, 85, 80, 4.6, 4.6);
    });
    fur(c, 13, [[85, 24], [85, 66]], 15); fur(c, 14, [[85, 92], [85, 158]], 16); fur(c, 15, [[14, 154], [50, 164], [85, 167], [120, 164], [156, 154]], 20); fur(c, 16, [[60, 12], [85, 19], [110, 12]], 20);
  } },
  arm: { w: 50, h: 90, ox: 24, oy: 12, draw: (c) => { c.fillStyle = hgrad(c, 6, 44, ID, I, IL); c.beginPath(); c.moveTo(14, 6); c.quadraticCurveTo(6, 34, 11, 62); c.lineTo(40, 62); c.quadraticCurveTo(44, 34, 36, 6); c.quadraticCurveTo(25, -2, 14, 6); c.fill(); snowflake(c, 24, 26, 5, 0x5a90dc, 0.7); snowflake(c, 28, 44, 5, 0x5a90dc, 0.7); c.fillStyle = hgrad(c, 14, 38, 0xa8b8e4, 0xffffff); c.beginPath(); c.roundRect(14, 62, 23, 25, 11); c.fill(); blob(c, 36, 70, 5, 7, -0.4); snowflake(c, 25, 76, 5, 0x5a90dc); fur(c, 17, [[10, 61], [25, 64], [41, 61]], 15); } },
  braid: { w: 40, h: 128, ox: 20, oy: 8, draw: (c) => { for (let i = 0; i < 8; i++) { const y = 10 + i * 12, w = 11 - i * 0.6; for (const d of [-1, 1]) { c.fillStyle = hgrad(c, 8, 32, HAIRD, HAIR, 0xffecb8); blob(c, 20 + d * w * 0.42, y, w * 0.78, 9, d * 0.65); c.strokeStyle = rgba(HAIRD, 0.6); c.lineWidth = 1; c.beginPath(); c.moveTo(20 + d * w, y - 6); c.quadraticCurveTo(20 + d * w * 0.5, y + 2, 20, y + 7); c.stroke(); } } c.fillStyle = rgba(HAIR); taper(c, [20, 104, 19, 114, 22, 126], 11, 2); c.fillStyle = rgba(0x4a86e0); blob(c, 11, 101, 9, 5.4, 0.45); blob(c, 29, 101, 9, 5.4, -0.45); taper(c, [18, 102, 12, 120], 4, 6); taper(c, [22, 102, 29, 118], 4, 6); c.fillStyle = '#d8ecff'; blob(c, 20, 101, 3.6, 3.6); } },
  head: { w: 116, h: 118, ox: 58, oy: 100, draw: (c) => {
    c.save(); c.translate(58, 68); c.fillStyle = hgrad(c, -32, 32, HAIRD, HAIR, 0xffecb8); blob(c, 0, 1, 32, 30); face(c, 28); c.fillStyle = 'rgba(240,96,110,0.42)'; blob(c, -16, 9, 7, 5); blob(c, 16, 9, 7, 5);
    c.strokeStyle = rgba(HAIRD); c.lineWidth = 2; for (const d of [-1, 1]) { c.beginPath(); c.moveTo(d * 16, -8); c.quadraticCurveTo(d * 11, -12, d * 6, -9); c.stroke(); } c.fillStyle = rgba(HAIR); c.beginPath(); c.moveTo(-28, -4); c.quadraticCurveTo(-20, -24, 2, -22); c.quadraticCurveTo(22, -22, 28, -4); c.quadraticCurveTo(30, -30, 0, -32); c.quadraticCurveTo(-30, -30, -28, -4); c.fill(); c.fillStyle = 'rgba(226,130,110,0.7)'; blob(c, 0, 6, 3, 2.3);
    // pearl kokoshnik
    c.fillStyle = vgrad(c, -68, -14, 0xf4fbff, 0x9ac4f6, 0x4a80d4); c.beginPath(); c.moveTo(-39, -10); c.bezierCurveTo(-50, -40, -26, -50, 0, -67); c.bezierCurveTo(26, -50, 50, -40, 39, -10); c.quadraticCurveTo(22, -26, 0, -27); c.quadraticCurveTo(-22, -26, -39, -10); c.fill(); snowflake(c, 0, -44, 13, 0xffffff); snowflake(c, -23, -32, 7, 0xffffff); snowflake(c, 23, -32, 7, 0xffffff); c.fillStyle = rgba(0x3f78d8); blob(c, 0, -44, 3.6, 3.6);
    for (let i = 0; i <= 18; i++) { const u = i / 18 * 2 - 1, x = u * 41, y = -14 - 51 * Math.pow(1 - Math.abs(u), 0.62) + (Math.abs(u) > 0.9 ? 3 : 0); c.fillStyle = '#ffffff'; blob(c, x, y, 3, 3); c.fillStyle = 'rgba(140,170,230,0.6)'; blob(c, x - 0.8, y + 0.9, 1.4, 1.4); } fur(c, 18, [[-34, -12], [-18, -22], [0, -25], [18, -22], [34, -12]], 13); for (const d of [-1, 1]) for (let i = 0; i < 4; i++) { c.fillStyle = '#fff'; blob(c, d * 33, 0 + i * 6, 2.2, 2.2); }
    c.restore();
  } },
  brows: { w: 4, h: 4, ox: 2, oy: 2, draw: () => {} },
  eyes: { w: 44, h: 18, ox: 22, oy: 9, draw: (c) => { for (const [x, d] of [[12, -1], [32, 1]]) { c.fillStyle = '#23407e'; blob(c, x, 9, 4, 5.4); c.fillStyle = '#6ab0ff'; blob(c, x, 11, 2.4, 2.6); c.fillStyle = '#fff'; blob(c, x + 1.4, 6.6, 1.6, 1.9); c.strokeStyle = '#2a2448'; c.lineWidth = 1.7; c.beginPath(); c.arc(x, 9, 5.2, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); c.beginPath(); c.moveTo(x + d * 4.5, 6.5); c.lineTo(x + d * 7.5, 4); c.stroke(); } } },
  mouth: { w: 20, h: 14, ox: 10, oy: 4, draw: (c) => { c.fillStyle = '#c23a4e'; c.beginPath(); c.moveTo(3, 4); c.quadraticCurveTo(10, 6, 17, 4); c.quadraticCurveTo(10, 16, 3, 4); c.fill(); } },
});

// ───────────────────────────── the rig ─────────────────────────────
interface Spec { parts: (P: FairPalette) => Record<string, Part>; name: string; hip: number; shoulder: [number, number]; neck: number; face: number; boots: number; arm: number; shadow: number }
const MOROZ: Spec = { parts: morozParts, name: 'moroz', hip: -4, shoulder: [50, -222], neck: -218, face: -254, boots: 24, arm: 98, shadow: 210 };
const SNEG: Spec = { parts: snegParts, name: 'sneg', hip: -10, shoulder: [30, -158], neck: -160, face: -192, boots: 15, arm: 66, shadow: 150 };
const users = new Map<string, number>();

function rig(scene: Phaser.Scene, P: FairPalette, S: Spec, x: number, y: number, o: { scale?: number; res?: number; tint?: number; shadow?: boolean }): { c: FrostFolk; im: Record<string, Phaser.GameObjects.Image>; tw: (t: object, d: number, p: object) => Promise<void>; st: { L: number; R: number; busy: boolean; lift: number; staff: number } } {
  const s = o.scale ?? 1, res = o.res ?? Phaser.Math.Clamp(s * 1.6, 0.5, 2), pre = `fair.${S.name}.${P.phase}.${res.toFixed(2)}.`, parts = S.parts(P);
  for (const [k, q] of Object.entries(parts)) if (!scene.textures.exists(pre + k)) { const [cv, c] = canvas(q.w * res + 2, q.h * res + 2); c.scale(res, res); c.lineCap = 'round'; c.lineJoin = 'round'; q.draw(c); if (P.phase !== 'day') { c.globalCompositeOperation = 'source-atop'; c.fillStyle = rgba(P.snowDeep, 0.09); c.fillRect(0, 0, q.w, q.h); } scene.textures.addCanvas(pre + k, cv); }
  users.set(pre, (users.get(pre) ?? 0) + 1);
  scene.events.once('shutdown', () => { const n = (users.get(pre) ?? 1) - 1; users.set(pre, n); if (n <= 0) for (const k of Object.keys(parts)) scene.textures.remove(pre + k); });
  const im: Record<string, Phaser.GameObjects.Image> = {}, mk = (id: string, k: string, X: number, Y: number) => { const q = parts[k]; return (im[id] = scene.add.image(X, Y, pre + k).setOrigin((q.ox * res) / (q.w * res + 2), (q.oy * res) / (q.h * res + 2)).setScale(1 / res).setTint(o.tint ?? 0xffffff)); };
  const N = Phaser.BlendModes.NORMAL, box = (list: Phaser.GameObjects.GameObject[], X = 0, Y = 0) => scene.add.container(X, Y, list).setBlendMode(N);
  const bl = mk('bootL', 'boot', -S.boots, 0).setFlipX(false), br = mk('bootR', 'boot', S.boots, 0), body = mk('body', 'body', 0, S.hip);
  const armL = mk('armL', 'arm', -S.shoulder[0], S.shoulder[1]).setFlipX(true), armR = mk('armR', 'arm', S.shoulder[0], S.shoulder[1]);
  const head = mk('head', 'head', 0, 0), F = S.face - S.neck, eyes = mk('eyes', 'eyes', 0, F - 1), brows = mk('brows', 'brows', 0, F - 11), mouth = mk('mouth', 'mouth', 0, F + (S === MOROZ ? 19 : 13));
  const skull: Phaser.GameObjects.GameObject[] = [head, eyes]; if (S === MOROZ) skull.push(mk('beard', 'beard', 0, F + 14), mouth, mk('stache', 'stache', 0, F + 14), brows); else skull.push(mouth);
  const hd = box(skull, 0, S.neck), torso = box([], 0, 0);
  if (S === MOROZ) { torso.add([mk('staff', 'staff', 0, 0), body, armL, hd, armR]); torso.moveBelow(im.staff, body); } else torso.add([armL, body, mk('braid', 'braid', -24, S.neck + 6), hd, armR]);
  if (S === MOROZ) torso.bringToTop(im.staff), torso.bringToTop(armR);
  const list: Phaser.GameObjects.GameObject[] = [bl, br, torso]; if (o.shadow !== false) list.unshift(scene.add.image(-10, 2, 'glow').setTint(P.snowDeep).setDisplaySize(S.shadow, S.shadow * 0.2).setAlpha(0.75));
  const c = box(list, x, y).setScale(s) as unknown as FrostFolk;
  const st = { L: 8, R: -8, busy: false, lift: 0, staff: 0 }; let walking = false, step = 0, talkT = 0, blink = 1800, look = 1, joyT = 0, waveT = 0; let mv: Phaser.Tweens.Tween | undefined;
  const seed = (x * 7) % 1000;
  const upd = (_t: number, dt: number) => {
    if (!c.active) return; const t = scene.time.now + seed, d = Math.min(dt, 50), br2 = Math.sin(t / 900);
    if (walking) step += d / 150; else step *= 0.8; const w = walking ? Math.sin(step) : 0;
    bl.setPosition(-S.boots + w * 9, Math.min(0, -w * 9)); br.setPosition(S.boots - w * 9, Math.min(0, w * 9));
    let hop = 0; if (joyT > 0) { joyT -= d; hop = Math.abs(Math.sin(joyT / 170)) * 22; }
    torso.setPosition(0, -hop - (walking ? Math.abs(Math.cos(step)) * 5 : 0)); torso.setAngle(w * 1.6); body.setScale((1 - br2 * 0.006) / res, (1 + br2 * 0.009) / res);
    hd.setAngle(-w * 1.2 + Math.sin(t / 1700) * 1.6 + (talkT > 0 ? Math.sin(t / 210) * 2.2 : 0)).setY(S.neck - br2 * 1.6);
    let aL = st.L + br2 * 1.4 + w * 13, aR = st.R - br2 * 1.4 + w * (S === MOROZ ? 3 : 13); if (waveT > 0) { waveT -= d; const e = Math.min(1, waveT / 260, (1900 - waveT) / 260); aL = Phaser.Math.Linear(aL, 142 + Math.sin(waveT / 105) * 17, e); } if (joyT > 0) { aL = 128 + Math.sin(joyT / 100) * 12; if (S !== MOROZ) aR = -128 - Math.sin(joyT / 100) * 12; }
    armL.setAngle(aL); armR.setAngle(aR);
    blink -= d; eyes.scaleY = (blink < 0 ? 0.12 : 1) / res; if (blink < -130) blink = 1600 + ((t * 13) % 2600);
    if (talkT > 0) { talkT -= d; mouth.setScale(1 / res, (0.35 + Math.abs(Math.sin(t / 74) + Math.sin(t / 47)) * 0.5) / res); } else mouth.setScale((S === MOROZ ? 0.55 : 1) / res, (S === MOROZ ? 0.35 : 0.75) / res);
    if (im.beard) { im.beard.setAngle(Math.sin(t / 1100) * 1.4 - w * 2); im.stache.setY(F + 14 - (talkT > 0 ? Math.abs(Math.sin(t / 74)) * 2 : 0)); brows.setY(F - 11 - (talkT > 0 || joyT > 0 ? 2.5 : 0)); }
    if (im.braid) im.braid.setAngle(Math.sin(t / 1300) * 3 + w * 6);
    if (im.staff) { const a = Phaser.Math.DegToRad(aR), hx = armR.x - Math.sin(a) * S.arm, hy = armR.y + Math.cos(a) * S.arm; im.staff.setPosition(hx, hy).setAngle(st.staff + w * 2); }
  };
  scene.events.on('update', upd); scene.events.once('shutdown', () => scene.events.off('update', upd)); c.once('destroy', () => scene.events.off('update', upd)); upd(0, 16);
  Object.defineProperty(c, 'walking', { get: () => walking });
  c.face = (dir) => { look = dir < 0 ? -1 : 1; c.scaleX = Math.abs(c.scaleX) * look; };
  c.walkTo = (X, done, speed) => { mv?.stop(); c.face(X - c.x || look); walking = true; mv = scene.tweens.add({ targets: c, x: X, duration: (Math.abs(X - c.x) / (speed ?? 130 * s)) * 1000, onComplete: () => { walking = false; done?.(); } }); };
  c.wave = () => { waveT = 1900; }; c.talk = (ms = 1800) => { talkT = ms; }; c.joy = () => { joyT = 1070; };
  const tw = (t: object, dur: number, p: object) => new Promise<void>((ok) => { scene.tweens.add({ targets: t, duration: dur, ease: 'Sine.easeInOut', ...p, onComplete: () => ok() }); });
  return { c, im, tw, st };
}

/** Ded Moroz. `res` = texture pixels per unit (default fits the scale; pass 2 for close-ups that zoom). */
export function createMoroz(scene: Phaser.Scene, P: FairPalette, x: number, y: number, o: { scale?: number; res?: number; tint?: number; shadow?: boolean } = {}): Moroz {
  const { c, im, tw, st } = rig(scene, P, MOROZ, x, y, o), m = c as Moroz; st.R = -26; st.staff = 3;
  m.raise = (on) => { void tw(st, 380, { R: on ? -128 : -26, staff: on ? 10 : 3 }); };
  m.crystal = () => { const k = Math.abs(m.scaleY), sg = Math.sign(m.scaleX), a = Phaser.Math.DegToRad(im.staff.angle); return { x: m.x + sg * k * (im.staff.x + Math.sin(a) * 198), y: m.y + k * (im.staff.y - Math.cos(a) * 198) }; };
  m.strike = (hit) => { if (st.busy) return; st.busy = true; void tw(st, 420, { R: -104, staff: 8, ease: 'Cubic.easeOut' }).then(() => tw(st, 150, { R: -20, staff: 0, ease: 'Cubic.easeIn' })).then(() => { audio.play('thud', { volume: 0.5, pitch: 0.9 }); audio.play('chime', { volume: 0.5, pitch: 1.3 }); hit?.(); return tw(st, 320, { R: -26, staff: 3 }); }).then(() => { st.busy = false; }); };
  return m;
}
/** Snegurochka, his granddaughter. */
export function createSnegurochka(scene: Phaser.Scene, P: FairPalette, x: number, y: number, o: { scale?: number; res?: number; tint?: number; shadow?: boolean } = {}): Snegurochka {
  const { c, tw, st } = rig(scene, P, SNEG, x, y, o), m = c as Snegurochka, s = m.scaleY; st.L = 14; st.R = -14; let held: Phaser.GameObjects.Image | null = null;
  m.curtsy = (done) => { if (st.busy) return; st.busy = true; void Promise.all([tw(st, 420, { L: 58, R: -58, yoyo: true, hold: 350 }), tw(m, 420, { scaleY: s * 0.9, yoyo: true, hold: 350 })]).then(() => { st.busy = false; done?.(); }); };
  m.carry = (key, k = 0.5) => { held?.destroy(); held = null; if (key) { held = scene.add.image(0, -92, key).setScale(k); m.add(held); st.L = -42; st.R = 42; } else { st.L = 14; st.R = -14; } };
  return m;
}
