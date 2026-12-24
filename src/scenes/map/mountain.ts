import Phaser from 'phaser';
import type { DayPhase } from '../../core/clock';
import type { MapLayout } from './layout';

type Ctx = CanvasRenderingContext2D;
const tex = (scene: Phaser.Scene, key: string, w: number, h: number, draw: (c: Ctx) => void): string => { if (!scene.textures.exists(key)) { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d')!); scene.textures.addCanvas(key, cv); } return key; };
const COLS: Record<DayPhase, [string, string, string, string]> = { // lit snow, shaded snow, lit rock, shaded rock
  day: ['#ffffff', '#c3d6ee', '#9db3d2', '#7f97bd'], dawn: ['#fff0e8', '#b9b6dc', '#8f8fba', '#6c6e9e'], dusk: ['#ffe2d6', '#8f8fc6', '#62659c', '#464a7e'], night: ['#cfe2ff', '#6f8fcb', '#3d5690', '#273b6c'],
};
/** The Mountain on the horizon: a white peak with a thread of lamps and a star, and the northern lights over it. Depth just behind the village snow. */
export function addPeak(scene: Phaser.Scene, L: MapLayout, ph: DayPhase, depth: number): void {
  const x = L.spots.mountain.x, base = L.top + 6, h = Math.round(L.top * 0.6), w = 400, K = 1.5, [A, B, C, D] = COLS[ph], dark = ph !== 'day';
  if (ph !== 'day') { // curtains
    const key = tex(scene, `map.aurora.${ph}`, 256, 128, (c) => { const col = ph === 'night' ? ['120,255,190', '70,120,255'] : ['255,130,190', '150,110,255']; for (let i = 0; i < 256; i += 2) { const t = i / 255, hem = 92 + Math.sin(t * 7) * 18 + Math.sin(t * 17) * 5, a = Math.sin(t * Math.PI) * (0.35 + 0.4 * Math.abs(Math.sin(i * 0.31) * Math.sin(i * 0.083 + 1))), g = c.createLinearGradient(0, hem - 86, 0, hem + 8); g.addColorStop(0, `rgba(${col[1]},0)`); g.addColorStop(0.45, `rgba(${col[1]},${a * 0.45})`); g.addColorStop(0.88, `rgba(${col[0]},${a})`); g.addColorStop(1, `rgba(${col[0]},0)`); c.fillStyle = g; c.fillRect(i, hem - 86, 2.4, 96); } });
    for (const [d, s, al, ms] of [[0, 1, 0.95, 5200], [40, 0.8, 0.6, 7300]]) { const im = scene.add.image(x - 20 + d, base - h * 1.02 + d * 0.3, key).setDisplaySize(560 * s, h * 1.25).setBlendMode(Phaser.BlendModes.ADD).setDepth(depth).setAlpha(al * (ph === 'night' ? 1 : 0.7)).setFlipX(d > 0); scene.tweens.add({ targets: im, x: im.x + 34, scaleX: im.scaleX * 1.12, alpha: im.alpha * 0.55, duration: ms, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }); }
  }
  const key = tex(scene, `map.peak.${ph}.${h}`, w * K, (h + 14) * K, (c) => {
    c.scale(K, K); c.translate(0, 10); const P = (pts: number[], f: string) => { c.fillStyle = f; c.beginPath(); for (let i = 0; i < pts.length; i += 2) c.lineTo(pts[i] * w, pts[i + 1] * h); c.closePath(); c.fill(); };
    P([0, 1.05, 0.13, 0.76, 0.2, 0.7, 0.3, 0.42, 0.36, 0.4, 0.5, 0, 0.6, 0.27, 0.65, 0.3, 0.76, 0.58, 0.84, 0.63, 1, 1.05], D); // the mass, in shade
    P([0.5, 0, 0.36, 0.4, 0.3, 0.42, 0.2, 0.7, 0.13, 0.76, 0, 1.05, 0.46, 1.05, 0.43, 0.8, 0.5, 0.62, 0.45, 0.42, 0.52, 0.2], C); // the lit side
    P([0.5, 0, 0.36, 0.4, 0.31, 0.44, 0.35, 0.47, 0.38, 0.42, 0.4, 0.56, 0.44, 0.46, 0.46, 0.42, 0.52, 0.2], A); P([0.5, 0, 0.52, 0.2, 0.46, 0.42, 0.51, 0.52, 0.54, 0.4, 0.58, 0.5, 0.61, 0.38, 0.66, 0.42, 0.64, 0.3, 0.6, 0.27], B);
    P([0.2, 0.7, 0.13, 0.76, 0, 1.05, 0.16, 1.05, 0.2, 0.86, 0.25, 0.93, 0.27, 0.74, 0.31, 0.78, 0.3, 0.62, 0.26, 0.58], A); P([0.76, 0.58, 0.7, 0.68, 0.74, 0.76, 0.78, 0.7, 0.82, 0.86, 0.87, 0.76, 0.94, 1.05, 1, 1.05, 0.84, 0.63], B); P([0.36, 0.86, 0.42, 0.72, 0.46, 0.8, 0.52, 0.7, 0.6, 0.84, 0.66, 0.78, 0.74, 1.05, 0.3, 1.05], A);
    // zigzag path with lamps, a hut
    const Z = [0.37, 0.97, 0.56, 0.84, 0.4, 0.68, 0.55, 0.52, 0.44, 0.35, 0.53, 0.2, 0.505, 0.07]; c.strokeStyle = dark ? 'rgba(255,214,150,0.5)' : 'rgba(120,140,180,0.55)'; c.lineWidth = 1.6; c.lineJoin = 'round'; c.beginPath(); for (let i = 0; i < Z.length; i += 2) c.lineTo(Z[i] * w, Z[i + 1] * h); c.stroke(); for (let i = 0; i < Z.length - 2; i += 2) for (const t of [0, 0.5]) { const X = (Z[i] + (Z[i + 2] - Z[i]) * t) * w, Y = (Z[i + 1] + (Z[i + 3] - Z[i + 1]) * t) * h; if (dark) { const g = c.createRadialGradient(X, Y, 0, X, Y, 7); g.addColorStop(0, 'rgba(255,190,90,0.9)'); g.addColorStop(1, 'rgba(255,170,70,0)'); c.fillStyle = g; c.fillRect(X - 7, Y - 7, 14, 14); } c.fillStyle = dark ? '#fff0c0' : '#d8923a'; c.beginPath(); c.arc(X, Y, 1.6, 0, 7); c.fill(); }
    const X = 0.59 * w, Y = 0.8 * h; c.fillStyle = '#7a4a34'; c.fillRect(X - 8, Y - 9, 16, 10); c.fillStyle = '#ffd884'; c.fillRect(X - 4, Y - 6, 5, 5); c.strokeStyle = A; c.lineWidth = 4; c.beginPath(); c.moveTo(X - 11, Y - 8); c.lineTo(X, Y - 16); c.lineTo(X + 11, Y - 8); c.stroke();
  });
  scene.add.image(x - w / 2, base + 0.05 * h, key).setOrigin(0, 1).setScale(1 / K).setDepth(depth + 0.1);
  const sy = base + 0.05 * h - (h + 4), g = scene.add.image(x, sy, 'glow').setTint(0xffd27a).setBlendMode(Phaser.BlendModes.ADD).setScale(0.42).setDepth(depth + 0.2); scene.add.image(x, sy, 'star').setTint(0xffe39a).setScale(0.24).setDepth(depth + 0.3); scene.tweens.add({ targets: g, scale: 0.62, alpha: 0.6, duration: 1500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
}
