import type { ChoreDef } from '../../core/registry';
import { readSave, starsOf } from './data';
import strings from './i18n';
import GlassScene from './Scene';

/** «Стеклодув»: real blown-glass ornaments out of a living soft body of molten glass (see Scene.ts). State: GlassSave in data.ts. */
const def: ChoreDef = {
  id: 'glass', room: 'fair', hotspot: { x: 0, y: 0, w: 120, h: 120 }, icon: '🔮', order: 310, scene: GlassScene, strings, stars: (r) => starsOf(r.quality), resets: 'daily',
  hubBadge: (state) => { const n = readSave(state).made; return n ? `🔮 ${n}` : undefined; },
};
export default def;
