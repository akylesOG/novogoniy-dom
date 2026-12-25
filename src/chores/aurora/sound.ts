import { audio } from '../../core/audio';
import { quality } from '../../core/quality';
import { envGain, filter, noise, noiseBuffer, osc, reverbIR } from '../../audio/util';
import type { BeingId, Brush } from './data';

/**
 * The instrument. Height = pitch on a five-note scale (so nothing can sound wrong), colour = voice, the solar wind = the bow that crosses the sky
 * once in four seconds and plays every fold it meets. Everyone who is awake adds a part of their own.
 */
export const DEGREES = 12, STEPS = 16, STEP = 0.25;
const MINOR = [0, 3, 5, 7, 10], MAJOR = [0, 2, 4, 7, 9];
/** roots and thirds under the scale: four bars, original */
const CH_MIN = [[0, 7, 15], [-4, 8, 12], [3, 10, 19], [-2, 10, 14]], CH_MAJ = [[0, 7, 16], [-3, 9, 12], [5, 9, 12], [-5, 7, 14]];
const st = { key: 0, major: false, bar: 0, grid: 0 };
const hz = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);
export const midiOf = (deg: number): number => { const s = st.major ? MAJOR : MINOR, d = Math.max(-5, deg) + 5; return 45 + st.key + Math.floor(d / 5) * 12 + s[d % 5]; };

interface Desk { ctx: AudioContext; out: AudioNode; dry: GainNode; wet: GainNode; pad: GainNode }
let desk: Desk | null = null, want = false, tried = 0;
audio.registerSfx('aurora.desk', (ctx, out) => {
  if (desk && desk.ctx === ctx) return; const dry = ctx.createGain(), wet = ctx.createGain(), pad = ctx.createGain(); dry.gain.value = 0.9; wet.gain.value = 0.42; pad.gain.value = 1; dry.connect(out); pad.connect(out);
  // an echo between two mountains, then the air of the valley
  const d = ctx.createDelay(1), fb = ctx.createGain(), lp = ctx.createBiquadFilter(); d.delayTime.value = STEP * 1.5; fb.gain.value = 0.34; lp.type = 'lowpass'; lp.frequency.value = 2300; wet.connect(d); d.connect(lp); lp.connect(fb); fb.connect(d); lp.connect(out);
  if (quality.level < 2) { const cv = ctx.createConvolver(), g = ctx.createGain(); cv.buffer = reverbIR(ctx, 2.6, 2.6, 0.6); g.gain.value = 0.9; wet.connect(cv); cv.connect(g); g.connect(out); }
  desk = { ctx, out, dry, wet, pad };
});
function get(): Desk | null {
  if (!want) return null; if (desk && (desk.ctx.state === 'closed')) desk = null;
  if (performance.now() - tried > 500 && (!desk || desk.ctx.state !== 'running')) { tried = performance.now(); if (audio.state === 'running') { desk = null; audio.play('aurora.desk'); } }
  return desk && desk.ctx.state === 'running' ? desk : null;
}
/** a place to put one sound: into the dry line and a share of it into the valley */
function put(D: Desk, pan: number, wet: number): AudioNode { const g = D.ctx.createGain(); g.connect(D.wet); g.gain.value = wet; const p = D.ctx.createStereoPanner(); p.pan.value = Math.max(-0.8, Math.min(0.8, pan)); p.connect(D.dry); p.connect(g); return p; }

