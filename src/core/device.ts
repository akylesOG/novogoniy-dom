/**
 * Device facts, read once. Real platform checks (user agent + iPadOS-as-Mac), never "has touch" — Android phones,
 * touch laptops and iPhones all have touch but behave very differently.
 */
const nav: (Navigator & { standalone?: boolean; deviceMemory?: number }) | undefined =
  typeof navigator !== 'undefined' ? navigator : undefined;
const ua = nav?.userAgent ?? '';
const mm = (q: string) => typeof matchMedia !== 'undefined' && matchMedia(q).matches;

/** iPhone / iPad / iPod (iPadOS 13+ pretends to be a Mac but has multi-touch). Any browser — all are WebKit there. */
export const isIOS = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && (nav?.maxTouchPoints ?? 0) > 1);
export const isAndroid = /Android/i.test(ua);

/** Running as an installed home-screen app (iOS standalone, Android PWA / TWA). */
export function isStandalone(): boolean {
  return nav?.standalone === true || mm('(display-mode: standalone)') || mm('(display-mode: fullscreen)');
}

/** A phone (not a tablet / desktop): touch-first and the short screen side under 600 CSS px. */
export function isPhone(): boolean {
  if (typeof screen === 'undefined') return false;
  const short = Math.min(screen.width, screen.height);
  return short > 0 && short < 600 && (mm('(pointer: coarse)') || isIOS || isAndroid);
}

/**
 * Weaker Android phones (≤ 4 cores or ≤ 3 GB RAM where the browser tells us). iPhones never count: Safari hides
 * deviceMemory and the GPU is fine. Used to turn off WebGL multisampling (fill-rate) — the canvas is already
 * capped at 720 × H backing pixels on every device, see core/quality.ts for the picture quality built on top.
 */
export const lowEnd = !isIOS && ((nav?.hardwareConcurrency ?? 8) <= 4 || (nav?.deviceMemory ?? 8) <= 3);
