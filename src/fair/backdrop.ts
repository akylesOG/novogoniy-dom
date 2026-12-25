import Phaser from 'phaser';
import type { DayPhase } from '../core/clock';
import { ensureLookTextures, LOOK_TEX } from '../core/look';
import { quality } from '../core/quality';
import { FADE } from '../core/ui';
import { H, W } from '../core/style';
import { bough } from '../forest/trees';
import { firSteps, paintStar, type FirStamp } from './fir';
import { blob, bulbString, canvas, clamp, glow, lerp, mix, noise1, rgba, rng, rnd, sagging, soften, taper, warmLight, wash, type Bulb, type Ctx } from './paint';
import { fairPalette, type FairPalette } from './palette';
import { paintCrowd } from './people';
import { paintStall, type Goods } from './stalls';
import { paintLamp, paintSkyline, paintTownRow, type TownWindow } from './town';

/** Depth bands. Your own things: 0…999. */
export const FD = { sky: -1000, skyline: -900, town: -800, fir: -700, row: -600, ground: -500, light: -400, garland: 1200, front: 1500 } as const;
export interface FairLight { x: number; y: number; r: number; color?: number; power?: number }
export interface FairOpts {
  /** texture prefix; use your chore id */
  id: string;
  /** another seed = another corner of the fair */
  seed?: number;
  /** freeze a time of day (default: the clock) */
  time?: DayPhase;
  /** world width; > 720 when the camera scrolls sideways (parallax is automatic) */
  width?: number;
  /** y where the snow meets the far stalls (default H·0.64) */
  ground?: number;
  /** the great fir in the distance: x on the world, h in px. false = out of sight */
  fir?: { x?: number; h?: number; dress?: number; factor?: number } | false;
  skyline?: { cathedral?: number; tower?: number; chapels?: number[] } | false;
  /** merchants' houses behind the square */
  town?: boolean;
  /** far market row with its crowd; 0 = none, 1 = lively. `gaps` keep it out of the way */
  market?: number; gaps?: { x: number; w: number }[];
  /** trodden path: centre y for a world x */
  path?: (x: number) => number;
  /** sheets of ice in the snow, they mirror what stands above */
  ice?: { x: number; y: number; rx: number; ry: number }[];
  /** BAKED pools of light on the snow (and on whatever `paint` draws) */
  lights?: FairLight[];
  /** your own static art in world coordinates, lit by `lights`. Costs a full-height texture, so keep wide worlds to `stamp` */
  paint?: (c: Ctx, P: FairPalette) => void;
  /** runs of bulb garlands overhead, 0…2 (default 2) */
  garlands?: number;
  /** out-of-focus fir boughs in the top corners */
  frame?: boolean;
  snowfall?: number;
}
export interface Lit { x: number; y: number; set(k: number): void }
export interface StampOpts { depth?: number; factor?: number; twinkle?: Bulb[]; flip?: boolean; k?: number; frame?: [number, number, number, number] }
export interface Fair {
  id: string; P: FairPalette; width: number; ground: number; fir?: { x: number; base: number; h: number; factor: number; star: { x: number; y: number }; stamp: FirStamp; image: Phaser.GameObjects.Image };
  /** lit windows of the houses behind (town-layer coordinates; scroll factor `townFactor`) */
  windows: TownWindow[]; townFactor: number;
  /** bake a painter on its own texture and put it in the world: (x, y) = its foot. Freed on exit, asleep and awake with the rest */
  stamp(name: string, size: { w: number; h: number; base: number }, paint: (c: Ctx, P: FairPalette, x: number, y: number, s: number) => Bulb[] | void, x: number, y: number, s?: number, o?: StampOpts): Phaser.GameObjects.Image;
  texture(name: string, src: HTMLCanvasElement): string;
  /** anything of yours that should sleep and wake with the lights */
  onLight(x: number, y: number, set: (k: number) => void): void;
  tinted(im: Phaser.GameObjects.Image, base?: number): void;
  /** put out every light at once (blue dusk) */
  sleep(): void;
  /** the lights come on in a wave; `when` gives each thing its moment 0…1. `done` when all is lit */
  wake(ms: number, when?: (x: number, y: number) => number, done?: () => void): void;
  /** finish a running wake-up now */
  finish(): void; readonly awake: boolean;
  /** runs `f` once every painting of the fair is baked (they bake over the first frames, behind a veil); at once if they are */
  whenBaked(f: () => void): void;
}

const mul = (a: number, b: number): number => { let o = 0; for (const q of [16, 8, 0]) o |= Math.round((((a >> q) & 255) * ((b >> q) & 255)) / 255) << q; return o; };
const ease = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t));

