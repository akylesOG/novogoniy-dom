# Tree decorating (`tree`)

Tree-room chore, order 20, `resets: 'never'` (the decorated tree persists), par 150 s (`defaultStars(r, 150)`).
Decorating sandbox with a gentle goal. You can't fail, and progress is saved continuously to `save.tree`.

## Scene
Evening tree room close-up: wallpaper, a window with the real-time sky and falling snow, a wall shelf with toppers,
a round wall socket, a wooden floor and a rug. The fir has 5 rounded tiers with needle strokes. It stands in a bucket
wrapped in red cloth with cotton "snow" (вата). The electric garland is already on the tree, unlit.
An open cardboard ornament box sits at the bottom. The tree, room and box are painted once into canvas textures (`art.ts`).

## Gestures
1. **Ornaments.** Drag an ornament from the box (`makeDraggable`, lift 50). A glow marks the nearest free branch tip
   within 135 × scale. On release it snaps there (`clink` + sparkle). Hanging ornaments sit on a thread and sway
   (`juice.sway`, random phase). Clip ornaments stand on the branch. Dropping it off the tree sends it back to its box
   slot (`paper`). You can drag a hung ornament to another branch, or drag it off the tree to return it.
   Each slot holds a few copies (balls ×4, others ×2) and shows a ×N badge. With more than 10 kinds the box gets ‹ › page pills.
2. **Tinsel and beads.** Tap the tinsel bundle or the bead coil in the right compartment to pick up the tool, and tap
   it again to put it down. Draw across the tree (`drawPath`). The path is smoothed, draped (sag ≈ 7 % of its length)
   and drawn only where it lies on the needles. You can have up to 4 of each. The ↶ pill removes the last strand of the
   current tool. Hung ornaments can't be dragged while a tool is active.
3. **Topper.** Drag a topper from the shelf to the tip. It snaps within 140 (`bell` + `sparkle`), and the old topper goes back to the shelf.
4. **Lights.** Tap the plug: it goes into the socket (`switch`, then `magic`). The bulbs light up in a chase with a
   twinkle, and the room dims a little. Tap again to unplug.
5. **Done.** The ✓ Done pill appears when 6+ ornaments, a topper and the lights are all on the tree, and either
   something changed this visit or the chore was never completed. You can keep decorating after it appears.
   ↺ Redecorate asks "Clear it all?" and clears everything on a second tap within 3 s.

The hints follow this order: ornaments (n of 6) → tinsel → garland → topper → lights → ready.

## Quality
```
variety = min(1, distinct ornament kinds / 6)
spread  = 0.6·min(1, tiers used / 4) + 0.4·(1 − |left − right| / (left + right))
strands = 0.5·(any tinsel) + 0.5·(any bead garland)
quality = 0.4·variety + 0.35·spread + 0.25·strands
```

## Save (`save.tree`) coordinates
Points are normalized to the close-up tree box (geom.ts). `x`: 0 = left edge of the widest tier, 0.5 = trunk axis,
1 = right edge. `y`: 0 = the tip, 1 = the lowest branch tips. Ornaments store the branch point they hang from (the
hook, or the clip for clip-on ornaments). Tinsel and garland store the draped centre line before it is clipped to the
silhouette. `topper` is an item id or null.

## Hub
`hubPreload` loads small (×0.45) copies of the saved ornament and topper textures as `tree.hub.*`.
`hubDraw` maps the points onto the plain hub fir (`toHub`, shape-aware against `HUB_FIR`; keep it in sync with
`drawTree` in src/scenes/hub/house.ts). It draws ~13-unit ornaments, the strands as one canvas texture, the topper on
the shoot and, if the lights are on, colored dots with glows driven by one tween. Depths are D.tree + 1…4.

## Items
The free set (`items.ts`): `orn.ball_red|ball_gold|ball_blue|icicle|pinecone|bird|cosmonaut|corn|bell` and the
`topper.redstar` topper. Shop items are in src/shop/items/ornaments.ts.

## Test
`node scripts/e2e/tree.mjs [--lang en] [--time 22:00]`. The scene exposes `window.__tree()` (slots, anchors, tools,
toppers, tip, plug, pills, quality) and `window.__treeStep`.
