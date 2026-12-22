/** Baked props of the shuba chore (hand, evenness meter, recipe paper) — painted once. */
import type Phaser from 'phaser';
import { paintGradientRect } from '../../core/look';
import { bake, bakeApple, bakePaper, css, ell } from '../olivier/cook';

export const METER_W = 380;
export const CARD = { w: 640, h: 226 };

export function bakeShubaArt(scene: Phaser.Scene): void {
  bakeApple(scene, 'shuba.apple');
  bakePaper(scene, 'shuba.paper', CARD.w, CARD.h);
  // the cook's fist holding the vegetable: knitted sleeve on top, knuckles towards the blades
  bake(scene, 'shuba.hand', 130, 150, (c) => {
    c.fillStyle = '#3f6fb0'; c.beginPath(); c.roundRect(34, 0, 62, 66, 14); c.fill();
    c.fillStyle = '#fff3e0'; c.beginPath(); c.roundRect(28, 48, 74, 22, 10); c.fill();
    c.fillStyle = '#f3c8a4'; c.beginPath(); c.roundRect(20, 66, 90, 62, 28); c.fill();
    for (let i = 0; i < 4; i++) ell(c, 32 + i * 22, 122, 12.5, 19, i % 2 ? '#f6d0ae' : '#efc09a');
    ell(c, 112, 98, 13, 24, '#efc09a', -0.4);
    for (let i = 0; i < 4; i++) ell(c, 31 + i * 22, 133, 6, 4.5, '#fbe3d0');
  }, true);
  bake(scene, 'shuba.meter', METER_W + 16, 52, (c) => {
    c.fillStyle = css(0x1d2333, 0.55); c.beginPath(); c.roundRect(0, 0, METER_W + 16, 52, 26); c.fill();
    c.save(); c.beginPath(); c.roundRect(8, 14, METER_W, 24, 12); c.clip();
    paintGradientRect(c, 8, 14, METER_W, 24, [[0, 0xd8604a], [0.4, 0xf2a04a], [0.68, 0xf2d06e], [0.84, 0x7ab85a], [1, 0x3f8f58]], 0);
    c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(8, 17, METER_W, 6); c.restore();
  });
  bake(scene, 'shuba.mark', 26, 52, (c) => { c.fillStyle = '#4a2c3c'; c.beginPath(); c.roundRect(7, 2, 12, 48, 6); c.fill(); c.fillStyle = '#fff8ec'; c.beginPath(); c.roundRect(9.5, 4.5, 7, 43, 3.5); c.fill(); });
}
