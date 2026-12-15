import type { ShopItem } from '../../core/shop';
import snegurochka from '../../chores/tree/assets/orn_snegurochka.svg?url';
import dedmoroz from '../../chores/tree/assets/orn_dedmoroz.svg?url';
import rocket from '../../chores/tree/assets/orn_rocket.svg?url';
import owl from '../../chores/tree/assets/orn_owl.svg?url';
import balloon from '../../chores/tree/assets/orn_balloon.svg?url';
import house from '../../chores/tree/assets/orn_house.svg?url';
import clown from '../../chores/tree/assets/orn_clown.svg?url';
import glassstar from '../../chores/tree/assets/orn_glassstar.svg?url';
import clocktower from '../../chores/tree/assets/orn_clocktower.svg?url';
import matryoshka from '../../chores/tree/assets/orn_matryoshka.svg?url';
import spire from '../../chores/tree/assets/top_spire.svg?url';
import goldstar from '../../chores/tree/assets/top_goldstar.svg?url';
import snowflake from '../../chores/tree/assets/top_snowflake.svg?url';

/**
 * Tree ornaments & toppers sold in the shop (owned ones appear in the Tree chore's ornament box).
 * Textures are 'tree.orn.<name>' / 'tree.top.<name>'; load with `load.svg(texture, url, { scale: 2 })`
 * and draw at scale 0.5 (art is ~50–110 game units tall).
 * The free starter set (3 balls, icicle, pinecone, bird, cosmonaut, corncob, bell + the red star topper)
 * is NOT sold — it lives in src/chores/tree/items.ts.
 */
const orn = (name: string, url: string, price: number, nameRu: string, nameEn: string): ShopItem =>
  ({ id: `orn.${name}`, kind: 'ornament', price, texture: `tree.orn.${name}`, url, nameRu, nameEn });
const top = (name: string, url: string, price: number, nameRu: string, nameEn: string): ShopItem =>
  ({ id: `topper.${name}`, kind: 'topper', price, texture: `tree.top.${name}`, url, nameRu, nameEn });

const items: ShopItem[] = [
  orn('glassstar', glassstar, 8, 'Стеклянная звёздочка', 'Glass star'),
  orn('owl', owl, 10, 'Совушка на прищепке', 'Owl on a clip'),
  orn('house', house, 12, 'Домик со снежной крышей', 'Snowy-roof cottage'),
  orn('matryoshka', matryoshka, 14, 'Матрёшка', 'Matryoshka'),
  orn('balloon', balloon, 15, 'Воздушный шар', 'Hot-air balloon'),
  orn('rocket', rocket, 18, 'Ракета', 'Rocket'),
  orn('clown', clown, 20, 'Клоун на прищепке', 'Clown on a clip'),
  orn('clocktower', clocktower, 22, 'Башенка с часами', 'Clock tower'),
  orn('snegurochka', snegurochka, 26, 'Снегурочка', 'Snow Maiden'),
  orn('dedmoroz', dedmoroz, 30, 'Дед Мороз', 'Grandfather Frost'),
  top('snowflake', snowflake, 18, 'Снежинка на макушку', 'Snowflake topper'),
  top('goldstar', goldstar, 22, 'Золотая звезда', 'Golden star'),
  top('spire', spire, 25, 'Стеклянная пика', 'Glass spire'),
];

export default items;
