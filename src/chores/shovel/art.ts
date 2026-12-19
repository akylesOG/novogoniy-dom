/**
 * Original flat-rounded art for the shoveling chore, drawn with Graphics and baked into textures ONCE
 * (cached by key across restarts). Outdoor art is authored in daylight colors and tinted per phase.
 */
import Phaser from 'phaser';
import { PROP_FINISH, finishTex } from '../../scenes/map/canvas';
import type { FinishOpts } from '../../core/look';
import { FOCAL } from '../../core/style';
import type { Geo } from './geometry';
import { rng } from './geometry';

type G = Phaser.GameObjects.Graphics;
export const RES = 2;
/** Full-screen world layers are shown 1:1 on the 720-px-wide backing store: 1× looks the same as 2×. */
const BG_RES = 1;

/** Bake art drawn in WORLD coords inside box (x, y, w, h); returns an image placed over that box. */
export function bakeAt(scene: Phaser.Scene, key: string, x: number, y: number, w: number, h: number,
  draw: (g: G) => void, finish?: FinishOpts): Phaser.GameObjects.Image {
  if (!scene.textures.exists(key)) {
    const g = scene.make.graphics({}, false);
    g.save();
    g.scaleCanvas(BG_RES, BG_RES);
    g.translateCanvas(-x, -y);
    draw(g);
    g.restore();
    g.generateTexture(key, Math.ceil(w * BG_RES), Math.ceil(h * BG_RES));
    g.destroy();
    if (finish) finishTex(scene, key, finish);
  }
  return scene.add.image(x, y, key).setOrigin(0, 0).setScale(1 / BG_RES);
}

/** Bake a sprite texture drawn in local coords 0..w × 0..h (displayed at 1/RES → w×h game units). */
export function bakeSprite(scene: Phaser.Scene, key: string, w: number, h: number, draw: (g: G) => void, finish: FinishOpts | false = PROP_FINISH): void {
  if (scene.textures.exists(key)) return;
  const g = scene.make.graphics({}, false);
  g.save();
  g.scaleCanvas(RES, RES);
  draw(g);
  g.restore();
  g.generateTexture(key, Math.ceil(w * RES), Math.ceil(h * RES));
  g.destroy();
  if (finish) finishTex(scene, key, finish);
}

export function poly(g: G, pts: number[], color: number, alpha = 1): void {
  g.fillStyle(color, alpha);
  g.beginPath();
  g.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
  g.closePath();
  g.fillPath();
}

function rrect(g: G, x: number, y: number, w: number, h: number, r: number, color: number, alpha = 1): void {
  g.fillStyle(color, alpha);
  g.fillRoundedRect(x, y, w, h, Math.max(0.5, Math.min(r, w / 2 - 0.01, h / 2 - 0.01)));
}

// ── palette (daylight; phase tint multiplies) ────────────────────────────────────────────────
const SNOW = 0xffffff;
const SNOW_LUMP = 0xe9eff7;
const SNOW_SH = 0xc9d6e7;
const WOOD = 0xa8744e;
const WOOD_L = 0xbd8a5f;
const WOOD_D = 0x6f4329;
const WOOD_DD = 0x51301d;
const PINE = FOCAL.pine;
const PINE_L = FOCAL.pineLight;
const PINE_D = 0x24543e;
const BIRCH = 0xf2efe6;
const BIRCH_MARK = 0x3b3a42;
const TWIG = 0x6a564c;

// ── yard ground (snow field; tinted with the ground tint) ────────────────────────────────────
export function drawGround(g: G, geo: Geo, W: number): void {
  const { yTop, h } = geo;
  g.fillStyle(SNOW, 1);
  g.beginPath();
  g.moveTo(0, yTop + 6);
  for (let x = 0; x <= W; x += 24) g.lineTo(x, yTop + 4 - 7 * Math.sin(x * 0.017 + 0.8) - 4 * Math.sin(x * 0.043));
  g.lineTo(W, h);
  g.lineTo(0, h);
  g.closePath();
  g.fillPath();
  // soft undulations, flatter in the distance
  const r = rng(7);
  for (let i = 0; i < 46; i++) {
    const y = yTop + 30 + Math.pow(r(), 0.8) * (h - yTop - 30);
    const k = geo.s(y);
    const x = r() * W;
    if (Math.abs(x - geo.center(y)) < geo.half(y) + 30 * k) continue;
    const w = (90 + r() * 140) * k;
    g.fillStyle(SNOW_LUMP, 0.55);
    g.fillEllipse(x + 4 * k, y + 3 * k, w, w * 0.1);
    g.fillStyle(SNOW, 1);
    g.fillEllipse(x, y, w * 0.96, w * 0.09);
  }
  // drift along the fence foot
  for (let x = -20; x < W + 40; x += 46) {
    g.fillStyle(SNOW_LUMP, 1);
    g.fillEllipse(x + 8, geo.yFence + 6, 70, 12);
    g.fillStyle(SNOW, 1);
    g.fillEllipse(x, geo.yFence + 3, 64, 10);
  }
}

