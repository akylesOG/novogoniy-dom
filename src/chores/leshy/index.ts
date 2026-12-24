import type { ChoreDef } from '../../core/registry';
import LeshyScene from './Scene';
import strings from './i18n';
import { ALL, found } from './state';

/**
 * «Чаща Лешего» — the Leshy is one of the things on the glade and none of them looks wrong (room 'forest'). Two hunts, riddles, tea under the roots.
 * The law of the hunt: hunt.ts. Saved state (things he "borrowed", friendship): state.ts.
 */
const def: ChoreDef = {
  id: 'leshy', room: 'forest', hotspot: { x: 0, y: 0, w: 120, h: 120 }, icon: '🌿', order: 240, scene: LeshyScene, strings,
  // quality = 1 minus wrong accusations, wrong answers, things not won back and whistling. Never time.
  stars: (r) => (r.quality >= 0.8 ? 3 : r.quality >= 0.5 ? 2 : 1),
  resets: 'daily',
  hubBadge: (s) => `🌿 ${found(s)}/${ALL.length}`,
};
export default def;
