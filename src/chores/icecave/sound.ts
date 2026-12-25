import { audio } from '../../core/audio';
import { quality } from '../../core/quality';
import { envGain, filter, noise, osc, reverbIR } from '../../audio/util';

/** Glass music. Every lit crystal holds a tone (the longer the way of the light, the richer the chord), turning rings like a wet finger on a glass, the cave answers with a long echo. */
const SCALE = [0, 2, 4, 7, 9]; let key = 0; const hz = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);
export const midi = (d: number): number => 57 + key + Math.floor(d / 5) * 12 + SCALE[((d % 5) + 5) % 5];
interface Desk { ctx: AudioContext; dry: GainNode; wet: GainNode }
let desk: Desk | null = null, want = false, tried = 0;
audio.registerSfx('icecave.desk', (ctx, out) => {
  if (desk?.ctx === ctx) return; const dry = ctx.createGain(), wet = ctx.createGain(); dry.gain.value = 0.85; wet.gain.value = 0.5; dry.connect(out); if (quality.level < 2) { const cv = ctx.createConvolver(); cv.buffer = reverbIR(ctx, 3.4, 2.4, 0.5); wet.connect(cv); cv.connect(out); } else { const d = ctx.createDelay(1), f = ctx.createGain(); d.delayTime.value = 0.27; f.gain.value = 0.42; wet.connect(d); d.connect(f); f.connect(d); d.connect(out); } desk = { ctx, dry, wet };
});
function get(): Desk | null { if (!want) return null; if (desk?.ctx.state === 'closed') desk = null; if (performance.now() - tried > 500 && desk?.ctx.state !== 'running') { tried = performance.now(); if (audio.state === 'running') { desk = null; audio.play('icecave.desk'); } } return desk?.ctx.state === 'running' ? desk : null; }
const put = (D: Desk, wet = 0.7, pan = 0): AudioNode => { const p = D.ctx.createStereoPanner(), g = D.ctx.createGain(); p.pan.value = Math.max(-0.8, Math.min(0.8, pan)); g.gain.value = wet; p.connect(D.dry); p.connect(g); g.connect(D.wet); return p; };
const glass = (c: AudioContext, o: AudioNode, f: number, t: number, v: number, d = 1.4): void => { for (const [r, a, k] of [[1, 0.12, 1], [2.32, 0.05, 0.6], [4.25, 0.03, 0.3], [6.63, 0.012, 0.16]]) osc(c, envGain(c, o, t, 0.002, a * v, d * k), 'sine', f * r, t, d * k + 0.05); };
interface Tone { o: OscillatorNode; o2: OscillatorNode; g: GainNode }
let tones: Tone[] = [], toneCtx: AudioContext | null = null, rub: { o: OscillatorNode; g: GainNode } | null = null;
const drop = (): void => { for (const q of [...tones, ...(rub ? [rub] : [])]) try { const t = toneCtx!.currentTime; q.g.gain.setTargetAtTime(0, t, 0.2); q.o.stop(t + 1.2); if ('o2' in q) (q as Tone).o2.stop(t + 1.2); } catch { /* context is gone */ } tones = []; rub = null; toneCtx = null; };
export const sound = {
  start(k: number): void { key = k; want = true; tried = 0; },
  stop(): void { want = false; drop(); const d = desk; desk = null; if (d) setTimeout(() => { try { d.dry.disconnect(); d.wet.disconnect(); } catch { /* gone */ } }, 1500); },
  /** the held chord: colours inside each lit crystal in the order of the light */
  chord(lit: { deg: number; v: number }[], turning: number): void {
    const D = get(); if (!D) return; const c = D.ctx, t = c.currentTime; if (toneCtx !== c) { drop(); toneCtx = c; for (let i = 0; i < 5; i++) { const g = c.createGain(), o = c.createOscillator(), o2 = c.createOscillator(); g.gain.value = 0; o2.type = 'triangle'; o.connect(g); const h = c.createGain(); h.gain.value = 0.22; o2.connect(h); h.connect(g); g.connect(D.dry); g.connect(D.wet); o.start(); o2.start(); tones.push({ o, o2, g }); } const g = c.createGain(), o = c.createOscillator(); g.gain.value = 0; o.connect(g); g.connect(D.wet); o.start(); rub = { o, g }; }
    tones.forEach((q, i) => { const n = lit[i]; q.g.gain.setTargetAtTime(n ? 0.03 * n.v * (1 + 0.25 * Math.sin(t * (1.1 + i * 0.3) + i)) : 0, t, 0.25); if (n) { const f = hz(midi(n.deg)); q.o.frequency.setTargetAtTime(f, t, 0.05); q.o2.frequency.setTargetAtTime(f * 1.003, t, 0.05); } }); rub!.g.gain.setTargetAtTime(Math.min(0.05, turning * 0.02), t, 0.06); rub!.o.frequency.setTargetAtTime(hz(midi(12)) * (1 + Math.min(0.5, turning * 0.06)), t, 0.09);
  },
  tick(d: number, pan = 0, v = 1): void { const D = get(); if (D) glass(D.ctx, put(D, 0.5, pan), hz(midi(d)), D.ctx.currentTime, 0.3 * v, 0.5); },
  /** the ray falls into something */
  touch(d: number, pan = 0): void { const D = get(); if (D) { const t = D.ctx.currentTime, o = put(D, 0.9, pan); glass(D.ctx, o, hz(midi(d + 5)), t, 0.8); glass(D.ctx, o, hz(midi(d + 7)), t + 0.07, 0.4); } },
  rise(k: number, pan = 0): void { const D = get(); if (D) glass(D.ctx, put(D, 0.8, pan), hz(midi(5 + Math.round(k * 9))), D.ctx.currentTime, 0.4, 0.8); },
  wake(): void { const D = get(); if (!D) return; const o = put(D, 1); for (let i = 0; i < 10; i++) glass(D.ctx, o, hz(midi(3 + i)), D.ctx.currentTime + i * 0.06, 0.55); for (const q of [0, 2, 3, 5]) osc(D.ctx, envGain(D.ctx, o, D.ctx.currentTime, 0.4, 0.06, 2.6), 'triangle', hz(midi(q)), D.ctx.currentTime, 3); },
  no(): void { const D = get(); if (D) { const t = D.ctx.currentTime, o = put(D, 0.5); osc(D.ctx, envGain(D.ctx, o, t, 0.02, 0.08, 0.2), 'triangle', hz(midi(8)), t, 0.25, hz(midi(7)), 0.15); osc(D.ctx, envGain(D.ctx, o, t + 0.17, 0.02, 0.08, 0.3), 'triangle', hz(midi(6)), t + 0.17, 0.35, hz(midi(5)), 0.2); } },
  breath(): void { const D = get(); if (D) { const t = D.ctx.currentTime, f = filter(D.ctx, envGain(D.ctx, put(D, 0.4), t, 0.25, 0.2, 0.7), 'bandpass', 900, 0.6); f.frequency.setValueAtTime(500, t); f.frequency.linearRampToValueAtTime(1500, t + 0.4); noise(D.ctx, f, t, 1.1); } },
  sizzle(): void { const D = get(); if (D) { const t = D.ctx.currentTime; noise(D.ctx, filter(D.ctx, envGain(D.ctx, put(D, 0.3), t, 0.03, 0.05, 0.25), 'highpass', 4200, 0.5), t, 0.3); osc(D.ctx, envGain(D.ctx, put(D, 0.7), t + Math.random() * 0.1, 0.002, 0.05, 0.12), 'sine', 900 + Math.random() * 900, t, 0.25, 1900, 0.1); } },
  crack(): void { const D = get(); if (D) { const o = put(D, 0.8), t = D.ctx.currentTime; for (let i = 0; i < 9; i++) { const u = t + i * 0.035 + Math.random() * 0.03; noise(D.ctx, filter(D.ctx, envGain(D.ctx, o, u, 0.001, 0.16, 0.05), 'bandpass', 1600 + Math.random() * 3500, 2), u, 0.08); glass(D.ctx, o, 1200 + Math.random() * 2600, u, 0.3, 0.4); } } },
  slide(v: number): void { const D = get(); if (D) { const t = D.ctx.currentTime; noise(D.ctx, filter(D.ctx, envGain(D.ctx, put(D, 0.3), t, 0.04, 0.05 * v, 0.14), 'bandpass', 520, 1.4), t, 0.2); } },
  pearl(): void { const D = get(); if (D) { const o = put(D, 1); [10, 12, 14, 17, 15, 19].forEach((d, i) => glass(D.ctx, o, hz(midi(d)), D.ctx.currentTime + i * 0.085, 0.6, 1.2)); } },
  /** voices of the woken: small melodies in their own timbre */
  voice(kind: string, v = 1): void {
    const D = get(); if (!D) return; const c = D.ctx, t = c.currentTime + 0.01, o = put(D, 0.8), low = kind === 'bear' || kind === 'mammoth', yawn = kind === 'mammoth';
    if (yawn) { const f = hz(45 + key), g = envGain(c, o, t, 0.5, 0.2 * v, 1.2), lp = filter(c, g, 'lowpass', 700, 1); osc(c, lp, 'sawtooth', f, t, 1.7, f * 1.9, 0.6); osc(c, envGain(c, o, t + 1.3, 0.03, 0.12 * v, 0.5), 'triangle', f * 2.6, t + 1.3, 0.6, f * 3.4, 0.25); return; }
    if (kind === 'bat') { [10, 12, 14, 12, 15].forEach((d, i) => osc(c, envGain(c, o, t + i * 0.13, 0.02, 0.06 * v, 0.22), 'triangle', hz(midi(d)), t + i * 0.13, 0.3)); return; }
    if (kind === 'dragonfly') { for (let i = 0; i < 14; i++) noise(c, filter(c, envGain(c, o, t + i * 0.05, 0.001, 0.07 * v, 0.03), 'bandpass', 3000, 3), t + i * 0.05, 0.04); osc(c, envGain(c, o, t + 0.6, 0.1, 0.05 * v, 0.8), 'sawtooth', 130, t + 0.6, 1, 175, 0.5); return; }
    if (kind === 'letter') { for (let i = 0; i < 4; i++) noise(c, filter(c, envGain(c, o, t + i * 0.07, 0.01, 0.08 * v, 0.06), 'highpass', 2600), t + i * 0.07, 0.1); return; }
    if (kind === 'icefall') { for (let i = 0; i < 16; i++) glass(c, o, hz(midi(17 - (i * 3) % 11)), t + i * 0.07, 0.35 * v, 0.9); return; }
    const L: Record<string, number[]> = { hare: [7, 9, 12], fox: [5, 9, 7, 10], owl: [5, 5, 2], deer: [2, 5, 7], bear: [0, 2, 0], fish: [9, 7, 11, 14], bird: [12, 14, 12, 15, 14], flower: [7, 9, 11, 14] }; (L[kind] ?? [5, 7, 9]).forEach((d, i) => { const u = t + i * 0.12, f = hz(midi(d) - (low ? 12 : 0)); osc(c, envGain(c, o, u, 0.03, 0.12 * v, 0.24), low ? 'sawtooth' : 'triangle', f * 0.95, u, 0.32, f, 0.06); });
  },
  pipe(d: number, long = 0.7, v = 1, at = 0): void { const D = get(); if (!D) return; const c = D.ctx, t = c.currentTime + 0.01 + at, g = envGain(c, put(D, 0.9), t, 0.05, 0.1 * v, long), f = hz(midi(d)); osc(c, g, 'triangle', f, t, long + 0.1); osc(c, g, 'sine', f * 2, t, long + 0.1); noise(c, filter(c, envGain(c, put(D, 0.5), t, 0.02, 0.03 * v, 0.08), 'bandpass', f * 3, 2), t, 0.1); },
  /** the fir wakes: «В лесу родилась ёлочка» (L. Bekman, 1905). Beats of each note come back for the lights */
  song(): number[] { const D = get(), N: [number, number][] = [[60, 1], [69, 1], [69, 1], [67, 1], [69, 1], [65, 1], [60, 1], [60, 1], [60, 1], [69, 1], [69, 1], [70, 1], [67, 1], [72, 3], [72, 1], [62, 1], [62, 1], [70, 1], [70, 1], [69, 1], [67, 1], [65, 1], [60, 1], [69, 1], [69, 1], [67, 1], [69, 1], [65, 3]]; let b = 0; const at: number[] = []; for (const [m, l] of N) { const T = b * 0.36; at.push(T); if (D) { const c = D.ctx, o = put(D, 0.8), t = c.currentTime + 0.05 + T; glass(c, o, hz(m + 12), t, 0.9, 1.5); osc(c, envGain(c, o, t, 0.03, 0.05, 0.36 * l), 'triangle', hz(m), t, 0.4 * l); if (at.length % 3 === 2) for (const q of [41, 48, 53]) osc(c, envGain(c, o, t, 0.05, 0.035, 0.9), 'triangle', hz(q), t, 1); } b += l; } return at; },
};
export const buzz = (p: number | number[]): void => { try { navigator.vibrate?.(p); } catch { /* not allowed */ } };
