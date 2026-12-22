import type { ChoreDef } from '../../core/registry';
import { store } from '../../core/save';
import { D } from '../../scenes/hub/house';
import type { HubLayout } from '../../scenes/hub/layout';
import { hubRect } from '../../scenes/hub/layout';
import PryanikiScene from './Scene';
import { paint, rr, fill } from '../pelmeni/kit';
import { FOCAL } from '../../core/style';
import { paintFinished } from './art';
import { isCookie, type Cookie } from './shapes';
import strings from './i18n';

/** Cookies hung on the New Year tree stay there; the gift box stands under it for the day. */
function treeDraw(scene: Phaser.Scene, L: HubLayout, st: { tree?: unknown[]; box?: unknown } | undefined): void {
  const F = L.floorY;
  const spots = [[489, -98], [525, -74], [508, -138]];
  (Array.isArray(st?.tree) ? st.tree : []).filter(isCookie).slice(-3).forEach((ck, i) => {
    const [x, dy] = spots[i];
    const g = scene.add.graphics();
    g.lineStyle(1.4, 0xd8434e, 1).lineBetween(0, 0, 0, 8);
    const c = scene.add.container(x, F + dy, [g, scene.add.image(0, 15, paintFinished(scene, `pryaniki.tree.${i}`, ck, 3, 9, true)).setScale(1 / 3)]).setDepth(D.tree + 5);
    scene.tweens.add({ targets: c, angle: { from: -4, to: 4 }, duration: 2400 + i * 300, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  });
  if (!st?.box || !store.isDoneToday('pryaniki')) return;
  paint(scene, 'pryaniki.hubBox', 40, 36, (c) => {
    rr(c, 3, 12, 34, 22, 3); fill(c, FOCAL.ornamentRed); rr(c, 1, 9, 38, 8, 2.5); fill(c, 0xe65a62);
    rr(c, 17, 9, 6, 25, 1); fill(c, FOCAL.gold);
    for (const s of [-1, 1]) { c.beginPath(); c.ellipse(20 + s * 6, 6, 6, 3.6, s * 0.4, 0, 7); fill(c, FOCAL.gold); }
  }, 3);
  scene.add.image(478, F - 13, 'pryaniki.hubBox').setScale(0.8 / 3).setDepth(D.indoorDeco);
}

/** Hub: up to three decorated cookies hang on red ribbons in the kitchen window (window glass x 225…299). */
function hubDraw(scene: Phaser.Scene, layout: unknown): void {
  const L = layout as HubLayout;
  const st = store.chore('pryaniki').state as { cookies?: unknown[]; tree?: unknown[]; box?: unknown } | undefined;
  treeDraw(scene, L, st);
  if (!store.isDoneToday('pryaniki')) return;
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

/** Gingerbread (пряники): melt, mix, spice, knead, roll, cut, bake, decorate, hang or pack. Daily; see README.md. */
const def: ChoreDef = {
  id: 'pryaniki',
  room: 'kitchen',
  hotspot: hubRect('pryaniki') ?? { x: 96, y: 400, w: 76, h: 72 },
  icon: '🍪',
  order: 16,
  scene: PryanikiScene,
  strings,
  stars: (r) => (r.quality >= 0.8 ? 3 : r.quality >= 0.55 ? 2 : 1),
  resets: 'daily',
  hubDraw,
};

export default def;