/** Builds a corner of the fair behind your scene. Bakes once; everything is freed when the scene shuts down. */
export function addFair(scene: Phaser.Scene, o: FairOpts): Fair {
  const P = fairPalette(o.time), seed = o.seed ?? 1, width = o.width ?? W, G = Math.round(o.ground ?? H * 0.64), span = width - W, pre = `fair.${o.id}.`, made: string[] = [], lits: Lit[] = [], dead: (() => void)[] = [];
  ensureLookTextures(scene);
  const texture = (name: string, src: HTMLCanvasElement): string => { const key = pre + name; if (scene.textures.exists(key)) scene.textures.remove(key); scene.textures.addCanvas(key, src); made.push(key); return key; };
  let run: { t: number; ms: number; when: (x: number, y: number) => number; done?: () => void } | null = null, awake = true;
  let frameN = 0;
  /** BAKING SPREAD OVER FRAMES: the big paintings get their canvas (and so their size) at once, but are painted a slice per frame
   *  behind a veil in the fade colour, which lifts like the usual fade-in when all is done. Pixels end up the same as a one-go bake. */
  /** a texture that is painted later: its canvas is made blank now (and sized); the painting goes on `c`, an offscreen copy, never touched by the GPU */
  const jobs: { key: string; g: Iterator<void>; off?: HTMLCanvasElement }[] = [], later = (key: string, g: Iterator<void>, off?: HTMLCanvasElement): void => { jobs.push({ key, g, off }); }, blank = (name: string, w: number, h: number): [string, Ctx, HTMLCanvasElement] => { const [cv] = canvas(w, h), [off, c] = canvas(w, h); return [texture(name, cv), c, off]; };
  let veil: Phaser.GameObjects.Rectangle | null = null; const baked: (() => void)[] = [];
  const bake = (): void => { const t0 = performance.now(); while (jobs.length && performance.now() - t0 < 9) { const j = jobs[0]; if (j.g.next().done) { jobs.shift(); const t = j.key ? (scene.textures.get(j.key) as Phaser.Textures.CanvasTexture) : null; if (t && 'refresh' in t) { if (j.off) { const d = t.getSourceImage() as HTMLCanvasElement; d.getContext('2d')!.drawImage(j.off, 0, 0); } t.refresh(); } } }
    if (!jobs.length && baked.length) baked.splice(0).forEach((f) => f());
    if (!jobs.length && veil) { const v = veil; veil = null; scene.tweens.add({ targets: v, alpha: 0, duration: FADE.inMs, onComplete: () => v.destroy() }); } };
  /** Phaser draws what is off screen too: in a wide world hide it from the camera (not via `visible`, that belongs to quality and to you) */
  const cull = () => { const cam = scene.cameras.main, L = cam.scrollX, vw = W * 0.5 / cam.zoom + 90; for (const q of scene.children.list) { if (!(q instanceof Phaser.GameObjects.Image) || q.scrollFactorX === 0) continue; const w = q.displayWidth, x = q.x - L * q.scrollFactorX - w * q.originX, r = Math.abs(q.angle) > 2 ? q.displayHeight : 0; q.cameraFilter = x - r > W / 2 + vw || x + w + r < W / 2 - vw ? cam.id : 0; } };
  const tick = (_t: number, dt: number) => { if (jobs.length || veil) bake(); if (span && frameN++ % 5 === 0) cull(); if (!run) return; run.t += Math.min(dt, 50) / run.ms; for (const l of lits) l.set(ease((run.t - run.when(l.x, l.y) * 0.82) / 0.18)); if (run.t >= 1.02) F.finish(); };
  scene.events.on('update', tick);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { scene.events.off('update', tick); jobs.length = 0; dead.forEach((f) => f()); made.forEach((k) => scene.textures.remove(k)); });

  const firX = o.fir === false ? width / 2 : o.fir?.x ?? width / 2, ff = o.fir === false ? 0.5 : o.fir?.factor ?? (span ? 0.5 : 1);
  const F: Fair = {
    id: o.id, P, width, ground: G, windows: [], townFactor: 0.32, texture,
    onLight(x, y, set) { lits.push({ x, y, set }); set(awake ? 1 : 0); },
    tinted(im, base = 0xffffff) { const cx = im.x + (0.5 - im.originX) * im.displayWidth, f = im.scrollFactorX; F.onLight(f ? W / 2 + (cx - W / 2) / f : firX + cx - W / 2, im.y + (0.5 - im.originY) * im.displayHeight, (k) => { im.setTint(mul(base, mix(P.asleep, 0xffffff, k))); }); },
    stamp(name, size, paint, x, y, s = 1, q = {}) {
      const k = (q.k ?? 1) * s, key = pre + name, w = Math.ceil(size.w * k), h = Math.ceil(size.h * k); let bulbs: Bulb[] = [];
      if (!scene.textures.exists(key)) { const [cv, c] = canvas(w, h); bulbs = paint(c, P, (size.w / 2) * k, size.base * k, k) || []; texture(name, cv); if (q.twinkle) q.twinkle.push(...bulbs); }
      const im = scene.add.image(x, y, key).setOrigin(0.5, size.base / size.h).setScale(1 / (q.k ?? 1)).setDepth(q.depth ?? 10).setFlipX(!!q.flip).setScrollFactor(q.factor ?? 1, 1); F.tinted(im);
      if (bulbs.length) addTwinkle(scene, F, name, bulbs, { x: x - (w / 2) / (q.k ?? 1), y: y - (size.base * k) / (q.k ?? 1), w, h, s: 1 / (q.k ?? 1), depth: (q.depth ?? 10) + 0.1, factor: q.factor ?? 1 });
      return im;
    },
    get awake() { return awake; },
    sleep() { awake = false; run = null; for (const l of lits) l.set(0); },
    wake(ms, when = (x) => clamp(Math.abs(x - width / 2) / width), done) { run = { t: 0, ms, when, done }; },
    whenBaked(f) { if (jobs.length) baked.push(f); else f(); },
    finish() { const d = run?.done; run = null; awake = true; for (const l of lits) l.set(1); d?.(); },
  };

  /** a wide painting as slices with corner tints, so the lights can run along it without seams */
  const slices = (key: string, n: number, y: number, K: number, f: number, depth: number): void => {
    const t = scene.textures.get(key), cw = t.source[0].width, ch = t.source[0].height, X = (i: number) => Math.round((i / n) * cw), my = y + ch / K / 2, wx = (x: number) => (f ? W / 2 + (x - W / 2) / f : firX + x - W / 2);
    for (let i = 0; i < n; i++) { t.add(`s${i}`, 0, X(i), 0, X(i + 1) - X(i), ch); const im = scene.add.image(X(i) / K, y, key, `s${i}`).setOrigin(0).setScale(1 / K).setScrollFactor(f, 1).setDepth(depth), k = [1, 1], put = () => { const a = mix(P.asleep, 0xffffff, k[0]), b = mix(P.asleep, 0xffffff, k[1]); im.setTint(a, b, a, b); }; [0, 1].forEach((e) => F.onLight(wx(X(i + e) / K), my, (q) => { k[e] = q; put(); })); }
  };
  // ── sky: ultramarine falling into the glow of the square
  {
    const K = 0.5, w = W * K, h = (G + 30) * K, [key, c, off] = blank('sky', w, h);
    later(key, (function* () { const r = rnd(seed * 31 + 7), g = c.createLinearGradient(0, 0, 0, h), nz = noise1(seed + 5);
    [0, 0.38, 0.72, 1].forEach((q, i) => g.addColorStop(q, rgba(P.sky[i]))); c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 30; i++) { const t = r(), y = h * (0.1 + t * 0.85), x = r() * w, l = w * (0.16 + r() * 0.34); c.fillStyle = rgba(mix(mix(P.sky[1], P.sky[2], r()), P.sky[3], t * 0.7), 0.09 + t * 0.07); for (let k = -4; k <= 4; k++) blob(c, x + k * l * 0.2, y + nz(x + k) * 6, l * 0.24, h * 0.012 * (5 - Math.abs(k)) * 0.6); }
    yield; yield* gouacheSteps(c, 0, 0, w, h, { n: 2200, size: 17, angle: -0.1, spread: 0.5, jitter: 0.045, alpha: 0.32, seed });
    if (P.stars > 0) { c.globalCompositeOperation = 'lighter'; for (let i = 0; i < 130; i++) { const x = r() * w, y = Math.pow(r(), 1.3) * h * 0.66, z = 0.35 + r() * r() * 0.9; c.fillStyle = rgba(r() < 0.3 ? 0xffe2b8 : 0xdce6ff, P.stars * (0.3 + r() * 0.6)); blob(c, x, y, z, z); } }
    })(), off);
    const im = scene.add.image(0, 0, key).setOrigin(0).setScale(1 / K).setScrollFactor(0).setDepth(FD.sky); F.onLight(firX, G - 250, (k) => { im.setTint(mix(mix(P.asleep, 0xffffff, 0.45), 0xffffff, k)); });
    // the glow the whole fair throws into the snowy air
    for (const [y, rw, rh, a, col] of [[G - 60, 1300, 760, 0.5, 0xff9a50], [G - 330, 900, 900, 0.34, 0xffb870]]) { const b = scene.add.image(W / 2, y, LOOK_TEX.bloom).setDisplaySize(rw, rh).setTint(col).setBlendMode(Phaser.BlendModes.ADD).setScrollFactor(0).setDepth(FD.skyline + 1); F.onLight(firX, G - 200, (k) => { b.setAlpha(a * k * (P.phase === 'day' ? 0.5 : 1)); }); }
  }
  // ── gilded skyline
  if (o.skyline !== false) {
    const f = span ? 0.15 : 0, w = W + span * f, K = 0.65, h = 440, [key, c, off] = blank('skyline', w * K, h * K), sk = o.skyline; later(key, (function* () { c.scale(K, K); paintSkyline(c, P, w, h - 10, 340, seed, { cathedral: w * 0.24, tower: w * 0.8, ...sk }); wash(c, P.haze, 0.16, 0.62); })(), off);
    F.tinted(scene.add.image(0, G - 46 - h, key).setOrigin(0).setScale(1 / K).setScrollFactor(f, 1).setDepth(FD.skyline));
  }
  // ── merchants' houses
  if (o.town !== false) {
    const f = span ? F.townFactor : 0; F.townFactor = f; const w = W + span * f, K = 0.78, h = Math.min(330, H * 0.21), [cv, c] = canvas(w * K, h * K); c.scale(K, K); F.windows = paintTownRow(c, P, w, h - 6, h * 0.78, seed); wash(c, P.haze, 0.2, 0.1); const y = G + 4 - h; for (const q of F.windows) q.y += y;
    slices(texture('town', cv), Math.max(1, Math.round(w / 260)), y, K, f, FD.town);
  }
  // ── the great fir
  if (o.fir !== false) {
    const h = Math.round(o.fir?.h ?? G + 12 - 190), base = G + 14, sx = ff === 1 ? firX : W / 2 + (firX - W / 2) * ff, fo = { h, seed: seed + 3, dress: o.fir?.dress }, dry = firSteps(P, fo, true); let s0 = dry.next(); while (!s0.done) s0 = dry.next(); const st = s0.value, left = sx - st.cx, top = base - st.base, key = texture('fir', st.img), tx = scene.textures.get(key), n = 6; let first!: Phaser.GameObjects.Image;
    later(key, (function* () { const real = yield* firSteps(P, fo); st.img.getContext('2d')!.drawImage(real.img, 0, 0); })());
    const halo = scene.add.image(sx, base - h * 0.45, LOOK_TEX.bloom).setDisplaySize(h * 1.5, h * 1.7).setTint(0xffa850).setBlendMode(Phaser.BlendModes.ADD).setScrollFactor(ff, 1).setDepth(FD.fir - 1); F.onLight(firX, base - h * 0.6, (k) => { halo.setAlpha(0.4 * k); });
    for (let i = 0; i < n; i++) { // bands with a corner gradient, so the light climbs smoothly
      const y0 = Math.round((i / n) * st.img.height), y1 = Math.round(((i + 1) / n) * st.img.height); tx.add(`b${i}`, 0, 0, y0, st.img.width, y1 - y0); const im = scene.add.image(left, top + y0, key, `b${i}`).setOrigin(0).setScrollFactor(ff, 1).setDepth(FD.fir), kk = [0, 0], put = () => { const a = mix(P.asleep, 0xffffff, kk[0]), b = mix(P.asleep, 0xffffff, kk[1]); im.setTint(a, a, b, b); }; first ??= im;
      F.onLight(firX, top + y0, (k) => { kk[0] = k; put(); }); F.onLight(firX, top + y1, (k) => { kk[1] = k; put(); });
    }
    F.fir = { x: sx, base, h, factor: ff, star: { x: sx, y: top + st.star.y }, stamp: st, image: first };
    addTwinkle(scene, F, 'fir', st.bulbs.filter((_, i) => i % 2 === 0), { x: left, y: top, w: st.img.width, h: st.img.height, s: 1, depth: FD.fir + 1, factor: ff, groups: 3, k: 0.5, bands: 3 });
    const R = clamp(h * 0.062, 34, 58), sk = texture('star', paintStar(R)), star = scene.add.image(sx, top + st.star.y, sk).setScrollFactor(ff, 1).setDepth(FD.fir + 3), sg = scene.add.image(sx, top + st.star.y, LOOK_TEX.bloom).setDisplaySize(R * 9, R * 9).setTint(0xffc060).setBlendMode(Phaser.BlendModes.ADD).setScrollFactor(ff, 1).setDepth(FD.fir + 2);
    const g0 = sg.scale; F.onLight(firX, top - 40, (k) => { star.setTint(mix(mul(P.asleep, 0x9090b0), 0xffffff, k)).setScale(0.8 + 0.2 * k + 0.5 * Math.sin(k * Math.PI)); sg.setAlpha(0.85 * k).setScale(g0 * (0.4 + 0.6 * k + Math.sin(k * Math.PI) * 1.6)); });
    scene.tweens.add({ targets: star, angle: 5, duration: 2600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }); star.setAngle(-5);
  }
  // ── the far market row and its crowd
  if ((o.market ?? 1) > 0) {
    const f = span ? 0.66 : 0, w = W + span * f, K = 0.75, h = 250, [key, c, off] = blank('row', w * K, h * K), y0 = h - 44, crowd = o.market ?? 1; later(key, (function* () { const r = rnd(seed + 5); c.scale(K, K); const goods: Goods[] = ['oranges', 'shawls', 'honey', 'toys', 'bubliki', 'sweets', 'valenki', 'samovar'], roofs: [number, number][] = [[P.red, P.cream], [P.teal, P.cream], [P.plum, P.gold]], fx = firX * f + (W / 2) * (1 - f);
    const free = (x: number, m: number) => (o.gaps ?? []).every((q) => Math.abs(x - (q.x * f + (W / 2) * (1 - f))) > q.w / 2 + m) && (o.fir === false || Math.abs(x - fx) > 100 + m);
    let i = seed; for (let x = 30 + r() * 40; x < w; x += 168 + r() * 60, i++) { if (free(x, 80)) paintStall(c, P, x, y0, 0.47 + r() * 0.05, { goods: goods[i % 8], seed: i, roof: roofs[i % 3] }); else if (r() < 0.5) paintLamp(c, P, x, y0, 0.55, i); yield; }
    paintCrowd(c, P, -10, w, y0 + 12, 0.36, seed + 8, crowd * 1.1); wash(c, P.haze, 0.2, 0.1); })(), off); slices(key, Math.max(1, Math.round(w / 260)), G + 16 - y0, K, f, FD.row);
  }
  // ── the square: trodden snow, ice, pools of light
  {
    const K = span ? 0.64 : 1, y0 = G - 16, h = H - y0, [key, c, off] = blank('ground', width * K, h * K), lights = o.lights ?? []; later(key, (function* () { c.scale(K, K); yield* paintSquare(c, P, seed, width, G, y0, o); for (const l of lights) warmLight(c, { x: l.x * K, y: (l.y - y0) * K, r: l.r * K, color: l.color, power: (l.power ?? 0.62) * P.warmth }, 0.5); })(), off);
    slices(key, Math.max(1, Math.round(width / 240)), y0, K, 1, FD.ground);
  }
  if (o.paint) { const [key, c, off] = blank('set', width, H), own = o.paint, lights = o.lights ?? []; later(key, (function* () { own(c, P); for (const l of lights) warmLight(c, { ...l, power: (l.power ?? 0.62) * 0.6 * P.warmth }, 0.8); })(), off); F.tinted(scene.add.image(0, 0, key).setOrigin(0).setDepth(FD.light)); }
  // ── garlands swinging overhead: one painted string hung again and again, post to post, in two runs
  const strings = o.garlands ?? 2;
  if (strings > 0) {
    const w = 640, h = 170, x0 = 20, x1 = 620, [key, c, off] = blank('string', w, h), f = span ? 0.86 : 1, L = 560, glowKey = addTwinkleTexture(F, 'string', [], w, h, 0.5, 1)[0], [glowOff] = canvas(w * 0.5, h * 0.5);
    later(key, (function* () { const bulbs = bulbString(c, P, sagging(x0, 26, x1, 26, 88, 40), { r: 5, step: 30 }); paintTwinkle(glowOff, bulbs, 0.5, 1, 0); later(glowKey, [].values(), glowOff); })(), off);
    for (let run = 0; run < strings; run++) {
      const node = (i: number): [number, number] => [-160 - run * 290 + i * L, H * (0.215 + run * 0.105) + ((i + run) % 2 ? 58 : 0)], n = Math.ceil((W + span * f + 200 + run * 290) / L);
      for (let i = 0; i < n; i++) {
        const [ax, ay] = node(i), [bx, by] = node(i + 1), z = Math.hypot(bx - ax, by - ay) / (x1 - x0), a = Phaser.Math.RadToDeg(Math.atan2(by - ay, bx - ax)), mk = (k2: string, q: number) => scene.add.image(ax, ay, k2).setOrigin(x0 / w, 26 / h).setScale(z * q).setAngle(a).setScrollFactor(f, 1).setDepth(FD.garland + run * 0.1), im = mk(key, 1), tw = mk(pre + 'string.t0', 2).setBlendMode(Phaser.BlendModes.ADD); let on = 1;
        F.tinted(im); F.onLight(W / 2 + (ax + L / 2 - W / 2) / f, ay, (k) => { on = k; tw.setAlpha(k * 0.7); });
        scene.tweens.add({ targets: im, scaleY: z * 1.14, duration: 2500 + i * 170, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', onUpdate: () => { tw.scaleY = im.scaleY * 2; tw.alpha = on * (0.45 + 0.35 * Math.sin(scene.time.now / 520 + i * 2 + run)); } });
      }
    }
  }
  if (o.frame !== false) addFrame(scene, F, seed, span);
  if ((o.snowfall ?? 1) > 0) { const d = o.snowfall ?? 1; later('', (function* () { addFairSnow(scene, d); })()); }
  if (jobs.length) { veil = scene.add.rectangle(0, 0, W, H, (FADE.r << 16) | (FADE.g << 8) | FADE.b).setOrigin(0).setScrollFactor(0).setDepth(1e6); bake(); }
  return F;
}

/** The snow of the square, painted small and blown up, then broken into brush strokes. c is scaled; y0 = its top in the world. */
function* paintSquare(c: Ctx, P: FairPalette, seed: number, width: number, G: number, y0: number, o: FairOpts): Generator<void> {
  const D = H - G, r = rnd(seed + 40), k = 0.2, h = H - y0, [lo, l] = canvas(width * k, h * k), nz = noise1(seed + 9); l.scale(k, k); l.translate(0, -y0);
  const g = l.createLinearGradient(0, G - 16, 0, H); g.addColorStop(0, rgba(mix(P.snow, 0xffc9a0, 0.4))); g.addColorStop(0.2, rgba(P.snow)); g.addColorStop(0.55, rgba(mix(P.snow, P.snowShade, 0.62))); g.addColorStop(1, rgba(mix(P.snowShade, P.snowDeep, 0.85))); l.fillStyle = g; l.fillRect(0, y0, width, h);
  for (let i = 0; i < 6; i++) { const t = Math.pow((i + 0.5) / 6, 1.3), n = noise1(seed * 5 + i * 13), a = 6 + 26 * t, sc = 130 + 300 * t; for (let x = 0; x < width; x += 10) { const y = G + 22 + D * t + n(x / sc) * a, q = l.createLinearGradient(0, y - a, 0, y + a * 2), lift = clamp(0.5 + n(x / sc + 40) * 0.6); q.addColorStop(0, rgba(P.snowDeep, 0)); q.addColorStop(0.33, rgba(P.snowDeep, 0.26 * (1 - lift * 0.5))); q.addColorStop(0.34, rgba(P.snowLit, (0.5 - t * 0.24) * lift)); q.addColorStop(1, rgba(P.snowLit, 0)); l.fillStyle = q; l.fillRect(x, y - a, 10.6, a * 3); } yield; }
  if (o.path) for (let x = -10; x < width + 10; x += 5) { const y = o.path(x), q = l.createLinearGradient(0, y - 46, 0, y + 50); q.addColorStop(0, rgba(P.snowDeep, 0)); q.addColorStop(0.22, rgba(P.snowDeep, 0.42)); q.addColorStop(0.6, rgba(P.snowShade, 0.5)); q.addColorStop(0.82, rgba(P.snowLit, 0.4)); q.addColorStop(1, rgba(P.snowLit, 0)); l.fillStyle = q; l.fillRect(x, y - 46, 5.3, 96); }
  c.save(); c.translate(0, -y0); c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= width + 16; x += 16) c.lineTo(x, G + nz(x / 130) * 8); c.lineTo(width + 16, H); c.clip();
  c.imageSmoothingQuality = 'high'; c.drawImage(lo, 0, 0, lo.width, lo.height, 0, y0, width, h);
  c.restore(); c.save();
  // strokes: gouache() samples canvas pixels, so it works in them
  yield; const K = c.getTransform().a; c.setTransform(1, 0, 0, 1, 0, 0); yield* gouacheSteps(c, 0, 0, c.canvas.width, c.canvas.height, { n: Math.round(width * 2.6), size: 24 * K, angle: 0.03, spread: 0.32, jitter: 0.05, alpha: 0.3, seed: seed + 3, aspect: 0.17 }); c.restore();
  c.save(); c.translate(0, -y0);
  yield; for (const q of o.ice ?? []) paintIce(c, P, q.x, q.y, q.rx, q.ry, seed);
  for (let i = 0; i < width / 34; i++) { const t = Math.pow(r(), 1.2), x = r() * width, y = G + 26 + D * t, w = 34 + r() * 90, p: number[] = []; if ((o.ice ?? []).some((q) => Math.hypot((x + w / 2 - q.x) / (q.rx + 60), (y - q.y) / (q.ry + 12)) < 1)) continue; for (let s = 0; s <= 5; s++) p.push(x + (w * s) / 5, y + Math.sin((s / 5) * 3) * -4 + nz(x / 60 + s) * 3); c.fillStyle = rgba(P.snowLit, 0.42 - t * 0.2); taper(c, p, 0.6, 2.4 + t * 1.6); }
  yield; // the square has been walked all evening
  const foot = (x: number, y: number, a: number) => { c.fillStyle = rgba(P.snowDeep, 0.4); blob(c, x, y, 9, 3.8, a); c.fillStyle = rgba(P.snowLit, 0.4); blob(c, x + 1, y + 4, 8, 1.4, a); };
  if (o.path) for (let x = 8, s = 0; x < width; x += 20 + r() * 8, s++) foot(x, o.path(x) + (s % 2 ? 9 : -9) + (r() - 0.5) * 9, 0.08);
  for (let j = 0; j < width / 190; j++) { let x = r() * width, y = G + 40 + r() * D * 0.3; const dx = 16 + r() * 5, dy = (r() - 0.4) * 7, n = 8 + r() * 12; for (let i = 0; i < n; i++, x += dx, y += dy) if (y > G + 24 && !(o.ice ?? []).some((q) => Math.hypot((x - q.x) / q.rx, (y - q.y) / q.ry) < 1.12)) foot(x, y + (i % 2 ? 5 : -5), Math.atan2(dy, dx)); }
  for (let i = 0; i < width * 0.4; i++) { const t = r(), z = 0.5 + r() * (0.7 + t); c.fillStyle = rgba(r() < 0.4 ? 0xffe8c0 : P.snowLit, 0.25 + r() * 0.6); blob(c, r() * width, G + 14 + D * t, z, z); }
  c.restore();
}
/** Polished ice with a snow rim, skate marks and long colour stains of the lights above. */
export function paintIce(c: Ctx, P: FairPalette, x: number, y: number, rx: number, ry: number, seed = 1): void {
  const r = rnd(seed + 300), e = (a: number, b: number, dy = 0) => { c.beginPath(); c.ellipse(x, y + dy, a, b, 0, 0, 7); };
  c.fillStyle = rgba(P.snowLit, 0.85); e(rx + 15, ry + 9, -3); c.fill(); c.fillStyle = rgba(mix(P.snow, P.snowShade, 0.5)); e(rx + 9, ry + 5); c.fill(); c.save(); e(rx, ry); c.clip();
  const g = c.createLinearGradient(0, y - ry, 0, y + ry); g.addColorStop(0, rgba(mix(P.ice, 0xff9a50, 0.5))); g.addColorStop(0.4, rgba(mix(P.ice, 0x9a5a80, 0.3))); g.addColorStop(1, rgba(P.ice)); c.fillStyle = g; c.fillRect(x - rx, y - ry, rx * 2, ry * 2);
  for (let i = 0; i < rx / 5; i++) { const px = x + (r() * 2 - 1) * rx, h = ry * (0.5 + r() * 1.3), col = [0xffb850, 0xffd890, 0xff7a4a, 0xffc060, 0x62d0c0][Math.floor(r() * 5)]; glow(c, px, y - ry * 0.6 + h * 0.5, 4 + r() * 9, col, 0.2 + r() * 0.3, h * 0.7); }
  c.strokeStyle = rgba(P.iceLit, 0.32); for (let i = 0; i < rx / 6; i++) { c.lineWidth = 0.7 + r(); c.beginPath(); c.ellipse(x + (r() - 0.5) * rx, y + (r() - 0.5) * ry, rx * (0.2 + r() * 0.5), ry * (0.15 + r() * 0.5), 0, r() * 6, r() * 6 + 1.2); c.stroke(); }
  c.lineWidth = 7; c.strokeStyle = rgba(P.ice, 0.7); e(rx, ry, 5); c.stroke(); c.restore(); c.strokeStyle = rgba(P.snowLit, 0.9); c.lineWidth = 3; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0.15, Math.PI - 0.15); c.stroke();
}

