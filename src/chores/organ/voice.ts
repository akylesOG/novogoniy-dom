import { audio, midiToFreq } from '../../core/audio';
import { envGain, filter, grains, noise, noiseBuffer, osc, reverbIR } from '../../audio/util';
import { MEL0, type Drum, type Pin } from './music';

/**
 * THE VOICE. Every note is made the moment a pin lifts a key, from live pipes on one wind chest:
 *   wind = pressure in the bellows → loudness, brightness and (when it runs out) the sagging pitch of ALL sounding pipes at once.
 * So a stop of the hand is heard as a sigh, and a restart as a breath. Bells and the little drum are struck, they need no wind.
 */
export const STOPS = ['flute', 'viola', 'bass', 'drum', 'piccolo', 'bells'] as const;
export type Stop = (typeof STOPS)[number];
export type Stops = Record<Stop, boolean>;
type C = BaseAudioContext;
interface Note { g: GainNode; o: OscillatorNode[]; rel: number }
interface Graph { ctx: C; out: AudioNode; wind: GainNode; lp: BiquadFilterNode; sag: ConstantSourceNode; vib: GainNode; struck: GainNode; hiss: GainNode; waves: Record<string, PeriodicWave>; bus: GainNode }

const HARM: Record<string, number[]> = { // partials of each kind of pipe
  flute: [1, 0.4, 0.17, 0.05, 0.03], viola: [1, 0.72, 0.6, 0.38, 0.3, 0.2, 0.14, 0.1, 0.07, 0.04], bass: [0.55, 1, 0.62, 0.44, 0.26, 0.16, 0.1, 0.05], chord: [1, 0.42, 0.24, 0.12, 0.06], piccolo: [1, 0.16, 0.05],
};
let live: { ctx: AudioContext; out: AudioNode } | null = null;
audio.registerSfx('organ.air', (ctx, out) => { live = { ctx, out }; });

export function buildGraph(ctx: C, out: AudioNode): Graph {
  const bus = ctx.createGain(); bus.gain.value = 1; bus.connect(out);
  const room = ctx.createConvolver(), wet = ctx.createGain(); room.buffer = reverbIR(ctx, 1.3, 3.2, 0.7); wet.gain.value = 0.2; wet.connect(room).connect(bus);
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; lp.Q.value = 0.4; const trem = ctx.createGain(); trem.gain.value = 1; lp.connect(trem); trem.connect(bus); trem.connect(wet);
  const wind = ctx.createGain(); wind.gain.value = 0; wind.connect(lp);
  const lfo = ctx.createOscillator(), depth = ctx.createGain(); lfo.frequency.value = 5.1; depth.gain.value = 0.05; lfo.connect(depth).connect(trem.gain); lfo.start();
  const sag = ctx.createConstantSource(); sag.offset.value = -200; sag.start(); const vib = ctx.createGain(); vib.gain.value = 3.5; lfo.connect(vib); // the same shaking wind moves the pitch a little
  const struck = ctx.createGain(); struck.connect(bus); struck.connect(wet);
  const hiss = ctx.createGain(); hiss.gain.value = 0; hiss.connect(bus); const n = ctx.createBufferSource(); n.buffer = noiseBuffer(ctx); n.loop = true; n.connect(filter(ctx, hiss, 'bandpass', 1500, 0.5)); n.start();
  const waves = Object.fromEntries(Object.entries(HARM).map(([k, h]) => { const im = new Float32Array(h.length + 1); h.forEach((v, i) => { im[i + 1] = v * (i % 2 ? -1 : 1); }); return [k, ctx.createPeriodicWave(new Float32Array(im.length), im)]; }));
  return { ctx, out, wind, lp, sag, vib, struck, hiss, waves, bus };
}

export class Voice {
  private g: Graph | null = null; private notes = new Map<Pin, Note[]>(); private p = 0; private dead = new Set<number>(); level = 1;
  constructor(private fixed?: Graph) { if (fixed) this.g = fixed; }
  /** once a frame: finds the context (it may have been rebuilt after a phone call) and moves the wind */
  wind(p: number, leak = 0): void {
    if (!this.fixed) { live = null; audio.play('organ.air'); const l = live as { ctx: AudioContext; out: AudioNode } | null; if (!l) { if (this.g) this.close(); this.p = p; return; } if (this.g?.ctx !== l.ctx) { this.notes.clear(); this.g = buildGraph(l.ctx, l.out); } }
    const g = this.g!, t = g.ctx.currentTime; this.p = p; const k = p < this.wasP ? 0.05 : 0.035; this.wasP = p;
    g.wind.gain.setTargetAtTime(Math.pow(p, 0.85) * this.level, t, k); g.lp.frequency.setTargetAtTime(700 + 5600 * p * p, t, k); g.sag.offset.setTargetAtTime(-260 * Math.pow(1 - p, 1.8) + (leak ? Math.sin(t * 9) * 16 * leak : 0), t, k); g.hiss.gain.setTargetAtTime(0.006 * p + leak * 0.022, t, 0.06);
  }
  private wasP = 0;
  get on(): boolean { return !!this.g; }
  mute(key: number, on: boolean): void { if (on) this.dead.add(key); else this.dead.delete(key); }

