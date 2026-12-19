import type { DayPhase } from '../../core/clock';
import { FOCAL, PALETTES, W, H, lerpColor } from '../../core/style';
import { glowSpot, paintFinish, paintGradientRect, paintMasked, brushNoise } from '../../core/look';
import { fromNorm, lightRows, lobes, tierPolygon, TIERS, type Box, type Pt } from './geom';

/**
 * Baked (static) art for the tree chore, painted with Canvas 2D once into textures (STYLE §9).
 * Live objects only for things that change (ornaments, bulbs, strands texture is re-painted on change).
 */
type Ctx = CanvasRenderingContext2D;

export const rgba = (c: number, a = 1) => `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${a})`;

/** Create (or re-use and clear) a canvas texture and paint it. Coordinates are world units × res, offset by (ox, oy). */
export function paintTexture(scene: Phaser.Scene, key: string, ox: number, oy: number, w: number, h: number, res: number,
  draw: (c: Ctx) => void, repaint = false): void {
  const tex = scene.textures;
  if (tex.exists(key) && !repaint) return;
  const cw = Math.ceil(w * res), ch = Math.ceil(h * res);
  let ct = tex.exists(key) ? (tex.get(key) as Phaser.Textures.CanvasTexture) : null;
  if (ct && (ct.width !== cw || ct.height !== ch)) { tex.remove(key); ct = null; }
  if (!ct) ct = tex.createCanvas(key, cw, ch);
  if (!ct) return;
  const c = ct.getContext();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, cw, ch);
  c.setTransform(res, 0, 0, res, -ox * res, -oy * res);
  draw(c);
  c.setTransform(1, 0, 0, 1, 0, 0);
  ct.refresh();
}

/** Seeded random so baked art is stable. */
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function path(c: Ctx, pts: Pt[], dx = 0, dy = 0): void {
  c.beginPath();
  c.moveTo(pts[0].x + dx, pts[0].y + dy);
  for (let i = 1; i < pts.length; i++) c.lineTo(pts[i].x + dx, pts[i].y + dy);
  c.closePath();
}

function rr(c: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string): void {
  c.fillStyle = fill;
  c.beginPath();
  c.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
  c.fill();
}

// ───────────────────────── room ─────────────────────────
export interface RoomLayout {
  box: Box; floorY: number; boxTop: number;
  win: { x: number; y: number; w: number; h: number };
  shelf: { x0: number; x1: number; y: number };
  socket: { x: number; y: number };
}

const WINDOW_SKY: Record<DayPhase, [number, number]> = {
  day: [0x9cc4e6, 0xe3edf6], dawn: [0x8a8fc4, 0xf0c3aa], dusk: [0x4a4890, 0xd99a82], night: [0x1d2a62, 0x2c6676],
};