// ── path base: wooden boardwalk ("мостки") with trodden-snow borders (tinted exterior) ─────
export function drawPathBase(g: G, geo: Geo): void {
  const y0 = geo.yGate - 4, y1 = geo.yBottom + 70;
  poly(g, geo.polygon(14, y0, y1), 0xb9c6d8);
  poly(g, geo.polygon(4, y0, y1), 0xcbd5e3);
  // cut wall on the left (shadow), lit wall on the right
  for (let y = y0; y < y1; y += 3) {
    const k = geo.s(y), c = geo.center(y), hw = geo.half(y);
    g.fillStyle(0x9fb0c8, 1);
    g.fillRect(c - hw - 14 * k, y, 9 * k, 3.4);
    g.fillStyle(0xe4ebf4, 1);
    g.fillRect(c + hw + 6 * k, y, 8 * k, 3.4);
  }
  // under-plank shadow strip
  for (let y = y0; y < y1; y += 3) {
    const k = geo.s(y), c = geo.center(y), pw = geo.half(y) * 0.66;
    g.fillStyle(WOOD_DD, 1);
    g.fillRect(c - pw - 2 * k, y, pw * 2 + 4 * k, 3.4);
  }
  // planks across the path
  let y = y0 + 2, i = 0;
  const r = rng(11);
  while (y < y1) {
    const k = geo.s(y), step = 15 * k + 2;
    const c = geo.center(y + step / 2), pw = geo.half(y) * 0.66;
    const col = i % 3 === 0 ? WOOD_L : i % 3 === 1 ? WOOD : 0xb27e55;
    const jitter = (r() - 0.5) * 6 * k;
    rrect(g, c - pw + jitter, y, pw * 2, step - 2.2 * k, 3 * k, col);
    g.fillStyle(0xffffff, 0.18);
    g.fillRect(c - pw + jitter + 3 * k, y + 1, pw * 2 - 6 * k, Math.max(1, 2.2 * k));
    // frost dust at the plank ends
    g.fillStyle(0xf4f8fc, 0.75);
    g.fillEllipse(c - pw + jitter + 6 * k, y + step * 0.45, 16 * k, 5 * k);
    g.fillEllipse(c + pw + jitter - 8 * k, y + step * 0.5, 20 * k, 5 * k);
    if (r() < 0.25) g.fillEllipse(c + (r() - 0.5) * pw, y + step * 0.45, 26 * k, 4 * k);
    // nail heads
    g.fillStyle(WOOD_DD, 0.7);
    g.fillCircle(c - pw * 0.8 + jitter, y + step * 0.42, 1.4 * k + 0.4);
    g.fillCircle(c + pw * 0.8 + jitter, y + step * 0.42, 1.4 * k + 0.4);
    y += step;
    i++;
  }
}

/** The fresh-snow blanket that goes into the render texture (RT-local coords, origin = bx, by). */
export function drawSnowFill(g: G, geo: Geo, bx: number, by: number, seed: number, depth: number): void {
  const y0 = geo.yGate - 6, y1 = geo.yBottom + 70;
  const pts = geo.polygon(22, y0, y1).map((v, i) => (i % 2 ? v - by : v - bx));
  poly(g, pts, SNOW);
  const r = rng(seed);
  // a soft hollow where the buried path runs: faint blue on the left slope, bright on the right
  for (let y = y0 + 4; y < y1; y += 3) {
    const k = geo.s(y), c = geo.center(y) - bx, hw = geo.half(y);
    g.fillStyle(0xdfe7f2, 0.5);
    g.fillRect(c - hw - 6 * k, y - by, 30 * k, 3.4);
    g.fillStyle(0xe9eff7, 0.5);
    g.fillRect(c - hw + 24 * k, y - by, 26 * k, 3.4);
  }
  // gentle wind ripples (very flat, low contrast)
  for (let i = 0; i < 26; i++) {
    const y = y0 + 20 + Math.pow(r(), 0.8) * (y1 - y0 - 20);
    const k = geo.s(y);
    const x = geo.center(y) + (r() - 0.5) * 1.4 * geo.half(y);
    const w = (60 + r() * 80) * k * (0.8 + depth * 0.3);
    g.fillStyle(0xe6edf6, 0.7);
    g.fillEllipse(x - bx + 2 * k, y - by + 2.5 * k, w, w * 0.09);
    g.fillStyle(SNOW, 1);
    g.fillEllipse(x - bx - 2 * k, y - by, w * 0.92, w * 0.08);
  }
  // glints
  for (let i = 0; i < 70; i++) {
    const y = y0 + r() * (y1 - y0);
    const k = geo.s(y);
    const x = geo.center(y) + (r() - 0.5) * 1.9 * geo.half(y);
    g.fillStyle(i % 4 ? 0xdbe6f5 : 0xffffff, 1);
    g.fillCircle(x - bx, y - by, (0.8 + r() * 1.2) * (0.5 + k));
  }
}

