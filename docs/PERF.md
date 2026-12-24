# Performance & PWA notes

Measured with `node scripts/perf.mjs` (production build served like GitHub Pages under `/novogoniy-dom/`, Chromium,
iPhone 15 viewport 393×852 @ DPR 3, CPU throttled ×4, "Slow 4G" = 150 ms RTT / 1.6 Mbps for load timing).
Headless WebGL is software-rendered (SwiftShader) on a busy shared machine, so **frame times are only good for
relative comparisons** (they are ~10–50× slower than an iPhone). Load timings are medians of 3 runs; baseline and
"after" were run back-to-back, twice, in the same session.

```
node scripts/perf.mjs                       # everything (≈ 10–15 min here)
node scripts/perf.mjs --only sizes,load     # bundle + cold-load only
node scripts/perf.mjs --only leak,offline,update --no-build
node scripts/perf.mjs --scenes hub,chore:sled --secs 5 --json out.json
```

## Baseline → after (2026-12-16)

| | Baseline | After |
|---|---|---|
| Build output | 2990 KB raw, 1433 KB on the wire, 157 files | 2160 KB raw, 805 KB on the wire, 112 files |
| JS | 1 chunk 2064 KB / 594 KB gz | `phaser` 1241 KB / 324 KB gz (long-lived) + game 557 KB / 194 KB gz |
| Fonts emitted / precached | 60 files (all subsets, woff + woff2), 689 KB | 12 woff2 (cyrillic + latin only), 138 KB |
| Service-worker precache | 157 entries / 3067 KB | 112 entries / 2240 KB |
| Cold load → first Start frame (Slow 4G, CPU ×4) | 9106 / 8787 ms | 7814 / 8049 ms (**≈ −1 s**) |
| Cold load → first Hub frame (`?scene=hub`) | 10099 / 10208 ms | 9368 / 8409 ms (**≈ −1.2 s**) |
| DOMContentLoaded | ≈ 5.1 s | ≈ 4.3 s |
| Textures after visiting every chore (and again) | 295 textures / **168 MB** | 85 textures / **36 MB** (= hub alone) |
| Per-frame listeners on a chore after 2 visits | sled/tree/table/sparklers 2, snowball up to 6 (stacking) | 0 (removed on exit) |
| Offline (SW, go offline, reload → Start, Hub, olivier, sled) | OK | OK, 0 failed requests, all 6 font faces loaded |
| New deploy picked up on next launch | autoUpdate: reload whenever found (could hit mid-chore) | applied on the title screen ≈ 7 s after relaunch, or when backgrounded |

Per scene (after; CPU ×4, SwiftShader — relative only). `ready` = navigation → `markSceneReady` (includes texture baking).

| scene | ready ms | avg frame ms | display objs | textures | tex MB |
|---|---|---|---|---|---|
| hub | 3804 | 420 | 330 | 85 | 36.3 |
| start | 2871 | 334 | 184 | 61 | 16.9 |
| shop | 4003 | 182 | 107 | 106 | 31.0 |
| wardrobe | 2945 | 362 | 227 | 71 | 16.6 |
| chore:finale | 3368 | 214 | 181 | 67 | 17.7 |
| chore:mandarins | 2104 | 145 | 24 | 19 | 7.4 |
| chore:olivier | 2395 | 150 | 32 | 26 | 10.0 |
| chore:shovel | 4443 | 492 | 250 | 80 | 32.1 |
| chore:shuba | 2389 | 140 | 70 | 39 | 6.5 |
| chore:sled | 3985 | 450 | 529 | 86 | 42.5 |
| chore:snowball | 3896 | 459 | 334 | 101 | 27.7 |
| chore:snowman | 3777 | 484 | 245 | 80 | 29.5 |
| chore:sparklers | 3846 | 431 | 1645 | 76 | 29.3 |
| chore:table | 2418 | 159 | 32 | 25 | 7.5 |
| chore:tree | 3900 | 210 | 153 | 52 | 19.3 |

