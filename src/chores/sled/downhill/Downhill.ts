/**
 * «Трассы» and «Бесконечная»: a top-down downhill ride. The sled follows the finger across the slope while the hill
 * scrolls up. Everything is pooled: edge rows, groomed strips, item sprites, trail marks and labels are recycled;
 * textures are baked once (downhill/art.ts).
 */
import Phaser from 'phaser';
import type { PlayOpts } from '../../../core/audio';
import { store } from '../../../core/save';
import { FOCAL, FONT_ROUND, FONT_UI, H, W, hex, lerpColor } from '../../../core/style';
import { pill } from '../../../core/ui';
import { DRES, bakeDownhill, bakeTopRider } from './art';
import { Course, DIFF, M, PU, TRACKS, type Diff, type Item, type PowerUp, type Scenery } from './tracks';

type Img = Phaser.GameObjects.Image;
type Txt = Phaser.GameObjects.Text;
type State = 'select' | 'count' | 'ride' | 'finish' | 'over' | 'result';

export interface Host {
  scene: Phaser.Scene;
  tt(key: string, vars?: Record<string, string | number>): string;
  hint(s: string): void;
  sfx(name: string, o?: PlayOpts): void;
  rows: { top: number; bottom: number; left: number; right: number };
  /** pay the day's stars through ChoreScene.complete (daily rules) */
  restart(data: Record<string, unknown>): void;
}

export interface DhSave { diff: Diff; flakes: number[]; best: Record<Diff, number>; bestScore: Record<Diff, number> }

export function loadDh(): DhSave {
  const st = (store.chore('sled').state ?? {}) as { dh?: Partial<DhSave> };
  const d = st.dh ?? {};
  const flakes = Array.from({ length: TRACKS.length }, (_, i) => d.flakes?.[i] ?? 0);
  return {
    diff: d.diff ?? 'normal', flakes,
    best: { easy: 0, normal: 0, hard: 0, ...(d.best ?? {}) },
    bestScore: { easy: 0, normal: 0, hard: 0, ...(d.bestScore ?? {}) },
  };
}

export function saveDh(fn: (d: DhSave) => void): DhSave {
  const d = loadDh();
  fn(d);
  const st = (store.chore('sled').state ?? {}) as Record<string, unknown>;
  store.setChoreState('sled', { ...st, dh: d });
  return d;
}

export const unlocked = (d: DhSave, i: number) => i === 0 || d.flakes[i - 1] > 0;

export interface DhOpts { mode: 'tracks' | 'endless'; track: number | null; fast: boolean; auto: boolean; q: number }

/** scenery colours: off-path snow, groomed path, props, night overlay (colour + alpha) */
const SC: Record<Scenery, { base: number; groom: number; prop: number; night: number; dark: number }> = {
  day: { base: 0xe3ecf7, groom: 0xffffff, prop: 0xffffff, night: 0, dark: 0x1d2333 },
  dusk: { base: 0xc7bddc, groom: 0xf2e6f0, prop: 0xdccde4, night: 0.24, dark: 0x2b2756 },
  night: { base: 0x93a9cf, groom: 0xc9dbf3, prop: 0xa6bad6, night: 0.46, dark: 0x0e1a4a },
  village: { base: 0xa9b4d8, groom: 0xe1e6f6, prop: 0xbcc8de, night: 0.36, dark: 0x16293f },
};
const PU_T: Record<PowerUp, number> = { magnet: 8, scarf: 20, turbo: 3.5, slow: 5 };
const PU_COL: Record<PowerUp, number> = { magnet: 0xd8434e, scarf: 0x79ade0, turbo: 0xf28c28, slow: 0x4f8f5f };
const ROW = 64, STRIP = 32;

interface EdgeRow { i: number; y: number; jy: number; bl: Img; br: Img; tl: Img; tr: Img; t2: Img }
interface Strip { i: number; y: number; img: Img }
interface Float { t: Txt; busy: boolean }

export class Downhill {
  private s: Phaser.Scene;
  private st: State = 'count';
  private course!: Course;
  private save: DhSave;
  private diff: Diff;
  private gt = 0;
  private stateT = 0;
  // rider
  private x = W / 2;
  private y = 420;
  private vx = 0;
  private v = 0;
  private camY = 0;
  private sledSY = H * 0.3;
  private air = 0;
  private airT = 1;
  private trick = 0;
  private trickN = 0;
  private spin = 0;
  private stun = 0;
  private invuln = 0;
  private wob = 0;
  private holding = false;
  private px = W / 2;
  private onIce = false;
  private inDrift = false;
  private trailAt = 0;
  private edgeSnd = 0;
  // run
  private hearts = 3;
  private shield = 0;
  private pu: Record<PowerUp, number> = { magnet: 0, scarf: 0, turbo: 0, slow: 0 };
  private combo = 0;
  private comboT = 0;
  private bonus = 0;
  private ginger = 0;
  private got = 0;
  private gates = 0;
  private gatesMissed = 0;
  private crashes = 0;
  private best = 0;
  private newRecord = false;
  private seen = new Set<string>();
  private hintT = 0;
  private hudT = 0;
  private head = 0;
  private tail = 0;
  // scenery
  private sc: Scenery = 'day';
  private scFrom = SC.day;
  private scK = 1;
  private cur = { ...SC.day };
  // display
  private base!: Phaser.GameObjects.TileSprite;
  private strips: Strip[] = [];
  private edges: EdgeRow[] = [];
  private pools = new Map<string, Img[]>();
  private rider!: Img;
  private shadow!: Img;
  private ring!: Img;
  private lampGlow!: Img;
  private night!: Img;
  private trail: Img[] = [];
  private trailI = 0;
  private floats: Float[] = [];
  private spray!: Phaser.GameObjects.Particles.ParticleEmitter;
  private puff!: Phaser.GameObjects.Particles.ParticleEmitter;
  private sparks!: Phaser.GameObjects.Particles.ParticleEmitter;
  private confetti!: Phaser.GameObjects.Particles.ParticleEmitter;
  private hud!: Phaser.GameObjects.Container;
  private distTxt?: Txt;
  private bestTxt?: Txt;
  private countTxt!: Txt;
  private comboTxt!: Txt;
  private heartImgs: Img[] = [];
  private puIcons: Partial<Record<PowerUp, Img>> = {};
  private progDot?: Img;
  private prog = { x0: 0, x1: 0 };
  private cards: [number, number][] = [];
  private api: Record<string, unknown> = {};
  private forceAuto: boolean;

  constructor(private host: Host, private o: DhOpts) {
    this.s = host.scene;
    this.save = loadDh();
    this.diff = this.save.diff;
    this.forceAuto = o.auto;
    bakeDownhill(this.s);
    const tIdx = o.mode === 'tracks' ? (o.track ?? this.lastUnlocked()) : null;
    const tr = tIdx !== null ? TRACKS[tIdx] : undefined;
    const seed = tr ? tr.seed * 7919 + ({ easy: 1, normal: 2, hard: 3 } as const)[this.diff] : (Date.now() & 0xffffff);
    this.course = new Course({ mode: tr ? 'track' : 'endless', track: tr, diff: this.diff, fast: o.fast, seed });
    this.best = this.save.best[this.diff];
    this.sc = this.course.spec(this.y).scenery;
    this.scFrom = SC[this.sc];
    this.cur = { ...SC[this.sc] };

    this.buildWorld();
    this.buildHud();
    this.camY = this.y - this.sledSY;
    this.course.ensure(this.camY + H + 1200);
    this.layout(true);
    this.applyScenery();

    const inp = this.s.input;
    inp.on('pointerdown', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (over && over.length) return;
      this.holding = true; this.px = p.x;
      if (this.st === 'ride' && this.air > 0 && this.trick <= 0) this.startTrick();
    });
    inp.on('pointermove', (p: Phaser.Input.Pointer) => { if (p.isDown) this.px = p.x; });
    inp.on('pointerup', () => { this.holding = false; });
    inp.on('pointerupoutside', () => { this.holding = false; });
    const onUpdate = (_t: number, dt: number) => this.tick(Math.min(dt, 100) / 1000);
    this.s.events.on('update', onUpdate);
    this.s.events.once('shutdown', () => this.s.events.off('update', onUpdate));

