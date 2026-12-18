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

function musicbox(wet: boolean): Inst {
  return (ctx, out, f, t, _dur, vel) => {
    const decay = ring(f, 1.4);
    const dest = ctx.createGain();
    dest.gain.value = 1;
    dest.connect(out);
    if (wet) dest.connect(reverbSend(ctx, out, 0.25));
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
  };
}

function celesta(wet: boolean): Inst {
  return (ctx, out, f, t, _dur, vel) => {
    const decay = ring(f, 1.8);
    const dest = ctx.createGain();
    dest.connect(out);
    if (wet) dest.connect(reverbSend(ctx, out, 0.3));
    const g1 = decayGain(ctx, dest, t, 0.006, 0.17 * vel, decay);
    sine(ctx, g1, f, t, decay + 0.01);
    const g2 = decayGain(ctx, dest, t, 0.004, 0.05 * vel, decay * 0.4);
    sine(ctx, g2, f * 2, t, decay * 0.4 + 0.01);
    const g3 = decayGain(ctx, dest, t, 0.002, 0.025 * vel, 0.12);
    sine(ctx, g3, f * 4.2, t, 0.13);
  };
}

export const instruments: Record<string, Inst> = {
  /** Music box: FM tine — bright metallic attack that mellows into a pure tone, fast decay. */
  musicbox: musicbox(true),
  /** Celesta: soft struck bar — fundamental + gentle octave, short "ting" partial. */
  celesta: celesta(true),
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
  ...songInstruments(),
};

/**
 * The same palette without any built-in reverb sends — for the offline song renderer, which gives every note its
 * own output (disconnected when the note has died away) and adds ONE room reverb to the whole mix.
 */
export const dryInstruments: Record<string, Inst> = { ...instruments, musicbox: musicbox(false), celesta: celesta(false) };

/**
 * Song instruments for the radio's built-in melodies (src/audio/songs). DRY on purpose: the song renderer adds one
 * shared room reverb to the whole mix (one convolver instead of one per instrument), so these never call
 * reverbSend(). Every voice peaks at ≤ ~0.2 × vel (docs/STYLE.md §7: soft, no harsh highs — filters close above
 * a few kHz). Registered in the engine too, so the in-game tracks may use them.
 */
