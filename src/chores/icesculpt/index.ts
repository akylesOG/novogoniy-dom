import { collected, type ChoreDef } from '../../core/registry';
import { DESIGNS } from './art';
import IceSculptScene from './Scene';
import strings from './i18n';

/**
 * Ice sculpture on the pond — a place chore (room 'pond'). Judge grandpa Mikhalych rates each stage:
 * pick a design (or free carving) → pour water into the mould → saw off big chunks → chisel + mallet on the beat
 * → rasp the edges smooth → engrave details (unlocks after 1 run) → polish with cloth / blow-torch (unlocks after 3)
 * → pick lantern colours → photo card flies into the gallery.
 * Saved state: { made: { [design]: times }, gallery: { design, acc, hue, score? }[] (newest first, ≤ 8), free?: { shape, hue, score? }[] (≤ 4) }.
 */
const def: ChoreDef = {
  id: 'icesculpt',
  room: 'pond',
  hotspot: { x: 0, y: 0, w: 120, h: 120 },
  icon: '🧊',
  order: 140,
  scene: IceSculptScene,
  strings,
  // quality = weighted stage ratings (pour, saw, chisel, rasp, engrave, polish) → ≥0.8 ★★★, ≥0.55 ★★, else ★
  stars: (r) => (r.quality >= 0.8 ? 3 : r.quality >= 0.55 ? 2 : 1),
  resets: 'daily',
  hubBadge: (state) => `🦢 ${collected((state as { made?: unknown } | null)?.made)}/${DESIGNS.length}`,
};

export default def;
