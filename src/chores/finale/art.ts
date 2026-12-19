import { FOCAL, W, H, PALETTES, lerpColor } from '../../core/style';
import { glowSpot, paintFinish, paintMasked } from '../../core/look';
import { paintTexture, rgba, rng } from '../tree/art';

/**
 * Baked (static) art for the midnight finale, painted once with Canvas 2D into textures (STYLE §9).
 * Live objects only for what moves: clock hands, flame, liquid, paper ink, glows, particles.
 */
type Ctx = CanvasRenderingContext2D;
export interface Rect { x: number; y: number; w: number; h: number }

export interface RoomLayout {
  top: number;        // first y below the hint line
  tableY: number;     // back edge of the festive table
  win: Rect;          // window glass
  tv: Rect;           // TV case (without legs / antenna)
  screen: Rect;       // kinescope glass
  legs: number;       // TV leg length
  carpet: Rect;       // wall carpet behind the TV
  candle: { x: number; base: number };
  glass: { x: number; foot: number };
  napkin: { x: number; y: number };
  paper: { x: number; y: number };
}

function rr(c: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string): void {
  c.fillStyle = fill;
  c.beginPath();
  c.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2)));
  c.fill();
}
function ell(c: Ctx, x: number, y: number, rx: number, ry: number, fill: string): void {
  c.fillStyle = fill;
  c.beginPath();
  c.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, Math.PI * 2);
  c.fill();
}
function circle(c: Ctx, x: number, y: number, r: number, fill: string): void { ell(c, x, y, r, r, fill); }

