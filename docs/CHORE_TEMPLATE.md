# How to build a chore

A chore is one folder: `src/chores/<id>/`. It is discovered automatically — **do not edit any shared file**.
Copy `src/chores/_example/` as a starting point.

```
src/chores/<id>/
  index.ts      default export ChoreDef (+ optional `export const hubAssets`)
  Scene.ts      default export class extends ChoreScene
  i18n.ts       { ru: {...}, en: {...} } — must include `title`
  assets/*.svg  your art (prefix texture keys with `<id>.`)
  README.md     short gesture/step spec + how to test
```

## index.ts
```ts
const def: ChoreDef = {
  id: 'olivier', room: 'kitchen', icon: '🥗', order: 10,
  hotspot: { x, y, w, h },          // hub coords (Hub agent may remap)
  scene: OlivierScene, strings,
  stars: (r) => defaultStars(r, 90), // par seconds; quality ≥ 0.7 is "neat"
  resets: 'daily',
  hubState: (save, doneToday) => doneToday ? { texture: 'olivier.hub', x: 0, y: 0 } : null,
};
export default def;
export const hubAssets: HubAssets = [{ key: 'olivier.hub', url: hubUrl }];
```

## Scene.ts
```ts
export default class OlivierScene extends ChoreScene {
  constructor() { super('olivier'); }          // scene key becomes 'chore:olivier'
  preload() { this.load.svg('olivier.bowl', bowlUrl, { scale: 2 }); }
  protected build() {
    addBackdrop(this, { kind: 'plain', snow: false }); // or 'outdoor' for yard chores
    this.setHint(this.tt('step1'));
    // ... steps; use gestures from core/input.ts and feedback from this.juice / this.sfx(...)
    // at the end:
    this.complete({ quality: 0.9 }, /* optional hubState data */);
  }
}
```

## Rules
- Steps are sequential mini-actions, each with its own hint (`setHint`). 1–3 minutes total.
- **No failing.** Mistakes cost "quality" (fewer stars), never progress. Always finishable.
- Use helpers: `swipe`, `stir`, `hold`, `drawPath`, `makeDraggable` (`src/core/input.ts`).
- Feedback on every touch (`this.juice.*` + `this.sfx(...)`), see docs/STYLE.md.
- Lay out relative to `H` (varies 1100–1700). Keep the action between `H*0.25` and `H*0.85`.
- Clean up timers/listeners: helpers auto-dispose on scene shutdown; for your own `this.input.on(...)` also fine (scene shutdown clears the scene's input plugin listeners).
- Phaser at runtime: `import Phaser from 'phaser'` in any file that uses `Phaser.*` values (types alone need no import).
- Need an SFX that doesn't exist yet? Use the closest existing one and list the wish in your report.

## Verify (all must pass)
```
npm run typecheck && npm run test && npm run build
npm run shots -- --scene chore:<id> --times 12:00,17:00,22:00 --lang ru,en
node scripts/e2e/<id>.mjs        # your scripted play-through: completes the chore, asserts save, takes step screenshots
```
Look at your screenshots (Read the PNGs) and fix anything ugly before reporting.
Headless Chrome renders ~30 fps: game time runs slower than wall time, so wait generously in e2e scripts.
