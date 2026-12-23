import type { ChoreDef } from '../../core/registry';
import TracksScene from './Scene';
import strings from './i18n';
import { PAGE_TOTAL, pagesDone } from './book';

/**
 * «Чьи следы?» — tracking + stealth in the winter forest (room 'forest'). Three trails a night: read the prints, creep up, catch the
 * moment with a pencil. Saved state = the nature notebook, see book.ts.
 */
const def: ChoreDef = {
  id: 'tracks',
  room: 'forest',
  hotspot: { x: 0, y: 0, w: 120, h: 120 },
  icon: '🐾',
  order: 220,
  scene: TracksScene,
  strings,
  // quality = mean of the trails: reading 25 % + closeness 35 % + the best moment sketched 40 %
  stars: (r) => (r.quality >= 0.7 ? 3 : r.quality >= 0.42 ? 2 : 1),
  resets: 'daily',
  hubBadge: (state) => `📓 ${pagesDone(state)}/${PAGE_TOTAL}`,
};
export default def;
