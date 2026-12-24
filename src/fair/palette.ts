import { phase as clockPhase, type DayPhase } from '../core/clock';
import { FOREST, type ForestPalette } from '../forest/palette';

/**
 * FAIR PALETTE — "lacquer and lamplight". Ultramarine and plum all around, and everything people have made is red lacquer,
 * cream and gold. The great fir is the sun of the picture: light comes from it and from the stalls, never from the sky.
 * The fair is always in its lit hours: "day" is a lilac noon under snow clouds, dim enough for the lamps to win.
 * It extends the forest palette, so every forest brush (snowLoad, bury, paintTree, addSmoke, lightKid…) takes it as is.
 */
export interface FairPalette extends ForestPalette {
  gold: number; goldDeep: number; goldLit: number;
  red: number; redDeep: number; cream: number; teal: number; plum: number; wood: number; woodDeep: number;
  iron: number;
  /** lit window: core → edge */
  window: [number, number, number];
  /** ice: deep, sheen */
  ice: number; iceLit: number;
  /** tint of everything before the lights wake (opening) */
  asleep: number;
  bulbs: readonly number[];
  facades: readonly number[];
}

const MADE = {
  gold: 0xf0b44a, goldDeep: 0xa8621e, goldLit: 0xffe9a6, red: 0xc8322e, redDeep: 0x74161f, cream: 0xf7e6c8, teal: 0x1f7a78, plum: 0x5a2350,
  wood: 0xa5673a, woodDeep: 0x4e2a22, window: [0xfff0b4, 0xffb648, 0xc4581c] as [number, number, number],
  bulbs: [0xffc860, 0xffd98a, 0xffb040, 0xff6a4a, 0xffd070, 0x62d0c0, 0xffc860, 0xff8fa0] as const,
  facades: [0xb56a58, 0xc99a56, 0x5f8f92, 0xa8607a, 0xc8ab84, 0x6a6fa0] as const,
};
const LIFE = { warm: 0xffa040, warmth: 1, beams: 0, fog: 0.4 };

export const FAIR: Record<DayPhase, FairPalette> = {
  night: {
    ...FOREST.night, ...MADE, ...LIFE, phase: 'night', sky: [0x080c2a, 0x181c56, 0x4a3274, 0xc8685c], orb: 0xfff3d6, halo: 0xffc78a, orbR: 40, haloA: 0.5, stars: 1,
    haze: 0x5a4788, dark: 0x0b2130, needle: 0x17504a, needleLit: 0x3f8566, snowLit: 0xf2ecff, snow: 0x9fa6e2, snowShade: 0x5560b0, snowDeep: 0x272c74,
    bark: 0x241c38, barkLit: 0x5a4a74, ink: 0x080720, sprite: 0xd8c8ea, iron: 0x1b1a3a, ice: 0x1b2c6a, iceLit: 0x9fc0f4, asleep: 0x36427e,
  },
  dusk: {
    ...FOREST.dusk, ...MADE, ...LIFE, phase: 'dusk', sky: [0x1b1c5c, 0x4c3488, 0xb0507e, 0xffa868], orb: 0xffe6bc, halo: 0xffa46c, orbR: 40, haloA: 0.7, stars: 0.5,
    haze: 0x8a558c, dark: 0x142a3c, needle: 0x215450, needleLit: 0x558a6c, snowLit: 0xfff0ea, snow: 0xb6a4e0, snowShade: 0x6c60b6, snowDeep: 0x362f80,
    bark: 0x2c1f40, barkLit: 0x74557c, ink: 0x0e0a2c, sprite: 0xe6d0e8, iron: 0x221d42, ice: 0x33337c, iceLit: 0xd0b4ee, asleep: 0x5a5494,
  },
  day: {
    ...FOREST.day, ...MADE, ...LIFE, phase: 'day', sky: [0x3f4c94, 0x7672b6, 0xc495bc, 0xffd0a2], orb: 0xfff4dc, halo: 0xffd6a4, orbR: 40, haloA: 0.8, stars: 0, warmth: 0.86,
    haze: 0x9c86b8, dark: 0x1c3e48, needle: 0x2d6a5e, needleLit: 0x6ba080, snowLit: 0xfff8f0, snow: 0xc6bfec, snowShade: 0x827cc8, snowDeep: 0x4b4896,
    bark: 0x3a2c4c, barkLit: 0x8a7090, ink: 0x1b1640, sprite: 0xf2e6f4, iron: 0x322c54, ice: 0x4c5aa4, iceLit: 0xe2dcfc, asleep: 0x7c80b8,
  },
  dawn: {
    ...FOREST.dawn, ...MADE, ...LIFE, phase: 'dawn', sky: [0x262c74, 0x6450a0, 0xd07c94, 0xffc48a], orb: 0xfff0d0, halo: 0xffb98a, orbR: 40, haloA: 0.75, stars: 0.3, warmth: 0.95,
    haze: 0x9a6c9c, dark: 0x183142, needle: 0x265c56, needleLit: 0x5f9474, snowLit: 0xfff2ec, snow: 0xc0b0e6, snowShade: 0x7a6ebe, snowDeep: 0x40388a,
    bark: 0x302444, barkLit: 0x7c6086, ink: 0x141034, sprite: 0xecdaec, iron: 0x28224a, ice: 0x3f4290, iceLit: 0xdcc6f2, asleep: 0x6a66a4,
  },
};

export const fairPalette = (p: DayPhase = clockPhase()): FairPalette => FAIR[p];
