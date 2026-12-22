import type { ChoreDef, HubAssets } from '../../core/registry';
import { hubRect } from '../../scenes/hub/layout';
import MandarinsScene from './Scene';
import strings from './i18n';
import hubUrl from './assets/hub.svg?url';

const def: ChoreDef = {
  id: 'mandarins',
  room: 'kitchen',
  hotspot: { x: 142, y: 560, w: 84, h: 64 },
  icon: '🍊',
  scene: MandarinsScene,
  strings,
  // calm chore, no clock: quality = peel + plate + nose (see README) → ≥0.8 ★★★, ≥0.55 ★★, else ★
  stars: (r) => (r.quality >= 0.8 ? 3 : r.quality >= 0.55 ? 2 : 1),
  resets: 'daily',
  order: 12,
  // a little heap of mandarins sitting in the enamel bowl on the kitchen shelf
  hubState: (_save, doneToday) => {
    if (!doneToday) return null;
    const r = hubRect('mandarins');
    if (!r) return null;
    return { texture: 'mandarins.hub', x: r.x + r.w / 2 + 2, y: r.y + r.h / 2 - 11, scale: 0.5 };
  },
};

export default def;
export const hubAssets: HubAssets = [{ key: 'mandarins.hub', url: hubUrl }];
