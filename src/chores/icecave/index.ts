import type { ChoreDef } from '../../core/registry';
import IceCaveScene from './Scene';
import { ALL_FOUND, found, readSave, starsOf } from './data';
import strings from './i18n';

const def: ChoreDef = {
  id: 'icecave', room: 'mountain', hotspot: { x: 360, y: 640, w: 200, h: 200 }, icon: '✧', order: 58, scene: IceCaveScene, strings,
  // everybody wakes in the end; the crystals hidden in the walls make the difference
  stars: (r) => starsOf(r.quality), resets: 'daily',
  hubBadge: (state) => { const s = readSave(state); return s.plays ? `✧ ${found(s)}/${ALL_FOUND}` : undefined; },
};
export default def;
