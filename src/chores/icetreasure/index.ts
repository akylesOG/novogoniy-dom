import { collected, type ChoreDef } from '../../core/registry';
import { ITEMS } from './art';
import IceTreasureScene from './Scene';
import strings from './i18n';

/**
 * Ice treasures on the pond — a place chore (room 'pond'). Brush the snow off a patch of ice, polish the frost with
 * circles, then chip the frozen things free with a little hammer (4 per run).
 * Saved state: { found: { [item]: times }, last: Item[] } (the "found collection").
 */
const def: ChoreDef = {
  id: 'icetreasure',
  room: 'pond',
  hotspot: { x: 0, y: 0, w: 120, h: 120 },
  icon: '🧊',
  order: 130,
  scene: IceTreasureScene,
  strings,
  // quality = 1 − 0.1 per stray hammer tap on empty ice → ≥0.8 ★★★, ≥0.55 ★★, else ★
  stars: (r) => (r.quality >= 0.8 ? 3 : r.quality >= 0.55 ? 2 : 1),
  resets: 'daily',
  hubBadge: (state) => `💎 ${collected((state as { found?: unknown } | null)?.found)}/${ITEMS.length}`,
};

export default def;
