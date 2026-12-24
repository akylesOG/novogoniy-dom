import { parseChords, parseLine, pitch } from '../../audio/songs/notation';
import jingle from '../../audio/songs/jingle';
import shchedryk from '../../audio/songs/shchedryk';
import silent from '../../audio/songs/silent';
import tannenbaum from '../../audio/songs/tannenbaum';
import yolochka from '../../audio/songs/yolochka';
import type { FairTune } from '../../fair';

/**
 * WHAT IS PINNED ON THE DRUMS (pure). A drum is a loop of steps (one step = an eighth). 16 keys across:
 *   0 = the little drum · 1…4 = chord keys (a short pin = the chord alone, a long one = its bass too) · 5…15 = eleven melody pipes.
 * Every drum brings its own comb of pipes, so the same 16 keys can sing in any scale.
 */
export const KEYS = 16, MEL0 = 5, MELS = 11;
export interface Pin { s: number; k: number; l: number }
export interface Chord { bass: number; tones: number[] }
export type Mood = 'merry' | 'tender' | 'sad' | 'magic';
export interface Drum { id: string; n: number; bar: number; pins: Pin[]; comb: number[]; chords: Chord[]; mood: Mood; bpm: number; own?: boolean }

const NAMES: Record<string, number[]> = { '': [0, 4, 7], m: [0, 3, 7], '7': [0, 4, 10] };
/** bass between E2 and D#3; the chord sits around middle C, where a phone can still say it */
export function chord(name: string, up = 0): Chord {
  const m = /^([A-G][#b]?)(m7|m|7|)/.exec(name)!, root = (pitch(m[1] + '3') + up) % 12, q = NAMES[m[2] === 'm7' ? 'm' : m[2]] ?? NAMES[''], bass = 40 + ((root - 4 + 12) % 12);
  return { bass, tones: q.map((i) => 55 + ((((root + i - 55) % 12) + 12) % 12)).sort((a, b) => a - b) };
}

interface Src { mel: string; chords: string; beats: number; bpm: number; mood: Mood; scale: number[]; long?: boolean; /** semitones up: a phone cannot say low notes */ up?: number }
const major = (r: number) => [0, 2, 4, 5, 7, 9, 11].map((i) => (i + r) % 12), minor = (r: number) => [0, 2, 3, 5, 7, 8, 10].map((i) => (i + r) % 12);

function build(id: string, q: Src): Drum {
  const mel = parseLine(q.mel), ch = parseChords(q.chords), n = Math.round(ch.beats * 2), bar = q.beats * 2, used = [...new Set(mel.notes.flatMap((v) => (v.midi === null ? [] : [v.midi])))].sort((a, b) => a - b);
  // the comb: every note of the tune, the gaps between them, then neighbours from its scale, one above, one below
  const comb = [...used]; for (let m = used[0] + 1; m < used[used.length - 1] && comb.length < MELS; m++) if (q.scale.includes(m % 12) && !comb.includes(m) && ![m - 1, m + 1].some((v) => used.includes(v) && !q.scale.includes(((v % 12) + 12) % 12))) comb.push(m); comb.sort((a, b) => a - b); for (let up = true, guard = 0; comb.length < MELS && guard < 40; up = !up, guard++) { let m = up ? comb[comb.length - 1] : comb[0]; do m += up ? 1 : -1; while (!q.scale.includes(((m % 12) + 12) % 12)); if (up) comb.push(m); else comb.unshift(m); }
  // four chord keys: the commonest chords; a rare one borrows the key that shares most notes with it
  const count = new Map<string, number>(); for (const c of ch.chords) { const k = c.name.split('/')[0]; count.set(k, (count.get(k) ?? 0) + c.dur); } const keys = [...count.entries()].sort((a, b) => b[1] - a[1]).map((e) => e[0]).slice(0, 4), first = keys[0]; while (keys.length < 4) keys.push(first);
  const tones = (k: string) => chord(k).tones.map((t) => t % 12), key = (name: string) => { const k = name.split('/')[0], i = keys.indexOf(k); if (i >= 0) return i; const T = tones(k); let b = 0, bs = -1; keys.forEach((c, j) => { const s = tones(c).filter((t) => T.includes(t)).length; if (s > bs) { bs = s; b = j; } }); return b; };
  const pins: Pin[] = mel.notes.flatMap((v) => (v.midi === null || v.at * 2 >= n ? [] : [{ s: v.at * 2, k: MEL0 + comb.indexOf(v.midi), l: v.dur * 2 }]));
  for (let b = 0; b < n / 2; b++) { const c = ch.chords.find((v) => b >= v.at && b < v.at + v.dur); if (!c) continue; const i = b % q.beats, k = 1 + key(c.name), fresh = b === Math.ceil(c.at); if (q.long) { if (i === 0 || fresh) pins.push({ s: b * 2, k, l: Math.min(c.at + c.dur - b, q.beats - i) * 2 }); } else { const oom = i === 0 || (q.beats === 4 && i === 2); pins.push({ s: b * 2, k, l: oom ? 2 : 1 }); } if (i === 0 || !q.long) pins.push({ s: b * 2, k: 0, l: 1 }); }
  const up = q.up ?? 0; return { id, n, bar, comb: comb.map((m) => m + up), chords: keys.map((k) => chord(k, up)), pins: pins.sort((a, b) => a.s - b.s || a.k - b.k), mood: q.mood, bpm: q.bpm };
}
const P = (s: { parts: Record<string, { mel?: string; chords?: string }> }, ...names: string[]) => ({ mel: names.map((n) => s.parts[n].mel).join(' | '), chords: names.map((n) => s.parts[n].chords).join(' | ') });
/** the tune of every street organ there ever was (17th century), 3/4 */
const aug = 'G5:1.5 A5:.5 G5:.5 F5:.5 | E5:1 C5 C5 | D5:1 G4 G4', augA = `${aug} | E5:1 C5 C5 | ${aug} | C5:3`, augB = `D5:1 G4 G4 | E5:1 C5 C5 | D5:1 G4 G4 | E5:1 C5 C5 | ${aug} | C5:3`;
/** «Во поле берёза стояла», Russian folk, in its own three-bar phrases */
const birch = 'E5:.5 E5 E5 E5 | D5:1 C5:.5 C5 | B4:1 A4 | E5:.5 E5 G5 E5 | D5:.5 D5 C5 C5 | B4:1 A4';

const LIB: Record<string, Src> = {
  augustin: { mel: `${augA} | ${augB}`, chords: 'C:3 C G7 C C C G7 C G7 C G7 C C C G7 C', beats: 3, bpm: 150, mood: 'merry', scale: major(0) },
  yolochka: { ...P(yolochka, 'strain'), beats: 2, bpm: 104, mood: 'merry', scale: major(5), up: 5 },
  // «Снежный романс», original
  romance: { mel: 'A4:1 C5 E5 | A5:2 G5:1 | F5:1 E5 D5 | E5:3 | D5:1 F5 A5 | G5:2 E5:1 | D5:1 C5 B4 | A4:3 | C5:1 E5 G5 | G5:2 F5:1 | E5:1 F5 G5 | A5:3 | F5:1 A5 F5 | E5:2 C5:1 | B4:1 D5 B4 | A4:3', chords: 'Am:3 Am Dm Am Dm C E7 Am C C C Dm Dm Am E7 Am', beats: 3, bpm: 84, mood: 'sad', scale: minor(9) },
  birch: { mel: `${birch} | ${birch}`, chords: 'Am:2 Dm:1 Am:1 Em:1 Am:1 Am:2 Dm:1 Am:1 Em:1 Am:1 Am:2 Dm:1 Am:1 Em:1 Am:1 Am:2 Dm:1 Am:1 Em:1 Am:1', beats: 2, bpm: 96, mood: 'sad', scale: minor(9) },
  silent: { ...P(silent, 'verse'), beats: 3, bpm: 72, mood: 'tender', scale: major(0), long: true, up: 5 },
  jingle: { ...P(jingle, 'chorus'), beats: 4, bpm: 132, mood: 'merry', scale: major(7), up: 3 },
  // «Вальс фонарей», the fair's own waltz, original
  lanterns: { mel: 'D5:2 G5:1 | F#5:1 E5 D5 | E5:2 B4:1 | D5:3 | C5:1 E5 G5 | B5:2 G5:1 | A5:1 G5 E5 | D5:3 | D5:2 G5:1 | A5:1 G5 F#5 | B5:2 G5:1 | F#5:3 | E5:1 G5 C6 | B5:1 A5 F#5 | G5:3 | r:3', chords: 'G:3 D7 Em Em C G Am D7 G D7 Em D7 C D7 G G', beats: 3, bpm: 126, mood: 'tender', scale: major(7) },
  shchedryk: { ...P(shchedryk, 'motif', 'motif', 'up', 'desc'), beats: 3, bpm: 126, mood: 'magic', scale: minor(7), long: true },
  tannenbaum: { ...P(tannenbaum, 'A2', 'B', 'Afin'), beats: 3, bpm: 88, mood: 'tender', scale: major(7), up: 5 },
  // «Кот на крышке», original polka
  cat: { mel: 'C5:.5 E5 G5 E5 | A5:.5 G5 E5:1 | D5:.5 F5 A5 F5 | G5:.5 F5 D5:1 | C5:.5 E5 G5 E5 | A5:.5 C6 B5 A5 | G5:.5 E5 F5 D5 | C5:1 G4 | A5:.5 A5 F5 A5 | G5:.5 G5 E5:1 | F5:.5 E5 D5 F5 | E5:.5 D5 C5:1 | A5:.5 A5 F5 A5 | G5:.5 C6 B5 A5 | G5:.5 E5 F5 D5 | C5:2', chords: 'C:2 C Dm G7 C F G7 C F C Dm C F C G7 C', beats: 2, bpm: 120, mood: 'merry', scale: major(0) },
};
export const DRUMS: Record<string, Drum> = Object.fromEntries(Object.entries(LIB).map(([k, v]) => [k, build(k, v)]));
export const START = ['augustin', 'yolochka', 'romance'] as const;
/** asked for by ear, in this order: which melody notes somebody hums */
export const LOST: { id: string; from: number; n: number }[] = [{ id: 'silent', from: 0, n: 4 }, { id: 'birch', from: 3, n: 4 }, { id: 'lanterns', from: 0, n: 5 }, { id: 'jingle', from: 6, n: 5 }, { id: 'tannenbaum', from: 0, n: 5 }, { id: 'cat', from: 0, n: 6 }, { id: 'shchedryk', from: 0, n: 4 }];
export const ALL_DRUMS = [...START, ...LOST.map((q) => q.id)];
export const fragment = (id: string, from: number, n: number): Pin[] => DRUMS[id].pins.filter((p) => p.k >= MEL0).slice(from, from + n);

// ───────────────────────────── drums of your own ─────────────────────────────
export interface OwnTune { scale: number; bar: 6 | 8; bars: 4 | 8; pins: Pin[] }
/** Combs where no two pipes quarrel: bright, wistful, fairy-tale. */
export const SCALES: { comb: number[]; chords: string[]; mood: Mood }[] = [
  { comb: [60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84], chords: ['C', 'Am', 'F', 'G'], mood: 'merry' },
  { comb: [62, 64, 67, 69, 72, 74, 76, 79, 81, 84, 86], chords: ['Am', 'F', 'C', 'G'], mood: 'sad' },
  { comb: [60, 64, 65, 69, 71, 72, 76, 77, 81, 83, 84], chords: ['Am', 'F', 'Dm', 'Em'], mood: 'magic' },
];
export function backing(bar: number, bars: number): Pin[] {
  const out: Pin[] = []; for (let b = 0; b < bars; b++) { const k = 1 + (b % 4), s = b * bar; out.push({ s, k, l: 2 }, { s, k: 0, l: 1 }); for (let i = 2; i < bar; i += 2) out.push({ s: s + i, k, l: bar === 8 && i === 4 ? 2 : 1 }); } return out;
}
export const newTune = (scale = 0, bar: 6 | 8 = 6): OwnTune => ({ scale, bar, bars: 4, pins: backing(bar, 4) });
export const ownDrum = (i: number, t: OwnTune): Drum => { const s = SCALES[t.scale] ?? SCALES[0]; return { id: `own${i}`, n: t.bar * t.bars, bar: t.bar, pins: t.pins, comb: s.comb, chords: s.chords.map((c) => chord(c)), mood: s.mood, bpm: t.bar === 6 ? 132 : 108, own: true }; };
export const melodyPins = (pins: Pin[]): number => pins.filter((p) => p.k >= MEL0).length;

/** One line for the square: the top note at every moment, rests between. null when there is hardly a tune. */
export function toFair(d: Drum): FairTune | null {
  const top = new Map<number, Pin>(); for (const p of d.pins) if (p.k >= MEL0) { const o = top.get(p.s); if (!o || p.k > o.k) top.set(p.s, p); } const L = [...top.values()].sort((a, b) => a.s - b.s); if (L.length < 4) return null;
  const n: [number | null, number][] = []; if (L[0].s > 0) n.push([null, L[0].s / 2]);
  L.forEach((p, i) => { const next = i + 1 < L.length ? L[i + 1].s : d.n, gap = next - p.s, len = Math.min(p.l, gap), m = d.comb[p.k - MEL0]; n.push([Math.max(48, Math.min(96, m)), len / 2]); if (gap - len > 0.01) n.push([null, (gap - len) / 2]); });
  return { bpm: d.bpm, n: n.slice(0, 64) };
}
