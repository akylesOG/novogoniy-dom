/**
 * Ice-treasure art — baked ONCE at 1× (keys prefixed 'icetreasure.' are freed on exit by main.ts hygiene).
 *   scene: dusk sky, firs, snowy bank framing the ice patch
 *   ice / frost / snow: the patch layers (deep teal ice with depth sheets, cracks, bubbles, gloss; frost ferns; snow drifts)
 *   item.* / blur.*: the frozen things (sharp + blurred copy), brush, hammer
 */
import { canvasTex, circ, css, ell, fir, rngFrom, type Ctx } from '../../scenes/map/canvas';

export type Item = 'coin' | 'mitten' | 'car' | 'ornament' | 'bubble' | 'leaf' | 'fish' | 'key' | 'cookie' | 'amber';
export const ITEMS: Item[] = ['coin', 'mitten', 'car', 'ornament', 'bubble', 'leaf', 'fish', 'key', 'cookie', 'amber'];
/** base weight; `rare` items get heavier with replays (timesDone) */
export const WEIGHT: Record<Item, { w: number; rare: number }> = {
  coin: { w: 30, rare: 0 }, leaf: { w: 28, rare: 0 }, bubble: { w: 28, rare: 0 }, mitten: { w: 24, rare: 0.2 },
  car: { w: 12, rare: 0.8 }, ornament: { w: 12, rare: 0.8 }, fish: { w: 10, rare: 0.8 }, key: { w: 9, rare: 0.8 },
  cookie: { w: 9, rare: 0.8 }, amber: { w: 0.5, rare: 0.2 },
};
export const PW = 600, PH = 560, IS = 128;
export const itemKey = (i: Item) => `icetreasure.item.${i}`;
export const blurKey = (i: Item) => `icetreasure.blur.${i}`;
export const sceneKey = (H: number) => `icetreasure.scene.${H}`;
export const KEYS = { ice: 'icetreasure.ice', frost: 'icetreasure.frost', snow: 'icetreasure.snow', brush: 'icetreasure.brush', hammer: 'icetreasure.hammer', flake: 'icetreasure.flake' };

