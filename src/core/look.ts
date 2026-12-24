/**
 * LOOK — shared "painterly cinematic" layer (see docs/STYLE.md §1–2 and §10). Reusable by every scene.
 *
 *  Runtime (per scene, cheap):
 *    applyCinematicLook(scene, opts?)   camera vignette + colour grade (ColorMatrix) + paper/film grain overlay
 *    addLampGlow(scene, x, y, color, size, opts?)   ADD-blend halo + core + gentle flicker
 *    addLightSpill(scene, x, y, w, h, color, alpha, depth)   soft light trapezoid (window light on snow)
 *    addSnowStreaks(scene, opts?)       pooled, motion-streaked foreground flakes
 *
 *  Baked-art painting helpers (CanvasRenderingContext2D, run ONCE while baking a texture, STYLE §9):
 *    paintGradientRect / paintGradientPoly   multi-stop gradient fill at any angle
 *    paintSoftShadow    blurred drop/cast shadow of a polygon
 *    rimLight           thin lit edge on one side of a polygon
 *    brushNoise         stipple / dry-brush texture (use inside a clip, or with paintMasked)
 *    glowSpot           additive radial light spot
 *    paintMasked        run any blend-mode painting but keep only where the art already has pixels
 *    reliefShade        automatic volume: top-lit bevel + cool shadow on every flat colour region (the big one)
 *    paintFinish        reliefShade + gradient + grain in one call (used by hub/paint.ts `bake(..., finish)`)
 *
 * Everything static is baked at 1×; only the camera carries filters.
 */
import Phaser from 'phaser';
import type { DayPhase } from './clock';
import { phase as clockPhase } from './clock';
import { quality } from './quality';
import { H, W, lerpColor } from './style';

export type Ctx = CanvasRenderingContext2D;
export type Stop = [offset: number, color: number | string, alpha?: number];

// ───────────────────────────── colour utils ─────────────────────────────

export const cssRgba = (c: number | string, a = 1): string => {
  if (typeof c === 'string') return c;
  return `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${a})`;
};

function seeded(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

// ───────────────────────────── gradient helpers ─────────────────────────────

/** Gradient along `angleDeg` (0 = left→right, 90 = top→bottom) spanning the rect. */
export function makeGradient(ctx: Ctx, x: number, y: number, w: number, h: number, stops: Stop[], angleDeg = 90): CanvasGradient {
  const a = (angleDeg * Math.PI) / 180;
  const dx = Math.cos(a), dy = Math.sin(a);
  const half = (Math.abs(w * dx) + Math.abs(h * dy)) / 2;
  const cx = x + w / 2, cy = y + h / 2;
  const g = ctx.createLinearGradient(cx - dx * half, cy - dy * half, cx + dx * half, cy + dy * half);
  for (const [o, c, al] of stops) g.addColorStop(Math.max(0, Math.min(1, o)), cssRgba(c, al ?? 1));
  return g;
}

export function paintGradientRect(ctx: Ctx, x: number, y: number, w: number, h: number, stops: Stop[], angleDeg = 90): void {
  ctx.fillStyle = makeGradient(ctx, x, y, w, h, stops, angleDeg);
  ctx.fillRect(x, y, w, h);
}

export function polyPath(ctx: Ctx, pts: number[]): void {
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
}

function bounds(pts: number[]): [number, number, number, number] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < pts.length; i += 2) { x0 = Math.min(x0, pts[i]); x1 = Math.max(x1, pts[i]); y0 = Math.min(y0, pts[i + 1]); y1 = Math.max(y1, pts[i + 1]); }
  return [x0, y0, x1 - x0, y1 - y0];
}

export function paintGradientPoly(ctx: Ctx, pts: number[], stops: Stop[], angleDeg = 90): void {
  const [x, y, w, h] = bounds(pts);
  polyPath(ctx, pts);
  ctx.fillStyle = makeGradient(ctx, x, y, w, h, stops, angleDeg);
  ctx.fill();
}

