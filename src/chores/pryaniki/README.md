# Gingerbread / Пряники (`pryaniki`)

Kitchen chore, order 16, resets daily, 3–4 minutes. `dough.ts` (step 1) → `sheet.ts` (2–4) → `Scene.ts` (5–6), one class chain.
`orders.ts` = family order cards + cutter fitting, `shapes.ts` = polygons + save format, `art.ts` = baked textures.

## Steps (`step` / `sub` in `window.__pryaniki()`)
1. `pan` drag honey + butter into the pan → `melt` **hold** the stove knob, keep the marker in the green zone (> 0.8 burns a
   little) → `add` flour, honey, egg → `spice` tap an unnamed jar to sniff it, shake it over the bowl by the recipe card →
   `stir` → `knead` 9 presses → `chill` drag to the window, `cooling`.
2. Roll — 33 cells with their own thickness; humps are still thick. Done when every cell ≤ 0.42, cells < 0.08 are too thin.
3. Cut — 3 to 12 cookies; the cutter snaps to the nearest free place (green tint = fits). `reroll`: scraps are rolled once more.
4. `tray` → `bake`: the left of the oven is hotter, "Повернуть" turns the tray; pale → golden (0.74–1.12) → dark → burnt.
5. Decorate 3 cookies (up to 5): icing, «Залить» fill, «Окунуть» glaze dip, sprinkles, dragées, undo. Two order cards;
   shapes somebody asked for come first. A fulfilled order is a bonus, a free design is never punished.
6. `choose` tree (`pick` → `thread` → `tie` → `hang`) or gift box (`tissue` → `pack` → `lid` → `bow`).

## Quality
melt .12, spice .12, roll .14, cut .17, bake .27, deco .18, + .06 per order. ≥ 0.8 ★★★, ≥ 0.55 ★★, else ★. Time does not count.

## Unlocks (by `timesDone`)
Cutters: snowflake 1, heart 2, matryoshka 3, rocket 4. Icing: white, red, green 0; blue 1, gold 2, pink 3. Orders: `ORDERS[].min`.

## Save
`state = { day, cookies: Cookie[], tree?: Cookie[] (last 3 hung, stay on the tree), box?: boolean }`. Cookie (see `shapes.ts`):
`{ s, b, i, sp, d, f?, dp? }`, coordinates 0…200. Old saves have only `day` + `cookies`. Icing indices are saved: only append.

## Test
`node scripts/e2e/pryaniki.mjs [--lang en] [--runs 3] [--safari] [--slow]`. URL: `?pryFast=1` short timers, `?pryAll=1` everything unlocked.