export function paintRoom(scene: Phaser.Scene, key: string, L: RoomLayout, ph: DayPhase): void {
  const night = ph === 'night' || ph === 'dusk';
  paintTexture(scene, key, 0, 0, W, H, 1, (c) => {
    // wallpaper: warm cream with soft stripes and little flower sprigs (classic 70s print)
    const wall = ph === 'night' ? 0xc9a578 : ph === 'dusk' ? 0xd9b98c : 0xf3dfc0;
    c.fillStyle = rgba(wall); c.fillRect(0, 0, W, L.floorY);
    for (let x = 0; x < W; x += 60) { c.fillStyle = rgba(lerpColor(wall, 0xc99a6a, 0.12)); c.fillRect(x + 22, 0, 16, L.floorY); }
    const r = rng(7);
    for (let y = 30, row = 0; y < L.floorY - 30; y += 70, row++) {
      for (let x = row % 2 ? 0 : 30; x < W + 30; x += 60) {
        const fx = x + (r() - 0.5) * 4, fy = y + (r() - 0.5) * 4;
        c.fillStyle = rgba(0xc8574e, 0.35);
        for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2 + 0.4; c.beginPath(); c.ellipse(fx + Math.cos(a) * 5, fy + Math.sin(a) * 5, 4.5, 3, a, 0, Math.PI * 2); c.fill(); }
        c.fillStyle = rgba(0xe6a84a, 0.55); c.beginPath(); c.arc(fx, fy, 2.4, 0, Math.PI * 2); c.fill();
        c.strokeStyle = rgba(0x6f9a63, 0.35); c.lineWidth = 2;
        c.beginPath(); c.moveTo(fx + 6, fy + 6); c.quadraticCurveTo(fx + 14, fy + 10, fx + 12, fy + 20); c.stroke();
      }
    }
    // soft vignette toward the corners (lamp in the middle of the room)
    const vg = c.createRadialGradient(W / 2, L.box.y0 + L.box.h * 0.4, 100, W / 2, L.box.y0 + L.box.h * 0.4, 900);
    vg.addColorStop(0, 'rgba(255,240,210,0)'); vg.addColorStop(1, rgba(0x3a2418, night ? 0.55 : 0.18));
    c.fillStyle = vg; c.fillRect(0, 0, W, L.floorY);

    // window with the real-time sky (its snow is a live particle emitter)
    const { x: wx, y: wy, w: ww, h: wh } = L.win;
    const [top, bot] = WINDOW_SKY[ph];
    const sky = c.createLinearGradient(0, wy, 0, wy + wh);
    sky.addColorStop(0, rgba(top)); sky.addColorStop(1, rgba(bot));
    c.fillStyle = sky; c.fillRect(wx, wy, ww, wh);
    const pal = PALETTES[ph];
    if (pal.stars > 0.2) {
      const sr = rng(3);
      for (let i = 0; i < 26; i++) { c.fillStyle = rgba(0xffffff, (0.4 + sr() * 0.6) * pal.stars); c.beginPath(); c.arc(wx + sr() * ww, wy + sr() * wh * 0.55, 0.8 + sr() * 1.3, 0, Math.PI * 2); c.fill(); }
      c.fillStyle = rgba(0xfff4d6, 0.95); c.beginPath(); c.arc(wx + ww * 0.72, wy + wh * 0.2, 13, 0, Math.PI * 2); c.fill();
      c.fillStyle = rgba(top); c.beginPath(); c.arc(wx + ww * 0.72 + 6, wy + wh * 0.2 - 4, 11, 0, Math.PI * 2); c.fill();
    }
    const hill = (base: number, amp: number, off: number, col: number) => {
      c.fillStyle = rgba(col); c.beginPath(); c.moveTo(wx, wy + wh);
      for (let i = 0; i <= 20; i++) c.lineTo(wx + (ww * i) / 20, wy + wh * base - Math.sin((i / 20) * Math.PI * 1.4 + off) * amp);
      c.lineTo(wx + ww, wy + wh); c.closePath(); c.fill();
    };
    hill(0.7, 12, 0.3, pal.layers[1]);
    // far fir silhouettes
    c.fillStyle = rgba(pal.layers[3]);
    for (let i = 0; i < 7; i++) { const fx = wx + 14 + i * (ww / 6.5), fb = wy + wh * 0.84, fh = 30 + ((i * 37) % 20); c.beginPath(); c.moveTo(fx - 10, fb); c.lineTo(fx, fb - fh); c.lineTo(fx + 10, fb); c.fill(); }
    hill(0.88, 8, 2.1, lerpColor(pal.layers[4], pal.snowTint, 0.55));
    // izba window lights far away at night
    if (night) { c.fillStyle = rgba(FOCAL.warmWindow, 0.9); c.fillRect(wx + ww * 0.3, wy + wh * 0.8, 4, 3); c.fillRect(wx + ww * 0.62, wy + wh * 0.77, 4, 3); }
    // carved white frame + cross bars
    c.fillStyle = rgba(FOCAL.cream);
    c.fillRect(wx - 14, wy - 14, ww + 28, 14); c.fillRect(wx - 14, wy + wh, ww + 28, 14);
    c.fillRect(wx - 14, wy, 14, wh); c.fillRect(wx + ww, wy, 14, wh);
    c.fillRect(wx + ww / 2 - 5, wy, 10, wh); c.fillRect(wx, wy + wh * 0.36, ww, 9);
    rr(c, wx - 26, wy + wh + 8, ww + 52, 16, 6, rgba(0xf6efe3));
    rr(c, wx - 26, wy + wh + 20, ww + 52, 6, 3, rgba(0xc9b79c));
    c.fillStyle = rgba(0x4f84c4); c.beginPath(); c.moveTo(wx - 22, wy - 14); c.lineTo(wx + ww / 2, wy - 52); c.lineTo(wx + ww + 22, wy - 14); c.fill();
    c.fillStyle = rgba(FOCAL.cream); c.beginPath(); c.moveTo(wx - 6, wy - 18); c.lineTo(wx + ww / 2, wy - 42); c.lineTo(wx + ww + 6, wy - 18); c.fill();
    // paper snowflakes glued on the glass
    for (const [fx, fy, rad] of [[0.24, 0.18, 14], [0.76, 0.6, 12], [0.28, 0.72, 9]] as const) {
      const cx = wx + ww * fx, cy = wy + wh * fy;
      c.strokeStyle = 'rgba(255,255,255,0.92)'; c.lineWidth = 2.6; c.lineCap = 'round';
      for (let k = 0; k < 3; k++) { const a = (k * Math.PI) / 3; c.beginPath(); c.moveTo(cx - Math.cos(a) * rad, cy - Math.sin(a) * rad); c.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad); c.stroke(); }
    }
    // tulle curtain on the outer side
    c.fillStyle = 'rgba(255,255,255,0.42)';
    c.beginPath(); c.moveTo(wx - 18, wy - 16); c.lineTo(wx + ww * 0.34, wy - 16);
    c.quadraticCurveTo(wx + ww * 0.12, wy + wh * 0.55, wx + 4, wy + wh + 10); c.lineTo(wx - 18, wy + wh + 10); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = 1.5;
    for (let k = 0; k < 5; k++) { c.beginPath(); c.moveTo(wx - 12 + k * 12, wy - 14); c.quadraticCurveTo(wx + k * 6, wy + wh * 0.6, wx - 14 + k * 4, wy + wh + 8); c.stroke(); }
    rr(c, wx - 34, wy - 26, ww + 68, 8, 4, rgba(0x8a5a3c));

    // wall shelf for the toppers (right)
    const s = L.shelf;
    rr(c, s.x0 + 2, s.y + 4, s.x1 - s.x0, 10, 4, rgba(0x000000, 0.18));
    rr(c, s.x0, s.y, s.x1 - s.x0, 12, 4, rgba(FOCAL.wood));
    rr(c, s.x0, s.y, s.x1 - s.x0, 4, 2, rgba(0xb07a52));
    for (const bx of [s.x0 + 26, s.x1 - 26]) { c.fillStyle = rgba(FOCAL.woodDark); c.beginPath(); c.moveTo(bx - 5, s.y + 12); c.lineTo(bx + 5, s.y + 12); c.lineTo(bx, s.y + 40); c.fill(); }
    // little lace doily on the shelf edge
    c.fillStyle = 'rgba(255,255,255,0.85)';
    for (let x = s.x0 + 10; x < s.x1 - 6; x += 12) { c.beginPath(); c.arc(x, s.y + 13, 5, 0, Math.PI); c.fill(); }

    // electric socket (Soviet round one)
    const k = L.socket;
    c.fillStyle = rgba(0x000000, 0.15); c.beginPath(); c.arc(k.x + 2, k.y + 3, 30, 0, Math.PI * 2); c.fill();
    c.fillStyle = rgba(0xf2eee6); c.beginPath(); c.arc(k.x, k.y, 30, 0, Math.PI * 2); c.fill();
    c.fillStyle = rgba(0xdcd5c8); c.beginPath(); c.arc(k.x, k.y, 21, 0, Math.PI * 2); c.fill();
    c.fillStyle = rgba(0x6d6a66); c.beginPath(); c.arc(k.x - 8, k.y, 3.6, 0, Math.PI * 2); c.arc(k.x + 8, k.y, 3.6, 0, Math.PI * 2); c.fill();

    // baseboard + wooden floor
    const F = L.floorY;
    c.fillStyle = rgba(0x9a6a45); c.fillRect(0, F, W, H - F);
    for (let y = F + 14, i = 0; y < H; y += 26 + i * 4, i++) {
      c.fillStyle = rgba(i % 2 ? 0xa57352 : 0x93613f); c.fillRect(0, y, W, 26 + i * 4);
      c.fillStyle = rgba(0x6f4329, 0.5); c.fillRect(0, y, W, 2);
    }
    rr(c, 0, F - 8, W, 22, 3, rgba(0x7a4a2e));
    rr(c, 0, F - 8, W, 5, 2, rgba(0xa87048));
    // round knitted rug under the tree
    const cy = L.boxTop - 6;
    c.fillStyle = rgba(0xb8323f); c.beginPath(); c.ellipse(W / 2, cy, L.box.w * 0.62, 44, 0, 0, Math.PI * 2); c.fill();
    c.strokeStyle = rgba(0xf4e3c3, 0.8); c.lineWidth = 3;
    for (const f of [0.82, 0.6]) { c.beginPath(); c.ellipse(W / 2, cy, L.box.w * 0.62 * f, 44 * f, 0, 0, Math.PI * 2); c.stroke(); }
    // painterly finish: lit/shaded relief, warm lamp pools, window moonlight, dry-brush
    paintFinish(c, W, H, {
      relief: { hi: 0.2, lo: 0.26, hiColor: 0xffe2a8, loColor: 0x5a2c3c, maxSeg: 48, grain: 0.035 },
      gradient: { stops: [[0, 'rgb(236,210,196)'], [0.4, '#fff'], [1, 'rgb(226,196,176)']], angle: 90 },
      brush: 0.05, seed: 4,
      extra: (cc, w, h) => paintMasked(cc, w, h, 'source-over', (m) => {
        glowSpot(m, W / 2, 30, 420, 0xff9a2a, night ? 0.34 : 0.14);          // ceiling lamp
        glowSpot(m, W / 2, L.box.y0 + L.box.h * 0.6, 340, 0xffc070, night ? 0.22 : 0.1); // tree room warmth
        glowSpot(m, L.win.x + L.win.w / 2, L.win.y + L.win.h + 40, 200, night ? 0x9cc0ff : 0xfff0c0, 0.16); // window light on wall
        glowSpot(m, W / 2, L.floorY + 80, 360, 0xff9a3a, night ? 0.22 : 0.1);  // lamp pool on floor
      }),
    });
  });
}

