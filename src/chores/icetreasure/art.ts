/**
 * Ice-treasure art — baked ONCE at 1× (keys prefixed 'icetreasure.' are freed on exit by main.ts hygiene).
 *   pond / lm.* / thin / clear / fisher …: the top-down pond and what stands on it
 *   ice / frost / snow / chunk.*: the dig close-up (deep teal ice, frost ferns, snow drifts, ice blocks to chip off)
 *   item.* / blur.*: the frozen things (sharp + blurred copy), tools, map parchment, display shelf
 */
import { birch, canvasTex, circ, css, ell, fir, line, poly, PROP_FINISH, rngFrom, rr, type Ctx } from '../../scenes/map/canvas';
import { CX, CY, edge, ITEMS, WH, WW, type Item } from './data';


export const PW = 520, PH = 520, IS = 128;
export const itemKey = (i: Item) => `icetreasure.item.${i}`;
export const blurKey = (i: Item) => `icetreasure.blur.${i}`;
const K = (k: string) => `icetreasure.${k}`;
export const KEYS = {
  ice: K('ice'), frost: K('frost'), snow: K('snow'), brush: K('brush'), hammer: K('hammer'), flake: K('flake'), chisel: K('chisel'), pick: K('pick'),
  pond: K('pond'), thin: K('thin'), cracks: K('cracks'), clear: K('clear'), fisher: K('fisher'), ring: K('ring'), hole: K('hole'), flag: K('flag'),
  lens: K('lens'), lensFrost: K('lensfrost'), paper: K('paper'), shelf: K('shelf'), dmg: K('dmg'),
};
export const lmKey = (l: string) => K('lm.' + l);
export const lifeKey = (n: number) => K('life.' + n);
export const chunkKey = (ring: 'in' | 'out', cracked: boolean) => K(`chunk.${ring}.${cracked ? 1 : 0}`);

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

