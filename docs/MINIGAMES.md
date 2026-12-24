# What a minigame here must be

Player feedback, in order of weight:
- Loves things that feel unique and tactile (the old radio is a favourite). Wants "a really cool game experience".
- Disliked chores that are "way too simple" or finished in one play. Wants progress between runs.
- Found alternating timed tapping "really uncomfortable": no rapid tapping, no timing rings, no minutes of one gesture.
- Every game must be unlike the others here. Already used: top-down sled steering, aimed throwing, tension reeling, stealth and tracking, sawing
  in turns, a burning-fire simulation, swinging on a rope, a forest that changes outside the light, brushing / chiselling ice, icing cookies, sorting
  tableware, knocking for treasure, figure skating.

So: one original core action that is a pleasure with no goals at all, playable with one relaxed thumb. Prototype and tune only that first (weight,
timing, animation, sound, screen response, vibration through a guarded `navigator.vibrate`), then build around it: tension, decisions with consequences,
surprises that differ between plays, a few rare moments, humour, something to collect or unlock. More steps is not depth. First fun within 20 seconds,
taught by doing, very short texts. Mistakes are funny or interesting, never punishing. A run is 2–4 minutes with reasons to play at least ten.

## Rules
- Structure: `src/chores/<id>/index.ts` exports the ChoreDef; Scene extends ChoreScene (`src/core/ChoreScene.ts`). Good models: `src/chores/campfire`, `src/chores/ski`.
- Stars depend on quality only and are paid through `complete()` once per visit. `hubBadge` shows progress. Saved state must load when fields are missing.
- Opening a chore that has modes, levels or a map always lands on that choice; results return there; ← steps back one screen at a time.
- ru + en in `i18n.ts`, typographic quotes («» “”), no space before ! or ? (`tests/unit/i18n.test.ts`). Russian comes first and should sound alive.
- Touch: single pointer; targets for thumbs (≥ 88 units); the finger must not hide what matters; respect the ← pill, safe areas and short screens. A finger held
  down through a transition must keep working afterwards.
- Weak phones: textures baked once in canvases (do NOT pass `willReadFrequently` for paint canvases), prefixed with the chore id, freed on exit; pooled objects; nothing created
  per frame; decorative effects bound to `src/core/quality.ts` levels; check `?quality=2`; no freeze over 300 ms while loading (spread the baking).
- Containers under the camera filter need NORMAL blend mode (`applyCinematicLook` handles those made before and after it).
- Melodies must be original or long in the public domain. No characters, names or looks taken from films, books or games.
- Test hook `window.__<id>`, fast and deterministic URL params, `scripts/e2e/<id>.mjs` playing with real mouse input to the result card and back to the lobby.
- Edit only your own `src/chores/<id>/**` and e2e script. Work around kit bugs locally and report them. No git commands; the parent commits.
- Verify: the test browser runs on the GPU at 60 fps. Play your game at real speed, study frame sequences of the key moments, tune from that. Then `npm run typecheck`, `npx vitest run`, your e2e.
