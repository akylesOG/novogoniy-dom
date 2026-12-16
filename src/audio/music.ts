/**
 * Music tracks — public-domain melodies (own arrangements) + original tunes.
 *
 *  hub     «В лесу родилась ёлочка» — melody Leonid Bekman (1903), public domain. F major, 2/4,
 *          music box → celesta variation, soft bass + pad. Lullaby tempo.
 *  finale  "Jingle Bells" — James Lord Pierpont (1857), public domain. G major, chorus first (it starts at «С Новым годом!») then verse,
 *          music box + celesta, oom-pah bass, sleigh bells.
 *  kitchen original light cheerful tune (C major).
 *  night   original very sparse celesta + pad (A minor).
 *
 * Notes are MIDI numbers (60 = C4); lengths in beats (quarter note = 1 beat).
 */
import type { MusicTrack, Note } from '../core/audio';

type Chord = [name: string, beats: number];

const ROOT: Record<string, [root: number, fifth: number]> = {
  F: [41, 48], C: [48, 43], C7: [48, 43], Bb: [46, 41], G: [43, 50], D7: [38, 45], A7: [45, 40],
  Am: [45, 52], Dm: [50, 57], E: [40, 47], 'C/': [48, 55], 'F/': [41, 48],
};
const VOICING: Record<string, [number, number, number]> = {
  F: [53, 57, 60], C: [55, 60, 64], C7: [52, 55, 58], Bb: [50, 53, 58], G: [55, 59, 62], D7: [54, 57, 60],
  A7: [55, 57, 61], Am: [57, 60, 64], Dm: [53, 57, 62], E: [56, 59, 64], 'C/': [55, 60, 64], 'F/': [53, 57, 60],
};

/** One pad voice per chord tone (the sequencer voices are monophonic). */
const padVoices = (chords: Chord[], vel = 0.7): Note[][] =>
  [0, 1, 2].map((i) => chords.map(([c, b]) => [VOICING[c][i], b, vel] as Note));

/** Bass patterns per chord. */
const bassHalf = (chords: Chord[], vel = 0.6): Note[] => chords.map(([c, b]) => [ROOT[c][0], b, vel] as Note);
const bassRootFifth = (chords: Chord[], vel = 0.6): Note[] =>
  chords.flatMap(([c, b]) => {
    const out: Note[] = [];
    for (let i = 0; i < b; i++) out.push([ROOT[c][i % 2], 1, i % 2 ? vel * 0.75 : vel]);
    return out;
  });
const bassBounce = (chords: Chord[], vel = 0.6): Note[] =>
  chords.flatMap(([c, b]) => {
    const out: Note[] = [];
    for (let i = 0; i < b; i++) out.push([ROOT[c][i % 2], 0.5, i % 2 ? vel * 0.8 : vel], [null, 0.5]);
    return out;
  });
const up = (notes: Note[], semis: number, velMul = 1): Note[] =>
  notes.map(([m, l, v]) => [m === null ? null : m + semis, l, (v ?? 0.8) * velMul]);
const rest = (beats: number): Note[] => [[null, beats]];

// ───────────────────────── «В лесу родилась ёлочка» (F major, written octave) ─────────────────────────
// ле-су ро-ди-лась ё-лоч-ка | в ле-су о-на рос-ла | зи-мой и ле-том строй-на-я | зе-лё-на-я бы-ла
const E = 0.5;
const yolochkaA: Note[] = [
  [60, E, 0.85], [69, E], [69, E], [67, E], [69, E], [65, E], [60, E], [60, E],     // C A A G | A F C C
  [60, E, 0.85], [69, E], [69, E], [70, E], [67, 1], [72, 1, 0.85],                  // C A A B♭ | G  C'
  [72, E, 0.85], [74, E], [74, E], [70, E], [70, E], [69, E], [67, E], [65, E],     // C' D' D' B♭ | B♭ A G F
  [60, E, 0.85], [69, E], [69, E], [70, E], [67, 1], [65, 1, 0.75],                  // C A A B♭ | G  F
];
/** Variation: passing notes into the long tones, leading-tone cadence. */
const yolochkaB: Note[] = [
  [60, E, 0.8], [69, E], [69, E], [67, E], [69, E], [65, E], [60, E], [60, E],
  [60, E, 0.8], [69, E], [69, E], [70, E], [67, E], [69, E], [72, 1, 0.85],
  [72, E, 0.85], [74, E], [74, E], [70, E], [70, E], [69, E], [67, E], [65, E],
  [60, E, 0.8], [69, E], [69, E], [70, E], [67, E], [64, E], [65, 1, 0.7],
];
const yolochkaChords: Chord[] = [['F', 2], ['F', 2], ['F', 2], ['C7', 2], ['Bb', 2], ['F', 2], ['F', 2], ['C7', 1], ['F', 1]];
/** Music-box echoes in the variation: one soft high chord tone at the end of each bar. */
const echoes: Note[] = [
  [null, 1.5], [89, E, 0.45], [null, 1.5], [84, E, 0.4], [null, 1.5], [89, E, 0.45], [null, 1.5], [88, E, 0.45],
  [null, 1.5], [86, E, 0.45], [null, 1.5], [89, E, 0.4], [null, 1.5], [84, E, 0.4], [null, 1], [89, 1, 0.4],
];

