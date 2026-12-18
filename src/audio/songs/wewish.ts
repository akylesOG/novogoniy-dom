import type { SongDef } from './types';

/**
 * We Wish You a Merry Christmas — English traditional (West Country). G major, 3/4.
 * Parts start on the downbeat; the pickup of the next phrase ("we" / "good") closes each part.
 */
const verse = 'G4:1 G4:.5 A4 G4 F#4 | E4:1 E4 E4 | A4:1 A4:.5 B4 A4 G4 | F#4:1 D4 D4 | B4:1 B4:.5 C5 B4 A4 | G4:1 E4 D4:.5 D4 | E4:1 A4 F#4 | G4:2 D4:1';
const refrain = 'G4:1 G4 G4 | F#4:2 F#4:1 | G4:1 F#4 E4 | D4:2 A4:1 | B4:1 A4 G4 | D5:1 D4 D4:.5 D4 | E4:1 A4 F#4 | G4:2 D4:1';
const cV = 'G:3 | C:3 | A7:3 | D:3 | B7:3 | Em:3 | C:1 D7:2 | G:3';
const cR = 'G:3 | D:3 | Em:3 | D:3 | Em:3 | G:3 | C:1 D7:2 | G:3';

const song: SongDef = {
  id: 'wewish',
  bpm: 138,
  meter: 3,
  rit: 4,
  parts: {
    intro: { bars: 4, mel: 'r:3 | r:3 | r:3 | r:2 D4:1', chords: 'G:3 | C:3 | D7:3 | G:3', lines: { tw: 'D6:1 B5 G5 | E6:1 C6 G5 | F#6:1 D6 A5 | G5:2 r:1' } },
    verse: { bars: 8, mel: verse, chords: cV },
    refrain: { bars: 8, mel: refrain, chords: cR },
    inter: { bars: 4, mel: 'r:3 | r:3 | r:3 | r:2 D4:1', chords: 'C:3 | G:3 | A7:3 | D7:3', lines: { tw: 'E6:1 C6 G5 | D6:1 B5 G5 | C#6:1 A5 E5 | F#5:1 A5 C6' } },
    last: { bars: 8, mel: refrain.replace(/G4:2 D4:1$/, 'G4:3'), chords: cR },
  },
  form: [
    { part: 'intro', lead: 'musicbox', leadOct: 1, lines: [{ name: 'tw', inst: 'celesta', vel: 0.5 }], bass: 'waltz', bassVel: 0.55, comp: 'waltz', compInst: 'pizz', compVel: 0.35 },
    { part: 'verse', lead: 'musicbox', leadOct: 1, bass: 'waltz', comp: 'waltz', compInst: 'pizz', compVel: 0.45 },
    { part: 'verse', lead: 'celesta', leadOct: 1, bass: 'waltz', comp: 'waltz', compInst: 'epiano', compVel: 0.35, bells: 'sleighWaltz' },
    { part: 'verse', lead: 'epiano', bass: 'waltz', comp: 'arpq', compInst: 'harp', compVel: 0.45, pad: 'strings', padVel: 0.4 },
    { part: 'refrain', lead: 'strings', leadVel: 0.9, dbl: 'celesta', dblOct: 1, dblVel: 0.4, bass: 'waltz', comp: 'waltz', compInst: 'pizz', compVel: 0.4, bells: 'sleighWaltz' },
    { part: 'inter', lead: 'musicbox', lines: [{ name: 'tw', inst: 'glock', vel: 0.4 }], bass: 'waltz', bassVel: 0.55, comp: 'pad', compInst: 'pad', compVel: 0.5 },
    { part: 'verse', lead: 'flute', bass: 'waltz', comp: 'waltz', compInst: 'pizz', compVel: 0.4, pad: 'pad', padVel: 0.4 },
    { part: 'verse', lead: 'musicbox', leadOct: 1, dbl: 'epiano', dblOct: 0, dblVel: 0.45, bass: 'waltz', comp: 'waltz', compInst: 'pizz', compVel: 0.45, bells: 'sleighWaltz' },
    { part: 'refrain', lead: 'brass', leadVel: 0.8, dbl: 'glock', dblOct: 1, dblVel: 0.28, bass: 'waltz', comp: 'waltz', compInst: 'epiano', compVel: 0.4, pad: 'strings', padVel: 0.35, bells: 'sleighWaltz' },
    { part: 'last', lead: 'musicbox', leadOct: 1, dbl: 'celesta', dblOct: 0, dblVel: 0.5, bass: 'waltz', comp: 'arpq', compInst: 'harp', compVel: 0.45, pad: 'strings', padVel: 0.35, bells: 'sleighWaltz' },
  ],
  end: { chord: 'G', beats: 3, inst: 'harp', bell: 91 },
};
export default song;
