import type { ChoreDef } from '../../core/registry';
import AuroraScene from './Scene';
import { ALL_FOUND, found, readSave, starsOf } from './data';
import strings from './i18n';

const def: ChoreDef = {
  id: 'aurora', room: 'mountain', hotspot: { x: 360, y: 640, w: 200, h: 200 }, icon: '✦', order: 60, scene: AuroraScene, strings,
  // how many woke, how rich the painting of the night was (see night.ts)
  stars: (r) => starsOf(r.quality), resets: 'daily',
  /** pages of the book of the sky */
  hubBadge: (state) => { const s = readSave(state); return s.plays ? `✦ ${found(s)}/${ALL_FOUND}` : undefined; },
};
export default def;
