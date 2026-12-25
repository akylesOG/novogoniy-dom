import { audio } from '../../core/audio';
import { store } from '../../core/save';
import { envGain, filter, noiseBuffer, osc } from '../../audio/util';

/** Breath of fire, wind in the ropes, a slow music that opens up with height. */
const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
const bell = (ctx: AudioContext, out: AudioNode, f: number, t: number, v: number, d: number) => { for (const [r, a, k] of [[1, 1, 1], [2.01, 0.34, 0.6], [3.98, 0.12, 0.3]]) osc(ctx, envGain(ctx, out, t, 0.006, v * a, d * k), 'sine', f * r, t, d * k + 0.1); };
const pad = (ctx: AudioContext, out: AudioNode, f: number, t: number, v: number, d: number) => { const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + d * 0.4); g.gain.setTargetAtTime(0, t + d * 0.6, d * 0.22); g.connect(out); const lp = filter(ctx, g, 'lowpass', 500 + f * 2); for (const k of [0.997, 1.004]) osc(ctx, lp, 'triangle', f * k, t, d * 1.6); };
const q = { m: 60, up: 0 };
audio.registerSfx('balloon.pad', (ctx, out, { volume }) => { pad(ctx, out, hz(q.m), ctx.currentTime, 0.05 * volume, 5.4); });
audio.registerSfx('balloon.note', (ctx, out, { volume }) => { bell(ctx, out, hz(q.m), ctx.currentTime, 0.06 * volume, 2.6); });
audio.registerSfx('balloon.rise', (ctx, out, { volume }) => { const t = ctx.currentTime; [50, 57, 62, 66, 69, 74].forEach((m, i) => pad(ctx, out, hz(m), t + i * 0.22, 0.045 * volume, 6)); [74, 78, 81, 86, 90, 93].forEach((m, i) => bell(ctx, out, hz(m), t + 0.7 + i * 0.27, 0.05 * volume, 3)); });
audio.registerSfx('balloon.creak', (ctx, out, { volume, pitch }) => { const t = ctx.currentTime, f = filter(ctx, envGain(ctx, out, t, 0.05, 0.07 * volume, 0.3), 'bandpass', 620 * pitch, 7); osc(ctx, f, 'sawtooth', 82 * pitch, t, 0.4, 64 * pitch, 0.35); });
audio.registerSfx('balloon.boing', (ctx, out, { volume, pitch }) => { const t = ctx.currentTime; osc(ctx, envGain(ctx, out, t, 0.01, 0.2 * volume, 0.4), 'sine', 120 * pitch, t, 0.5, 72 * pitch, 0.3); });
audio.registerSfx('balloon.tuba', (ctx, out, { volume, pitch }) => { const t = ctx.currentTime, lp = filter(ctx, envGain(ctx, out, t, 0.06, 0.2 * volume, 0.7), 'lowpass', 520, 2); osc(ctx, lp, 'sawtooth', 73.4 * pitch, t, 0.9, 71 * pitch, 0.6); });
audio.registerSfx('balloon.baa', (ctx, out, { volume, pitch }) => { const t = ctx.currentTime, f = filter(ctx, envGain(ctx, out, t, 0.04, 0.13 * volume, 0.5), 'bandpass', 1050, 2.4), o = osc(ctx, f, 'sawtooth', 330 * pitch, t, 0.6, 290 * pitch, 0.5), l = ctx.createOscillator(), g = ctx.createGain(); l.frequency.value = 11; g.gain.value = 26; l.connect(g); g.connect(o.frequency); l.start(t); l.stop(t + 0.7); });
audio.registerSfx('balloon.eagle', (ctx, out, { volume }) => { const t = ctx.currentTime; for (const [a, f] of [[0, 2100], [0.28, 1900]]) osc(ctx, envGain(ctx, out, t + a, 0.03, 0.05 * volume, 0.24), 'triangle', f, t + a, 0.3, f * 0.72, 0.24); });