function voice(c: AudioContext, o: AudioNode, b: Exclude<Brush, 'prism'>, m: number, t: number, v: number, long: number): void {
  if (b === 'emerald') { const f = hz(m + 12), g = envGain(c, o, t, 0.008, 0.2 * v, 1.5 + long); osc(c, g, 'sine', f, t, 1.6 + long); osc(c, envGain(c, o, t, 0.004, 0.07 * v, 0.7), 'sine', f * 2.004, t, 0.8); osc(c, envGain(c, o, t, 0.002, 0.03 * v, 0.24), 'triangle', f * 4.01, t, 0.3); }
  else if (b === 'rose') { const f = hz(m), g = envGain(c, o, t, 0.13, 0.13 * v, 1.9 + long), lp = filter(c, g, 'lowpass', 520 + f * 1.6, 0.8); osc(c, lp, 'sawtooth', f * 1.004, t, 2.1 + long); osc(c, lp, 'sawtooth', f * 0.996, t, 2.1 + long); osc(c, envGain(c, o, t, 0.1, 0.1 * v, 1.6), 'sine', f, t, 1.8); }
  else if (b === 'violet') { const f = hz(m + 24); osc(c, envGain(c, o, t, 0.002, 0.11 * v, 0.9), 'sine', f, t, 1); osc(c, envGain(c, o, t, 0.001, 0.035 * v, 0.35), 'sine', f * 4, t, 0.4); osc(c, envGain(c, o, t + STEP / 2, 0.002, 0.045 * v, 0.6), 'sine', f, t + STEP / 2, 0.7); }
  else if (b === 'ice') { const f = hz(m + 12), g = envGain(c, o, t, 0.07, 0.17 * v, 1.2 + long), q = osc(c, g, 'triangle', f, t, 1.4 + long), l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 5.1; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * 0.006, t + 0.5); l.connect(lg); lg.connect(q.frequency); l.start(t); l.stop(t + 1.5 + long); noise(c, filter(c, envGain(c, o, t, 0.03, 0.05 * v, 0.3), 'bandpass', f * 2, 6), t, 0.4); }
  else { const f = hz(m + 12); for (const [r, a, d] of [[1, 0.13, 2.4], [2.01, 0.07, 1.5], [2.76, 0.05, 0.9], [5.4, 0.022, 0.4]]) osc(c, envGain(c, o, t, 0.002, a * v, d), 'sine', f * r, t, d + 0.1); }
}
const RAINBOW = ['emerald', 'violet', 'ice', 'gold', 'rose'] as const; let rb = 0;

// the voice that sings while the finger draws
interface Sing { o1: OscillatorNode; o2: OscillatorNode; g: GainNode; lp: BiquadFilterNode; ctx: AudioContext }
let sing: Sing | null = null;
interface Air { src: AudioBufferSourceNode; g: GainNode; f: BiquadFilterNode; ctx: AudioContext }
let air: Air | null = null;

