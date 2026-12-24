import Phaser from 'phaser';
import { audio, type PlayOpts } from './audio';
import { markSceneReady } from './debug';
import { scoped, t } from './i18n';
import { Juice } from './juice';
import { uiRows } from './layout';
import { choreById, choreKey, isPlace } from './registry';
import { store } from './save';
import type { ChoreResult, StarCount } from './stars';
import { FOCAL, FONT_UI, H, W, hex } from './style';
import { fadeIn, fadeTo, label, panel, pill, title } from './ui';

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
  private hintBg?: Phaser.GameObjects.Graphics;
  private hintBox?: Phaser.GameObjects.Container;
  private get hintY(): number { return this.rows.top + 134; }
  private finished = false;
  private backPill?: Phaser.GameObjects.Container;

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
    fadeIn(this);
    // hint line: white bold text on a soft translucent pill — the same on bright snow, dawn skies and dark rooms
    this.hintText = this.add.text(0, 0, '', {
      fontFamily: FONT_UI, fontSize: '31px', color: hex(FOCAL.snow), align: 'center', fontStyle: 'bold',
      wordWrap: { width: 540 }, lineSpacing: -2, stroke: hex(FOCAL.ink), strokeThickness: 2,
      shadow: { offsetX: 0, offsetY: 2, color: 'rgba(16,20,36,0.45)', blur: 6, fill: true, stroke: true },
    }).setOrigin(0.5);
    this.hintBg = this.add.graphics();
    this.hintBox = this.add.container(W / 2, this.hintY, [this.hintBg, this.hintText]).setDepth(2000).setAlpha(0);
    this.build();
    this.backPill = pill(this, this.rows.left + 46, this.rows.top + 38, '', () => this.exitToHub(), { icon: '←', width: 92 });
    markSceneReady(this.scene.key);
  }

  /** Show / change the instruction line for the current step. */
  protected setHint(text: string): void {
    const h = this.hintBox, txt = this.hintText, bg = this.hintBg;
    if (!h || !txt || !bg) return;
    this.tweens.killTweensOf(h);
    if (!text) { this.tweens.add({ targets: h, alpha: 0, duration: 200 }); return; }
    txt.setText(text);
    const w = Math.min(W - 64, txt.width + 52), hh = txt.height + 18;
    bg.clear();
    bg.fillStyle(FOCAL.ink, 0.4);
    bg.fillRoundedRect(-w / 2, -hh / 2, w, hh, Math.min(hh / 2, 30));
    h.setAlpha(0).setY(this.hintY + 10);
    this.tweens.add({ targets: h, alpha: 1, y: this.hintY, duration: 320, ease: 'Cubic.easeOut' });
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
    const awarded = store.completeChore(this.choreId, stars, hubState);
    this.setHint('');
    this.sfx('success');
    this.time.delayedCall(450, () => this.showResult(stars, awarded));
  }

  private showResult(stars: StarCount, awarded: number): void {
    const cx = W / 2, cy = H / 2;
    const shade = this.add.rectangle(cx, cy, W, H, FOCAL.ink, 0).setDepth(3000).setInteractive();
    this.backPill?.setDepth(3002); // ← still leaves while the card is up (the shade blocks everything else)
    this.tweens.add({ targets: shade, fillAlpha: 0.35, duration: 300 });
    const card = this.add.container(cx, cy + 40).setDepth(3001).setAlpha(0);
    card.add(panel(this, 0, 0, 560, 460, 0.94));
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
    // replay on the same day: stars were already paid today (only an improvement pays)
    card.add(awarded > 0
      ? label(this, 0, 120, t('complete.stars', { n: awarded }), 34, FOCAL.gold)
      : label(this, 0, 120, t('complete.paidToday'), 26, FOCAL.snow));
    const btn = pill(this, 0, 190, t('ui.continue'), () => this.exitToHub(), { fill: FOCAL.pine, alpha: 1, width: 300 });
    card.add(btn);
    this.tweens.add({ targets: card, alpha: 1, y: cy, duration: 420, ease: 'Back.easeOut' });
  }

  /** Back home — or, for a chore at a village place ('pond' / 'forest' / 'fair' / 'mountain' → their lobby). */
  protected exitToHub(): void {
    const room = choreById(this.choreId)?.room;
    if (room === 'pond' && this.scene.manager.keys['pond']) fadeTo(this, 'pond');
    else if (room === 'forest' && this.scene.manager.keys['forest']) fadeTo(this, 'forest', { at: this.choreId });
    else if (room === 'fair' && this.scene.manager.keys['fair']) fadeTo(this, 'fair', { at: this.choreId });
    else if (room === 'mountain' && this.scene.manager.keys['mountain']) fadeTo(this, 'mountain', { at: this.choreId });
    else if (room && isPlace(room) && this.scene.manager.keys['map']) fadeTo(this, 'map', { at: room });
    else fadeTo(this, 'hub');
  }
}
