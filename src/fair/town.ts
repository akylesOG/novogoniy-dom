import { blob, bulb, bulbString, glow, hgrad, inside, lace, mix, onion, poly, rect, rgba, rnd, roofSnow, sagging, snowLoad, taper, vgrad, type Bulb, type Ctx, type Rng } from './paint';
import type { FairPalette } from './palette';

/** Lit window with a carved surround (наличник). (x, y) = centre of the sill line, w × h = the glass. */
export function paintWindow(c: Ctx, P: FairPalette, r: Rng, x: number, y: number, w: number, h: number, o: { arch?: boolean; trim?: number; lit?: number } = {}): void {
  const lit = o.lit ?? 1, T = o.trim ?? P.cream, t = w * 0.2, X = x - w / 2, Y = y - h;
  const pane = (q: Ctx) => { if (o.arch) { q.moveTo(X, y); q.lineTo(X, Y + w / 2); q.arc(x, Y + w / 2, w / 2, Math.PI, 0); q.lineTo(X + w, y); q.closePath(); } else q.rect(X, Y, w, h); };
  // surround
  c.fillStyle = hgrad(c, X - t, X + w + t, mix(T, 0x2a1840, 0.45), T, mix(T, 0xffffff, 0.2));
  c.beginPath(); if (o.arch) { c.moveTo(X - t, y + t * 0.6); c.lineTo(X - t, Y + w / 2); c.arc(x, Y + w / 2, w / 2 + t, Math.PI, 0); c.lineTo(X + w + t, y + t * 0.6); } else { c.moveTo(X - t, y + t * 0.6); c.lineTo(X - t, Y - t); c.lineTo(X - t * 1.4, Y - t); c.quadraticCurveTo(x - w * 0.2, Y - t * 1.3, x, Y - t * 3.2); c.quadraticCurveTo(x + w * 0.2, Y - t * 1.3, X + w + t * 1.4, Y - t); c.lineTo(X + w + t, Y - t); c.lineTo(X + w + t, y + t * 0.6); } c.fill();
  if (!o.arch) { c.fillStyle = rgba(P.red); blob(c, x, Y - t * 1.35, t * 0.5, t * 0.5); }
  inside(c, pane, () => {
    if (lit <= 0) { c.fillStyle = vgrad(c, Y, y, mix(P.snowDeep, 0x0a0a2a, 0.4), P.snowDeep); c.fillRect(X, Y, w, h); return; }
    c.fillStyle = vgrad(c, Y, y, P.window[1], P.window[0], P.window[1]); c.fillRect(X, Y, w, h);
    const q = c.createRadialGradient(x, Y + h * 0.5, 0, x, Y + h * 0.5, h * 0.75); q.addColorStop(0, rgba(0xfff6d0, 0.9)); q.addColorStop(0.5, rgba(P.window[1], 0.2)); q.addColorStop(1, rgba(P.window[2], 0.75)); c.fillStyle = q; c.fillRect(X, Y, w, h);
    // someone lives here: curtains, a fir, a cat, a lamp
    c.fillStyle = rgba(mix(P.red, 0xffa050, 0.35), 0.75); const k = r();
    if (k < 0.6) { c.beginPath(); c.moveTo(X, Y); c.quadraticCurveTo(X + w * 0.42, Y + h * 0.2, X, Y + h * 0.85); c.fill(); c.beginPath(); c.moveTo(X + w, Y); c.quadraticCurveTo(X + w * 0.58, Y + h * 0.2, X + w, Y + h * 0.85); c.fill(); }
    if (k > 0.35 && k < 0.7) { c.fillStyle = rgba(0x7a3a1c, 0.8); for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(x, y - h * (0.62 - i * 0.12)); c.lineTo(x - w * (0.1 + i * 0.08), y - h * (0.4 - i * 0.18)); c.lineTo(x + w * (0.1 + i * 0.08), y - h * (0.4 - i * 0.18)); c.fill(); } }
    else if (k >= 0.7 && k < 0.85) { c.fillStyle = rgba(0x6a2a1a, 0.7); blob(c, x + w * 0.1, y - h * 0.42, w * 0.13, w * 0.14); blob(c, x + w * 0.1, y, w * 0.26, h * 0.32); }
  });
  c.fillStyle = rgba(mix(T, 0x5a2a20, 0.25)); c.fillRect(x - w * 0.035, Y, w * 0.07, h); c.fillRect(X, Y + h * 0.36, w, w * 0.07);
  c.fillStyle = rgba(P.snowLit); blob(c, x, y + t * 0.35, w * 0.62, t * 0.42);
  if (lit > 0) glow(c, x, y - h * 0.4, h * 1.05, 0xff9838, 0.4 * lit);
}

