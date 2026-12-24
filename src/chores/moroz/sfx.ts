import { audio, type MusicTrack } from '../../core/audio';
import { envGain, filter, grains, noise, osc, rand, reverbSend } from '../../audio/util';

/** The voice of frost: crackle, creak and glass; bells, a purr, an accordion. All synthesized. */
type C = AudioContext;
const reg = (n: string, fn: (c: C, o: AudioNode, v: number, p: number, t: number) => void) => audio.registerSfx('mz.' + n, (c, o, { volume, pitch }) => fn(c, o, volume, pitch, c.currentTime + 0.004));
const ping = (c: C, o: AudioNode, f: number, t: number, v: number, d: number, type: OscillatorType = 'sine') => { osc(c, envGain(c, o, t, 0.003, v, d), type, f, t, d + 0.02); };
const hiss = (c: C, o: AudioNode, t: number, d: number, v: number, type: BiquadFilterType, a: number, b: number, q = 0.8, at = 0.01) => { const f = filter(c, envGain(c, o, t, at, v, d), type, a, q); f.frequency.exponentialRampToValueAtTime(Math.max(30, b), t + at + d); noise(c, f, t, at + d); };
const wet = (c: C, o: AudioNode) => reverbSend(c, o, 0.35, 2.2);
export const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28];
export const semi = (i: number): number => Math.pow(2, SCALE[((i % 13) + 13) % 13] / 12);
/** growing: a pinch of crystals, each a little higher */
reg('grow', (c, o, v, p, t) => { const g = c.createGain(); g.connect(o); grains(g, t, 0.1, 5, 0.13 * v, [0.002, 0.012]); noise(c, filter(c, g, 'bandpass', 4200 * p, 1.4), t, 0.13); ping(c, o, 1320 * p, t, 0.022 * v, 0.24); ping(c, wet(c, o), 1980 * p, t + 0.02, 0.012 * v, 0.3); });
reg('snap', (c, o, v, p, t) => { hiss(c, o, t, 0.05, 0.2 * v, 'highpass', 2600, 4200, 0.7, 0.001); ping(c, o, 1760 * p, t, 0.05 * v, 0.2, 'triangle'); });
/** the finger lifts: lace turns to ice */
reg('set', (c, o, v, p, t) => { for (const [q, f] of [[0, 1], [0.05, 1.5], [0.1, 2], [0.17, 3]]) { ping(c, o, 660 * p * f, t + q, 0.06 * v, 0.5 - q); ping(c, wet(c, o), 662 * p * f, t + q, 0.035 * v, 0.7); } hiss(c, o, t, 0.16, 0.12 * v, 'bandpass', 5200, 1500, 0.8, 0.004); osc(c, envGain(c, o, t + 0.02, 0.004, 0.16 * v, 0.16), 'sine', 150 * p, t + 0.02, 0.2, 70, 0.14); });
reg('creak', (c, o, v, p, t) => { const f = filter(c, envGain(c, o, t, 0.03, 0.16 * v, 0.34), 'bandpass', 700 * p, 6), a = osc(c, f, 'sawtooth', 62 * p, t, 0.36, 96 * p, 0.3), g = c.createGain(); g.gain.value = 24; g.connect(a.frequency); osc(c, g, 'square', 17, t, 0.36); hiss(c, o, t + rand(0, 0.1), 0.03, 0.09 * v, 'highpass', 3000, 3000, 0.7, 0.001); });
reg('break', (c, o, v, p, t) => { hiss(c, o, t, 0.22, 0.3 * v, 'bandpass', 3600 * p, 900, 0.7, 0.001); for (let i = 0; i < 7; i++) ping(c, o, rand(1400, 4200) * p, t + rand(0, 0.24), 0.045 * v, rand(0.08, 0.24), 'triangle'); osc(c, envGain(c, o, t, 0.002, 0.24 * v, 0.14), 'sine', 190, t, 0.18, 60, 0.12); });
reg('melt', (c, o, v, p, t) => { for (let i = 0; i < 5; i++) ping(c, wet(c, o), 1980 * p * Math.pow(0.84, i), t + i * 0.055, 0.045 * v, 0.3); hiss(c, o, t, 0.4, 0.05 * v, 'highpass', 5000, 1800, 0.7, 0.04); });
reg('slide', (c, o, v, p, t) => { const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.085 * v, t + 0.12); g.gain.linearRampToValueAtTime(0, t + 0.42); g.connect(o); const f = filter(c, g, 'bandpass', 1500 * p, 0.8); f.frequency.linearRampToValueAtTime(2500 * p, t + 0.4); noise(c, f, t, 0.44); });
reg('whee', (c, o, v, p, t) => { const g = envGain(c, o, t, 0.05, 0.1 * v, 0.5), f = filter(c, g, 'bandpass', 1500 * p, 1.6), a = osc(c, f, 'sawtooth', 520 * p, t, 0.55, 900 * p, 0.3), m = c.createGain(); m.gain.value = 22; m.connect(a.frequency); osc(c, m, 'sine', 9, t, 0.55); osc(c, g, 'sine', 520 * p, t, 0.55, 900 * p, 0.3); });
reg('ring', (c, o, v, p, t) => { ping(c, o, 784 * p, t, 0.13 * v, 0.7); ping(c, wet(c, o), 1568 * p, t, 0.07 * v, 0.9); ping(c, o, 784 * 2.76 * p, t, 0.03 * v, 0.25); });
reg('bell', (c, o, v, p, t) => { for (const [f, a, d] of [[1, 0.17, 3], [2, 0.1, 2.2], [2.4, 0.07, 1.6], [3, 0.05, 1.2], [4.5, 0.03, 0.8], [0.5, 0.12, 3.4]]) ping(c, o, 262 * p * f, t, a * v, d); ping(c, wet(c, o), 524 * p, t, 0.05 * v, 2.6); });
reg('chime', (c, o, v, p, t) => { for (const [f, a, d] of [[1, 0.2, 3.4], [2.02, 0.09, 2.4], [2.9, 0.05, 1.7], [0.5, 0.14, 3.6]]) ping(c, o, 147 * p * f, t, a * v, d); });
reg('meow', (c, o, v, p, t) => { const g = envGain(c, o, t, 0.07, 0.16 * v, 0.42), f = filter(c, g, 'bandpass', 1100 * p, 2.2); f.frequency.linearRampToValueAtTime(2100 * p, t + 0.16); f.frequency.linearRampToValueAtTime(800 * p, t + 0.46); osc(c, f, 'sawtooth', 560 * p, t, 0.5, 760 * p, 0.18); osc(c, g, 'triangle', 560 * p, t, 0.2, 760 * p, 0.18); });
reg('purr', (c, o, v, p, t) => { const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.13 * v, t + 0.3); g.gain.linearRampToValueAtTime(0, t + 1.1); g.connect(o); const a = c.createGain(); a.gain.value = 0.5; const m = c.createGain(); m.gain.value = 0.5; osc(c, m, 'square', 24 * p, t, 1.1); m.connect(a.gain); a.connect(g); noise(c, filter(c, a, 'lowpass', 420 * p, 1), t, 1.1); });
reg('coo', (c, o, v, p, t) => { for (const q of [0, 0.2]) osc(c, filter(c, envGain(c, o, t + q, 0.04, 0.07 * v, 0.16), 'lowpass', 700), 'triangle', 330 * p, t + q, 0.2, 420 * p, 0.08); });
reg('flap', (c, o, v, p, t) => { for (let i = 0; i < 6; i++) hiss(c, o, t + i * 0.065, 0.05, 0.12 * v * (1 - i * 0.12), 'bandpass', 900 * p, 500, 0.8, 0.008); });
reg('wind', (c, o, v, p, t) => { const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.15 * v, t + 0.9); g.gain.linearRampToValueAtTime(0, t + 3.2); g.connect(o); const f = filter(c, g, 'bandpass', 380 * p, 1.6); f.frequency.linearRampToValueAtTime(760 * p, t + 1.1); f.frequency.linearRampToValueAtTime(330 * p, t + 3.1); noise(c, f, t, 3.3); });
reg('poof', (c, o, v, p, t) => { hiss(c, o, t, 0.34, 0.26 * v, 'lowpass', 1400 * p, 260, 0.6, 0.008); osc(c, envGain(c, o, t, 0.004, 0.2 * v, 0.18), 'sine', 170, t, 0.22, 55, 0.16); });
reg('whirl', (c, o, v, p, t) => { hiss(c, o, t, 0.9, 0.12 * v, 'bandpass', 600 * p, 3200, 1.4, 0.2); for (let i = 0; i < 7; i++) ping(c, wet(c, o), 880 * p * semi(i), t + 0.25 + i * 0.07, 0.035 * v, 0.4); });
reg('cloth', (c, o, v, p, t) => { hiss(c, o, t, 0.12, 0.2 * v, 'bandpass', 700 * p, 300, 0.8, 0.01); osc(c, envGain(c, o, t, 0.01, 0.14 * v, 0.24), 'sine', 140 * p, t, 0.3, 320 * p, 0.2); });
reg('hum', (c, o, v, p, t) => { for (const [q, f, d] of [[0, 1, 0.12], [0.16, 0.89, 0.2]]) { const g = filter(c, envGain(c, o, t + q, 0.03, 0.17 * v, d), 'lowpass', 620); osc(c, g, 'sawtooth', 128 * p * f, t + q, d + 0.05, 118 * p * f); } });
reg('voice', (c, o, v, p, t) => { for (let i = 0; i < 3; i++) { const q = i * 0.1, f = filter(c, envGain(c, o, t + q, 0.015, 0.07 * v, 0.09), 'bandpass', 1300 * p, 1.5); osc(c, f, 'sawtooth', 400 * p * [1, 1.18, 1.06][i], t + q, 0.11); osc(c, envGain(c, o, t + q, 0.015, 0.045 * v, 0.09), 'sine', 400 * p * [1, 1.18, 1.06][i], t + q, 0.11); } });
reg('squeeze', (c, o, v, p, t) => { for (const f of [1, 1.004, 1.5]) osc(c, filter(c, envGain(c, o, t, 0.03, 0.055 * v, 0.34), 'lowpass', 1900), 'square', 294 * p * f, t, 0.38); });
reg('splash', (c, o, v, p, t) => { hiss(c, o, t, 0.4, 0.22 * v, 'bandpass', 900 * p, 2400, 0.7, 0.01); for (let i = 0; i < 5; i++) osc(c, envGain(c, o, t + 0.08 + i * 0.06, 0.004, 0.06 * v, 0.08), 'sine', rand(300, 520), t + 0.08 + i * 0.06, 0.1, rand(700, 1000), 0.08); });
reg('steam', (c, o, v, _p, t) => { hiss(c, o, t, 0.8, 0.1 * v, 'highpass', 2600, 5200, 0.7, 0.05); });
reg('thaw', (c, o, v, p, t) => { osc(c, envGain(c, o, t, 0.003, 0.06 * v, 0.08), 'sine', rand(700, 1000) * p, t, 0.1, 1500 * p, 0.06); });

