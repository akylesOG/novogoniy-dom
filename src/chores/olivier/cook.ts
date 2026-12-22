/**
 * Cooking props shared by the two salad chores (olivier, shuba): baked canvas textures, the opening recipe card
 * and Grandma, who tastes the result. Everything is painted once into a texture (2×, drawn at 0.5).
 */
import type Phaser from 'phaser';
import { audio } from '../../core/audio';
import { brushNoise, cssRgba, glowSpot, paintFinish, paintGradientRect, paintMasked, paintSoftShadow, type Ctx } from '../../core/look';
import { FOCAL, FONT_TITLE, FONT_UI, W, hex } from '../../core/style';
import { pill } from '../../core/ui';

export const ell = (c: Ctx, x: number, y: number, rx: number, ry: number, fill: string | CanvasGradient, rot = 0): void => {
  c.fillStyle = fill; c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); c.fill();
};
export const css = cssRgba;
const WARM = { hi: 0.13, lo: 0.17, hiColor: 0xffe2a8, loColor: 0x5a2c3c, maxSeg: 110, rim: 8, shadowPx: 26, grain: 0.025 };

/** Paint once at 2× under `key` (design size w×h). `relief` adds the painterly volume pass. */
export function bake(scene: Phaser.Scene, key: string, w: number, h: number, draw: (c: Ctx) => void, relief = false): void {
  if (scene.textures.exists(key)) return;
  const cv = scene.textures.createCanvas(key, w * 2, h * 2);
  if (!cv) return;
  const c = cv.getContext();
  c.save(); c.scale(2, 2); draw(c); c.restore();
  if (relief) paintFinish(c, w * 2, h * 2, { relief: WARM, brush: 0.05 });
  cv.refresh();
}

/** School graph paper ("в клеточку"). */
export function bakePaper(scene: Phaser.Scene, key: string, w: number, h: number): void {
  bake(scene, key, w + 24, h + 34, (c) => {
    c.translate(12, 16);
    paintSoftShadow(c, [0, 0, w, 0, w, h, 0, h], 0x3a1c28, 0.4, 14, 6, 10);
    c.save();
    c.beginPath(); c.roundRect(0, 0, w, h, 18); c.clip();
    paintGradientRect(c, 0, 0, w, h, [[0, 0xfffcf2], [0.7, 0xfdf3e0], [1, 0xf1dfc4]], 70);
    c.strokeStyle = css(0x9fc0e6, 0.4); c.lineWidth = 1.2; c.beginPath();
    for (let x = 20; x < w; x += 20) { c.moveTo(x, 0); c.lineTo(x, h); }
    for (let y = 20; y < h; y += 20) { c.moveTo(0, y); c.lineTo(w, y); }
    c.stroke();
    c.strokeStyle = css(0xe08a8a, 0.7); c.lineWidth = 2.5; c.beginPath(); c.moveTo(44, 0); c.lineTo(44, h); c.stroke();
    brushNoise(c, { x: 0, y: 0, w, h }, 0.04, { color: 0x8a5a3c, seed: 4, density: 1.4 });
    c.restore();
    c.fillStyle = css(0xf2e3b8, 0.88); c.fillRect(w / 2 - 42, -12, 84, 26);
  });
}

export function bakeApple(scene: Phaser.Scene, key: string): void {
  bake(scene, key, 130, 140, (c) => {
    c.fillStyle = '#d8434e'; c.beginPath();
    c.moveTo(65, 34); c.bezierCurveTo(92, 12, 128, 34, 122, 76); c.bezierCurveTo(118, 112, 92, 138, 65, 128);
    c.bezierCurveTo(38, 138, 12, 112, 8, 76); c.bezierCurveTo(2, 34, 38, 12, 65, 34); c.fill();
    c.fillStyle = '#a92b3d'; c.beginPath(); c.moveTo(121, 70); c.bezierCurveTo(118, 112, 92, 138, 65, 128); c.bezierCurveTo(94, 122, 110, 100, 121, 70); c.fill();
    ell(c, 38, 58, 12, 20, css(0xffc0a0, 0.8), 0.4);
    c.strokeStyle = '#5e3b27'; c.lineWidth = 6; c.lineCap = 'round'; c.beginPath(); c.moveTo(65, 38); c.quadraticCurveTo(64, 18, 72, 8); c.stroke();
    ell(c, 88, 16, 17, 7, '#4f8f5f', -0.35);
  }, true);
}

