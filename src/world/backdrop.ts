import Phaser from 'phaser';
import { phase, type DayPhase } from '../core/clock';
import { FOCAL, W, H, lerpColor } from '../core/style';
import { Aurora } from './aurora';
import { lookFor, mixLook, type Look } from './look';
import { rng, clamp01, smooth } from './rng';
import { Snow } from './snow';
import { PHASES } from './textures';
import { LOOK_TEX } from '../core/look';
import { CHIMNEYS, LAYERS, LAYER_DARK, TEX, WINDOWS, ensureSky, ensureWorldTextures } from './textures';
import { WEATHER_PARAMS, mixParams, noteActiveWeather, resolveWeather, type Weather, type WeatherParams } from './weather';

export type WorldKind = 'outdoor' | 'sky' | 'plain' | 'snowOnly';

export interface WorldOpts {
  kind: WorldKind;
  snow?: boolean;
  horizon?: number;
  weather?: Weather;
  phase?: DayPhase;
  density?: number;
  /** moon centre as fractions of W / H (default 0.72, 0.2) */
  moon?: { x: number; y: number };
  /** snowOnly: base depth for the snow layers */
  depth?: number;
}

/** Where each silhouette layer's baseline sits, as a fraction of the landscape height (from its top). */
const LAYER_F = [0.1, 0.22, 0.34, 0.54, 0.74];
export const DEFAULT_HORIZON = 0.45;

export function landscapeTop(horizon = DEFAULT_HORIZON): number { return H * (1 - horizon); }
export function groundY(horizon = DEFAULT_HORIZON): number {
  return Math.round(landscapeTop(horizon) + LAYER_F[4] * H * horizon);
}

const D = {
  sky: -1000, sun: -996, stars: -994, moon: -990, aurora: -980,
  layer: [-900, -890, -880, -860, -840], mist: [-897, -887, -877], windows: -879, smoke: -878,
  snowFar: -884, snowMid: -850, haze: -300, snowNear: -200, bokeh: -110,
};

const PHASE_CHECK_MS = 30_000;
const FADE_MS = 3000;

interface Tinted { obj: Phaser.GameObjects.Image; layer: number; mul?: number }
let starSheets = 0;
interface Star { img: Phaser.GameObjects.Image; base: number; tw: number; ph: number }

export class WorldBackdrop {
  readonly horizonY: number;
  private scene: Phaser.Scene;
  private opts: WorldOpts;
  private objs: Phaser.GameObjects.GameObject[] = [];
  private phaseNow: DayPhase;
  private look: Look;
  private from: Look | null = null;
  private to: Look;
  private fadeT = 1;
  private skyA?: Phaser.GameObjects.Image;   // current
  private skyB?: Phaser.GameObjects.Image;   // incoming (cross-fade)
  private stars: Star[] = [];
  /** all stars that don't twinkle, painted into one picture */
  private stillStars?: Phaser.GameObjects.Image;
  private moon?: Phaser.GameObjects.Image;
  private moonHalo?: Phaser.GameObjects.Image;
  private moonHalo2?: Phaser.GameObjects.Image;
  private moonGlow?: Phaser.GameObjects.Image;
  private sun?: Phaser.GameObjects.Image;
  private aurora?: Aurora;
  private tinted: Tinted[] = [];
  private mists: { img: Phaser.GameObjects.Image; k: number }[] = [];
  private windows?: Phaser.GameObjects.Image;
  private windowGlows: Phaser.GameObjects.Image[] = [];
  private smoke: Phaser.GameObjects.Particles.ParticleEmitter[] = [];
  private plainGlow?: Phaser.GameObjects.Image;
  private snow?: Snow;
  private haze?: Phaser.GameObjects.Image;
  private skyF = 0.6;
  private starsDirty = true;
  private starSheet = '';
  private wp: WeatherParams;
  private weatherNow: Weather;
  private weatherCheck = 0;
  private timer?: Phaser.Time.TimerEvent;
  private dead = false;

