/** Baked props of the Olivier chore (stove, pot, gauges, can opener, garnish). */
import type Phaser from 'phaser';
import { brushNoise, glowSpot, paintGradientRect, paintSoftShadow } from '../../core/look';
import { bake, bakeApple, css, ell } from './cook';

export const GAUGE_W = 168;
/** The gauge shows doneness 0…GAUGE_MAX (1 = perfect). */
export const GAUGE_MAX = 1.6;
export const MAYO_H = 330;
export const MAYO_MAX = 1.2;

export function bakeOlivierArt(scene: Phaser.Scene, zone: { lo: number; hi: number }, mayo: { lo: number; hi: number }): string {
  bakeApple(scene, 'olivier.apple');
  // white, tinted at runtime: a diced cube and a pea
  bake(scene, 'olivier.bit', 20, 20, (c) => {
    c.fillStyle = css(0x3a2030, 0.35); c.beginPath(); c.roundRect(2.5, 3.5, 16, 16, 5); c.fill();
    c.save(); c.beginPath(); c.roundRect(1.5, 1.5, 16, 16, 5); c.clip();
    paintGradientRect(c, 1, 1, 17, 17, [[0, 0xffffff], [0.5, 0xf0ecea], [1, 0xb8a4ac]], 60);
    c.restore();
    c.fillStyle = 'rgba(255,255,255,.9)'; c.beginPath(); c.roundRect(4, 3.5, 8, 3.5, 1.7); c.fill();
  });
  bake(scene, 'olivier.peaBit', 20, 20, (c) => {
    ell(c, 11, 12, 8, 8, css(0x3a2030, 0.35));
    const g = c.createRadialGradient(7, 6, 1, 10, 10, 9);
    g.addColorStop(0, '#fff'); g.addColorStop(0.5, '#e6e6e6'); g.addColorStop(1, '#8f9a90');
    ell(c, 9.5, 9.5, 8, 8, g); ell(c, 7, 6.5, 2.4, 1.8, 'rgba(255,255,255,.9)');
  });
  bake(scene, 'olivier.mayoBlob', 24, 24, (c) => {
    ell(c, 13, 15.5, 9, 8, css(0x8a6a48, 0.28)); ell(c, 12.5, 13.5, 9, 8.6, '#e2cf9e'); ell(c, 12, 11.5, 8.6, 8, '#fff6dc'); ell(c, 9.5, 8.5, 3.6, 2, '#fff', -0.3);
  });
  bake(scene, 'olivier.stove', 640, 210, (c) => {
    paintSoftShadow(c, [16, 40, 624, 40, 624, 200, 16, 200], 0x3a1c28, 0.45, 10, 0, 8);
    c.beginPath(); c.moveTo(60, 6); c.lineTo(580, 6); c.lineTo(632, 112); c.lineTo(8, 112); c.closePath(); c.save(); c.clip();
    paintGradientRect(c, 0, 0, 640, 112, [[0, 0xd9d2cc], [0.6, 0xf7f1e8], [1, 0xfffaf0]], 90); c.restore();
    // cast-iron grate + burner
    ell(c, 320, 62, 190, 42, css(0x2a2436, 0.35)); ell(c, 320, 58, 150, 30, '#3a3446');
    c.strokeStyle = '#4b4458'; c.lineWidth = 9; c.lineCap = 'round';
    for (const [x0, y0, x1, y1] of [[120, 58, 520, 58], [200, 28, 440, 92], [440, 28, 200, 92]]) { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }
    c.save(); c.beginPath(); c.roundRect(8, 110, 624, 92, [0, 0, 20, 20]); c.clip();
    paintGradientRect(c, 8, 110, 624, 92, [[0, 0xfffaf0], [0.3, 0xefe6d8], [1, 0xc3b2b0]], 90);
    paintGradientRect(c, 8, 110, 624, 7, [[0, 0xb8a9ae], [1, 0xb8a9ae, 0]], 90);
    brushNoise(c, { x: 8, y: 110, w: 624, h: 92 }, 0.05, { color: 0x5a2c3c, seed: 3 }); c.restore();
    for (const x of [130, 320, 510]) {
      ell(c, x + 3, 160, 29, 28, css(0x4a2c3c, 0.3)); ell(c, x, 156, 28, 27, '#5a5266'); ell(c, x, 153, 23, 21, '#7a7288');
      c.fillStyle = x === 320 ? '#f2c14e' : '#f4efe8'; c.save(); c.translate(x, 153); c.rotate(x === 320 ? 0.8 : 0); c.fillRect(-3, -20, 6, 22); c.restore();
    }
  });
  bake(scene, 'olivier.potBack', 420, 116, (c) => {
    ell(c, 210, 58, 196, 52, '#f4ece2'); ell(c, 210, 60, 186, 45, '#8a8496'); ell(c, 210, 66, 180, 39, '#5b87a4');
    const g = c.createRadialGradient(190, 60, 10, 210, 66, 180); g.addColorStop(0, css(0xd6f0f6, 0.85)); g.addColorStop(1, css(0x5b87a4, 0));
    ell(c, 210, 66, 178, 38, g);
  });
  bake(scene, 'olivier.potFront', 500, 250, (c) => {
    // handles
    c.strokeStyle = '#3a3040'; c.lineWidth = 17; c.lineCap = 'round';
    c.beginPath(); c.moveTo(62, 86); c.bezierCurveTo(10, 78, 10, 130, 64, 126); c.moveTo(438, 86); c.bezierCurveTo(490, 78, 490, 130, 436, 126); c.stroke();
    c.beginPath(); c.moveTo(54, 50); c.bezierCurveTo(54, 110, 446, 110, 446, 50); c.lineTo(436, 196); c.quadraticCurveTo(430, 226, 400, 230); c.quadraticCurveTo(250, 250, 100, 230); c.quadraticCurveTo(70, 226, 64, 196); c.closePath();
    c.save(); c.clip();
    paintGradientRect(c, 50, 40, 400, 210, [[0, 0xb12b3b], [0.22, 0xee6a66], [0.5, 0xd8434e], [1, 0x7e1d34]], 0);
    paintGradientRect(c, 50, 150, 400, 100, [[0, 0x3a1030, 0], [1, 0x3a1030, 0.5]], 90);
    for (let i = 0; i < 9; i++) for (let j = 0; j < 3; j++) ell(c, 84 + i * 42 + (j % 2) * 20, 118 + j * 38 + Math.sin(((84 + i * 42 - 54) / 392) * Math.PI) * 14, 7, 7, css(0xfff1dc, 0.92));
    glowSpot(c, 130, 130, 90, 0xffc880, 0.35);
    c.restore();
    // rim lip
    c.strokeStyle = '#fff8ee'; c.lineWidth = 9; c.beginPath(); c.moveTo(54, 50); c.bezierCurveTo(54, 113, 446, 113, 446, 50); c.stroke();
    c.strokeStyle = css(0x6a4a60, 0.35); c.lineWidth = 3; c.beginPath(); c.moveTo(56, 57); c.bezierCurveTo(58, 119, 442, 119, 444, 57); c.stroke();
  });
  bake(scene, 'olivier.waterTop', 360, 60, (c) => {
    c.beginPath(); c.moveTo(4, 20); c.quadraticCurveTo(180, 34, 356, 20); c.quadraticCurveTo(330, 58, 180, 58); c.quadraticCurveTo(30, 58, 4, 20); c.save(); c.clip();
    paintGradientRect(c, 0, 14, 360, 46, [[0, 0xbfe2ee, 0.35], [1, 0x5b87a4, 0.85]], 90); c.restore();
  });
  bake(scene, 'olivier.card', 216, 196, (c) => {
    paintSoftShadow(c, [10, 10, 206, 10, 206, 180, 10, 180], 0x3a1c28, 0.35, 9, 2, 6);
    c.save(); c.beginPath(); c.roundRect(8, 8, 200, 174, 26); c.clip();
    paintGradientRect(c, 8, 8, 200, 174, [[0, 0xfffbef], [1, 0xf6e2c0]], 90); c.restore();
  });
  bake(scene, 'olivier.gauge', GAUGE_W, 22, (c) => {
    c.save(); c.beginPath(); c.roundRect(0, 1, GAUGE_W, 20, 10); c.clip();
    const a = (zone.lo / GAUGE_MAX) * GAUGE_W, b = (zone.hi / GAUGE_MAX) * GAUGE_W;
    paintGradientRect(c, 0, 0, a, 22, [[0, 0xa8d0ea], [1, 0xf4dc92]], 0);
    c.fillStyle = '#4f9f5f'; c.fillRect(a, 0, b - a, 22);
    paintGradientRect(c, b, 0, GAUGE_W - b, 22, [[0, 0xf0a04a], [1, 0xc8434a]], 0);
    c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(0, 3, GAUGE_W, 5); c.restore();
  });
  bake(scene, 'olivier.needle', 20, 40, (c) => { c.fillStyle = '#4a2c3c'; c.beginPath(); c.moveTo(3, 2); c.lineTo(17, 2); c.lineTo(10, 14); c.fill(); c.fillRect(8.5, 8, 3, 28); });
  bake(scene, 'olivier.cracks', 100, 80, (c) => {
    c.strokeStyle = '#fff3d2'; c.lineWidth = 5; c.lineJoin = 'round'; c.beginPath();
    c.moveTo(20, 14); c.lineTo(34, 30); c.lineTo(28, 46); c.lineTo(44, 64); c.moveTo(58, 10); c.lineTo(54, 30); c.lineTo(70, 42); c.lineTo(64, 60); c.stroke();
    c.strokeStyle = css(0x6a3a2a, 0.6); c.lineWidth = 1.6; c.stroke();
  });
  bake(scene, 'olivier.beatTrack', 440, 84, (c) => {
    c.fillStyle = css(0x1d2333, 0.5); c.beginPath(); c.roundRect(4, 12, 432, 60, 30); c.fill();
    ell(c, 220, 42, 33, 33, css(0xf2c14e, 0.35)); c.strokeStyle = '#f2c14e'; c.lineWidth = 6; c.beginPath(); c.arc(220, 42, 30, 0, 7); c.stroke();
  });
  bake(scene, 'olivier.beatDot', 44, 44, (c) => { ell(c, 22, 22, 18, 18, '#fff8ec'); ell(c, 22, 22, 11, 11, '#d8434e'); ell(c, 18, 18, 4, 3, '#ffb0b0'); });
  bake(scene, 'olivier.opener', 110, 150, (c) => {
    // butterfly can opener: cutting wheel, body, two handles
    c.lineCap = 'round'; c.strokeStyle = '#8f9aac'; c.lineWidth = 15;
    c.beginPath(); c.moveTo(50, 44); c.lineTo(28, 138); c.moveTo(60, 44); c.lineTo(84, 138); c.stroke();
    c.strokeStyle = '#dfe6ee'; c.lineWidth = 5; c.beginPath(); c.moveTo(47, 48); c.lineTo(26, 134); c.moveTo(58, 48); c.lineTo(81, 134); c.stroke();
    c.strokeStyle = '#c23a45'; c.lineWidth = 17; c.beginPath(); c.moveTo(38, 96); c.lineTo(28, 138); c.moveTo(73, 96); c.lineTo(84, 138); c.stroke();
    ell(c, 55, 40, 23, 23, '#aab4c2'); ell(c, 55, 40, 16, 16, '#dfe6ee'); ell(c, 55, 40, 5, 5, '#6a7486'); ell(c, 55, 16, 11, 11, '#7a8698'); ell(c, 55, 16, 6, 6, '#c9d2dc');
  }, true);
  bake(scene, 'olivier.star', 110, 110, (c) => {
    c.fillStyle = '#f28c28'; c.strokeStyle = '#f28c28'; c.lineJoin = 'round'; c.lineWidth = 12; c.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 21 : 44; c.lineTo(55 + Math.cos(a) * r, 57 + Math.sin(a) * r); }
    c.closePath(); c.fill(); c.stroke(); ell(c, 55, 57, 12, 12, '#ffb35c'); ell(c, 44, 40, 5, 8, css(0xfff0d0, 0.7), 0.4);
  }, true);
  bake(scene, 'olivier.flower', 120, 110, (c) => {
    for (let k = 0; k < 7; k++) { const a = (k / 7) * Math.PI * 2; ell(c, 60 + Math.cos(a) * 28, 55 + Math.sin(a) * 26, 22, 14, k % 2 ? '#fffaf0' : '#f3ebdd', a); }
    ell(c, 60, 55, 19, 18, '#f6c343'); ell(c, 54, 49, 6, 5, '#ffe79a');
  }, true);
  const key = `olivier.mayoGauge.${mayo.lo}`;
  bake(scene, key, 60, MAYO_H + 20, (c) => {
    c.fillStyle = css(0x1d2333, 0.5); c.beginPath(); c.roundRect(2, 0, 56, MAYO_H + 20, 28); c.fill();
    c.save(); c.beginPath(); c.roundRect(14, 10, 32, MAYO_H, 16); c.clip();
    const y = (a: number) => 10 + MAYO_H * (1 - a / MAYO_MAX);
    paintGradientRect(c, 14, 10, 32, MAYO_H, [[0, 0xc8434a], [1, 0xf0a04a]], 90);
    c.fillStyle = '#4f9f5f'; c.fillRect(14, y(mayo.hi), 32, y(mayo.lo) - y(mayo.hi));
    paintGradientRect(c, 14, y(mayo.lo), 32, MAYO_H, [[0, 0xf4dc92], [0.6, 0xe8d6b8]], 90);
    c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(18, 10, 7, MAYO_H); c.restore();
  });
  return key;
}
