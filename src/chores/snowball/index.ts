import type { ChoreDef, HubAssets } from '../../core/registry';
import { phase, type DayPhase } from '../../core/clock';
import { hubLayout } from '../../scenes/hub/layout';
import SnowballScene from './Scene';
import strings from './i18n';
import { starsOf } from './geom';
import { hubSvg } from './hub';
import { LEVELS, readProgress, totalFlakes } from './modes';

const PHASES: DayPhase[] = ['day', 'dawn', 'dusk', 'night'];

const def: ChoreDef = {
  id: 'snowball',
  room: 'yard',
  hotspot: { x: 224, y: 820, w: 160, h: 92 },
  icon: '🎯',
  order: 50,
  scene: SnowballScene,
  strings,
  // quality = hits / (throws · 0.55), see geom.ts → ≥0.75 ★★★, ≥0.4 ★★, else ★
  stars: (r) => starsOf(r.quality),
  resets: 'daily',
  /** Levels: snowflakes earned at the current difficulty; else the best endless score. */
  hubBadge: (state) => {
    const p = readProgress(state);
    const fl = totalFlakes(p, p.diff);
    if (fl > 0) return `❄ ${fl}/${LEVELS.length * 3}`;
    return p.best[p.diff] > 0 ? `∞ ${p.best[p.diff]}` : undefined;
  },
  /** Today's fight leaves a few snowball splats on the front fence, below the fort (until the daily reset). */
  hubState: (_save, doneToday) => {
    if (!doneToday) return null;
    const L = hubLayout();
    const r = L.rects.snowball;
    if (!r) return null;
    // left fence run ends at gateX − 52; keep the splats on the pickets under the fort
    const x = Math.min(r.x + r.w / 2 - 40, L.gateX - 52 - 70);
    return {
      texture: `snowball.hub.${phase()}`, x, y: L.fenceY - 30, scale: 0.5,
      depth: 200 + Math.max(0, L.fenceY - L.groundY) * 0.5 + 0.5,
    };
  },
};

export default def;
export const hubAssets: HubAssets = PHASES.map((p) => ({ key: `snowball.hub.${p}`, url: hubSvg(p) }));
