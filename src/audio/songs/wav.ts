/** 16-bit PCM WAV encoding + level helpers for the rendered radio songs. Pure (works in node for the tests). */

export interface Levels { peak: number; rms: number; clipped: number }

export function levels(x: Float32Array): Levels {
  let peak = 0, sum = 0, clipped = 0;
  for (let i = 0; i < x.length; i++) {
    const a = Math.abs(x[i]);
    if (a > peak) peak = a;
    if (a >= 0.999) clipped++;
    sum += x[i] * x[i];
  }
  return { peak, rms: Math.sqrt(sum / Math.max(1, x.length)), clipped };
}

/**
 * Loudness target for the built-in songs: RMS ≈ −20 dBFS, peaks never above −6 dBFS (0.5). Quieter than a
 * commercial master on purpose (docs/STYLE.md §7: gentle music), but in the same ballpark so switching between
 * a built-in melody and an imported song on the iPhone (fixed media volume) is not a jump.
 */
export const TARGET_RMS = 0.1;
export const MAX_PEAK = 0.5;

export function normGain(l: Levels): number {
  if (l.peak < 1e-6) return 1;
  return Math.min(TARGET_RMS / Math.max(1e-6, l.rms), MAX_PEAK / l.peak, 8);
}

/** Header (44 bytes) + 16-bit samples. `gain` is applied while converting; short fades avoid clicks. */
export function encodeWav(ch: Float32Array, sampleRate: number, gain = 1): ArrayBuffer {
  const w = wavWriter(ch, sampleRate, gain);
  w.write(0, ch.length);
  return w.buf;
}

/** Same, in slices (the renderer yields to the game loop between them). */
export function wavWriter(ch: Float32Array, sampleRate: number, gain = 1) {
  const n = ch.length;
  const buf = new ArrayBuffer(44 + n * 2);
  const v = new DataView(buf);
  const str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); str(8, 'WAVE');
  str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, 'data'); v.setUint32(40, n * 2, true);
  const fadeIn = Math.min(n, Math.round(sampleRate * 0.005)), fadeOut = Math.min(n, Math.round(sampleRate * 0.08));
  const out = new Int16Array(buf, 44, n);
  return {
    buf,
    write(from: number, to: number) {
      for (let i = from; i < Math.min(n, to); i++) {
        let s = ch[i] * gain;
        if (i < fadeIn) s *= i / fadeIn;
        else if (i > n - fadeOut) s *= (n - i) / fadeOut;
        s = s > 1 ? 1 : s < -1 ? -1 : s;
        out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
      }
    },
  };
}

/** Read back a mono 16-bit WAV (tests / analysis). */
export function decodeWav(buf: ArrayBuffer): { sampleRate: number; data: Float32Array } {
  const v = new DataView(buf);
  const sampleRate = v.getUint32(24, true);
  const n = v.getUint32(40, true) / 2;
  const pcm = new Int16Array(buf, 44, n);
  const data = new Float32Array(n);
  for (let i = 0; i < n; i++) data[i] = pcm[i] / 0x8000;
  return { sampleRate, data };
}