Renderer: canvas backing store is **720 × H** (720×1561 on an iPhone 15) and CSS-scaled to 393×852 — i.e. ≈1.83
device px per CSS px instead of 3. That is already a sensible cap (≈ 37 % of the native pixel count), so no extra
resolution limit was added.

## What changed

- **vite.config.ts**
  - Phaser in its own `phaser` chunk (`codeSplitting.groups`): a game-only deploy doesn't re-download the engine.
  - Production builds use Phaser's `src/phaser-no-physics.js` entry (no Arcade/Matter — nothing uses them) with the
    same `typeof …` flags as Phaser's own dist build: −290 KB minified / −70 KB gzip. Dev keeps the prebuilt bundle.
  - `font-subsets` plugin: drops @fontsource faces other than cyrillic + latin and the woff fallbacks
    (all characters in our copy are in those two ranges; anything else falls back exactly as before).
  - PWA: `registerType: 'prompt'`, woff2-only glob, `navigateFallback`, manifest `id` + 180 px icon.
- **src/pwa.ts** — safe update flow: new SW waits; applied (skipWaiting + one reload) on the title screen or when the
  app goes to the background; explicit `reg.update()` on launch and whenever the app becomes visible again.
- **index.html** — `position: fixed` on html/body (no iOS rubber-band), `gesturestart`/`dblclick`/`contextmenu`
  blocked, `format-detection`, `text-size-adjust`; CSS boot dot shown while the bundle downloads; fonts start
  downloading in parallel with the JS (same list as Boot).
- **src/main.ts** — scene hygiene on exit for every chore + the shop: per-frame listeners added during the visit are
  removed, and textures created during the visit with a chore/shop key prefix are freed (rebuilt on demand by the
  `textures.exists` guards). Removes the boot dot on READY.
- **scripts/perf.mjs** — the probe above (sizes, load, scenes, leak, offline, update).

## QA pass (2026-12-17): recommendations 1 and 2 done

- **1× bakes:** `hub/paint.ts` RES 2 → 1 (also covers `shop.bg`). Full-screen layers baked at 1×: shovel `bakeAt`
  (steps/static parts), snowball fort + fence, sparklers field + yard, snowman yard (1.5 → 1), tree fir + strands (1.5 → 1).
  Small sprites that get scaled up keep their RES. Shots at 393×852 @3 before/after differ only in animated pixels
  (mean |Δ| < 0.6/255). Texture MB: hub 36.3 → 22.0, shop 31.0 → 18.1, sparklers 29.3 → 21.0, tree 19.3 → 13.5,
  shovel 32.1 → 28.6, snowball 27.7 → 24.1, snowman 29.5 → 27.8. Leak loop: 85 textures / 22 MB (was 36.3), flat; JS heap 58 → 40 MB.
  sled.bg* were already 1×.
- **Per-scene `update` cleanup:** sled, tree, table, sparklers, snowball (×3) now `off()` their own listeners on shutdown.

## Recommendations for other files (not changed here)