// ───────────────────────────── living light ─────────────────────────────
function paintTwinkle(cv: HTMLCanvasElement, bulbs: Bulb[], k: number, groups: number, g: number): void { const c = cv.getContext('2d')!; bulbs.forEach((b, i) => { if (i % (groups === 1 ? 2 : groups) === g) glow(c, b.x * k, b.y * k, Math.max(3.2, b.r * 6) * k, mix(b.c, 0xffffff, 0.25), 0.95); }); }
function addTwinkleTexture(F: Fair, name: string, bulbs: Bulb[], w: number, h: number, k: number, groups: number): string[] {
  return Array.from({ length: groups }, (_, g) => { const [cv] = canvas(w * k, h * k); paintTwinkle(cv, bulbs, k, groups, g); return F.texture(`${name}.t${g}`, cv); });
}
/** gouache() a few hundred dabs at a time: the same samples and the same random numbers, so the same picture */
function* gouacheSteps(c: Ctx, x: number, y: number, w: number, h: number, o: { n: number; size: number; angle?: number; spread?: number; jitter?: number; alpha?: number; seed?: number; aspect?: number }): Generator<void> {
  const k = 1 / 6, sw = Math.max(2, Math.round(w * k)), sh = Math.max(2, Math.round(h * k)), [, s] = canvas(sw, sh); s.drawImage(c.canvas, x, y, w, h, 0, 0, sw, sh);
  const d = s.getImageData(0, 0, sw, sh).data, r = rng(o.seed ?? 3), jit = (o.jitter ?? 0.05) * 255; yield;
  for (let i = 0; i < o.n; i++) {
    const u = r(), v = r(), q = ((Math.min(sh - 1, (v * sh) | 0)) * sw + Math.min(sw - 1, (u * sw) | 0)) * 4;
    if (d[q + 3] < 250) continue;
    const j = (r() - 0.5) * jit, z = o.size * (0.5 + r());
    c.fillStyle = `rgba(${(d[q] + j) | 0},${(d[q + 1] + j) | 0},${(d[q + 2] + j * 0.7) | 0},${(o.alpha ?? 0.5) * (0.5 + r() * 0.5)})`;
    blob(c, x + u * w, y + v * h, z, z * (o.aspect ?? 0.26), (o.angle ?? 0) + (r() - 0.5) * (o.spread ?? 0.5));
    if (i % 400 === 399) yield;
  }
}
/** Baked bulbs come alive: `groups` additive overlays breathing out of step. A thousand lights for two or three quads. (x, y) = where the canvas the bulbs were painted on begins. */
export function addTwinkle(scene: Phaser.Scene, F: Fair, name: string, bulbs: Bulb[], o: { x: number; y: number; w: number; h: number; s?: number; depth?: number; factor?: number; groups?: number; k?: number; bands?: number }): Phaser.GameObjects.Image[] {
  const k = o.k ?? 0.5, n = o.groups ?? 2, s = o.s ?? 1, bands = o.bands ?? 1, all: Phaser.GameObjects.Image[] = [];
  addTwinkleTexture(F, name, bulbs, o.w, o.h, k, n).forEach((key, i) => {
    const t = scene.textures.get(key), H0 = t.source[0].height, ims: Phaser.GameObjects.Image[] = [], on: number[] = [];
    for (let b = 0; b < bands; b++) { const y0 = Math.round((b / bands) * H0), y1 = Math.round(((b + 1) / bands) * H0); if (bands > 1) t.add(`b${b}`, 0, 0, y0, t.source[0].width, y1 - y0); const y = o.y + (y0 / k) * s, im = scene.add.image(o.x, y, key, bands > 1 ? `b${b}` : undefined).setOrigin(0).setScale(s / k).setBlendMode(Phaser.BlendModes.ADD).setDepth(o.depth ?? 11).setScrollFactor(o.factor ?? 1, 1); ims.push(im); on.push(1); const cx = o.x + (o.w * s) / 2, f = o.factor ?? 1; F.onLight(f ? W / 2 + (cx - W / 2) / f : cx, y, (q) => { on[b] = q; }); }
    all.push(...ims); const ph = i * 2.1, sp = 430 + i * 170; const up = () => { const a = 0.42 + 0.42 * Math.sin(scene.time.now / sp + ph); ims.forEach((im, b) => im.setAlpha(a * on[b])); }; up(); scene.events.on('update', up); scene.events.once('shutdown', () => scene.events.off('update', up));
    quality.bind(scene, (l) => ims.forEach((im) => im.setVisible(l < 2 || i === 0)));
  });
  return all;
}
/** Breathing glow for a lamp, a furnace, a face in the dark. Sleeps and wakes with the lights. */
export function addLampGlow(scene: Phaser.Scene, F: Fair, x: number, y: number, r: number, color = 0xffa040, alpha = 0.5, depth: number = FD.light): Phaser.GameObjects.Image {
  const im = scene.add.image(x, y, LOOK_TEX.bloom).setDisplaySize(r * 2, r * 2).setTint(color).setBlendMode(Phaser.BlendModes.ADD).setDepth(depth); let on = 1; F.onLight(x, y, (k) => { on = k; im.setAlpha(alpha * k); });
  const up = () => im.setAlpha(on * alpha * (0.88 + 0.12 * Math.sin(scene.time.now / 310 + x))); scene.events.on('update', up); const off = () => scene.events.off('update', up); scene.events.once('shutdown', off); im.once('destroy', off); return im;
}
/** Near-black boughs with out-of-focus bulbs in the top corners. */
function addFrame(scene: Phaser.Scene, F: Fair, seed: number, span: number): void {
  const P = F.P, [cv, c] = canvas(440, 330), r = rnd(seed + 501), Q: FairPalette = { ...P, dark: P.ink, needle: mix(P.ink, P.dark, 0.7), needleLit: mix(P.dark, P.needle, 0.7), snowLit: mix(P.snowShade, P.snow, 0.35), snow: P.snowShade, snowShade: P.snowDeep, snowDeep: mix(P.snowDeep, P.ink, 0.6) }; c.lineCap = 'round';
  bough(c, r, Q, -30, 6, 240, 34, 58, 0.8, 0.7, 0.5); bough(c, r, Q, -30, 18, 300, 104, 60, 0.8, 0.75, 0.5); bough(c, r, Q, -30, 60, 180, 200, 58, 0.8, 0.6, 0.5);
  const sm = soften(cv, 0.5), s = sm.getContext('2d')!; for (let i = 0; i < 9; i++) { const t = i / 8, x = lerp(12, 128, t), y = lerp(80, 40, t) + Math.sin(t * 5) * 14; glow(s, x, y, 21, P.bulbs[i % 8], 0.6); s.fillStyle = rgba(mix(P.bulbs[i % 8], 0xffffff, 0.3), 0.5); blob(s, x, y, 6.5, 6.5); }
  const key = F.texture('frame', sm), f = span ? 1.25 : 1; for (const flip of [false, true]) { const im = scene.add.image(flip ? W + 70 + span * f : -70, -34, key).setOrigin(flip ? 1 : 0, 0).setFlipX(flip).setScale(1.9).setScrollFactor(f, 0).setDepth(FD.front); F.tinted(im); scene.tweens.add({ targets: im, angle: flip ? -1.4 : 1.4, duration: 4200 + (flip ? 700 : 0), yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }); }
}
/** Soft snowfall that turns gold where it crosses the light. Screen space, two depths. */
export function addFairSnow(scene: Phaser.Scene, density = 1): void {
  const mk = (tex: string, s: [number, number], vy: number, freq: number, a: number, depth: number, tint: number[], low: boolean) => { const e = scene.add.particles(0, -30, tex, { x: { min: -60, max: W + 60 }, speedY: { min: vy * 0.7, max: vy * 1.2 }, speedX: { min: -16, max: 20 }, scale: { min: s[0], max: s[1] }, alpha: { min: a * 0.5, max: a }, lifespan: ((H + 80) / (vy * 0.7)) * 1000, frequency: freq / density, tint }).setScrollFactor(0).setDepth(depth); e.fastForward((H / vy) * 1000, 60); quality.bind(scene, (l) => { e.setVisible(l < 2 || low); e.emitting = l < 2 || low; }); };
  mk('dot', [0.06, 0.15], 52, 230, 0.8, FD.row + 1, [0xffe6c0, 0xfff2e0, 0xe8ecff], false); mk('dot', [0.14, 0.3], 90, 280, 0.85, 1250, [0xeef2ff, 0xffe9cc], true); mk('bokeh', [0.4, 1], 140, 1700, 0.26, FD.front + 5, [0xffe0b8, 0xe4eaff], false);
}
