import Phaser from 'phaser';
import { audio } from '../../core/audio';
import { now } from '../../core/clock';
import { debug } from '../../core/debug';
import { t } from '../../core/i18n';
import type { Rect } from '../../core/input';
import type { ChoreDef } from '../../core/registry';
import { store } from '../../core/save';
import { FOCAL, FONT_UI, hex } from '../../core/style';
import { finaleMode } from '../../chores/finale/timing';
import type { HubLayout } from './layout';

export const MARKER_DEPTH = 900;

export interface Hotspot { id: string; rect: Rect; marker: Phaser.GameObjects.Container }

/**
 * One soft pulsing sparkle per chore. Tap → the marker pops, a small name pill rises above it,
 * then `onStart(id)` (the scene fades out and opens the chore). Done-today chores show a gold ✓ star instead.
 */
export function addHotspots(scene: Phaser.Scene, L: HubLayout, defs: ChoreDef[], onStart: (id: string) => void): Hotspot[] {
  const out: Hotspot[] = [];
  let busy = false;
  if (debug.debug) {
    // show every planned spot (also for chores that do not exist yet) so chore agents can align art
    for (const [id, r] of Object.entries(L.rects)) {
      if (defs.some((d) => d.id === id)) continue;
      scene.add.rectangle(r.x + r.w / 2, r.y + r.h / 2, r.w, r.h).setStrokeStyle(2, 0xffffff, 0.35).setDepth(MARKER_DEPTH - 1);
      scene.add.text(r.x + 4, r.y + 2, id, { fontFamily: FONT_UI, fontSize: '16px', color: '#ffffff' }).setAlpha(0.6).setDepth(MARKER_DEPTH - 1);
    }
  }
  // Indoor rooms with several chores done today get ONE shared badge (the kitchen table got crowded with four)
  const grouped = new Set<string>();
  for (const room of ['kitchen', 'treeRoom'] as const) {
    const inRoom = defs.filter((d) => d.room === room);
    const done = inRoom.filter((d) => store.isDoneToday(d.id));
    if (done.length < 2) continue;
    done.forEach((d) => grouped.add(d.id));
    const span = room === 'kitchen' ? L.kitchen : L.treeRoom;
    roomBadge(scene, span.x1 - 26, L.ceilY + 34, done.length, inRoom.length);
  }

  defs.forEach((def, i) => {
    const rect = L.rects[def.id] ?? def.hotspot;
    const cx = rect.x + rect.w / 2, cy = rect.y + rect.h / 2;
    const done = store.isDoneToday(def.id);
    const m = scene.add.container(cx, cy).setDepth(MARKER_DEPTH);

    if (!done) {
      // reads on bright (stove, snow) and dark (night) backgrounds alike
      const disc = scene.add.image(0, 0, 'dot').setTint(FOCAL.ink).setAlpha(0.32).setScale(1.9);
      const glow = scene.add.image(0, 0, 'glow').setTint(FOCAL.gold).setBlendMode(Phaser.BlendModes.ADD).setScale(0.7).setAlpha(0.7);
      const ring = scene.add.circle(0, 0, 22).setStrokeStyle(3, FOCAL.gold, 0.95);
      const spark = scene.add.image(0, 0, 'spark').setTint(FOCAL.gold).setScale(1.1);
      const dot = scene.add.image(0, 0, 'dot').setTint(0xffffff).setScale(0.42);
      m.add([disc, glow, ring, spark, dot]);
      const delay = (i * 370) % 1400;
      scene.tweens.add({ targets: glow, scale: 1.0, alpha: 1, duration: 1300, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay });
      scene.tweens.add({ targets: spark, scale: 1.45, angle: 45, duration: 1300, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay });
      scene.tweens.add({ targets: ring, scale: { from: 0.7, to: 1.7 }, alpha: { from: 0.9, to: 0 }, duration: 1800, repeat: -1, ease: 'Sine.easeOut', delay, repeatDelay: 600 });
    } else if (!grouped.has(def.id)) {
      const shadow = scene.add.image(1, 3, 'star').setTint(FOCAL.ink).setAlpha(0.35).setScale(0.62);
      const star = scene.add.image(0, 0, 'star').setTint(FOCAL.gold).setScale(0.6);
      const check = scene.add.text(0, 2, '✓', { fontFamily: FONT_UI, fontSize: '22px', fontStyle: 'bold', color: hex(FOCAL.ink) }).setOrigin(0.5);
      m.add([shadow, star, check]);
      m.setPosition(rect.x + rect.w - 14, rect.y + 14);
      scene.tweens.add({ targets: m, y: m.y - 4, duration: 1800, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: i * 200 });
    }

    const zw = Math.max(88, rect.w), zh = Math.max(88, rect.h);
    const zone = scene.add.zone(cx, cy, zw, zh).setDepth(MARKER_DEPTH).setInteractive({ useHandCursor: true });
    zone.setData('choreId', def.id);
    if (debug.debug) {
      scene.add.rectangle(cx, cy, zw, zh).setStrokeStyle(2, 0x7cf2ff, 0.8).setDepth(MARKER_DEPTH - 1);
      scene.add.text(rect.x + 4, rect.y + 2, def.id, { fontFamily: FONT_UI, fontSize: '16px', color: '#7cf2ff' }).setDepth(MARKER_DEPTH - 1);
    }
    zone.on('pointerup', () => {
      if (busy) return;
      busy = true;
      audio.play('tap');
      audio.play('pop', { volume: 0.5, pitch: 1.2 });
      scene.tweens.killTweensOf(m);
      m.setScale(1.35);
      scene.tweens.add({ targets: m, scale: 1, duration: 260, ease: 'Back.easeOut' });
      namePill(scene, cx, rect.y - 8, hotspotName(def.id) + (done ? '  ★' : ''));
      scene.time.delayedCall(320, () => onStart(def.id));
    });
    out.push({ id: def.id, rect, marker: m });
  });
  return out;
}

