import { debug } from './core/debug';

/**
 * Register the service worker (offline + home-screen). Skipped in dev and when debug params are used.
 *
 * Update flow (registerType 'prompt' in vite.config.ts): a new deploy is downloaded in the background and WAITS.
 * It is applied (skipWaiting + one reload) only at a safe moment, so a running game never mixes old code with
 * new assets and a kid is never yanked out of a chore:
 *   - right away if we're still on the title screen (typical: fresh launch → update found within a second or two);
 *   - otherwise the next time the app goes to the background.
 * We check for an update on every launch, and again whenever the app comes back (iOS keeps home-screen apps
 * suspended for days).
 */
export function registerPWA(): void {
  if (import.meta.env.DEV || debug.scene || debug.debug) return;
  if (!('serviceWorker' in navigator)) return;
  void import('virtual:pwa-register').then(({ registerSW }) => {
    let pending = false;
    const apply = () => { if (pending) { pending = false; void updateSW(true); } };
    const onTitle = () => (window as unknown as { __sceneReady?: string }).__sceneReady === 'start';
    const updateSW = registerSW({
      immediate: true,
      onNeedRefresh() {
        pending = true;
        if (onTitle() || document.visibilityState === 'hidden') apply();
      },
      onRegisteredSW(_url, reg) {
        if (!reg) return;
        // Check right away on every launch (browsers throttle their own navigation-time checks).
        void reg.update().catch(() => {});
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'hidden') apply();
          else void reg.update().catch(() => {});
        });
      },
    });
  }).catch(() => {});
}