// ───────────────────────── room (wall, carpet, window frame) ─────────────────────────
export function paintRoom(scene: Phaser.Scene, key: string, L: RoomLayout): void {
  const bottom = L.tableY + 12;
  paintTexture(scene, key, 0, 0, W, bottom, 1, (c) => {
    // night wallpaper: warm stripes + little flower sprigs, lit by the tree and the candle only
    const wall = 0x8c6448;
    c.fillStyle = rgba(wall); c.fillRect(0, 0, W, bottom);
    for (let x = 0; x < W; x += 60) { c.fillStyle = rgba(lerpColor(wall, 0x5e3f2c, 0.22)); c.fillRect(x + 22, 0, 16, bottom); }
    const r = rng(17);
    for (let y = 26, row = 0; y < bottom; y += 70, row++) {
      for (let x = row % 2 ? 0 : 30; x < W + 30; x += 60) {
        const fx = x + (r() - 0.5) * 4, fy = y + (r() - 0.5) * 4;
        c.fillStyle = rgba(0xb4544a, 0.35);
        for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2 + 0.4; c.beginPath(); c.ellipse(fx + Math.cos(a) * 5, fy + Math.sin(a) * 5, 4.5, 3, a, 0, Math.PI * 2); c.fill(); }
        c.fillStyle = rgba(0xd9a04a, 0.45); c.beginPath(); c.arc(fx, fy, 2.4, 0, Math.PI * 2); c.fill();
      }
    }
    // warm light pools (tree left, candle low-left) + cool TV light, then a deep vignette
    const pool = (x: number, y: number, r0: number, col: number, a: number) => {
      const g = c.createRadialGradient(x, y, 0, x, y, r0);
      g.addColorStop(0, rgba(col, a)); g.addColorStop(1, rgba(col, 0));
      c.fillStyle = g; c.fillRect(0, 0, W, bottom);
    };
    pool(150, L.tableY - 260, 380, 0xffc27a, 0.28);
    pool(L.tv.x + L.tv.w / 2, L.tv.y + L.tv.h / 2, 300, 0x9fc0ff, 0.12);
    const vg = c.createRadialGradient(W * 0.45, L.tableY - 200, 160, W * 0.45, L.tableY - 200, 760);
    vg.addColorStop(0, 'rgba(30,18,14,0)'); vg.addColorStop(1, 'rgba(24,14,22,0.72)');
    c.fillStyle = vg; c.fillRect(0, 0, W, bottom);

    // wall carpet (ковёр) behind the TV
    const k = L.carpet;
    if (k.h > 60) {
      rr(c, k.x + 4, k.y + 6, k.w, k.h, 10, 'rgba(0,0,0,0.22)');
      rr(c, k.x, k.y, k.w, k.h, 10, rgba(0x7c2430));
      rr(c, k.x + 10, k.y + 10, k.w - 20, k.h - 20, 6, rgba(0x2f3f63));
      rr(c, k.x + 18, k.y + 18, k.w - 36, k.h - 36, 4, rgba(0x8e2c36));
      // border pattern: little diamonds
      c.fillStyle = rgba(0xe0b25a, 0.8);
      for (let x = k.x + 20; x < k.x + k.w - 14; x += 18) {
        for (const y of [k.y + 14, k.y + k.h - 14]) { c.beginPath(); c.moveTo(x, y - 4); c.lineTo(x + 4, y); c.lineTo(x, y + 4); c.lineTo(x - 4, y); c.fill(); }
      }
      for (let y = k.y + 30; y < k.y + k.h - 20; y += 18) {
        for (const x of [k.x + 14, k.x + k.w - 14]) { c.beginPath(); c.moveTo(x, y - 4); c.lineTo(x + 4, y); c.lineTo(x, y + 4); c.lineTo(x - 4, y); c.fill(); }
      }
      // central medallions (stacked rhombi)
      const cx = k.x + k.w / 2;
      const n = Math.max(1, Math.floor((k.h - 60) / 150));
      for (let i = 0; i < n; i++) {
        const cy = k.y + 30 + ((i + 0.5) * (k.h - 60)) / n;
        const rw = Math.min(k.w * 0.3, 80), rh = Math.min(((k.h - 60) / n) * 0.42, 70);
        for (const [f, col] of [[1, 0x2f3f63], [0.72, 0xe0b25a], [0.5, 0x7c2430], [0.24, 0xf1e3c2]] as const) {
          c.fillStyle = rgba(col); c.beginPath();
          c.moveTo(cx, cy - rh * f); c.lineTo(cx + rw * f, cy); c.lineTo(cx, cy + rh * f); c.lineTo(cx - rw * f, cy); c.fill();
        }
      }
      // fringe
      c.strokeStyle = rgba(0xd9b98c, 0.7); c.lineWidth = 2;
      for (let x = k.x + 6; x < k.x + k.w - 4; x += 7) { c.beginPath(); c.moveTo(x, k.y + k.h); c.lineTo(x, k.y + k.h + 9); c.stroke(); }
      // night shading on the carpet
      c.fillStyle = 'rgba(20,12,24,0.28)'; c.fillRect(k.x, k.y, k.w, k.h + 10);
    }

    // window: glass area left transparent (sky + snow + fireworks live behind it)
    const { x: wx, y: wy, w: ww, h: wh } = L.win;
    c.clearRect(wx, wy, ww, wh);
    c.fillStyle = rgba(0xece3d2);
    c.fillRect(wx - 14, wy - 14, ww + 28, 14); c.fillRect(wx - 14, wy + wh, ww + 28, 14);
    c.fillRect(wx - 14, wy, 14, wh); c.fillRect(wx + ww, wy, 14, wh);
    c.fillRect(wx + ww / 2 - 5, wy, 10, wh); c.fillRect(wx, wy + wh * 0.36, ww, 9);
    rr(c, wx - 24, wy + wh + 8, ww + 48, 16, 6, rgba(0xe2d6c0));
    rr(c, wx - 24, wy + wh + 20, ww + 48, 6, 3, rgba(0xa8977c));
    c.fillStyle = rgba(0x3f6fb0); c.beginPath(); c.moveTo(wx - 22, wy - 14); c.lineTo(wx + ww / 2, wy - 50); c.lineTo(wx + ww + 22, wy - 14); c.fill();
    c.fillStyle = rgba(0xece3d2); c.beginPath(); c.moveTo(wx - 6, wy - 18); c.lineTo(wx + ww / 2, wy - 40); c.lineTo(wx + ww + 6, wy - 18); c.fill();
    // paper snowflakes glued to the glass
    for (const [fx, fy, rad] of [[0.26, 0.17, 12], [0.74, 0.62, 11], [0.3, 0.8, 8]] as const) {
      const cx = wx + ww * fx, cy = wy + wh * fy;
      c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = 2.4; c.lineCap = 'round';
      for (let q = 0; q < 3; q++) { const a = (q * Math.PI) / 3; c.beginPath(); c.moveTo(cx - Math.cos(a) * rad, cy - Math.sin(a) * rad); c.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad); c.stroke(); }
    }
    // tulle curtain on the outer side
    c.fillStyle = 'rgba(255,250,240,0.32)';
    c.beginPath(); c.moveTo(wx + ww + 18, wy - 16); c.lineTo(wx + ww * 0.66, wy - 16);
    c.quadraticCurveTo(wx + ww * 0.88, wy + wh * 0.55, wx + ww - 4, wy + wh + 10); c.lineTo(wx + ww + 18, wy + wh + 10); c.fill();
    rr(c, wx - 32, wy - 26, ww + 64, 8, 4, rgba(0x6e4529));

    // shadow of the table edge on the wall
    const sh = c.createLinearGradient(0, L.tableY - 40, 0, L.tableY);
    sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(10,6,10,0.45)');
    c.fillStyle = sh; c.fillRect(0, L.tableY - 40, W, 52);
    paintFinish(c, W, bottom, {
      relief: { hi: 0.18, lo: 0.26, hiColor: 0xffe2a8, loColor: 0x3a1c34, maxSeg: 48, grain: 0.035 },
      brush: 0.05, seed: 6,
      extra: (cc, w, h) => paintMasked(cc, w, h, 'source-over', (m) => {
        glowSpot(m, 150, L.tableY - 260, 300, 0xffa646, 0.22);                       // tree light
        glowSpot(m, L.tv.x + L.tv.w / 2, L.tv.y + L.tv.h / 2, 260, 0x9fc0ff, 0.12);  // TV
        glowSpot(m, L.candle.x, L.tableY - 40, 260, 0xff9a2a, 0.2);                  // candle
      }),
    });
  });
}

