import type { ChoreDef } from '../../core/registry';
import { store } from '../../core/save';
import { defaultStars } from '../../core/stars';
import { D } from '../../scenes/hub/house';
import type { HubLayout } from '../../scenes/hub/layout';
import { hubRect } from '../../scenes/hub/layout';
import PelmeniScene from './Scene';
import { paintHubPlate, type Kind } from './art';
import { steam } from './kit';
import strings from './i18n';

/** Pelmeni (and, from the 3rd time, cherry vareniki). Daily; see README.md. */
const def: ChoreDef = {
  id: 'pelmeni',
  room: 'kitchen',
  hotspot: hubRect('pelmeni') ?? { x: 96, y: 500, w: 76, h: 60 },
  icon: '🥟',
  order: 15,
  scene: PelmeniScene,
  strings,
  stars: (r) => defaultStars(r, 150),
  resets: 'daily',
  /** A steaming plate on the stove's hearth shelf (шесток) until the daily reset. */
  hubDraw: (scene, layout) => {
    if (!store.isDoneToday('pelmeni')) return;
    const L = layout as HubLayout;
    const st = (store.chore('pelmeni').state ?? {}) as { kind?: Kind; lucky?: boolean };
    const key = paintHubPlate(scene, st.kind === 'vareniki' ? 'vareniki' : 'pelmeni', !!st.lucky);
    const x = 140, y = L.floorY - 78;
    scene.add.image(x, y, key).setOrigin(0.5, 35 / 36).setScale(1 / 3).setDepth(D.indoorDeco);
    steam(scene, x, y - 22, 26, D.indoorDeco + 1, 700).setScale(0.35);
  },
};

export default def;
