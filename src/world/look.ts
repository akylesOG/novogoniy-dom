import type { DayPhase } from '../core/clock';
import { PALETTES, lerpColor } from '../core/style';
import { lerp } from './rng';

/**
 * Everything the world needs to paint one time-of-day, flattened into numbers so two looks can be
 * cross-faded. Built from PALETTES (core/style.ts) + a few world-only extras (moon, sun glow, mist).
 */
export interface Look {
  skyTop: number;
  skyBottom: number;
  skyMid: number;
  horizon: number;
  layers: number[];
  snowTint: number;
  windowGlow: number;
  stars: number;
  aurora: number;
  moon: number;        // 0..1 moon visibility
  sun: number;         // 0..1 soft sun / horizon glow strength
  sunTint: number;
  mist: number;        // 0..1 strength of horizon mist between layers
  smokeTint: number;
  hazeTint: number;    // blizzard haze color
  plainTop: number;    // 'plain' (indoor) gradient
  plainBottom: number;
  plainGlow: number;   // warm centre glow for indoor
}

const EXTRA: Record<DayPhase, Pick<Look, 'moon' | 'sun' | 'sunTint' | 'mist' | 'plainTop' | 'plainBottom' | 'plainGlow'>> = {
  day:   { moon: 0,    sun: 0.3,  sunTint: 0xfff0cf, mist: 0.55, plainTop: 0xf3e7da, plainBottom: 0xe2cbb4, plainGlow: 0.25 },
  dawn:  { moon: 0, sun: 0.75, sunTint: 0xffbe92, mist: 0.5,  plainTop: 0xe6d2d0, plainBottom: 0xd8b39f, plainGlow: 0.35 },
  dusk:  { moon: 0,    sun: 0.8,  sunTint: 0xff9a5e, mist: 0.45, plainTop: 0x8c7596, plainBottom: 0xc79a86, plainGlow: 0.45 },
  night: { moon: 1,    sun: 0.42, sunTint: 0xe8854e, mist: 0.35, plainTop: 0x3a3456, plainBottom: 0x5a4762, plainGlow: 0.5 },
};

export function lookFor(p: DayPhase): Look {
  const pal = PALETTES[p];
  const e = EXTRA[p];
  return {
    skyTop: pal.skyTop,
    skyBottom: pal.skyBottom,
    skyMid: pal.skyMid,
    horizon: pal.horizon,
    layers: [...pal.layers],
    snowTint: pal.snowTint,
    windowGlow: pal.windowGlow,
    stars: pal.stars,
    aurora: pal.aurora,
    ...e,
    smokeTint: lerpColor(pal.layers[1], pal.skyBottom, 0.55),
    hazeTint: lerpColor(pal.skyBottom, pal.snowTint, 0.55),
  };
}

export function mixLook(a: Look, b: Look, t: number): Look {
  const c = (x: number, y: number) => lerpColor(x, y, t);
  const n = (x: number, y: number) => lerp(x, y, t);
  return {
    skyTop: c(a.skyTop, b.skyTop),
    skyBottom: c(a.skyBottom, b.skyBottom),
    skyMid: c(a.skyMid, b.skyMid),
    horizon: c(a.horizon, b.horizon),
    layers: a.layers.map((v, i) => c(v, b.layers[i])),
    snowTint: c(a.snowTint, b.snowTint),
    windowGlow: n(a.windowGlow, b.windowGlow),
    stars: n(a.stars, b.stars),
    aurora: n(a.aurora, b.aurora),
    moon: n(a.moon, b.moon),
    sun: n(a.sun, b.sun),
    sunTint: c(a.sunTint, b.sunTint),
    mist: n(a.mist, b.mist),
    smokeTint: c(a.smokeTint, b.smokeTint),
    hazeTint: c(a.hazeTint, b.hazeTint),
    plainTop: c(a.plainTop, b.plainTop),
    plainBottom: c(a.plainBottom, b.plainBottom),
    plainGlow: n(a.plainGlow, b.plainGlow),
  };
}