/** Night sky seen through the window (stars, moon, hills, far village). */
export function paintSky(scene: Phaser.Scene, key: string, win: Rect): void {
  const pal = PALETTES.night;
  paintTexture(scene, key, win.x, win.y, win.w, win.h, 1, (c) => {
    const { x, y, w, h } = win;
    const g = c.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, rgba(0x1a1f52)); g.addColorStop(1, rgba(0x2c5f74));
    c.fillStyle = g; c.fillRect(x, y, w, h);
    const r = rng(5);
    for (let i = 0; i < 22; i++) circle(c, x + r() * w, y + r() * h * 0.6, 0.7 + r() * 1.3, rgba(0xffffff, 0.4 + r() * 0.6));
    circle(c, x + w * 0.3, y + h * 0.16, 11, rgba(0xfff4d6, 0.95));
    circle(c, x + w * 0.3 + 5, y + h * 0.16 - 4, 9.5, rgba(0x1c2356));
    const hill = (base: number, amp: number, off: number, col: number) => {
      c.fillStyle = rgba(col); c.beginPath(); c.moveTo(x, y + h);
      for (let i = 0; i <= 20; i++) c.lineTo(x + (w * i) / 20, y + h * base - Math.sin((i / 20) * Math.PI * 1.4 + off) * amp);
      c.lineTo(x + w, y + h); c.closePath(); c.fill();
    };
    hill(0.72, 10, 0.3, pal.layers[1]);
    c.fillStyle = rgba(pal.layers[3]);
    for (let i = 0; i < 6; i++) { const fx = x + 10 + i * (w / 5.5), fb = y + h * 0.86, fh = 24 + ((i * 37) % 18); c.beginPath(); c.moveTo(fx - 8, fb); c.lineTo(fx, fb - fh); c.lineTo(fx + 8, fb); c.fill(); }
    hill(0.9, 7, 2.1, lerpColor(pal.layers[4], pal.snowTint, 0.55));
    c.fillStyle = rgba(FOCAL.warmWindow, 0.9);
    c.fillRect(x + w * 0.22, y + h * 0.8, 4, 3); c.fillRect(x + w * 0.64, y + h * 0.78, 4, 3);
  });
}

// ───────────────────────── TV set ─────────────────────────
export function tvArtRect(L: RoomLayout): Rect {
  return { x: L.tv.x - 20, y: L.tv.y - 104, w: L.tv.w + 40, h: L.tv.h + 104 + L.legs + 6 };
}

