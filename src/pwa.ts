import { debug } from './core/debug';
import { t } from './core/i18n';

/**
 * Register the service worker (offline + home-screen). Skipped in dev and when debug params are used.
 *
 * Update flow (registerType 'prompt' in vite.config.ts): a new deploy is downloaded in the background and WAITS.
 * It is applied (skipWaiting + one reload) only at a safe moment, so a running game never mixes old code with
 * new assets and a kid is never yanked out of a chore:
 *   - right away if we're still on the title screen (typical: fresh launch → update found within a second or two);
 *   - otherwise the next time the app goes to the background, or when the player taps «Есть новое!» on the map.
 * On the title screen and the map a small pill says that a new version is on its way, so that nobody closes the
 * game halfway or wonders why a new place is missing.
 * We check for an update on every launch, and again whenever the app comes back (iOS keeps home-screen apps
 * suspended for days).
 */
export function registerPWA(): void {
  if (import.meta.env.DEV || debug.scene || debug.debug) return;
  if (!('serviceWorker' in navigator)) return;
  void import('virtual:pwa-register').then(({ registerSW }) => {
    let pending = false, loading = false;
    const at = () => (window as unknown as { __sceneReady?: string }).__sceneReady;
    const onTitle = () => at() === 'start';
    const pill = document.createElement('button');
    pill.id = 'ny-update';
    document.body.appendChild(pill);
    const show = () => {
      const on = (pending || loading) && (onTitle() || at() === 'map');
      pill.style.display = on ? 'block' : 'none';
      if (!on) return;
      pill.classList.toggle('ready', pending);
      const text = t(pending ? 'update.ready' : 'update.loading');
      if (pill.textContent !== text) pill.textContent = text;
    };
    const apply = () => { if (pending) { pending = false; show(); void updateSW(true); } };
    pill.addEventListener('click', apply);
    /** a new version is being downloaded (never on the very first visit: nothing old is running then) */
    const watch = (reg: ServiceWorkerRegistration) => {
      const w = reg.installing;
      if (!w || !navigator.serviceWorker.controller) return;
      loading = true; show();
      w.addEventListener('statechange', () => { loading = w.state === 'installing'; show(); });
    };
    const updateSW = registerSW({
      immediate: true,
      onNeedRefresh() {
        pending = true; show();
        if (onTitle() || document.visibilityState === 'hidden') apply();
      },
      onRegisteredSW(_url, reg) {
        if (!reg) return;
        // Check right away on every launch (browsers throttle their own navigation-time checks).
        reg.addEventListener('updatefound', () => watch(reg));
        watch(reg);
        setInterval(show, 500); // scenes come and go
        void reg.update().catch(() => {});
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'hidden') apply();
          else void reg.update().catch(() => {});
        });
      },
    });
  }).catch(() => {});
}
