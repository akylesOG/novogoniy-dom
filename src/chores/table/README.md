# Festive table (`table`) — kitchen, 🍽, order 13, daily

Set the family table for 6 → 7 → 8 guests before the doorbell. Files: `Scene.ts` (flow), `guests.ts` (guests, wishes, dish rules; no Phaser),
`art.ts` (all canvas-baked art), `i18n.ts`. Steps (`window.__tableStep`, details: `JSON.stringify(window.__table)`):

1. **extend** pull the table edge down. **chairs**: high chair → little sister, armchair → eldest, stool → the free place.
2. **seats** tap a place → **place**: drag tableware by etiquette (fork left, knife right, blade to the plate: tap to turn, glass top right …).
   Wrong spot = wobble + hint + outline (a slip). Outlines also show on the very first place and after holding a piece for 1.5 s.
   Wishes (♡ → ♥): big spoon, glasses, ducky cup, crystal, straw, ice, chopsticks, small plate, napkin shape, left-handed mirror (⇄).
   Drop an alternative on a filled spot to swap. Then **fold**: fan (→←→), hat (↑→←) or roll (↑).
3. **dishes** nine dishes on ten spots: balance (level gauge), "closer to me" wishes, fish out of the cat's reach.
   Olivier, shuba, pelmeni, mandarins, pryaniki are the real ones if cooked today (saved cookies / vareniki too), else shop-bought in foil.
4. **candles**, **pour** (hold, let go at the gold line), then **arrive**: the bell rings and every guest reacts.

Clock: 230 s + 30 s per extra guest. Running out only rings the bell early; the player finishes calmly.
Quality = .42 happy guests + .20 etiquette + .13 on time (fades over 90 s) + .12 balance + .08 cat + .05 toast. ≥ .82 ★★★, ≥ .58 ★★.
Runs 0–2 have fixed guest lists; later runs are seeded shuffles with alternative wishes.
State: `{ servedOn, dishes, guests, happy, seats }` (older `{ servedOn, dishes }` is fine).
URL: `tableRun=N`, `tableTime=seconds`, `tableFast=1`. Test: `node scripts/e2e/table.mjs`.
