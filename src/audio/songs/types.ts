/**
 * Built-in radio songs: public-domain melodies in our own arrangements, rendered by the game's own WebAudio
 * instruments (see ./arrange.ts → ./render.ts). Data only — no audio files ship with the game.
 *
 * NOTATION (./notation.ts) — a line is space-separated tokens:
 *   G4:1.5   note (C4 = middle C, sharps `#`, flats `b`) lasting 1.5 beats (quarter note = 1 beat)
 *   A4       no `:dur` → same length as the previous token (lengths are "sticky")
 *   r:2      rest
 *   |        bar line (ignored; only for reading)
 *   A4!      accent (a little louder)        A4?  ghost (softer)
 *   E5:1/3   fractions are fine (triplets)
 * CHORDS: `G:4 C:2 D7:2 Gm/F:3` — root + quality (m 7 m7 maj7 m7b5 dim dim7 aug sus2 sus4 7sus4 6 m6 9) + /bass.
 */

export interface Part {
  /** Length in bars (checked by the unit tests against every line). */
  bars: number;
  /** Melody (monophonic). */
  mel?: string;
  /** Harmony, drives the generated bass / chords / arpeggios. */
  chords?: string;
  /** Extra written lines (counter-melodies, bass runs, written accompaniment), played by passes that ask for them. */
  lines?: Record<string, string>;
}

export type BassStyle = 'root' | 'half' | 'beats' | 'waltz' | 'oompah' | 'polka' | 'none';
export type CompStyle = 'pad' | 'arp' | 'arpq' | 'off' | 'waltz' | 'block' | 'none';
export type BellStyle = 'sleigh' | 'sleighSoft' | 'sleighWaltz' | 'none';

/** One pass through a part with a given instrumentation (the arrangement = a list of passes). */
export interface Pass {
  part: string;
  /** Melody instrument, null = no melody (intro / interlude). */
  lead?: string | null;
  leadOct?: number;
  leadVel?: number;
  /** Doubling of the melody (e.g. glockenspiel an octave up, quietly). */
  dbl?: string;
  dblOct?: number;
  dblVel?: number;
  /** Balalaika-style tremolo on melody notes of ≥ 1 beat. */
  tremolo?: boolean;
  bass?: BassStyle;
  bassInst?: string;
  bassVel?: number;
  comp?: CompStyle;
  compInst?: string;
  compVel?: number;
  /** A second sustained layer under everything (warm pad / strings). */
  pad?: string;
  padVel?: number;
  bells?: BellStyle;
  /** Written lines of the part to play here. */
  lines?: { name: string; inst: string; oct?: number; vel?: number }[];
  /** Transpose the whole pass (semitones), e.g. a lift into the last verse. */
  trans?: number;
}

export interface SongDef {
  id: string;
  bpm: number;
  /** Beats per bar (2/4 → 2, 3/4 → 3, 4/4 → 4, 6/8 counted in dotted quarters → use 3 with quarter beats). */
  meter: number;
  /** Beats of gentle ritardando at the very end. */
  rit?: number;
  parts: Record<string, Part>;
  form: Pass[];
  /** Final chord (rolled, let ring) after the last pass. */
  end?: { chord: string; beats: number; inst?: string; bell?: number };
}

export interface SongMeta {
  id: string;
  title: { ru: string; en: string };
  composer: { ru: string; en: string };
  /** Why it is public domain (shown nowhere; kept with the data for the record). */
  basis: string;
}
