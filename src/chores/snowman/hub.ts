import Phaser from 'phaser';
import { phase } from '../../core/clock';
import { store } from '../../core/save';
import { lerpColor } from '../../core/style';
import type { HubLayout } from '../../scenes/hub/layout';
import { EXTERIOR_TINT } from '../../scenes/hub/paint';
import { yardDepth } from '../../scenes/hub/yard';
import { ensureBallArt, ensureItemArt } from './art';
import { buildFigure, itemImage } from './figure';
import { figureHeight, geom, isState, type SnowmanState } from './geom';

/** Height of the mini snowman in the hub (game units, incl. hat). */
const HUB_HEIGHT = 124;

function builtToday(): SnowmanState | null {
  if (!store.isDoneToday('snowman')) return null;
  const st = store.chore('snowman').state;
  return isState(st) ? st : null;
}

/** All art is procedural (canvas) — just make sure the textures exist before create(). */
export function hubPreload(scene: Phaser.Scene): void {
  if (!builtToday()) return;
  ensureBallArt(scene);
  ensureItemArt(scene);
}

/** Draws THIS player's snowman (sizes, stacking, every item where it was put) on the drift by the house, until the daily reset. */
export function hubDraw(scene: Phaser.Scene, layout: unknown): void {
  const st = builtToday();
  if (!st) return;
  const L = layout as HubLayout;
  const r = L.rects.snowman;
  if (!r) return;
  const g = geom(st.r, st.off);
  const k = HUB_HEIGHT / figureHeight(g);
  const baseX = r.x + r.w / 2 - 8, baseY = r.y + r.h - 18;
  const ph = phase();
  const tint = EXTERIOR_TINT[ph];
  const itemTint = lerpColor(0xffffff, tint, 0.75);
  const fig = buildFigure(scene, st.r, st.off, st.rot ?? [0, 0, 0], baseX, baseY, tint);
  for (const it of st.items) fig.attach(itemImage(scene, it.k, itemTint), it.k, { x: it.x, y: it.y, a: it.a, f: it.f, h: it.h });
  fig.cont.setScale(k).setDepth(yardDepth(L, baseY) + 1);
  fig.shadow.setAlpha(0.8);
  // a slow, happy sway now and then (one tween)
  scene.tweens.add({ targets: fig.cont, angle: { from: -1.2, to: 1.2 }, duration: 2600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
}
