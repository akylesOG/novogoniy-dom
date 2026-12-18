# Gingerbread / Пряники (`pryaniki`)

Kitchen chore, order 16, resets daily, par 180 s (`defaultStars(r, 180)`).
Hub: the hotspot (`hubRect('pryaniki')`) is the upper part of the stove. When done today, the three decorated cookies
hang on red ribbons in the kitchen window, gently swaying (`hubDraw`, each painted from the save at 3×).

## Steps & gestures
1. **Mix** — drag flour, honey (it drizzles), egg and spices into the enamel bowl (any order), then stir circles
   (`stir`, 2.5 turns): the separate blobs swirl and fade into a smooth honey-coloured dough ball.
2. **Roll** — swipe up and down over the board; the pin follows the finger, the sheet grows (`roll`).
3. **Cut** — press a tin cutter in the tray and drag it onto the dough; on release it presses and the shape is cut.
   Three cookies. Overlapping a previous cut → wobble + hint (quality); off the dough → gentle hint only.
4. **Bake** — drag the baking tray onto the gas stove: the door opens, the tray slides in, the window glows.
   Watch the cookies brown through the glass; at "golden" (bake ≥ 0.78) a ding + sparkle + hint. Tap the oven to take
   them out. Before 0.55 a tap only says "too early". Never burns: after 1.0 browning slows and stops at 1.25
   ("a touch darker"). Golden window 0.78–1.05 = best.
5. **Decorate** (the heart) — each cookie comes up big, one by one. Draw with a finger: icing is piped from the bag
   tip 34 units above the finger (smooth round lines with a soft shadow + glossy highlight, clipped to the cookie
   shape); a tap = a dot. Tools: piping bags (white; + red/green/blue from the 3rd time), sprinkles (tap scatters
   five sticks), silver dragées (tap), ↶ undo. "Следующий" / "Готово" moves on.
6. **Finale** — the cookies arc onto a plate; `complete()` with `{ day, cookies }`.

## Save format (compact)
`state.cookies: Cookie[]`, see `shapes.ts`: `{ s: shape, b: bake×100, i: [[colour, x0, y0, x1, y1, …], …],
sp: [x, y, colour, …], d: [x, y, …] }` — coordinates are ints 0…200 (normalized −1…1), strokes are thinned
(`simplify`), capped at 1500 numbers per cookie. A typical cookie is ~200–600 characters of JSON.

## Quality
`0.45·qBake + 0.3·qCare + 0.25·qDeco` — qBake 1 golden / 0.8 pale / 0.85 darker; qCare = 1 − 0.08·overlapping cuts;
qDeco = share of cookies with any decoration.

## Replay variants (by `store.chore('pryaniki').timesDone` before the run)
- 0: star, fir tree, mitten, house, horse; white icing.
- 1: + snowflake cutter · 2: + bell cutter **and** coloured icing (red, green, blue) · 3: + matryoshka · 4: + rocket.
- Each unlock shows a gold "Новое!" banner at the start and a "Новое!" tag on the new cutter / colour.

## Test
`node scripts/e2e/pryaniki.mjs [--lang en] [--time 22:00] [--runs 3]` — three runs (new cutter, then colours),
screenshots `tests/shots/e2e/pryaniki-*.png`. `window.__pryaniki()` exposes step, sub-state and targets.
