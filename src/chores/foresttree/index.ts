import type { ChoreDef } from '../../core/registry';
import strings from './i18n';
import ForestTreeScene from './Scene';
import { NAMES } from './trees';

/**
 * The forester's tree — a forest chore (room 'forest'): choose → saw with a two-handed saw → the fall → haul it home → the yard.
 * Saved state (Album in Scene.ts): { v, trees: last trees brought, seen: { [name index]: times }, best, finds }.
 */
const def: ChoreDef = {
  id: 'foresttree',
  room: 'forest',
  hotspot: { x: 0, y: 0, w: 120, h: 120 },
  icon: '🌲',
  order: 210,
  scene: ForestTreeScene,
  strings,
  // quality: how well the tree fits the wish .35, rhythm of the saw .2, the fall .1, boughs kept .25, pie still warm .1
  stars: (r) => (r.quality >= 0.8 ? 3 : r.quality >= 0.58 ? 2 : 1),
  resets: 'daily',
  hubBadge: (state) => { const n = Object.keys((state as { seen?: object } | null)?.seen ?? {}).length; return n ? `🌲 ${n}/${NAMES}` : undefined; },
};
export default def;
