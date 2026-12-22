import { collected, type ChoreDef } from '../../core/registry';
import { ITEMS } from './data';
import IceTreasureScene from './Scene';
import strings from './i18n';

/**
 * Ice treasures on the pond — a place chore (room 'pond'). A daily treasure hunt: read the map's riddles, slide over the pond, knock on
 * the ice (or peek with the magnifier), keep off the thin ice, then brush → polish → pick → chisel every find free (3 per run + a rare legend).
 * Saved state: Book in data.ts — { found: { [item]: times }, last: Item[], sets?, intact? }.
 */
const def: ChoreDef = {
  id: 'icetreasure',
  room: 'pond',
  hotspot: { x: 0, y: 0, w: 120, h: 120 },
  icon: '🧊',
  order: 130,
  scene: IceTreasureScene,
  strings,
  // quality = 1 − 0.1 per damage level of a find − 0.07 per slip on thin ice → ≥0.8 ★★★, ≥0.55 ★★, else ★
  stars: (r) => (r.quality >= 0.8 ? 3 : r.quality >= 0.55 ? 2 : 1),
  resets: 'daily',
  hubBadge: (state) => `💎 ${collected((state as { found?: unknown } | null)?.found)}/${ITEMS.length}`,
};

export default def;
