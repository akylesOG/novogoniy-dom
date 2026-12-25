import type { ChoreDef } from '../../core/registry';
import { readSave, RIDES, starsFor } from './data';
import strings from './i18n';
import CablecarScene from './Scene';

/** «Канатная дорога» — a swinging cabin full of odd people, one brass lever (room 'mountain'). Saved state = Save + { mountain } (data.ts). */
const def: ChoreDef = {
  id: 'cablecar', room: 'mountain', hotspot: { x: 0, y: 0, w: 120, h: 120 }, icon: '🚡', order: 310, scene: CablecarScene, strings,
  // the share of passengers who arrive happy, best ride of the visit
  stars: (r) => starsFor(r.quality), resets: 'daily',
  hubBadge: (state) => { const s = readSave(state); return s.runs ? `🚡 ${s.done}/${RIDES.length}` : undefined; },
};
export default def;
