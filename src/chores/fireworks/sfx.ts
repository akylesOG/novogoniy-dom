import { audio } from '../../core/audio';
import { envGain, filter, grains, noise, osc, rand } from '../../audio/util';

/** Everything is synthesized. A boom is soft-edged, deep, and comes back from the houses half a second later. */
type C = AudioContext;
const hiss = (c: C, o: AudioNode, t: number, d: number, v: number, type: BiquadFilterType, a: number, b: number, q = 0.8, at = 0.01): void => { const f = filter(c, envGain(c, o, t, at, v, d), type, a, q); f.frequency.exponentialRampToValueAtTime(Math.max(30, b), t + at + d); noise(c, f, t, at + d); };
const reg = (n: string, fn: (c: C, o: AudioNode, v: number, p: number, t: number) => void): void => audio.registerSfx('fw.' + n, (c, o, { volume, pitch }) => fn(c, o, volume, pitch, c.currentTime + 0.004));
const ting = (c: C, o: AudioNode, t: number, f: number, v: number, d: number): void => { for (const [k, a, l] of [[1, 1, 1], [2.76, 0.4, 0.5], [5.4, 0.18, 0.3]]) osc(c, envGain(c, o, t, 0.003, v * a, d * l), 'sine', f * k, t, d * l + 0.1); };
const boom = (c: C, o: AudioNode, t: number, v: number, p: number, cut: number): void => { osc(c, envGain(c, o, t, 0.012, 0.5 * v, 0.55), 'sine', 92 * p, t, 0.65, 34 * p, 0.4); hiss(c, o, t, 0.5, 0.3 * v, 'lowpass', cut * p, 90, 0.6, 0.008); };
reg('boom', (c, o, v, p, t) => { boom(c, o, t, v, p, 1100); boom(c, o, t + 0.46, v * 0.24, p * 0.92, 420); boom(c, o, t + 0.86, v * 0.11, p * 0.86, 260); });
reg('thump', (c, o, v, p, t) => { osc(c, envGain(c, o, t, 0.004, 0.5 * v, 0.2), 'sine', 150 * p, t, 0.28, 52 * p, 0.16); hiss(c, o, t, 0.16, 0.2 * v, 'lowpass', 900 * p, 180, 0.8, 0.004); });
reg('rise', (c, o, v, p, t) => { const f = filter(c, envGain(c, o, t, 0.12, 0.05 * v, 1.0), 'bandpass', 900 * p, 1.4); f.frequency.exponentialRampToValueAtTime(2600 * p, t + 1); noise(c, f, t, 1.15); osc(c, envGain(c, o, t + 0.05, 0.25, 0.014 * v, 0.8), 'sine', 900 * p, t + 0.05, 1.05, 1750 * p); });
reg('whirl', (c, o, v, p, t) => { for (let i = 0; i < 16; i++) { const q = t + i * 0.22; osc(c, envGain(c, o, q, 0.06, 0.05 * v, 0.16), 'triangle', (620 + 260 * Math.sin(i * 1.7)) * p, q, 0.24, (900 + 200 * Math.sin(i * 2.3)) * p); hiss(c, o, q, 0.18, 0.05 * v, 'bandpass', 1400 * p, 2600 * p, 1.2, 0.04); } });
reg('crackle', (c, o, v, _p, t) => { for (const [d, k] of [[0, 1], [0.42, 0.3]]) { const g = c.createGain(); g.connect(o); grains(g, t + d, 0.85, 46, 0.3 * v * k, [0.002, 0.009]); noise(c, filter(c, g, 'highpass', d ? 1500 : 2600, 0.7), t + d, 1); } });
reg('pops', (c, o, v, p, t) => { for (let i = 0; i < 9; i++) { const q = t + rand(0, 0.34); osc(c, envGain(c, o, q, 0.002, 0.13 * v * rand(0.4, 1), 0.07), 'sine', rand(260, 420) * p, q, 0.1, 110 * p, 0.06); hiss(c, o, q, 0.05, 0.06 * v, 'bandpass', 1800, 700, 1, 0.001); } });
reg('sizzle', (c, o, v, p, t) => { hiss(c, o, t, 1.9, 0.045 * v, 'highpass', 5200 * p, 2600 * p, 0.6, 0.5); });
reg('chime', (c, o, v, p, t) => { ting(c, o, t, 784 * p, 0.045 * v, 2.2); ting(c, o, t + 0.07, 1176 * p, 0.03 * v, 1.8); });
reg('pfft', (c, o, v, p, t) => { hiss(c, o, t, 0.42, 0.3 * v, 'bandpass', 500 * p, 170, 0.9, 0.03); osc(c, envGain(c, o, t + 0.3, 0.02, 0.1 * v, 0.2), 'sawtooth', 130 * p, t + 0.3, 0.24, 70 * p); });
reg('yap', (c, o, v, p, t) => { for (let i = 0; i < 5; i++) { const q = t + i * 0.36 + rand(0, 0.06), f = filter(c, envGain(c, o, q, 0.008, 0.16 * v, 0.1), 'bandpass', 950 * p, 2.4); osc(c, f, 'sawtooth', 430 * p, q, 0.13, 260 * p, 0.1); } });
reg('lamps', (c, o, v, _p, t) => { hiss(c, o, t, 0.03, 0.25 * v, 'bandpass', 1700, 900, 1.4, 0.001); for (let i = 0; i < 5; i++) osc(c, envGain(c, o, t + 0.08 + i * 0.09, 0.01, 0.045 * v, 0.2), 'sine', 420 / (1 + i * 0.22), t + 0.08 + i * 0.09, 0.24, 300 / (1 + i * 0.25)); });
reg('fuse', (c, o, v, p, t) => { const g = c.createGain(); g.connect(o); grains(g, t, 0.3, 14, 0.13 * v, [0.004, 0.014]); noise(c, filter(c, g, 'highpass', 3400 * p, 0.8), t, 0.34); hiss(c, o, t, 0.3, 0.06 * v, 'bandpass', 2600 * p, 4200, 0.9, 0.05); });
// the table
reg('pellet', (c, o, v, p, t) => { osc(c, envGain(c, o, t, 0.002, 0.11 * v, 0.05), 'triangle', 480 * p, t, 0.07, 270 * p, 0.04); hiss(c, o, t, 0.03, 0.055 * v, 'bandpass', 2300 * p, 1200, 1.2, 0.001); });
reg('coat', (c, o, v, p, t) => { hiss(c, o, t, 0.08, 0.07 * v, 'bandpass', 900 * p, 1700 * p, 1.6, 0.01); osc(c, envGain(c, o, t, 0.004, 0.06 * v, 0.1), 'sine', 760 * p, t, 0.12, 980 * p); });
reg('bran', (c, o, v, p, t) => { const g = c.createGain(); g.connect(o); grains(g, t, 0.16, 16, 0.1 * v, [0.003, 0.012]); noise(c, filter(c, g, 'bandpass', 2700 * p, 0.8), t, 0.2); });
reg('paper', (c, o, v, p, t) => { const g = c.createGain(); g.connect(o); grains(g, t, 0.42, 26, 0.17 * v, [0.006, 0.03]); noise(c, filter(c, g, 'bandpass', 2100 * p, 0.7), t, 0.5); });
reg('jar', (c, o, v, p, t) => { ting(c, o, t, 1560 * p, 0.05 * v, 0.35); hiss(c, o, t, 0.02, 0.06 * v, 'bandpass', 3000, 1800, 1, 0.001); });
reg('dial', (c, o, v, p, t) => { for (let i = 0; i < 3; i++) hiss(c, o, t + i * 0.045, 0.018, 0.13 * v, 'bandpass', 1500 * p, 900, 2, 0.001); });
reg('powder', (c, o, v, p, t) => { const g = c.createGain(); g.connect(o); grains(g, t, 0.3, 40, 0.09 * v, [0.004, 0.012]); noise(c, filter(c, g, 'lowpass', 2600 * p, 0.8), t, 0.34); osc(c, envGain(c, o, t + 0.28, 0.003, 0.12 * v, 0.09), 'triangle', 210 * p, t + 0.28, 0.12, 120 * p); });
reg('hm', (c, o, v, p, t) => { for (let i = 0; i < 2; i++) { const q = t + i * 0.12, f = filter(c, envGain(c, o, q, 0.03, 0.12 * v, 0.12), 'bandpass', 470 * p, 2.2); osc(c, f, 'sawtooth', rand(118, 140) * p, q, 0.17, rand(130, 165) * p, 0.14); } });
/** people looking up: a hundred soft vowels sliding upwards, then mittens */
reg('ooh', (c, o, v, p, t) => { for (let i = 0; i < 9; i++) { const q = t + rand(0, 0.16), f0 = rand(170, 380) * p, d = rand(0.7, 1.1), f = filter(c, envGain(c, o, q, 0.22, 0.032 * v, d), 'bandpass', rand(520, 720), 2.6); osc(c, f, 'sawtooth', f0, q, d + 0.2, f0 * 1.22, 0.4); } });
reg('clap', (c, o, v, _p, t) => { const g = c.createGain(); g.connect(o); grains(g, t, 1.9, 90, 0.15 * v, [0.01, 0.03]); noise(c, filter(c, g, 'bandpass', 900, 0.8), t, 2); });
reg('grand', (c, o, v, p, t) => { [0, 4, 7, 12, 16, 19].forEach((n, i) => ting(c, o, t + i * 0.085, 523.25 * Math.pow(2, n / 12) * p, 0.07 * v, 1.9)); });
reg('squeak', (c, o, v, p, t) => { for (let i = 0; i < 3; i++) osc(c, envGain(c, o, t + i * 0.17, 0.02, 0.05 * v, 0.1), 'triangle', 700 * p, t + i * 0.17, 0.14, 1150 * p, 0.1); });
