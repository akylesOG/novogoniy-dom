import type { SongDef } from './types';

/** Jingle Bells — James Lord Pierpont (1857). G major, 4/4. Melody as in the in-game finale track. */
const verse = [
  'D4:1 B4 A4 G4 | D4:3 D4:.5 D4 | D4:1 B4 A4 G4 | E4:4',
  'E4:1 C5 B4 A4 | F#4:4 | D5:1 D5 C5 A4 | B4:4',
  'D4:1 B4 A4 G4 | D4:4 | D4:1 B4 A4 G4 | E4:3 E4:1',
  'E4:1 C5 B4 A4 | D5 D5 D5 D5 | E5 D5 C5 A4 | G4:2 D5:2',
].join(' | ');
const head = 'B4:1 B4 B4:2 | B4:1 B4 B4:2 | B4:1 D5 G4:1.5 A4:.5 | B4:4 | C5:1 C5 C5:1.5 C5:.5 | C5:1 B4 B4 B4:.5 B4';
const chorus = `${head} | B4:1 A4 A4 B4 | A4:2 D5:2 | ${head} | D5:1 D5 C5 A4 | G4:4`;

const song: SongDef = {
  id: 'jingle',
  bpm: 120,
  meter: 4,
  rit: 6,
  parts: {
    intro: {
      bars: 4,
      chords: 'G:4 | C:4 | D7:4 | G:2 D7:2',
      lines: { hook: 'B5:.5 B5 B5:1 r:2 | B5:.5 B5 B5:1 r:2 | B5:.5 D6 G5:.75 A5:.25 B5:1 r:1 | r:2 D5:2' },
    },
    verse: {
      bars: 16,
      mel: verse,
      chords: 'G:4 | G:4 | G:4 | C:4 | Am:4 | D7:4 | D7:4 | G:4 | G:4 | G:4 | G:4 | C:4 | Am:4 | D7:4 | D7:4 | G:2 D7:2',
    },
    chorus: {
      bars: 16,
      mel: chorus,
      chords: 'G:4 | G:4 | G:4 | G:4 | C:4 | G:4 | A7:4 | D7:4 | G:4 | G:4 | G:4 | G:4 | C:4 | G:4 | D7:4 | G:4',
    },
  },
  form: [
    { part: 'intro', lines: [{ name: 'hook', inst: 'celesta', vel: 0.6 }], bass: 'root', bassVel: 0.5, pad: 'pad', padVel: 0.5, bells: 'sleighSoft' },
    { part: 'verse', lead: 'epiano', leadVel: 0.95, bass: 'oompah', comp: 'block', compInst: 'pizz', compVel: 0.45, pad: 'strings', padVel: 0.35, bells: 'sleighSoft' },
    { part: 'chorus', lead: 'musicbox', leadOct: 1, dbl: 'celesta', dblOct: 0, dblVel: 0.45, bass: 'oompah', comp: 'block', compVel: 0.5, bells: 'sleigh' },
    { part: 'verse', lead: 'celesta', leadOct: 1, bass: 'beats', bassVel: 0.6, comp: 'arp', compInst: 'harp', compVel: 0.45, bells: 'sleighSoft' },
    { part: 'chorus', lead: 'brass', leadVel: 0.85, dbl: 'glock', dblOct: 1, dblVel: 0.3, bass: 'oompah', comp: 'block', compVel: 0.45, pad: 'strings', padVel: 0.4, bells: 'sleigh' },
    { part: 'chorus', lead: 'musicbox', leadOct: 1, dbl: 'epiano', dblOct: 0, dblVel: 0.5, bass: 'half', comp: 'off', compInst: 'pizz', compVel: 0.4, pad: 'pad', padVel: 0.5, bells: 'sleigh' },
  ],
  end: { chord: 'G', beats: 4, inst: 'harp', bell: 91 },
};
export default song;
