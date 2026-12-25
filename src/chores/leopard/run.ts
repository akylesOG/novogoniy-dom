import Phaser from 'phaser';
import { quality } from '../../core/quality';
import { H, W } from '../../core/style';
import { createKid, type Kid } from '../../kid';
import { addMountain, LAMP_AT, clamp, mix, paintCairn, paintPathLamp, paintPeakFir, paintPennants, type Ctx, type Mountain, type MountainPalette } from '../../mountain';
import { bakeBits, sculpt, wallFixtures } from './art';
import { Climber, type Env, type Ev } from './climb';
import { FINDS, hasGear, trustOf, WALLS, type Diary, type Find, type RunStats, type WallDef } from './data';
import { bakeLeopard, Leopard } from './leo';
import { Moment, type Finger } from './moments';
import { KidRig } from './rig';
import { buzz, sound } from './sound';
import { buildWall, pointOn, rngOf, type Hold, type Shelf, type Wall } from './wall';

export interface Hooks { tt: (k: string, v?: Record<string, string | number>) => string; hint: (t: string) => void; done: (r: RunStats) => void; taught: (k: string) => boolean; uiHit: (x: number, y: number) => boolean }
type Perch = { x: number; y: number; dir: number };
/** everything on the wall during one climb */
const Q = { x: 0, y: 0 };
export class Run {
  readonly w: Wall; M!: Mountain; c!: Climber; rig!: KidRig; leo!: Leopard; bits = ''; ready = false; over = false; readonly st: RunStats = { falls: 0, scares: 0, finds: [], followed: 0, holds: 0, kind: 0 }; readonly trust: number; moment: Moment | null = null; kid: Kid | null = null; camY = 0; camWant: number | null = null; t = 0; storm = 0; calm = false;
  readonly env: Env = { wind: 0, shelter: false, cold: 1, warm: 1, crampons: false }; readonly finger: Finger = { down: false, x: 0, y: 0, wx: 0, wy: 0, sx: 0, sy: 0, vx: 0, vy: 0, speed: 0 };
  private rope!: Phaser.GameObjects.Graphics; private rings: Phaser.GameObjects.Image[] = []; private glints: { im: Phaser.GameObjects.Image; p: number }[] = []; private ice = new Map<Hold, { im: Phaser.GameObjects.Image; cr: Phaser.GameObjects.Image }>(); private birds = new Map<Hold, { im: Phaser.GameObjects.Image; st: 'sit' | 'ride' | 'gone'; t: number; mad: number }>(); private findIm = new Map<Hold, { im: Phaser.GameObjects.Image; f: Find }>(); private plates = new Map<Hold, Phaser.GameObjects.Image>(); private prints: Phaser.GameObjects.Image[] = []; private glow = new Map<Hold, Phaser.GameObjects.Image>();
  private pow!: Phaser.GameObjects.Particles.ParticleEmitter; private shards!: Phaser.GameObjects.Particles.ParticleEmitter; private puff!: Phaser.GameObjects.Particles.ParticleEmitter; private clump!: Phaser.GameObjects.Image; private veil: Phaser.GameObjects.Image; private berm!: Phaser.GameObjects.Image;
  private off = { x: 0, y: 0, lift: 0 }; private pulling = false; private gust = 6; private gustS: 'calm' | 'warn' | 'blow' = 'calm'; private gustD = 1; private windV = 0; private hintT = 0; private hintNow = ''; private seen = new Set<string>(); private breathT = 3; private handV = 0; private wary = 0; private still = 0; private campT = 0; private camped = false; private rescue = 0; private acting = 5; private hangs = 0;
  private perches: Perch[] = []; private at = 0; private leoS: 'watch' | 'go' | 'help' | 'moment' = 'watch'; private leoMode: 'tail' | 'head' | 'all' = 'all'; private gap: number; private shownAt = 0;
  constructor(readonly s: Phaser.Scene, readonly def: WallDef, readonly d: Diary, readonly h: Hooks, readonly story: boolean, salt: number, readonly fast: boolean) {
    this.w = buildWall(def, H, salt); this.trust = trustOf(d); this.gap = 430 - this.trust * 210 - (hasGear(d, 'boots') ? 50 : 0); const w = this.w, top = w.top, summit = def.moment === 'summit', tx = top.x1 - 96;
    const fx = wallFixtures(w, () => this.M, def.seed), ends = (c: Ctx, P: MountainPalette) => { if (summit) { paintPeakFir(c, P, top.x0 + 128, top.y + 4, 0.86); } else { paintCairn(c, P, top.x0 + 66, top.y + 4, 0.95); paintPathLamp(c, P, tx + 52, top.y + 4, 1); } paintPennants(c, P, top.x0 + 90, top.y - 92, top.x1 - 40, top.y - 74, 34, 12); };
    fx.push({ y0: top.y - 330, y1: top.y + 60, paint: ends }); if (w.camp !== top) fx.push({ y0: w.camp.y - 110, y1: w.camp.y + 30, paint: (c, P) => paintPathLamp(c, P, w.camp.x0 + 46, w.camp.y + 4, 1) }); fx.push({ y0: w.ground - 130, y1: w.ground + 40, paint: (c, P) => { paintPathLamp(c, P, 92, w.ground + 14, 1.1); paintPathLamp(c, P, 640, w.ground + 10, 1); } });
    const lamps = [{ x: 92 + LAMP_AT.x, y: w.ground - 70, r: 240 }, { x: 640 + LAMP_AT.x, y: w.ground - 66, r: 220 }, ...(summit ? [{ x: top.x0 + 128, y: top.y - 90, r: 330 }] : [{ x: tx + 52 + LAMP_AT.x, y: top.y - 70, r: 260 }]), ...(w.camp !== top ? [{ x: w.camp.x0 + 46 + LAMP_AT.x, y: w.camp.y - 70, r: 260 }] : [])];
    this.M = addMountain(s, { id: 'leopard', seed: def.seed, height: w.h, ground: w.ground, time: def.time, sculpt: sculpt(w, def.seed), stone: def.stone, snow: def.snow, fixtures: fx, lights: lamps, aurora: { mood: def.mood, y: H * 0.36, h: H * 0.42, energy: def.moment === 'storm' ? 0.25 : 0.95 }, horizon: H * 0.86, far: Math.min(0.12, 300 / (w.h - H)), snowfall: def.snowfall, clouds: 2, village: true });
    for (const l of lamps) this.M.lamp(l.x, l.y, l.r * 0.5, 0xffa24a, 0.42);
    this.camY = w.h - H; s.cameras.main.scrollY = this.camY; this.veil = s.add.image(0, 0, 'px').setOrigin(0).setDisplaySize(W, H).setScrollFactor(0).setDepth(1150).setTint(mix(this.M.P.haze, this.M.P.snow, 0.3)).setAlpha(0);
    const finds = this.pickFinds(); this.M.job(() => { this.bits = bakeBits(s, this.M, FINDS as unknown as Find[]); }); this.M.job(() => { bakeLeopard(s, this.M); }); this.M.ready(() => this.start(finds));
  }
  private pickFinds(): Find[] { const r = rngOf(this.def.seed * 7 + this.d.runs * 31 + 3), left = FINDS.filter((f) => !this.d.finds[f]), pool = left.length ? left : [...FINDS], out: Find[] = []; for (const _ of this.w.finds) { void _; const p = pool.length ? pool : [...FINDS]; out.push(p.splice(Math.floor(r() * p.length), 1)[0]); } return out; }
  get P(): MountainPalette { return this.M.P; }

