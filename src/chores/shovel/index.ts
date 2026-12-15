import type { ChoreDef } from '../../core/registry';
import { defaultStars } from '../../core/stars';
import ShovelScene from './Scene';
import strings from './i18n';

/**
 * Snow shoveling. The hub already draws the path snowy / shoveled from store.isDoneToday('shovel'),
 * so no hubState here. Saved state: { day, clearedPct, bonusStar }.
 */
const def: ChoreDef = {
  id: 'shovel',
  room: 'yard',
  hotspot: { x: 560, y: 900, w: 120, h: 120 },
  icon: '❄️',
  order: 30,
  scene: ShovelScene,
  strings,
  stars: (r) => defaultStars(r, 70),
  resets: 'daily',
};

export default def;
