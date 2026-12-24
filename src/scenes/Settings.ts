import Phaser from 'phaser';
import { audio } from '../core/audio';
import { debug, markSceneReady } from '../core/debug';
import { lang, t } from '../core/i18n';
import { uiRows } from '../core/layout';
import { quality } from '../core/quality';
import { store } from '../core/save';
import { FOCAL, W, H } from '../core/style';
import { fadeIn, fadeTo, label, pill, title } from '../core/ui';
import { applyCinematicLook } from '../core/look';
import { addFramedPanel, addWarmRoom } from './panelArt';

export default class Settings extends Phaser.Scene {
  constructor() { super('settings'); }

  create(data?: { status?: string }): void {
    fadeIn(this);
    const leaving = () => !!(this as unknown as { __leaving?: boolean }).__leaving;
    // the save's sound settings → audio (after an import / reset they may have changed)
    const applyAudio = () => { const st = store.get().settings; audio.setMusic(st.music && !debug.mute); audio.setSfx(st.sfx && !debug.mute); };
    addWarmRoom(this, H * 0.86, -70);
    const rows = uiRows(this.game);
    addFramedPanel(this, W / 2, H / 2 + 20, 620, 900, -5, 0.94);
    title(this, W / 2, H / 2 - 360, t('ui.settings'), 76);
    pill(this, rows.left + 46, rows.top + 38, '', () => fadeTo(this, 'hub'), { icon: '←', width: 92 });

    const onOff = (b: boolean) => t(b ? 'on' : 'off');
    const y0 = H / 2 - 230;
    const gap = 98;

    const langBtn = pill(this, W / 2, y0, `${t('settings.lang')}: ${lang() === 'ru' ? 'Русский' : 'English'}`, () => {
      if (leaving()) return; // a fast double tap would flip the language straight back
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

    const picLabel = () => `${t('settings.picture')}: ${t(`settings.picture.${quality.mode}`)}`;
    const picBtn = pill(this, W / 2, y0 + gap * 3, picLabel(), () => {
      quality.setMode(quality.mode === 'auto' ? 'high' : quality.mode === 'high' ? 'low' : 'auto');
      picBtn.setLabel(picLabel());
    }, { width: 500 });

    const status = label(this, W / 2, y0 + gap * 5.75, data?.status ? t(data.status) : '', 26, FOCAL.gold);

    pill(this, W / 2, y0 + gap * 4, t('settings.export'), () => {
      const code = store.exportCode();
      const ok = () => status.setText(t('settings.exportHint'));
      navigator.clipboard?.writeText(code).then(ok, () => window.prompt(t('settings.exportHint'), code));
    }, { width: 500 });

    pill(this, W / 2, y0 + gap * 5, t('settings.import'), () => {
      const code = window.prompt(t('settings.importPrompt'));
      if (!code) return;
      if (!store.importCode(code)) { status.setText(t('settings.importFail')); return; }
      // the imported save may carry another language / sound settings: apply them and redraw this screen
      applyAudio();
      fadeTo(this, 'settings', { status: 'settings.importOk' });
    }, { width: 500 });

    pill(this, W / 2, y0 + gap * 6.55, t('settings.reset'), () => {
      if (leaving()) return;
      if (window.confirm(t('settings.reset') + '?')) { store.reset(); applyAudio(); fadeTo(this, 'start'); }
    }, { width: 360, fill: FOCAL.ornamentRed, alpha: 0.6, fontSize: 26 });

    void langBtn;
    applyCinematicLook(this, { grain: 0.2 });
    markSceneReady('settings');
  }
}
