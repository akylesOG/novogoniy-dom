import type { ChoreDef } from '../../core/registry';
import ShovelScene from './Scene';
import strings from './i18n';

/**
 * Yard work in a snowstorm: shovel the paths, sand the ice, sweep the porch, then turn the snow into an ice slide.
 * The hub draws the path snowy / shovelled from store.isDoneToday('shovel').
 * Saved state: { day, clearedPct, bonusStar, finds?, slides? } (the last two are optional: older saves lack them).
 */
const def: ChoreDef = {
  id: 'shovel',
  room: 'yard',
  hotspot: { x: 560, y: 900, w: 120, h: 120 },
  icon: '❄️',
  order: 30,
  scene: ShovelScene,
  strings,
  // quality = tidy paths, aimed throws, hill height, no slips, finds (see README) → ≥0.8 ★★★, ≥0.55 ★★, else ★
  stars: (r) => (r.quality >= 0.8 ? 3 : r.quality >= 0.55 ? 2 : 1),
  resets: 'daily',
};

export default def;
