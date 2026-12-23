import Phaser from 'phaser';
import { audio } from '../core/audio';
import { debug, markSceneReady } from '../core/debug';
import { registerStrings, scoped, t } from '../core/i18n';
import { uiRows } from '../core/layout';
import { applyCinematicLook } from '../core/look';
import { choreKey, placeChores, type ChoreDef } from '../core/registry';
import { store } from '../core/save';
import { H, W } from '../core/style';
import { fadeIn, fadeTo, pill, title } from '../core/ui';
import {
  LANTERN, addFire, addForest, addGlow, addHare, addLeshyLife, addOwl, addSmoke, bury, forestPalette, glassLabel, hutLights, mix, rgba, rng, snowLoad, taper, leshyLights, lightKid, paintBush, paintCampfire, paintHut,
  paintLanternPost, paintLeshyGate, paintLog, paintSignpost, paintSkis, paintStump, paintTracks, shedSnow, type Forest, type ForestLight, type Hare,
} from '../forest';
import { createKid, preloadKid, type Kid } from '../kid';
import { doneBadge } from './hub/hotspots';
import strings from './forest/i18n';

registerStrings('forest', strings);
const tt = scoped('forest');

/** Order along the path = deeper and deeper into the woods. */
const KNOWN = ['ski', 'foresttree', 'tracks', 'campfire', 'leshy'] as const;
const SPOT_X: Record<string, number> = { ski: 430, foresttree: 940, tracks: 1450, campfire: 1950, leshy: 2540 };
const FALLBACK_X = [1195, 1700, 2240, 690];
const WORLD = 2900;
/** the kid stops this far left of a spot, so the prop stays visible */
const STAND = 185;

interface Spot { id: string; def?: ChoreDef; x: number; y: number }

/**
 * FOREST LOBBY (scene 'forest') — a path you walk deeper into the winter woods; the world is wider than the screen.
 *   tap the snow → the kid walks there with a lantern · drag → look around · tap a spot → walk there and start it (tap again = skip)
 *   spots: placeChores('forest') (preview all five planned ones with ?forestAll=1) · ← / system back → the map
 *   things to poke: trees drop their snow, the owl hoots, the hare darts away
 * Test hook: window.__forest = { ready, spots, pos (screen coords now), world, show(id), at }.
 */
export default class ForestScene extends Phaser.Scene {
  private leaving = false;
  private F!: Forest;
  private kid!: Kid;
  private lamp!: { sync(dir?: number): void };
  private hare!: Hare;
  private go?: () => void;
  private walking = false;
  private goAt = 0;
  private camTo: number | null = null;
  private startAt = '';

  constructor() { super('forest'); }
  init(d?: { at?: string }): void { this.startAt = d?.at ?? ''; }
  preload(): void { preloadKid(this); }

  private pathY = (x: number): number => H * 0.8 + Math.sin(x / 310) * H * 0.011 + Math.sin(x / 131 + 1) * 5;