/** Blurred shadow of a polygon (offset dx,dy). Draws only the shadow, not the polygon. */
export function paintSoftShadow(ctx: Ctx, pts: number[], color: number | string = 0x1a2250, alpha = 0.4, blur = 10, dx = 6, dy = 8): void {
  ctx.save();
  const far = 4000;
  ctx.shadowColor = cssRgba(color, alpha);
  ctx.shadowBlur = blur;
  ctx.shadowOffsetX = dx + far;
  ctx.shadowOffsetY = dy;
  ctx.translate(-far, 0);
  polyPath(ctx, pts);
  ctx.fillStyle = '#000';
  ctx.fill();
  ctx.restore();
}

/** Thin lit edge of a polygon on one side (moon / lamp rim light). Draws only the rim, clipped to the polygon. */
export function rimLight(ctx: Ctx, pts: number[], color: number | string = 0xcfe0ff, side: 'left' | 'right' | 'top' | 'bottom' = 'right', width = 3, alpha = 0.6): void {
  const [bx, by, bw, bh] = bounds(pts);
  const pad = 8;
  const c = document.createElement('canvas');
  c.width = Math.ceil(bw + pad * 2); c.height = Math.ceil(bh + pad * 2);
  const t = c.getContext('2d')!;
  t.translate(pad - bx, pad - by);
  polyPath(t, pts);
  t.fillStyle = cssRgba(color, alpha);
  t.fill();
  const [ox, oy] = side === 'right' ? [-width, 0] : side === 'left' ? [width, 0] : side === 'top' ? [0, width] : [0, -width];
  t.globalCompositeOperation = 'destination-out';
  t.translate(ox, oy);
  t.shadowColor = '#000'; t.shadowBlur = width * 0.6;
  polyPath(t, pts);
  t.fillStyle = '#000';
  t.fill();
  ctx.drawImage(c, bx - pad, by - pad);
}

/** Dry-brush / stipple dabs inside `area` (clip first if you need a shape). */
export function brushNoise(ctx: Ctx, area: { x: number; y: number; w: number; h: number }, alpha = 0.08,
  o: { color?: number | string; seed?: number; density?: number; size?: number } = {}): void {
  const r = seeded(o.seed ?? 7);
  const n = Math.round((area.w * area.h / 1000) * (o.density ?? 6));
  const size = o.size ?? 2.4;
  ctx.save();
  ctx.fillStyle = cssRgba(o.color ?? 0x000000, alpha);
  for (let i = 0; i < n; i++) {
    const x = area.x + r() * area.w, y = area.y + r() * area.h;
    const w = size * (0.6 + r() * 1.8), h = size * (0.35 + r() * 0.7);
    ctx.globalAlpha = 0.35 + r() * 0.65;
    ctx.fillRect(x, y, w, h);
  }
  ctx.restore();
}

