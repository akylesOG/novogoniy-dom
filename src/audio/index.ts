/**
 * AUDIO CONTENT (owned by the Audio agent). Imported once by main.ts.
 * Registers SFX recipes, instruments and music tracks into the core engine.
 * Everything is synthesized at runtime with WebAudio — no audio files.
 *
 * Required SFX names (chores rely on these):
 *   tap, success, star, pop, crunch, scrape, clink, chop, grate, squish, pour, peel, sizzle,
 *   bell, whoosh, sparkle, chime, firework, splat, thud, paper, fire, gulp, wrong (soft, never harsh)
 * Extra SFX: snowstep, drop, lid, can-open, stir, switch, tick, crackle, ding, magic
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

for (const name of Object.keys(recipes)) {
  audio.registerSfx(name, (ctx, out, { volume, pitch }) => run(name, ctx, out, volume, pitch));
}
for (const [name, fn] of Object.entries(instruments)) audio.registerInstrument(name, fn);
for (const t of tracks) audio.registerTrack(t);

installAudioDebug();

export { REQUIRED_SFX } from './sfx';