  create(): void {
    Object.assign(this, { leaving: false, go: undefined, walking: false, camTo: null });
    fadeIn(this);
    const all = typeof location !== 'undefined' && new URLSearchParams(location.search).get('forestAll') === '1';
    const defs = placeChores('forest').filter((c) => !c.debugOnly || debug.debug);
    const base = H * 0.71; let fb = 0;
    const spots: Spot[] = defs.map((def) => ({ id: def.id, def, x: SPOT_X[def.id] ?? FALLBACK_X[fb++ % FALLBACK_X.length], y: base }));
    if (all) for (const id of KNOWN) if (!spots.some((s) => s.id === id)) spots.push({ id, x: SPOT_X[id], y: base });
    spots.sort((a, b) => a.x - b.x);
    const has = (id: string) => spots.some((s) => s.id === id);

    const posts = [95, 1200, 1690].map((x) => ({ x, y: base + 26 })), ps = 1.05;
    const lights: ForestLight[] = posts.map((p) => ({ x: p.x + LANTERN.x * ps, y: p.y + LANTERN.y * ps, r: 235 }));
    if (has('foresttree')) lights.push(...hutLights(SPOT_X.foresttree, base, 1.15));
    if (has('campfire')) lights.push({ x: SPOT_X.campfire, y: base - 20, r: 390, power: Math.min(0.85, 0.55 + 0.3 * forestPalette().warmth), glow: false });
    if (has('leshy')) lights.push(...leshyLights(SPOT_X.leshy, base + 6, 1.12));
    const clear = [{ x: 430, w: 300 }, { x: 950, w: 440 }, { x: 1470, w: 300 }, { x: 1950, w: 360 }, ...(has('leshy') ? [{ x: 2540, w: 330 }] : [])];

    this.F = addForest(this, {
      id: 'lobby', seed: 7, width: WORLD, clearings: clear, path: this.pathY, lights, orb: { x: 0.66, y: 0.165 }, trunks: [1238, 2275], density: 1.7,
      paint: (c, P) => {
        const put = (s: ReturnType<typeof paintBush>, x: number, y: number) => { c.drawImage(s.img, x - s.cx, y - s.base); if (y < H * 0.9) bury(c, P, x, y - 2, 74); };
        paintSignpost(c, P, 215, base + 20, 0.95);
        for (const p of posts) paintLanternPost(c, P, p.x, p.y, ps);
        if (has('ski')) paintSkis(c, P, SPOT_X.ski, base, 0.95);
        if (has('foresttree')) paintHut(c, P, SPOT_X.foresttree, base, 1.15);
        if (has('tracks')) paintTracks(c, P, SPOT_X.tracks, base, 1.1);
        if (has('campfire')) paintCampfire(c, P, SPOT_X.campfire, base + 4, 1.12);
        if (has('leshy')) paintLeshyGate(c, P, SPOT_X.leshy, base + 6, 1.12);
        for (const s of spots) if (!SPOT_X[s.id]) paintStump(c, P, s.x, s.y, 1.2);
        paintLog(c, P, 1215, base - 14, 0.85, 4);
        put(paintBush('sapling', P, 3, 120), 662, base + 18); put(paintBush('sapling', P, 5, 84), 716, base + 32);
        put(paintBush('bush', P, 2, 84), 1310, base + 34); put(paintBush('sapling', P, 8, 130), 2190, base + 22); put(paintBush('sapling', P, 6, 90), 2246, base + 36);
        // foreground edge of the path
        const fy = (x: number) => H * 0.955 + Math.sin(x / 170) * 14; let i = 0;
        for (let x = 60; x < WORLD; x += 235 + ((i * 83) % 120), i++) { if (spots.some((s) => Math.abs(s.x - x) < 125)) continue; put(paintBush((['grass', 'bush', 'grass', 'sapling'] as const)[i % 4], P, i + 11, 96 + ((i * 37) % 40)), x, fy(x)); bury(c, P, x, fy(x) - 2, 100); }
      },
    });
    const F = this.F, P = F.P;

    // live details
    if (has('foresttree')) addSmoke(this, P, SPOT_X.foresttree + 62 * 1.15, base - 300 * 1.15, 1.1);
    if (has('campfire')) { addFire(this, SPOT_X.campfire, base - 6, 1.12); addSmoke(this, P, SPOT_X.campfire, base - 130, 0.7); }
    if (has('leshy')) addLeshyLife(this, SPOT_X.leshy, base + 6, 1.12);
    this.distantLights();
    this.perchedOwl();
    this.hare = addHare(this, P, has('tracks') ? 1650 : 1450, base - 22, 0.95);
    this.hare.on('pointerup', () => this.hare.dart());

    this.cameras.main.setBounds(0, 0, WORLD, H);
    this.input.on('pointerdown', () => { this.camTo = null; });
    this.buildKid(spots);
    this.buildSpots(spots);
    this.wireTouch();

    const rows = uiRows(this.game);
    pill(this, rows.left + 46, rows.top + 38, '', () => this.exitToHub(), { icon: '←', width: 92 }).setScrollFactor(0);
    const starPill = pill(this, rows.right - 80, rows.top + 38, String(store.get().stars), undefined, { icon: '★', width: 160 }).setScrollFactor(0);
    this.events.once('shutdown', store.onChange((s) => starPill.setLabel(String(s.stars))));
    const head = title(this, W / 2, rows.top + 36, tt('title'), 54).setDepth(2000).setScrollFactor(0);
    const hint = glassLabel(this, P, W / 2, rows.top + 118, tt('hint'), { size: 25 }).setDepth(2000).setScrollFactor(0).setAlpha(0);
    this.tweens.add({ targets: hint, alpha: 1, duration: 600, delay: 700, hold: 4200, yoyo: true });
    void head;

    const tick = (_t: number, dt: number) => this.tick(Math.min(dt, 60) / 1000);
    this.events.on('update', tick);
    this.events.once('shutdown', () => this.events.off('update', tick));
    audio.playMusic('hub');
    applyCinematicLook(this, { phase: P.phase, grain: 0.1, vignette: 1.15 });

    const self = this, cam = this.cameras.main, world = Object.fromEntries(spots.map((s) => [s.id, { x: s.x, y: s.y - 70 }]));
    (window as unknown as { __forest?: unknown }).__forest = {
      ready: true, spots: spots.map((s) => s.id), world, H,
      get pos() { return Object.fromEntries(Object.entries(world).map(([k, p]) => [k, { x: p.x - cam.scrollX, y: p.y }])); },
      get walking() { return self.walking; },
      get at() { return cam.scrollX; },
      /** tests: put the kid and the camera at a spot (or world x) at once */
      show: (id: string | number) => { const x = typeof id === 'number' ? id : world[id].x - STAND; this.tweens.killTweensOf(this.kid); this.walking = false; this.kid.setPosition(x, this.pathY(x)); this.camTo = null; cam.scrollX = this.scrollFor(x); },
    };
    markSceneReady('forest');
  }

