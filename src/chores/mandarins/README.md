# Mandarins (`mandarins`) — kitchen, 🍊, order 12, daily, par 60 s

Close-up kitchen (`addKitchen`). Steps (`window.__mandarinsStep`, details in `window.__mandarins`):

1. **bag** — tap the red net bag (авоська): it tips, 5 mandarins arc out, roll and settle in a row.
2. **peel** ×5 — each mandarin hops to the middle as a top view: 5 peel petals around the stem.
   Press a petal and pull it **outward** (radial pull ≥ 78 units): it flips to its white pith side while lifting,
   then pops off (`peel` + citrus-mist puff) onto the right saucer. Pulling **sideways** (> 85 units, more sideways
   than outward) tears off a small bit (counted as a tear). Mandarin #3 has a leaf — tap it for a bonus garnish.
3. **split** ×5 — drag horizontally across the peeled fruit (either/both directions, spread ≥ 150 or one-way ≥ 130):
   the halves part, 8 segments fan out in a ring, then hop onto the left saucer.
4. **arrange** — a Gzhel plate slides in with 8 ghost segments (star/flower). Drag the 8 segments from the row onto
   ghosts (snap within 95 units; neatness from drop distance). Leaf (if picked) lands in the centre.
5. **radiator** — drag the peel saucer onto the cast-iron radiator: peels spread on it, warm citrus scent rises, `magic`.

Quality = 0.5·peel + 0.5·arrange (+0.05 leaf), peel = 1 − 0.12·tears, arrange = mean neatness − 0.04·misdrops.
Result state: `{ servedOn, leaf }`. Hub: `mandarins.hub` heap in the enamel bowl on the shelf.

Test: `node scripts/e2e/mandarins.mjs`
