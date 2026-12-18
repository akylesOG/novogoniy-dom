# Pelmeni (`pelmeni`)

Kitchen chore, order 15, resets daily, par 150 s (`defaultStars(r, 150)`).
Hub: when done today a small steaming plate (`pelmeni.hub.*`, painted in `hubDraw`) sits on the stove's hearth
shelf; the hotspot (`hubRect('pelmeni')`) is the lower part of the stove.

## Steps & gestures
0. *(3rd run on)* **Choose** — two cards: pelmeni or cherry vareniki (tap). "Новое!" tag on vareniki the first time.
1. **Knead** — circle a finger in the enamel bowl (`stir`, 3 turns) or tap/press the dough; the shaggy floury lump
   turns into a smooth ball (`squish`, flour puffs).
2. **Roll** — swipe up and down over the board: the rolling pin follows the finger, the sheet grows (`roll`).
3. **Cut** — tap the sheet: the faceted glass presses down and a circle pops out (6 circles). Tapping where it
   would overlap a cut → wobble + hint (quality). The circles then settle into a 3×2 grid.
4. **Fill** — tap a circle (or drag from the bowl onto it): a spoonful of mince (cherries) arcs onto it.
   *(2nd run on)* **Lucky coin** — drag the coin onto any filled circle ("Новое!" banner the first time).
5. **Fold & pinch** — swipe across a circle to fold it in half, then tap it: pelmeni bend their corners together,
   vareniki get a crimped edge.
6. **Boil** — drag each dumpling into the pot on the hot plate (bubbles, steam), stir one gentle circle, wait:
   they float up one by one; tap floating ones to fish them out with the slotted spoon onto the plate (tapping
   one still under water → "not yet"). Tap the sour cream jar, then the dill (vareniki: the sugar bowl).
   *(lucky run)* Tap dumplings on the plate to find the coin.

## Quality
`quality = clamp(1 − 0.06 · wrongs, 0.4, 1)` — wrongs = overlapping cuts.

## Replay variants (by `store.chore('pelmeni').timesDone` before the run)
- 0: classic pelmeni.
- 1: + lucky coin (banner "Новое! Счастливый пельмень с монеткой").
- 2+: pick pelmeni or cherry vareniki (+ coin). Saved state: `{ servedOn, kind, lucky }`.

## Test
`node scripts/e2e/pelmeni.mjs [--lang en] [--time 22:00]` — plays the chore twice (2nd run = lucky coin), then a
third run picking vareniki; screenshots `tests/shots/e2e/pelmeni-*.png`. `window.__pelmeni()` exposes the step,
sub-state and target coordinates.
