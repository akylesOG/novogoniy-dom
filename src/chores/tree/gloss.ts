import Phaser from 'phaser';
import { glowSpot, paintMasked, reliefShade } from '../../core/look';

const done = new Set<string>();

/**
 * Re-bake a loaded SVG ornament texture in place as a glossy glass piece: lit top, cool underside, a soft
 * window-light specular blob + hard glint, and a warm bounce reflection low on the opposite side.
 * Same pixel size, same key, so layout/hit areas are unchanged. Idempotent.
 */
export function glossify(scene: Phaser.Scene, key: string): void {
  if (done.has(key) || !scene.textures.exists(key)) return;
  const src = scene.textures.get(key);
  if (src instanceof Phaser.Textures.CanvasTexture) { done.add(key); return; }
  const img = src.getSourceImage() as HTMLImageElement | HTMLCanvasElement;
  const w = img.width, h = img.height;
  if (!w || !h) return;
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const c = cv.getContext('2d')!;
  c.drawImage(img, 0, 0);
  reliefShade(c, w, h, { hi: 0.22, lo: 0.3, hiColor: 0xfff0d0, loColor: 0x3a1f40, maxSeg: Math.max(40, h * 0.5), grain: 0.02 });
  const m = Math.min(w, h);
  paintMasked(c, w, h, 'source-over', (x) => {
    // window-light sheen (top-left) and a hard glint
    glowSpot(x, w * 0.34, h * 0.3, m * 0.34, 0xffffff, 0.42);
    x.fillStyle = 'rgba(255,255,255,0.85)';
    x.beginPath(); x.ellipse(w * 0.33, h * 0.26, m * 0.06, m * 0.1, -0.6, 0, Math.PI * 2); x.fill();
    // warm bounce from the lamps, low right
    glowSpot(x, w * 0.7, h * 0.78, m * 0.3, 0xffa646, 0.22);
    // thin cool reflection edge
    x.strokeStyle = 'rgba(190,215,255,0.35)'; x.lineWidth = Math.max(2, m * 0.025);
    x.beginPath(); x.arc(w * 0.5, h * 0.5, m * 0.42, 0.2, 1.1); x.stroke();
  });
  scene.textures.remove(key);
  const ct = scene.textures.createCanvas(key, w, h);
  if (!ct) return;
  ct.getContext().drawImage(cv, 0, 0);
  ct.refresh();
  done.add(key);
}
