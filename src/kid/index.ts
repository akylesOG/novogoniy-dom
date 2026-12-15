/**
 * KID CONTRACT (owned by the Kid agent; signatures frozen, internals placeholder).
 *
 *   preloadKid(scene)              — queue kid textures (call in a scene's preload()).
 *   createKid(scene, x, y, opts)   — paper-doll kid as a Container, dressed from the save (or opts.override).
 *                                    Origin = feet center. Height ≈ 360 * scale game units.
 *   Kid container methods: wave(), cheer(), lookAt(x), setOutfit(outfit)
 *   createKidPicker(scene, onPick) — boy/girl chooser used by the Start scene.
 */
import type { KidBody, OutfitSlot } from '../core/save';
import { store } from '../core/save';
import { FOCAL } from '../core/style';

export interface KidOpts {
  scale?: number;
  override?: { body: KidBody; outfit: Partial<Record<OutfitSlot, string>> };
}

export type Kid = Phaser.GameObjects.Container & {
  wave(): void;
  cheer(): void;
  lookAt(x: number): void;
  setOutfit(outfit: Partial<Record<OutfitSlot, string>>): void;
};

export function preloadKid(_scene: Phaser.Scene): void {
  /* placeholder: no textures yet */
}

export function createKid(scene: Phaser.Scene, x: number, y: number, opts: KidOpts = {}): Kid {
  const s = opts.scale ?? 1;
  const kid = opts.override ?? store.get().kid ?? { body: 'girl', outfit: {} };
  const c = scene.add.container(x, y) as Kid;
  const g = scene.add.graphics();
  g.fillStyle(FOCAL.ornamentRed, 1).fillRoundedRect(-60, -250, 120, 170, 40); // coat
  g.fillStyle(0xf3d2b8, 1).fillCircle(0, -300, 52); // face
  g.fillStyle(kid.body === 'girl' ? FOCAL.tangerine : FOCAL.pine, 1).fillEllipse(0, -340, 120, 70); // hat
  g.fillStyle(FOCAL.woodDark, 1).fillRoundedRect(-50, -90, 40, 90, 16).fillRoundedRect(10, -90, 40, 90, 16); // boots
  c.add(g);
  c.setScale(s);
  c.wave = () => scene.tweens.add({ targets: c, angle: { from: -4, to: 4 }, yoyo: true, repeat: 2, duration: 160 });
  c.cheer = () => scene.tweens.add({ targets: c, y: y - 30, yoyo: true, duration: 220, ease: 'Sine.easeOut' });
  c.lookAt = (tx: number) => c.setScale(tx < c.x ? -s : s, s);
  c.setOutfit = () => {};
  return c;
}

export function createKidPicker(scene: Phaser.Scene, onPick: (body: KidBody) => void): Phaser.GameObjects.Container {
  const c = scene.add.container(0, 0);
  (['girl', 'boy'] as KidBody[]).forEach((body, i) => {
    const k = createKid(scene, 220 + i * 280, 860, { scale: 0.9, override: { body, outfit: {} } });
    const hit = scene.add.rectangle(220 + i * 280, 700, 240, 380, 0xffffff, 0.001).setInteractive({ useHandCursor: true });
    hit.on('pointerup', () => onPick(body));
    c.add([k, hit]);
  });
  return c;
}
