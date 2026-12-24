import { collected, type ChoreDef } from '../../core/registry';
import { GUESTS } from './guests';
import strings from './i18n';
import CampfireScene from './Scene';
/**
 * Campfire — a forest chore: build and tend a simulated fire for one night; its light decides who comes.
 * Saved state (Album in Scene.ts): { v, nights, seen: { [guest]: happy visits }, gifts, keep, taught, best }.
 */
const def: ChoreDef = { id: 'campfire', room: 'forest', hotspot: { x: 0, y: 0, w: 120, h: 120 }, icon: '🔥', order: 230, scene: CampfireScene, strings, stars: (r) => (r.quality >= 0.78 ? 3 : r.quality >= 0.5 ? 2 : 1), resets: 'daily',
  hubBadge: (state) => { const n = collected((state as { seen?: object } | null)?.seen); return n ? `📖 ${n}/${GUESTS.length}` : undefined; },
};
export default def;
