/**
 * AUDIO CONTENT (owned by the Audio agent). Imported once by main.ts.
 * Registers SFX recipes, instruments and music tracks into the core engine.
 * Everything is synthesized at runtime with WebAudio — no audio files.
 *
 * Required SFX names (chores rely on these):
 *   tap, success, star, pop, crunch, scrape, clink, chop, grate, squish, pour, peel, sizzle,
 *   bell, whoosh, sparkle, chime, firework, splat, thud, paper, fire, gulp, wrong (soft, never harsh)
 * Extra SFX: snowstep, drop, lid, can-open, stir, switch, tick, crackle, ding, magic
 * Character SFX: fizz (champagne), giggle (neighbour kids), caw (crow), sand (shovel steps),
 *   plug (tree lights), hiss (sled runners, retriggered), jingle (sleigh-bell flourish),
 *   roll (snowman ball), cheer (kid cheers — played by kid.cheer(), throttled, see MIN_GAP_MS)
 * Tracks: 'hub' (calm music box, «В лесу родилась ёлочка»), 'finale' (festive, Jingle Bells),
 *         'kitchen' (light, original), 'night' (very sparse, original)
 * Instruments: musicbox, celesta, softbass, pad, sleigh
 *
 * Usage: audio.play('crunch', { pitch: 1.1, volume: 0.8 }); audio.playMusic('hub');
 * opts.pitch multiplies all frequencies; each call adds ±1–5 % natural random variation.
 */
import { audio } from '../core/audio';
import { installAudioDebug } from './debug';
import { instruments } from './instruments';
import { tracks } from './music';
import { recipes, run } from './sfx';

/** Sounds that may be requested in quick succession (e.g. kid.cheer() on a loop) but shouldn't repeat that often. */
const MIN_GAP_MS: Record<string, number> = { cheer: 6000, giggle: 350, caw: 350 };
const lastAt = new Map<string, number>();

for (const name of Object.keys(recipes)) {
  const gap = MIN_GAP_MS[name] ?? 0;
  audio.registerSfx(name, (ctx, out, { volume, pitch }) => {
    if (gap) {
      const now = performance.now();
      if (now - (lastAt.get(name) ?? -Infinity) < gap) return;
      lastAt.set(name, now);
    }
    run(name, ctx, out, volume, pitch);
  });
}
for (const [name, fn] of Object.entries(instruments)) audio.registerInstrument(name, fn);
for (const t of tracks) audio.registerTrack(t);

installAudioDebug();

export { REQUIRED_SFX } from './sfx';
