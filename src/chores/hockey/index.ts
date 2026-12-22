import type { ChoreDef } from '../../core/registry';
import HockeyScene from './Scene';
import strings from './i18n';
import { starsOf } from './rink';

/**
 * Ice hockey on the village pond (room 'pond'): clear the snowy rink with a shovel, then flick 6 pucks at a snowman goalie.
 * Replays (save.chores.hockey.timesDone) make the goalie quicker and add a dog defender.
 */
const def: ChoreDef = {
  id: 'hockey',
  room: 'pond',
  hotspot: { x: 0, y: 0, w: 120, h: 120 },
  icon: '🏒',
  order: 111,
  scene: HockeyScene,
  strings,
  // quality = goals / shots → ≥0.8 ★★★ (5–6 goals), ≥0.45 ★★ (3–4), else ★
  stars: (r) => starsOf(r.quality),
  resets: 'daily',
};

export default def;
