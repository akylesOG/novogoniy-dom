import { phase as clockPhase, type DayPhase } from '../core/clock';

/**
 * FOREST PALETTE — "gouache by lantern light". One cold key light from BEHIND the trees (moon / low sun), everything
 * far dissolves into `haze`, everything near is almost ink; the only saturated warm colour is fire (`warm`).
 */
export interface ForestPalette {
  phase: DayPhase;
  /** sky, top → horizon */
  sky: [number, number, number, number];
  /** moon or sun disc, and its halo */
  orb: number; halo: number; orbR: number; haloA: number;
  stars: number;
  /** what distance dissolves into */
  haze: number;
  /** conifer body: darkest, mid needles, lit needles */
  dark: number; needle: number; needleLit: number;
  /** snow: lit edge, body, shade, deep shade */
  snowLit: number; snow: number; snowShade: number; snowDeep: number;
  bark: number; barkLit: number; pineBark: number; birch: number; birchShade: number;
  /** out-of-focus foreground */
  ink: number;
  /** strength of lantern / fire light, light beams, fog */
  warmth: number; beams: number; fog: number;
  /** multiply tint for live sprites (the kid, animals) */
  sprite: number;
  warm: number;
}

const WARM = 0xff9a3c;

export const FOREST: Record<DayPhase, ForestPalette> = {
  night: {
    phase: 'night', sky: [0x091233, 0x122b5c, 0x2c659a, 0x86bccb], orb: 0xfbf6df, halo: 0xa9d8ea, orbR: 58, haloA: 0.75, stars: 1,
    haze: 0x5b93b8, dark: 0x0a1b33, needle: 0x15364c, needleLit: 0x2f6474,
    snowLit: 0xe6f4ff, snow: 0x93b8e4, snowShade: 0x4a72b4, snowDeep: 0x23407e,
    bark: 0x1b2238, barkLit: 0x4b5a7c, pineBark: 0x8a5548, birch: 0xc3d6ee, birchShade: 0x5a74a6,
    ink: 0x050b1e, warmth: 1, beams: 0.5, fog: 0.5, sprite: 0xb4c4ea, warm: WARM,
  },
  dusk: {
    phase: 'dusk', sky: [0x1e2560, 0x57448f, 0xc06d8f, 0xffbe86], orb: 0xffe3b4, halo: 0xff9d78, orbR: 64, haloA: 0.8, stars: 0.45,
    haze: 0xb47fa6, dark: 0x1a1838, needle: 0x2b3357, needleLit: 0x5a5a80,
    snowLit: 0xffe2d2, snow: 0xb9a3d8, snowShade: 0x6d66b4, snowDeep: 0x383a80,
    bark: 0x2a2140, barkLit: 0x7a5878, pineBark: 0xa8584a, birch: 0xe0c8dc, birchShade: 0x756ba6,
    ink: 0x0e0a26, warmth: 0.85, beams: 0.5, fog: 0.5, sprite: 0xd6c4e6, warm: WARM,
  },
  day: {
    phase: 'day', sky: [0x5c97c9, 0x94c3e0, 0xd9e6e4, 0xffeccb], orb: 0xfffbe8, halo: 0xffe7ae, orbR: 50, haloA: 0.9, stars: 0,
    haze: 0xbfd6e4, dark: 0x1f4152, needle: 0x346270, needleLit: 0x6f9a98,
    snowLit: 0xfffaf0, snow: 0xcfe2f6, snowShade: 0x86aede, snowDeep: 0x4f7dbb,
    bark: 0x3d4058, barkLit: 0x8a8590, pineBark: 0xb8734c, birch: 0xf4f3f2, birchShade: 0x98aed0,
    ink: 0x14304a, warmth: 0.42, beams: 0.5, fog: 0.5, sprite: 0xf4f6ff, warm: WARM,
  },
  dawn: {
    phase: 'dawn', sky: [0x39499a, 0x8d7fbe, 0xeea6a4, 0xffd9a4], orb: 0xfff0cc, halo: 0xffbf96, orbR: 58, haloA: 0.85, stars: 0.15,
    haze: 0xc6a3bd, dark: 0x25284e, needle: 0x3a4a6e, needleLit: 0x70809a,
    snowLit: 0xfff0e4, snow: 0xccbbe4, snowShade: 0x837fc6, snowDeep: 0x4c529a,
    bark: 0x342c4c, barkLit: 0x8a6c88, pineBark: 0xb86a54, birch: 0xeedce6, birchShade: 0x8a82b8,
    ink: 0x17153a, warmth: 0.7, beams: 0.5, fog: 0.5, sprite: 0xe6d8f0, warm: WARM,
  },
};

export const forestPalette = (p: DayPhase = clockPhase()): ForestPalette => FOREST[p];
