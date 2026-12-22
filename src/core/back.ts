import type Phaser from 'phaser';
import { t } from './i18n';
import { fadeTo } from './ui';

/**
 * System back (Android back button / gesture, browser back, iOS Safari edge swipe) → the in-game ← button.
 *
 * One "guard" history entry sits on top of the page's own entry (same URL, so ?scene= deep links are untouched).
 * A back press pops the guard → popstate → we navigate in the game and push the guard again:
 *   chore → its own ← (multi-screen chores like snowball/sled step back: game → grid → mode picker → hub;
 *   others go to the hub, or the village map / pond for place chores), map/shop/wardrobe/radio/settings → hub.
 * On the hub / title screen the first press shows «Нажми ещё раз, чтобы выйти» and leaves the guard off, so a
 * second press within 2 s really leaves (closes the installed app). After 2 s (or on the next tap) it is re-armed.
 *
 * Chrome ignores history entries pushed without a user gesture, so the guard is first pushed on the first tap.
 */
const ROOTS = new Set(['hub', 'start', 'boot']);
const EXIT_WINDOW_MS = 2000;

export function wireBackButton(game: Phaser.Game): void {
  if (typeof history === 'undefined' || typeof history.pushState !== 'function') return;
  let armed = false;
  let rearm: ReturnType<typeof setTimeout> | null = null;
  const arm = () => {
    if (armed) return;
    armed = true;
    if (rearm) { clearTimeout(rearm); rearm = null; }
    try { history.pushState({ nyGuard: 1 }, '', location.href); } catch { armed = false; }
  };
  window.addEventListener('pointerdown', arm, { capture: true, passive: true });

  window.addEventListener('popstate', (e) => {
    if ((e.state as { nyGuard?: number } | null)?.nyGuard) { armed = true; return; } // "forward" back onto our guard
    armed = false;
    const scenes = game.scene.getScenes(true).filter((s) => s.sys.settings.key !== 'boot');
    const sc = scenes[scenes.length - 1];
    if (!sc || ROOTS.has(sc.sys.settings.key)) {
      toast(t('device.backAgain'));
      rearm = setTimeout(arm, EXIT_WINDOW_MS);
      return;
    }
    arm();
    goBack(sc);
  });
}

/** Same path as the scene's own ← button. */
function goBack(sc: Phaser.Scene): void {
  const s = sc as unknown as { exitToHub?: () => void; go?: (key: string) => void };
  if (typeof s.exitToHub === 'function') s.exitToHub();          // ChoreScene (knows hub vs map; snowball/sled step back)
  else if (typeof s.go === 'function') s.go('hub');               // Map, Shop (guarded leave)
  else fadeTo(sc, 'hub');                                         // Settings, Wardrobe, Radio, …
}

let toastEl: HTMLDivElement | null = null;
let toastTimer: ReturnType<typeof setTimeout> | null = null;
/** Soft pill at the bottom of the screen, above the home bar. DOM so it works over any scene. */
export function toast(text: string, ms = EXIT_WINDOW_MS): void {
  if (typeof document === 'undefined') return;
  if (!toastEl) {
    toastEl = document.createElement('div');
    toastEl.id = 'ny-toast';
    document.body.appendChild(toastEl);
  }
  toastEl.textContent = text;
  toastEl.classList.add('show');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl?.classList.remove('show'), ms);
}
