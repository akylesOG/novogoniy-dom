import { audio } from '../../core/audio';
import { store } from '../../core/save';
import { envGain, filter, noise, noiseBuffer, osc } from '../../audio/util';
import type { RouteId } from './course';

/**
 * The music IS the skiing: every push plays the next beat of a tune, so a steady rhythm literally makes music, and
 * flow brings in the bass, the sleigh bells and an accordion. Tunes: «Во поле берёза стояла», «Коробейники» (both
 * traditional) and an original for the evening route.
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
const TUNES: Record<RouteId, Beat[]> = {
  birch: tune(`d A4 A4|d A4 A4|g G4|d F4 F4|A E4|d D4 | d A4 A4|F C5 A4|g G4|d F4 F4|A E4|d D4 | A E4|d ~ F4|g G4|d F4 F4|A E4|d D4 | A E4|d ~ F4|g G4|d F4 F4|A E4|d D4`),
  ridge: tune(`a E5|a B4 C5|E D5|E C5 B4|a A4|a A4 C5|a E5|a D5 C5|E B4|E ~ C5|E D5|E E5|a C5|a A4|a A4|a ~ | d D5|d ~ F5|d A5|d G5 F5|C E5|C ~ C5|C E5|C D5 C5|E B4|E B4 C5|E D5|E E5|a C5|a A4|a A4|a ~`),
  evening: tune(`e B4|e E5 D5|e B4|e G4|C E4|C G4 A4|G B4|G ~ | a C5|a B4 A4|e G4|e B4|D A4|D G4 F#4|e E4|e ~ | G D5|G B4 D5|D A4|D F#4 A4|C G4|C E4 G4|B F#4|B ~ | e E5|e D5 B4|a C5|a B4 A4|e G4|B F#4|e E4|e ~`),
};

const st = { route: 'birch' as RouteId, i: 0, beat: null as Beat | null, T: 0.6, lvl: 0, sour: 0, short: false };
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
audio.registerSfx('ski.push', (ctx, out, { volume, pitch }) => {
  const t = ctx.currentTime, g = envGain(ctx, out, t, 0.018, 0.3 * volume, 0.24), bp = filter(ctx, g, 'bandpass', 1500 * pitch, 0.8);
  bp.frequency.setValueAtTime(2600 * pitch, t); bp.frequency.exponentialRampToValueAtTime(900 * pitch, t + 0.2); noise(ctx, bp, t, 0.28);
  const g2 = envGain(ctx, out, t, 0.004, 0.2 * volume, 0.07); osc(ctx, g2, 'sine', 120 * pitch, t, 0.08, 62);
});
audio.registerSfx('ski.heart', (ctx, out, { volume }) => { for (const [at, v] of [[0, 1], [0.16, 0.65]]) { const t = ctx.currentTime + at, g = envGain(ctx, out, t, 0.008, 0.55 * v * volume, 0.12); osc(ctx, g, 'sine', 78, t, 0.13, 44); const h = envGain(ctx, out, t, 0.004, 0.06 * v * volume, 0.05); osc(ctx, h, 'triangle', 190, t, 0.06, 90); } });
audio.registerSfx('ski.can', (ctx, out, { volume, pitch }) => { const t = ctx.currentTime; for (const [r, v, d] of [[1, 0.13, 0.35], [1.51, 0.1, 0.28], [2.76, 0.07, 0.2], [4.1, 0.04, 0.12]]) osc(ctx, envGain(ctx, out, t, 0.001, v * volume, d), 'square', 640 * pitch * r, t, d); noise(ctx, filter(ctx, envGain(ctx, out, t, 0.001, 0.2 * volume, 0.05), 'highpass', 2500), t, 0.06); });
/** a small voice: two or three sung syllables through moving formants; «Лыж-ню-у!» */
audio.registerSfx('ski.shout', (ctx, out, { volume, pitch }) => {
  let t = ctx.currentTime;
  for (const [len, f0, f1, a, b] of [[0.13, 300, 330, 380, 1700], [0.42, 420, 330, 330, 900]]) {
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.3 * volume, t + 0.03); g.gain.setValueAtTime(0.3 * volume, t + len * 0.7); g.gain.linearRampToValueAtTime(0.0001, t + len); g.connect(out);
    for (const [F, q, v] of [[a, 5, 1], [b, 7, 0.6], [2700, 8, 0.2]]) { const vg = ctx.createGain(); vg.gain.value = v; vg.connect(g); osc(ctx, filter(ctx, vg, 'bandpass', F * Math.sqrt(pitch), q), 'sawtooth', f0 * pitch, t, len, f1 * pitch); }
    t += len + 0.03;
  }
});
audio.registerSfx('ski.elk', (ctx, out, { volume }) => { const t = ctx.currentTime, g = envGain(ctx, out, t, 0.12, 0.28 * volume, 0.9), lp = filter(ctx, g, 'lowpass', 700, 3); osc(ctx, lp, 'sawtooth', 96, t, 1, 150, 0.4); });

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

export const sound = {
  start(route: RouteId) { st.route = route; st.i = 0; st.lvl = 0; want = true; },
  stop() { want = false; stopLoop(); },
  /** one push = one beat. sour 0 = in tune … 1 = comically off */
  beat(T: number, flow: number, sour = 0, short = false, volume = 0.8) {
    if (!store.get().settings.music || audio.musicYielded) return;
    st.T = T; st.lvl = flow; st.sour = sour; st.short = short; st.beat = TUNES[st.route][st.i % TUNES[st.route].length]; st.i++; audio.play('ski.beat', { volume });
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
