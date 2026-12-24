import { audio } from '../../core/audio';

/** Sounds of the thicket: 'leshy.*'. Woody, close and quiet. */
type C = AudioContext;
const env = (c: C, out: AudioNode, t: number, a: number, v: number, d: number) => { const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(Math.max(0.0002, v), t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); g.connect(out); return g; };
const tone = (c: C, out: AudioNode, type: OscillatorType, f: [number, number][], t: number, a: number, v: number, d: number) => { const o = c.createOscillator(), g = env(c, out, t, a, v, d); o.type = type; o.frequency.setValueAtTime(f[0][1], t); for (const [at, hz] of f.slice(1)) o.frequency.linearRampToValueAtTime(hz, t + at); o.connect(g); o.start(t); o.stop(t + a + d + 0.05); };
let buf: AudioBuffer | null = null;
const hiss = (c: C, out: AudioNode, t: number, a: number, v: number, d: number, type: BiquadFilterType, f0: number, f1 = f0, q = 1) => {
  if (!buf || buf.sampleRate !== c.sampleRate) { buf = c.createBuffer(1, c.sampleRate, c.sampleRate); const x = buf.getChannelData(0); for (let i = 0; i < x.length; i++) x[i] = Math.random() * 2 - 1; }
  const s = c.createBufferSource(), b = c.createBiquadFilter(), g = env(c, out, t, a, v, d); s.buffer = buf; s.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f0, t); b.frequency.linearRampToValueAtTime(f1, t + a + d); s.connect(b).connect(g); s.start(t, Math.random() * 0.8); s.stop(t + a + d + 0.05);
};
/** a sung vowel: two formants over a soft buzz */
const vowel = (c: C, out: AudioNode, t: number, hz: [number, number][], F: [number, number], G: [number, number], v: number, d: number) => {
  const o = c.createOscillator(), g = env(c, out, t, 0.06, v, d); o.type = 'sawtooth'; o.frequency.setValueAtTime(hz[0][1], t); for (const [at, h] of hz.slice(1)) o.frequency.linearRampToValueAtTime(h, t + at);
  for (const [a, b, k] of [[F[0], G[0], 1], [F[1], G[1], 0.5]]) { const f = c.createBiquadFilter(), q = c.createGain(); f.type = 'bandpass'; f.Q.value = 7; f.frequency.setValueAtTime(a, t); f.frequency.linearRampToValueAtTime(b, t + d * 0.6); q.gain.value = k; o.connect(f).connect(q).connect(g); }
  o.start(t); o.stop(t + d + 0.12);
};
const reg = (n: string, f: (c: C, out: AudioNode, t: number, v: number, p: number) => void) => audio.registerSfx('leshy.' + n, (c, out, o) => f(c, out, c.currentTime + 0.004, o.volume, o.pitch));