export function paintTv(scene: Phaser.Scene, key: string, L: RoomLayout): void {
  const R = tvArtRect(L);
  paintTexture(scene, key, R.x, R.y, R.w, R.h, 1.5, (c) => {
    const { x, y, w, h } = L.tv;
    const s = L.screen;
    // legs (splayed, tapered)
    const leg = (x0: number, dir: number) => {
      c.fillStyle = rgba(0x3a2418); c.beginPath();
      c.moveTo(x0 - 6, y + h - 4); c.lineTo(x0 + 6, y + h - 4); c.lineTo(x0 + dir * 16 + 3, y + h + L.legs); c.lineTo(x0 + dir * 16 - 3, y + h + L.legs); c.fill();
      rr(c, x0 + dir * 16 - 6, y + h + L.legs - 4, 12, 6, 3, rgba(0xc9973a));
    };
    leg(x + 34, -1); leg(x + w - 34, 1);
    // antenna «рожки»
    const ax = x + w * 0.62, ay = y - 6;
    c.strokeStyle = rgba(0xb9c0cc); c.lineWidth = 3; c.lineCap = 'round';
    c.beginPath(); c.moveTo(ax, ay - 8); c.lineTo(ax - 58, ay - 92); c.stroke();
    c.beginPath(); c.moveTo(ax, ay - 8); c.lineTo(ax + 44, ay - 96); c.stroke();
    circle(c, ax - 58, ay - 92, 4, rgba(0xdfe5ee)); circle(c, ax + 44, ay - 96, 4, rgba(0xdfe5ee));
    ell(c, ax, ay - 2, 20, 12, rgba(0x2c2c34)); ell(c, ax - 4, ay - 6, 8, 4, 'rgba(255,255,255,0.25)');
    // case: walnut with a lighter top edge + shadow side
    rr(c, x + 4, y + 8, w, h, 22, 'rgba(0,0,0,0.3)');
    rr(c, x, y, w, h, 22, rgba(0x6e4127));
    rr(c, x, y, w, 12, 8, rgba(0x8d5a36));
    rr(c, x + w - 18, y + 10, 18, h - 20, 9, rgba(0x55301c));
    // lace doily on top (over the edge)
    c.fillStyle = 'rgba(250,246,236,0.95)';
    c.beginPath(); c.ellipse(x + w * 0.36, y + 2, w * 0.26, 9, 0, 0, Math.PI * 2); c.fill();
    for (let i = -5; i <= 5; i++) { const px = x + w * 0.36 + (i * w * 0.24) / 5; circle(c, px, y + 10, 6, 'rgba(250,246,236,0.95)'); circle(c, px, y + 11, 2, rgba(0x6e4127)); }
    // screen bezel + kinescope glass (dark; the clock is drawn live on top)
    rr(c, s.x - 10, s.y - 10, s.w + 20, s.h + 20, 34, rgba(0x2a2a30));
    rr(c, s.x - 4, s.y - 4, s.w + 8, s.h + 8, 30, rgba(0x15151b));
    const g = c.createRadialGradient(s.x + s.w / 2, s.y + s.h / 2, 10, s.x + s.w / 2, s.y + s.h / 2, s.w * 0.7);
    g.addColorStop(0, rgba(0x2f4a7c)); g.addColorStop(1, rgba(0x142040));
    c.fillStyle = g; c.beginPath(); c.roundRect(s.x, s.y, s.w, s.h, 28); c.fill();
    // faint scan lines
    c.fillStyle = 'rgba(255,255,255,0.025)';
    for (let yy = s.y + 3; yy < s.y + s.h; yy += 4) c.fillRect(s.x + 6, yy, s.w - 12, 1.5);
    // glass glare
    c.fillStyle = 'rgba(255,255,255,0.08)';
    c.beginPath(); c.moveTo(s.x + 14, s.y + 10); c.lineTo(s.x + s.w * 0.42, s.y + 10); c.lineTo(s.x + 14, s.y + s.h * 0.5); c.fill();
    // control panel: two knobs + speaker grille
    const px = s.x + s.w + 14, pw = x + w - 22 - px;
    rr(c, px, s.y - 6, pw, s.h + 12, 10, rgba(0x5a341f));
    for (const [ky, kr] of [[s.y + 30, 17], [s.y + 82, 14]] as const) {
      circle(c, px + pw / 2 + 1, ky + 3, kr, 'rgba(0,0,0,0.35)');
      circle(c, px + pw / 2, ky, kr, rgba(0xe9dfcc));
      circle(c, px + pw / 2, ky, kr * 0.62, rgba(0xcdbfa6));
      rr(c, px + pw / 2 - 2, ky - kr + 3, 4, kr * 0.8, 2, rgba(0x5a341f));
    }
    for (let yy = s.y + 120; yy < s.y + s.h - 6; yy += 9) rr(c, px + 8, yy, pw - 16, 4, 2, rgba(0x3b2214));
    // little brass nameplate (no text) under the screen
    rr(c, x + w * 0.3, y + h - 15, w * 0.2, 7, 3, rgba(0xc9973a));
  });
}

/** Clock face (cream dial, gold rim, dim hour bars + minute dots). Origin = centre. */
export function paintFace(scene: Phaser.Scene, key: string, R: number): void {
  paintTexture(scene, key, -R - 4, -R - 4, R * 2 + 8, R * 2 + 8, 2, (c) => {
    circle(c, 0, 3, R + 2, 'rgba(0,0,0,0.35)');
    circle(c, 0, 0, R, rgba(0xd2a446));
    circle(c, 0, 0, R - 2, rgba(0xf0c96a));
    circle(c, 0, 0, R - 7, rgba(0xf4ecdb));
    circle(c, 2, 3, R - 9, rgba(0xe7dcc6));
    circle(c, 0, 0, R - 12, rgba(0xf6efe0));
    for (let i = 0; i < 60; i++) {
      if (i % 5 === 0) continue;
      const a = (i / 60) * Math.PI * 2;
      circle(c, Math.sin(a) * R * 0.8, -Math.cos(a) * R * 0.8, 1.3, rgba(0x9c907a));
    }
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      c.save(); c.rotate(a);
      const len = i % 3 === 0 ? R * 0.2 : R * 0.14, wdt = i % 3 === 0 ? 7 : 5;
      rr(c, -wdt / 2, -R * 0.86, wdt, len, wdt / 2, rgba(0xb5a88f));
      c.restore();
    }
    // small decorative star under 12 (original, not a logo)
    c.fillStyle = rgba(0xd8434e, 0.75); c.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rad = i % 2 ? 3.5 : 8; c.lineTo(Math.cos(a) * rad, -R * 0.42 + Math.sin(a) * rad); }
    c.fill();
  });
}

