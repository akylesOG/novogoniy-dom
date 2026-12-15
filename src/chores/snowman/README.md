# Snowman (`snowman`)

Yard chore, order 40, `resets: 'daily'`, par 120 s (`defaultStars(r, 120)`). You can't fail.

## Scene
An outdoor yard (`addBackdrop` outdoor, horizon 1, real-time phase + snowfall). It has the corner of the log house with
a carved window (warm panes + glow at dusk and night), a picket fence, a birch, firs and a rowan bush. A wide snowy field
sits in front. A Soviet sled with colored slats at the bottom holds the dress items. The kid stands by the house and
cheers. Static art is painted once into canvas textures (`scenery.ts`, `art.ts`). Exterior art is tinted with
`EXTERIOR_TINT[phase]` and the field with the hub's `groundTint(phase)`.

## Gestures
1. **Roll** (`roll0..2`). Put your finger on the snowball (grab radius r + 70) and drag. The ball follows 1:1 and
   rotates with distance. It grows: r² += 7 · distance, capped per ball. A RenderTexture trail is stamped every 0.2·r
   with a soft ellipse brush, tinted darker. Soft `snowstep`/`crunch` play at most every 110 ms and get deeper as the
   ball grows. A translucent ring shows the target size band, and it turns gold with a `ding` once the ball is big
   enough. Releasing a ball that's too small gives the hint "roll a little more". Bands (radius): big 95–115 (cap 124),
   medium 66–82 (cap 90), small 46–56 (cap 61). So big > medium > small always holds. Each new ball starts at r = 24
   at a spot seeded by the day. The big ball is the base. If it's released too close to an edge, or too high for the
   snowman to fit under the hint line, it gently rolls into a roomy spot.
2. **Stack** (`stack1`, `stack2`). Drag the medium ball onto the big one, then the small ball onto the medium one. A
   glow marks the landing spot. The landing is magnetic: x offset = 0.45 · drop offset, clamped to ±0.18 r, then
   `thud` + squash + puff. A drop far away rolls the ball back home with a wobble. Grabbing the small ball first
   wobbles it and shows the hint "middle one first".
3. **Dress**. Drag items from the sled. Picking one up lifts it above the finger and scales it to the snowman's size.
   - carrot nose: on the face, within 0.42 rs of the head centre. It points to the side it was dropped on.
   - coal (unlimited from the enamel bowl, max 16): stays where it lands on any ball. On the head above centre it's an
     eye, below centre it's part of the smile. On the body it's a button.
   - twig arms ×2: go into the side of the middle ball you drop them on. Drop higher and the arm is raised more.
   - bucket (ведро): on top of the head, tilted by how far off-centre you drop it.
   - knitted scarf: at the neck, with the tail on the side you drop it on.
   - mitten (extra): on the nearest twig-arm tip. It comes back to the sled when that arm moves.
   - broom (extra): stands in the snow beside the big ball, leaning in.

   You can pick up and move placed items. An item dropped where it doesn't fit floats back to the sled (coal falls back
   into the bowl) and the hint says where it goes. Patting the snowman makes it wiggle.
4. **Done**. The ✓ pill appears top-right once there's a nose, 2 eyes and a hat. Tapping it makes the kid cheer and
   the snowman wobble and hop, with sparkles + `magic`/`bell`. Then `complete({quality}, state)`.

**Revisit (same day):** the saved snowman is rebuilt with its items, under the hint "already built today". You can
still tweak it. Done saves via `setChoreState` and returns to the hub with no stars.

## Quality (geom.ts)
```
proportion = mean(ball in its band ×3, rm/rb ∈ 0.62–0.82, rs/rm ∈ 0.6–0.8)      (soft falloff outside)
alignment  = 1 − (|offM|/rb + |offS|/rm) / 0.3
dress      = 0.5·face(nose, 2 eyes, hat) + 0.5·min(1, extras/4)
             extras ∈ {smile ≥3 coals, buttons ≥2, an arm, scarf, mitten, broom}
quality    = 0.35·proportion + 0.25·alignment + 0.4·dress
```

## Save — `save.chores.snowman.state` (`SnowmanState`)
`{ v:1, day, r:[rb,rm,rs], off:[offM,offS], rot:[3 body rotations], x, yb (base y / H), items:[{k,x,y,a,f,h?,on?}] }`.
Item coordinates are figure-local game units: the origin is the base of the big ball, and y points up as negative.
`h` = host ball for coal (0 big, 1 medium, 2 head). `on` = index (in `items`) of the arm a mitten sits on.
The hub (`hub.ts` hubPreload/hubDraw) rebuilds the same figure scaled to ~124 units tall on the drift at
`hubRect('snowman')`, but only while `isDoneToday('snowman')`. All art is procedural, so nothing has to load.

## Test
`window.__snowman()` returns step, ball/band, balls, sizes, off, fig anchors, items, placed, tips, bowl, done, parts, quality.
`node scripts/e2e/snowman.mjs` plays the whole chore, then the hub at 12:00 and 22:00, then a revisit.
