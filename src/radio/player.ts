import { audio } from '../core/audio';
import { debug } from '../core/debug';
import { store } from '../core/save';
import { shuffled } from './names';
import { builtinTracks, canRender, ensureSong, isBuiltinId, startLive, type BuiltinTrack } from './builtin';
import { addFiles, idbAvailable, isQuotaError, listTracks, removeTrack, saveOrder, type AddResult, type Track } from './store';
import { tt } from './strings';

/** A song on the radio: one of the player's own (IndexedDB) or a built-in melody (rendered on the phone). */
export type RadioTrack = Track | BuiltinTrack;
export const isBuiltin = (t: RadioTrack | null | undefined): t is BuiltinTrack => !!t && 'builtin' in t && t.builtin === true;

/** Which built-in songs the player hid from the playlist (device-local, like the songs themselves). */
const HIDDEN_KEY = 'cozy-ny-radio-hidden';
/** A built-in song that is still rendering after this long plays live instead (slow phone). */
const LIVE_AFTER_MS = 4000;
/** The live mix is not normalised like the WAV renders (raw RMS ≈ 0.11 vs the 0.1 target): match their loudness. */
const LIVE_GAIN = 0.88;

function readHidden(): Set<string> {
  try { const v = JSON.parse(localStorage.getItem(HIDDEN_KEY) ?? '[]'); return new Set(Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []); } catch { return new Set(); }
}

/**
 * THE RADIO — one playlist of the built-in melodies («Новогодние мелодии», ./builtin.ts) and the player's own songs
 * («Мои песни», stored on the phone, see ./store.ts). Shuffle / next / prev run across both sections.
 *
 * Built-in songs are rendered to a WAV on the phone the first time they're needed (cached afterwards). While a song
 * renders the record shows «Настраиваю…» and the element is unlocked with a short silence inside the tap; the song
 * starts by itself when ready. On a phone too slow to render within LIVE_AFTER_MS the song plays live from its own
 * small AudioContext instead (also unlocked inside the tap), and the render finishes in the background for next time.
 *
 * One HTMLAudioElement for everything (not WebAudio buffers): it streams long files without decoding them into
 * memory, keeps playing while the app is in the background where iOS allows it, and drives the lock-screen
 * controls (Media Session). Every song is turned into an object URL only while it is the current one.
 *
 * iOS rules this is built around:
 *  - The first play() must happen synchronously inside a tap. All song Blobs are loaded at launch, so play(),
 *    next() and tapping a song never wait for IndexedDB → they are gesture-safe. Once the element played from a
 *    tap, WebKit lets it change songs by itself (auto-advance on 'ended', lock-screen next).
 *  - If the radio was on when the app was closed, it comes back on the first tap after launch (capture listener
 *    on window, same events the AudioEngine uses for its own unlock).
 *  - element.volume is read-only on iPhone (always 1): `volumeSupported` tells the UI to show a hint instead.
 *  - We do NOT pause when the app is hidden: music keeps playing in the background like any music app, if iOS
 *    lets it. If iOS pauses us while hidden, the radio stays "on" and resumes when the app is back.
 *
 * While the radio plays, the built-in synthesized music yields (audio.setMusicYield) — SFX keep playing.
 */

export type RadioEvent = 'tracks' | 'state' | 'track' | 'message';
type Listener = (ev: RadioEvent) => void;

/** 0.1 s of silence — "unlocks" the element inside a tap when the songs haven't loaded yet. */
const SILENCE = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBAAAAABAAEAESsAACJWAAACABAAZGF0YQQAAAAAAAAA';

class RadioPlayer {
  /** The player's own songs, in their order. */
  mine: Track[] = [];
  /** Every built-in song (hidden ones too), in catalog order. */
  readonly builtins: BuiltinTrack[] = builtinTracks;
  private hidden = readHidden();
  loaded = false;
  ready: Promise<void> = Promise.resolve();
  /** Last transient message for the UI (already translated), with a serial so scenes can show each once. */
  message = { text: '', n: 0 };
  readonly volumeSupported: boolean;