  private pipe(kind: string, midi: number, vel: number, t: number, atk: number, rel: number, chiff: number, det: number[]): Note {
    const g = this.g!, c = g.ctx, f = midiToFreq(midi), e = c.createGain(); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(vel, t + atk); e.connect(g.wind);
    const o = det.map((d) => { const q = c.createOscillator(); q.setPeriodicWave(g.waves[kind]); q.frequency.value = f; q.detune.value = d; g.sag.connect(q.detune); g.vib.connect(q.detune); q.connect(e); q.start(t); return q; });
    if (chiff > 0) noise(c, filter(c, envGain(c, g.wind, t, 0.006, chiff, 0.055), 'bandpass', Math.min(5200, f * 2.6), 1.6), t, 0.07); // the pipe catches its breath
    return { g: e, o, rel };
  }
  /** a pin has lifted a key: all drawn stops of that key speak */
  lift(pin: Pin, d: Drum, stops: Stops, ago = 0, dt = 0): void {
    const g = this.g; if (!g) return; const c = g.ctx, t = c.currentTime + Math.max(0, dt - ago), out: Note[] = [], strong = pin.s % d.bar === 0; this.drop(pin);
    if (pin.k === 0) { if (stops.drum) this.beat(strong, t); return; }
    if (this.dead.has(pin.k)) { noise(c, filter(c, envGain(c, g.struck, t, 0.02, 0.05, 0.12), 'bandpass', 700, 0.8), t, 0.15); return; }
    if (pin.k < MEL0) {
      const h = d.chords[pin.k - 1], low = pin.l >= 1.6; if (low && stops.bass) out.push(this.pipe('bass', h.bass, 0.15, t, 0.03, 0.09, 0.05, [0])); const v = (low && stops.bass ? 0.026 : 0.045) * (stops.viola ? 1.15 : 1);
      if (!low || pin.l > 2.5 || !stops.bass) for (const m of h.tones) out.push(this.pipe('chord', m, v, t, low ? 0.07 : 0.022, 0.08, 0.008, [0]));
    } else {
      const m = d.comb[pin.k - MEL0], v = strong ? 1.1 : 1, hi = m > 79 ? 0.82 : 1;
      if (stops.flute) out.push(this.pipe('flute', m, 0.12 * v * hi, t, 0.022, 0.07, 0.05, [2, -5]));
      if (stops.viola) out.push(this.pipe('viola', m, 0.056 * v * hi, t, 0.04, 0.09, 0, [-8, 7]));
      if (stops.piccolo) out.push(this.pipe('piccolo', m + 12, 0.042 * hi, t, 0.012, 0.05, 0.02, [3]));
      if (stops.bells) this.bell(m > 78 ? m : m + 12, 0.07, t);
    }
    if (out.length) this.notes.set(pin, out);
  }
  drop(pin: Pin): void {
    const n = this.notes.get(pin), g = this.g; if (!n || !g) return; this.notes.delete(pin); const t = g.ctx.currentTime;
    for (const q of n) { q.g.gain.cancelScheduledValues(t); q.g.gain.setTargetAtTime(0, t + 0.012, q.rel / 2.5); q.o.forEach((o, i) => { o.stop(t + q.rel * 2.6 + 0.05); if (!i) o.onended = () => { q.g.disconnect(); for (const w of q.o) { g.sag.disconnect(w.detune); g.vib.disconnect(w.detune); } }; }); }
  }
  bell(m: number, v: number, t = this.now): void { const g = this.g; if (!g) return; const c = g.ctx, f = midiToFreq(m), D = Math.max(0.5, Math.min(1.5, 900 / f)); osc(c, envGain(c, g.struck, t, 0.002, v, D), 'sine', f, t, D); osc(c, envGain(c, g.struck, t, 0.002, v * 0.32, D * 0.35), 'sine', f * 2.76, t, D * 0.4); osc(c, envGain(c, g.struck, t, 0.001, v * 0.12, 0.07), 'sine', Math.min(9000, f * 5.4), t, 0.08); }
  private beat(strong: boolean, t: number): void {
    const g = this.g!, c = g.ctx; if (strong) { osc(c, envGain(c, g.struck, t, 0.003, 0.3, 0.16), 'sine', 170, t, 0.2, 74, 0.1); osc(c, envGain(c, g.struck, t, 0.002, 0.07, 0.07), 'triangle', 310, t, 0.09, 200, 0.06); noise(c, filter(c, envGain(c, g.struck, t, 0.001, 0.09, 0.05), 'bandpass', 900, 0.7), t, 0.06); }
    else { const e = c.createGain(); e.connect(g.struck); grains(e, t, 0.05, 5, 0.1, [0.01, 0.04]); noise(c, filter(c, e, 'bandpass', 5600, 1.4), t, 0.1); noise(c, filter(c, envGain(c, g.struck, t, 0.001, 0.05, 0.03), 'bandpass', 1500, 1), t, 0.04); }
  }
  private get now(): number { return (this.g?.ctx.currentTime ?? 0) + 0.004; }
  /** wood on brass: a pin is set, pulled, or passes under a key */
  tick(v = 1, p = 1): void { const g = this.g; if (!g) return; const c = g.ctx, t = this.now; noise(c, filter(c, envGain(c, g.struck, t, 0.001, 0.07 * v, 0.018), 'bandpass', 2300 * p, 1.6), t, 0.03); osc(c, envGain(c, g.struck, t, 0.001, 0.035 * v, 0.03), 'triangle', 620 * p, t, 0.04, 420 * p, 0.03); }
  /** one pipe tried with a finger, on wind of its own */
  toot(key: number, d: Drum): void {
    const g = this.g; if (!g) return; const c = g.ctx, t = this.now; if (key === 0) { this.beat(true, t); return; }
    const ms = key < MEL0 ? [d.chords[key - 1].bass + 12, ...d.chords[key - 1].tones] : [d.comb[key - MEL0]]; for (const m of ms) { const f = midiToFreq(m), e = c.createGain(), v = ms.length > 1 ? 0.045 : 0.12; e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(v, t + 0.025); e.gain.setValueAtTime(v, t + 0.16); e.gain.setTargetAtTime(0, t + 0.16, 0.07); e.connect(g.struck); for (const dd of [2, -5]) { const o = c.createOscillator(); o.setPeriodicWave(g.waves.flute); o.frequency.value = f; o.detune.value = dd; o.connect(e); o.start(t); o.stop(t + 0.6); } }
  }
  /** somebody hums with closed lips */
  hum(m: number, len: number, delay = 0, low = false): void {
    const g = this.g; if (!g) return; const c = g.ctx, t = this.now + delay, f = midiToFreq(low ? m - 12 : m), e = c.createGain(), l = filter(c, e, 'lowpass', 900, 0.8); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(0.17, t + 0.09); e.gain.setValueAtTime(0.15, t + len * 0.8); e.gain.setTargetAtTime(0, t + len * 0.8, 0.06); e.connect(g.struck);
    const v = c.createOscillator(), vg = c.createGain(); v.frequency.value = 5.6; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(16, t + 0.35); v.connect(vg); v.start(t); v.stop(t + len + 0.5); for (const [ty, a] of [['triangle', 1], ['sawtooth', 0.16]] as const) { const o = c.createOscillator(), q = c.createGain(); q.gain.value = a; o.type = ty; o.frequency.setValueAtTime(f * 0.96, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.09); vg.connect(o.detune); o.connect(q).connect(l); o.start(t); o.stop(t + len + 0.5); }
  }
  coin(v = 1): void { const g = this.g; if (!g) return; const c = g.ctx, t = this.now, p = 1 + Math.random() * 0.2; for (const [f, a, d] of [[2350, 0.05, 0.22], [3710, 0.032, 0.16], [5230, 0.014, 0.1]]) osc(c, envGain(c, g.struck, t, 0.001, a * v, d), 'sine', f * p, t, d + 0.02); }
  /** soft, all at once; the graph goes with the scene */
  silence(): void { for (const p of [...this.notes.keys()]) this.drop(p); }
  close(): void { const g = this.g; if (!g || this.fixed) return; this.silence(); this.g = null; const t = g.ctx.currentTime; g.bus.gain.setTargetAtTime(0, t, 0.06); window.setTimeout(() => { try { g.bus.disconnect(); g.sag.stop(); } catch { /* the context is gone */ } }, 700); }
  get pressure(): number { return this.p; }
}
