import { audio } from '../../core/audio';

/** Forest sounds of this chore: 'tracks.*'. Small synth recipes, nothing loud. */
type C = AudioContext;
const env = (c: C, out: AudioNode, t: number, a: number, v: number, d: number) => { const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); g.connect(out); return g; };
const tone = (c: C, out: AudioNode, type: OscillatorType, f: [number, number][], t: number, a: number, v: number, d: number) => { const o = c.createOscillator(), g = env(c, out, t, a, v, d); o.type = type; o.frequency.setValueAtTime(f[0][1], t); for (const [at, hz] of f.slice(1)) o.frequency.linearRampToValueAtTime(hz, t + at); o.connect(g); o.start(t); o.stop(t + a + d + 0.05); };
let buf: AudioBuffer | null = null;
const hiss = (c: C, out: AudioNode, t: number, a: number, v: number, d: number, type: BiquadFilterType, f0: number, f1 = f0, q = 1) => {
  if (!buf || buf.sampleRate !== c.sampleRate) { buf = c.createBuffer(1, c.sampleRate, c.sampleRate); const x = buf.getChannelData(0); for (let i = 0; i < x.length; i++) x[i] = Math.random() * 2 - 1; }
  const s = c.createBufferSource(), b = c.createBiquadFilter(), g = env(c, out, t, a, v, d); s.buffer = buf; s.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f0, t); b.frequency.linearRampToValueAtTime(f1, t + a + d); s.connect(b).connect(g); s.start(t, Math.random() * 0.8); s.stop(t + a + d + 0.05);
};
const reg = (n: string, f: (c: C, out: AudioNode, t: number, v: number, p: number) => void) => audio.registerSfx('tracks.' + n, (c, out, o) => f(c, out, c.currentTime + 0.004, o.volume, o.pitch));

export function registerTracksSfx(): void {
  if (audio.hasSfx('tracks.heart')) return;
  reg('heart', (c, o, t, v, p) => { for (const [d, k] of [[0, 1], [0.15, 0.7]]) tone(c, o, 'sine', [[0, 72 * p], [0.09, 44 * p]], t + d, 0.012, 0.5 * v * k, 0.13); });
  reg('snap', (c, o, t, v, p) => { hiss(c, o, t, 0.001, 0.55 * v, 0.05, 'bandpass', 2600 * p, 900, 1.4); tone(c, o, 'triangle', [[0, 900 * p], [0.03, 210]], t, 0.001, 0.34 * v, 0.07); hiss(c, o, t + 0.05, 0.001, 0.3 * v, 0.04, 'bandpass', 1800 * p, 1200, 2); });
  reg('crust', (c, o, t, v, p) => { for (let i = 0; i < 5; i++) hiss(c, o, t + i * 0.022 + Math.random() * 0.012, 0.001, 0.3 * v, 0.028, 'highpass', (2400 + Math.random() * 2200) * p, 3000, 2); tone(c, o, 'triangle', [[0, 420 * p], [0.05, 160]], t, 0.002, 0.12 * v, 0.06); });
  reg('ears', (c, o, t, v, p) => { tone(c, o, 'sine', [[0, 620 * p], [0.07, 930 * p]], t, 0.01, 0.13 * v, 0.1); tone(c, o, 'sine', [[0, 930 * p], [0.07, 1240 * p]], t + 0.09, 0.01, 0.1 * v, 0.13); });
  reg('sniff', (c, o, t, v, p) => { for (const d of [0, 0.13, 0.24]) hiss(c, o, t + d, 0.03, 0.16 * v, 0.06, 'bandpass', 1500 * p, 2500 * p, 3); });
  reg('pencil', (c, o, t, v, p) => { for (let i = 0; i < 9; i++) hiss(c, o, t + i * 0.055, 0.012, 0.15 * v, 0.035, 'bandpass', (i % 2 ? 3400 : 2600) * p, (i % 2 ? 2700 : 3500) * p, 1.6); });
  reg('drum', (c, o, t, v, p) => { for (let i = 0; i < 6; i++) tone(c, o, 'sine', [[0, 190 * p], [0.05, 90 * p]], t + i * 0.07, 0.003, 0.36 * v * (0.7 + (i % 2) * 0.3), 0.07); });
  reg('howl', (c, o, t, v, p) => { const dl = c.createDelay(1), fb = c.createGain(), lp = c.createBiquadFilter(); dl.delayTime.value = 0.34; fb.gain.value = 0.38; lp.type = 'lowpass'; lp.frequency.value = 1300; lp.connect(o); lp.connect(dl); dl.connect(fb).connect(dl); fb.connect(o); tone(c, lp, 'sine', [[0, 250 * p], [0.45, 470 * p], [1.3, 488 * p], [1.9, 330 * p]], t, 0.25, 0.24 * v, 2.1); tone(c, lp, 'triangle', [[0, 250 * p], [0.45, 472 * p], [1.3, 490 * p], [1.9, 332 * p]], t, 0.3, 0.07 * v, 1.9); });
  reg('wings', (c, o, t, v, p) => { for (let i = 0; i < 13; i++) hiss(c, o, t + i * 0.052, 0.008, 0.5 * v * (1 - i / 16), 0.034, 'lowpass', 900 * p, 300, 1); tone(c, o, 'sine', [[0, 110], [0.2, 50]], t, 0.004, 0.6 * v, 0.25); });
  reg('yawn', (c, o, t, v, p) => { tone(c, o, 'sawtooth', [[0, 170 * p], [0.5, 250 * p], [1.2, 110 * p]], t, 0.25, 0.05 * v, 1.0); hiss(c, o, t, 0.4, 0.1 * v, 0.8, 'bandpass', 700, 380, 1.5); });
  reg('squeak', (c, o, t, v, p) => { for (const d of [0, 0.12]) tone(c, o, 'sine', [[0, 2300 * p], [0.05, 3100 * p], [0.09, 2500 * p]], t + d, 0.006, 0.08 * v, 0.08); });
  reg('gust', (c, o, t, v, p) => { hiss(c, o, t, 0.9, 0.34 * v, 2.1, 'bandpass', 260 * p, 760 * p, 0.8); hiss(c, o, t + 0.3, 0.8, 0.1 * v, 1.8, 'bandpass', 1500 * p, 900 * p, 3); });
  reg('gnaw', (c, o, t, v, p) => { for (let i = 0; i < 7; i++) hiss(c, o, t + i * 0.07, 0.002, 0.2 * v, 0.03, 'bandpass', 2100 * p, 1500, 3); });
  reg('sting', (c, o, t, v, p) => { for (const [f, d] of [[220, 0], [311, 0.02], [440, 0.05]]) tone(c, o, 'triangle', [[0, f * p], [0.4, f * p * 0.94]], t + d, 0.01, 0.14 * v, 0.5); });
  reg('wonder', (c, o, t, v, p) => { [392, 494, 587, 740, 880].forEach((f, i) => tone(c, o, 'sine', [[0, f * p], [1, f * p]], t + i * 0.11, 0.03, 0.09 * v, 1.0)); });
  reg('leshy', (c, o, t, v, p) => { tone(c, o, 'triangle', [[0, 86 * p], [0.6, 70 * p], [1.4, 98 * p]], t, 0.3, 0.3 * v, 1.3); for (const d of [0.2, 0.7, 1.0]) hiss(c, o, t + d, 0.03, 0.18 * v, 0.2, 'bandpass', 420, 240, 6); });
}
export function buzz(p: number | number[]): void { try { if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(p); } catch { /* not allowed here */ } }
