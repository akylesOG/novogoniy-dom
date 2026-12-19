import type { DayPhase } from './clock';
import { isPhone } from './device';

/**
 * Game resolution (portrait). Width is always 720. Height adapts to the phone's aspect ratio
 * (computed once at startup, 1100..1700) so the game fills the screen with no letterbox bars. Outside that range
 * (tablets, desktop, very narrow foldables) the canvas is letterboxed over the CSS backdrop in index.html.
 * ALWAYS lay out vertically relative to H (e.g. H - 200, H * 0.6), never assume 1280.
 */
export const W = 720;
export const H = (() => {
  if (typeof window === 'undefined' || !window.innerWidth) return 1280;
  let w = window.innerWidth, ih = window.innerHeight;
  // A phone opened sideways shows the "turn your phone" overlay: size the game for the upright screen it will get.
  if (w > ih && isPhone()) [w, ih] = [ih, w];
  const h = Math.round((W * ih) / w);
  return Math.min(1700, Math.max(1100, h));
})();

export const FONT_UI = '"Nunito", "Comfortaa", system-ui, sans-serif';
export const FONT_ROUND = '"Comfortaa", "Nunito", system-ui, sans-serif';
export const FONT_TITLE = '"Marck Script", "Comfortaa", cursive';

/** Saturated focal colors — for things the player touches. Same in every phase. */
export const FOCAL = {
  ornamentRed: 0xd8434e,
  gold: 0xf2c14e,
  tangerine: 0xf28c28,
  pine: 0x2f6b4f,
  pineLight: 0x4f8f5f,
  snow: 0xf4f7fb,
  warmWindow: 0xffc76b,
  wood: 0x8a5a3c,
  woodDark: 0x5e3b27,
  beet: 0x9c2f5a,
  mayo: 0xfff4d6,
  cream: 0xfff8ec,
  ink: 0x1d2333,
} as const;

/**
 * Phase palette. Background silhouette layers are authored WHITE and tinted with `layers[i]`
 * (index 0 = farthest / lightest / haziest, last = nearest / darkest).
 */
export interface PhasePalette {
  skyTop: number;
  skyBottom: number;
  /** painterly sky extras: colour at ~45 % of the sky, and the warm band at the horizon */
  skyMid: number;
  horizon: number;
  layers: [number, number, number, number, number];
  snowTint: number;     // tint for falling snow + ground snow
  windowGlow: number;   // 0..1 intensity of warm windows
  aurora: number;       // 0..1 aurora visibility
  stars: number;        // 0..1 star visibility
  uiPill: number;       // translucent pill fill
}

/**
 * Painterly cinematic palettes (STYLE §1–2): deep indigo→teal night with a warm peach horizon, orange dusk melting
 * into blue, soft pale day with warm sun haze. `layers` go from far/hazy/blue to near/dark.
 */
export const PALETTES: Record<DayPhase, PhasePalette> = {
  day: {
    skyTop: 0x6fa3d6, skyMid: 0xa4c8e6, skyBottom: 0xd6e6f2, horizon: 0xfff0d2,
    layers: [0xdfe8f0, 0xc3d5e6, 0xa9c0d8, 0x8aa8c6, 0x6f90b2],
    snowTint: 0xffffff, windowGlow: 0.25, aurora: 0, stars: 0, uiPill: 0x2a3654,
  },
  dawn: {
    skyTop: 0x4d5aa8, skyMid: 0x9a86b8, skyBottom: 0xf0b9aa, horizon: 0xffd9a8,
    layers: [0xe9c8c6, 0xc8a9c0, 0x9f8fb6, 0x77739f, 0x4f5382],
    snowTint: 0xfbeaf0, windowGlow: 0.6, aurora: 0, stars: 0.2, uiPill: 0x3a3f78,
  },
  dusk: {
    skyTop: 0x20285f, skyMid: 0x5a4f96, skyBottom: 0xe0867a, horizon: 0xffb877,
    layers: [0xc7a0b4, 0x9a84aa, 0x6d639a, 0x483f78, 0x2b2756],
    snowTint: 0xdcd6f0, windowGlow: 0.85, aurora: 0.1, stars: 0.5, uiPill: 0x3b3677,
  },
  night: {
    skyTop: 0x0e1a4a, skyMid: 0x1c4a7a, skyBottom: 0x35808c, horizon: 0xf09a62,
    layers: [0x4f8399, 0x3c6c88, 0x2d556f, 0x21405a, 0x16293f],
    snowTint: 0xc4d6f0, windowGlow: 1, aurora: 0.7, stars: 1, uiPill: 0x2b4468,
  },
};

/** Motion: soft & calm. No screen shake anywhere. */
export const EASE = {
  pop: 'Back.easeOut',
  soft: 'Sine.easeInOut',
  out: 'Cubic.easeOut',
  settle: 'Elastic.easeOut',
} as const;

export const DUR = { tap: 120, pop: 260, move: 420, scene: 450 } as const;

export function lerpColor(a: number, b: number, t: number): number {
  const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
  const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
  const r = Math.round(ar + (br - ar) * t), g = Math.round(ag + (bg - ag) * t), bl = Math.round(ab + (bb - ab) * t);
  return (r << 16) | (g << 8) | bl;
}

export function hex(n: number): string {
  return '#' + n.toString(16).padStart(6, '0');
}
