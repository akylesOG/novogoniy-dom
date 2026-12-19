import Phaser from 'phaser';
import { W, H } from '../core/style';
import { brushNoise, glowSpot, paintFinish, paintGradientRect, paintMasked } from '../core/look';

/** Painterly warm-room backdrop + framed panel textures for the menu-like screens (baked once per key). */

function canvasTex(scene: Phaser.Scene, key: string, w: number, h: number): CanvasRenderingContext2D | null {
  if (scene.textures.exists(key)) return null;
  const ct = scene.textures.createCanvas(key, w, h);
  return ct ? ct.getContext() : null;
}
const refresh = (scene: Phaser.Scene, key: string) => (scene.textures.get(key) as Phaser.Textures.CanvasTexture).refresh();

/** Full-screen lamp-lit room: gradient wallpaper with stripes, wainscot, wooden floor, window-glow and lamp pools. */
export function addWarmRoom(scene: Phaser.Scene, floorY: number, depth = -70, lampX = W / 2): Phaser.GameObjects.Image {
  const key = `panel.room.${H}.${Math.round(floorY)}.${Math.round(lampX)}`;
  const c = canvasTex(scene, key, W, H);
  if (c) {
    paintGradientRect(c, 0, 0, W, floorY, [[0, '#4a2a3c'], [0.5, '#8a4a40'], [1, '#c98a5c']], 90);
    c.fillStyle = 'rgba(255,214,160,0.07)';
    for (let x = 0; x < W; x += 60) c.fillRect(x + 22, 0, 16, floorY);
    c.fillStyle = 'rgba(255,200,140,0.18)';
    for (let y = 40, r = 0; y < floorY - 40; y += 70, r++) for (let x = (r % 2) * 30; x < W; x += 60) { c.beginPath(); c.arc(x + 15, y, 3.2, 0, Math.PI * 2); c.fill(); }
    // floor boards
    paintGradientRect(c, 0, floorY, W, H - floorY, [[0, '#8a5a3c'], [1, '#4a2c24']], 90);
    c.fillStyle = 'rgba(40,20,16,0.4)';
    for (let y = floorY + 46; y < H; y += 46) c.fillRect(0, y, W, 3);
    c.fillStyle = '#6a3e2a'; c.fillRect(0, floorY - 14, W, 22);
    c.fillStyle = 'rgba(255,214,160,0.35)'; c.fillRect(0, floorY - 14, W, 4);
    paintFinish(c, W, H, {
      relief: { hi: 0.16, lo: 0.24, hiColor: 0xffe2a8, loColor: 0x3a1c34, maxSeg: 48, grain: 0.03 },
      brush: 0.05, seed: 21,
      extra: (cc, w, h) => paintMasked(cc, w, h, 'source-over', (m) => {
        glowSpot(m, lampX, 60, 520, 0xff9a2a, 0.34);
        glowSpot(m, lampX, floorY - 40, 460, 0xffc070, 0.2);
        glowSpot(m, W * 0.1, floorY * 0.4, 260, 0xff7a40, 0.14);
      }),
    });
    refresh(scene, key);
  }
  return scene.add.image(0, 0, key).setOrigin(0).setDepth(depth);
}

/** Warm framed panel (deep wine glass, gilded border, soft top sheen) centred at (x, y). Dark enough for light text. */
export function addFramedPanel(scene: Phaser.Scene, x: number, y: number, w: number, h: number, depth: number, alpha = 0.9, r = 40): Phaser.GameObjects.Image {
  const key = `panel.frame.${w}.${h}.${r}`;
  const pad = 14;
  const c = canvasTex(scene, key, w + pad * 2, h + pad * 2);
  if (c) {
    const rr = (px: number, py: number, pw: number, ph: number, rad: number) => { c.beginPath(); c.roundRect(px, py, pw, ph, rad); };
    // soft cast shadow
    c.save(); c.shadowColor = 'rgba(20,6,14,0.5)'; c.shadowBlur = 18; c.shadowOffsetY = 8;
    rr(pad, pad, w, h, r); c.fillStyle = '#2a1424'; c.fill(); c.restore();
    c.save(); rr(pad, pad, w, h, r); c.clip();
    paintGradientRect(c, pad, pad, w, h, [[0, '#4a2438'], [0.55, '#34182c'], [1, '#26121f']], 90);
    c.globalAlpha = 0.2; paintGradientRect(c, pad, pad, w, h * 0.3, [[0, '#ffc888'], [1, 'rgba(255,200,140,0)']], 90); c.globalAlpha = 1;
    glowSpot(c, pad + w / 2, pad + h * 0.1, w * 0.6, 0xff9a2a, 0.14);
    brushNoise(c, { x: pad, y: pad, w, h }, 0.05, { color: 0xffe2b0, seed: 5, density: 2 });
    c.restore();
    // gilded frame: dark line, gold line, inner highlight
    rr(pad, pad, w, h, r); c.strokeStyle = 'rgba(255,214,140,0.9)'; c.lineWidth = 4; c.stroke();
    rr(pad + 6, pad + 6, w - 12, h - 12, r - 6); c.strokeStyle = 'rgba(255,190,110,0.28)'; c.lineWidth = 2; c.stroke();
    c.globalAlpha = 1;
    refresh(scene, key);
  }
  return scene.add.image(x, y, key).setDepth(depth).setAlpha(alpha);
}
