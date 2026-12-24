import type { ChoreDef } from '../../core/registry';
import SkiScene from './Scene';
import { TOTAL, readSave, replies, starsOf } from './data';
import strings from './i18n';

const def: ChoreDef = {
  id: 'ski', room: 'forest', hotspot: { x: 380, y: 1000, w: 180, h: 220 }, icon: '✉', order: 10, scene: SkiScene, strings,
  // letters delivered, how close, the parcel's condition, cones, falls (see quality() in data.ts)
  stars: (r) => starsOf(r.quality), resets: 'daily',
  /** replies received, over the whole story */
  hubBadge: (state) => { const n = replies(readSave(state)); return n ? `✉ ${n}/${TOTAL}` : undefined; },
};
export default def;
