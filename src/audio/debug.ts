/**
 * Offline render hooks for the e2e audio check (scripts/e2e/audio.mjs) and the AudioTest scene.
 * window.__audioDebug.renderSfx(name) / renderTrack(id, seconds) → level stats.
 */
import { midiToFreq } from '../core/audio';
import { instruments } from './instruments';
import { tracks } from './music';
import { recipes, REQUIRED_SFX, run } from './sfx';

export interface LevelStats {
  name: string;
  peak: number;
  rms: number;
  /** seconds from start until the signal last exceeds −60 dBFS */
  activeSec: number;
  nan: boolean;
}

const SR = 44100;
/** Music bus gain in core/audio.ts (music sits under SFX). */
const MUSIC_BUS = 0.55;

function stats(name: string, buf: AudioBuffer): LevelStats {
  let peak = 0, sum = 0, n = 0, last = 0, nan = false;
  for (let ch = 0; ch < buf.numberOfChannels; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < d.length; i++) {
      const x = d[i];
      if (!Number.isFinite(x)) { nan = true; continue; }
      const a = Math.abs(x);
      if (a > peak) peak = a;
      if (a > 0.001 && i > last) last = i;
      sum += x * x;
      n++;
    }
  }
  return { name, peak, rms: Math.sqrt(sum / Math.max(1, n)), activeSec: last / buf.sampleRate, nan };
}

export async function renderSfx(name: string, seconds = 1.5, pitch = 1): Promise<LevelStats> {
  const len = name === 'chime' ? Math.max(seconds, 4.5) : seconds;
  const ctx = new OfflineAudioContext(2, Math.ceil(SR * len), SR);
  run(name, ctx, ctx.destination, 1, pitch);
  return stats(name, await ctx.startRendering());
}

/** Renders the first `seconds` of a track (through the music-bus gain unless raw). */
export async function renderTrack(id: string, seconds = 8, raw = false): Promise<LevelStats> {
  const tr = tracks.find((t) => t.id === id);
  if (!tr) throw new Error('no track ' + id);
  const ctx = new OfflineAudioContext(2, Math.ceil(SR * seconds), SR);
  const bus = ctx.createGain();
  bus.gain.value = raw ? 1 : MUSIC_BUS;
  bus.connect(ctx.destination);
  const beat = 60 / tr.bpm;
  for (const v of tr.voices) {
    const inst = instruments[v.instrument];
    const out = ctx.createGain();
    out.gain.value = v.volume ?? 1;
    out.connect(bus);
    let t = 0.05;
    for (const [m, l, vel] of v.notes) {
      if (t > seconds) break;
      if (m !== null && inst) inst(ctx, out, midiToFreq(m), t, l * beat, vel ?? 0.8);
      t += l * beat;
    }
  }
  return stats(id, await ctx.startRendering());
}

export function installAudioDebug(): void {
  if (typeof window === 'undefined') return;
  (window as unknown as { __audioDebug: unknown }).__audioDebug = {
    required: [...REQUIRED_SFX],
    sfxNames: () => Object.keys(recipes),
    trackIds: () => tracks.map((t) => t.id),
    renderSfx,
    renderTrack,
  };
}
