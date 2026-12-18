import Phaser from 'phaser';
import { audio } from '../../../core/audio';
import { phase as clockPhase } from '../../../core/clock';
import { registerStrings, scoped } from '../../../core/i18n';
import { FOCAL, FONT_UI, PALETTES, hex } from '../../../core/style';
import { fadeTo } from '../../../core/ui';
import type { HubExtension } from '../../Hub';
import { drawSignpost } from '../../map/art';
import { canvasTex } from '../../map/canvas';
import strings from '../../map/i18n';
import type { HubLayout } from '../layout';
import { EXTERIOR_TINT } from '../paint';
import { yardDepth } from '../yard';

registerStrings('map', strings);
const tt = scoped('map');

/**
 * Hub extension: a wooden signpost «В деревню →» just outside the yard gate, on the left verge of the path
 * (between the fence and the sled, clear of the sled / finale / sparklers hotspots, the feeder and the lantern).
 * Tap → the village map (scene 'map').
 */
const TEX = 'hub.mapsign';
const OX = 70, OY = 110; // post foot inside the texture

/** Where the signpost stands for this layout (post foot). Exported for tests / other placements. */
export function signpostAt(L: HubLayout): { x: number; y: number } {
  const sled = L.rects.sled;
  const gap = sled ? sled.y - L.fenceY : 60;
  return { x: 262, y: Math.round(L.fenceY + Phaser.Math.Clamp(gap * 0.9, 46, 70)) };
}

function draw(scene: Phaser.Scene, L: HubLayout): void {
  if (!(scene.scene.manager.keys as Record<string, unknown>).map) return;
  canvasTex(scene, TEX, 170, 126, (c) => drawSignpost(c, OX, OY));
  const ph = clockPhase();
  const { x, y } = signpostAt(L);
  const depth = yardDepth(L, y) + 1;
  const c = scene.add.container(x, y).setDepth(depth);
  const img = scene.add.image(-OX, -OY, TEX).setOrigin(0).setTint(EXTERIOR_TINT[ph]);
  // board centre in container coords (see drawSignpost: board x-64..x+86, y-92..y-54)
  const bx = 3, by = -73;
  const txt = scene.add.text(bx, by, `${tt('sign')} →`, {
    fontFamily: FONT_UI, fontSize: '21px', fontStyle: 'bold', color: hex(FOCAL.cream),
    shadow: { offsetX: 0, offsetY: 1.5, color: 'rgba(60,30,15,0.7)', blur: 2, fill: true },
  }).setOrigin(0.5);
  if (txt.width > 124) txt.setScale(124 / txt.width);
  // a soft gold glint at the arrow tip says "tap me" like the hub's hotspot sparkles
  const glow = scene.add.image(80, by, 'glow').setTint(FOCAL.gold).setBlendMode(Phaser.BlendModes.ADD).setScale(0.32).setAlpha(0.7);
  const spark = scene.add.image(80, by, 'spark').setTint(FOCAL.gold).setScale(0.7);
  c.add([img, txt, glow, spark]);
  scene.tweens.add({ targets: [glow, spark], scale: '*=1.35', alpha: { from: 0.95, to: 0.55 }, duration: 1200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  if (PALETTES[ph].windowGlow > 0.5) {
    // a little light on the board at night so it stays readable
    c.addAt(scene.add.image(bx, by, 'glow').setTint(FOCAL.warmWindow).setBlendMode(Phaser.BlendModes.ADD).setScale(1.3, 0.55).setAlpha(0.28), 0);
  }

  const zone = scene.add.zone(x + 20, y - 60, 120, 124).setInteractive({ useHandCursor: true }).setDepth(900);
  zone.on('pointerdown', () => { scene.tweens.killTweensOf(c); c.setScale(0.96); });
  zone.on('pointerout', () => c.setScale(1));
  zone.on('pointerup', () => {
    scene.tweens.add({ targets: c, scale: 1, duration: 220, ease: 'Back.easeOut' });
    audio.play('tap');
    audio.play('jingle', { volume: 0.2 });
    fadeTo(scene, 'map');
  });
  zone.setData('mapsign', true);
}

const ext: HubExtension = { draw };
export default ext;
