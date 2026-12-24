import type { ChoreDef } from '../../core/registry';
import strings from './i18n';
import CarouselScene from './Scene';
import { readSave, starsOf } from './state';
import { LEVELS } from './levels';

/** «Карусель»: a clockwork you can touch under the painted floor of a hundred-year-old carousel (see Scene.ts). State: CarouselSave in state.ts. */
const def: ChoreDef = {
  id: 'carousel', room: 'fair', hotspot: { x: 0, y: 0, w: 120, h: 120 }, icon: '🎠', order: 340, scene: CarouselScene, strings, stars: (r) => starsOf(r.quality), resets: 'daily',
  hubBadge: (state) => { const n = Object.keys(readSave(state).done).length; return n ? `🎠 ${n}/${LEVELS.length}` : undefined; },
};
export default def;