/** A lit window of the town row: centre of its sill, glass size. */
export interface TownWindow { x: number; y: number; w: number; h: number }
/** One merchant's house. (x, base) = centre of its foot. */
export function paintHouse(c: Ctx, P: FairPalette, x: number, base: number, w: number, h: number, seed: number, o: { shop?: boolean; tower?: boolean; windows?: TownWindow[] } = {}): Bulb[] {
  const r = rnd(seed), col = P.facades[seed % P.facades.length], wall = mix(col, P.snowDeep, 0.34), X = x - w / 2, top = base - h, cols = Math.max(2, Math.round(w / 52)), floors = h > 175 ? 3 : 2, out: Bulb[] = [];
  const g = c.createLinearGradient(0, top, 0, base); g.addColorStop(0, rgba(mix(wall, P.snowDeep, 0.35))); g.addColorStop(0.5, rgba(wall)); g.addColorStop(1, rgba(mix(wall, 0xffa050, 0.42))); c.fillStyle = g; c.fillRect(X, top, w, h);
  c.fillStyle = hgrad(c, X, X + w, 0x1a1040, col, col); c.globalAlpha = 0.28; c.fillRect(X, top, w, h); c.globalAlpha = 1;
  const trim = mix(P.cream, P.snow, 0.35);
  // pilasters and string courses
  for (const px of [X, X + w - 7]) rect(c, px, top, 7, h, hgrad(c, px, px + 7, mix(trim, P.snowDeep, 0.5), trim));
  const fh = h / floors;
  for (let f = 0; f < floors; f++) {
    const y = top + fh * f; rect(c, X - 2, y + fh - 5, w + 4, 5, vgrad(c, y + fh - 5, y + fh, mix(trim, 0xffffff, 0.2), mix(trim, P.snowDeep, 0.5)));
    c.fillStyle = rgba(P.snowLit, 0.85); c.fillRect(X - 2, y + fh - 6.5, w + 4, 2);
    if (f === floors - 1 && o.shop !== false) continue;
    for (let i = 0; i < cols; i++) { const wx = X + (i + 0.5) * (w / cols), lit = r() < 0.84 ? 1 : 0; paintWindow(c, P, r, wx, y + fh * 0.8, Math.min(20, (w / cols) * 0.4), fh * 0.48, { arch: (seed + f) % 2 === 0, trim, lit }); if (lit) o.windows?.push({ x: wx, y: y + fh * 0.8, w: Math.min(20, (w / cols) * 0.4), h: fh * 0.48 }); }
  }
  if (o.shop !== false) { // shop windows glowing onto the square
    const y = base - fh; const n = Math.max(2, Math.round(w / 74)), q = w / n;
    for (let i = 0; i < n; i++) {
      const sx = X + (i + 0.5) * q, sw = q * 0.7, door = i === (seed % n);
      rect(c, sx - sw / 2 - 4, y + fh * 0.2, sw + 8, fh * 0.8, mix(P.woodDeep, P.red, 0.25)); c.fillStyle = vgrad(c, y + fh * 0.26, base, 0xffd27a, 0xfff2c0, 0xffa844); c.fillRect(sx - sw / 2, y + fh * 0.27, sw, fh * (door ? 0.73 : 0.52));
      if (door) { c.fillStyle = rgba(P.woodDeep, 0.55); c.fillRect(sx - 1.5, y + fh * 0.27, 3, fh * 0.73); c.fillRect(sx - sw / 2, base - fh * 0.2, sw, fh * 0.2); }
      else for (let k = 0; k < 6; k++) { c.fillStyle = rgba([0xb0321e, 0x3a7a5a, 0xd88a2a, 0x6a3a7a][Math.floor(r() * 4)], 0.8); const z = 3 + r() * 4; blob(c, sx - sw * 0.4 + r() * sw * 0.8, y + fh * 0.76 - z, z, z * (1 + r() * 0.5)); }
      glow(c, sx, y + fh * 0.6, q * 0.9, 0xff9a3a, 0.42);
      const ay = y + fh * 0.12, aw = sw + 18; c.fillStyle = rgba([P.red, P.teal, P.plum][(seed + i) % 3]); poly(c, [sx - aw / 2 + 6, ay, sx + aw / 2 - 6, ay, sx + aw / 2, ay + fh * 0.15, sx - aw / 2, ay + fh * 0.15], c.fillStyle); lace(c, sx - aw / 2, ay + fh * 0.15, sx + aw / 2, ay + fh * 0.15, 7, P.cream, 9);
      roofSnow(c, r, P, [[sx - aw / 2 + 6, ay], [sx + aw / 2 - 6, ay]], 7);
    }
  }
  // roof
  const kind = o.tower ? 2 : seed % 3, rh = kind === 1 ? h * 0.3 : h * 0.22, roof = mix([0x5a3a5a, 0x3a4a74, 0x6a3440][seed % 3], P.snowDeep, 0.4);
  lace(c, X - 6, top, X + w + 6, top, 9, trim, 10);
  if (kind === 1) { // stepped gable
    poly(c, [X + w * 0.1, top, X + w * 0.1, top - rh * 0.4, X + w * 0.26, top - rh * 0.4, X + w * 0.26, top - rh * 0.78, X + w * 0.4, top - rh * 0.78, x, top - rh * 1.2, X + w * 0.6, top - rh * 0.78, X + w * 0.74, top - rh * 0.78, X + w * 0.74, top - rh * 0.4, X + w * 0.9, top - rh * 0.4, X + w * 0.9, top], vgrad(c, top - rh, top, mix(wall, P.snowDeep, 0.3), wall));
    paintWindow(c, P, r, x, top - rh * 0.16, 15, rh * 0.46, { arch: true, trim });
    for (const [a, b, t] of [[0.09, 0.27, 0.4], [0.25, 0.41, 0.78], [0.59, 0.75, 0.78], [0.73, 0.91, 0.4]]) roofSnow(c, r, P, [[X + w * a, top - rh * t], [X + w * b, top - rh * t]], 9, 0.15);
    roofSnow(c, r, P, [[X, top], [X + w * 0.11, top]], 8, 0.2); roofSnow(c, r, P, [[X + w * 0.89, top], [X + w, top]], 8, 0.2); roofSnow(c, r, P, [[X + w * 0.41, top - rh * 0.82], [x, top - rh * 1.22], [X + w * 0.59, top - rh * 0.82]], 9, 0.1);
  } else {
    const a = w * (kind ? 0.12 : 0.2); poly(c, [X - 8, top + 1, X + a, top - rh, X + w - a, top - rh, X + w + 8, top + 1], vgrad(c, top - rh, top, mix(roof, P.snow, 0.2), roof));
    for (const k of w > 120 ? [0.33, 0.67] : [0.5]) { const dx = X + w * k, dy = top - rh * 0.18; rect(c, dx - 10, dy - rh * 0.55, 20, rh * 0.6, wall); paintWindow(c, P, r, dx, dy - 2, 10, rh * 0.34, { arch: true, trim }); roofSnow(c, r, P, [[dx - 15, dy - rh * 0.48], [dx, dy - rh * 0.8], [dx + 15, dy - rh * 0.48]], 9, 0.1); }
    const cov: [number, number][] = [[X - 4, top - 4], [X + a * 0.55, top - rh * 0.6], [X + a, top - rh], [X + w * 0.5, top - rh - 2], [X + w - a, top - rh], [X + w - a * 0.55, top - rh * 0.6], [X + w + 4, top - 4]];
    roofSnow(c, r, P, cov, 15, 0.12); roofSnow(c, r, P, [[X - 6, top - 1], [X + w * 0.3, top - 3], [X + w * 0.7, top - 3], [X + w + 6, top - 1]], 9, 0.3);
  }
  const chx = X + w * (0.2 + r() * 0.6), chy = top - rh * 1.02; rect(c, chx - 7, chy - 20, 14, 26, hgrad(c, chx - 7, chx + 7, mix(0x7a3a3a, P.snowDeep, 0.6), mix(0x9a4a3c, P.snowDeep, 0.3))); snowLoad(c, r, P, [[chx - 9, chy - 20], [chx + 9, chy - 20]], () => 11);
  if (seed % 2) out.push(...bulbString(c, P, sagging(X + 2, top + 12, X + w - 2, top + 12, 6, 12), { r: 2, step: 13 }));
  return out;
}

