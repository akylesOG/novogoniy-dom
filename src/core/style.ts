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
  layers: [number, number, number, number, number];
  snowTint: number;     // tint for falling snow + ground snow
  windowGlow: number;   // 0..1 intensity of warm windows
  aurora: number;       // 0..1 aurora visibility
  stars: number;        // 0..1 star visibility
  uiPill: number;       // translucent pill fill
}

export const PALETTES: Record<DayPhase, PhasePalette> = {
  day: {
    skyTop: 0x8fb8de, skyBottom: 0xe6eef6,
    layers: [0xd5e3ef, 0xb7cde0, 0x9fbad2, 0x86a6c2, 0x6788a6],
    snowTint: 0xffffff, windowGlow: 0.25, aurora: 0, stars: 0, uiPill: 0x2a3654,
  },
  dawn: {
    skyTop: 0x7a86c0, skyBottom: 0xf6cdbd,
    layers: [0xe2c4c4, 0xbfa8be, 0x9a8db0, 0x6f6f98, 0x4a4e78],
    snowTint: 0xfbeaf0, windowGlow: 0.6, aurora: 0, stars: 0.15, uiPill: 0x2a3060,
  },
  dusk: {
    skyTop: 0x3b3f86, skyBottom: 0xe7a17a,
    layers: [0xb79bb8, 0x8b80aa, 0x625f92, 0x433f72, 0x2c2a55],
    snowTint: 0xe8e2f4, windowGlow: 0.85, aurora: 0.1, stars: 0.35, uiPill: 0x231f4a,
  },
  night: {
    skyTop: 0x2a1f5c, skyBottom: 0x2d6f7a,
    layers: [0x3f8a8f, 0x2f6f7c, 0x285669, 0x213f57, 0x1a2a40],
    snowTint: 0xc9d8ec, windowGlow: 1, aurora: 1, stars: 1, uiPill: 0x16203a,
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
