/**
 * Top-down art for the downhill modes. Everything is drawn ONCE into canvas textures (canvasTex skips existing keys)
 * and shown as pooled images; nothing is drawn per frame.
 */
import { canvasTex, outfitColors, type RiderLook } from '../art';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
export const DRES = 2;

/** display size of each baked sprite (game units) */
export const DH = {
  snow: { w: 256, h: 256 },
  groom: { w: 64, h: 32 },
  fir: { w: 150, h: 150 },
  bank: { w: 130, h: 80 },
  stump: { w: 80, h: 80 },
  ramp: { w: 150, h: 120 },
  ice: { w: 220, h: 130 },
  drift: { w: 200, h: 110 },
  ginger: { w: 60, h: 66 },
  flag: { w: 56, h: 84 },
  lamp: { w: 54, h: 54 },
  roof: { w: 190, h: 150 },
  banner: { w: 420, h: 70 },
  rider: { w: 96, h: 150 },
  pu: { w: 84, h: 84 },
  heart: { w: 48, h: 44 },
  flake: { w: 52, h: 52 },
  lock: { w: 44, h: 52 },
  ring: { w: 140, h: 140 },
} as const;

function circ(c: Ctx, x: number, y: number, r: number, fill: string | CanvasGradient): void {
  c.fillStyle = fill; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
}
function ell(c: Ctx, x: number, y: number, rx: number, ry: number, fill: string | CanvasGradient, rot = 0): void {
  c.fillStyle = fill; c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, TAU); c.fill();
}
function rr(c: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string | CanvasGradient): void {
  c.fillStyle = fill; c.beginPath(); c.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2)); c.fill();
}
function star(c: Ctx, x: number, y: number, n: number, r0: number, r1: number, rot: number, fill: string): void {
  c.fillStyle = fill; c.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = rot + (i * Math.PI) / n, r = i % 2 ? r1 : r0;
    const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
    if (i) c.lineTo(px, py); else c.moveTo(px, py);
  }
  c.closePath(); c.fill();
}
function line(c: Ctx, pts: number[], color: string, w: number): void {
  c.strokeStyle = color; c.lineWidth = w; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath();
  c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.stroke();
}
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
function softShadow(c: Ctx, x: number, y: number, rx: number, ry: number, a = 0.28): void {
  const g = c.createRadialGradient(x, y, 0, x, y, rx);
  g.addColorStop(0, `rgba(60,80,130,${a})`); g.addColorStop(1, 'rgba(60,80,130,0)');
  c.save(); c.translate(x, y); c.scale(1, ry / rx); c.translate(-x, -y); circ(c, x, y, rx, g); c.restore();
}