/** A row of merchants' houses along the whole width, their feet at `base`. */
export function paintTownRow(c: Ctx, P: FairPalette, width: number, base: number, H0: number, seed: number, gap?: { x: number; w: number }): TownWindow[] {
  const windows: TownWindow[] = [];
  const r = rnd(seed + 60); let i = seed;
  for (let x = -40; x < width + 40; i++) {
    const w = 104 + r() * 88, h = H0 * (0.62 + r() * 0.34); if (gap && Math.abs(x + w / 2 - gap.x) < gap.w / 2) { x += 30; continue; }
    paintHouse(c, P, x + w / 2, base + r() * 4, w, h, i, { shop: true, windows }); x += w + (r() < 0.25 ? 16 : 1);
  }
  return windows;
}

/** The gilded skyline: a five-domed cathedral, a tent-roofed bell tower and chapels over dark roofs. */
export function paintSkyline(c: Ctx, P: FairPalette, width: number, base: number, H0: number, seed: number, at: { cathedral?: number; tower?: number; chapels?: number[] } = {}): void {
  const r = rnd(seed + 90), W1 = mix(P.cream, P.haze, 0.42), W2 = mix(P.cream, P.snowDeep, 0.55), G = P.gold;
  const wall = (x: number, w: number, top: number, bot: number) => { c.fillStyle = hgrad(c, x - w / 2, x + w / 2, W2, mix(W1, W2, 0.45), W1, mix(W1, 0xffd8a8, 0.35)); c.fillRect(x - w / 2, top, w, bot - top); };
  const slit = (x: number, y: number, w: number, h: number) => { c.fillStyle = rgba(0xffc05a); c.beginPath(); c.moveTo(x - w / 2, y); c.lineTo(x - w / 2, y - h + w / 2); c.arc(x, y - h + w / 2, w / 2, Math.PI, 0); c.lineTo(x + w / 2, y); c.fill(); glow(c, x, y - h / 2, h, 0xff9a40, 0.5); };
  const roofs = () => { for (let x = -20; x < width + 20;) { const w = 40 + r() * 60, h = H0 * (0.12 + r() * 0.12), k = mix(P.snowDeep, P.haze, 0.35); rect(c, x, base - h, w, h, k); poly(c, [x - 4, base - h, x + w / 2, base - h - 14 - r() * 18, x + w + 4, base - h], mix(P.snow, P.haze, 0.35)); for (let q = 0; q < 4; q++) if (r() < 0.65) slit(x + 8 + r() * (w - 16), base - h * (0.2 + r() * 0.5), 4, 7); x += w; } };
  const drum = (x: number, w: number, foot: number, h: number, R: number, col: number, o?: Parameters<typeof onion>[5]) => { wall(x, w, foot - h, foot); for (let i = 0; i < 3; i++) slit(x + (i - 1) * w * 0.29, foot - h * 0.2, w * 0.12, h * 0.55); rect(c, x - w * 0.56, foot - h - 3, w * 1.12, 5, mix(W1, 0xffffff, 0.2)); onion(c, x, foot - h - 2, R, col, { snow: P.snowLit, ...o }); };
  const cathedral = (x: number, k: number) => {
    const w = 190 * k, h = 128 * k; wall(x, w, base - h, base);
    for (let i = 0; i < 4; i++) { const q = w / 4, zx = x - w / 2 + (i + 0.5) * q; c.fillStyle = rgba(mix(W1, 0xffffff, 0.12)); c.beginPath(); c.arc(zx, base - h, q / 2, Math.PI, 0); c.fill(); c.fillStyle = rgba(mix(W2, P.red, 0.2), 0.6); c.beginPath(); c.arc(zx, base - h, q * 0.33, Math.PI, 0); c.fill(); c.fillStyle = rgba(P.snowLit, 0.95); c.beginPath(); c.arc(zx, base - h - 1, q / 2 + 2, Math.PI * 1.12, Math.PI * 1.88); c.lineWidth = 4 * k; c.strokeStyle = rgba(P.snowLit); c.stroke(); slit(zx, base - h * 0.42, 9 * k, 40 * k); c.fillStyle = rgba(W2, 0.6); c.fillRect(zx + q / 2 - 2 * k, base - h, 3 * k, h); }
    const f = base - h - 14 * k; drum(x - 66 * k, 26 * k, f + 6 * k, 42 * k, 21 * k, 0x2f5fa0, { stars: 0xffe09a }); drum(x + 66 * k, 26 * k, f + 6 * k, 42 * k, 21 * k, 0x2f5fa0, { stars: 0xffe09a });
    drum(x, 46 * k, f, 70 * k, 38 * k, G); drum(x - 34 * k, 22 * k, f + 8 * k, 34 * k, 17 * k, 0x2f8a72, { stripe: 0xf4d890 }); drum(x + 34 * k, 22 * k, f + 8 * k, 34 * k, 17 * k, 0x2f8a72, { stripe: 0xf4d890 });
  };
  const tower = (x: number, k: number) => {
    const w = 58 * k; wall(x, w, base - 170 * k, base); slit(x, base - 60 * k, 10 * k, 30 * k); for (const y of [110, 170]) rect(c, x - w * 0.56, base - y * k, w * 1.12, 5 * k, mix(W1, 0xffffff, 0.2));
    c.fillStyle = rgba(0xffb04a); for (const d of [-1, 0, 1]) { c.beginPath(); const q = w * 0.12; c.moveTo(x + d * w * 0.3 - q, base - 118 * k); c.lineTo(x + d * w * 0.3 - q, base - 146 * k); c.arc(x + d * w * 0.3, base - 146 * k, q, Math.PI, 0); c.lineTo(x + d * w * 0.3 + q, base - 118 * k); c.fill(); } glow(c, x, base - 134 * k, 46 * k, 0xffa040, 0.7);
    c.fillStyle = rgba(P.woodDeep); blob(c, x, base - 136 * k, 6 * k, 6 * k);
    poly(c, [x - w * 0.55, base - 172 * k, x, base - 288 * k, x + w * 0.55, base - 172 * k], hgrad(c, x - w / 2, x + w / 2, mix(0x2f8a72, 0x140a30, 0.6), 0x2f8a72, mix(0x2f8a72, 0xffe0a0, 0.45))); c.strokeStyle = rgba(P.snowLit, 0.7); c.lineWidth = 2 * k; for (const d of [-0.25, 0.2]) { c.beginPath(); c.moveTo(x + d * w, base - 173 * k); c.lineTo(x, base - 284 * k); c.stroke(); }
    onion(c, x, base - 284 * k, 13 * k, G);
  };
  roofs(); const cx = at.cathedral ?? width * 0.3, tx = at.tower ?? width * 0.74; for (const q of at.chapels ?? []) { drum(q, 34, base - 40, 70, 26, r() < 0.5 ? G : 0x8a3a5a, { stripe: r() < 0.5 ? 0xf4d890 : undefined }); wall(q, 74, base - 60, base); }
  if (cx > -200) cathedral(cx, H0 / 330); if (tx > -200) tower(tx, H0 / 320); roofs2(c, P, r, width, base, H0, slit);
}
function roofs2(c: Ctx, P: FairPalette, r: Rng, width: number, base: number, H0: number, slit: (x: number, y: number, w: number, h: number) => void): void {
  for (let x = -30; x < width + 20;) { const w = 50 + r() * 70, h = H0 * (0.07 + r() * 0.1); rect(c, x, base - h, w, h + 40, mix(P.snowDeep, P.dark, 0.25)); poly(c, [x - 5, base - h + 1, x + w * 0.2, base - h - 13, x + w * 0.8, base - h - 13, x + w + 5, base - h + 1], mix(P.snow, P.snowShade, 0.45)); for (let q = 0; q < 4; q++) if (r() < 0.7) slit(x + 8 + r() * (w - 16), base - h * (0.25 + r() * 0.4), 5, 8); x += w; }
}

