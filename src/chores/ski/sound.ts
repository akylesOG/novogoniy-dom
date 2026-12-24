import { audio } from '../../core/audio';
import { store } from '../../core/save';
import { envGain, filter, noise, noiseBuffer, osc } from '../../audio/util';
import type { RegionId } from './data';

type Tune = 'birch' | 'evening' | 'ridge';
const TUNE_OF: Record<RegionId, Tune> = { birch: 'birch', ravine: 'ridge', river: 'evening', pines: 'evening', ridge: 'ridge' };

/**
 * The ride plays its own tune: a lone balalaika at the dog's trot; every clean swing in a row brings in the bass, the
 * sleigh bells and an accordion. Tunes: «Во поле берёза стояла», «Коробейники» (both traditional) and an original.
 */
type Beat = { n: [number, number][]; c: number; m?: boolean };
/** "A4 A4" two eighths, "G4" a quarter, "~ C5" tied then eighth; chord root as midi, lower-case = minor */
const NOTE: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const midi = (s: string): number => { const m = /^([A-G])([#b]?)(\d)$/.exec(s)!; return NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (Number(m[3]) + 1) * 12; };
function tune(src: string): Beat[] {
  return src.trim().split('|').map((b) => {
    const [ch, ...ns] = b.trim().split(/\s+/), low = ch[0] === ch[0].toLowerCase(), root = midi(ch[0].toUpperCase() + ch.slice(1) + '2');
    return { c: root, m: low, n: ns.map((q, i) => [q === '~' ? 0 : midi(q), i / ns.length] as [number, number]).filter((q) => q[0] > 0) };
  });
}
const TUNES: Record<Tune, Beat[]> = {
  birch: tune(`d A4 A4|d A4 A4|g G4|d F4 F4|A E4|d D4 | d A4 A4|F C5 A4|g G4|d F4 F4|A E4|d D4 | A E4|d ~ F4|g G4|d F4 F4|A E4|d D4 | A E4|d ~ F4|g G4|d F4 F4|A E4|d D4`),
  ridge: tune(`a E5|a B4 C5|E D5|E C5 B4|a A4|a A4 C5|a E5|a D5 C5|E B4|E ~ C5|E D5|E E5|a C5|a A4|a A4|a ~ | d D5|d ~ F5|d A5|d G5 F5|C E5|C ~ C5|C E5|C D5 C5|E B4|E B4 C5|E D5|E E5|a C5|a A4|a A4|a ~`),
  evening: tune(`e B4|e E5 D5|e B4|e G4|C E4|C G4 A4|G B4|G ~ | a C5|a B4 A4|e G4|e B4|D A4|D G4 F#4|e E4|e ~ | G D5|G B4 D5|D A4|D F#4 A4|C G4|C E4 G4|B F#4|B ~ | e E5|e D5 B4|a C5|a B4 A4|e G4|B F#4|e E4|e ~`),
};

const st = { route: 'birch' as Tune, i: 0, beat: null as Beat | null, T: 0.6, lvl: 0, sour: 0, short: false };
const freq = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
/** plucked string with a little body: balalaika-ish */
function pluck(ctx: AudioContext, out: AudioNode, f: number, t: number, v: number, d = 0.5): void {
  const g = envGain(ctx, out, t, 0.003, 0.17 * v, d), lp = filter(ctx, g, 'lowpass', 1500 + f * 3, 1.2);
  lp.frequency.setValueAtTime(Math.min(7000, 1800 + f * 4), t); lp.frequency.exponentialRampToValueAtTime(500 + f, t + d * 0.7);
  osc(ctx, lp, 'sawtooth', f, t, d); const g2 = envGain(ctx, out, t, 0.002, 0.07 * v, d * 0.6); osc(ctx, g2, 'triangle', f * 2.003, t, d * 0.6);
}
audio.registerSfx('ski.beat', (ctx, out, { volume }) => {
  const b = st.beat; if (!b) return;
  const t = ctx.currentTime + 0.004, T = st.T, L = st.lvl, up = st.route === 'birch' ? 12 : st.route === 'evening' ? 12 : 0, bend = st.sour ? Math.pow(2, (st.sour * (Math.random() - 0.5) * 2.4) / 12) : 1;
  b.n.forEach(([m, at], k) => { if (st.short && k) return; const f = freq(m + up) * bend; pluck(ctx, out, f, t + at * T, volume * (k ? 0.8 : 1)); if (L > 0.72) pluck(ctx, out, freq(m + up - 12), t + at * T + 0.012, volume * 0.5); });
  if (st.sour) return;
  const third = b.m ? 3 : 4;
  if (L > 0.22) { const g = envGain(ctx, out, t, 0.012, 0.2 * volume, 0.34); osc(ctx, filter(ctx, g, 'lowpass', 620), 'triangle', freq(b.c + 12), t, 0.35); }
  if (L > 0.4) for (const at of [0.5]) for (const q of [0, third, 7]) pluck(ctx, out, freq(b.c + 24 + q), t + at * T, volume * 0.26, 0.2);
  if (L > 0.55) for (const [at, v] of [[0, 0.07], [0.5, 0.12]]) { const g = envGain(ctx, out, t + at * T, 0.003, v * volume, 0.09); noise(ctx, filter(ctx, g, 'bandpass', 6200, 2.2), t + at * T, 0.1); const g2 = envGain(ctx, out, t + at * T, 0.002, v * 0.2 * volume, 0.07); osc(ctx, g2, 'sine', 3900, t + at * T, 0.08); }
  if (L > 0.8) for (const q of [0, third, 7]) { // accordion breath
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.022 * volume, t + 0.05); g.gain.setTargetAtTime(0, t + T * 0.8, 0.07); g.connect(out);
    const lp = filter(ctx, g, 'lowpass', 1700); osc(ctx, lp, 'sawtooth', freq(b.c + 24 + q) * 1.004, t, T + 0.2); osc(ctx, lp, 'sawtooth', freq(b.c + 24 + q) * 0.996, t, T + 0.2);
  }
});
/** rising harp for jumps, medals, meetings */
audio.registerSfx('ski.gliss', (ctx, out, { volume, pitch }) => { [0, 3, 7, 10, 12, 15, 19, 24].forEach((q, i) => pluck(ctx, out, 293.7 * pitch * Math.pow(2, q / 12), ctx.currentTime + i * 0.045, volume * 0.6, 0.6)); });
audio.registerSfx('ski.can', (ctx, out, { volume, pitch }) => { const t = ctx.currentTime; for (const [r, v, d] of [[1, 0.13, 0.35], [1.51, 0.1, 0.28], [2.76, 0.07, 0.2], [4.1, 0.04, 0.12]]) osc(ctx, envGain(ctx, out, t, 0.001, v * volume, d), 'square', 640 * pitch * r, t, d); noise(ctx, filter(ctx, envGain(ctx, out, t, 0.001, 0.2 * volume, 0.05), 'highpass', 2500), t, 0.06); });
audio.registerSfx('ski.elk', (ctx, out, { volume }) => { const t = ctx.currentTime, g = envGain(ctx, out, t, 0.12, 0.28 * volume, 0.9), lp = filter(ctx, g, 'lowpass', 700, 3); osc(ctx, lp, 'sawtooth', 96, t, 1, 150, 0.4); });

/** «Гав!» — a round voice with a small growl in front */
audio.registerSfx('ski.bark', (ctx, out, { volume, pitch }) => { for (const [at, v] of [[0, 1], [0.17, 0.8]]) { const t = ctx.currentTime + at, g = envGain(ctx, out, t, 0.012, 0.34 * v * volume, 0.12), f = filter(ctx, g, 'bandpass', 900 * pitch, 1.4); osc(ctx, f, 'sawtooth', 330 * pitch, t, 0.14, 170 * pitch); f.frequency.setValueAtTime(520 * pitch, t); f.frequency.linearRampToValueAtTime(1250 * pitch, t + 0.04); f.frequency.linearRampToValueAtTime(500 * pitch, t + 0.13); noise(ctx, filter(ctx, envGain(ctx, out, t, 0.004, 0.07 * v * volume, 0.06), 'bandpass', 1500, 1), t, 0.07); } });
audio.registerSfx('ski.whine', (ctx, out, { volume, pitch }) => { const t = ctx.currentTime, g = envGain(ctx, out, t, 0.06, 0.12 * volume, 0.4); osc(ctx, g, 'triangle', 620 * pitch, t, 0.45, 980 * pitch, 0.2); });
audio.registerSfx('ski.mew', (ctx, out, { volume, pitch }) => { const t = ctx.currentTime, g = envGain(ctx, out, t, 0.05, 0.16 * volume, 0.35), f = filter(ctx, g, 'bandpass', 1500, 2); osc(ctx, f, 'sawtooth', 760 * pitch, t, 0.4, 520 * pitch); });
/** cone picked up: a plucked note climbing the scale while you keep the line */
audio.registerSfx('ski.pick', (ctx, out, { volume, pitch }) => { const t = ctx.currentTime; pluck(ctx, out, 587.3 * pitch, t, volume * 0.55, 0.3); });
audio.registerSfx('ski.mail', (ctx, out, { volume, pitch }) => { const t = ctx.currentTime; for (const [at, f] of [[0, 784], [0.09, 988], [0.18, 1175], [0.3, 1568]]) { osc(ctx, envGain(ctx, out, t + at, 0.004, 0.13 * volume, 0.5), 'sine', f * pitch, t + at, 0.5); osc(ctx, envGain(ctx, out, t + at, 0.004, 0.04 * volume, 0.25), 'triangle', f * 2 * pitch, t + at, 0.3); } });
audio.registerSfx('ski.hop', (ctx, out, { volume, pitch }) => { const t = ctx.currentTime, bp = filter(ctx, envGain(ctx, out, t, 0.02, 0.24 * volume, 0.2), 'bandpass', 900 * pitch, 0.9); bp.frequency.setValueAtTime(700, t); bp.frequency.exponentialRampToValueAtTime(2600 * pitch, t + 0.16); noise(ctx, bp, t, 0.22); });
audio.registerSfx('ski.land', (ctx, out, { volume, pitch }) => { const t = ctx.currentTime; noise(ctx, filter(ctx, envGain(ctx, out, t, 0.006, 0.4 * volume, 0.2), 'lowpass', 1300 * pitch, 0.7), t, 0.24); osc(ctx, envGain(ctx, out, t, 0.004, 0.24 * volume, 0.12), 'sine', 96, t, 0.13, 46); });
audio.registerSfx('ski.crack', (ctx, out, { volume, pitch }) => { const t = ctx.currentTime; for (let i = 0; i < 5; i++) osc(ctx, envGain(ctx, out, t + i * 0.028, 0.001, 0.09 * volume, 0.14), 'triangle', (2300 + i * 610) * pitch, t + i * 0.028, 0.15); });
audio.registerSfx('ski.jingle', (ctx, out, { volume, pitch }) => { const t = ctx.currentTime; for (const [at, v] of [[0, 1], [0.1, 0.7]]) for (const f of [3100, 4170, 5230]) osc(ctx, envGain(ctx, out, t + at, 0.002, 0.025 * v * volume, 0.16), 'sine', f * pitch, t + at, 0.18); });
audio.registerSfx('ski.splash', (ctx, out, { volume }) => { const t = ctx.currentTime, f = filter(ctx, envGain(ctx, out, t, 0.01, 0.4 * volume, 0.5), 'lowpass', 2400, 1); f.frequency.setValueAtTime(3200, t); f.frequency.exponentialRampToValueAtTime(500, t + 0.45); noise(ctx, f, t, 0.55); for (let i = 0; i < 4; i++) osc(ctx, envGain(ctx, out, t + 0.12 + i * 0.07, 0.004, 0.07 * volume, 0.07), 'sine', 420 + i * 160, t + 0.12 + i * 0.07, 0.08, 900 + i * 150); });

// ── continuous wind and runner hiss, driven every frame
interface Loop { ctx: AudioContext; src: AudioBufferSourceNode; wind: GainNode; wf: BiquadFilterNode; glide: GainNode; gf: BiquadFilterNode }
let loop: Loop | null = null, want = false, triedAt = 0;
audio.registerSfx('ski.air', (ctx, out) => {
  stopLoop(); if (!want) return;
  const src = ctx.createBufferSource(); src.buffer = noiseBuffer(ctx); src.loop = true;
  const wind = ctx.createGain(), glide = ctx.createGain(); wind.gain.value = 0; glide.gain.value = 0; wind.connect(out); glide.connect(out);
  const wf = filter(ctx, wind, 'bandpass', 420, 0.9), gf = filter(ctx, glide, 'bandpass', 3400, 0.7);
  src.connect(wf); src.connect(gf); src.start(); loop = { ctx, src, wind, wf, glide, gf };
});
function stopLoop(): void { if (!loop) return; try { loop.src.stop(); loop.wind.disconnect(); loop.glide.disconnect(); } catch { /* context replaced */ } loop = null; }

let clock = 0;
export const sound = {
  start(g: RegionId) { st.route = TUNE_OF[g]; st.i = 0; st.lvl = 0; st.sour = 0; clock = 0.6; want = true; },
  stop() { want = false; stopLoop(); },
  /** keeps the tune going; flow 0…1 = how many voices play */
  tune(dt: number, flow: number, pace: number, volume = 0.55) {
    st.lvl += (flow - st.lvl) * Math.min(1, dt * 1.5); clock -= dt; if (clock > 0) return; st.T = 0.56 - Math.min(0.12, pace * 0.012); clock += st.T; if (clock < -1) clock = st.T;
    if (!store.get().settings.music || audio.musicYielded) return; const L = TUNES[st.route]; st.beat = L[st.i++ % L.length]; audio.play('ski.beat', { volume });
  },
  air(speed: number, ground: boolean, gust = 0) {
    if (!want) return;
    if ((!loop || loop.ctx.state === 'closed') && performance.now() - triedAt > 400) { triedAt = performance.now(); loop = null; audio.play('ski.air'); }
    const l = loop; if (!l || l.ctx.state !== 'running') return;
    const t = l.ctx.currentTime, k = Math.min(1.3, speed / 700);
    l.wind.gain.setTargetAtTime(0.02 + k * k * 0.2 + gust * 0.34, t, 0.12); l.wf.frequency.setTargetAtTime(300 + k * 520 + gust * 380, t, 0.15);
    l.glide.gain.setTargetAtTime(ground ? 0.004 + k * 0.05 : 0, t, 0.05); l.gf.frequency.setTargetAtTime(2200 + k * 2600, t, 0.1);
  },
};
export function buzz(p: number | number[]): void { try { navigator.vibrate?.(p); } catch { /* not allowed */ } }
