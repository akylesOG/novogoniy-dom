/**
 * Shared synthesis helpers for the audio content.
 *
 * Everything that allocates a buffer is cached PER CONTEXT (WeakMap keyed by the context):
 * the engine may rebuild its AudioContext after iOS backgrounding, and the offline debug
 * renderer uses its own OfflineAudioContext, so buffers must never be shared across contexts.
 */

export type Ctx = BaseAudioContext;

const noiseCache = new WeakMap<Ctx, AudioBuffer>();
const irCache = new WeakMap<Ctx, Map<string, AudioBuffer>>();

/** 2 s of white noise, mono, created once per context. */
export function noiseBuffer(ctx: Ctx): AudioBuffer {
  let b = noiseCache.get(ctx);
  if (!b) {
    const len = Math.floor(ctx.sampleRate * 2);
    b = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = b.getChannelData(0);
    // cheap deterministic PRNG so every context gets the same texture
    let s = 0x2545f491;
    for (let i = 0; i < len; i++) {
      s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
      d[i] = ((s >>> 0) / 4294967296) * 2 - 1;
    }
    noiseCache.set(ctx, b);
  }
  return b;
}

/** Generated stereo room impulse (decaying, darkening noise). Cached per context + params. */
export function reverbIR(ctx: Ctx, seconds = 1.6, decay = 3, damp = 0.55): AudioBuffer {
  let m = irCache.get(ctx);
  if (!m) { m = new Map(); irCache.set(ctx, m); }
  const key = `${seconds}|${decay}|${damp}`;
  let b = m.get(key);
  if (!b) {
    const len = Math.floor(ctx.sampleRate * seconds);
    b = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      let s = ch ? 0x1234567 : 0x7654321;
      let lp = 0;
      for (let i = 0; i < len; i++) {
        s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
        const n = ((s >>> 0) / 4294967296) * 2 - 1;
        const x = i / len;
        // one-pole lowpass that closes over time = high frequencies die first (warm tail)
        const k = 1 - damp * x;
        lp += (n - lp) * k;
        d[i] = lp * Math.pow(1 - x, decay) * (i < 80 ? i / 80 : 1);
      }
    }
    m.set(key, b);
  }
  return b;
}

/** ±amount random multiplier (default ±4 %). */
export const vary = (amount = 0.04) => 1 + (Math.random() * 2 - 1) * amount;
export const rand = (a: number, b: number) => a + Math.random() * (b - a);

/** Gain node with a percussive envelope: 0 → peak in `a` s, exponential decay over `d` s. */
export function envGain(ctx: Ctx, out: AudioNode, t: number, a: number, peak: number, d: number): GainNode {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  g.gain.setValueAtTime(0, t + a + d + 0.01);
  g.connect(out);
  return g;
}

/** Sine/other oscillator with optional exponential pitch glide; auto-stops. */
export function osc(
  ctx: Ctx, out: AudioNode, type: OscillatorType, f0: number, t: number, dur: number, f1?: number, glide = dur,
): OscillatorNode {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== undefined && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + glide);
  o.connect(out);
  o.start(t);
  o.stop(t + dur + 0.05);
  return o;
}

/** A noise source starting at a random point of the shared buffer; auto-stops. */
export function noise(ctx: Ctx, out: AudioNode, t: number, dur: number, rate = 1): AudioBufferSourceNode {
  const s = ctx.createBufferSource();
  s.buffer = noiseBuffer(ctx);
  s.playbackRate.value = rate;
  s.loop = true;
  s.connect(out);
  s.start(t, Math.random() * 1.5);
  s.stop(t + dur + 0.05);
  return s;
}

export function filter(ctx: Ctx, out: AudioNode, type: BiquadFilterType, freq: number, q = 0.7): BiquadFilterNode {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = Math.min(freq, ctx.sampleRate * 0.45);
  f.Q.value = q;
  f.connect(out);
  return f;
}

/**
 * Granular amplitude envelope: `count` random little bursts spread over `span` seconds.
 * Used for crunch / rustle / crackle / peel textures with a single noise source.
 */
export function grains(
  g: GainNode, t: number, span: number, count: number, peak: number, grainLen: [number, number] = [0.006, 0.025],
): void {
  const times: number[] = [];
  for (let i = 0; i < count; i++) times.push(t + Math.random() * span);
  times.sort((a, b) => a - b);
  g.gain.setValueAtTime(0, t);
  let last = t;
  for (const s of times) {
    const st = Math.max(s, last + 0.002);
    const len = rand(grainLen[0], grainLen[1]);
    const amp = peak * rand(0.35, 1);
    g.gain.setValueAtTime(0, st);
    g.gain.linearRampToValueAtTime(amp, st + 0.0015);
    g.gain.exponentialRampToValueAtTime(0.0005, st + len);
    g.gain.setValueAtTime(0, st + len + 0.001);
    last = st + len + 0.001;
  }
}

/**
 * Per-destination reverb send. Instruments receive a fresh voice gain node per loop from the
 * engine, so the convolver is created lazily once per destination node (≈ one per lead voice per
 * loop) and fed back into the same destination — mute/volume of the music bus still applies.
 */
const sendCache = new WeakMap<AudioNode, AudioNode>();
export function reverbSend(ctx: Ctx, out: AudioNode, wet = 0.22, seconds = 1.6): AudioNode {
  let s = sendCache.get(out);
  if (!s) {
    const g = ctx.createGain();
    g.gain.value = wet;
    const c = ctx.createConvolver();
    c.normalize = true;
    c.buffer = reverbIR(ctx, seconds);
    g.connect(c).connect(out);
    sendCache.set(out, g);
    s = g;
  }
  return s;
}
