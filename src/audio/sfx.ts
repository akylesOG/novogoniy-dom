/**
 * SFX recipes — all synthesized at call time (no audio files).
 *
 * Each recipe gets (ctx, out, v, p, t): v = volume 0..1, p = pitch multiplier (already includes a
 * small random variation so repeated sounds feel natural), t = start time.
 * Design rules (docs/STYLE.md §7): peak ≤ 0.35 (chime ≤ 0.45), warm, soft, short, nothing shrill.
 * High-frequency content is always tamed by a lowpass; noise comes from one shared buffer per ctx.
 */
import { envGain, filter, grains, noise, osc, rand, reverbIR, vary, type Ctx } from './util';

export type Recipe = (ctx: Ctx, out: AudioNode, v: number, p: number, t: number) => void;

/** One decaying partial (bells, glass, music-box tines). */
function ping(ctx: Ctx, out: AudioNode, f: number, t: number, peak: number, decay: number, type: OscillatorType = 'sine', attack = 0.003) {
  const g = envGain(ctx, out, t, attack, peak, decay);
  osc(ctx, g, type, f, t, attack + decay);
}

/** Soft FM bell note: carrier f, modulator ratio r, bright attack that mellows. */
function fmBell(ctx: Ctx, out: AudioNode, f: number, t: number, peak: number, decay: number, r = 3.5, index = 1.2) {
  const g = envGain(ctx, out, t, 0.004, peak, decay);
  const car = osc(ctx, g, 'sine', f, t, decay + 0.01);
  const modGain = ctx.createGain();
  modGain.gain.setValueAtTime(f * index, t);
  modGain.gain.exponentialRampToValueAtTime(f * 0.02, t + decay * 0.5);
  const mod = osc(ctx, modGain, 'sine', f * r, t, decay + 0.01);
  void mod;
  modGain.connect(car.frequency);
}

/** Filtered-noise burst with a shaped envelope. */
function hiss(
  ctx: Ctx, out: AudioNode, t: number, dur: number, peak: number,
  type: BiquadFilterType, f0: number, f1: number, q = 1, attack = 0.005, rate = 1,
) {
  const g = envGain(ctx, out, t, attack, peak, dur);
  const f = filter(ctx, g, type, f0, q);
  if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + attack + dur);
  noise(ctx, f, t, attack + dur, rate);
}

/** Sine "thump" — body of impacts. */
function thump(ctx: Ctx, out: AudioNode, t: number, f0: number, f1: number, dur: number, peak: number) {
  const g = envGain(ctx, out, t, 0.004, peak, dur);
  osc(ctx, g, 'sine', f0, t, dur, f1, dur * 0.8);
}

/** Granular noise texture (crunch, rustle, crackle). */
function grainy(
  ctx: Ctx, out: AudioNode, t: number, span: number, count: number, peak: number,
  type: BiquadFilterType, freq: number, q = 1, grainLen: [number, number] = [0.006, 0.025], lp = 6000,
) {
  const g = ctx.createGain();
  grains(g, t, span, count, peak, grainLen);
  const l = filter(ctx, out, 'lowpass', lp);
  g.connect(l);
  const f = filter(ctx, g, type, freq, q);
  noise(ctx, f, t, span + 0.05);
}

const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

