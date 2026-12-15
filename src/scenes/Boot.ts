import Phaser from 'phaser';
import { audio } from '../core/audio';
import { debug } from '../core/debug';
import { store } from '../core/save';
import { makeSharedTextures } from '../core/textures';
import { FOCAL, W, H } from '../core/style';

/** Boot: shared textures, fonts, audio wiring, debug overrides → Start (or ?scene=). */
export default class Boot extends Phaser.Scene {
  constructor() { super('boot'); }

  create(): void {
    makeSharedTextures(this);
    audio.wire();
    if (debug.reset) store.reset();
    if (debug.stars !== undefined) store.update((s) => { s.stars = debug.stars!; });
    const st = store.get().settings;
    audio.setMusic(st.music && !debug.mute);
    audio.setSfx(st.sfx && !debug.mute);

    const dot = this.add.circle(W / 2, H / 2, 10, FOCAL.snow).setAlpha(0.6);
    this.tweens.add({ targets: dot, alpha: 0.15, yoyo: true, repeat: -1, duration: 500 });

    const fonts = ['400 30px Nunito', '700 30px Nunito', '800 30px Nunito', '400 30px Comfortaa', '700 30px Comfortaa', '400 30px "Marck Script"'];
    const timeout = new Promise((r) => setTimeout(r, 2500));
    Promise.race([Promise.all(fonts.map((f) => document.fonts.load(f, 'ЁёAa'))), timeout]).finally(() => {
      const target = debug.scene ?? 'start';
      // Jumping straight into a scene (screenshots / dev): make sure a kid exists.
      if (debug.scene && !store.get().kid) store.update((s) => { s.kid = { body: 'girl', outfit: {} }; });
      this.scene.start(this.scene.manager.keys[target] ? target : 'start');
    });
  }
}