// ───────────────────────── recipe card ─────────────────────────

export interface RecipeRow { icon: string; text: string }

/** Full recipe card; the pill starts the cooking. */
export function showRecipe(scene: Phaser.Scene, cy: number, o: { title: string; rows: RecipeRow[]; note?: string; button: string }, onStart: () => void): { x: number; y: number } {
  const w = 580, rh = 66, h = 118 + o.rows.length * rh + (o.note ? 104 : 14) + 70;
  bakePaper(scene, `cook.paper.${w}.${h}`, w, h);
  const c = scene.add.container(W / 2, cy + 60).setDepth(500).setAlpha(0).setAngle(-3);
  c.add(scene.add.image(0, 0, `cook.paper.${w}.${h}`).setScale(0.5));
  const top = -h / 2;
  c.add(scene.add.text(16, top + 54, o.title, { fontFamily: FONT_TITLE, fontSize: '54px', color: hex(FOCAL.beet) }).setOrigin(0.5));
  o.rows.forEach((r, i) => {
    const y = top + 126 + i * rh;
    const im = scene.add.image(-w / 2 + 92, y, r.icon);
    im.setScale(Math.min(74 / im.width, 54 / im.height));
    c.add([im, scene.add.text(-w / 2 + 144, y, r.text, { fontFamily: FONT_UI, fontSize: '26px', fontStyle: 'bold', color: hex(0x2a3a66), wordWrap: { width: w - 170 }, lineSpacing: -4 }).setOrigin(0, 0.5)]);
  });
  if (o.note) {
    c.add(scene.add.text(16, h / 2 - 122, o.note, { fontFamily: FONT_TITLE, fontSize: '32px', color: hex(0xb8323e), align: 'center', wordWrap: { width: w - 110 }, lineSpacing: -6 }).setOrigin(0.5));
  }
  let gone = false;
  const btn = pill(scene, W / 2, cy + h / 2 - 22, o.button, () => {
    if (gone) return;
    gone = true;
    audio.play('paper');
    scene.tweens.add({ targets: btn, alpha: 0, duration: 200, onComplete: () => btn.destroy() });
    scene.tweens.add({ targets: c, y: -h, angle: 6, duration: 520, ease: 'Cubic.easeIn', onComplete: () => { c.destroy(); } });
    scene.time.delayedCall(380, onStart);
  }, { fill: FOCAL.pine, alpha: 1, width: 300 });
  btn.setDepth(510).setAlpha(0);
  audio.play('paper');
  scene.tweens.add({ targets: c, y: cy, alpha: 1, angle: -1, duration: 520, ease: 'Back.easeOut' });
  scene.tweens.add({ targets: btn, alpha: 1, duration: 300, delay: 450 });
  return { x: W / 2, y: cy + h / 2 - 22 };
}

// ───────────────────────── Grandma ─────────────────────────

