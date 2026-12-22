import type { ChoreDef, HubAssets } from '../../core/registry';
import { hubRect } from '../../scenes/hub/layout';
import OlivierScene from './Scene';
import strings from './i18n';
import hubUrl from './assets/hub.svg?url';

const def: ChoreDef = {
  id: 'olivier',
  room: 'kitchen',
  hotspot: { x: 184, y: 600, w: 76, h: 72 },
  icon: '🥗',
  order: 10,
  scene: OlivierScene,
  strings,
  // real cooking takes its time: only the taste counts, never the clock
  stars: (r) => (r.quality >= 0.82 ? 3 : r.quality >= 0.58 ? 2 : 1),
  resets: 'daily',
  hubState: (_save, doneToday) => {
    if (!doneToday) return null;
    const r = hubRect('olivier');
    if (!r) return null;
    // hub.svg is 70×50, loaded at 2× → draw at 0.5 so it is 70×50 game units, sitting on the table
    return { texture: 'olivier.hub', x: r.x + r.w / 2, y: r.y + r.h / 2, scale: 0.5 };
  },
};

export default def;
export const hubAssets: HubAssets = [{ key: 'olivier.hub', url: hubUrl }];
