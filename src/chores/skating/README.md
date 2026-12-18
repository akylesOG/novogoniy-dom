# Skating on the pond (`skating`)

Village-map place chore: `room: 'pond'`, order 110, icon ⛸️, resets daily. Opened from the map's «Пруд» place
(not shown in the hub). The ← / Continue buttons return to the **map** (ChoreScene.exitToHub sends place chores there,
with `{ at: 'pond' }` so the kid stands by the pond). No failing, ~1–2 min.

## Controls
- **Hold a finger on the ice**: the kid pushes off and curves towards the finger (heading turns at ≤ 2.4 rad/s,
  faster when slow; speed eases off as the kid nears the finger so hoops are easy to hit).
- **Let go**: glides on with low friction (`e^(-0.32·t)`), leaving scratches in the ice.
- **Double-tap** (two downs < 340 ms apart, wall-clock event time): a twirl with sparkles (speed × 0.55).
- The snowy bank is a soft wall: the kid bounces back with a puff and a crunch.

## Goals (seeded by `dayKey()` + replay count)
- **Hoops** along a figure (circle / figure-8 / heart / snowflake) in order. Only the next hoop is bright; the next
  one is half-visible; a dotted guide shows the whole figure, which flashes gold when done. After the figure a
  «Хватит кататься» pill lets you finish any time.
- **Stars** round the rink (7), or **lanterns** on the bank (6, night), or **puck goals** (3, hockey). Pushes roughly toward the net are bent into the mouth, and a slow puck near the mouth is pulled in.
- **Twirl** once (from the 2nd play on).
- Ends when every goal is done, on «Хватит кататься», or at a calm time cap (150 s game time).
- Quality = weighted progress (hoops 0.45 · stars/lanterns/puck 0.35 · twirl 0.2; first play 0.55/0.45).
  ★★★ ≥ 0.9, ★★ ≥ 0.55, else ★.

## Deeper on replay (`store.chore('skating').timesDone`)
| plays before | variant | figure | new |
|---|---|---|---|
| 0 | first: hoops + stars | circle | — |
| 1 | eight: + twirl | figure-8 | «Новое! Восьмёрка и вращение» |
| 2 | pair: a friend joins when you skate up; you hold hands (pair twirl), wider hoops | heart | «Новое! Катание парой» |
| 3 | night: evening rink, light 6 lanterns | snowflake | «Новое! Вечерний каток с фонариками» |
| 4 | hockey: push the puck into the goal ×3 | seeded | «Новое! Хоккей с шайбой» |
| 5+ | any of eight / pair / night / hockey, seeded by day | any, seeded | — |

## Art / perf
`art.ts` bakes one 720 × (H − 0.2H) scene texture at 1× (far bank with firs, a log izba, fences, string-light poles;
the ice with a soft gradient, reflections and old scribbles; the near bank with a bench, thermos, lantern, skate sign),
plus small sprites (hoop, lantern, puck, net). Scratches: one DynamicTexture over the ice, stamped with the shared
`dot` (2 blade marks every ~5 units), flushed once per frame. The kid is the shared paper-doll kid (`createKid`)
with skate blades added; villagers and the pair friend are kids with other outfits. Physics: fixed 1/120 s steps on
an own game clock (sum of capped frame deltas). The `update` listener is removed on shutdown.

## Test
- `node scripts/e2e/skating.mjs [--variant first|eight|pair|night|hockey] [--lang en] [--time 22:00] [--full]`
  polls `window.__skating` (state, variant, figure, x/y/speed, nextRing, stars, lanterns, puck/net, friend, spins,
  quality, gt…), steers with a held pointer, double-taps for the twirl, then Continue → map.
- URL params: `?skateFast=1` (6 hoops, 3 stars, 1 puck goal, 80 s cap), `?skateVariant=<v>`, `?skateRun=<n>`
  (pretend n previous plays). `window.__skating.finishNow()` ends the session (tests).