/** Additive radial light spot. */
export function glowSpot(ctx: Ctx, x: number, y: number, r: number, color: number | string = 0xffc76b, alpha = 0.6): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, cssRgba(color, alpha));
  g.addColorStop(0.35, cssRgba(color, alpha * 0.4));
  g.addColorStop(1, cssRgba(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.restore();
}

/**
 * Paint with ANY blend mode (multiply / overlay / soft-light / screen / lighter …) but keep the result only where the
 * art already has pixels (and with its alpha). `fn` receives ctx with the blend mode already set.
 */
export function paintMasked(ctx: Ctx, w: number, h: number, blend: GlobalCompositeOperation, fn: (ctx: Ctx) => void): void {
  const copy = document.createElement('canvas');
  copy.width = w; copy.height = h;
  copy.getContext('2d')!.drawImage(ctx.canvas, 0, 0);
  ctx.save();
  ctx.globalCompositeOperation = blend;
  fn(ctx);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.drawImage(copy, 0, 0);
  ctx.restore();
}

// ───────────────────────────── relief shading ─────────────────────────────

export interface ReliefOpts {
  /** top highlight strength 0..1 (default 0.22) and colour (default warm cream) */
  hi?: number; hiColor?: number;
  /** bottom/underside shadow strength 0..1 (default 0.3) and colour (default cool indigo) */
  lo?: number; loColor?: number;
  /** regions shorter than this (px) get a smooth top→bottom bevel; taller ones get a thin rim + base shadow */
  maxSeg?: number;
  rim?: number; shadowPx?: number;
  /** colour-difference threshold that splits regions (default 34) */
  threshold?: number;
  /** extra per-pixel noise amplitude (0..1, default 0.03) */
  grain?: number;
}

/**
 * Automatic painterly volume for flat-colour baked art: walks every column, splits it into flat-colour runs,
 * and gives each run a lit top edge (warm) and a cool shadowed underside. Turns logs into cylinders, snow
 * caps into soft mounds, planks into boards — without touching the drawing code. ~20–40 ms for 720×800.
 */
export function reliefShade(ctx: Ctx, w: number, h: number, o: ReliefOpts = {}): void {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const hi = o.hi ?? 0.22, lo = o.lo ?? 0.3;
  const hc = [(o.hiColor ?? 0xfff0d6) >> 16 & 255, (o.hiColor ?? 0xfff0d6) >> 8 & 255, (o.hiColor ?? 0xfff0d6) & 255];
  const lc = [(o.loColor ?? 0x2a2f66) >> 16 & 255, (o.loColor ?? 0x2a2f66) >> 8 & 255, (o.loColor ?? 0x2a2f66) & 255];
  const maxSeg = o.maxSeg ?? 56, rim = o.rim ?? 5, shP = o.shadowPx ?? 16, thr = (o.threshold ?? 34) * 3;
  const grain = (o.grain ?? 0.03) * 255;
  const r = seeded(99);
  for (let x = 0; x < w; x++) {
    let y = 0;
    while (y < h) {
      let i = (y * w + x) * 4;
      if (d[i + 3] < 12) { y++; continue; }
      const start = y;
      let pr = d[i], pg = d[i + 1], pb = d[i + 2];
      y++;
      while (y < h) {
        i = (y * w + x) * 4;
        if (d[i + 3] < 12) break;
        if (Math.abs(d[i] - pr) + Math.abs(d[i + 1] - pg) + Math.abs(d[i + 2] - pb) > thr) break;
        pr = d[i]; pg = d[i + 1]; pb = d[i + 2];
        y++;
      }
      const len = y - start;
      if (len < 3) continue;
      for (let yy = start; yy < y; yy++) {
        const k = (yy * w + x) * 4;
        let ha: number, la: number;
        if (len <= maxSeg) {
          const t = (yy - start + 0.5) / len;
          ha = hi * Math.pow(1 - t, 2.4);
          la = lo * Math.pow(t, 2.2);
        } else {
          ha = hi * Math.pow(Math.max(0, 1 - (yy - start) / rim), 2);
          la = lo * Math.pow(Math.max(0, 1 - (y - 1 - yy) / shP), 1.7);
        }
        const n = (r() - 0.5) * grain;
        for (let c = 0; c < 3; c++) {
          let v = d[k + c];
          v += (hc[c] - v) * ha;
          v += (lc[c] - v) * la;
          d[k + c] = v + n;
        }
      }
    }
  }
  ctx.putImageData(img, 0, 0);
}

export interface FinishOpts {
  relief?: ReliefOpts | false;
  /** multiply-blend gradient over the art (shadow falls bottom/left, light top/right…) */
  gradient?: { stops: Stop[]; angle?: number; blend?: GlobalCompositeOperation };
  /** extra masked painting after relief (glow spots, rim light, …) */
  extra?: (ctx: Ctx, w: number, h: number) => void;
  /** dry-brush stipple alpha (0 = off) */
  brush?: number;
  seed?: number;
}

/** Convenience: relief → gradient → brush stipple → extra, all confined to the art's own pixels. */
export function paintFinish(ctx: Ctx, w: number, h: number, o: FinishOpts = {}): void {
  if (o.relief !== false) reliefShade(ctx, w, h, o.relief ?? {});
  if (o.gradient) {
    paintMasked(ctx, w, h, o.gradient.blend ?? 'multiply', (c) => paintGradientRect(c, 0, 0, w, h, o.gradient!.stops, o.gradient!.angle ?? 90));
  }
  if (o.brush) {
    paintMasked(ctx, w, h, 'source-over', (c) => {
      brushNoise(c, { x: 0, y: 0, w, h }, o.brush!, { color: 0x1a1f4a, seed: o.seed ?? 5, density: 3 });
      brushNoise(c, { x: 0, y: 0, w, h }, o.brush! * 0.8, { color: 0xfff4de, seed: (o.seed ?? 5) + 1, density: 2 });
    });
  }
  o.extra?.(ctx, w, h);
}

// ───────────────────────────── shared textures ─────────────────────────────

export const LOOK_TEX = { vignette: 'look.vignette', grain: 'look.grain', bloom: 'look.bloom', streak: 'look.streak', spill: 'look.spill' } as const;

function ensureCanvas(scene: Phaser.Scene, key: string, w: number, h: number, draw: (c: Ctx) => void): void {
  if (scene.textures.exists(key)) return;
  const ct = scene.textures.createCanvas(key, w, h);
  if (!ct) return;
  draw(ct.getContext());
  ct.refresh();
}

export function ensureLookTextures(scene: Phaser.Scene): void {
  // soft elliptical vignette (white, alpha only; tinted per phase). Camera-filter vignette is too heavy-handed.
  ensureCanvas(scene, LOOK_TEX.vignette, 128, 256, (c) => {
    c.save();
    c.translate(64, 128);
    c.scale(1, 2);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 78);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,0)');
    g.addColorStop(0.78, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,1)');
    c.fillStyle = g; c.fillRect(-64, -64, 128, 128);
    c.restore();
  });
  // paper / film grain: light with soft dark flecks (MULTIPLY-friendly); generated at 128 and smoothed up to 256
  ensureCanvas(scene, LOOK_TEX.grain, 256, 256, (c) => {
    const r = seeded(31337);
    const small = document.createElement('canvas');
    small.width = small.height = 128;
    const s = small.getContext('2d')!;
    const img = s.createImageData(128, 128);
    for (let i = 0; i < 128 * 128; i++) {
      const v = 255 - Math.pow(r(), 2.6) * 78 - r() * 10;
      img.data[i * 4] = v; img.data[i * 4 + 1] = v * 0.985; img.data[i * 4 + 2] = v * 0.94; img.data[i * 4 + 3] = 255;
    }
    s.putImageData(img, 0, 0);
    c.imageSmoothingEnabled = true;
    c.drawImage(small, 0, 0, 256, 256);
    // a few long dry-brush hairlines so it feels like paper/brush rather than TV noise
    c.globalAlpha = 0.1;
    c.strokeStyle = '#a9a39a';
    for (let i = 0; i < 40; i++) {
      const x = r() * 256, y = r() * 256, l = 8 + r() * 26;
      c.lineWidth = 0.7;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + l, y + (r() - 0.5) * 4); c.stroke();
    }
  });
  // very soft bloom blob: strong core, long gentle tail
  ensureCanvas(scene, LOOK_TEX.bloom, 256, 256, (c) => {
    const g = c.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.12, 'rgba(255,255,255,0.7)');
    g.addColorStop(0.3, 'rgba(255,255,255,0.28)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.08)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, 256, 256);
  });
  // motion streak: soft vertical dash, bright centre
  ensureCanvas(scene, LOOK_TEX.streak, 8, 64, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 64);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,0.95)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.beginPath(); c.ellipse(4, 32, 2.4, 32, 0, 0, Math.PI * 2); c.fill();
  });
  // light spill: trapezoid widening downward, fading out, soft sides
  ensureCanvas(scene, LOOK_TEX.spill, 128, 128, (c) => {
    const img = c.createImageData(128, 128);
    for (let y = 0; y < 128; y++) {
      const t = y / 127;
      const half = 0.28 + 0.72 * t;
      for (let x = 0; x < 128; x++) {
        const u = Math.abs((x - 63.5) / 64) / half;
        const side = u >= 1 ? 0 : Math.pow(1 - u * u, 1.6);
        const a = side * Math.pow(1 - t, 1.4) * Math.min(1, t * 6 + 0.35);
        const i = (y * 128 + x) * 4;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
        img.data[i + 3] = a * 255;
      }
    }
    c.putImageData(img, 0, 0);
  });
}