export const recipes: Record<string, Recipe> = {
  // ---------- UI ----------
  /** soft wooden tock */
  tap(ctx, out, v, p, t) {
    thump(ctx, out, t, 760 * p, 520 * p, 0.06, 0.14 * v);
    ping(ctx, out, 1520 * p, t, 0.025 * v, 0.03);
  },
  /** rising music-box arpeggio C–E–G–C */
  success(ctx, out, v, p, t) {
    const lp = filter(ctx, out, 'lowpass', 5000);
    [72, 76, 79, 84].forEach((m, i) => fmBell(ctx, lp, mtof(m) * p, t + i * 0.085, 0.11 * v, 0.7 + i * 0.15, 3.5, 0.6));
  },
  /** bright bell ding with an upward glint */
  star(ctx, out, v, p, t) {
    const lp = filter(ctx, out, 'lowpass', 6000);
    fmBell(ctx, lp, 1046 * p, t, 0.13 * v, 0.6, 2.0, 0.8);
    fmBell(ctx, lp, 1568 * p, t + 0.07, 0.09 * v, 0.55, 2.0, 0.6);
    ping(ctx, lp, 2093 * p, t + 0.12, 0.03 * v, 0.3);
  },
  /** bubbly pop */
  pop(ctx, out, v, p, t) {
    const g = envGain(ctx, out, t, 0.004, 0.24 * v, 0.11);
    osc(ctx, g, 'sine', 320 * p, t, 0.12, 900 * p, 0.07);
    hiss(ctx, out, t, 0.02, 0.05 * v, 'bandpass', 1800 * p, 1800 * p, 1.5);
  },
  /** soft low "hm-mm" — two descending muted notes, never harsh */
  wrong(ctx, out, v, p, t) {
    const lp = filter(ctx, out, 'lowpass', 700);
    [[311, 0, 0.16], [247, 0.17, 0.26]].forEach(([f, dt, d]) => {
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t + dt);
      g.gain.linearRampToValueAtTime(0.2 * v, t + dt + 0.03);
      g.gain.setTargetAtTime(0, t + dt + d * 0.6, d * 0.25);
      g.connect(lp);
      const o = osc(ctx, g, 'triangle', f * p, t + dt, d + 0.25);
      const vib = ctx.createGain();
      vib.gain.value = 4 * p;
      vib.connect(o.frequency);
      osc(ctx, vib, 'sine', 6, t + dt, d + 0.25);
    });
  },
  /** twinkly scatter of tiny high notes */
  sparkle(ctx, out, v, p, t) {
    const lp = filter(ctx, out, 'lowpass', 7000);
    for (let i = 0; i < 6; i++) {
      const m = 84 + PENTA[Math.floor(Math.random() * 7)];
      ping(ctx, lp, mtof(m) * p, t + i * rand(0.035, 0.06), 0.06 * v * (1 - i * 0.08), rand(0.15, 0.3));
    }
  },
  /** tiny bell "ding" (timer ready / something done) */
  ding(ctx, out, v, p, t) {
    const lp = filter(ctx, out, 'lowpass', 5000);
    fmBell(ctx, lp, 1318 * p, t, 0.14 * v, 0.9, 1.0, 0.5);
    ping(ctx, lp, 1318 * 2.76 * p, t, 0.02 * v, 0.15);
  },
  /** magical rising shimmer (tree lights on, item appears) */
  magic(ctx, out, v, p, t) {
    hiss(ctx, out, t, 0.5, 0.05 * v, 'bandpass', 600 * p, 3000 * p, 2, 0.2);
    const lp = filter(ctx, out, 'lowpass', 6500);
    [79, 81, 84, 86, 88, 91].forEach((m, i) => ping(ctx, lp, mtof(m) * p, t + 0.05 + i * 0.07, 0.05 * v, 0.35));
  },

  // ---------- snow / outdoors ----------
  /** snow crunch underfoot / shovel into snow */
  crunch(ctx, out, v, p, t) {
    grainy(ctx, out, t, 0.17, 14, 0.3 * v, 'bandpass', 1500 * p, 0.9, [0.004, 0.02], 4000);
    hiss(ctx, out, t, 0.12, 0.05 * v, 'lowpass', 900 * p, 400 * p, 0.7);
  },
  /** lighter, shorter snow footstep */
  snowstep(ctx, out, v, p, t) {
    grainy(ctx, out, t, 0.09, 7, 0.22 * v, 'bandpass', 1200 * p, 0.8, [0.004, 0.015], 3500);
    thump(ctx, out, t, 120 * p, 70 * p, 0.06, 0.06 * v);
  },
  /** shovel blade scraping (snow / path) */
  scrape(ctx, out, v, p, t) {
    const dur = 0.38;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.16 * v, t + 0.05);
    for (let i = 1; i < 10; i++) g.gain.linearRampToValueAtTime(0.16 * v * rand(0.55, 1), t + 0.05 + i * 0.03);
    g.gain.linearRampToValueAtTime(0, t + dur);
    const lp = filter(ctx, out, 'lowpass', 3200);
    g.connect(lp);
    const bp = filter(ctx, g, 'bandpass', 900 * p, 2.5);
    bp.frequency.linearRampToValueAtTime(1400 * p, t + dur);
    noise(ctx, bp, t, dur, 0.8);
    grainy(ctx, out, t, dur, 10, 0.08 * v, 'bandpass', 2000 * p, 1, [0.004, 0.012], 4000);
  },
  /** snowball hit — soft packed splat */
  splat(ctx, out, v, p, t) {
    hiss(ctx, out, t, 0.16, 0.26 * v, 'lowpass', 2200 * p, 300 * p, 0.8, 0.002);
    thump(ctx, out, t, 150 * p, 60 * p, 0.12, 0.18 * v);
    grainy(ctx, out, t + 0.01, 0.1, 6, 0.08 * v, 'bandpass', 1800 * p, 1, [0.003, 0.01], 4000);
  },
  /** soft landing */
  thud(ctx, out, v, p, t) {
    thump(ctx, out, t, 110 * p, 48 * p, 0.2, 0.3 * v);
    hiss(ctx, out, t, 0.08, 0.06 * v, 'lowpass', 500 * p, 200 * p);
  },
  /** throw */
  whoosh(ctx, out, v, p, t) {
    const dur = 0.34;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.22 * v, t + dur * 0.4);
    g.gain.linearRampToValueAtTime(0, t + dur);
    g.connect(out);
    const f = filter(ctx, g, 'bandpass', 400 * p, 1.6);
    f.frequency.exponentialRampToValueAtTime(1600 * p, t + dur * 0.45);
    f.frequency.exponentialRampToValueAtTime(600 * p, t + dur);
    noise(ctx, f, t, dur);
  },
  /** sleigh-bell jingle */
  bell(ctx, out, v, p, t) {
    const lp = filter(ctx, out, 'lowpass', 6500);
    for (let i = 0; i < 8; i++) {
      const tt = t + i * 0.045 + rand(0, 0.02);
      const f = rand(1500, 2100) * p;
      const a = 0.045 * v * (i < 5 ? 1 : 0.6);
      ping(ctx, lp, f, tt, a, rand(0.12, 0.2));
      ping(ctx, lp, f * 1.52, tt, a * 0.5, 0.09);
    }
    hiss(ctx, lp, t, 0.4, 0.03 * v, 'bandpass', 5000 * p, 4500 * p, 1.5, 0.01);
  },

  // ---------- tree / glass ----------
  /** glass ornament clink */
  clink(ctx, out, v, p, t) {
    const lp = filter(ctx, out, 'lowpass', 6000);
    const f = 1250 * p;
    [[1, 0.12, 0.5], [2.76, 0.05, 0.25], [5.4, 0.02, 0.12]].forEach(([r, a, d]) => ping(ctx, lp, f * r, t, a * v, d));
    const t2 = t + rand(0.06, 0.09);
    [[1.06, 0.05, 0.3], [2.9, 0.02, 0.15]].forEach(([r, a, d]) => ping(ctx, lp, f * r, t2, a * v, d));
  },
  /** paper rustle (wrapping, cut-out snowflakes) */
  paper(ctx, out, v, p, t) {
    grainy(ctx, out, t, 0.32, 22, 0.17 * v, 'bandpass', 2800 * p, 0.8, [0.008, 0.03], 6000);
    hiss(ctx, out, t, 0.3, 0.03 * v, 'bandpass', 1500 * p, 2500 * p, 0.7, 0.05);
  },

  // ---------- kitchen ----------
  /** knife on wooden board */
  chop(ctx, out, v, p, t) {
    thump(ctx, out, t, 230 * p, 110 * p, 0.07, 0.24 * v);
    hiss(ctx, out, t, 0.03, 0.12 * v, 'bandpass', 2400 * p, 1600 * p, 1.4, 0.001);
    ping(ctx, out, 480 * p, t, 0.04 * v, 0.05, 'triangle');
  },
  /** grater rasp — one stroke */
  grate(ctx, out, v, p, t) {
    const dur = 0.28;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.07 * v, t + 0.04);
    g.gain.linearRampToValueAtTime(0.06 * v, t + dur - 0.05);
    g.gain.linearRampToValueAtTime(0, t + dur);
    // rough tremolo from the grater teeth
    const am = ctx.createGain();
    am.gain.value = 0.07 * v;
    am.connect(g.gain);
    const lfo = osc(ctx, am, 'sawtooth', 42 * p, t, dur);
    lfo.frequency.linearRampToValueAtTime(55 * p, t + dur);
    const lp = filter(ctx, out, 'lowpass', 4500);
    g.connect(lp);
    const hp = filter(ctx, g, 'bandpass', 2200 * p, 0.9);
    noise(ctx, hp, t, dur);
  },
  /** mayo / soft food squish */
  squish(ctx, out, v, p, t) {
    const dur = 0.24;
    const g = envGain(ctx, out, t, 0.03, 0.22 * v, dur);
    const f = filter(ctx, g, 'lowpass', 900 * p, 6);
    f.frequency.exponentialRampToValueAtTime(220 * p, t + dur);
    noise(ctx, f, t, dur + 0.05, 0.6);
    const g2 = envGain(ctx, out, t, 0.02, 0.08 * v, 0.16);
    osc(ctx, g2, 'sine', 180 * p, t, 0.2, 90 * p);
  },
  /** liquid / peas pouring (~0.6 s) */
  pour(ctx, out, v, p, t) {
    const dur = 0.62;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.07 * v, t + 0.06);
    g.gain.linearRampToValueAtTime(0.06 * v, t + dur - 0.12);
    g.gain.linearRampToValueAtTime(0, t + dur);
    g.connect(out);
    const f = filter(ctx, g, 'bandpass', 700 * p, 1.2);
    f.frequency.linearRampToValueAtTime(1000 * p, t + dur);
    noise(ctx, f, t, dur);
    const lp = filter(ctx, out, 'lowpass', 2500);
    for (let i = 0; i < 11; i++) {
      const tt = t + 0.03 + Math.random() * (dur - 0.12);
      const f0 = rand(380, 700) * p;
      const bg = envGain(ctx, lp, tt, 0.004, rand(0.04, 0.09) * v, rand(0.03, 0.06));
      osc(ctx, bg, 'sine', f0, tt, 0.07, f0 * rand(1.3, 1.7), 0.05);
    }
  },
  /** mandarin peel tear */
  peel(ctx, out, v, p, t) {
    grainy(ctx, out, t, 0.3, 26, 0.16 * v, 'bandpass', 2000 * p, 1.2, [0.003, 0.012], 5000);
    hiss(ctx, out, t, 0.28, 0.04 * v, 'bandpass', 900 * p, 2200 * p, 2, 0.04);
  },
  /** pan sizzle (soft, ~0.6 s) */
  sizzle(ctx, out, v, p, t) {
    const dur = 0.6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.06 * v, t + 0.05);
    g.gain.linearRampToValueAtTime(0, t + dur);
    const lp = filter(ctx, out, 'lowpass', 6500);
    g.connect(lp);
    const hp = filter(ctx, g, 'highpass', 2600 * p, 0.7);
    noise(ctx, hp, t, dur);
    grainy(ctx, out, t, dur, 30, 0.1 * v, 'highpass', 2500 * p, 0.7, [0.002, 0.008], 6500);
  },
  /** drinking gulp(s) */
  gulp(ctx, out, v, p, t) {
    [0, 0.2].forEach((dt, i) => {
      const tt = t + dt;
      const g = envGain(ctx, out, tt, 0.012, (i ? 0.16 : 0.22) * v, 0.11);
      const f = filter(ctx, g, 'lowpass', 900 * p, 4);
      osc(ctx, f, 'triangle', 300 * p, tt, 0.13, 140 * p, 0.09);
      hiss(ctx, out, tt, 0.05, 0.03 * v, 'lowpass', 700 * p, 300 * p);
    });
  },
  /** small object dropped on a table (wooden plink) */
  drop(ctx, out, v, p, t) {
    thump(ctx, out, t, 520 * p, 260 * p, 0.08, 0.2 * v);
    ping(ctx, out, 980 * p, t, 0.04 * v, 0.06, 'triangle');
    thump(ctx, out, t + 0.09, 560 * p, 300 * p, 0.05, 0.08 * v);
  },
  /** pot lid — soft metallic clang */
  lid(ctx, out, v, p, t) {
    const lp = filter(ctx, out, 'lowpass', 4000);
    [[1, 0.1, 0.5], [1.48, 0.06, 0.35], [2.09, 0.04, 0.3], [2.71, 0.03, 0.2]].forEach(([r, a, d]) => ping(ctx, lp, 420 * p * r, t, a * v, d));
    thump(ctx, out, t, 200 * p, 100 * p, 0.06, 0.1 * v);
  },
  /** can / bottle opening: click + pssht */
  'can-open': (ctx, out, v, p, t) => {
    thump(ctx, out, t, 1400 * p, 700 * p, 0.02, 0.12 * v);
    hiss(ctx, out, t + 0.03, 0.28, 0.1 * v, 'bandpass', 3500 * p, 2000 * p, 0.8, 0.01);
  },
  /** spoon stirring in a bowl */
  stir(ctx, out, v, p, t) {
    hiss(ctx, out, t, 0.3, 0.07 * v, 'bandpass', 1100 * p, 1500 * p, 3, 0.08);
    ping(ctx, out, 2200 * p, t + 0.12, 0.015 * v, 0.12);
  },

  // ---------- home ----------
  /** light switch click */
  switch(ctx, out, v, p, t) {
    hiss(ctx, out, t, 0.015, 0.16 * v, 'bandpass', 2600 * p, 2600 * p, 2, 0.001);
    thump(ctx, out, t, 400 * p, 200 * p, 0.03, 0.12 * v);
  },
  /** clock tick (soft woodblock) */
  tick(ctx, out, v, p, t) {
    const f = filter(ctx, out, 'bandpass', 1800 * p, 6);
    const g = envGain(ctx, f, t, 0.001, 0.5 * v, 0.03);
    noise(ctx, g, t, 0.04);
    ping(ctx, out, 1200 * p, t, 0.03 * v, 0.03);
  },
  /** fireplace crackle burst */
  crackle(ctx, out, v, p, t) {
    grainy(ctx, out, t, 0.5, 9, 0.22 * v, 'bandpass', 1600 * p, 1.2, [0.002, 0.006], 5000);
    hiss(ctx, out, t, 0.45, 0.025 * v, 'lowpass', 500 * p, 400 * p, 0.7, 0.1);
  },
  /** match strike + small flame whoosh */
  fire(ctx, out, v, p, t) {
    // strike scratch
    hiss(ctx, out, t, 0.07, 0.14 * v, 'bandpass', 2000 * p, 3500 * p, 1.2, 0.005);
    grainy(ctx, out, t, 0.08, 6, 0.1 * v, 'bandpass', 3000 * p, 1, [0.002, 0.008], 6000);
    // flame catches
    const t2 = t + 0.07;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t2);
    g.gain.linearRampToValueAtTime(0.18 * v, t2 + 0.12);
    g.gain.exponentialRampToValueAtTime(0.001, t2 + 0.5);
    g.connect(out);
    const f = filter(ctx, g, 'lowpass', 300 * p, 1);
    f.frequency.exponentialRampToValueAtTime(1300 * p, t2 + 0.12);
    f.frequency.exponentialRampToValueAtTime(400 * p, t2 + 0.5);
    noise(ctx, f, t2, 0.5);
  },

  // ---------- celebration ----------
  /** soft distant firework: muffled boom + falling crackle */
  firework(ctx, out, v, p, t) {
    thump(ctx, out, t, 90 * p, 38 * p, 0.35, 0.26 * v);
    hiss(ctx, out, t, 0.25, 0.14 * v, 'lowpass', 900 * p, 150 * p, 0.7, 0.004);
    grainy(ctx, out, t + 0.18, 0.75, 22, 0.08 * v, 'bandpass', 2600 * p, 1, [0.002, 0.007], 5000);
  },
  /**
   * Deep clock-tower bell strike (original synthesis, inspired by big tower bells):
   * minor-third bell partial series with detuned pairs (slow beating), long hum, soft room.
   */
  chime(ctx, out, v, p, t) {
    const f = 220 * p; // nominal ≈ A3 → hum ≈ A2
    const bus = ctx.createGain();
    bus.gain.value = 1;
    const lp = filter(ctx, out, 'lowpass', 3500);
    bus.connect(lp);
    const wet = ctx.createGain();
    wet.gain.value = 0.25;
    const conv = ctx.createConvolver();
    conv.buffer = reverbIR(ctx, 2.4, 2.5, 0.6);
    bus.connect(wet).connect(conv).connect(lp);
    // [ratio to nominal, amp, decay s]
    const partials: [number, number, number][] = [
      [0.5, 0.11, 3.6],   // hum
      [1.0, 0.09, 2.8],   // prime
      [1.19, 0.07, 2.2],  // tierce (minor third — the "bell" colour)
      [1.5, 0.04, 1.8],   // quint
      [2.0, 0.06, 1.5],   // nominal
      [2.52, 0.025, 0.9],
      [3.0, 0.02, 0.7],
      [4.1, 0.012, 0.4],
    ];
    for (const [r, a, d] of partials) {
      ping(ctx, bus, f * r, t, a * v, d, 'sine', 0.004);
      ping(ctx, bus, f * r * 1.0025 + 0.4, t, a * v * 0.5, d * 0.9, 'sine', 0.004);
    }
    // clapper strike
    hiss(ctx, bus, t, 0.05, 0.05 * v, 'bandpass', 1200 * p, 600 * p, 1, 0.001);
  },

  // ---------- polish pass: extra character sounds ----------
  /** champagne fizz: a soft hiss + a cloud of tiny rising bubble blips (~1 s) */
  fizz(ctx, out, v, pitch, t) {
    const p = Math.pow(pitch, 0.35); // texture: callers' pitch only nudges it
    const lp = filter(ctx, out, 'lowpass', 6000);
    hiss(ctx, lp, t, 0.9, 0.05 * v, 'bandpass', 4200 * p, 3000 * p, 0.9, 0.03);
    for (let i = 0; i < 26; i++) {
      const tt = t + Math.pow(Math.random(), 1.6) * 0.95; // denser at the start, thinning out
      const f0 = rand(1100, 2600) * p;
      const g = envGain(ctx, lp, tt, 0.002, rand(0.025, 0.06) * v * (1 - (tt - t) * 0.5), rand(0.018, 0.04));
      osc(ctx, g, 'sine', f0, tt, 0.05, f0 * rand(1.4, 1.9), 0.03);
    }
  },
  /**
   * Soft "hee-hee-hee" of a neighbour kid: three short vowel-ish syllables (sine fundamental + a
   * few harmonics shaped like an "ee"), each with a tiny pitch hop, stepping down. Breathy onsets.
   * Tonal on purpose (reads as a cute toy giggle, never an uncanny voice).
   */
  giggle(ctx, out, v, p, t) {
    const lp = filter(ctx, out, 'lowpass', 4200);
    const f0 = 470 * p;
    [1, 0.92, 0.84].forEach((step, i) => {
      const tt = t + i * 0.13;
      const f = f0 * step * rand(0.98, 1.02);
      // breathy "h"
      hiss(ctx, lp, tt, 0.035, 0.035 * v, 'bandpass', 3000 * p, 2600 * p, 1.2, 0.006);
      // voiced "ee": strong fundamental, weak 2nd, a little energy near F2 (~5-6× f0)
      const g = ctx.createGain();
      const on = tt + 0.02;
      g.gain.setValueAtTime(0, on);
      g.gain.linearRampToValueAtTime(0.16 * v * (1 - i * 0.12), on + 0.018);
      g.gain.setTargetAtTime(0, on + 0.05, 0.025);
      g.connect(lp);
      for (const [h, a] of [[1, 1], [2, 0.22], [5, 0.06], [6, 0.05]] as const) {
        const hg = ctx.createGain();
        hg.gain.value = a;
        hg.connect(g);
        const o = osc(ctx, hg, 'sine', f * h * 0.94, on, 0.16, f * h * 1.06, 0.03); // little upward hop…
        o.frequency.exponentialRampToValueAtTime(f * h * 0.97, on + 0.11);          // …then settles
      }
    });
  },
  /** soft cartoon crow "kaar-r": nasal glide down through a vowel formant, gentle rolled tail */
  caw(ctx, out, v, p, t) {
    const dur = 0.3;
    const lp = filter(ctx, out, 'lowpass', 2400);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.14 * v, t + 0.03);
    g.gain.setValueAtTime(0.14 * v, t + dur * 0.45);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    // rolled "r-r": slow tremolo that deepens toward the end
    const am = ctx.createGain();
    am.gain.setValueAtTime(0, t);
    am.gain.linearRampToValueAtTime(0.06 * v, t + dur);
    am.connect(g.gain);
    osc(ctx, am, 'sine', 32, t, dur);
    const f1 = filter(ctx, lp, 'bandpass', 1150 * p, 2.2);
    const f2 = filter(ctx, lp, 'bandpass', 1900 * p, 3);
    const body = filter(ctx, lp, 'lowpass', 700 * p, 0.7);
    g.connect(f1); g.connect(f2); g.connect(body);
    osc(ctx, g, 'sawtooth', 600 * p, t, dur, 470 * p, dur * 0.9);
    osc(ctx, g, 'triangle', 300 * p, t, dur, 236 * p, dur * 0.9);
    hiss(ctx, lp, t, 0.05, 0.03 * v, 'bandpass', 1500 * p, 1500 * p, 1);
  },
  /** sand scattered on icy steps: a handful of fine grains, thinning out */
  sand(ctx, out, v, pitch, t) {
    const p = Math.pow(pitch, 0.5);
    grainy(ctx, out, t, 0.12, 30, 0.2 * v, 'highpass', 2600 * p, 0.7, [0.002, 0.007], 7000);
    grainy(ctx, out, t + 0.1, 0.3, 22, 0.12 * v, 'bandpass', 3800 * p, 0.8, [0.002, 0.006], 7000);
    hiss(ctx, out, t, 0.35, 0.03 * v, 'bandpass', 3000 * p, 4500 * p, 0.8, 0.02);
  },
  /** plug pushed into the socket: plastic tick + soft seated clunk */
  plug(ctx, out, v, p, t) {
    hiss(ctx, out, t, 0.012, 0.12 * v, 'bandpass', 3200 * p, 3200 * p, 2.5, 0.001);
    thump(ctx, out, t, 1100 * p, 700 * p, 0.025, 0.08 * v);
    const t2 = t + 0.055;
    thump(ctx, out, t2, 320 * p, 150 * p, 0.07, 0.22 * v);
    hiss(ctx, out, t2, 0.02, 0.07 * v, 'bandpass', 1600 * p, 1200 * p, 1.5, 0.001);
  },
  /** sled runners on packed snow: one soft "shhh" swell (~0.5 s), meant to be retriggered */
  hiss: (ctx, out, v, pitch, t) => {
    const p = Math.pow(pitch, 0.5); // sled passes speed-scaled pitch (1.3–1.8)
    const dur = 0.5;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.09 * v, t + 0.16);
    g.gain.linearRampToValueAtTime(0.07 * v, t + 0.32);
    g.gain.linearRampToValueAtTime(0, t + dur);
    const lp = filter(ctx, out, 'lowpass', 5000);
    g.connect(lp);
    const bp = filter(ctx, g, 'bandpass', 1700 * p, 0.9);
    bp.frequency.linearRampToValueAtTime(2300 * p, t + dur);
    noise(ctx, bp, t, dur, 0.9);
    grainy(ctx, out, t + 0.05, dur - 0.1, 8, 0.035 * v, 'bandpass', 1400 * p, 0.8, [0.003, 0.01], 4000);
  },
  /** sleigh-bell flourish: shake-shake-shake… ring, with a little rising glint */
  jingle(ctx, out, v, p, t) {
    const lp = filter(ctx, out, 'lowpass', 6500);
    const shakes = [0, 0.13, 0.24, 0.34, 0.43, 0.52, 0.66];
    shakes.forEach((st, k) => {
      const last = k === shakes.length - 1;
      for (let i = 0; i < (last ? 9 : 5); i++) {
        const tt = t + st + i * 0.014 + rand(0, 0.012);
        const f = rand(1500, 2200) * p;
        const a = 0.04 * v * (last ? 1 : 0.65 + k * 0.05);
        ping(ctx, lp, f, tt, a, last ? rand(0.22, 0.4) : rand(0.08, 0.14));
        ping(ctx, lp, f * 1.52, tt, a * 0.45, 0.07);
      }
      hiss(ctx, lp, t + st, last ? 0.3 : 0.06, 0.02 * v, 'bandpass', 5200 * p, 4500 * p, 1.5, 0.005);
    });
    [79, 83, 86].forEach((m, i) => ping(ctx, lp, mtof(m) * p, t + 0.62 + i * 0.06, 0.05 * v, 0.45));
  },
  /** snowball rolling through soft snow: low, dense, muffled crunch (~0.3 s) */
  roll(ctx, out, v, p, t) {
    grainy(ctx, out, t, 0.28, 24, 0.22 * v, 'bandpass', 800 * p, 0.8, [0.006, 0.02], 2500);
    hiss(ctx, out, t, 0.26, 0.06 * v, 'lowpass', 420 * p, 260 * p, 0.7, 0.06);
  },
  /** happy little toy-piano "ta-da-da-DAA!" (kid cheers) */
  cheer(ctx, out, v, p, t) {
    const lp = filter(ctx, out, 'lowpass', 5500);
    const notes: [number, number, number][] = [[79, 0, 0.5], [83, 0.07, 0.5], [86, 0.14, 0.55], [91, 0.24, 1]];
    for (const [m, dt, a] of notes) {
      const f = mtof(m) * p;
      const tt = t + dt;
      const d = a === 1 ? 0.7 : 0.28;
      // toy piano: triangle body + slightly inharmonic metallic partial
      ping(ctx, lp, f, tt, 0.11 * v * a, d, 'triangle', 0.002);
      ping(ctx, lp, f * 3.96, tt, 0.018 * v * a, d * 0.35, 'sine', 0.001);
    }
    // a soft sparkle on top of the last note
    for (let i = 0; i < 4; i++) ping(ctx, lp, mtof(96 + PENTA[i * 2]) * p, t + 0.3 + i * 0.05, 0.025 * v, 0.2);
  },
};

