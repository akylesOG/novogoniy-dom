/**
 * WORLD CONTRACT (owned by the World agent). Original signatures are frozen; extra exports are additive.
 *
 *   addBackdrop(scene, opts) — sky gradient + (optional) tinted silhouette layers + snow + aurora,
 *                              all driven by clock.phase(). Re-checks the phase every 30 s and cross-fades (~3 s).
 *   addSnow(scene, opts)     — falling snow only (for indoor window views, chore scenes).
 *   horizonY(opts)           — y where the nearest snow ground starts (outdoor), e.g. to stand the house on.
 *   addGroundSnow(scene,y,o) — a soft foreground snow bank from y down to the bottom (hub yard etc.).
 *   getWeather()/setWeather()— current weather; force one at runtime. Also ?weather=calm|snow|blizzard.
 *
 * Depth bands: backdrop uses depths -1000..-100. Chore content should use 0..999. UI is 2000+.
 * All textures are generated once per game; everything is destroyed on scene shutdown.
 */
import type { DayPhase } from '../core/clock';
import { phase } from '../core/clock';
import { W, H } from '../core/style';
import { DEFAULT_HORIZON, WorldBackdrop, groundY, groundSnowTint } from './backdrop';
import { LAYERS, ensureWorldTextures } from './textures';
import type { Weather } from './weather';

export type { Weather } from './weather';
export { getWeather, setWeather, scheduledWeather } from './weather';

export interface BackdropOpts {
  /** outdoor = full landscape; sky = sky only (e.g. behind a window); plain = soft gradient for indoor chores */
  kind: 'outdoor' | 'sky' | 'plain';
  /** default: true for outdoor/sky, false for plain */
  snow?: boolean;
  /** 0..1 how much of the screen the landscape layers fill from the bottom (outdoor only). Default 0.45 */
  horizon?: number;
  /** force the weather for this backdrop (otherwise setWeather() > ?weather= > time-seeded schedule) */
  weather?: Weather;
  /** moon centre as fractions of W / H (default 0.72, 0.2) */
  moon?: { x: number; y: number };
  /** freeze a time-of-day phase instead of following the clock */
  phase?: DayPhase;
}

export interface Backdrop {
  destroy(): void;
  /** y where the nearest ground starts (outdoor; for other kinds the value for the given horizon). */
  readonly horizonY: number;
  /** current weather shown by this backdrop */
  readonly weather: Weather;
  /** current time-of-day phase shown */
  readonly phase: DayPhase;
  /** cross-fade to another phase (normally automatic from the clock) */
  setPhase(p: DayPhase, ms?: number): void;
  /** live particles owned by this backdrop (snow + chimney smoke) */
  particleCount(): number;
}

export function addBackdrop(scene: Phaser.Scene, opts: BackdropOpts): Backdrop {
  const b = new WorldBackdrop(scene, opts);
  registerLive(scene, b);
  return b;
}

export interface SnowOpts { density?: number; depth?: number; weather?: Weather }

export function addSnow(scene: Phaser.Scene, opts: SnowOpts): { destroy(): void } {
  const b = new WorldBackdrop(scene, { kind: 'snowOnly', snow: true, density: opts.density, depth: opts.depth ?? -100, weather: opts.weather });
  registerLive(scene, b);
  return b;
}

/** y (game units) where the nearest snow ground of an 'outdoor' backdrop starts. Same horizon as addBackdrop. */
export function horizonY(opts: { horizon?: number } = {}): number {
  return groundY(opts.horizon ?? DEFAULT_HORIZON);
}

export interface GroundSnowOpts { depth?: number; tint?: number; alpha?: number }

/**
 * A soft snow bank whose top edge sits at `y` (gently rising at the screen edges) and fills to the bottom.
 * Default depth 5 (scene content, in front of the backdrop), tint = phase-aware muted snow.
 */
export function addGroundSnow(scene: Phaser.Scene, y: number, opts: GroundSnowOpts = {}): { destroy(): void; objects: Phaser.GameObjects.Image[] } {
  ensureWorldTextures(scene);
  const art = LAYERS[4];
  const tint = opts.tint ?? groundSnowTint(phase());
  const depth = opts.depth ?? 5;
  const top = Math.round(y - art.base);
  const img = scene.add.image(0, top, art.key).setOrigin(0).setDepth(depth).setTint(tint).setAlpha(opts.alpha ?? 1);
  const objects = [img];
  const fillY = top + art.h - 1;
  if (fillY < H) objects.push(scene.add.image(0, fillY, 'px').setOrigin(0).setDisplaySize(W, H - fillY + 2).setDepth(depth).setTint(tint).setAlpha(opts.alpha ?? 1));
  return { objects, destroy: () => objects.forEach((o) => o.destroy()) };
}

// ── debug / tests: window.__world.stats() → { particles, weather, phase } for the newest live backdrop ──
const live = new Set<WorldBackdrop>();
function registerLive(scene: Phaser.Scene, b: WorldBackdrop): void {
  live.add(b);
  scene.events.once('shutdown', () => live.delete(b));
  scene.events.once('destroy', () => live.delete(b));
}
export function worldStats(): { particles: number; weather: Weather | null; phase: DayPhase | null; backdrops: number } {
  let particles = 0;
  let last: WorldBackdrop | null = null;
  live.forEach((b) => { if (b.destroyed) { live.delete(b); return; } particles += b.particleCount(); last = b; });
  const l = last as WorldBackdrop | null;
  return { particles, weather: l?.weather ?? null, phase: l?.phase ?? null, backdrops: live.size };
}
if (typeof window !== 'undefined') (window as unknown as { __world?: unknown }).__world = {
  stats: worldStats,
  /** debug: cross-fade every live backdrop to a phase */
  setPhase: (p: DayPhase, ms?: number) => live.forEach((b) => { if (!b.destroyed) b.setPhase(p, ms); }),
};