/** Lit hour bar, hands, flame, paper, note, ash, pencil. */
export function paintSmall(scene: Phaser.Scene, R: number): void {
  paintTexture(scene, 'finale.mark', 0, 0, 10, 40, 3, (c) => rr(c, 1, 1, 8, 38, 4, '#ffffff'));
  // hands: painted pointing up; the pivot sits `tail` px above the bottom
  const hand = (key: string, len: number, wdt: number, tail: number, col: number, tip?: number) => {
    paintTexture(scene, key, -wdt, -len, wdt * 2, len + tail, 3, (c) => {
      rr(c, -wdt / 2 + 1, -len + 2, wdt, len + tail, wdt / 2, 'rgba(0,0,0,0.25)');
      rr(c, -wdt / 2, -len, wdt, len + tail, wdt / 2, rgba(col));
      if (tip) circle(c, 0, tail * 0.55, tip, rgba(col));
    });
  };
  hand('finale.hand.h', Math.round(R * 0.5), 9, 10, 0x2c2f3d);
  hand('finale.hand.m', Math.round(R * 0.74), 6, 12, 0x2c2f3d);
  hand('finale.hand.s', Math.round(R * 0.84), 3, 22, 0xc8323c, 5);

  paintTexture(scene, 'finale.flame', -22, -70, 44, 78, 3, (c) => {
    const drop = (hw: number, top: number, bot: number, fill: string) => {
      c.fillStyle = fill; c.beginPath();
      c.moveTo(0, top);
      c.bezierCurveTo(hw * 0.4, top + (bot - top) * 0.35, hw, bot - hw * 1.2, hw * 0.95, bot - hw * 0.6);
      c.arc(0, bot - hw * 0.6, hw * 0.95, 0, Math.PI);
      c.bezierCurveTo(-hw, bot - hw * 1.2, -hw * 0.4, top + (bot - top) * 0.35, 0, top);
      c.fill();
    };
    drop(17, -66, 4, 'rgba(255,150,60,0.75)');
    drop(12, -54, 2, 'rgba(255,205,100,0.95)');
    drop(7, -38, 0, 'rgba(255,248,214,1)');
    ell(c, 0, -2, 5, 6, 'rgba(110,150,255,0.6)');
  });

  // a page from a school notebook (в клеточку)
  paintTexture(scene, 'finale.paper', -125, -88, 250, 182, 2, (c) => {
    rr(c, -118, -78, 240, 172, 8, 'rgba(0,0,0,0.25)');
    rr(c, -122, -84, 240, 170, 8, rgba(0xfbf9f1));
    c.save(); c.beginPath(); c.roundRect(-122, -84, 240, 170, 8); c.clip();
    c.strokeStyle = rgba(0x8aa6d6, 0.45); c.lineWidth = 1;
    for (let x = -122 + 12; x < 118; x += 13) { c.beginPath(); c.moveTo(x, -84); c.lineTo(x, 86); c.stroke(); }
    for (let y = -84 + 10; y < 86; y += 13) { c.beginPath(); c.moveTo(-122, y); c.lineTo(118, y); c.stroke(); }
    c.strokeStyle = rgba(0xe0646e, 0.7); c.lineWidth = 2;
    c.beginPath(); c.moveTo(92, -84); c.lineTo(92, 86); c.stroke();
    c.fillStyle = 'rgba(255,220,170,0.18)'; c.fillRect(-122, -84, 240, 170);
    c.restore();
  });

  // folded note (folded twice, a corner peeking)
  paintTexture(scene, 'finale.note', -64, -48, 128, 98, 2, (c) => {
    rr(c, -56, -36, 116, 84, 8, 'rgba(0,0,0,0.25)');
    rr(c, -60, -42, 116, 84, 8, rgba(0xf6f2e6));
    c.strokeStyle = rgba(0x8aa6d6, 0.4); c.lineWidth = 1;
    for (let x = -52; x < 56; x += 13) { c.beginPath(); c.moveTo(x, -42); c.lineTo(x, 42); c.stroke(); }
    for (let y = -34; y < 42; y += 13) { c.beginPath(); c.moveTo(-60, y); c.lineTo(56, y); c.stroke(); }
    c.fillStyle = rgba(0xe3dccb); c.beginPath(); c.moveTo(56, -42); c.lineTo(56, 2); c.lineTo(14, -42); c.fill();
    c.strokeStyle = rgba(0xcfc6b2); c.lineWidth = 2; c.beginPath(); c.moveTo(-60, 0); c.lineTo(56, 0); c.stroke();
    c.strokeStyle = rgba(0x4a4f63, 0.55); c.lineWidth = 2.5; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-44, 18); c.quadraticCurveTo(-30, 8, -18, 20); c.quadraticCurveTo(-6, 30, 8, 16); c.stroke();
  });

  // the ash: a few curled charred flakes
  paintTexture(scene, 'finale.ash', -32, -22, 64, 44, 3, (c) => {
    const flake = (x: number, y: number, rx: number, ry: number, a: number, col: number) => {
      c.save(); c.translate(x, y); c.rotate(a); ell(c, 0, 0, rx, ry, rgba(col)); ell(c, -rx * 0.25, -ry * 0.3, rx * 0.5, ry * 0.35, rgba(0x8a8790, 0.7)); c.restore();
    };
    flake(-10, 4, 16, 9, -0.3, 0x3a383f);
    flake(10, 2, 14, 8, 0.5, 0x4a4750);
    flake(0, -8, 11, 7, 0.1, 0x2e2c33);
    circle(c, 14, -8, 3, rgba(0xff9a3c, 0.9));
  });

  // pencil, tip at x = 0
  paintTexture(scene, 'finale.pencil', 0, -12, 210, 24, 2, (c) => {
    c.fillStyle = rgba(0xe8c79a); c.beginPath(); c.moveTo(4, 0); c.lineTo(36, -9); c.lineTo(36, 9); c.fill();
    c.fillStyle = rgba(0x3c3f4a); c.beginPath(); c.moveTo(1, 0); c.lineTo(12, -3.4); c.lineTo(12, 3.4); c.fill();
    rr(c, 36, -9, 150, 18, 3, rgba(0x2f6b4f));
    rr(c, 36, -9, 150, 6, 3, rgba(0x4f8f5f));
    rr(c, 36, 4, 150, 5, 2, rgba(0x234f3b));
    rr(c, 186, -9, 12, 18, 2, rgba(0xc9973a));
    rr(c, 197, -8, 12, 16, 5, rgba(0xe8838c));
  });
}

