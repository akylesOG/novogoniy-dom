import Phaser from 'phaser';
import { H, W } from '../../core/style';
import { lightKid } from '../../forest';
import { createKid, type Kid } from '../../kid';
import { addMountain, bakeM, glow, mix, paintPeakFir, paintScope, rgba, settle, SCOPE, blob, type Fixture, type Guide, type Mountain } from '../../mountain';
import { G, HOME, LAKE, paintHome, paintLake, RIDGE_PTS, ridge } from './beings';
import { COLS, DYES, type Brush, type Wish } from './data';

/** The place: a hollow under the sky, a ridge in front of the sea of clouds, and the mound of the summit where the kid stands. */
export const FG = H - 214, KID_AT = { x: 74, y: H - 164 };
const sculpt = (g: Guide): void => { const p = RIDGE_PTS; g.rock([...p, W + 60, H + 80, -60, H + 80]); g.snow([...p, W + 60, G + 40, 620, G + 118, 480, G + 104, 360, G + 138, 200, G + 112, 90, G + 80, -60, G + 60]); g.snow([-60, FG - 34, 120, FG - 22, 300, FG + 20, 520, FG + 34, W + 60, FG + 6, W + 60, H + 80, -60, H + 80]); g.bulge(360, G + 190, 300, 90, 0.5); };

export function buildPlace(s: Phaser.Scene, seed: number, cast: Wish[], lobby = false): { M: Mountain; kid: Kid; dark: Phaser.GameObjects.Image; dawn: Phaser.GameObjects.Image } {
  const has = (id: string) => cast.some((w) => w.id === id), fx: Fixture[] = [];
  if (has('flock')) fx.push({ y0: G - 200, y1: G + 20, paint: (c, P) => paintHome(c, P, HOME.x, ridge(HOME.x) + 6) }); if (has('lake') || lobby) fx.push({ y0: G, y1: G + 120, paint: (c, P) => paintLake(c, P, LAKE.x, LAKE.y, LAKE.rx, LAKE.ry) });
  if (lobby) fx.push({ y0: G - 300, y1: G + 60, paint: (c, P) => { paintPeakFir(c, P, 120, ridge(120) + 14, 0.82); } }, { y0: G - 130, y1: G + 40, paint: (c, P) => { void SCOPE; paintScope(c, P, 610, ridge(610) + 14, 1.1); settle(c, P, 610, ridge(610) + 16, 70); } });
  const M = addMountain(s, { id: 'aurora', seed, time: 'night', sculpt, horizon: H * 0.66, clouds: 2, snowfall: 0.45, fixtures: fx, lights: [...(has('flock') ? [{ x: HOME.x + 26, y: G - 40, r: 170, power: 0.6 }] : []), ...(lobby ? [{ x: 120, y: G - 30, r: 260, power: 0.7 }] : []), { x: KID_AT.x + 20, y: KID_AT.y - 6, r: 150, power: 0.55 }] });
  // the land sleeps in the dark; the more light in the sky, the more of it is seen
  const key = bakeM(M, s, 'dark', 8, 256, (c) => { const g = c.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, 'rgba(4,8,36,0)'); g.addColorStop(0.18, 'rgba(4,8,36,0.8)'); g.addColorStop(1, 'rgba(4,8,36,1)'); c.fillStyle = g; c.fillRect(0, 0, 8, 256); }), dark = s.add.image(0, H * 0.46, key).setOrigin(0).setDisplaySize(W, H * 0.54 + 4).setDepth(-480).setAlpha(0.6);
  const dk = bakeM(M, s, 'dawn', 8, 256, (c) => { const g = c.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, 'rgba(60,70,170,0.25)'); g.addColorStop(0.45, 'rgba(190,110,170,0.55)'); g.addColorStop(0.8, 'rgba(255,170,110,0.95)'); g.addColorStop(1, 'rgba(255,210,140,1)'); c.fillStyle = g; c.fillRect(0, 0, 8, 256); }), dawn = s.add.image(0, 0, dk).setOrigin(0).setDisplaySize(W, H * 0.68).setDepth(-961).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
  const kid = createKid(s, KID_AT.x, KID_AT.y, { scale: 0.36 }); kid.setDepth(100); lightKid(s, { ...M.P, sprite: mix(M.P.sprite, 0xffe8d0, 0.55) }, kid, { lantern: true });
  return { M, kid, dark, dawn };
}
/** a drop of colour, 96 × 96 */
export function orbKey(s: Phaser.Scene, M: Mountain, b: Brush): string { return bakeM(M, s, 'orb.' + b, 96, 96, (c) => { const m = COLS[b === 'prism' ? 'ice' : b]; if (b === 'prism') { DYES.forEach((d, i) => { const a = (i / 5) * 6.283; glow(c, 48 + Math.cos(a) * 15, 48 + Math.sin(a) * 15, 30, COLS[d][1], 1); }); glow(c, 48, 48, 22, 0xffffff, 0.9); } else { glow(c, 48, 48, 47, m[1], 0.75); const g = c.createRadialGradient(40, 38, 3, 48, 48, 27); g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, rgba(m[0])); g.addColorStop(0.8, rgba(m[1])); g.addColorStop(1, rgba(mix(m[1], m[2], 0.6))); c.fillStyle = g; blob(c, 48, 48, 27, 27); } }, 1.4); }
