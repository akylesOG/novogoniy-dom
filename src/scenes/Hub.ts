import Phaser from 'phaser';
import { markSceneReady, debug } from '../core/debug';
import { t } from '../core/i18n';
import { uiRows } from '../core/layout';
import { chores, choreKey } from '../core/registry';
import { store } from '../core/save';
import { FOCAL, W } from '../core/style';
import { pill } from '../core/ui';
import { addBackdrop } from '../world';
import { createKid, preloadKid } from '../kid';

/**
 * HUB — PLACEHOLDER (the Hub agent replaces this with the cutaway izba + yard).
 * Contract the real hub must keep:
 *   - scene key 'hub'
 *   - one hotspot per registry chore (skip debugOnly unless ?debug=1); tap → scene.start(choreKey(id))
 *   - top bar: star balance (live via store.onChange), settings (⚙ → 'settings'), shop ('shop'), wardrobe ('wardrobe')
 *   - draws each chore's hubState() result; marks chores done today
 *   - calls markSceneReady('hub') at the end of create()
 */
export default class Hub extends Phaser.Scene {
  constructor() { super('hub'); }

  preload(): void { preloadKid(this); }

  create(): void {
    this.cameras.main.fadeIn(350, 27, 36, 64);
    addBackdrop(this, { kind: 'outdoor', snow: true });
    const rows = uiRows(this.game);
    const starPill = pill(this, rows.right - 80, rows.top + 38, String(store.get().stars), undefined, { icon: '★', width: 160 });
    const off = store.onChange((s) => starPill.setLabel(String(s.stars)));
    this.events.once('shutdown', off);
    pill(this, rows.left + 46, rows.top + 38, '', () => this.scene.start('settings'), { icon: '⚙', width: 92 });

    const list = chores.filter((c) => !c.debugOnly || debug.debug);
    list.forEach((c, i) => {
      const done = store.isDoneToday(c.id);
      pill(this, W / 2, rows.top + 200 + i * 100, t(`${c.id}.title`) + (done ? '  ✓' : ''),
        () => this.scene.start(choreKey(c.id)), { icon: c.icon, width: 520, fill: done ? FOCAL.pine : FOCAL.ink });
    });
    createKid(this, W / 2, rows.bottom - 40, { scale: 0.8 });
    markSceneReady('hub');
  }
}