function bakeGranny(scene: Phaser.Scene): void {
  bake(scene, 'cook.granny', 320, 380, (c) => {
    // cardigan + shawl
    c.fillStyle = '#5f7fae'; c.beginPath(); c.moveTo(8, 380); c.bezierCurveTo(10, 300, 70, 270, 160, 268); c.bezierCurveTo(250, 270, 310, 300, 312, 380); c.fill();
    c.fillStyle = '#fff3e0'; c.beginPath(); c.moveTo(112, 272); c.lineTo(160, 336); c.lineTo(208, 272); c.closePath(); c.fill();
    for (let i = 0; i < 3; i++) ell(c, 160, 348 + i * 18, 5, 5, '#f2c14e');
    // kerchief behind the head
    ell(c, 160, 150, 112, 122, '#cf3b47');
    c.fillStyle = '#cf3b47'; c.beginPath(); c.moveTo(66, 200); c.quadraticCurveTo(160, 330, 254, 200); c.fill();
    c.fillStyle = '#b02c3a'; c.beginPath(); c.moveTo(160, 268); c.lineTo(110, 322); c.lineTo(150, 318); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(160, 268); c.lineTo(214, 318); c.lineTo(172, 322); c.closePath(); c.fill();
    ell(c, 160, 272, 17, 14, '#d94a55');
    for (const [x, y] of [[84, 88], [118, 54], [160, 42], [204, 54], [238, 90], [62, 136], [258, 136], [72, 190], [248, 190]]) {
      for (let k = 0; k < 5; k++) ell(c, x + Math.cos(k * 1.257) * 6, y + Math.sin(k * 1.257) * 6, 4, 4, '#fff1d8');
      ell(c, x, y, 3.5, 3.5, '#f2c14e');
    }
    // hair, face
    ell(c, 160, 160, 86, 96, '#e4e4ec');
    ell(c, 160, 174, 80, 88, '#f6cfae');
    c.fillStyle = '#e4e4ec'; c.beginPath(); c.moveTo(82, 150); c.quadraticCurveTo(96, 82, 160, 84); c.quadraticCurveTo(224, 82, 238, 150); c.quadraticCurveTo(206, 112, 160, 106); c.quadraticCurveTo(114, 112, 82, 150); c.fill();
  }, true);
  const cv = scene.textures.get('cook.granny') as Phaser.Textures.CanvasTexture;
  if (!(cv as unknown as { __face?: boolean }).__face) {
    (cv as unknown as { __face?: boolean }).__face = true;
    const c = cv.getContext();
    paintMasked(c, 640, 760, 'source-over', (m) => { glowSpot(m, 220, 420, 68, 0xe8604e, 0.5); glowSpot(m, 420, 420, 68, 0xe8604e, 0.5); });
    c.save(); c.scale(2, 2);
    // brows, nose, wrinkles
    c.strokeStyle = '#c9c6d2'; c.lineWidth = 6; c.lineCap = 'round';
    c.beginPath(); c.moveTo(108, 142); c.quadraticCurveTo(124, 130, 142, 138); c.moveTo(178, 138); c.quadraticCurveTo(196, 130, 212, 142); c.stroke();
    ell(c, 160, 196, 12, 10, '#eba98a'); ell(c, 156, 192, 4, 3, css(0xffffff, 0.6));
    c.strokeStyle = css(0xb97a5c, 0.5); c.lineWidth = 2.5; c.beginPath();
    c.moveTo(90, 184); c.quadraticCurveTo(84, 190, 88, 198); c.moveTo(230, 184); c.quadraticCurveTo(236, 190, 232, 198); c.moveTo(118, 208); c.quadraticCurveTo(110, 222, 118, 236); c.moveTo(202, 208); c.quadraticCurveTo(210, 222, 202, 236); c.stroke();
    c.restore(); cv.refresh();
  }
  const eyes = (key: string, happy: boolean) => bake(scene, key, 150, 70, (c) => {
    for (const x of [44, 106]) {
      ell(c, x, 35, 25, 23, css(0xe8f4ff, 0.35));
      c.strokeStyle = '#4a3442'; c.lineCap = 'round'; c.lineWidth = 5;
      if (happy) { c.beginPath(); c.arc(x, 42, 12, Math.PI * 1.12, Math.PI * 1.88); c.stroke(); }
      else { ell(c, x, 36, 7, 9, '#4a3442'); ell(c, x - 2, 32, 2.6, 3, '#fff'); }
      c.strokeStyle = '#c79a3a'; c.lineWidth = 3.5; c.beginPath(); c.ellipse(x, 35, 25, 23, 0, 0, 7); c.stroke();
    }
    c.beginPath(); c.moveTo(69, 32); c.quadraticCurveTo(75, 27, 81, 32); c.stroke();
  });
  eyes('cook.eyes', false); eyes('cook.eyesHappy', true);
  bake(scene, 'cook.mouth.smile', 70, 40, (c) => { c.strokeStyle = '#a8404a'; c.lineWidth = 6; c.lineCap = 'round'; c.beginPath(); c.moveTo(12, 12); c.quadraticCurveTo(35, 34, 58, 12); c.stroke(); });
  bake(scene, 'cook.mouth.open', 70, 40, (c) => { ell(c, 35, 20, 17, 17, '#8a2c3c'); ell(c, 35, 30, 10, 6, '#e07a84'); });
  bake(scene, 'cook.mouth.chew', 70, 40, (c) => { c.strokeStyle = '#a8404a'; c.lineWidth = 6; c.lineCap = 'round'; c.beginPath(); c.moveTo(20, 20); c.quadraticCurveTo(32, 13, 50, 21); c.stroke(); });
  bake(scene, 'cook.bubble', 390, 280, (c) => {
    paintSoftShadow(c, [24, 14, 376, 14, 376, 254, 24, 254], 0x3a1c28, 0.35, 10, 3, 7);
    c.fillStyle = '#fff8ea'; c.beginPath(); c.moveTo(40, 160); c.lineTo(2, 204); c.lineTo(56, 204); c.fill();
    c.beginPath(); c.roundRect(22, 12, 356, 244, 34); c.save(); c.clip();
    paintGradientRect(c, 22, 12, 356, 244, [[0, 0xfffdf6], [1, 0xfbeacb]], 90); c.restore();
  });
}

