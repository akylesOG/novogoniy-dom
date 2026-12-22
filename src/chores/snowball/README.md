# Snowball fight (`snowball`)

Yard chore, order 50, resets daily. A friendly target-throwing round from behind the kid's snow-brick fort.
There's no losing and no damage. Targets giggle, flap off or clank away.

## Gestures
1. **Scoop**: touch the snow pile (anywhere in the bottom band, from `fortTop − 230` down). The first touch
   packs a ball right away (crunch + puff), so a single press-and-pull also works.
2. **Pull back & release**: drag DOWN from where you pressed. The ball follows the finger like a slingshot pouch.
   A dotted arc and a ring show where it will land, and the ring turns gold over a live target. If you pull less
   than 26 units, the throw is cancelled and the ball settles back.
   - `p = clamp((pullDown − 26) / (maxPull − 26), 0, 1)` with `maxPull = min(210, H − 30 − pressY)`
   - `aimY = lerp(groundY(Z=1.22), fenceTop − 150, p)`: a stronger pull lands farther up the yard (aims above the fence fly over).
   - `aimX = clamp(360 − dx · 1.9, 24, 696)`: pulling left aims right, like a real slingshot.
3. The ball flies a parabola toward the aim point and shrinks with depth (`scale = 1 / lerp(1, Z, t)`).
   When it lands, the game checks the target boxes, nearest first. A miss leaves a fading splat on the surface it hit:
   the ground (flattened), a fence, the shed, the lamp or the drift.

## Yard (pseudo-3D, `geom.ts`)
`groundY(Z) = 0.3H + (0.7H − 120)/Z`, and sprite sizes depend only on Z, so all art is baked once.
Lanes: neighbour board fence Z 2.5 (kids peek over it, crows sit on top), shed Z 2.05 (5 icicles, crows on the roof),
lamp Z 2.2, garden picket Z 1.75 (cans and buckets on 4 posts), near drift Z 1.35 (snowman decoy rises from behind it), fort Z 1.

## Round
20 snowballs, with no timer. A director runs every 350 ms of game time, with a gentle ramp: 1 → 3 pop-up targets at once,
and stays get shorter (kids 3.8 → 2.4 s). Placement and spawns are seeded by `dayKey()`. Cans always stay at 2–3,
and icicles stay until they're knocked down. Kids sometimes throw back a harmless puff that lands short of the fort.
All timing uses game time, i.e. the sum of frame deltas, which is the same clock as tweens and timers.

**Quality** = `clamp(hits / (throws · 0.55), 0, 1)`. **Stars**: ≥ 0.75 gives ★★★ (9+ hits of 20), ≥ 0.4 gives ★★ (5–8), otherwise ★.

**Hub**: on the day it's done, three soft splats appear on the front fence pickets below the fort, until the daily reset.
There is one SVG per phase (`hub.ts`), because the hub doesn't tint decorations.

## Test
`node scripts/e2e/snowball.mjs [--lang en] [--time 22:00] [--tag -night]` uses
`window.__snowball.info()` (state, throws, hits, packed, flying, targets with screen boxes and timeLeft) and
`window.__snowball.pullFor(x, y)`, which returns the press and release points (game units) that aim at (x, y).

## Modes (`modes.ts`, `menu.ts`, `modeArt.ts`)
A picker opens first: «Обычная» (the round above, unchanged), «Уровни» (15 levels, 0–3 ❄ each, the next one unlocks once the previous is cleared on any difficulty)
and «Бесконечная» (waves, 3 ♥, ×1–×5 combo multiplier, power-ups: giant ball / triple shot / slow-mo / hot tea). «Легко / Нормально / Сложно» scales pop-up windows,
hitbox padding, sled/crow speed and wind. Progress is stored in `state.sb` (`lv[diff][i]`, `best[diff]`). Stars: leaving a mode session calls `complete()` once
with the best quality of that visit (level: 0.45/0.62/0.8 per ❄, levels 1–2 cap ★★; endless: score / 1200 normal; «Легко» caps ★★), so the daily core rules still apply.
Test: `?sbFast=1` (level goal ≤ 2, endless 1 ♥ and a 2-miss streak); `__snowball.info().ui` lists button positions, `start(mode, level?)`, `power(name)`.