  /** Back to the village map, standing at the forest edge. Also the system back button (core/back.ts). */
  exitToHub(): void {
    if (this.leaving) return;
    this.leaving = true;
    fadeTo(this, 'map', { at: 'forest' });
  }

  private scrollFor(x: number): number { return Phaser.Math.Clamp(x - W * 0.25, 0, WORLD - W); }

  /** Village windows far behind the trees: the way home stays in sight. */
  private distantLights(): void {
    const { P, ground } = this.F;
    for (const [x, y] of [[86, -92], [118, -98], [205, -84], [640, -90], [664, -96]]) {
      const c = this.add.image(x, ground + y, 'dot').setTint(0xffd68a).setScale(0.2).setScrollFactor(0.12, 0).setDepth(-890);
      const g = addGlow(this, x, ground + y, 34, 0xffa040, 0.75 * Math.max(0.35, P.warmth), -889).setScrollFactor(0.12, 0);
      void c; void g;
    }
  }

  private perchedOwl(): void {
    const { P, ground } = this.F, y = ground - H * 0.17;
    // a bare branch reaching into the picture from the nearest trunk
    const near = this.F.trees.filter((q) => q.x > 650 && q.x < 2150).sort((a, b) => Math.abs(a.x - 1230) - Math.abs(b.x - 1230)), t = near.find((q) => q.species !== 'spruce') ?? near[0] ?? { x: 1230 };
    const key = 'forest.lobby.perch';
    if (!this.textures.exists(key)) {
      const s = paintPerch(P); this.textures.addCanvas(key, s);
      this.events.once('shutdown', () => this.textures.remove(key));
    }
    this.add.image(t.x - 6, y, key).setOrigin(0, 0.5).setDepth(18);
    addOwl(this, P, t.x + 96, y - 6, 0.95, 20);
  }

  private buildKid(spots: Spot[]): void {
    const at = spots.find((s) => s.id === this.startAt), x = at ? at.x - STAND : 175, s = Phaser.Math.Clamp(H / 1561, 0.8, 1.05) * 0.56;
    this.kid = createKid(this, x, this.pathY(x), { scale: s });
    this.kid.setDepth(100);
    this.lamp = lightKid(this, this.F.P, this.kid, { lantern: true });
    this.kid.lookAt(x + 100);
    this.cameras.main.scrollX = this.scrollFor(x);
  }

  private buildSpots(spots: Spot[]): void {
    const P = this.F.P;
    spots.forEach((sp, i) => {
      const { id, def, x, y } = sp, done = def ? store.isDoneToday(id) : false, ly = H * 0.8 + 92;
      const text = def ? t(`${id}.title`) : tt(id), lab = glassLabel(this, P, x, ly, text, { accent: done ? 0xf2c14e : undefined }).setDepth(901);
      const top = y - ({ foresttree: 330, leshy: 250, campfire: 250, ski: 265 }[id] ?? 150);
      if (def && done) {
        const b = doneBadge(this, def, W / 2, top, i * 200); b.x = x; b.setDepth(900);
      } else {
        // a small will-o'-the-lantern hovering over what can be played
        const g = this.add.image(0, 0, 'glow').setTint(0xffb04a).setBlendMode(Phaser.BlendModes.ADD).setScale(0.75), s1 = this.add.image(0, 0, 'spark').setTint(0xffe2a0).setScale(1.15), d = this.add.image(0, 0, 'dot').setScale(0.36);
        const m = this.add.container(x, top, [g, s1, d]).setDepth(900).setBlendMode(Phaser.BlendModes.NORMAL);
        this.tweens.add({ targets: m, y: top - 14, duration: 1500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: i * 230 });
        this.tweens.add({ targets: [g, s1], scale: '*=1.35', duration: 1100, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: i * 230 });
      }
      const act = () => { if (!def || this.leaving) { if (!def) this.walkTo(x - STAND); return; } if (this.walking && this.go) return; this.tweens.add({ targets: lab, scale: 1.08, duration: 110, yoyo: true }); audio.play('tap'); this.walkTo(x - STAND, () => this.enter(id)); };
      for (const z of [this.add.zone(x, y - 70, 300, 290), this.add.zone(x, ly, Math.max(lab.w, 140), 96)]) z.setDepth(y > 0 ? 50 : 0).setInteractive({ useHandCursor: true }).setData('choreId', id).on('pointerup', (p: Phaser.Input.Pointer) => { if (p.getDistance() < 22) act(); });
    });
  }

