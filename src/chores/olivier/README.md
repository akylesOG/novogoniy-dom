# Olivier salad (`olivier`)

Kitchen chore, order 10, resets daily, ~3 min. Stars depend only on taste: quality ≥ 0.82 → 3, ≥ 0.58 → 2, else 1.
`cook.ts` (canvas baking, recipe card, Grandma) is also used by `shuba`; `art.ts` = baked props; `Bowl.ts` = the salad heap (tinted sprites).

## Steps (`__olivierStep`)
0. **Recipe card** with Grandma's request on replays → "Let's cook!".
1. **Boil**: tap a card to drop potato (11 s) / carrot (8 s) / egg (6 s) in the pot, tap again to take it out; green = 0.85…1.2.
   Undercooked hops back in; overcooked → a new one once, the second time it stays (dull, crumbly cubes).
2. **Peel** potato and carrot in strips; **egg**: 3 taps to crack, swipe off 10 shell pieces.
3. **Dice** to the beat (dots meet in the ring; tempo grows). Off-beat / rushed chops give crumbs and chunks, visible in the bowl.
4. **Peas**: circle the can opener, then hold to pour (too long → peas on the table).
5. **Mayo**: hold to squeeze, stop in the green, tap "Enough mayo". Too little = dry, too much = a puddle in the bowl.
6. **Mix**, 7. **Serve** (3 spoonfuls) + garnish, 8. **Grandma tastes** and names the biggest quirk, 9. verdict shown.

Quality = 0.2 boil + 0.08 peel + 0.32 dice + 0.1 peas + 0.25 mayo + 0.05 care.
Variants by `timesDone`: classic, then festive (3 garnishes) → peas (more peas) → light (less mayo) → apple (extra ingredient) → …

## Test
`node scripts/e2e/olivier.mjs [--lang en] [--time 22:00] [--var festive|peas|light|apple]`. URL: `olivierFast=1` (faster, every chop
counts as on-beat), `olivierVar=<variant>`. Hooks: `window.__olivier()`, `window.__olivierStep`.
