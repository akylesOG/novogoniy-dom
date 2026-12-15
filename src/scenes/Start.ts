import Phaser from 'phaser';
import { audio } from '../core/audio';
import { markSceneReady } from '../core/debug';
import { t } from '../core/i18n';
import { store } from '../core/save';
import { W, H } from '../core/style';
import { label, pill, title } from '../core/ui';
import { createKidPicker, preloadKid } from '../kid';
import { addBackdrop } from '../world';

/** Title screen. First tap unlocks audio (iOS). New players pick a kid. */
export default class Start extends Phaser.Scene {
  constructor() { super('start'); }

  preload(): void { preloadKid(this); }

  create(): void {
    addBackdrop(this, { kind: 'outdoor', snow: true, horizon: 0.4 });
    const tl = title(this, W / 2, H * 0.24, t('app.title'), 96).setAlpha(0);
    this.tweens.add({ targets: tl, alpha: 1, y: H * 0.22, duration: 900, ease: 'Sine.easeOut' });
    const hint = pill(this, W / 2, H * 0.45, t('start.tap'), undefined, { fontSize: 34, height: 84, alpha: 0.5 });
    this.tweens.add({ targets: hint, alpha: 0.55, yoyo: true, repeat: -1, duration: 1100, ease: 'Sine.easeInOut' });

    this.input.once('pointerup', () => {
      void audio.unlock().then(() => audio.playMusic('hub'));
      audio.play('tap');
      if (store.get().kid) return this.goHub();
      hint.destroy();
      const q = label(this, W / 2, H * 0.36, t('start.pickKid'), 36);
      q.setAlpha(0);
      this.tweens.add({ targets: q, alpha: 1, duration: 400 });
      createKidPicker(this, (body) => {
        store.update((s) => { s.kid = { body, outfit: {} }; });
        audio.play('success');
        this.goHub();
      });
    });
    markSceneReady('start');
  }

  private goHub(): void {
    this.cameras.main.fadeOut(400, 27, 36, 64);
    this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('hub'));
  }
}
