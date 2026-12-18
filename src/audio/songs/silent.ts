import type { SongDef } from './types';

/** Stille Nacht / Silent Night — Franz Xaver Gruber (1818). C major, 6/8 counted as 3 quarter beats per bar. */
const verse = [
  'G4:.75 A4:.25 G4:.5 E4:1.5 | G4:.75 A4:.25 G4:.5 E4:1.5 | D5:1 D5:.5 B4:1.5 | C5:1 C5:.5 G4:1.5',
  'A4:1 A4:.5 C5:.75 B4:.25 A4:.5 | G4:.75 A4:.25 G4:.5 E4:1.5 | A4:1 A4:.5 C5:.75 B4:.25 A4:.5 | G4:.75 A4:.25 G4:.5 E4:1.5',
  'D5:1 D5:.5 F5:.75 D5:.25 B4:.5 | C5:1.5 E5:1 r:.5 | C5:.75 G4:.25 E4:.5 G4:.75 F4:.25 D4:.5 | C4:2.5 r:.5',
].join(' | ');
const chords = 'C:3 | C:3 | G7:3 | C:3 | F:3 | C:3 | F:3 | C:3 | G7:3 | C:3 | C:1.5 G7:1.5 | C:3';

const song: SongDef = {
  id: 'silent',
  bpm: 72,
  meter: 3,
  rit: 6,
  parts: {
    intro: { bars: 2, chords: 'C:3 | G7:3' },
    verse: { bars: 12, mel: verse, chords },
  },
  form: [
    { part: 'intro', comp: 'arp', compInst: 'harp', compVel: 0.5, bass: 'root', bassVel: 0.45, pad: 'pad', padVel: 0.4 },
    { part: 'verse', lead: 'flute', leadVel: 0.85, bass: 'root', bassVel: 0.55, comp: 'arp', compInst: 'harp', compVel: 0.45, pad: 'pad', padVel: 0.45 },
    { part: 'verse', lead: 'celesta', leadOct: 1, bass: 'root', bassVel: 0.55, comp: 'pad', compInst: 'strings', compVel: 0.55, pad: 'pad', padVel: 0.3 },
    { part: 'verse', lead: 'musicbox', leadOct: 1, dbl: 'flute', dblOct: 0, dblVel: 0.45, bass: 'root', bassVel: 0.55, comp: 'arp', compInst: 'harp', compVel: 0.4, pad: 'strings', padVel: 0.4 },
  ],
  end: { chord: 'C', beats: 5, inst: 'harp', bell: 84 },
};
export default song;