// ───────────────────────── table ─────────────────────────
export function paintTable(scene: Phaser.Scene, key: string, L: RoomLayout): void {
  const y0 = L.tableY;
  paintTexture(scene, key, 0, y0, W, H - y0, 1, (c) => {
    // tablecloth: warm linen, lit by the candle
    c.fillStyle = rgba(0xd9c9ab); c.fillRect(0, y0, W, H - y0);
    c.strokeStyle = 'rgba(160,130,90,0.08)'; c.lineWidth = 1;
    for (let y = y0 + 6; y < H; y += 6) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
    // embroidered red band along the back edge (cross-stitch diamonds)
    const by = y0 + 30;
    c.fillStyle = rgba(0xc23a44, 0.8);
    c.fillRect(0, by - 13, W, 3); c.fillRect(0, by + 11, W, 3);
    for (let x = 8; x < W; x += 22) {
      c.beginPath(); c.moveTo(x, by - 7); c.lineTo(x + 7, by); c.lineTo(x, by + 7); c.lineTo(x - 7, by); c.fill();
      c.fillStyle = rgba(0x2f6b4f, 0.7); c.fillRect(x + 9, by - 2, 4, 4); c.fillStyle = rgba(0xc23a44, 0.8);
    }
    // candle-light pool + vignette toward the front corners
    const pool = c.createRadialGradient(L.candle.x + 60, L.candle.base, 20, L.candle.x + 60, L.candle.base, 460);
    pool.addColorStop(0, 'rgba(255,214,150,0.35)'); pool.addColorStop(1, 'rgba(255,214,150,0)');
    c.fillStyle = pool; c.fillRect(0, y0, W, H - y0);
    const vg = c.createRadialGradient(W * 0.45, y0 + 120, 200, W * 0.45, y0 + 120, 900);
    vg.addColorStop(0, 'rgba(40,24,20,0)'); vg.addColorStop(1, 'rgba(30,18,26,0.72)');
    c.fillStyle = vg; c.fillRect(0, y0, W, H - y0);
    // back-edge shade
    const sh = c.createLinearGradient(0, y0, 0, y0 + 14);
    sh.addColorStop(0, 'rgba(60,36,24,0.45)'); sh.addColorStop(1, 'rgba(60,36,24,0)');
    c.fillStyle = sh; c.fillRect(0, y0, W, 14);

    // lace napkin under the glass
    const n = L.napkin;
    ell(c, n.x + 3, n.y + 5, 96, 30, 'rgba(60,40,30,0.18)');
    c.fillStyle = 'rgba(252,249,240,0.96)';
    for (let i = 0; i < 28; i++) { const a = (i / 28) * Math.PI * 2; circle(c, n.x + Math.cos(a) * 86, n.y + Math.sin(a) * 26, 8, 'rgba(252,249,240,0.96)'); }
    ell(c, n.x, n.y, 88, 27, 'rgba(252,249,240,0.96)');
    for (let ring = 0; ring < 2; ring++) {
      const rx = ring ? 50 : 72, ry = ring ? 15 : 21, cnt = ring ? 12 : 18;
      for (let i = 0; i < cnt; i++) { const a = (i / cnt) * Math.PI * 2; ell(c, n.x + Math.cos(a) * rx, n.y + Math.sin(a) * ry, 3.2, 1.6, rgba(0xd7cbb3)); }
    }
    ell(c, n.x, n.y, 26, 8, rgba(0xefe6d3));

    // fir sprig with a red glass ball (front-left)
    const fx = 60, fy = H - 60;
    c.strokeStyle = rgba(0x5e3b27); c.lineWidth = 5; c.lineCap = 'round';
    c.beginPath(); c.moveTo(fx - 70, fy + 30); c.quadraticCurveTo(fx, fy, fx + 90, fy - 40); c.stroke();
    const r = rng(9);
    for (let i = 0; i < 40; i++) {
      const t = i / 40, px = fx - 70 + t * 160, py = fy + 30 - t * 70 + Math.sin(t * 3) * 6;
      c.strokeStyle = rgba(r() < 0.5 ? 0x2f6b4f : 0x4f8f5f); c.lineWidth = 4;
      const side = i % 2 ? 1 : -1;
      c.beginPath(); c.moveTo(px, py); c.lineTo(px + 10 + r() * 6, py + side * (14 + r() * 6)); c.stroke();
    }
    circle(c, fx + 34, fy + 8, 24, 'rgba(0,0,0,0.25)');
    circle(c, fx + 30, fy + 2, 22, rgba(0xd8434e));
    circle(c, fx + 24, fy - 6, 7, 'rgba(255,255,255,0.55)');
    rr(c, fx + 24, fy - 26, 12, 8, 3, rgba(0xc9973a));

    // mandarins on a plate (front-right corner, partly off the edge)
    const mx = W - 70, my = H - 40;
    ell(c, mx + 4, my + 8, 120, 46, 'rgba(0,0,0,0.2)');
    ell(c, mx, my, 120, 46, rgba(0xf6f1e6));
    ell(c, mx, my, 92, 34, rgba(0xe5dccb));
    c.strokeStyle = rgba(0x3f6fb0, 0.8); c.lineWidth = 3; c.beginPath(); c.ellipse(mx, my, 108, 41, 0, 0, Math.PI * 2); c.stroke();
    for (const [ox, oy, rad] of [[-40, -10, 30], [20, -18, 28], [-8, 12, 30], [52, 8, 26]] as const) {
      circle(c, mx + ox + 3, my + oy + 4, rad, 'rgba(0,0,0,0.18)');
      circle(c, mx + ox, my + oy, rad, rgba(FOCAL.tangerine));
      circle(c, mx + ox - rad * 0.3, my + oy - rad * 0.3, rad * 0.35, 'rgba(255,220,150,0.5)');
      circle(c, mx + ox + 2, my + oy - rad + 4, 3, rgba(0x6b4a2f));
    }
    c.fillStyle = rgba(0x4f8f5f); c.beginPath(); c.ellipse(mx + 30, my - 44, 14, 6, -0.5, 0, Math.PI * 2); c.fill();

    // brass candlestick with a red candle
    paintCandle(c, L.candle.x, L.candle.base);
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0);
    paintFinish(c, W, H - y0, {
      relief: { hi: 0.2, lo: 0.24, hiColor: 0xffe2a8, loColor: 0x4a2234, maxSeg: 40, grain: 0.03 },
      brush: 0.05, seed: 7,
      extra: (cc, w, h) => paintMasked(cc, w, h, 'source-over', (m) => {
        glowSpot(m, L.candle.x + 20, L.candle.base - y0, 340, 0xffa646, 0.3);        // candle pool on linen
        glowSpot(m, 60, h - 60, 120, 0xff5a4a, 0.14);               // glass ball bounce
      }),
    });
    c.restore();
  });
}

