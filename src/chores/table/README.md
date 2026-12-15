# Festive table (`table`) — kitchen, 🍽, order 13, daily, par 90 s

Gentle 3/4 view of the table on a white embroidered tablecloth (static art baked to one texture).
Steps (`window.__tableStep`, details in `window.__table`):

1. **place** — items arrive on the tray in batches: plates+napkins → forks+glasses → candles, mandarin bowl,
   champagne → dishes cooked today. Drag each onto a matching soft outline (snap within ~110·k, squash + clink/thud).
   Wrong spot on the cloth = wobble + misdrop.
2. Dishes: olivier bowl / shuba platter / mandarin plate appear only if `store.isDoneToday('olivier'|'shuba'|'mandarins')`;
   otherwise a dashed outline with "приготовь …" stays — the table is completable without them.
3. **candles** — tap each candle: flame + ADD glow, flickering.
4. **pour** — press and hold a glass: the bottle tilts over it, champagne rises (0.42/s) with a foam head (~0.2).
   Release with level ≥ 0.5 → done. If level + foam reaches the rim → foam spill stays on the cloth (small quality loss).
   Releasing too early just says "ещё чуть-чуть" — hold again.
5. **final** — lights dim, candles glow, `magic` + sparkles → complete.

Quality = 0.5·(1 − 0.06·misdrops, ≥ 0.5) + 0.4·pour (1 per glass, 0.55 if spilled) + 0.1·dishes/3.
Result state: `{ servedOn, dishes: [...] }`. Hub: `table.hub` tablecloth + candles over the kitchen table.

Test: `node scripts/e2e/table.mjs` (run 1 no dishes, run 2 seeded save with all three dishes).
