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
import { FOCAL, PALETTES, W, H } from '../../core/style';

export interface Kitchen {
  tableY: number;
  windowRect: { x: number; y: number; w: number; h: number };
}

export function addKitchen(scene: Phaser.Scene, opts: { tableFrac?: number } = {}): Kitchen {
  const tableY = Math.round(H * (opts.tableFrac ?? 0.42));
  const pal = PALETTES[phase()];

  // wall planks
  const wall = scene.add.graphics().setDepth(-90);
  wall.fillStyle(0xd9a46a, 1).fillRect(0, 0, W, tableY);
  for (let i = 0; i < 9; i++) {
    const y = Math.round((i * tableY) / 8);
    wall.fillStyle(i % 2 ? 0xd09a60 : 0xdfab72, 1).fillRect(0, y, W, tableY / 8);
    wall.fillStyle(0xb98450, 0.6).fillRect(0, y, W, 3);
  }

  // window with the real sky (right side, below the hint line); everything clipped by hand (no masks in Phaser 4)
  const wy = 300;
  const win = { x: W - 70 - 240, y: wy, w: 240, h: Math.max(150, tableY - wy - 70) };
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
  // snow inside the window only: particles spawn at the top and die before the sill
  const fall = 55;
  const snowP = scene.add.particles(0, 0, 'dot', {
    x: { min: win.x + 6, max: win.x + win.w - 6 }, y: win.y + 4,
    speedY: { min: fall * 0.8, max: fall }, speedX: { min: -6, max: 6 },
    scale: { min: 0.12, max: 0.3 }, alpha: { min: 0.6, max: 0.95 },
    lifespan: ((win.h - 14) / fall) * 1000, frequency: 260, tint: pal.snowTint,
  }).setDepth(-79);
  snowP.fastForward(8000);

  // carved frame (наличник) + cross bars
  const frame = scene.add.graphics().setDepth(-70);
  frame.fillStyle(FOCAL.cream, 1);
  frame.fillRect(win.x - 14, win.y - 14, win.w + 28, 14).fillRect(win.x - 14, win.y + win.h, win.w + 28, 18);
  frame.fillRect(win.x - 14, win.y, 14, win.h).fillRect(win.x + win.w, win.y, 14, win.h);
  frame.fillRect(win.x + win.w / 2 - 5, win.y, 10, win.h).fillRect(win.x, win.y + win.h * 0.38, win.w, 10);
  frame.fillStyle(0x3f6fb0, 1).fillTriangle(win.x - 20, win.y - 14, win.x + win.w + 20, win.y - 14, win.x + win.w / 2, win.y - 54);
  frame.fillStyle(FOCAL.cream, 1).fillTriangle(win.x - 4, win.y - 18, win.x + win.w + 4, win.y - 18, win.x + win.w / 2, win.y - 44);
  // paper snowflakes on the glass
  for (const [fx, fy, r] of [[0.25, 0.2, 16], [0.75, 0.62, 13], [0.3, 0.75, 10]] as const) {
    const cx = win.x + win.w * fx, cy = win.y + win.h * fy;
    frame.lineStyle(3, 0xffffff, 0.9);
    for (let k = 0; k < 3; k++) {
      const a = (k * Math.PI) / 3;
      frame.lineBetween(cx - Math.cos(a) * r, cy - Math.sin(a) * r, cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
  }

  // shelf with jars (left)
  const shelf = scene.add.graphics().setDepth(-70);
  const sy = Math.round(Math.max(330, tableY * 0.62));
  shelf.fillStyle(FOCAL.woodDark, 1).fillRoundedRect(50, sy, 240, 14, 4);
  [[75, 0x4f8f5f], [130, 0xd8434e], [185, 0xf2c14e], [240, 0x9c2f5a]].forEach(([x, col]) => {
    shelf.fillStyle(col, 0.85).fillRoundedRect(x, sy - 62, 40, 62, 8);
    shelf.fillStyle(0xffffff, 0.35).fillRoundedRect(x + 6, sy - 54, 8, 40, 4);
    shelf.fillStyle(FOCAL.ornamentRed, 1).fillRoundedRect(x - 3, sy - 70, 46, 12, 4);
  });

  // lamp glow
  const lamp = scene.add.graphics().setDepth(-60);
  lamp.fillStyle(0x6b4a2f, 1).fillRect(W / 2 - 2, 0, 4, 40);
  lamp.fillStyle(FOCAL.tangerine, 1).fillTriangle(W / 2 - 50, 92, W / 2 + 50, 92, W / 2, 36);
  scene.add.image(W / 2, 110, 'glow').setScale(4).setTint(FOCAL.warmWindow).setAlpha(0.35).setBlendMode('ADD').setDepth(-59);

  // oilcloth table
  const table = scene.add.graphics().setDepth(-20);
  table.fillStyle(0xfff8ec, 1).fillRect(0, tableY, W, H - tableY);
  const cell = 72;
  table.fillStyle(0xe25560, 0.42);
  for (let y = tableY; y < H; y += cell) for (let x = 0; x < W; x += cell) {
    if ((((x / cell) | 0) + (((y - tableY) / cell) | 0)) % 2 === 0) table.fillRect(x, y, cell, cell);
  }
  table.fillStyle(0xe25560, 0.16);
  for (let x = 0; x < W; x += cell) table.fillRect(x + cell / 2 - 6, tableY, 12, H - tableY);
  table.fillStyle(0x000000, 0.12).fillRect(0, tableY, W, 10); // table edge shade
  // soft warm light pool on the table
  scene.add.image(W / 2, tableY + (H - tableY) * 0.45, 'glow').setScale(9, 6).setTint(0xfff1d0).setAlpha(0.25).setBlendMode('ADD').setDepth(-15);

  return { tableY, windowRect: win };
}
