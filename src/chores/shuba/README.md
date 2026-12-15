# shuba — Herring under a fur coat (селёдка под шубой)

Kitchen chore, order 11, resets daily, par 120 s (`defaultStars(r, 120)`).

## Steps & gestures
1. **Grate** (`swipe`, vertical strokes over the box grater): potato → carrot → beet → egg.
   Every 85 units of travel = 1 stroke (7 per item): veg shrinks, shreds puff and fly into its enamel bowl,
   the heap grows. Beet leaves pink specks on the oilcloth. Finished bowls line up at the bottom.
2. **Chop** (tap the board, 6 taps each): herring fillet, then onion. Knife chops, the item gets shorter (crop), chunks fly into a bowl.
3. **Layers** (`makeDraggable`): graph-paper recipe card (Marck Script) shows
   herring → onion → potato → mayo → carrot → mayo → beet → mayo. Drag a bowl onto the plate → it tips, the layer
   grows on the 3/4-view dish (visible stripes). Wrong bowl → wobble + `wrong` + the card entry glows (quality −0.15).
   Mayo: drag the squeeze bottle (flips nozzle-down) over the top; a mayo rope is drawn; release with ≥ 50 % coverage to set the layer.
4. **Finish** (dish zooms ×1.4): smooth the top with the spoon (`swipe`, ~950 units) → glossy pale-pink top;
   tap to sprinkle egg (5 taps); drag 3 dill sprigs onto the top; draw a mayo snowflake (`drawPath`, 3 strokes over a dotted guide).
5. **Reveal**: swipe the knife down → a layered slice lifts onto a saucer, sparkle → `complete({quality}, {servedOn})`.

Quality = 0.1 + 0.55·max(0.4, 1 − 0.15·wrongPicks) + 0.35·avg(min(1, mayoCoverage/0.85)).

## Testing
- `node scripts/e2e/shuba.mjs [--time 17:00] [--lang en]` — full play-through incl. one wrong pick; shots in `tests/shots/e2e/shuba-*.png`.
- Dev jumps: `?scene=chore:shuba&shuba=chop|layers|finish`.
- `window.__shubaStep` / `window.__shubaInfo()` expose the current step and world positions for scripts.
