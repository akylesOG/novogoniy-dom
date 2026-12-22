import { collected, type ChoreDef } from '../../core/registry';
import { SPECIES } from './art';
import FishingScene from './Scene';
import strings from './i18n';

/**
 * Ice fishing on the pond — a place chore (room 'pond'). Drill a hole, drop the line, wait for the float, reel in 3 fish.
 * Saved state: { book: { [species]: timesCaught }, last: Species[] } (the "fish book").
 */
const def: ChoreDef = {
  id: 'fishing',
  room: 'pond',
  hotspot: { x: 0, y: 0, w: 120, h: 120 },
  icon: '🎣',
  order: 120,
  scene: FishingScene,
  strings,
  // quality = 1 − 0.15 per fish that got away → ≥0.8 ★★★, ≥0.55 ★★, else ★
  stars: (r) => (r.quality >= 0.8 ? 3 : r.quality >= 0.55 ? 2 : 1),
  resets: 'daily',
  hubBadge: (state) => `🐟 ${collected((state as { book?: unknown } | null)?.book)}/${SPECIES.length}`,
};

export default def;
