# Sledding (`sled`)

Yard chore, order 70, resets daily. A calm side-scrolling ride down a long snowy hill on a Soviet wooden sled
(red slats, bent steel runners, a rope), ending on the flat by a frozen pond in the village. No crashes, no failing.

## Controls
- **Tap**: hop. On a kicker ramp, a tap anywhere on the ramp *queues* the pop, which fires right at the lip
  with a boost (×1.25). A tap up to 0.12 s after leaving the lip still gets the full pop.
- **Hold in the air**: tuck & glide (gravity × 0.55 for up to 1.4 s per jump).
- **Keep holding after you land**: lean back and brake (snow spray), down to a gentle floor speed (125). Braking is disabled while a pop is queued.

## Route (`route.ts`, pure TS, seeded by `dayKey()`)
`y(x)` is sampled every 2 units. Grade = 0.26 ± a few sines (eased in on the hilltop, eased out to flat before the pond),
plus gaussian bumps and kickers (a 190-unit quadratic ramp that rises 52, then a 300-unit drop, so the lip is a kink).
Full route: 24 000 units, 7 kickers, about 52–57 s. `?sledFast=1`: 6 400 units, 3 kickers, about 20 s.

## Physics
Fixed step of 1/120 s; the game clock is the sum of capped frame deltas.
On the ground: `a = G·sinθ − μG·cosθ − Cd·v² (− brake)`, with v ≥ 170, so the sled never stalls.
The sled leaves the ground on its own when the snow falls away faster than a ballistic step (kicker lips, crests at speed).
In the air it is ballistic. On landing it keeps the tangential speed. An awkward landing (angle mismatch > 0.28 rad)
only triggers a wobble spring plus a soft thud. At the run-out it decelerates evenly to stop exactly at `stopX`.

## Stars
At build time a bot rides the route (hopping at every kicker and hop spot), and star arcs are placed on the high
part of its real jump curves:
- kicker arcs are ≥ 150 above the snow and can only be reached by popping;
- hop arcs are ≥ 118 above the snow;
- "trail" stars sit just above the snow.

Pick-up radius is 58 around the rider centre (44 above the runners).
**Quality** = collected / total. **Stars**: ≥ 0.75 gives ★★★, ≥ 0.4 gives ★★, otherwise ★ (riding past only the trail stars gives about 0.42).

## Art / perf
All art is canvas-baked once (`art.ts`).
- Parallax: 4 seamless white silhouette strips (village + church, forest, hamlets with sledders, near hill) are shown as
  TileSprites and tinted by `PALETTES[phase].layers`. Warm windows and ADD glows appear at dusk and night. The sky, moon,
  aurora and snow come from `addBackdrop({kind:'sky'})`.
- Slope: a pool of 4 canvas chunks (480 × 720) is redrawn only when a new chunk scrolls into view.
- Pooled particles (spray, puff, sparks) and 28 world-space flakes.
- Props are culled by x.

World content lives in one container moved by the camera, so the camera has no Graphics redraws and no shake.

## Test
- `node scripts/e2e/sled.mjs [--lang en] [--time 22:00] [--tag -night] [--full]` polls `window.__sled`
  (x, y, speed, airborne, braking, starsGot, starsTotal, done, nextKicker, nextKickerStart, len, stopX, gt, phase, H).
- `?sledAt=<x>` starts the ride part-way down, for screenshots.
