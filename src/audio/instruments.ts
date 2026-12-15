/**
 * Instruments for the music sequencer. Each call plays ONE note at an absolute ctx time.
 * Cheap on purpose (2–3 oscillators per note) — the engine schedules a whole loop at once.
 */
import { filter, noise, reverbSend, type Ctx } from './util';

export type Inst = (ctx: Ctx, out: AudioNode, freq: number, time: number, dur: number, vel: number) => void;

function decayGain(ctx: Ctx, out: AudioNode, t: number, attack: number, peak: number, decay: number): GainNode {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  g.gain.setValueAtTime(0, t + attack + decay + 0.01);
  g.connect(out);
  return g;
}

function sine(ctx: Ctx, out: AudioNode, f: number, t: number, len: number, type: OscillatorType = 'sine'): OscillatorNode {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.value = f;
  o.connect(out);
  o.start(t);
  o.stop(t + len + 0.05);
  return o;
}

/** Shorter ring for high notes, like real tines. */
const ring = (f: number, base: number) => base * Math.min(1.3, Math.max(0.45, Math.pow(523 / f, 0.5)));

export const instruments: Record<string, Inst> = {
  /** Music box: FM tine — bright metallic attack that mellows into a pure tone, fast decay. */
  musicbox(ctx, out, f, t, _dur, vel) {
    const decay = ring(f, 1.4);
    const dest = ctx.createGain();
    dest.gain.value = 1;
    dest.connect(out);
    dest.connect(reverbSend(ctx, out, 0.25));
    const g = decayGain(ctx, dest, t, 0.002, 0.2 * vel, decay);
    const car = sine(ctx, g, f, t, decay + 0.01);
    const mg = ctx.createGain();
    mg.gain.setValueAtTime(f * 1.6 * vel, t);
    mg.gain.exponentialRampToValueAtTime(f * 0.01, t + 0.25);
    mg.connect(car.frequency);
    sine(ctx, mg, f * 5.04, t, 0.3);
    // the tiny "tick" of the pin plucking the tine
    const tg = decayGain(ctx, dest, t, 0.001, 0.03 * vel, 0.04);
    sine(ctx, tg, f * 7.1, t, 0.05);
  },
  /** Celesta: soft struck bar — fundamental + gentle octave, short "ting" partial. */
  celesta(ctx, out, f, t, _dur, vel) {
    const decay = ring(f, 1.8);
    const dest = ctx.createGain();
    dest.connect(out);
    dest.connect(reverbSend(ctx, out, 0.3));
    const g1 = decayGain(ctx, dest, t, 0.006, 0.17 * vel, decay);
    sine(ctx, g1, f, t, decay + 0.01);
    const g2 = decayGain(ctx, dest, t, 0.004, 0.05 * vel, decay * 0.4);
    sine(ctx, g2, f * 2, t, decay * 0.4 + 0.01);
    const g3 = decayGain(ctx, dest, t, 0.002, 0.025 * vel, 0.12);
    sine(ctx, g3, f * 4.2, t, 0.13);
  },
  /** Warm low bass: triangle through a fixed lowpass, gentle pluck-to-sustain. */
  softbass(ctx, out, f, t, dur, vel) {
    const len = Math.max(0.15, dur * 0.9);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.26 * vel, t + 0.015);
    g.gain.setTargetAtTime(0.14 * vel, t + 0.03, 0.25);
    g.gain.setTargetAtTime(0, t + len, 0.06);
    g.connect(out);
    const lp = filter(ctx, g, 'lowpass', 520, 0.6);
    sine(ctx, lp, f, t, len + 0.4, 'triangle');
    // octave-up whisper so the bass line is still audible on tiny phone speakers
    const hg = ctx.createGain();
    hg.gain.value = 0.18;
    hg.connect(lp);
    sine(ctx, hg, f * 2, t, len + 0.4);
  },
  /** Very soft warm pad: two detuned triangles, slow swell & release. */
  pad(ctx, out, f, t, dur, vel) {
    const atk = Math.min(0.6, dur * 0.4);
    const rel = 0.9;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.07 * vel, t + atk);
    g.gain.setValueAtTime(0.07 * vel, t + Math.max(atk, dur - 0.05));
    g.gain.setTargetAtTime(0, t + Math.max(atk, dur - 0.05), rel / 3);
    g.connect(out);
    const lp = filter(ctx, g, 'lowpass', 1100, 0.5);
    const a = sine(ctx, lp, f, t, dur + rel, 'triangle');
    const b = sine(ctx, lp, f, t, dur + rel, 'triangle');
    a.detune.value = -7;
    b.detune.value = 7;
  },
  /** Sleigh-bell shimmer hit for rhythm (pitch only nudges the colour). */
  sleigh(ctx, out, f, t, _dur, vel) {
    const k = Math.min(1.25, Math.max(0.8, f / 1046));
    const lp = filter(ctx, out, 'lowpass', 7500);
    const g = decayGain(ctx, lp, t, 0.004, 0.18 * vel, 0.13);
    const bp = filter(ctx, g, 'bandpass', 5200 * k, 1.8);
    noise(ctx, bp, t, 0.15);
    const gb = decayGain(ctx, lp, t + 0.006, 0.002, 0.03 * vel, 0.08);
    sine(ctx, gb, 2700 * k, t + 0.006, 0.1);
    sine(ctx, gb, 3950 * k, t + 0.006, 0.1);
  },
};