/** The cut face under the snow surface: same outline, a little inset so it never peeks out. */
export function drawFaceFill(g: G, geo: Geo, bx: number, by: number): void {
  const pts = geo.polygon(12, geo.yGate - 6, geo.yBottom + 70).map((v, i) => (i % 2 ? v - by : v - bx));
  poly(g, pts, SNOW);
}

// ── fence + gate (far, small) ────────────────────────────────────────────────────────────────
export function drawFence(g: G, geo: Geo, W: number): void {
  const y = geo.yFence, k = geo.s(geo.yGate) * 1.05;
  const gx = geo.center(geo.yGate), gw = geo.half(geo.yGate) + 6;
  const ph = 62 * k, pw = 12 * k, gap = 18 * k;
  const runs: [number, number][] = [[-10, gx - gw - 8 * k], [gx + gw + 8 * k, W + 10]];
  for (const [x0, x1] of runs) {
    rrect(g, x0, y - ph * 0.72, x1 - x0, 6 * k, 3 * k, WOOD_D);
    rrect(g, x0, y - ph * 0.3, x1 - x0, 6 * k, 3 * k, WOOD_D);
    for (let x = x0 + 4; x < x1 - pw; x += gap) {
      const hh = ph * (0.94 + 0.06 * Math.sin(x * 0.7));
      rrect(g, x, y - hh, pw, hh, pw / 2, WOOD);
      g.fillStyle(WOOD_D, 0.35);
      g.fillRect(x + pw * 0.62, y - hh + pw * 0.5, pw * 0.38, hh - pw * 0.5);
      g.fillStyle(SNOW, 1);
      g.fillEllipse(x + pw / 2, y - hh + 1, pw * 1.35, pw * 0.75);
    }
  }
  // gate posts
  for (const sx of [-1, 1]) {
    const px = gx + sx * (gw + 4 * k) - 8 * k;
    rrect(g, px, y - ph * 1.25, 16 * k, ph * 1.25, 4 * k, WOOD_D);
    g.fillStyle(SNOW, 1);
    g.fillEllipse(px + 8 * k, y - ph * 1.25, 24 * k, 11 * k);
  }
  // the gate: boards + Z brace
  const x0 = gx - gw, x1 = gx + gw;
  for (let x = x0 + 2; x < x1 - 4; x += 13 * k) rrect(g, x, y - ph * 0.98, 11 * k, ph * 0.95, 3 * k, WOOD_L);
  rrect(g, x0, y - ph * 0.82, x1 - x0, 6 * k, 3 * k, WOOD_D);
  rrect(g, x0, y - ph * 0.28, x1 - x0, 6 * k, 3 * k, WOOD_D);
  g.lineStyle(5 * k, WOOD_D, 1);
  g.lineBetween(x0 + 4, y - ph * 0.3, x1 - 4, y - ph * 0.78);
  g.fillStyle(SNOW, 1);
  for (let x = x0 + 2; x < x1 - 4; x += 13 * k) g.fillEllipse(x + 5.5 * k, y - ph * 0.98, 13 * k, 7 * k);
  // ring handle
  g.lineStyle(2.2 * k, 0x4a4f5c, 1);
  g.strokeCircle(gx + gw * 0.55, y - ph * 0.55, 4 * k);
}

// ── trees ────────────────────────────────────────────────────────────────────────────────────
export function drawFir(g: G, x: number, base: number, h: number): void {
  const w = h * 0.52;
  rrect(g, x - h * 0.03, base - h * 0.12, h * 0.06, h * 0.14, h * 0.02, WOOD_D);
  const tiers = 5;
  for (let i = 0; i < tiers; i++) {
    const tTop = base - h + (i * h * 0.78) / tiers;
    const tBot = tTop + h * 0.3;
    const tw = w * (0.32 + (0.68 * (i + 1)) / tiers);
    const pts = [x, tTop, x + tw * 0.5, tBot, x + tw * 0.25, tBot - h * 0.025, x, tBot + h * 0.008, x - tw * 0.25, tBot - h * 0.025, x - tw * 0.5, tBot];
    poly(g, pts, i % 2 ? PINE : PINE_D);
    poly(g, [x, tTop, x + tw * 0.5, tBot, x + tw * 0.2, tBot - h * 0.02, x, tTop + h * 0.08], PINE_L, 0.55);
    // snow drape on the tier
    const sy = tTop + h * 0.1;
    g.fillStyle(SNOW, 1);
    g.fillEllipse(x - tw * 0.08, sy + h * 0.04, tw * 0.55, h * 0.05);
    g.fillEllipse(x - tw * 0.3, tBot - h * 0.035, tw * 0.3, h * 0.035);
    g.fillEllipse(x + tw * 0.32, tBot - h * 0.03, tw * 0.24, h * 0.03);
  }
  g.fillStyle(SNOW, 1);
  g.fillEllipse(x, base - h + h * 0.04, w * 0.16, h * 0.05);
}

