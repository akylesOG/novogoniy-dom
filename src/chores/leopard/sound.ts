import { audio } from '../../core/audio';
import { envGain, filter, noise, noiseBuffer, osc } from '../../audio/util';

/** Rock, ice, rope and a very large cat. Every good hold also plays one note of a slow tune in A minor: the higher you are, the more of it you know. */
type C = AudioContext;
const reg = (n: string, f: (c: C, o: AudioNode, t: number, v: number, p: number) => void) => audio.registerSfx('leo.' + n, (c, o, { volume, pitch }) => f(c, o, c.currentTime + 0.003, volume, pitch * (0.97 + Math.random() * 0.06)));
const hit = (c: C, o: AudioNode, t: number, f: number, q: number, v: number, d: number, ty: BiquadFilterType = 'bandpass') => noise(c, filter(c, envGain(c, o, t, 0.002, v, d), ty, f, q), t, d + 0.02);
const tone = (c: C, o: AudioNode, t: number, f: number, v: number, d: number, f1 = f, ty: OscillatorType = 'sine', a = 0.004) => osc(c, envGain(c, o, t, a, v, d), ty, f, t, d + a, f1);
reg('rock', (c, o, t, v, p) => { hit(c, o, t, 900 * p, 0.8, 0.3 * v, 0.06); hit(c, o, t + 0.02, 2600 * p, 1, 0.09 * v, 0.09); tone(c, o, t, 170 * p, 0.2 * v, 0.08, 95); });
reg('snow', (c, o, t, v, p) => { for (let i = 0; i < 5; i++) hit(c, o, t + i * 0.022 + Math.random() * 0.012, 1500 * p + i * 160, 1, 0.16 * v, 0.035); tone(c, o, t, 120, 0.12 * v, 0.07, 70); });
reg('foot', (c, o, t, v, p) => { hit(c, o, t, 700 * p, 0.9, 0.16 * v, 0.05); hit(c, o, t + 0.03, 1900 * p, 1.2, 0.05 * v, 0.05); });
reg('strike', (c, o, t, v, p) => { hit(c, o, t, 3600 * p, 1.6, 0.3 * v, 0.03, 'highpass'); tone(c, o, t, 260 * p, 0.26 * v, 0.07, 120); for (const [f, a] of [[2350, 0.09], [3720, 0.05], [5100, 0.025]]) tone(c, o, t, f * p, a * v, 0.24); hit(c, o, t + 0.06, 5200, 2, 0.05 * v, 0.12); });
reg('creak', (c, o, t, v, p) => { for (let i = 0; i < 4; i++) tone(c, o, t + i * 0.05, (700 + Math.random() * 500) * p, 0.05 * v, 0.05, 1100 * p, 'triangle'); });
reg('shatter', (c, o, t, v) => { hit(c, o, t, 4200, 0.8, 0.22 * v, 0.14, 'highpass'); for (let i = 0; i < 9; i++) tone(c, o, t + i * 0.035 + Math.random() * 0.03, 1900 + Math.random() * 3600, 0.055 * v, 0.16); });
reg('clip', (c, o, t, v) => { for (const [d, f] of [[0, 2900], [0.07, 2300]]) { tone(c, o, t + d, f, 0.1 * v, 0.14); tone(c, o, t + d, f * 1.51, 0.05 * v, 0.1); hit(c, o, t + d, 5200, 2, 0.1 * v, 0.02); } });
reg('rope', (c, o, t, v, p) => { hit(c, o, t, 420 * p, 0.8, 0.3 * v, 0.18); tone(c, o, t, 150 * p, 0.28 * v, 0.22, 82); hit(c, o, t + 0.1, 1500, 1, 0.07 * v, 0.3); });
reg('slip', (c, o, t, v) => { hit(c, o, t, 1700, 0.9, 0.24 * v, 0.24); tone(c, o, t, 620, 0.09 * v, 0.3, 300, 'triangle', 0.03); });
reg('breath', (c, o, t, v, p) => { const g = envGain(c, o, t, 0.16, 0.055 * v, 0.34); noise(c, filter(c, g, 'bandpass', 900 * p, 0.7), t, 0.5); });
reg('purr', (c, o, t, v) => { const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.34 * v, t + 0.35); g.gain.setValueAtTime(0.34 * v, t + 1.5); g.gain.linearRampToValueAtTime(0, t + 2.1); g.connect(o); const am = c.createGain(); am.gain.value = 0.5; am.connect(g); const l = c.createGain(); l.gain.value = 0.5; l.connect(am.gain); osc(c, l, 'square', 23, t, 2.1); const lp = filter(c, am, 'lowpass', 260, 1.4); osc(c, lp, 'sawtooth', 58, t, 2.1); noise(c, lp, t, 2.1); });
reg('leap', (c, o, t, v) => { const g = envGain(c, o, t, 0.09, 0.2 * v, 0.34), f = filter(c, g, 'bandpass', 420, 0.8); f.frequency.linearRampToValueAtTime(1100, t + 0.2); noise(c, f, t, 0.45); });
reg('land', (c, o, t, v) => { tone(c, o, t, 96, 0.4 * v, 0.17, 42); for (let i = 0; i < 6; i++) hit(c, o, t + i * 0.018, 1100 + i * 180, 0.9, 0.14 * v, 0.045); });
reg('mew', (c, o, t, v, p) => { const g = envGain(c, o, t, 0.07, 0.2 * v, 0.36), f = filter(c, g, 'bandpass', 950 * p, 1.6); osc(c, f, 'sawtooth', 390 * p, t, 0.46, 260 * p, 0.42); f.frequency.linearRampToValueAtTime(1600 * p, t + 0.13); f.frequency.linearRampToValueAtTime(700 * p, t + 0.42); });
reg('chuff', (c, o, t, v) => { for (let i = 0; i < 4; i++) { hit(c, o, t + i * 0.075, 380, 1.1, 0.26 * v, 0.045); tone(c, o, t + i * 0.075, 95, 0.12 * v, 0.045, 70); } });
reg('huff', (c, o, t, v) => { const g = envGain(c, o, t, 0.02, 0.24 * v, 0.24); noise(c, filter(c, g, 'bandpass', 1500, 0.6), t, 0.3); });
reg('caw', (c, o, t, v, p) => { for (const d of [0, 0.15]) { const g = envGain(c, o, t + d, 0.01, 0.13 * v, 0.1), f = filter(c, g, 'bandpass', 2100 * p, 2); osc(c, f, 'sawtooth', 880 * p, t + d, 0.12, 610 * p); } });
reg('munch', (c, o, t, v) => { for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) hit(c, o, t + i * 0.22 + k * 0.025, 1500 + k * 500, 1.4, 0.15 * v, 0.03); });
reg('chime', (c, o, t, v, p) => { for (const [r, a, d] of [[1, 0.2, 2.6], [2.01, 0.07, 1.7], [2.76, 0.06, 1.1], [5.4, 0.02, 0.5]]) tone(c, o, t, 196 * r * p, a * v, d); });
/** kalimba */
reg('note', (c, o, t, v, p) => { tone(c, o, t, 220 * p, 0.17 * v, 0.9); tone(c, o, t, 440 * p, 0.05 * v, 0.5); tone(c, o, t, 220 * 5.4 * p, 0.018 * v, 0.06); });
const TUNE = [0, 3, 7, 5, 3, 7, 10, 12, 10, 7, 12, 15, 14, 12, 10, 7, 5, 7, 10, 7, 3, 5, 0, 3, 7, 12, 15, 17, 19, 15, 14, 12];
let step = 0;
interface Loop { c: C; src: AudioBufferSourceNode; g: GainNode; f: BiquadFilterNode } let loop: Loop | null = null, want = false, tried = 0;
audio.registerSfx('leo.wind', (c, o) => { kill(); if (!want) return; const src = c.createBufferSource(); src.buffer = noiseBuffer(c); src.loop = true; const g = c.createGain(); g.gain.value = 0; g.connect(o); const f = filter(c, g, 'bandpass', 340, 1); src.connect(f); src.start(); loop = { c, src, g, f }; });
function kill(): void { if (!loop) return; try { loop.src.stop(); loop.g.disconnect(); } catch { /* an old context */ } loop = null; }
export const sound = {
  play(n: string, volume = 1, pitch = 1): void { audio.play('leo.' + n, { volume, pitch }); },
  begin(): void { step = 0; want = true; }, end(): void { want = false; kill(); },
  note(v = 0.7): void { audio.play('leo.note', { volume: v, pitch: Math.pow(2, TUNE[step++ % TUNE.length] / 12) }); },
  /** wind that is always there: 0…1.5 */
  wind(p: number): void { if (!want) return; if (!loop || loop.c.state === 'closed') { if (performance.now() - tried > 500) { tried = performance.now(); loop = null; audio.play('leo.wind'); } return; } if (loop.c.state !== 'running') return; const t = loop.c.currentTime; loop.g.gain.setTargetAtTime(0.018 + p * 0.17, t, 0.25); loop.f.frequency.setTargetAtTime(280 + p * 430, t, 0.3); },
};
export function buzz(p: number | number[]): void { try { navigator.vibrate?.(p); } catch { /* not allowed */ } }