function songInstruments(): Record<string, Inst> {
  /** Sustained-note envelope: attack → hold until the note ends → release (setTarget = no clicks). */
  const sustainGain = (ctx: Ctx, out: AudioNode, t: number, dur: number, peak: number, atk: number, rel: number): GainNode => {
    const g = ctx.createGain();
    const end = t + Math.max(atk + 0.02, dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + atk);
    g.gain.setValueAtTime(peak, end);
    g.gain.setTargetAtTime(0, end, rel / 3);
    g.connect(out);
    return g;
  };
  /** Gentle vibrato: an LFO into the oscillators' detune (cents), fading in after `delay`. */
  const vibrato = (ctx: Ctx, oscs: OscillatorNode[], t: number, len: number, cents: number, rate = 5.2, delay = 0.25) => {
    const lfo = ctx.createOscillator();
    lfo.frequency.value = rate;
    const depth = ctx.createGain();
    depth.gain.setValueAtTime(0, t);
    depth.gain.linearRampToValueAtTime(0, t + delay);
    depth.gain.linearRampToValueAtTime(cents, t + delay + 0.4);
    lfo.connect(depth);
    for (const o of oscs) depth.connect(o.detune);
    lfo.start(t);
    lfo.stop(t + len + 0.05);
  };

  return {
    /** Rhodes-like electric piano: FM tine (ratio 1) whose brightness fades fast, long warm body. */
    epiano(ctx, out, f, t, dur, vel) {
      const body = Math.min(3.2, ring(f, 2.6));
      const len = Math.min(body, Math.max(0.35, dur + 0.25));
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.17 * vel, t + 0.004);
      g.gain.setTargetAtTime(0.06 * vel, t + 0.01, body * 0.35);
      g.gain.setTargetAtTime(0, t + len, 0.12);
      g.connect(out);
      const lp = filter(ctx, g, 'lowpass', 3200, 0.5);
      const car = sine(ctx, lp, f, t, len + 0.5);
      const mg = ctx.createGain();
      mg.gain.setValueAtTime(f * 1.1 * vel, t);
      mg.gain.exponentialRampToValueAtTime(f * 0.08, t + 0.5);
      mg.connect(car.frequency);
      sine(ctx, mg, f, t, len + 0.5);
      // soft second "tine" an octave up gives the bell-ish shimmer of a Rhodes
      const g2 = decayGain(ctx, out, t, 0.003, 0.025 * vel, 0.6);
      sine(ctx, g2, f * 2, t, 0.65);
    },
    /** Warm string section: three detuned saws through a soft lowpass, slow bow, gentle delayed vibrato. */
    strings(ctx, out, f, t, dur, vel) {
      const atk = Math.min(0.35, Math.max(0.08, dur * 0.3));
      const g = sustainGain(ctx, out, t, dur, 0.05 * vel, atk, 0.45);
      const lp = filter(ctx, g, 'lowpass', Math.min(2600, 900 + f * 1.6), 0.4);
      const len = Math.max(atk + 0.02, dur) + 0.5;
      const oscs = [-9, 0, 8].map((d) => { const o = sine(ctx, lp, f, t, len, 'sawtooth'); o.detune.value = d; return o; });
      vibrato(ctx, oscs, t, len, 6, 5.1, Math.min(0.4, dur * 0.4));
    },
    /** Pizzicato: a plucked string — quick thump that rings briefly. */
    pizz(ctx, out, f, t, _dur, vel) {
      const decay = Math.min(0.9, ring(f, 0.55));
      const g = decayGain(ctx, out, t, 0.003, 0.2 * vel, decay);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.Q.value = 0.8;
      lp.frequency.setValueAtTime(Math.min(4000, f * 6), t);
      lp.frequency.exponentialRampToValueAtTime(Math.max(200, f * 1.5), t + decay);
      lp.connect(g);
      sine(ctx, lp, f, t, decay + 0.02, 'triangle');
      const g2 = decayGain(ctx, g, t, 0.002, 0.4, decay * 0.5);
      sine(ctx, g2, f * 2, t, decay * 0.5 + 0.02);
    },
    /** Glockenspiel: bright bar with its inharmonic partials (2.76, 5.4) dying first. Used sparingly, quietly. */
    glock(ctx, out, f, t, _dur, vel) {
      const decay = Math.min(1.8, ring(f, 1.5));
      const lp = filter(ctx, out, 'lowpass', 7000, 0.5);
      const g1 = decayGain(ctx, lp, t, 0.002, 0.11 * vel, decay);
      sine(ctx, g1, f, t, decay + 0.01);
      const g2 = decayGain(ctx, lp, t, 0.002, 0.04 * vel, decay * 0.3);
      sine(ctx, g2, f * 2.76, t, decay * 0.3 + 0.01);
      const g3 = decayGain(ctx, lp, t, 0.001, 0.018 * vel, 0.09);
      sine(ctx, g3, f * 5.4, t, 0.1);
    },
    /** Soft brass (horns): saw through a lowpass that opens on the attack ("blat") and settles warm. */
    brass(ctx, out, f, t, dur, vel) {
      const atk = 0.05;
      const g = sustainGain(ctx, out, t, dur, 0.075 * vel, atk, 0.22);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.Q.value = 1.1;
      const top = Math.min(3200, 500 + f * 3.2 * (0.6 + vel * 0.5));
      lp.frequency.setValueAtTime(350, t);
      lp.frequency.linearRampToValueAtTime(top, t + 0.07);
      lp.frequency.setTargetAtTime(top * 0.6, t + 0.1, 0.3);
      lp.connect(g);
      const len = Math.max(atk + 0.02, dur) + 0.3;
      const a = sine(ctx, lp, f, t, len, 'sawtooth');
      const b = sine(ctx, lp, f, t, len, 'sawtooth');
      b.detune.value = 6;
      vibrato(ctx, [a, b], t, len, 5, 4.8, 0.35);
    },
    /** Balalaika: bright thin pluck — saw through a fast-closing lowpass, short ring. (Tremolo is in the arrangement.) */
    balalaika(ctx, out, f, t, _dur, vel) {
      const decay = Math.min(0.8, ring(f, 0.6));
      const g = decayGain(ctx, out, t, 0.002, 0.13 * vel, decay);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.Q.value = 2.2;
      lp.frequency.setValueAtTime(Math.min(5000, f * 7), t);
      lp.frequency.exponentialRampToValueAtTime(Math.max(300, f * 1.8), t + decay * 0.6);
      lp.connect(g);
      sine(ctx, lp, f, t, decay + 0.02, 'sawtooth');
      const o = sine(ctx, lp, f * 2, t, decay + 0.02, 'triangle');
      o.detune.value = 4;
    },
    /** Flute: soft sine/triangle with breath noise on the attack and a slow vibrato. */
    flute(ctx, out, f, t, dur, vel) {
      const atk = Math.min(0.09, Math.max(0.03, dur * 0.2));
      const g = sustainGain(ctx, out, t, dur, 0.1 * vel, atk, 0.15);
      const len = Math.max(atk + 0.02, dur) + 0.2;
      const a = sine(ctx, g, f, t, len);
      const tg = ctx.createGain();
      tg.gain.value = 0.25;
      tg.connect(g);
      const b = sine(ctx, tg, f, t, len, 'triangle');
      vibrato(ctx, [a, b], t, len, 7, 5, 0.3);
      // breath: a little band-passed noise puff
      const ng = decayGain(ctx, out, t, 0.02, 0.025 * vel, 0.12);
      const bp = filter(ctx, ng, 'bandpass', Math.min(5000, f * 2), 1.2);
      noise(ctx, bp, t, 0.16);
    },
    /** Harp: soft round pluck that rings long (arpeggios, intros). */
    harp(ctx, out, f, t, _dur, vel) {
      const decay = Math.min(2.4, ring(f, 2));
      const g = decayGain(ctx, out, t, 0.004, 0.15 * vel, decay);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.Q.value = 0.6;
      lp.frequency.setValueAtTime(Math.min(4500, f * 5), t);
      lp.frequency.exponentialRampToValueAtTime(Math.max(300, f * 1.4), t + decay * 0.7);
      lp.connect(g);
      sine(ctx, lp, f, t, decay + 0.02, 'triangle');
      const g2 = decayGain(ctx, out, t, 0.003, 0.03 * vel, decay * 0.4);
      sine(ctx, g2, f * 2, t, decay * 0.4 + 0.02);
    },
  };
}
