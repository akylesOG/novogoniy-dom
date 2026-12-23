import { audio } from '../../core/audio';
import { envGain, filter, grains, noise, osc, rand } from '../../audio/util';

/** Sounds of this chore: the saw, its singing blade, creaks, the fall, and voices. All synthesized. */
type C = AudioContext;
const hiss = (c: C, o: AudioNode, t: number, d: number, v: number, type: BiquadFilterType, a: number, b: number, q = 0.8, at = 0.01) => { const f = filter(c, envGain(c, o, t, at, v, d), type, a, q); f.frequency.exponentialRampToValueAtTime(Math.max(30, b), t + at + d); noise(c, f, t, at + d); };
const reg = (n: string, fn: (c: C, o: AudioNode, v: number, p: number, t: number) => void) => audio.registerSfx('ft.' + n, (c, o, { volume, pitch }) => fn(c, o, volume, pitch, c.currentTime + 0.004));

// one stroke of the blade: rasping teeth
reg('saw', (c, o, v, p, t) => {
  const d = 0.4 / p, g = c.createGain(), lp = filter(c, o, 'lowpass', 4200), bp = filter(c, g, 'bandpass', 900 * p, 1.1); g.connect(lp);
  bp.frequency.linearRampToValueAtTime(1500 * p, t + d * 0.55); bp.frequency.linearRampToValueAtTime(950 * p, t + d);
  g.gain.setValueAtTime(0, t); const n = 13; for (let i = 0; i < n; i++) { const k = i / n, a = Math.sin(Math.PI * (0.12 + k * 0.8)) * 0.34 * v; g.gain.linearRampToValueAtTime(a, t + (i + 0.3) * d / n); g.gain.linearRampToValueAtTime(a * 0.35, t + (i + 0.9) * d / n); } g.gain.linearRampToValueAtTime(0, t + d + 0.04);
  noise(c, bp, t, d + 0.05); hiss(c, o, t, d * 0.9, 0.05 * v, 'highpass', 3000, 4200, 0.6, 0.05);
});
// the blade sings: a note with slow vibrato
reg('sing', (c, o, v, p, t) => {
  const f = 349.23 * p, g = envGain(c, filter(c, o, 'lowpass', 2600), t, 0.045, 0.17 * v, 0.62), a = osc(c, g, 'sine', f, t, 0.68), b = osc(c, g, 'triangle', f * 1.002, t, 0.68), l = c.createGain(); l.gain.setValueAtTime(0, t); l.gain.linearRampToValueAtTime(f * 0.012, t + 0.25); osc(c, l, 'sine', 6, t, 0.68); l.connect(a.frequency); l.connect(b.frequency);
  osc(c, envGain(c, o, t, 0.02, 0.025 * v, 0.3), 'sine', f * 3.01, t, 0.35);
});
reg('boing', (c, o, v, p, t) => { const g = envGain(c, filter(c, o, 'lowpass', 1900), t, 0.01, 0.2 * v, 0.95), a = osc(c, g, 'triangle', 190 * p, t, 1, 520 * p, 0.5), l = c.createGain(); l.gain.setValueAtTime(70, t); l.gain.linearRampToValueAtTime(8, t + 0.9); osc(c, l, 'sine', 13, t, 1); l.connect(a.frequency); });
reg('creak', (c, o, v, p, t) => { const d = 0.9, g = c.createGain(), bp = filter(c, g, 'bandpass', 420 * p, 5); g.connect(filter(c, o, 'lowpass', 1600)); let q = t; g.gain.setValueAtTime(0, t); while (q < t + d) { const k = (q - t) / d, s = 0.055 - 0.035 * Math.sin(Math.PI * k) + rand(-0.006, 0.006); g.gain.linearRampToValueAtTime(0.75 * v * Math.sin(Math.PI * (k * 0.9 + 0.08)), q + 0.004); g.gain.linearRampToValueAtTime(0.03 * v, q + s * 0.7); q += s; } g.gain.linearRampToValueAtTime(0, q + 0.02); bp.frequency.linearRampToValueAtTime(620 * p, t + d * 0.6); bp.frequency.linearRampToValueAtTime(340 * p, t + d); osc(c, bp, 'sawtooth', 74 * p, t, d + 0.1, 96 * p, d); noise(c, bp, t, d + 0.1); });
reg('crack', (c, o, v, p, t) => { for (const [q, a] of [[0, 1], [0.05, 0.5], [0.13, 0.8], [0.2, 0.35], [0.31, 0.5]]) { hiss(c, o, t + q, 0.06, 0.42 * v * a, 'bandpass', 1700 * p, 500 * p, 0.7, 0.001); osc(c, envGain(c, o, t + q, 0.001, 0.3 * v * a, 0.09), 'sine', 260 * p, t + q, 0.12, 70 * p, 0.08); } });
reg('fall', (c, o, v, p, t) => { hiss(c, o, t, 1.05, 0.16 * v, 'bandpass', 260 * p, 1500 * p, 0.7, 0.75); });
reg('boom', (c, o, v, p, t) => { osc(c, envGain(c, o, t, 0.004, 0.62 * v, 0.7), 'sine', 92 * p, t, 0.8, 30 * p, 0.45); hiss(c, o, t, 0.5, 0.4 * v, 'lowpass', 900 * p, 120, 0.6, 0.004); hiss(c, o, t + 0.05, 1.7, 0.13 * v, 'bandpass', 2400 * p, 700 * p, 0.5, 0.12); const g = c.createGain(); g.connect(o); grains(g, t, 0.35, 26, 0.22 * v, [0.006, 0.03]); noise(c, filter(c, g, 'bandpass', 1300, 0.8), t, 0.45); });
reg('knock', (c, o, v, p, t) => { for (let i = 0; i < 5; i++) { const q = t + i * 0.062; osc(c, envGain(c, o, q, 0.001, 0.2 * v, 0.045), 'triangle', 760 * p, q, 0.06, 420 * p, 0.03); } });
reg('thunk', (c, o, v, p, t) => { osc(c, envGain(c, o, t, 0.002, 0.42 * v, 0.14), 'triangle', 310 * p, t, 0.18, 130 * p, 0.1); hiss(c, o, t, 0.04, 0.3 * v, 'bandpass', 2300 * p, 1200, 1, 0.001); });
reg('tweet', (c, o, v, p, t) => { for (const [q, f] of [[0, 3300], [0.11, 2500], [0.22, 3300], [0.33, 2500]]) osc(c, envGain(c, o, t + q, 0.008, 0.055 * v, 0.075), 'sine', f * p, t + q, 0.1, f * p * 0.93, 0.08); });
reg('chatter', (c, o, v, p, t) => { for (let i = 0; i < 8; i++) { const q = t + i * rand(0.058, 0.075), f = filter(c, envGain(c, o, q, 0.003, 0.2 * v, 0.035), 'bandpass', 1500 * p, 2); osc(c, f, 'sawtooth', (420 + (i % 2) * 130) * p, q, 0.05, 300 * p, 0.04); } });
reg('moose', (c, o, v, p, t) => { const f = filter(c, envGain(c, o, t, 0.12, 0.42 * v, 0.75), 'lowpass', 520, 2); osc(c, f, 'sawtooth', 96 * p, t, 0.95, 128 * p, 0.3); osc(c, f, 'triangle', 193 * p, t, 0.95, 150 * p, 0.8); });
reg('mumble', (c, o, v, p, t) => { const f = filter(c, envGain(c, o, t, 0.014, 0.16 * v, 0.085), 'bandpass', 520 * p + rand(-90, 160), 2.2); osc(c, f, 'sawtooth', 112 * p, t, 0.12, 98 * p, 0.1); });
reg('slide', (c, o, v, p, t) => { hiss(c, o, t, 0.26, 0.1 * v, 'bandpass', 1500 * p, 1100 * p, 0.6, 0.07); });
reg('snap', (c, o, v, p, t) => { hiss(c, o, t, 0.03, 0.36 * v, 'bandpass', 2600 * p, 1200, 1, 0.001); osc(c, envGain(c, o, t, 0.001, 0.16 * v, 0.05), 'triangle', 700 * p, t, 0.07, 260, 0.05); hiss(c, o, t + 0.03, 0.18, 0.09 * v, 'bandpass', 2100, 1500, 0.7, 0.02); });

/** «В лесу родилась ёлочка» (L. Bekman, 1905) — one note per stroke. The tune is about exactly this. */
export const TUNE = [60, 69, 69, 67, 69, 65, 60, 60, 60, 69, 69, 70, 67, 72, 72, 74, 74, 70, 70, 69, 67, 65, 60, 69, 69, 70, 67, 65];
export const note = (i: number): number => Math.pow(2, (TUNE[((i % TUNE.length) + TUNE.length) % TUNE.length] - 65) / 12);
