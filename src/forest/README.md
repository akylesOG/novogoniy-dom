# Forest art kit

**Direction: gouache by lantern light.** One cold light comes from BEHIND the trees (moon, or a low sun by day). Distance dissolves into haze,
the foreground is almost ink, and the only saturated warm colour is fire. The rest of the game's STYLE.md look does not apply here.

## Minimal minigame
```ts
import { addForest, forestPalette, paintStump, lightKid, addFire } from '../../forest';

preload() { preloadKid(this); }
build() {
  const F = addForest(this, {
    id: 'campfire',                         // texture prefix = chore id; freed automatically on exit
    seed: 12, density: 0.8,                 // another seed = another place; 0 = open field, 1.6 = thicket
    ground: H * 0.55,                       // y where snow meets the trees
    clearings: [{ x: 360, w: 420 }],        // no near tree here
    lights: [{ x: 360, y: H * 0.7, r: 380 }], // BAKED: recolours snow, trunks, props; plus a live glow
    paint: (c, P) => paintStump(c, P, 560, H * 0.68, 1.1), // your static art, in world coordinates
  });
  addFire(this, 360, H * 0.7, 1.4);
  const kid = createKid(this, 170, H * 0.8, { scale: 0.56 }).setDepth(100);
  const lamp = lightKid(this, F.P, kid);    // tint + shadow; { lantern: true } puts a lantern in the hand; call lamp.sync() per frame if the kid moves
  applyCinematicLook(this, { phase: F.P.phase, grain: 0.1, vignette: 1.15 }); // last
}
```
`addForest` options: `time` (freeze a phase: 'day' | 'dawn' | 'dusk' | 'night'), `width` (> 720 for a side-scrolling world, just move
`cameras.main.scrollX`; parallax is automatic), `species` weights, `path(x) → y`, `orb`, `fog`, `beams`, `snowfall`, `trunks`, `frame`.
It returns `{ P, width, ground, trees, orb }`. `P` is the palette: take **every** colour from it.

## Pieces
| | |
|---|---|
| Trees | `paintTree('spruce'\|'pine'\|'birch'\|'dead', P, { h, seed, snow, spread })`, `paintBush('sapling'\|'bush'\|'grass', P, seed, h)` → `{ img, cx, base }`; `gnarl`, `trunk`, `bough` for your own |
| Props `(c, P, x, y, s?, seed?)`, x/y = foot | `paintHut` (+`hutLights`), `paintLanternPost` (+`LANTERN`), `paintCampfire`, `paintSkis`, `paintTracks`, `harePrint`, `paintLeshyGate` (+`leshyLights`), `paintStump`, `paintLog`, `logBar`, `paintSignpost`, `mushroom`, `lantern` |
| Snow | `snowLoad(c, rng, P, points, k => thickness, 1, shade)` on anything horizontal; `bury(c, P, x, y, w)` over every foot |
| Light, air | `lights`, `warmLight` (baked, any canvas), `addGlow` (live), `addSmoke`, `addForestSnow`, `addSnowSparkle` |
| Live | `addFire`, `shedSnow`, `addOwl`, `addHare` (`.dart()`), `addLeshyLife` (`.peek()`), `lightKid`; sfx `'hoot'` |
| UI | `glassLabel`, `glassPanel`, `glassButton`; the top bar and hint stay the core ones |

A sprite you move (a tree to saw, a log): paint it on `canvas(w, h)`, `textures.addCanvas('<id>.name', img)`, then `add.image`. Bake warm light on it with `warmLight` if it stands near a fire.

## Art rules
1. Light is from behind and from the right in stamps: lit edge right/top, cold shade left/bottom. Mirror stamps left of the moon only if the edge should face it.
2. No outlines, no flat fills, no pure black or white. Three tones minimum per form: shade, body, lit edge (`mix()` them from `P`).
3. Everything outdoors carries snow on top (`snowLoad`) and sinks into it (`bury`). Shadows are `P.snowDeep`, never grey.
4. Warm light must change the colour of what it touches: use `lights`, not just an ADD glow. At most two or three warm sources per screen.
5. Keep the middle readable: haze behind the play area, `clearings` where things happen, dark detail only at the edges.
6. Something always lives: fire, drifting fog, an owl, a flake off a bough.

## Budget
A 720-wide forest is ~10 MB of textures, the 2900-wide lobby ~25 MB. Bake once in `create`; never per frame. Depths: forest −1000…−400, yours 0…999, frame boughs 1500, UI 2000+.
Containers need `setBlendMode(NORMAL)` (applyCinematicLook handles it). Preview the lobby with `?scene=forest&forestAll=1`.