function rrPath(c: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
function grad(c: Ctx, x0: number, y0: number, x1: number, y1: number, stops: [number, string][]): CanvasGradient {
  const g = c.createLinearGradient(x0, y0, x1, y1); stops.forEach(([o, col]) => g.addColorStop(o, col)); return g;
}
function crack(c: Ctx, rnd: () => number, x: number, y: number, a: number, len: number, w: number, depth: number): void {
  const pts: [number, number][] = [[x, y]];
  const n = 5 + Math.floor(rnd() * 3);
  let cx = x, cy = y;
  for (let i = 0; i < n; i++) { a += (rnd() - 0.5) * 0.9; cx += Math.cos(a) * len / n; cy += Math.sin(a) * len / n; pts.push([cx, cy]); }
  const stroke = (dx: number, dy: number, col: string, lw: number) => {
    c.strokeStyle = col; c.lineWidth = lw; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath();
    pts.forEach(([px, py], i) => (i ? c.lineTo(px + dx, py + dy) : c.moveTo(px + dx, py + dy))); c.stroke();
  };
  stroke(1.5, 2, 'rgba(8,36,70,0.45)', w + 1); stroke(0, 0, 'rgba(235,250,255,0.7)', w);
  if (depth > 0) for (let i = 1; i < pts.length - 1; i++) if (rnd() < 0.5) crack(c, rnd, pts[i][0], pts[i][1], a + (rnd() < 0.5 ? 1 : -1) * (0.6 + rnd() * 0.6), len * 0.5, w * 0.7, depth - 1);
}

// ── items (drawn at 128×128, centre 64,64) ──────────────────────────────────────────────────────
const DRAW: Record<Item, (c: Ctx) => void> = {
  coin(c) {
    circ(c, 64, 66, 40, 0x8a5a14); circ(c, 64, 62, 40, 0xf2b838); circ(c, 64, 62, 31, 0xffd966);
    c.strokeStyle = css(0xb77a1c); c.lineWidth = 3; c.beginPath(); c.arc(64, 62, 31, 0, 7); c.stroke();
    c.fillStyle = css(0xb77a1c); c.font = 'bold 40px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('5', 64, 64);
    ell(c, 50, 44, 14, 6, 0xfff4c0, 0.8, -0.6);
  },
  mitten(c) {
    c.fillStyle = css(0xd7262e); c.beginPath(); c.moveTo(38, 112); c.bezierCurveTo(26, 80, 30, 46, 50, 30); c.bezierCurveTo(64, 20, 84, 26, 88, 48);
    c.bezierCurveTo(92, 62, 92, 80, 90, 112); c.closePath(); c.fill();
    ell(c, 38, 66, 11, 20, 0xe83a40, 1, 0.5); // thumb
    c.fillStyle = css(0xf4f7fb); c.fillRect(34, 98, 60, 18);
    c.fillStyle = css(0xd7262e); for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(42 + i * 14, 98); c.lineTo(49 + i * 14, 107); c.lineTo(42 + i * 14, 116); c.lineTo(35 + i * 14, 107); c.fill(); }
    ell(c, 66, 46, 8, 16, 0xff8a86, 0.6, 0.2);
  },
  car(c) {
    c.fillStyle = css(0x2e7bd0); c.beginPath(); c.moveTo(14, 82); c.lineTo(14, 66); c.lineTo(34, 62); c.lineTo(46, 40); c.lineTo(86, 40); c.lineTo(100, 62); c.lineTo(116, 68); c.lineTo(116, 82); c.closePath(); c.fill();
    c.fillStyle = css(0xcfeaff); c.beginPath(); c.moveTo(42, 60); c.lineTo(51, 46); c.lineTo(63, 46); c.lineTo(63, 60); c.fill(); c.beginPath(); c.moveTo(68, 60); c.lineTo(68, 46); c.lineTo(83, 46); c.lineTo(93, 60); c.fill();
    ell(c, 60, 70, 40, 3, 0xffffff, 0.45);
    circ(c, 38, 86, 15, 0x1d2333); circ(c, 38, 86, 7, 0xd0d6e2); circ(c, 94, 86, 15, 0x1d2333); circ(c, 94, 86, 7, 0xd0d6e2);
    circ(c, 112, 72, 4, 0xffe27a);
  },
  ornament(c) {
    c.fillStyle = css(0x888fa8); c.fillRect(56, 14, 16, 12); c.strokeStyle = css(0xd9c26a); c.lineWidth = 3; c.beginPath(); c.arc(64, 14, 7, 3.4, 6.1); c.stroke();
    const g = c.createRadialGradient(52, 56, 6, 64, 68, 42); g.addColorStop(0, '#ff9ab5'); g.addColorStop(0.55, '#c9267d'); g.addColorStop(1, '#6a1b7a');
    c.fillStyle = g; c.beginPath(); c.arc(64, 70, 40, 0, 7); c.fill();
    c.strokeStyle = css(0xffe9a8, 0.9); c.lineWidth = 5; c.beginPath(); c.arc(64, 70, 30, 0.3, 2.8); c.stroke();
    for (let i = 0; i < 5; i++) circ(c, 40 + i * 12, 78 + (i % 2) * 8, 3.2, 0xffe9a8, 0.9);
    ell(c, 48, 50, 10, 6, 0xffffff, 0.75, -0.7);
  },
  bubble(c) {
    const g = c.createRadialGradient(56, 54, 4, 64, 64, 46); g.addColorStop(0, 'rgba(255,255,255,0.05)'); g.addColorStop(0.8, 'rgba(180,230,255,0.25)'); g.addColorStop(1, 'rgba(255,255,255,0.8)');
    c.fillStyle = g; c.beginPath(); c.arc(64, 64, 42, 0, 7); c.fill();
    c.strokeStyle = 'rgba(235,250,255,0.95)'; c.lineWidth = 4; c.beginPath(); c.arc(64, 64, 41, 0, 7); c.stroke();
    ell(c, 48, 46, 12, 7, 0xffffff, 0.9, -0.7); circ(c, 82, 84, 5, 0xffffff, 0.7);
    for (const [x, y, r] of [[96, 34, 8], [104, 18, 5]]) { c.strokeStyle = 'rgba(235,250,255,0.9)'; c.lineWidth = 3; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); }
  },
  leaf(c) {
    c.fillStyle = css(0xd9641a); c.beginPath(); c.moveTo(64, 112); c.bezierCurveTo(10, 90, 10, 40, 64, 14); c.bezierCurveTo(118, 40, 118, 90, 64, 112); c.fill();
    c.fillStyle = css(0xf2a02a, 0.8); c.beginPath(); c.moveTo(64, 100); c.bezierCurveTo(30, 84, 30, 50, 64, 30); c.bezierCurveTo(90, 50, 90, 84, 64, 100); c.fill();
    c.strokeStyle = css(0x7a3410); c.lineWidth = 3.5; c.beginPath(); c.moveTo(64, 120); c.lineTo(64, 26); c.stroke();
    c.lineWidth = 2.5; for (let i = 0; i < 4; i++) { const y = 94 - i * 17; c.beginPath(); c.moveTo(64, y); c.lineTo(40, y - 14); c.moveTo(64, y); c.lineTo(88, y - 14); c.stroke(); }
  },
  fish(c) {
    // a "fish" shape in clear air: a bubble pocket in a fish silhouette
    c.fillStyle = 'rgba(190,235,255,0.5)'; c.beginPath(); c.moveTo(18, 64); c.bezierCurveTo(36, 28, 78, 28, 96, 58); c.lineTo(116, 36); c.lineTo(116, 92); c.lineTo(96, 70); c.bezierCurveTo(78, 100, 36, 100, 18, 64); c.fill();
    c.strokeStyle = 'rgba(240,252,255,0.95)'; c.lineWidth = 4; c.stroke();
    ell(c, 56, 48, 22, 6, 0xffffff, 0.7, -0.15); circ(c, 38, 58, 5, 0x1d4a70, 0.9);
    c.strokeStyle = 'rgba(240,252,255,0.8)'; c.lineWidth = 2.5; for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(64 + i * 10, 64, 14, -1, 1); c.stroke(); }
  },
  key(c) {
    c.fillStyle = css(0xe0a92c); c.strokeStyle = css(0x8a5a14); c.lineWidth = 3;
    c.beginPath(); c.arc(36, 64, 24, 0, 7); c.arc(36, 64, 11, 0, 7, true); c.fill('evenodd'); c.stroke();
    c.fillRect(58, 58, 54, 12); c.fillRect(92, 70, 10, 18); c.fillRect(106, 70, 8, 12);
    ell(c, 30, 50, 10, 4, 0xfff0b0, 0.8, -0.6); c.fillStyle = css(0xfff0b0, 0.6); c.fillRect(60, 59, 50, 3);
  },
  cookie(c) {
    const pts: number[][] = [];
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 24 : 52; pts.push([64 + Math.cos(a) * r, 66 + Math.sin(a) * r]); }
    c.lineJoin = 'round'; c.fillStyle = css(0xb87430); c.strokeStyle = css(0xb87430); c.lineWidth = 12;
    c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = css(0xe8a860); c.lineWidth = 3; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(64 + (x - 64) * 0.86, 66 + (y - 66) * 0.86) : c.moveTo(64 + (x - 64) * 0.86, 66 + (y - 66) * 0.86))); c.closePath(); c.fill();
    for (let i = 0; i < 7; i++) circ(c, 64 + Math.cos(i * 0.9) * 24, 66 + Math.sin(i * 0.9) * 22, 3.5, 0xffffff, 0.95);
    circ(c, 64, 66, 6, 0xd7262e);
  },
  amber(c) {
    c.strokeStyle = css(0x8a6a2a); c.lineWidth = 4; c.beginPath(); c.arc(64, 26, 18, 3.4, 6); c.stroke();
    const g = c.createRadialGradient(54, 62, 6, 64, 72, 48); g.addColorStop(0, '#ffe08a'); g.addColorStop(0.5, '#f0a020'); g.addColorStop(1, '#a8520e');
    c.fillStyle = g; c.beginPath(); c.moveTo(64, 36); c.bezierCurveTo(100, 40, 112, 86, 90, 108); c.bezierCurveTo(74, 122, 44, 120, 32, 100); c.bezierCurveTo(16, 76, 30, 38, 64, 36); c.fill();
    c.fillStyle = css(0x5a2c0a, 0.85); c.beginPath(); c.ellipse(64, 78, 5, 3, 0.4, 0, 7); c.fill();
    for (let i = -1; i <= 1; i += 2) { c.strokeStyle = css(0x5a2c0a, 0.8); c.lineWidth = 1.6; c.beginPath(); c.moveTo(64, 78); c.lineTo(64 + i * 14, 70); c.moveTo(64, 78); c.lineTo(64 + i * 12, 88); c.stroke(); }
    ell(c, 48, 56, 11, 6, 0xfff6c8, 0.85, -0.8);
  },
};

