import type { ChoreDef } from '../../core/registry';
import { readSave } from './data';
import strings from './i18n';
import { starsOf } from './mood';
import PuppetsScene from './Scene';

/** «Петрушка»: improvised New Year puppet comedy, a live glove puppet under the thumb (see Scene.ts). State: PupSave in data.ts. */
const def: ChoreDef = {
  id: 'puppets', room: 'fair', hotspot: { x: 0, y: 0, w: 120, h: 120 }, icon: '🎭', order: 320, scene: PuppetsScene, strings, stars: (r) => starsOf(r.quality), resets: 'daily',
  hubBadge: (state) => { const n = readSave(state).ends.length; return n ? `🎭 ${n}` : undefined; },
};
export default def;
