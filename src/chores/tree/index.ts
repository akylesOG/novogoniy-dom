import type { ChoreDef } from '../../core/registry';
import { defaultStars } from '../../core/stars';
import { hubRect } from '../../scenes/hub/layout';
import TreeScene from './Scene';
import strings from './i18n';
import { hubDraw, hubPreload } from './hub';

/** Decorating the New Year tree (ёлка). The result persists (resets: 'never'); see README.md. */
const def: ChoreDef = {
  id: 'tree',
  room: 'treeRoom',
  hotspot: hubRect('tree') ?? { x: 451, y: 400, w: 104, h: 210 },
  icon: '🎄',
  order: 20,
  scene: TreeScene,
  strings,
  stars: (r) => defaultStars(r, 150),
  resets: 'never',
  hubPreload,
  hubDraw,
};

export default def;
