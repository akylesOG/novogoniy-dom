import Phaser from 'phaser';
import '@fontsource/nunito/400.css';
import '@fontsource/nunito/700.css';
import '@fontsource/nunito/800.css';
import '@fontsource/comfortaa/400.css';
import '@fontsource/comfortaa/700.css';
import '@fontsource/marck-script/400.css';

import './audio';
import { debug } from './core/debug';
import { registerStrings } from './core/i18n';
import { chores, choreKey } from './core/registry';
import { H, W } from './core/style';
import { registerPWA } from './pwa';

// Every scene file in src/scenes/*.ts default-exports a Scene class (Boot must come first).
const sceneMods = import.meta.glob<{ default: new () => Phaser.Scene }>('./scenes/*.ts', { eager: true });
const Boot = sceneMods['./scenes/Boot.ts'].default;
const others = Object.entries(sceneMods).filter(([k]) => k !== './scenes/Boot.ts').map(([, m]) => m.default);

for (const c of chores) registerStrings(c.id, c.strings);

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: W,
  height: H,
  backgroundColor: '#1b2440',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  // One touch pointer: no chore uses two fingers, and every drag handler tracks a single finger — a second touch
  // (a palm, a curious sibling) must not end or hijack the first finger's drag. Extra touches are ignored.
  input: { activePointers: 1 },
  render: { antialias: true, roundPixels: false },
  fps: { target: 60 },
  scene: [Boot, ...others, ...chores.map((c) => c.scene)],
});

(window as unknown as { __game: Phaser.Game }).__game = game;
// The CSS pulse in index.html covers the bundle download; Boot draws the same dot once the canvas exists.
game.events.once(Phaser.Core.Events.READY, () => {
  document.getElementById('boot-dot')?.remove();
  sceneHygieneOnExit(game);
});

/**
 * Scene hygiene for chores + shop, on every exit (scene SHUTDOWN):
 *
 * 1. Per-frame listeners. `this.events.on('update', …)` in create() is NOT removed by Phaser on shutdown (scene
 *    events outlive a visit), so without an explicit off() each visit stacks one more handler: the 2nd visit
 *    ticks twice per frame, and stale handlers keep touching destroyed objects. Any update / preupdate /
 *    postupdate listener added during the visit is removed here (Phaser's own plugin listeners exist before
 *    START and are kept).
 * 2. GPU memory. Chores and the shop bake big textures (full-screen rooms, fields…) and used to keep every one
 *    of them forever (~170 MB after visiting each chore once). Remove the textures CREATED during this visit
 *    whose key carries a chore / shop prefix ('sled.bg0', 'shop.bg.1561.night'). Anything that existed before
 *    the visit (hub art, world, kid, shared, tree.hub.* loaded by the hub) is kept, and every generator is
 *    guarded by `textures.exists`, so a texture is simply rebuilt if it's needed again.
 */
const FRAME_EVENTS = [Phaser.Scenes.Events.PRE_UPDATE, Phaser.Scenes.Events.UPDATE, Phaser.Scenes.Events.POST_UPDATE];
function sceneHygieneOnExit(g: Phaser.Game): void {
  const chorePrefixes = chores.map((c) => `${c.id}.`);
  const targets: [string, string[]][] = [...chores.map((c) => [choreKey(c.id), chorePrefixes] as [string, string[]]), ['shop', ['shop.']]];
  for (const [key, prefixes] of targets) {
    const sc = g.scene.getScene(key);
    if (!sc) continue;
    const ev = sc.sys.events;
    ev.on(Phaser.Scenes.Events.START, () => {
      const before = new Set(g.textures.getTextureKeys());
      const listeners = new Map(FRAME_EVENTS.map((e) => [e, new Set(ev.listeners(e))]));
      // Registered on START (after the display list's own shutdown hook) → runs after the scene's objects are destroyed.
      ev.once(Phaser.Scenes.Events.SHUTDOWN, () => {
        for (const [e, keep] of listeners) for (const fn of ev.listeners(e)) if (!keep.has(fn)) ev.off(e, fn as () => void);
        for (const k of g.textures.getTextureKeys()) {
          if (!before.has(k) && prefixes.some((p) => k.startsWith(p))) g.textures.remove(k);
        }
      });
    });
  }
}
if (debug.debug) console.info('[debug] scenes:', game.scene.keys);

registerPWA();
