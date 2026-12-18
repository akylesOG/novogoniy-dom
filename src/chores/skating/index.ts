import type { ChoreDef } from '../../core/registry';
import SkatingScene from './Scene';
import strings from './i18n';
import { starsOf } from './rink';

/**
 * Skating on the frozen pond — the first VILLAGE MAP place chore (room 'pond': listed on the map, not in the hub).
 * Variants unlock with replays (save.chores.skating.timesDone): circle → figure-8 + twirl → pair → night lanterns → hockey.
 */
const def: ChoreDef = {
  id: 'skating',
  room: 'pond',
  // not shown in the hub (place chore); kept for the contract
  hotspot: { x: 0, y: 0, w: 120, h: 120 },
  icon: '⛸️',
  order: 110,
  scene: SkatingScene,
  strings,
  // quality = weighted goals (hoops, stars / lanterns / puck, twirl) → ≥0.9 ★★★, ≥0.55 ★★, else ★
  stars: (r) => starsOf(r.quality),
  resets: 'daily',
};

export default def;
