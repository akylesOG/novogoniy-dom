import type { ShopItem } from '../../core/shop';
import { DECOR, svgUrl } from '../../scenes/shop/decorArt';

/**
 * House & yard decor sold in the Shop. Real hub positions depend on the screen height, so the hub
 * extension (src/scenes/hub/ext/decor.ts) places each item by id; `place` here is only nominal
 * (hub coords for H = 1280).
 */
const NOMINAL: Record<string, { x: number; y: number }> = {
  'decor.flags': { x: 445, y: 400 },
  'decor.wreath': { x: 630, y: 650 },
  'decor.lantern': { x: 314, y: 1000 },
  'decor.feeder': { x: 214, y: 1010 },
  'decor.atticStar': { x: 326, y: 300 },
  'decor.sled': { x: 540, y: 820 },
  'decor.icicles': { x: 640, y: 560 },
  'decor.firLights': { x: 30, y: 1020 },
  'decor.roofLights': { x: 326, y: 300 },
  'decor.doghouse': { x: 600, y: 1000 },
};

const items: ShopItem[] = DECOR.map((d) => ({
  id: d.id,
  kind: 'decor',
  price: d.price,
  texture: `shop:${d.id}`,
  url: svgUrl(d.svg),
  nameRu: d.nameRu,
  nameEn: d.nameEn,
  place: NOMINAL[d.id] ?? { x: 360, y: 900 },
}));

export default items;
