import type { ShopItem } from '../../core/shop';
import { outfitCatalog } from '../../kid/catalog';

/**
 * One shop item per purchasable kid outfit variant. The item id IS the variant id, so
 * store.owns(variantId) is what the Wardrobe checks.
 */
const items: ShopItem[] = outfitCatalog
  .filter((v) => !v.free)
  .map((v) => ({
    id: v.id,
    kind: 'outfit',
    price: v.price ?? 20,
    slot: v.slot,
    variant: v.id,
    nameRu: v.nameRu,
    nameEn: v.nameEn,
    ...(v.bodies ? { bodies: v.bodies } : {}),
  }));

export default items;
