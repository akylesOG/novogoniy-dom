# Mountain art kit

**Direction: blue silence under a living sky.** Stone, snow and ice keep to one family of blues so that the northern lights can colour them. The sky is the
main light and it moves. The only warm things are what people carried up here: lamps, windows, garlands, the star on the summit.
Stone, ice, cloud and sky are carved by a small off-screen GPU pass while loading (`chisel.ts`): you give rough shapes, it gives rock. Nothing of it runs afterwards.

## Minimal minigame
```ts
import { addMountain, addAurora, paintRefuge, HUT, addLeopard, iceButton, breathe } from '../../mountain';

build() {
  const M = addMountain(this, {
    id: 'leopard',                       // texture prefix = chore id; everything is freed on exit
    seed: 12,                            // another seed = another place
    corner: 'cliff',                     // 'ledge' | 'summit' | 'cliff' | 'cave' | 'sky', or your own sculpt: (g) => { g.rock([...]); g.snow([...]) }
    ground: H * 0.74,                    // y of the snowy floor
    stone: 'rock',                       // 'ice' = blue ice walls
    time: undefined,                     // freeze a time of day, e.g. 'night'
    aurora: { mood: 'violet', y: H * 0.36, h: H * 0.4, energy: 1 },   // false = none (a cave)
    horizon: H * 0.62,                   // sea of clouds; false = none
    fixtures: [{ y0: 500, y1: 900, paint: (c, P) => paintRefuge(c, P, 360, 880, 0.8, { guests: 0.5 }) }],  // static art, painted once ON the stone
    lights: [{ x: 360, y: 880, r: 320 }],  // baked pools of lamplight over it
    snowfall: 0.6, clouds: 2, village: true,
  });
  const cat = addLeopard(this, M, 400, 800, 0.9, { trust: 0.5 });
  M.ready(() => this.start());           // baking is spread over frames behind a veil; begin when it lifts
  applyCinematicLook(this, { phase: M.P.phase, grain: 0.08, vignette: 1 });  // last
}
```
Preview the lobby: `?scene=mountain&mountainAll=1` (`&mountainDemo=1` lived-in, `&mountainOpen=1` long opening, `&mountainOpen=0` none).
A camera that climbs: pass `height` (world y 0…height) and scroll `cameras.main.scrollY`; `far` = how slowly the horizon follows.

## Aurora (`M.sky`, or `addAurora(scene, P, opts)` alone)
| | |
|---|---|
| Steer | `energy` 0…1.6 · `wind` −1…1 · `calm` 0…1 = strength of the natural curtains (0 = an empty sky to paint on) · `setMood('emerald'\|'rose'\|'violet'\|'gold'\|'ice', ms)` |
| Play | `pulse(x, y, power)` a ring of light runs through · `ignite(ms, x, done)` the sky catches fire from x · `douse()` · `finish()` |
| **Paint into it** | `const r = sky.ribbon([{x, y}], { mood, h, alpha, sway })`, then on pointermove `r.extend(p.x, p.y)`. Change `r.points`, `r.colors`, `r.h`, `r.alpha` freely, call `r.touch()` after moving points. `r.fade(ms)`, `sky.clear(ms)`, `sky.ribbons`. Keep ≤ 6 at once |
| Its light | `sky.lit(image, k)` tints an image by the light above it, `lit(im, k, { add: true })` for an ADD copy laid over the art · `colorAt(x)` · `glow` |

Coordinates are screen coordinates: the sky does not scroll.

