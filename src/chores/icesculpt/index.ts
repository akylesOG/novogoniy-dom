import { collected, type ChoreDef } from '../../core/registry';
import { DESIGNS } from './art';
import IceSculptScene from './Scene';
import strings from './i18n';

/**
 * Ice sculpture on the pond — a place chore (room 'pond'). Pick a design → trace the dotted outline with a chisel →
 * the outside chunks crumble away → polish by rubbing → set it on the stand and light it with coloured lanterns.
 * Saved state: { made: { [design]: times }, gallery: { design, acc, hue }[] (newest first, ≤ 8) }.
 */
const def: ChoreDef = {
  id: 'icesculpt',
  room: 'pond',
  hotspot: { x: 0, y: 0, w: 120, h: 120 },
  icon: '🧊',
  order: 140,
  scene: IceSculptScene,
  strings,
  // quality = share of the chisel path that stayed on the line → ≥0.8 ★★★, ≥0.55 ★★, else ★
  stars: (r) => (r.quality >= 0.8 ? 3 : r.quality >= 0.55 ? 2 : 1),
  resets: 'daily',
  hubBadge: (state) => `🦢 ${collected((state as { made?: unknown } | null)?.made)}/${DESIGNS.length}`,
};

export default def;
