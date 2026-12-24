import Phaser from 'phaser';
import { isAndroid, isIOS, lowEnd } from './device';

/**
 * Picture quality, so the game runs smoothly on weak phones too.
 *
 *   0 high — everything
 *   1 mid  — no full-screen colour filter and paper grain (each re-draws the whole screen every frame), 85 % resolution
 *   2 low  — also no vignette, half the snow, 65 % resolution
 *
 * «Авто» starts from a guess about the phone, then measures real frame rate and steps down only if that truly helps
 * (an iPhone in Low Power Mode is capped at 30 fps whatever we draw → the picture is put back). The result is remembered
 * on this device (localStorage, not in the save: another phone needs another answer). ?quality=0|1|2 forces a level.
 */
export type Level = 0 | 1 | 2;
export type QualityMode = 'auto' | 'high' | 'low';
const SCALE = [1, 0.85, 0.65] as const;
const KEY = 'cozy-ny-quality';
const SLOW = 47; // fps; below this the phone is struggling with a 60 fps game

interface Stored { mode: QualityMode; auto?: Level }
const read = (): Stored => { try { return { mode: 'auto', ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Stored>) }; } catch { return { mode: 'auto' }; } };
const write = (s: Stored): void => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode */ } };

/** Budget Android GPUs. CPU cores say nothing: most cheap phones have 8. */
function guess(): Level {
  if (isIOS || !isAndroid) return lowEnd ? 1 : 0;
  let gpu = '';
  try {
    const gl = document.createElement('canvas').getContext('webgl');
    const e = gl?.getExtension('WEBGL_debug_renderer_info');
    gpu = gl && e ? String(gl.getParameter(e.UNMASKED_RENDERER_WEBGL)) : '';
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch { /* unknown GPU */ }
  if (/Mali-(4|T|G3|G51|G52)|Adreno[^0-9]*(3|4|5)\d\d\b|PowerVR/i.test(gpu)) return 2;
  if (lowEnd || /Mali-G57|Adreno[^0-9]*6[01]\d\b/i.test(gpu)) return 1;
  return 0;
}

const forced = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('quality') : null;
const listeners = new Set<(l: Level) => void>();
const levelFor = (s: Stored): Level => (s.mode === 'high' ? 0 : s.mode === 'low' ? 2 : s.auto ?? guess());
let stored: Stored = typeof localStorage === 'undefined' ? { mode: 'high' } : read();
let level: Level = forced !== null && /^[012]$/.test(forced) ? (Number(forced) as Level) : typeof document === 'undefined' ? 0 : levelFor(stored);
let applyScale: (() => void) | undefined;
let restart: (() => void) | undefined;

function setLevel(l: Level): void {
  if (l === level) return;
  level = l;
  applyScale?.();
  listeners.forEach((f) => f(l));
}

export const quality = {
  get level(): Level { return level; },
  get mode(): QualityMode { return stored.mode; },
  setMode(mode: QualityMode): void { stored = { mode }; write(stored); setLevel(levelFor(stored)); restart?.(); },
  /** Runs now and on every change until the scene shuts down. */
  bind(scene: Phaser.Scene, f: (l: Level) => void): void {
    f(level); listeners.add(f);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => listeners.delete(f));
  },
};

/**
 * Lower drawing resolution without the game noticing: Phaser keeps thinking in 720 × H, only the real canvas buffer is
 * smaller, and viewport / scissor are scaled whenever the screen itself (not an off-screen texture) is the target.
 */
function installScale(game: Phaser.Game): void {
  const r = game.renderer as Phaser.Renderer.WebGL.WebGLRenderer;
  const gl = r.gl as WebGLRenderingContext | undefined;
  if (!gl) return;
  const canvas = game.canvas, P = HTMLCanvasElement.prototype;
  const real = { width: Object.getOwnPropertyDescriptor(P, 'width')!, height: Object.getOwnPropertyDescriptor(P, 'height')! };
  const logical = { width: canvas.width, height: canvas.height };
  let s = 1, screen = true;
  const vp = [0, 0, logical.width, logical.height], sc = [0, 0, logical.width, logical.height];
  const V = gl.viewport.bind(gl), S = gl.scissor.bind(gl), B = gl.bindFramebuffer.bind(gl);
  const put = (f: (x: number, y: number, w: number, h: number) => void, a: number[]) => {
    if (!screen || s === 1) { f(a[0], a[1], a[2], a[3]); return; }
    const x = Math.floor(a[0] * s), y = Math.floor(a[1] * s);
    f(x, y, Math.ceil((a[0] + a[2]) * s) - x, Math.ceil((a[1] + a[3]) * s) - y);
  };
  const keep = (to: number[], x: number, y: number, w: number, h: number) => { to[0] = x; to[1] = y; to[2] = w; to[3] = h; };
  gl.viewport = (x, y, w, h) => { keep(vp, x, y, w, h); put(V, vp); };
  gl.scissor = (x, y, w, h) => { keep(sc, x, y, w, h); put(S, sc); };
  gl.bindFramebuffer = (t, fb) => {
    B(t, fb);
    if (screen === !fb) return;
    screen = !fb;
    if (s !== 1) { put(V, vp); put(S, sc); } // Phaser skips the call when its own (logical) numbers are unchanged
  };
  for (const k of ['width', 'height'] as const) {
    Object.defineProperty(canvas, k, { configurable: true, get: () => logical[k], set: (v: number) => { logical[k] = v; real[k].set!.call(canvas, Math.round(v * s)); } });
    Object.defineProperty(gl, k === 'width' ? 'drawingBufferWidth' : 'drawingBufferHeight', { configurable: true, get: () => logical[k] });
  }
  applyScale = () => {
    if (s === SCALE[level]) return;
    s = SCALE[level];
    for (const k of ['width', 'height'] as const) real[k].set!.call(canvas, Math.round(logical[k] * s));
    put(V, vp); put(S, sc);
  };
  applyScale();
}

/** Watches real frame times. Every step down is a trial: kept only if it made the game at least 12 % faster. */
function installMonitor(game: Phaser.Game): void {
  if (forced !== null) return;
  let last = 0, skip = 2500, sum = 0, n = 0, base: { fps: number; from: Level } | null = null, done = false;
  const clear = (wait: number) => { skip = wait; sum = 0; n = 0; };
  restart = () => { done = false; base = null; clear(1500); };
  // loading a scene bakes its art: never judge the first seconds after a change of scene
  let scenes = '';
  game.events.on(Phaser.Core.Events.POST_RENDER, () => {
    const now = performance.now(), dt = now - last;
    last = now;
    if (done || stored.mode !== 'auto' || document.hidden || dt > 400) return;
    const cur = game.scene.getScenes(true).map((x) => x.sys.settings.key).join();
    if (cur !== scenes) { scenes = cur; if (base) { setLevel(base.from); base = null; } clear(2500); return; }
    if (skip > 0) { skip -= dt; return; }
    sum += dt; n++;
    if (sum < 3000) return;
    const fps = (n / sum) * 1000;
    clear(600);
    if (!base) {
      if (fps >= SLOW || level === 2) return;
      base = { fps, from: level };
      setLevel(fps < 32 ? 2 : ((level + 1) as Level));
    } else if (fps >= base.fps * 1.12) {
      stored = { ...stored, auto: level }; write(stored); base = null; // it helped: remember; may step down again
    } else if (level < 2) setLevel(2);
    else { setLevel(base.from); base = null; done = true; } // drawing less changes nothing (capped by the phone): full picture back
  });
}

export function installQuality(game: Phaser.Game): void {
  installScale(game);
  installMonitor(game);
}