/** Street lamp: twisted iron, two lanterns, a fir garland. (x, y) = foot. Lantern centres: LAMP. */
export const LAMP = [{ x: -34, y: -226 }, { x: 34, y: -226 }] as const;
export function paintLamp(c: Ctx, P: FairPalette, x: number, y: number, s = 1, seed = 1): void {
  const r = rnd(seed); c.save(); c.translate(x, y); c.scale(s, s); c.lineCap = 'round';
  const I = P.iron, L = mix(P.iron, 0xffb060, 0.45); c.fillStyle = hgrad(c, -13, 13, I, mix(I, P.snow, 0.25), L); c.beginPath(); c.moveTo(-15, 0); c.quadraticCurveTo(-12, -22, -6, -30); c.lineTo(6, -30); c.quadraticCurveTo(12, -22, 15, 0); c.fill(); taper(c, [0, -26, 0, -258], 10, 6); c.fillStyle = rgba(L); taper(c, [2.6, -30, 2, -256], 2.4, 1.4);
  for (const d of [-1, 1]) { c.strokeStyle = rgba(I); c.lineWidth = 4.5; c.beginPath(); c.moveTo(0, -205); c.bezierCurveTo(d * 14, -240, d * 38, -272, d * 34, -252); c.stroke(); c.lineWidth = 2.5; c.beginPath(); c.arc(d * 13, -232, 8, 0, 7); c.stroke(); }
  for (const q of LAMP) { glow(c, q.x, q.y, 66, 0xffa040, 0.9); poly(c, [q.x - 11, q.y - 14, q.x + 11, q.y - 14, q.x + 8, q.y + 14, q.x - 8, q.y + 14], vgrad(c, q.y - 14, q.y + 14, 0xffc860, 0xfffbe0, 0xffb040)); c.fillStyle = rgba(I); c.fillRect(q.x - 1, q.y - 14, 2, 28); poly(c, [q.x - 14, q.y - 13, q.x, q.y - 27, q.x + 14, q.y - 13], I); c.fillRect(q.x - 9, q.y + 13, 18, 4); snowLoad(c, r, P, [[q.x - 12, q.y - 15], [q.x, q.y - 25], [q.x + 12, q.y - 15]], () => 9); }
  c.fillStyle = rgba(P.gold); blob(c, 0, -262, 6, 6); snowLoad(c, r, P, [[-8, -262], [8, -262]], () => 9);
  // fir garland and a bow
  for (let i = 0; i < 90; i++) { const k = r(), a = k * Math.PI * 5; c.strokeStyle = rgba(mix(P.needle, P.needleLit, r())); c.lineWidth = 2; const px = Math.sin(a) * 7, py = -50 - k * 130, q = r() * 6.3; c.beginPath(); c.moveTo(px, py); c.lineTo(px + Math.cos(q) * 8, py + Math.sin(q) * 7); c.stroke(); }
  for (let i = 0; i < 9; i++) { const k = i / 8, a = k * Math.PI * 5; bulb(c, Math.sin(a) * 9, -50 - k * 130, 2.6, P.bulbs[i % 8]); }
  c.fillStyle = rgba(P.red); blob(c, -10, -190, 10, 6, 0.4); blob(c, 10, -190, 10, 6, -0.4); taper(c, [-2, -188, -8, -166], 5, 8); taper(c, [2, -188, 9, -168], 5, 8); c.fillStyle = rgba(mix(P.red, 0xffffff, 0.35)); blob(c, 0, -190, 4, 4);
  c.restore();
}
