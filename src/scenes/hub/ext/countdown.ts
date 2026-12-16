import Phaser from 'phaser';
import { now } from '../../../core/clock';
import { t } from '../../../core/i18n';
import { uiRows } from '../../../core/layout';
import { FOCAL, FONT_UI, hex } from '../../../core/style';
import { hubCountdown, formatLeft } from '../../../chores/finale/timing';
import type { HubExtension } from '../../Hub';
import type { HubLayout } from '../layout';

/**
 * New Year's Eve countdown near the finale hotspot (owned by the finale chore).
 *   Dec 31 18:00–23:55  small soft pill «До Нового года: 5:43:12», updated every second
 *   Dec 31 23:55–00:00  pulsing gold glow on the hotspot + «Скорее! Куранты!» (+ the countdown)
 *   Jan 1 00:00–00:10   glow + «С Новым годом!»
 * Any other time: draws nothing (re-checked every second, so it appears by itself at 18:00).
 */
function draw(scene: Phaser.Scene, L: HubLayout): void {
  const r = L.rects.finale;
  if (!r) return;
  const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
  let label: Phaser.GameObjects.Container | null = null;
  let txt: Phaser.GameObjects.Text | null = null;
  let bg: Phaser.GameObjects.Graphics | null = null;
  let glow: Phaser.GameObjects.Image | null = null;
  let lastKind = '';

  const ensureLabel = () => {
    if (label) return;
    txt = scene.add.text(0, 0, '', { fontFamily: FONT_UI, fontSize: '22px', fontStyle: 'bold', color: hex(FOCAL.snow), align: 'center' }).setOrigin(0.5);
    bg = scene.add.graphics();
    // under the hotspot, clear of the fence, the gate and the lamp head (above it everything is busy);
    // kept above the bottom shop / wardrobe pills on short screens
    const y = Math.min(r.y + r.h + 18, uiRows(scene.game).bottom - 38 - 30);
    label = scene.add.container(Phaser.Math.Clamp(cx, 140, 580), y, [bg, txt]).setDepth(905).setAlpha(0);
    scene.tweens.add({ targets: label, alpha: 1, duration: 500 });
  };
  const ensureGlow = () => {
    if (glow) return;
    glow = scene.add.image(cx, cy, 'glow').setTint(FOCAL.gold).setBlendMode(Phaser.BlendModes.ADD).setScale(1.2).setAlpha(0.5).setDepth(899);
    scene.tweens.add({ targets: glow, scale: 2.1, alpha: 0.95, duration: 800, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  };
  const setText = (s: string, hot: boolean) => {
    if (!txt || !bg || txt.text === s) return;
    txt.setText(s);
    const w = txt.width + 34, h = txt.height + 14;
    bg.clear();
    bg.fillStyle(hot ? 0x5a3a10 : FOCAL.ink, hot ? 0.8 : 0.66);
    bg.fillRoundedRect(-w / 2, -h / 2, w, h, Math.min(h / 2, 22));
  };

  const tick = () => {
    const s = hubCountdown(now());
    if (s.kind === 'none') {
      if (lastKind !== 'none') { label?.destroy(); glow?.destroy(); label = null; glow = null; txt = null; bg = null; }
      lastKind = 'none';
      return;
    }
    ensureLabel();
    if (s.kind === 'countdown') setText(t('finale.hubCountdown', { t: formatLeft(s.ms) }), false);
    else { ensureGlow(); setText(s.kind === 'hurry' ? `${t('finale.hubHurry')}  ${formatLeft(s.ms, false)}` : t('finale.hubNewYear'), true); }
    if (s.kind !== lastKind && lastKind && label) { label.setScale(1.15); scene.tweens.add({ targets: label, scale: 1, duration: 300, ease: 'Back.easeOut' }); }
    lastKind = s.kind;
  };
  tick();
  // real clock (not scene time), so the seconds stay honest even on slow frames
  const id = setInterval(tick, 1000);
  scene.events.once('shutdown', () => clearInterval(id));
  scene.events.once('destroy', () => clearInterval(id));
}

const ext: HubExtension = { draw };
export default ext;
