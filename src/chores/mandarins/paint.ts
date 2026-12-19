import Phaser from 'phaser';
import { paintFinish, paintMasked, glowSpot, type Ctx, type FinishOpts } from '../../core/look';

/**
 * Repaints the loaded SVG mandarin props once (canvas 2D, same size/key so geometry and hit areas are unchanged):
 * dimpled peel with a highlight, juicy glossy flesh, shaded enamel plate, metal radiator.
 */
const BASE: FinishOpts = {
  relief: { hi: 0.16, lo: 0.22, hiColor: 0xffe2a8, loColor: 0x5a2c3c, maxSeg: 60, grain: 0.025 },
  brush: 0.04,
};

const rnd = (seed: number) => { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };

/** Volume: warm light top-left, deeper orange-plum shade on the far edge (multiply), then an optional soft specular. */
function volume(c: Ctx, w: number, h: number, spec: boolean, shade = 'rgb(206,128,96)'): void {
  paintMasked(c, w, h, 'multiply', (g) => {
    const rg = g.createRadialGradient(w * 0.36, h * 0.3, w * 0.05, w * 0.5, h * 0.5, Math.max(w, h) * 0.62);
    rg.addColorStop(0, '#fff'); rg.addColorStop(0.55, 'rgb(250,238,226)'); rg.addColorStop(1, shade);
    g.fillStyle = rg; g.fillRect(0, 0, w, h);
  });
  if (!spec) return;
  paintMasked(c, w, h, 'source-over', (g) => {
    g.save(); g.translate(w * 0.34, h * 0.26); g.rotate(-0.5);
    const sg = g.createRadialGradient(0, 0, 0, 0, 0, w * 0.2);
    sg.addColorStop(0, 'rgba(255,248,226,0.75)'); sg.addColorStop(1, 'rgba(255,248,226,0)');
    g.fillStyle = sg; g.scale(1, 0.55); g.beginPath(); g.arc(0, 0, w * 0.2, 0, 7); g.fill();
    g.restore();
  });
}

/** Pores of the peel: tiny dark dimples with a lit lower lip. */
function dimples(c: Ctx, w: number, h: number, n: number, seed: number): void {
  const r = rnd(seed), s = w / 260;
  paintMasked(c, w, h, 'source-over', (g) => {
    for (let i = 0; i < n; i++) {
      const x = r() * w, y = r() * h, rx = (1.4 + r() * 1.6) * s * 2;
      g.fillStyle = 'rgba(150,70,10,0.3)'; g.beginPath(); g.ellipse(x, y, rx, rx * 0.8, 0, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,224,150,0.38)'; g.beginPath(); g.ellipse(x + rx * 0.4, y + rx * 0.7, rx * 0.8, rx * 0.4, 0, 0, 7); g.fill();
    }
  });
}

/** Juicy flesh: glossy sheen plus fine lighter vesicle streaks. */
function juicy(c: Ctx, w: number, h: number, seed: number, streaks = 40): void {
  const r = rnd(seed);
  paintMasked(c, w, h, 'source-over', (g) => {
    g.lineCap = 'round';
    for (let i = 0; i < streaks; i++) {
      const x = r() * w, y = r() * h, l = (4 + r() * 12) * (w / 120);
      g.strokeStyle = r() > 0.5 ? 'rgba(255,236,150,0.32)' : 'rgba(214,100,10,0.2)';
      g.lineWidth = 1 + r() * 2.2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 4, y + l); g.stroke();
    }
    g.fillStyle = 'rgba(255,255,236,0.45)'; g.beginPath(); g.ellipse(w * 0.3, h * 0.28, w * 0.1, h * 0.04, -0.5, 0, 7); g.fill();
  });
  glowSpot(c, w * 0.5, h * 0.5, Math.max(w, h) * 0.5, 0xffb040, 0.14);
}

const EXTRA: Record<string, (c: Ctx, w: number, h: number) => void> = {
  fruit: (c, w, h) => { volume(c, w, h, true); dimples(c, w, h, 150, 3); },
  whole: (c, w, h) => { volume(c, w, h, true); dimples(c, w, h, 90, 5); },
  petal: (c, w, h) => { volume(c, w, h, true); dimples(c, w, h, 60, 7); },
  petalBack: (c, w, h) => { volume(c, w, h, false, 'rgb(236,206,170)'); },
  half: (c, w, h) => { volume(c, w, h, false); juicy(c, w, h, 11, 90); },
  halfR: (c, w, h) => { volume(c, w, h, false); juicy(c, w, h, 12, 90); },
  segment: (c, w, h) => { volume(c, w, h, false); juicy(c, w, h, 13, 40); },
  leaf: (c, w, h) => { volume(c, w, h, false, 'rgb(150,190,170)'); },
  bag: (c, w, h) => { volume(c, w, h, false, 'rgb(214,176,160)'); },
  plate: (c, w, h) => { volume(c, w, h, false, 'rgb(205,200,224)'); },
  radiator: (c, w, h) => { volume(c, w, h, false, 'rgb(220,200,190)'); },
};

export function repaintMandarins(scene: Phaser.Scene): void {
  for (const [k, extra] of Object.entries(EXTRA)) {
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
    paintFinish(c, w, h, { ...BASE, extra, seed: k.length + 2 });
    scene.textures.remove(key);
    const ct = scene.textures.createCanvas(key, w, h);
    if (!ct) continue;
    ct.getContext().drawImage(cv, 0, 0);
    ct.refresh();
    ct.customData = { painted: true };
  }
}