// a quiet original night waltz for celesta and low strings
const n = (s: string): [number | null, number, number?][] => s.trim().split(/\s+/).map((q) => { const [a, b] = q.split(':'); return [a === 'r' ? null : Number(a), Number(b)]; });
export const NIGHT: MusicTrack = { id: 'moroz.night', bpm: 84, gapBeats: 3, voices: [
  { instrument: 'celesta', volume: 0.5, notes: n('76:1 79:1 83:1 81:2 78:1 76:1 74:1 78:1 79:3 71:1 76:1 79:1 78:2 74:1 72:1 76:1 71:1 69:3 76:1 79:1 83:1 84:2 83:1 81:1 78:1 74:1 79:3 72:1 76:1 81:1 79:2 78:1 76:3 r:3') },
  { instrument: 'softbass', volume: 0.3, notes: n('52:1 59:1 64:1 57:1 60:1 64:1 50:1 57:1 62:1 55:1 59:1 62:1 52:1 59:1 64:1 50:1 57:1 62:1 48:1 55:1 60:1 50:1 57:1 62:1 52:1 59:1 64:1 48:1 57:1 64:1 50:1 57:1 62:1 55:1 59:1 62:1 57:1 60:1 64:1 59:1 63:1 66:1 52:1 59:1 64:1 52:3') },
] };
audio.registerTrack(NIGHT);
