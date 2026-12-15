import type { ChoreDef } from '../../core/registry';
import { defaultStars } from '../../core/stars';
import ExampleScene from './Scene';
import strings from './i18n';

/** Reference chore. Copy this folder to start a new chore (see docs/CHORE_TEMPLATE.md). */
const def: ChoreDef = {
  id: '_example',
  room: 'kitchen',
  hotspot: { x: 80, y: 600, w: 160, h: 160 },
  icon: '🍊',
  scene: ExampleScene,
  strings,
  stars: (r) => defaultStars(r, 20),
  resets: 'daily',
  debugOnly: true,
  order: 999,
};

export default def;
