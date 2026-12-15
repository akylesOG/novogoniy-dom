import type { KidBody, OutfitSlot } from '../core/save';

export type Outfit = Partial<Record<OutfitSlot, string>>;
export type FullOutfit = Record<OutfitSlot, string>;

export const SLOTS: OutfitSlot[] = ['hat', 'scarf', 'mittens', 'coat', 'boots'];

/**
 * Every outfit variant the kid can wear. `id` is the variant id stored in save.kid.outfit[slot].
 * free = available from the start; others are sold in the Shop (suggested `price` in stars).
 * The Shop should declare items as { kind: 'outfit', variant: <id>, slot, price, ... } —
 * simplest is to use the variant id as the shop item id too.
 */
export interface OutfitVariant {
  id: string;
  slot: OutfitSlot;
  bodies?: KidBody[];
  free: boolean;
  nameRu: string;
  nameEn: string;
  price?: number;
}

export const outfitCatalog: OutfitVariant[] = [
  { id: 'hat.pompom.red', slot: 'hat', free: true, nameRu: 'Шапка с помпоном', nameEn: 'Red pompom hat' },
  { id: 'hat.pompom.blue', slot: 'hat', free: true, nameRu: 'Синяя шапка', nameEn: 'Blue pompom hat' },
  { id: 'hat.ushanka', slot: 'hat', free: true, nameRu: 'Ушанка', nameEn: 'Ushanka' },
  { id: 'hat.pompom.green', slot: 'hat', free: false, price: 15, nameRu: 'Зелёная шапка', nameEn: 'Green pompom hat' },
  { id: 'hat.earflap', slot: 'hat', free: false, price: 25, nameRu: 'Шапка с завязками', nameEn: 'Hat with ear ties' },
  { id: 'hat.kokoshnik', slot: 'hat', free: false, price: 40, nameRu: 'Шапочка Снегурочки', nameEn: 'Snow Maiden hat' },

  { id: 'scarf.stripe', slot: 'scarf', free: true, nameRu: 'Полосатый шарф', nameEn: 'Striped scarf' },
  { id: 'scarf.green', slot: 'scarf', free: true, nameRu: 'Вязаный шарф', nameEn: 'Knitted scarf' },
  { id: 'scarf.gold', slot: 'scarf', free: false, price: 15, nameRu: 'Шарф в горошек', nameEn: 'Polka-dot scarf' },
  { id: 'scarf.blue', slot: 'scarf', free: false, price: 20, nameRu: 'Длинный шарф с кисточками', nameEn: 'Long tassel scarf' },

  { id: 'mittens.red', slot: 'mittens', free: true, nameRu: 'Варежки со снежинкой', nameEn: 'Snowflake mittens' },
  { id: 'mittens.felt', slot: 'mittens', free: true, nameRu: 'Войлочные варежки', nameEn: 'Felt mittens' },
  { id: 'mittens.string', slot: 'mittens', free: false, price: 15, nameRu: 'Варежки на резинке', nameEn: 'Mittens on a string' },

  { id: 'coat.padded.red', slot: 'coat', free: true, nameRu: 'Красное пальто', nameEn: 'Red winter coat' },
  { id: 'coat.padded.blue', slot: 'coat', free: true, nameRu: 'Синее пальто', nameEn: 'Blue winter coat' },
  { id: 'coat.puffer', slot: 'coat', free: false, price: 35, nameRu: 'Пуховик', nameEn: 'Puffer jacket' },
  { id: 'coat.dublenka', slot: 'coat', free: false, price: 45, nameRu: 'Дублёнка', nameEn: 'Sheepskin coat' },
  { id: 'coat.furcollar', slot: 'coat', free: false, price: 50, nameRu: 'Пальто с меховым воротником', nameEn: 'Fur-collar coat' },

  { id: 'boots.valenki.grey', slot: 'boots', free: true, nameRu: 'Валенки с галошами', nameEn: 'Felt boots' },
  { id: 'boots.snow', slot: 'boots', free: true, nameRu: 'Сапожки', nameEn: 'Snow boots' },
  { id: 'boots.valenki.white', slot: 'boots', free: false, price: 25, nameRu: 'Белые валенки', nameEn: 'White felt boots' },
];

export function variantById(id: string | undefined): OutfitVariant | undefined {
  return id ? outfitCatalog.find((v) => v.id === id) : undefined;
}

export function variantsForSlot(slot: OutfitSlot, body?: KidBody): OutfitVariant[] {
  return outfitCatalog.filter((v) => v.slot === slot && (!body || !v.bodies || v.bodies.includes(body)));
}

const DEFAULTS: Record<KidBody, FullOutfit> = {
  girl: { hat: 'hat.pompom.red', scarf: 'scarf.stripe', mittens: 'mittens.red', coat: 'coat.padded.blue', boots: 'boots.valenki.grey' },
  boy: { hat: 'hat.ushanka', scarf: 'scarf.green', mittens: 'mittens.felt', coat: 'coat.padded.red', boots: 'boots.snow' },
};

export function defaultOutfit(body: KidBody): FullOutfit {
  return { ...DEFAULTS[body] };
}

/** Fill missing / unknown / wrong-slot ids with the body's defaults. */
export function resolveOutfit(body: KidBody, outfit: Outfit = {}): FullOutfit {
  const out = defaultOutfit(body);
  for (const slot of SLOTS) {
    const v = variantById(outfit[slot]);
    if (v && v.slot === slot && (!v.bodies || v.bodies.includes(body))) out[slot] = v.id;
  }
  return out;
}
