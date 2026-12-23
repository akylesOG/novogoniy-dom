import type { ChoreDef } from '../../core/registry';
import SkiScene from './Scene';
import { ROUTES, readSave, starsOf } from './course';
import strings from './i18n';

const def: ChoreDef = {
  id: 'ski', room: 'forest', hotspot: { x: 380, y: 1000, w: 180, h: 220 }, icon: '🎿', order: 10, scene: SkiScene, strings,
  // quality only: rhythm, shooting, clean skiing, pace (see quality() in course.ts)
  stars: (r) => starsOf(r.quality), resets: 'daily',
  /** medals over the three trails; golds count first */
  hubBadge: (state) => {
    const m = readSave(state).medals, got = ROUTES.filter((r) => (m[r] ?? 0) > 0).length, gold = ROUTES.filter((r) => (m[r] ?? 0) >= 3).length;
    return gold ? `🥇 ${gold}/3` : got ? `🏅 ${got}/3` : undefined;
  },
};
export default def;
