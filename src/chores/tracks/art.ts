import type Phaser from 'phaser';
import { H, W } from '../../core/style';
import { paintTree, type ForestPalette } from '../../forest';
import { blob, canvas, gouache, mix, rgba, rng, snowLoad, soften, taper, type Ctx } from '../../forest/paint';
import { bury, lantern, paintStump } from '../../forest/props';
import type { SpeciesId } from './animals';

/** Textures of this chore: 'tracks.*', baked once per visit, all freed on exit. */
export type PrintId = Exclude<SpeciesId, 'leshy'> | 'leshyL' | 'leshyR' | 'boot';
export const PRINTS: PrintId[] = ['hare', 'fox', 'squirrel', 'elk', 'lynx', 'wolf', 'badger', 'grouse', 'leshyL', 'leshyR', 'boot'];
export const CELL = 108, TURNS = 16, FORE = 0.6;
export const printFrame = (p: PrintId, angle: number, old: boolean): string => `${p}.${((Math.round((angle / (Math.PI * 2)) * TURNS) % TURNS) + TURNS) % TURNS}.${old ? 1 : 0}`;

/** height of the close-up picture; the notebook starts right under it */
export const STAGE = H - 356;

/** One print (or one bound of four), white, heading along +x, unit ≈ px at the front of the field. */
export function drawPrint(c: Ctx, p: PrintId): void {
  const o = (x: number, y: number, w: number, h: number, r = 0) => blob(c, x, y, w, h, r);
  c.lineCap = 'round';
  switch (p) {
    case 'hare': // long hind feet land AHEAD of the small front ones
      for (const s of [-1, 1]) { o(17, s * 11, 15, 6.2, s * 0.07); o(33, s * 11, 5, 5); } o(-13, -3, 6.5, 4.8); o(-32, 3, 6.5, 4.8); break;
    case 'squirrel': // a tidy pair of pairs
      for (const s of [-1, 1]) { o(9, s * 12, 9, 4.6, s * 0.3); for (const q of [-4, 0, 4]) o(20 + Math.abs(q) * -0.4, s * (14 + q * 0.4) + q * 0.9, 3.4, 1.8, s * 0.3); o(-13, s * 5.5, 5.4, 3.8); } break;
    case 'fox': // narrow, neat, four toes; the two middle toes far forward
      o(-7, 0, 8, 7.5); for (const s of [-1, 1]) { o(3, s * 9.5, 6.5, 4.2, s * 0.15); o(14, s * 4.6, 7, 4); c.lineWidth = 1.8; c.beginPath(); c.moveTo(21, s * 4.6); c.lineTo(26, s * 4); c.stroke(); } break;
    case 'wolf':
      o(-10, 0, 13, 12.5); o(-14, -8, 6, 5); o(-14, 8, 6, 5); for (const s of [-1, 1]) { o(6, s * 14, 10, 6.4, s * 0.2); o(21, s * 7, 10.5, 6.2, s * 0.05); c.lineWidth = 3; c.beginPath(); c.moveTo(31, s * 7); c.lineTo(38, s * 6); c.stroke(); c.beginPath(); c.moveTo(16, s * 16); c.lineTo(22, s * 17); c.stroke(); } break;
    case 'lynx': // a huge round cat: no claws
      o(-8, 0, 13, 13); o(-14, -8, 6, 6); o(-14, 8, 6, 6); o(4, -17, 7.4, 6.4, 0.3); o(15, -7, 7.6, 6.6); o(16, 6, 7.6, 6.6); o(6, 16, 7.4, 6.4, -0.3); break;
    case 'badger': // five toes in a row and long digging claws
      o(-10, 0, 9.5, 15); for (let i = 0; i < 5; i++) { const y = (i - 2) * 7.2, x = 6 - Math.abs(i - 1.6) * 1.6; o(x, y, 4.6, 3.6); c.lineWidth = 2.2; c.beginPath(); c.moveTo(x + 8, y * 1.02); c.lineTo(x + 19, y * 1.08); c.stroke(); } break;
    case 'elk':
      for (const s of [-1, 1]) { c.beginPath(); c.moveTo(-18, s * 3); c.quadraticCurveTo(-16, s * 16, 2, s * 14); c.quadraticCurveTo(26, s * 11, 30, s * 3.4); c.quadraticCurveTo(10, s * 1, -18, s * 3); c.fill(); o(-30, s * 10, 5, 3.6, s * 0.4); } break;
    case 'grouse':
      c.lineWidth = 4.4; for (const a of [-0.6, 0, 0.6]) { c.beginPath(); c.moveTo(-6, 0); c.lineTo(-6 + Math.cos(a) * 20, Math.sin(a) * 20); c.stroke(); } c.beginPath(); c.moveTo(-6, 0); c.lineTo(-15, 0); c.stroke(); break;
    case 'leshyL': case 'leshyR': { // a very big bare foot. In December.
      const s = p === 'leshyL' ? -1 : 1; o(-22, 0, 12, 10.5); o(-4, s * 3.5, 16, 8.5, s * 0.08); o(14, s * 1, 12, 14); o(30, s * -8, 7.4, 6.4); o(33, s * 2, 4.8, 4.4); o(31, s * 8.6, 4.2, 4); o(27, s * 14, 3.8, 3.6); o(22, s * 18.4, 3.4, 3.2); break;
    }
    case 'boot': o(6, 0, 13, 7.2); o(-13, 0, 6.6, 6); break;
  }
}