/** Grandma leans in from the left behind the table edge. */
export class Granny {
  readonly c: Phaser.GameObjects.Container;
  private mouth: Phaser.GameObjects.Image;
  private eyes: Phaser.GameObjects.Image;
  constructor(private scene: Phaser.Scene, private tableY: number) {
    bakeGranny(scene);
    this.eyes = scene.add.image(0, -204, 'cook.eyes').setScale(0.5);
    this.mouth = scene.add.image(0, -152, 'cook.mouth.smile').setScale(0.5);
    this.c = scene.add.container(-220, tableY - 3, [scene.add.image(0, 0, 'cook.granny').setOrigin(0.5, 1).setScale(0.5), this.eyes, this.mouth]).setDepth(-5);
  }
  get mouthAt(): { x: number; y: number } { return { x: this.c.x, y: this.c.y - 152 }; }
  enter(done?: () => void): void {
    this.scene.tweens.add({ targets: this.c, x: 178, duration: 760, ease: 'Back.easeOut', onComplete: () => done?.() });
    this.scene.tweens.add({ targets: this.c, angle: { from: -1.2, to: 1.2 }, duration: 1700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }
  open(): void { this.mouth.setTexture('cook.mouth.open'); }
  chew(done: () => void): void {
    let n = 0;
    audio.play('gulp', { volume: 0.5 });
    this.eyes.setTexture('cook.eyesHappy');
    this.scene.time.addEvent({ delay: 190, repeat: 6, callback: () => {
      this.mouth.setTexture(n % 2 ? 'cook.mouth.smile' : 'cook.mouth.chew');
      if (n % 2 === 0) audio.play('crunch', { volume: 0.25, pitch: 0.8 });
      if (++n >= 7) { this.mouth.setTexture('cook.mouth.smile'); done(); }
    } });
  }
  /** Speech bubble to her right. */
  say(text: string): void {
    const b = this.scene.add.container(515, this.tableY - 215).setDepth(960).setScale(0);
    const t = this.scene.add.text(5, -4, text, { fontFamily: FONT_UI, fontSize: '27px', fontStyle: 'bold', color: hex(0x4a2c3c), align: 'center', wordWrap: { width: 316 }, lineSpacing: -1 }).setOrigin(0.5);
    if (t.height > 224) t.setScale(224 / t.height);
    b.add([this.scene.add.image(0, 0, 'cook.bubble').setScale(0.5), t]);
    this.scene.tweens.add({ targets: b, scale: 1, duration: 380, ease: 'Back.easeOut' });
    audio.play('pop', { volume: 0.6 });
  }
}
