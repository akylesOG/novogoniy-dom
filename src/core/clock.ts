import { debug, type DebugParams } from './debug';

export type DayPhase = 'night' | 'dawn' | 'day' | 'dusk';

/** Current time, honoring ?time / ?date debug overrides. Fake time keeps ticking from page load. */
export function makeClock(params: Pick<DebugParams, 'time' | 'date'>, realNow: () => number = Date.now) {
  const start = realNow();
  const base = new Date(start);
  if (params.date) base.setFullYear(params.date.y, params.date.mo - 1, params.date.d);
  if (params.time) base.setHours(params.time.h, params.time.m, 0, 0);
  const offset = base.getTime() - start;
  return () => new Date(realNow() + offset);
}

export const now: () => Date = makeClock(debug);

/** Local calendar day as YYYY-MM-DD (used for daily chore resets). */
export function dayKey(d: Date = now()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Fractional hour 0..24. */
export function hourOf(d: Date = now()): number {
  return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
}

/**
 * Winter day in central Russia: dark early.
 * night <6:30, dawn 6:30–9, day 9–15:30, dusk 15:30–18, night ≥18.
 */
export function phaseAt(h: number): DayPhase {
  if (h < 6.5) return 'night';
  if (h < 9) return 'dawn';
  if (h < 15.5) return 'day';
  if (h < 18) return 'dusk';
  return 'night';
}

export function phase(d: Date = now()): DayPhase {
  return phaseAt(hourOf(d));
}

/** Is it New Year's Eve close to midnight (23:55 Dec 31 .. 00:10 Jan 1)? Drives the real-time finale. */
export function isMidnightWindow(d: Date = now()): boolean {
  const m = d.getMonth(), day = d.getDate(), h = d.getHours(), min = d.getMinutes();
  return (m === 11 && day === 31 && h === 23 && min >= 55) || (m === 0 && day === 1 && h === 0 && min < 10);
}
