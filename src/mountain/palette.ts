import { phase as clockPhase, type DayPhase } from '../core/clock';
import { FAIR, type FairPalette } from '../fair/palette';

/**
 * MOUNTAIN PALETTE — "blue silence under a living sky". Above the clouds it is always the blue hour: day is a pearl polar noon with a peach
 * horizon, night is deep ink. Stone and snow keep to one family of blues, so that the aurora can colour them; the only warm things
 * are what people carried up here: lamps, windows, garlands, the star on the summit.
 * Extends the fair palette, so every forest and fair brush takes it as is.
 */
export interface MountainPalette extends FairPalette {
  /** stone: deepest crack, body, lit plane */
  rockDark: number; rock: number; rockLit: number;
  /** ice wall: heart, body, glint */
  iceDeep: number; iceBody: number; iceGlint: number;
  /** cloud sea: shade, body, lit crest */
  cloudShade: number; cloud: number; cloudLit: number;
  /** far range: shade and lit snow */
  farShade: number; farLit: number;
  /** how much of the aurora is seen by this light (0…1) and how strongly it colours the snow */
  aurora: number; auroraOnSnow: number;
}
const COLD = { beams: 0, fog: 0.4, warm: 0xffa24a, orbR: 0, haloA: 0 };

export const MOUNTAIN: Record<DayPhase, MountainPalette> = {
  night: {
    ...FAIR.night, ...COLD, phase: 'night', sky: [0x03061e, 0x08123c, 0x12305f, 0x4a8aa6], stars: 1, warmth: 1,
    haze: 0x3d73a4, snowLit: 0xe2f0ff, snow: 0x88abe2, snowShade: 0x4167b0, snowDeep: 0x1b3272, ink: 0x050a20, sprite: 0xb8c6ee,
    dark: 0x081930, needle: 0x123c4c, needleLit: 0x2f7072, bark: 0x1a2038, barkLit: 0x4b5a7c,
    rockDark: 0x0a1230, rock: 0x1f3063, rockLit: 0x587ab8, iceDeep: 0x0b2a6a, iceBody: 0x2f7fc4, iceGlint: 0xc8f4ff,
    cloudShade: 0x24468a, cloud: 0x5a86c4, cloudLit: 0xbfdcf6, farShade: 0x1d3c78, farLit: 0x86aede, aurora: 1, auroraOnSnow: 0.62,
  },
  dusk: {
    ...FAIR.dusk, ...COLD, phase: 'dusk', sky: [0x0e1246, 0x2f2f80, 0x8a4f98, 0xffa274], stars: 0.75, warmth: 0.95,
    haze: 0x7a62a8, snowLit: 0xffe9e2, snow: 0xa19adf, snowShade: 0x5c5cb4, snowDeep: 0x2a2c78, ink: 0x0a0828, sprite: 0xd2c4ec,
    dark: 0x101a3a, needle: 0x1e3c56, needleLit: 0x55707e, bark: 0x241e40, barkLit: 0x70587e,
    rockDark: 0x14123c, rock: 0x35346f, rockLit: 0x9a7cb6, iceDeep: 0x1c2a78, iceBody: 0x4f82cc, iceGlint: 0xe6eeff,
    cloudShade: 0x4a4190, cloud: 0x9b78b8, cloudLit: 0xffcdb4, farShade: 0x4a3f86, farLit: 0xf0a4a4, aurora: 0.85, auroraOnSnow: 0.5,
  },
  day: {
    ...FAIR.day, ...COLD, phase: 'day', sky: [0x1c3f8c, 0x3f78ba, 0x94b8dc, 0xffd9b4], stars: 0.35, warmth: 0.8,
    haze: 0x92acd6, snowLit: 0xfff8ee, snow: 0xb6cdf2, snowShade: 0x6c92d6, snowDeep: 0x3a5ca8, ink: 0x0f1c48, sprite: 0xe6ecfc,
    dark: 0x16394e, needle: 0x2a6068, needleLit: 0x6a9c98, bark: 0x33385a, barkLit: 0x8088a0,
    rockDark: 0x23346e, rock: 0x4a64a2, rockLit: 0xa9bfe2, iceDeep: 0x1f5cae, iceBody: 0x62b0e4, iceGlint: 0xf4feff,
    cloudShade: 0x7c9cd6, cloud: 0xc0d2f0, cloudLit: 0xfff4e6, farShade: 0x6d8ec8, farLit: 0xfae6da, aurora: 0.6, auroraOnSnow: 0.34,
  },
  dawn: {
    ...FAIR.dawn, ...COLD, phase: 'dawn', sky: [0x14205e, 0x3f4c9c, 0xb27aae, 0xffc292], stars: 0.55, warmth: 0.9,
    haze: 0x8a7cba, snowLit: 0xfff0e6, snow: 0xacaee6, snowShade: 0x6670c0, snowDeep: 0x323c8a, ink: 0x0c0e36, sprite: 0xdcd4f2,
    dark: 0x122844, needle: 0x224c5e, needleLit: 0x5e8088, bark: 0x2a274c, barkLit: 0x7a6a8c,
    rockDark: 0x1a1c50, rock: 0x3e4684, rockLit: 0xa892c6, iceDeep: 0x1c3a8c, iceBody: 0x5a94d6, iceGlint: 0xf0f4ff,
    cloudShade: 0x5c5aa6, cloud: 0xb094c8, cloudLit: 0xffdcc2, farShade: 0x5a559c, farLit: 0xf8bcb0, aurora: 0.75, auroraOnSnow: 0.45,
  },
};
export const mountainPalette = (p: DayPhase = clockPhase()): MountainPalette => MOUNTAIN[p];

/** Moods of the sky: [lower hem, body, upper fringe]. */
export const MOODS = {
  emerald: [0xb4ffb0, 0x1ee07c, 0x5a3ae0],
  rose: [0xffc2d8, 0xf0559c, 0x6a3ad8],
  violet: [0xd8b8ff, 0x9a5cff, 0x2a4ae8],
  gold: [0xfff2b0, 0xffb84a, 0xe0407a],
  ice: [0xd8fbff, 0x4ccfff, 0x3a56e8],
} as const satisfies Record<string, readonly [number, number, number]>;
export type Mood = keyof typeof MOODS;

/** the mood that sits best on each sky */
export const PHASE_MOOD: Record<DayPhase, Mood> = { night: 'emerald', dusk: 'rose', dawn: 'gold', day: 'ice' };
