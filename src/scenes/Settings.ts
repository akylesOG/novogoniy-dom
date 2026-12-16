import Phaser from 'phaser';
import { audio } from '../core/audio';
import { markSceneReady } from '../core/debug';
import { lang, t } from '../core/i18n';
import { uiRows } from '../core/layout';
import { store } from '../core/save';
import { FOCAL, W, H } from '../core/style';
import { fadeIn, fadeTo, label, panel, pill, title } from '../core/ui';
import { addBackdrop } from '../world';

export default class Settings extends Phaser.Scene {
  constructor() { super('settings'); }

  create(): void {
    fadeIn(this);
    addBackdrop(this, { kind: 'sky', snow: true });
    const rows = uiRows(this.game);
    this.add.existing(panel(this, W / 2, H / 2 + 20, 620, 900));
    title(this, W / 2, H / 2 - 360, t('ui.settings'), 76);
    pill(this, rows.left + 46, rows.top + 38, '', () => fadeTo(this, 'hub'), { icon: '←', width: 92 });

    const onOff = (b: boolean) => t(b ? 'on' : 'off');
    const y0 = H / 2 - 230;
    const gap = 112;

    const langBtn = pill(this, W / 2, y0, `${t('settings.lang')}: ${lang() === 'ru' ? 'Русский' : 'English'}`, () => {
      store.update((s) => { s.lang = s.lang === 'ru' ? 'en' : 'ru'; });
      fadeTo(this, 'settings');
    }, { width: 500 });

    const musicBtn = pill(this, W / 2, y0 + gap, `${t('settings.music')}: ${onOff(store.get().settings.music)}`, () => {
      store.update((s) => { s.settings.music = !s.settings.music; });
      audio.setMusic(store.get().settings.music);
      musicBtn.setLabel(`${t('settings.music')}: ${onOff(store.get().settings.music)}`);
    }, { width: 500 });

    const sfxBtn = pill(this, W / 2, y0 + gap * 2, `${t('settings.sfx')}: ${onOff(store.get().settings.sfx)}`, () => {
      store.update((s) => { s.settings.sfx = !s.settings.sfx; });
      audio.setSfx(store.get().settings.sfx);
      sfxBtn.setLabel(`${t('settings.sfx')}: ${onOff(store.get().settings.sfx)}`);
    }, { width: 500 });

    const status = label(this, W / 2, y0 + gap * 4.72, '', 26, FOCAL.gold);

    pill(this, W / 2, y0 + gap * 3, t('settings.export'), () => {
      const code = store.exportCode();
      const ok = () => status.setText(t('settings.exportHint'));
      navigator.clipboard?.writeText(code).then(ok, () => window.prompt(t('settings.exportHint'), code));
    }, { width: 500 });

    pill(this, W / 2, y0 + gap * 4, t('settings.import'), () => {
      const code = window.prompt(t('settings.importPrompt'));
      if (!code) return;
      status.setText(store.importCode(code) ? t('settings.importOk') : t('settings.importFail'));
    }, { width: 500 });

    pill(this, W / 2, y0 + gap * 5.6, t('settings.reset'), () => {
      if (window.confirm(t('settings.reset') + '?')) { store.reset(); fadeTo(this, 'start'); }
    }, { width: 360, fill: FOCAL.ornamentRed, alpha: 0.6, fontSize: 26 });

    void langBtn;
    markSceneReady('settings');
  }
}
