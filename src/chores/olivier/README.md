# Olivier salad (`olivier`)

Kitchen chore, order 10, resets daily, par 120 s (`defaultStars(r, 120)`).
Hub: when done today the crystal bowl (`olivier.hub`, 70×50) sits at the center of `hubRect('olivier')`.

## Steps & gestures
1. **Peel** — potato, carrot, egg arrive on the board one by one. Skin = horizontal strips;
   swipe across the item: the strip nearest the finger fills up and curls off (`scrape` while rubbing, `peel` when it falls).
   Egg: first tap cracks the shell (`crunch`), then swipe the shell strips away. Tapping potato/carrot or swiping an
   uncracked egg → wobble + `wrong` + hint pulse. A swipe beside the item counts as a peeling miss.
2. **Dice** — potato, carrot, egg, pickle, doctor's sausage. Tap the board: knife chops (`chop`), the item loses a
   slice (crop) and cubes hop into a pile; gold sparkle for an even rhythm. Last slice → pile arcs into the enamel
   bowl (`drop`). Taps outside the board → knife wobble.
3. **Peas** — circle around the can lid (1.5 turns, `stir()`): a cut line grows (`scrape`), lid pops (`can-open`).
   Press and hold anywhere on the table (`hold()`): can tilts over the bowl, peas pour (`pour`). At 1.5 s pouring
   → `ding` + "Enough!"; after 2.3 s every third pea spills onto the oilcloth (and stays). Can empties at 3.6 s.
   Releasing early just tilts back ("a few more peas").
4. **Mayo** — press and move: the pack follows the finger, nozzle tip 26 units above it, piping mayo (`squish`)
   onto the mound. Done when 66 % of the mound is covered.
5. **Mix** — stir circles around the mound with the big spoon (`stir`); cubes swirl, mayo melts in, colors turn creamy
   over 3 turns (`chime` at the end).
6. **Serve** — tap the enamel bowl 3× : each tap a spoonful arcs into the crystal bowl. Then drag the parsley sprig
   onto the salad (miss → returns home + wobble). Sparkles, glints on the crystal, `complete()` with
   `{ servedOn: dayKey() }`.

## Quality (0..1)
```
qPeel = clamp(1 − 0.08·missedSwipes, 0.4, 1)
qDice = 0.55 + 0.45·avg(evenness)       evenness = clamp(1 − 1.5·stdev/mean of tap intervals, 0, 1) per item
qPeas = clamp(1 − 0.05·spilledPeas, 0.5, 1)
qMayo = clamp(0.4 + idealPathLen/actualPathLen, 0.5, 1)
qCare = clamp(1 − 0.05·wrongActions, 0.5, 1)
quality = 0.25·qPeel + 0.25·qDice + 0.2·qPeas + 0.2·qMayo + 0.1·qCare
```

## Test
`node scripts/e2e/olivier.mjs [--lang en] [--time 22:00]` — plays everything, screenshots
`tests/shots/e2e/olivier-*.png`, asserts the save and shows the hub. The scene exposes `window.__olivier()`
(step, sub-state, target coordinates) and `window.__olivierStep` for polling.
