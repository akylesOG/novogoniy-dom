import type { ChoreDef, HubAssets } from '../../core/registry';
import { hubRect } from '../../scenes/hub/layout';
import ShubaScene from './Scene';
import strings from './i18n';
import hubUrl from './assets/hub.svg?url';

/** Herring under a fur coat: grate → chop → layer by the recipe → smooth & decorate → cut a slice. */
const def: ChoreDef = {
  id: 'shuba',
  room: 'kitchen',
  hotspot: { x: 254, y: 700, w: 76, h: 72 },
  icon: '🐟',
  order: 11,
  scene: ShubaScene,
  strings,
  // real cooking takes its time: only the result counts, never the clock
  stars: (r) => (r.quality >= 0.82 ? 3 : r.quality >= 0.58 ? 2 : 1),
  resets: 'daily',
  hubState: (_save, doneToday) => {
    if (!doneToday) return null;
    const r = hubRect('shuba');
    if (!r) return null;
    // the hub rasterizes SVGs at 2× → draw at 0.5 for a crisp 72×46 dish
    return { texture: 'shuba.hub', x: r.x + r.w / 2, y: r.y + r.h / 2 + 2, scale: 0.5 };
  },
};

export default def;
export const hubAssets: HubAssets = [{ key: 'shuba.hub', url: hubUrl }];