const hub: MusicTrack = {
  id: 'hub',
  bpm: 72,
  gapBeats: 4,
  voices: [
    { instrument: 'musicbox', volume: 0.9, notes: [...up(yolochkaA, 12, 0.9), ...rest(16)] },
    { instrument: 'celesta', volume: 0.95, notes: [...rest(16), ...up(yolochkaB, 12, 0.85)] },
    { instrument: 'musicbox', volume: 0.6, notes: [...rest(16), ...echoes] },
    { instrument: 'softbass', volume: 0.75, notes: [...bassHalf(yolochkaChords, 0.55), ...bassRootFifth(yolochkaChords, 0.5)] },
    ...padVoices([...yolochkaChords, ...yolochkaChords], 0.6).map((notes) => ({ instrument: 'pad', volume: 0.8, notes })),
  ],
};

// ───────────────────────── "Jingle Bells" (G major, written octave) ─────────────────────────
const verse: Note[] = [
  [62, 1], [71, 1], [69, 1], [67, 1], [62, 3], [62, E], [62, E],      // Dashing through the snow, in a
  [62, 1], [71, 1], [69, 1], [67, 1], [64, 4],                        // one-horse open sleigh
  [64, 1], [72, 1], [71, 1], [69, 1], [66, 4],                        // o'er the fields we go
  [74, 1], [74, 1], [72, 1], [69, 1], [71, 4],                        // laughing all the way
  [62, 1], [71, 1], [69, 1], [67, 1], [62, 4],                        // bells on bobtail ring
  [62, 1], [71, 1], [69, 1], [67, 1], [64, 3], [64, 1],               // making spirits bright, what
  [64, 1], [72, 1], [71, 1], [69, 1], [74, 1], [74, 1], [74, 1], [74, 1], // fun it is to ride and sing a
  [76, 1], [74, 1], [72, 1], [69, 1], [67, 2], [74, 2],               // sleighing song tonight, oh
];
const chorusHead: Note[] = [
  [71, 1, 0.9], [71, 1], [71, 2], [71, 1, 0.9], [71, 1], [71, 2],      // Jingle bells, jingle bells
  [71, 1, 0.9], [74, 1], [67, 1.5], [69, E], [71, 4],                  // jingle all the way
  [72, 1, 0.9], [72, 1], [72, 1.5], [72, E], [72, 1], [71, 1], [71, 1], [71, E], [71, E], // oh what fun it is to ride in a
];
const chorus: Note[] = [
  ...chorusHead,
  [71, 1], [69, 1], [69, 1], [71, 1], [69, 2], [74, 2],               // one-horse open sleigh, hey!
  ...chorusHead,
  [74, 1], [74, 1], [72, 1], [69, 1], [67, 4, 0.9],                   // one-horse open sleigh
];
const verseChords: Chord[] = [
  ['G', 4], ['G', 4], ['G', 4], ['C', 4], ['C', 4], ['D7', 4], ['D7', 4], ['G', 4],
  ['G', 4], ['G', 4], ['G', 4], ['C', 4], ['C', 4], ['D7', 4], ['D7', 4], ['G', 2], ['D7', 2],
];
const chorusChords: Chord[] = [
  ['G', 4], ['G', 4], ['G', 4], ['G', 4], ['C', 4], ['G', 4], ['A7', 4], ['D7', 4],
  ['G', 4], ['G', 4], ['G', 4], ['G', 4], ['C', 4], ['G', 4], ['D7', 4], ['G', 4],
];
// The finale starts right at «С Новым годом!», so the loop opens with the festive chorus.
const jingleChords = [...chorusChords, ...verseChords];
const sleighBar: Note[] = [[84, 1, 0.7], [84, 1, 0.4], [84, 1, 0.7], [84, E, 0.4], [84, E, 0.55]];
const sleighVerse: Note[] = Array.from({ length: 16 }, () => sleighBar.map(([m, l, v]) => [m, l, (v ?? 0.5) * 0.7] as Note)).flat();
const sleighChorus: Note[] = Array.from({ length: 16 }, () => sleighBar).flat();
const jingleMelody = [...chorus, ...verse];

