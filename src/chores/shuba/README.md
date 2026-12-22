# shuba — Herring under a fur coat (селёдка под шубой)

Kitchen chore, order 11, resets daily, ~3 min. Stars depend only on the result: quality ≥ 0.82 → 3, ≥ 0.58 → 2, else 1.

## Steps (`__shubaStep`)
1. `recipe` card (plus Grandma's request on replays).
2. `grate:*`: slide the vegetable up and down the box grater; only real travel along the blades counts. Leaving the side of the
   grater, or rushing with the last small piece → "careful, fingers!" and the stroke does not count.
3. `chop:*`: herring, onion (6 taps each).
4. `layers`: herring, onion, potato, mayo, carrot, mayo, egg, mayo, beet, mayo. A wrong bowl is refused once ("check the card");
   dropping it again puts it in anyway (≈ on the card). Each vegetable lands as a lump: push it flat with the spoon, evenness meter,
   auto-done at 92 %, "Good enough" from 55 %. Mayo is thin where the bottle missed.
5. `smooth`, `yolk`, `dill`, (`ruby`), `snow`, `cut`.
6. `reveal`: the cross-section is drawn from the layers really built (order, hills, thin mayo), labels, Grandma's verdict → `done`.

Quality = 0.4 order (−0.22 per mistake, −0.03 per refused pick) + 0.3 evenness + 0.2 mayo + 0.1 fingers.
Variants by `timesDone`: classic, then ruby (pomegranate) → apple (extra layer) → tree (draw a tree) → …

## Test
`node scripts/e2e/shuba.mjs [--lang en] [--var ruby|apple|tree]`. URL: `shubaFast=1`, `shubaVar=<variant>`,
`shuba=chop|layers|finish|mess` (jumps; `mess` = a clumsy build). Hooks: `window.__shubaStep`, `window.__shubaInfo()`.
