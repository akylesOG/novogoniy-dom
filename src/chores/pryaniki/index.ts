import type { ChoreDef } from '../../core/registry';
import { store } from '../../core/save';
import { defaultStars } from '../../core/stars';
import { D } from '../../scenes/hub/house';
import type { HubLayout } from '../../scenes/hub/layout';
import { hubRect } from '../../scenes/hub/layout';
import PryanikiScene from './Scene';
import { paintFinished } from './art';
import { isCookie, type Cookie } from './shapes';
import strings from './i18n';

/** Hub: up to three decorated cookies hang on red ribbons in the kitchen window (window glass x 225…299). */
function hubDraw(scene: Phaser.Scene, layout: unknown): void {
  if (!store.isDoneToday('pryaniki')) return;
  const L = layout as HubLayout;
  const st = store.chore('pryaniki').state as { cookies?: unknown[] } | undefined;
  const cookies = (Array.isArray(st?.cookies) ? st.cookies : []).filter(isCookie).slice(0, 3) as Cookie[];
  const F = L.floorY, top = F - 197;
  const spots = [[240, 24], [262, 36], [284, 24]];
  cookies.forEach((ck, i) => {
    const [x, len] = spots[cookies.length === 1 ? 1 : cookies.length === 2 ? i * 2 : i];
    // painted at 3× for crisp icing, R = 10.5 → 24 world units wide
    const key = paintFinished(scene, `pryaniki.hub.${i}`, ck, 3, 10.5, true);
    const c = scene.add.container(x, top).setDepth(D.indoorDeco);
    const g = scene.add.graphics();
    g.lineStyle(1.6, 0xd8434e, 1).lineBetween(0, 0, 0, len - 9);
    g.fillStyle(0xd8434e, 1).fillCircle(0, len - 10, 1.8);
    const img = scene.add.image(0, len, key).setScale(1 / 3);
    c.add([g, img]);
    scene.tweens.add({ targets: c, angle: { from: -4, to: 4 }, duration: 2200 + i * 380, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: i * 300 });
  });
}

/** Gingerbread (пряники): mix, roll, cut, bake, decorate. Daily; see README.md. */
const def: ChoreDef = {
  id: 'pryaniki',
  room: 'kitchen',
  hotspot: hubRect('pryaniki') ?? { x: 96, y: 400, w: 76, h: 72 },
  icon: '🍪',
  order: 16,
  scene: PryanikiScene,
  strings,
  stars: (r) => defaultStars(r, 180),
  resets: 'daily',
  hubDraw,
};

export default def;
