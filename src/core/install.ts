import { isIOS, isStandalone } from './device';

/**
 * "Install on your phone" helper.
 *  - Android Chrome / Samsung Internet / Edge fire `beforeinstallprompt` (often before the game has even booted):
 *    we keep the event, and the title screen shows a button that calls prompt().
 *  - iOS has no prompt: a one-time tip «Поделиться → На экран „Домой“».
 *  - Nothing at all when already running as the installed app.
 */
interface BIPEvent extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> }

let deferred: BIPEvent | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const TIP_KEY = 'cozy-ny.iosTipSeen';

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // no mini-infobar: our own button instead
    deferred = e as BIPEvent;
    emit();
  });
  window.addEventListener('appinstalled', () => { deferred = null; emit(); });
}

export const install = {
  /** Android-style install prompt is available right now. */
  get canPrompt(): boolean { return !!deferred && !isStandalone(); },
  /** Show the iOS "Share → Add to Home Screen" tip (not installed yet, not shown before). */
  get showIosTip(): boolean {
    if (!isIOS || isStandalone()) return false;
    try { return !localStorage.getItem(TIP_KEY); } catch { return false; }
  },
  markIosTipSeen(): void { try { localStorage.setItem(TIP_KEY, '1'); } catch { /* private mode */ } },
  /** Must be called inside a tap. */
  async prompt(): Promise<boolean> {
    const e = deferred;
    if (!e) return false;
    deferred = null; // an event can prompt only once
    emit();
    try { await e.prompt(); return (await e.userChoice).outcome === 'accepted'; } catch { return false; }
  },
  onChange(fn: () => void): () => void { listeners.add(fn); return () => listeners.delete(fn); },
};
