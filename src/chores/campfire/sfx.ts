import { audio } from '../../core/audio';
import { envGain, filter, grains, noise, osc, rand } from '../../audio/util';

/** Sounds of the night, all synthesized: the fire itself, wood, the kettle, small voices, and Fedya's accordion. */
type C = AudioContext;
const hiss = (c: C, o: AudioNode, t: number, d: number, v: number, type: BiquadFilterType, a: number, b: number, q = 0.8, at = 0.01) => { const f = filter(c, envGain(c, o, t, at, v, d), type, a, q); f.frequency.exponentialRampToValueAtTime(Math.max(30, b), t + at + d); noise(c, f, t, at + d); };
const reg = (n: string, fn: (c: C, o: AudioNode, v: number, p: number, t: number) => void) => audio.registerSfx('cf.' + n, (c, o, { volume, pitch }) => fn(c, o, volume, pitch, c.currentTime + 0.004));
// 1.6 s of breathing fire; the scene overlaps them so it never stops
reg('roar', (c, o, v, p, t) => { const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.13 * v, t + 0.55); g.gain.linearRampToValueAtTime(0.1 * v, t + 0.95); g.gain.linearRampToValueAtTime(0, t + 1.6); g.connect(o); const f = filter(c, g, 'lowpass', 260 * p, 0.6); f.frequency.linearRampToValueAtTime(rand(300, 520) * p, t + 0.8); noise(c, f, t, 1.65, 0.8); const h = c.createGain(); h.connect(o); grains(h, t, 1.5, Math.round(3 + v * 10), 0.09 * v, [0.002, 0.012]); noise(c, filter(c, h, 'bandpass', 2600, 0.7), t, 1.6); });
reg('pop', (c, o, v, p, t) => { hiss(c, o, t, 0.028, 0.34 * v, 'bandpass', rand(1200, 3400) * p, 700, 1.2, 0.001); osc(c, envGain(c, o, t, 0.001, 0.1 * v, 0.03), 'triangle', rand(300, 700) * p, t, 0.04, 160, 0.03); });
reg('snap', (c, o, v, p, t) => { for (const [q, a] of [[0, 1], [0.03, 0.5], [0.09, 0.6]]) { hiss(c, o, t + q, 0.05, 0.42 * v * a, 'bandpass', 1500 * p, 500, 0.8, 0.001); osc(c, envGain(c, o, t + q, 0.001, 0.22 * v * a, 0.08), 'sine', 240 * p, t + q, 0.1, 80 * p, 0.08); } hiss(c, o, t + 0.06, 0.6, 0.09 * v, 'bandpass', 2600, 900, 0.6, 0.03); });
reg('wood', (c, o, v, p, t) => { osc(c, envGain(c, o, t, 0.002, 0.34 * v, 0.1), 'triangle', 330 * p, t, 0.14, 150 * p, 0.08); osc(c, envGain(c, o, t, 0.001, 0.1 * v, 0.05), 'sine', 910 * p, t, 0.06); hiss(c, o, t, 0.03, 0.18 * v, 'bandpass', 1900 * p, 900, 1, 0.001); });
reg('hiss', (c, o, v, _p, t) => { hiss(c, o, t, 0.5, 0.09 * v, 'highpass', 3800, 6000, 0.7, 0.03); });
reg('breath', (c, o, v, p, t) => { hiss(c, o, t, 0.34, 0.075 * v, 'bandpass', 620 * p, 900 * p, 0.6, 0.12); });
reg('flare', (c, o, v, p, t) => { hiss(c, o, t, 0.7, 0.24 * v, 'lowpass', 240 * p, 1500 * p, 0.6, 0.14); });
reg('match', (c, o, v, p, t) => { hiss(c, o, t, 0.13, 0.3 * v, 'highpass', 2600 * p, 4600, 0.8, 0.02); hiss(c, o, t + 0.12, 0.5, 0.26 * v, 'bandpass', 1500 * p, 3200, 0.5, 0.04); });
reg('puffout', (c, o, v, p, t) => { hiss(c, o, t, 0.24, 0.2 * v, 'lowpass', 1500 * p, 240, 0.7, 0.01); });
reg('gust', (c, o, v, p, t) => { const f = filter(c, envGain(c, o, t, 1.1, 0.24 * v, 2.6), 'bandpass', 260 * p, 1.4); f.frequency.linearRampToValueAtTime(760 * p, t + 1.3); f.frequency.linearRampToValueAtTime(300 * p, t + 3.4); noise(c, f, t, 3.8); });
reg('boil', (c, o, v, p, t) => { for (let i = 0; i < 5; i++) { const q = t + i * rand(0.05, 0.09); osc(c, envGain(c, o, q, 0.006, 0.06 * v, 0.06), 'sine', rand(260, 520) * p, q, 0.08, rand(620, 900) * p, 0.06); } });
reg('whistle', (c, o, v, p, t) => { const g = envGain(c, o, t, 0.35, 0.05 * v, 0.8), a = osc(c, g, 'sine', 1180 * p, t, 1.2, 1480 * p, 0.6), l = c.createGain(); l.gain.value = 26; osc(c, l, 'sine', 17, t, 1.2); l.connect(a.frequency); });
reg('pour', (c, o, v, p, t) => { hiss(c, o, t, 0.9, 0.1 * v, 'bandpass', 900 * p, 2100 * p, 2, 0.08); for (let i = 0; i < 9; i++) osc(c, envGain(c, o, t + i * 0.09, 0.005, 0.05 * v, 0.05), 'sine', (380 + i * 46) * p, t + i * 0.09, 0.07, (520 + i * 60) * p, 0.05); });
reg('munch', (c, o, v, p, t) => { for (let i = 0; i < 3; i++) { const g = c.createGain(); g.connect(o); grains(g, t + i * 0.2, 0.11, 9, 0.26 * v, [0.004, 0.02]); noise(c, filter(c, g, 'bandpass', 1500 * p, 0.8), t + i * 0.2, 0.15); } });
reg('plop', (c, o, v, p, t) => { osc(c, envGain(c, o, t, 0.004, 0.2 * v, 0.12), 'sine', 300 * p, t, 0.16, 760 * p, 0.09); });
reg('steps', (c, o, v, p, t) => { for (let i = 0; i < 5; i++) { const g = c.createGain(); g.connect(o); grains(g, t + i * 0.32, 0.12, 12, 0.14 * v, [0.006, 0.02]); noise(c, filter(c, g, 'bandpass', 1900 * p, 0.7), t + i * 0.32, 0.16); } });
reg('voice', (c, o, v, p, t) => { const f = filter(c, envGain(c, o, t, 0.014, 0.12 * v, 0.08), 'bandpass', 620 * p + rand(-90, 160), 2); osc(c, f, 'sawtooth', 150 * p, t, 0.11, 132 * p, 0.09); });
reg('chime', (c, o, v, p, t) => { [0, 4, 7, 12].forEach((n, i) => { const f = 587.33 * Math.pow(2, n / 12) * p, q = t + i * 0.085; osc(c, envGain(c, o, q, 0.004, 0.1 * v, 0.7), 'sine', f, q, 0.8); osc(c, envGain(c, o, q, 0.002, 0.03 * v, 0.25), 'sine', f * 3.01, q, 0.3); }); });
reg('ready', (c, o, v, p, t) => { [0, 7].forEach((n, i) => osc(c, envGain(c, o, t + i * 0.11, 0.004, 0.12 * v, 0.4), 'sine', 880 * Math.pow(2, n / 12) * p, t + i * 0.11, 0.5)); });
reg('page', (c, o, v, p, t) => { hiss(c, o, t, 0.22, 0.13 * v, 'bandpass', 1800 * p, 3400, 0.7, 0.05); });
reg('shimmer', (c, o, v, p, t) => { for (let i = 0; i < 12; i++) { const q = t + i * 0.07, f = 1046 * Math.pow(2, [0, 2, 4, 7, 9][i % 5] / 12 + Math.floor(i / 5)) * p * 0.5; osc(c, envGain(c, o, q, 0.006, 0.05 * v, 0.6), 'sine', f, q, 0.7); } });
reg('bird', (c, o, v, p, t) => { for (const [q, f] of [[0, 2900], [0.13, 3500], [0.26, 3100], [0.5, 3700], [0.6, 3300]]) osc(c, envGain(c, o, t + q, 0.01, 0.045 * v, 0.09), 'sine', f * p, t + q, 0.12, f * p * 1.12, 0.09); });
reg('twig', (c, o, v, p, t) => { hiss(c, o, t, 0.03, 0.2 * v, 'bandpass', 2300 * p, 1200, 1, 0.001); });
// one accordion reed: two slightly detuned saws through a soft filter. pitch = frequency / 220
reg('reed', (c, o, v, p, t) => { const d = 0.42, g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.085 * v, t + 0.05); g.gain.linearRampToValueAtTime(0.06 * v, t + d); g.gain.linearRampToValueAtTime(0, t + d + 0.1); g.connect(o); const f = filter(c, g, 'lowpass', 1900, 0.8); osc(c, f, 'sawtooth', 220 * p, t, d + 0.1); osc(c, f, 'sawtooth', 220 * p * 1.007, t, d + 0.1); });
reg('oom', (c, o, v, p, t) => { const g = envGain(c, filter(c, o, 'lowpass', 900), t, 0.03, 0.08 * v, 0.26); osc(c, g, 'sawtooth', 220 * p, t, 0.3); osc(c, g, 'triangle', 110 * p, t, 0.3); });

/** «Картошка в золе», an original waltz in A minor: semitones from A3, one entry per beat (null = the note holds). */
export const WALTZ: (number | null)[] = [7, null, 8, 7, null, 3, 5, null, 7, 3, null, null, 0, null, 3, 5, 3, 2, 3, null, 0, -5, null, null, 7, null, 8, 10, null, 12, 15, null, 12, 10, null, null, 8, 7, 5, 7, 3, 0, 2, null, -1, 0, null, null];
export const BASS = [0, 0, 5, 0, 5, 0, 7, 0, 0, 3, 8, 3, 5, 0, 7, 0];
