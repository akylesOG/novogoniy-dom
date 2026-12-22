import { collected, type ChoreDef } from '../../core/registry';
import { SPECIES } from './art';
import FishingScene from './Scene';
import strings from './i18n';

/**
 * Ice fishing on the pond — a place chore (room 'pond'). A sunset session: drill holes, pick a bait, jig, strike, reel
 * with a tension meter, then drag each catch into the bucket (small) / crate (big) or let the golden fish go.
 * Saved state (the "fish book", see Book in Scene.ts): { book: { [species]: timesCaught }, last, best?, finds?, total? }.
 */
const def: ChoreDef = {
  id: 'fishing',
  room: 'pond',
  hotspot: { x: 0, y: 0, w: 120, h: 120 },
  icon: '🎣',
  order: 120,
  scene: FishingScene,
  strings,
  // quality = session points / goal (sorted fish, big fish, records, fish of the day, wishes) → ≥0.8 ★★★, ≥0.55 ★★, else ★
  stars: (r) => (r.quality >= 0.8 ? 3 : r.quality >= 0.55 ? 2 : 1),
  resets: 'daily',
  hubBadge: (state) => `🐟 ${collected((state as { book?: unknown } | null)?.book)}/${SPECIES.length}`,
};

export default def;
