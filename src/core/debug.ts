/**
 * Debug URL params. Read once at startup.
 *   ?scene=<key>       jump straight to a scene (e.g. hub, chore:olivier)
 *   ?time=21:30        fake local clock time
 *   ?date=2026-12-31   fake local date
 *   ?lang=ru|en        force language
 *   ?reset=1           wipe the save before boot
 *   ?stars=999         set star balance
 *   ?debug=1           FPS + hit areas
 *   ?mute=1            start muted
 */
export interface DebugParams {
  scene?: string;
  time?: { h: number; m: number };
  date?: { y: number; mo: number; d: number };
  lang?: 'ru' | 'en';
  reset: boolean;
  stars?: number;
  debug: boolean;
  mute: boolean;
}

export function parseDebug(search: string): DebugParams {
  const q = new URLSearchParams(search);
  const out: DebugParams = { reset: q.get('reset') === '1', debug: q.get('debug') === '1', mute: q.get('mute') === '1' };
  const scene = q.get('scene');
  if (scene) out.scene = scene;
  const time = q.get('time')?.match(/^(\d{1,2}):(\d{2})$/);
  if (time) out.time = { h: Number(time[1]), m: Number(time[2]) };
  const date = q.get('date')?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (date) out.date = { y: Number(date[1]), mo: Number(date[2]), d: Number(date[3]) };
  const lang = q.get('lang');
  if (lang === 'ru' || lang === 'en') out.lang = lang;
  const stars = q.get('stars');
  if (stars && /^\d+$/.test(stars)) out.stars = Number(stars);
  return out;
}

export const debug: DebugParams =
  typeof location !== 'undefined' ? parseDebug(location.search) : { reset: false, debug: false, mute: false };

/** Playwright hook: scenes call this at the end of create() so screenshot scripts know when to shoot. */
export function markSceneReady(key: string): void {
  if (typeof window !== 'undefined') (window as unknown as { __sceneReady?: string }).__sceneReady = key;
}
