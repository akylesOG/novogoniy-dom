import Phaser from 'phaser';
import { audio, type PlayOpts } from './audio';
import { markSceneReady } from './debug';
import { scoped, t } from './i18n';
import { Juice } from './juice';
import { uiRows } from './layout';
import { choreById, choreKey } from './registry';
import { store } from './save';
import type { ChoreResult, StarCount } from './stars';
import { FOCAL, FONT_UI, H, W, hex } from './style';
import { label, panel, pill, title } from './ui';

/**
 * Base class for every chore scene.
 *
 * Subclass contract:
 *   export default class OlivierScene extends ChoreScene {
 *     constructor() { super('olivier'); }
 *     preload() { this.load.svg('olivier.bowl', bowlUrl, { scale: 2 }); }   // optional, prefix keys with the chore id
 *     build() { ...create your scene; call this.setHint(...) per step; call this.complete({...}) at the end }
 *   }
 *
 * The base draws the back button + step hint, tracks time, awards stars and returns to the hub.
 * Do NOT override create(); implement build().
 */
export abstract class ChoreScene extends Phaser.Scene {
  readonly choreId: string;
  protected juice!: Juice;
  /** Translator for this chore's strings: this.tt('title'). */
  protected tt: (key: string, vars?: Record<string, string | number>) => string;
  protected rows!: ReturnType<typeof uiRows>;
  private startedAt = 0;
  private hintText?: Phaser.GameObjects.Text;
  private finished = false;

  constructor(choreId: string) {
    super({ key: choreKey(choreId) });
    this.choreId = choreId;
    this.tt = scoped(choreId);
  }

  /** Build the chore. Called from create() after the base UI exists. */
  protected abstract build(): void;

  create(): void {
    this.finished = false;
    this.startedAt = this.time.now;
    this.juice = new Juice(this);
    this.rows = uiRows(this.game);
    this.cameras.main.fadeIn(350, 27, 36, 64);
    this.hintText = this.add.text(W / 2, this.rows.top + 130, '', {
      fontFamily: FONT_UI, fontSize: '32px', color: hex(FOCAL.snow), align: 'center', fontStyle: 'bold',
      wordWrap: { width: 560 }, stroke: hex(FOCAL.ink), strokeThickness: 6,
    }).setOrigin(0.5).setDepth(2000).setAlpha(0);
    this.build();
    pill(this, this.rows.left + 46, this.rows.top + 38, '', () => this.exitToHub(), { icon: '←', width: 92 });
    markSceneReady(this.scene.key);
  }

  /** Show / change the instruction line for the current step. */
  protected setHint(text: string): void {
    const h = this.hintText;
    if (!h) return;
    this.tweens.killTweensOf(h);
    if (!text) { this.tweens.add({ targets: h, alpha: 0, duration: 200 }); return; }
    h.setText(text).setAlpha(0).setY(this.rows.top + 140);
    this.tweens.add({ targets: h, alpha: 1, y: this.rows.top + 130, duration: 320, ease: 'Cubic.easeOut' });
  }

  protected sfx(name: string, opts?: PlayOpts): void {
    audio.play(name, opts);
  }

  /** Seconds since the chore started. */
  protected elapsed(): number {
    return (this.time.now - this.startedAt) / 1000;
  }

  /**
   * Finish the chore: awards stars, saves, shows the result card, then returns to the hub.
   * `hubState` (optional) is stored in save.chores[id].state for the hub to draw the result.
   */
  protected complete(r: Partial<ChoreResult> & { quality: number }, hubState?: unknown): void {
    if (this.finished) return;
    this.finished = true;
    const result: ChoreResult = { quality: Phaser.Math.Clamp(r.quality, 0, 1), seconds: r.seconds ?? this.elapsed() };
    const def = choreById(this.choreId);
    const stars: StarCount = def ? def.stars(result) : 1;
    store.completeChore(this.choreId, stars, hubState);
    this.setHint('');
    this.sfx('success');
    this.time.delayedCall(450, () => this.showResult(stars));
  }

  private showResult(stars: StarCount): void {
    const cx = W / 2, cy = H / 2;
    const shade = this.add.rectangle(cx, cy, W, H, FOCAL.ink, 0).setDepth(3000).setInteractive();
    this.tweens.add({ targets: shade, fillAlpha: 0.35, duration: 300 });
    const card = this.add.container(cx, cy + 40).setDepth(3001).setAlpha(0);
    card.add(panel(this, 0, 0, 560, 460));
    card.add(title(this, 0, -150, t('complete.title'), 72));
    card.add(label(this, 0, -80, this.tt('title'), 30));
    for (let i = 0; i < 3; i++) {
      const s = this.add.image(-130 + i * 130, 30, 'star').setScale(0.001).setTint(i < stars ? FOCAL.gold : 0x55607a);
      card.add(s);
      this.time.delayedCall(350 + i * 220, () => {
        this.tweens.add({ targets: s, scale: 1.5, duration: 380, ease: 'Back.easeOut' });
        if (i < stars) { this.sfx('star', { pitch: 1 + i * 0.12 }); this.juice.sparkle(cx - 130 + i * 130, cy + 70, FOCAL.gold, 8); }
      });
    }
    card.add(label(this, 0, 120, t('complete.stars', { n: stars }), 34, FOCAL.gold));
    const btn = pill(this, 0, 190, t('ui.continue'), () => this.exitToHub(), { fill: FOCAL.pine, alpha: 1, width: 300 });
    card.add(btn);
    this.tweens.add({ targets: card, alpha: 1, y: cy, duration: 420, ease: 'Back.easeOut' });
  }

  protected exitToHub(): void {
    this.cameras.main.resetFX(); // a still-running fade-in would swallow the fade-out
    this.cameras.main.fadeOut(300, 27, 36, 64);
    this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('hub'));
  }
}
