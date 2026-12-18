import { describe, expect, it } from 'vitest';
import { arrange, partBeats, RANGES } from '../../src/audio/songs/arrange';
import { SONGS } from '../../src/audio/songs/catalog';
import { LIBRARY, songVersion } from '../../src/audio/songs/library';
import { parseChords, parseLine, pitch } from '../../src/audio/songs/notation';
import { decodeWav, encodeWav, levels, MAX_PEAK, normGain, TARGET_RMS } from '../../src/audio/songs/wav';
import { instruments } from '../../src/audio/instruments';

describe('song notation', () => {
  it('pitches', () => {
    expect(pitch('C4')).toBe(60);
    expect(pitch('A4')).toBe(69);
    expect(pitch('Bb3')).toBe(58);
    expect(pitch('F#5')).toBe(78);
    expect(pitch('Cb5')).toBe(71);
    expect(pitch('Fb5')).toBe(76);
    expect(() => pitch('H4')).toThrow();
  });
  it('sticky lengths, rests, fractions', () => {
    const { notes, beats } = parseLine('G4:1.5 A4:.5 B4 | r:2 C5:1/3 D5 E5');
    expect(notes.map((n) => n.dur)).toEqual([1.5, 0.5, 0.5, 2, 1 / 3, 1 / 3, 1 / 3]);
    expect(notes[3].midi).toBeNull();
    expect(beats).toBeCloseTo(5.5);
  });
  it('chords', () => {
    const { chords, beats } = parseChords('G:4 D7/F#:2 Bbm:1 C#dim7:1');
    expect(beats).toBe(8);
    expect(chords[0].tones).toEqual([7, 11, 2]);
    expect(chords[1].bass).toBe(6);
    expect(chords[2].tones).toEqual([10, 1, 5]);
    expect(chords[3].tones).toEqual([1, 4, 7, 10]);
  });
});

describe('built-in songs', () => {
  it('catalog and library match, titles in RU + EN', () => {
    expect(SONGS.map((s) => s.id).sort()).toEqual(Object.keys(LIBRARY).sort());
    expect(SONGS.length).toBeGreaterThanOrEqual(8);
    for (const s of SONGS) {
      expect(s.title.ru && s.title.en && s.composer.ru && s.composer.en && s.basis, s.id).toBeTruthy();
    }
  });

  for (const def of Object.values(LIBRARY)) {
    describe(def.id, () => {
      it('every line of every part fills exactly its bars', () => {
        for (const name of Object.keys(def.parts)) {
          const want = def.parts[name].bars * def.meter;
          for (const [k, b] of Object.entries(partBeats(def, name))) expect(b, `${name}.${k}`).toBeCloseTo(want, 2);
        }
      });
      const arr = arrange(def);
      it('total length 60–200 s', () => {
        expect(arr.seconds).toBeGreaterThan(60);
        expect(arr.seconds).toBeLessThan(200);
      });
      it('notes inside each instrument range, instruments exist', () => {
        for (const e of arr.events) {
          expect(instruments[e.inst], e.inst).toBeTypeOf('function');
          const r = RANGES[e.inst];
          expect(r, e.inst).toBeDefined();
          expect(e.midi, `${e.inst} @${e.t.toFixed(1)}s`).toBeGreaterThanOrEqual(r[0]);
          expect(e.midi, `${e.inst} @${e.t.toFixed(1)}s`).toBeLessThanOrEqual(r[1]);
          expect(e.vel).toBeGreaterThan(0);
          expect(e.vel).toBeLessThanOrEqual(1);
        }
      });
      it('melody never overlaps itself and has no long silences', () => {
        const lead = arr.events.filter((e) => e.layer === 'lead' && e.inst !== 'balalaika');
        for (let i = 1; i < lead.length; i++) expect(lead[i].t, `${lead[i].inst} @${lead[i].t}`).toBeGreaterThanOrEqual(lead[i - 1].t + lead[i - 1].d - 1e-6);
        const starts = arr.events.map((e) => e.t);
        for (let i = 1; i < starts.length; i++) expect(starts[i] - starts[i - 1]).toBeLessThan(4);
      });
    });
  }

  it('version key changes with the data', () => {
    const v = songVersion('jingle');
    expect(v).toBe(songVersion('jingle'));
    expect(v).not.toBe(songVersion('silent'));
  });
});

describe('WAV encoder', () => {
  it('writes a valid 16-bit mono header and round-trips samples', () => {
    const sr = 24000;
    const x = new Float32Array(sr).map((_, i) => 0.5 * Math.sin((2 * Math.PI * 440 * i) / sr));
    const buf = encodeWav(x, sr);
    expect(buf.byteLength).toBe(44 + x.length * 2);
    const v = new DataView(buf);
    const tag = (o: number) => String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3));
    expect([tag(0), tag(8), tag(12), tag(36)]).toEqual(['RIFF', 'WAVE', 'fmt ', 'data']);
    expect(v.getUint16(22, true)).toBe(1);
    expect(v.getUint32(24, true)).toBe(sr);
    expect(v.getUint16(34, true)).toBe(16);
    const back = decodeWav(buf);
    expect(back.sampleRate).toBe(sr);
    expect(back.data[sr / 2]).toBeCloseTo(x[sr / 2], 3);
  });
  it('clamps instead of wrapping, fades the ends', () => {
    const x = new Float32Array(2400).fill(2);
    const d = decodeWav(encodeWav(x, 24000)).data;
    expect(Math.max(...d)).toBeLessThanOrEqual(1);
    expect(Math.min(...d)).toBeGreaterThanOrEqual(0);
    expect(d[0]).toBe(0);
    expect(d[1200]).toBeCloseTo(1, 3);
  });
  it('normalisation hits the RMS target but never exceeds the peak cap', () => {
    const x = new Float32Array(10000).map((_, i) => (i % 100 === 0 ? 0.4 : 0.01 * Math.sin(i)));
    const g = normGain(levels(x));
    const l = levels(x.map((s) => s * g));
    expect(l.peak).toBeLessThanOrEqual(MAX_PEAK + 1e-6);
    expect(l.rms).toBeLessThanOrEqual(TARGET_RMS + 1e-6);
  });
});
