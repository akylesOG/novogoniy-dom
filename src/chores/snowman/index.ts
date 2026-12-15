import type { ChoreDef } from '../../core/registry';
import { defaultStars } from '../../core/stars';
import { hubRect } from '../../scenes/hub/layout';
import SnowmanScene from './Scene';
import strings from './i18n';
import { hubDraw, hubPreload } from './hub';

/**
 * Snowman: roll three balls, stack them, dress him up. Daily.
 * save.chores.snowman.state = SnowmanState (see geom.ts); the hub draws a mini of it via hubDraw while done today.
 */
const def: ChoreDef = {
  id: 'snowman',
  room: 'yard',
  hotspot: hubRect('snowman') ?? { x: 51, y: 860, w: 150, h: 160 },
  icon: '☃️',
  order: 40,
  scene: SnowmanScene,
  strings,
  stars: (r) => defaultStars(r, 120),
  resets: 'daily',
  hubPreload,
  hubDraw,
};

export default def;
