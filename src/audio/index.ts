/**
 * AUDIO CONTENT (owned by the Audio agent). Imported once by main.ts.
 * Registers SFX recipes, instruments and music tracks into the core engine.
 *
 * Required SFX names (chores rely on these; add more freely):
 *   tap, success, star, pop, crunch, scrape, clink, chop, grate, squish, pour, peel, sizzle,
 *   bell, whoosh, sparkle, chime, firework, splat, thud, paper, fire, gulp, wrong (soft, never harsh)
 * Required tracks: 'hub' (calm music box), 'finale' (festive)
 *
 * Placeholder implementations below are intentionally minimal.
 */
import { audio, type SfxFn } from '../core/audio';

const blip = (f0: number, f1: number, dur: number, type: OscillatorType = 'sine', vol = 0.25): SfxFn =>
  (ctx, out, { volume, pitch }) => {
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0 * pitch, t);
    o.frequency.exponentialRampToValueAtTime(f1 * pitch, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol * volume, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + dur + 0.05);
  };

audio.registerSfx('tap', blip(700, 900, 0.07, 'sine', 0.15));
audio.registerSfx('success', blip(523, 1046, 0.4, 'triangle', 0.25));
audio.registerSfx('star', blip(880, 1320, 0.25, 'sine', 0.25));
audio.registerSfx('wrong', blip(330, 280, 0.2, 'sine', 0.15));
