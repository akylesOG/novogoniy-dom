import type { ChoreDef } from '../../core/registry';
import { figures, readSave, starsOf } from './data';
import { ALBUM_FIGS } from './figures';
import strings from './i18n';
import FireworksScene from './Scene';

/** «Мастер салютов»: design real shells from pellets, then conduct them over the square (see Scene.ts). State: Save in data.ts. */
const def: ChoreDef = {
  id: 'fireworks', room: 'fair', hotspot: { x: 0, y: 0, w: 120, h: 120 }, icon: '🎆', order: 350, scene: FireworksScene, strings, stars: (r) => starsOf(r.quality), resets: 'daily',
  hubBadge: (state) => { const n = figures(readSave(state)).length; return n ? `🎆 ${n}/${ALBUM_FIGS.length}` : undefined; },
};
export default def;
