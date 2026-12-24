import type { ChoreDef } from '../../core/registry';
import strings from './i18n';
import OrganScene from './Scene';
import { ALL_DRUMS } from './music';
import { readSave, starsOf } from './state';
/**
 * «Шарманка» — turn the crank, read the crowd, set your own pins (room 'fair').
 * Saved state: OrganSave in state.ts (`fair.tune` = the melody the organ plays in the square).
 */
const def: ChoreDef = { id: 'organ', room: 'fair', hotspot: { x: 0, y: 0, w: 120, h: 120 }, icon: '🎶', order: 330, scene: OrganScene, strings, stars: (r) => starsOf(r.quality), resets: 'daily',
  hubBadge: (s) => `♪ ${readSave(s).drums.length}/${ALL_DRUMS.length}`,
};
export default def;