  private enter(id: string): void {
    if (this.leaving) return;
    this.leaving = true;
    this.kid.cheer();
    this.time.delayedCall(280, () => fadeTo(this, choreKey(id)));
  }

  /** drag = look around, tap on snow = walk, tap up in the trees = their snow comes down */
  private wireTouch(): void {
    const cam = this.cameras.main; let sx = 0, vx = 0;
    this.input.on('pointerdown', () => { sx = cam.scrollX; vx = 0; });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => { if (!p.isDown || p.getDistance() < 14 || (this.walking && this.go)) return; cam.scrollX = Phaser.Math.Clamp(sx - (p.x - p.downX), 0, WORLD - W); vx = p.x - p.prevPosition.x; });
    this.input.on('pointerup', (p: Phaser.Input.Pointer, over: unknown[]) => {
      if (this.leaving) return;
      if (p.getDistance() >= 22) { this.camTo = Phaser.Math.Clamp(cam.scrollX - vx * 9, 0, WORLD - W); return; }
      if (this.walking && this.go && this.goAt === this.time.now) return; // the very tap that started this walk
      if (this.walking && this.go) { const g = this.go; this.go = undefined; this.tweens.killTweensOf(this.kid); g(); return; } // second tap skips the walk
      if (over.length) return;
      const x = p.x + cam.scrollX;
      if (p.y < this.F.ground + 10) { if (p.y > 150) this.shake(x, p.y); } else this.walkTo(x);
    });
  }

  private shake(x: number, y: number): void {
    const near = this.F.trees.find((q) => Math.abs(q.x - x) < Math.max(70, q.w * 1.1) && y > q.base - q.h);
    shedSnow(this, this.F.P, x, y, near ? near.base + 6 : this.F.ground, near ? 90 : 46);
  }

  private walkTo(x: number, then?: () => void): void {
    x = Phaser.Math.Clamp(x, 70, WORLD - 90);
    const d = Math.abs(x - this.kid.x); this.go = then; this.goAt = this.time.now; this.walking = true;
    this.lamp.sync(x < this.kid.x ? -1 : 1);
    if (d > 20) audio.play('snowstep', { volume: 0.2 });
    // resume from any interrupted stride
    this.tweens.killTweensOf(this.kid);
    this.kid.walkTo(x, () => { this.walking = false; const g = this.go; this.go = undefined; g?.(); }, Math.max(230, d / 3));
  }

  private tick(dt: number): void {
    const cam = this.cameras.main, k = this.kid, x0 = k.getData('px') as number ?? k.x;
    k.y = this.pathY(k.x); this.lamp.sync();
    if (this.walking) {
      cam.scrollX += (this.scrollFor(k.x) - cam.scrollX) * Math.min(1, dt * 3.6);
      if (Math.floor(k.x / 62) !== Math.floor(x0 / 62)) audio.play('snowstep', { volume: 0.1, pitch: 1.1 });
      if (Math.abs(k.x - this.hare.x) < 120) this.hare.dart(k.x < this.hare.x ? 1 : -1);
    } else if (this.camTo !== null) { cam.scrollX += (this.camTo - cam.scrollX) * Math.min(1, dt * 5); if (Math.abs(this.camTo - cam.scrollX) < 0.5) this.camTo = null; }
    k.setData('px', k.x);
  }
}

function paintPerch(P: Forest['P']): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = 190; c.height = 120;
  const g = c.getContext('2d')!; g.lineCap = 'round';
  g.fillStyle = rgba(mix(P.bark, P.dark, 0.3)); taper(g, [0, 70, 60, 62, 120, 56, 184, 38], 17, 4); taper(g, [118, 57, 146, 66, 172, 74], 7, 2); taper(g, [60, 62, 82, 44, 92, 30], 6, 2);
  g.fillStyle = rgba(P.barkLit, 0.6); taper(g, [0, 75, 60, 66, 120, 60, 180, 41], 3, 1);
  snowLoad(g, rng(5), P, [[8, 60], [44, 55], [70, 53]], () => 17, 1, 0.05); snowLoad(g, rng(6), P, [[122, 48], [150, 41], [174, 35]], () => 12, 1, 0);
  return c;
}
