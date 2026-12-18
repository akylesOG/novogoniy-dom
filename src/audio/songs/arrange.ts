/**
 * Arranger: SongDef (parts + passes) → a flat, time-sorted list of note events. Pure (no WebAudio) so the unit
 * tests can check every song: lengths, ranges, monophonic melody, total duration.
 */
import { parseChords, parseLine, pitch, type PChord } from './notation';
import type { SongDef } from './types';

export interface SongEvent {
  inst: string;
  midi: number;
  /** Start and length in seconds (tempo + final ritardando applied). */
  t: number;
  d: number;
  vel: number;
  /** Which layer produced it (tests: the melody layer must never overlap itself). */
  layer: 'lead' | 'dbl' | 'bass' | 'comp' | 'pad' | 'bell' | 'line' | 'end';
}

export interface Arranged { events: SongEvent[]; beats: number; seconds: number }

/** Playable range per instrument (MIDI), also enforced by the unit tests. */
export const RANGES: Record<string, [number, number]> = {
  musicbox: [60, 98], celesta: [57, 98], glock: [72, 103], epiano: [36, 86], strings: [36, 91], pizz: [28, 86],
  softbass: [26, 55], pad: [43, 81], brass: [43, 84], balalaika: [52, 91], flute: [59, 96], harp: [31, 96],
  sleigh: [60, 108],
};

const SLEIGH = 96; // pitch only nudges the sleigh-bell colour

/** Closest voicing of the chord tones to the previous one (smooth voice leading), within [lo, hi]. */
function voicing(ch: PChord, prev: number[] | null, n: number, center: number): number[] {
  // 7th / 6th chords keep root, third and the colour tone (the fifth is the most expendable)
  const tones = n === 3 && ch.tones.length >= 4 ? [ch.tones[0], ch.tones[1], ch.tones[3]] : ch.tones.slice(0, n);
  const lo = center - 8, hi = center + 10;
  let best: number[] = [];
  let bestCost = Infinity;
  for (let inv = 0; inv < tones.length; inv++) {
    for (let base = lo - 12; base <= hi; base++) {
      if ((base % 12 + 12) % 12 !== tones[inv]) continue;
      const v: number[] = [];
      let cur = base;
      for (let k = 0; k < tones.length; k++) {
        const pc = tones[(inv + k) % tones.length];
        while ((cur % 12 + 12) % 12 !== pc) cur++;
        v.push(cur);
        cur++;
      }
      if (v[0] < lo || v[v.length - 1] > hi + 4) continue;
      const mid = v.reduce((a, b) => a + b, 0) / v.length;
      const cost = prev
        ? v.reduce((s, x, i) => s + Math.abs(x - (prev[i] ?? prev[prev.length - 1])), 0)
        : Math.abs(mid - center);
      if (cost < bestCost) { bestCost = cost; best = v; }
    }
  }
  return best;
}

/** Bass note for a pitch class, in D2..C#3 (fifths may go down to A1 / up to E3). */
const bassNote = (pc: number) => 38 + ((pc - 2 + 12) % 12);
const fifthOf = (ch: PChord) => {
  const f = (ch.bass === ch.root ? ch.tones[2] ?? (ch.root + 7) % 12 : ch.root);
  const b = bassNote(ch.bass);
  let m = bassNote(f);
  if (m > b) m -= 12;
  return m < 33 ? m + 12 : m;
};

