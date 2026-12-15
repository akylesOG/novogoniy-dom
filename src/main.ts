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
import { chores } from './core/registry';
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
  input: { activePointers: 2 },
  render: { antialias: true, roundPixels: false },
  fps: { target: 60 },
  scene: [Boot, ...others, ...chores.map((c) => c.scene)],
});

(window as unknown as { __game: Phaser.Game }).__game = game;
if (debug.debug) console.info('[debug] scenes:', game.scene.keys);

registerPWA();
