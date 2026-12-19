# Style guide — "Новогодний уют" (Cozy New Year)

Read this before drawing or animating anything. Tokens live in `src/core/style.ts`.

## 1. Mood
Calm, warm, **painterly and cinematic**. A quiet winter evening in a Russian village before New Year, as if lit and
painted by hand: deep indigo → teal night skies with a warm peach glow at the horizon, a big soft moon with a halo,
dense tiny stars, windows that glow deep orange-yellow and spill light onto blue snow, lamp posts with bloom, smoke
drifting from chimneys, snow that is blue in the shade and warm where lamplight touches it.
Mood references (VIBE ONLY — never copy shapes, layouts, characters or gameplay): the classic hand-painted 2D
animation winter backgrounds (painted gradients, rim light, atmospheric depth, a touch of paper/brush grain);
*Grand Mountain Adventure 2* (soft light, gentle weather); *Flappy Dragon* Christmas (layered silhouettes, a few
bright focal objects against muted surroundings, minimal translucent pill UI).

Our own identity: rounded, chunky, readable 2D **filled with Soviet/Russian New Year details** — wooden izba with
carved window frames (наличники), enamel bowls with flower prints, oilcloth, crystal salad bowl, glass ornaments on
clips (cosmonaut, corncob, icicle, pinecone, bird), "дождик" tinsel, paper snowflakes on windows, mandarins,
champagne, felt boots (валенки), ushanka, Ded Moroz & Snegurochka figurines.

## 2. Depth, light & color rules
- **Painted, not flat.** Every large shape has a multi-stop gradient, a cool soft shadow side and a thin lit edge
  (rim light from the moon / warm windows). Shapes are still simple and rounded; the *shading* carries the look.
  Get it with `src/core/look.ts` (see §10): `reliefShade` / `paintFinish` on every baked texture, `paintGradient*`,
  `rimLight`, `brushNoise`; never hand-stack 20 flat polygons for a gradient.
- **Light.** Shadows are cool (indigo/blue, never grey or black), highlights warm (cream/peach). Warm light =
  `FOCAL.warmWindow`/deep orange `0xffa646` blooms in ADD blend (`addLampGlow`, `addLightSpill`), strength
  `PALETTES[phase].windowGlow`. Snow is blue in shade, warm only where lamplight lands.
- **Sky.** `PALETTES[phase]` = `skyTop → skyMid → skyBottom → horizon` (warm band). Night: indigo→teal with a
  peach horizon; dusk: orange-peach into violet-blue; day: soft pale blue with warm sun haze (bright, not grey).
- **Background silhouettes** (hills, forest, village): authored white, tinted at runtime with
  `PALETTES[phase].layers[i]` (0 = farthest = lightest/haziest/bluest, 4 = nearest = darkest). That tint IS the
  atmospheric perspective; the baked art adds a lit crest, darker body, dry-brush flecks and snow clumps on firs.
- **Focal objects** (anything the player touches, the house, the tree): saturated `FOCAL` colours, painterly
  relief shading (rounded, soft), warm and lit — they must pop against the cooler surroundings. They get the
  exterior phase tint (`EXTERIOR_TINT`) only subtly.
- **Camera look** (`applyCinematicLook`): soft elliptical vignette, warm-highlight/cool-shadow colour grade, a very
  light paper grain just under the UI. Foreground motion-streaked flakes (`addSnowStreaks`) add depth.
