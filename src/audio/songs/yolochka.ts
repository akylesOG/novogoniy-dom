import type { SongDef } from './types';

/** «В лесу родилась ёлочка» — melody by Leonid Bekman (1905). Instrumental only. F major, 2/4 (lifted to G later). */
const strain = 'C4:.5 A4 A4 G4 A4 F4 C4 C4 | C4 A4 A4 Bb4 G4:1 C5:1 | C5:.5 D5 D5 Bb4 Bb4 A4 G4 F4 | C4 A4 A4 Bb4 G4:1 F4:1';
const chords = 'F:2 | F:2 | F:2 | C7:2 | Bb:2 | F:2 | F:2 | C7:1 F:1';

const song: SongDef = {
  id: 'yolochka',
  bpm: 104,
  meter: 2,
  rit: 4,
  parts: {
    intro: { bars: 4, chords: 'F:2 | Bb:2 | C7:2 | F:1 C7:1', lines: { tw: 'A5:.5 C6 F6 C6 | D6:.5 Bb5 F5 D5 | E5:.5 G5 C6 Bb5 | A5:1 G5:1' } },
    strain: { bars: 8, mel: strain, chords },
    inter: { bars: 4, chords: 'Bb:2 | F:2 | G7:2 | C7:1 D7:1', lines: { tw: 'D6:.5 Bb5 F5 Bb5 | C6:.5 A5 F5 A5 | B5:.5 G5 D5 F5 | E5:.5 G5 F#5 A5' } },
  },
  form: [
    { part: 'intro', lines: [{ name: 'tw', inst: 'celesta', vel: 0.55 }], bass: 'polka', bassVel: 0.55, comp: 'off', compInst: 'pizz', compVel: 0.35 },
    { part: 'strain', lead: 'musicbox', leadOct: 1, bass: 'polka', comp: 'off', compInst: 'pizz', compVel: 0.4 },
    { part: 'strain', lead: 'balalaika', leadOct: 1, tremolo: true, bass: 'polka', comp: 'off', compInst: 'balalaika', compVel: 0.3 },
    { part: 'strain', lead: 'celesta', leadOct: 1, dbl: 'glock', dblOct: 1, dblVel: 0.22, bass: 'polka', comp: 'off', compInst: 'pizz', compVel: 0.4, bells: 'sleighSoft' },
    { part: 'strain', lead: 'epiano', bass: 'half', comp: 'arp', compInst: 'harp', compVel: 0.4, pad: 'strings', padVel: 0.4 },
    { part: 'inter', lines: [{ name: 'tw', inst: 'glock', vel: 0.4 }], bass: 'polka', bassVel: 0.55, comp: 'off', compInst: 'pizz', compVel: 0.35 },
    { part: 'strain', trans: 2, lead: 'balalaika', leadOct: 1, tremolo: true, bass: 'polka', comp: 'off', compInst: 'pizz', compVel: 0.4, bells: 'sleighSoft' },
    { part: 'strain', trans: 2, lead: 'flute', leadOct: 1, leadVel: 0.85, bass: 'half', comp: 'arp', compInst: 'harp', compVel: 0.4, pad: 'pad', padVel: 0.4 },
    { part: 'strain', trans: 2, lead: 'musicbox', leadOct: 1, dbl: 'celesta', dblOct: 0, dblVel: 0.45, bass: 'polka', comp: 'off', compInst: 'pizz', compVel: 0.4 },
    { part: 'strain', trans: 2, lead: 'celesta', leadOct: 1, dbl: 'balalaika', dblOct: 0, dblVel: 0.4, bass: 'polka', comp: 'off', compInst: 'pizz', compVel: 0.4, pad: 'strings', padVel: 0.35, bells: 'sleigh' },
  ],
  end: { chord: 'G', beats: 4, inst: 'harp', bell: 91 },
};
export default song;
