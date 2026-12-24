import Phaser from 'phaser';
import { audio } from '../core/audio';
import type { DayPhase } from '../core/clock';
import { ensureLookTextures, LOOK_TEX } from '../core/look';
import { quality } from '../core/quality';
import { FADE } from '../core/ui';
import { H, W } from '../core/style';
import type { Fair } from '../fair/backdrop';
import { canvas, rng, warmLight, type Ctx } from '../forest/paint';
import { addAurora, type Aurora, type AuroraOpts } from './aurora';
import { Chisel, cloudCols, Guide, iceCols, stoneCols } from './chisel';
import { mountainPalette, type MountainPalette } from './palette';

/** Depth bands. Your own things: 0…999. */
export const MD = { sky: -1000, aurora: -960, sea: -900, clouds: -860, rock: -500, light: -490, front: 1400 } as const;
export type Corner = 'ledge' | 'summit' | 'cliff' | 'cave' | 'sky';
export interface MountainLight { x: number; y: number; r: number; color?: number; power?: number }
/** static art laid on the stone: painted once, only on the tiles it touches */
export interface Fixture { y0: number; y1: number; paint: (c: Ctx, P: MountainPalette) => void }
export interface MountainOpts {
  /** texture prefix; use your chore id */
  id: string;
  /** another seed = another place */
  seed?: number;
  /** freeze a time of day (default: the clock) */
  time?: DayPhase;
  /** a ready shape of the stone around you, or your own in `sculpt` (then `corner` is ignored). 'sky' = no stone at all */
  corner?: Corner; sculpt?: (g: Guide) => void;
  /** y of the snowy floor of a corner (default H·0.72) */
  ground?: number;
  /** world height; > H when the camera climbs. World y runs 0 (top) … height */
  height?: number;
  /** y of the cloud horizon on the screen when scrollY = 0 (default: ground − H·0.1), and how slowly it follows the camera. false = none (a cave) */
  horizon?: number | false; far?: number;
  aurora?: AuroraOpts | false;
  /** 0…1: snow lying on the rock (default 0.5). 1 = stone, 'ice' = ice wall */
  snow?: number; stone?: 'rock' | 'ice';
  /** your static art, tile by tile, and BAKED pools of lamp light over it */
  fixtures?: Fixture[]; lights?: MountainLight[];
  /** 0…1 falling snow (default 0.6) */
  snowfall?: number;
  /** drifting banks of cloud around the horizon, 0…3 (default 2) */
  clouds?: number;
  /** village lamps in a tear of the clouds */
  village?: boolean;
  /** keep the veil until you call `lift()` yourself (own opening) */
  hold?: boolean;
}
export interface Mountain {
  id: string; P: MountainPalette; height: number; ground: number; sky: Aurora | null;
  /** run f when everything baked is in place and the veil lifts (at once if it already has) */
  ready(f: () => void): void; readonly done: boolean; lift(ms?: number): void;
  /** queue heavy painting: it runs in small portions behind the veil. After the veil it still spreads over frames */
  job(f: () => void): void;
  /** hand a canvas over as a texture; freed on exit */
  texture(name: string, src: HTMLCanvasElement): string; key(name: string): string;
  /** bake a painter on its own texture and hang it in the world: (x, y) = its foot. Takes the light of the aurora (`lit` 0…1) */
  stamp(name: string, size: { w: number; h: number; base: number }, paint: (c: Ctx, P: MountainPalette, x: number, y: number, s: number) => void, x: number, y: number, s?: number, o?: { depth?: number; flip?: boolean; lit?: number; k?: number }): Phaser.GameObjects.Image;
  /** the wind now, −1…1, gusts included: read it per frame for flags, lamps, scarves */
  readonly wind: number; gust(dir?: number, power?: number): void;
  /** breathing lamp glow */
  lamp(x: number, y: number, r: number, color?: number, alpha?: number, depth?: number): Phaser.GameObjects.Image;
  shootingStar(x?: number, y?: number): void;
  /** the fair's helpers (addFolk, addSteam…) take this instead of a Fair */
  fair: Fair; chisel: Chisel;
}