/** Names chores rely on (see header of index.ts). */
export const REQUIRED_SFX = [
  'tap', 'success', 'star', 'pop', 'crunch', 'scrape', 'clink', 'chop', 'grate', 'squish', 'pour', 'peel', 'sizzle',
  'bell', 'whoosh', 'sparkle', 'chime', 'firework', 'splat', 'thud', 'paper', 'fire', 'gulp', 'wrong',
] as const;

/** Per-sound random pitch spread (musical sounds vary less so they stay in tune-ish). */
const SPREAD: Record<string, number> = { success: 0.01, star: 0.015, chime: 0.01, ding: 0.015, magic: 0.01, wrong: 0.02, tick: 0.02, cheer: 0.01, jingle: 0.02, giggle: 0.04 };

/** Loudness trim per sound (balances perceived loudness of noisy vs. tonal recipes). */
const TRIM: Record<string, number> = {
  sparkle: 1.8, magic: 1.8, crunch: 1.8, snowstep: 2.2, scrape: 2.2, whoosh: 1.8, bell: 2.0, paper: 1.9,
  grate: 2.0, peel: 2.2, sizzle: 1.5, stir: 4.5, tick: 2.5, crackle: 1.8, fire: 2.0, 'can-open': 1.5, chime: 0.82,
  fizz: 2.5, hiss: 4, roll: 3,
};

/** Wrap a recipe into the engine's SfxFn shape (adds start offset + natural variation). */
export function run(name: string, ctx: Ctx, out: AudioNode, volume: number, pitch: number): void {
  const r = recipes[name];
  if (!r) return;
  const p = pitch * vary(SPREAD[name] ?? 0.05);
  const v = Math.max(0, Math.min(1, volume)) * vary(0.06);
  r(ctx, out, Math.min(1, v) * (TRIM[name] ?? 1), p, ctx.currentTime + 0.005);
}
