import type { OutfitSlot, KidBody } from './save';

/**
 * Shop catalog contract. Items are declared in src/shop/items/*.ts (each default-exports ShopItem[]).
 * Owned items flow into: Tree ornament box (ornament/topper), Hub decor (decor), Wardrobe (outfit).
 */
export type ShopItem =
  | { id: string; kind: 'ornament'; price: number; texture: string; url: string; nameRu: string; nameEn: string }
  | { id: string; kind: 'topper'; price: number; texture: string; url: string; nameRu: string; nameEn: string }
  | { id: string; kind: 'decor'; price: number; texture: string; url: string; nameRu: string; nameEn: string;
      /** where it appears in the hub */ place: { x: number; y: number; scale?: number; depth?: number } }
  | { id: string; kind: 'outfit'; price: number; slot: OutfitSlot; nameRu: string; nameEn: string;
      /** outfit variant id understood by src/kid */ variant: string; bodies?: KidBody[] };

const mods = import.meta.glob<{ default: ShopItem[] }>('../shop/items/*.ts', { eager: true });

export const catalog: ShopItem[] = Object.values(mods).flatMap((m) => m.default ?? []);

export function itemById(id: string): ShopItem | undefined {
  return catalog.find((i) => i.id === id);
}