  private start(finds: Find[]): void {
    const { s, w, M, bits } = this, P = M.P, gear = { mittens: hasGear(this.d, 'mittens'), crampons: hasGear(this.d, 'crampons'), scarf: hasGear(this.d, 'scarf') };
    this.env.crampons = gear.crampons; this.env.cold = this.def.cold ?? 1; this.c = new Climber(w, 360); this.c.iceCatch = 16 - 10 * this.hard; this.rope = s.add.graphics().setDepth(330); this.far = s.add.graphics().setDepth(331); for (let i = 0; i < 9; i++) this.rings.push(s.add.image(0, 0, bits, 'ring').setDepth(200).setAlpha(0).setBlendMode(Phaser.BlendModes.ADD));
    for (const f of w.ice) for (const g of f.glints) { const im = s.add.image(g.x, g.y, bits, 'glint').setDepth(150).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0); this.glints.push({ im, p: (g.x * 0.13 + g.y * 0.07) % 6.28 }); }
    w.finds.forEach((k, i) => { const im = s.add.image(k.x, k.y - 4, bits, 'find.' + finds[i]).setDepth(160).setScale(0.62 / 1.5 * 1.1); this.findIm.set(k, { im, f: finds[i] }); });
    for (const k of w.holds) { if (k.kind === 'icicle') this.ice.set(k, { im: s.add.image(k.x, k.y - 34, bits, 'icicle').setOrigin(0.5, 0.02).setScale(1 / 1.5).setDepth(180), cr: s.add.image(k.x, k.y - 34, bits, 'cracks').setOrigin(0.5, 0.02).setScale(1 / 1.5).setDepth(181).setAlpha(0) }); if (k.kind === 'nest') this.birds.set(k, { im: s.add.image(k.x + 2, k.y - 18, bits, 'bird').setOrigin(0.5, 0.95).setScale(1 / 1.5).setDepth(190), st: 'sit', t: 0, mad: 0 }); }
    this.rig = new KidRig(s, M, bits, gear, 400); const part = (f: string, o: Phaser.Types.GameObjects.Particles.ParticleEmitterConfig, d: number) => s.add.particles(0, 0, bits, { frame: f, emitting: false, ...o }).setDepth(d);
    this.pow = s.add.particles(0, 0, 'dot', { speed: { min: 20, max: 130 }, angle: { min: 20, max: 160 }, gravityY: 330, scale: { start: 0.36, end: 0.06 }, alpha: { start: 0.95, end: 0 }, lifespan: { min: 420, max: 900 }, tint: P.snowLit, emitting: false, maxAliveParticles: 90 }).setDepth(420);
    this.shards = part('shard', { speed: { min: 60, max: 240 }, angle: { min: 200, max: 340 }, gravityY: 900, rotate: { min: 0, max: 360 }, scale: { start: 0.5, end: 0.15 }, alpha: { start: 1, end: 0.2 }, lifespan: { min: 500, max: 1000 }, maxAliveParticles: 50 }, 421); this.puff = s.add.particles(0, 0, 'bokeh', { speedY: { min: -34, max: -14 }, speedX: { min: -10, max: 24 }, scale: { start: 0.16, end: 0.95 }, alpha: { start: 0.34, end: 0 }, lifespan: 1300, tint: P.snowLit, emitting: false, maxAliveParticles: 14 }).setDepth(430);
    this.clump = s.add.image(0, 0, bits, 'clump').setDepth(425).setVisible(false).setScale(1 / 1.5); this.berm = s.add.image(0, 0, bits, 'berm').setOrigin(0.5, 0.86).setDepth(305).setScale(1 / 1.2).setVisible(false); M.sky?.lit(this.berm, 0.3);
    // ---- her ledges
    w.shelves.forEach((q, i) => { const d = i % 2 ? 1 : -1; this.perches.push({ x: d > 0 ? q.x1 - 104 : q.x0 + 104, y: q.y - 1, dir: -d }); }); this.leo = new Leopard(s, M, this.perches[0].x, this.perches[0].y, 0.84, { depth: 300 }); this.leo.onLand = (l) => { this.snowAt(l.x, l.y, 12); if (Math.abs(l.y - this.c.y) < 500) buzz(12); };
    this.settle(); if (this.trust < 0.1 && this.def.id === 'print') this.guideTo('tail'); this.ready = true; sound.begin(); this.say('h.start', 99, true); if (this.def.wind) this.gust = 9;
    this.off.x = 0; this.input(); if (this.s.input.activePointer.isDown && !this.h.uiHit(this.s.input.activePointer.x, this.s.input.activePointer.y)) this.hold();
  }
  private guideTo(m: 'tail' | 'head' | 'all'): void { this.leoMode = m; this.leo.part(m); const p = this.perches[this.at]; this.berm.setVisible(m !== 'all').setPosition(p.x + (m === 'head' ? 56 * p.dir : 40 * p.dir), p.y + 10); if (m === 'head') this.leo.setPos(p.x, p.y + 40); if (m === 'tail') this.leo.setPos(p.x + 92 * p.dir, p.y + 4); }
  private settle(): void { const p = this.perches[this.at], l = this.leo; l.face(p.dir); l.set(this.at === 0 || Math.random() < 0.5 ? 'lie' : 'sit'); l.wag = 1; this.shownAt = this.t; this.acting = 2.5 + Math.random() * 3; if (this.def.id === 'print' && this.story && this.trust < 0.1) { if (this.at === 1) this.guideTo('head'); else if (this.at > 1) this.guideTo('all'); } }

  // ───────────── finger ─────────────
  private input(): void {
    const { s, finger: f } = this, move = (p: Phaser.Input.Pointer) => { const now = performance.now(), dt = Math.max(4, now - this.lastMove); f.vx = ((p.x - f.x) / dt) * 1000; f.vy = ((p.y - f.y) / dt) * 1000; f.speed += (Math.hypot(f.vx, f.vy) - f.speed) * 0.35; f.x = p.x; f.y = p.y; this.lastMove = now; };
    s.input.on('pointerdown', (p: Phaser.Input.Pointer) => { if (this.h.uiHit(p.x, p.y) || this.over) return; f.down = true; f.x = f.sx = p.x; f.y = f.sy = p.y; f.speed = 0; f.wx = p.x; f.wy = p.y + s.cameras.main.scrollY; this.lastMove = performance.now(); if (this.moment) { this.moment.press(); return; } this.grab(); });
    s.input.on('pointermove', (p: Phaser.Input.Pointer) => { if (f.down) move(p); }); const up = () => { if (!f.down) return; f.down = false; if (this.over) return; if (this.moment) { this.moment.release(); return; } this.let(); }; s.input.on('pointerup', up); s.input.on('pointerupoutside', up); s.input.on('gameout', up);
  }
  private lastMove = 0;
  private grab(): void {
    const { c, finger: f } = this; if (this.kid || c.frozen) return; const x = f.wx, y = f.wy, i = c.pick(x, y), h = c.hands[i], dh = Math.hypot(h.x - x, h.y - y), db = Math.hypot(c.x - x, c.y + 14 - y); this.pulling = c.held > 0 && c.mode === 'wall' && !!c.anchor && db < 62 && db < dh * 0.8; if (this.pulling) { c.pull = { x: 0, y: 0 }; return; }
    c.start(i); this.off.x = h.x - x; this.off.y = h.y - y; this.off.lift = dh < 100 ? 1 : 0; this.lift = 0;
  }
  private lift = 0; /** later walls: poor axe strikes give way sooner and the glints must be hit more truly. 0 on the ice lesson wall, 1 at the summit */ private get hard(): number { const i = WALLS.indexOf(this.def); return i < 0 ? 0.6 : clamp((i - 1) / 5); } private far!: Phaser.GameObjects.Graphics; private farK = 0; private gripT = 0; private idleSaid = false; private farN = 0;
  private let(): void {
    const c = this.c; if (this.pulling) { this.pulling = false; const p = c.pull; c.pull = null; if (p && c.mode === 'wall' && Math.hypot(p.x, p.y) > 108 && c.anchor) { c.slip(true, clamp(-p.x * 4.4, -780, 780)); } return; } if (c.drag >= 0 && !c.hands[c.drag].near && this.farK > 0.5 && this.farN++ < 2) this.say('h.far', 3.5, true); if (c.drag >= 0 || c.stuck) c.drop();
  }

  // ───────────── words ─────────────
  say(k: string, secs = 4, force = false, v?: Record<string, string | number>): void { if (!force && this.hintT > 0 && this.hintNow !== 'h.start') return; if (this.hintNow === k && !v) { this.hintT = secs; return; } this.hintNow = k; this.hintT = secs; this.h.hint(this.h.tt(k, v)); }
  /** a lesson is said on the first two walls it appears on */
  private teach(k: string, secs = 5): void { if (this.seen.has(k)) return; this.seen.add(k); if (this.h.taught(k)) return; this.say('h.' + k, secs, true); }
  hush(): void { this.hintNow = ''; this.hintT = 0; this.h.hint(''); }
  snowAt(x: number, y: number, n = 8): void { this.pow.explode(quality.level === 2 ? Math.ceil(n / 2) : n, x, y); }
  iceAt(x: number, y: number, n = 8): void { this.shards.explode(quality.level === 2 ? Math.ceil(n / 2) : n, x, y); }

  // ───────────── every frame ─────────────
  update(dt: number): void {
    if (!this.ready) return; dt = Math.min(dt, 0.05); this.t += dt; const { c, finger: f, s } = this, cam = s.cameras.main; if (this.hintT > 0 && (this.hintT -= dt) <= 0 && this.hintNow) this.hush();
    f.wx = f.x; f.wy = f.y + cam.scrollY; if (performance.now() - this.lastMove > 60) f.speed *= 1 - Math.min(1, dt * 12);
    this.weather(dt);
    if (!this.kid) {
      if (f.down) { if (this.pulling && c.pull) { c.pull.x = f.x - f.sx; c.pull.y = f.y - f.sy; } else if (c.drag >= 0) { this.lift += (this.off.lift - this.lift) * Math.min(1, dt * 5); const k = 1.12; c.want.x = f.wx + this.off.x + (f.x - f.sx) * (k - 1); c.want.y = f.wy + this.off.y + (f.y - f.sy) * (k - 1) - this.lift * 52; } }
      this.env.shelter = this.w.chimneys.some((q) => Math.abs(q.x - c.x) < 78 && c.y > q.y0 - 40 && c.y < q.y1 + 60); this.env.wind = this.windV * (this.env.shelter ? 0.1 : 1) * (hasGear(this.d, 'scarf') ? 0.62 : 1);
      const rest = c.held === 2 && c.hands.every((h) => h.hold?.kind === 'shelf'); this.env.warm = (hasGear(this.d, 'mittens') ? 1.3 : 1) * (rest ? (hasGear(this.d, 'thermos') ? 2 : 1.3) : 1); const hx0 = c.drag >= 0 ? c.hands[c.drag].x : 0, hy0 = c.drag >= 0 ? c.hands[c.drag].y : 0; c.step(dt, this.env); if (c.drag >= 0) this.handV += (Math.hypot(c.hands[c.drag].x - hx0, c.hands[c.drag].y - hy0) / dt - this.handV) * Math.min(1, dt * 14); else this.handV *= 1 - Math.min(1, dt * 8);
      for (const e of c.ev) this.event(e); c.ev.length = 0; this.loads(dt); this.tired(dt);
      const busy = c.drag >= 0 || c.mode === 'rope' || c.strain > 0.5; this.still = busy ? 0 : this.still + dt; this.rig.turned = this.still > 3.4 && c.held === 2 ? 1 : 0; if (c.drag >= 0) { const h = c.hands[c.drag]; this.rig.look = clamp((h.x - c.x) / 90, -1, 1); this.rig.lookY = clamp((h.y - c.y) / 140, -1, 1); } else { const l = this.leo; this.rig.look = clamp((l.x - c.x) / 200, -1, 1); this.rig.lookY = -0.6; }
      this.rig.squint = c.grip < 0.3; this.campCheck(dt);
    }
    this.rig.update(c, dt, this.windV * 0.8 + this.M.wind * 0.3); this.leopard(dt); this.leo.update(dt); this.small(dt); this.moment?.update(dt); this.camera(dt); this.drawRope();
  }
  private camera(dt: number): void { const c = this.c, cam = this.s.cameras.main; let want = this.camWant ?? c.y + (c.drag >= 0 && c.mode === 'wall' ? Math.min(0, (c.hands[c.drag].y - c.y) * 0.18) : 0) + clamp(c.vy * 0.12, -30, 90) - H * 0.6; want = clamp(want, 0, this.w.h - H); this.camY += (want - this.camY) * Math.min(1, dt * (this.camWant !== null ? 2.6 : 3.4)); cam.scrollY = Math.round(this.camY * 2) / 2; }
  private weather(dt: number): void {
    const p = this.calm ? 0 : this.def.wind; let want = 0; if (p && !this.moment && !this.over) { this.gust -= dt; if (this.gust <= 0) { if (this.gustS === 'calm') { this.gustS = 'warn'; this.gust = 1.7; this.gustD = Math.random() < 0.5 ? -1 : 1; this.M.gust(this.gustD, 0.4); this.teach('wind', 3.6); sound.play('breath', 1.6, 0.5); } else if (this.gustS === 'warn') { this.gustS = 'blow'; this.gust = 2.1 + Math.random() * 0.9; this.M.gust(this.gustD, 1); buzz([10, 40, 10]); } else { this.gustS = 'calm'; this.gust = (p > 1.2 ? 5 : 7.5) + Math.random() * 4; } } want = this.gustS === 'warn' ? 0.16 : this.gustS === 'blow' ? 0.55 + p * 0.3 : 0; }
    this.windV += (want * this.gustD - this.windV) * Math.min(1, dt * 2.6); const st = Math.max(this.storm, this.def.moment === 'storm' && !this.camped ? clamp((this.w.h - this.c.y) / (this.w.h - this.w.camp.y)) * 0.42 : 0); this.veil.setAlpha(this.veil.alpha + (st - this.veil.alpha) * Math.min(1, dt * 1.5)); sound.wind(Math.abs(this.windV) + st * 0.8);
  }
  private tired(dt: number): void {
    const c = this.c; if (c.grip < 0.4 && c.mode === 'wall') { this.teach('tired', 3); if (!this.seen.has('tired2')) this.seen.add('tired2'); } this.breathT -= dt * (c.grip < 0.5 ? 2 : 1) * (c.drag >= 0 ? 0.6 : 1); if (this.breathT <= 0) { this.breathT = 2.6; const q = { x: 0, y: 0 }; this.rig.mouth(q); this.puff.explode(2, q.x, q.y); sound.play('breath', c.grip < 0.5 ? 1.4 : 0.6, c.grip < 0.5 ? 1.3 : 1); }
    if (c.hands.some((h) => h.shake > 0.55) && Math.floor(this.t * 7) !== Math.floor((this.t - dt) * 7)) buzz(6); if (this.rig.cap > 0 && c.drag >= 0) this.rig.cap = Math.max(0, this.rig.cap - dt * 0.8);
  }
  private event(e: Ev): void {
    const c = this.c, w = this.w; switch (e.t) {
      case 'near': buzz(5); sound.play('foot', 0.5, 1.6); break;
      case 'let': if (e.h?.kind === 'icicle') this.shatter(e.h, 0.16); if (e.h?.kind === 'axe') { const h = e.h; sound.play('strike', 0.2, 1.4); this.iceAt(h.x, h.y, 2); } break;
      case 'grip': {
        const h = e.h; if (e.q < 0) break; this.st.holds++; this.gripT = this.t; buzz(14); if (h.kind !== 'axe') { sound.play(h.kind === 'shelf' || h.kind === 'nest' ? 'snow' : h.kind === 'icicle' ? 'creak' : 'rock', 0.8); const p = c.hands[e.i]; this.snowAt(p.x, p.y + 6, h.kind === 'shelf' ? 12 : 6); } sound.note(0.55);
        if (this.st.holds === 1) this.say('h.other', 5, true); else if (this.st.holds === 3) this.teach('reach', 5); if (h.kind === 'shelf' && h.line === 3) this.teach('shelf', 4.5); else if (h.kind === 'icicle') this.teach('icicle', 4); else if (h.kind === 'crack') this.teach('crack', 4); else if (h.kind === 'rim') this.teach('chimney', 4);
        const g = this.glow.get(h); if (g?.visible) { this.st.followed++; this.glow.delete(h); sound.play('note', 0.5, 2); this.s.tweens.add({ targets: g, alpha: 0, scale: g.scale * 1.8, duration: 700, onComplete: () => g.setVisible(false) }); }
        if (h.kind === 'nest') this.bird(h); if (this.st.holds > 9 && c.anchor && this.trust > 0.1 && h.kind === 'shelf') this.teach('pull', 5); break; }
      case 'strike': sound.play('strike', e.q > 0.5 ? 0.85 : 0.5, e.q > 0.5 ? 1 : 0.75); this.iceAt(e.x, e.y, e.q > 0.5 ? 5 : 11); if (e.q < 0.5) sound.play('creak', 0.8); buzz(e.q > 0.5 ? 22 : [10, 30, 10]); break;
      case 'foot': if (c.mode === 'wall') { sound.play('foot', e.good ? 0.35 : 0.2, e.good ? 1 : 1.5); if (e.good) this.snowAt(e.x, e.y + 4, 2); } break;
      case 'clip': sound.play('clip', 0.8); buzz([8, 30, 8]); break;
      case 'slip': if (!c.anchor) { this.snowAt(c.x, w.ground, 16); sound.play('land', 0.4); if (this.st.holds) this.say('h.start', 4, true); break; } this.st.falls++; sound.play('slip', 0.9); this.hangs = 0; buzz([20, 50, 20]); this.leo.ears(1); if (!this.moment) this.leo.look(c.x, c.y); this.teach('rope', 6); break;
      case 'jump': sound.play('leap', 0.7); this.hangs = 0; this.teach('rope', 5); break;
      case 'catch': sound.play('rope', clamp(e.v / 700, 0.2, 1)); if (e.v > 300) { buzz(35); this.snowAt(c.anchor!.x, c.anchor!.y + 30, 14); } break;
      case 'bounce': sound.play('rock', 0.6, 0.7); this.snowAt(c.x, c.y + 40, 10); break;
      case 'find': { const q = this.findIm.get(e.h); if (!q) break; this.st.finds.push(q.f); q.im.setDepth(900); sound.play('chime', 0.6, 2); buzz([10, 40, 20]); this.say('h.find', 4, true, { f: this.h.tt('f.' + q.f) }); this.s.tweens.add({ targets: q.im, y: q.im.y - 70, scale: 1.5, duration: 420, ease: 'Back.easeOut', hold: 750, onComplete: () => this.s.tweens.add({ targets: q.im, x: c.x, y: c.y, scale: 0.1, duration: 330, ease: 'Cubic.easeIn', onComplete: () => q.im.setVisible(false) }) }); break; }
    }
  }
  /** things that do not hold for ever */
  private loads(dt: number): void {
    const c = this.c; for (const h of c.hands) { const k = h.hold; if (!k) continue; if (k.kind === 'icicle') { const was = k.load ?? 0; k.load = was + dt; const q = this.ice.get(k)!, lim = 4.2; q.cr.setAlpha(clamp((k.load - 0.9) / 2.4)); q.im.x = q.cr.x = k.x + (k.load > 2 ? Math.sin(this.t * 60) * 1.4 * ((k.load - 2) / 2) : 0); for (const m of [0.9, 2, 3]) if (was < m && k.load >= m) { sound.play('creak', 0.5 + m * 0.2, 0.8 + m * 0.2); buzz(8); this.iceAt(k.x, k.y + 10, 2); } if (k.load > lim) { this.shatter(k, 0); } }
      else if (k.kind === 'axe' && k.q < 0.5) { const was = k.load ?? 0; k.load = was + dt; let p = this.plates.get(k); if (!p) { p = this.s.add.image(k.x, k.y, this.bits, 'plate').setDepth(170).setAlpha(0); this.plates.set(k, p); } const lim = 3.4 - 1.5 * this.hard; p.setAlpha(clamp(k.load / (lim * 0.76)) * 0.9).setScale(0.5 + clamp(k.load / (lim * 0.88)) * 0.6); if (was < lim * 0.41 && k.load >= lim * 0.41) sound.play('creak', 0.8); if (k.load > lim) { c.break(k); p.setVisible(false); this.iceAt(k.x, k.y, 16); sound.play('shatter', 0.7); buzz(18); } } }
  }
  private shatter(k: Hold, wait: number): void { const q = this.ice.get(k); if (!q || k.gone) return; if ((k.load ?? 0) < 0.12) return; const go = () => { if (k.gone) return; this.c.break(k); q.im.setVisible(false); q.cr.setVisible(false); this.iceAt(k.x, k.y + 14, 16); sound.play('shatter', 0.8); buzz(16); }; if (wait) { this.s.time.delayedCall(wait * 1000, () => { if (!this.c.hands.some((h) => h.hold === k)) go(); }); } else go(); }
  private bird(k: Hold): void { const b = this.birds.get(k); if (!b || b.st !== 'sit') return; if (b.mad > 0.5) return; b.st = 'ride'; b.t = 0; sound.play('caw', 0.5, 1.3); this.say('h.bird', 4, true); this.st.kind++; }

  /** stuck for a while? the highest stone the lower hand can take */
  private nextHold(): { x: number; y: number } | null { const c = this.c, lo = c.held === 1 ? (c.hands[0].hold ? 1 : 0) : c.hands[0].y > c.hands[1].y ? 0 : 1, o = c.hands[1 - lo], m = c.hands[lo]; let best: { x: number; y: number } | null = null; for (const k of this.w.holds) { if (k.gone || k === o.hold || k === m.hold || k.kind === 'axe' || k.kind === 'piton' || k.kind === 'icicle' || k.kind === 'find') continue; pointOn(k, o.x, o.y - 150, Q); const d = Math.hypot(Q.x - o.x, Q.y - o.y); if (d > 180 || Q.y > m.y - 20 || o.y - Q.y > 100 + 64 * c.sup) continue; if (!best || Q.y < best.y) best = { x: Q.x, y: Q.y }; } return best; }
  /** rings, glints, birds, prints */
  private small(dt: number): void {
    const c = this.c, cam = this.s.cameras.main.scrollY; let n = 0; if (c.drag >= 0 && !this.kid) { const o = c.hands[1 - c.drag], h = c.hands[c.drag], ox = o.hold ? o.x : c.x, oy = o.hold ? o.y : c.y; for (const k of this.w.holds) { if (n >= this.rings.length) break; if (k.gone || k === o.hold || k.kind === 'axe' || k.kind === 'piton') continue; pointOn(k, h.x, h.y, Q); const d = Math.hypot(Q.x - ox, Q.y - oy); if (d > 192 || oy - Q.y > 60 + 84 * c.sup || Math.hypot(Q.x - h.fx, Q.y - h.fy) < 12) continue; const r = this.rings[n++], on = h.near === k; r.setPosition(Q.x, Q.y); r.setAlpha(r.alpha + ((on ? 1 : 0.62) - r.alpha) * Math.min(1, dt * 9)).setScale((on ? 0.86 : 0.74) + Math.sin(this.t * 4) * 0.02); }
      // the finger ran ahead of the arm: little dots show the hand can't go that far
      const f = this.finger, fx = f.wx + this.off.x, fy = f.wy + this.off.y, gap = Math.hypot(fx - h.x, fy - h.y); this.farK += ((f.down && !h.near && gap > 70 && !this.pulling ? 1 : 0) - this.farK) * Math.min(1, dt * 8); this.far.clear(); if (this.farK > 0.03) { const m = Math.min(5, Math.floor(gap / 26)); for (let i = 1; i <= m; i++) { const u = i / (m + 1); this.far.fillStyle(0xfff4e0, this.farK * (0.75 - u * 0.45)).fillCircle(h.x + (fx - h.x) * u, h.y + (fy - h.y) * u, 6 - u * 3); } } }
    else { this.far.clear(); this.farK = 0; if (!this.kid && !this.moment && !this.over && c.mode === 'wall' && c.held > 0 && !c.frozen && this.t - this.gripT > 9) { const tip = this.nextHold(); if (tip) { const r = this.rings[n++], p = 0.5 + 0.5 * Math.sin(this.t * 3.2); r.setPosition(tip.x, tip.y).setAlpha(0.5 + 0.5 * p).setScale(0.8 + 0.16 * p); if (!this.idleSaid) { this.idleSaid = true; this.say('h.idle', 5, true); } } } }
    for (; n < this.rings.length; n++) { const r = this.rings[n]; r.setAlpha(r.alpha * (1 - Math.min(1, dt * 8))); }
    const axes = c.drag >= 0 && c.hands[c.drag].axe; if (axes) this.teach('ice', 5); for (const g of this.glints) { if (g.im.y < cam - 40 || g.im.y > cam + H + 40) continue; const q = Math.pow(Math.max(0, Math.sin(this.t * 1.7 + g.p)), 5), near = axes && Math.hypot(g.im.x - c.hands[c.drag].x, g.im.y - c.hands[c.drag].y) < 46; g.im.setAlpha((axes ? 0.5 : 0.24) + q * 0.6 + (near ? 0.3 : 0)).setScale((axes ? 0.74 : 0.56) + q * 0.34 + (near ? 0.4 : 0)).setAngle(q * 14); }
    for (const [k, b] of this.birds) {
      if (b.st === 'gone') continue; b.t += dt; if (b.st === 'sit') { let d = 999; for (const h of c.hands) d = Math.min(d, Math.hypot(h.x - k.x, h.y - k.y)); const v = c.drag >= 0 ? this.handV : 0; b.im.setFlipX(c.x < k.x).setAngle(Math.sin(b.t * 2.2) > 0.9 ? 14 : 0); if (d < 230 && !this.kid) this.teach('nest', 5); if (d < 150 && v > 560) b.mad += dt * 5; else b.mad = Math.max(0, b.mad - dt * 0.4); b.im.x = k.x + 2 + (d < 120 ? Math.min(20, (120 - d) * 0.4) * (c.x < k.x ? 1 : -1) : 0); if (b.mad > 0.5) { b.st = 'gone'; sound.play('caw', 1); b.im.setFrame('birdfly'); this.rig.cap = 1; this.snowAt(c.x, c.y - 90, 16); this.s.tweens.add({ targets: b.im, x: k.x + (k.x < 360 ? 500 : -500), y: k.y - 430, duration: 1500, ease: 'Sine.easeIn' }); this.s.tweens.add({ targets: b.im, scaleY: 0.25, duration: 90, yoyo: true, repeat: 9 }); } }
      else { const q = { x: 0, y: 0 }; this.rig.crown(q); if (this.kid) { q.x = this.kid.x; q.y = this.kid.y - 208; } const a = Math.min(1, b.t / 0.5); b.im.setDepth(440).setFrame(a < 1 ? 'birdfly' : 'bird').setPosition(b.im.x + (q.x - b.im.x) * Math.min(1, a * a + dt * 12), b.im.y + (q.y + 9 - b.im.y) * Math.min(1, a * a + dt * 12) - (a < 1 ? 4 : 0)).setAngle(Math.sin(b.t * 3) * 5); if (b.t > 17) { b.st = 'gone'; sound.play('caw', 0.4); b.im.setFrame('birdfly'); this.s.tweens.add({ targets: b.im, x: b.im.x + 520, y: b.im.y - 300, duration: 2100, ease: 'Sine.easeIn' }); } }
    }
  }
  private drawRope(): void {
    const g = this.rope, c = this.c, q = { x: 0, y: 0 }; g.clear(); if (this.kid || !this.rig.root.visible) { if (!this.kid) return; q.x = this.kid.x; q.y = this.kid.y - 76; } else this.rig.waist(q, c); const a = c.anchor; if (!a) return; const taut = c.mode === 'rope', ay = a.y + 16, mx = (q.x + a.x) / 2 + (taut ? 0 : Math.sin(this.t * 0.9) * 5 + this.windV * 40), my = (q.y + ay) / 2 + (taut ? 0 : 40 + Math.abs(q.x - a.x) * 0.24);
    const line = (w: number, col: number, al: number, dx: number) => { g.lineStyle(w, col, al); let px = a.x + 1 + dx, py = ay + dx; for (let i = 1; i <= 12; i++) { const t = i / 12, u = 1 - t, x = u * u * (a.x + 1) + 2 * u * t * mx + t * t * q.x + dx, y = u * u * ay + 2 * u * t * my + t * t * q.y + dx; g.lineBetween(px, py, x, y); px = x; py = y; } }; line(5, 0x140a24, 0.4, 3); line(5, 0x7a2418, 1, 0); line(3, 0xff7a3a, 1, 0);
    let p = a; for (let i = this.w.holds.length - 1; i >= 0; i--) { const k = this.w.holds[i]; if (k.kind !== 'piton' || k.y <= p.y) continue; if (k.y - p.y > 700) break; g.lineStyle(4, 0x7a2418, 0.9).lineBetween(p.x + 1, p.y + 16, k.x + 1, k.y + 16).lineStyle(2, 0xff7a3a, 0.9).lineBetween(p.x + 1, p.y + 16, k.x + 1, k.y + 16); p = k; }
  }

  // ───────────── her ─────────────
  private print(x: number, y: number, gold: boolean, k?: Hold): void { let im = this.prints.find((q) => !q.visible); if (!im) { if (this.prints.length > 22) im = this.prints.shift()!; else im = this.s.add.image(0, 0, this.bits, 'print'); this.prints.push(im); } im.setVisible(true).setPosition(x, y).setDepth(gold ? 185 : 120).setTint(gold ? 0xffc868 : this.M.P.snowDeep).setBlendMode(gold ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL).setAlpha(0).setScale(gold ? 0.52 : 0.34).setAngle(-12 + Math.random() * 24); this.s.tweens.add({ targets: im, alpha: gold ? 0.95 : 0.6, duration: 400 }); if (k && gold) this.glow.set(k, im); }
  private leopard(dt: number): void {
    const l = this.leo, c = this.c; if (this.moment || this.leoS === 'moment') return; const near = Math.hypot(l.x - c.x, l.y - c.y), y = c.y; if (!l.busy) l.look(c.x, c.y - 40);
    if (this.leoS === 'go') return; if (this.leoS === 'help') { l.look(c.x, c.y); c.pumped = 1; this.rescue += dt; if (Math.floor(this.rescue * 1.6) !== Math.floor((this.rescue - dt) * 1.6)) { sound.play('huff', 0.4, 0.7); l.set(l.pose === 'tug' ? 'crouch' : 'tug', false, 60); } if (this.rescue > 2.4 && c.mode === 'rope' && c.drag < 0) { const sh = this.w.shelves[this.at]; c.mode = 'wall'; c.grip = 1; c.ground = false; for (const [i, h] of c.hands.entries()) { h.hold = sh.hold; h.y = sh.y; h.x = clamp(c.x + (i ? 30 : -30), sh.x0 + 20, sh.x1 - 20); } sound.play('snow', 0.8); this.snowAt(c.x, sh.y, 12); buzz(20); } if (c.mode === 'wall') { c.pumped = 0; this.leoS = 'watch'; l.purr(2); l.slowBlink(); this.settle(); } return; }
    // fast hands near a wild cat
    const mine = this.kid ? 0 : this.handV; if (near < this.gap + 90 && mine > 1500 && this.leoMode === 'all') this.wary += dt * 3; else this.wary = Math.max(0, this.wary - dt * 0.35); l.ears(this.wary > 0.25 ? -1 : near < this.gap + 160 ? 0.6 : 0); if (near < this.gap + 90 && this.wary > 0.12) this.teach('calm', 3.5);
    const p = this.perches[this.at], d = y - p.y; if (this.wary > 0.85 && this.at < this.perches.length - 1) { this.wary = 0; this.st.scares++; sound.play('huff', 0.9); this.say('h.scared', 3.5, true); this.move(true); return; }
    // a friend on the rope
    if (c.mode === 'rope') this.hangs += dt; else this.hangs = 0; if (this.hangs > 3.6 && this.trust >= 0.42 && !l.busy) { const sh = this.w.shelves.find((q) => c.anchor && Math.abs(q.y - c.anchor.y) < 90); if (sh) { this.leoS = 'go'; this.rescue = 0; this.guideTo('all'); this.at = sh.i; const x = clamp(c.anchor!.x + 104, sh.x0 + 60, sh.x1 - 60); l.leap(x, sh.y - 1, () => { this.leoS = 'help'; l.face(-1); l.set('tug'); this.say('h.helped', 4, true); }, { T: 0.8, wait: 0.3 }); return; } }
    if (c.mode === 'rope' && this.trust >= 0.42) return; if (this.at < this.perches.length - 1 && d < this.gap && this.t - this.shownAt > (d < -60 ? 0.2 : 1.2)) { this.move(false); return; }
    // small life
    this.acting -= dt; if (this.acting < 0 && !l.busy) { this.acting = 4 + Math.random() * 4; const q = Math.random(), base = l.pose === 'lie' ? 'lie' : 'sit', back = (ms: number) => this.s.time.delayedCall(ms, () => { if (this.leoS === 'watch' && !l.gone && !l.busy) l.set(base); }); if (this.trust > 0.1 && Math.abs(l.x - c.x) < 170 && d > 260 && d < 760 && q < 0.6 && !this.clump.visible && !this.kid) { l.set(l.pose === 'lie' ? 'dangle' : 'bat'); this.s.time.delayedCall(280, () => this.dropClump(l.x + 60 * l.dir, l.y - 10)); back(900); } else if (q < 0.4) { l.set('lick'); back(2200); } else if (q < 0.62) { l.set('stretch'); l.mouth(1100); back(1500); } else { l.slowBlink(1000); if (this.trust > 0.4) l.purr(1.6); } }
  }
  private dropClump(x: number, y: number): void { const m = this.clump, c = this.c; m.setVisible(true).setPosition(x, y).setAngle(0); const T = Math.max(300, Math.sqrt(Math.max(60, c.y - 100 - y)) * 34); this.s.tweens.add({ targets: m, y: c.y - 96, x: x + (Math.abs(x - c.x) < 120 ? (c.x - x) * 0.8 : 0), angle: 200, duration: T, ease: 'Quad.easeIn', onComplete: () => { m.setVisible(false); this.snowAt(m.x, m.y, 18); if (Math.abs(m.x - c.x) < 60 && !this.kid) { this.rig.cap = 1; sound.play('snow', 1, 0.7); buzz(20); this.leo.eyes('happy'); this.s.time.delayedCall(1100, () => this.leo.eyes('open')); if (this.hintT <= 0 || this.hintNow === 'h.snow') this.say('h.snow', 3); } } }); }
  /** up to the next shelf by way of real stones; on guiding walls her paws go on glowing there */
  private move(hurt: boolean): void {
    const l = this.leo, a = this.perches[this.at], sec = this.w.sections[this.at + 1], b = this.perches[this.at + 1], late = this.c.y < a.y - 60, guide = (!!this.def.guide || this.trust > 0.8) && !late, way: { x: number; y: number; k?: Hold }[] = []; const first = this.leoMode; if (first !== 'all') { this.guideTo('all'); l.setPos(a.x, a.y); this.berm.setVisible(false); } this.leoS = 'go'; this.print(a.x - 14, a.y + 5, false); this.print(a.x + 26, a.y + 9, false); if (first === 'tail') this.say('h.print', 4);
    if (sec) { const li = guide && !hurt ? this.easy(sec.i) : a.x < 360 ? 0 : 1, ks = this.w.holds.filter((k) => k.sec === sec.i && k.line === li && !k.seg && k.kind !== 'icicle' && k.kind !== 'find' && k.kind !== 'nest').sort((p, q) => q.y - p.y); if (ks.length > 3 && guide) { for (const k of ks) this.print(k.x, k.y + 2, true, k); way.push(ks[1]); way.push({ x: sec.nub.x, y: sec.nub.y - 1 }); way.push(ks[ks.length - 2]); } else way.push({ x: sec.nub.x, y: sec.nub.y - 1 }); if (guide) this.teach('follow', 5); } else this.shownAt = this.t;
    way.push(b); this.at++; let i = 0; const step = () => { const q = way[i++]; if (!q) { this.leoS = 'watch'; this.wary = 0; l.ears(hurt ? -1 : 0); if (hurt) this.s.time.delayedCall(2500, () => l.ears(0)); this.settle(); return; } l.leap(q.x, q.y, step, { wait: i === 1 ? (hurt || late ? 0.12 : 0.5) : 0.1 }); }; step();
  }
  private easy(sec: number): number { const k = this.w.sections[sec].kinds, r = (q: string) => (q === 'chimney' ? 0 : q === 'knobs' ? 1 : q === 'nest' ? 2 : q === 'tiny' ? 3 : 9); return r(k[0]) <= r(k[1]) ? 0 : 1; }

  // ───────────── camp ─────────────
  private campCheck(dt: number): void {
    const c = this.c, w = this.w; if (c.mode !== 'wall' || this.kid) return; const both = (q: Shelf) => c.hands.every((h) => h.hold === q.hold), one = (q: Shelf) => c.hands.some((h) => h.hold === q.hold), past = !this.camped && c.y < w.camp.y - 30, q = !this.camped && (past || one(w.camp)) ? w.camp : one(w.top) ? w.top : null; if (!q) { this.campT = 0; return; } if (c.drag >= 0 && !past) return; this.campT += dt * (both(q) || past ? 2 : 1); if (this.campT > 0.42) this.mantle(q);
  }
  private mantle(q: Shelf): void {
    const c = this.c, s = this.s, x = clamp(c.x, q.x0 + 80, q.x1 - 80); c.frozen = true; c.drag = -1; c.pull = null; this.pulling = false; this.hush(); this.rig.visible(false); this.snowAt(x, q.y, 24); sound.play('snow', 1); sound.play('huff', 0.3, 1.4); const k = (this.kid = createKid(s, x, q.y + 60, { scale: 0.56 })); k.setDepth(410); s.tweens.add({ targets: k, y: q.y + 2, duration: 430, ease: 'Back.easeOut' }); this.camWant = q.y - H * 0.64; const camp = q === w0(this) && !this.camped; this.camped = this.camped || camp; this.leoS = 'moment'; this.storm = Math.max(this.storm, 0);
    if (camp) s.time.delayedCall(650, () => { if (!this.over) this.moment = new Moment(this, q, () => this.leave(q)); if (this.finger.down) (this.moment as Moment | null)?.press(); }); else s.time.delayedCall(900, () => this.farewell(q));
  }
  private leave(q: Shelf): void { this.moment = null; if (q === this.w.top) { this.finish(); return; } const k = this.kid!, s = this.s; this.storm = 0; this.camWant = null; const c = this.c; c.stand(k.x, q.y); this.camWant = null; k.destroy(); this.kid = null; this.rig.visible(true); this.snowAt(c.x, q.y, 12); this.at = Math.min(q.i + 1, this.perches.length - 1); this.leoS = 'watch'; this.guideTo('all'); void s; this.hold(); }
  /** a finger that never left the glass goes on working in the next scene */
  private hold(): void { const f = this.finger, p = this.s.input.activePointer; if (!p.isDown) { f.down = false; return; } f.down = true; f.x = f.sx = p.x; f.y = f.sy = p.y; f.wx = p.x; f.wy = p.y + this.s.cameras.main.scrollY; this.grab(); }
  private farewell(q: Shelf): void { const l = this.leo, k = this.kid!; const p = this.perches[this.perches.length - 1]; if (l.y > q.y + 30 || !l.vis) l.setPos(p.x, p.y); k.lookAt(l.x); l.look(k.x, k.y - 100); l.set('sit'); l.slowBlink(1000); this.s.time.delayedCall(700, () => { k.wave(); l.purr(2); }); this.s.time.delayedCall(2300, () => { l.leap(p.x < 360 ? -190 : W + 190, q.y - 170, () => undefined, { wait: 0.4 }); }); this.s.time.delayedCall(this.fast ? 2600 : 3600, () => this.finish()); }
  finish(): void { if (this.over) return; this.over = true; this.hush(); sound.play('chime', 0.8); this.h.done(this.st); }
  /** the whiteout lies over everything, or only over the mountain behind you two */
  veilDepth(d: number): void { this.veil.setDepth(d); }
  /** a rope of ice she has knocked down for you */
  addChain(x: number, y0: number, y1: number): Hold { const seg: number[] = []; for (let y = y0; y >= y1; y -= 40) seg.push(x + Math.sin(y * 0.02) * 9, y); const k: Hold = { id: 70001, kind: 'chain', x, y: (y0 + y1) / 2, q: 0.92, sec: -1, line: 0, seg }; this.w.holds.push(k); return k; }
  point(k: Hold, x: number, y: number): { x: number; y: number } { return pointOn(k, x, y, { x: 0, y: 0 }); }
  info(): object { const c = this.c; if (!this.ready) return { ready: false }; return { ready: true, x: c.x, y: c.y, mode: c.mode, grip: c.grip, sup: c.sup, held: c.held, drag: c.drag, camY: this.s.cameras.main.scrollY, hands: c.hands.map((h) => ({ x: h.x, y: h.y, k: h.hold?.kind ?? null, near: h.near?.kind ?? null })), at: this.at, leo: { x: this.leo.x, y: this.leo.y, pose: this.leo.pose }, moment: this.moment?.info() ?? null, kid: !!this.kid, over: this.over, st: this.st, floor: c.floor, wind: this.windV, camped: this.camped }; }
  destroy(): void { sound.end(); }
}
const w0 = (r: Run): Shelf => r.w.camp;