export function arrange(def: SongDef): Arranged {
  const raw: (Omit<SongEvent, 't' | 'd'> & { b: number; l: number })[] = [];
  const push = (layer: SongEvent['layer'], inst: string, midi: number, b: number, l: number, vel: number) => {
    raw.push({ layer, inst, midi, b, l, vel: Math.max(0.05, Math.min(1, vel)) });
  };
  const M = def.meter;
  let off = 0;
  let prevVoice: number[] | null = null;

  for (const pass of def.form) {
    const part = def.parts[pass.part];
    if (!part) throw new Error(`${def.id}: no part "${pass.part}"`);
    const len = part.bars * M;
    const tr = pass.trans ?? 0;
    const melody = (inst: string, oct: number, v: number, layer: 'lead' | 'dbl', trem: boolean) => {
      if (!part.mel) return;
      for (const n of parseLine(part.mel).notes) {
        if (n.midi === null) continue;
        const m = n.midi + oct * 12 + tr;
        if (trem && n.dur >= 1) {
          const k = Math.round(n.dur / 0.25);
          for (let i = 0; i < k; i++) push(layer, inst, m, off + n.at + i * 0.25, 0.25, n.vel * v * (i === 0 ? 1.05 : i % 2 ? 0.62 : 0.78));
        } else push(layer, inst, m, off + n.at, n.dur, n.vel * v);
      }
    };
    if (pass.lead) melody(pass.lead, pass.leadOct ?? 0, pass.leadVel ?? 1, 'lead', !!pass.tremolo);
    if (pass.dbl) melody(pass.dbl, pass.dblOct ?? 1, pass.dblVel ?? 0.5, 'dbl', false);

    for (const ln of pass.lines ?? []) {
      const src = part.lines?.[ln.name];
      if (!src) throw new Error(`${def.id}: part "${pass.part}" has no line "${ln.name}"`);
      for (const n of parseLine(src).notes) {
        if (n.midi !== null) push('line', ln.inst, n.midi + (ln.oct ?? 0) * 12 + tr, off + n.at, n.dur, n.vel * (ln.vel ?? 0.7));
      }
    }

    const chords = part.chords ? parseChords(part.chords).chords : [];
    const bs = pass.bass ?? 'none', cs = pass.comp ?? 'none';
    const bi = pass.bassInst ?? 'softbass', ci = pass.compInst ?? 'epiano';
    const bv = pass.bassVel ?? 0.75, cv = pass.compVel ?? 0.6;
    for (const ch of chords) {
      const s = off + ch.at, e = s + ch.dur;
      const root = bassNote(ch.bass) + tr, fifth = fifthOf(ch) + tr;
      // beats inside this chord, counted in the bar
      const beatsIn: { b: number; inBar: number; bar: number }[] = [];
      for (let b = Math.ceil(ch.at - 1e-6); b < ch.at + ch.dur - 1e-6; b++) beatsIn.push({ b: off + b, inBar: ((b % M) + M) % M, bar: Math.floor(b / M) });
      switch (bs) {
        case 'root': push('bass', bi, root, s, ch.dur, bv); break;
        case 'half': {
          const half = M % 2 === 0 ? M / 2 : M;
          let k = 0;
          for (const x of beatsIn) if (x.inBar % half === 0) push('bass', bi, k++ % 2 ? fifth : root, x.b, Math.min(half, e - x.b), bv * (k % 2 ? 1 : 0.85));
          if (!k) push('bass', bi, root, s, ch.dur, bv);
          break;
        }
        case 'beats': case 'polka': {
          let k = 0;
          for (const x of beatsIn) push('bass', bi, k++ % 2 ? fifth : root, x.b, bs === 'polka' ? 0.5 : 1, bv * (x.inBar === 0 ? 1 : 0.8));
          break;
        }
        case 'waltz': case 'oompah': {
          let k = 0;
          for (const x of beatsIn) {
            const strong = bs === 'waltz' ? x.inBar === 0 : x.inBar % 2 === 0;
            if (strong) push('bass', bi, (x.bar + k++) % 2 && ch.dur >= M * 2 ? fifth : root, x.b, 1, bv * (x.inBar === 0 ? 1 : 0.85));
          }
          if (!k && beatsIn.length) push('bass', bi, root, beatsIn[0].b, 1, bv * 0.85);
          break;
        }
      }
      if (cs !== 'none' || pass.pad) {
        const v = voicing(ch, prevVoice, 3, 62);
        prevVoice = v;
        const vv = v.map((m) => m + tr);
        if (pass.pad) for (const m of vv) push('pad', pass.pad, m - 12 >= 52 ? m - 12 : m, s, ch.dur, pass.padVel ?? 0.6);
        switch (cs) {
          case 'pad': for (const m of vv) push('comp', ci, m, s, ch.dur, cv); break;
          case 'arp': case 'arpq': {
            const step = cs === 'arp' ? 0.5 : 1;
            const pat = [vv[0], vv[1], vv[2], vv[0] + 12, vv[2], vv[1]];
            let i = Math.round((ch.at % M) / step);
            for (let b = s; b < e - 1e-6; b += step) push('comp', ci, pat[i++ % pat.length], b, step * 2, cv * (i === 1 ? 1 : 0.8));
            break;
          }
          case 'off':
            for (const x of beatsIn) if (x.b + 0.5 < e) for (const m of vv) push('comp', ci, m, x.b + 0.5, 0.4, cv * 0.8);
            break;
          case 'waltz':
            for (const x of beatsIn) if (x.inBar !== 0) for (const m of vv) push('comp', ci, m, x.b, 0.7, cv * (x.inBar === 1 ? 0.9 : 0.75));
            break;
          case 'block':
            for (const x of beatsIn) if (M === 3 ? x.inBar !== 0 : x.inBar % 2 === 1) for (const m of vv) push('comp', ci, m, x.b, 0.6, cv * 0.85);
            break;
        }
      }
    }

    const bells = pass.bells ?? 'none';
    if (bells !== 'none') {
      for (let b = 0; b < len; b++) {
        const inBar = b % M;
        if (bells === 'sleigh') {
          push('bell', 'sleigh', SLEIGH, off + b, 0.5, inBar === 0 ? 0.75 : 0.55);
          push('bell', 'sleigh', SLEIGH + 2, off + b + 0.5, 0.5, 0.35);
        } else if (bells === 'sleighSoft') {
          if (M % 2 === 0 ? inBar % 2 === 1 : inBar === 0) push('bell', 'sleigh', SLEIGH, off + b, 0.5, 0.5);
        } else if (bells === 'sleighWaltz') {
          push('bell', 'sleigh', SLEIGH, off + b, 0.5, inBar === 0 ? 0.6 : 0.32);
        }
      }
    }
    off += len;
  }

  if (def.end) {
    const ch = parseChords(`${def.end.chord}:${def.end.beats}`).chords[0];
    const v = voicing(ch, prevVoice, 3, 62);
    const inst = def.end.inst ?? 'harp';
    [...v, v[0] + 12].forEach((m, i) => push('end', inst, m, off + i * 0.18, def.end!.beats, 0.6));
    push('end', 'softbass', bassNote(ch.bass), off, def.end.beats, 0.6);
    if (def.end.bell) push('end', 'celesta', def.end.bell, off + 0.8, 2, 0.45);
    off += def.end.beats;
  }

  // beats → seconds, with a gentle ritardando over the last `rit` beats (tempo eases down to 72 %)
  const spb = 60 / def.bpm;
  const R = def.rit ?? 0, start = off - R, k = 0.28;
  const sec = (b: number) => {
    if (!R || b <= start) return b * spb;
    const x = Math.min(1, (b - start) / R);
    return start * spb + (-R / k) * Math.log(1 - k * x) * spb + Math.max(0, b - off) * spb / (1 - k);
  };
  const events = raw
    .map(({ b, l, ...e }) => ({ ...e, t: sec(b), d: Math.max(0.05, sec(b + l) - sec(b)) }))
    .sort((a, b) => a.t - b.t);
  return { events, beats: off, seconds: sec(off) };
}

/** Song sanity helpers for tests and the listen-check script. */
export function partBeats(def: SongDef, name: string): Record<string, number> {
  const p = def.parts[name];
  const out: Record<string, number> = {};
  if (p.mel) out.mel = parseLine(p.mel).beats;
  if (p.chords) out.chords = parseChords(p.chords).beats;
  for (const [k, v] of Object.entries(p.lines ?? {})) out[k] = parseLine(v).beats;
  return out;
}
export { pitch };
