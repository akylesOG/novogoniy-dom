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
  /** The radio (src/radio) is playing the player's own songs: built-in music stays silent, SFX keep playing. */
  private musicYield = false;
  private sfxOn = true;
  /** bus = per-playback gain (fades out on stop, so switching tracks crossfades instead of cutting). */
  private current: { track: MusicTrack; loopAt: number; idx: number; outs: GainNode[]; bus: GainNode | null } | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private unlocked = false;
  private wired = false;
  /** single-flight guard: visibilitychange + pageshow + focus + tap often fire together */
  private resuming: Promise<void> | null = null;
  /** true until the current context has actually reached 'running' once */
  private fresh = true;
  private flat = new WeakMap<MusicTrack, { ev: { v: number; at: number; midi: number; len: number; vel: number }[]; beats: number }>();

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
    // touchend / click are what WebKit counts as user activation; pointerdown is a cheap early try.
    const kick = () => void this.unlock(true);
    for (const ev of ['pointerdown', 'touchend', 'click']) window.addEventListener(ev, kick, { capture: true });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') void this.resume(false, true);
      else void this.ctx?.suspend().catch(() => {});
    });
    window.addEventListener('pageshow', () => void this.resume(false, true));
    window.addEventListener('focus', () => void this.resume(false, true));
  }

  private build() {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx({ latencyHint: 'interactive' });
    this.ctx = ctx;
    this.fresh = true;
    ctx.onstatechange = () => { if (ctx.state === 'running') this.fresh = false; };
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
    this.musicBus.gain.value = this.musicGain();
    this.musicBus.connect(this.master);
    // iOS: play a silent buffer inside the gesture to fully unlock
    const b = ctx.createBuffer(1, 1, 22050);
    const s = ctx.createBufferSource();
    s.buffer = b;
    s.connect(ctx.destination);
    s.start(0);
  }

  /** Must run inside a user gesture the first time. Safe to call repeatedly. */
  async unlock(gesture = true): Promise<void> {
    if (typeof window === 'undefined') return;
    if (!this.ctx) this.build();
    await this.resume(gesture);
    if (this.ctx?.state === 'running') {
      this.unlocked = true;
      // music requested before the context existed (or before it ran) starts now
      if (this.current && !this.timer) this.startTimer();
    }
  }

  /** Bring audio back after backgrounding. Rebuilds a dead context (iOS 26 PWA bug). */
  async resume(gesture = false, fromBackground = false): Promise<void> {
    const ctx = this.ctx;
    if (!ctx) return;
    if (gesture) {
      // Inside a gesture everything must happen synchronously (before any await) to count as
      // user activation: a dead context is replaced right now, a suspended one resumed right now.
      const st = ctx.state as string;
      if (st === 'closed' || st === 'interrupted') { this.rebuild(true); return; }
      if (st === 'suspended') void ctx.resume().catch(() => {});
    }
    if (this.resuming) return this.resuming;
    this.resuming = this.doResume(ctx, gesture, fromBackground).finally(() => { this.resuming = null; });
    return this.resuming;
  }

  private async doResume(ctx: AudioContext, gesture: boolean, fromBackground: boolean): Promise<void> {
    const state = ctx.state as string;
    if (state === 'running') {
      // iOS PWA "zombie" context: reports running after reopening but the clock is frozen → rebuild.
      if (fromBackground && !(await this.clockAdvances(ctx))) this.rebuild(gesture);
      return;
    }
    try {
      if (state === 'closed' || state === 'interrupted') throw new Error(state);
      await Promise.race([
        ctx.resume(),
        new Promise((_, rej) => setTimeout(() => rej(new Error('resume timeout')), 600)),
      ]);
      if ((ctx.state as string) !== 'running') throw new Error('still ' + ctx.state);
      if (fromBackground && !(await this.clockAdvances(ctx))) throw new Error('frozen clock');
    } catch {
      // A brand-new context that never ran just needs a gesture — rebuilding it again outside a
      // gesture would only churn contexts (iOS caps how many can exist). Wait for the next tap.
      if (!gesture && this.fresh && (ctx.state as string) === 'suspended') return;
      this.rebuild(gesture);
    }
  }

  private clockAdvances(ctx: AudioContext): Promise<boolean> {
    const t0 = ctx.currentTime;
    return new Promise((res) => setTimeout(() => res(ctx.currentTime > t0), 250));
  }

  private rebuild(gesture: boolean) {
    const playing = this.current?.track.id;
    this.stopMusic();
    const old = this.ctx;
    if (old) { old.onstatechange = null; void old.close().catch(() => {}); }
    this.ctx = null;
    this.build();
    const ctx = this.ctx!;
    if (gesture) void ctx.resume().catch(() => {});
    if (playing) this.playMusic(playing); // starts producing sound as soon as the ctx runs
  }

  get isUnlocked() { return this.unlocked; }
  get state(): string { return this.ctx?.state ?? 'none'; }

  // ---------- settings ----------
  /** True where the Audio Session API exists (Safari / iOS 17+). The Settings toggle should hide itself otherwise. */
  get supportsAudioSession(): boolean {
    return typeof navigator !== 'undefined' && 'audioSession' in navigator;
  }
  /**
   * OPT-IN ONLY (never enable by default): 'playback' makes iOS play our sound even when the
   * ring/silent switch is on silent, and is less likely to be cut when the PWA is backgrounded
   * briefly. Off = 'auto' (the system default, respects the silent switch).
   * Wire to a Settings toggle (strings: settings.ignoreMute / settings.ignoreMuteHint) and call once
   * on boot with the saved value.
   */
  setIgnoreMuteSwitch(on: boolean) {
    if (!this.supportsAudioSession) return;
    try {
      (navigator as unknown as { audioSession: { type: string } }).audioSession.type = on ? 'playback' : 'auto';
    } catch { /* older WebKit: read-only / unsupported */ }
  }
  setMusic(on: boolean) {
    this.musicOn = on;
    if (this.ctx) this.musicBus.gain.setTargetAtTime(this.musicGain(), this.ctx.currentTime, 0.1);
  }
  /** Called by the radio: true while it plays the player's songs → built-in music fades out (and back in after). */
  setMusicYield(on: boolean) {
    if (this.musicYield === on) return;
    this.musicYield = on;
    if (this.ctx) this.musicBus.gain.setTargetAtTime(this.musicGain(), this.ctx.currentTime, on ? 0.15 : 0.6);
  }
  get musicYielded() { return this.musicYield; }
  private musicGain() { return this.musicOn && !this.musicYield ? 0.55 : 0; }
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
    if (this.current?.track.id === id && this.timer) return;
    this.stopMusic();
    // loopAt 0 = start as soon as the context is running (remembered across unlock)
    this.current = { track, loopAt: 0, idx: 0, outs: [], bus: null };
    if (this.ctx) this.startTimer();
  }

  private startTimer() {
    if (this.timer) clearInterval(this.timer);
    this.timer = setInterval(() => this.schedule(), 200);
    this.schedule();
  }

  stopMusic() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    // Notes up to ~1 s ahead are already queued: fade them out softly instead of letting them
    // overlap the next track (or cutting them with a click).
    const bus = this.current?.bus;
    const ctx = this.ctx;
    if (bus && ctx && ctx.state !== 'closed') {
      try {
        bus.gain.cancelScheduledValues(ctx.currentTime);
        bus.gain.setValueAtTime(bus.gain.value, ctx.currentTime);
        bus.gain.setTargetAtTime(0, ctx.currentTime, 0.15);
      } catch { /* context going away */ }
      setTimeout(() => { try { bus.disconnect(); } catch { /* already gone */ } }, 1600);
    }
    this.current = null;
  }

  /** Track flattened to time-sorted note events (built once per track). */
  private flatten(track: MusicTrack) {
    let f = this.flat.get(track);
    if (!f) {
      const ev: { v: number; at: number; midi: number; len: number; vel: number }[] = [];
      let beats = 0;
      track.voices.forEach((voice, v) => {
        let at = 0;
        for (const [midi, len, vel] of voice.notes) {
          if (midi !== null) ev.push({ v, at, midi, len, vel: vel ?? 0.8 });
          at += len;
        }
        beats = Math.max(beats, at);
      });
      ev.sort((a, b) => a.at - b.at);
      f = { ev, beats };
      this.flat.set(track, f);
    }
    return f;
  }

  /**
   * Lookahead scheduler: every 200 ms queues only the notes due in the next ~1 s, so a long track
   * never creates hundreds of nodes in one frame (iPhone hitch) and a stop/rebuild drops little.
   */
  private schedule() {
    const ctx = this.ctx;
    const cur = this.current;
    if (!ctx || !cur || ctx.state !== 'running') return;
    if (cur.loopAt === 0) cur.loopAt = ctx.currentTime + 0.1;
    const { ev, beats } = this.flatten(cur.track);
    const beat = 60 / cur.track.bpm;
    const horizon = ctx.currentTime + 1;
    for (let guard = 0; guard < 4096; guard++) {
      if (cur.idx >= ev.length) {
        cur.loopAt += (beats + (cur.track.gapBeats ?? 4)) * beat;
        cur.idx = 0;
        cur.outs = [];
        if (cur.loopAt > horizon || ev.length === 0) return;
      }
      if (!cur.bus) {
        cur.bus = ctx.createGain();
        cur.bus.connect(this.musicBus);
      }
      if (cur.outs.length === 0) {
        const bus = cur.bus;
        cur.outs = cur.track.voices.map((v) => {
          const g = ctx.createGain();
          g.gain.value = v.volume ?? 1;
          g.connect(bus);
          return g;
        });
      }
      const e = ev[cur.idx];
      const at = cur.loopAt + e.at * beat;
      if (at > horizon) return;
      cur.idx++;
      if (at < ctx.currentTime - 0.05) continue; // timer was throttled: skip, don't burst
      const inst = this.instruments.get(cur.track.voices[e.v].instrument);
      inst?.(ctx, cur.outs[e.v], midiToFreq(e.midi), at, e.len * beat, e.vel);
    }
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
