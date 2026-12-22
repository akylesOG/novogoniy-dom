# Mandarins (`mandarins`) — kitchen, 🍊, order 12, daily, ~2.5–4 min

Steps (`window.__mandarinsStep`; details: `JSON.stringify(window.__mandarins)`):

1. **bag** — tap the net bag, the fruit rolls out.
2. **peel** ×2 — circle around the fruit (either direction). The skin is one live canvas (`mandarins.live`); the peeled spiral
   is erased from it. Speed over `CALM`·tough rad/s or jerks raise the tension; at 1 the peel tears. Lifting the finger is fine:
   grab again at the glow. No tears = the whole spiral is shown off, +0.03 quality. A mandarin with leaves is rare (1 in 4).
3. **segs** ×2 — pull 8 wedges outward, tap the white threads; a clean segment glows.
4. **cards → arrange | free** — pick a pattern card, drop segments on the ghosts (snap 74, accuracy from distance);
   free mode: drop anywhere on the dish, tap to turn, "Done" from 5 segments.
5. **taste** — blindfolded, 4 rounds: smell → sound → colour clues, 4 answers.
6. **radiator** — drag the peels to dry (+0.02); the cat sniffs and sneezes.

Quality = 0.35 peel + 0.35 plate + 0.3 nose + bonuses. Stars: ≥0.8 ★★★, ≥0.55 ★★.
Unlocks by `timesDone`: fruits orange 1, lemon 2, grapefruit 3, blood orange 4; patterns heart 1, tree 2, butterfly 3 (`art.ts`).
Saved state: `{ servedOn, leaf, spirals?, leaves?, nose?, plates? }` (older saves only have the first two).
URL params: `mandFast=1`, `mandSeed=…`, `mandDone=N`, `mandLeaf=0|1`, `mandFruit=<id>`.

Test: `node scripts/e2e/mandarins.mjs`