export function drawBirch(g: G, x: number, base: number, h: number, lean = 0, seed = 1): void {
  const r = rng(seed);
  const w = h * 0.045;
  const at = (k: number) => ({ x: x + lean * k, y: base - h * k });
  // a few arching branches with long weeping strands
  for (let i = 0; i < 8; i++) {
    const k = 0.5 + 0.46 * (i / 7);
    const o = at(k);
    const side = i % 2 ? 1 : -1;
    const len = h * (0.16 + 0.1 * r()) * (1.25 - k * 0.6);
    const ex = o.x + side * len * 0.85, ey = o.y - len * (0.55 + 0.25 * r());
    const mx = o.x + side * len * 0.55, my = o.y - len * 0.6;
    g.lineStyle(Math.max(1.6, w * 0.17), TWIG, 1);
    g.lineBetween(o.x, o.y, mx, my);
    g.lineBetween(mx, my, ex, ey);
    g.lineStyle(1.1, TWIG, 0.55);
    const strands = h > 300 ? 6 : 3;
    for (let j = 0; j < strands; j++) {
      const f = 0.25 + (j * 0.75) / strands;
      const px = f < 0.62 ? o.x + (mx - o.x) * (f / 0.62) : mx + (ex - mx) * ((f - 0.62) / 0.38);
      const py = f < 0.62 ? o.y + (my - o.y) * (f / 0.62) : my + (ey - my) * ((f - 0.62) / 0.38);
      const dl = len * (0.3 + 0.25 * r());
      g.lineBetween(px, py, px + side * dl * 0.18, py + dl);
    }
    g.fillStyle(SNOW, 1);
    g.fillEllipse((o.x + mx) / 2, (o.y + my) / 2 - 1.5, len * 0.32, Math.max(2.5, w * 0.2));
  }
  // trunk (tapered)
  const top = base - h;
  poly(g, [x - w / 2, base, x + w / 2, base, x + lean + w * 0.16, top, x + lean - w * 0.16, top], BIRCH);
  poly(g, [x + w * 0.1, base, x + w / 2, base, x + lean + w * 0.16, top, x + lean + w * 0.02, top], 0xd9d5cb);
  // marks
  for (let i = 0; i < 18; i++) {
    const k = r() * 0.95;
    const yy = base - h * k;
    const ww = w * (1 - k * 0.65);
    const cx = x + lean * k;
    g.fillStyle(BIRCH_MARK, 1);
    g.fillRoundedRect(cx - ww / 2 + (r() < 0.5 ? 0 : ww * 0.45), yy, ww * (0.25 + 0.3 * r()), Math.max(2, ww * 0.11), 1);
  }
  // snow at the foot
  g.fillStyle(SNOW_SH, 1);
  g.fillEllipse(x + 4, base + 3, w * 3.4, w * 0.9);
  g.fillStyle(SNOW, 1);
  g.fillEllipse(x, base, w * 3.2, w * 0.9);
}

/** Wooden bird feeder (кормушка) on a post. */
export function drawFeeder(g: G, x: number, base: number, k: number): void {
  rrect(g, x - 5 * k, base - 130 * k, 10 * k, 130 * k, 4 * k, WOOD_D);
  rrect(g, x - 34 * k, base - 132 * k, 68 * k, 10 * k, 4 * k, WOOD);
  rrect(g, x - 30 * k, base - 176 * k, 6 * k, 46 * k, 3 * k, WOOD_D);
  rrect(g, x + 24 * k, base - 176 * k, 6 * k, 46 * k, 3 * k, WOOD_D);
  poly(g, [x - 44 * k, base - 172 * k, x, base - 200 * k, x + 44 * k, base - 172 * k, x + 38 * k, base - 166 * k, x - 38 * k, base - 166 * k], WOOD);
  g.fillStyle(SNOW, 1);
  g.fillEllipse(x, base - 186 * k, 84 * k, 22 * k);
  g.fillEllipse(x - 8 * k, base - 134 * k, 30 * k, 7 * k);
  g.fillStyle(0x2c2a30, 1);
  for (const dx of [-16, -6, 4, 14]) g.fillEllipse(x + dx * k, base - 134 * k, 5 * k, 3 * k);
  g.fillStyle(SNOW_SH, 1);
  g.fillEllipse(x + 4 * k, base + 2 * k, 44 * k, 10 * k);
  g.fillStyle(SNOW, 1);
  g.fillEllipse(x, base, 40 * k, 9 * k);
}