export function bakeDownhill(scene: Phaser.Scene): void {
  const T = (key: string, s: { w: number; h: number }, res: number, fn: (c: Ctx) => void) => canvasTex(scene, `sled.dh.${key}`, s.w, s.h, res, fn);

  // seamless powder snow (tinted per scenery); periodic in both axes
  T('snow', DH.snow, 1, (c) => {
    const S = 256, r = rng(7);
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, S, S);
    const wrap = (fn: (ox: number, oy: number) => void) => { for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) fn(ox, oy); };
    for (let i = 0; i < 60; i++) {
      const x = r() * S, y = r() * S, rx = 20 + r() * 50, a = 0.03 + r() * 0.05;
      wrap((ox, oy) => ell(c, x + ox, y + oy, rx, rx * 0.45, `rgba(150,175,215,${a})`, 0.2));
    }
    for (let i = 0; i < 40; i++) {
      const x = r() * S, y = r() * S, l = 20 + r() * 40;
      wrap((ox, oy) => line(c, [x + ox, y + oy, x + ox + l, y + oy + l * 0.1], `rgba(170,190,225,${0.12 + r() * 0.1})`, 1.5));
    }
    for (let i = 0; i < 70; i++) { const x = r() * S, y = r() * S; circ(c, x, y, 0.8 + r() * 1.2, 'rgba(255,255,255,1)'); circ(c, x + 1, y + 1, 0.8, 'rgba(160,185,225,0.5)'); }
  });

  // groomed strip of the path: soft edges left/right, two runner grooves; repeats vertically
  T('groom', DH.groom, 1, (c) => {
    const g = c.createLinearGradient(0, 0, 64, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.14, 'rgba(255,255,255,0.9)');
    g.addColorStop(0.86, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, 64, 32);
    c.fillStyle = 'rgba(175,195,228,0.55)';
    for (const x of [27, 37]) c.fillRect(x, 0, 1.6, 32);
    c.fillStyle = 'rgba(160,185,225,0.35)';
    c.fillRect(6, 0, 2, 32); c.fillRect(56, 0, 2, 32);
  });

  // fir from above: layered star crowns with snow on the lit side
  T('fir', DH.fir, DRES, (c) => {
    const x = 70, y = 70;
    softShadow(c, x + 14, y + 22, 62, 40, 0.35);
    star(c, x, y, 9, 62, 44, 0.1, '#1f4a3a');
    star(c, x, y, 9, 50, 34, 0.4, '#2f6b4f');
    star(c, x - 2, y - 2, 8, 36, 24, 0.2, '#3f8a5c');
    star(c, x - 3, y - 3, 7, 20, 13, 0.5, '#5aa06c');
    const r = rng(3);
    for (let i = 0; i < 14; i++) {
      const a = -2.4 + r() * 1.8, d = 14 + r() * 44;
      ell(c, x + Math.cos(a) * d, y + Math.sin(a) * d, 7 + r() * 7, 4 + r() * 3, 'rgba(244,247,251,0.95)', a);
    }
    circ(c, x - 3, y - 3, 6, '#f4f7fb');
  });

  // snowbank lump lining the path edges
  T('bank', DH.bank, DRES, (c) => {
    softShadow(c, 72, 50, 60, 26, 0.3);
    ell(c, 64, 42, 58, 26, '#d6e0ec');
    ell(c, 60, 38, 54, 22, '#f4f7fb');
    ell(c, 50, 32, 30, 10, 'rgba(255,255,255,0.9)', -0.1);
  });

  // stump with a snow cap and rings
  T('stump', DH.stump, DRES, (c) => {
    softShadow(c, 46, 48, 34, 26, 0.35);
    circ(c, 40, 40, 26, '#5e3b27');
    circ(c, 40, 40, 21, '#a8714d');
    c.strokeStyle = 'rgba(94,59,39,0.6)'; c.lineWidth = 1.5;
    for (const rr0 of [6, 11, 16]) { c.beginPath(); c.arc(41, 41, rr0, 0, TAU); c.stroke(); }
    ell(c, 34, 33, 15, 9, '#f4f7fb', -0.4);
    ell(c, 31, 30, 8, 4, '#ffffff', -0.4);
  });

  // kicker ramp seen from above: snow wedge, wooden lip at the downhill (bottom) edge with red chevrons
  T('ramp', DH.ramp, DRES, (c) => {
    softShadow(c, 80, 96, 70, 22, 0.4);
    const g = c.createLinearGradient(0, 10, 0, 100);
    g.addColorStop(0, '#e3ebf5'); g.addColorStop(1, '#ffffff');
    c.fillStyle = g; c.beginPath(); c.moveTo(30, 8); c.lineTo(120, 8); c.lineTo(140, 96); c.lineTo(10, 96); c.closePath(); c.fill();
    c.fillStyle = 'rgba(150,175,215,0.35)'; c.beginPath(); c.moveTo(120, 8); c.lineTo(140, 96); c.lineTo(128, 96); c.lineTo(112, 8); c.closePath(); c.fill();
    rr(c, 8, 92, 134, 14, 4, '#8a5a3c');
    rr(c, 8, 92, 134, 5, 3, '#a8714d');
    for (let i = 0; i < 6; i++) { c.fillStyle = i % 2 ? '#f4f7fb' : '#d8434e'; c.fillRect(14 + i * 21, 97, 19, 6); }
    c.fillStyle = 'rgba(255,255,255,0.8)';
    for (const x of [55, 75, 95]) { c.beginPath(); c.moveTo(x - 8, 50); c.lineTo(x, 62); c.lineTo(x + 8, 50); c.lineTo(x + 8, 56); c.lineTo(x, 68); c.lineTo(x - 8, 56); c.closePath(); c.fill(); }
  });

  // ice patch: glassy blue, streaks
  T('ice', DH.ice, 1, (c) => {
    ell(c, 110, 66, 106, 60, 'rgba(220,235,248,1)');
    const g = c.createLinearGradient(20, 10, 200, 120);
    g.addColorStop(0, '#bfe4f4'); g.addColorStop(0.5, '#8fc6e4'); g.addColorStop(1, '#a9d6ec');
    ell(c, 110, 64, 98, 53, g);
    c.save(); c.beginPath(); c.ellipse(110, 64, 98, 53, 0, 0, TAU); c.clip();
    for (let i = 0; i < 6; i++) line(c, [40 + i * 26, 30 + i * 4, 90 + i * 26, 90 + i * 2], 'rgba(255,255,255,0.55)', 2 + (i % 2) * 3);
    line(c, [60, 40, 150, 55], 'rgba(255,255,255,0.8)', 1.2);
    c.restore();
    circ(c, 70, 40, 3, '#ffffff'); circ(c, 150, 84, 2, '#ffffff');
  });

  // snowdrift: big soft mound with wind ripples
  T('drift', DH.drift, DRES, (c) => {
    softShadow(c, 108, 70, 92, 36, 0.35);
    ell(c, 100, 58, 92, 42, '#cfdbea');
    ell(c, 96, 52, 86, 36, '#eef3f9');
    ell(c, 84, 44, 56, 20, '#ffffff', -0.1);
    for (let i = 0; i < 4; i++) {
      c.strokeStyle = 'rgba(160,185,220,0.5)'; c.lineWidth = 2; c.beginPath();
      c.ellipse(100, 60, 70 - i * 14, 26 - i * 5, 0, 0.2, Math.PI - 0.2); c.stroke();
    }
    const r = rng(9);
    for (let i = 0; i < 10; i++) circ(c, 40 + r() * 120, 30 + r() * 40, 1.2, '#ffffff');
  });

  // gingerbread man (пряник)
  T('ginger', DH.ginger, DRES, (c) => {
    softShadow(c, 34, 56, 22, 8, 0.3);
    c.fillStyle = '#b86a35';
    circ(c, 30, 15, 12, '#b86a35');
    rr(c, 18, 22, 24, 28, 9, '#b86a35');
    c.lineCap = 'round';
    line(c, [20, 28, 7, 36], '#b86a35', 9); line(c, [40, 28, 53, 36], '#b86a35', 9);
    line(c, [24, 46, 17, 60], '#b86a35', 10); line(c, [36, 46, 43, 60], '#b86a35', 10);
    c.strokeStyle = '#fff6e8'; c.lineWidth = 1.8;
    c.beginPath(); c.arc(30, 16, 6, 0.3, Math.PI - 0.3); c.stroke();
    for (const [x, y] of [[26, 12], [34, 12], [30, 28], [30, 35], [30, 42]]) circ(c, x, y, 1.8, '#fff6e8');
    line(c, [6, 35, 10, 37], '#fff6e8', 1.6); line(c, [54, 35, 50, 37], '#fff6e8', 1.6);
    c.fillStyle = 'rgba(255,255,255,0.18)'; circ(c, 25, 11, 5, 'rgba(255,255,255,0.2)');
  });

  // slalom flags (red / blue): pole + pennant, seen from above-behind
  for (const [k, col] of [['flagR', '#d8434e'], ['flagB', '#3d6db3']] as const) {
    T(k, DH.flag, DRES, (c) => {
      softShadow(c, 30, 78, 18, 6, 0.4);
      line(c, [20, 78, 20, 8], '#5e3b27', 4);
      c.fillStyle = col; c.beginPath(); c.moveTo(22, 8); c.quadraticCurveTo(40, 14, 52, 24); c.quadraticCurveTo(38, 30, 22, 38); c.closePath(); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.3)'; c.beginPath(); c.moveTo(22, 10); c.quadraticCurveTo(34, 14, 44, 20); c.lineTo(22, 20); c.closePath(); c.fill();
      circ(c, 20, 7, 3.5, '#f2c14e');
    });
  }

  // lantern post from above: iron cap with a warm core
  T('lamp', DH.lamp, DRES, (c) => {
    softShadow(c, 32, 34, 22, 14, 0.4);
    circ(c, 27, 27, 17, '#2b2f3f');
    const g = c.createRadialGradient(27, 27, 0, 27, 27, 13);
    g.addColorStop(0, '#fff6d8'); g.addColorStop(0.6, '#ffc76b'); g.addColorStop(1, '#d88a3a');
    circ(c, 27, 27, 12, g);
    ell(c, 24, 20, 9, 4, 'rgba(244,247,251,0.95)');
  });

  // izba roof from above: two snowy planes, ridge, chimney, warm window spill at the eaves
  T('roof', DH.roof, DRES, (c) => {
    softShadow(c, 104, 90, 92, 62, 0.4);
    rr(c, 16, 18, 160, 116, 6, '#5e3b27');
    c.fillStyle = '#e6edf6'; c.fillRect(20, 22, 152, 54);
    c.fillStyle = '#c9d6e8'; c.fillRect(20, 76, 152, 54);
    c.fillStyle = 'rgba(255,255,255,0.9)'; c.fillRect(24, 26, 144, 16);
    rr(c, 14, 72, 164, 8, 3, '#8a5a3c');
    rr(c, 128, 34, 22, 22, 3, '#7a4a32');
    circ(c, 139, 45, 6, '#2b2f3f');
    c.fillStyle = 'rgba(160,185,225,0.5)';
    for (let x = 30; x < 170; x += 18) c.fillRect(x, 84, 2, 40);
  });

  // finish banner: red cloth with gold polka dots on two poles
  T('banner', DH.banner, DRES, (c) => {
    softShadow(c, 214, 58, 200, 10, 0.3);
    line(c, [14, 62, 14, 10], '#5e3b27', 6); line(c, [406, 62, 406, 10], '#5e3b27', 6);
    c.fillStyle = '#d8434e'; c.beginPath(); c.moveTo(16, 12); c.quadraticCurveTo(210, 26, 404, 12); c.lineTo(404, 44); c.quadraticCurveTo(210, 58, 16, 44); c.closePath(); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.25)'; c.fillRect(16, 14, 388, 6);
    for (let x = 34; x < 400; x += 26) circ(c, x, 28 + Math.sin(x / 60) * 2 + 6 * Math.sin((x / 388) * Math.PI), 4, '#f2c14e');
  });

  // white ring (scarf shield bubble / power-up bubble rim)
  T('ring', DH.ring, 1, (c) => {
    const g = c.createRadialGradient(70, 70, 40, 70, 70, 68);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.75, 'rgba(255,255,255,0.35)'); g.addColorStop(0.92, 'rgba(255,255,255,0.95)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    circ(c, 70, 70, 68, g);
    ell(c, 48, 40, 16, 7, 'rgba(255,255,255,0.7)', -0.6);
  });

  // power-up bubbles
  const bubble = (c: Ctx, col: string) => {
    softShadow(c, 46, 74, 30, 8, 0.3);
    const g = c.createRadialGradient(36, 32, 4, 42, 42, 38);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.5, col); g.addColorStop(1, col);
    circ(c, 42, 42, 36, g);
    c.strokeStyle = 'rgba(255,255,255,0.85)'; c.lineWidth = 3; c.beginPath(); c.arc(42, 42, 35, 0, TAU); c.stroke();
    ell(c, 30, 24, 10, 5, 'rgba(255,255,255,0.8)', -0.6);
  };
  T('pu.magnet', DH.pu, DRES, (c) => {
    bubble(c, '#e8b8c4');
    c.lineCap = 'butt'; c.strokeStyle = '#d8434e'; c.lineWidth = 11; c.beginPath(); c.arc(42, 40, 15, Math.PI, 0, false); c.stroke();
    c.fillStyle = '#d8434e'; c.fillRect(21.5, 40, 11, 12); c.fillRect(51.5, 40, 11, 12);
    c.fillStyle = '#eef1f5'; c.fillRect(21.5, 50, 11, 7); c.fillRect(51.5, 50, 11, 7);
  });
  T('pu.scarf', DH.pu, DRES, (c) => {
    bubble(c, '#bcd6f0');
    c.fillStyle = '#d8434e'; c.beginPath(); c.moveTo(20, 32); c.quadraticCurveTo(42, 44, 64, 32); c.lineTo(64, 42); c.quadraticCurveTo(42, 54, 20, 42); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(46, 44); c.lineTo(56, 64); c.lineTo(46, 66); c.lineTo(40, 46); c.closePath(); c.fill();
    c.fillStyle = '#f4f7fb'; for (const x of [28, 40, 52]) c.fillRect(x, 36 + (x === 40 ? 4 : 1), 5, 5);
  });
  T('pu.turbo', DH.pu, DRES, (c) => {
    bubble(c, '#f6d38a');
    c.fillStyle = '#f28c28'; c.beginPath(); c.moveTo(48, 14); c.lineTo(26, 46); c.lineTo(40, 46); c.lineTo(34, 70); c.lineTo(58, 36); c.lineTo(44, 36); c.closePath(); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.5)'; c.beginPath(); c.moveTo(46, 18); c.lineTo(30, 42); c.lineTo(36, 42); c.closePath(); c.fill();
  });
  T('pu.slow', DH.pu, DRES, (c) => {
    bubble(c, '#c8e0d0');
    circ(c, 42, 44, 22, '#f4f7fb');
    c.strokeStyle = '#2f6b4f'; c.lineWidth = 4; c.beginPath(); c.arc(42, 44, 22, 0, TAU); c.stroke();
    line(c, [42, 44, 42, 30], '#1d2333', 4); line(c, [42, 44, 52, 50], '#1d2333', 3.5);
    rr(c, 36, 16, 12, 6, 2, '#2f6b4f');
  });

  T('heart', DH.heart, DRES, (c) => {
    c.fillStyle = '#ffffff';
    c.beginPath(); c.moveTo(24, 40); c.bezierCurveTo(-6, 20, 6, -2, 24, 12); c.bezierCurveTo(42, -2, 54, 20, 24, 40); c.closePath(); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.55)';
  });

  T('flake', DH.flake, DRES, (c) => {
    c.translate(26, 26);
    for (let i = 0; i < 6; i++) {
      c.rotate(Math.PI / 3);
      line(c, [0, 0, 0, -22], '#ffffff', 4);
      line(c, [0, -13, -7, -19], '#ffffff', 3); line(c, [0, -13, 7, -19], '#ffffff', 3);
    }
    circ(c, 0, 0, 5, '#ffffff');
  });

  T('lock', DH.lock, DRES, (c) => {
    c.strokeStyle = '#ffffff'; c.lineWidth = 5; c.beginPath(); c.arc(22, 20, 11, Math.PI, 0); c.stroke();
    c.beginPath(); c.moveTo(11, 20); c.lineTo(11, 24); c.moveTo(33, 20); c.lineTo(33, 24); c.stroke();
    rr(c, 6, 22, 32, 26, 6, '#ffffff');
  });
}

