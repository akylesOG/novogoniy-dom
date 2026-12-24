# Fair art kit

**Direction: lacquer and lamplight.** Ultramarine and plum all around; everything people have made is red lacquer, cream and gold.
The great fir is the sun of the picture: light comes from it and from the stalls, never from the sky, and it stains the snow peach and gold.
The only cold light belongs to Ded Moroz. The fair is always in its lit hours, so "day" is a lilac noon under snow clouds.

## Minimal minigame
```ts
import { addFair, addFolk, addMirror, addLampGlow, FOLK, STALL, paintStall, lacquerButton } from '../../fair';

build() {
  const ice = { x: 400, y: H * 0.9, rx: 260, ry: 70 };
  const F = addFair(this, {
    id: 'glass',                              // texture prefix = chore id; everything is freed on exit
    seed: 12,                                 // another seed = another corner of the square
    ground: H * 0.55,                         // y where snow meets the far stalls (default H*0.64)
    fir: { x: 540, h: 620 },                  // the great fir in the distance; false = out of sight
    ice: [ice],                               // sheets of ice baked into the snow
    lights: [{ x: 250, y: H * 0.74, r: 420 }], // BAKED pools of light on the snow (color, power 0…1)
    market: 1, town: true, garlands: 2, frame: true, snowfall: 1,   // each can be switched off (0 / false)
  });
  F.stamp('stall', STALL, (c, P, x, y, s) => paintStall(c, P, x, y, s, { goods: 'glass' }), 200, H * 0.72, 1.05); // its bulbs twinkle by themselves
  addMirror(this, F, ice);
  addFolk(this, F, FOLK.lady, 480, H * 0.74, 0.95).stroll(420, 600);
  applyCinematicLook(this, { phase: F.P.phase, grain: 0.08, vignette: 1.1 }); // last
}
```
An indoor or close-up scene does not need `addFair`: take `fairPalette()` and paint with the brushes.
Preview the lobby: `?scene=fair&fairAll=1` (`&fairDemo=1` lived-in, `&fairOpen=1` full opening, `&fairOpen=0` none).

## Pieces
| | |
|---|---|
| `Fair` | `P` palette (take **every** colour from it) · `stamp(name, size, painter, x, y, s, { depth, factor, flip, k })` bakes a painter and hangs it in the world, twinkling · `texture(name, canvas)` → key, freed on exit · `tinted(image)` / `onLight(x, y, k => …)` join the lights · `sleep()`, `wake(ms, when?, done?)`, `finish()` the wave of light |
| Places `(c, P, x, y, s)` | `paintGlassworks`, `paintOrgan`, `paintPuppetBooth` (+`STAGE`, `POSTER_AT`, `paintPoster`), `paintFireworks` (+`WHEEL`, `MORTARS`), `paintTerem`, `paintCarouselBack/Front` (+`RIDE`), `paintTrinket('firlet'\|'icelantern'\|'gifts'\|'snowman'\|'barrel')`, `paintLamp` (+`LAMP`); canvas sizes in `SIZE`, `STALL`, `TRINKET` |
| Goods | `paintStall({ goods, roof })`: samovar, bubliki, toys, honey, valenki, oranges, shawls, sweets, glass; `paintSamovar`, `paintBublik`, `paintMatryoshka`, `paintPryanik`, `paintOrnament(shape, col, col2, pattern)` |
| Buildings | `paintHouse`, `paintTownRow`, `paintWindow`, `paintSkyline`, `onion`, `tentRoof` (any striped cone) |
| Fir, ice | `paintFir({ h, dress })` → `{ img, bulbs, slots, star }`, `paintStar`, `paintIce`, `addMirror`, `addFrost().run()` |
| Brushes | `bulb`, `bulbString` + `sagging`, `glow`, `planks`, `lace` (sawn wood), `flourish`, `rosette`, `icicles`, `roofSnow`, `vgrad`, `hgrad`, `rect`, `poly`, and the forest's `snowLoad`, `bury`, `warmLight`, `gouache` |
| People | `addFolk(scene, F, look, x, y, s)` → `.hop()`, `.stroll(a, b)`, `.stand()`; looks in `FOLK`, vary with `{ ...FOLK.lady, coat, back: true, seed }` (**new look = new `seed`**); static crowd: `paintCrowd` |
| Live | `addCarousel` (`.boost()`, `.speed`), `figureStamp(P, kind, col, col2, worn)`, `addPetrushka`, `petrushkaStamp`, `burstShell`, `spinWheel`, `addSkaters`, `addDog`, `addSteam`, `addMotes`, `addLampGlow`, `flurry`, `addTwinkle(bulbs)` |
| UI | `lacquerLabel` (`quiet` = plum), `lacquerButton`, `lacquerPanel`, `say` (speech bubble); the top bar and hint stay the core ones |

