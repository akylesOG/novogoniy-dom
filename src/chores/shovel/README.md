# Yard work (`shovel`)

Yard chore, order 30, resets daily, about 2–4 minutes. The hub draws the path from `store.isDoneToday('shovel')`.
Saved state: `{ day, clearedPct, bonusStar, finds?, slides? }` (older saves lack the last two).

## Flow
1. **Clear** the paths from the porch to the gate (wide), woodshed, well and dog house (narrow), and sweep the steps.
   The chips at the top show each goal's ring; the last chip is the height of the hill.
   - *Push*: drag; the shovel follows the finger's trail and lags more as the load grows. A full blade stops clearing.
   - *Throw*: flick (> 0.42 px/ms). A pile within ~30° and in range catches it. A hard fling (> 1.2) elsewhere lands along the flick, and
     snow landing on a path is back. A tap on a pile also throws.
   - *Tools*: wide pusher, small scoop, broom (steps + thin dustings), sand bucket. On a narrow path the pusher
     bites into the snowbanks and fills up twice as fast.
   - *Ice* appears under the snow: sprinkle sand, or the next stroke over it slips (wobble, half the load spills).
   - *Storm*: constant dusting plus gusts. A finished goal never un-finishes, but the snow counts for tidiness.
   - *Dog* follows, now and then digs snow back onto a path; tap it to pet it (it behaves for 30 s).
   - *Finds*: mitten, nesting doll, newspaper, sometimes a star (`+1 ★`, once per day). *Grandpa's tea* after two goals:
     lighter shovel and 10 s of calm.
2. **Merge** all piles into the hill (the dog helps if snow is short) → **pat** six bumps → **pour** down the lane → **ride**.

`quality = 0.1 + 0.35 tidy + 0.2 throws on piles + 0.15 hill + 0.1 no slips + 0.1 finds` (≥ 0.8 ★★★, ≥ 0.55 ★★).
Replays (`timesDone`): layout = `timesDone % 4`, longer and more frequent gusts, more ice, a busier dog.

## Tech
`geometry.ts` layouts, `grid.ts` CPU snow grid (progress counters, no GPU read-back), `yard.ts`/`art.ts` art baked once,
`Scene.ts` gameplay. Snow = 2 RenderTextures (surface + shaded cut wall); stamps are queued and flushed once per frame.

## Test
`node scripts/e2e/shovel.mjs [--run 2] [--lang en] [--full] [--tag -x]`. URL params: `shovelFast=1`, `shovelRun=N` (replay level),
`shovelAt=hill`. Hook: `window.__shovel()`.
