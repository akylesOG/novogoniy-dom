/**
 * HUB LAYOUT — pure geometry, no Phaser. Chore agents may import this to align their hubState():
 *
 *   import { hubLayout, hubRect } from '../../scenes/hub/layout';
 *   const r = hubRect('snowman');               // {x, y, w, h} top-left rect in hub coords for the current H
 *   return { texture: 'snowman.hub', x: r.x + r.w / 2, y: r.y + r.h, ... };   // origin of a HubDecoration is its CENTER
 *
 * Everything vertical is derived from H (1100..1700). Width is always 720.
 */
import type { Rect } from '../../core/input';
import { H as GAME_H } from '../../core/style';

export interface HubLayout {
  /** Screen height this layout was computed for. */
  h: number;
  /** Ground line of the yard (top edge of the snow field the house stands on). */
  groundY: number;
  /** Interior floor line of both rooms. */
  floorY: number;
  /** Interior ceiling line. */
  ceilY: number;
  /** Roof apex y. */
  peakY: number;
  /** Interior x-extent of the rooms. */
  kitchen: { x0: number; x1: number };
  treeRoom: { x0: number; x1: number };
  /** Outer corner-log columns of the house. */
  houseX0: number;
  houseX1: number;
  /** Yard: groundY .. yardBottom (above the bottom UI row). */
  yardBottom: number;
  yardH: number;
  /** Front fence line (y of the fence's ground). Below it is the "outside" strip. */
  fenceY: number;
  gateX: number;
  /** Porch steps bottom (start of the snowy path). */
  porch: { x: number; y: number };
  /** Where the kid idles. */
  kidHome: { x: number; y: number };
  /** Chimney top center (smoke origin). */
  chimneyTop: { x: number; y: number };
  /** Hotspot rects keyed by chore id (top-left x/y, game units). */
  rects: Record<string, Rect>;
}

const c = (cx: number, cy: number, w: number, h: number): Rect => ({ x: Math.round(cx - w / 2), y: Math.round(cy - h / 2), w, h });

export function hubLayout(h: number = GAME_H): HubLayout {
  const groundY = Math.round(h * 0.52 + 100);
  const floorY = groundY - 36;
  const ceilY = floorY - 270;
  const peakY = ceilY - 200;
  const kitchen = { x0: 96, x1: 318 };
  const treeRoom = { x0: 334, x1: 556 };
  const yardBottom = h - 130;
  const yardH = yardBottom - groundY;
  const Y = (f: number) => Math.round(groundY + yardH * f);
  const fenceY = Y(0.62);
  const F = floorY;

  const rects: Record<string, Rect> = {
    // kitchen
    olivier: c(222, F - 104, 76, 72),
    shuba: c(292, F - 104, 76, 72),
    table: c(257, F - 42, 128, 60),
    mandarins: c(184, F - 246, 84, 64),
    pryaniki: c(134, F - 158, 76, 72), // upper stove (baking); decorated cookies hang in the kitchen window
    pelmeni: c(134, F - 68, 76, 60),   // stove mouth / hearth shelf (шесток), where the plate sits
    _example: c(138, F - 150, 84, 84), // debug-only reference chore: on the stove
    // tree room
    tree: c(503, F - 112, 104, 210),
    // yard
    shovel: c(628, Y(0.2), 92, 120),
    snowman: c(126, Y(0.21), 150, 160),
    snowball: c(304, Y(0.3), 160, 92),
    // outside (beyond the front fence)
    sled: c(132, Y(0.86), 170, 96),
    finale: c(470, Y(0.8), 110, 120),
    sparklers: c(622, Y(0.86), 120, 100),
  };

  return {
    h, groundY, floorY, ceilY, peakY, kitchen, treeRoom,
    houseX0: 76, houseX1: 576,
    yardBottom, yardH, fenceY, gateX: 366,
    porch: { x: 632, y: groundY + 8 },
    kidHome: { x: 476, y: Math.max(Y(0.3), groundY + 118) },
    chimneyTop: { x: 156, y: peakY + 40 },
    rects,
  };
}

/** Hotspot rect for a known chore id (or undefined → use def.hotspot). */
export function hubRect(id: string, h: number = GAME_H): Rect | undefined {
  return hubLayout(h).rects[id];
}