const finale: MusicTrack = {
  id: 'finale',
  bpm: 116,
  gapBeats: 2,
  voices: [
    { instrument: 'musicbox', volume: 0.85, notes: up(jingleMelody, 12, 0.85) },
    { instrument: 'celesta', volume: 0.6, notes: up(jingleMelody, 0, 0.7) },
    { instrument: 'softbass', volume: 0.7, notes: bassRootFifth(jingleChords, 0.6) },
    { instrument: 'sleigh', volume: 0.55, notes: [...sleighChorus, ...sleighVerse] },
    ...padVoices(jingleChords, 0.5).map((notes) => ({ instrument: 'pad', volume: 0.6, notes })),
  ],
};

// ───────────────────────── kitchen (original) ─────────────────────────
const kA: Note[] = [
  [76, E, 0.85], [79, E], [84, E], [79, E], [81, E], [79, E], [76, 1],
  [77, E, 0.85], [81, E], [86, E], [81, E], [79, E], [77, E], [74, 1],
];
const kitchenMelody: Note[] = [
  ...kA,
  [76, E, 0.85], [79, E], [84, E], [88, E], [86, E], [84, E], [81, 1],
  [79, E], [76, E], [77, E], [74, E], [72, 1, 0.8], [null, 1],
  ...kA,
  [81, E, 0.85], [84, E], [89, E], [84, E], [83, E], [86, E], [79, 1],
  [88, E], [86, E], [84, E], [83, E], [84, 1, 0.8], [null, 1],
];
const kitchenChords: Chord[] = [
  ['C', 2], ['Am', 2], ['Dm', 2], ['G', 2], ['C', 2], ['F', 2], ['G', 2], ['C', 2],
  ['C', 2], ['Am', 2], ['Dm', 2], ['G', 2], ['F', 2], ['G', 2], ['G', 2], ['C', 2],
];
const kitchen: MusicTrack = {
  id: 'kitchen',
  bpm: 104,
  gapBeats: 2,
  voices: [
    { instrument: 'musicbox', volume: 0.8, notes: up(kitchenMelody, 0, 0.8) },
    { instrument: 'softbass', volume: 0.75, notes: bassBounce(kitchenChords, 0.6) },
    { instrument: 'sleigh', volume: 0.25, notes: Array.from({ length: 32 }, () => [[null, E], [96, E, 0.5]] as Note[]).flat() },
    ...padVoices(kitchenChords, 0.45).map((notes) => ({ instrument: 'pad', volume: 0.5, notes })),
  ],
};

// ───────────────────────── night (original, very sparse) ─────────────────────────
const night: MusicTrack = {
  id: 'night',
  bpm: 60,
  gapBeats: 4,
  voices: [
    {
      instrument: 'celesta', volume: 0.8, notes: [
        [76, 2, 0.6], [null, 1], [79, 1, 0.5], [81, 3, 0.6], [null, 1], [76, 2, 0.5], [74, 2, 0.5], [72, 4, 0.55],
        [null, 2], [69, 2, 0.5], [72, 2, 0.5], [74, 3, 0.55], [null, 1], [72, 2, 0.5], [69, 4, 0.5],
      ],
    },
    ...padVoices([['Am', 4], ['F', 4], ['C/', 4], ['G', 4], ['Am', 4], ['F', 4], ['G', 4], ['Am', 4]], 0.55)
      .map((notes) => ({ instrument: 'pad', volume: 0.8, notes })),
    { instrument: 'softbass', volume: 0.5, notes: bassHalf([['Am', 4], ['F', 4], ['C', 4], ['G', 4], ['Am', 4], ['F', 4], ['G', 4], ['Am', 4]], 0.45) },
  ],
};

/** Global music trim so the music always sits under the SFX. */
const MUSIC_TRIM = 0.85;
export const tracks: MusicTrack[] = [hub, finale, kitchen, night].map((t) => ({
  ...t,
  voices: t.voices.map((v) => ({ ...v, volume: (v.volume ?? 1) * MUSIC_TRIM })),
}));

/** Beats in one loop (longest voice), excluding the gap. */
export const loopBeats = (t: MusicTrack) => Math.max(...t.voices.map((v) => v.notes.reduce((s, n) => s + n[1], 0)));