export function bakeItems(scene: Phaser.Scene): void {
  for (const it of ITEMS) {
    canvasTex(scene, itemKey(it), IS, IS, (c) => { c.save(); DRAW[it](c); c.restore(); });
    // blurry copy: the same picture, soft and milky (seen through frost)
    canvasTex(scene, blurKey(it), IS, IS, (c) => {
      const src = scene.textures.get(itemKey(it)).getSourceImage() as HTMLCanvasElement;
      c.filter = 'blur(7px)'; c.drawImage(src, 0, 0); c.drawImage(src, 0, 0); c.filter = 'none';
      c.globalCompositeOperation = 'source-atop'; c.fillStyle = 'rgba(190,225,245,0.35)'; c.fillRect(0, 0, IS, IS);
    });
  }
  canvasTex(scene, KEYS.brush, 128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.55, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, 128, 128);
  });
  canvasTex(scene, KEYS.flake, 16, 16, (c) => { circ(c, 8, 8, 6, 0xffffff, 0.95); circ(c, 8, 8, 8, 0xdcecff, 0.3); });
  canvasTex(scene, KEYS.hammer, 150, 190, (c) => {
    c.fillStyle = css(0x8a5a2c); c.beginPath(); c.roundRect(64, 56, 22, 124, 8); c.fill();
    c.fillStyle = css(0xc08a50, 0.8); c.fillRect(67, 60, 5, 116);
    c.fillStyle = css(0x4d5a78); c.beginPath(); c.roundRect(14, 14, 122, 56, 14); c.fill();
    c.fillStyle = css(0x8a9ac0); c.beginPath(); c.roundRect(14, 14, 122, 20, 12); c.fill();
    c.fillStyle = css(0x222a42); c.fillRect(118, 20, 18, 44);
    ell(c, 40, 24, 16, 4, 0xffffff, 0.7);
  });
}