export function bakeArt(scene: Phaser.Scene, P: ForestPalette): void {
  const add = (name: string, cv: HTMLCanvasElement) => { const k = 'tracks.' + name; if (scene.textures.exists(k)) scene.textures.remove(k); return scene.textures.addCanvas(k, cv)!; };

  // ── prints: type × (crisp | snowed-in) × 16 headings, already lying on the ground
  {
    const [cv, c] = canvas(CELL * TURNS, CELL * PRINTS.length * 2), tx: [string, number, number][] = [];
    PRINTS.forEach((p, i) => {
      for (const old of [0, 1]) for (let q = 0; q < TURNS; q++) {
        const [t, tc] = canvas(CELL, CELL); tc.translate(CELL / 2, CELL / 2); tc.scale(1.28, FORE * 1.28); tc.rotate((q / TURNS) * Math.PI * 2); tc.fillStyle = tc.strokeStyle = '#fff'; drawPrint(tc, p);
        const x = q * CELL, y = (i * 2 + old) * CELL; c.save(); c.beginPath(); c.rect(x, y, CELL, CELL); c.clip();
        if (old) { const s = soften(t, 0.25); c.globalAlpha = 0.85; c.drawImage(s, x + 5, y + 5, CELL - 10, CELL - 10); } else c.drawImage(t, x, y);
        c.restore(); tx.push([`${p}.${q}.${old}`, x, y]);
      }
    });
    const t = add('prints', cv); for (const [n, x, y] of tx) t.add(n, 0, x, y, CELL, CELL);
  }
  // big flat versions for the magnifier and the guess buttons (heading up)
  {
    const Z = 150, [cv, c] = canvas(Z * PRINTS.length, Z);
    PRINTS.forEach((p, i) => { c.save(); c.translate(i * Z + Z / 2, Z / 2); c.scale(1.62, 1.62); c.rotate(-Math.PI / 2); c.fillStyle = c.strokeStyle = '#fff'; drawPrint(c, p); c.restore(); });
    const t = add('big', cv); PRINTS.forEach((p, i) => t.add(p, 0, i * Z, 0, Z, Z));
  }
  // ── cover: small firs, their trunk foot sinks into the snow
  for (let i = 0; i < 3; i++) {
    const s = paintTree('spruce', P, { h: 232, seed: 210 + i, spread: 0.29, snow: 1.15 }), [cv, c] = canvas(s.img.width, s.base + 26); c.drawImage(s.img, 0, 0); bury(c, P, s.cx, s.base - 2, 104); add('fir' + i, cv);
    scene.textures.get('tracks.fir' + i).customData = { cx: s.cx / cv.width, cy: s.base / cv.height };
  }
  // ── things on the snow
  { // glazed crust: hard, shiny, loud
    const [cv, c] = canvas(300, 150), r = rng(31); const g = c.createRadialGradient(0, 0, 10, 0, 0, 146); g.addColorStop(0, rgba(mix(P.halo, 0xffffff, 0.35), 0.62)); g.addColorStop(0.72, rgba(mix(P.halo, P.snowLit, 0.4), 0.46)); g.addColorStop(0.93, rgba(P.snowLit, 0.5)); g.addColorStop(1, rgba(P.snowLit, 0)); c.save(); c.translate(150, 75); c.scale(1, 0.48); c.fillStyle = g; c.beginPath(); for (let i = 0; i <= 22; i++) { const a = (i / 22) * 6.283, q = 118 + Math.sin(i * 2.4) * 14 + r() * 12; c.lineTo(Math.cos(a) * q, Math.sin(a) * q); } c.fill(); c.restore();
    c.strokeStyle = rgba(P.snowDeep, 0.5); c.lineWidth = 1.5; for (let i = 0; i < 11; i++) { let x = 60 + r() * 180, y = 35 + r() * 80; c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 4; k++) { x += (r() - 0.5) * 50; y += (r() - 0.5) * 24; c.lineTo(x, y); } c.stroke(); }
    c.fillStyle = 'rgba(255,255,255,0.8)'; for (let i = 0; i < 7; i++) { const x = 70 + r() * 140, y = 38 + r() * 60; taper(c, [x, y, x + 20, y - 3, x + 44, y - 4], 3.4, 0.5); } add('crust', cv);
  }
  { const [cv, c] = canvas(130, 60), r = rng(8); c.lineCap = 'round'; const br = (x: number, y: number, a: number, l: number, w: number, d: number): void => { const X = x + Math.cos(a) * l, Y = y + Math.sin(a) * l * 0.6; c.strokeStyle = rgba(P.dark); c.lineWidth = w; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo((x + X) / 2, (y + Y) / 2 - 4, X, Y); c.stroke(); c.strokeStyle = rgba(mix(P.pineBark, P.barkLit, 0.4)); c.lineWidth = w * 0.45; c.beginPath(); c.moveTo(x, y - w * 0.2); c.quadraticCurveTo((x + X) / 2, (y + Y) / 2 - 5, X, Y - w * 0.2); c.stroke(); if (d > 0) for (const q of [-0.6, 0.55]) br(x + (X - x) * (0.4 + r() * 0.3), y + (Y - y) * 0.55, a + q, l * 0.5, w * 0.6, d - 1); }; c.fillStyle = rgba(P.snowDeep, 0.4); blob(c, 64, 42, 54, 8); br(14, 36, -0.12, 100, 7, 2); c.fillStyle = rgba(P.snowLit); blob(c, 40, 30, 11, 3.4, -0.1); blob(c, 78, 26, 9, 3, -0.1); add('twig', cv); }
  { const [cv, c] = canvas(170, 90); c.fillStyle = rgba(P.snowDeep, 0.45); blob(c, 82, 66, 74, 15); const g = c.createLinearGradient(0, 14, 0, 74); g.addColorStop(0, rgba(P.snowLit)); g.addColorStop(0.45, rgba(P.snow)); g.addColorStop(1, rgba(P.snowShade)); c.fillStyle = g; c.beginPath(); c.moveTo(12, 68); c.quadraticCurveTo(36, 16, 86, 18); c.quadraticCurveTo(140, 20, 158, 68); c.quadraticCurveTo(84, 82, 12, 68); c.fill(); c.fillStyle = rgba(P.snowDeep, 0.85); blob(c, 58, 58, 12, 7); c.fillStyle = rgba(P.dark, 0.6); blob(c, 58, 58, 7, 4); add('mound', cv); }
  // ── clues
  const clue = (n: string, w: number, h: number, d: (c: Ctx, r: () => number) => void) => { const [cv, c] = canvas(w, h); c.lineCap = 'round'; c.fillStyle = rgba(P.snowDeep, 0.4); blob(c, w / 2, h - 12, w * 0.42, 8); d(c, rng(n.length * 7)); add('clue.' + n, cv); };
  const cone = (c: Ctx, x: number, y: number, a: number, bare: boolean) => { c.save(); c.translate(x, y); c.rotate(a); if (bare) { c.fillStyle = '#6b4028'; taper(c, [-16, 0, 12, 0], 6, 4); c.fillStyle = '#a56a40'; for (let i = 0; i < 6; i++) blob(c, -12 + i * 4, i % 2 ? -2.6 : 2.6, 2.4, 1.6); blob(c, 15, 0, 6, 6.4); } else { c.fillStyle = '#5a3524'; blob(c, 0, 0, 19, 9); c.fillStyle = '#a06a40'; for (let i = 0; i < 7; i++) for (const q of [-4, 0, 4]) blob(c, -14 + i * 4.8, q + (i % 2), 2.4, 2.2); } c.restore(); };
  clue('cone', 110, 60, (c, r) => { for (let i = 0; i < 26; i++) { c.fillStyle = i % 2 ? '#a56a40' : '#7d4c2e'; blob(c, 20 + r() * 70, 30 + r() * 22, 3.4, 1.8, r() * 3); } cone(c, 40, 34, -0.3, true); cone(c, 74, 40, 0.5, true); });
  clue('tuft', 90, 50, (c, r) => { for (let i = 0; i < 46; i++) { const a = -Math.PI * r(), l = 10 + r() * 14, x = 30 + r() * 30, y = 36; c.strokeStyle = i % 3 ? '#f4f3f6' : '#d7d3da'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + Math.cos(a) * l * 0.4, y - l * 0.7, x + Math.cos(a) * l, y + Math.sin(a) * l * 0.8); c.stroke(); } });
  clue('tuftred', 90, 50, (c, r) => { for (let i = 0; i < 46; i++) { const a = -Math.PI * r(), l = 10 + r() * 14, x = 30 + r() * 30, y = 36; c.strokeStyle = i % 3 ? '#d9702e' : '#f3d8bc'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + Math.cos(a) * l * 0.4, y - l * 0.7, x + Math.cos(a) * l, y + Math.sin(a) * l * 0.8); c.stroke(); } });
  clue('tuftgrey', 90, 50, (c, r) => { for (let i = 0; i < 46; i++) { const a = -Math.PI * r(), l = 10 + r() * 14, x = 30 + r() * 30, y = 36; c.strokeStyle = i % 3 ? '#6c6874' : '#b9b2ac'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + Math.cos(a) * l * 0.4, y - l * 0.7, x + Math.cos(a) * l, y + Math.sin(a) * l * 0.8); c.stroke(); } });
  clue('twigs', 120, 110, (c, r) => { for (let i = 0; i < 9; i++) { const a = -1.57 + (i / 8 - 0.5) * 1.5, l = 50 + r() * 34, x = 60 + (i - 4) * 3, X = x + Math.cos(a) * l, Y = 98 + Math.sin(a) * l; c.strokeStyle = rgba(mix(0x6b3a34, P.barkLit, r() * 0.4)); c.lineWidth = 4; c.beginPath(); c.moveTo(x, 98); c.quadraticCurveTo(x, 80, X, Y); c.stroke(); c.fillStyle = '#f0d8a8'; blob(c, X, Y, 4.2, 2.6, a + 0.8); } });
  clue('bark', 90, 170, (c, r) => { c.fillStyle = rgba(mix(0x7f8f6a, P.bark, 0.5)); taper(c, [45, 160, 44, 60, 46, 0], 40, 32); c.fillStyle = '#eac58c'; c.beginPath(); c.moveTo(36, 34); c.lineTo(58, 28); c.lineTo(59, 104); c.lineTo(34, 112); c.fill(); c.strokeStyle = '#b98650'; c.lineWidth = 2; for (let i = 0; i < 8; i++) { const x = 38 + r() * 18; c.beginPath(); c.moveTo(x, 36 + r() * 16); c.lineTo(x + 1, 90 + r() * 14); c.stroke(); } snowLoad(c, r, P, [[24, 158], [45, 154], [70, 158]], () => 20, 1, 0.1); });
  clue('nuts', 80, 44, (c, r) => { for (let i = 0; i < 11; i++) { const x = 16 + r() * 46, y = 18 + r() * 16; c.fillStyle = '#4e382a'; blob(c, x, y, 5.4, 4.6); c.fillStyle = '#9a7a5c'; blob(c, x + 1, y - 1.6, 2.4, 1.4); } });
  clue('hole', 100, 60, (c) => { c.fillStyle = rgba(P.snowLit); blob(c, 50, 34, 42, 17); c.fillStyle = rgba(P.snowDeep); blob(c, 50, 34, 27, 11); c.fillStyle = rgba(P.dark, 0.8); blob(c, 50, 36, 19, 8); });
  clue('claws', 90, 170, (c, r) => { c.fillStyle = rgba(mix(P.bark, P.pineBark, 0.35)); taper(c, [45, 160, 44, 60, 46, 0], 40, 32); c.strokeStyle = '#eac58c'; c.lineWidth = 3.4; for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(34 + i * 7, 26 + i * 3); c.quadraticCurveTo(32 + i * 7, 60, 36 + i * 7, 92 + r() * 10); c.stroke(); } snowLoad(c, r, P, [[24, 158], [45, 154], [70, 158]], () => 20, 1, 0.1); });
  clue('dig', 110, 60, (c, r) => { for (let i = 0; i < 40; i++) { c.fillStyle = r() < 0.6 ? '#4a372e' : '#76594a'; blob(c, 14 + r() * 82, 22 + r() * 26, 3 + r() * 4, 2 + r() * 2.4); } c.fillStyle = '#2b2020'; blob(c, 54, 34, 21, 9); });
  clue('scuffle', 200, 100, (c, r) => { for (let i = 0; i < 26; i++) { const a = r() * 6.28, q = r() * 64, x = 100 + Math.cos(a) * q, y = 50 + Math.sin(a) * q * 0.5; c.fillStyle = rgba(P.snowDeep, 0.5); blob(c, x, y, 10 + r() * 10, 5 + r() * 4, r() * 3); c.fillStyle = rgba(P.snowLit, 0.8); blob(c, x + 3, y + 5, 10, 2.4, r()); } });

  // ── light: soft hole in the dark that follows the lantern
  { const [cv, c] = canvas(256, 256), g = c.createRadialGradient(128, 128, 4, 128, 128, 128), k = mix(P.ink, P.snowDeep, 0.3); g.addColorStop(0, rgba(k, 0)); g.addColorStop(0.075, rgba(k, 0.04)); g.addColorStop(0.19, rgba(k, 0.62)); g.addColorStop(1, rgba(k, 0.78)); c.fillStyle = g; c.fillRect(0, 0, 256, 256); add('dark', cv); }
  { const [cv, c] = canvas(60, 90); c.scale(1.5, 1.5); lantern(c, 20, 32, 1.05); add('lantern', cv); }
  { const [cv, c] = canvas(256, 256); c.strokeStyle = '#fff'; c.lineWidth = 3.4; c.beginPath(); c.arc(128, 128, 124, 0, 7); c.stroke(); add('ring', cv); }
  // sense icons: ear, eye, nose — white, tinted live
  { const [cv, c] = canvas(64 * 4, 64); c.strokeStyle = c.fillStyle = '#fff'; c.lineWidth = 5; c.lineCap = c.lineJoin = 'round';
    c.beginPath(); c.moveTo(20, 52); c.quadraticCurveTo(6, 22, 26, 8); c.quadraticCurveTo(52, 6, 46, 32); c.quadraticCurveTo(42, 42, 34, 44); c.quadraticCurveTo(34, 58, 22, 56); c.stroke(); c.beginPath(); c.moveTo(26, 34); c.quadraticCurveTo(22, 18, 36, 20); c.stroke();
    c.save(); c.translate(64, 0); c.beginPath(); c.moveTo(6, 32); c.quadraticCurveTo(32, 4, 58, 32); c.quadraticCurveTo(32, 60, 6, 32); c.stroke(); blob(c, 32, 32, 9, 9); c.restore();
    c.save(); c.translate(128, 0); c.beginPath(); c.moveTo(12, 22); c.quadraticCurveTo(32, 8, 52, 22); c.quadraticCurveTo(50, 44, 32, 52); c.quadraticCurveTo(14, 44, 12, 22); c.stroke(); blob(c, 24, 30, 5, 4); blob(c, 40, 30, 5, 4); c.restore();
    c.save(); c.translate(192, 0); c.beginPath(); c.moveTo(14, 50); c.lineTo(18, 36); c.lineTo(46, 8); c.lineTo(56, 18); c.lineTo(28, 46); c.closePath(); c.stroke(); c.beginPath(); c.moveTo(14, 50); c.lineTo(22, 47); c.stroke(); c.restore();
    const t = add('sense', cv); ['ear', 'eye', 'nose', 'pen'].forEach((n, i) => t.add(n, 0, i * 64, 0, 64, 64)); }
  { const [cv, c] = canvas(130, 70), r = rng(12); snowLoad(c, r, P, [[14, 46], [40, 32], [66, 26], [92, 32], [116, 46]], (k) => 30 + 18 * Math.sin(k * 3.14), 1, 0); add('cap', cv); }
  { const [cv, c] = canvas(54, 40); c.fillStyle = '#6d625c'; blob(c, 24, 24, 17, 12); c.fillStyle = '#8d817a'; blob(c, 26, 21, 14, 8); c.fillStyle = '#d99a92'; blob(c, 30, 11, 6, 6); blob(c, 38, 13, 5, 5); c.fillStyle = '#17131a'; blob(c, 38, 21, 2.4, 2.4); c.fillStyle = '#d98a86'; blob(c, 45, 25, 2.6, 2); c.strokeStyle = '#c99a92'; c.lineWidth = 2.4; c.beginPath(); c.moveTo(8, 28); c.quadraticCurveTo(-2, 34, 6, 38); c.stroke(); add('mouse', cv); }
  { const [cv, c] = canvas(70, 56); c.fillStyle = '#2a2c3a'; taper(c, [14, 36, 2, 46], 10, 6); c.fillStyle = '#7d8798'; blob(c, 28, 26, 19, 14, 0.3); c.fillStyle = '#e4574e'; blob(c, 40, 28, 17, 15); c.fillStyle = '#2a2c3a'; blob(c, 24, 28, 12, 7, 0.5); blob(c, 48, 14, 11, 8); c.fillStyle = '#17151d'; c.beginPath(); c.moveTo(55, 12); c.lineTo(66, 17); c.lineTo(55, 20); c.fill(); c.fillStyle = '#fff'; blob(c, 51, 12, 1.8, 1.8); c.strokeStyle = '#4a3a34'; c.lineWidth = 2; c.beginPath(); c.moveTo(36, 40); c.lineTo(36, 50); c.moveTo(43, 40); c.lineTo(43, 50); c.stroke(); add('finch', cv); }
  { const [cv, c] = canvas(150, 170); c.save(); c.translate(14, 118); c.rotate(0.3); const col = mix(0xd9bf98, P.snowShade, 0.2); for (const [q, w] of [[mix(col, P.dark, 0.45), 1], [col, 0.7]] as const) { c.fillStyle = rgba(q); taper(c, [0, 20, 20, -10, 50, -30], 16 * w, 13 * w); c.beginPath(); c.moveTo(40, -20); c.quadraticCurveTo(90, -30, 104, -76); c.quadraticCurveTo(100, -100, 78, -84); c.quadraticCurveTo(50, -66, 40, -34); c.fill(); for (const [a, b, x, y] of [[100, -80, 118, -112], [86, -86, 88, -126], [68, -76, 60, -112], [52, -60, 34, -92]]) taper(c, [a, b, x, y], 13 * w, 2.5); } c.restore(); add('antler', cv); }

  // ── close-up stage: the same woods through a telephoto lens
  { const hh = STAGE, [cv, c] = canvas(W, hh), r = rng(91), gy = hh - 150;
    const g = c.createLinearGradient(0, 0, 0, gy); g.addColorStop(0, rgba(mix(P.sky[1], P.haze, 0.1))); g.addColorStop(0.55, rgba(mix(P.sky[2], P.haze, 0.45))); g.addColorStop(1, rgba(mix(P.sky[3], P.haze, 0.35))); c.fillStyle = g; c.fillRect(0, 0, W, hh);
    c.globalCompositeOperation = 'lighter'; const m = c.createRadialGradient(470, gy * 0.36, 0, 470, gy * 0.36, 420); m.addColorStop(0, rgba(P.halo, 0.6 * P.haloA)); m.addColorStop(1, rgba(P.halo, 0)); c.fillStyle = m; c.fillRect(0, 0, W, hh); c.globalCompositeOperation = 'source-over';
    const trees = [paintTree('spruce', P, { h: 900, seed: 5, spread: 0.2 }), paintTree('birch', P, { h: 900, seed: 6 }), paintTree('spruce', P, { h: 900, seed: 7, spread: 0.24 })];
    for (const [k, x, s] of [[0, 60, 0.75], [2, 330, 0.62], [1, 250, 0.8], [0, 560, 0.7]] as const) { const t = trees[k]; c.globalAlpha = 0.5; c.drawImage(t.img, x - t.cx * s, gy - 14 - t.base * s, t.img.width * s, t.img.height * s); }
    c.globalAlpha = 0.42; c.fillStyle = rgba(P.haze); c.fillRect(0, 0, W, gy + 10); c.globalAlpha = 1;
    for (const [k, x, s] of [[2, -40, 1.25], [1, 640, 1.2], [0, 760, 1.3]] as const) { const t = trees[k]; c.drawImage(t.img, x - t.cx * s, gy + 6 - t.base * s, t.img.width * s, t.img.height * s); }
    const blur = soften(cv, 0.125); c.imageSmoothingQuality = 'high'; c.drawImage(blur, 0, 0, W, hh);
    c.globalCompositeOperation = 'lighter'; for (let i = 0; i < 26; i++) { const x = r() * W, y = r() * gy * 0.86, q = 9 + r() * 24; c.fillStyle = rgba(mix(P.halo, P.snowLit, r()), 0.05 + r() * 0.1); blob(c, x, y, q, q); } c.globalCompositeOperation = 'source-over';
    const s = c.createLinearGradient(0, gy - 20, 0, hh); s.addColorStop(0, rgba(mix(P.snow, P.snowLit, 0.45))); s.addColorStop(0.4, rgba(P.snow)); s.addColorStop(1, rgba(mix(P.snowShade, P.snow, 0.3))); c.fillStyle = s; c.beginPath(); c.moveTo(0, hh); for (let x = 0; x <= W; x += 20) c.lineTo(x, gy - 6 + Math.sin(x / 130) * 9 + Math.sin(x / 47) * 3); c.lineTo(W, hh); c.fill();
    gouache(c, 0, gy + 10, W, hh - gy - 10, { n: 900, size: 22, angle: 0.03, spread: 0.3, alpha: 0.3, aspect: 0.16, seed: 5 }); add('stage', cv); }
  { // the snow in front of its feet (the fox disappears behind this)
    const [cv, c] = canvas(W, 280), r = rng(19), top = (x: number) => 26 + Math.sin(x / 90 + 1) * 8 + Math.sin(x / 33) * 3, g = c.createLinearGradient(0, 14, 0, 280); g.addColorStop(0, rgba(P.snowLit)); g.addColorStop(0.12, rgba(P.snow)); g.addColorStop(1, rgba(mix(P.snowShade, P.snowDeep, 0.3))); c.fillStyle = g; c.beginPath(); c.moveTo(0, 280); for (let x = 0; x <= W; x += 12) c.lineTo(x, top(x)); c.lineTo(W, 280); c.fill(); gouache(c, 0, 46, W, 234, { n: 700, size: 20, angle: 0.02, spread: 0.3, alpha: 0.35, aspect: 0.16, seed: 8 }); for (let i = 0; i < 160; i++) { c.fillStyle = rgba(P.snowLit, 0.3 + r() * 0.6); const x = r() * W; blob(c, x, top(x) + 6 + r() * 120, 1 + r(), 1 + r()); } add('drift', cv); }
  { const [cv, c] = canvas(230, STAGE), t = paintTree('pine', P, { h: H * 1.25, seed: 14 }); c.drawImage(t.img, 115 - t.cx * 1.5, STAGE - 110 - t.base * 1.5, t.img.width * 1.5, t.img.height * 1.5); bury(c, P, 115, STAGE - 112, 190); add('trunk', cv); }
  { const [cv, c] = canvas(260, 170); c.save(); c.translate(0, 0); paintStump(c, P, 130, 140, 1.5, 5); c.restore(); add('stump', cv); }
  { // the notebook: squared paper, elastic, spiral
    const h = 470, [cv, c] = canvas(W, h), r = rng(3); c.fillStyle = 'rgba(10,14,34,0.35)'; c.beginPath(); c.roundRect(22, 14, W - 44, h, 26); c.fill(); c.fillStyle = '#5b3327'; c.beginPath(); c.roundRect(26, 4, W - 52, h + 40, 24); c.fill(); paper(c, 40, 16, W - 80, h, r); add('book', cv); }
  { const [cv, c] = canvas(620, 860), r = rng(4); c.fillStyle = '#5b3327'; c.beginPath(); c.roundRect(0, 0, 620, 860, 30); c.fill(); paper(c, 14, 14, 592, 832, r); add('page', cv); }
}
export function paper(c: Ctx, x: number, y: number, w: number, h: number, r: () => number): void {
  c.save(); c.beginPath(); c.roundRect(x, y, w, h, 16); c.clip(); const g = c.createLinearGradient(x, y, x + w, y + h); g.addColorStop(0, '#f7eedb'); g.addColorStop(1, '#eadcc0'); c.fillStyle = g; c.fillRect(x, y, w, h);
  c.strokeStyle = 'rgba(96,130,170,0.17)'; c.lineWidth = 1; for (let i = x + 26; i < x + w; i += 26) { c.beginPath(); c.moveTo(i, y); c.lineTo(i, y + h); c.stroke(); } for (let i = y + 26; i < y + h; i += 26) { c.beginPath(); c.moveTo(x, i); c.lineTo(x + w, i); c.stroke(); }
  for (let i = 0; i < 90; i++) { c.fillStyle = `rgba(140,104,60,${0.02 + r() * 0.05})`; blob(c, x + r() * w, y + r() * h, 2 + r() * 14, 2 + r() * 9, r() * 3); } c.restore();
}

