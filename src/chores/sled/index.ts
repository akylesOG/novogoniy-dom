import type { ChoreDef } from '../../core/registry';
import { t } from '../../core/i18n';
import { hubRect } from '../../scenes/hub/layout';
import SledScene from './Scene';
import strings from './i18n';
import { starsOf } from './route';
import { TRACKS } from './downhill/tracks';

const def: ChoreDef = {
  id: 'sled',
  room: 'yard',
  // the hub already draws the sled at hubRect('sled')
  hotspot: hubRect('sled') ?? { x: 47, y: 1050, w: 170, h: 96 },
  icon: '🛷',
  order: 70,
  scene: SledScene,
  strings,
  // quality = stars collected / stars on the route → ≥0.75 ★★★, ≥0.4 ★★, else ★ (never 0)
  stars: (r) => starsOf(r.quality),
  resets: 'daily',
  /** «Трассы»: snowflakes earned; else the best endless distance (state.dh, see downhill/Downhill.ts loadDh). */
  hubBadge: (state) => {
    const dh = (state as { dh?: { diff?: 'easy' | 'normal' | 'hard'; flakes?: number[]; best?: Record<string, number> } } | null)?.dh;
    const fl = (dh?.flakes ?? []).reduce((a, b) => a + (Number(b) || 0), 0);
    if (fl > 0) return `❄ ${fl}/${TRACKS.length * 3}`;
    const best = Number(dh?.best?.[dh?.diff ?? 'normal']) || 0;
    return best > 0 ? `∞ ${t('sled.dh.m', { m: best })}` : undefined;
  },
};

export default def;