/** Name shown when a hotspot is tapped. The finale on an ordinary day is a rehearsal — say so. */
function hotspotName(id: string): string {
  const name = t(`${id}.title`);
  if (id === 'finale' && finaleMode(now()) === 'rehearsal') return `${name} (${t('finale.rehearsal')})`;
  return name;
}

/** One gold ✓ star for a room with n of total chores done today, with a small "n/total" chip. */
function roomBadge(scene: Phaser.Scene, x: number, y: number, n: number, total: number): void {
  const m = scene.add.container(x, y).setDepth(MARKER_DEPTH);
  const shadow = scene.add.image(1, 3, 'star').setTint(FOCAL.ink).setAlpha(0.35).setScale(0.66);
  const star = scene.add.image(0, 0, 'star').setTint(FOCAL.gold).setScale(0.64);
  const check = scene.add.text(0, 2, '✓', { fontFamily: FONT_UI, fontSize: '22px', fontStyle: 'bold', color: hex(FOCAL.ink) }).setOrigin(0.5);
  m.add([shadow, star, check]);
  if (n < total) {
    const chip = scene.add.text(0, 30, `${n}/${total}`, {
      fontFamily: FONT_UI, fontSize: '17px', fontStyle: 'bold', color: hex(FOCAL.snow), backgroundColor: 'rgba(29,35,51,0.6)',
      padding: { x: 6, y: 1 },
    }).setOrigin(0.5);
    m.add(chip);
  }
  scene.tweens.add({ targets: m, y: y - 4, duration: 1800, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
}

function namePill(scene: Phaser.Scene, x: number, y: number, text: string): void {
  const txt = scene.add.text(0, 0, text, { fontFamily: FONT_UI, fontSize: '24px', fontStyle: 'bold', color: hex(FOCAL.snow) }).setOrigin(0.5);
  const w = txt.width + 36, h = 46;
  const bg = scene.add.graphics();
  bg.fillStyle(FOCAL.ink, 0.7);
  bg.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
  const px = Phaser.Math.Clamp(x, w / 2 + 12, 720 - w / 2 - 12);
  const c = scene.add.container(px, y, [bg, txt]).setDepth(2100).setScale(0.6).setAlpha(0);
  scene.tweens.add({ targets: c, scale: 1, alpha: 1, y: y - 20, duration: 240, ease: 'Back.easeOut' });
}
