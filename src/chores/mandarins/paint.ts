import Phaser from 'phaser';
import { paintFinish, paintMasked, type Ctx, type FinishOpts } from '../../core/look';

/** Repaints the loaded SVG props once (same size/key): bag, saucer, leaf, radiator. The fruit art itself lives in art.ts. */
const BASE: FinishOpts = {
  relief: { hi: 0.16, lo: 0.22, hiColor: 0xffe2a8, loColor: 0x5a2c3c, maxSeg: 60, grain: 0.025 },
  brush: 0.04,
};

/** Warm light top-left, cooler shade on the far edge. */
function volume(c: Ctx, w: number, h: number, shade: string): void {
  paintMasked(c, w, h, 'multiply', (g) => {
    const rg = g.createRadialGradient(w * 0.36, h * 0.3, w * 0.05, w * 0.5, h * 0.5, Math.max(w, h) * 0.62);
    rg.addColorStop(0, '#fff'); rg.addColorStop(0.55, 'rgb(250,238,226)'); rg.addColorStop(1, shade);
    g.fillStyle = rg; g.fillRect(0, 0, w, h);
  });
}

const PROPS: Record<string, string> = {
  leaf: 'rgb(150,190,170)', bag: 'rgb(214,176,160)', plate: 'rgb(205,200,224)', radiator: 'rgb(220,200,190)',
};

export function repaintProps(scene: Phaser.Scene): void {
  for (const [k, shade] of Object.entries(PROPS)) {
    const key = `mandarins.${k}`;
    if (!scene.textures.exists(key)) continue;
    const tex = scene.textures.get(key);
    if (tex.customData && (tex.customData as { painted?: boolean }).painted) continue;
    const src = tex.getSourceImage() as CanvasImageSource & { width: number; height: number };
    const w = src.width, h = src.height;
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const c = cv.getContext('2d')!;
    c.drawImage(src, 0, 0);
    paintFinish(c, w, h, { ...BASE, extra: (g, gw, gh) => volume(g, gw, gh, shade), seed: k.length + 2 });
    scene.textures.remove(key);
    const ct = scene.textures.createCanvas(key, w, h);
    if (!ct) continue;
    ct.getContext().drawImage(cv, 0, 0);
    ct.refresh();
    ct.customData = { painted: true };
  }
}
