# Snow shoveling (`shovel`)

Yard chore, order 30, resets daily, par 70 s (`defaultStars(r, 70)`).
Hub: nothing to add. The hub already switches the path between snowy and shoveled (with side piles)
from `store.isDoneToday('shovel')`. Saved state: `{ day, clearedPct, bonusStar }`.

## Scene
Outdoor backdrop (real-time phase + weather, `horizon: 1`), seen from the porch down the yard path to the gate.
A wooden boardwalk (мостки) runs under a fresh blanket of snow. The snow depth (0.7–1.0) and the discoveries are
seeded by `dayKey()`. There are birches, firs, a starling house, a rowan bush, a bird feeder and the porch steps with
railings. A warm wash of window light falls onto the snow behind the camera, stronger at dusk and at night. The kid
stands on the porch and the sand bucket sits on the right.

## Gestures
1. **Push**: press anywhere on the path band. The shovel glides to the finger (90 ms, `snowstep` + puff). Then drag with `swipe()`:
   the blade turns to face the stroke direction (handle trailing) and erases snow under it every ≈ 11·s(y) units
   (s = perspective scale). The removed snow builds up as a mound in front of the blade (`scrape`, rate-limited 120 ms,
   louder when loaded; quiet high `scrape` on bare boards).
   The shovel holds about 1/11 of the path's snow. When it is full, the blade stops clearing: you hear `snowstep`, the mound squashes and the hint says "flick to the edge".
2. **Toss**: lift the finger with snow on the blade and any one of these throws it:
   - a sideways flick (|vx| > 0.45 u/ms over the last 130 ms, mostly horizontal), or
   - a release in the outer 45 % of the path or past its edge, or
   - a quick tap (< 14 units, < 350 ms), which throws to the nearer side.

   The clump arcs onto the nearest of 7 pile slots on that side (`whoosh`, then `crunch` + `thud` + puff). The pile grows with a squash.
   Any other release keeps the snow on the shovel and the next push carries it on.
3. **Discoveries** (2–3 a day): when the cell under an item is cleared it pops with a sparkle and `ding` and the kid waves.
   - The red mitten hops onto the left newel post.
   - The frozen apple goes onto the right newel post.
   - The seed pile is set aside and a bullfinch flies in and pecks at it.
   - The gold star gives `+1 ★` (`magic`) and flies to the top-right corner. On completion it adds 1 star to the balance and +0.1 quality.
4. **Clear** at 92 % of the path cells: `chime`. Any snow still on the shovel is tossed, the steps' icy glaze shimmers, and the hint asks for sand.
   You can keep tidying the edges until you tap the steps.
5. **Sand**: tap the steps 3 times. Each tap sands the unsanded tread nearest the tap. A handful arcs from the bucket, the ice
   fades and speckles appear (`pop`, then `grate`). After the third tread you get sparkles up the path, the kid cheers, and `complete()` runs.

## Progress & quality
A CPU grid (24×40 over the path's bounding box; cells beyond 62 % of the half-width count as "edge" cells)
mirrors the snow. Each brush stamp clears the cells inside the rotated blade rectangle. Progress uses running counters
and is sampled at most 4 times a second in `update()`. There is no GPU read-back.
```
overallN = clamp((cleared − 0.92) / 0.06, 0, 1)     // 98 %+ = perfect
edgeN    = clamp((edgeCleared − 0.75) / 0.22, 0, 1) // clean edges
quality  = min(1, 0.45 + 0.55·(overallN + edgeN)/2 + (starFound ? 0.1 : 0))
```
The neatness of the side piles is never punished. Speed is judged by par. There is no way to fail.

## Perf
- All static outdoor art (ground, boardwalk, fence and gate, trees, bush, feeder) is baked with Graphics and drawn once
  per phase into a single DynamicTexture. The intermediate textures are freed.
- The snow is 2 RenderTextures (surface + "cut face" 5–11 px lower, so the far edge of every cleared patch shows a
  shaded wall). Erasing = `stamp()` of a 128×48 feathered brush with `BlendModes.ERASE`. These are queued per input event
  and flushed with one `render()` per segment.

## Test
`node scripts/e2e/shovel.mjs [--lang en] [--time 22:00]`. It runs zig-zag rows (center → past the edge, which tosses),
mops up from `__shovel().remaining`, sands the 3 steps, presses Continue and checks the save, then screenshots
`tests/shots/e2e/shovel-*.png`.
Debug hook: `window.__shovel()` returns `{ step, pct, edgePct, load, cap, throws, items, treads, rows, remaining, … }`.