// ───────────────────────────── camera look ─────────────────────────────

interface Grade { gain: [number, number, number]; off: [number, number, number]; sat: number; vig: number; vigColor: number }

/** Warm highlights / cool shadows per phase (gain warms the lights, offset blues the darks). */
const GRADE: Record<DayPhase, Grade> = {
  day:   { gain: [1.03, 1.015, 0.985], off: [-0.012, -0.004, 0.012], sat: 1.06, vig: 0.22, vigColor: 0x2a3a66 },
  dawn:  { gain: [1.06, 1.01, 0.98], off: [-0.02, -0.01, 0.018], sat: 1.1, vig: 0.28, vigColor: 0x2a2858 },
  dusk:  { gain: [1.07, 1.0, 0.97], off: [-0.026, -0.012, 0.022], sat: 1.12, vig: 0.34, vigColor: 0x1c1a48 },
  night: { gain: [1.07, 1.04, 1.02], off: [-0.02, -0.008, 0.02], sat: 1.12, vig: 0.34, vigColor: 0x0a1030 },
};

function gradeMatrix(g: Grade): number[] {
  const s = g.sat, lr = 0.213, lg = 0.715, lb = 0.072;
  const sr = [lr * (1 - s) + s, lg * (1 - s), lb * (1 - s)];
  const sg = [lr * (1 - s), lg * (1 - s) + s, lb * (1 - s)];
  const sb = [lr * (1 - s), lg * (1 - s), lb * (1 - s) + s];
  const rows = [sr, sg, sb];
  const m: number[] = [];
  for (let i = 0; i < 3; i++) m.push(rows[i][0] * g.gain[i], rows[i][1] * g.gain[i], rows[i][2] * g.gain[i], 0, g.off[i]);
  m.push(0, 0, 0, 1, 0);
  return m;
}