/** Starling house on a birch (скворечник) */
export function drawBirdhouse(g: G, x: number, y: number, k: number): void {
  rrect(g, x - 16 * k, y - 22 * k, 32 * k, 44 * k, 5 * k, WOOD);
  g.fillStyle(WOOD_D, 0.35);
  g.fillRect(x + 6 * k, y - 22 * k, 10 * k, 44 * k);
  poly(g, [x - 22 * k, y - 18 * k, x, y - 36 * k, x + 22 * k, y - 18 * k], WOOD_D);
  g.fillStyle(SNOW, 1);
  g.fillEllipse(x, y - 30 * k, 40 * k, 12 * k);
  g.fillStyle(0x2a2420, 1);
  g.fillCircle(x, y - 6 * k, 6 * k);
  g.fillStyle(WOOD_D, 1);
  g.fillRect(x - 1.5 * k, y + 4 * k, 3 * k, 7 * k);
}

export function drawBush(g: G, x: number, y: number, k: number): void {
  g.lineStyle(2.5 * k, TWIG, 1);
  for (let i = -3; i <= 3; i++) g.lineBetween(x + i * 4 * k, y, x + i * 13 * k, y - (30 + 10 * Math.cos(i)) * k);
  g.fillStyle(SNOW_SH, 1);
  g.fillEllipse(x + 4 * k, y + 2 * k, 90 * k, 26 * k);
  g.fillStyle(SNOW, 1);
  g.fillEllipse(x, y - 2 * k, 84 * k, 24 * k);
  g.fillEllipse(x - 10 * k, y - 22 * k, 40 * k, 14 * k);
  g.fillEllipse(x + 16 * k, y - 18 * k, 30 * k, 11 * k);
  // rowan berries
  g.fillStyle(0xd8434e, 1);
  for (const [dx, dy] of [[-22, -12], [-17, -16], [-13, -10], [20, -8], [25, -12]]) g.fillCircle(x + dx * k, y + dy * k, 3.2 * k);
}

// ── porch steps, railing (focal wood) ────────────────────────────────────────────────────────
export interface StepsLayout { treads: { y: number; h: number; x0: number; x1: number }[]; cx: number }

export function stepsLayout(geo: Geo): StepsLayout {
  const cx = geo.center(geo.yBottom);
  const y0 = geo.yBottom + 4, y1 = geo.yPorch;
  const n = 3, th = (y1 - y0) / n;
  const treads = [];
  for (let i = 0; i < n; i++) {
    const hw = 176 + i * 8;
    treads.push({ y: y0 + i * th + 6, h: th - 8, x0: cx - hw, x1: cx + hw });
  }
  return { treads, cx };
}