export function bakePatch(scene: Phaser.Scene): void {
  canvasTex(scene, KEYS.ice, PW, PH, (c) => {
    const rnd = rngFrom('ice');
    c.save(); rrPath(c, 0, 0, PW, PH, 46); c.clip();
    c.fillStyle = grad(c, 0, 0, PW * 0.3, PH, [[0, '#4aa6b6'], [0.35, '#2a8aa6'], [0.7, '#1a5f8a'], [1, '#123e68']]); c.fillRect(0, 0, PW, PH);
    // depth sheets: translucent layers at different "depths", each a bit lighter and offset
    for (let k = 0; k < 6; k++) {
      c.fillStyle = css(k % 2 ? 0x9de0ee : 0x2e87b0, 0.1 + k * 0.012);
      c.beginPath(); const y0 = 40 + k * 82; c.moveTo(-10, y0);
      for (let x = 0; x <= PW + 40; x += 60) c.lineTo(x, y0 + (rnd() - 0.4) * 50);
      c.lineTo(PW + 10, y0 + 120 + rnd() * 40); c.lineTo(-10, y0 + 130); c.closePath(); c.fill();
    }
    // dusk light: warm peach spill near the top-left, cool deep towards the bottom
    const w = c.createRadialGradient(130, 40, 10, 130, 40, 380); w.addColorStop(0, 'rgba(255,196,150,0.42)'); w.addColorStop(1, 'rgba(255,196,150,0)');
    c.fillStyle = w; c.fillRect(0, 0, PW, PH);
    // internal cracks
    for (let i = 0; i < 7; i++) crack(c, rnd, rnd() * PW, rnd() * PH, rnd() * 6.28, 130 + rnd() * 160, 2.2, 2);
    // bubbles: chains + singles
    for (let i = 0; i < 46; i++) {
      const x = rnd() * PW, y = rnd() * PH, r = 2 + rnd() * rnd() * 11;
      c.strokeStyle = 'rgba(225,248,255,0.55)'; c.lineWidth = 1.5; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke();
      c.fillStyle = 'rgba(190,235,250,0.14)'; c.fill();
      ell(c, x - r * 0.35, y - r * 0.4, r * 0.3, r * 0.18, 0xffffff, 0.8, -0.6);
    }
    // glossy reflections
    c.fillStyle = grad(c, 0, 0, PW, PH * 0.6, [[0, 'rgba(255,255,255,0)'], [0.4, 'rgba(255,255,255,0.22)'], [0.5, 'rgba(255,255,255,0.05)'], [0.62, 'rgba(255,255,255,0.18)'], [1, 'rgba(255,255,255,0)']]);
    c.beginPath(); c.moveTo(0, 0); c.lineTo(PW * 0.75, 0); c.lineTo(0, PH * 0.8); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 3; c.beginPath(); c.moveTo(PW * 0.62, 0); c.lineTo(PW * 0.1, PH * 0.62); c.stroke();
    // vignette-ish deep edge + lit rim
    const e = c.createRadialGradient(PW / 2, PH / 2, PH * 0.3, PW / 2, PH / 2, PH * 0.85); e.addColorStop(0, 'rgba(8,30,60,0)'); e.addColorStop(1, 'rgba(8,30,60,0.5)');
    c.fillStyle = e; c.fillRect(0, 0, PW, PH);
    c.restore();
    c.strokeStyle = 'rgba(220,248,255,0.8)'; c.lineWidth = 4; rrPath(c, 2, 2, PW - 4, PH - 4, 44); c.stroke();
  });
  canvasTex(scene, KEYS.frost, PW, PH, (c) => {
    const rnd = rngFrom('frost');
    c.save(); rrPath(c, 0, 0, PW, PH, 46); c.clip();
    c.fillStyle = grad(c, 0, 0, PW, PH, [[0, 'rgba(226,240,252,0.9)'], [0.5, 'rgba(200,224,244,0.88)'], [1, 'rgba(176,206,236,0.9)']]); c.fillRect(0, 0, PW, PH);
    for (let i = 0; i < 1400; i++) circ(c, rnd() * PW, rnd() * PH, 0.6 + rnd() * 1.8, 0xffffff, 0.2 + rnd() * 0.5);
    // frost ferns
    c.lineCap = 'round';
    for (let i = 0; i < 38; i++) {
      const x = rnd() * PW, y = rnd() * PH, a = rnd() * 6.28, L = 40 + rnd() * 70;
      c.strokeStyle = 'rgba(255,255,255,0.75)'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); c.stroke();
      for (let k = 1; k < 6; k++) for (const s of [-1, 1]) {
        const px = x + Math.cos(a) * L * k / 6, py = y + Math.sin(a) * L * k / 6, b = a + s * 0.9, l2 = L * 0.28 * (1 - k / 7);
        c.beginPath(); c.moveTo(px, py); c.lineTo(px + Math.cos(b) * l2, py + Math.sin(b) * l2); c.stroke();
      }
    }
    for (let i = 0; i < 14; i++) { const x = rnd() * PW, y = rnd() * PH; const g = c.createRadialGradient(x, y, 0, x, y, 60); g.addColorStop(0, 'rgba(255,255,255,0.4)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(x - 60, y - 60, 120, 120); }
    c.restore();
  });
  canvasTex(scene, KEYS.snow, PW, PH, (c) => {
    const rnd = rngFrom('snowp');
    c.save(); rrPath(c, 0, 0, PW, PH, 46); c.clip();
    c.fillStyle = grad(c, 0, 0, 0, PH, [[0, '#f4f8ff'], [0.55, '#dfe9fa'], [1, '#bccbea']]); c.fillRect(0, 0, PW, PH);
    for (let i = 0; i < 70; i++) { // mounds: lit top-left, blue shade bottom-right
      const x = rnd() * PW, y = rnd() * PH, rx = 30 + rnd() * 60, ry = 14 + rnd() * 26;
      ell(c, x + 4, y + 7, rx, ry, 0x8fa4d6, 0.3); ell(c, x, y, rx, ry, 0xf6faff, 0.9); ell(c, x - rx * 0.2, y - ry * 0.3, rx * 0.6, ry * 0.45, 0xffffff, 0.8);
    }
    for (let i = 0; i < 500; i++) circ(c, rnd() * PW, rnd() * PH, 0.6 + rnd() * 1.4, rnd() < 0.5 ? 0xffffff : 0xa4b8e0, 0.5);
    const w = c.createRadialGradient(130, 30, 10, 130, 30, 340); w.addColorStop(0, 'rgba(255,214,170,0.35)'); w.addColorStop(1, 'rgba(255,214,170,0)'); c.fillStyle = w; c.fillRect(0, 0, PW, PH);
    c.restore();
  });
}

export function bakeScene(scene: Phaser.Scene, H: number): void {
  canvasTex(scene, sceneKey(H), 720, H, (c) => {
    const rnd = rngFrom('icet' + H), hz = Math.round(H * 0.3);
    c.fillStyle = grad(c, 0, 0, 0, hz + 40, [[0, '#1b2260'], [0.45, '#5a4a8e'], [0.82, '#d98a7e'], [1, '#ffc58a']]); c.fillRect(0, 0, 720, hz + 60);
    for (let i = 0; i < 50; i++) circ(c, rnd() * 720, rnd() * (hz - 60), 0.8 + rnd() * 1.4, 0xfff3d6, 0.3 + rnd() * 0.5);
    c.fillStyle = css(0x4b4c86); c.beginPath(); c.moveTo(0, hz); c.bezierCurveTo(160, hz - 70, 300, hz - 10, 430, hz - 55); c.bezierCurveTo(560, hz - 90, 650, hz - 20, 720, hz - 50); c.lineTo(720, hz + 60); c.lineTo(0, hz + 60); c.fill();
    for (let i = 0; i < 12; i++) fir(c, 16 + i * 62 + rnd() * 20, hz - 6 + rnd() * 16, 0.55 + rnd() * 0.3, true);
    c.fillStyle = grad(c, 0, hz, 0, H, [[0, '#cddaf2'], [0.3, '#a9bde4'], [1, '#6f86c0']]); c.fillRect(0, hz + 10, 720, H - hz);
    for (let i = 0; i < 40; i++) ell(c, rnd() * 720, hz + 20 + rnd() * (H - hz), 40 + rnd() * 70, 8 + rnd() * 12, rnd() < 0.5 ? 0xf2f6ff : 0x8ea4d8, 0.35);
  });
}