/** a place that has weather, a sky and stone under your feet */
export function addMountain(scene: Phaser.Scene, o: MountainOpts): Mountain {
  ensureLookTextures(scene);
  const P = mountainPalette(o.time), seed = o.seed ?? 1, WH = o.height ?? H, G = Math.round(o.ground ?? H * 0.72), pre = `mountain.${o.id}.`, made = new Set<string>(), jobs: (() => void)[] = [], after: (() => void)[] = [], ch = new Chisel(); let done = false, lifted = false, gone = false, windNow = 0, gustP = 0, gustD = 1, clock = seed;
  const texture = (name: string, src: HTMLCanvasElement): string => { const k = name.startsWith('fair.') ? name : pre + name; if (scene.textures.exists(k)) scene.textures.remove(k); scene.textures.addCanvas(k, src); made.add(k); return k; };
  // ── the veil: loading happens behind it, a few milliseconds at a time
  const veil = scene.add.image(0, 0, 'px').setOrigin(0).setDisplaySize(W, H).setTint((FADE.r << 16) | (FADE.g << 8) | FADE.b).setScrollFactor(0).setDepth(2600).setInteractive(), motes = [0, 1, 2].map((i) => scene.add.image(W / 2 - 44 + i * 44, H / 2, 'spark').setScrollFactor(0).setDepth(2601).setAlpha(0.15).setTint(0xbfe0ff));
  const spin = scene.tweens.add({ targets: motes, alpha: 0.9, angle: 90, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: scene.tweens.stagger(170, {}) });
  const lift = (ms = 420) => { if (lifted) return; lifted = true; spin.stop(); motes.forEach((q) => q.destroy()); veil.disableInteractive(); scene.tweens.add({ targets: veil, alpha: 0, duration: ms, onComplete: () => veil.destroy() }); };
  const M: Mountain = {
    id: o.id, P, height: WH, ground: G, sky: null, chisel: ch, texture, key: (n) => pre + n, get done() { return done; }, get wind() { return windNow; }, lift,
    ready(f) { if (done) f(); else after.push(f); }, job(f) { jobs.push(f); },
    stamp(name, size, paint, x, y, s = 1, q = {}) {
      const k = (q.k ?? 1) * s, key = pre + name, im = scene.add.image(x, y, '__DEFAULT').setVisible(false).setDepth(q.depth ?? 10).setFlipX(!!q.flip).setOrigin(0.5, size.base / size.h);
      const put = () => { if (!im.active) return; if (!scene.textures.exists(key)) { const [cv, c] = canvas(size.w * k, size.h * k); c.lineCap = c.lineJoin = 'round'; paint(c, P, (size.w / 2) * k, size.base * k, k); texture(name, cv); } im.setTexture(key).setOrigin(0.5, size.base / size.h).setScale(1 / (q.k ?? 1)).setVisible(true); if (q.lit !== 0) M.sky?.lit(im, q.lit ?? 0.4); };
      if (scene.textures.exists(key)) put(); else M.job(put); return im;
    },
    gust(dir = Math.random() < 0.5 ? -1 : 1, power = 1) { gustD = dir; gustP = Math.max(gustP, power); if (!lifted) return; audio.play('whoosh', { volume: 0.16 * power, pitch: 0.55 }); if (M.sky) M.sky.wind = dir; const n = quality.level === 2 ? 10 : 26; blow.speedX = { min: dir * 520, max: dir * 980 } as never; blow.setPosition(dir > 0 ? -80 : W + 80, 0); for (let i = 0; i < 5; i++) scene.time.delayedCall(i * 170, () => { if (!gone) blow.explode(Math.ceil((n * power) / 5)); }); },
    lamp(x, y, r, color = 0xffa24a, alpha = 0.55, depth = MD.light + 5) { const im = scene.add.image(x, y, LOOK_TEX.bloom).setDisplaySize(r * 2, r * 2).setTint(color).setBlendMode(Phaser.BlendModes.ADD).setDepth(depth).setAlpha(alpha); lamps.push({ im, a: alpha, p: (x * 0.7 + y * 0.31) % 6 }); return im; },
    shootingStar(x = 80 + Math.random() * 480, y = H * (0.12 + Math.random() * 0.2)) { const im = scene.add.image(x, y, LOOK_TEX.streak).setScrollFactor(0).setDepth(MD.aurora + 5).setBlendMode(Phaser.BlendModes.ADD).setAngle(-62).setScale(0.7, 0.3).setAlpha(0), d = 330; scene.tweens.add({ targets: im, x: x + d, y: y + d * 0.53, scaleY: 2.6, duration: 850, ease: 'Sine.easeIn' }); scene.tweens.add({ targets: im, alpha: 1, duration: 260, hold: 180, yoyo: true, onComplete: () => im.destroy() }); audio.play('sparkle', { volume: 0.25, pitch: 1.4 }); },
    fair: { id: 'mt.' + o.id, P, width: W, ground: G, windows: [], townFactor: 0, awake: true, texture: (n: string, cv: HTMLCanvasElement) => texture(`fair.mt.${o.id}.${n}`, cv), onLight: () => undefined, tinted: (im: Phaser.GameObjects.Image) => { M.sky?.lit(im, 0.35); }, stamp: () => { throw new Error('use Mountain.stamp'); }, sleep: () => undefined, wake: () => undefined, finish: () => undefined } as unknown as Fair,
  };
  const lamps: { im: Phaser.GameObjects.Image; a: number; p: number }[] = [], drift: { im: Phaser.GameObjects.Image; x: number; v: number; a: number }[] = [], tiles: { im: Phaser.GameObjects.Image; y: number; h: number }[] = [];
  const blow = scene.add.particles(0, 0, LOOK_TEX.streak, { y: { min: H * 0.12, max: H }, speedX: { min: 520, max: 980 }, speedY: { min: -30, max: 70 }, rotate: 90, scaleX: { min: 0.3, max: 0.9 }, scaleY: { min: 0.7, max: 2.6 }, alpha: { onEmit: () => 0, onUpdate: (_p: unknown, _k: string, t: number) => Math.sin(t * Math.PI) * 0.55 }, lifespan: 1300, tint: P.snowLit, emitting: false } as Phaser.Types.GameObjects.Particles.ParticleEmitterConfig).setScrollFactor(0).setDepth(MD.front);

  if (o.aurora !== false) M.sky = addAurora(scene, P, { seed, depth: MD.aurora, y: H * 0.4, ...o.aurora });
  jobs.push(() => ch.warm('sky'), () => ch.warm('stone'), () => ch.warm('sea'), () => ch.warm('cloud'));
  // ── sky
  const hz = o.horizon === undefined ? G - H * 0.1 : o.horizon, far = o.far ?? 0.22;
  jobs.push(() => { const K = 0.5, [cv, c] = canvas(W * K, H * K); ch.paint(c, 'sky', 0, 0, W * K, H * K, { seed, cols: [...P.sky], a: P.stars, b: hz === false ? 1.1 : Math.min(1.1, (hz + 60) / H), c: P.stars, k: K }); scene.add.image(0, 0, texture('sky', cv)).setOrigin(0).setScale(1 / K).setScrollFactor(0).setDepth(MD.sky); });
  // ── ranges in the sea of clouds
  if (hz !== false) {
    jobs.push(() => { const K = 0.6, h = 1150, A = 0.36, [cv, c] = canvas(W * K, h * K); ch.paint(c, 'sea', 0, 0, W * K, h * K, { seed: seed * 1.7 + 3, a: A, b: o.village === false ? 0 : P.warmth, k: K, cols: [P.cloudShade, P.cloud, P.cloudLit, P.farShade, P.farLit, P.haze, P.sky[3], 0xffb050] }); const key = texture('sea', cv), y = hz - h * A; for (const add of [false, true]) { const im = scene.add.image(0, y, key).setOrigin(0).setScale(1 / K).setScrollFactor(0, far).setDepth(MD.sea + (add ? 1 : 0)); if (add) { im.setBlendMode(Phaser.BlendModes.ADD); M.sky?.lit(im, P.auroraOnSnow * 0.62, { add: true }); } } const under = scene.add.image(0, y + h - 4, 'px').setOrigin(0).setDisplaySize(W, H).setTint(P.cloudShade).setScrollFactor(0, far).setDepth(MD.sea); void under; });
    const nb = o.clouds ?? 2; if (nb > 0) { for (let i = 0; i < 2; i++) jobs.push(() => { const K = 0.5, w = 860, h = 300, [cv, c] = canvas(w * K, h * K); ch.paint(c, 'cloud', 0, 0, w * K, h * K, { seed: seed + i * 7, org: [i * 911, i * 377], cols: cloudCols(P), a: 0.34, b: 0.5, c: 0.9, k: K }); texture('bank' + i, cv); });
      jobs.push(() => { const r = rng(seed + 9); for (let i = 0; i < nb * 2; i++) { const f = far + (0.05 + i * 0.05) * Math.min(1, 400 / Math.max(1, WH - H)), im = scene.add.image(r() * W, hz + 96 + i * 62, pre + 'bank' + (i % 2)).setScrollFactor(0, f).setScale(2 * (0.7 + i * 0.16)).setDepth(MD.clouds + i).setAlpha(0.9); drift.push({ im, x: im.x, v: (4 + r() * 7) * (i % 2 ? -1 : 1), a: 0.9 }); M.sky?.lit(im, 0.28, { base: 0xffffff }); } }); }
  }
  // ── the stone itself, carved tile by tile
  if (o.sculpt || (o.corner ?? 'ledge') !== 'sky') {
    const g = new Guide(W, WH), th = 500; jobs.push(() => { if (o.sculpt) o.sculpt(g); else shape(g, o.corner ?? 'ledge', G, seed); g.done(); });
    for (let y = 0; y < WH; y += th) { const h = Math.min(th, WH - y), n = Math.round(y / th); let cv: HTMLCanvasElement, c: Ctx; const fx = (o.fixtures ?? []).filter((f) => f.y1 > y - 10 && f.y0 < y + h + 10), ls = (o.lights ?? []).filter((l) => l.y + l.r > y && l.y - l.r < y + h);
      jobs.push(() => { [cv, c] = canvas(W, h + 1); const ice = o.stone === 'ice'; ch.paint(c, 'stone', 0, 0, W, h + 1, { seed, guide: g, org: [0, y], a: o.snow ?? 0.5, b: ice ? 1 : 0, cols: ice ? iceCols(P) : stoneCols(P) }); });
      for (const f of fx) jobs.push(() => { c.save(); c.translate(0, -y); c.lineCap = c.lineJoin = 'round'; f.paint(c, P); c.restore(); });
      if (ls.length) jobs.push(() => { for (const l of ls) warmLight(c, { x: l.x, y: l.y - y, r: l.r, color: l.color, power: (l.power ?? 0.62) * P.warmth }, 0.62); });
      jobs.push(() => { const key = texture('rock' + n, cv), a = scene.add.image(0, y, key).setOrigin(0).setDepth(MD.rock); tiles.push({ im: a, y, h }); if (M.sky && P.auroraOnSnow > 0) { const b = scene.add.image(0, y, key).setOrigin(0).setDepth(MD.rock + 1).setBlendMode(Phaser.BlendModes.ADD); b.setCrop(0, 0, W, h); tiles.push({ im: b, y, h }); M.sky.lit(b, P.auroraOnSnow, { add: true }); } cv = null as never; }); }
  }
  // ── air
  if ((o.snowfall ?? 0.6) > 0) addAir(scene, P, o.snowfall ?? 0.6);

  let settle = 0, frame = 0;
  const tick = (_t: number, dt: number) => {
    const s = Math.min(dt, 60) / 1000; clock += s; gustP *= Math.exp(-s * 0.75); if (gustP < 0.01) gustP = 0; windNow = Math.max(-1, Math.min(1, 0.14 * Math.sin(clock * 0.6) + 0.07 * Math.sin(clock * 1.7) + gustP * gustD * (0.78 + 0.22 * Math.sin(clock * 9)))); if (M.sky) M.sky.wind += (windNow * 0.8 - M.sky.wind) * Math.min(1, s * 2);
    for (const l of lamps) if (l.im.active) l.im.setAlpha(l.a * (0.88 + 0.12 * Math.sin(clock * 3.1 + l.p))); for (const d of drift) { d.x += (d.v + windNow * 30) * s; const w = d.im.displayWidth / 2 + 20; if (d.x > W + w) d.x = -w; else if (d.x < -w) d.x = W + w; d.im.x = d.x; }
    const cy = scene.cameras.main.scrollY; for (const q of tiles) q.im.visible = q.y < cy + H + 40 && q.y + q.h > cy - 40;
    // a tall world: what is far above or below the camera costs nothing (cameraFilter, so nobody's `visible` is touched)
    if (WH > H * 1.5 && ++frame % 3 === 0) { const cam = scene.cameras.main; for (const g of scene.children.list as (Phaser.GameObjects.Image & { cameraFilter: number })[]) if (g.scrollFactorY === 1 && g.y && g.depth > MD.rock + 1 && g.type !== 'Zone' && g.type !== 'Graphics') { const m = 420 + (g.type === 'Image' ? g.displayHeight : 0); g.cameraFilter = g.y < cy - m || g.y > cy + H + m ? cam.id : 0; } }
    if (jobs.length && !ch.pending) { const t0 = performance.now(); do { const j = jobs.shift()!, a = performance.now(); j(); const ms = performance.now() - a; if (ms > longest) longest = ms; } while (jobs.length && performance.now() - t0 < 9 && !ch.pending); (window as unknown as { __bake?: unknown }).__bake = longest; }
    else if (!jobs.length && !done && ++settle > 1) { done = true; after.splice(0).forEach((f) => f()); if (!jobs.length) ch.free(); if (!o.hold) lift(); }
  };
  let longest = 0;
  scene.events.on('update', tick); scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { gone = true; jobs.length = 0; ch.free(); scene.events.off('update', tick); made.forEach((k) => scene.textures.remove(k)); });
  return M;
}

