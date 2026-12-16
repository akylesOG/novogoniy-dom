import { audio } from './audio';
import { FOCAL, FONT_ROUND, FONT_UI, hex } from './style';

/**
 * Minimal translucent "pill" UI kit (see docs/STYLE.md). All sizes in game units.
 */

export interface PillOpts {
  icon?: string;       // a glyph shown before the label, e.g. '←', '★', '⚙'
  width?: number;      // fixed width; default fits content
  height?: number;     // default 76
  fill?: number;       // default ink
  alpha?: number;      // default 0.55
  fontSize?: number;   // default 30
  textColor?: number;  // default snow
}

export type Pill = Phaser.GameObjects.Container & { setLabel(text: string): void };

export function pill(scene: Phaser.Scene, x: number, y: number, label: string, onTap?: () => void, o: PillOpts = {}): Pill {
  const h = o.height ?? 76;
  const fs = o.fontSize ?? 30;
  const c = scene.add.container(x, y) as Pill;
  const txt = scene.add.text(0, 0, (o.icon ? o.icon + (label ? '  ' : '') : '') + label, {
    fontFamily: FONT_UI, fontSize: `${fs}px`, color: hex(o.textColor ?? FOCAL.snow), fontStyle: 'bold',
  }).setOrigin(0.5);
  const bg = scene.add.graphics();
  const draw = () => {
    const w = o.width ?? Math.max(h, txt.width + 48);
    bg.clear();
    bg.fillStyle(o.fill ?? FOCAL.ink, o.alpha ?? 0.55);
    bg.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    c.setSize(w, h);
  };
  draw();
  c.add([bg, txt]);
  c.setLabel = (text: string) => { txt.setText((o.icon ? o.icon + (text ? '  ' : '') : '') + text); draw(); };
  c.setDepth(2000);
  if (onTap) {
    c.setInteractive({ useHandCursor: true });
    c.on('pointerdown', () => {
      scene.tweens.killTweensOf(c);
      c.setScale(0.94);
    });
    c.on('pointerup', () => {
      scene.tweens.add({ targets: c, scale: 1, duration: 220, ease: 'Back.easeOut' });
      audio.play('tap');
      onTap();
    });
    c.on('pointerout', () => c.setScale(1));
  }
  return c;
}

/** Rounded translucent panel (for result cards, settings). */
export function panel(scene: Phaser.Scene, x: number, y: number, w: number, h: number, alpha = 0.72): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics({ x, y });
  g.fillStyle(FOCAL.ink, alpha);
  g.fillRoundedRect(-w / 2, -h / 2, w, h, 36);
  return g;
}

export function title(scene: Phaser.Scene, x: number, y: number, text: string, size = 64): Phaser.GameObjects.Text {
  return scene.add.text(x, y, text, {
    fontFamily: '"Marck Script", ' + FONT_ROUND, fontSize: `${size}px`, color: hex(FOCAL.snow),
    shadow: { offsetX: 0, offsetY: 3, color: 'rgba(0,0,0,0.35)', blur: 8, fill: true },
  }).setOrigin(0.5);
}

export function label(scene: Phaser.Scene, x: number, y: number, text: string, size = 30, color: number = FOCAL.snow): Phaser.GameObjects.Text {
  return scene.add.text(x, y, text, {
    fontFamily: FONT_UI, fontSize: `${size}px`, color: hex(color), align: 'center',
    wordWrap: { width: 600 },
  }).setOrigin(0.5);
}

/**
 * Scene transitions — every scene enters and leaves with the same soft fade through the dusk-blue ink
 * (never black, never a white flash).
 */
export const FADE = { inMs: 350, outMs: 300, r: 27, g: 36, b: 64 } as const;

/** Call at the top of create(). */
export function fadeIn(scene: Phaser.Scene, ms: number = FADE.inMs): void {
  scene.cameras.main.fadeIn(ms, FADE.r, FADE.g, FADE.b);
}

/**
 * Fade out, then start `key` (once). Safe to call twice; survives a still-running fade-in
 * and very slow frames (safety net). Returns false if a transition is already running.
 */
export function fadeTo(scene: Phaser.Scene, key: string, data?: object): boolean {
  const cam = scene.cameras.main;
  if ((scene as unknown as { __leaving?: boolean }).__leaving) return false;
  (scene as unknown as { __leaving?: boolean }).__leaving = true;
  scene.events.once('shutdown', () => { (scene as unknown as { __leaving?: boolean }).__leaving = false; });
  let started = false;
  const start = () => { if (!started) { started = true; scene.scene.start(key, data); } };
  cam.resetFX(); // a still-running fade-in would swallow the fade-out
  cam.fadeOut(FADE.outMs, FADE.r, FADE.g, FADE.b);
  cam.once('camerafadeoutcomplete', start);
  scene.time.delayedCall(FADE.outMs + 600, start);
  return true;
}
