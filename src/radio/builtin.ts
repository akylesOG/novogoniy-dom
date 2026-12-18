import { SONGS } from '../audio/songs/catalog';
import type { SongMeta } from '../audio/songs/types';
import { lang } from '../core/i18n';
import { getSong, putSong } from './songcache';
import { tt } from './strings';

/**
 * Built-in radio songs («Новогодние мелодии»): public-domain melodies in the game's own arrangements, synthesized
 * by the game's instruments. They ship as note data (a lazy ~50 KB chunk), are rendered to a WAV on the phone the
 * first time they are needed, and kept in a separate IndexedDB cache (./songcache.ts) for the next launches.
 *
 * Rendering: one song at a time in the background (prefetch of the next song, at reduced parallelism), but a song
 * the player is waiting for starts at once with every spare core.
 */

export interface BuiltinTrack {
  id: string;
  builtin: true;
  /** Song id in the library / catalog. */
  songId: string;
  meta: SongMeta;
  readonly title: string;
  readonly artist: string;
  /** The rendered WAV once ready (file-backed when it came from the cache). */
  blob: Blob | null;
}

export const BUILTIN_PREFIX = 'b:';

export const builtinTracks: BuiltinTrack[] = SONGS.map((meta) => ({
  id: BUILTIN_PREFIX + meta.id,
  builtin: true as const,
  songId: meta.id,
  meta,
  get title() { return meta.title[lang()]; },
  get artist() { return meta.composer[lang()] || tt('artistDefault'); },
  blob: null,
}));

export const isBuiltinId = (id: string | null | undefined) => !!id && id.startsWith(BUILTIN_PREFIX);

type Library = typeof import('../audio/songs/library');
let libP: Promise<Library> | null = null;
export function loadLibrary(): Promise<Library> {
  if (!libP) { libP = import('../audio/songs/library'); libP.catch(() => { libP = null; }); }
  return libP;
}

/** Render / cache log (also on window.__radioRenders for tests and on-device checks). */
export interface RenderLog { id: string; ms: number; seconds?: number; events?: number; parts?: number; from: 'cache' | 'render'; bg: boolean }
export const renderLog: RenderLog[] = [];
if (typeof window !== 'undefined') (window as unknown as { __radioRenders: RenderLog[] }).__radioRenders = renderLog;

const fgJobs = new Map<string, Promise<Blob>>();
const bgJobs = new Map<string, { p: Promise<Blob>; started: boolean }>();
/** Background renders wait for this chain (one at a time). */
let bgChain: Promise<unknown> = Promise.resolve();
let fgRunning = 0;

async function produce(t: BuiltinTrack, bg: boolean): Promise<Blob> {
  const t0 = performance.now();
  const lib = await loadLibrary();
  const def = lib.LIBRARY[t.songId];
  if (!def) throw new Error('unknown song ' + t.songId);
  const version = lib.songVersion(t.songId);
  const cached = await getSong(t.songId, version);
  if (cached) {
    renderLog.push({ id: t.songId, ms: Math.round(performance.now() - t0), from: 'cache', bg });
    return cached;
  }
  // a background render never competes with one the player is waiting for
  while (bg && fgRunning > 0) await new Promise((r) => setTimeout(r, 300));
  const parts = bg ? Math.min(2, lib.renderParallelism()) : lib.renderParallelism();
  const { blob, stats } = await lib.renderSongWav(def, lib.SONG_SR, parts);
  renderLog.push({ id: t.songId, ms: Math.round(stats.ms), seconds: Math.round(stats.seconds), events: stats.events, parts: stats.parts, from: 'render', bg });
  if (import.meta.env?.DEV) console.info(`[radio] rendered ${t.songId}: ${Math.round(stats.ms)} ms for ${stats.seconds.toFixed(0)} s (${stats.parts} parts)`);
  await putSong(t.songId, version, blob);
  // prefer the file-backed copy from the cache over keeping megabytes in memory
  return (await getSong(t.songId, version)) ?? blob;
}

function settle(t: BuiltinTrack, p: Promise<Blob>): void {
  p.then((b) => { t.blob = b; }, (e) => { console.warn('[radio] song render failed', t.songId, e); });
}

/**
 * The song's WAV: from memory, the cache, or rendered now. `bg` = a prefetch nobody is waiting for (queued, one at
 * a time, fewer cores). A foreground call starts at once with every spare core — unless that song's background
 * render is already running, which it then simply waits for.
 */
export function ensureSong(t: BuiltinTrack, bg = false): Promise<Blob> {
  if (t.blob) return Promise.resolve(t.blob);
  const fg = fgJobs.get(t.id);
  if (fg) return fg;
  const queued = bgJobs.get(t.id);
  if (bg || queued?.started) {
    if (queued) return queued.p;
    const entry = { p: null as unknown as Promise<Blob>, started: false };
    entry.p = bgChain.then(() => {
      if (t.blob) return t.blob;
      const f = fgJobs.get(t.id);
      if (f) return f;
      entry.started = true;
      return produce(t, true);
    });
    bgChain = entry.p.catch(() => {});
    bgJobs.set(t.id, entry);
    settle(t, entry.p);
    void entry.p.catch(() => {}).finally(() => bgJobs.delete(t.id));
    return entry.p;
  }
  fgRunning++;
  const p = produce(t, false);
  fgJobs.set(t.id, p);
  settle(t, p);
  void p.catch(() => {}).finally(() => { fgRunning--; fgJobs.delete(t.id); });
  return p;
}

/** True while a render for this song is running or queued. */
export const isPreparing = (t: BuiltinTrack) => fgJobs.has(t.id) || bgJobs.has(t.id);

/** Play a built-in song live (fallback while / instead of rendering). */
export async function startLive(t: BuiltinTrack, ctx: AudioContext, dest: AudioNode, from: number, onEnded: () => void) {
  const lib = await loadLibrary();
  return lib.playLive(lib.LIBRARY[t.songId], ctx, dest, from, onEnded);
}

/** Can this browser render offline at all? (Else built-ins play live.) */
export function canRender(): boolean {
  const g = globalThis as unknown as { OfflineAudioContext?: unknown; webkitOfflineAudioContext?: unknown };
  return !!(g.OfflineAudioContext ?? g.webkitOfflineAudioContext);
}
