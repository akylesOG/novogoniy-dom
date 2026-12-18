/**
 * Pure helpers (no DOM) — unit-tested in tests/unit/radio.test.ts.
 */

const KNOWN_TYPES: Record<string, string> = {
  m4a: 'audio/mp4', mp4: 'audio/mp4', aac: 'audio/aac', mp3: 'audio/mpeg', wav: 'audio/wav', wave: 'audio/wav',
  ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg', flac: 'audio/flac', caf: 'audio/x-caf', aif: 'audio/aiff', aiff: 'audio/aiff',
};

export function extOf(name: string): string {
  const m = /\.([a-z0-9]{1,5})$/i.exec(name.trim());
  return m ? m[1].toLowerCase() : '';
}

/** MIME type for a picked file: the browser's own if it has one (iOS often leaves it empty), else from the extension. */
export function audioType(name: string, type: string): string | null {
  if (type && type.startsWith('audio/')) return type;
  if (type === 'video/mp4' || type === 'video/quicktime') return 'audio/mp4'; // some pickers label .m4a like this
  return KNOWN_TYPES[extOf(name)] ?? null;
}

/**
 * Song title (and artist) from a file name:
 *   "Frank Sinatra — Have Yourself a Merry Little Christmas.m4a" → { artist: 'Frank Sinatra', title: 'Have Yourself…' }
 *   "03. Jingle_Bells.mp3" → { title: 'Jingle Bells' }
 * Splits on the first " — ", " – " or " - " (spaces required, so "Jay-Z" or "Rock-a-bye" stay whole).
 */
export function parseSongName(fileName: string): { title: string; artist?: string } {
  let s = fileName.trim();
  if (extOf(s)) s = s.replace(/\.[a-z0-9]{1,5}$/i, '');
  s = s.replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
  const numbered = /^\d{1,3}\s*[.)-]?\s+(?=\S)/.exec(s);
  if (numbered && s.length > numbered[0].length) s = s.slice(numbered[0].length);
  const m = /^(.+?)\s+[—–-]\s+(.+)$/.exec(s);
  if (m && m[1].trim() && m[2].trim()) return { artist: m[1].trim(), title: m[2].trim() };
  return { title: s || fileName };
}

/** Russian-aware plural pick: plural(5, ['песня', 'песни', 'песен']). */
export function pluralRu(n: number, forms: [string, string, string]): string {
  const a = Math.abs(n) % 100, b = a % 10;
  if (a > 10 && a < 20) return forms[2];
  if (b > 1 && b < 5) return forms[1];
  if (b === 1) return forms[0];
  return forms[2];
}

/** Fisher–Yates shuffle; `avoidFirst` never comes first (no song twice in a row across reshuffles). */
export function shuffled<T>(items: T[], avoidFirst?: T, rnd: () => number = Math.random): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  if (a.length > 1 && avoidFirst !== undefined && a[0] === avoidFirst) [a[0], a[1]] = [a[1], a[0]];
  return a;
}
