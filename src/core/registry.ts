import type { ChoreResult, StarCount } from './stars';
import type { Strings } from './i18n';
import type { Save } from './save';
import type { Rect } from './input';

export type Room = 'kitchen' | 'treeRoom' | 'yard' | 'outside' | PlaceId;

/** Places away from home, reached from the village map (scene 'map'). Chores with these rooms do NOT appear in the hub. */
export type PlaceId = 'pond' | 'forest' | 'fair' | 'mountain';
export const PLACES: readonly PlaceId[] = ['pond', 'forest', 'fair', 'mountain'];
export const isPlace = (r: Room): r is PlaceId => (PLACES as readonly string[]).includes(r);
/** Chores shown in the hub (home rooms only). */
export const homeChores = (): ChoreDef[] => chores.filter((c) => !isPlace(c.room));
/** Chores at a map place. */
export const placeChores = (p: PlaceId): ChoreDef[] => chores.filter((c) => c.room === p);

/**
 * Every chore folder `src/chores/<id>/index.ts` default-exports one ChoreDef.
 * The registry finds them automatically — never edit a shared list.
 */
export interface ChoreDef {
  id: string;
  /** Hub area the hotspot lives in. */
  room: Room;
  /** Hotspot in hub coordinates (game units). The Hub agent may override placement via its own layout map. */
  hotspot: Rect;
  /** Emoji/glyph used on placeholder hub buttons until art exists. */
  icon: string;
  /** Scene class; its key MUST be `chore:${id}`. */
  scene: new () => Phaser.Scene;
  /** Strings, registered under namespace `id`. Must contain at least `title` in both languages. */
  strings: Strings;
  /** Stars for a finished run. Never 0: finishing is always rewarded. */
  stars: (r: ChoreResult) => StarCount;
  /** 'daily' resets at local midnight; 'never' keeps its result (tree). */
  resets: 'daily' | 'never';
  /** Hidden from the hub unless ?debug=1 (examples, tests). */
  debugOnly?: boolean;
  /** Sort order in placeholder hub lists. */
  order?: number;
  /** What the finished result looks like in the hub (read by Hub). Return null = nothing to draw. */
  hubState?: (save: Readonly<Save>, doneToday: boolean) => HubDecoration | null;
  /** Optional: queue extra textures the hub needs for hubDraw (called in the hub's preload). */
  hubPreload?: (scene: Phaser.Scene) => void;
  /**
   * Optional: draw a custom, dynamic result in the hub (e.g. the decorated tree from save.tree).
   * Called after hubState decorations. `layout` is the HubLayout from src/scenes/hub/layout.ts.
   */
  hubDraw?: (scene: Phaser.Scene, layout: unknown) => void;
  /**
   * Optional: short progress chip for the hub / pond badge once the chore was played today, read from its saved
   * state (save.chores[id].state), e.g. «❄ 12/45» or «🐟 3/5». undefined → the badge shows today's 1–3 ★.
   */
  hubBadge?: (state: unknown) => string | undefined;
}

/** Number of keys with a positive count in a { [thing]: times } collection (for hubBadge chips). */
export const collected = (o: unknown): number =>
  o && typeof o === 'object' ? Object.values(o).filter((n) => Number(n) > 0).length : 0;

/** A thing the Hub draws to show a finished chore (e.g. salad on the table, snowman in the yard). */
export interface HubDecoration {
  /** Texture key loaded by the chore's `hubAssets` (see below) or a shared one. */
  texture: string;
  x: number;
  y: number;
  scale?: number;
  depth?: number;
}

/** Optional named export from a chore index.ts: textures the Hub must preload to draw hubState. */
export type HubAssets = { key: string; url: string; width?: number; height?: number }[];

type Mod = { default: ChoreDef; hubAssets?: HubAssets };

const mods = import.meta.glob<Mod>('../chores/*/index.ts', { eager: true });

export const chores: ChoreDef[] = Object.values(mods)
  .map((m) => m.default)
  .filter(Boolean)
  .sort((a, b) => (a.order ?? 100) - (b.order ?? 100) || a.id.localeCompare(b.id));

export const hubAssets: HubAssets = Object.values(mods).flatMap((m) => m.hubAssets ?? []);

export function choreById(id: string): ChoreDef | undefined {
  return chores.find((c) => c.id === id);
}

export const choreKey = (id: string) => `chore:${id}`;