/** Turns a painted canvas into a coloured-pencil sketch: outline, hatching, a hint of colour. */
export function pencil(src: HTMLCanvasElement, seed = 1): HTMLCanvasElement {
  const w = src.width, h = src.height, [out, o] = canvas(w, h), d = src.getContext('2d')!.getImageData(0, 0, w, h).data, im = o.createImageData(w, h), q = im.data, r = rng(seed), L = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) { const a = d[i * 4 + 3] / 255; L[i] = a < 0.08 ? 1.25 : ((d[i * 4] * 0.35 + d[i * 4 + 1] * 0.5 + d[i * 4 + 2] * 0.15) / 255) * a + (1 - a) * 1.25; }
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x, l = L[i], e = Math.min(1, (Math.abs(L[i + 1] - L[i - 1]) + Math.abs(L[i + w] - L[i - w])) * 1.35), grain = 0.62 + r() * 0.38, inside = l < 1.2;
    const wob = Math.sin((x + y) * 0.16 + Math.sin(y * 0.05) * 2), h1 = inside && l < 0.62 && (x + y + ((wob * 1.2) | 0)) % 5 < 2 ? 0.36 : 0, h2 = inside && l < 0.32 && (x - y + 900) % 5 < 2 ? 0.4 : 0;
    const ink = Math.min(0.96, (e * 0.95 + h1 + h2) * grain), col = inside ? 0.62 * grain : 0, a = Math.max(ink, col), k = i * 4; if (a <= 0.02) continue;
    const t = ink / (ink + col + 0.001); const lift = 26; q[k] = 52 * t + (d[k] + lift) * (1 - t); q[k + 1] = 46 * t + (d[k + 1] + lift) * (1 - t); q[k + 2] = 58 * t + (d[k + 2] + lift * 0.4) * (1 - t); q[k + 3] = a * 255;
  }
  o.putImageData(im, 0, 0); return out;
}
export function freeArt(scene: Phaser.Scene): void { for (const k of scene.textures.getTextureKeys()) if (k.startsWith('tracks.') && !k.startsWith('tracks.an.')) scene.textures.remove(k); }
