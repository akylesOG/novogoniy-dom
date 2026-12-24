import { audio } from '../../core/audio';
import { envGain, filter, grains, noise, osc, rand } from '../../audio/util';

/** Brass and wood, all synthesized: cogs that ring when they drop home, a train running up, the comb of the music cylinder, a cat. */
type C = AudioContext;
const reg = (n: string, fn: (c: C, o: AudioNode, v: number, p: number, t: number) => void): void => audio.registerSfx('ca.' + n, (c, o, { volume, pitch }) => fn(c, o, volume, pitch, c.currentTime + 0.004));
const hiss = (c: C, o: AudioNode, t: number, d: number, v: number, type: BiquadFilterType, a: number, b: number, q = 0.8, at = 0.006): void => { const f = filter(c, envGain(c, o, t, at, v, d), type, a, q); f.frequency.exponentialRampToValueAtTime(Math.max(30, b), t + at + d); noise(c, f, t, at + d); };
/** struck brass plate */
const brass = (c: C, o: AudioNode, t: number, f: number, v: number, d: number): void => { for (const [k, a, l] of [[1, 1, 1], [2.76, 0.55, 0.62], [5.4, 0.3, 0.4], [8.93, 0.14, 0.22]]) osc(c, envGain(c, o, t, 0.002, v * a, d * l), 'sine', f * k, t, d * l + 0.05); };
const thud = (c: C, o: AudioNode, t: number, f: number, v: number): void => { osc(c, envGain(c, o, t, 0.003, v, 0.12), 'triangle', f, t, 0.16, f * 0.5, 0.09); hiss(c, o, t, 0.035, v * 0.6, 'lowpass', 1500, 400); };
/** a tooth of the comb */
const comb = (c: C, o: AudioNode, t: number, f: number, v: number): void => { osc(c, envGain(c, o, t, 0.003, v, 1.3), 'sine', f, t, 1.4); osc(c, envGain(c, o, t, 0.002, v * 0.3, 0.45), 'sine', f * 3.01, t, 0.5); osc(c, envGain(c, o, t, 0.001, v * 0.12, 0.12), 'sine', f * 6.3, t, 0.15); };
reg('lift', (c, o, v, p, t) => { brass(c, o, t, 620 * p, 0.05 * v, 0.35); hiss(c, o, t, 0.09, 0.09 * v, 'bandpass', 900 * p, 2600, 1.2, 0.02); });
// a cog slides down its axle and lands: clack, thud, ring
reg('seat', (c, o, v, p, t) => { hiss(c, o, t, 0.05, 0.1 * v, 'bandpass', 2400 * p, 900, 2, 0.02); thud(c, o, t + 0.05, 170 * p, 0.36 * v); brass(c, o, t + 0.052, 440 * p, 0.1 * v, 1.1); brass(c, o, t + 0.058, 663 * p, 0.05 * v, 0.8); });
reg('mesh', (c, o, v, p, t) => { for (let i = 0; i < 6; i++) { const q = t + 0.17 * Math.sqrt(i) - i * 0.006; brass(c, o, q, (1150 + i * 60) * p, 0.026 * v * (1 - i * 0.09), 0.07); hiss(c, o, q, 0.014, 0.06 * v, 'bandpass', 2300 * p, 1600, 2.4, 0.001); } });
reg('tick', (c, o, v, p, t) => { brass(c, o, t, 1240 * p * rand(0.985, 1.015), 0.018 * v, 0.05); hiss(c, o, t, 0.012, 0.05 * v, 'bandpass', 1900 * p, 1200, 2.6, 0.001); });
reg('spinup', (c, o, v, p, t) => { const f = filter(c, envGain(c, o, t, 0.4, 0.05 * v, 0.5), 'lowpass', 900, 0.8); osc(c, f, 'sawtooth', 48 * p, t, 0.9, 128 * p, 0.6); });
reg('hum', (c, o, v, p, t) => { const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.03 * v, t + 0.45); g.gain.linearRampToValueAtTime(0, t + 1.1); const f = filter(c, g, 'lowpass', 340 * p, 1.2); g.connect(o); osc(c, f, 'sawtooth', 55 * p, t, 1.1); osc(c, f, 'triangle', 82.4 * p, t, 1.1); });
reg('jam', (c, o, v, p, t) => { for (let i = 0; i < 3; i++) hiss(c, o, t + i * 0.09, 0.06, 0.15 * v, 'bandpass', 620 * p, 300, 5, 0.004); osc(c, filter(c, envGain(c, o, t, 0.03, 0.09 * v, 0.28), 'bandpass', 500 * p, 3), 'sawtooth', 96 * p, t, 0.32, 70 * p, 0.3); });
reg('nope', (c, o, v, p, t) => { for (let i = 0; i < 2; i++) { thud(c, o, t + i * 0.1, (300 - i * 70) * p, 0.16 * v); brass(c, o, t + i * 0.1, 780 * p, 0.03 * v, 0.12); } });
reg('wood', (c, o, v, p, t) => thud(c, o, t, 210 * p, 0.32 * v));
reg('belt', (c, o, v, p, t) => { osc(c, envGain(c, o, t, 0.01, 0.13 * v, 0.2), 'triangle', 170 * p, t, 0.24, 340 * p, 0.1); hiss(c, o, t, 0.07, 0.16 * v, 'bandpass', 700 * p, 1300, 1.6, 0.01); });
reg('creak', (c, o, v, p, t) => { const f = filter(c, envGain(c, o, t, 0.06, 0.05 * v, 0.2), 'bandpass', 900 * p, 6); osc(c, f, 'sawtooth', 130 * p, t, 0.28, 190 * p, 0.2); });
reg('whir', (c, o, v, p, t) => { hiss(c, o, t, 0.34, 0.05 * v, 'bandpass', 500 * p, 1700 * p, 1.6, 0.12); });
reg('note', (c, o, v, p, t) => comb(c, o, t, 440 * p, 0.12 * v));
reg('bass', (c, o, v, p, t) => { osc(c, envGain(c, o, t, 0.008, 0.11 * v, 0.6), 'triangle', 440 * p, t, 0.7); });
reg('bulb', (c, o, v, p, t) => { comb(c, o, t, 1046 * p, 0.05 * v); hiss(c, o, t, 0.02, 0.05 * v, 'highpass', 4000, 6000); });
reg('glad', (c, o, v, p, t) => { [0, 4, 7, 12, 16, 19, 24].forEach((n, i) => comb(c, o, t + i * 0.085, 523.25 * p * Math.pow(2, n / 12), 0.09 * v)); [0, 7, 16].forEach((n) => osc(c, envGain(c, o, t + 0.6, 0.02, 0.05 * v, 1.6), 'triangle', 261.6 * p * Math.pow(2, n / 12), t + 0.6, 1.8)); });
reg('drawer', (c, o, v, p, t) => { hiss(c, o, t, 0.24, 0.13 * v, 'bandpass', 420 * p, 700, 1.4, 0.08); thud(c, o, t + 0.27, 190 * p, 0.22 * v); });
reg('wipe', (c, o, v, p, t) => hiss(c, o, t, 0.16, 0.07 * v, 'bandpass', 1500 * p, 2600 * p, 0.7, 0.05));
reg('dab', (c, o, v, p, t) => { osc(c, envGain(c, o, t, 0.004, 0.1 * v, 0.1), 'sine', 520 * p, t, 0.14, 860 * p, 0.07); hiss(c, o, t, 0.05, 0.05 * v, 'lowpass', 900, 500); });
reg('brush', (c, o, v, p, t) => hiss(c, o, t, 0.14, 0.05 * v, 'bandpass', 900 * p, 1500 * p, 0.8, 0.05));
reg('coat', (c, o, v, p, t) => { [0, 4, 7].forEach((n, i) => comb(c, o, t + i * 0.06, 784 * p * Math.pow(2, n / 12), 0.07 * v)); });
reg('stamp', (c, o, v, p, t) => { thud(c, o, t, 260 * p, 0.2 * v); comb(c, o, t + 0.02, 1318 * p, 0.05 * v); });
reg('purr', (c, o, v, p, t) => { const g = c.createGain(); g.connect(o); g.gain.setValueAtTime(0, t); for (let i = 0; i < 26; i++) { g.gain.linearRampToValueAtTime(0.14 * v, t + i * 0.042 + 0.014); g.gain.linearRampToValueAtTime(0.02 * v, t + i * 0.042 + 0.04); } g.gain.linearRampToValueAtTime(0, t + 1.15); noise(c, filter(c, g, 'lowpass', 260 * p, 1.4), t, 1.2); });
reg('meow', (c, o, v, p, t) => { const f = filter(c, envGain(c, o, t, 0.07, 0.12 * v, 0.34), 'bandpass', 1100 * p, 3); f.frequency.setValueAtTime(800 * p, t); f.frequency.linearRampToValueAtTime(1700 * p, t + 0.16); f.frequency.linearRampToValueAtTime(700 * p, t + 0.42); const s = osc(c, f, 'sawtooth', 430 * p, t, 0.46); s.frequency.linearRampToValueAtTime(620 * p, t + 0.14); s.frequency.linearRampToValueAtTime(390 * p, t + 0.44); });
reg('hm', (c, o, v, p, t) => { for (let i = 0; i < 3; i++) { const q = t + i * 0.12; osc(c, filter(c, envGain(c, o, q, 0.03, 0.12 * v, 0.1), 'bandpass', 420 * p, 2.2), 'sawtooth', rand(98, 122) * p, q, 0.16, rand(86, 110) * p, 0.12); } });
// the ride
reg('wind', (c, o, v, p, t) => { const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05 * v, t + 0.7); g.gain.linearRampToValueAtTime(0, t + 1.5); g.connect(o); noise(c, filter(c, g, 'bandpass', 520 * p, 0.8), t, 1.55); });
reg('lamp', (c, o, v, p, t) => { comb(c, o, t, 880 * p, 0.1 * v); comb(c, o, t + 0.05, 1320 * p, 0.05 * v); hiss(c, o, t, 0.25, 0.03 * v, 'highpass', 3000, 7000, 0.7, 0.05); });
reg('spark', (c, o, v, p, t) => { for (let i = 0; i < 3; i++) osc(c, envGain(c, o, t + rand(0, 0.08), 0.001, 0.014 * v, 0.09), 'sine', rand(2600, 5200) * p, t, 0.2); });
reg('rise', (c, o, v, p, t) => { for (let i = 0; i < 30; i++) comb(c, o, t + i * 0.13, 261.6 * p * Math.pow(2, ([0, 2, 4, 7, 9][i % 5] + Math.floor(i / 5) * 7) / 12), 0.035 * v); const f = filter(c, envGain(c, o, t, 2.4, 0.07 * v, 2.6), 'lowpass', 300, 1); f.frequency.exponentialRampToValueAtTime(2400, t + 3); osc(c, f, 'sawtooth', 65.4, t, 5); osc(c, f, 'sawtooth', 98.2, t, 5); });
reg('steam', (c, o, v, p, t) => { const g = c.createGain(); g.connect(o); grains(g, t, 0.5, 20, 0.05 * v); noise(c, filter(c, g, 'highpass', 2400 * p, 0.7), t, 0.6); });
/** every figure has a voice */
const VOICE: Record<string, (c: C, o: AudioNode, v: number, t: number) => void> = {
  horse: (c, o, v, t) => { const f = filter(c, envGain(c, o, t, 0.03, 0.1 * v, 0.6), 'bandpass', 1300, 1.6), s = osc(c, f, 'sawtooth', 900, t, 0.66, 420, 0.6), l = c.createOscillator(), g = c.createGain(); l.frequency.value = 17; g.gain.value = 90; l.connect(g).connect(s.frequency); l.start(t); l.stop(t + 0.7); },
  sleigh: (c, o, v, t) => { for (let i = 0; i < 8; i++) brass(c, o, t + i * 0.075, rand(2300, 3100), 0.025 * v, 0.18); },
  swan: (c, o, v, t) => { for (let i = 0; i < 2; i++) osc(c, filter(c, envGain(c, o, t + i * 0.2, 0.02, 0.1 * v, 0.14), 'bandpass', 900, 2.5), 'sawtooth', 330 + i * 40, t + i * 0.2, 0.2, 290, 0.16); },
  bear: (c, o, v, t) => { osc(c, filter(c, envGain(c, o, t, 0.06, 0.2 * v, 0.4), 'lowpass', 520, 1.8), 'sawtooth', 92, t, 0.5, 64, 0.4); },
  hare: (c, o, v, t) => { for (let i = 0; i < 3; i++) osc(c, envGain(c, o, t + i * 0.09, 0.005, 0.07 * v, 0.06), 'sine', 900 + i * 240, t + i * 0.09, 0.09, 1500 + i * 240, 0.06); },
  fox: (c, o, v, t) => { for (let i = 0; i < 2; i++) osc(c, filter(c, envGain(c, o, t + i * 0.16, 0.008, 0.12 * v, 0.08), 'bandpass', 1500, 2), 'sawtooth', 640, t + i * 0.16, 0.11, 380, 0.09); },
  deer: (c, o, v, t) => { osc(c, filter(c, envGain(c, o, t, 0.04, 0.11 * v, 0.34), 'bandpass', 760, 2), 'sawtooth', 210, t, 0.42, 300, 0.3); },
  firebird: (c, o, v, t) => { [0, 7, 12, 19, 24].forEach((n, i) => osc(c, envGain(c, o, t + i * 0.06, 0.006, 0.05 * v, 0.25), 'sine', 784 * Math.pow(2, n / 12), t + i * 0.06, 0.3, 784 * Math.pow(2, (n + 1) / 12), 0.1)); },
};
for (const k of Object.keys(VOICE)) reg('v.' + k, (c, o, v, _p, t) => VOICE[k](c, o, v, t));

