/** Parsers for the song notation (see ./types.ts). Pure, unit-tested. */

export interface PNote { midi: number | null; at: number; dur: number; vel: number }
export interface PChord { root: number; tones: number[]; bass: number; at: number; dur: number; name: string }

const PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** "C#4" → 61, "Bb3" → 58. Throws on garbage (songs are checked by the unit tests). */
export function pitch(name: string): number {
  const m = /^([A-G])(#|b)?(-?\d)$/.exec(name);
  if (!m) throw new Error(`bad pitch "${name}"`);
  return 12 * (Number(m[3]) + 1) + PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const noteName = (m: number) => `${NAMES[((m % 12) + 12) % 12]}${Math.floor(m / 12) - 1}`;

function dur(s: string, tok: string): number {
  const f = s.split('/');
  const d = f.length === 2 ? Number(f[0]) / Number(f[1]) : Number(s);
  if (!Number.isFinite(d) || d <= 0) throw new Error(`bad length in "${tok}"`);
  return d;
}

/** Parse a monophonic line. Returns notes (rests as midi null) with absolute beat positions from 0. */
export function parseLine(src: string): { notes: PNote[]; beats: number } {
  const notes: PNote[] = [];
  let at = 0;
  let last = 1;
  for (const raw of src.split(/\s+/)) {
    if (!raw || raw === '|') continue;
    let tok = raw;
    let vel = 0.8;
    if (tok.endsWith('!')) { vel = 0.95; tok = tok.slice(0, -1); } else if (tok.endsWith('?')) { vel = 0.55; tok = tok.slice(0, -1); }
    const [p, d] = tok.split(':');
    if (d !== undefined) last = dur(d, raw);
    const midi = p === 'r' ? null : pitch(p);
    notes.push({ midi, at, dur: last, vel });
    at += last;
  }
  return { notes, beats: at };
}

const QUAL: Record<string, number[]> = {
  '': [0, 4, 7], m: [0, 3, 7], '7': [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], m7b5: [0, 3, 6, 10], dim: [0, 3, 6],
  dim7: [0, 3, 6, 9], aug: [0, 4, 8], sus2: [0, 2, 7], sus4: [0, 5, 7], '6': [0, 4, 7, 9], m6: [0, 3, 7, 9],
  '9': [0, 4, 7, 10, 14], '7sus4': [0, 5, 7, 10],
};

function pcOf(s: string): number {
  const m = /^([A-G])(#|b)?$/.exec(s);
  if (!m) throw new Error(`bad chord root "${s}"`);
  return (PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12) % 12;
}

/** Parse a chord line ("G:4 C:2 D7/F#:2"). Sticky lengths like melody lines; `r` = no chord. */
export function parseChords(src: string): { chords: PChord[]; beats: number } {
  const chords: PChord[] = [];
  let at = 0;
  let last = 4;
  for (const raw of src.split(/\s+/)) {
    if (!raw || raw === '|') continue;
    const [name, d] = raw.split(':');
    if (d !== undefined) last = dur(d, raw);
    if (name !== 'r') {
      const m = /^([A-G][#b]?)([a-z0-9]*)(?:\/([A-G][#b]?))?$/.exec(name);
      if (!m || !(m[2] in QUAL)) throw new Error(`bad chord "${raw}"`);
      const root = pcOf(m[1]);
      chords.push({ root, tones: QUAL[m[2]].map((i) => (root + i) % 12), bass: m[3] ? pcOf(m[3]) : root, at, dur: last, name });
    }
    at += last;
  }
  return { chords, beats: at };
}
