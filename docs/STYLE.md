# Style guide — "Новогодний уют" (Cozy New Year)

Read this before drawing or animating anything. Tokens live in `src/core/style.ts`.

## 1. Mood
Calm, airy, warm. A quiet winter evening in a Russian village before New Year.
Mood references (VIBE ONLY — never copy shapes, layouts, characters or gameplay):
- *Grand Mountain Adventure 2*: smooth gradient skies, soft light, gentle weather, serenity.
- *Flappy Dragon* (Christmas location): flat silhouette layers with atmospheric depth, purple aurora
  with soft light shafts, tiny stars, big soft out-of-focus snowflakes, a few bright detailed focal objects
  against muted surroundings, minimal translucent pill UI.

Our own identity: modern, clean, rounded flat 2D **filled with Soviet/Russian New Year details** —
wooden izba with carved window frames (наличники), enamel bowls with flower prints, oilcloth, crystal salad
bowl, glass ornaments on clips (cosmonaut, corncob, icicle, pinecone, bird), "дождик" tinsel, paper snowflakes
on windows, mandarins, champagne, felt boots (валенки), ushanka, Ded Moroz & Snegurochka figurines.

## 2. Depth & color rules
- **Background silhouettes** (forest, hills, village, fences far away): flat single-color shapes, no outlines,
  no detail. Author them as **pure white SVG/graphics** and tint at runtime with `PALETTES[phase].layers[i]`
  (0 = farthest = lightest/haziest, 4 = nearest = darkest). This is what makes real-clock lighting work.
- **Focal objects** (anything the player touches, the house, the tree): saturated `FOCAL` colors, simple soft
  shading (1 lighter highlight shape + 1 darker shadow shape, no gradients needed), rounded corners.
  They are NOT tinted by the phase, but may get a subtle phase overlay (e.g. 10–25 % dark blue at night).
- **Warm light** = `FOCAL.warmWindow` with `glow` texture in ADD blend, strength `PALETTES[phase].windowGlow`.
- Never pure black. Darkest ink is `FOCAL.ink` (#1d2333).
- Snow is never pure white at night — use `snowTint`.

## 3. Shapes
- Rounded everything: corner radius ≥ 12 % of the shorter side for UI and props.
- Chunky, readable silhouettes at phone size: a prop the player touches is ≥ 110 game units on its short side.
- Lines: avoid strokes on focal art; if needed, 3–5 px in a darker shade of the fill (not black).
- SVG: keep under ~4 KB each, use `viewBox`, no filters/blur/masks/text/external refs (Phaser rasterizes them).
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
- No text baked into images. No photos. No gradients inside small props (keep flat + 1 highlight + 1 shadow).
- No fail states, no lives, no timers that punish.

## 9. Performance
- Static art drawn with Graphics (hundreds of shapes) is expensive every frame. Draw it once and bake it into a
  texture (`graphics.generateTexture(key, w, h)` then `add.image`) — see `src/scenes/hub/paint.ts`.
- Keep live Graphics for things that actually change (progress fills, drawn paths).
