/**
 * Shared close-up KITCHEN backdrop for cooking chores (olivier, shuba, mandarins, table).
 * Not a chore (no index.ts) → not registered. Import: `import { addKitchen } from '../_shared/kitchen';`
 *
 * Layout (game units, H varies 1100–1700):
 *   - wall: warm wooden planks from y=0 to tableY, a window (top-left) showing the real-time sky + snow,
 *     a hanging orange lampshade glow at the top center
 *   - table: red/white checkered oilcloth from tableY to the bottom (the work surface)
 * Returns { tableY, windowRect } so chores can place props on the table.
 * Depths: wall/table −90…−10 (above the world backdrop, below chore content at 0+).
 */
import { phase } from '../../core/clock';
import { PALETTES, W, H } from '../../core/style';
import { brushNoise, cssRgba, glowSpot, paintGradientRect, paintMasked, paintSoftShadow, reliefShade, addLampGlow, applyCinematicLook, type Ctx } from '../../core/look';

export interface Kitchen {
  tableY: number;
  windowRect: { x: number; y: number; w: number; h: number };
}

const rnd = (seed: number) => { let s = seed >>> 0 || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
const rr = (c: Ctx, x: number, y: number, w: number, h: number, r: number) => { c.beginPath(); c.roundRect(x, y, w, h, r); };

/** Canvas texture helper: draws once under `key` (skipped when it already exists). */
function bakeCanvas(scene: Phaser.Scene, key: string, w: number, h: number, draw: (c: Ctx) => void): void {
  if (scene.textures.exists(key)) return;
  const cv = scene.textures.createCanvas(key, w, h);
  if (!cv) return;
  draw(cv.getContext());
  cv.refresh();
}

/**
 * Repaints loaded SVG textures (same key, same pixel size) with soft painterly volume: a mild warm-top / cool-bottom
 * relief, a lamp-lit multiply gradient and dry-brush grain. Safe to call every scene start (marks canvases as done).
 */
export function polishTextures(scene: Phaser.Scene, keys: string[], o: { relief?: boolean } = {}): void {
  // relief only suits flat-colour art; gradient-authored dishes skip it (it bands on smooth gradients)
  for (const key of keys) {
    if (!scene.textures.exists(key)) continue;
    const src = scene.textures.get(key).getSourceImage() as (HTMLImageElement | HTMLCanvasElement) & { __pol?: boolean };
    if (!src || src.__pol) continue;
    const w = src.width, h = src.height;
    if (!w || !h) continue;
    const cv = document.createElement('canvas') as HTMLCanvasElement & { __pol?: boolean };
    cv.width = w; cv.height = h;
    const c = cv.getContext('2d')!;
    c.drawImage(src, 0, 0);
    if (o.relief) reliefShade(c, w, h, { hi: 0.13, lo: 0.17, hiColor: 0xffe2a8, loColor: 0x5a2c3c, maxSeg: 110, rim: 8, shadowPx: 26, grain: 0.025 });
    paintMasked(c, w, h, 'multiply', (m) => paintGradientRect(m, 0, 0, w, h, [[0, 'rgb(255,244,226)'], [0.6, '#fff'], [1, 'rgb(226,208,214)']], 90));
    paintMasked(c, w, h, 'source-over', (m) => {
      brushNoise(m, { x: 0, y: 0, w, h }, 0.05, { color: 0x3a2030, seed: 11, density: 2 });
      brushNoise(m, { x: 0, y: 0, w, h }, 0.05, { color: 0xfff4de, seed: 12, density: 1.5 });
      glowSpot(m, w * 0.3, h * 0.12, Math.max(w, h) * 0.5, 0xffc880, 0.1);
    });
    cv.__pol = true;
    scene.textures.remove(key);
    scene.textures.addCanvas(key, cv);
  }
}

export function woodGrain(c: Ctx, x: number, y: number, w: number, h: number, seed: number, dark = 0x5a3a22, light = 0xf0c88a, n = 14): void {
  const r = rnd(seed);
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
  for (let i = 0; i < n; i++) {
    const yy = y + r() * h, amp = 1 + r() * 3, len = 80 + r() * 300, x0 = x + r() * w - len / 2;
    c.strokeStyle = cssRgba(r() > 0.35 ? dark : light, 0.08 + r() * 0.12);
    c.lineWidth = 0.8 + r() * 1.8;
    c.beginPath(); c.moveTo(x0, yy);
    c.bezierCurveTo(x0 + len * 0.3, yy - amp, x0 + len * 0.6, yy + amp, x0 + len, yy + (r() - 0.5) * 2);
    c.stroke();
  }
  c.restore();
}

export function addKitchen(scene: Phaser.Scene, opts: { tableFrac?: number } = {}): Kitchen {
  const tableY = Math.round(H * (opts.tableFrac ?? 0.42));
  const ph = phase();
  const pal = PALETTES[ph];

  const wy = 300;
  const win = { x: W - 70 - 240, y: wy, w: 240, h: Math.max(150, tableY - wy - 70) };
  const sy = Math.round(Math.max(330, tableY * 0.62));

  // ───────── baked back layer: plank wall + linen tablecloth (one canvas, depth -90) ─────────
  bakeCanvas(scene, `kitchen.bg.${tableY}.${H}`, W, H, (c) => {
    const r = rnd(41);
    // wall planks with wood grain
    const rows = 9, ph0 = tableY / rows;
    for (let i = 0; i < rows; i++) {
      const y = i * ph0;
      paintGradientRect(c, 0, y, W, ph0 + 1, i % 2 ? [[0, 0xe0ac70], [1, 0xc58a52]] : [[0, 0xeab87a], [1, 0xcf9560]], 90);
      woodGrain(c, 0, y, W, ph0, 100 + i, 0x6a4326, 0xffd9a0, 22);
      // knots
      if (r() > 0.35) {
        const kx = 40 + r() * (W - 80), ky = y + ph0 * (0.3 + r() * 0.4);
        c.fillStyle = cssRgba(0x7a4a28, 0.45); c.beginPath(); c.ellipse(kx, ky, 9, 5, 0, 0, 7); c.fill();
        c.strokeStyle = cssRgba(0x7a4a28, 0.25); c.lineWidth = 1.5;
        for (let k = 1; k < 3; k++) { c.beginPath(); c.ellipse(kx, ky, 9 + k * 6, 5 + k * 3, 0, 0, 7); c.stroke(); }
      }
      c.fillStyle = cssRgba(0x4a2c18, 0.55); c.fillRect(0, y, W, 3);
      c.fillStyle = cssRgba(0xffe2b0, 0.28); c.fillRect(0, y + 3, W, 2);
    }
    // warm lamp light on the wall, cooler edges / corners
    glowSpot(c, W / 2, 130, 520, 0xffa640, 0.38);
    glowSpot(c, W / 2, 130, 220, 0xffe0a0, 0.25);
    paintGradientRect(c, 0, 0, W, tableY, [[0, 0x3a2030, 0.4], [0.18, 0x3a2030, 0], [0.8, 0x3a2030, 0], [1, 0x3a2030, 0.38]], 90);
    paintGradientRect(c, 0, 0, W, tableY, [[0, 0x3a2038, 0.34], [0.22, 0x3a2038, 0], [0.78, 0x3a2038, 0], [1, 0x3a2038, 0.34]], 0);
    // wall recess behind the window (soft inner shadow)
    paintSoftShadow(c, [win.x - 14, win.y - 14, win.x + win.w + 14, win.y - 14, win.x + win.w + 14, win.y + win.h + 18, win.x - 14, win.y + win.h + 18], 0x3a1c18, 0.5, 18, 7, 9);
    // table edge: wood lip + shadow cast on the wall
    paintGradientRect(c, 0, tableY - 26, W, 26, [[0, 0x2a1810, 0], [1, 0x2a1810, 0.38]], 90);

    // ── tablecloth: gingham with woven threads, folds, lamp pool ──
    const ty = tableY;
    c.fillStyle = '#fff4e2'; c.fillRect(0, ty, W, H - ty);
    const cell = 72;
    c.fillStyle = cssRgba(0xd8434e, 0.5);
    for (let y = ty; y < H; y += cell) for (let x = 0; x < W; x += cell) {
      if ((((x / cell) | 0) + (((y - ty) / cell) | 0)) % 2 === 0) c.fillRect(x, y, cell, cell);
    }
    c.fillStyle = cssRgba(0xd8434e, 0.2);
    for (let x = 0; x < W; x += cell) c.fillRect(x + cell / 2 - 7, ty, 14, H - ty);
    // weave
    c.fillStyle = cssRgba(0x6a3030, 0.045);
    for (let y = ty; y < H; y += 4) c.fillRect(0, y, W, 1);
    c.fillStyle = cssRgba(0xffffff, 0.06);
    for (let x = 0; x < W; x += 4) c.fillRect(x, ty, 1, H - ty);
    // soft folds (diagonal light / shade bands)
    const folds: [number, number, number, number][] = [[0.16, 150, 0.5, 0.2], [0.42, 210, 0.38, 0.28], [0.7, 160, 0.46, 0.22], [0.9, 120, 0.34, 0.16]];
    for (const [fx, fw, fa, tilt] of folds) {
      const x0 = W * fx - fw / 2;
      c.save();
      c.transform(1, 0, tilt, 1, -tilt * (ty + (H - ty) / 2), 0);
      paintGradientRect(c, x0, ty, fw, H - ty, [[0, 0x6a3040, 0], [0.45, 0x6a3040, 0.14 * fa * 2], [0.6, 0xfff2d6, 0.12 * fa], [1, 0xffffff, 0]], 0);
      c.restore();
    }
    // lamp pool + falloff to the sides and bottom
    glowSpot(c, W / 2, ty + (H - ty) * 0.35, 520, 0xffd890, 0.34);
    paintGradientRect(c, 0, ty, W, H - ty, [[0, 0x40203a, 0.0], [0.7, 0x40203a, 0.0], [1, 0x40203a, 0.3]], 90);
    paintGradientRect(c, 0, ty, W, H - ty, [[0, 0x40203a, 0.28], [0.2, 0x40203a, 0], [0.8, 0x40203a, 0], [1, 0x40203a, 0.28]], 0);
    // table front lip (wood) + shadow on cloth
    paintGradientRect(c, 0, ty, W, 22, [[0, 0x2a1810, 0.55], [1, 0x2a1810, 0]], 90);
    paintGradientRect(c, 0, ty - 4, W, 8, [[0, 0x8a5a3c], [1, 0x5e3b27]], 90);
    c.fillStyle = cssRgba(0xffd9a0, 0.5); c.fillRect(0, ty - 4, W, 1.5);
    brushNoise(c, { x: 0, y: 0, w: W, h: H }, 0.035, { color: 0x3a2030, seed: 5, density: 1.2 });
  });
  scene.add.image(0, 0, `kitchen.bg.${tableY}.${H}`).setOrigin(0).setDepth(-90);

  // ───────── the real sky in the window (night → day), clipped by hand ─────────
  const sky = scene.add.graphics().setDepth(-80);
  sky.fillGradientStyle(pal.skyTop, pal.skyTop, pal.skyBottom, pal.skyBottom, 1);
  sky.fillRect(win.x, win.y, win.w, win.h);
  const hill = (base: number, amp: number, phaseOff: number, col: number) => {
    sky.fillStyle(col, 1);
    const pts: Phaser.Types.Math.Vector2Like[] = [{ x: win.x, y: win.y + win.h }];
    for (let i = 0; i <= 24; i++) {
      const x = win.x + (win.w * i) / 24;
      pts.push({ x, y: win.y + win.h * base - Math.sin(i / 24 * Math.PI * 1.3 + phaseOff) * amp });
    }
    pts.push({ x: win.x + win.w, y: win.y + win.h });
    sky.fillPoints(pts as Phaser.Math.Vector2[], true);
  };
  hill(0.78, 14, 0.4, pal.layers[2]);
  hill(0.88, 10, 2.1, pal.layers[4]);
  // a few stars + warm horizon band (cheap, static)
  for (let i = 0; i < 14; i++) {
    sky.fillStyle(0xfff4d0, pal.stars * (0.35 + (i % 4) * 0.15));
    sky.fillCircle(win.x + 12 + ((i * 53) % (win.w - 24)), win.y + 10 + ((i * 29) % Math.max(10, win.h * 0.4)), 1.2 + (i % 3) * 0.5);
  }
  sky.fillStyle(pal.horizon, 0.28).fillRect(win.x, win.y + win.h * 0.55, win.w, win.h * 0.2);
  const fall = 55;
  const snowP = scene.add.particles(0, 0, 'dot', {
    x: { min: win.x + 6, max: win.x + win.w - 6 }, y: win.y + 4,
    speedY: { min: fall * 0.8, max: fall }, speedX: { min: -6, max: 6 },
    scale: { min: 0.12, max: 0.3 }, alpha: { min: 0.6, max: 0.95 },
    lifespan: ((win.h - 14) / fall) * 1000, frequency: 260, tint: pal.snowTint,
  }).setDepth(-79);
  snowP.fastForward(8000);

  // ───────── baked front layer: frame, glass sheen, shelf + jars, lamp shade (depth -70) ─────────
  bakeCanvas(scene, `kitchen.fg.${tableY}.${H}.${ph}`, W, tableY + 10, (c) => {
    // glass sheen + frost in the corners + paper snowflakes
    c.save(); c.beginPath(); c.rect(win.x, win.y, win.w, win.h); c.clip();
    paintGradientRect(c, win.x, win.y, win.w, win.h, [[0, 0xffffff, 0.2], [0.28, 0xffffff, 0.02], [0.4, 0xffffff, 0.12], [0.52, 0xffffff, 0], [1, 0xffffff, 0]], 35);
    glowSpot(c, win.x, win.y + win.h, 90, 0xdfeeff, 0.35); glowSpot(c, win.x + win.w, win.y + win.h, 70, 0xdfeeff, 0.3);
    glowSpot(c, win.x + win.w * 0.5, win.y + win.h * 0.2, 150, 0xffb050, ph === 'night' ? 0.1 : 0.04);
    c.restore();
    // frame (cream carved boards with wood volume)
    const board = (x: number, y: number, w: number, h: number, ang: number) => {
      paintGradientRect(c, x, y, w, h, [[0, 0xfffaf0], [0.5, 0xf4e6c8], [1, 0xd4bd94]], ang);
    };
    paintSoftShadow(c, [win.x - 16, win.y - 16, win.x + win.w + 16, win.y - 16, win.x + win.w + 16, win.y + win.h + 20, win.x - 16, win.y + win.h + 20], 0x2a1410, 0.45, 8, 5, 7);
    board(win.x - 14, win.y - 14, win.w + 28, 14, 90); board(win.x - 14, win.y + win.h, win.w + 34, 20, 90);
    board(win.x - 14, win.y, 14, win.h, 0); board(win.x + win.w, win.y, 14, win.h, 0);
    board(win.x + win.w / 2 - 5, win.y, 10, win.h, 0); board(win.x, win.y + win.h * 0.38, win.w, 10, 90);
    // inner shadow just inside the frame
    paintGradientRect(c, win.x, win.y, win.w, 16, [[0, 0x1a1030, 0.4], [1, 0x1a1030, 0]], 90);
    paintGradientRect(c, win.x, win.y, 12, win.h, [[0, 0x1a1030, 0.3], [1, 0x1a1030, 0]], 0);
    // carved gable
    c.beginPath(); c.moveTo(win.x - 20, win.y - 14); c.lineTo(win.x + win.w + 20, win.y - 14); c.lineTo(win.x + win.w / 2, win.y - 54); c.closePath();
    c.save(); c.clip(); paintGradientRect(c, win.x - 20, win.y - 54, win.w + 40, 40, [[0, 0x6a98d8], [1, 0x2d5a9a]], 90); c.restore();
    c.beginPath(); c.moveTo(win.x - 4, win.y - 18); c.lineTo(win.x + win.w + 4, win.y - 18); c.lineTo(win.x + win.w / 2, win.y - 44); c.closePath();
    c.fillStyle = '#fff4e0'; c.fill();
    c.fillStyle = cssRgba(0x3f6fb0, 0.8); for (let i = 0; i < 5; i++) { c.beginPath(); c.arc(win.x + 20 + i * ((win.w - 40) / 4), win.y + win.h + 10, 3.5, 0, 7); c.fill(); }
    // paper snowflakes on the glass
    c.lineCap = 'round';
    for (const [fx, fy, rad] of [[0.25, 0.2, 16], [0.75, 0.62, 13], [0.3, 0.75, 10]] as const) {
      const cx = win.x + win.w * fx, cy = win.y + win.h * fy;
      c.strokeStyle = 'rgba(255,255,255,0.92)'; c.lineWidth = 2.6;
      for (let k = 0; k < 3; k++) {
        const a = (k * Math.PI) / 3;
        c.beginPath(); c.moveTo(cx - Math.cos(a) * rad, cy - Math.sin(a) * rad); c.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad); c.stroke();
      }
      c.fillStyle = 'rgba(255,255,255,0.9)'; c.beginPath(); c.arc(cx, cy, 2.6, 0, 7); c.fill();
    }
    // shelf with glass jars
    paintSoftShadow(c, [44, sy, 296, sy, 296, sy + 14, 44, sy + 14], 0x2a1410, 0.5, 8, 0, 10);
    paintGradientRect(c, 44, sy, 252, 15, [[0, 0xa87048], [0.4, 0x7a4a2e], [1, 0x4a2c1c]], 90);
    c.fillStyle = cssRgba(0xffd9a0, 0.5); c.fillRect(46, sy, 248, 1.5);
    woodGrain(c, 44, sy, 252, 15, 9, 0x2a1810, 0xffd9a0, 5);
    [[75, 0x4f8f5f], [130, 0xd8434e], [185, 0xf2c14e], [240, 0x9c2f5a]].forEach(([x, col], i) => {
      c.save();
      paintSoftShadow(c, [x + 4, sy - 56, x + 44, sy - 56, x + 44, sy, x + 4, sy], 0x2a1410, 0.4, 5, 4, 3);
      rr(c, x, sy - 62, 40, 62, 9); c.fillStyle = '#000'; c.save(); c.clip();
      paintGradientRect(c, x, sy - 62, 40, 62, [[0, col as number], [1, 0x2a1030]], 0);
      paintGradientRect(c, x, sy - 62, 40, 62, [[0, 0xffffff, 0.45], [0.35, 0xffffff, 0], [1, 0x1a1030, 0.45]], 0);
      glowSpot(c, x + 24, sy - 20, 34, 0xffc880, 0.3);
      // contents highlight (jam / pickles) – top of the jar is air
      paintGradientRect(c, x, sy - 62, 40, 16, [[0, 0xfff1d0, 0.45], [1, 0xfff1d0, 0.1]], 90);
      c.restore();
      c.fillStyle = 'rgba(255,255,255,0.55)'; rr(c, x + 6, sy - 52, 6, 38, 3); c.fill();
      // lid
      paintGradientRect(c, x - 3, sy - 72, 46, 12, [[0, 0xf06a72], [1, 0xa82434]], 90);
      c.fillStyle = 'rgba(255,255,255,0.4)'; c.fillRect(x, sy - 71, 40, 2);
      if (i % 2) { c.fillStyle = cssRgba(0xfff4d6, 0.9); rr(c, x + 8, sy - 38, 24, 16, 3); c.fill(); }
      c.restore();
    });
    // hanging lamp shade
    c.fillStyle = '#4a2c1a'; c.fillRect(W / 2 - 2, 0, 4, 40);
    c.save(); c.beginPath(); c.moveTo(W / 2 - 52, 94); c.quadraticCurveTo(W / 2 - 40, 50, W / 2, 34); c.quadraticCurveTo(W / 2 + 40, 50, W / 2 + 52, 94); c.closePath(); c.clip();
    paintGradientRect(c, W / 2 - 54, 30, 108, 66, [[0, 0xc4561a], [0.45, 0xf28c28], [1, 0xffc060]], 0);
    paintGradientRect(c, W / 2 - 54, 30, 108, 66, [[0, 0xffffff, 0.4], [0.5, 0xffffff, 0], [1, 0x2a1010, 0.35]], 0);
    glowSpot(c, W / 2, 94, 60, 0xfff0b0, 0.9);
    c.restore();
    c.fillStyle = '#ffe9a8'; c.beginPath(); c.ellipse(W / 2, 94, 50, 6, 0, 0, 7); c.fill();
    c.fillStyle = cssRgba(0xffffff, 0.5); c.beginPath(); c.ellipse(W / 2 - 18, 62, 5, 14, 0.5, 0, 7); c.fill();
  });
  scene.add.image(0, 0, `kitchen.fg.${tableY}.${H}.${ph}`).setOrigin(0).setDepth(-70);

  // lamp light: halo from the shade + warm pool on the table
  addLampGlow(scene, W / 2, 104, 0xffa646, 320, { depth: -59, alpha: 0.8, core: 0.25 });
  scene.add.image(W / 2, tableY + (H - tableY) * 0.45, 'glow').setScale(9, 6).setTint(0xfff1d0).setAlpha(0.2).setBlendMode('ADD').setDepth(-15);

  return { tableY, windowRect: win };
}

/** Indoor camera look for kitchen chores (vignette + grade + light grain). */
export function kitchenLook(scene: Phaser.Scene): void {
  applyCinematicLook(scene, { grain: 0.2 });
}