export const CANDLE_H = 112;

function paintCandle(c: Ctx, x: number, base: number): void {
  // saucer + ring handle
  ell(c, x + 4, base + 8, 70, 20, 'rgba(40,24,16,0.3)');
  c.strokeStyle = rgba(0xb0822f); c.lineWidth = 7; c.beginPath(); c.ellipse(x + 66, base - 4, 16, 12, 0, -Math.PI * 0.6, Math.PI * 0.6); c.stroke();
  ell(c, x, base, 66, 19, rgba(0x9a6f24));
  ell(c, x, base - 4, 64, 17, rgba(0xd9a845));
  ell(c, x - 6, base - 7, 46, 10, rgba(0xeec66a));
  ell(c, x, base - 6, 30, 9, rgba(0xb0822f));
  // cup
  rr(c, x - 22, base - 30, 44, 26, 8, rgba(0xc9973a));
  rr(c, x - 22, base - 30, 14, 26, 6, rgba(0xe8c36a));
  ell(c, x, base - 30, 22, 6, rgba(0xeec66a));
  // candle
  const top = base - 30 - CANDLE_H;
  rr(c, x - 15, top, 30, CANDLE_H + 4, 6, rgba(0xc8323c));
  rr(c, x - 15, top, 9, CANDLE_H + 4, 5, rgba(0xe25560));
  rr(c, x + 8, top + 6, 7, CANDLE_H - 6, 4, rgba(0x9c2630));
  ell(c, x, top + 2, 15, 5, rgba(0xe8838c));
  // wax drips
  rr(c, x - 9, top, 7, 30, 4, rgba(0xe8838c));
  rr(c, x + 5, top, 6, 18, 3, rgba(0xe8838c));
  // wick
  c.strokeStyle = rgba(0x2c2c2c); c.lineWidth = 2.5; c.beginPath(); c.moveTo(x, top + 2); c.quadraticCurveTo(x + 1, top - 5, x - 1, top - 10); c.stroke();
}

