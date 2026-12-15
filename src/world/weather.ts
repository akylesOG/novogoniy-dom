import { now } from '../core/clock';
import { hash01, lerp } from './rng';

export type Weather = 'calm' | 'snow' | 'blizzard';

/** Numbers the snow system reads every frame. Smoothly eased between states. */
export interface WeatherParams {
  far: number;     // emission multipliers per snow layer
  mid: number;
  near: number;
  bokeh: number;
  fall: number;    // extra fall speed multiplier (1 = normal)
  wind: number;    // px/s horizontal drift (near layer; far layers get less)
  gust: number;    // amplitude of the wind wobble
  haze: number;    // 0..1 alpha of the soft white-out overlay
}

export const WEATHER_PARAMS: Record<Weather, WeatherParams> = {
  calm:     { far: 1,   mid: 1,   near: 1,   bokeh: 1,  fall: 1,   wind: 8,   gust: 10, haze: 0 },
  snow:     { far: 1.5, mid: 1.6, near: 1.7, bokeh: 2,  fall: 1.2, wind: 22,  gust: 18, haze: 0.07 },
  blizzard: { far: 3,   mid: 4.5, near: 6,   bokeh: 14, fall: 2.4, wind: 190, gust: 60, haze: 0.34 },
};

export function mixParams(a: WeatherParams, b: WeatherParams, t: number): WeatherParams {
  const o = {} as WeatherParams;
  (Object.keys(a) as (keyof WeatherParams)[]).forEach((k) => { o[k] = lerp(a[k], b[k], t); });
  return o;
}

const SLOT_MS = 150_000; // weather is decided per 2.5-minute slot

/**
 * Deterministic schedule seeded by the clock (so it's calm and the same for everyone at a given time):
 * ~60 % calm, ~33 % light-to-heavier snow, ~7 % of slots contain a short 20–40 s soft blizzard
 * (snowy before and after it).
 */
export function scheduledWeather(ms: number = now().getTime()): Weather {
  const slot = Math.floor(ms / SLOT_MS);
  const r = hash01(slot, 1);
  if (r < 0.6) return 'calm';
  if (r < 0.93) return 'snow';
  const into = ms - slot * SLOT_MS;
  const start = 20_000 + hash01(slot, 2) * 70_000;
  const len = 20_000 + hash01(slot, 3) * 20_000;
  return into >= start && into < start + len ? 'blizzard' : 'snow';
}

function parseWeather(v: string | null | undefined): Weather | undefined {
  return v === 'calm' || v === 'snow' || v === 'blizzard' ? v : undefined;
}

/** ?weather=calm|snow|blizzard (read here, not in core/debug.ts). */
export const urlWeather: Weather | undefined =
  typeof location !== 'undefined' ? parseWeather(new URLSearchParams(location.search).get('weather')) : undefined;

let forced: Weather | undefined;
let lastActive: Weather | undefined;

/** Force the weather for every backdrop at runtime (e.g. a finale wants calm). `null` = back to schedule. */
export function setWeather(w: Weather | null): void { forced = w ?? undefined; }

/** What a backdrop should show right now. Priority: per-backdrop opt > setWeather() > URL > schedule. */
export function resolveWeather(opt?: Weather): Weather {
  return opt ?? forced ?? urlWeather ?? scheduledWeather();
}

/** Called by live backdrops so getWeather() reports what is actually on screen. */
export function noteActiveWeather(w: Weather | undefined): void { lastActive = w; }

/** Current weather (what the visible backdrop shows, else what the schedule says). */
export function getWeather(): Weather {
  return lastActive ?? resolveWeather();
}
