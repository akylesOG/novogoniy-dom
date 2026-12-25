import type { ChoreDef } from '../../core/registry';
import { readDiary, starsOf, WALLS } from './data';
import strings from './i18n';
import LeopardScene from './Scene';

/** «Снежный барс» — climb with your own hands and win the trust of a wild snow leopard (room 'mountain'). Saved state = Diary, see data.ts. */
const def: ChoreDef = {
  id: 'leopard', room: 'mountain', hotspot: { x: 0, y: 0, w: 120, h: 120 }, icon: '🐾', order: 340, scene: LeopardScene, strings,
  // falls after the first, scares, finds (qualityOf in data.ts)
  stars: (r) => starsOf(r.quality), resets: 'daily',
  hubBadge: (state) => { const d = readDiary(state); return d.runs ? `🐾 ${d.done}/${WALLS.length}` : undefined; },
};
export default def;