// ───────────────────────── crystal glass (фужер) ─────────────────────────
/** Glass geometry in local units (origin = centre of the foot's bottom). t = 0 at the bowl bottom, 1 at the rim. */
export const GLASS = { rim: -250, bowlBot: -86, footRx: 46 };
export function glassHW(t: number): number {
  const k = Math.max(0, Math.min(1, t));
  return 13 + 31 * Math.pow(Math.sin((k * Math.PI) / 2), 0.75);
}
export const glassY = (t: number) => GLASS.bowlBot + (GLASS.rim - GLASS.bowlBot) * t;

export function paintGlass(scene: Phaser.Scene): void {
  const ox = -60, oy = GLASS.rim - 16, w = 120, h = -oy + 4;
  const outline = (c: Ctx, inset = 0) => {
    c.beginPath();
    for (let i = 0; i <= 24; i++) { const t = i / 24; c.lineTo(-glassHW(t) + inset, glassY(t)); }
    for (let i = 24; i >= 0; i--) { const t = i / 24; c.lineTo(glassHW(t) - inset, glassY(t)); }
    c.closePath();
  };
  paintTexture(scene, 'finale.glassBack', ox, oy, w, h, 2, (c) => {
    outline(c); c.fillStyle = 'rgba(200,225,255,0.16)'; c.fill();
    c.strokeStyle = 'rgba(220,235,255,0.35)'; c.lineWidth = 2;
    c.beginPath(); c.ellipse(0, GLASS.rim, glassHW(1), 7, 0, Math.PI, Math.PI * 2); c.stroke();
  });
  paintTexture(scene, 'finale.glassFront', ox, oy, w, h, 2, (c) => {
    // foot + stem with a crystal knot
    ell(c, 0, -6, GLASS.footRx, 10, 'rgba(210,230,255,0.75)');
    ell(c, 0, -9, GLASS.footRx - 6, 7, 'rgba(240,248,255,0.85)');
    rr(c, -5, GLASS.bowlBot + 4, 10, -GLASS.bowlBot - 12, 5, 'rgba(215,232,255,0.85)');
    c.fillStyle = 'rgba(225,240,255,0.95)';
    c.beginPath(); c.moveTo(0, -60); c.lineTo(10, -48); c.lineTo(0, -36); c.lineTo(-10, -48); c.fill();
    rr(c, -3, GLASS.bowlBot + 6, 3, -GLASS.bowlBot - 16, 2, 'rgba(255,255,255,0.8)');
    // crystal cuts on the lower bowl (diamond lattice)
    c.save(); outline(c, 2); c.clip();
    c.strokeStyle = 'rgba(235,245,255,0.45)'; c.lineWidth = 1.6;
    const yTop = glassY(0.42);
    for (let x = -60; x < 60; x += 12) {
      c.beginPath(); c.moveTo(x, GLASS.bowlBot); c.lineTo(x + 40, yTop); c.stroke();
      c.beginPath(); c.moveTo(x, GLASS.bowlBot); c.lineTo(x - 40, yTop); c.stroke();
    }
    c.strokeStyle = 'rgba(235,245,255,0.5)'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(-50, yTop); c.lineTo(50, yTop); c.stroke();
    // tall glint on the left + soft one on the right
    c.fillStyle = 'rgba(255,255,255,0.45)';
    c.beginPath(); c.moveTo(-glassHW(0.95) + 7, glassY(0.95)); c.lineTo(-glassHW(0.95) + 14, glassY(0.95)); c.lineTo(-glassHW(0.12) + 9, glassY(0.12)); c.lineTo(-glassHW(0.12) + 5, glassY(0.12)); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.2)';
    c.beginPath(); c.moveTo(glassHW(0.9) - 12, glassY(0.9)); c.lineTo(glassHW(0.9) - 7, glassY(0.9)); c.lineTo(glassHW(0.3) - 5, glassY(0.3)); c.lineTo(glassHW(0.3) - 8, glassY(0.3)); c.fill();
    c.restore();
    // outline + rim
    outline(c); c.strokeStyle = 'rgba(225,240,255,0.7)'; c.lineWidth = 2.5; c.stroke();
    c.strokeStyle = 'rgba(245,250,255,0.9)'; c.lineWidth = 2.5;
    c.beginPath(); c.ellipse(0, GLASS.rim, glassHW(1), 7, 0, 0, Math.PI); c.stroke();
    // gold rim band
    c.strokeStyle = 'rgba(242,193,78,0.9)'; c.lineWidth = 2;
    c.beginPath(); c.ellipse(0, GLASS.rim + 6, glassHW(0.97) - 1, 6, 0, 0.1, Math.PI - 0.1); c.stroke();
  });
}

export { rgba };
