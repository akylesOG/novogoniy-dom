import Phaser from 'phaser';
import type { DayPhase } from '../../core/clock';
import { lerpColor } from '../../core/style';
import { paintFinish, type FinishOpts } from '../../core/look';

/**
 * Texture resolution multiplier for baked art (displayed at 1/RES). The canvas backing store is 720 px wide
 * (1 game unit = 1 device px), so 2× never showed its extra texels — 1× looks the same at ¼ of the GPU memory.
 */
export const RES = 1;

export type G = Phaser.GameObjects.Graphics;

/**
 * Draw with Graphics in WORLD coordinates inside the box (x, y, w, h), bake it into a texture once
 * (cached by key across scene restarts) and return an Image placed exactly over the box.
 */
export function bake(scene: Phaser.Scene, key: string, x: number, y: number, w: number, h: number,
  draw: (g: G) => void, finish?: FinishOpts | ((ctx: CanvasRenderingContext2D, w: number, h: number) => void)): Phaser.GameObjects.Image {
  if (!scene.textures.exists(key)) {
    const g = scene.make.graphics({}, false);
    g.save();
    g.scaleCanvas(RES, RES);
    g.translateCanvas(-x, -y);
    draw(g);
    g.restore();
    g.generateTexture(key, Math.ceil(w * RES), Math.ceil(h * RES));
    g.destroy();
    // painterly pass (look.ts): volume shading / gradients / grain on the finished pixels, once
    const tex = scene.textures.get(key);
    const src = tex.getSourceImage();
    if (finish && src instanceof HTMLCanvasElement) {
      const ctx = src.getContext('2d', { willReadFrequently: true })!;
      if (typeof finish === 'function') finish(ctx, src.width, src.height);
      else paintFinish(ctx, src.width, src.height, finish);
      (tex as Phaser.Textures.CanvasTexture).refresh();
    }
  }
  return scene.add.image(x, y, key).setOrigin(0, 0).setScale(1 / RES);
}

export const shade = (c: number, k: number) => lerpColor(c, 0x1d2333, k);
export const tintUp = (c: number, k: number) => lerpColor(c, 0xffffff, k);

export { paintFinish };

/** Night/dusk multiplier for exterior focal art (STYLE: subtle phase overlay, focal stays saturated). */
export const EXTERIOR_TINT: Record<DayPhase, number> = {
  day: 0xffffff,
  dawn: 0xf3e4ee,
  dusk: 0xd9d0ea,
  night: 0xaab8d6,
};

/** What the sky looks like through a window from inside. */
export const WINDOW_SKY: Record<DayPhase, [number, number]> = {
  day: [0xa9cbe8, 0xdfeaf4],
  dawn: [0x8a8fc4, 0xf0c3aa],
  dusk: [0x4f4c94, 0xd99a82],
  night: [0x22306a, 0x2f6a7a],
};

export function poly(g: G, pts: number[], color: number, alpha = 1): void {
  g.fillStyle(color, alpha);
  g.beginPath();
  g.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
  g.closePath();
  g.fillPath();
}

export function rrect(g: G, x: number, y: number, w: number, h: number, r: number, color: number, alpha = 1): void {
  g.fillStyle(color, alpha);
  g.fillRoundedRect(x, y, w, h, Math.min(r, w / 2, h / 2));
}

/** Simple 6-arm paper snowflake. */
export function snowflake(g: G, cx: number, cy: number, r: number, color: number, alpha = 1): void {
  g.lineStyle(Math.max(1.5, r * 0.16), color, alpha);
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const ex = cx + Math.cos(a) * r, ey = cy + Math.sin(a) * r;
    g.lineBetween(cx, cy, ex, ey);
    const mx = cx + Math.cos(a) * r * 0.55, my = cy + Math.sin(a) * r * 0.55;
    for (const s of [-1, 1]) {
      const b = a + s * 0.7;
      g.lineBetween(mx, my, mx + Math.cos(b) * r * 0.32, my + Math.sin(b) * r * 0.32);
    }
  }
  g.fillStyle(color, alpha);
  g.fillCircle(cx, cy, r * 0.18);
}

/** Bumpy snow cap along a polyline-ish top edge from (x0,y) to (x1,y). */
export function snowCap(g: G, x0: number, x1: number, y: number, thick: number, color: number, shadow: number): void {
  rrect(g, x0, y - thick, x1 - x0, thick + 4, thick * 0.6, shadow);
  rrect(g, x0, y - thick - 2, x1 - x0, thick, thick * 0.6, color);
  const n = Math.max(2, Math.round((x1 - x0) / 28));
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n;
    g.fillStyle(color, 1);
    g.fillCircle(x, y - thick * 0.6, thick * (0.55 + 0.25 * ((i * 37) % 3) / 2));
  }
}
