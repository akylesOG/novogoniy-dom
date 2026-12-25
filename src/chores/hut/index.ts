import type { ChoreDef } from '../../core/registry';
import HutScene from './Scene';
import { GUESTS, readSave, starsOf } from './data';
import strings from './i18n';

const def: ChoreDef = {
  id: 'hut', room: 'mountain', hotspot: { x: 360, y: 900, w: 200, h: 200 }, icon: '⌂', order: 61, scene: HutScene, strings,
  // how many guests slept sweetly
  stars: (r) => starsOf(r.quality), resets: 'daily',
  /** guests met */
  hubBadge: (state) => { const s = readSave(state); return s.n ? `♥ ${Object.keys(s.met).length}/${GUESTS.length}` : undefined; },
};
export default def;
