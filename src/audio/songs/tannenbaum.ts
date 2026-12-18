import type { SongDef } from './types';

/**
 * O Tannenbaum — German traditional (melody as sung since the 19th c.). G major, 3/4, A B A.
 * Each part ends with the pickup into the next one (D4 into A, D5 into B).
 */
const a = 'G4:.75 G4:.25 G4:1 A4:1 | B4:.75 B4:.25 B4:1.5 B4:.5 | A4:.5 B4:.5 C5:1 F#4:1 | A4:1 G4:1 r:.5';
const b = 'D5:.5 B4:.5 E5:1.5 D5:.5 | D5:.5 C5:.5 C5:1.5 C5:.5 | C5:.5 A4:.5 D5:1.5 C5:.5 | C5:.5 B4:.5 B4:1 r:.5 D4:.5';
const cA = 'G:2 D:1 | G:3 | Am:2 D7:1 | D7:1 G:2';
const cB = 'G7:1 C:2 | D7:3 | D7:3 | G:3';

const song: SongDef = {
  id: 'tannenbaum',
  bpm: 88,
  meter: 3,
  rit: 4,
  parts: {
    intro: { bars: 4, mel: 'r:3 | r:3 | r:3 | r:2.5 D4:.5', chords: 'G:3 | C:3 | D7:3 | G:3', lines: { harp: 'G5:1 D5 B4 | E5:1 C5 G4 | F#5:1 D5 A4 | B4:1 D5 r:1' } },
    A: { bars: 4, mel: `${a} D4:.5`, chords: cA },
    A2: { bars: 4, mel: `${a} D5:.5`, chords: cA },
    B: { bars: 4, mel: b, chords: cB },
    Afin: { bars: 4, mel: a.replace(/r:\.5$/, 'r:1'), chords: cA },
    inter: { bars: 4, mel: 'r:3 | r:3 | r:3 | r:2.5 D4:.5', chords: 'C:3 | G:3 | Am:3 | D7:3', lines: { harp: 'E5:1 C5 G4 | D5:1 B4 G4 | C5:1 A4 E4 | F#4:1 A4 C5' } },
  },
  form: [
    { part: 'intro', lines: [{ name: 'harp', inst: 'harp', vel: 0.55 }], bass: 'waltz', bassVel: 0.5, pad: 'pad', padVel: 0.45 },
    { part: 'A2', lead: 'musicbox', leadOct: 1, bass: 'waltz', comp: 'waltz', compInst: 'pizz', compVel: 0.4 },
    { part: 'B', lead: 'musicbox', leadOct: 1, bass: 'waltz', comp: 'waltz', compInst: 'pizz', compVel: 0.4, pad: 'pad', padVel: 0.35 },
    { part: 'A', lead: 'musicbox', leadOct: 1, bass: 'waltz', comp: 'waltz', compInst: 'pizz', compVel: 0.4 },
    { part: 'A2', lead: 'flute', bass: 'waltz', comp: 'arpq', compInst: 'harp', compVel: 0.45, pad: 'strings', padVel: 0.4 },
    { part: 'B', lead: 'flute', bass: 'waltz', comp: 'arpq', compInst: 'harp', compVel: 0.45, pad: 'strings', padVel: 0.4 },
    { part: 'A', lead: 'flute', bass: 'waltz', comp: 'arpq', compInst: 'harp', compVel: 0.45, pad: 'strings', padVel: 0.4 },
    { part: 'inter', lines: [{ name: 'harp', inst: 'celesta', vel: 0.5 }], bass: 'waltz', bassVel: 0.5, pad: 'pad', padVel: 0.45 },
    { part: 'A2', lead: 'celesta', leadOct: 1, dbl: 'epiano', dblOct: 0, dblVel: 0.4, bass: 'waltz', comp: 'waltz', compInst: 'pizz', compVel: 0.4, pad: 'strings', padVel: 0.3 },
    { part: 'B', lead: 'celesta', leadOct: 1, dbl: 'epiano', dblOct: 0, dblVel: 0.4, bass: 'waltz', comp: 'waltz', compInst: 'pizz', compVel: 0.4, pad: 'strings', padVel: 0.3 },
    { part: 'Afin', lead: 'celesta', leadOct: 1, dbl: 'glock', dblOct: 1, dblVel: 0.25, bass: 'waltz', comp: 'waltz', compInst: 'pizz', compVel: 0.4, pad: 'strings', padVel: 0.35 },
  ],
  end: { chord: 'G', beats: 3, inst: 'harp', bell: 91 },
};
export default song;
