import type { SongDef } from './types';

/**
 * Dance of the Sugar Plum Fairy — P. I. Tchaikovsky, The Nutcracker (1892). E minor, 2/4, Andante ma non troppo.
 * The opening pizzicato pattern and the celesta theme (with its harmony and the bass runs) — simplified to a
 * music-box-sized ensemble; the instrumentation is ours.
 */
const song: SongDef = {
  id: 'sugarplum',
  bpm: 76,
  meter: 2,
  rit: 4,
  parts: {
    intro: {
      bars: 4,
      lines: {
        i1: 'r:.5 B3 r C4 r C#4 r C4 r B3 r C4 r C#4 r C4',
        i2: 'r:.5 E4 r F#4 r G4 r D#4 r E4 r F#4 r G4 r D#4',
        i3: 'r:.5 G3 r A3 r A#3 r A3 r G3 r A3 r A#3 r A3',
        bass: 'E3:.5 r E3 r E3 r E3 r E3 r E3 r E3 r E3 r:.5',
      },
    },
    theme: {
      bars: 16,
      mel: 'r:.5 G5:.25 E5 G5:.5 F#5 D#5 E5 D5:.25 D5 D5:.5 C#5:.25 C#5 C#5:.5 C5:.25 C5 C5:.5 B4:.25 E5 C5 E5 B4:.5 r:1 G4:.25 E4 G4:.5 F#4 C5 B4 G5:.25 G5 G5:.5 F#5:.25 F#5 F#5:.5 E5:.25 E5 E5:.5 D#5:.25 F#5 E5 F#5 D#5:.5 r:1 G5:.25 E5 G5:.5 F#5 D#5 E5 D5:.25 D5 D5:.5 C#5:.25 C#5 C#5:.5 C5:.25 C5 C5:.5 B4:.25 E5 C5 E5 B4:.5 r:1 E5:.25 C#5 E5:.5 D#5 r D5:.25 B4 D5:.5 C#5 r C5:.25 A4 C5:.5 B4 r B3:.125 D#4 F#4 B4 E5:.5 r:.5',
      lines: {
        h1: 'r:.5 B4:.25 E5 B4:.5 A4 F#4 G4 G#4:.25 G#4 G#4:.5 G4:.25 G4 G4:.5 F#4:.25 F#4 F#4:.5 B4:.25 G4 C5 F#4 B4:.5 r:1 C4:.25 E4 C4:.5 C4 F#4 G4 C#5:.25 C#5 C#5:.5 B4:.25 B4 B4:.5 A#4:.25 A#4 A#4:.5 B4:.25 F#4 A#4 F#4 F#4:.5 B3:.125 A3 G3 F#3 E3:.5 B4:.25 E5 B4:.5 A4 F#4 G4 G#4:.25 G#4 G#4:.5 G4:.25 G4 G4:.5 F#4:.25 F#4 F#4:.5 B4:.25 G4 C5 F#4 B4:.5 r:1 A#4:.25 F#4 A#4:.5 B4 r G#4:.25 E4 G#4:.5 A4 r F#4:.25 D4 F#4:.5 G4 r B3 E4 r:.5',
        h2: 'r:.5 E4:.25 G4 E4:.5 E4 C4 C#4 F4:.25 F4 F4:.5 E4:.25 E4 E4:.5 D#4:.25 D#4 D#4:.5 E4:.25 B3 E4 A3 E4:.5 E4:.125 D4 C4 B3 A#3:1 r D#4:.5 E4 A#4:.25 A#4 A#4:.5 F#4:.25 F#4 F#4:.5 F#4:.25 F#4 F#4:.5 F#4:.25 D#4 F#4 A#4 B4:.5 r:1 E4:.25 G4 E4:.5 E4 C4 C#4 F4:.25 F4 F4:.5 E4:.25 E4 E4:.5 D#4:.25 D#4 D#4:.5 E4:.25 B3 E4 A3 E4:.5 r:1 C#4:.25 E4 C#4:.5 F#4 r B3:.25 D4 B3:.5 E4 r A3:.25 C4 A3:.5 D4 r B3 E3 B3',
        bass: 'E3:.5 r E3 r E3 r E3 r E3 r E3 r E3 E3 E3 E3:.125 D3 C3 B2 A#2:1 A2 G3 F#3 F#3:.5 r F#3 r B2 C3 B2 B3:.125 A3 G3 F#3 E3:.5 r E3 r E3 r E3 r E3 r E3 r E3 E3 E3 G3:.125 F#3 E3 D3 C#3:1 r:.5 F#3:.125 E3 D#3 C#3 B2:1 r:.5 E3:.125 D3 C#3 B2 A2:1 r:.5 D3:.125 C3 B2 A2 G2:.5 B2 E3 B2',
      },
    },
  },
  form: [
    { part: 'intro', lines: [{ name: 'i1', inst: 'pizz', vel: 0.5 }, { name: 'i2', inst: 'pizz', vel: 0.5 }, { name: 'i3', inst: 'pizz', vel: 0.45 }, { name: 'bass', inst: 'pizz', vel: 0.7 }, { name: 'bass', inst: 'softbass', oct: -1, vel: 0.45 }] },
    { part: 'theme', lead: 'celesta', leadOct: 1, lines: [{ name: 'h1', inst: 'pizz', vel: 0.38 }, { name: 'h2', inst: 'pizz', vel: 0.34 }, { name: 'bass', inst: 'pizz', vel: 0.7 }, { name: 'bass', inst: 'softbass', oct: -1, vel: 0.45 }] },
    { part: 'theme', lead: 'musicbox', leadOct: 1, dbl: 'celesta', dblOct: 0, dblVel: 0.35, lines: [{ name: 'h1', inst: 'harp', vel: 0.32 }, { name: 'h2', inst: 'harp', vel: 0.3 }, { name: 'bass', inst: 'pizz', vel: 0.65 }, { name: 'bass', inst: 'softbass', oct: -1, vel: 0.5 }] },
    { part: 'intro', lines: [{ name: 'i1', inst: 'harp', vel: 0.45 }, { name: 'i2', inst: 'harp', vel: 0.45 }, { name: 'i3', inst: 'harp', vel: 0.4 }, { name: 'bass', inst: 'pizz', vel: 0.7 }] },
    { part: 'theme', lead: 'celesta', leadOct: 1, dbl: 'glock', dblOct: 2, dblVel: 0.16, lines: [{ name: 'h1', inst: 'pizz', vel: 0.38 }, { name: 'h2', inst: 'epiano', vel: 0.3 }, { name: 'bass', inst: 'pizz', vel: 0.7 }, { name: 'bass', inst: 'softbass', oct: -1, vel: 0.5 }] },
  ],
  end: { chord: 'Em', beats: 4, inst: 'celesta', bell: 88 },
};
export default song;