export const sound = {
  start(key: number, major: boolean): void { st.key = key; st.major = major; st.bar = 0; st.grid = 0; want = true; tried = 0; },
  stop(): void { want = false; sound.hush(); if (air) { try { air.g.gain.setTargetAtTime(0, air.ctx.currentTime, 0.1); air.src.stop(air.ctx.currentTime + 0.5); } catch { /* gone */ } air = null; } if (desk) { const d = desk; desk = null; try { const t = d.ctx.currentTime; for (const g of [d.dry, d.wet, d.pad]) g.gain.setTargetAtTime(0, t, 0.2); setTimeout(() => { for (const g of [d.dry, d.wet, d.pad]) try { g.disconnect(); } catch { /* gone */ } }, 1800); } catch { /* gone */ } } },
  get bar(): number { return st.bar; },
  /** the time of this step on a steady grid (frames jitter, music must not) */
  tick(step: number): void { const D = get(); if (!D) { st.grid = 0; if (step === 0) st.bar++; return; } const now = D.ctx.currentTime, n = st.grid + STEP; st.grid = Math.abs(n - now - 0.05) < 0.07 ? n : now + 0.05; if (step === 0) st.bar++; },
  note(b: Brush, deg: number, v: number, pan = 0, live = false, long = 0): void { const D = get(); if (!D) return; const t = live ? D.ctx.currentTime + 0.003 : Math.max(st.grid, D.ctx.currentTime + 0.002); voice(D.ctx, put(D, pan, 0.5), b === 'prism' ? RAINBOW[rb++ % 5] : b, midiOf(deg), t, v, long); },
  /** soft chords under everything, one per bar; k = how much light there is */
  chord(k: number): void { const D = get(); if (!D || k < 0.02) return; const c = (st.major ? CH_MAJ : CH_MIN)[st.bar % 4], t = Math.max(st.grid, D.ctx.currentTime); c.forEach((q, i) => { const g = D.ctx.createGain(), f = hz(45 + st.key + q); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime((i ? 0.022 : 0.05) * k, t + 1.3); g.gain.setTargetAtTime(0, t + 3.4, 0.7); g.connect(D.pad); g.connect(D.wet); const lp = filter(D.ctx, g, 'lowpass', 420 + 500 * k); osc(D.ctx, lp, i ? 'sawtooth' : 'triangle', f * 1.002, t, 6); osc(D.ctx, lp, i ? 'sawtooth' : 'sine', f * 0.998, t, 6); }); },
  /** what everyone who is awake adds to the bar */
  part(id: BeingId, s: number): boolean {
    const D = get(), c = (st.major ? CH_MAJ : CH_MIN)[st.bar % 4], on = PART[id][s]; if (!on) return false; if (!D) return true; const x = D.ctx, t = Math.max(st.grid, x.currentTime + 0.002), b = 45 + st.key, third = c[2];
    if (id === 'firs') { const o = put(D, -0.5, 0.35), f = hz(b + 24 + (on === 1 ? c[0] : on === 2 ? c[1] : third)); const g = envGain(x, o, t, 0.04, 0.075, 0.42), bp = filter(x, g, 'bandpass', 900 + on * 260, 1.6); osc(x, bp, 'sawtooth', f, t, 0.5); osc(x, bp, 'sawtooth', f * 1.007, t, 0.5); }
    else if (id === 'lake') { const o = put(D, 0, 0.8); for (const [r, a, d] of [[1, 0.1, 3], [2.4, 0.03, 1.8], [4.2, 0.012, 1]]) osc(x, envGain(x, o, t, 0.02, a, d), 'sine', hz(b + 12 + (on === 1 ? c[0] : third)) * r, t, d); }
    else if (id === 'foxes') { const o = put(D, s / 8 - 1, 0.2); noise(x, filter(x, envGain(x, o, t, 0.002, on === 2 ? 0.075 : 0.035, 0.05), 'highpass', 5200), t, 0.06); if (on === 2) osc(x, envGain(x, o, t, 0.001, 0.03, 0.12), 'sine', 3300, t, 0.13); }
    else if (id === 'village') { const o = put(D, 0.5, 0.3), f = hz(b + 24 + c[on % 3]); for (const [r, a, d] of [[1, 0.05, 1.1], [2.9, 0.03, 0.5], [5.1, 0.01, 0.2]]) osc(x, envGain(x, o, t, 0.001, a, d), 'sine', f * r, t, d); }
    else if (id === 'flock') { const o = put(D, 0.3 - s / 20, 0.5), f = hz(b + 36 + third); osc(x, envGain(x, o, t, 0.02, 0.03, 0.16), 'triangle', f * 0.84, t, 0.2, f, 0.1); }
    else if (id === 'whale') { const o = put(D, 0.1, 0.7), f = hz(b - 12 + c[0]), g = envGain(x, o, t, 0.5, 0.2, 2); osc(x, g, 'sine', f * 0.94, t, 2.6, f, 0.7); osc(x, envGain(x, o, t, 0.4, 0.06, 1.6), 'triangle', f * 2, t, 2.1, f * 2.02, 1); }
    else if (id === 'deer') { const o = put(D, -0.4, 0.5); osc(x, envGain(x, o, t, 0.004, 0.09, 0.3), 'sine', hz(b + (on === 2 ? c[1] : c[0]) + 12), t, 0.3); noise(x, filter(x, envGain(x, o, t, 0.002, 0.05, 0.05), 'lowpass', 500), t, 0.06); }
    else { const o = put(D, 0, 0.5), f = hz(b - 12 + c[0]); osc(x, envGain(x, o, t, 0.006, 0.22, 0.45), 'sine', f * 1.6, t, 0.5, f, 0.08); }
    return true;
  },
  /** the call of a sleeper: a phrase the shape of its dream, in its own small voice */
  hum(id: BeingId, degs: readonly number[], v = 1, gap = 0.19): void { const D = get(); if (!D) return; const x = D.ctx, o = put(D, 0, 0.8); degs.forEach((d, i) => { const t = x.currentTime + 0.02 + i * gap, low = id === 'whale' || id === 'bear' || id === 'deer', f = hz(midiOf(d) + (low ? 0 : 12)), g = envGain(x, o, t, 0.05, (low ? 0.17 : 0.1) * v, gap * 2.6), type: OscillatorType = id === 'foxes' || id === 'flock' ? 'triangle' : 'sine'; osc(x, g, type, f * 0.97, t, gap * 2.8, f, 0.07); if (id === 'village' || id === 'lake') osc(x, envGain(x, o, t, 0.002, 0.03 * v, 0.4), 'sine', f * 3, t, 0.4); }); },
  /** someone wakes: the sky takes a breath, then a run upwards */
  wake(): void { const D = get(); if (!D) return; const x = D.ctx, o = put(D, 0, 0.8); for (let i = 0; i < 9; i++) voice(x, o, i % 2 ? 'gold' : 'emerald', midiOf(2 + i), x.currentTime + 0.02 + i * 0.075, 0.55, 0.3); const c = (st.major ? CH_MAJ : CH_MIN)[0]; for (const q of c) voice(x, o, 'rose', 45 + st.key + q + 12, x.currentTime + 0.5, 0.8, 1.6); },
  /** light gathered in the hand and let go */
  burst(p: number): void { const D = get(); if (!D) return; const x = D.ctx, o = put(D, 0, 0.9), t = x.currentTime; osc(x, envGain(x, o, t, 0.01, 0.3 * p, 1.1), 'sine', hz(45 + st.key), t, 1.2, hz(33 + st.key), 0.4); const f = filter(x, envGain(x, o, t, 0.03, 0.16 * p, 0.9), 'bandpass', 900, 0.8); f.frequency.setValueAtTime(600, t); f.frequency.exponentialRampToValueAtTime(5200, t + 0.5); noise(x, f, t, 1); for (let i = 0; i < 5; i++) voice(x, o, 'violet', midiOf(3 + i * 2), t + 0.05 + i * 0.05, 0.5 * p, 0); },
  whoosh(v = 1, pan = 0): void { const D = get(); if (!D) return; const x = D.ctx, t = x.currentTime, f = filter(x, envGain(x, put(D, pan, 0.4), t, 0.08, 0.16 * v, 0.6), 'bandpass', 500, 0.8); f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(1500, t + 0.25); noise(x, f, t, 0.8); },
  glitter(v = 1): void { const D = get(); if (!D) return; const o = put(D, 0, 0.7); for (let i = 0; i < 12; i++) osc(D.ctx, envGain(D.ctx, o, D.ctx.currentTime + i * 0.035, 0.001, 0.035 * v * (1 - i / 14), 0.3), 'sine', hz(midiOf(11 - (i % 7)) + 24), D.ctx.currentTime + i * 0.035, 0.32); },
  // ── a gliding voice under the finger
  sing(deg: number, k: number, b: Brush): void {
    const D = get(); if (!D) return; if (!sing || sing.ctx !== D.ctx) { const g = D.ctx.createGain(), lp = filter(D.ctx, g, 'lowpass', 1200, 0.6); g.gain.value = 0; g.connect(D.dry); g.connect(D.wet); const mk = (ty: OscillatorType, det: number) => { const o = D.ctx.createOscillator(); o.type = ty; o.detune.value = det; o.frequency.value = hz(midiOf(deg) + 12); o.connect(lp); o.start(); return o; }; sing = { o1: mk('triangle', -5), o2: mk(b === 'rose' || b === 'gold' ? 'sawtooth' : 'sine', 6), g, lp, ctx: D.ctx }; }
    const t = D.ctx.currentTime, f = hz(midiOf(Math.round(deg)) + (b === 'rose' ? 0 : 12)); for (const o of [sing.o1, sing.o2]) o.frequency.setTargetAtTime(f, t, 0.035); sing.g.gain.setTargetAtTime(0.012 + 0.055 * Math.min(1, k), t, 0.07); sing.lp.frequency.setTargetAtTime(700 + 2200 * Math.min(1, k), t, 0.1);
  },
  hush(): void { if (!sing) return; const s = sing; sing = null; try { const t = s.ctx.currentTime; s.g.gain.cancelScheduledValues(t); s.g.gain.setTargetAtTime(0, t, 0.16); s.o1.stop(t + 1.2); s.o2.stop(t + 1.2); setTimeout(() => s.g.disconnect(), 1400); } catch { /* context replaced */ } },
  /** wind of the summit; storm = 1 roars */
  wind(k: number): void { const D = get(); if (!D) return; if (!air || air.ctx !== D.ctx) { const src = D.ctx.createBufferSource(), g = D.ctx.createGain(), f = filter(D.ctx, g, 'bandpass', 380, 0.7); src.buffer = noiseBuffer(D.ctx); src.loop = true; src.connect(f); g.gain.value = 0; g.connect(D.pad); src.start(); air = { src, g, f, ctx: D.ctx }; } const t = D.ctx.currentTime; air.g.gain.setTargetAtTime(0.014 + k * 0.09, t, 0.3); air.f.frequency.setTargetAtTime(300 + k * 700, t, 0.4); },
};
/** sixteen steps; numbers choose the note of the chord (or an accent) */
const PART: Record<BeingId, number[]> = {
  firs: [1, 0, 0, 0, 2, 0, 3, 0, 1, 0, 0, 0, 3, 0, 2, 0], lake: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0], foxes: [2, 0, 1, 1, 2, 0, 1, 1, 2, 0, 1, 1, 2, 1, 1, 1],
  village: [0, 0, 1, 0, 0, 2, 0, 0, 0, 3, 0, 0, 2, 0, 0, 0], flock: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 1], whale: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], deer: [1, 0, 0, 1, 0, 0, 2, 0, 1, 0, 0, 1, 0, 0, 2, 0], bear: [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0],
};
export function buzz(p: number | number[]): void { try { navigator.vibrate?.(p); } catch { /* not allowed */ } }
