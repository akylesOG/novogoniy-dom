import Phaser from 'phaser';
import { audio } from '../core/audio';
import { markSceneReady } from '../core/debug';
import { uiRows } from '../core/layout';
import { store } from '../core/save';
import { FOCAL, H, W } from '../core/style';
import { label, pill, title, type Pill } from '../core/ui';
import { REQUIRED_SFX } from '../audio';

/** Debug scene: tap a pill to hear every SFX; play/stop each track; shows the AudioContext state. */
export default class AudioTest extends Phaser.Scene {
  private pitch = 1;

  constructor() { super('audiotest'); }

  create(): void {
    const g = this.add.graphics().setDepth(-1000);
    g.fillGradientStyle(0x1b2440, 0x1b2440, 0x2a3654, 0x2a3654, 1);
    g.fillRect(0, 0, W, H * 3);
    const rows = uiRows(this.game);

    // audio on while testing; restore saved settings on exit
    audio.setSfx(true);
    audio.setMusic(true);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      const st = store.get().settings;
      audio.setSfx(st.sfx);
      audio.setMusic(st.music);
    });

    const fixed: Phaser.GameObjects.GameObject[] = [];
    fixed.push(pill(this, rows.left + 46, rows.top + 38, '', () => { audio.stopMusic(); this.scene.start('hub'); }, { icon: '←', width: 92 }));
    fixed.push(title(this, W / 2, rows.top + 40, 'Audio test', 56));
    const state = label(this, W / 2, rows.top + 110, '', 26, FOCAL.gold);
    fixed.push(state);
    const pitchBtn: Pill = pill(this, rows.right - 90, rows.top + 38, 'pitch 1', () => {
      this.pitch = this.pitch === 1 ? 1.25 : this.pitch === 1.25 ? 0.8 : 1;
      pitchBtn.setLabel(`pitch ${this.pitch}`);
    }, { width: 170, fontSize: 24, height: 64 });
    fixed.push(pitchBtn);
    for (const o of fixed) (o as unknown as Phaser.GameObjects.Components.ScrollFactor).setScrollFactor(0);
    for (const o of fixed) (o as unknown as Phaser.GameObjects.Components.Depth).setDepth(3000);

    const refresh = () => state.setText(`state: ${audio.state} · unlocked: ${audio.isUnlocked ? 'yes' : 'no'}`);
    refresh();
    this.time.addEvent({ delay: 250, loop: true, callback: refresh });

    // ---- tracks ----
    let y = rows.top + 190;
    const ids = audio.trackIds();
    const tw = 150;
    ids.forEach((id, i) => {
      const x = W / 2 + (i - (ids.length - 1) / 2) * (tw + 12);
      pill(this, x, y, '♪ ' + id, () => { void audio.unlock().then(() => { audio.stopMusic(); audio.playMusic(id); }); },
        { width: tw, fontSize: 24, height: 64, fill: FOCAL.gold, alpha: 0.35 });
    });
    y += 80;
    pill(this, W / 2, y, '■ stop music', () => audio.stopMusic(), { width: 260, fontSize: 24, height: 60 });
    y += 90;

    // ---- sfx grid (no tap sound of its own: plays only the chosen sfx) ----
    const required = new Set<string>(REQUIRED_SFX);
    const names = audio.sfxNames().sort((a, b) => Number(required.has(b)) - Number(required.has(a)));
    const cols = 4, cw = 160, ch = 64, gap = 12;
    names.forEach((name, i) => {
      const x = W / 2 + ((i % cols) - (cols - 1) / 2) * (cw + gap);
      const yy = y + Math.floor(i / cols) * (ch + gap);
      const b = pill(this, x, yy, name, undefined, {
        width: cw, height: ch, fontSize: 22, alpha: required.has(name) ? 0.6 : 0.4,
        fill: required.has(name) ? FOCAL.ink : 0x3a4a6a,
      });
      b.setInteractive({ useHandCursor: true });
      b.on('pointerdown', () => b.setScale(0.94));
      b.on('pointerout', () => b.setScale(1));
      b.on('pointerup', () => {
        b.setScale(1);
        if (this.dragged) return;
        void audio.unlock().then(() => audio.play(name, { pitch: this.pitch }));
      });
    });
    const bottom = y + Math.ceil(names.length / cols) * (ch + gap) + 60;

    // ---- drag to scroll if the grid is taller than the screen ----
    const cam = this.cameras.main;
    const maxScroll = Math.max(0, bottom - H);
    let startY = 0, startScroll = 0;
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => { startY = p.y; startScroll = cam.scrollY; this.dragged = false; });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!p.isDown || maxScroll === 0) return;
      const dy = p.y - startY;
      if (Math.abs(dy) > 12) this.dragged = true;
      if (this.dragged) cam.scrollY = Phaser.Math.Clamp(startScroll - dy, 0, maxScroll);
    });

    markSceneReady('audiotest');
  }

  private dragged = false;
}
