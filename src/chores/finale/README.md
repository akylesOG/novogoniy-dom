# Midnight finale (`finale`)

Order 90, room `outside` (the hub places the hotspot at `hubRect('finale')`), icon 🥂, resets daily.
The Russian tradition: during the 12 chimes write a wish, burn it, drop the ash into the glass, drink before the last chime.

## Modes (`timing.ts`, pure)
- **rehearsal** (any normal time): countdown runs on scene time accumulated in `update()` (dt capped at 100 ms),
  preroll 3 s + 11 × 2.8 s. The TV clock time-lapses 23:59:50 → 00:00:00 over the countdown. A «репетиция» badge shows top-right.
- **live** (Dec 31 23:55–23:59:59, `isMidnightWindow()` via `now()`, debug-aware): chime k rings at
  `midnight − (12 − k) · 3 s` of the REAL clock (chime 1 at 23:59:27, chime 12 at 00:00:00). Opened early → cozy idle
  (clock ticking on the TV, snow, kid); soft ticks in the last 10 s before chime 1. Opened mid-chimes → silent catch-up.
- **after** (Jan 1 00:00–00:10): straight to the fireworks view (quality 0.8 → 2 ★).
- `?finaleFast=1` (dev server or `?debug=1` only): 1.2 s interval, 0.6 s preroll.

## Steps & gestures
0. Intro hint + «Всё готово — начинаем!» pill (also unlocks audio).
1. **Write** (from chime 1): draw on the notebook page (`drawPath`); the pencil follows the finger. ≥ 110 units of ink →
   the page folds 0.9 s after the last stroke. Or tap one of 3 ready wishes (accessibility).
2. **Burn**: drag the folded note to the candle flame (`makeDraggable`, drop within 130 units) → it chars and shrinks
   with fire/ember/smoke particles (`fire`, `crackle`, `paper`), ash falls onto the candle saucer.
3. **Drop**: drag the ash into the glass → arcs in, fizz burst (`clink`, `pour`, `sparkle`).
4. **Drink**: hold the glass (`hold`, cumulative 1.8 s): it tilts and drains (`gulp`). Release = keeps progress.
5. Chime 12 → «С Новым годом!», kid cheers, small fireworks in the window, music `finale`, fade to the sky view.
   Late? A soft line («желание всё равно сбудется»), the step hint comes back, finish at leisure.
6. **Fireworks**: tap the sky to launch rockets (+ auto bursts), «Дальше» → `complete({ quality })`.

Stars: quality 1 (done before chime 12) → 3, 0.8 (≤ 6 s late) → 2, else 0.45 → 1.

## Hub
`src/scenes/hub/ext/countdown.ts`: Dec 31 from 18:00 a pill «До Нового года: h:mm:ss» above the finale hotspot;
23:55–00:00 pulsing gold glow + «Скорее! Куранты!»; 00:00–00:10 glow + «С Новым годом!». Otherwise nothing.

## Test
`node scripts/e2e/finale.mjs [--lang en] [--skip-live]` → `tests/shots/e2e/finale-*.png`. `window.__finale` exposes
step, chime, mode, done, view, quality, msToChime12, msToChime1, msToMidnight, clock and `targets()`.
