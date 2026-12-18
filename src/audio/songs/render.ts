/**
 * Built-in song renderer: arranged note events → the game's WebAudio instruments → mono PCM → normalised WAV Blob.
 *
 * Offline (the normal path): OfflineAudioContext, in parallel SEGMENTS (each context renders on its own audio
 * thread, so 4 segments ≈ 4× faster). Each segment also renders a few seconds of pre-roll — notes still ringing,
 * the reverb tail — and drops it, so the pieces join seamlessly (the instruments and noise are deterministic).
 *
 * WebAudio's cost is per live node and per render quantum, and pending (not yet started) sources cost as much as
 * playing ones, so nodes are created only ~1 s ahead of the render position (ctx.suspend() checkpoints) and
 * finished notes are disconnected. The main thread only creates a handful of nodes per checkpoint; the WAV
 * conversion runs in slices that yield, so the game never stutters.
 *
 * Live (fallback when a phone renders too slowly): the same graph and scheduler on a real AudioContext.
 */
import { midiToFreq } from '../../core/audio';
import { dryInstruments as instruments } from '../instruments';
import { reverbIR } from '../util';
import { arrange, type Arranged, type SongEvent } from './arrange';
import type { SongDef } from './types';
import { levels, normGain, wavWriter } from './wav';

/**
 * 16 kHz mono: a 2.5-minute song ≈ 4.8 MB, and a third cheaper to render than 24 kHz. The mix is low-passed at
 * ~6.5 kHz anyway (soft, warm, no harsh highs — an old радиола), so nothing audible is lost.
 */
export const SONG_SR = 16000;

/** Instrument bus levels (balance of the whole palette). */
const MIX: Record<string, number> = {
  musicbox: 0.85, celesta: 1, glock: 0.55, epiano: 0.9, strings: 0.85, pizz: 0.6, softbass: 1, pad: 0.75,
  brass: 0.8, balalaika: 0.85, flute: 0.95, harp: 0.75, sleigh: 0.32,
};
const REVERB_WET = 0.2;
/** Longest ring-out of any instrument after its note ends (epiano body ≈ 3.2 s). */
const TAIL = 3.5;
/** Events are played this much late so the first attack is never cut. */
const LEAD = 0.1;
/** Silence + reverb tail after the last note. */
const END_PAD = 2.4;
/** Seconds rendered before a segment starts so ringing notes, the reverb and the compressor are settled. */
const PRE = 4;
/** Crossfade between neighbouring segments. */
const XF = 0.03;

export interface RenderStats { ms: number; seconds: number; events: number; parts: number; peak: number; rms: number }

const yieldFrame = () => new Promise<void>((r) => setTimeout(r, 0));

/** Total length of the rendered audio for an arrangement (seconds). */
export const renderedSeconds = (arr: Arranged) => arr.seconds + LEAD + END_PAD;

/** Master chain (bus per instrument → room reverb → soft top → gentle compressor) into `dest`. */
function buildMix(ctx: BaseAudioContext, dest: AudioNode): (inst: string) => GainNode {
  const master = ctx.createGain();
  master.gain.value = 0.8;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -16;
  comp.knee.value = 8;
  comp.ratio.value = 3;
  comp.attack.value = 0.01;
  comp.release.value = 0.25;
  const air = ctx.createBiquadFilter();
  air.type = 'lowpass';
  air.frequency.value = 6500;
  air.Q.value = 0.5;
  master.connect(air).connect(comp).connect(dest);
  const dry = ctx.createGain();
  dry.connect(master);
  const send = ctx.createGain();
  send.gain.value = REVERB_WET;
  const conv = ctx.createConvolver();
  conv.normalize = true;
  conv.buffer = reverbIR(ctx, 2.2, 3, 0.6);
  dry.connect(send).connect(conv).connect(master);
  const buses = new Map<string, GainNode>();
  return (name: string) => {
    let b = buses.get(name);
    if (!b) { b = ctx.createGain(); b.gain.value = MIX[name] ?? 0.8; b.connect(dry); buses.set(name, b); }
    return b;
  };
}

