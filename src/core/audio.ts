/**
 * Tiny WebAudio engine, built for iPhone Safari / home-screen apps.
 *
 * iOS facts we design around:
 *  - Audio only starts after a user gesture → unlock() on first pointerdown (Boot wires this).
 *  - iOS 26 home-screen apps can lose audio after the app is backgrounded and reopened →
 *    on visibilitychange / pageshow / focus / next tap we resume(), and if the context is
 *    'interrupted' / 'closed' or refuses to resume, we throw it away and build a new one.
 *
 * Sound content (SFX recipes, instruments, melodies) is registered from src/audio/* — not here.
 */

export interface PlayOpts {
  volume?: number; // 0..1, default 1
  pitch?: number;  // playback-rate style multiplier, default 1
  pan?: number;    // -1..1
}

/** Synthesize one sound into `out` starting at ctx.currentTime. */
export type SfxFn = (ctx: AudioContext, out: AudioNode, opts: Required<Omit<PlayOpts, 'pan'>>) => void;

/** Play one note. freq in Hz, time/dur in seconds (AudioContext time), vel 0..1. */
export type InstrumentFn = (ctx: AudioContext, out: AudioNode, freq: number, time: number, dur: number, vel: number) => void;

/** A note: [midi note number or null for rest, length in beats, velocity 0..1 (default 0.8)]. */
export type Note = [number | null, number, number?];

export interface MusicTrack {
  id: string;
  bpm: number;
  voices: { instrument: string; notes: Note[]; volume?: number }[];
  /** Silence in beats between loops. */
  gapBeats?: number;
}

export const midiToFreq = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

class AudioEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfxBus!: GainNode;
  private musicBus!: GainNode;
  private sfx = new Map<string, SfxFn>();
  private instruments = new Map<string, InstrumentFn>();
  private tracks = new Map<string, MusicTrack>();
  private musicOn = true;
  private sfxOn = true;
  private current: { track: MusicTrack; nextLoopAt: number } | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private unlocked = false;
  private wired = false;

  // ---------- registration (from src/audio/*) ----------
  registerSfx(name: string, fn: SfxFn) { this.sfx.set(name, fn); }
  registerInstrument(name: string, fn: InstrumentFn) { this.instruments.set(name, fn); }
  registerTrack(track: MusicTrack) { this.tracks.set(track.id, track); }
  hasSfx(name: string) { return this.sfx.has(name); }
  sfxNames() { return [...this.sfx.keys()]; }
  trackIds() { return [...this.tracks.keys()]; }

  // ---------- lifecycle ----------
  /** Wire global listeners once. Call from Boot. */
  wire() {
    if (this.wired || typeof window === 'undefined') return;
    this.wired = true;
    const kick = () => void this.unlock();
    window.addEventListener('pointerdown', kick, { capture: true });
    window.addEventListener('touchend', kick, { capture: true });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') void this.resume();
      else void this.ctx?.suspend().catch(() => {});
    });
    window.addEventListener('pageshow', () => void this.resume());
    window.addEventListener('focus', () => void this.resume());
  }

  private build() {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx({ latencyHint: 'interactive' });
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.9;
    // gentle compressor so stacked sounds never clip
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    this.master.connect(comp).connect(ctx.destination);
    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = this.sfxOn ? 1 : 0;
    this.sfxBus.connect(this.master);
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = this.musicOn ? 0.55 : 0;
    this.musicBus.connect(this.master);
    // iOS: play a silent buffer inside the gesture to fully unlock
    const b = ctx.createBuffer(1, 1, 22050);
    const s = ctx.createBufferSource();
    s.buffer = b;
    s.connect(ctx.destination);
    s.start(0);
  }

  /** Must run inside a user gesture the first time. Safe to call repeatedly. */
  async unlock(): Promise<void> {
    if (typeof window === 'undefined') return;
    if (!this.ctx) this.build();
    await this.resume();
    this.unlocked = true;
  }

  /** Bring audio back after backgrounding. Rebuilds a dead context (iOS 26 PWA bug). */
  async resume(): Promise<void> {
    if (!this.ctx) return;
    const state = this.ctx.state as string;
    if (state === 'running') return;
    try {
      if (state === 'closed' || state === 'interrupted') throw new Error(state);
      await Promise.race([
        this.ctx.resume(),
        new Promise((_, rej) => setTimeout(() => rej(new Error('resume timeout')), 600)),
      ]);
      if ((this.ctx.state as string) !== 'running') throw new Error('still ' + this.ctx.state);
    } catch {
      this.rebuild();
    }
  }

  private rebuild() {
    const playing = this.current?.track.id;
    this.stopMusic();
    try { void this.ctx?.close(); } catch { /* ignore */ }
    this.ctx = null;
    this.build();
    void this.ctx!.resume().catch(() => {});
    if (playing) this.playMusic(playing);
  }

  get isUnlocked() { return this.unlocked; }
  get state(): string { return this.ctx?.state ?? 'none'; }

  // ---------- settings ----------
  setMusic(on: boolean) {
    this.musicOn = on;
    if (this.ctx) this.musicBus.gain.setTargetAtTime(on ? 0.55 : 0, this.ctx.currentTime, 0.1);
  }
  setSfx(on: boolean) {
    this.sfxOn = on;
    if (this.ctx) this.sfxBus.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, 0.05);
  }

  // ---------- playback ----------
  play(name: string, opts: PlayOpts = {}) {
    const ctx = this.ctx;
    if (!ctx || !this.sfxOn || ctx.state !== 'running') return;
    const fn = this.sfx.get(name);
    if (!fn) {
      if (import.meta.env?.DEV) console.warn('[audio] unknown sfx', name);
      return;
    }
    let out: AudioNode = this.sfxBus;
    if (opts.pan) {
      const p = ctx.createStereoPanner();
      p.pan.value = opts.pan;
      p.connect(this.sfxBus);
      out = p;
    }
    try {
      fn(ctx, out, { volume: opts.volume ?? 1, pitch: opts.pitch ?? 1 });
    } catch (e) {
      console.warn('[audio] sfx failed', name, e);
    }
  }

  playMusic(id: string) {
    const track = this.tracks.get(id);
    if (!track) return;
    if (this.current?.track.id === id) return;
    this.stopMusic();
    if (!this.ctx) {
      // remember intent; start after unlock
      this.current = { track, nextLoopAt: 0 };
      return;
    }
    this.current = { track, nextLoopAt: this.ctx.currentTime + 0.1 };
    this.timer = setInterval(() => this.schedule(), 200);
    this.schedule();
  }

  stopMusic() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.current = null;
  }

  /** Lookahead scheduler: queues the next loop of the track ~1.5 s before it is due. */
  private schedule() {
    const ctx = this.ctx;
    const cur = this.current;
    if (!ctx || !cur || ctx.state !== 'running') return;
    if (cur.nextLoopAt === 0) cur.nextLoopAt = ctx.currentTime + 0.1;
    if (cur.nextLoopAt - ctx.currentTime > 1.5) return;
    const beat = 60 / cur.track.bpm;
    let loopBeats = 0;
    for (const v of cur.track.voices) {
      const inst = this.instruments.get(v.instrument);
      let t = cur.nextLoopAt;
      let beats = 0;
      const voiceOut = ctx.createGain();
      voiceOut.gain.value = v.volume ?? 1;
      voiceOut.connect(this.musicBus);
      for (const [midi, len, vel] of v.notes) {
        if (midi !== null && inst) inst(ctx, voiceOut, midiToFreq(midi), t, len * beat, vel ?? 0.8);
        t += len * beat;
        beats += len;
      }
      loopBeats = Math.max(loopBeats, beats);
    }
    cur.nextLoopAt += (loopBeats + (cur.track.gapBeats ?? 4)) * beat;
  }
}

export const audio = new AudioEngine();

// Fallback blip so the game is never silent before src/audio/* registers real sounds.
audio.registerSfx('pop', (ctx, out, { volume, pitch }) => {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  const t = ctx.currentTime;
  o.type = 'sine';
  o.frequency.setValueAtTime(520 * pitch, t);
  o.frequency.exponentialRampToValueAtTime(880 * pitch, t + 0.08);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.3 * volume, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + 0.2);
});