  private el: HTMLAudioElement | null = null;
  private url: string | null = null;
  private urlId: string | null = null;
  private curId: string | null = null;
  private queue: string[] = [];
  private history: string[] = [];
  private errorsInRow = 0;
  /** When we last switched songs / called play(): media events right after that are ours, not the system's. */
  private swapAt = -1e9;
  private resumedAt = -1e9;
  private unlocked = false;
  private listeners = new Set<Listener>();
  private volTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingVol: number | null = null;
  /** The next 'pause' event is ours (pause button, reset), not the system's. */
  private expectPause = false;
  /** Built-in song being rendered for playback (shows «Настраиваю…»); bumping prepToken abandons the wait. */
  private preparingId: string | null = null;
  private prepToken = 0;
  /** Live fallback: own AudioContext (created inside a tap), the song playing on it, where a paused one stopped. */
  private liveCtx: AudioContext | null = null;
  private liveOut: GainNode | null = null;
  private live: { id: string; song: import('../audio/songs/render').LiveSong } | null = null;
  private liveResume: { id: string; pos: number } | null = null;

  constructor() {
    this.volumeSupported = false;
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return;
    const el = new Audio();
    el.preload = 'auto';
    el.setAttribute('playsinline', '');
    el.muted = debug.mute;
    // iPhone: volume is fixed at 1 and the assignment is silently ignored
    el.volume = 0.5;
    this.volumeSupported = Math.abs(el.volume - 0.5) < 0.01;
    el.volume = this.volumeSupported ? store.get().radio.volume : 1;
    this.el = el;

    el.addEventListener('ended', () => { if (this.on && !el.src.startsWith('data:')) this.next(true); });
    el.addEventListener('playing', () => { this.errorsInRow = 0; this.sync(); });
    el.addEventListener('play', () => this.sync());
    el.addEventListener('pause', () => {
      // a pause we didn't ask for: end of song (handled by 'ended'), a song switch, or the system (call, Siri,
      // headphones out, lock-screen pause). While hidden keep "on" so it resumes when the app comes back.
      const ours = this.expectPause || performance.now() - this.swapAt < 1500;
      if (!el.ended && !ours && this.on && document.visibilityState === 'visible') this.setOn(false);
      this.expectPause = false;
      this.sync();
    });
    el.addEventListener('error', () => this.onError());

    // Comes back on the first tap after launch (and after an interruption).
    const kick = () => {
      if (!this.on || !el.paused || this.live || this.preparingId || (this.loaded && !this.tracks.length)) return;
      this.resumedAt = performance.now();
      this.play();
    };
    for (const ev of ['pointerdown', 'touchend', 'click']) window.addEventListener(ev, kick, { capture: true });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && this.on && this.tracks.length && el.paused && !this.live && !this.preparingId) this.play();
    });
    // save reset ("Начать заново") / import → follow the saved on/off
    store.onChange((s) => {
      if (!s.radio.on && !el.paused) { this.expectPause = true; el.pause(); }
      if (!s.radio.on) { this.stopLive(true); this.cancelPrepare(); }
      this.yieldMusic();
    });
    this.wireMediaSession();
    this.ready = this.load();
  }

  // ---------------------------------------------------------------- state
  get on(): boolean { return store.get().radio.on; }
  get shuffle(): boolean { return store.get().radio.shuffle; }
  get volume(): number { return this.pendingVol ?? store.get().radio.volume; }
  get playing(): boolean { return (!!this.el && !this.el.paused && this.urlId !== null) || (!!this.live && !this.live.song.ended); }
  /** A built-in song is being prepared (rendered) to play: the UI shows «Настраиваю…». */
  get preparing(): boolean { return this.preparingId !== null; }
  /** The current song plays live (slow-phone fallback), not from a rendered file. */
  get isLive(): boolean { return !!this.live; }
  /** The playlist: visible built-in songs, then the player's own. */
  get tracks(): RadioTrack[] {
    const vis = this.builtins.filter((b) => !this.hidden.has(b.songId));
    return vis.length ? [...vis, ...this.mine] : this.mine;
  }
  get current(): RadioTrack | null {
    const all = this.tracks;
    return all.find((t) => t.id === this.curId) ?? all[0] ?? null;
  }
  isHidden(t: BuiltinTrack): boolean { return this.hidden.has(t.songId); }
  /** 0..1 progress of the current song (for the dial pointer). */
  get progress(): number {
    if (this.live) return Math.min(1, this.live.song.position / this.live.song.duration);
    const el = this.el;
    if (!el || !Number.isFinite(el.duration) || el.duration <= 0) return 0;
    return Math.min(1, el.currentTime / el.duration);
  }
  /** For tests / debugging. */
  get element(): HTMLAudioElement | null { return this.el; }

  subscribe(l: Listener): () => void { this.listeners.add(l); return () => this.listeners.delete(l); }
  private emit(ev: RadioEvent) { this.listeners.forEach((l) => { try { l(ev); } catch (e) { console.warn('[radio] listener', e); } }); }
  private say(key: string) { this.message = { text: tt(key), n: this.message.n + 1 }; this.emit('message'); }

  private async load(): Promise<void> {
    if (!idbAvailable()) { this.loaded = true; return; }
    try {
      this.mine = await listTracks();
    } catch (e) {
      console.warn('[radio] could not read songs', e);
      this.mine = [];
    }
    this.loaded = true;
    this.afterLoad();
  }

  private afterLoad() {
    const saved = store.get().radio.current;
    this.curId = this.tracks.some((t) => t.id === saved) ? saved : this.tracks[0]?.id ?? null;
    if (!this.tracks.length && this.on) this.setOn(false);
    const cur = this.current;
    if (cur && !isBuiltin(cur)) this.load_(cur); // ready to play() synchronously in the first tap
    else if (cur) {
      // a built-in: its render is probably cached → load it so the first tap after launch can play() at once.
      // Only a radio that was left ON renders a missing song in the background right away.
      const bt = cur;
      const go = () => ensureSong(bt, true).then(() => {
        if (this.current === bt && this.urlId === null && !this.preparingId && !this.live) { this.load_(bt); this.emit('track'); }
        if (this.on && this.unlocked && this.el?.paused && this.current === bt && !this.live && !this.preparingId) this.play();
      }, () => {});
      void (this.on ? go() : this.cachedOnly(bt).then((hit) => { if (hit) void go(); }));
    }
    this.yieldMusic();
    this.emit('tracks');
    // a tap that came before the songs were loaded "unlocked" the element with silence → start for real now
    if (this.on && this.unlocked && this.el?.paused) this.play();
  }

  private setOn(on: boolean) {
    if (store.get().radio.on !== on) store.update((s) => { s.radio.on = on; });
    this.yieldMusic();
  }

  /** Is this built-in song's render already in the cache? (Cheap: loads the song data chunk + one IDB read.) */
  private async cachedOnly(t: BuiltinTrack): Promise<boolean> {
    if (t.blob) return true;
    try {
      const { loadLibrary } = await import('./builtin');
      const { getSong } = await import('./songcache');
      const lib = await loadLibrary();
      return !!(await getSong(t.songId, lib.songVersion(t.songId)));
    } catch { return false; }
  }

  /** The radio screen opened: get the current built-in song ready, the player is probably about to press ▶. */
  warm(): void {
    const t = this.current;
    if (isBuiltin(t) && !t.blob && canRender()) void ensureSong(t).then(() => {
      if (this.current === t && this.urlId === null && !this.preparingId && !this.live) { this.load_(t); this.emit('track'); }
    }, () => {});
  }

  private yieldMusic() {
    audio.setMusicYield(this.on && this.tracks.length > 0);
  }

  private sync() {
    this.yieldMusic();
    const ms = typeof navigator !== 'undefined' ? navigator.mediaSession : undefined;
    if (ms) ms.playbackState = this.playing ? 'playing' : this.urlId || this.live ? 'paused' : 'none';
    this.emit('state');
  }

  /** Make `t` the element's source (no play). A built-in song that isn't rendered yet only becomes current. */
  private load_(t: RadioTrack) {
    const el = this.el;
    if (!el) return;
    if (this.urlId === t.id) return;
    if (!t.blob) { this.select(t); return; }
    this.swapAt = performance.now();
    if (this.url) URL.revokeObjectURL(this.url);
    this.url = URL.createObjectURL(t.blob);
    this.urlId = t.id;
    el.src = this.url;
    if (this.curId !== t.id || store.get().radio.current !== t.id) {
      this.curId = t.id;
      store.update((s) => { s.radio.current = t.id; });
    }
    this.metadata(t);
    this.emit('track');
  }

  /** Make `t` the current song without giving the element a source yet. */
  private select(t: RadioTrack) {
    if (this.curId !== t.id || store.get().radio.current !== t.id) {
      this.curId = t.id;
      store.update((s) => { s.radio.current = t.id; });
    }
    this.metadata(t);
    this.emit('track');
  }

  /** Silence the element (keeps it unlocked: the play() inside this tap counts for the song that follows). */
  private silence(withPlay: boolean) {
    const el = this.el;
    if (!el) return;
    this.swapAt = performance.now();
    if (this.url) URL.revokeObjectURL(this.url);
    this.url = null;
    this.urlId = null;
    el.src = SILENCE;
    if (withPlay) void el.play().catch(() => {});
  }

  // ---------------------------------------------------------------- built-in songs: render wait + live fallback
  /** Start a built-in song that isn't rendered yet (inside a tap, or auto-advance on an unlocked element). */
  private playWhenReady(t: BuiltinTrack) {
    this.stopLive(false);
    this.unlocked = true;
    this.silence(true);
    this.unlockLive();
    this.select(t);
    const token = ++this.prepToken;
    const resumeAt = this.liveResume?.id === t.id ? this.liveResume.pos : 0;
    this.liveResume = null;
    if (!canRender()) { this.goLive(t, resumeAt, token); return; }
    this.preparingId = t.id;
    this.sync();
    ensureSong(t).then(() => {
      if (token !== this.prepToken) return;
      this.preparingId = null;
      if (this.live) return; // already playing live: let it finish, the WAV is cached for next time
      this.load_(t);
      if (resumeAt > 0 && this.el) this.el.currentTime = resumeAt;
      if (this.on) this.startElement(); else this.sync();
    }, () => {
      if (token !== this.prepToken) return;
      if (!this.live) this.goLive(t, resumeAt, token);
    });
    setTimeout(() => {
      if (token === this.prepToken && this.preparingId === t.id && this.on && !this.live) this.goLive(t, resumeAt, token);
    }, LIVE_AFTER_MS);
  }

  private cancelPrepare() {
    if (this.preparingId === null) return;
    this.prepToken++;
    this.preparingId = null;
    this.sync();
  }

  /** Create / resume the live-fallback context. Called inside taps so iOS lets it make sound later. */
  private unlockLive() {
    if (typeof window === 'undefined') return;
    try {
      if (!this.liveCtx || this.liveCtx.state === 'closed') {
        const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctx) return;
        this.liveCtx = new Ctx({ latencyHint: 'playback' });
        this.liveOut = this.liveCtx.createGain();
        this.liveOut.connect(this.liveCtx.destination);
        this.applyLiveVolume();
      }
      if (this.liveCtx.state !== 'running') void this.liveCtx.resume().catch(() => {});
    } catch (e) {
      console.warn('[radio] no live audio', e);
    }
  }

  private applyLiveVolume() {
    if (!this.liveOut || !this.liveCtx) return;
    const v = debug.mute ? 0 : (this.volumeSupported ? this.volume : 1) * LIVE_GAIN;
    this.liveOut.gain.setTargetAtTime(v, this.liveCtx.currentTime, 0.05);
  }

  private goLive(t: BuiltinTrack, from: number, token: number) {
    const ctx = this.liveCtx, out = this.liveOut;
    this.preparingId = null;
    if (!ctx || !out) { this.say('renderFail'); this.setOn(false); this.sync(); return; }
    if (ctx.state !== 'running') void ctx.resume().catch(() => {});
    void startLive(t, ctx, out, from, () => {
      if (this.live?.id !== t.id) return;
      this.live = null;
      this.sync();
      if (this.on) this.next(true);
    }).then((song) => {
      if (token !== this.prepToken || !this.on) { song.stop(); this.sync(); return; }
      this.live = { id: t.id, song };
      if (import.meta.env?.DEV) console.info('[radio] playing live:', t.songId);
      this.sync();
      this.prefetchNext();
    }, (e) => {
      console.warn('[radio] live playback failed', e);
      if (token !== this.prepToken) return;
      this.say('renderFail');
      this.setOn(false);
      this.sync();
    });
  }

  /** Stop the live song (keep = remember where, so ▶ continues it). */
  private stopLive(keep: boolean) {
    const l = this.live;
    if (!l) return;
    this.live = null;
    this.liveResume = keep && l.song.position < l.song.duration - 1 ? { id: l.id, pos: l.song.position } : null;
    l.song.stop();
  }

  /** Render the song that will come after the current one, in the background. */
  private prefetchNext() {
    if (!canRender()) return;
    const n = this.tracks.length;
    const cur = this.current;
    if (!cur || n < 2) return;
    let t: RadioTrack | undefined;
    if (this.shuffle) {
      if (!this.queue.length) this.queue = shuffled(this.tracks.map((x) => x.id), cur.id);
      t = this.tracks.find((x) => x.id === this.queue.find((q) => q !== cur.id));
    } else t = this.tracks[(this.tracks.indexOf(cur) + 1) % n];
    if (isBuiltin(t) && !t.blob) void ensureSong(t, true).catch(() => {});
  }

  /** play() on the element (its source is the current song). */
  private startElement() {
    const el = this.el;
    if (!el) return;
    this.swapAt = performance.now();
    const p = el.play();
    this.unlocked = true;
    if (p) p.catch((e: DOMException) => {
      // NotAllowed = no user gesture yet: stays "on", the next tap starts it. Abort = the song changed meanwhile.
      if (e?.name !== 'NotAllowedError' && e?.name !== 'AbortError') console.warn('[radio] play', e);
      this.sync();
    });
    this.sync();
    this.prefetchNext();
  }

  private unload() {
    const el = this.el;
    if (!el) return;
    this.expectPause = true;
    el.pause();
    el.removeAttribute('src');
    el.load();
    if (this.url) URL.revokeObjectURL(this.url);
    this.url = null;
    this.urlId = null;
  }

  // ---------------------------------------------------------------- controls (all gesture-safe: synchronous)
  play(): void {
    const el = this.el;
    if (!el) return;
    const saved = store.get().radio.current;
    const t = !this.loaded && saved && !isBuiltinId(saved) ? null : this.current;
    if (!t) {
      if (!this.loaded) {
        if (saved) this.setOn(true);
        // songs still loading: unlock the element inside this tap, start for real when they're in
        this.unlocked = true;
        el.src = SILENCE;
        void el.play().catch(() => {});
      }
      return;
    }
    this.setOn(true);
    if (isBuiltin(t) && !t.blob) {
      if (this.preparingId === t.id || this.live?.id === t.id) { this.unlockLive(); this.sync(); return; }
      this.playWhenReady(t);
      return;
    }
    this.stopLive(false);
    if (this.liveResume?.id === t.id && this.urlId !== t.id) { this.load_(t); el.currentTime = this.liveResume.pos; }
    this.liveResume = null;
    this.load_(t);
    this.startElement();
  }

  pause(): void {
    if (!this.el) return;
    this.setOn(false);
    this.expectPause = true;
    this.el.pause();
    this.stopLive(true);
    this.cancelPrepare();
    this.sync();
  }

  /** Play/pause button. A tap that just resumed the radio (first tap after launch) doesn't also pause it. */
  toggle(): void {
    if (this.playing && performance.now() - this.resumedAt > 700) this.pause();
    else this.play();
  }

  playId(id: string): void {
    const t = this.tracks.find((x) => x.id === id) ?? this.builtins.find((x) => x.id === id);
    if (!t) return;
    if (this.curId && this.curId !== id) this.history.push(this.curId);
    this.queue = this.queue.filter((q) => q !== id);
    this.go(t);
  }

  next(auto = false): void {
    const n = this.tracks.length;
    if (!n) return;
    const cur = this.current;
    let target: RadioTrack | undefined;
    if (this.shuffle && n > 1) {
      while (!target) {
        if (!this.queue.length) this.queue = shuffled(this.tracks.map((t) => t.id), cur?.id);
        const id = this.queue.shift()!;
        if (id !== cur?.id) target = this.tracks.find((t) => t.id === id);
      }
    } else {
      const i = cur ? this.tracks.indexOf(cur) : -1;
      target = this.tracks[(i + 1) % n]; // repeat-all
    }
    if (cur) { this.history.push(cur.id); if (this.history.length > 100) this.history.shift(); }
    this.go(target!, auto);
  }

  prev(): void {
    const el = this.el;
    const n = this.tracks.length;
    if (!el || !n) return;
    if (this.live && this.live.song.position > 4) {
      const t = this.current;
      this.stopLive(false);
      if (isBuiltin(t)) { this.unlockLive(); this.goLive(t, 0, this.prepToken); }
      return;
    }
    if (el.currentTime > 4 && this.urlId) { el.currentTime = 0; if (!this.playing) this.play(); return; }
    let target: RadioTrack | undefined;
    while (!target && this.history.length) {
      const id = this.history.pop()!;
      target = this.tracks.find((t) => t.id === id && t.id !== this.curId);
    }
    if (!target) {
      const cur = this.current;
      const i = cur ? this.tracks.indexOf(cur) : 0;
      target = this.tracks[(i - 1 + n) % n];
    }
    this.go(target);
  }

  private go(t: RadioTrack, auto = false) {
    const el = this.el;
    if (!el) return;
    this.stopLive(false);
    this.liveResume = null;
    this.cancelPrepare();
    if (this.urlId === t.id) el.currentTime = 0;
    this.load_(t);
    // a skip always plays; auto-advance plays only if the radio is still on
    if (!auto || this.on) this.play();
    else this.sync();
  }

  setShuffle(on: boolean): void {
    store.update((s) => { s.radio.shuffle = on; });
    this.queue = [];
    this.emit('state');
  }

  setVolume(v: number): void {
    const vol = Math.min(1, Math.max(0, v));
    if (this.el && this.volumeSupported) this.el.volume = vol;
    // persist after the finger rests (not on every slider move)
    this.pendingVol = vol;
    this.applyLiveVolume();
    if (this.volTimer) clearTimeout(this.volTimer);
    this.volTimer = setTimeout(() => { this.pendingVol = null; store.update((s) => { s.radio.volume = vol; }); }, 400);
  }

  // ---------------------------------------------------------------- playlist editing
  async add(files: File[], onProgress?: (done: number, total: number) => void): Promise<AddResult> {
    await this.ready;
    let res: AddResult;
    try {
      res = await addFiles(files, this.mine, onProgress);
    } catch (e) {
      // the database itself failed to open / write (private mode, storage disabled, full)
      console.warn('[radio] add failed', e);
      res = { added: [], duplicates: 0, notAudio: 0, failed: files.length, quota: isQuotaError(e) };
    }
    if (res.added.length) {
      const first = !this.mine.length;
      this.mine.push(...res.added);
      this.queue = [];
      // the first own songs become the current one (unless something is playing / about to)
      if ((first && !this.playing && !this.preparingId) || !this.curId) this.load_(res.added[0]);
      this.yieldMusic();
      this.emit('tracks');
    }
    if (res.quota) this.say('quota');
    return res;
  }

  /** Remove one of the player's own songs (built-in songs can only be hidden). */
  async remove(id: string): Promise<void> {
    const i = this.mine.findIndex((t) => t.id === id);
    if (i < 0) return;
    this.leave(id);
    this.mine.splice(i, 1);
    this.history = this.history.filter((h) => h !== id);
    this.queue = this.queue.filter((q) => q !== id);
    this.yieldMusic();
    this.emit('tracks');
    this.sync();
    try { await removeTrack(id); } catch (e) { console.warn('[radio] remove', e); }
  }

  /** The song `id` is about to leave the playlist: if it is the current one, move on (or stop if it was the last). */
  private leave(id: string) {
    if (this.curId !== id && this.current?.id !== id) return;
    const all = this.tracks;
    const i = all.findIndex((t) => t.id === id);
    const wasPlaying = this.playing || this.preparingId !== null;
    const rest = all.filter((t) => t.id !== id);
    if (rest.length) {
      const nextT = all.slice(i + 1).find((t) => t.id !== id) ?? rest[0];
      if (wasPlaying) this.go(nextT); else { this.stopLive(false); this.cancelPrepare(); this.load_(nextT); }
    } else {
      this.stopLive(false);
      this.cancelPrepare();
      this.unload();
      this.curId = null;
      store.update((s) => { s.radio.current = null; });
      this.setOn(false);
    }
  }

  /** Hide / show a built-in song (it can't be deleted). */
  setHidden(t: BuiltinTrack, hide: boolean): void {
    if (this.hidden.has(t.songId) === hide) return;
    if (hide) this.leave(t.id);
    if (hide) this.hidden.add(t.songId); else this.hidden.delete(t.songId);
    try { localStorage.setItem(HIDDEN_KEY, JSON.stringify([...this.hidden])); } catch { /* private mode */ }
    this.queue = [];
    if (!hide && !this.curId) this.select(t);
    this.yieldMusic();
    this.emit('tracks');
    this.sync();
  }

  /** Move one of the player's own songs one place up (-1) or down (+1). */
  async move(id: string, dir: -1 | 1): Promise<void> {
    const i = this.mine.findIndex((t) => t.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= this.mine.length) return;
    [this.mine[i], this.mine[j]] = [this.mine[j], this.mine[i]];
    this.emit('tracks');
    try { await saveOrder(this.mine); } catch (e) { console.warn('[radio] reorder', e); }
  }

  // ---------------------------------------------------------------- errors
  private onError() {
    const el = this.el;
    if (!el || !this.urlId || !el.error) return;
    if (el.src.startsWith('data:')) return;
    console.warn('[radio] cannot play', this.current?.title, el.error?.code);
    this.errorsInRow++;
    if (this.errorsInRow >= this.tracks.length) {
      this.errorsInRow = 0;
      this.pause();
      this.say('allErr');
      return;
    }
    this.say('playErr');
    if (this.on) this.next(true);
  }

  // ---------------------------------------------------------------- lock screen / control center
  private wireMediaSession() {
    const ms = navigator.mediaSession;
    if (!ms) return;
    const set = (a: MediaSessionAction, fn: () => void) => { try { ms.setActionHandler(a, fn); } catch { /* unsupported action */ } };
    set('play', () => this.play());
    set('pause', () => this.pause());
    set('stop', () => this.pause());
    set('nexttrack', () => this.next());
    set('previoustrack', () => this.prev());
  }

  private metadata(t: RadioTrack) {
    const ms = navigator.mediaSession;
    if (!ms || typeof MediaMetadata === 'undefined') return;
    const icon = (f: string) => new URL(`icons/${f}`, document.baseURI).href;
    try {
      ms.metadata = new MediaMetadata({
        title: t.title,
        artist: t.artist || (isBuiltin(t) ? tt('artistDefault') : ''),
        album: tt('album'),
        artwork: [
          { src: icon('icon-512.png'), sizes: '512x512', type: 'image/png' },
          { src: icon('icon-192.png'), sizes: '192x192', type: 'image/png' },
        ],
      });
    } catch { /* old WebKit */ }
  }
}

export const radio = new RadioPlayer();
