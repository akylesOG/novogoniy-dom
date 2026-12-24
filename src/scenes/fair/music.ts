import { audio, type Note } from '../../core/audio';
import type { FairTune } from '../../fair';

/** The fair's own waltz, the voice of the street organ, and the player's tune on it. All original. */
let ready = false;
const oompah = (roots: number[]): Note[] => roots.flatMap((r): Note[] => [[r, 1, 0.7], [null, 2]]), chords = (list: [number, number][]): Note[][] => [0, 1].map((k) => list.flatMap((c): Note[] => [[null, 1], [c[k], 1, 0.45], [c[k], 1, 0.35]]));
const R = [43, 38, 40, 35, 36, 43, 45, 38, 43, 38, 40, 35, 36, 38, 43, 43], C: [number, number][] = [[59, 62], [60, 66], [59, 64], [59, 66], [60, 64], [59, 62], [61, 67], [60, 66], [59, 62], [60, 66], [59, 64], [59, 66], [60, 64], [60, 66], [59, 62], [59, 62]];
const MEL: Note[] = [[74, 2, 0.7], [79, 1, 0.6], [78, 1, 0.6], [76, 1], [74, 1], [76, 2, 0.7], [71, 1, 0.6], [74, 3, 0.7], [72, 1], [76, 1], [79, 1], [83, 2, 0.8], [79, 1], [81, 1], [79, 1], [76, 1], [74, 3, 0.7], [74, 2, 0.7], [79, 1, 0.6], [81, 1], [79, 1], [78, 1], [83, 2, 0.8], [79, 1], [78, 3, 0.7], [76, 1], [79, 1], [84, 1], [83, 1], [81, 1], [78, 1], [79, 3, 0.8], [null, 3]];
const DEFAULT: FairTune = { bpm: 138, n: [[67, 1], [71, 1], [74, 1], [79, 2], [78, 1], [76, 1], [72, 1], [76, 1], [74, 3], [69, 1], [72, 1], [76, 1], [78, 2], [76, 1], [74, 1], [71, 1], [69, 1], [67, 3]] };
export function registerFairMusic(tune: FairTune | null): void {
  if (!ready) { ready = true;
    audio.registerInstrument('fair.reed', (ctx, out, f, t, dur, vel) => { const g = ctx.createGain(), lp = ctx.createBiquadFilter(), d = Math.max(0.12, dur * 0.94); lp.type = 'lowpass'; lp.frequency.value = Math.min(5200, f * 5); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.085 * vel, t + 0.035); g.gain.setValueAtTime(0.075 * vel, t + d - 0.05); g.gain.linearRampToValueAtTime(0, t + d + 0.04); lp.connect(g).connect(out); for (const [m, c, ty] of [[1, 5, 'square'], [1, -6, 'triangle'], [2, 2, 'triangle']] as const) { const o = ctx.createOscillator(); o.type = ty; o.frequency.value = f * m; o.detune.value = c; o.connect(lp); o.start(t); o.stop(t + d + 0.06); } });
    audio.registerTrack({ id: 'fair', bpm: 126, gapBeats: 3, voices: [{ instrument: 'musicbox', volume: 0.72, notes: MEL }, { instrument: 'celesta', volume: 0.4, notes: MEL.map(([m, l, v]): Note => [m === null ? null : m - 12, l, (v ?? 0.6) * 0.7]) }, { instrument: 'softbass', volume: 0.6, notes: oompah(R) }, ...chords(C).map((notes) => ({ instrument: 'musicbox', volume: 0.3, notes })), { instrument: 'sleigh', volume: 0.14, notes: R.flatMap((): Note[] => [[null, 1], [96, 1, 0.4], [96, 1, 0.3]]) }] });
  }
  const q = tune ?? DEFAULT, len = q.n.reduce((a, n) => a + n[1], 0), bars = Math.ceil(len / 3), low = q.n.find((n) => n[0] !== null)![0]!;
  audio.registerTrack({ id: 'fair.organ', bpm: q.bpm, gapBeats: 3, voices: [{ instrument: 'fair.reed', volume: 1.2, notes: q.n.map(([m, l]): Note => [m, l, 0.9]) }, { instrument: 'fair.reed', volume: 0.6, notes: Array.from({ length: bars }, (_, i): Note[] => [[((low + (i % 4 === 2 ? 5 : i % 4 === 3 ? 7 : 0)) % 12) + 43, 1, 0.8], [null, 2]]).flat() }] });
}
