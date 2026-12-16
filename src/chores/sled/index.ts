import type { ChoreDef } from '../../core/registry';
import { hubRect } from '../../scenes/hub/layout';
import SledScene from './Scene';
import strings from './i18n';
import { starsOf } from './route';

const def: ChoreDef = {
  id: 'sled',
  room: 'yard',
  // the hub already draws the sled at hubRect('sled')
  hotspot: hubRect('sled') ?? { x: 47, y: 1050, w: 170, h: 96 },
  icon: '🛷',
  order: 70,
  scene: SledScene,
  strings,
  // quality = stars collected / stars on the route → ≥0.75 ★★★, ≥0.4 ★★, else ★ (never 0)
  stars: (r) => starsOf(r.quality),
  resets: 'daily',
};

export default def;
