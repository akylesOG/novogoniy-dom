/**
 * Pure timing logic of the midnight finale (no Phaser) — shared by the scene and the hub countdown.
 *
 * The 12 chimes are scheduled so that chime 12 lands exactly on midnight:
 *   chime k (1..12) rings when msLeft (ms until chime 12) reaches (12 − k) · interval.
 * LIVE mode: msLeft = ms until the real local midnight (now(), debug-aware) → with a 3 s interval chime 1 rings at 23:59:27.
 * REHEARSAL: msLeft counts down from preroll + 11 · interval using scene time the scene accumulates itself.
 */
import { isMidnightWindow } from '../../core/clock';

export type FinaleMode = 'rehearsal' | 'live' | 'after';

/** Seconds between chimes in live mode (chime 1 at 23:59:27, chime 12 at 00:00:00). */
export const LIVE_INTERVAL_MS = 3000;
export const REHEARSAL_INTERVAL_MS = 2800;
export const REHEARSAL_PREROLL_MS = 3000;
export const FAST_INTERVAL_MS = 1200;
export const FAST_PREROLL_MS = 600;
/** Grace after chime 12 that still earns 2 stars. */
export const GRACE_MS = 6000;

export function finaleMode(d: Date): FinaleMode {
  if (!isMidnightWindow(d)) return 'rehearsal';
  return d.getMonth() === 0 ? 'after' : 'live';
}

/** Timestamp of the next local midnight after d (or d's own midnight if d is exactly 00:00:00.000). */
export function nextMidnight(d: Date): number {
  const m = new Date(d.getTime());
  m.setHours(24, 0, 0, 0);
  return m.getTime();
}

/** How many chimes have rung when chime 12 is msLeft away. */
export function chimesDue(msLeft: number, intervalMs: number): number {
  if (msLeft <= 0) return 12;
  return Math.max(0, 12 - Math.ceil(msLeft / intervalMs));
}

/** ms from now until chime k rings (≤ 0 = already rang). */
export function msUntilChime(k: number, msLeft: number, intervalMs: number): number {
  return msLeft - (12 - k) * intervalMs;
}

/** Quality (→ stars) from when the drink was finished relative to chime 12. lateMs ≤ 0 = before the last chime. */
export function qualityFor(lateMs: number): number {
  if (lateMs <= 0) return 1;
  if (lateMs <= GRACE_MS) return 0.8;
  return 0.45;
}

export function starsFor(quality: number): 1 | 2 | 3 {
  return quality >= 0.95 ? 3 : quality >= 0.7 ? 2 : 1;
}

/** "5:43:12" (h:mm:ss) or "3:12" (m:ss) when under an hour. */
export function formatLeft(ms: number, alwaysHours = true): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  const p = (n: number) => String(n).padStart(2, '0');
  return h > 0 || alwaysHours ? `${h}:${p(m)}:${p(sec)}` : `${m}:${p(sec)}`;
}

/** "23:59:57" */
export function formatClock(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

export type HubCountdown =
  | { kind: 'none' }
  | { kind: 'countdown'; ms: number }
  | { kind: 'hurry'; ms: number }
  | { kind: 'newyear' };

/** What the hub shows near the finale hotspot at time d. Nothing on ordinary days. */
export function hubCountdown(d: Date): HubCountdown {
  const mo = d.getMonth(), day = d.getDate(), h = d.getHours();
  if (mo === 0 && day === 1 && isMidnightWindow(d)) return { kind: 'newyear' };
  if (mo !== 11 || day !== 31 || h < 18) return { kind: 'none' };
  const ms = nextMidnight(d) - d.getTime();
  return isMidnightWindow(d) ? { kind: 'hurry', ms } : { kind: 'countdown', ms };
}