- Never pure black. Darkest ink is `FOCAL.ink` (#1d2333). Snow is never pure white at night — use `snowTint`.

## 3. Shapes
- Rounded everything: corner radius ≥ 12 % of the shorter side for UI and props.
- Chunky, readable silhouettes at phone size: a prop the player touches is ≥ 110 game units on its short side.
- Lines: avoid strokes on focal art; if needed, 3–5 px in a darker shade of the fill (not black).
- SVG: keep under ~4 KB each, use `viewBox`, no blur/masks/text/external refs (Phaser rasterizes them). Gradients are fine.
  Kid pieces get one shared lighting `<filter>` (`svgDoc` in `src/kid/art.ts`); other SVGs stay plain and may be shaded in canvas.
  Load with `this.load.svg(key, url, { scale: 2 })` for crispness (textures are drawn at 2× then scaled down if needed).

## 4. Motion & feedback ("soft juice")
- Use `Juice` (`src/core/juice.ts`): `pop`, `squash` (≤ 8 %), `wobble` (instead of failing), `sway`, `sparkle`, `puff`, `floatText`, `arcTo`.
- Easing from `EASE`; durations from `DUR`. Things settle, they don't snap.
- **No screen shake. No flashing. No harsh red X.** Wrong move → soft `wobble` + `wrong` sfx + hint glow.
- Every touch gets feedback within 100 ms (visual + sound).
- Idle life: something always moves gently (snow, smoke, a sway, a blink).

## 5. UI
- Translucent dark pills (`pill()` from `src/core/ui.ts`), white bold Nunito text, radius = height / 2.
- Titles: Marck Script (`title()`), body: Nunito (`label()`), numbers: Nunito bold.
- Keep UI to the top bar (back / stars / settings) and one hint line. The scene itself is the interface.
- Respect safe areas: use `uiRows(game)` for top/bottom rows. Touch targets ≥ 88 game units.
- Text is always from i18n (`this.tt('key')`), RU and EN. Russian strings are ~25 % longer — leave room.

## 6. Layout
- Portrait. Width is 720 always; **height H varies 1100–1700** with the phone. Place things relative to
  `H` (e.g. `H * 0.55`, `H - 220`), keep the important action in the middle band `H*0.25 … H*0.85`.
- Depth bands: backdrop −1000…−100 · scene content 0…999 · UI 2000+ · overlays 3000+.

## 7. Sound
- Every action has a soft sound (see list in `src/audio/index.ts`). Volume ≤ 0.35 per sound, no harsh highs.
- Music: gentle music-box / celesta, low volume; festive only in the finale.

## 8. Don'ts
- No copyrighted characters, logos, film/cartoon references, or melodies (only public-domain tunes).
- No text baked into images. No photos. Small props (< ~110 units) keep simple flat shapes; their volume comes from the
  automatic `reliefShade` pass, not hand-drawn gradients.
- No fail states, no lives, no timers that punish.

## 9. Performance
- Static art drawn with Graphics (hundreds of shapes) is expensive every frame. Draw it once and bake it into a
  texture (`graphics.generateTexture(key, w, h)` then `add.image`) — see `src/scenes/hub/paint.ts`. `bake(..., finish)` runs the
  painterly pass (look.ts) once on the baked pixels. Filters only on the camera (colour grade); no full-screen bloom/blur
  filters (measure first). Grain + vignette are two screen-sized images.
- Keep live Graphics for things that actually change (progress fills, drawn paths).

## 10. `src/core/look.ts` — painterly toolkit (roll-out guide)
Per scene (end of `create()`): `applyCinematicLook(this, { phase? })` then optionally `addSnowStreaks(this)` for outdoor
scenes. Grain sits at depth 1990 and the vignette at 1989, under UI (2000+). Options: `vignette` (×, 0 = off),
`grade: false`, `grain` (alpha, default 0.26, 0 = off). Indoor scenes: same call, optionally `grain: 0.2`.

Baked-art helpers (all take a `CanvasRenderingContext2D`, run once while baking):
| helper | use |
|---|---|
| `reliefShade(ctx, w, h, {hi, lo, hiColor, loColor, maxSeg, rim, shadowPx, grain})` | one call turns flat colour regions into lit-top / cool-shadow-bottom volume (logs → cylinders, snow → mounds). The workhorse. |
| `paintFinish(ctx, w, h, {relief, gradient:{stops,angle}, brush, extra})` | relief + multiply gradient + dry-brush stipple + extra masked painting. Pass it as the last arg of hub `bake(scene, key, x, y, w, h, draw, finish)`. |
| `paintGradientRect / paintGradientPoly(ctx, …, stops, angleDeg)` | multi-stop gradients; stops `[offset, colour(number\|css), alpha?]`, angle 90 = top→bottom. |
| `paintMasked(ctx, w, h, blend, fn)` | paint with any blend (multiply, overlay, soft-light, lighter) but only where the art has pixels. |
| `paintSoftShadow(ctx, pts, colour, alpha, blur, dx, dy)` | blurred cast shadow of a polygon. |
| `rimLight(ctx, pts, colour, side, width, alpha)` | thin lit edge on one side of a polygon. |
| `brushNoise(ctx, area, alpha, {colour, seed, density, size})` | stipple / dry-brush flecks (clip or use inside `paintMasked`). |
| `glowSpot(ctx, x, y, r, colour, alpha)` | additive light blotch on baked art (warm lamp light on a wall). |

Runtime helpers: `addLampGlow(scene, x, y, colour, size, {depth, alpha, flicker, core})` (3 ADD blooms, flicker),
`addLightSpill(scene, x, y, w, h, colour, alpha, depth)` (window light cone on snow), `addSnowStreaks(scene, {depth, density, wind, tint, alpha})`.
Textures: `LOOK_TEX.bloom|spill|streak|grain|vignette` (via `ensureLookTextures`).

Recipe for repainting a scene: bake each prop with `finish` = `{ relief: {hi:.24, lo:.32, hiColor:0xfff1da, loColor:0x2b2d70}, brush:.05 }`
(exterior) or the warm variant in `scenes/hub/house.ts` `INTERIOR_FINISH` (interior: hiColor 0xffe2a8, loColor 0x5a2c3c + `glowSpot`s on
lamps), a vertical multiply gradient for ground (`white → rgb(170,190,232)`), ADD blooms for every light source, then `applyCinematicLook`.
World backdrop (`addBackdrop`) is already painted; pass `moon: {x, y}` (fractions) to keep the moon off the title/UI.