export function drawSteps(g: G, geo: Geo, W: number, H: number): void {
  const L = stepsLayout(geo);
  const t0 = L.treads[0], tn = L.treads[L.treads.length - 1];
  // shadowy well under the steps + stringers
  poly(g, [t0.x0 - 18, t0.y - 8, t0.x1 + 18, t0.y - 8, tn.x1 + 26, geo.yPorch + 4, tn.x0 - 26, geo.yPorch + 4], WOOD_DD);
  for (const tr of L.treads) {
    // drop shadow (the gap above = the step down, seen from above)
    rrect(g, tr.x0 - 4, tr.y - 7, tr.x1 - tr.x0 + 8, 9, 4, 0x3a2416, 0.85);
    rrect(g, tr.x0, tr.y, tr.x1 - tr.x0, tr.h, 8, WOOD);
    rrect(g, tr.x0, tr.y, tr.x1 - tr.x0, tr.h * 0.3, 6, WOOD_L);
    g.fillStyle(WOOD_D, 0.6);
    g.fillRect(tr.x0 + 8, tr.y + tr.h * 0.5, tr.x1 - tr.x0 - 16, 2);
    // snow tucked at both ends
    g.fillStyle(SNOW, 1);
    g.fillEllipse(tr.x0 + 14, tr.y + tr.h * 0.3, 34, tr.h * 0.42);
    g.fillEllipse(tr.x1 - 16, tr.y + tr.h * 0.3, 40, tr.h * 0.46);
  }
  // side stringers
  for (const sx of [-1, 1]) {
    const xa = (sx < 0 ? t0.x0 : t0.x1) + sx * 4, xb = (sx < 0 ? tn.x0 : tn.x1) + sx * 10;
    poly(g, [xa - 12, t0.y - 12, xa + 12, t0.y - 12, xb + 14, geo.yPorch + 4, xb - 14, geo.yPorch + 4], WOOD_D);
    poly(g, [xa - 12, t0.y - 12, xa - 4, t0.y - 12, xb - 6, geo.yPorch + 4, xb - 14, geo.yPorch + 4], WOOD, 0.8);
  }
  // porch floor (nearest), full width
  rrect(g, -20, geo.yPorch, W + 40, H - geo.yPorch + 20, 10, WOOD);
  for (let y = geo.yPorch + 16; y < H; y += 22) {
    g.fillStyle(WOOD_D, 0.55);
    g.fillRect(0, y, W, 2.5);
  }
  rrect(g, -20, geo.yPorch - 4, W + 40, 12, 6, WOOD_D);
  // railing beyond the steps: balusters along the porch edge
  for (const [x0, x1] of [[-10, t0.x0 - 60], [t0.x1 + 60, W + 10]] as [number, number][]) {
    const top = geo.yPorch - 88;
    for (let x = x0 + 8; x < x1 - 6; x += 30) {
      rrect(g, x, top + 10, 14, 86, 6, WOOD);
      g.fillStyle(WOOD_D, 0.4);
      g.fillRect(x + 9, top + 14, 5, 80);
    }
    rrect(g, x0, top, x1 - x0, 18, 8, WOOD_D);
    rrect(g, x0, top, x1 - x0, 7, 4, WOOD_L);
    // snow on the hand rail
    g.fillStyle(SNOW, 1);
    for (let x = x0 + 14; x < x1 - 10; x += 34) g.fillEllipse(x, top - 1, 44, 12);
  }
  // newel posts at the top of the steps (porch corners) and at the bottom
  for (const sx of [-1, 1]) {
    const xp = sx < 0 ? tn.x0 - 50 : tn.x1 + 50;
    const xq = sx < 0 ? t0.x0 - 32 : t0.x1 + 32;
    // hand rail sloping down to the lower post
    g.lineStyle(14, WOOD_D, 1);
    g.lineBetween(xq, t0.y - 64, xp, geo.yPorch - 92);
    g.lineStyle(5, WOOD_L, 1);
    g.lineBetween(xq - 2, t0.y - 68, xp - 2, geo.yPorch - 96);
    // balusters under the sloped rail
    for (let k = 0.15; k < 0.95; k += 0.22) {
      const bx = xq + (xp - xq) * k, by = t0.y - 64 + (geo.yPorch - 92 - (t0.y - 64)) * k;
      rrect(g, bx - 5, by, 10, (t0.y - 4 + (geo.yPorch - t0.y) * k) - by, 4, WOOD);
    }
    rrect(g, xq - 11, t0.y - 80, 22, 84, 6, WOOD_D);
    rrect(g, xq - 11, t0.y - 80, 9, 84, 4, WOOD);
    g.fillStyle(SNOW, 1);
    g.fillEllipse(xq, t0.y - 80, 32, 14);
    rrect(g, xp - 14, geo.yPorch - 108, 28, 110, 7, WOOD_D);
    rrect(g, xp - 14, geo.yPorch - 108, 11, 110, 5, WOOD);
    g.fillStyle(SNOW, 1);
    g.fillEllipse(xp, geo.yPorch - 108, 40, 17);
  }
}

// ── sprites (local coords) ───────────────────────────────────────────────────────────────────
/** Classic Soviet wide snow shovel, pointing UP. 170×270; blade center at (85, 34). */
export const SHOVEL = { w: 170, h: 270, bx: 85, by: 34, bladeW: 150, bladeD: 44 };
export function drawShovel(g: G): void {
  const { bx, by } = SHOVEL;
  // handle
  rrect(g, bx - 7, by + 6, 14, 230, 7, 0xb98552);
  rrect(g, bx - 7, by + 6, 5, 230, 3, 0xd8a774);
  rrect(g, bx - 9, by + 220, 18, 26, 8, 0x8a5a3c);
  // metal braces
  g.lineStyle(5, 0x8f9bab, 1);
  g.lineBetween(bx, by + 70, bx - 40, by + 16);
  g.lineBetween(bx, by + 70, bx + 40, by + 16);
  // blade: red back rim, blue body, light front lip
  rrect(g, bx - 75, by - 22, 150, 48, 12, 0xb8333f);
  rrect(g, bx - 72, by - 24, 144, 42, 11, 0x3d6fb6);
  rrect(g, bx - 66, by - 20, 132, 12, 6, 0x6f9bd6);
  rrect(g, bx - 74, by - 30, 148, 11, 5, 0xc9d3de);
  rrect(g, bx - 74, by - 30, 148, 4, 2, 0xeef2f6);
  // rivets
  g.fillStyle(0x23467e, 1);
  for (const dx of [-52, -18, 18, 52]) g.fillCircle(bx + dx, by + 10, 2.6);
  // handle socket
  rrect(g, bx - 12, by + 4, 24, 22, 8, 0x8f9bab);
}

