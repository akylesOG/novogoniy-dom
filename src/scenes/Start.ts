import Phaser from 'phaser';
import { audio } from '../core/audio';
import { markSceneReady } from '../core/debug';
import { t } from '../core/i18n';
import { install } from '../core/install';
import { uiRows } from '../core/layout';
import { store } from '../core/save';
import { applyCinematicLook, addSnowStreaks } from '../core/look';
import { W, H } from '../core/style';
import { fadeIn, fadeTo, label, pill, title } from '../core/ui';
import { createKidPicker, preloadKid } from '../kid';
import { addBackdrop } from '../world';

/** Title screen. First tap unlocks audio (iOS). New players pick a kid. */
export default class Start extends Phaser.Scene {
  constructor() { super('start'); }

  preload(): void { preloadKid(this); }

  create(): void {
    fadeIn(this);
    addBackdrop(this, { kind: 'outdoor', snow: true, horizon: 0.4, moon: { x: 0.74, y: 0.105 } });
    const tl = title(this, W / 2, H * 0.24, t('app.title'), 96).setAlpha(0);
    this.tweens.add({ targets: tl, alpha: 1, y: H * 0.22, duration: 900, ease: 'Sine.easeOut' });
    const hint = pill(this, W / 2, H * 0.45, t('start.tap'), undefined, { fontSize: 34, height: 84, alpha: 0.5 });
    this.tweens.add({ targets: hint, alpha: 0.55, yoyo: true, repeat: -1, duration: 1100, ease: 'Sine.easeInOut' });

    // Install helper (src/core/install.ts): Android → «Установить на телефон» button, iOS → one-time tip.
    const bottom = uiRows(this.game).bottom - 10;
    let installBtn: Phaser.GameObjects.Container | null = null;
    const showInstall = () => {
      if (installBtn || !install.canPrompt || !this.sys.isActive()) return;
      installBtn = pill(this, W / 2, bottom, t('device.install'), () => {
        installBtn?.destroy();
        void install.prompt();
      }, { icon: '⇩', fontSize: 28, height: 80 });
    };
    showInstall();
    const offInstall = install.onChange(() => { if (install.canPrompt) showInstall(); else installBtn?.destroy(); });
    this.events.once('shutdown', offInstall);
    let tip: Phaser.GameObjects.Text | null = null;
    if (!install.canPrompt && install.showIosTip) {
      tip = label(this, W / 2, bottom, t('device.iosTip'), 26).setAlpha(0.85).setWordWrapWidth(560).setDepth(2000);
      install.markIosTipSeen();
    }

    const onFirstTap = (_p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      // a tap on the install button is not "tap to start"
      if (installBtn && over.includes(installBtn)) { this.input.once('pointerup', onFirstTap); return; }
      installBtn?.destroy();
      tip?.destroy();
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
    };
    this.input.once('pointerup', onFirstTap);
    applyCinematicLook(this);
    addSnowStreaks(this, { density: 0.8 });
    markSceneReady('start');
  }

  private goHub(): void {
    fadeTo(this, 'hub');
  }
}