export function registerLeshySfx(): void {
  if (audio.hasSfx('leshy.patter')) return;
  // tiptoe: three quick little crunches and a rustle
  reg('patter', (c, o, t, v, p) => { for (let i = 0; i < 4; i++) { hiss(c, o, t + i * 0.12, 0.004, 0.24 * v, 0.045, 'bandpass', 1500 * p * (i % 2 ? 1.25 : 1), 800, 1.6); tone(c, o, 'triangle', [[0, 240 * p], [0.04, 130 * p]], t + i * 0.12, 0.003, 0.12 * v, 0.05); } hiss(c, o, t, 0.15, 0.06 * v, 0.4, 'highpass', 3600, 4800, 0.7); });
  reg('bump', (c, o, t, v, p) => { tone(c, o, 'triangle', [[0, 190 * p], [0.07, 90 * p]], t, 0.003, 0.3 * v, 0.12); hiss(c, o, t + 0.03, 0.01, 0.1 * v, 0.2, 'highpass', 3000, 2200, 0.7); });
  reg('giggle', (c, o, t, v, p) => { for (let i = 0; i < 6; i++) vowel(c, o, t + i * 0.105, [[0, (360 - i * 16) * p], [0.07, (290 - i * 14) * p]], [420, 2100], [380, 1900], 0.36 * v * (1 - i * 0.1), 0.075); });
  reg('talk', (c, o, t, v, p) => { const n = 4 + Math.floor(Math.random() * 3); let q = t; for (let i = 0; i < n; i++) { const f = (120 + Math.random() * 60) * p, d = 0.08 + Math.random() * 0.09; vowel(c, o, q, [[0, f], [d, f * (0.86 + Math.random() * 0.3)]], [430 + Math.random() * 300, 1000 + Math.random() * 700], [350 + Math.random() * 300, 900 + Math.random() * 600], 0.42 * v, d); q += d + 0.05; } });
  reg('au', (c, o, t, v, p) => { vowel(c, o, t, [[0, 330 * p], [0.16, 440 * p]], [820, 1250], [760, 1150], 0.5 * v, 0.2); vowel(c, o, t + 0.2, [[0, 440 * p], [0.5, 392 * p]], [420, 800], [330, 700], 0.5 * v, 0.62); });
  reg('ua', (c, o, t, v, p) => { vowel(c, o, t, [[0, 200 * p], [0.18, 170 * p]], [330, 700], [340, 720], 0.5 * v, 0.22); vowel(c, o, t + 0.24, [[0, 190 * p], [0.4, 260 * p]], [760, 1150], [820, 1250], 0.5 * v, 0.4); });
  reg('caught', (c, o, t, v, p) => { hiss(c, o, t, 0.01, 0.4 * v, 0.35, 'bandpass', 900 * p, 3400 * p, 0.8); [262, 330, 392, 523].forEach((f, i) => tone(c, o, 'triangle', [[0, f * p], [0.2, f * p * 1.01]], t + 0.08 + i * 0.07, 0.01, 0.16 * v, 0.4)); });
  reg('flip', (c, o, t, v, p) => { tone(c, o, 'sine', [[0, 880 * p], [0.5, 220 * p], [1, 660 * p]], t, 0.3, 0.12 * v, 0.9); tone(c, o, 'sine', [[0, 440 * p], [0.5, 990 * p], [1, 330 * p]], t, 0.4, 0.1 * v, 0.9); hiss(c, o, t, 0.55, 0.2 * v, 0.25, 'bandpass', 300, 2800, 0.9); });
  reg('whistle', (c, o, t, v, p) => { tone(c, o, 'sine', [[0, 1300 * p], [0.18, 2300 * p], [0.3, 1500 * p], [0.62, 2700 * p]], t, 0.03, 0.2 * v, 0.7); hiss(c, o, t + 0.6, 0.5, 0.5 * v, 1.5, 'bandpass', 240, 900, 0.7); });
  reg('find', (c, o, t, v, p) => { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(c, o, 'sine', [[0, f * p], [1, f * p]], t + i * 0.075, 0.008, 0.13 * v, 0.55)); });
  reg('wonder', (c, o, t, v, p) => { [294, 370, 440, 554, 659].forEach((f, i) => tone(c, o, 'sine', [[0, f * p], [1.4, f * p]], t + i * 0.16, 0.12, 0.09 * v, 1.5)); });
  reg('mush', (c, o, t, v, p) => tone(c, o, 'sine', [[0, 300 * p], [0.08, 620 * p]], t, 0.006, 0.2 * v, 0.12));
  reg('munch', (c, o, t, v, p) => { for (let i = 0; i < 6; i++) hiss(c, o, t + i * 0.13, 0.006, 0.3 * v, 0.06, 'bandpass', (i % 2 ? 1100 : 1500) * p, 700, 1.4); });
  reg('roll', (c, o, t, v, p) => hiss(c, o, t, 0.2, 0.16 * v, 1.0, 'bandpass', 700 * p, 1300 * p, 1.5));
  reg('hush', (c, o, t, v, p) => { hiss(c, o, t, 0.05, 0.2 * v, 0.5, 'lowpass', 1800 * p, 200, 0.8); tone(c, o, 'sine', [[0, 180 * p], [0.5, 70]], t, 0.02, 0.2 * v, 0.5); });
}
export function buzz(p: number | number[]): void { try { navigator.vibrate?.(p); } catch { /* not allowed here */ } }
