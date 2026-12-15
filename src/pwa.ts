import { debug } from './core/debug';

/** Register the service worker (offline + home-screen). Skipped in dev and when debug params are used. */
export function registerPWA(): void {
  if (import.meta.env.DEV || debug.scene || debug.debug) return;
  if (!('serviceWorker' in navigator)) return;
  void import('virtual:pwa-register').then(({ registerSW }) => registerSW({ immediate: true })).catch(() => {});
}
