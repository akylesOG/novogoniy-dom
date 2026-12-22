import type { ChoreDef, HubAssets } from '../../core/registry';
import { hubRect } from '../../scenes/hub/layout';
import TableScene from './Scene';
import strings from './i18n';
import hubUrl from './assets/hub.svg?url';

const def: ChoreDef = {
  id: 'table',
  room: 'kitchen',
  hotspot: { x: 193, y: 700, w: 128, h: 60 },
  icon: '🍽',
  scene: TableScene,
  strings,
  // the doorbell clock is already part of the quality (see README)
  stars: (r) => (r.quality >= 0.82 ? 3 : r.quality >= 0.58 ? 2 : 1),
  resets: 'daily',
  order: 13,
  // white tablecloth + candles + champagne laid over the kitchen table (its top is ~40 units above the rect center)
  hubState: (_save, doneToday) => {
    if (!doneToday) return null;
    const r = hubRect('table');
    if (!r) return null;
    return { texture: 'table.hub', x: r.x + r.w / 2, y: r.y + r.h / 2 - 42, scale: 0.5 };
  },
};

export default def;
export const hubAssets: HubAssets = [{ key: 'table.hub', url: hubUrl }];
