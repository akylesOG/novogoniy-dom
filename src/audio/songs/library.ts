/** Lazy chunk: every built-in song's data + the renderer. Loaded by src/radio/builtin.ts on first use. */
import deck from './deck';
import jingle from './jingle';
import shchedryk from './shchedryk';
import silent from './silent';
import sugarplum from './sugarplum';
import tannenbaum from './tannenbaum';
import wewish from './wewish';
import yolochka from './yolochka';
import type { SongDef } from './types';

export const LIBRARY: Record<string, SongDef> = Object.fromEntries(
  [jingle, yolochka, silent, deck, sugarplum, wewish, tannenbaum, shchedryk].map((s) => [s.id, s]),
);

/** Bump when instruments / mixing change in a way that should re-render cached songs. */
export const RENDER_VERSION = 1;

/** Cache key for a song: changes whenever its data (or the renderer version) changes. */
export function songVersion(id: string): string {
  const s = `${RENDER_VERSION}|${JSON.stringify(LIBRARY[id])}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(36);
}

export { playLive, renderParallelism, renderSongWav, SONG_SR, type LiveSong, type RenderStats } from './render';