/** Snow mound pushed in front of the blade, 160×84, base at bottom center. */
export function drawMound(g: G): void {
  g.fillStyle(0xb3c3d9, 0.9);
  g.fillEllipse(80, 70, 156, 24);
  g.fillStyle(0xc6d3e5, 1);
  g.fillEllipse(80, 58, 148, 40);
  g.fillCircle(52, 44, 28);
  g.fillCircle(88, 34, 32);
  g.fillCircle(120, 48, 24);
  g.fillStyle(SNOW, 1);
  g.fillEllipse(74, 54, 124, 32);
  g.fillCircle(50, 40, 23);
  g.fillCircle(84, 30, 26);
  g.fillCircle(116, 44, 17);
  g.fillStyle(0xffffff, 1);
  g.fillEllipse(80, 16, 22, 8);
  g.fillStyle(0xd3def0, 1);
  g.fillCircle(60, 40, 2.6);
  g.fillCircle(108, 40, 2.2);
}

/** Side pile (thrown snow), 150×100, base at bottom center: a low, lumpy snowbank shaded so it reads on snow. */
export function drawPile(g: G): void {
  g.fillStyle(0xa9bad2, 0.85);
  g.fillEllipse(78, 90, 150, 18);
  // shaded body
  g.fillStyle(0xc3d1e4, 1);
  g.fillEllipse(76, 76, 144, 34);
  g.fillEllipse(58, 62, 84, 40);
  g.fillEllipse(100, 58, 80, 44);
  // lit top
  g.fillStyle(SNOW, 1);
  g.fillEllipse(70, 72, 124, 26);
  g.fillEllipse(54, 58, 72, 32);
  g.fillEllipse(94, 52, 68, 36);
  g.fillStyle(0xffffff, 1);
  g.fillEllipse(88, 40, 34, 10);
  g.fillEllipse(50, 48, 24, 8);
  // a few crumbs at the foot
  g.fillStyle(0xc3d1e4, 1);
  g.fillEllipse(140, 86, 14, 7);
  g.fillEllipse(14, 84, 12, 6);
  g.fillStyle(0xd3def0, 1);
  g.fillCircle(66, 56, 2.4);
  g.fillCircle(108, 60, 2);
}

/** Feathered blade-shaped erase brush (white with alpha falloff), 128×48. */
export function makeBrush(scene: Phaser.Scene, key: string): void {
  if (scene.textures.exists(key)) return;
  const ct = scene.textures.createCanvas(key, 128, 48);
  if (!ct) return;
  const c = ct.getContext();
  const steps = 7;
  for (let i = 0; i < steps; i++) {
    const inset = (steps - 1 - i) * 1.6;
    c.fillStyle = `rgba(255,255,255,${i === steps - 1 ? 1 : 0.22})`;
    const x = inset, y = inset, w = 128 - inset * 2, h = 48 - inset * 2, r = Math.min(16, h / 2);
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
    c.fill();
  }
  ct.refresh();
}

// discoveries (≈ 64×64 local)
export function drawMitten(g: G): void {
  rrect(g, 14, 8, 36, 44, 16, 0xd8434e);
  g.fillStyle(0xd8434e, 1);
  g.fillEllipse(48, 26, 18, 24);
  g.fillStyle(0xb8333f, 1);
  g.fillEllipse(44, 30, 10, 16);
  rrect(g, 12, 46, 40, 14, 6, 0xf4f1ea);
  g.fillStyle(0xf4f1ea, 1);
  for (const [x, y] of [[24, 20], [36, 26], [26, 34], [36, 14]]) {
    g.fillCircle(x, y, 2.4);
    g.fillRect(x - 5, y - 0.8, 10, 1.6);
    g.fillRect(x - 0.8, y - 5, 1.6, 10);
  }
  g.fillStyle(0xffffff, 0.5);
  g.fillEllipse(22, 14, 8, 5);
}

export function drawApple(g: G): void {
  g.fillStyle(0xb8333f, 1);
  g.fillCircle(32, 36, 22);
  g.fillStyle(0xd8434e, 1);
  g.fillCircle(29, 34, 19);
  g.fillStyle(0x9fbe4a, 1);
  g.fillEllipse(40, 42, 14, 12);
  g.fillStyle(0x5e3b27, 1);
  g.fillRect(31, 10, 3, 9);
  g.fillStyle(0x4f8f5f, 1);
  g.fillEllipse(41, 13, 14, 7);
  // frost
  g.fillStyle(0xeaf3ff, 0.85);
  g.fillEllipse(23, 24, 12, 7);
  g.fillCircle(18, 38, 2);
  g.fillCircle(42, 30, 1.6);
}

export function drawSeeds(g: G): void {
  g.fillStyle(0xd9cdb8, 1);
  g.fillEllipse(32, 44, 56, 18);
  const r = rng(5);
  for (let i = 0; i < 34; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r());
    const x = 32 + Math.cos(a) * d * 24, y = 40 + Math.sin(a) * d * 8 - (1 - d) * 8;
    g.fillStyle(i % 3 ? 0x2c2a30 : 0x55505a, 1);
    g.fillEllipse(x, y, 6, 3.6);
    g.fillStyle(0xbfb8ad, 1);
    g.fillRect(x - 2, y - 0.4, 4, 0.8);
  }
}