    if (o.mode === 'tracks' && o.track === null) this.openSelect();
    else { this.st = 'count'; this.host.hint(this.host.tt(o.mode === 'endless' ? 'dh.goEndless' : 'dh.goTrack', { n: (tIdx ?? 0) + 1 })); }
    this.exposeInit(tIdx);
  }

  private lastUnlocked(): number {
    let i = 0;
    while (i + 1 < TRACKS.length && unlocked(this.save, i + 1)) i++;
    return i;
  }

  // ════════════════════════════ build ════════════════════════════

  private img(key: string, depth: number): Img {
    return this.s.add.image(0, 0, key).setDepth(depth).setVisible(false);
  }

  private acquire(key: string, depth: number): Img {
    const f = this.pools.get(key);
    const im = f && f.length ? f.pop()! : this.s.add.image(0, 0, key);
    return im.setDepth(depth).setVisible(true).setAlpha(1).setRotation(0).setBlendMode(Phaser.BlendModes.NORMAL);
  }

  private release(im: Img | undefined): void {
    if (!im) return;
    im.setVisible(false);
    const key = im.texture.key;
    let f = this.pools.get(key);
    if (!f) { f = []; this.pools.set(key, f); }
    f.push(im);
  }

  private prewarm(key: string, n: number): void {
    const f: Img[] = this.pools.get(key) ?? [];
    for (let i = 0; i < n; i++) f.push(this.img(key, 0));
    this.pools.set(key, f);
  }

  private buildWorld(): void {
    const s = this.s;
    this.base = s.add.tileSprite(0, 0, W, H, 'sled.dh.snow').setOrigin(0).setDepth(50);
    const nS = Math.ceil((H + 500) / STRIP) + 1;
    for (let i = 0; i < nS; i++) this.strips.push({ i: -999, y: 0, img: s.add.image(0, 0, 'sled.dh.groom').setDepth(60).setAlpha(0.92) });
    const nE = Math.ceil((H + 500) / ROW) + 1;
    for (let i = 0; i < nE; i++) {
      this.edges.push({
        i: -999, y: 0, jy: 0,
        bl: s.add.image(0, 0, 'sled.dh.bank').setScale(1 / DRES), br: s.add.image(0, 0, 'sled.dh.bank').setScale(-1 / DRES, 1 / DRES),
        tl: s.add.image(0, 0, 'sled.dh.fir'), tr: s.add.image(0, 0, 'sled.dh.fir'), t2: s.add.image(0, 0, 'sled.dh.fir'),
      });
    }
    for (let i = 0; i < 56; i++) this.trail.push(s.add.image(0, -100, 'dot').setDepth(75).setAlpha(0).setDisplaySize(7, 12));
    this.prewarm('sled.dh.fir', 24); this.prewarm('sled.dh.stump', 12); this.prewarm('sled.dh.ginger', 16);
    this.prewarm('star', 12); this.prewarm('glow', 24);

    const kid = store.get().kid ?? { body: 'girl' as const, outfit: {} };
    const ofit = kid.outfit as Record<string, string | undefined>;
    const key = bakeTopRider(s, {
      body: kid.body, hat: ofit.hat ?? 'hat.pompom.red', scarf: ofit.scarf ?? 'scarf.stripe', mitten: ofit.mittens ?? 'mittens.red',
      coat: ofit.coat ?? 'coat.padded.red', boot: ofit.boots ?? 'boots.valenki.grey',
    });
    this.shadow = s.add.image(0, 0, 'dot').setTint(0x5a6c9a).setAlpha(0.35).setDepth(80);
    this.rider = s.add.image(0, 0, key).setOrigin(0.5, 0.42).setScale(0.95 / DRES);
    this.ring = s.add.image(0, 0, 'sled.dh.ring').setBlendMode(Phaser.BlendModes.ADD).setTint(0xbfe0ff).setDepth(820).setVisible(false).setScale(1.05);
    this.night = s.add.image(0, 0, 'px').setOrigin(0).setDisplaySize(W, H).setDepth(800).setAlpha(0);
    this.lampGlow = s.add.image(0, 0, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(FOCAL.warmWindow).setDepth(805).setDisplaySize(460, 460).setAlpha(0);

    const snow = 0xf4f7fb;
    this.spray = s.add.particles(0, 0, 'dot', {
      speedX: { min: -90, max: 90 }, speedY: { min: -260, max: -120 }, scale: { start: 0.32, end: 0.05 },
      alpha: { start: 0.9, end: 0 }, lifespan: { min: 260, max: 520 }, tint: snow, emitting: false,
    }).setDepth(700);
    this.puff = s.add.particles(0, 0, 'dot', {
      speed: { min: 50, max: 220 }, scale: { start: 0.62, end: 0.08 }, alpha: { start: 0.95, end: 0 },
      lifespan: { min: 380, max: 760 }, tint: snow, emitting: false,
    }).setDepth(700);
    this.sparks = s.add.particles(0, 0, 'spark', {
      speed: { min: 60, max: 200 }, scale: { start: 0.55, end: 0 }, lifespan: { min: 320, max: 620 }, rotate: { min: 0, max: 180 },
      tint: FOCAL.gold, blendMode: 'ADD', emitting: false,
    }).setDepth(830);
    this.confetti = s.add.particles(0, 0, 'spark', {
      speed: { min: 160, max: 420 }, angle: { min: 200, max: 340 }, gravityY: 420, scale: { start: 0.7, end: 0.2 },
      lifespan: { min: 900, max: 1500 }, rotate: { min: 0, max: 360 }, tint: [FOCAL.gold, FOCAL.ornamentRed, 0x79ade0, 0x4f8f5f, 0xffffff],
      emitting: false,
    }).setDepth(1600);
    for (let i = 0; i < 6; i++) {
      const t = s.add.text(0, 0, '', {
        fontFamily: FONT_ROUND, fontSize: '40px', color: hex(FOCAL.gold), fontStyle: 'bold', stroke: hex(FOCAL.ink), strokeThickness: 6,
      }).setOrigin(0.5).setDepth(1500).setVisible(false);
      this.floats.push({ t, busy: false });
    }
  }

  private buildHud(): void {
    const s = this.s, r = this.host.rows;
    this.hud = s.add.container(0, 0).setDepth(2000).setBlendMode(Phaser.BlendModes.NORMAL);
    const txt = (x: number, y: number, size: number, color: number = FOCAL.snow) => s.add.text(x, y, '', {
      fontFamily: FONT_UI, fontSize: `${size}px`, color: hex(color), fontStyle: 'bold', stroke: hex(FOCAL.ink), strokeThickness: 5,
    }).setOrigin(0.5);
    // counter pill (top right): gingerbread (endless) / stars (tracks)
    const cx = r.right - 104, cy = r.top + 38;
    const g = s.add.graphics();
    g.fillStyle(FOCAL.ink, 0.55); g.fillRoundedRect(cx - 104, cy - 38, 208, 76, 38);
    const icon = this.o.mode === 'endless'
      ? s.add.image(cx - 62, cy, 'sled.dh.ginger').setScale(0.7 / DRES)
      : s.add.image(cx - 62, cy, 'star').setTint(FOCAL.gold).setScale(0.62);
    this.countTxt = s.add.text(cx - 32, cy + 1, '0', { fontFamily: FONT_UI, fontSize: '32px', color: hex(FOCAL.snow), fontStyle: 'bold' }).setOrigin(0, 0.5);
    this.comboTxt = txt(W / 2, r.top + 196, 30, FOCAL.gold).setAlpha(0);
    this.hud.add([g, icon, this.countTxt, this.comboTxt]);
    if (this.o.mode === 'endless') {
      this.distTxt = txt(W / 2, r.top + 40, 50);
      this.bestTxt = txt(W / 2, r.top + 88, 24, 0xdfe8f5);
      this.hud.add([this.distTxt, this.bestTxt]);
      for (let i = 0; i < 3; i++) {
        const h = s.add.image(r.left + 128 + i * 48, r.top + 38, 'sled.dh.heart').setScale(0.9 / DRES).setTint(FOCAL.ornamentRed);
        this.heartImgs.push(h);
        this.hud.add(h);
      }
      PU.forEach((k, i) => {
        const im = s.add.image(W / 2 - 135 + i * 90, r.bottom - 60, `sled.dh.pu.${k}`).setScale(0.8 / DRES).setVisible(false);
        this.puIcons[k] = im;
        this.hud.add(im);
      });
    } else {
      const py = r.bottom - 6, x0 = W / 2 - 170, x1 = W / 2 + 170;
      this.prog = { x0, x1 };
      const pg = s.add.graphics();
      pg.fillStyle(FOCAL.ink, 0.35); pg.fillRoundedRect(x0 - 14, py - 9, x1 - x0 + 28, 18, 9);
      pg.fillStyle(FOCAL.snow, 0.55); pg.fillRoundedRect(x0, py - 2, x1 - x0, 4, 2);
      const fl = s.add.image(x1, py - 4, 'sled.dh.flagR').setOrigin(0.36, 0.92).setScale(0.45 / DRES);
      this.progDot = s.add.image(x0, py, this.rider.texture.key).setScale(0.22 / DRES).setRotation(-Math.PI / 2);
      this.hud.add([pg, fl, this.progDot]);
    }
    this.updateHud(true);
  }

  // ════════════════════════════ layout (positions every frame, path rows recycled) ════════════════════════════

  private rnd(i: number, k: number): number {
    let h = (i * 374761393 + k * 668265263) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  private tallDepth(sy: number): number { return 300 + sy * 0.2; }

  private layout(force = false): void {
    const C = this.course, cam = this.camY;
    this.base.setTilePosition(0, cam);
    const top = Math.floor((cam - 220) / STRIP);
    const nS = this.strips.length;
    this.strips.forEach((sp, idx) => {
      if (force || sp.i < top) {
        sp.i = force ? top + idx : sp.i + nS;
        sp.y = sp.i * STRIP;
        const c = C.center(sp.y), hw = C.halfW(sp.y);
        const slope = (C.center(sp.y + 20) - C.center(sp.y - 20)) / 40;
        sp.img.setPosition(c, 0).setDisplaySize(hw * 2 + 70, STRIP + 4).setRotation(-Math.atan(slope)).setTint(this.cur.groom);
      }
      sp.img.setY(sp.y - cam);
    });
    const etop = Math.floor((cam - 260) / ROW);
    for (const e of this.edges) {
      if (force || e.i < etop) {
        const i = force ? etop + this.edges.indexOf(e) : e.i + this.edges.length;
        this.placeEdge(e, i);
      }
      const sy = e.y - cam;
      e.bl.setY(sy + e.jy).setDepth(this.tallDepth(sy) - 2);
      e.br.setY(sy - e.jy).setDepth(this.tallDepth(sy) - 2);
      e.tl.setY(sy - 20).setDepth(this.tallDepth(sy));
      e.tr.setY(sy + 14).setDepth(this.tallDepth(sy + 14));
      e.t2.setY(sy + 30).setDepth(this.tallDepth(sy + 30));
    }
  }

  private placeEdge(e: EdgeRow, i: number): void {
    const C = this.course;
    e.i = i; e.y = i * ROW;
    const c = C.center(e.y), hw = C.halfW(e.y);
    const r = (k: number) => this.rnd(i, k);
    const prop = this.cur.prop;
    // irregular banks: jittered, tilted, some rows skipped, so the edge reads as drifted snow rather than a stack
    e.jy = (r(9) - 0.5) * 34;
    e.bl.setX(c - hw - 26 - r(1) * 22).setScale((0.7 + r(2) * 0.6) / DRES, (0.6 + r(13) * 0.5) / DRES)
      .setRotation((r(11) - 0.5) * 0.9).setVisible(r(12) < 0.8).setTint(prop);
    e.br.setX(c + hw + 26 + r(3) * 22).setScale(-(0.7 + r(4) * 0.6) / DRES, (0.6 + r(14) * 0.5) / DRES)
      .setRotation((r(15) - 0.5) * 0.9).setVisible(r(16) < 0.8).setTint(prop);
    const tree = (im: Img, x: number, k: number, chance: number) => {
      const on = r(k) < chance && x > -90 && x < W + 90;
      im.setVisible(on);
      if (on) im.setX(x).setScale((0.75 + r(k + 1) * 0.55) / DRES).setRotation(r(k + 2) * 6.28).setTint(lerpColor(prop, 0x9fb2c8, r(k + 3) * 0.3));
    };
    tree(e.tl, c - hw - 95 - r(5) * 70, 10, 0.8);
    tree(e.tr, c + hw + 95 + r(6) * 70, 20, 0.8);
    const side = r(7) < 0.5 ? -1 : 1;
    tree(e.t2, c + side * (hw + 210 + r(8) * 120), 30, 0.7);
  }

  // ════════════════════════════ items ════════════════════════════

  private show(it: Item): void {
    const tall = 300;
    switch (it.k) {
      case 'tree': it.img = this.acquire('sled.dh.fir', tall).setScale(it.s / DRES).setRotation(it.x * 0.7); break;
      case 'stump': it.img = this.acquire('sled.dh.stump', tall).setScale(it.s / DRES); break;
      case 'ramp': it.img = this.acquire('sled.dh.ramp', 70).setScale(1 / DRES); break;
      case 'ice': it.img = this.acquire('sled.dh.ice', 66).setScale(it.s, 1).setAlpha(0.95); break;
      case 'drift': it.img = this.acquire('sled.dh.drift', 72).setScale(it.s / DRES); break;
      case 'ginger':
      case 'star': {
        it.img = it.k === 'star' ? this.acquire('star', tall).setTint(FOCAL.gold).setScale(0.7) : this.acquire('sled.dh.ginger', tall).setScale(0.85 / DRES);
        it.glow = this.acquire('glow', 810).setBlendMode(Phaser.BlendModes.ADD).setTint(it.k === 'star' ? FOCAL.gold : FOCAL.warmWindow).setDisplaySize(120, 120);
        break;
      }
      case 'gate': {
        const k = it.v ? 'sled.dh.flagB' : 'sled.dh.flagR';
        it.img = this.acquire(k, tall).setOrigin(0.36, 0.92).setScale(1 / DRES);
        it.img2 = this.acquire(k, tall).setOrigin(0.36, 0.92).setScale(1 / DRES);
        break;
      }
      case 'lamp':
        it.img = this.acquire('sled.dh.lamp', tall).setScale(1 / DRES);
        it.glow = this.acquire('glow', 810).setBlendMode(Phaser.BlendModes.ADD).setTint(FOCAL.warmWindow).setDisplaySize(380, 380);
        break;
      case 'roof':
        it.img = this.acquire('sled.dh.roof', tall).setScale((it.v ? -1 : 1) * it.s / DRES, it.s / DRES);
        it.glow = this.acquire('glow', 810).setBlendMode(Phaser.BlendModes.ADD).setTint(FOCAL.warmWindow).setDisplaySize(300, 200);
        break;
      case 'pu':
        it.img = this.acquire(`sled.dh.pu.${PU[it.v]}`, tall).setScale(1 / DRES);
        it.glow = this.acquire('glow', 810).setBlendMode(Phaser.BlendModes.ADD).setTint(PU_COL[PU[it.v]]).setDisplaySize(150, 150);
        break;
      case 'check':
      case 'finish':
        it.img = this.acquire('sled.dh.banner', 320).setScale(1 / DRES).setTint(it.k === 'check' ? 0xffe2a0 : 0xffffff);
        break;
    }
    const im = it.img as Img | undefined;
    if (im && it.k !== 'gate') im.setOrigin(0.5, 0.5);
    if (im && (it.k === 'tree' || it.k === 'stump' || it.k === 'roof' || it.k === 'drift' || it.k === 'ramp')) im.setTint(this.cur.prop);
  }

  private hide(it: Item): void {
    this.release(it.img as Img | undefined); this.release(it.img2 as Img | undefined); this.release(it.glow as Img | undefined);
    it.img = it.img2 = it.glow = undefined;
  }

  private updateItems(dt: number): void {
    const C = this.course, cam = this.camY, items = C.items;
    if (this.o.mode === 'endless') C.ensure(cam + H + 1200);
    while (this.tail < items.length && items[this.tail].y < cam + H + 320) { const it = items[this.tail++]; if (!it.done) this.show(it); }
    while (this.head < this.tail && items[this.head].y < cam - 260) this.hide(items[this.head++]);
    if (this.head > 300) { items.splice(0, this.head); this.tail -= this.head; this.head = 0; }

    const d = DIFF[this.diff];
    const ground = this.air <= 0;
    const riding = this.st === 'ride';
    this.onIce = false; this.inDrift = false;
    const night = this.cur.night;
    for (let n = this.head; n < this.tail; n++) {
      const it = items[n];
      const sy = it.y - cam;
      const im = it.img as Img | undefined;
      if (im) {
        im.setPosition(it.x, sy);
        if (im.depth >= 300) im.setDepth(this.tallDepth(sy + (it.k === 'tree' ? 18 : 0)));
      }
      const dx = this.x - it.x, dy = this.y - it.y;
      switch (it.k) {
        case 'ginger': case 'star': {
          if (it.done) break;
          if (this.pu.magnet > 0 && riding && Math.abs(dy) < 280 && Math.abs(dx) < 300) {
            const k = Math.min(1, dt * 7);
            it.x += dx * k; it.y += dy * k;
          }
          const bob = 1 + Math.sin(this.gt * 5 + it.y * 0.01) * 0.08;
          im?.setScale((it.k === 'star' ? 0.7 : 0.85 / DRES) * bob);
          (it.glow as Img | undefined)?.setPosition(it.x, sy).setAlpha(0.3 + night * 0.6);
          if (riding && dx * dx + dy * dy < 46 * 46) this.collect(it);
          break;
        }
        case 'tree': case 'stump': {
          if (it.done || !riding) break;
          const rr = (it.r * it.s + 18) * d.hit;
          if (ground && Math.abs(dy) < rr && Math.abs(dx) < rr && dx * dx + dy * dy < rr * rr) {
            if (this.pu.turbo > 0) this.smash(it);
            else if (this.invuln <= 0) this.crash(it);
          } else if (!it.passed && dy > 10) {
            it.passed = true;
            if (Math.abs(dx) < rr + 46 && ground && this.invuln <= 0 && this.stun <= 0) this.nearMiss();
          }
          break;
        }
        case 'ramp':
          if (!it.done && riding && ground && Math.abs(dy) < 44 && Math.abs(dx) < 72) { it.done = true; this.jump(); }
          break;
        case 'ice':
          if (ground && (dx / (100 * it.s)) ** 2 + (dy / 56) ** 2 < 1) this.onIce = true;
          break;
        case 'drift':
          if (ground && (dx / (88 * it.s)) ** 2 + (dy / (40 * it.s)) ** 2 < 1) this.inDrift = true;
          break;
        case 'gate': {
          (im as Img).setPosition(it.x - it.gw, sy);
          (it.img2 as Img).setPosition(it.x + it.gw, sy).setDepth(this.tallDepth(sy));
          if (!it.passed && riding && dy > 0) {
            it.passed = true;
            if (Math.abs(dx) < it.gw) this.gatePass(it); else this.gateMiss(it);
          }
          break;
        }
        case 'lamp': {
          const fl = 0.92 + Math.sin(this.gt * 9 + it.y) * 0.04;
          (it.glow as Img | undefined)?.setPosition(it.x, sy).setAlpha((0.15 + night * 1.1) * fl);
          break;
        }
        case 'roof': (it.glow as Img | undefined)?.setPosition(it.x + (it.v ? -60 : 60), sy + 40).setAlpha(night * 1.2); break;
        case 'pu': {
          if (it.done) break;
          im?.setScale((1 + Math.sin(this.gt * 4) * 0.06) / DRES);
          (it.glow as Img | undefined)?.setPosition(it.x, sy).setAlpha(0.55 + night * 0.4);
          if (riding && dx * dx + dy * dy < 54 * 54) this.power(it);
          break;
        }
        case 'check': if (!it.passed && dy > 0) { it.passed = true; this.checkpoint(it.v); } break;
        case 'finish': if (!it.passed && dy > 0 && riding) { it.passed = true; this.finishLine(); } break;
      }
    }
  }

  // ════════════════════════════ events ════════════════════════════

  private float(x: number, y: number, text: string, color: number = FOCAL.gold, size = 40): void {
    const f = this.floats.find((q) => !q.busy) ?? this.floats[0];
    this.s.tweens.killTweensOf(f.t);
    f.busy = true;
    f.t.setText(text).setColor(hex(color)).setFontSize(size).setPosition(x, y).setAlpha(1).setScale(0.6).setVisible(true);
    this.s.tweens.add({ targets: f.t, scale: 1, duration: 180, ease: 'Back.easeOut' });
    this.s.tweens.add({ targets: f.t, y: y - 110, alpha: 0, delay: 250, duration: 900, ease: 'Cubic.easeOut', onComplete: () => { f.busy = false; f.t.setVisible(false); } });
  }

  private get mult(): number { return 1 + Math.min(3, Math.floor(this.combo / 4)); }

  private addCombo(n = 1): void {
    this.combo += n;
    this.comboT = 3.5;
    this.comboTxt.setText(this.host.tt('dh.combo', { m: this.mult, n: this.combo })).setAlpha(1);
    this.s.tweens.killTweensOf(this.comboTxt);
    this.comboTxt.setScale(1.25);
    this.s.tweens.add({ targets: this.comboTxt, scale: 1, duration: 220, ease: 'Back.easeOut' });
  }

  private collect(it: Item): void {
    it.done = true;
    this.hide(it);
    const sy = it.y - this.camY;
    this.sparks.emitParticleAt(it.x, sy, 7);
    if (it.k === 'star') this.got++; else { this.ginger++; this.got++; this.bonus += 10 * this.mult; }
    this.host.sfx('star', { volume: 0.2, pitch: 1 + Math.min(10, this.combo) * 0.05 });
    this.updateHud(true);
  }

  private nearMiss(): void {
    this.addCombo();
    this.bonus += 15 * this.mult;
    this.float(this.x, this.sledSY - 70, this.host.tt('dh.close'), 0xbfe0ff, 34);
    this.host.sfx('whoosh', { volume: 0.18, pitch: 1.5 });
  }

  private smash(it: Item): void {
    it.done = true;
    this.hide(it);
    this.puff.emitParticleAt(it.x, it.y - this.camY, 14);
    this.bonus += 5;
    this.host.sfx('crunch', { volume: 0.3, pitch: 1.2 });
  }

  private crash(it: Item): void {
    it.done = true;
    if (this.shield > 0) {
      this.shield = 0; this.invuln = 1.0;
      this.ring.setVisible(false);
      this.sparks.emitParticleAt(this.x, this.sledSY, 16);
      this.float(this.x, this.sledSY - 80, this.host.tt('dh.saved'), 0xbfe0ff, 34);
      this.host.sfx('pop', { volume: 0.3 });
      return;
    }
    this.crashes++;
    this.combo = 0; this.comboT = 0; this.comboTxt.setAlpha(0);
    this.stun = 0.75; this.invuln = 1.9; this.spin = 0;
    this.v *= 0.35;
    this.vx = Math.sign(this.x - it.x || 1) * 280;
    this.puff.emitParticleAt(this.x, this.sledSY, 18);
    this.host.sfx('thud', { volume: 0.32 });
    this.host.sfx('crunch', { volume: 0.3, pitch: 0.8 });
    if (this.o.mode === 'endless') {
      this.hearts--;
      const h = this.heartImgs[this.hearts];
      if (h) { this.s.tweens.add({ targets: h, scale: 1.6 / DRES, alpha: 0.25, duration: 260, yoyo: false }); h.setTint(0x55607a); }
      if (this.hearts <= 0) this.gameOver();
    }
  }

  private jump(): void {
    this.airT = this.air = 0.55 + this.v / 1100;
    this.trick = 0; this.trickN = 0;
    this.spray.emitParticleAt(this.x, this.sledSY + 20, 10);
    this.host.sfx('whoosh', { volume: 0.3, pitch: 1.2 });
    if (!this.seen.has('trick')) { this.seen.add('trick'); this.say('dh.hintTrick'); }
  }

  private startTrick(): void {
    this.trick = 0.42;
    this.host.sfx('whoosh', { volume: 0.2, pitch: 1.6 });
  }

  private land(): void {
    this.spray.emitParticleAt(this.x, this.sledSY + 20, 12);
    this.host.sfx('crunch', { volume: 0.22 });
    if (this.trick > 0) { this.wob = 1; this.host.sfx('thud', { volume: 0.12 }); this.trick = 0; this.spin = 0; }
    if (this.trickN > 0) {
      this.addCombo(this.trickN * 2);
      this.bonus += 50 * this.trickN * this.mult;
      this.float(this.x, this.sledSY - 90, this.host.tt(this.trickN > 1 ? 'dh.trick2' : 'dh.trick'), FOCAL.gold, 44);
      this.sparks.emitParticleAt(this.x, this.sledSY, 12);
      this.host.sfx('sparkle', { volume: 0.25 });
    }
    this.trickN = 0;
  }

  private gatePass(it: Item): void {
    this.gates++;
    this.addCombo();
    this.bonus += 20 * this.mult;
    this.float(it.x, it.y - this.camY - 60, '✓', 0x9fe0b0, 46);
    this.host.sfx('ding', { volume: 0.22, pitch: 1 + Math.min(8, this.combo) * 0.05 });
  }

  private gateMiss(it: Item): void {
    this.gatesMissed++;
    this.combo = 0; this.comboTxt.setAlpha(0);
    this.float(it.x, it.y - this.camY - 60, this.host.tt('dh.missed'), 0xffb0b0, 32);
    this.host.sfx('wrong', { volume: 0.15 });
  }

  private power(it: Item): void {
    it.done = true;
    this.hide(it);
    const k = PU[it.v];
    this.pu[k] = PU_T[k];
    if (k === 'scarf') { this.shield = PU_T.scarf; this.ring.setVisible(true); }
    this.sparks.emitParticleAt(this.x, this.sledSY, 14);
    this.float(this.x, this.sledSY - 90, this.host.tt(`dh.pu.${k}`), PU_COL[k], 40);
    this.host.sfx('magic', { volume: 0.3 });
    this.updateHud(true);
  }

  private checkpoint(n: number): void {
    const m = Math.round((n * this.course.checkU) / M);
    this.float(W / 2, this.sledSY + 160, this.host.tt('dh.check', { m }), 0xffe2a0, 52);
    this.confetti.emitParticleAt(W / 2, this.sledSY + 200, 26);
    this.host.sfx('chime', { volume: 0.3 });
    this.host.sfx('jingle', { volume: 0.2 });
  }

  private say(key: string): void { this.host.hint(this.host.tt(key)); this.hintT = 3.2; }

  private gameOver(): void {
    this.st = 'over'; this.stateT = 0;
    const dist = Math.floor(this.course.metres(this.y));
    const score = dist + Math.round(this.bonus);
    this.newRecord = dist > this.best;
    this.save = saveDh((d) => {
      d.best[this.diff] = Math.max(d.best[this.diff], dist);
      d.bestScore[this.diff] = Math.max(d.bestScore[this.diff], score);
    });
    this.host.hint('');
    this.s.time.delayedCall(1100, () => this.showEndless(dist, score));
  }

  private finishLine(): void {
    this.st = 'finish'; this.stateT = 0;
    this.confetti.emitParticleAt(W / 2, this.sledSY + 120, 40);
    this.host.sfx('jingle', { volume: 0.3 });
    this.host.sfx('magic', { volume: 0.3 });
    this.host.hint('');
    const C = this.course;
    const total = C.totalPick + C.totalGates;
    const ratio = total ? (this.got + this.gates) / total : 1;
    const flakes = 1 + (ratio >= 0.5 && this.crashes <= 2 ? 1 : 0) + (ratio >= 0.8 && this.crashes === 0 ? 1 : 0);
    const idx = this.o.track ?? 0;
    this.save = saveDh((d) => { d.flakes[idx] = Math.max(d.flakes[idx], flakes); });
    this.s.time.delayedCall(1300, () => this.showTrackResult(idx, flakes));
  }

  // ════════════════════════════ frame ════════════════════════════

  private autoTarget(): number {
    const C = this.course, y = this.y;
    const c = C.center(y + 150), hw = C.halfW(y + 150);
    let bestX = this.x, bestCost = Infinity;
    for (let cx = c - hw + 50; cx <= c + hw - 50; cx += 18) {
      let cost = Math.abs(cx - this.x) * 0.0015 + Math.abs(cx - c) * 0.0008;
      for (let n = this.head; n < this.tail; n++) {
        const it = C.items[n];
        const ahead = it.y - y;
        if (ahead < -10 || ahead > 520 || it.done) continue;
        const w = 1.4 - ahead / 520;
        if (it.k === 'tree' || it.k === 'stump') cost += Math.max(0, 1 - Math.abs(cx - it.x) / (it.r * it.s + 70)) * 6 * w;
        else if (it.k === 'drift') cost += Math.max(0, 1 - Math.abs(cx - it.x) / (95 * it.s)) * 2 * w;
        else if (it.k === 'gate') cost += Math.abs(cx - it.x) > it.gw - 30 ? 3 * w : 0;
        else if (it.k === 'ginger' || it.k === 'star' || it.k === 'pu' || it.k === 'ramp') cost -= Math.max(0, 1 - Math.abs(cx - it.x) / 80) * 0.6 * w;
      }
      if (cost < bestCost) { bestCost = cost; bestX = cx; }
    }
    return bestX;
  }

  /** frame: game clock = capped frame deltas, split into ≤ 1/45 s steps (no tunnelling through trees on slow frames) */
  private tick(dt: number): void {
    let left = dt;
    while (left > 1e-4) { const h = Math.min(left, 1 / 45); this.step(h); left -= h; }
    this.expose();
  }

  private step(dt: number): void {
    this.gt += dt;
    this.stateT += dt;
    const C = this.course, d = DIFF[this.diff];
    const sp = C.spec(this.y);
    const ts = this.pu.slow > 0 ? 0.55 : 1;
    const dw = dt * ts;

    if (this.st === 'count' && this.stateT > 1.1) { this.st = 'ride'; this.stateT = 0; this.v = sp.speed * 0.5; this.host.sfx('whoosh', { volume: 0.25 }); }
    if (this.hintT > 0 && (this.hintT -= dt) <= 0) this.host.hint('');

    const riding = this.st === 'ride';
    // speed
    let vt = sp.speed * (this.pu.turbo > 0 ? 1.55 : 1);
    if (this.st === 'finish' || this.st === 'over' || this.st === 'result') vt = 0;
    if (this.st === 'select' || this.st === 'count') vt = 0;
    if (this.stun > 0) vt *= 0.3;
    const accel = vt < this.v ? 1.6 : 0.9;
    this.v += (vt - this.v) * Math.min(1, accel * dt);
    if (this.inDrift && riding) {
      this.v -= this.v * 1.9 * dt;
      this.v = Math.max(this.v, sp.speed * 0.42);
      if (Math.random() < dt * 30) this.puff.emitParticleAt(this.x + (Math.random() - 0.5) * 40, this.sledSY + 30, 1);
    }
    this.y += this.v * dw;

    // steering
    const auto = this.forceAuto;
    const steer = riding && (this.holding || auto) && this.stun <= 0;
    const tx = auto ? this.autoTarget() : this.px;
    let k = 36 * d.steer, damp = 2 * Math.sqrt(k) * 0.8;
    if (this.onIce) { k *= 0.16; damp *= 0.1; }
    if (this.air > 0) { k *= 0.35; damp *= 0.5; }
    const ax = steer ? (tx - this.x) * k - this.vx * damp : -this.vx * (this.onIce ? 0.35 : this.stun > 0 ? 3 : 6);
    this.vx = Phaser.Math.Clamp(this.vx + ax * dt, -900, 900);
    this.x += this.vx * dt;
    if (this.onIce && riding && Math.abs(this.vx) > 120 && Math.random() < dt * 20) this.sparks.emitParticleAt(this.x, this.sledSY + 30, 1);
    // path edges: soft banks push back and slow down
    const c = C.center(this.y), hw = C.halfW(this.y), lim = hw - 24;
    if (Math.abs(this.x - c) > lim && this.st !== 'select') {
      const side = Math.sign(this.x - c);
      this.x = c + side * lim;
      if (this.vx * side > 0) this.vx = -this.vx * 0.25;
      if (riding) {
        this.v -= this.v * 1.4 * dt;
        if (Math.random() < dt * 40) this.spray.emitParticleAt(this.x + side * 20, this.sledSY + 10, 2);
        if ((this.edgeSnd -= dt) <= 0) { this.host.sfx('scrape', { volume: 0.1 }); this.edgeSnd = 0.35; }
      }
    }
    this.x = Phaser.Math.Clamp(this.x, 30, W - 30);

    // air / tricks
    if (this.air > 0) {
      this.air -= dw;
      if (this.trick > 0) {
        this.trick -= dw;
        this.spin = (1 - this.trick / 0.42) * Math.PI * 2;
        if (this.trick <= 0) { this.trick = 0; this.spin = 0; this.trickN++; this.host.sfx('sparkle', { volume: 0.15, pitch: 1 + this.trickN * 0.15 }); }
      }
      if (this.air <= 0) { this.air = 0; this.land(); }
    }
    if (this.stun > 0) this.stun -= dt;
    if (this.invuln > 0) this.invuln -= dt;
    if (this.comboT > 0 && (this.comboT -= dt) <= 0) { this.combo = 0; this.s.tweens.add({ targets: this.comboTxt, alpha: 0, duration: 300 }); }
    for (const p of PU) if (this.pu[p] > 0) { this.pu[p] -= dt; if (this.pu[p] <= 0) { this.pu[p] = 0; if (p === 'turbo') this.invuln = Math.max(this.invuln, 1); } }
    if (this.shield > 0 && (this.shield -= dt) <= 0) { this.shield = 0; this.ring.setVisible(false); }

    // camera
    this.camY = this.y - this.sledSY;
    this.layout();
    this.updateItems(dt);
    this.updateRider(dt);
    this.updateScenery(dt);
    if ((this.hudT -= dt) <= 0) { this.hudT = 0.1; this.updateHud(false); }

    // first-time hints per hazard
    if (riding && this.hintT <= 0) {
      for (let n = this.head; n < this.tail; n++) {
        const it = C.items[n];
        if (it.y - this.y > H * 0.6) break;
        const key = it.k === 'ice' ? 'dh.hintIce' : it.k === 'drift' ? 'dh.hintDrift' : it.k === 'gate' ? 'dh.hintGate' : it.k === 'ramp' ? 'dh.hintRamp' : it.k === 'pu' ? 'dh.hintPu' : '';
        if (key && it.y > this.y && !this.seen.has(key)) { this.seen.add(key); this.say(key); break; }
      }
    }
  }

  private updateRider(dt: number): void {
    const z = this.air > 0 ? Math.sin(Math.PI * (1 - this.air / this.airT)) : 0;
    this.wob = Math.max(0, this.wob - dt * 2.2);
    const tumble = this.stun > 0 ? (1 - this.stun / 0.75) * Math.PI * 2 : 0;
    const lean = Phaser.Math.Clamp(-this.vx / 1600, -0.45, 0.45);
    const sc = (0.95 + z * 0.4) / DRES;
    this.rider.setPosition(this.x, this.sledSY - z * 46)
      .setRotation(lean + this.spin + tumble + Math.sin(this.gt * 30) * this.wob * 0.2)
      .setScale(sc).setDepth(this.tallDepth(this.sledSY + 30));
    this.rider.setAlpha(this.invuln > 0 && this.stun <= 0 ? 0.55 + 0.45 * Math.abs(Math.sin(this.gt * 18)) : 1);
    this.shadow.setPosition(this.x + 10 + z * 26, this.sledSY + 22 + z * 18).setDisplaySize(84 * (1 - z * 0.3), 46 * (1 - z * 0.3)).setAlpha(0.32 - z * 0.15);
    this.ring.setPosition(this.x, this.sledSY - z * 46).setAlpha(0.6 + Math.sin(this.gt * 6) * 0.25).setRotation(this.gt);
    this.lampGlow.setPosition(this.x, this.sledSY + 60).setAlpha(this.cur.night * 0.55);
    // runner marks on the snow
    if (this.air <= 0 && this.st !== 'select' && this.y - this.trailAt > 16) {
      this.trailAt = this.y;
      for (const off of [-14, 14]) {
        const t = this.trail[this.trailI++ % this.trail.length];
        const ox = Math.cos(lean) * off;
        t.setData('y', this.y + 34).setPosition(this.x + ox, 0).setAlpha(this.onIce ? 0.12 : 0.3).setTint(lerpColor(this.cur.base, 0x5a6c9a, 0.45));
      }
    }
    for (const t of this.trail) if (t.alpha > 0) t.setY((t.getData('y') as number) - this.camY);
    // speed spray
    if (this.st === 'ride' && this.air <= 0 && Math.random() < dt * (this.v / 60 + Math.abs(this.vx) / 25)) {
      this.spray.emitParticleAt(this.x - Math.sign(this.vx) * 18, this.sledSY + 30, 1);
    }
    if (this.pu.turbo > 0 && Math.random() < dt * 40) this.sparks.emitParticleAt(this.x + (Math.random() - 0.5) * 30, this.sledSY + 50, 1);
  }

  private updateScenery(dt: number): void {
    const want = this.course.spec(this.y).scenery;
    if (want !== this.sc && this.scK >= 1) { this.scFrom = { ...this.cur }; this.sc = want; this.scK = 0; }
    if (this.scK < 1) {
      this.scK = Math.min(1, this.scK + dt / 2.5);
      const a = this.scFrom, b = SC[this.sc], k = this.scK;
      this.cur = {
        base: lerpColor(a.base, b.base, k), groom: lerpColor(a.groom, b.groom, k), prop: lerpColor(a.prop, b.prop, k),
        night: a.night + (b.night - a.night) * k, dark: lerpColor(a.dark, b.dark, k),
      };
      this.applyScenery();
    }
  }

  private applyScenery(): void {
    const c = this.cur;
    this.base.setTint(c.base);
    this.night.setTint(c.dark).setAlpha(c.night);
    for (const s of this.strips) s.img.setTint(c.groom);
    for (const e of this.edges) { e.bl.setTint(c.prop); e.br.setTint(c.prop); e.tl.setTint(c.prop); e.tr.setTint(c.prop); e.t2.setTint(c.prop); }
    const it = this.course.items;
    for (let n = this.head; n < this.tail; n++) {
      const k = it[n].k;
      if (k === 'tree' || k === 'stump' || k === 'roof' || k === 'drift' || k === 'ramp') (it[n].img as Img | undefined)?.setTint(c.prop);
    }
    this.rider.setTint(lerpColor(0xffffff, c.prop, 0.5));
  }

  private updateHud(_force: boolean): void {
    const C = this.course;
    if (this.o.mode === 'endless') {
      const m = Math.floor(C.metres(this.y));
      this.distTxt?.setText(this.host.tt('dh.m', { m }));
      this.bestTxt?.setText(this.best > 0 ? this.host.tt('dh.best', { m: this.best }) : '');
      if (!this.newRecord && this.best > 0 && m > this.best && this.st === 'ride') {
        this.newRecord = true;
        this.float(W / 2, this.host.rows.top + 160, this.host.tt('dh.record'), FOCAL.gold, 46);
        this.confetti.emitParticleAt(W / 2, this.host.rows.top + 120, 30);
        this.host.sfx('firework', { volume: 0.3 });
      }
      this.countTxt.setText(String(this.ginger));
      for (const p of PU) {
        const im = this.puIcons[p];
        if (!im) continue;
        const t = this.pu[p];
        im.setVisible(t > 0);
        if (t > 0) im.setAlpha(t < 1.5 ? 0.4 + 0.6 * Math.abs(Math.sin(this.gt * 8)) : 1);
      }
    } else {
      this.countTxt.setText(`${this.got}/${C.totalPick}`);
      const p = Phaser.Math.Clamp((this.y - 700) / (C.finishY - 700), 0, 1);
      this.progDot?.setX(this.prog.x0 + (this.prog.x1 - this.prog.x0) * p);
    }
  }

  // ════════════════════════════ menus ════════════════════════════

  private overlay(): Phaser.GameObjects.Container {
    const c = this.s.add.container(0, 0).setDepth(1995).setBlendMode(Phaser.BlendModes.NORMAL);
    const shade = this.s.add.rectangle(W / 2, H / 2, W, H, FOCAL.ink, 0.5).setInteractive();
    c.add(shade);
    return c;
  }

  private label(c: Phaser.GameObjects.Container, x: number, y: number, text: string, size: number, color: number = FOCAL.snow): Txt {
    const t = this.s.add.text(x, y, text, {
      fontFamily: FONT_UI, fontSize: `${size}px`, color: hex(color), fontStyle: 'bold', align: 'center', stroke: hex(FOCAL.ink), strokeThickness: 4,
      wordWrap: { width: 600 },
    }).setOrigin(0.5);
    c.add(t);
    return t;
  }

  private openSelect(): void {
    this.st = 'select';
    this.hud.setVisible(false);
    const s = this.s, c = this.overlay(), tt = this.host.tt;
    const top = this.host.rows.top;
    this.label(c, W / 2, top + 150, tt('dh.tracks'), 54);
    this.label(c, W / 2, top + 206, tt('dh.diffIs', { d: tt(`dh.diff.${this.diff}`) }), 26, 0xdfe8f5);
    const cw = 206, ch = 182, gap = 16;
    const x0 = W / 2 - cw - gap, y0 = top + 260 + ch / 2;
    this.cards = [];
    TRACKS.forEach((t, i) => {
      const cx = x0 + (i % 3) * (cw + gap), cy = y0 + Math.floor(i / 3) * (ch + gap);
      const open = unlocked(this.save, i);
      const fl = this.save.flakes[i];
      const card = s.add.container(cx, cy).setBlendMode(Phaser.BlendModes.NORMAL);
      const g = s.add.graphics();
      const sc = t.scenery[0][1];
      const fill = !open ? 0x2a3040 : sc === 'night' ? 0x1c2c5a : sc === 'dusk' ? 0x4a3f78 : i === 11 ? 0x7a2f45 : 0x2f6b4f;
      g.fillStyle(fill, open ? 0.92 : 0.7); g.fillRoundedRect(-cw / 2, -ch / 2, cw, ch, 26);
      g.lineStyle(3, 0xffffff, open && fl === 0 ? 0.8 : 0.15); g.strokeRoundedRect(-cw / 2, -ch / 2, cw, ch, 26);
      card.add(g);
      const num = s.add.text(0, -50, String(i + 1), { fontFamily: FONT_ROUND, fontSize: '50px', color: hex(FOCAL.snow), fontStyle: 'bold' }).setOrigin(0.5);
      const name = s.add.text(0, 4, tt(`dh.t${i + 1}`), { fontFamily: FONT_UI, fontSize: '21px', color: hex(0xe8eef8), fontStyle: 'bold', align: 'center', wordWrap: { width: cw - 20 } }).setOrigin(0.5);
      card.add([num, name]);
      if (open) {
        for (let k = 0; k < 3; k++) card.add(s.add.image(-50 + k * 50, 58, 'sled.dh.flake').setScale(0.72 / DRES).setTint(k < fl ? 0xbfe6ff : 0x55607a).setAlpha(k < fl ? 1 : 0.7));
        card.setSize(cw, ch).setInteractive({ useHandCursor: true });
        card.on('pointerdown', () => card.setScale(0.95));
        card.on('pointerout', () => card.setScale(1));
        card.on('pointerup', () => { this.host.sfx('tap'); this.host.restart({ sledMode: 'tracks', sledTrack: i, sledQ: this.o.q }); });
      } else {
        num.setAlpha(0.4); name.setAlpha(0.4);
        card.add(s.add.image(0, 58, 'sled.dh.lock').setScale(0.7 / DRES).setAlpha(0.7));
      }
      c.add(card);
      this.cards.push([cx, cy]);
    });
    const by = Math.min(this.host.rows.bottom - 70, y0 + 4 * (ch + gap) + 10);
    c.add(pill(s, W / 2, by, tt('dh.modes'), () => this.host.restart({ sledMenu: 1, sledQ: this.o.q }), { width: 320 }));
  }

  private resultButtons(c: Phaser.GameObjects.Container, y: number, items: [string, () => void, number?][]): void {
    items.forEach(([label, fn, fill], i) => {
      const col = i % 2, row = Math.floor(i / 2);
      const n = Math.min(2, items.length - row * 2);
      const x = n === 1 ? W / 2 : W / 2 + (col ? 140 : -140);
      c.add(pill(this.s, x, y + row * 96, label, fn, { width: 260, fill: fill ?? FOCAL.ink, alpha: fill ? 1 : 0.7 }));
    });
  }

  private showTrackResult(idx: number, flakes: number): void {
    this.st = 'result';
    const s = this.s, c = this.overlay(), tt = this.host.tt, cy = H / 2;
    c.add(s.add.graphics().fillStyle(FOCAL.ink, 0.9).fillRoundedRect(W / 2 - 300, cy - 330, 600, 660, 36));
    this.label(c, W / 2, cy - 260, tt('dh.trackDone'), 48);
    this.label(c, W / 2, cy - 200, `${idx + 1}. ${tt(`dh.t${idx + 1}`)}`, 28, 0xdfe8f5);
    for (let k = 0; k < 3; k++) {
      const im = s.add.image(W / 2 - 120 + k * 120, cy - 90, 'sled.dh.flake').setScale(0.01).setTint(k < flakes ? 0xbfe6ff : 0x55607a);
      c.add(im);
      s.time.delayedCall(300 + k * 260, () => {
        s.tweens.add({ targets: im, scale: 1.9 / DRES, duration: 360, ease: 'Back.easeOut' });
        if (k < flakes) { this.host.sfx('star', { pitch: 1 + k * 0.15, volume: 0.3 }); this.sparks.emitParticleAt(W / 2 - 120 + k * 120, cy - 90, 10); }
      });
    }
    const C = this.course;
    let stats = tt('dh.statStars', { a: this.got, b: C.totalPick });
    if (C.totalGates) stats += '   ' + tt('dh.statGates', { a: this.gates, b: C.totalGates });
    stats += '\n' + tt('dh.statCrash', { n: this.crashes });
    this.label(c, W / 2, cy + 20, stats, 27);
    const q = Math.max(this.o.q, [0, 0.3, 0.5, 0.8][flakes]);
    const btn: [string, () => void, number?][] = [[tt('dh.again'), () => this.host.restart({ sledMode: 'tracks', sledTrack: idx, sledQ: q })]];
    if (idx + 1 < TRACKS.length) btn.push([tt('dh.next'), () => this.host.restart({ sledMode: 'tracks', sledTrack: idx + 1, sledQ: q }), FOCAL.pine]);
    btn.push([tt('dh.done'), () => this.back(), 0xb5793a]);
    this.resultButtons(c, cy + 130, btn);
    this.resultQ = q;
  }

  private resultQ = 0;

  /** ← / «Готово»: a track (ride or result) → the track grid; the grid or an endless run → the mode picker. */
  back(): void {
    const q = Math.max(this.o.q, this.resultQ);
    if (this.o.mode === 'tracks' && this.st !== 'select') this.host.restart({ sledMode: 'tracks', sledQ: q });
    else this.host.restart({ sledMenu: 1, sledQ: q });
  }

  private showEndless(dist: number, score: number): void {
    this.st = 'result';
    const s = this.s, c = this.overlay(), tt = this.host.tt, cy = H / 2;
    c.add(s.add.graphics().fillStyle(FOCAL.ink, 0.9).fillRoundedRect(W / 2 - 300, cy - 320, 600, 620, 36));
    const head = this.label(c, W / 2, cy - 250, tt(this.newRecord ? 'dh.record' : 'dh.over'), this.newRecord ? 56 : 48, this.newRecord ? FOCAL.gold : FOCAL.snow);
    if (this.newRecord) {
      s.tweens.add({ targets: head, scale: 1.1, duration: 500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      for (let i = 0; i < 4; i++) s.time.delayedCall(i * 380, () => { this.confetti.emitParticleAt(W / 2 + (i % 2 ? 160 : -160), cy - 200, 30); this.host.sfx('firework', { volume: 0.25 }); });
    }
    this.label(c, W / 2, cy - 150, tt('dh.m', { m: dist }), 72);
    this.label(c, W / 2, cy - 70, tt('dh.score', { n: score }) + '   ' + tt('dh.gingerN', { n: this.ginger }), 28, 0xdfe8f5);
    this.label(c, W / 2, cy - 20, tt('dh.best', { m: this.save.best[this.diff] }) + ' · ' + tt(`dh.diff.${this.diff}`), 26, 0xbfe6ff);
    const thr = { easy: 1.3, normal: 1, hard: 0.8 }[this.diff];
    const q = Math.max(this.o.q, dist >= 1200 * thr ? 0.8 : dist >= 400 * thr ? 0.5 : 0.3);
    this.resultQ = q;
    this.resultButtons(c, cy + 90, [
      [tt('dh.again'), () => this.host.restart({ sledMode: 'endless', sledQ: q }), FOCAL.pine],
      [tt('dh.done'), () => this.back(), 0xb5793a],
    ]);
  }

  // ════════════════════════════ tests ════════════════════════════

  private exposeInit(track: number | null): void {
    this.api = {
      mode: this.o.mode, track, diff: this.diff, H,
      auto: (on = true) => { this.forceAuto = on; },
      crash: () => { this.invuln = 0; this.shield = 0; if (this.st === 'ride') this.crash({ k: 'tree', x: this.x + 1, y: this.y, r: 30, s: 1, v: 0, gw: 0, done: false, passed: false }); },
    };
    (window as unknown as { __sled?: unknown }).__sled = this.api;
    this.expose();
  }

  private expose(): void {
    const a = this.api, C = this.course;
    a.state = this.st;
    a.x = Math.round(this.x);
    a.dist = Math.floor(C.metres(this.y));
    a.progress = C.finishY < Infinity ? Math.min(1, (this.y - 700) / (C.finishY - 700)) : null;
    a.speed = Math.round(this.v);
    a.hearts = this.hearts;
    a.ginger = this.ginger;
    a.got = this.got;
    a.totalPick = C.totalPick;
    a.gates = this.gates;
    a.crashes = this.crashes;
    a.combo = this.combo;
    a.airborne = this.air > 0;
    a.scenery = this.sc;
    a.best = this.save.best[this.diff];
    a.flakes = this.save.flakes.slice();
    a.cards = this.cards;
    a.quality = this.resultQ;
    a.done = this.st === 'result';
  }
}
