import type { ChoreDef } from '../../core/registry';
import { lit, load } from './data';
import strings from './i18n';
import MorozScene from './Scene';
/**
 * Night of Presents — a fair chore: the finger is Ded Moroz's staff, frost grows where it goes, Snegurochka crosses it with a present.
 * Saved state (data.ts): { v, m: { [level]: medal bits }, flights, best, fair: { windows } }.
 */
const def: ChoreDef = { id: 'moroz', room: 'fair', hotspot: { x: 0, y: 0, w: 120, h: 120 }, icon: '❄️', order: 360, scene: MorozScene, strings, stars: (r) => (r.quality >= 0.72 ? 3 : r.quality >= 0.42 ? 2 : 1), resets: 'daily', hubBadge: (state) => { const n = lit(load(state)); return n ? `🎁 ${n}/24` : undefined; } };
export default def;
