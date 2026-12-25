# «Воздушный шар» (id `balloon`, room `mountain`)
One verb: **hold = fire**. Everything answers to fire or to its absence; the wind of each height does the steering.

- `data.ts` ring world (7200 × 4300, x wraps), eight huts, rocks (the same outlines are carved and stop the balloon), forecast by day, post, save. `sim.ts` the flight, pure numbers. `pilot.ts` autopilot for tests.
- `world.ts` carves the ring once in tiles, moves things to the nearest copy, `shine()` = firelight on stone (cells with corner tints). `rig.ts` one balloon. `flight.ts` a flight. `screens.ts` planet map, workshop, logbook, result.
- Fire: lifts · lights summit lanterns · wakes parade balloons · scares the shy cloud. No fire: the cloud comes closer, the balloon sinks. The cord (right) lets warm air out.
- Presents: lower the parcel on its rope into the hands, or land. Landing anywhere refills the gas. Empty gas is never a loss.
- Save: `Save` + `mountain: { look, huts }`, written during the flight; stars for the best flight of the visit are paid on leaving the map.
- URL: `blGo=0,1` `blAt=x,y` `blSeed` `blAll=n` `blParade=1` `blFront=sec` `blRider=hut` `blCloud=1` `blSpeed`. Hook `window.__balloon`.
- Tests: `node scripts/e2e/balloon.mjs [--quick|--late|--short|--low]`, `node scripts/e2e/balloon-sim.mjs [seeds]` (reachability, slow).