1. **Bake at 1×, not 2× — biggest remaining memory/bake-time win.** The canvas is 720 wide, so a texture baked at
   `RES = 2` and drawn at scale ½ never shows its extra texels; it costs 4× GPU memory and 4× canvas fill time at
   scene start. Setting RES to 1 (and SVG `{ scale: 2 }` → `{ scale: 1 }` / width ×1) should look the same (only
   slightly less "supersampled" edge smoothing — check with shots):
   - `src/scenes/hub/paint.ts:6` `RES = 2` → hub.ground (7.6 MB), hub.shell (6.5 MB), interior, fence: hub 36 → ≈ 23 MB.
   - `src/scenes/shop/art.ts:229-239` (`w * 2, h * 2`) — `shop.bg.1561.night` is **1440×3122 = 17.5 MB** by itself.
   - `src/chores/sparklers/art.ts:13`, `src/chores/shovel/art.ts:23,37`, `src/chores/snowball/art.ts:36`,
     `src/chores/snowman/art.ts:15`, `src/chores/sled/art.ts:16` (sled.bg* are 2000 px wide ×3 variants, 2.6 MB each),
     tree art (`tree.fir` 930×1526, `tree.strands` 960×1403) — all 1440-wide full-screen layers.
   - SVGs loaded with `{ scale: 2 }` (most chores' `preload`, `src/scenes/hub/ext/decor.ts:18` "2× display width").
2. **Remove your own per-frame listeners** (now neutralised centrally by main.ts, but keep scenes self-contained):
   add `this.events.once('shutdown', () => this.events.off('update', fn))` next to
   `src/chores/sled/Scene.ts:138`, `src/chores/tree/Scene.ts:114`, `src/chores/table/Scene.ts:110`,
   `src/chores/sparklers/Scene.ts:121`, `src/chores/snowball/Scene.ts:146, 270, 563`.
   Before this pass the 2nd visit to those chores ran `tick()` twice per frame (double-speed physics/timers) and
   stale handlers kept poking destroyed objects.
3. **Sparklers has 1645 display objects** (pooled Images in `src/chores/sparklers/fx.ts`). Idle pool members still
   cost a display-list walk each frame; shrink the pool or use one particle emitter.
4. **Lazy-loading chore scenes** (dynamic `import()` on hotspot tap) would cut ≈ 100 KB gz from first load, but needs a
   `ChoreDef.scene` contract change in every chore `index.ts`, and the SW precaches everything anyway. Not done; worth it
   only if first load becomes a problem.
5. iOS: Phaser's `render.autoMobileTextures` (default true) forces 1 texture per batch on iOS → one draw call per texture
   switch. With ~85 textures in the hub, test `autoMobileTextures: false` on the real iPhone (src/main.ts) and keep
   it only if the frame time drops (headless can't measure this).
6. Optional: iOS launch images (`apple-touch-startup-image`) per device size — without them iOS shows a blank
   screen in `background_color`-ish white for a moment on cold launch.

## Android pass (2026-12-18)

`node scripts/perf.mjs --device android [--weak] --cpu 6` = Pixel 7 emulation (412×839 @ 2.625, Android UA); `--weak` also
reports 4 cores / 2 GB, which turns on `lowEnd` (src/core/device.ts) → `antialiasGL: false` (no WebGL multisampling).
Same session, SwiftShader, relative numbers only (avg frame ms):

| scene | iPhone 15, CPU ×4 | Pixel 7, CPU ×6 | Pixel 7 weak (no MSAA), CPU ×6 |
|---|---|---|---|
| hub | 204 | 206 | **134** |
| start | 165 | 174 | **96** |
| map | 238 | 233 | **146** |
| radio | 86 | 87 | **58** |
| chore:olivier | 73 | 75 | **43** |
| chore:sled | 223 | 220 | **130** |

Cold load (Slow 4G): iPhone ×4 → Start 5.9 s / Hub 6.5 s; Pixel 7 ×6 → Start 6.7 s / Hub 7.5 s. Backing store stays 720 × H on
every device (Pixel 7: 720×1466 for 412×839 CSS ≈ 1.75 px/CSS px; iPhone unchanged at ≈ 1.83) — no further resolution cap.
Also: Phaser's own sound manager is disabled (`audio.noAudio`) — the game never used it, but it opened a second AudioContext.

## Picture quality on weak phones (2026-12-24, `src/core/quality.ts`)

GPU time per frame on a desktop Radeon 610M (timer queries, best of 3; compare relatively), night scenes:

| scene | high | mid | low |
|---|---|---|---|
| hub | 3.8 ms | 2.8 | 1.5 |
| map | 5.7 | 3.3 | 1.7 |
| forest | 2.4 | 1.4 | 0.9 |
| chore:shovel | 4.4 | 3.1 | 1.9 |

`device.lowEnd` (≤ 4 cores / ≤ 3 GB) misses most budget Androids (8 slow cores), so quality starts from the GPU name and then
measures real fps. `?quality=0|1|2` forces a level. New full-screen effects must go through `quality.bind(scene, …)`.
Still stars of the sky are one baked picture (they were ~160 separate images in every outdoor scene).
