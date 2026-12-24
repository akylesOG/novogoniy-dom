import Phaser from 'phaser';
import { at, blob, canvas, fairPalette, flourish, FOLK, glow, hgrad, inside, lace, line, mix, noise1, paintPerson, planks, poly, rect, rgba, rnd, rosette, taper, vgrad, type Ctx, type FairPalette, type PersonLook } from '../../fair';
import { H, W } from '../../core/style';
import { SALTS } from './data';

/** All paintings of the game. Baked under `fireworks.` a piece per frame while the scene opens, freed on exit. */
export const T = (k: string): string => 'fireworks.' + k;
/** height of the workbench; the camera tilts by this much between the table and the sky */
export const BENCH = 860, SHELL = { x: 360, y: 288, R: 236, r: 208 } as const, PD = 20;
export const BUST = { w: 380, h: 330, hx: 190, hy: 158, R: 70 } as const;
export const PEOPLE: Record<string, PersonLook> = {
  dunya: { ...FOLK.girl, hold: 'none', seed: 91 }, baker: { ...FOLK.baker, seed: 92 }, poet: { coat: 0x4a3a7a, hat: 'cap', hatCol: 0x2f2450, trim: 0xd8c8e8, seed: 93 }, granny: { ...FOLK.granny, hold: 'none', seed: 94 }, sneg: { coat: 0x9ccaf2, hat: 'kokoshnik', hatCol: 0xd2ecff, trim: 0xffffff, skirt: true, seed: 95 }, twins: { coat: 0x2f7a8a, hat: 'bobble', hatCol: 0xe0a03a, size: 0.74, seed: 96 }, boy: { ...FOLK.boy, hold: 'none', seed: 97 }, mayor: { coat: 0x7a1f34, hat: 'papakha', hatCol: 0x3a2a34, beard: 0xe8e2e0, trim: 0xf0c860, glasses: true, seed: 98 }, gardener: { coat: 0x3f7a4a, hat: 'shawl', hatCol: 0xe87a9a, skirt: true, seed: 99 },
  forester: { coat: 0x3a5a3a, hat: 'ushanka', hatCol: 0x7a5a40, beard: 0x8a5a34, seed: 100 }, fisher: { coat: 0x5a6a3a, hat: 'ushanka', hatCol: 0x8a7050, beard: 0x9a8a78, seed: 101 }, painter: { coat: 0x3f7a6a, hat: 'cap', hatCol: 0x8a2a4a, beard: 0xc8783a, glasses: true, trim: 0xf0c860, seed: 102 }, astronomer: { coat: 0x3a2a7a, hat: 'kokoshnik', hatCol: 0x24307a, beard: 0xe8e8f4, trim: 0xf0d070, glasses: true, seed: 103 }, catlady: { coat: 0xa85a7a, hat: 'shawl', hatCol: 0xf0b45a, skirt: true, hold: 'parcel', seed: 104 }, timosha: { coat: 0xc8462e, hat: 'bobble', hatCol: 0x2f7a8a, size: 0.7, seed: 105 }, postman: { coat: 0x2c4a86, hat: 'ushanka', hatCol: 0x3a4a78, trim: 0xe8c060, hold: 'parcel', seed: 106 }, watchman: { coat: 0x2a3a5a, hat: 'cap', hatCol: 0x1f2a44, beard: 0xe8d8b0, hold: 'lantern', seed: 107 }, birdman: { coat: 0x6a4a3a, hat: 'papakha', hatCol: 0xb89a78, beard: 0xb8a088, seed: 108 },
};
const hair = 0xb8743a, soot = 0x1c1430;
export class Art {
  P: FairPalette = fairPalette('night'); keys: string[] = [];
  constructor(private s: Phaser.Scene) {}
  tex(k: string, w: number, h: number, f: (c: Ctx) => void, z = 1): string { const key = T(k); if (this.s.textures.exists(key)) return key; const [cv, c] = canvas(w * z, h * z); c.scale(z, z); c.lineCap = c.lineJoin = 'round'; f(c); return this.put(k, cv); }
  put(k: string, cv: HTMLCanvasElement): string { const key = T(k); if (this.s.textures.exists(key)) this.s.textures.remove(key); else this.keys.push(key); this.s.textures.addCanvas(key, cv); return key; }
  drop(k: string): void { const key = T(k); if (this.s.textures.exists(key)) this.s.textures.remove(key); this.keys = this.keys.filter((q) => q !== key); }
  free(): void { for (const k of this.keys) this.s.textures.remove(k); this.keys = []; }
  person(id: string): string { return this.tex('who.' + id, 150, 270, (c) => paintPerson(c, this.P, 75, 258, 1, PEOPLE[id])); }
  *bake(): Generator<void> { this.air(); yield; this.table(); yield; this.shell(); yield; this.jars(); yield; this.master(); yield; this.things(); yield; }