/**
 * Note scheduler over a time-sorted event list. `origin` = context time of song time 0. Creates the notes whose
 * start lies before `until` (context time) and disconnects notes that have certainly died away.
 */
function scheduler(ctx: BaseAudioContext, ev: SongEvent[], bus: (inst: string) => GainNode, origin: number, from: number, to: number) {
  let i = 0;
  while (i < ev.length && ev[i].t < from) i++;
  const live: { g: GainNode; end: number }[] = [];
  return {
    until(t: number) {
      for (; i < ev.length && origin + ev[i].t < t && ev[i].t < to; i++) {
        const e = ev[i];
        const inst = instruments[e.inst];
        if (!inst) continue;
        const g = ctx.createGain();
        g.connect(bus(e.inst));
        const at = origin + e.t;
        inst(ctx, g, midiToFreq(e.midi), at, e.d, e.vel);
        live.push({ g, end: at + e.d + TAIL });
      }
    },
    reap(now: number) {
      let k = 0;
      for (const n of live) { if (n.end < now) n.g.disconnect(); else live[k++] = n; }
      live.length = k;
    },
    get done() { return i >= ev.length || ev[i].t >= to; },
    stop() { for (const n of live) n.g.disconnect(); live.length = 0; i = ev.length; },
  };
}

function offlineCtor(): typeof OfflineAudioContext {
  const g = globalThis as unknown as { OfflineAudioContext?: typeof OfflineAudioContext; webkitOfflineAudioContext?: typeof OfflineAudioContext };
  const C = g.OfflineAudioContext ?? g.webkitOfflineAudioContext;
  if (!C) throw new Error('no OfflineAudioContext');
  return C;
}

/** Events shifted by LEAD (song time = output time). */
const leadEvents = (arr: Arranged): SongEvent[] => arr.events.map((e) => ({ ...e, t: e.t + LEAD }));

/** Render output time [from, to) (+XF) in its own OfflineAudioContext; notes from PRE seconds earlier ring in. */
async function renderSegment(ev: SongEvent[], sampleRate: number, from: number, to: number): Promise<Float32Array> {
  const t0 = Math.max(0, from - PRE);
  const len = Math.ceil((to - t0 + XF) * sampleRate);
  const ctx = new (offlineCtor())(1, len, sampleRate);
  const sch = scheduler(ctx, ev, buildMix(ctx, ctx.destination), -t0, t0 > 0 ? t0 : -1, to);
  // one main-thread round trip per second of audio: with a busy game loop each checkpoint waits up to a frame
  const STEP = 1, AHEAD = 0.3;
  sch.until(STEP + AHEAD);
  const total = len / sampleRate;
  for (let t = STEP; t < total - 0.05; t += STEP) {
    const at = t;
    void ctx.suspend(at).then(() => { sch.reap(at); sch.until(at + STEP + AHEAD); return ctx.resume(); });
  }
  const out = await ctx.startRendering();
  return out.getChannelData(0).subarray(Math.round((from - t0) * sampleRate));
}

/** How many segments to render side by side: one per spare core, at most 6. */
export function renderParallelism(): number {
  const n = globalThis.navigator?.hardwareConcurrency ?? 4;
  return Math.max(1, Math.min(6, n - 1));
}