## Ded Moroz and Snegurochka
```ts
const ded = createMoroz(this, P, x, y, { scale: 0.7 }), sneg = createSnegurochka(this, P, x2, y, { scale: 0.76 });
```
Origin = between the feet; he is 350 units high at scale 1, she 262 (a grown-up of the crowd 230, the kid at 0.56 is 200). Crisp from 0.25 to 2: `res`
(texture pixels per unit) follows the scale; pass it yourself if you zoom the camera or tween the scale. They breathe, blink and sway by themselves.
Both: `walkTo(x, done?, speed?)`, `wave()`, `talk(ms)`, `joy()`, `face(±1)`, `walking`. He: `strike(onHit)`, `raise(true|false)` to hold the staff high while drawing frost,
`crystal()` → its tip in the world (start your frost line there). She: `curtsy(done?)`, `carry(textureKey|null, scale)`. Same scale = shared textures.
He is a tall grandfather in sapphire velvet with a boyar hat and a staff; never give him a red short jacket, a sack-and-chimney joke or reindeer.

## Art rules
1. Warm light has a source you can see, and changes what it falls on: use `lights` for snow, `glow` inside a painter. Bake it; live glows only breathe on top.
2. Thousands of lights, few objects: paint bulbs with `bulbString`, return them from the painter, and `stamp` animates them all with two quads.
3. Rich where the eye should go, calm elsewhere. Keep the sky and the near snow quiet, one hero per screen, haze behind the play area.
4. Three tones per form (shade left, body, lit right), no outlines, no pure black or white. Snow on every flat top, icicles only under lit eaves.
5. Red + cream + gold is the base; give your place one second colour (teal glass, midnight puppets, ice-blue terem).
6. Ornament comes from `flourish`, `rosette`, `lace`: folk painting, not gradients. Everybody in the crowd has a round friendly face.

## Budget
A 720-wide corner is about 11 MB, the 3600-wide lobby about 30 MB (some 250 objects, about 120 on screen; the rest is culled). Bake in `create`, never per frame. `quality` level 2 drops
one twinkle layer, far snow and motes by itself. Depths: fair −1000…−400, yours 0…999, garlands 1200, boughs 1500, UI 2000+.
A wide-world texture with extra frames: draw the whole of it with frame `'__BASE'`.

## Living fair: what each game saves
Under the key `fair` of its own chore state (`this.complete(result, { ...mine, fair })` or `store.setChoreState(id, { ...mine, fair })`). Types and limits: `living.ts`. Newest last.

| id | `fair` | in the square |
|---|---|---|
| glass | `{ ornaments: [{ s: 'ball'…, c: 0xrrggbb, d?: 0xrrggbb, p?: 'stripes'… }] }` last 24 | hang on the great fir |
| carousel | `{ figures: [{ k: 'horse'…, c, d? }], lights: 0…1 }` last 8 | ride in colour among bare wooden ones; the canopy brightens |
| organ | `{ tune: { bpm, n: [[midi \| null, beats], …] } }` 4…64 notes, 48…96 | played when you stand near the organ |
| fireworks | `{ shells: [{ k: 'peony' \| 'willow' \| 'ring' \| 'star' \| 'heart' \| 'snowflake', c: [1…3 colours], z?: 0.5…1.5 }] }` last 8 | burst over the square now and then |
| puppets | `{ posters: [0…3], crowd: 0…1 }` | playbills on the booth, a growing audience |
| moroz | `{ windows: 0…24 }` presents delivered | that many windows glow with a small tree or a waving child |

Missing or broken data shows nothing and never throws (`tests/unit/fair.test.ts`).