  private air(): void {
    const soft = (c: Ctx, x: number, y: number, r: number, a: number, col = 0xffffff): void => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, rgba(col, a)); g.addColorStop(0.5, rgba(col, a * 0.5)); g.addColorStop(1, rgba(col, 0)); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); };
    this.tex('puff', 160, 160, (c) => { const r = rnd(5); for (let i = 0; i < 26; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * 42; soft(c, 80 + Math.cos(a) * d, 80 + Math.sin(a) * d, 18 + r() * 20, 0.2); } });
    this.tex('cloud', 460, 230, (c) => { const r = rnd(9), n = noise1(4); for (let i = 0; i < 90; i++) { const u = r() * 2 - 1, x = 230 + u * 165, h = 62 * (1 - u * u) + 8, y = 130 - r() * h + n(u * 3) * 10; soft(c, x, y, 26 + r() * 30, 0.4, r() < 0.5 ? 0x565a92 : 0x6e70a8); } for (let i = 0; i < 40; i++) { const u = r() * 2 - 1; soft(c, 230 + u * 150, 96 - 44 * (1 - u * u) + r() * 20, 14 + r() * 18, 0.26, 0xa6a4d4); } for (let i = 0; i < 26; i++) soft(c, 90 + r() * 280, 152 + r() * 12, 20 + r() * 26, 0.3, 0x2c2e5e); });
  }
  /** the workbench seen from above: old planks, a blueprint of the sky, a lamp from the left, the lacquered edge in front */
  private table(): void {
    const P = this.P; this.tex('table', W, BENCH, (c) => {
      const r = rnd(31), front = 742; planks(c, r, 0, 0, W, front, 0x8a5236, { size: 82, flat: true });
      // burnt spots and scratches of a brave life
      for (let i = 0; i < 9; i++) { const x = r() * W, y = 40 + r() * 660, q = 10 + r() * 24; const g = c.createRadialGradient(x, y, 0, x, y, q); g.addColorStop(0, rgba(0x140a18, 0.75)); g.addColorStop(0.6, rgba(0x2a1018, 0.4)); g.addColorStop(1, rgba(0x2a1018, 0)); c.fillStyle = g; blob(c, x, y, q, q * 0.8, r() * 3); }
      // the blueprint under the shell
      c.save(); c.translate(SHELL.x, SHELL.y + 6); c.rotate(-0.03); c.fillStyle = 'rgba(20,8,30,0.4)'; c.fillRect(-292, -262, 590, 536); rect(c, -298, -270, 590, 536, vgrad(c, -270, 266, 0x2c4a8e, 0x22387a, 0x1c2c66), 4); c.strokeStyle = 'rgba(190,214,255,0.13)'; c.lineWidth = 1; for (let i = -290; i < 290; i += 26) { c.beginPath(); c.moveTo(i, -268); c.lineTo(i, 264); c.stroke(); } for (let i = -262; i < 264; i += 26) { c.beginPath(); c.moveTo(-296, i); c.lineTo(290, i); c.stroke(); }
      c.strokeStyle = 'rgba(214,230,255,0.42)'; c.lineWidth = 2; c.setLineDash([9, 8]); c.beginPath(); c.arc(0, 0, 256, 0, 7); c.stroke(); c.setLineDash([]); for (let i = 0; i < 24; i++) { const a = i * 0.2618; line(c, [Math.cos(a) * 250, Math.sin(a) * 250, Math.cos(a) * (i % 6 ? 262 : 274), Math.sin(a) * (i % 6 ? 262 : 274)], 0xd6e6ff, 2, 0.5); }
      for (const [x, y, n] of [[-250, 214, 6], [-262, -232, 8]] as const) { c.strokeStyle = 'rgba(214,230,255,0.5)'; for (let i = 0; i < n; i++) { const a = (i / n) * 6.283; c.beginPath(); c.moveTo(x + Math.cos(a) * 6, y + Math.sin(a) * 6); c.lineTo(x + Math.cos(a) * 22, y + Math.sin(a) * 22); c.stroke(); } } c.restore();
      c.save(); c.translate(642, 556); c.rotate(0.2); c.restore();
      // lamp light from the left, night from the right
      glow(c, 90, 120, 620, 0xff9a44, 0.42); glow(c, 80, 60, 260, 0xffd080, 0.3); const n = c.createLinearGradient(0, 0, W, front); n.addColorStop(0, 'rgba(20,10,50,0)'); n.addColorStop(1, 'rgba(16,10,54,0.5)'); c.fillStyle = n; c.fillRect(0, 0, W, front);
      rect(c, 0, 0, W, 12, vgrad(c, 0, 12, 0xf0b878, 0x7a4028));
      // shelf where the jars stand
      const s = c.createLinearGradient(0, 536, 0, front); s.addColorStop(0, 'rgba(24,8,30,0)'); s.addColorStop(0.12, 'rgba(24,8,30,0.5)'); s.addColorStop(1, 'rgba(24,8,30,0.62)'); c.fillStyle = s; c.fillRect(0, 536, W, front - 536);
      rect(c, 0, front, W, 14, vgrad(c, front, front + 14, 0xe0a060, 0x6a3420)); rect(c, 0, front + 14, W, BENCH, vgrad(c, front + 14, BENCH, P.red, P.redDeep, 0x3a0a1c)); lace(c, 0, front + 14, W, front + 14, 22, P.cream, 32); for (let i = 0; i < 6; i++) { const x = 60 + i * 120; rosette(c, x, front + 78, 15, P.cream, P.gold); flourish(c, P, x + 16, front + 78, 0.8, false, P.gold, P.goldLit); flourish(c, P, x - 16, front + 78, 0.8, true, P.gold, P.goldLit); }
    });
  }
  /** half of a round shell cut open: pasted kraft paper in layers, golden bran inside */
  private shell(): void {
    const R = SHELL.R, q = R + 24; this.tex('shell', q * 2, q * 2, (c) => {
      const r = rnd(17); c.translate(q, q); c.fillStyle = 'rgba(12,6,30,0.45)'; blob(c, 8, 14, R + 6, R + 5);
      for (let i = 0; i < 5; i++) { const k = R - i * 5.5; c.fillStyle = rgba(mix(0xd8a870, 0x7a4a30, i * 0.2)); c.beginPath(); for (let a = 0; a < 6.3; a += 0.06) c.lineTo(Math.cos(a) * (k + Math.sin(a * 9 + i * 2) * 1.6 + r() * 1.4), Math.sin(a) * (k + Math.sin(a * 7 + i) * 1.6 + r() * 1.4)); c.fill(); }
      // torn strips of old newspaper on the wall
      for (let i = 0; i < 40; i++) { const a = (i / 40) * 6.283; c.save(); c.rotate(a); c.fillStyle = rgba(mix(0xe8c898, 0xb08058, r()), 0.8); c.fillRect(R - 17, -14 - r() * 6, 14, 26 + r() * 10); c.fillStyle = 'rgba(70,40,40,0.35)'; for (let j = 0; j < 4; j++) c.fillRect(R - 15 + j * 3, -9, 1.2, 14 + r() * 8); c.restore(); }
      const g = c.createRadialGradient(-50, -60, 20, 0, 0, SHELL.r + 6); g.addColorStop(0, rgba(0x8a5c34)); g.addColorStop(0.6, rgba(0x6a4028)); g.addColorStop(0.92, rgba(0x3c2020)); g.addColorStop(1, rgba(0x22101a)); c.fillStyle = g; blob(c, 0, 0, SHELL.r + 7, SHELL.r + 7);
      inside(c, (p) => p.arc(0, 0, SHELL.r + 5, 0, 7), () => { for (let i = 0; i < 2600; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * (SHELL.r + 5), x = Math.cos(a) * d, y = Math.sin(a) * d, l = 1 - d / (SHELL.r * 1.5); c.fillStyle = rgba(mix(0x3a1e1c, r() < 0.3 ? 0xe0b070 : 0x9a6a3c, r() * l), 0.7); blob(c, x, y, 1.5 + r() * 4, 0.9 + r() * 1.3, r() * 3); } });
      c.strokeStyle = 'rgba(255,220,160,0.5)'; c.lineWidth = 2.5; c.beginPath(); c.arc(0, 0, R - 2, 2.6, 4.9); c.stroke(); c.strokeStyle = 'rgba(16,6,20,0.55)'; c.lineWidth = 7; c.beginPath(); c.arc(0, 0, SHELL.r + 4, 2.9, 5.2); c.stroke();
    });
    this.tex('charge', 120, 120, (c) => { const r = rnd(3); for (let i = 0; i < 420; i++) { const a = r() * 6.283, d = Math.pow(r(), 0.7) * 54; c.fillStyle = rgba(mix(0x14101e, 0x565068, r() * r()), 0.95); blob(c, 60 + Math.cos(a) * d, 60 + Math.sin(a) * d, 1.6 + r() * 2.2, 1.4 + r() * 1.6, r() * 3); } });
    // pellets: white, tinted by the salt. Frames 0…7 = kinds, 8 = coat, 9 = shadow
    const z = 40, k = this.tex('pellets', z * 10, z, (c) => {
      const ball = (i: number, rad = 15): void => { const x = i * z + 20, g = c.createRadialGradient(x - 5, 14, 1, x, 20, rad); g.addColorStop(0, '#ffffff'); g.addColorStop(0.45, '#e4dde8'); g.addColorStop(1, '#7a6c90'); c.fillStyle = g; blob(c, x, 20, rad, rad); }, r = rnd(6), dk = 'rgba(30,14,40,0.55)';
      for (let i = 0; i < 8; i++) { ball(i, i === 5 ? 17.5 : i === 2 ? 13.5 : 15); const x = i * z + 20; c.save(); c.translate(x, 20); c.strokeStyle = c.fillStyle = dk; c.lineWidth = 2;
        if (i === 0) for (let a = 0; a < 26; a++) { c.fillStyle = `rgba(40,20,50,${0.12 + r() * 0.2})`; blob(c, (r() - 0.5) * 20, (r() - 0.5) * 20, 1, 1); }
        if (i === 1) for (const d of [-6, 0, 6]) { c.beginPath(); c.moveTo(d * 0.5, -8); c.quadraticCurveTo(d * 1.7, 0, d * 1.5, 10); c.stroke(); }
        if (i === 2) for (let a = 0; a < 3; a++) { c.save(); c.rotate(a * 1.047); c.beginPath(); c.moveTo(0, -9); c.lineTo(0, 9); c.moveTo(-3, -7); c.lineTo(0, -4); c.lineTo(3, -7); c.moveTo(-3, 7); c.lineTo(0, 4); c.lineTo(3, 7); c.stroke(); c.restore(); }
        if (i === 3) for (let a = 0; a < 7; a++) blob(c, Math.cos(a * 0.9) * 8 * (a ? 1 : 0), Math.sin(a * 0.9) * 8 * (a ? 1 : 0), 2.4, 2.4);
        if (i === 4) { for (let a = 0; a < 5; a++) { c.beginPath(); c.arc(Math.cos(a * 1.257 - 1.57) * 7, Math.sin(a * 1.257 - 1.57) * 7, 3.4, 0, 7); c.stroke(); } }
        if (i === 5) { poly(c, [-9, -8, 9, 0, -9, 8, -4, 0], dk); }
        if (i === 6) { c.beginPath(); c.arc(-5, 0, 3.6, 0.2, 2.9); c.stroke(); c.beginPath(); c.arc(5, 0, 3.6, 0.2, 2.9); c.stroke(); c.beginPath(); c.arc(0, 7, 2, 0, 7); c.stroke(); }
        if (i === 7) for (const d of [-6, 0, 6]) { c.lineWidth = 3; c.beginPath(); c.moveTo(d, -10 + Math.abs(d) * 0.4); c.lineTo(d, 10 - Math.abs(d) * 0.4); c.stroke(); }
        c.fillStyle = 'rgba(255,255,255,0.85)'; blob(c, -5, -6, 3.6, 2.4, -0.6); c.restore(); }
      c.strokeStyle = '#fff'; c.lineWidth = 5.5; c.beginPath(); c.arc(8 * z + 20, 20, 12.6, 0, 7); c.stroke(); c.strokeStyle = 'rgba(30,14,40,0.35)'; c.lineWidth = 1.4; c.beginPath(); c.arc(8 * z + 20, 20, 9.6, 0, 7); c.stroke();
      const g = c.createRadialGradient(9 * z + 20, 20, 2, 9 * z + 20, 20, 18); g.addColorStop(0, 'rgba(12,4,16,0.8)'); g.addColorStop(1, 'rgba(12,4,16,0)'); c.fillStyle = g; c.fillRect(9 * z, 0, z, z);
    }, 1.5), t = this.s.textures.get(k); for (let i = 0; i < 10; i++) t.add('p' + i, 0, i * z * 1.5, 0, z * 1.5, z * 1.5);
  }
  private jars(): void {
    const P = this.P; // salts in glass, glowing a little
    SALTS.forEach((col, n) => this.tex('salt' + n, 84, 100, (c) => { const r = rnd(n + 2); c.fillStyle = 'rgba(10,4,24,0.45)'; blob(c, 44, 90, 34, 8); const p = (q: Ctx): void => { q.moveTo(24, 16); q.lineTo(60, 16); q.lineTo(60, 26); q.quadraticCurveTo(77, 34, 76, 50); q.lineTo(74, 82); q.quadraticCurveTo(72, 92, 60, 92); q.lineTo(24, 92); q.quadraticCurveTo(12, 92, 10, 82); q.lineTo(8, 50); q.quadraticCurveTo(7, 34, 24, 26); q.closePath(); };
      inside(c, p, () => { c.fillStyle = 'rgba(190,210,250,0.2)'; c.fillRect(0, 0, 84, 100); c.fillStyle = hgrad(c, 8, 76, mix(col, 0x140a30, 0.45), col, mix(col, 0xffffff, 0.3)); c.beginPath(); c.moveTo(0, 48); c.quadraticCurveTo(26, 36, 44, 44); c.quadraticCurveTo(64, 50, 84, 42); c.lineTo(84, 100); c.lineTo(0, 100); c.fill(); for (let i = 0; i < 90; i++) { c.fillStyle = rgba(mix(col, r() < 0.6 ? 0xffffff : 0x180a30, 0.2 + r() * 0.5), 0.8); blob(c, 8 + r() * 68, 48 + r() * 44, 1.2 + r() * 1.7, 1.2 + r() * 1.5); } glow(c, 42, 66, 44, col, 0.55); });
      c.strokeStyle = 'rgba(232,240,255,0.6)'; c.lineWidth = 2.4; c.beginPath(); p(c); c.stroke(); c.fillStyle = 'rgba(255,255,255,0.7)'; blob(c, 18, 56, 2.8, 15, 0.05); rect(c, 21, 4, 42, 14, hgrad(c, 21, 63, 0x6a3a20, 0xc88a50, 0x7a4426), 5);
    }, 1.4));
    // kinds: flat birch-bark trays; the pellet itself is drawn on top
    this.tex('tray', 88, 88, (c) => { c.fillStyle = 'rgba(10,4,24,0.45)'; blob(c, 46, 52, 40, 36); c.fillStyle = hgrad(c, 4, 84, 0x8a4e2c, 0xe0a866, 0x9a5a34); blob(c, 44, 44, 40, 39); c.fillStyle = hgrad(c, 8, 80, 0x3a1c22, 0x5a3428); blob(c, 44, 44, 33, 32); c.strokeStyle = rgba(P.goldLit, 0.4); c.lineWidth = 1.6; c.setLineDash([5, 6]); c.beginPath(); c.arc(44, 44, 36.5, 0, 7); c.stroke(); c.setLineDash([]); }, 1.4);
    this.tex('ringsel', 104, 104, (c) => { c.strokeStyle = rgba(P.goldLit); c.lineWidth = 5; c.beginPath(); c.arc(52, 52, 44, 0, 7); c.stroke(); glow(c, 52, 52, 52, 0xffc060, 0.35); });
    // turntable, powder keg, broom, undo
    this.tex('dial', 108, 108, (c) => { c.fillStyle = 'rgba(10,4,24,0.45)'; blob(c, 57, 62, 48, 46); c.fillStyle = hgrad(c, 6, 102, 0x7a3a1c, 0xe0a058, 0x8a4a28); blob(c, 54, 54, 48, 48); c.fillStyle = rgba(0x2a1430); blob(c, 54, 54, 39, 39); for (let i = 0; i < 24; i++) { const a = i * 0.2618; line(c, [54 + Math.cos(a) * 41, 54 + Math.sin(a) * 41, 54 + Math.cos(a) * 46, 54 + Math.sin(a) * 46], 0x4a2418, 2); } });
    this.tex('keg', 112, 120, (c) => { c.fillStyle = 'rgba(10,4,24,0.45)'; blob(c, 58, 104, 46, 12); const p = (q: Ctx): void => { q.moveTo(18, 22); q.quadraticCurveTo(2, 62, 18, 104); q.lineTo(94, 104); q.quadraticCurveTo(110, 62, 94, 22); q.closePath(); }; inside(c, p, () => { c.fillStyle = hgrad(c, 6, 106, 0x4a2418, 0xb8703c, 0xe0a060, 0x6a3a22); c.fillRect(0, 0, 112, 120); for (let i = 0; i < 8; i++) { c.fillStyle = 'rgba(40,16,20,0.35)'; c.fillRect(8 + i * 13, 0, 1.8, 120); } for (const y of [32, 88]) { c.fillStyle = rgba(P.iron); c.fillRect(0, y, 112, 9); c.fillStyle = 'rgba(200,190,230,0.35)'; c.fillRect(0, y, 112, 2); } }); c.fillStyle = rgba(0x2a1420); blob(c, 56, 22, 39, 11); const r = rnd(4); for (let i = 0; i < 120; i++) { const a = r() * 6.28, d = Math.sqrt(r()); c.fillStyle = rgba(mix(0x14101e, 0x6a6480, r())); blob(c, 56 + Math.cos(a) * d * 34, 21 + Math.sin(a) * d * 8, 2, 1.5); } }, 1.3);
    this.tex('broom', 108, 108, (c) => { c.save(); c.translate(54, 54); c.rotate(0.7); rect(c, -5, -50, 10, 52, hgrad(c, -5, 5, 0x8a4a28, 0xe0a060), 4); c.fillStyle = rgba(P.red); c.fillRect(-12, -2, 24, 9); const r = rnd(8); for (let i = 0; i < 60; i++) { const u = r() * 2 - 1; line(c, [u * 9, 6, u * 24, 40 + r() * 8], mix(0xc89040, 0xffe0a0, r()), 2.2); } c.restore(); });
    this.tex('undo', 108, 108, (c) => { c.strokeStyle = rgba(P.cream); c.lineWidth = 9; c.beginPath(); c.arc(54, 58, 23, -2.5, 1.9); c.stroke(); poly(c, [22, 44, 50, 24, 48, 56], P.cream); });
    this.tex('knob', 108, 108, (c) => { c.fillStyle = 'rgba(10,4,24,0.45)'; blob(c, 57, 61, 45, 43); c.fillStyle = rgba(mix(P.plum, P.ink, 0.45)); blob(c, 54, 54, 44, 44); c.strokeStyle = rgba(P.gold, 0.8); c.lineWidth = 3; c.beginPath(); c.arc(54, 54, 43, 0, 7); c.stroke(); });
    this.tex('scoop', 150, 190, (c) => { c.save(); c.translate(75, 40); c.rotate(0.24); rect(c, -9, 34, 18, 112, hgrad(c, -9, 9, 0x7a3a1c, 0xe8b070, 0x8a4a28), 8); const p = (q: Ctx): void => { q.moveTo(-26, 40); q.quadraticCurveTo(-31, 4, -14, -18); q.lineTo(14, -18); q.quadraticCurveTo(31, 4, 26, 40); q.quadraticCurveTo(0, 54, -26, 40); }; inside(c, p, () => { c.fillStyle = hgrad(c, -28, 28, 0x9a5424, 0xffe0a0, 0xb87430); c.fillRect(-40, -30, 80, 90); c.fillStyle = 'rgba(70,24,10,0.55)'; blob(c, 0, 8, 19, 26); }); c.restore(); }, 1.2);
  }
  /** the master to the waist: burnt ear-flap, one and a half eyebrows, glasses, a beard that has seen things. Brows and lids are separate */
  private master(): void {
    const P = this.P, { w, h, hx, hy, R } = BUST, skin = 0xf0b890, coat = 0x2a3474;
    const fur = (c: Ctx, x: number, y: number, rx: number, ry: number, col: number, n: number, seed: number): void => { const r = rnd(seed); c.fillStyle = rgba(mix(col, 0x140a2c, 0.4)); blob(c, x, y, rx, ry); for (let i = 0; i < n; i++) { const a = r() * 6.283, d = Math.sqrt(r()), fx = x + Math.cos(a) * rx * d, fy = y + Math.sin(a) * ry * d; c.strokeStyle = rgba(mix(mix(col, 0x140a2c, 0.35), mix(col, 0xffdca8, 0.6), Math.min(1, Math.max(0, 0.5 - ((fx - x) / rx) * 0.4 - ((fy - y) / ry) * 0.3 + (r() - 0.5) * 0.5)))); c.lineWidth = 1.8 + r() * 1.6; c.beginPath(); c.moveTo(fx, fy); c.lineTo(fx + (r() - 0.5) * 9, fy - 3 - r() * 7); c.stroke(); } };
    this.tex('master', w, h, (c) => {
      const body = (q: Ctx): void => { q.moveTo(hx - 50, hy + 54); q.bezierCurveTo(hx - 130, hy + 70, hx - 168, hy + 110, hx - 172, h); q.lineTo(hx + 172, h); q.bezierCurveTo(hx + 168, hy + 110, hx + 130, hy + 70, hx + 50, hy + 54); };
      inside(c, body, () => { c.fillStyle = hgrad(c, hx - 172, hx + 172, mix(coat, 0xffb060, 0.4), coat, mix(coat, 0x0a0628, 0.55)); c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(10,6,40,0.5)'; c.lineWidth = 4; for (const d of [-1, 1]) { c.beginPath(); c.moveTo(hx + d * 112, hy + 100); c.quadraticCurveTo(hx + d * 92, hy + 140, hx + d * 104, h); c.stroke(); } c.fillStyle = rgba(P.gold); c.fillRect(hx - 11, hy + 60, 22, 200); c.fillStyle = rgba(P.red); c.fillRect(hx - 6, hy + 60, 12, 200); for (let i = 0; i < 3; i++) for (const d of [-1, 1]) { line(c, [hx + d * 14, hy + 116 + i * 34, hx + d * 54, hy + 116 + i * 34], P.gold, 5); c.fillStyle = rgba(P.goldLit); blob(c, hx + d * 56, hy + 116 + i * 34, 6, 6); } for (let i = 0; i < 5; i++) glow(c, hx - 120 + i * 61, hy + 128 + (i % 2) * 24, 9, 0x000000, 0); c.fillStyle = 'rgba(12,6,20,0.7)'; blob(c, hx + 92, hy + 128, 12, 9, 0.4); blob(c, hx - 104, hy + 150, 8, 6, 0.4); c.strokeStyle = rgba(0xff7a30, 0.8); c.lineWidth = 1.6; c.beginPath(); c.ellipse(hx + 92, hy + 128, 13, 10, 0.4, 0, 7); c.stroke(); });
      fur(c, hx, hy + 66, 82, 24, 0xe8d8c0, 150, 4);
      // ears of the hat: left whole, right burnt short
      fur(c, hx - R - 6, hy + 20, 21, 46, 0x7a4c34, 120, 5); fur(c, hx + R + 4, hy + 4, 20, 27, 0x5a3426, 80, 6); c.fillStyle = 'rgba(16,6,20,0.8)'; for (let i = 0; i < 6; i++) blob(c, hx + R - 9 + i * 6, hy + 28 + (i % 2) * 5, 5, 6);
      const g = c.createRadialGradient(hx - 26, hy - 14, 6, hx, hy, R * 1.12); g.addColorStop(0, rgba(0xffe0b8)); g.addColorStop(0.55, rgba(skin)); g.addColorStop(1, rgba(mix(skin, 0x6a2a50, 0.55))); c.fillStyle = g; blob(c, hx, hy + 2, R, R * 0.98); c.fillStyle = 'rgba(236,84,72,0.42)'; blob(c, hx - 44, hy + 24, 17, 13); blob(c, hx + 44, hy + 24, 17, 13);
      // soot from last year
      c.fillStyle = rgba(soot, 0.26); blob(c, hx + 40, hy + 6, 22, 14, 0.5); blob(c, hx - 52, hy + 12, 11, 8, -0.4); blob(c, hx + 8, hy - 26, 18, 7, 0.1);
      // beard, singed on one side
      const r = rnd(12), bd = (q: Ctx): void => { q.moveTo(hx - R + 1, hy + 14); q.bezierCurveTo(hx - R - 4, hy + 70, hx - 50, hy + 120, hx - 8, hy + 126); q.bezierCurveTo(hx + 20, hy + 122, hx + 36, hy + 92, hx + 52, hy + 88); q.bezierCurveTo(hx + 72, hy + 66, hx + R + 2, hy + 44, hx + R - 1, hy + 14); q.quadraticCurveTo(hx + 34, hy + 48, hx, hy + 38); q.quadraticCurveTo(hx - 34, hy + 48, hx - R + 1, hy + 14); };
      c.fillStyle = rgba(mix(hair, 0x3a1424, 0.35)); c.beginPath(); bd(c); c.fill(); inside(c, bd, () => { for (let i = 0; i < 330; i++) { const x = hx - R + r() * R * 2, y = hy + 14 + r() * 100, burnt = x > hx + 34 && y > hy + 56; c.strokeStyle = rgba(burnt ? mix(soot, 0x5a3426, r()) : mix(mix(hair, 0x4a1a24, 0.3), 0xffd8a0, r() * 0.75 * (1 - (x - hx) / 200))); c.lineWidth = 1.6 + r() * 1.4; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + (x - hx) * 0.05, y + 10, x - (x - hx) * 0.08, y + 22); c.stroke(); } });
      // a smile in the beard, moustache, nose
      c.fillStyle = rgba(0x5a1424); c.beginPath(); c.ellipse(hx, hy + 50, 19, 12, 0, 0, Math.PI); c.fill(); c.fillStyle = '#fff6e8'; c.fillRect(hx - 14, hy + 50, 28, 4.5); for (const d of [-1, 1]) { c.fillStyle = rgba(mix(hair, 0xffd8a0, d < 0 ? 0.35 : 0.1)); c.beginPath(); c.moveTo(hx, hy + 34); c.bezierCurveTo(hx + d * 20, hy + 30, hx + d * 40, hy + 40, hx + d * 50, hy + 30); c.bezierCurveTo(hx + d * 48, hy + 54, hx + d * 20, hy + 56, hx, hy + 46); c.fill(); }
      const n = c.createRadialGradient(hx - 6, hy + 14, 2, hx, hy + 20, 18); n.addColorStop(0, '#ffdcb8'); n.addColorStop(0.6, '#f09a7c'); n.addColorStop(1, '#b85a56'); c.fillStyle = n; blob(c, hx, hy + 20, 15, 14);
      // eyes full of sky, round glasses, one lens cracked
      for (const d of [-1, 1]) { c.fillStyle = '#fff8ec'; blob(c, hx + d * 28, hy - 4, 17, 17); c.fillStyle = rgba(0x2f6a5a); blob(c, hx + d * 26, hy - 5, 9, 9.6); c.fillStyle = rgba(soot); blob(c, hx + d * 26, hy - 5, 5.4, 6); c.fillStyle = '#fff'; blob(c, hx + d * 26 - 3, hy - 9, 2.8, 2.8); blob(c, hx + d * 26 + 3, hy - 1, 1.4, 1.4); }
      c.strokeStyle = rgba(P.goldDeep); c.lineWidth = 7; for (const d of [-1, 1]) { c.beginPath(); c.arc(hx + d * 28, hy - 4, 23, 0, 7); c.stroke(); } c.strokeStyle = rgba(P.goldLit); c.lineWidth = 3; for (const d of [-1, 1]) { c.beginPath(); c.arc(hx + d * 28, hy - 4, 23, 0, 7); c.stroke(); } line(c, [hx - 6, hy - 8, hx + 6, hy - 8], P.gold, 4); line(c, [hx - 51, hy - 6, hx - R + 2, hy - 10], P.gold, 4); line(c, [hx + 51, hy - 6, hx + R - 2, hy - 10], P.gold, 4); line(c, [hx + 40, hy - 20, hx + 32, hy - 10, hx + 42, hy - 6, hx + 34, hy + 6], 0xffffff, 1.6, 0.8);
      // the hat
      c.fillStyle = hgrad(c, hx - R, hx + R, mix(coat, 0xffb060, 0.35), coat, mix(coat, 0x0a0628, 0.5)); c.beginPath(); c.moveTo(hx - R - 4, hy - 40); c.bezierCurveTo(hx - R, hy - 132, hx + R, hy - 132, hx + R + 4, hy - 40); c.fill(); line(c, [hx - 34, hy - 104, hx - 40, hy - 64], P.gold, 3); line(c, [hx + 34, hy - 104, hx + 40, hy - 64], P.gold, 3); fur(c, hx, hy - 54, R + 12, 21, 0x7a4c34, 230, 7); const st = (x: number, y: number, a: number): void => { c.fillStyle = rgba(P.goldLit); c.beginPath(); for (let i = 0; i < 10; i++) { const q = i * 0.6283 - 1.57, k = i % 2 ? a * 0.42 : a; c.lineTo(x + Math.cos(q) * k, y + Math.sin(q) * k); } c.fill(); }; glow(c, hx, hy - 56, 30, 0xffb040, 0.6); st(hx, hy - 56, 14);
      c.globalCompositeOperation = 'source-atop'; const l = c.createLinearGradient(0, 0, w, 0); l.addColorStop(0, 'rgba(255,160,70,0.26)'); l.addColorStop(0.45, 'rgba(255,150,60,0)'); l.addColorStop(1, 'rgba(24,18,90,0.42)'); c.fillStyle = l; c.fillRect(0, 0, w, h);
    }, 1.2);
    this.tex('brow', 54, 26, (c) => { const r = rnd(9); c.fillStyle = rgba(mix(hair, 0x3a1424, 0.3)); blob(c, 27, 14, 20, 6, 0.1); for (let i = 0; i < 46; i++) { line(c, [7 + r() * 36, 11 + r() * 7, 15 + r() * 36, 7 + r() * 6], mix(hair, r() < 0.4 ? 0x4a1a24 : 0xffd8a0, r() * 0.6), 1.8); } }, 1.2);
    this.tex('brow2', 54, 26, (c) => { const r = rnd(10); for (let i = 0; i < 13; i++) { const x = 8 + r() * 24; line(c, [x, 16 + r() * 3, x + 3 - r() * 6, 9 - r() * 5], i % 3 ? soot : hair, 1.7); } }, 1.2);
    this.tex('lid', 44, 42, (c) => { c.fillStyle = rgba(mix(skin, 0xc06a58, 0.22)); blob(c, 22, 21, 18, 18); c.strokeStyle = rgba(0x7a3a34); c.lineWidth = 2.6; c.beginPath(); c.arc(22, 16, 15, 0.35, Math.PI - 0.35); c.stroke(); }, 1.2);
  }
  private things(): void {
    const P = this.P;
    this.tex('mortar', 110, 170, (c) => { const cols = [P.red, 0x2f5fb0, P.gold]; void cols; c.fillStyle = 'rgba(20,16,60,0.5)'; blob(c, 55, 158, 50, 11); rect(c, 20, 18, 70, 138, hgrad(c, 20, 90, 0x12123a, 0x3a3c74, 0x8a88c0, 0x2a2a5a), 8); for (const y of [16, 128]) rect(c, 15, y, 80, 15, hgrad(c, 15, 95, 0x7a4418, P.gold, P.goldLit, 0x9a5a1c), 6); c.fillStyle = rgba(0x060418); blob(c, 55, 18, 34, 8); c.fillStyle = hgrad(c, 0, 110, P.snowShade, P.snowLit, P.snow); c.beginPath(); c.moveTo(0, 166); c.quadraticCurveTo(22, 140, 55, 152); c.quadraticCurveTo(90, 138, 110, 166); c.fill(); }, 1.3);
    this.tex('badge', 96, 96, (c) => { c.fillStyle = rgba(0x080a26); blob(c, 48, 48, 44, 44); c.strokeStyle = rgba(P.gold); c.lineWidth = 4; c.beginPath(); c.arc(48, 48, 43, 0, 7); c.stroke(); }, 1.3);
    this.tex('taper', 60, 150, (c) => { rect(c, 24, 50, 12, 96, hgrad(c, 24, 36, 0x9a5a34, 0xf0d0a0, 0x9a6a44), 5); rect(c, 21, 92, 18, 52, hgrad(c, 21, 39, 0x74161f, P.red, 0xe8604e), 7); c.fillStyle = rgba(0x1c1020); blob(c, 30, 50, 6, 9); }, 1.3);
    this.tex('flame', 60, 90, (c) => { const f = (w: number, h: number, a: number, col: number): void => { c.fillStyle = rgba(col, a); c.beginPath(); c.moveTo(30, 84); c.bezierCurveTo(30 - w, 74, 30 - w * 0.6, 84 - h * 0.6, 30, 84 - h); c.bezierCurveTo(30 + w * 0.6, 84 - h * 0.6, 30 + w, 74, 30, 84); c.fill(); }; glow(c, 30, 60, 30, 0xff8a30, 0.8); f(18, 74, 0.9, 0xff8a28); f(12, 52, 1, 0xffc850); f(6, 30, 1, 0xfff6d0); }, 1.3);
    this.tex('balloon', 90, 220, (c) => { c.strokeStyle = 'rgba(255,240,220,0.8)'; c.lineWidth = 2; c.beginPath(); c.moveTo(45, 104); c.bezierCurveTo(70, 140, 20, 170, 46, 214); c.stroke(); const g = c.createRadialGradient(32, 34, 3, 45, 50, 48); g.addColorStop(0, '#ffd0c0'); g.addColorStop(0.3, rgba(0xf0504a)); g.addColorStop(1, rgba(0x8a1a34)); c.fillStyle = g; blob(c, 45, 50, 39, 47); poly(c, [38, 104, 52, 104, 45, 95], 0x9a2038); c.fillStyle = 'rgba(255,255,255,0.6)'; blob(c, 30, 30, 6, 11, 0.5); }, 1.2);
    this.tex('arrow', 90, 40, (c) => { c.strokeStyle = '#fff'; c.lineWidth = 5; for (const [y, l] of [[10, 52], [20, 74], [30, 44]]) { c.beginPath(); c.moveTo(8, y); c.lineTo(l, y); c.quadraticCurveTo(l + 12, y, l + 8, y - 8); c.stroke(); } });
    void taper; void at; void H;
  }
}
/** a portrait for the round frame: children stand lower on their canvas */
export function face(im: Phaser.GameObjects.Image, id: string): void { const kid = KIDS.includes(id), y = kid ? 136 : 78; im.setCrop(30, y - 38, 90, 74).setOrigin(0.5, y / 270).setScale(kid ? 1 : 0.86); }
export const KIDS = ['dunya', 'boy', 'twins', 'timosha'];
