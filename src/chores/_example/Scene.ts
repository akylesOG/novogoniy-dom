import { ChoreScene } from '../../core/ChoreScene';
import { FOCAL, W, H } from '../../core/style';
import { addBackdrop } from '../../world';
import tangerineUrl from './assets/tangerine.svg?url';

/** Minimal reference chore: tap 5 tangerines → they hop into a bowl → complete. */
export default class ExampleScene extends ChoreScene {
  constructor() { super('_example'); }

  preload(): void {
    this.load.svg('_example.tangerine', tangerineUrl, { scale: 1.5 });
  }

  protected build(): void {
    addBackdrop(this, { kind: 'plain', snow: false });
    const bowl = this.add.ellipse(W / 2, H * 0.72, 320, 120, FOCAL.cream).setStrokeStyle(8, FOCAL.ornamentRed);
    this.setHint(this.tt('hintTap'));
    let left = 5;
    let misses = 0;
    for (let i = 0; i < 5; i++) {
      const t = this.add.image(140 + i * 110, H * 0.42 + (i % 2) * 60, '_example.tangerine').setInteractive({ useHandCursor: true });
      t.on('pointerup', () => {
        t.disableInteractive();
        this.sfx('pop', { pitch: 1 + i * 0.05 });
        this.juice.arcTo(t, bowl.x - 100 + i * 50, bowl.y - 30, 160, 520, () => {
          this.juice.squash(t);
          this.juice.sparkle(t.x, t.y, FOCAL.tangerine, 6);
          if (--left === 0) this.complete({ quality: misses === 0 ? 1 : 0.5 });
        });
      });
    }
    this.input.on('pointerup', (_p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => { if (!over.length) misses++; });
  }
}