// ───────────── tunes: 48 eighths, two turns of the cylinder, all written for this carousel ─────────────
export interface Tune { m: number[]; b: number[] }
const R = 0, oom = (...r: [number, number, number][]): number[] => r.flatMap(([a, b, c]) => [a, R, b, R, c, R]);
export const TUNES: Tune[] = [
  { m: [76, R, 79, R, 84, R, 83, R, 81, R, 76, R, 77, R, 81, R, 84, R, 83, R, R, 81, 79, R, 76, R, 79, R, 84, R, 86, R, 84, R, 81, R, 79, 81, 83, R, 86, R, 84, R, R, R, 79, R], b: oom([48, 64, 67], [45, 60, 64], [41, 60, 65], [43, 59, 65], [48, 64, 67], [50, 60, 65], [43, 59, 65], [48, 64, 60]) },
  { m: [81, R, R, 80, 81, R, 76, R, R, R, 72, R, 74, R, 77, R, 81, R, 80, R, R, R, 76, R, 81, R, R, 83, 84, R, 81, R, R, R, 77, R, 76, 77, 76, 74, 71, R, 69, R, R, R, 76, R], b: oom([45, 60, 64], [45, 57, 64], [50, 57, 65], [52, 59, 62], [45, 60, 64], [41, 60, 65], [52, 56, 62], [45, 60, 57]) },
  { m: [79, 81, 79, 76, 79, R, 84, R, 79, R, 76, R, 77, 79, 77, 74, 77, R, 83, R, 79, R, 74, R, 79, 81, 79, 76, 79, R, 84, 86, 88, R, 84, R, 86, 84, 83, 81, 79, 83, 84, R, 79, R, 72, R], b: oom([48, 64, 55], [48, 64, 55], [43, 62, 55], [43, 62, 55], [48, 64, 55], [45, 60, 57], [43, 62, 55], [48, 60, 48]) },
];
export const pitchOf = (m: number): number => Math.pow(2, (m - 69) / 12);
/** play one eighth of a tune */
export function pluck(play: (n: string, v?: number, p?: number) => void, tune: number, step: number, v = 1): void { const T = TUNES[tune % TUNES.length], i = ((step % 48) + 48) % 48; if (T.m[i]) play('ca.note', v, pitchOf(T.m[i])); if (T.b[i]) play('ca.bass', v * (i % 6 ? 0.45 : 0.9), pitchOf(T.b[i])); }