// ───────────────────────── tree ─────────────────────────
const PINE = 0x2f6b4f, PINE_DARK = 0x1f4d39, PINE_LIGHT = 0x4f8f5f;

export interface TreeArt { x: number; y: number; w: number; h: number }

/** Bucket geometry (shared with the scene for depth/placement). */
export function bucketRect(b: Box, boxTop: number) {
  const bw = Math.max(110, b.w * 0.34);
  return { cx: b.x0 + b.w / 2, top: b.y0 + b.h - 24, bottom: boxTop + 26, w: bw };
}

export function treeArtRect(b: Box, boxTop: number): TreeArt {
  return { x: b.x0 - 30, y: b.y0 - 12, w: b.w + 60, h: boxTop + 40 - (b.y0 - 12) };
}

/** The fir + strand layers are shown 1:1 on the 720-px-wide backing store, so 1× looks the same as 1.5×. */
export const TREE_RES = 1;

export function paintTree(scene: Phaser.Scene, key: string, b: Box, boxTop: number): TreeArt {
  const R = treeArtRect(b, boxTop);
  paintTexture(scene, key, R.x, R.y, R.w, R.h, TREE_RES, (c) => {
    const cx = b.x0 + b.w / 2;
    const bk = bucketRect(b, boxTop);
    // trunk
    rr(c, cx - 14, b.y0 + b.h * 0.7, 28, bk.top - b.y0 - b.h * 0.7 + 20, 8, rgba(0x6e4529));
    // bucket wrapped in red cloth
    const t = bk.top + 18, bt = bk.bottom;
    c.fillStyle = rgba(0xb8323f);
    c.beginPath(); c.moveTo(cx - bk.w / 2, t); c.lineTo(cx + bk.w / 2, t); c.lineTo(cx + bk.w * 0.4, bt); c.lineTo(cx - bk.w * 0.4, bt); c.closePath(); c.fill();
    c.fillStyle = rgba(0x8f2434);
    c.beginPath(); c.moveTo(cx + bk.w * 0.18, t); c.lineTo(cx + bk.w / 2, t); c.lineTo(cx + bk.w * 0.4, bt); c.lineTo(cx + bk.w * 0.12, bt); c.closePath(); c.fill();
    c.strokeStyle = rgba(0xe25560); c.lineWidth = 3; c.lineCap = 'round';
    for (const f of [-0.3, -0.1, 0.08]) { c.beginPath(); c.moveTo(cx + bk.w * f, t + 6); c.quadraticCurveTo(cx + bk.w * (f + 0.05), (t + bt) / 2, cx + bk.w * (f * 0.8), bt - 4); c.stroke(); }
    c.fillStyle = 'rgba(255,255,255,0.75)';
    const pr = rng(11);
    for (let i = 0; i < 14; i++) { c.beginPath(); c.arc(cx - bk.w * 0.38 + pr() * bk.w * 0.7, t + 12 + pr() * (bt - t - 20), 2.2, 0, Math.PI * 2); c.fill(); }
    // cotton "snow" (вата) around the rim, with sequins
    const puff = (x: number, y: number, r: number) => {
      c.fillStyle = rgba(0xdfe5ef); c.beginPath(); c.arc(x + 2, y + 3, r, 0, Math.PI * 2); c.fill();
      c.fillStyle = rgba(0xffffff); c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
    };
    for (let i = 0; i < 9; i++) puff(cx - bk.w * 0.56 + (i * bk.w * 1.12) / 8, t - 2 + (i % 2) * 6, bk.w * 0.1);
    puff(cx - bk.w * 0.48, bt - 4, bk.w * 0.09); puff(cx + bk.w * 0.46, bt - 2, bk.w * 0.08); puff(cx + bk.w * 0.36, bt + 2, bk.w * 0.07);
    const sq = [0xf2c14e, 0x4fa3e0, 0xd8434e, 0x6cc07a];
    for (let i = 0; i < 10; i++) { c.fillStyle = rgba(sq[i % 4]); c.beginPath(); c.arc(cx - bk.w * 0.5 + pr() * bk.w, t - 6 + pr() * 12, 2, 0, Math.PI * 2); c.fill(); }

    // tiers, bottom → top; each casts a soft shadow onto what is already painted below it
    for (let i = TIERS.length - 1; i >= 0; i--) {
      const tier = TIERS[i];
      const poly = tierPolygon(tier, b);
      c.save();
      c.globalCompositeOperation = 'source-atop';
      path(c, poly, 0, 14); c.fillStyle = 'rgba(12,32,22,0.38)'; c.fill();
      c.restore();
      path(c, poly, 0, 3); c.fillStyle = rgba(PINE_DARK); c.fill();
      path(c, poly); c.fillStyle = rgba(PINE); c.fill();
      c.save();
      path(c, poly); c.clip();
      const top = b.y0 + tier.top * b.h, base = b.y0 + tier.base * b.h + 40, hw = tier.hw * b.w;
      // lit left side + shaded right side (1 highlight, 1 shadow)
      c.fillStyle = rgba(PINE_LIGHT, 0.7);
      c.beginPath(); c.moveTo(cx - 2, top); c.quadraticCurveTo(cx - hw * 0.2, (top + base) / 2, cx - hw * 0.42, base); c.lineTo(cx - hw - 20, base); c.lineTo(cx - hw - 20, top); c.closePath(); c.fill();
      c.fillStyle = rgba(0x23563f, 0.75);
      c.beginPath(); c.moveTo(cx + 4, top + (base - top) * 0.15); c.quadraticCurveTo(cx + hw * 0.3, (top + base) / 2, cx + hw * 0.5, base); c.lineTo(cx + hw + 20, base); c.lineTo(cx + hw + 20, top); c.closePath(); c.fill();
      // needles: short soft strokes sweeping down and out
      const r = rng(100 + i);
      const n = Math.round((hw * (base - top)) / 55);
      c.lineCap = 'round';
      for (let k = 0; k < n; k++) {
        const y = top + r() * (base - top);
        const x = cx + (r() * 2 - 1) * hw;
        const side = x < cx ? -1 : 1;
        const len = 7 + r() * 7;
        const lit = x < cx - hw * 0.15;
        c.strokeStyle = lit ? rgba(0x76b07a, 0.55) : side > 0 && x > cx + hw * 0.3 ? rgba(0x173f2d, 0.5) : rgba(r() < 0.5 ? 0x3f8259 : 0x245a42, 0.55);
        c.lineWidth = 2.2;
        c.beginPath(); c.moveTo(x, y); c.lineTo(x + side * len * 0.8, y + len * 0.6); c.stroke();
      }
      // branch-tip ridges along the scallops
      for (const l of lobes(tier, b)) {
        c.strokeStyle = rgba(l.tip.x < cx ? 0x6aa874 : 0x3a7a55, 0.7); c.lineWidth = 3;
        c.beginPath();
        const p = l.pts;
        c.moveTo(p[1].x, p[1].y - 7);
        for (let k = 2; k < p.length - 1; k++) c.lineTo(p[k].x, p[k].y - 7);
        c.stroke();
      }
      c.restore();
    }
    // needle depth: dark gaps under each scallop, then lit tips (second pass of strokes)
    for (let i = TIERS.length - 1; i >= 0; i--) {
      const tier = TIERS[i];
      c.save(); path(c, tierPolygon(tier, b)); c.clip();
      const r2 = rng(300 + i);
      const top = b.y0 + tier.top * b.h, base = b.y0 + tier.base * b.h + 40, hw = tier.hw * b.w;
      for (const l of lobes(tier, b)) {
        const p = l.pts;
        c.strokeStyle = 'rgba(8,28,22,0.5)'; c.lineWidth = 7; c.lineCap = 'round'; c.beginPath();
        c.moveTo(p[1].x, p[1].y + 4); for (let k = 2; k < p.length - 1; k++) c.lineTo(p[k].x, p[k].y + 4); c.stroke();
      }
      const n2 = Math.round((hw * (base - top)) / 38);
      for (let k = 0; k < n2; k++) {
        const y = top + r2() * (base - top), x = cx + (r2() * 2 - 1) * hw, sd = x < cx ? -1 : 1, len = 5 + r2() * 6;
        c.strokeStyle = x < cx ? rgba(0xb4dc96, 0.5) : rgba(0x5fa070, 0.35); c.lineWidth = 1.4;
        c.beginPath(); c.moveTo(x, y); c.lineTo(x + sd * len, y + len * 0.7); c.stroke();
      }
      c.restore();
    }
    // the electric garland wire (bulbs are live images), only where it lies on the needles
    c.save();
    c.beginPath();
    for (const tier of TIERS) { const p = tierPolygon(tier, b); c.moveTo(p[0].x, p[0].y); for (const q of p) c.lineTo(q.x, q.y); c.closePath(); }
    c.clip();
    c.strokeStyle = rgba(0x23382c, 0.9); c.lineWidth = 2.2; c.lineJoin = 'round';
    for (const row of lightRows()) {
      c.beginPath();
      row.forEach((p, i) => {
        const q = fromNorm(b, p.x, p.y);
        if (i === 0) c.moveTo(q.x, q.y);
        else { const pr2 = fromNorm(b, row[i - 1].x, row[i - 1].y); c.quadraticCurveTo((pr2.x + q.x) / 2, (pr2.y + q.y) / 2 + 7, q.x, q.y); }
      });
      c.stroke();
    }
    c.restore();
    // cool shadow side, warm lit side, paper stipple (tree texture is 1:1 with world units)
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0);
    const cw = Math.ceil(R.w * TREE_RES), ch = Math.ceil(R.h * TREE_RES);
    paintMasked(c, cw, ch, 'multiply', (m) => paintGradientRect(m, 0, 0, cw, ch, [[0, '#fff'], [0.55, 'rgb(246,244,250)'], [1, 'rgb(188,196,222)']], 90));
    paintMasked(c, cw, ch, 'source-over', (m) => {
      glowSpot(m, cw * 0.3, ch * 0.4, cw * 0.4, 0xffc070, 0.16);
      brushNoise(m, { x: 0, y: 0, w: cw, h: ch }, 0.07, { color: 0x0c2418, seed: 8, density: 3 });
      brushNoise(m, { x: 0, y: 0, w: cw, h: ch }, 0.05, { color: 0xd6f0b0, seed: 9, density: 2 });
    });
    c.restore();
  });
  return R;
}

