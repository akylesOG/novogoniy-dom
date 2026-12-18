import Phaser from 'phaser';
import { audio } from '../../../core/audio';
import { phase as clockPhase } from '../../../core/clock';
import { FOCAL, FONT_UI, hex } from '../../../core/style';
import { fadeTo } from '../../../core/ui';
import { makeRadioTextures } from '../../../radio/art';
import { radio } from '../../../radio/player';
import { tt } from '../../../radio/strings';
import type { HubExtension } from '../../Hub';
import { D } from '../house';
import type { HubLayout } from '../layout';

/**
 * Hub extension (owned by the radio): a small радиола standing on the living-room windowsill (left half of the
 * tree-room window — clear of the TV, the clock, the sofa and the tree hotspot). Tap → the 'radio' scene.
 * While it plays, little notes float up from it. Nothing else in the hub (keeps it uncluttered).
 */
const SILL = { x: 423, dy: -104 }; // windowsill centre-left x, sill top = floorY + dy (see house.ts carvedWindow)

function draw(scene: Phaser.Scene, L: HubLayout): void {
  makeRadioTextures(scene);
  const ph = clockPhase();
  const x = SILL.x, base = L.floorY + SILL.dy;
  const tint = ph === 'night' ? 0xd8d2e4 : ph === 'dusk' ? 0xebe4ee : 0xffffff;
  const img = scene.add.image(x, base + 2, 'radio.hub').setOrigin(0.5, 1).setScale(0.5).setDepth(D.furniture + 3).setTint(tint);
  // the dial's warm light (brighter while playing)
  const glow = scene.add.image(x + 12, base - 21, 'glow').setTint(FOCAL.warmWindow).setBlendMode(Phaser.BlendModes.ADD)
    .setScale(0.34, 0.2).setDepth(D.furniture + 4).setAlpha(0.35);
  const setLit = () => glow.setAlpha(radio.playing ? 0.95 : 0.35);
  setLit();

  // ---- notes while playing
  // bright warm notes: they must read on the dark night window too
  const cols = [FOCAL.gold, FOCAL.cream, 0xffd27a, 0xffb3a8];
  let next = 0;
  const tick = () => {
    if (!img.active) return;
    setLit();
    if (!radio.playing) return;
    const now = scene.time.now;
    if (now < next) return;
    next = now + 900 + Math.random() * 700;
    const nx = x - 14 + Math.random() * 26, ny = base - 30;
    const n = scene.add.image(nx, ny, 'radio.note').setScale(0.36 + Math.random() * 0.12).setTint(cols[Math.floor(Math.random() * cols.length)])
      .setDepth(D.indoorDeco + 1).setAlpha(0).setAngle(-10 + Math.random() * 20);
    scene.tweens.add({ targets: n, alpha: { from: 0, to: 0.95 }, duration: 350 });
    scene.tweens.add({ targets: n, y: ny - 52 - Math.random() * 22, duration: 2000, ease: 'Sine.easeOut' });
    scene.tweens.add({ targets: n, x: nx + (Math.random() < 0.5 ? -1 : 1) * (6 + Math.random() * 8), duration: 1000, yoyo: true, ease: 'Sine.easeInOut' });
    scene.tweens.add({ targets: n, alpha: 0, delay: 1200, duration: 800, onComplete: () => n.destroy() });
  };
  const timer = scene.time.addEvent({ delay: 200, loop: true, callback: tick });
  const off = radio.subscribe(setLit);
  scene.events.once('shutdown', () => { off(); timer.remove(); });

  // ---- tap → radio scene (one tap only, like the chore hotspots)
  let busy = false;
  const zone = scene.add.zone(x - 4, base - 22, 88, 88).setDepth(900).setInteractive({ useHandCursor: true });
  zone.setData('radio', true);
  zone.on('pointerup', () => {
    if (busy) return;
    busy = true;
    audio.play('tap');
    audio.play('pop', { volume: 0.5, pitch: 1.2 });
    scene.tweens.killTweensOf(img);
    img.setScale(0.6);
    scene.tweens.add({ targets: img, scale: 0.5, duration: 260, ease: 'Back.easeOut' });
    namePill(scene, x, base - 58, tt('title'));
    scene.time.delayedCall(320, () => { if (!fadeTo(scene, 'radio')) busy = false; });
  });
}

function namePill(scene: Phaser.Scene, x: number, y: number, text: string): void {
  const txt = scene.add.text(0, 0, text, { fontFamily: FONT_UI, fontSize: '24px', fontStyle: 'bold', color: hex(FOCAL.snow) }).setOrigin(0.5);
  const w = txt.width + 36, h = 46;
  const bg = scene.add.graphics();
  bg.fillStyle(FOCAL.ink, 0.7);
  bg.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
  const c = scene.add.container(Phaser.Math.Clamp(x, w / 2 + 12, 720 - w / 2 - 12), y, [bg, txt]).setDepth(2100).setScale(0.6).setAlpha(0);
  scene.tweens.add({ targets: c, scale: 1, alpha: 1, y: y - 20, duration: 240, ease: 'Back.easeOut' });
}

const ext: HubExtension = { draw };
export default ext;