export interface LookOpts {
  phase?: DayPhase;
  /** vignette multiplier (default 1, 0 = off) */
  vignette?: number;
  /** colour grade on/off (default true) */
  grade?: boolean;
  /** grain overlay alpha (default 0.5 after multiply; 0 = off) */
  grain?: number;
  /** extra ADD-blend "bloom" is intentionally NOT a full-screen filter (cost); use addLampGlow for light sources */
}

export const GRAIN_DEPTH = 1990;

/**
 * Cinematic post for a scene's main camera: vignette + warm/cool grade + paper grain (TileSprite just under the UI).
 * Call once at the end of create(). Everything is destroyed with the scene.
 */
/**
 * Phaser 4 quirk: with a filter on the camera, a Container left at its default SKIP_CHECK blend mode can wipe what was
 * drawn before it (sled scene went blank). Give every container in the scene, now and later, an explicit NORMAL blend.
 */
function fixContainerBlend(scene: Phaser.Scene): void {
  const fix = (go: Phaser.GameObjects.GameObject) => {
    if (go instanceof Phaser.GameObjects.Container) {
      if (go.blendMode === Phaser.BlendModes.SKIP_CHECK) go.setBlendMode(Phaser.BlendModes.NORMAL);
      go.list.forEach(fix);
    }
  };
  scene.children.list.forEach(fix);
  scene.events.on(Phaser.Scenes.Events.ADDED_TO_SCENE, fix);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.events.off(Phaser.Scenes.Events.ADDED_TO_SCENE, fix));
}

export function applyCinematicLook(scene: Phaser.Scene, o: LookOpts = {}): { grain?: Phaser.GameObjects.TileSprite } {
  // ?look=0 → skip the camera/overlay look (A/B for perf and screenshots)
  if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('look') === '0') return {};
  fixContainerBlend(scene);
  const ph = o.phase ?? clockPhase();
  const G = GRADE[ph];
  const cam = scene.cameras.main;
  const list = (cam as unknown as { filters?: { external?: Phaser.GameObjects.Components.FilterList } }).filters?.external;
  let grade: Phaser.Filters.ColorMatrix | undefined;
  if (list && o.grade !== false) {
    try { grade = list.addColorMatrix(); grade.colorMatrix.set(gradeMatrix(G)); } catch (e) { console.warn('[look] filters unavailable', e); }
  }
  ensureLookTextures(scene);
  const v = o.vignette ?? 1;
  let vig: Phaser.GameObjects.Image | undefined;
  if (v > 0) {
    vig = scene.add.image(0, 0, LOOK_TEX.vignette).setOrigin(0).setDisplaySize(W, H).setScrollFactor(0)
      .setTint(G.vigColor).setAlpha(Math.min(1, G.vig * v * 1.5)).setDepth(GRAIN_DEPTH - 1);
  }
  const a = o.grain ?? 0.26;
  let grain: Phaser.GameObjects.TileSprite | undefined;
  if (a > 0) {
    grain = scene.add.tileSprite(0, 0, W, H, LOOK_TEX.grain).setOrigin(0).setScrollFactor(0)
      .setBlendMode(Phaser.BlendModes.MULTIPLY).setAlpha(a).setDepth(GRAIN_DEPTH);
  }
  // each of these touches every pixel on the screen every frame: the first things to go on a weak phone
  quality.bind(scene, (l) => { grade?.setActive(l === 0); grain?.setVisible(l === 0); vig?.setVisible(l < 2); });
  return { grain };
}