/** top-down sled with the kid seen from behind/above (outfit colours). Returns the texture key. */
export function bakeTopRider(scene: Phaser.Scene, l: RiderLook): string {
  const o = outfitColors(l);
  const key = `sled.dh.rider.${l.body}.${l.hat}.${l.scarf}.${l.mitten}.${l.coat}`;
  canvasTex(scene, key, DH.rider.w, DH.rider.h, DRES, (c) => {
    const x = 48;
    // the sled points DOWN the screen (downhill); runners, slats, a curled front
    line(c, [22, 20, 22, 128, 30, 140], '#5b6474', 4);
    line(c, [74, 20, 74, 128, 66, 140], '#5b6474', 4);
    for (let i = 0; i < 7; i++) rr(c, 24, 26 + i * 15, 48, 11, 3, i % 2 ? '#c63a44' : '#d8434e');
    c.fillStyle = 'rgba(255,255,255,0.22)'; for (let i = 0; i < 7; i++) c.fillRect(26, 27 + i * 15, 44, 3);
    rr(c, 22, 128, 52, 8, 4, '#8a5a3c');
    // rope loop at the front
    c.strokeStyle = '#e9d9b8'; c.lineWidth = 2; c.beginPath(); c.moveTo(30, 132); c.quadraticCurveTo(48, 150, 66, 132); c.stroke();
    // legs + valenki forward
    rr(c, 30, 70, 14, 46, 7, '#34405e'); rr(c, 52, 70, 14, 46, 7, '#34405e');
    rr(c, 29, 104, 16, 22, 7, o.boot); rr(c, 51, 104, 16, 22, 7, o.boot);
    // body (coat) from above
    ell(c, x, 58, 24, 28, o.coat);
    c.fillStyle = 'rgba(29,35,51,0.18)'; c.beginPath(); c.ellipse(x + 6, 60, 18, 26, 0, -1.2, 1.6); c.fill();
    // mittens on the rope
    circ(c, 26, 80, 7, o.mitten); circ(c, 70, 80, 7, o.mitten);
    line(c, [28, 64, 26, 80], o.coat, 9); line(c, [68, 64, 70, 80], o.coat, 9);
    // scarf + tail streaming back (up the screen)
    rr(c, x - 18, 36, 36, 9, 4, o.scarf);
    c.fillStyle = o.scarf; c.beginPath(); c.moveTo(x + 8, 40); c.quadraticCurveTo(x + 22, 18, x + 12, 2); c.lineTo(x + 4, 6); c.quadraticCurveTo(x + 12, 20, x + 2, 40); c.closePath(); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.6)'; c.fillRect(x + 8, 8, 6, 3); c.fillRect(x + 10, 16, 6, 3);
    // head with hat (seen from above)
    circ(c, x, 30, 15, o.hair);
    circ(c, x, 28, 14, o.hat);
    c.fillStyle = 'rgba(255,255,255,0.25)'; c.beginPath(); c.arc(x - 4, 24, 7, 0, TAU); c.fill();
    if (o.hatKind === 'pompom') circ(c, x, 26, 6, '#f4f7fb');
    if (o.hatKind === 'ushanka' || o.hatKind === 'earflap') { ell(c, x - 14, 32, 5, 8, o.hat); ell(c, x + 14, 32, 5, 8, o.hat); }
  });
  return key;
}