  constructor(scene: Phaser.Scene, opts: WorldOpts) {
    this.scene = scene;
    this.opts = opts;
    ensureWorldTextures(scene);
    const hz = opts.horizon ?? DEFAULT_HORIZON;
    this.horizonY = groundY(hz);
    this.phaseNow = opts.phase ?? phase();
    this.look = lookFor(this.phaseNow);
    this.to = this.look;
    this.weatherNow = resolveWeather(opts.weather);
    this.wp = { ...WEATHER_PARAMS[this.weatherNow] };

    const k = opts.kind;
    if (k === 'outdoor' || k === 'sky') this.buildSky(k === 'outdoor' ? landscapeTop(hz) : H * 0.78);
    if (k === 'outdoor') { this.buildLandscape(hz); this.buildGroundShade(this.horizonY); }
    if (k === 'plain') this.buildPlain();
    const wantSnow = opts.snow ?? (k !== 'plain');
    if (wantSnow) {
      const base = opts.depth;
      const depths = base !== undefined
        ? { far: base - 3, mid: base - 2, near: base - 1, bokeh: base }
        : { far: D.snowFar, mid: D.snowMid, near: D.snowNear, bokeh: D.bokeh };
      const density = opts.density ?? (k === 'plain' ? 0.6 : 1);
      this.snow = new Snow(scene, depths, this.look.snowTint, density, this.wp);
      if (k === 'outdoor' || k === 'sky') {
        this.haze = this.add(scene.add.image(0, 0, 'px').setOrigin(0).setDisplaySize(W, H).setDepth(D.haze).setAlpha(0));
      }
    }
    this.applyLook();
    this.timer = scene.time.addEvent({ delay: PHASE_CHECK_MS, loop: true, callback: () => this.checkPhase() });
    scene.events.on(Phaser.Scenes.Events.UPDATE, this.update, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
    scene.events.once(Phaser.Scenes.Events.DESTROY, this.destroy, this);
  }

  private add<T extends Phaser.GameObjects.GameObject>(o: T): T { this.objs.push(o); return o; }

  // ───────────── build ─────────────

  private buildSky(skyBottomY: number): void {
    const s = this.scene;
    this.skyF = Math.round((skyBottomY / H) * 100) / 100;
    for (const p of PHASES) ensureSky(s, p, this.skyF);
    this.skyA = this.add(s.add.image(0, 0, this.skyKey(this.phaseNow)).setOrigin(0).setDisplaySize(W, H).setDepth(D.sky));
    this.skyB = this.add(s.add.image(0, 0, this.skyKey(this.phaseNow)).setOrigin(0).setDisplaySize(W, H).setDepth(D.sky + 1).setAlpha(0));

    // warm horizon bloom behind the hills (dusk/dawn/night: a peach band under the stars)
    this.sun = this.add(s.add.image(W * 0.34, skyBottomY - 10, LOOK_TEX.bloom).setDisplaySize(1500, 560)
      .setBlendMode(Phaser.BlendModes.ADD).setDepth(D.sun));

    const r = rng(4242);
    const maxY = skyBottomY - 20;
    const key = `world.stars.${++starSheets}`;
    const sheet = s.textures.createCanvas(key, W, Math.max(1, Math.ceil(maxY + 12)))!, ctx = sheet.getContext();
    for (let i = 0; i < 300; i++) {
      const y = Math.pow(r(), 1.35) * maxY;
      const x = r() * W;
      const bright = r() < 0.05;
      const scale = bright ? 0.17 + r() * 0.14 : 0.03 + r() * 0.06;
      const horizonFade = 1 - 0.75 * Math.pow(y / maxY, 1.5);
      const base = (bright ? 0.95 : 0.35 + r() * 0.6) * horizonFade, tw = r() < 0.45 ? 0.0008 + r() * 0.002 : 0, ph = r() * 6.28;
      const tex = bright ? 'spark' : 'dot';
      if (tw) { this.stars.push({ img: this.add(s.add.image(x, y, tex).setDepth(D.stars).setScale(scale)), base, tw, ph }); continue; }
      const src = s.textures.get(tex).getSourceImage() as HTMLCanvasElement, w = src.width * scale, h = src.height * scale;
      ctx.globalAlpha = base; ctx.drawImage(src, x - w / 2, y - h / 2, w, h);
    }
    sheet.refresh();
    this.stillStars = this.add(s.add.image(0, 0, key).setOrigin(0).setDepth(D.stars));
    this.starSheet = key;

    const mx = W * (this.opts.moon?.x ?? 0.72), my = H * (this.opts.moon?.y ?? 0.2);
    // big soft moon: wide cool halo + tight warm halo + disc
    this.moonHalo = this.add(s.add.image(mx, my, LOOK_TEX.bloom).setDisplaySize(1150, 1150).setTint(0x9fc0ff)
      .setBlendMode(Phaser.BlendModes.ADD).setDepth(D.moon));
    this.moonHalo2 = this.add(s.add.image(mx, my, LOOK_TEX.bloom).setDisplaySize(420, 420).setTint(0xfff0cc)
      .setBlendMode(Phaser.BlendModes.ADD).setDepth(D.moon));
    this.moon = this.add(s.add.image(mx, my, TEX.moon).setScale(0.92).setDepth(D.moon + 1));
    this.moonGlow = this.add(s.add.image(mx, my, LOOK_TEX.bloom).setDisplaySize(230, 230).setTint(0xfff2d0)
      .setBlendMode(Phaser.BlendModes.ADD).setDepth(D.moon + 2));

    this.aurora = new Aurora(s, D.aurora, skyBottomY);
  }

  private buildLandscape(hz: number): void {
    const s = this.scene;
    const top = landscapeTop(hz);
    const L = H * hz;
    LAYERS.forEach((art, i) => {
      const baseY = top + LAYER_F[i] * L;
      const y0 = Math.round(baseY - art.base);
      const img = this.add(s.add.image(0, y0, art.key).setOrigin(0).setDepth(D.layer[i]));
      this.tinted.push({ obj: img, layer: i });
      const fillY = y0 + art.h - 1;
      if (fillY < H) {
        const rect = this.add(s.add.image(0, fillY, 'px').setOrigin(0).setDisplaySize(W, H - fillY + 2).setDepth(D.layer[i]));
        this.tinted.push({ obj: rect, layer: i, mul: LAYER_DARK[i] });
      }
      if (i < 3) {
        const m = this.add(s.add.image(0, baseY - 70, TEX.mist).setOrigin(0).setDisplaySize(W, 120).setDepth(D.mist[i]));
        this.mists.push({ img: m, k: [0.75, 0.55, 0.4][i] });
      }
      if (i === 2) {
        this.windows = this.add(s.add.image(0, y0, TEX.windows).setOrigin(0).setDepth(D.windows).setTint(FOCAL.warmWindow));
        for (const w of WINDOWS) {
          this.windowGlows.push(this.add(s.add.image(w.x, y0 + w.y, LOOK_TEX.bloom).setScale(0.2).setTint(0xffa13a)
            .setBlendMode(Phaser.BlendModes.ADD).setDepth(D.windows)));
        }
        for (const c of CHIMNEYS.filter((_, i) => i % 2 === 0)) {
          const e = this.add(s.add.particles(c.x, y0 + c.y, 'dot', {
            speedY: { min: -15, max: -9 },
            speedX: { min: 2, max: 6 },
            accelerationX: 1.5,
            scale: { start: 0.14, end: 0.62 },
            alpha: { start: 0.3, end: 0 },
            lifespan: 5600,
            frequency: 1300,
            tint: this.look.smokeTint,
          }).setDepth(D.smoke));
          e.fastForward(5600, 50);
          this.smoke.push(e);
        }
      }
    });
  }

  /** Cool blue shade creeping up the near snow (multiply), so the ground reads as painted volume, not a flat fill. */
  private buildGroundShade(y: number): void {
    const s = this.scene;
    if (!s.textures.exists('world.groundShade')) {
      const ct = s.textures.createCanvas('world.groundShade', 8, 256);
      if (ct) {
        const c = ct.getContext();
        const g = c.createLinearGradient(0, 0, 0, 256);
        g.addColorStop(0, 'rgb(255,255,255)'); g.addColorStop(0.35, 'rgb(236,242,255)'); g.addColorStop(1, 'rgb(176,194,232)');
        c.fillStyle = g; c.fillRect(0, 0, 8, 256);
        ct.refresh();
      }
    }
    this.add(s.add.image(0, y - 20, 'world.groundShade').setOrigin(0).setDisplaySize(W, H - y + 22)
      .setBlendMode(Phaser.BlendModes.MULTIPLY).setDepth(D.layer[4] + 1));
  }

  private buildPlain(): void {
    const s = this.scene;
    this.skyA = this.add(s.add.image(0, 0, TEX.plain(this.phaseNow)).setOrigin(0).setDisplaySize(W, H).setDepth(D.sky));
    this.skyB = this.add(s.add.image(0, 0, TEX.plain(this.phaseNow)).setOrigin(0).setDisplaySize(W, H).setDepth(D.sky + 1).setAlpha(0));
    this.plainGlow = this.add(s.add.image(W / 2, H * 0.45, 'glow').setDisplaySize(W * 1.6, H * 0.9)
      .setTint(FOCAL.warmWindow).setBlendMode(Phaser.BlendModes.ADD).setDepth(D.sun));
  }

  // ───────────── phase / look ─────────────

  private skyKey(p: DayPhase): string { return this.opts.kind === 'plain' ? TEX.plain(p) : TEX.sky(p, this.skyF); }

  private checkPhase(): void {
    if (this.opts.phase) return;
    const p = phase();
    if (p !== this.phaseNow) this.setPhase(p);
  }

  /** Cross-fade to a phase over ~3 s (also used by tests / debug). */
  setPhase(p: DayPhase, ms = FADE_MS): void {
    if (this.dead || p === this.phaseNow) return;
    this.phaseNow = p;
    this.from = this.look;
    this.to = lookFor(p);
    this.fadeT = 0;
    this.fadeMs = ms;
    if (this.skyA && this.skyB) {
      // freeze the currently visible blend into A, bring the new sky in on B
      if (this.skyB.alpha > 0.5) this.skyA.setTexture(this.skyB.texture.key).setDisplaySize(W, H);
      this.skyB.setTexture(this.skyKey(p)).setDisplaySize(W, H).setAlpha(0);
    }
  }
  private fadeMs = FADE_MS;

  private applyLook(): void {
    const L = this.look;
    const dim = 1 - this.wp.haze * 1.6;
    for (const t of this.tinted) t.obj.setTint(t.mul ? lerpColor(L.layers[t.layer], 0x000000, 1 - t.mul) : L.layers[t.layer]);
    for (const m of this.mists) m.img.setTint(L.skyBottom).setAlpha(L.mist * m.k);
    if (this.windows) this.windows.setAlpha(clamp01((L.windowGlow - 0.2) / 0.8));
    const glowA = clamp01((L.windowGlow - 0.5) / 0.5) * 0.7;
    for (const g of this.windowGlows) g.setAlpha(glowA).setVisible(glowA > 0.01);
    for (const e of this.smoke) e.particleTint = L.smokeTint;
    if (this.sun) this.sun.setTint(L.sunTint).setAlpha(L.sun * 0.8 * dim).setVisible(L.sun > 0.01);
    if (this.moon && this.moonHalo) {
      this.moon.setAlpha(L.moon * Math.max(0.25, dim)).setVisible(L.moon > 0.01);
      this.moonHalo.setAlpha(L.moon * 0.3 * dim).setVisible(L.moon > 0.01);
      this.moonHalo2?.setAlpha(L.moon * 0.34 * dim).setVisible(L.moon > 0.01);
      this.moonGlow?.setAlpha(L.moon * 0.32 * dim).setVisible(L.moon > 0.01);
    }
    if (this.plainGlow) this.plainGlow.setAlpha(L.plainGlow * 0.22);
    if (this.haze) this.haze.setTint(L.hazeTint);
    this.aurora?.setLevel(L.aurora * Math.max(0, dim));
    this.starsDirty = true;
  }

  // ───────────── per frame ─────────────

  private update(time: number, delta: number): void {
    if (this.dead) return;
    const dt = Math.min(delta, 100);

    if (this.fadeT < 1 && this.from) {
      this.fadeT = Math.min(1, this.fadeT + dt / this.fadeMs);
      const e = smooth(this.fadeT);
      this.look = mixLook(this.from, this.to, e);
      if (this.skyB) this.skyB.setAlpha(e);
      if (this.fadeT >= 1 && this.skyA && this.skyB) {
        this.skyA.setTexture(this.skyKey(this.phaseNow)).setDisplaySize(W, H);
        this.skyB.setAlpha(0);
        this.look = this.to;
        this.from = null;
      }
      this.applyLook();
    }

    // weather: re-evaluate the schedule once a second, ease params over a few seconds
    this.weatherCheck -= dt;
    if (this.weatherCheck <= 0) {
      this.weatherCheck = 1000;
      this.weatherNow = resolveWeather(this.opts.weather);
    }
    if (this.snow) {
      const target = WEATHER_PARAMS[this.weatherNow];
      const prevHaze = this.wp.haze;
      this.wp = mixParams(this.wp, target, 1 - Math.exp(-dt / 2600));
      this.snow.update(time, dt, this.wp, this.look.snowTint);
      if (this.haze) this.haze.setAlpha(this.wp.haze).setVisible(this.wp.haze > 0.005);
      if (Math.abs(prevHaze - this.wp.haze) > 0.0005 && this.fadeT >= 1) this.applyLook();
      noteActiveWeather(this.weatherNow);
    }

    const dirty = this.starsDirty || this.fadeT < 1;
    this.starsDirty = false;
    const shine = this.look.stars * (1 - this.wp.haze * 2);
    if (dirty || this.wp.haze > 0) this.stillStars?.setAlpha(Math.max(0, shine)).setVisible(shine > 0.01);
    if (shine > 0.01 || dirty) for (const s of this.stars) {
      const a = s.base * (0.55 + 0.45 * Math.sin(time * s.tw + s.ph)) * shine;
      s.img.setAlpha(a).setVisible(a > 0.01);
    }
    this.aurora?.update(time);
  }

  // ───────────── info / teardown ─────────────

  get destroyed(): boolean { return this.dead; }
  get weather(): Weather { return this.weatherNow; }
  get phase(): DayPhase { return this.phaseNow; }

  particleCount(): number {
    return (this.snow?.count() ?? 0) + this.smoke.reduce((n, e) => n + e.getAliveParticleCount(), 0);
  }

  destroy(): void {
    if (this.dead) return;
    this.dead = true;
    const ev = this.scene.events;
    ev.off(Phaser.Scenes.Events.UPDATE, this.update, this);
    ev.off(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
    ev.off(Phaser.Scenes.Events.DESTROY, this.destroy, this);
    this.timer?.remove(false);
    this.snow?.destroy();
    this.aurora?.destroy();
    this.objs.forEach((o) => o.destroy());
    if (this.starSheet) this.scene.sys.game?.textures?.remove(this.starSheet);
    this.objs = [];
    this.stars = [];
    this.tinted = [];
    this.smoke = [];
    this.windowGlows = [];
    noteActiveWeather(undefined);
  }
}

/** Soft colour for a foreground snow bank in the current phase. */
export function groundSnowTint(p: DayPhase = phase()): number {
  const L = lookFor(p);
  return lerpColor(L.layers[4], L.snowTint, 0.35);
}
