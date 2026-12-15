import { W, H } from './style';

/**
 * Safe-area insets in GAME units (720×1280 space), so UI avoids the notch / home bar.
 * Read from a hidden #safe-probe div whose padding = env(safe-area-inset-*).
 */
export interface Insets { top: number; bottom: number; left: number; right: number }

export function safeInsets(game: Phaser.Game): Insets {
  const probe = typeof document !== 'undefined' ? document.getElementById('safe-probe') : null;
  const canvas = game.canvas;
  if (!probe || !canvas) return { top: 0, bottom: 0, left: 0, right: 0 };
  const cs = getComputedStyle(probe);
  const rect = canvas.getBoundingClientRect();
  const scale = rect.width > 0 ? W / rect.width : 1;
  // FIT mode letterboxes: subtract space already outside the canvas.
  const offTop = Math.max(0, rect.top);
  const offBottom = Math.max(0, window.innerHeight - rect.bottom);
  const px = (v: string) => parseFloat(v) || 0;
  return {
    top: Math.max(0, px(cs.paddingTop) - offTop) * scale,
    bottom: Math.max(0, px(cs.paddingBottom) - offBottom) * scale,
    left: px(cs.paddingLeft) * scale,
    right: px(cs.paddingRight) * scale,
  };
}

/** Standard UI anchor rows. Minimum margins keep things off the edges even without insets. */
export function uiRows(game: Phaser.Game) {
  const i = safeInsets(game);
  return {
    top: Math.max(36, i.top + 20),       // y for top-bar pills
    bottom: H - Math.max(48, i.bottom + 28), // y for bottom buttons
    left: Math.max(28, i.left + 20),
    right: W - Math.max(28, i.right + 20),
  };
}
