import { audio } from '../../core/audio';
import { envGain, filter, grains, noise, osc, rand } from '../../audio/util';

/** The workshop, all synthesized: gas flame, breath, glass that sings, tinkling shards, water, brushes, a moustache. */
type C = AudioContext;
const hiss = (c: C, o: AudioNode, t: number, d: number, v: number, type: BiquadFilterType, a: number, b: number, q = 0.8, at = 0.01): void => { const f = filter(c, envGain(c, o, t, at, v, d), type, a, q); f.frequency.exponentialRampToValueAtTime(Math.max(30, b), t + at + d); noise(c, f, t, at + d); };
const reg = (n: string, fn: (c: C, o: AudioNode, v: number, p: number, t: number) => void): void => audio.registerSfx('gl.' + n, (c, o, { volume, pitch }) => fn(c, o, volume, pitch, c.currentTime + 0.004));
/** a struck thin glass: inharmonic, long */
const ting = (c: C, o: AudioNode, t: number, f: number, v: number, d: number): void => { for (const [k, a, l] of [[1, 1, 1], [2.32, 0.5, 0.6], [4.25, 0.28, 0.35], [6.63, 0.14, 0.2]]) osc(c, envGain(c, o, t, 0.002, v * a, d * l), 'sine', f * k, t, d * l + 0.1); };
const swell = (c: C, o: AudioNode, t: number, v: number, d: number): GainNode => { const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + d * 0.45); g.gain.linearRampToValueAtTime(0, t + d); g.connect(o); return g; };
// overlapping pieces of endless sounds
reg('flame', (c, o, v, p, t) => { const g = swell(c, o, t, 0.1 * v, 1.2); noise(c, filter(c, g, 'bandpass', 420 * p, 0.7), t, 1.25); noise(c, filter(c, swell(c, o, t, 0.03 * v, 1.2), 'highpass', 2600 * p, 0.5), t, 1.25); });
reg('breath', (c, o, v, p, t) => { noise(c, filter(c, swell(c, o, t, 0.13 * v, 0.44), 'bandpass', 760 * p, 1.1), t, 0.46); const g = swell(c, o, t, 0.035 * v, 0.44); osc(c, g, 'sine', 118 * p, t, 0.44, 126 * p); });
reg('inhale', (c, o, v, p, t) => hiss(c, o, t, 0.2, 0.07 * v, 'bandpass', 900 * p, 2100 * p, 1.4, 0.12));
reg('hum', (c, o, v, p, t) => { const g = swell(c, o, t, 0.05 * v, 0.5); osc(c, g, 'sine', 1240 * p, t, 0.5, 1262 * p); osc(c, g, 'sine', 1247 * p, t, 0.5, 1239 * p); });
// a wet brush on a turning ball = a glass harmonica
reg('sing', (c, o, v, p, t) => { const d = 0.42; const g = swell(c, o, t, 0.075 * v, d); osc(c, g, 'sine', 523.25 * p, t, d); osc(c, g, 'sine', 523.25 * p * 1.004, t, d); osc(c, swell(c, o, t, 0.012 * v, d), 'sine', 523.25 * p * 3.01, t, d); noise(c, filter(c, swell(c, o, t, 0.012 * v, d), 'bandpass', 2400, 0.8), t, d); });
reg('ring', (c, o, v, p, t) => { ting(c, o, t, 1046.5 * p, 0.09 * v, 1.4); ting(c, o, t + 0.09, 1568 * p, 0.06 * v, 1.2); });
reg('ting', (c, o, v, p, t) => ting(c, o, t, 1760 * p, 0.12 * v, 0.9));
reg('click', (c, o, v, p, t) => { hiss(c, o, t, 0.03, 0.22 * v, 'bandpass', 2600 * p, 1500, 1.2, 0.001); ting(c, o, t, 2500 * p, 0.05 * v, 0.25); });
reg('spin', (c, o, v, p, t) => { hiss(c, o, t, 0.16, 0.07 * v, 'bandpass', 500 * p, 1300 * p, 1.6, 0.04); });
reg('ratchet', (c, o, v, p, t) => { hiss(c, o, t, 0.02, 0.09 * v, 'bandpass', 1700 * p, 900, 2, 0.001); });
reg('stretch', (c, o, v, p, t) => { osc(c, swell(c, o, t, 0.045 * v, 0.34), 'triangle', 190 * p, t, 0.34, 260 * p); });
reg('squeeze', (c, o, v, p, t) => { hiss(c, o, t, 0.25, 0.06 * v, 'highpass', 3000 * p, 5200, 0.8, 0.05); });
reg('wood', (c, o, v, p, t) => { osc(c, envGain(c, o, t, 0.002, 0.32 * v, 0.11), 'triangle', 240 * p, t, 0.14, 120 * p, 0.08); hiss(c, o, t, 0.03, 0.16 * v, 'bandpass', 1500 * p, 800, 1, 0.001); });
reg('steam', (c, o, v, _p, t) => { hiss(c, o, t, 0.9, 0.12 * v, 'highpass', 2400, 6500, 0.6, 0.04); });
// a hundred little pieces run over the floor
reg('smash', (c, o, v, p, t) => { hiss(c, o, t, 0.12, 0.3 * v, 'highpass', 2500, 7000, 0.7, 0.001); osc(c, envGain(c, o, t, 0.002, 0.18 * v, 0.09), 'sine', 260 * p, t, 0.12, 90, 0.1); for (let i = 0; i < 26; i++) { const q = t + 0.02 + Math.pow(Math.random(), 1.8) * 1.3, f = 1500 * Math.pow(2, rand(0, 1.9)) * p; osc(c, envGain(c, o, q, 0.001, 0.055 * v * rand(0.3, 1), rand(0.08, 0.5)), 'sine', f, q, 0.6); } const g = c.createGain(); g.connect(o); grains(g, t + 0.05, 1.1, 34, 0.12 * v, [0.002, 0.012]); noise(c, filter(c, g, 'highpass', 5200, 0.8), t, 1.3); });
reg('pour', (c, o, v, p, t) => { noise(c, filter(c, swell(c, o, t, 0.05 * v, 0.5), 'bandpass', 1500 * p, 1.4), t, 0.5); for (let i = 0; i < 4; i++) { const q = t + rand(0, 0.35), f = rand(500, 1100) * p; osc(c, envGain(c, o, q, 0.004, 0.035 * v, 0.06), 'sine', f, q, 0.08, f * 1.5, 0.05); } });
reg('slosh', (c, o, v, p, t) => { hiss(c, o, t, 0.24, 0.09 * v, 'bandpass', 520 * p, 1100 * p, 1.4, 0.1); osc(c, envGain(c, o, t, 0.03, 0.035 * v, 0.16), 'sine', 340 * p, t, 0.2, 520 * p, 0.14); });
reg('drip', (c, o, v, p, t) => { osc(c, envGain(c, o, t, 0.003, 0.14 * v, 0.1), 'sine', 620 * p, t, 0.14, 1500 * p, 0.07); });
reg('dip', (c, o, v, p, t) => { hiss(c, o, t, 0.4, 0.14 * v, 'lowpass', 1400 * p, 300, 0.8, 0.04); osc(c, envGain(c, o, t, 0.02, 0.16 * v, 0.3), 'sine', 170 * p, t, 0.34, 90 * p, 0.3); });
reg('dab', (c, o, v, p, t) => { osc(c, envGain(c, o, t, 0.003, 0.11 * v, 0.09), 'sine', 700 * p, t, 0.12, 950 * p, 0.06); });
reg('glitter', (c, o, v, p, t) => { for (let i = 0; i < 5; i++) { const q = t + rand(0, 0.16), f = 3100 * Math.pow(2, rand(0, 1.2)) * p; osc(c, envGain(c, o, q, 0.001, 0.016 * v, 0.09), 'sine', f, q, 0.1); } });
reg('page', (c, o, v, p, t) => hiss(c, o, t, 0.2, 0.11 * v, 'bandpass', 1700 * p, 3300, 0.7, 0.05));
reg('hm', (c, o, v, p, t) => { for (let i = 0; i < 2; i++) { const q = t + i * 0.13, f = filter(c, envGain(c, o, q, 0.03, 0.13 * v, 0.12), 'bandpass', 380 * p, 2.2); osc(c, f, 'sawtooth', rand(92, 108) * p, q, 0.18, rand(80, 96) * p, 0.14); } });
reg('grand', (c, o, v, p, t) => { [0, 4, 7, 11, 14, 19].forEach((n, i) => ting(c, o, t + i * 0.075, 523.25 * Math.pow(2, n / 12) * p, 0.07 * v, 1.8)); });
reg('mirror', (c, o, v, p, t) => { for (let i = 0; i < 14; i++) { const q = t + i * 0.035; osc(c, envGain(c, o, q, 0.004, 0.032 * v, 0.7), 'sine', 880 * Math.pow(2, [0, 2, 4, 7, 9][i % 5] / 12 + Math.floor(i / 5)) * p, q, 0.8); } });
/** pentatonic steps for a place on the ball: the bottom is low, the neck is high */
export const NOTE = (t: number): number => { const s = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24], k = Math.round((1 - Math.min(1, Math.max(0, t))) * 10); return Math.pow(2, (s[k] - 5) / 12); };