/** ready shapes of stone for a one-screen game */
function shape(g: Guide, k: Corner, y: number, seed: number): void {
  const r = rng(seed * 13 + 5), f = r() < 0.5, X = (x: number) => (f ? W - x : x), w = (n: number) => (r() - 0.5) * n, L = (p: number[]) => p.map((v, i) => (i % 2 ? v : X(v)));
  const floor = () => { g.rock([-60, y + 20, W + 60, y + 10, W + 60, H + 80, -60, H + 80]); g.snow([-60, y + w(20), 180, y - 8 + w(16), 420, y + 4, W + 60, y - 6 + w(20), W + 60, H + 80, -60, H + 80]); };
  if (k === 'ledge') { g.rock(L([-60, -60, 150 + w(50), -60, 205 + w(40), H * 0.16, 150 + w(40), H * 0.3, 262 + w(40), H * 0.42, 190, y - 90, 300, y + 40, -60, y + 60])); g.bulge(X(90), H * 0.36, 170, 330, 0.7); g.shelf(L([-20, H * 0.33, 190, H * 0.345]), 36); g.rock(L([W + 60, y - 150 + w(60), W - 60, y - 120, W - 110, y + 40, W + 60, y + 60])); floor(); }
  else if (k === 'summit') { g.rock([-60, y + 250, 90, y + 130, 200, y + 56, 330, y + 34, 470, y + 50, 610, y + 140, W + 60, y + 262, W + 60, H + 80, -60, H + 80]); g.snow([-60, y + 210, 80, y + 90, 200, y + 12, 330, y - 10, 470, y + 6, 620, y + 100, W + 60, y + 220, W + 60, H + 80, -60, H + 80]); g.bulge(360, y + 160, 420, 200, 0.6); }
  else if (k === 'cliff') { g.rock([-60, -60, W + 60, -60, W + 60, H + 80, -60, H + 80]); for (let i = 0; i < 6; i++) { const yy = H * (0.1 + i * 0.15) + w(40), a = i % 2 ? -40 : 260 + w(100), b = a + 330 + w(120); g.snow([a, yy, b, yy - 6, b - 30, yy + 36, a + 30, yy + 40]).bulge((a + b) / 2, yy + 90, 220, 120, 0.5); } floor(); }
  else if (k === 'cave') { g.rock([-60, -60, W + 60, -60, W + 60, H + 80, -60, H + 80]); g.bulge(W * 0.2, H * 0.3, 260, 380, 0.7).bulge(W * 0.86, H * 0.34, 240, 420, 0.7).bulge(W * 0.5, H * 0.08, 420, 160, 0.6); g.hole(L([330, y - 60, 300, y - 230, 380, y - 380, 470, y - 400, 560, y - 290, 580, y - 120, 540, y - 50])); floor(); }
}
/** Dry high-altitude snow: fine, sparse, glinting. Screen space. */
export function addAir(scene: Phaser.Scene, P: MountainPalette, density = 1): void {
  const mk = (tex: string, s: [number, number], vy: number, freq: number, a: number, depth: number, low: boolean) => { const e = scene.add.particles(0, -20, tex, { x: { min: -120, max: W + 60 }, speedY: { min: vy * 0.6, max: vy * 1.2 }, speedX: { min: -8, max: 34 }, scale: { min: s[0], max: s[1] }, alpha: { min: a * 0.4, max: a }, lifespan: ((H + 60) / (vy * 0.6)) * 1000, frequency: freq / density, tint: P.snowLit }).setScrollFactor(0).setDepth(depth); e.fastForward((H / vy) * 1000, 60); quality.bind(scene, (l) => { e.setVisible(l < 2 || low); e.emitting = l < 2 || low; }); };
  mk('dot', [0.05, 0.13], 42, 260, 0.8, MD.rock + 3, false); mk('dot', [0.1, 0.24], 74, 330, 0.85, 1300, true); mk('bokeh', [0.4, 1], 120, 2100, 0.22, MD.front + 1, false);
  const tw = scene.add.particles(0, 0, 'spark', { x: { min: 0, max: W }, y: { min: 60, max: H * 0.55 }, lifespan: 1500, frequency: 420, rotate: { min: 0, max: 20 }, scale: { onEmit: () => 0, onUpdate: (_p: unknown, _k: string, t: number) => Math.sin(t * Math.PI) * 0.42 }, tint: [0xffffff, 0xcfe4ff, 0xffe8cc], blendMode: 'ADD' } as Phaser.Types.GameObjects.Particles.ParticleEmitterConfig).setScrollFactor(0).setDepth(MD.sky + 2); tw.setAlpha(P.stars); if (!P.stars) tw.stop();
}