function coinArt(c: Ctx, r: number, d: number, m: number, l: number, txt: string, fs: number): void {
  circ(c, 64, 67, r, d); circ(c, 64, 62, r, m); circ(c, 64, 62, r - 8, l);
  c.strokeStyle = css(d); c.lineWidth = 2.5; c.beginPath(); c.arc(64, 62, r - 8, 0, 7); c.stroke();
  c.fillStyle = css(d); c.font = `bold ${fs}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, 64, 64);
  ell(c, 50, 62 - r * 0.6, 12, 4, 0xffffff, 0.8, -0.5);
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
  soldier(c) {
    rr(c, 44, 112, 40, 9, 3, 0x3c5a48);
    rr(c, 50, 84, 12, 30, 3, 0x22305a); rr(c, 66, 84, 12, 30, 3, 0x22305a);
    rr(c, 44, 50, 40, 40, 8, 0xc9303a); rr(c, 34, 54, 13, 32, 6, 0xb02430); rr(c, 81, 54, 13, 32, 6, 0xb02430);
    line(c, [48, 54, 80, 84], 0xfff4dc, 5); line(c, [80, 54, 48, 84], 0xfff4dc, 5); circ(c, 64, 69, 4, 0xf2c14e);
    circ(c, 64, 40, 13, 0xf6cfae); circ(c, 59, 40, 2, 0x1d2333); circ(c, 69, 40, 2, 0x1d2333); line(c, [58, 46, 70, 46], 0x5e3b27, 2.5);
    rr(c, 49, 8, 30, 26, 6, 0x1d2f58); rr(c, 47, 30, 34, 6, 3, 0x141f3e); circ(c, 64, 20, 5, 0xf2c14e);
    line(c, [98, 106, 98, 26], 0x8a5a3c, 5); line(c, [98, 28, 98, 12], 0xc8d2e4, 3.5);
  },
  horse(c) {
    c.strokeStyle = css(0xa8482c); c.lineWidth = 9; c.lineCap = 'round'; c.beginPath(); c.arc(62, 26, 88, 0.95, 2.2); c.stroke();
    for (const x of [38, 52, 78, 90]) rr(c, x, 74, 9, 34, 4, 0xb8763e);
    ell(c, 66, 66, 34, 20, 0xd79a58);
    poly(c, [84, 62, 88, 28, 100, 16, 122, 34, 116, 44, 104, 42, 100, 70], 0xd79a58);
    poly(c, [82, 58, 84, 26, 98, 10, 98, 24, 92, 60], 0x7a3a22); circ(c, 104, 29, 3, 0x1d2333);
    line(c, [34, 58, 20, 66, 18, 84], 0x7a3a22, 8);
    poly(c, [50, 46, 78, 46, 80, 68, 50, 68], 0xd8434e); for (let i = 0; i < 3; i++) circ(c, 56 + i * 9, 57, 3, 0xffe27a);
  },
  dime(c) { coinArt(c, 34, 0x5e6a80, 0xc3ccda, 0xe6ecf4, '1961', 21); },
  ruble(c) { coinArt(c, 45, 0x4e586e, 0xaab6c8, 0xdfe7f1, '1898', 29); },
  feather(c) {
    c.fillStyle = css(0x4f86c6); c.beginPath(); c.moveTo(28, 106); c.bezierCurveTo(26, 60, 60, 20, 106, 14); c.bezierCurveTo(108, 60, 80, 100, 28, 106); c.fill();
    c.fillStyle = css(0xcfe4f6); c.beginPath(); c.moveTo(30, 104); c.bezierCurveTo(40, 66, 66, 34, 104, 16); c.bezierCurveTo(72, 28, 28, 56, 30, 104); c.fill();
    for (let i = 0; i < 5; i++) line(c, [48 + i * 11, 92 - i * 13, 66 + i * 8, 84 - i * 12], 0x24406e, 4, 0.75);
    line(c, [16, 118, 40, 88, 104, 16], 0xfdf6e6, 3.5);
  },
  cone(c) {
    ell(c, 64, 70, 32, 44, 0x6b3f24);
    for (let r = 0; r < 6; r++) for (let i = -2; i <= 2; i++) {
      const y = 34 + r * 15, w = Math.sqrt(Math.max(0, 1 - ((y - 70) / 46) ** 2)) * 30, x = 64 + (i + (r % 2) * 0.5 - 0.25) * 14;
      if (Math.abs(x - 64) < w) { ell(c, x, y + 3, 10, 8, 0x4a2a18); ell(c, x, y, 9, 7, 0xa8703e); ell(c, x, y - 3, 6, 2.6, 0xf4f7fb, 0.85); }
    }
    line(c, [64, 28, 62, 14], 0x5e3b27, 6);
  },
  skate(c) {
    poly(c, [12, 104, 108, 104, 118, 94, 122, 98, 112, 112, 12, 112], 0xdfe8f4); line(c, [14, 105, 108, 105], 0xffffff, 2.5);
    rr(c, 28, 84, 10, 22, 2, 0x8a94a8); rr(c, 80, 84, 10, 22, 2, 0x8a94a8);
    poly(c, [24, 86, 24, 26, 60, 26, 64, 54, 98, 62, 106, 86], 0x7a4a30); rr(c, 20, 18, 44, 14, 6, 0xf4e6cc);
    for (let i = 0; i < 4; i++) line(c, [54, 38 + i * 8, 72, 34 + i * 9], 0xfff8ec, 3.5);
    rr(c, 22, 80, 86, 8, 3, 0x4a2a1c);
  },
  musicbox(c) {
    poly(c, [22, 60, 30, 18, 98, 18, 106, 60], 0x7a2440); poly(c, [32, 56, 38, 26, 90, 26, 96, 56], 0x3a5fa8);
    for (const [x, y] of [[46, 36], [60, 46], [80, 34], [88, 48]]) circ(c, x, y, 2, 0xfff3b8);
    rr(c, 16, 58, 96, 52, 9, 0x9c2f4e); rr(c, 16, 58, 96, 10, 5, 0xf2c14e); rr(c, 22, 106, 14, 9, 3, 0xd8a030); rr(c, 92, 106, 14, 9, 3, 0xd8a030);
    c.strokeStyle = css(0xf2c14e); c.lineWidth = 3; c.beginPath(); c.arc(64, 88, 13, 0, 7); c.stroke(); circ(c, 64, 88, 6, 0xffe9a8);
    line(c, [112, 84, 122, 84, 122, 72], 0xd8a030, 4); circ(c, 122, 70, 4.5, 0xfff0c0);
    poly(c, [56, 58, 64, 36, 72, 58], 0xfff4f0); circ(c, 64, 31, 5.5, 0xf6cfae); line(c, [58, 40, 64, 24, 70, 40], 0xf6cfae, 2.5); // dancer
  },
};

const GLASSY: Item[] = ['bubble', 'fish'];

export function bakeItems(scene: Phaser.Scene): void {
  for (const it of ITEMS) {
    canvasTex(scene, itemKey(it), IS, IS, (c) => { c.save(); DRAW[it](c); c.restore(); }, 0, 0, GLASSY.includes(it) ? undefined : PROP_FINISH);
    // blurry copy: the same picture, soft and milky (seen through frost)
    canvasTex(scene, blurKey(it), IS, IS, (c) => {
      const src = scene.textures.get(itemKey(it)).getSourceImage() as HTMLCanvasElement;
      const tiny = document.createElement('canvas'); tiny.width = tiny.height = 14; // (Safari has no ctx.filter)
      const tc = tiny.getContext('2d')!; tc.imageSmoothingQuality = 'high'; tc.drawImage(src, 1, 1, 12, 12);
      c.imageSmoothingQuality = 'high'; c.drawImage(tiny, 0, 0, IS, IS); c.drawImage(tiny, 0, 0, IS, IS);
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


/** Ice block of the dig ring: a jagged sector pointing right; `ox` = distance from the ring centre to the texture's left edge. */
export const CHUNK = { in: { r0: 84, r1: 142, half: Math.PI / 8 }, out: { r0: 144, r1: 226, half: Math.PI / 6 } } as const;
export const chunkBox = (ring: 'in' | 'out') => { const k = CHUNK[ring], ox = k.r0 * Math.cos(k.half) - 4; return { ox, w: k.r1 - ox + 6, h: 2 * k.r1 * Math.sin(k.half) + 10 }; };

export function bakeDig(scene: Phaser.Scene): void {
  bakePatch(scene);
  for (const ring of ['in', 'out'] as const) for (const cracked of [false, true]) {
    const k = CHUNK[ring], b = chunkBox(ring);
    canvasTex(scene, chunkKey(ring, cracked), b.w, b.h, (c) => {
      const rnd = rngFrom('chunk' + ring);
      c.translate(-b.ox, b.h / 2);
      const pts: number[] = [], h = k.half - 0.025, n = 4;
      for (let i = 0; i <= n; i++) { const a = -h + (2 * h * i) / n, r = k.r1 - rnd() * 9; pts.push(Math.cos(a) * r, Math.sin(a) * r); }
      for (let i = n; i >= 0; i--) { const a = -h + (2 * h * i) / n, r = k.r0 + 2 + rnd() * 7; pts.push(Math.cos(a) * r, Math.sin(a) * r); }
      const thick = ring === 'out';
      poly(c, pts, thick ? 0x5aa2cc : 0x9fdcec, thick ? 0.95 : 0.88);
      const mid = (k.r0 + k.r1) / 2, facet: number[] = [];
      for (let i = 0; i < pts.length; i += 2) facet.push(mid + (pts[i] - mid) * 0.68, pts[i + 1] * 0.68 - 3);
      poly(c, facet, thick ? 0x8cc8e6 : 0xd2f4fb, 0.75);
      line(c, [...pts, pts[0], pts[1]], 0xf0fcff, 3, 0.85);
      for (let i = 0; i < 6; i++) circ(c, k.r0 + 12 + rnd() * (k.r1 - k.r0 - 24), (rnd() - 0.5) * 44, 1.5 + rnd() * 3, 0xffffff, 0.6);
      if (cracked) for (let i = 0; i < 3; i++) crack(c, rnd, mid, 0, i * 2.1 + 0.5, thick ? 44 : 30, 2.6, 1);
    });
  }
  canvasTex(scene, KEYS.dmg, 150, 150, (c) => { const r = rngFrom('dmg'); for (let i = 0; i < 4; i++) crack(c, r, 75, 75, i * 1.6 + 0.4, 54, 2.6, 1); });
  canvasTex(scene, KEYS.chisel, 60, 190, (c) => {
    rr(c, 18, 4, 24, 16, 6, 0x6f4329); rr(c, 19, 16, 22, 70, 8, 0xb77d52); rr(c, 20, 82, 20, 12, 3, 0xd8a030);
    poly(c, [22, 92, 38, 92, 40, 170, 30, 188, 20, 170], 0xb4c0d4); line(c, [26, 96, 25, 168], 0xffffff, 3, 0.8);
  }, 0, 0, PROP_FINISH);
  canvasTex(scene, KEYS.pick, 170, 200, (c) => {
    rr(c, 76, 34, 18, 160, 8, 0xa06a40); line(c, [81, 44, 81, 186], 0xe0b080, 3, 0.7);
    c.fillStyle = css(0x6d7c98); c.beginPath(); c.moveTo(4, 70); c.quadraticCurveTo(84, -20, 166, 70); c.quadraticCurveTo(84, 26, 4, 70); c.fill();
    rr(c, 68, 22, 34, 24, 6, 0x4d5a78);
  }, 0, 0, PROP_FINISH);
}

export function bakePond(scene: Phaser.Scene): void {
  canvasTex(scene, KEYS.pond, WW, WH, (c) => {
    const rnd = rngFrom('icepond');
    const shape = (out: number) => { c.beginPath(); for (let i = 0; i <= 180; i++) { const a = (i / 180) * Math.PI * 2, p = edge(a, out + Math.sin(a * 13) * 7 + Math.sin(a * 5 + 1) * 11); if (i) c.lineTo(p.x, p.y); else c.moveTo(p.x, p.y); } c.closePath(); };
    c.fillStyle = grad(c, 0, 0, WW * 0.4, WH, [[0, '#e6e8f8'], [0.4, '#c2d0ee'], [1, '#93a8da']]); c.fillRect(0, 0, WW, WH);
    for (let i = 0; i < 190; i++) { const x = rnd() * WW, y = rnd() * WH, w = 50 + rnd() * 110, h = 14 + rnd() * 24; ell(c, x + 8, y + 9, w, h, 0x6f86c6, 0.16); ell(c, x, y, w, h, 0xf6f8ff, 0.13); ell(c, x - 6, y - 4, w * 0.8, h * 0.72, 0xf6f8ff, 0.13); ell(c, x - 12, y - 7, w * 0.55, h * 0.45, 0xffffff, 0.15); }
    for (let i = 0; i < 40; i++) { const a = rnd() * 6.28; if (Math.sin(a) > 0.85) continue; const p = edge(a, 120 + rnd() * 130); fir(c, p.x, p.y, 1.1 + rnd() * 0.8, rnd() < 0.5); }
    // bank lip, then the ice
    shape(34); c.fillStyle = 'rgba(70,92,160,0.35)'; c.fill(); shape(24); c.fillStyle = '#f6f9ff'; c.fill(); shape(6); c.fillStyle = '#8fb0dc'; c.fill();
    c.save(); shape(0); c.clip();
    c.fillStyle = grad(c, 200, 200, 1200, 1800, [[0, '#a9d6e4'], [0.35, '#7fbcd6'], [0.7, '#5b9cc6'], [1, '#4a83b6']]); c.fillRect(0, 0, WW, WH);
    for (let i = 0; i < 60; i++) ell(c, rnd() * WW, rnd() * WH, 90 + rnd() * 190, 20 + rnd() * 50, rnd() < 0.55 ? 0xd6f0fa : 0x3f7fb4, 0.13, -0.3);
    const w = c.createRadialGradient(330, 330, 10, 330, 330, 760); w.addColorStop(0, 'rgba(255,206,160,0.5)'); w.addColorStop(1, 'rgba(255,206,160,0)'); c.fillStyle = w; c.fillRect(0, 0, WW, WH);
    for (let i = 0; i < 26; i++) { c.globalAlpha = 0.45; crack(c, rnd, 150 + rnd() * 1140, 260 + rnd() * 1440, rnd() * 6.28, 120 + rnd() * 190, 2, 1); } c.globalAlpha = 1;
    for (let i = 0; i < 34; i++) { const x = rnd() * WW, y = rnd() * WH; c.strokeStyle = 'rgba(255,255,255,0.4)'; c.lineWidth = 2; c.beginPath(); c.arc(x, y, 90 + rnd() * 160, rnd() * 6, rnd() * 6 + 0.7); c.stroke(); } // skate marks
    for (let i = 0; i < 46; i++) { const x = rnd() * WW, y = rnd() * WH, r = 26 + rnd() * 60; ell(c, x + 3, y + 5, r, r * 0.32, 0x4a78ae, 0.22, -0.15); ell(c, x, y, r, r * 0.3, 0xf7fbff, 0.3, -0.15); ell(c, x - 3, y - 2, r * 0.72, r * 0.2, 0xffffff, 0.45, -0.15); } // wind-blown snow
    c.lineJoin = 'round'; shape(0); c.strokeStyle = 'rgba(30,60,120,0.28)'; c.lineWidth = 46; c.stroke(); c.strokeStyle = 'rgba(245,252,255,0.8)'; c.lineWidth = 7; c.stroke();
    c.restore();
  });
  // props (origin bottom-centre)
  const prop = (k: string, w: number, h: number, draw: (c: Ctx) => void) => canvasTex(scene, lmKey(k), w, h, draw, 0, 0, PROP_FINISH);
  prop('birch', 170, 260, (c) => birch(c, 84, 250, 2.3));
  prop('fir', 170, 250, (c) => { fir(c, 85, 240, 2.3); for (const [x, y, f] of [[60, 196, 0xd8434e], [104, 184, 0xf2c14e], [84, 142, 0xd8434e], [96, 92, 0xf2c14e], [72, 100, 0x4f86c6]]) circ(c, x, y, 7, f); });
  prop('bench', 210, 130, (c) => {
    ell(c, 105, 118, 98, 10, 0x5a6fb0, 0.35); for (const x of [30, 168]) { rr(c, x, 40, 12, 76, 3, 0x3a4258); }
    for (let i = 0; i < 2; i++) rr(c, 12, 34 + i * 20, 186, 14, 5, 0xa86a3e); rr(c, 8, 78, 194, 17, 6, 0xb77d52);
    ell(c, 105, 34, 92, 8, 0xf6f9ff); ell(c, 100, 78, 88, 9, 0xf6f9ff);
  });
  prop('lantern', 110, 260, (c) => {
    ell(c, 55, 250, 40, 9, 0xf4f7ff); rr(c, 49, 76, 12, 172, 4, 0x2c3650); rr(c, 40, 226, 30, 20, 6, 0x2c3650);
    poly(c, [30, 30, 80, 30, 72, 80, 38, 80], 0xffc76b); poly(c, [42, 36, 68, 36, 64, 74, 46, 74], 0xfff0c0); line(c, [55, 30, 55, 80], 0x2c3650, 3);
    poly(c, [22, 32, 55, 6, 88, 32], 0x2c3650); rr(c, 34, 78, 42, 7, 3, 0x2c3650); ell(c, 55, 17, 24, 7, 0xf6f9ff);
  });
  prop('reeds', 200, 190, (c) => {
    const r = rngFrom('reeds');
    for (let i = 0; i < 17; i++) { const x = 30 + i * 8.6, t = (r() - 0.5) * 44, h = 90 + r() * 74; line(c, [x, 178, x + t * 0.4, 178 - h * 0.5, x + t, 178 - h], i % 2 ? 0xb48a4a : 0x93703a, 4); if (i % 3 !== 1) { line(c, [x + t, 178 - h + 6, x + t, 178 - h + 36], 0x6b3a22, 12); ell(c, x + t, 178 - h + 4, 6, 4, 0xf6f9ff); } }
    ell(c, 100, 178, 88, 11, 0xf2f6ff); ell(c, 90, 175, 60, 7, 0xffffff);
  });
  prop('boat', 260, 130, (c) => {
    ell(c, 130, 112, 120, 14, 0x3a6ca2, 0.45); poly(c, [8, 46, 252, 40, 214, 112, 48, 114], 0x9c4630); poly(c, [8, 46, 252, 40, 244, 56, 18, 62], 0xd8784a);
    line(c, [34, 78, 230, 74], 0x6e2c22, 4); line(c, [44, 95, 222, 92], 0x6e2c22, 4); ell(c, 130, 45, 112, 13, 0x4a2a20); ell(c, 124, 42, 100, 10, 0xf6f9ff);
    line(c, [170, 48, 236, 8], 0xb77d52, 8); ell(c, 130, 116, 118, 8, 0xeef6ff);
  });
  canvasTex(scene, KEYS.fisher, 220, 230, (c) => {
    ell(c, 86, 214, 78, 12, 0x2c4c8a, 0.35); ell(c, 184, 210, 31, 13, 0xf4f9ff); ell(c, 184, 210, 23, 9, 0x123a5e);
    rr(c, 40, 162, 84, 48, 8, 0x9b6442); line(c, [44, 184, 120, 184], 0x6f4329, 4);
    rr(c, 92, 158, 50, 24, 12, 0x3a4668); rr(c, 124, 166, 22, 42, 9, 0x3a4668); ell(c, 142, 207, 20, 8, 0x2a2430); // legs, valenki
    c.fillStyle = css(0x4a6b4a); c.beginPath(); c.moveTo(38, 174); c.quadraticCurveTo(28, 96, 78, 86); c.quadraticCurveTo(122, 92, 116, 174); c.closePath(); c.fill(); // tulup
    line(c, [94, 112, 126, 134], 0x54785a, 22); circ(c, 130, 136, 11, 0xd8434e); rr(c, 44, 164, 70, 12, 6, 0xf4e6cc);
    circ(c, 80, 64, 27, 0xf2c6a2); c.fillStyle = '#f0f2f6'; c.beginPath(); c.moveTo(56, 68); c.quadraticCurveTo(80, 124, 106, 68); c.quadraticCurveTo(82, 80, 56, 68); c.fill(); // beard
    circ(c, 92, 64, 7, 0xe0906e); circ(c, 74, 58, 3, 0x1d2333); circ(c, 98, 58, 3, 0x1d2333);
    rr(c, 48, 20, 66, 30, 14, 0x7a5236); rr(c, 46, 40, 70, 13, 6, 0xb98a62); ell(c, 50, 62, 9, 20, 0xb98a62);
    line(c, [130, 136, 172, 100, 184, 104], 0x5e3b27, 4); line(c, [184, 104, 184, 208], 0xf4f7fb, 1.5, 0.8);
  }, 0, 0, PROP_FINISH);
  // patches
  canvasTex(scene, KEYS.thin, 240, 170, (c) => {
    const g = c.createRadialGradient(120, 85, 10, 120, 85, 120); g.addColorStop(0, 'rgba(12,38,84,0.92)'); g.addColorStop(0.6, 'rgba(20,58,112,0.8)'); g.addColorStop(0.85, 'rgba(34,86,146,0.45)'); g.addColorStop(1, 'rgba(34,86,146,0)');
    c.save(); c.translate(0, 85); c.scale(1, 0.7); c.translate(0, -85); c.fillStyle = g; c.fillRect(0, -60, 240, 290); c.restore();
    const r = rngFrom('thin'); for (let i = 0; i < 4; i++) crack(c, r, 120 + (r() - 0.5) * 60, 85 + (r() - 0.5) * 40, r() * 6.28, 46, 1.4, 0);
    for (let i = 0; i < 9; i++) { c.strokeStyle = 'rgba(200,235,255,0.5)'; c.lineWidth = 1.5; c.beginPath(); c.arc(60 + r() * 120, 50 + r() * 70, 2 + r() * 6, 0, 7); c.stroke(); }
  });
  canvasTex(scene, KEYS.cracks, 280, 200, (c) => { const r = rngFrom('stress'); c.translate(140, 100); c.scale(1, 0.72); for (let i = 0; i < 9; i++) crack(c, r, 0, 0, i * 0.7 + r() * 0.3, 110, 3.4, 2); });
  canvasTex(scene, KEYS.clear, 230, 160, (c) => {
    c.save(); c.scale(1, 0.7); const g = c.createRadialGradient(115, 114, 5, 115, 114, 112); g.addColorStop(0, 'rgba(60,196,206,0.8)'); g.addColorStop(0.75, 'rgba(96,216,220,0.6)'); g.addColorStop(1, 'rgba(180,244,244,0)'); c.fillStyle = g; c.fillRect(0, 0, 230, 230); c.restore();
    c.lineCap = 'round'; line(c, [60, 66, 104, 40], 0xffffff, 7, 0.75); line(c, [84, 76, 116, 56], 0xffffff, 4, 0.6); ell(c, 158, 104, 22, 5, 0xffffff, 0.4, -0.4);
  });
  canvasTex(scene, KEYS.hole, 130, 90, (c) => { ell(c, 65, 48, 60, 38, 0xf4faff, 0.95); ell(c, 65, 48, 46, 27, 0x174a72); ell(c, 65, 54, 38, 18, 0x0e3154); ell(c, 52, 38, 20, 4, 0xbfeaf6, 0.7); });
  canvasTex(scene, KEYS.ring, 200, 200, (c) => { for (const [w, a] of [[18, 0.25], [7, 1]]) { c.strokeStyle = `rgba(255,255,255,${a})`; c.lineWidth = w; c.beginPath(); c.arc(100, 100, 86, 0, 7); c.stroke(); } });
  canvasTex(scene, KEYS.flag, 70, 110, (c) => { ell(c, 22, 103, 16, 5, 0xf6f9ff); rr(c, 18, 8, 7, 96, 3, 0x9b6442); poly(c, [25, 10, 66, 24, 25, 44], 0xd8434e); }, 0, 0, PROP_FINISH);
  // magnifier + pond life
  canvasTex(scene, KEYS.lens, 340, 400, (c) => {
    c.save(); c.translate(250, 262); c.rotate(-0.6); rr(c, -15, -4, 30, 124, 13, 0x8a4a2c); rr(c, -10, 2, 6, 110, 3, 0xd89a6a); c.restore();
    c.fillStyle = grad(c, 40, 30, 260, 290, [[0, '#3d9cb0'], [0.5, '#1d6288'], [1, '#103a62']]); c.beginPath(); c.arc(155, 155, 118, 0, 7); c.fill();
    c.strokeStyle = '#8a5a14'; c.lineWidth = 20; c.beginPath(); c.arc(155, 155, 122, 0, 7); c.stroke(); c.strokeStyle = '#f2c14e'; c.lineWidth = 12; c.stroke(); c.strokeStyle = 'rgba(255,248,214,0.9)'; c.lineWidth = 4; c.beginPath(); c.arc(155, 155, 125, 3.3, 5); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 11; c.lineCap = 'round'; c.beginPath(); c.arc(155, 155, 94, 3.5, 4.5); c.stroke();
  });
  canvasTex(scene, KEYS.lensFrost, 230, 230, (c) => { const r = rngFrom('lf'); circ(c, 115, 115, 113, 0xcfe4f4, 0.97); c.save(); c.beginPath(); c.arc(115, 115, 113, 0, 7); c.clip(); for (let i = 0; i < 260; i++) circ(c, r() * 230, r() * 230, 1 + r() * 2, 0xffffff, 0.7); for (let i = 0; i < 16; i++) { const a = r() * 6.28, x = r() * 230, y = r() * 230; line(c, [x, y, x + Math.cos(a) * 50, y + Math.sin(a) * 50], 0xffffff, 2, 0.7); } c.restore(); });
  canvasTex(scene, lifeKey(0), 128, 128, (c) => { for (const [x, h, k] of [[44, 80, 14], [62, 100, -12], [82, 70, 12]]) { c.strokeStyle = '#3f9a72'; c.lineWidth = 8; c.lineCap = 'round'; c.beginPath(); c.moveTo(x, 118); c.quadraticCurveTo(x + k * 2, 118 - h / 2, x - k, 118 - h); c.stroke(); } });
  canvasTex(scene, lifeKey(1), 128, 128, (c) => { ell(c, 58, 64, 38, 18, 0xf09a4a); poly(c, [90, 64, 118, 44, 114, 84], 0xe07a34); poly(c, [48, 48, 66, 32, 76, 50], 0xe07a34); ell(c, 54, 70, 26, 8, 0xffd9a0, 0.8); circ(c, 34, 60, 4, 0x1d2333); });
  canvasTex(scene, lifeKey(2), 128, 128, (c) => { ell(c, 46, 84, 26, 17, 0x7f8ca4); ell(c, 84, 90, 20, 13, 0x9a8a7c); ell(c, 66, 66, 17, 11, 0xaab6c8); ell(c, 42, 77, 12, 4, 0xffffff, 0.4); });
}

export const MS = 0.27, PAPER_W = 640, PAPER_H = 960;
export function bakePaper(scene: Phaser.Scene): void {
  canvasTex(scene, KEYS.paper, PAPER_W, PAPER_H, (c) => {
    const r = rngFrom('paper'), pts: number[] = [];
    const e = (x: number, y: number) => pts.push(x + (r() - 0.5) * 12, y + (r() - 0.5) * 12);
    for (let i = 0; i <= 14; i++) e(14 + (i * 612) / 14, 14); for (let i = 1; i <= 20; i++) e(626, 14 + (i * 932) / 20);
    for (let i = 13; i >= 0; i--) e(14 + (i * 612) / 14, 946); for (let i = 19; i >= 1; i--) e(14, 14 + (i * 932) / 20);
    poly(c, pts, 0xecd3a0); c.save(); c.clip();
    c.fillStyle = grad(c, 0, 0, 640, 960, [[0, 'rgba(255,244,214,0.8)'], [0.5, 'rgba(236,206,150,0.2)'], [1, 'rgba(176,120,62,0.55)']]); c.fillRect(0, 0, 640, 960);
    for (let i = 0; i < 26; i++) ell(c, r() * 640, r() * 960, 20 + r() * 70, 14 + r() * 40, 0xa8743c, 0.07);
    for (const y of [320, 640]) { line(c, [0, y, 640, y + 4], 0x8a5a2c, 2, 0.25); line(c, [0, y + 3, 640, y + 7], 0xfff8e0, 2, 0.5); }
    c.strokeStyle = 'rgba(120,70,30,0.5)'; c.lineWidth = 16; c.strokeRect(6, 6, 628, 948); c.restore();
    // inked pond: outline twice (hand-drawn), little waves, bank firs, compass
    const mx = (x: number) => 320 + (x - CX) * MS, my = (y: number) => 330 + (y - CY) * MS;
    for (const o of [0, 9]) { const l: number[] = []; for (let i = 0; i <= 60; i++) { const p = edge((i / 60) * Math.PI * 2, o + Math.sin(i * 1.9) * 9); l.push(mx(p.x), my(p.y)); } if (!o) poly(c, l, 0x9cc4c8, 0.55); line(c, l, 0x5a3418, o ? 1.5 : 4, o ? 0.5 : 0.9); }
    for (let i = 0; i < 20; i++) { const x = 210 + r() * 220, y = 190 + r() * 280; c.strokeStyle = 'rgba(60,96,120,0.4)'; c.lineWidth = 2; c.beginPath(); c.arc(x, y, 7, 3.5, 5.9); c.stroke(); }
    for (const [x, y] of [[70, 150], [100, 190], [66, 480], [574, 470], [582, 400], [570, 180]]) for (let k = 0; k < 3; k++) line(c, [x - 9 - k * 3, y + k * 11, x, y - 9 + k * 11, x + 9 + k * 3, y + k * 11], 0x5a3418, 3, 0.7);
    line(c, [82, 330, 82, 270], 0x8a2c22, 4); poly(c, [82, 254, 72, 280, 92, 280], 0x8a2c22); c.strokeStyle = 'rgba(90,52,24,0.7)'; c.lineWidth = 3; c.beginPath(); c.arc(82, 306, 26, 0, 7); c.stroke();
  });
  canvasTex(scene, KEYS.shelf, 660, 900, (c) => {
    rr(c, 0, 0, 660, 900, 30, 0x6f4329); rr(c, 18, 18, 624, 864, 20, 0x4a2c22);
    c.fillStyle = grad(c, 0, 18, 0, 882, [[0, 'rgba(255,190,110,0.32)'], [1, 'rgba(40,20,50,0.35)']]); c.fillRect(18, 18, 624, 864);
    for (let i = 0; i < 6; i++) { const y = 188 + i * 134; c.fillStyle = 'rgba(20,10,30,0.4)'; c.fillRect(18, y + 14, 624, 14); rr(c, 10, y, 640, 18, 5, 0xb77d52); rr(c, 10, y, 640, 5, 2, 0xe8b480); }
  }, 0, 0, { relief: { hi: 0.16, lo: 0.2, maxSeg: 30, rim: 3, shadowPx: 6 }, brush: 0.05 });
}