// ───────────────────────────── lights & weather ─────────────────────────────

/**
 * Lamp / window / bulb halo: wide faint halo + warm mid + hot core, ADD blend, gentle flicker.
 * `size` = halo diameter in game units. Returns the images (so scenes can fade them with the phase).
 */
export function addLampGlow(scene: Phaser.Scene, x: number, y: number, color: number, size: number,
  o: { depth?: number; alpha?: number; flicker?: boolean; core?: number } = {}): Phaser.GameObjects.Image[] {
  ensureLookTextures(scene);
  const A = o.alpha ?? 1, depth = o.depth ?? 500;
  const mk = (s: number, a: number, tint: number) => scene.add.image(x, y, LOOK_TEX.bloom).setDisplaySize(s, s).setTint(tint)
    .setBlendMode(Phaser.BlendModes.ADD).setAlpha(a * A).setDepth(depth);
  const out = [
    mk(size * 1.9, 0.28, lerpColor(color, 0x3a56a8, 0.45)),
    mk(size, 0.55, color),
    mk(size * (o.core ?? 0.32), 0.85, lerpColor(color, 0xffffff, 0.55)),
  ];
  if (o.flicker !== false) {
    out.forEach((im, i) => scene.tweens.add({
      targets: im, alpha: im.alpha * (0.88 - i * 0.02), duration: 700 + ((x * 13 + i * 311) % 900), yoyo: true, repeat: -1,
      ease: 'Sine.easeInOut', delay: (x * 7) % 600,
    }));
  }
  return out;
}

/** Soft trapezoid of light (window light falling on snow / a lamp cone). (x,y) = top centre. */
export function addLightSpill(scene: Phaser.Scene, x: number, y: number, w: number, h: number, color: number, alpha = 0.5, depth = 150): Phaser.GameObjects.Image {
  ensureLookTextures(scene);
  return scene.add.image(x, y, LOOK_TEX.spill).setOrigin(0.5, 0).setDisplaySize(w, h).setTint(color)
    .setBlendMode(Phaser.BlendModes.ADD).setAlpha(alpha).setDepth(depth);
}

/**
 * Foreground motion-streaked flakes (pooled particle emitter, no per-frame JS). Sits above content, below UI.
 * `wind` > 0 leans right.
 */
export function addSnowStreaks(scene: Phaser.Scene, o: { depth?: number; density?: number; wind?: number; tint?: number; alpha?: number } = {}): Phaser.GameObjects.Particles.ParticleEmitter {
  ensureLookTextures(scene);
  const wind = o.wind ?? 70, vy = 620;
  const rot = -(Math.atan2(wind, vy) * 180) / Math.PI;
  const e = scene.add.particles(0, -80, LOOK_TEX.streak, {
    x: { min: -60, max: W + 60 },
    speedY: { min: vy * 0.85, max: vy * 1.25 },
    speedX: { min: wind * 0.8, max: wind * 1.2 },
    rotate: rot,
    scaleX: { min: 0.35, max: 0.8 },
    scaleY: { min: 0.5, max: 1.1 },
    alpha: { min: (o.alpha ?? 0.45) * 0.5, max: o.alpha ?? 0.45 },
    lifespan: ((H + 200) / (vy * 0.85)) * 1000,
    frequency: 340 / (o.density ?? 1),
    tint: o.tint ?? 0xe4efff,
  }).setDepth(o.depth ?? 1800);
  e.fastForward(1600, 50);
  quality.bind(scene, (l) => e.setVisible(l < 2));
  return e;
}
