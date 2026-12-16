# Sparklers & fireworks (`sparklers`)

Yard chore, order 80, resets daily. The scene is always the evening yard: `addBackdrop` outdoor with `phase: 'night'`,
calm weather, and an extra 30 % ink veil over the sky. It shows the house corner with a warm window and a garland, a
fence, firs with twinkling bulbs, and the kid at the bottom left. There's a box of 3 sparklers and a little table with
3 party poppers (хлопушки).

## Gestures
1. **Light**: tap the box (it glows when it's waiting). One sparkler rises into the red mitten, with `fire` + a sparkle.
2. **Draw**: drag anywhere in the draw zone (`rows.top+190 … H−250`). The sparkler's tip sits exactly under the finger.
   The tip leaves a pooled ribbon of additive glow dots that fades over 1.5 s, with a soft halo every 22 units.
   The sparkler burns for 20 s of game time no matter what (`?sparkFast=1` → 5 s, `?sparkFast=N` → N s).
   Crackling sparks come with `crackle` (rate-limited).
3. **Trace**: today's shapes appear one at a time as faint dots, in a seeded order. The year is always among the first
   three. Shapes: star, heart, snowflake, the coming year (`comingYear(now())`, e.g. 2027) and circle. Passing the tip
   within 34 units of a dot lights it gold (`sparkle`, rate-limited). At 86 % lit, the shape glows, the kid cheers, a
   name float-text appears, and the shape floats up to the top row as a small twinkling constellation. Then the next
   shape appears. Freeform drawing is always allowed. Coverage carries over between sparklers.
4. When a sparkler burns out, take the next one from the box. After the 3rd burns out, it's **fireworks**.
5. **Fireworks**: tap the sky. A rocket streaks up from behind the fence (`whoosh`) and bursts as a peony, willow,
   ring, heart or star (cycled, seeded per day), with a soft sky glow. The `firework` boom is delayed by distance
   (90 ms + 0.3 ms/unit). Hold a finger on the sky for a volley: one rocket every 0.32 s near the finger.
6. **Party poppers**: tap one and it pops, with confetti + `pop`/`paper`. All three re-arm 2.6 s after the last one.
7. After 8 launches, the **Done** pill appears and calls `complete()`.

**Quality** = `shapesDone / 3`, clamped. **Stars**: 3 shapes → ★★★, 2 → ★★, else ★.
Hub (`hubDraw`, today only): the 3 sticks in the hub's sparkler drift glow and drop a few tiny sparks.

## Perf
All particles come from fixed pools of Images on our own game clock (`fx.ts`): trail 420, halo 110, tip and rocket
sparks 160, bursts 460, confetti 150. Nothing is created per frame. Scenery is painted once into canvas textures.

## Test
`node scripts/e2e/sparklers.mjs [--lang en] [--time 21:00] [--tag -en]`. Use `window.__sparklers` (step,
sparklersLeft, burnT, burnTotal, lit, shapesDone, launches, poppersPopped, done, particles, box, poppers, zone,
`shape()` → strokes in game coords, `setBurn(sec)` → change the burn time for tests).
