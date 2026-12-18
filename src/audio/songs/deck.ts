import type { SongDef } from './types';

/** Deck the Halls — Welsh traditional ("Nos Galan"). F major, 4/4. */
const A = 'C5:1.5 Bb4:.5 A4:1 G4:1 | F4:1 G4 A4 F4 | G4:.5 A4 Bb4 G4 A4:1.5 G4:.5 | F4:1 E4 F4:2';
const B = 'G4:1.5 A4:.5 Bb4:1 G4:1 | A4:1.5 Bb4:.5 C5:1 G4:1 | A4:.5 B4 C5:1 D5:.5 E5 F5:1 | E5:1 D5 C5:2';
const Af = 'C5:1.5 Bb4:.5 A4:1 G4:1 | F4:1 G4 A4 F4 | D5:.5 D5 D5 D5 C5:1.5 Bb4:.5 | A4:1 G4 F4:2';
const cA = 'F:4 | F:4 | C7:2 F:1 C7:1 | F:1 C7:1 F:2';
const cB = 'C7:4 | F:2 C7:2 | F:1 C:1 G7:1 Dm:1 | G7:2 C:2';
const cAf = 'F:4 | F:4 | Bb:2 F:2 | F/C:1 C7:1 F:2';

const song: SongDef = {
  id: 'deck',
  bpm: 108,
  meter: 4,
  rit: 4,
  parts: {
    intro: { bars: 2, chords: 'F:4 | C7:4', lines: { bells: 'F5:.5 A5 C6 A5 F5:1 r:1 | E5:.5 G5 Bb5 G5 C6:2' } },
    verse: { bars: 16, mel: [A, A, B, Af].join(' | '), chords: [cA, cA, cB, cAf].join(' | ') },
    inter: { bars: 4, chords: 'Bb:4 | F:4 | G7:4 | C7:4', lines: { bells: 'D6:.5 C6 Bb5 A5 G5:2 | C6:.5 Bb5 A5 G5 F5:2 | B5:.5 A5 G5 F5 E5:2 | E5:1 G5 Bb5 C6' } },
  },
  form: [
    { part: 'intro', lines: [{ name: 'bells', inst: 'celesta', vel: 0.55 }], comp: 'pad', compInst: 'pad', compVel: 0.5, bass: 'root', bassVel: 0.5 },
    { part: 'verse', lead: 'celesta', leadOct: 1, bass: 'half', comp: 'arp', compInst: 'harp', compVel: 0.5, pad: 'pad', padVel: 0.45 },
    { part: 'verse', lead: 'epiano', bass: 'beats', bassInst: 'pizz', bassVel: 0.7, comp: 'block', compInst: 'epiano', compVel: 0.4, pad: 'strings', padVel: 0.45, bells: 'sleighSoft' },
    { part: 'inter', lines: [{ name: 'bells', inst: 'glock', vel: 0.45 }], comp: 'arp', compInst: 'harp', compVel: 0.5, bass: 'root', bassVel: 0.55 },
    { part: 'verse', lead: 'musicbox', leadOct: 1, dbl: 'flute', dblOct: 0, dblVel: 0.55, bass: 'half', comp: 'off', compInst: 'pizz', compVel: 0.45, pad: 'strings', padVel: 0.35, bells: 'sleighSoft' },
  ],
  end: { chord: 'F', beats: 4, inst: 'harp', bell: 89 },
};
export default song;