// ───────────────────────── ornament box ─────────────────────────
export function paintBox(scene: Phaser.Scene, keyBack: string, keyFront: string, x0: number, x1: number, top: number, bottom: number, divX: number): void {
  const CARD = 0xc89a62, CARD_DARK = 0xa0743f, INSIDE = 0x7c5631;
  paintTexture(scene, keyBack, x0 - 30, top - 40, x1 - x0 + 60, bottom - top + 50, 1, (c) => {
    // open flaps
    c.fillStyle = rgba(CARD_DARK);
    c.beginPath(); c.moveTo(x0 + 8, top + 4); c.lineTo(x0 - 24, top - 30); c.lineTo(x0 + 70, top - 34); c.lineTo(x0 + 90, top + 4); c.fill();
    c.beginPath(); c.moveTo(x1 - 8, top + 4); c.lineTo(x1 + 24, top - 30); c.lineTo(x1 - 70, top - 34); c.lineTo(x1 - 90, top + 4); c.fill();
    rr(c, x0, top, x1 - x0, bottom - top, 18, rgba(CARD));
    rr(c, x0 + 12, top + 10, x1 - x0 - 24, bottom - top - 20, 12, rgba(INSIDE));
    // crumpled newspaper + cotton nests
    const r = rng(5);
    for (let i = 0; i < 46; i++) {
      const x = x0 + 24 + r() * (x1 - x0 - 48), y = top + 22 + r() * (bottom - top - 50);
      const cotton = r() < 0.3;
      c.fillStyle = cotton ? 'rgba(255,255,255,0.45)' : rgba(r() < 0.5 ? 0xb89870 : 0xa88a62, 0.85);
      c.beginPath(); c.ellipse(x, y, 12 + r() * 12, 8 + r() * 7, r() * 3, 0, Math.PI * 2); c.fill();
      if (!cotton) { c.strokeStyle = 'rgba(90,70,45,0.35)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(x - 8, y - 2); c.lineTo(x + 6, y + 1); c.moveTo(x - 6, y + 4); c.lineTo(x + 8, y + 5); c.stroke(); }
    }
    // cardboard divider for the tools compartment
    rr(c, divX - 6, top + 6, 12, bottom - top - 12, 5, rgba(CARD_DARK));
    rr(c, divX - 6, top + 6, 5, bottom - top - 12, 3, rgba(CARD));
  });
  paintTexture(scene, keyFront, x0, bottom - 40, x1 - x0, 42, 1, (c) => {
    rr(c, x0, bottom - 38, x1 - x0, 38, 14, rgba(CARD));
    rr(c, x0, bottom - 38, x1 - x0, 6, 3, rgba(0xdcb27a));
    c.strokeStyle = rgba(CARD_DARK, 0.8); c.lineWidth = 2; c.setLineDash([6, 6]);
    c.beginPath(); c.moveTo(x0 + 30, bottom - 18); c.lineTo(x1 - 30, bottom - 18); c.stroke(); c.setLineDash([]);
  });
}

/** Small light bulb (white, tinted at runtime) and the plug. */
export function paintSmall(scene: Phaser.Scene): void {
  paintTexture(scene, 'tree.bulb', 0, 0, 16, 26, 3, (c) => {
    rr(c, 4.5, 0, 7, 7, 2, rgba(0x2f3a33));
    c.fillStyle = '#fff'; c.beginPath(); c.ellipse(8, 15, 6, 9.5, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(0,0,0,0.18)'; c.beginPath(); c.ellipse(10, 17, 3.5, 7, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.95)'; c.beginPath(); c.ellipse(6, 12, 1.6, 3.4, 0, 0, Math.PI * 2); c.fill();
  });
  paintTexture(scene, 'tree.plug', 0, 0, 44, 60, 2, (c) => {
    rr(c, 14, 0, 4, 14, 2, rgba(0xb9c0cc)); rr(c, 26, 0, 4, 14, 2, rgba(0xb9c0cc));
    rr(c, 4, 12, 36, 30, 10, rgba(0x3b3b3b));
    rr(c, 8, 14, 8, 24, 4, 'rgba(255,255,255,0.25)');
    rr(c, 16, 40, 12, 20, 5, rgba(0x2c2c2c));
  });
}

// ───────────────────────── strands ─────────────────────────
export const BEAD_COLORS = [0xf2c14e, 0xd8434e, 0x4fa3e0, 0x6cc07a, 0xe9eef5];
const TINSEL_COLORS = [0xe8eef6, 0xc3cfdd, 0xffffff, 0xa9b7c8];

/** Points of a strand (display units) with an "on tree" flag per segment. */
export function strandPts(norm: Pt[], b: Box): Pt[] {
  return norm.map((p) => fromNorm(b, p.x, p.y));
}

/** Silver rain: a thin cord with many hanging threads, only where the cord lies on the tree. */
export function drawTinsel(c: Ctx, pts: Pt[], inside: (x: number, y: number) => boolean, scale: number, seed: number): void {
  const r = rng(seed);
  const step = 3.2 * scale;
  c.lineCap = 'round';
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], q = pts[i];
    const seg = Math.hypot(q.x - a.x, q.y - a.y);
    for (let d = 0; d < seg; d += step) {
      const x = a.x + ((q.x - a.x) * d) / seg, y = a.y + ((q.y - a.y) * d) / seg;
      if (!inside(x, y)) continue;
      const len = (16 + r() * 34) * scale;
      c.strokeStyle = rgba(TINSEL_COLORS[(r() * 4) | 0], 0.55 + r() * 0.4);
      c.lineWidth = Math.max(0.8, 1.3 * scale);
      c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + (r() - 0.5) * 6 * scale, y + len * 0.5, x + (r() - 0.5) * 8 * scale, y + len); c.stroke();
    }
  }
  c.strokeStyle = rgba(0xdfe6ef, 0.9); c.lineWidth = Math.max(1, 1.6 * scale);
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], q = pts[i];
    if (!inside((a.x + q.x) / 2, (a.y + q.y) / 2)) continue;
    c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(q.x, q.y); c.stroke();
  }
}

