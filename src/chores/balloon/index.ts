import type { ChoreDef } from '../../core/registry';
import { known, readSave } from './data';
import strings from './i18n';
import BalloonScene from './Scene';
/**
 * The Hot-Air Balloon — a mountain chore. One thumb holds the flame; every height has its own wind.
 * Saved state (data.ts): Save + { mountain: { look, huts } } for the living mountain.
 */
const def: ChoreDef = { id: 'balloon', room: 'mountain', hotspot: { x: 0, y: 0, w: 120, h: 120 }, icon: '🎈', order: 450, scene: BalloonScene, strings, stars: (r) => (r.quality >= 0.78 ? 3 : r.quality >= 0.45 ? 2 : 1), resets: 'daily', hubBadge: (state) => { const n = known(readSave(state)); return n ? `🎈 ${n}/8` : undefined; } };
export default def;
