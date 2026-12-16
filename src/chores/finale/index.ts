import type { ChoreDef } from '../../core/registry';
import { hubRect } from '../../scenes/hub/layout';
import FinaleScene from './Scene';
import strings from './i18n';
import { starsFor } from './timing';

/**
 * The midnight finale: 12 chimes → write a wish, burn it, drop the ash into the glass, drink before the last chime → fireworks.
 * Playable any day as a "rehearsal"; Dec 31 23:55–00:10 it runs on the real clock (see README.md).
 */
const def: ChoreDef = {
  id: 'finale',
  room: 'outside',
  hotspot: hubRect('finale') ?? { x: 415, y: 1100, w: 110, h: 120 },
  icon: '🥂',
  order: 90,
  scene: FinaleScene,
  strings,
  // quality encodes timing: 1 = before chime 12, 0.8 = within a few seconds after, else 0.45
  stars: (r) => starsFor(r.quality),
  resets: 'daily',
};

export default def;
