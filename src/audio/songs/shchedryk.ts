import type { SongDef } from './types';

/**
 * «Щедрик» — Mykola Leontovych (1914/1916, after a Ukrainian New Year folk song). G minor, 3/4.
 * The four-note motif, the voice that rises a third above it, the descending answer and the scale run are
 * Leontovych's; the instrumentation and the order of the sections are ours. (Not the 1936 English lyric version.)
 */
const m = 'Bb4:1 A4:.5 Bb4:.5 G4:1';
const up = 'D5:1 C5:.5 D5:.5 Bb4:1';
const x4 = (s: string) => [s, s, s, s].join(' | ');
const motifChords = 'Gm:3 | Gm/F:3 | Eb:3 | Gm/D:3';

const song: SongDef = {
  id: 'shchedryk',
  bpm: 126,
  meter: 3,
  rit: 6,
  parts: {
    motif: { bars: 4, mel: x4(m), chords: motifChords, lines: { alto: 'G4:3 | F4:3 | Eb4:3 | D4:3', low: x4('Bb3:1 A3:.5 Bb3:.5 G3:1') } },
    up: { bars: 4, mel: x4(up), chords: motifChords, lines: { low: x4(m), alto: 'G4:3 | F4:3 | Eb4:3 | D4:3' } },
    desc: {
      bars: 4,
      mel: 'G5:1 G5:.5 G5 F5 Eb5 | D5:1 D5:.5 D5 C5 Bb4 | C5:1 C5:.5 C5 D5 C5 | G4:1 G4:.5 G4 G4:1',
      chords: 'Cm/Eb:3 | Gm:3 | Cm:3 | Gm:3',
      lines: { low: 'C4:1 C4:.5 C4 C4:1 | D4:1 D4:.5 D4 D4:1 | Eb4:1 Eb4:.5 Eb4 Eb4:1 | D4:1 D4:.5 D4 D4:1' },
    },
    run: {
      bars: 4,
      mel: 'D4:.5 E4 F#4 G4 A4 Bb4 | C5:.5 D5 C5:1 Bb4:1 | D4:.5 E4 F#4 G4 A4 Bb4 | C5:.5 D5 C5:1 Bb4:1',
      chords: 'D:3 | D7:3 | D:3 | D7:3',
      lines: { alto: 'D4:3 | E4:1 F#4 G4 | D4:3 | E4:1 F#4 G4' },
    },
    fin: { bars: 4, mel: x4(m), chords: 'Bb/F:3 | Cm/Eb:3 | Bb/D:3 | Cm:3', lines: { alto: 'D4:3 | C4:3 | F4:3 | Eb4:3' } },
    coda: { bars: 4, mel: `${m} | G4:3 | ${up.replace('Bb4:1', 'G4:1')} | r:3`, chords: 'Gm:3 | Gm:3 | Gm:3 | Gm:3' },
  },
  form: [
    { part: 'motif', lead: 'celesta', leadOct: 1, leadVel: 0.8 },
    { part: 'motif', lead: 'celesta', leadOct: 1, lines: [{ name: 'alto', inst: 'strings', vel: 0.55 }] },
    { part: 'motif', lead: 'celesta', leadOct: 1, lines: [{ name: 'alto', inst: 'strings', vel: 0.6 }], bass: 'waltz', bassInst: 'pizz', bassVel: 0.7 },
    { part: 'up', lead: 'musicbox', leadOct: 1, lines: [{ name: 'low', inst: 'celesta', vel: 0.55 }, { name: 'alto', inst: 'strings', vel: 0.5 }], bass: 'waltz', bassInst: 'pizz', bassVel: 0.7 },
    { part: 'up', lead: 'musicbox', leadOct: 1, lines: [{ name: 'low', inst: 'celesta', vel: 0.6 }], bass: 'root', comp: 'pad', compInst: 'strings', compVel: 0.45 },
    { part: 'desc', lead: 'flute', lines: [{ name: 'low', inst: 'pizz', vel: 0.55 }], bass: 'root', bassVel: 0.65, pad: 'pad', padVel: 0.45 },
    { part: 'run', lead: 'harp', leadOct: 1, leadVel: 0.85, lines: [{ name: 'alto', inst: 'strings', vel: 0.5 }], bass: 'root', bassVel: 0.65 },
    { part: 'fin', lead: 'celesta', leadOct: 1, lines: [{ name: 'alto', inst: 'strings', vel: 0.55 }], bass: 'root', bassVel: 0.65, pad: 'pad', padVel: 0.4 },
    { part: 'motif', lead: 'epiano', lines: [{ name: 'alto', inst: 'strings', vel: 0.55 }], bass: 'waltz', bassInst: 'pizz', bassVel: 0.7 },
    { part: 'up', lead: 'celesta', leadOct: 1, dbl: 'glock', dblOct: 1, dblVel: 0.22, lines: [{ name: 'low', inst: 'epiano', vel: 0.5 }], bass: 'waltz', bassInst: 'pizz', bassVel: 0.7, pad: 'strings', padVel: 0.35 },
    { part: 'desc', lead: 'brass', leadVel: 0.75, lines: [{ name: 'low', inst: 'pizz', vel: 0.55 }], bass: 'root', bassVel: 0.65, comp: 'pad', compInst: 'strings', compVel: 0.4 },
    { part: 'run', lead: 'celesta', leadOct: 1, lines: [{ name: 'alto', inst: 'flute', vel: 0.45 }], bass: 'root', bassVel: 0.65, pad: 'pad', padVel: 0.35 },
    { part: 'fin', lead: 'musicbox', leadOct: 1, dbl: 'celesta', dblOct: 0, dblVel: 0.45, lines: [{ name: 'alto', inst: 'strings', vel: 0.55 }], bass: 'root', bassVel: 0.65 },
    { part: 'motif', lead: 'celesta', leadOct: 1, leadVel: 0.7, lines: [{ name: 'alto', inst: 'strings', vel: 0.45 }] },
    { part: 'coda', lead: 'celesta', leadOct: 1, leadVel: 0.65, pad: 'strings', padVel: 0.4 },
  ],
  end: { chord: 'Gm', beats: 4, inst: 'harp', bell: 79 },
};
export default song;
