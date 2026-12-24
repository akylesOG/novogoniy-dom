# «Лесная почта» (ski)
Skijoring with a post bag: you swing on a rope behind Pelmen the dog and throw letters to whoever waits by the trail. One thumb:
drag sideways = lean, let go = glide, swipe up = hop / «go!», pull down = brake. `Scene.ts` has the file map and URL params.

- **Feel** lives in `rope.ts` alone (pure): `W2` pull of the rope, `PULL` strength of the edges, the two dampings (thumb down 2.7 / up 0.62),
  `LIMIT` where the rope goes stiff. A steady lean reaches ≈ 4.3 m, a free swing takes ≈ 2.7 s (≈ 30 m of trail, `PERIOD` in `route.ts`);
  leaning in time with the swing arrives at the wall at 9.5 m/s instead of 6, which is what launches you off the ravine's walls.
- **Content**: `data.ts` (chapters, gear prices, trust levels, quality), `route.ts` `piece()` (patterns and their weights per region).
  A new thing on the trail = a `Kind`, a painting in `art.ts` `props()`, one case in `ride.ts` `meet()`.
- **Picture**: `view.ts` projects (s, x, up) → screen. World depth = −s; bands of Mesh2D ground lie between the sprites, fog sheets on top of the bands.
  Mesh2D reads canvas textures bottom-up (v = 0 is the bottom row).
- **Never** draw a filtered kid SVG with a negative scale on a canvas (Chrome paints it black): use `mirrored()` in `folk.ts`.
- Baking is spread one painting per frame while the map draws the route; `__ski.bake` lists the milliseconds of every step (keep them under 300).
- Balance: `?skiGo=ridge:1&skiAuto=0.5&skiSpeed=2.5&skiSeed=11` rides with a late, sloppy pilot; read `__ski.run`. Aim: 2–4 falls in the grove, up to 8 on the ridge.