/** Render to raw float samples (before normalisation), in parallel segments joined with short crossfades. */
export async function renderSamples(arr: Arranged, sampleRate = SONG_SR, parts = renderParallelism()): Promise<Float32Array> {
  const ev = leadEvents(arr);
  const total = renderedSeconds(arr);
  const n = Math.max(1, Math.min(parts, Math.floor(total / 12)));
  const bounds = Array.from({ length: n + 1 }, (_, k) => (k === n ? total : Math.round(((total * k) / n) * 4) / 4));
  const segs = await Promise.all(bounds.slice(0, -1).map((from, k) => renderSegment(ev, sampleRate, from, bounds[k + 1])));
  const len = Math.ceil(total * sampleRate);
  const x = new Float32Array(len);
  const xf = Math.round(XF * sampleRate);
  for (let k = 0; k < n; k++) {
    const seg = segs[k];
    const off = Math.round(bounds[k] * sampleRate);
    const next = k < n - 1 ? Math.round(bounds[k + 1] * sampleRate) : len;
    const m = Math.min(seg.length, len - off, next + xf - off);
    for (let j = 0; j < m; j++) {
      let v = seg[j];
      if (k > 0 && j < xf) v *= j / xf; // the previous segment fades out over the same samples
      if (off + j >= next) v *= 1 - (off + j - next) / xf;
      x[off + j] += v;
    }
  }
  return x;
}

/** Render + normalise + encode. */
export async function renderSongWav(def: SongDef, sampleRate = SONG_SR, parts = renderParallelism()): Promise<{ blob: Blob; stats: RenderStats }> {
  const t0 = performance.now();
  const arr = arrange(def);
  const x = await renderSamples(arr, sampleRate, parts);
  await yieldFrame();
  // levels + encoding in slices (a 2.5-minute song is ~2.4 M samples)
  const SLICE = 300_000;
  let peak = 0, sum = 0;
  for (let s = 0; s < x.length; s += SLICE) {
    const l = levels(x.subarray(s, Math.min(x.length, s + SLICE)));
    peak = Math.max(peak, l.peak);
    sum += l.rms * l.rms * Math.min(SLICE, x.length - s);
    await yieldFrame();
  }
  const rms = Math.sqrt(sum / Math.max(1, x.length));
  const gain = normGain({ peak, rms, clipped: 0 });
  const w = wavWriter(x, sampleRate, gain);
  for (let s = 0; s < x.length; s += SLICE) { w.write(s, s + SLICE); await yieldFrame(); }
  const blob = new Blob([w.buf], { type: 'audio/wav' });
  return {
    blob,
    stats: { ms: performance.now() - t0, seconds: renderedSeconds(arr), events: arr.events.length, parts: Math.max(1, Math.min(parts, Math.floor(renderedSeconds(arr) / 12))), peak: peak * gain, rms: rms * gain },
  };
}

/** A song playing live on a real AudioContext (fallback). */
export interface LiveSong {
  readonly duration: number;
  /** Seconds into the song. */
  readonly position: number;
  readonly ended: boolean;
  stop(): void;
}

/**
 * Play a song live from `from` seconds: the same instruments + mix as the offline render, scheduled ~1 s ahead
 * from a timer. The output is quieter than the normalised WAV, so `dest` should carry a little make-up gain.
 */
export function playLive(def: SongDef, ctx: AudioContext, dest: AudioNode, from = 0, onEnded?: () => void): LiveSong {
  const arr = arrange(def);
  const ev = leadEvents(arr);
  const duration = renderedSeconds(arr);
  const origin = ctx.currentTime + 0.12 - from;
  const out = ctx.createGain();
  out.connect(dest);
  const sch = scheduler(ctx, ev, buildMix(ctx, out), origin, from, Infinity);
  let ended = false;
  const tick = () => {
    const now = ctx.currentTime;
    sch.reap(now);
    sch.until(now + 1);
    if (now - origin >= duration) finish(true);
  };
  const timer = setInterval(tick, 250);
  const finish = (natural: boolean) => {
    if (ended) return;
    ended = true;
    clearInterval(timer);
    const t = ctx.currentTime;
    try {
      out.gain.setValueAtTime(out.gain.value, t);
      out.gain.setTargetAtTime(0, t, 0.08);
    } catch { /* context closed */ }
    setTimeout(() => { sch.stop(); try { out.disconnect(); } catch { /* gone */ } }, 600);
    if (natural) onEnded?.();
  };
  tick();
  return {
    duration,
    get position() { return Math.min(duration, Math.max(0, ctx.currentTime - origin)); },
    get ended() { return ended; },
    stop: () => finish(false),
  };
}