export function drawStar(g: G): void {
  g.fillStyle(0xc9952e, 1);
  starPath(g, 32, 34, 28, 13);
  g.fillStyle(FOCAL.gold, 1);
  starPath(g, 32, 32, 26, 12);
  g.fillStyle(0xffe7a1, 1);
  starPath(g, 29, 28, 10, 5);
}

function starPath(g: G, cx: number, cy: number, R: number, r: number): void {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, rad = i % 2 ? r : R;
    if (i === 0) g.moveTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
    else g.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
  }
  g.closePath();
  g.fillPath();
}

/** Bullfinch (снегирь), 64×56, facing right, feet at (32, 52). `wingUp` = flying frame. */
export function drawBullfinch(g: G, wingUp: boolean): void {
  // tail
  poly(g, [10, 30, 0, 26, 2, 36, 14, 38], 0x2a2f3a);
  // body
  g.fillStyle(0x6f7a8a, 1);
  g.fillEllipse(28, 30, 36, 26);
  // red breast
  g.fillStyle(0xe0533d, 1);
  g.fillEllipse(36, 36, 28, 22);
  g.fillStyle(0xf07a5c, 1);
  g.fillEllipse(38, 32, 14, 9);
  // head + black cap
  g.fillStyle(0x6f7a8a, 1);
  g.fillCircle(44, 20, 11);
  g.fillStyle(0xe0533d, 1);
  g.fillEllipse(47, 25, 14, 9);
  g.fillStyle(0x2a2f3a, 1);
  g.fillEllipse(44, 14, 20, 11);
  g.fillCircle(54, 22, 4);
  poly(g, [52, 19, 60, 22, 52, 25], 0x2a2f3a);
  g.fillStyle(0xffffff, 1);
  g.fillCircle(48, 18, 1.4);
  // wing
  if (wingUp) {
    poly(g, [18, 24, 30, 2, 40, 8, 32, 26], 0x2a2f3a);
    poly(g, [24, 18, 32, 8, 35, 11, 29, 20], 0xf4f1ea);
  } else {
    g.fillStyle(0x2a2f3a, 1);
    g.fillEllipse(24, 30, 24, 13);
    g.fillStyle(0xf4f1ea, 1);
    g.fillRect(16, 27, 16, 3);
  }
  // feet
  g.lineStyle(2, 0x3b3a42, 1);
  g.lineBetween(30, 42, 29, 52);
  g.lineBetween(36, 42, 37, 52);
}

/** Enamel bucket with sand, 90×90; base at bottom center. */
export function drawBucket(g: G): void {
  poly(g, [12, 24, 78, 24, 70, 84, 20, 84], 0x7fb0d6);
  poly(g, [50, 24, 78, 24, 70, 84, 54, 84], 0x6798c2);
  g.fillStyle(0xffffff, 0.8);
  g.fillCircle(34, 52, 9);
  g.fillStyle(0xd8434e, 1);
  g.fillCircle(30, 50, 3);
  g.fillCircle(38, 50, 3);
  g.fillCircle(34, 56, 3);
  g.fillStyle(0xf2c14e, 1);
  g.fillCircle(34, 52, 2);
  rrect(g, 10, 82, 70, 6, 3, 0x4f79a3);
  g.fillStyle(0x4f79a3, 1);
  g.fillEllipse(45, 24, 70, 14);
  g.fillStyle(0xc49a62, 1);
  g.fillEllipse(45, 25, 62, 10);
  g.fillStyle(0xa77f4c, 1);
  for (const [x, y] of [[30, 25], [44, 23], [58, 26], [50, 27], [38, 27]]) g.fillCircle(x, y, 1.6);
  g.lineStyle(3, 0x4f5868, 1);
  g.beginPath();
  g.arc(45, 26, 34, Math.PI * 1.05, Math.PI * 1.95, false);
  g.strokePath();
  // scoop
  rrect(g, 56, 6, 8, 22, 4, 0x8a5a3c);
}

/** Sand speckle patch strewn on a tread, 200×36. */
export function drawSand(g: G, seed: number): void {
  const r = rng(seed);
  for (let i = 0; i < 120; i++) {
    const x = 6 + r() * 188, y = 6 + r() * 24;
    const edge = Math.min(x, 200 - x) / 40;
    if (r() > Math.min(1, edge + 0.3)) continue;
    g.fillStyle(i % 5 === 0 ? 0x8a6a44 : i % 3 ? 0xd2a96f : 0xb8895a, 0.95);
    g.fillCircle(x, y, 0.8 + r() * 1.3);
  }
}