## Pieces
| | |
|---|---|
| `Mountain` | `P` palette (take **every** colour from it) · `stamp(name, size, painter, x, y, s, { depth, flip, lit, k })` · `texture(name, canvas)` → key · `job(f)` heavy painting in portions · `gust(dir, power)`, `wind` (read per frame) · `lamp(x, y, r)` · `shootingStar()` · `fair`: pass it wherever the fair kit wants a `Fair` (`addFolk`, `addSteam`…) · `hold: true` + `lift()` for your own opening |
| Places `(c, P, x, y, s)` | `paintStation` (+`WHEEL_AT`, `ROPE_AT`), `paintMast`, `paintCabin(c, P, x, top, s, { col, dress, load, folk })`, `paintRefuge` (+`HUT_WINDOW`, `HUT_CHIMNEY`), `paintTinyHut`, `paintCaveMouth(…, lit)`, `paintIceCreature(…, kind, …)`, `paintBalloon(…, { c, d, p, folk, gifts })`, `paintPeakFir`, `paintBench`, `paintScope`, `paintCairn`. Canvas sizes: `STATION`, `CABIN`, `HUT`, `CAVE`, `BALLOON`, `PEAK_FIR`, `SCOPE` |
| Trim | `paintPathLamp` (+`LAMP_AT`), `paintRope`, `paintPennants`, `paintIcefall`, `paintSteps`, `paintGift`, `settle` (snow banked at a foot) |
| Beings | `addLeopard` (`trust`, `scarf`; `.look(x)`, `.blink()`, `.purr()`), `addIbex().hop(dx)`, `addChoughs().fly()`, `addRescueDog().joy()`, `addClimber(scene, M, CLIMBERS.guide, x, y, s)` (**new look = new `seed`**), `addStar`, `addChimneySmoke` |
| Moving | `climb(scene, kid, points, ms, done)` walks the kid along any broken line; returns "jump to the end" |
| UI | `iceLabel` (`quiet`, `warm`), `iceButton`, `icePanel`, `breathe` (speech as breath in the frost); the top bar and hints stay the core ones |

## Living mountain: what to save
Keep it in your own state under the key `mountain`: `store.setChoreState(id, { ...mine, mountain: {…} })` or `this.complete(result, state)`. Everything is optional and checked when read.
| chore | shape | what the lobby shows |
|---|---|---|
| `aurora` | `{ ribbons: [{ p: [x, y, x, y…] 0…1, m: Mood, h?: 0.3…1.6 }] }` last 5, ≤ 24 points | the painting hangs in the sky over the whole mountain |
| `icecave` | `{ light: 0…1, creatures: ['hare','fox','owl','deer','bear','fish','bird'] }` | the mouth lights up, crystals and creatures glow there |
| `balloon` | `{ look: { c, d?, p?: 'gores'\|'stars'\|'zigzag'\|'snow'\|'plain' }, huts: 0…8 }` | his balloon at the ledge and drifting far off; huts with presents light their windows |
| `hut` | `{ guests: 0…6, book: [{ ru, en }] }` last 12 notes, ≤ 90 characters | guests outside and at the window, smoke; a tap on the book reads a note |
| `leopard` | `{ trust: 0…1, scarf?: colour }` | < 0.2 only eyes, < 0.6 head and tail, then all of him; purrs from 0.7 |
| `cablecar` | `{ cabins: [{ c, dress?: 0…1, gifts?: true, folk?: 0…3 }], lights: 0…1 }` last 3 | cabins run with passengers, garlands on station and rope |

## Art rules
1. Height first: leave a large calm piece of sky or cloud in every screen, and something tiny far below.
2. Cold is the world, warm is people. One warm light per place, with a visible source, baked with `lights`; live `lamp`s only breathe on top.
3. Let the aurora touch things: `lit` for sprites, nothing pure white in the snow (then it could not take colour).
4. Rock and ice come from the `Guide`, never from hand-drawn polygons next to it. Static art goes into `fixtures`: no extra texture, no extra draw call.
5. Snow lies on everything that looks up, icicles hang only under edges, paths have footprints.
6. New Year in small things: a garland, a star, a parcel, pennants. Stillness, then a gust.

## Cost
≤ 8 live ropes for the sky, tiles outside the camera are hidden, particles and the third curtain go at `quality` 2. Do not create objects per frame; never pass `willReadFrequently`.
