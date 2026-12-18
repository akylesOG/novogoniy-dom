import { audio } from '../core/audio';
import { debug } from '../core/debug';
import { store } from '../core/save';
import { shuffled } from './names';
import { addFiles, idbAvailable, isQuotaError, listTracks, removeTrack, saveOrder, type AddResult, type Track } from './store';
import { tt } from './strings';

/**
 * THE RADIO — plays the player's own songs (stored on the phone, see ./store.ts) as a playlist.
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
  tracks: Track[] = [];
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

    el.addEventListener('ended', () => { if (this.on) this.next(true); });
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
      if (!this.on || !el.paused || (this.loaded && !this.tracks.length)) return;
      this.resumedAt = performance.now();
      this.play();
    };
    for (const ev of ['pointerdown', 'touchend', 'click']) window.addEventListener(ev, kick, { capture: true });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && this.on && this.tracks.length && el.paused) this.play();
    });
    // save reset ("Начать заново") / import → follow the saved on/off
    store.onChange((s) => {
      if (!s.radio.on && !el.paused) { this.expectPause = true; el.pause(); }
      this.yieldMusic();
    });
    this.wireMediaSession();
    this.ready = this.load();
  }

  // ---------------------------------------------------------------- state
  get on(): boolean { return store.get().radio.on; }
  get shuffle(): boolean { return store.get().radio.shuffle; }
  get volume(): number { return this.pendingVol ?? store.get().radio.volume; }
  get playing(): boolean { return !!this.el && !this.el.paused && this.urlId !== null; }
  get current(): Track | null {
    return this.tracks.find((t) => t.id === this.curId) ?? this.tracks[0] ?? null;
  }
  /** 0..1 progress of the current song (for the dial pointer). */
  get progress(): number {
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
      this.tracks = await listTracks();
    } catch (e) {
      console.warn('[radio] could not read songs', e);
      this.tracks = [];
    }
    this.loaded = true;
    const saved = store.get().radio.current;
    this.curId = this.tracks.some((t) => t.id === saved) ? saved : this.tracks[0]?.id ?? null;
    if (!this.tracks.length && this.on) this.setOn(false);
    const cur = this.current;
    if (cur) this.load_(cur); // ready to play() synchronously in the first tap
    this.yieldMusic();
    this.emit('tracks');
    // a tap that came before the songs were loaded "unlocked" the element with silence → start for real now
    if (this.on && this.unlocked && this.el?.paused) this.play();
  }

  private setOn(on: boolean) {
    if (store.get().radio.on !== on) store.update((s) => { s.radio.on = on; });
    this.yieldMusic();
  }

  private yieldMusic() {
    audio.setMusicYield(this.on && this.tracks.length > 0);
  }

  private sync() {
    this.yieldMusic();
    const ms = typeof navigator !== 'undefined' ? navigator.mediaSession : undefined;
    if (ms) ms.playbackState = this.playing ? 'playing' : this.urlId ? 'paused' : 'none';
    this.emit('state');
  }

  /** Make `t` the element's source (no play). */
  private load_(t: Track) {
    const el = this.el;
    if (!el) return;
    if (this.urlId === t.id) return;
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
    const t = this.current;
    if (!t) {
      if (!this.loaded) {
        // songs still loading: unlock the element inside this tap, start for real when they're in
        this.unlocked = true;
        el.src = SILENCE;
        void el.play().catch(() => {});
      }
      return;
    }
    this.load_(t);
    this.setOn(true);
    this.swapAt = performance.now();
    const p = el.play();
    this.unlocked = true;
    if (p) p.catch((e: DOMException) => {
      // NotAllowed = no user gesture yet: stays "on", the next tap starts it. Abort = the song changed meanwhile.
      if (e?.name !== 'NotAllowedError' && e?.name !== 'AbortError') console.warn('[radio] play', e);
      this.sync();
    });
    this.sync();
  }

  pause(): void {
    if (!this.el) return;
    this.setOn(false);
    this.expectPause = true;
    this.el.pause();
    this.sync();
  }

  /** Play/pause button. A tap that just resumed the radio (first tap after launch) doesn't also pause it. */
  toggle(): void {
    if (this.playing && performance.now() - this.resumedAt > 700) this.pause();
    else this.play();
  }

  playId(id: string): void {
    const t = this.tracks.find((x) => x.id === id);
    if (!t) return;
    if (this.curId && this.curId !== id) this.history.push(this.curId);
    this.queue = this.queue.filter((q) => q !== id);
    this.go(t);
  }

  next(auto = false): void {
    const n = this.tracks.length;
    if (!n) return;
    const cur = this.current;
    let target: Track | undefined;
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
    if (el.currentTime > 4 && this.urlId) { el.currentTime = 0; if (!this.playing) this.play(); return; }
    let target: Track | undefined;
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

  private go(t: Track, auto = false) {
    const el = this.el;
    if (!el) return;
    if (this.urlId === t.id) el.currentTime = 0;
    this.load_(t);
    // a skip always plays; auto-advance plays only if the radio is still on
    if (!auto || this.on) this.play();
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
    if (this.volTimer) clearTimeout(this.volTimer);
    this.volTimer = setTimeout(() => { this.pendingVol = null; store.update((s) => { s.radio.volume = vol; }); }, 400);
  }

  // ---------------------------------------------------------------- playlist editing
  async add(files: File[], onProgress?: (done: number, total: number) => void): Promise<AddResult> {
    await this.ready;
    let res: AddResult;
    try {
      res = await addFiles(files, this.tracks, onProgress);
    } catch (e) {
      // the database itself failed to open / write (private mode, storage disabled, full)
      console.warn('[radio] add failed', e);
      res = { added: [], duplicates: 0, notAudio: 0, failed: files.length, quota: isQuotaError(e) };
    }
    if (res.added.length) {
      const wasEmpty = !this.tracks.length;
      this.tracks.push(...res.added);
      this.queue = [];
      if (wasEmpty || !this.curId) { this.curId = res.added[0].id; this.load_(res.added[0]); }
      this.yieldMusic();
      this.emit('tracks');
    }
    if (res.quota) this.say('quota');
    return res;
  }

  async remove(id: string): Promise<void> {
    const i = this.tracks.findIndex((t) => t.id === id);
    if (i < 0) return;
    const wasCurrent = this.curId === id;
    const wasPlaying = this.playing;
    if (wasCurrent) {
      if (this.tracks.length > 1) {
        const nextT = this.tracks[(i + 1) % this.tracks.length];
        if (wasPlaying) this.go(nextT); else this.load_(nextT);
      } else {
        this.unload();
        this.curId = null;
        store.update((s) => { s.radio.current = null; });
        this.setOn(false);
      }
    }
    this.tracks.splice(i, 1);
    this.history = this.history.filter((h) => h !== id);
    this.queue = this.queue.filter((q) => q !== id);
    this.yieldMusic();
    this.emit('tracks');
    this.sync();
    try { await removeTrack(id); } catch (e) { console.warn('[radio] remove', e); }
  }

  /** Move a song one place up (-1) or down (+1). */
  async move(id: string, dir: -1 | 1): Promise<void> {
    const i = this.tracks.findIndex((t) => t.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= this.tracks.length) return;
    [this.tracks[i], this.tracks[j]] = [this.tracks[j], this.tracks[i]];
    this.emit('tracks');
    try { await saveOrder(this.tracks); } catch (e) { console.warn('[radio] reorder', e); }
  }

  // ---------------------------------------------------------------- errors
  private onError() {
    const el = this.el;
    if (!el || !this.urlId || !el.error) return;
    if (el.src.startsWith('data:')) return;
    console.warn('[radio] cannot play', this.current?.name, el.error?.code);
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

  private metadata(t: Track) {
    const ms = navigator.mediaSession;
    if (!ms || typeof MediaMetadata === 'undefined') return;
    const icon = (f: string) => new URL(`icons/${f}`, document.baseURI).href;
    try {
      ms.metadata = new MediaMetadata({
        title: t.title,
        artist: t.artist ?? '',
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