/** Glass bead garland. */
export function drawBeads(c: Ctx, pts: Pt[], inside: (x: number, y: number) => boolean, scale: number, seed: number): void {
  const step = 13 * scale, rad = 6 * scale;
  let k = seed % 5;
  c.strokeStyle = rgba(0xc9b38a, 0.8); c.lineWidth = Math.max(0.8, 1.2 * scale);
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], q = pts[i];
    if (!inside((a.x + q.x) / 2, (a.y + q.y) / 2)) continue;
    c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(q.x, q.y); c.stroke();
  }
  let carry = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], q = pts[i];
    const seg = Math.hypot(q.x - a.x, q.y - a.y);
    let d = carry;
    for (; d < seg; d += step) {
      const x = a.x + ((q.x - a.x) * d) / seg, y = a.y + ((q.y - a.y) * d) / seg;
      if (!inside(x, y)) { k++; continue; }
      const col = BEAD_COLORS[k++ % BEAD_COLORS.length];
      c.fillStyle = rgba(lerpColor(col, FOCAL.ink, 0.35)); c.beginPath(); c.arc(x + rad * 0.15, y + rad * 0.2, rad, 0, Math.PI * 2); c.fill();
      c.fillStyle = rgba(col); c.beginPath(); c.arc(x, y, rad, 0, Math.PI * 2); c.fill();
      if (scale > 0.4) { c.fillStyle = 'rgba(255,255,255,0.9)'; c.beginPath(); c.arc(x - rad * 0.35, y - rad * 0.35, rad * 0.3, 0, Math.PI * 2); c.fill(); }
    }
    carry = d - seg;
  }
}