interface Loop { ctx: AudioContext; src: AudioBufferSourceNode; fire: GainNode; low: GainNode; wind: GainNode; wf: BiquadFilterNode; vent: GainNode }
let loop: Loop | null = null, want = false, tried = 0, clock = 0, step = 0;
function kill(): void { if (!loop) return; try { loop.src.stop(); for (const g of [loop.fire, loop.low, loop.wind, loop.vent]) g.disconnect(); } catch { /* context replaced */ } loop = null; }
audio.registerSfx('balloon.loop', (ctx, out) => {
  kill(); if (!want) return; const src = ctx.createBufferSource(); src.buffer = noiseBuffer(ctx); src.loop = true; const g = () => { const n = ctx.createGain(); n.gain.value = 0; n.connect(out); return n; }, fire = g(), low = g(), wind = g(), vent = g(), wf = filter(ctx, wind, 'bandpass', 380, 0.9);
  src.connect(filter(ctx, fire, 'bandpass', 900, 0.5)); src.connect(filter(ctx, low, 'lowpass', 170, 0.8)); src.connect(wf); src.connect(filter(ctx, vent, 'highpass', 3800, 0.6)); src.start(); loop = { ctx, src, fire, low, wind, wf, vent };
});
/** D · Bm · G · A, then wider: original, slow as the flight */
const CH = [[50, 57, 66, 69], [47, 54, 62, 69], [43, 55, 62, 71], [45, 52, 64, 73], [50, 57, 66, 74], [54, 57, 61, 69], [43, 50, 59, 66], [45, 57, 62, 64]];
const TUNE = [78, 81, 0, 86, 85, 0, 81, 78, 79, 0, 83, 81, 0, 76, 78, 0];
export const sound = {
  start(): void { want = true; clock = 0.4; step = 0; }, stop(): void { want = false; kill(); },
  tick(dt: number, fire: number, vent: number, wind: number, high: number): void {
    if (!want) return; if ((!loop || loop.ctx.state === 'closed') && performance.now() - tried > 400) { tried = performance.now(); loop = null; audio.play('balloon.loop'); }
    const l = loop; if (l && l.ctx.state === 'running') { const t = l.ctx.currentTime; l.fire.gain.setTargetAtTime(fire * 0.17, t, 0.05); l.low.gain.setTargetAtTime(fire * 0.75, t, 0.08); l.wind.gain.setTargetAtTime(0.015 + Math.min(1.4, wind / 200) * 0.075, t, 0.3); l.wf.frequency.setTargetAtTime(260 + wind * 1.6 + high * 160, t, 0.4); l.vent.gain.setTargetAtTime(vent * 0.05, t, 0.05); }
    clock -= dt; if (clock > 0) return; clock += 1.15; const i = step++; if (!store.get().settings.music || audio.musicYielded) return;
    const c = CH[(i >> 2) % CH.length]; if (i % 4 === 0) { q.m = c[0]; audio.play('balloon.pad', { volume: 0.9 }); q.m = c[1]; audio.play('balloon.pad', { volume: 0.6 }); } if (i % 4 === 1 && high > 0.12) { q.m = c[2]; audio.play('balloon.pad', { volume: 0.3 + high * 0.6 }); } if (i % 4 === 2 && high > 0.45) { q.m = c[3]; audio.play('balloon.pad', { volume: high * 0.7 }); }
    const m = TUNE[i % TUNE.length]; if (m && (high > 0.2 || i % 3 === 0)) { q.m = high > 0.75 ? m + (i % 5 === 0 ? 12 : 0) : high > 0.2 ? m : m - 12; audio.play('balloon.note', { volume: 0.35 + high * 0.45 }); }
  },
  /** the parade: every balloon has its own bell */
  voice(i: number, v = 1): void { q.m = [62, 66, 69, 74, 78, 81, 86][i % 7]; audio.play('balloon.note', { volume: v }); },
};
export function buzz(p: number | number[]): void { try { navigator.vibrate?.(p); } catch { /* not allowed */ } }
