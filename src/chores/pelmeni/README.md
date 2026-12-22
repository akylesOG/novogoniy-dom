# Pelmeni (`pelmeni`)

Kitchen chore, order 15, resets daily, 3–4 minutes. Hub: when done today a steaming plate (`pelmeni.hub.*`) sits on
the stove's hearth shelf. Granny stands behind the table and comments in speech bubbles.

## Steps (`step` / `sub` in `window.__pelmeni()`)
0. `choose` *(2nd run on)* — pick a filling card.
1. `pour` — **hold** the flour bag / water jug to pour by eye (moisture = water / flour, ideal 0.5 ± 0.09), then circle
   in the bowl. At 30 % the dough shows its character: too sticky / dry stops the kneading until it is fixed.
2. Roll — the sheet is a 5×4 thickness grid; the pin thins cells under it. Done when every cell ≤ 0.52; cells < 0.2 are thin.
3. Cut — tap 6 circles. A thin spot tears (patched, cut again).
4. `season` tap ingredients by the recipe card, tap the spoon to taste (over → tap the bowl to dilute) → `mix` stir →
   `fill` tap circles → `hide` drag a coin / pepper / wish into one or more dumplings.
5. `learn` guided gesture per new shape → `free` shape chips → `speed` 24 s round with a combo counter. All gestures are
   `GESTURE` polylines run by `trace()`; two speed-round dumplings join the pot, the rest "go to the frosty balcony".
6. `salt` 3 pinches → `heat` → `drop` tap or drag → `cook` / `scoop`: stir against the stick meter (full = two clump),
   scoop floating ones; 12 s after surfacing they burst.
7. `top` drag cream or butter to the middle → `sprinkle` dill (sugar) evenly → `eat` feed the family until every surprise
   is found → `marks` granny's gradebook → 8 result card.

## Quality
Weighted marks: dough .15, roll .15, fill .15, shape .2, boil .2, plate .15. ≥ 0.8 ★★★, ≥ 0.55 ★★, else ★. Time does not count.

## Unlocks (by `timesDone`)
Fillings: meat 0, potato 1, cherry 2. Shapes: ring + half-moon 0, ushki 1, pouch 3.
Saved state: `{ servedOn, kind, lucky, filling?, learned?, bestCombo?, finds? }` (v1 saves had the first three only).

## Test
`node scripts/e2e/pelmeni.mjs [--lang en] [--time 22:00] [--runs 3]`. URL: `?pelFast=1` short timers, nothing overcooks;
`?pelAll=1` everything unlocked. `kit.ts` is shared with pryaniki.
