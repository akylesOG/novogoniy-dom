import Phaser from 'phaser';
import { audio } from '../../core/audio';
import { lang } from '../../core/i18n';
import type { uiRows } from '../../core/layout';
import { FONT_UI, H, W } from '../../core/style';
import { glassLabel, mix, type ForestPalette } from '../../forest';
import type { Art } from './art';
import { Dog } from './critters';
import { type Cargo, type MailSave, REGIONS, type Stamp, STAMPS, type Who, quality, trustLevel } from './data';
import { Sight } from './fauna';
import { Postman } from './postman';
import { Rope, ROPE } from './rope';
import { Route, SOLID, type Kind, type RouteOpts, type Thing } from './route';
import { buzz, sound } from './sound';
import { FAR, HOR, KID_Z, View } from './view';

/**
 * ONE RIDE. Thumb: drag sideways = lean on the rope · let go = glide · swipe up = hop (and «go!» for the dog) ·
 * pull down = brake. Everything else is a consequence of where you swing. `tick` = rules, `draw` = picture.
 */
type TT = (k: string, v?: Record<string, string | number>) => string;
export interface Host { tt: TT; hint(t: string): void; rows: ReturnType<typeof uiRows>; done(r: Result): void; seen(k: string): boolean }
export interface Opts { auto: number; speed: number; sight?: string }
export interface Result { o: RouteOpts; q: number; stops: number; hit: number; perfect: number; cones: number; falls: number; trust: number; stamps: Stamp[]; best: number }
interface Look { im: Phaser.GameObjects.Image; prop: string; dx: number; ds: number; up: number; sc: number; hold?: boolean }
interface Live { t: Thing; look: Look[]; glow?: Phaser.GameObjects.Image; bob: number }
const cl = Phaser.Math.Clamp, REACH = 2.35, NEAR = 1.25;
const HOME: Partial<Record<Who, string>> = { petrovna: 'hut', mikhalych: 'hut', silent: 'hut', moroz: 'hut', hedgehog: 'den', hare: 'den', fox: 'den', bear: 'den', owl: 'hollow', kolya: 'icehut' };
/** little ones stand right at the box, people a step behind */
const SIDE: Partial<Record<Who, number>> = { hedgehog: 0.95, hare: 0.95, fox: 1.1 };

export class Ride {
  readonly route: Route; readonly view: View; readonly rope = new Rope(); private dog: Dog; private kid: Postman; readonly P: ForestPalette;
  // dog and rider
  sd: number; xd = 0; private vxd = 0; v = 0; alt = 0; vy = 0; private airT = 0; private lane = 1; private laneSet = false; mood: 'run' | 'hare' | 'shy' | 'home' = 'run'; private moodT = 0; private moodX = 0; private boost = 0; private urgeCd = 0;
  // thumb
  u = 0; held = false; brake = 0; private ax = 0; private ay = 0; private py: [number, number][] = []; private hopLock = 0; private hopWant = 0; private swung = 0;
  // the round
  state: 'go' | 'fall' | 'home' | 'end' = 'go'; t = 0; private fallT = 0; private safe = 0; hit = 0; perfect = 0; falls = 0; cones = 0; combo = 0; private comboT = 0; private flow = 0; flowT = 0; private lastEdge = 0; flowBest = 0; private trust = 0; private lit = 0; private cans = 0; private wind = 0; private gustT = 0; private gustD = 1;
  private cargo: Cargo = 'letter'; private cargoV = 1; private cargoQ: number[] = []; private cargoMax = 1; oil = 48; private oilMax = 48; private done = false; private homeT = 0;
  private ti = 0; private live: Live[] = []; private free: Phaser.GameObjects.Image[] = []; private sight?: Sight; private sightAt = -1; private sightKind?: Stamp; private stamps: Stamp[] = [];
  private g: Phaser.GameObjects.Graphics; private tr: Phaser.GameObjects.Graphics; private spray: Phaser.GameObjects.Particles.ParticleEmitter; private track: [number, number, boolean][] = []; private shade: Phaser.GameObjects.Image[]; private dark?: Phaser.GameObjects.Image; private beam?: Phaser.GameObjects.Image;
  private notes: { c: Phaser.GameObjects.Container; f: () => { x: number; y: number }; t: number; hw: number }[] = []; private mails: { im: Phaser.GameObjects.Image; t: number; s: number; x: number; up: number; s1: number; x1: number; up1: number; cb: () => void }[] = []; private hintT = 0; private hud!: Hud;
  constructor(private scene: Phaser.Scene, private host: Host, private art: Art, o: RouteOpts, private save: MailSave, private opts: Opts) {
    this.P = art.P; this.route = new Route(o); this.view = new View(scene, this.route, art, art.P, o.seed); this.sd = ROPE + KID_Z + 1; const add = scene.add;
    this.tr = add.graphics(); this.g = add.graphics(); this.shade = [0, 1].map(() => add.image(0, 0, art.key('shade'))); this.dog = new Dog(scene, art); this.kid = new Postman(scene, art);
    this.spray = add.particles(0, 0, 'dot', { emitting: false, lifespan: { min: 260, max: 620 }, speedX: { min: -40, max: 40 }, speedY: { min: -150, max: -20 }, gravityY: 420, scale: { start: 0.62, end: 0.1 }, alpha: { start: 0.9, end: 0 }, tint: [art.P.snowLit, mix(art.P.snowLit, art.P.snow, 0.5)], maxAliveParticles: 90 });
    if (art.has('dark') && (o.region === 'pines' || o.endless)) { const k = 4.7 + save.gear.lamp * 0.75; this.dark = add.image(0, 0, art.key('dark')).setOrigin(0.5, 0.58).setScale(k * 1.12, k).setDepth(1); this.beam = add.image(0, 0, art.key('beam')).setOrigin(0.5, 1).setScale(2.1 + save.gear.lamp * 0.3).setBlendMode(Phaser.BlendModes.ADD).setDepth(1.1); }
    this.oil = this.oilMax = 48 + save.gear.lamp * 6; this.hud = new Hud(scene, host, art, !!o.endless); this.pickSight(); this.nextCargo(); this.wire(); sound.start(o.region); this.place(0); this.draw(0);
    scene.time.delayedCall(500, () => { audio.play('ski.bark', { volume: 0.7 }); this.dog.glance = 0; });
    if (o.endless) this.hintOnce('night', 3.4); else if (!save.rides) this.hintOnce('swing', 6); else if (o.region === 'ravine') this.hintOnce('wall', 4); else if (o.region === 'river') this.hintOnce('ice', 4); else this.hintOnce('brake', 4);
  }
  get sk(): number { return this.sd - this.rope.back; }
  get x(): number { return this.xd + this.rope.x; }
  private level(): number { return trustLevel(this.save.trust); }

  // ───────────────────────────── thumb ─────────────────────────────
  private wire(): void {
    const inp = this.scene.input, now = () => performance.now();
    const down = (p: Phaser.Input.Pointer, over: unknown[]) => { if (over.length || this.opts.auto) return; this.held = true; this.ax = p.x; this.ay = p.y; this.u = 0; this.py = [[now(), p.y]]; };
    const move = (p: Phaser.Input.Pointer) => {
      if (!this.held) return; const R = 125, dx = p.x - this.ax; if (Math.abs(dx) > R) this.ax = p.x - Math.sign(dx) * R; const q = (p.x - this.ax) / R; this.u = Math.sign(q) * Math.pow(Math.abs(q), 1.15);
      const t = now(); this.py.push([t, p.y]); while (this.py.length > 2 && t - this.py[0][0] > 150) this.py.shift(); const rise = Math.max(...this.py.map((z) => z[1])) - p.y;
      if (rise > 62 && rise > Math.abs(dx) * 0.8 && t > this.hopLock) { this.hopLock = t + 380; this.hopWant = 0.22; this.urge(); this.py = [[t, p.y]]; }
      if (p.y < this.ay || t < this.hopLock + 500) this.ay = p.y; this.brake = cl((p.y - this.ay - 85) / 80, 0, 1);
    };
    const up = () => { this.held = false; this.u = 0; this.brake = 0; }; inp.on('pointerdown', down); inp.on('pointermove', move); inp.on('pointerup', up); inp.on('pointerupoutside', up);
    this.off = () => { inp.off('pointerdown', down); inp.off('pointermove', move); inp.off('pointerup', up); inp.off('pointerupoutside', up); };
  }
  private off = (): void => undefined;
  destroy(): void { this.off(); sound.stop(); }
  /** «Go on!» — always a hop for you; the dog obeys once he trusts you a little */
  private urge(): void {
    if (this.urgeCd > 0 || this.state !== 'go') return; this.urgeCd = 2.4; const L = this.level();
    if (this.mood === 'hare' && L >= 3) { this.mood = 'run'; this.moodX = 0; this.say(this.dogTop, 'stay'); audio.play('ski.bark', { volume: 0.5 }); this.dog.happy = 1; return; }
    if (L >= 1 || this.cargo === 'wire') { this.boost = 1.9; this.dog.happy = 0.8; if (Math.random() < 0.6) audio.play('ski.bark', { volume: 0.45, pitch: 1.1 }); } else this.dog.glance = 0.7;
  }
  private dogTop = () => { const p = this.view.at(this.sd, this.xd); return { x: p.x, y: p.y - p.k * 2.4 }; };
  private kidTop = () => { const p = this.view.at(this.sk, this.x, this.alt); return { x: p.x, y: p.y - p.k * 2.5 }; };
  private say(f: () => { x: number; y: number }, key: string, v?: Record<string, string | number>, warm = false): void {
    while (this.notes.length > 2) this.notes.shift()!.c.destroy(); const c = glassLabel(this.scene, this.P, 0, 0, this.host.tt(key, v), { size: 28, accent: warm ? this.P.warm : undefined }).setDepth(900).setScale(0.4); this.scene.tweens.add({ targets: c, scale: 1, duration: 240, ease: 'Back.easeOut' }); this.notes.push({ c, f, t: 1.7, hw: c.w / 2 + 18 });
  }
  private hintOnce(k: string, sec = 3.4): void { if (!this.host.seen(k)) { this.host.hint(this.host.tt(`h.${k}`)); this.hintT = sec; } }

  // ───────────────────────────── rules ─────────────────────────────
  update(real: number): void { const dt = Math.min(0.05, real) * this.opts.speed; let left = dt; while (left > 0.0001) { const h = Math.min(0.034, left); this.tick(h); left -= h; } this.draw(dt); }
  private tick(dt: number): void {
    const R = this.route, S = this.save; this.t += dt; this.safe -= dt; this.urgeCd -= dt; this.hopWant -= dt; this.boost = Math.max(0, this.boost - dt); if (this.state === 'end') return; if (this.state === 'home') { this.home(dt); return; } if (this.opts.auto) this.pilot(dt);
    R.extend(this.sd + 345); const s0 = this.sk, x0 = this.x, rg = R.o.region, ice = rg === 'river', air = this.alt > 0.02 || this.vy > 0;
    // dog: his lane, his moods
    const ln = R.lane(this.sd); if (ln < 0.05) this.laneSet = false; else if (!this.laneSet) { this.lane = this.rope.a + this.u * 0.4 >= 0 ? 1 : -1; if (ln > 1.9) { this.laneSet = true; const f = R.forkAt(this.sd); if (f && f.rough === this.lane) this.say(this.dogTop, 'short'); } }
    this.moodT -= dt; if (this.mood !== 'run' && this.moodT <= 0) { this.mood = 'run'; this.moodX = 0; }
    const xt = this.lane * ln + this.moodX + Math.sin(this.t * 0.7) * 0.15 + this.rope.x * 0.05; this.vxd += ((xt - this.xd) * 9 - this.vxd * 5.2) * dt; this.xd += this.vxd * dt; this.dog.steer = cl(this.vxd * 0.35, -1, 1);
    // pace
    const lanePos = Math.abs(this.x - this.lane * ln), deep = !ice && rg !== 'ravine' && lanePos > 4.4 && !air, fall = this.state === 'fall'; const slope = (R.hill(this.sd + 4) - R.hill(this.sd - 4)) / 8;
    let want = 10.2 + REGIONS.indexOf(rg) * 0.3 + S.gear.harness * 0.55 + Math.min(1.2, this.t * 0.02) + this.flow * 0.28 + (this.boost > 0 ? 2.8 : 0) - slope * 6; if (this.mood === 'hare') want += 2; if (deep) want -= 3.3 - S.gear.skis; want -= this.brake * 5.4; if (fall) want = 4.2; if (R.len - this.sk < 70) want += 1; if (this.t < 1.2) want *= 0.5;
    this.v += (want - this.v) * Math.min(1, dt * (fall ? 3.4 : 1.7)); this.sd += this.v * dt;
    // wind
    this.gustT -= dt; const wg = this.gustT > 0 && this.gustT < 2.7 ? Math.sin((this.gustT / 2.7) * Math.PI) : 0; this.wind = wg * this.gustD * 13; this.view.wind = wg * this.gustD;
    // swing
    this.rope.step(dt, { u: fall ? 0 : this.u, held: this.held }, { curve: R.curve(this.sk + 2), grip: ice ? 0.36 : deep ? 1.1 : 1, wind: this.wind, air }, this.v); const x = this.x, s = this.sk; this.swung = Math.max(this.swung, Math.abs(this.rope.x));
    // off the snow and back
    if (!air && !fall) { if (this.hopWant > 0) { this.vy = 4.7; this.alt = 0.03; this.hopWant = 0; this.airT = 0; audio.play('ski.hop', { volume: 0.6 }); this.puff(6); } else if (rg === 'ravine' && Math.abs(x) > 3.1 && this.rope.vx * x > 0 && Math.abs(this.rope.vx) > 5.9) { this.vy = Math.min(6.2, (Math.abs(this.rope.vx) - 4) * 1.05); this.alt = 0.03; this.airT = 0; audio.play('ski.hop', { volume: 0.7, pitch: 1.2 }); this.puff(10); } }
    if (this.alt > 0 || this.vy > 0) { this.airT += dt; this.vy -= 13 * dt; this.alt += this.vy * dt; if (this.alt <= 0) { const hard = -this.vy; this.alt = 0; this.vy = 0; audio.play('ski.land', { volume: Math.min(1, 0.25 + hard * 0.09) }); this.puff(hard > 6 ? 18 : 8); buzz(hard > 6 ? 18 : 8); if (hard > 6.3) { if (this.airT > 0.9) { this.gainFlow(); this.say(this.kidTop, 'air'); } this.bump(S.gear.bag >= 2 ? 0 : 0.34, 'crack'); } } }
    // a clean swing from one side to the other keeps the music growing
    this.flowT -= dt; if (this.flowT < 0 && this.flow > 0) { this.flow--; this.flowT = 1.1; } if (Math.abs(this.rope.x) > 2 && Math.sign(this.rope.x) !== this.lastEdge) { if (this.lastEdge && this.flowT > -0.01 || !this.lastEdge) this.gainFlow(); this.lastEdge = Math.sign(this.rope.x); this.flowT = 3; }
    this.comboT -= dt; if (this.comboT < 0) this.combo = 0;
    this.carry(dt, deep); if (R.o.endless) { this.oil -= dt * (1 + this.hit * 0.06); if (this.oil <= 0) { this.finish(); return; } }
    if (fall) { this.fallT -= dt; if (this.fallT <= 0) { this.state = 'go'; this.kid.tumbling = false; this.kid.snowy = 1; this.safe = 1.6; this.puff(20); this.dog.glance = 1; audio.play('ski.whine', { volume: 0.6 }); } }
    this.meet(s0, s, x0, x); this.wonder(dt);
    if (!R.o.endless && R.len - s < 15) { this.state = 'home'; this.kid.tumbling = false; this.homeT = 0; this.hx0 = [s, x, this.sd, this.xd, this.v]; }
    this.hintT -= dt; if (this.hintT < 0 && this.hintT > -1) { this.hintT = -9; this.host.hint(''); if (this.t < 14) this.hintOnce('free', 2.6); }
    this.kid.step(dt, { lean: this.u, edge: this.rope.vx, air: this.alt, vy: this.vy, v: this.v, brake: this.brake > 0.2, rope: this.rope.a }); this.dog.hop = this.alt; this.dog.step(dt, this.v); sound.air(this.v * 62 + Math.abs(this.rope.vx) * 40, !air, wg); sound.tune(dt, Math.min(1, 0.12 + this.flow * 0.17), this.v);
  }
  private gainFlow(): void { this.flow = Math.min(6, this.flow + 1); this.flowT = 3; if (this.flow > this.flowBest) { this.flowBest = this.flow; this.trust += 0.25; } if (this.flow >= 3) { this.dog.happy = 0.9; if (this.flow === 3 || this.flow === 6) { this.say(this.kidTop, 'swing', { n: this.flow }, true); this.dog.glance = 0.9; audio.play('ski.gliss', { volume: 0.4 }); } } }

  private nextCargo(): void {
    if (this.route.o.endless) { const q = this.route.stops.find((t) => !t.done); this.cargo = q?.cargo ?? 'letter'; this.cargoV = this.cargo === 'kitten' ? 0.6 : 1; return; }
    const q = this.route.o.n >= 0 ? this.stopsPlan().find((c) => c !== 'letter') : undefined; this.cargo = q ?? 'letter'; this.cargoV = q === 'kitten' ? 0.62 : 1; if (q === 'wire') { const i = this.stopsPlan().indexOf('wire'), n = this.stopsPlan().length, d = i === n - 1 ? this.route.len : 125 + ((this.route.len - 125) * i) / (n - 1); this.cargoMax = d / 10.6 + 5; }
  }
  private stopsPlan(): Cargo[] { return this.route.plan.map((q) => q.cargo); }
  private carry(dt: number, deep: boolean): void {
    const c = this.cargo; if (c === 'letter') return; const say = (k: string) => { if (this.t > 7 && this.t < 8) this.hintOnce(k, 3.6); }; say(c);
    if (c === 'pies') this.cargoV -= dt * (0.0062 + this.brake * 0.05 + (deep ? 0.04 : 0) + (this.state === 'fall' ? 0.08 : 0)); if (c === 'wire') this.cargoV -= dt / this.cargoMax;
    if (c === 'kitten') { this.cargoV += dt * (Math.abs(this.rope.vx) > 2.2 ? 0.075 : -0.034); if (Math.random() < dt * (this.cargoV < 0.35 ? 0.7 : 0.08)) audio.play('ski.mew', { volume: 0.5, pitch: this.cargoV < 0.35 ? 1.15 : 0.9 }); } this.cargoV = cl(this.cargoV, 0, 1);
  }
  private bump(k: number, sfx: string): void { if (!k) return; if (this.cargo === 'glass') { this.cargoV = Math.max(0, this.cargoV - k); audio.play(`ski.${sfx}`, { volume: 0.8 }); } else if (this.cargo === 'kitten' && k > 0.3) { this.cargoV = Math.max(0, this.cargoV - k); audio.play('ski.mew', { volume: 0.7, pitch: 1.3 }); } }

  /** everything the skier passed between two frames */
  private meet(s0: number, s: number, x0: number, x: number): void {
    const T = this.route.things, air = this.alt; while (this.ti < T.length && T[this.ti].s < s - 8) this.ti++;
    for (let i = this.ti; i < T.length; i++) {
      const t = T[i]; if (t.s > this.sd + 30) break; if (t.done) continue; const d = t.s - s;
      if (t.kind === 'cone') { if (Math.abs(d) < 0.8 && Math.abs(t.x - x) < 1.02 && Math.abs(t.y - 0.35 - air) < 1.35) this.pick(t); else if (d < -1.4) { t.done = true; if (this.level() >= 4 && Math.abs(t.x - x) < 2.4) { this.cones++; } } continue; }
      if (t.kind === 'hare' && t.s - this.sd < 12) { t.done = true; const calm = [1, 0.7, 0.4, 0][this.save.gear.bell]; this.sightOf('hare', t.x); if (calm > 0) { this.mood = 'hare'; this.moodT = 1.2 + 2.4 * calm; this.moodX = t.x * (1.2 + 1.5 * calm); this.say(this.dogTop, 'hare'); audio.play('ski.bark', { volume: 0.8 }); this.scene.time.delayedCall(420, () => audio.play('ski.bark', { volume: 0.6, pitch: 1.1 })); } else audio.play('ski.jingle', { volume: 1 }); continue; }
      if (t.kind === 'gust' && d < 6) { t.done = true; this.gustT = 3.5; this.gustD = t.x; this.hintOnce('gust', 2.6); this.say(() => ({ x: W / 2, y: HOR + 40 }), 'gust'); audio.play('whoosh', { volume: 0.5, pitch: 0.6 }); continue; }
      if (t.kind === 'chest' && !t.v && t.s - this.sd < 14 && this.level() >= 2) { t.v = 1; this.say(this.dogTop, 'dry'); this.moodX = Math.sign(t.x) * 0.9; this.mood = 'shy'; this.moodT = 1.2; audio.play('ski.bark', { volume: 0.4, pitch: 1.2 }); }
      if (t.kind === 'drift' && t.s - this.sd < 7 && this.mood === 'run' && t.s > this.sd) { this.mood = 'shy'; this.moodT = 1.5; this.moodX = -Math.sign(t.x || 1) * 2.4; }
      if (t.kind === 'log' && d < 24 && d > 14 && t.v) this.hintOnce('hop', 2.2); if (t.kind === 'stop' && d < 46 && d > 30) this.hintOnce('box', 3); if (t.kind === 'sign' && d < 34) this.hintOnce('fork', 3); if (t.kind === 'lantern' && d < 30) this.hintOnce('lamp', 3);
      if (t.kind === 'stop') { if (!t.last && d <= 2.6 && s > t.s - 6) this.deliver(t, x); continue; }
      if (!(s0 < t.s && s >= t.s)) continue; const f = (t.s - s0) / Math.max(1e-4, s - s0), dx = Math.abs(x0 + (x - x0) * f - t.x);
      switch (t.kind) {
        case 'ramp': if (dx < t.w && air < 0.5 && this.state === 'go') { this.vy = 5.6 + this.v * 0.1; this.alt = 0.05; this.airT = 0; audio.play('ski.hop', { volume: 0.9, pitch: 0.8 }); audio.play('ski.gliss', { volume: 0.35 }); this.dog.glance = 0.7; } break;
        case 'can': if (dx < t.w + 0.1 && air < 1.6) { t.done = true; this.cans = t.v === 0 ? 1 : this.cans + 1; audio.play('ski.can', { volume: 0.8, pitch: 0.9 + this.cans * 0.08 }); buzz(10); this.swap(t, 'canHit'); this.fling(t); this.kid.toss(Math.sign(t.x - x) || 1); if (this.cans === 5) { this.say(this.kidTop, 'all', undefined, true); this.gain(5); audio.play('ski.mail', { volume: 0.7 }); } } else if (t.v === 0) this.cans = 0; break;
        case 'lantern': if (dx < t.w + 0.5) { t.done = true; if (t.v === 0) this.lit = 0; this.lit++; this.swap(t, 'lamp1'); this.lightUp(t); this.gain(1); this.oil = Math.min(this.oilMax, this.oil + 2.5); audio.play('ski.pick', { volume: 0.9, pitch: 1 + this.lit * 0.2 }); if (this.lit === 4) { this.say(this.kidTop, 'lamps', undefined, true); this.gain(5); audio.play('ski.mail', { volume: 0.7 }); } } break;
        case 'chest': if (dx < t.w) { t.done = true; const n = 8 + Math.floor(this.route.level * 8); this.gain(n); this.say(this.kidTop, 'chest', { n }, true); audio.play('ski.gliss', { volume: 0.6 }); this.trust += 0.5; this.dog.happy = 1.5; this.hide(t); this.glitter(t); } break;
        case 'drift': if (dx < t.w && air < 0.3) { this.v = Math.max(5, this.v - 5 + this.save.gear.skis * 1.5); this.puff(30); this.kid.snowy = 0.8; audio.play('ski.land', { volume: 0.8, pitch: 0.7 }); } break;
        default: { const q = SOLID[t.kind]; if (q && this.safe <= 0 && this.state === 'go') { const w = t.w + (t.kind === 'log' ? -0.05 : 0.24); if (dx < w && air < q.hop) { this.fall(t); } else if (dx < w + 0.6 && air < 1 && t.kind !== 'log') { this.trust += 0.06; if (this.flow) this.flowT = Math.max(this.flowT, 1.6); if (t.kind !== 'pole' && Math.random() < 0.3) this.say(this.kidTop, 'near'); } } }
      }
    }
  }
  private fall(t: Thing): void {
    this.state = 'fall'; this.fallT = 1.55; this.falls++; this.flow = 0; this.flowT = 0; this.lastEdge = 0; this.kid.tumbling = true; this.alt = 0.05; this.vy = 3.4; const wet = t.kind === 'hole', lost = Math.min(this.cones, 3); this.cones -= lost; this.hud.bump();
    this.say(this.kidTop, wet ? 'wet' : `fall${1 + (this.falls % 3)}`); audio.play(wet ? 'ski.splash' : 'ski.land', { volume: 1 }); buzz([30, 40, 20]); if (!wet) audio.play('ski.can', { volume: 0.18, pitch: 0.5 }); this.puff(34); this.dog.glance = 1.5; this.bump(0.5, 'crack'); if (t.kind === 'snowman' || t.kind === 'sapling') this.hide(t);
  }
  private deliver(t: Thing, x: number): void {
    t.done = true; const d = Math.abs(t.x - x), R = REACH + this.save.gear.bag * 0.4, l = this.live.find((q) => q.t === t), who = t.who!, up = who === 'owl' ? 2.4 : 1, tx = t.x + Math.sign(t.x) * (SIDE[who] ?? 1.2);
    if (d > R || this.state === 'fall' && d > NEAR) { this.say(() => { const p = this.view.at(Math.max(t.s, this.sk - 2), t.x); return { x: cl(p.x, 130, W - 130), y: Math.min(H * 0.6, p.y - p.k * 2) }; }, 'miss'); audio.play('ski.whine', { volume: 0.5, pitch: 0.8 }); if (!t.again && !this.route.o.endless && this.route.len - t.s > 120) { this.route.again(t, t.s + 86 + Math.random() * 6); this.ti = 0; while (this.ti < this.route.things.length && this.route.things[this.ti].s < this.sk - 8) this.ti++; this.scene.time.delayedCall(900, () => this.say(() => ({ x: t.x > 0 ? W - 170 : 170, y: H * 0.5 }), 'catch')); } else if (t.cargo !== 'letter') this.parcelDone(0); return; }
    const best = d < NEAR && !t.again; this.hit++; if (best) { this.perfect++; this.trust += 0.6; } this.trust += 0.5; this.kid.toss(Math.sign(t.x - x) || 1); this.oil = Math.min(this.oilMax, this.oil + (best ? 15 : 12)); this.parcelIf(t); const im = this.scene.add.image(0, 0, this.art.key(t.cargo === 'letter' ? 'letter' : 'parcel'));
    this.mails.push({ im, t: 0, s: this.sk, x, up: this.alt + 1, s1: t.s + 0.3, x1: tx, up1: up, cb: () => { audio.play('ski.mail', { volume: 0.75, pitch: best ? 1.12 : 1 }); this.gain(best ? 4 : 2); if (l) this.cheer(l); } });
    this.say(this.kidTop, t.again ? 'caught' : best ? 'perfect' : 'hit', undefined, best); if (best) { this.kid.grinT = 1.05; this.dog.happy = 1.4; this.gainFlow(); buzz(16); } this.scene.time.delayedCall(260, () => { if (this.state !== 'end' && who !== 'silent') this.say(() => { const p = this.view.at(Math.max(t.s, this.sk - 1.5), t.x); return { x: cl(p.x, 150, W - 150), y: Math.min(H * 0.62, p.y - p.k * (up + 1.4)) }; }, `t.${who}`); });
  }
  private parcelIf(t: Thing): void { if (t.cargo && t.cargo !== 'letter') this.parcelDone(t.cargo === 'wire' ? (this.cargoV > 0.02 ? 1 : 0.35) : t.cargo === 'pies' ? Math.min(1, this.cargoV * 1.7) : t.cargo === 'kitten' ? Math.min(1, this.cargoV * 1.4) : this.cargoV); if (this.route.o.endless) this.nextCargo(); }
  private parcelDone(q: number): void { this.cargoQ.push(q); this.cargo = 'letter'; }
  private gain(n: number): void { this.cones += n; this.hud.bump(); }
  private pick(t: Thing): void { t.done = true; this.combo++; this.comboT = 1.1; this.gain(this.flow >= 3 ? 2 : 1); const sc = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24]; audio.play('ski.pick', { volume: 0.7, pitch: Math.pow(2, sc[Math.min(sc.length - 1, this.combo - 1)] / 12) }); const l = this.live.find((q) => q.t === t); if (l) { const im = l.look[0].im; l.glow?.destroy(); this.live.splice(this.live.indexOf(l), 1); const tx = this.hud.cone.x, ty = this.hud.cone.y; im.setDepth(905); this.scene.tweens.add({ targets: im, x: tx, y: ty, scale: 0.2, duration: 420, ease: 'Cubic.easeIn', onComplete: () => this.give(im) }); } }

  private pickSight(): void {
    const o = this.route.o, ok: Record<string, Stamp[]> = { birch: ['finch', 'fox', 'hare', 'elk'], ravine: ['fox', 'owl', 'elk', 'finch'], river: ['elk', 'comet', 'moroz', 'fox'], pines: ['owl', 'comet', 'aurora', 'fox', 'moroz'], ridge: ['moroz', 'elk', 'comet', 'aurora'] }; const list = ok[o.region], fresh = list.filter((k) => !this.save.stamps[k]), f = this.opts.sight as Stamp | undefined;
    if (f && STAMPS.includes(f)) this.sightKind = f; else if (o.n === 2 && o.region === 'ridge' && !o.endless) this.sightKind = 'aurora'; else if (Math.random() < (fresh.length ? (this.save.rides ? 0.62 : 0.3) : 0.2)) this.sightKind = Phaser.Utils.Array.GetRandom(fresh.length ? fresh : list);
    if (this.sightKind) this.sightAt = f ? 60 : (o.endless ? 700 : this.route.len) * (0.3 + Math.random() * 0.4);
  }
  sightOf(k: Stamp, side: number): void { this.sight = new Sight(this.scene, this.art, k, side, W, HOR); }
  private wonder(dt: number): void {
    if (this.sightKind && this.sk > this.sightAt && !this.sight) { const k = this.sightKind; this.sightKind = undefined; this.sightOf(k, Math.random() < 0.5 ? -1 : 1); this.stamps.push(k); this.trust += 1; this.dog.glance = 0; if (k === 'elk') audio.play('ski.elk', { volume: 0.7 }); if (k === 'moroz') { audio.play('ski.jingle', { volume: 1 }); this.scene.time.delayedCall(700, () => audio.play('ski.jingle', { volume: 1, pitch: 0.9 })); } if (k === 'owl') audio.play('hoot', { volume: 0.7 }); audio.play('ski.gliss', { volume: 0.35, pitch: 1.2 }); this.host.hint(`${this.host.tt(`wd.${k}`)}${this.save.stamps[k] ? '' : `\n${this.host.tt('stamp')}`}`); this.hintT = 3.4; }
    if (this.sight && !this.sight.step(dt, this.v, (a, x, up = 0) => this.view.at(this.sk + a, x, up), this.sk, W)) this.sight = undefined;
  }

  // ───────────────────────────── the last door ─────────────────────────────
  private hx0: number[] = []; private place(_dt: number): void { this.view.update(this.sk - KID_Z, this.x, 0, 0, 0); this.track = [[this.sk, this.x, true]]; }
  private kidAt: { s: number; x: number } | null = null; private dogAt: { s: number; x: number } | null = null;
  private home(dt: number): void {
    const L = this.route.len, T = this.homeT += dt, [s0, x0, d0, dx0, v0] = this.hx0, side = Math.sign(this.route.stops[this.route.stops.length - 1]?.x || 1), dur = Math.max(1.7, 26 / Math.max(6, v0)), k = Math.min(1, T / dur), e = k * (2 - k); this.alt = Math.max(0, this.alt - dt * 3); this.vy = 0;
    this.kidAt = { s: s0 + (L - 1.2 - s0) * e, x: x0 + (side * 0.05 - x0) * (k * k * (3 - 2 * k)) }; this.dogAt = { s: d0 + (L + 3.4 - d0) * Math.min(1, e * 1.25), x: dx0 + (side * 0.55 - dx0) * k }; this.v = Math.max(0, v0 * (1 - k)); this.u = 0;
    this.kid.step(dt, { lean: 0, edge: 0, air: 0, vy: 0, v: this.v, brake: k > 0.45 && k < 1, rope: 0 }); this.dog.sitting = k > 0.86; this.dog.steer = 0; this.dog.step(dt, this.v); sound.air(this.v * 62, true); sound.tune(dt, 0.8, 6, 0.45);
    const t = this.route.stops[this.route.stops.length - 1]; if (k >= 1 && !t.done) { t.done = true; this.hit++; this.perfect++; this.parcelIf(t); if (t.who === 'moroz') audio.play('ski.jingle', { volume: 1 }); this.kid.toss(side); const im = this.scene.add.image(0, 0, this.art.key(t.cargo === 'letter' ? 'letter' : 'parcel')), l = this.live.find((q) => q.t === t); this.mails.push({ im, t: 0, s: this.kidAt.s, x: this.kidAt.x, up: 1, s1: t.s + 0.2, x1: t.x + side * (t.who === 'silent' ? 0 : 1.2), up1: t.who === 'owl' ? 2.4 : 1.1, cb: () => { audio.play('ski.mail', { volume: 0.9 }); this.gain(6); if (l) this.cheer(l, true); this.kid.grinT = 3; audio.play('ski.bark', { volume: 0.6 }); this.say(() => { const p = this.view.at(t.s, t.x + side); return { x: cl(p.x, 170, W - 170), y: p.y - p.k * 2.7 }; }, `t.${t.who}`); this.scene.time.delayedCall(1900, () => this.finish()); } }); }
    if (T > 9 && !this.done) this.finish();
  }
  private finish(): void { if (this.done) return; this.done = true; this.state = 'end'; sound.air(0, true); this.host.hint(''); const o = this.route.o, stops = o.endless ? Math.max(1, this.hit) : this.stopsPlan().length, cg = this.cargoQ.length ? this.cargoQ.reduce((a, b) => a + b, 0) / this.cargoQ.length : 1; this.trust += o.endless ? this.hit * 0.15 : 2.5;
    const q = o.endless ? cl(0.2 + this.hit * 0.075, 0, 1) : quality({ stops, hit: this.hit, perfect: this.perfect, cargo: cg, falls: this.falls, cones: this.cones, conesMax: this.route.conesLaid }); this.host.done({ o, q, stops, hit: this.hit, perfect: this.perfect, cones: this.cones, falls: this.falls, trust: this.trust, stamps: this.stamps, best: this.flowBest }); }

  // ───────────────────────────── picture ─────────────────────────────
  private give(im: Phaser.GameObjects.Image): void { im.setVisible(false).setBlendMode(Phaser.BlendModes.NORMAL); this.free.push(im); }
  private take(n: string): Phaser.GameObjects.Image { const p = this.art.props[n], im = this.free.pop() ?? this.scene.add.image(0, 0, this.art.key(n)); return im.setTexture(this.art.key(n)).setOrigin(p.ox, p.oy).setVisible(true).setAlpha(1).setRotation(0).setFlipX(false); }
  private swap(t: Thing, n: string): void { const l = this.live.find((q) => q.t === t); if (l) l.look[0].im.setTexture(this.art.key(n)); }
  private hide(t: Thing): void { const l = this.live.find((q) => q.t === t); if (l) { l.look.forEach((q) => this.give(q.im)); l.look = []; } }
  private show(t: Thing): void {
    const L: Look[] = [], add = (prop: string, o: Partial<Look> = {}) => { if (this.art.props[prop]) L.push({ im: this.take(prop), prop, dx: 0, ds: 0, up: 0, sc: 1, ...o }); }, sd = Math.sign(t.x) || 1; let glow: Phaser.GameObjects.Image | undefined; const lamp = (x: number, r: number, a: number) => { void x; glow = this.scene.add.image(0, 0, 'glow').setTint(0xffa648).setBlendMode(Phaser.BlendModes.ADD).setDepth(1.2).setAlpha(a).setData('r', r); };
    const plain: Partial<Record<Kind, string>> = { cone: 'cone', stump: 'stump', log: 'log', sapling: 'sapling', rock: 'rock', snowman: 'snowman', hole: 'hole', ramp: 'ramp', drift: 'drift', can: 'can', lantern: 'lamp0', chest: 'gift', sign: 'sign', pole: 'pole' };
    if (t.kind === 'stop') {
      const who = t.who!, h = t.again ? undefined : HOME[who]; if (h) add(h, { dx: sd * (h === 'hollow' ? 1.4 : h === 'icehut' ? 2.9 : h === 'den' ? 2.6 : 3.7), ds: h === 'hollow' ? 0.6 : 3.4, sc: t.last ? 1.15 : 1 }); if (t.last) add('gate', { dx: -t.x, ds: -9, sc: 1.45 }); add('mailbox', { ds: 0 }); if (who !== 'silent') { const dx = sd * (SIDE[who] ?? 1.2), up = who === 'owl' && h ? 2.3 : 0; add(`who.${who}`, { dx: who === 'owl' && h ? sd * 1.4 : dx, up, ds: 0.4, hold: true }); if (this.art.props[`who.${who}.arm`]) add(`who.${who}.arm`, { dx, up: 0, ds: 0.38 }); } if (this.dark || t.last) lamp(0, t.last ? 5 : 3.4, 0.55);
    } else { const n = plain[t.kind]; if (n) add(n, { up: t.kind === 'cone' ? t.y : 0, sc: t.kind === 'log' && t.v ? 1.75 : 1 }); if (t.kind === 'sign') L[0].im.setFlipX((t.v ?? 1) > 0); if (t.kind === 'cone' && this.dark) lamp(0, 0.75, 0.5); if (t.kind === 'rock') L[0].im.setFlipX(t.x > 0); if (t.kind === 'lantern') L[0].im.setFlipX(t.x > 0); }
    if (L.length) this.live.push({ t, look: L, glow, bob: (t.s * 1.7) % 6 }); else glow?.destroy();
  }
  private shown = 0;
  private lightUp(t: Thing): void { const l = this.live.find((q) => q.t === t); if (l && !l.glow) l.glow = this.scene.add.image(0, 0, 'glow').setTint(0xffa648).setBlendMode(Phaser.BlendModes.ADD).setDepth(1.2).setAlpha(0.95).setData('r', 5); }
  private cheer(l: Live, long = false): void { const im = l.look.find((q) => q.hold)?.im; if (im) this.scene.tweens.addCounter({ from: 0, to: long ? 6 : 3, duration: long ? 2200 : 1000, onUpdate: (w) => { l.bob = -Math.abs(Math.sin((w.getValue() ?? 0) * Math.PI)) * 0.22 - 100; } }); this.glitter(l.t); }
  private glitter(t: Thing): void { const p = this.view.at(t.s, t.x, 1); if (p.z > 1.5) { this.spark ??= this.scene.add.particles(0, 0, 'spark', { emitting: false, speed: { min: 60, max: 240 }, scale: { start: 0.75, end: 0 }, lifespan: { min: 350, max: 750 }, tint: 0xffd27a, blendMode: 'ADD' }).setDepth(910); this.spark.emitParticleAt(p.x, p.y, 14); } }
  private spark?: Phaser.GameObjects.Particles.ParticleEmitter;
  private fling(t: Thing): void { const p = this.view.at(t.s, t.x, 1.75), im = this.scene.add.image(p.x, p.y, this.art.key('can')).setDepth(3), f = im.frame; im.setCrop(0, 0, f.width, f.height * 0.36).setOrigin(0.5, 0.17).setScale(p.k / 150); const sd = Math.sign(t.x); this.scene.tweens.add({ targets: im, x: p.x + sd * 260, angle: sd * 720, duration: 700 }); this.scene.tweens.add({ targets: im, y: p.y - 190, duration: 330, ease: 'Quad.easeOut', yoyo: true, onComplete: () => im.destroy() }); }
  private puff(n: number): void { const p = this.view.at(this.sk, this.x, 0); this.spray.setDepth(-this.sk + 0.1); for (let i = 0; i < n; i++) this.spray.emitParticleAt(p.x + (Math.random() - 0.5) * 90, p.y + (Math.random() - 0.5) * 14, 1); }

  private draw(dt: number): void {
    const V = this.view, ks = this.kidAt?.s ?? this.sk, kx = this.kidAt?.x ?? this.x, ds = this.dogAt?.s ?? this.sd, dx = this.dogAt?.x ?? this.xd, T = this.route.things, P = this.P;
    const camS = this.kidAt ? ks - KID_Z : this.sd - ROPE - KID_Z; if (this.camWas < 0) this.camWas = camS; this.camWas = this.kidAt ? this.camWas + (camS - this.camWas) * Math.min(1, dt * 6) : camS; const hm = this.kidAt ? Math.sign(this.route.stops[this.route.stops.length - 1].x) * 1.75 : 0; V.update(this.camWas, this.kidAt ? hm : kx, dt * (this.kidAt ? 0.45 : 1), this.v, this.kidAt ? hm : this.xd);
    while (this.shown < T.length && T[this.shown].s < V.camS + FAR - 2) this.shown++; for (let i = this.showFrom; i < this.shown; i++) { const t = T[i] as Thing & { on?: boolean }; if (!t.on && !t.done && t.s > V.camS + 2) { t.on = true; this.show(t); } } this.showFrom = Math.max(0, Math.min(this.shown - 40, T.length));
    for (let i = this.live.length - 1; i >= 0; i--) {
      const l = this.live[i], t = l.t; if (t.s - V.camS < 1.3 && !(t.last)) { l.look.forEach((q) => this.give(q.im)); l.glow?.destroy(); this.live.splice(i, 1); continue; }
      const jump = l.bob < -50 ? -(l.bob + 100) : 0;
      for (const q of l.look) {
        const flat = this.art.props[q.prop].flat, bob = t.kind === 'cone' ? Math.sin(this.t * 3 + l.bob) * 0.07 : 0, wh = q.hold || q.prop.endsWith('.arm'), p = V.at(t.s + q.ds, t.x + q.dx, q.up + bob + (wh ? jump : 0)); if (p.z < 1.2) { q.im.visible = false; continue; } q.im.visible = true; const sc = (p.k / this.art.props[q.prop].ppm) * q.sc, im = q.im; im.x = p.x; im.y = p.y; im.scaleX = sc; im.scaleY = flat ? sc * Math.min(1, 3.6 / p.z) : sc; im.depth = -(t.s + q.ds) + (flat ? 0.4 : 0); im.alpha = Math.min(1, t.kind === 'cone' ? (p.z - 3) / 1.6 : (p.z - 1.2) / 0.9, Math.max(0, (FAR - p.z) / 8)); if (im.alpha <= 0) im.visible = false;
        if (q.prop.endsWith('.arm')) { const wave = jump > 0 || t.s - ks < 30 ? 2.3 + Math.sin(this.t * 9) * 0.35 : 0.3; const s0 = 1.75 / 350; im.x = p.x + 50 * s0 * p.k; im.y = p.y - 190 * s0 * p.k; im.rotation = -wave; } if (t.kind === 'cone') im.rotation = Math.sin(this.t * 2 + l.bob) * 0.12;
      }
      if (l.glow) { const p = V.at(t.s, t.x + (t.kind === 'lantern' ? 0.25 : 0), t.kind === 'cone' ? t.y : 1.1), r = l.glow.getData('r') as number; l.glow.setPosition(p.x, p.y).setDisplaySize(p.k * r, p.k * r).setVisible(p.z > 1.4 && !(t.kind === 'cone' && t.done)); }
    }
    const K = V.at(ks, kx, this.alt), D = V.at(ds, dx), k0 = V.at(ks, kx), sk = (K.k * 1.95) / 350, sD = (D.k * 2.05) / 200, kd = -ks, dogUp = this.dog.sitting ? 0 : Math.max(0, Math.sin(this.dog.t * 6.283)) * 0.12;
    this.kid.root.setPosition(K.x, K.y).setScale(sk).setDepth(kd); this.dog.root.setPosition(D.x, D.y - dogUp * D.k).setScale(sD).setDepth(-ds); if (this.route.o.region === 'ravine') this.kid.root.rotation = -Math.atan(0.12 * kx) * (this.alt > 0.1 ? 0.4 : 0.8); const a = 1 - Math.min(0.6, this.alt * 0.25);
    this.shade[0].setPosition(k0.x - 8, k0.y + 4).setDisplaySize(K.k * 1.7, K.k * 0.55).setAlpha(a).setDepth(kd - 0.2); this.shade[1].setPosition(D.x - 5, D.y + 2).setDisplaySize(D.k * 1.9, D.k * 0.55).setDepth(-ds - 0.2);
    this.ropes(K, D, sk, sD, kd); this.tracks(ks, kx, dt);
    if (this.alt < 0.03 && dt > 0 && this.state !== 'home') { const e = Math.abs(this.rope.vx) + Math.abs(this.u) * 2.5 + this.brake * 7, n = e > 2.4 ? Math.min(4, (e - 1.6) * 0.55) : 0; this.spray.setDepth(kd + 0.1); for (let i = 0; i < n; i++) if (Math.random() < n / 4 + 0.3) this.spray.emitParticleAt(K.x + Math.sign(this.rope.vx || 1) * (24 + Math.random() * 34), K.y - 2 + Math.random() * 14, 1); if (this.state === 'fall') this.spray.emitParticleAt(K.x + (Math.random() - 0.5) * 120, K.y, 2); }
    if (this.dark && this.beam) { const rot = cl((D.x - K.x) / 900 + this.rope.a * 0.1, -0.5, 0.5); this.dark.setPosition(K.x, K.y - 200 * sk).setRotation(rot); this.beam.setPosition(K.x + 6, K.y - 330 * sk).setRotation(rot).setAlpha(0.6 + Math.sin(this.t * 7) * 0.03); if (this.route.o.endless) this.dark.setAlpha(cl(1.25 - this.oil / 60, 0.85, 1.2) > 1 ? 1 : 0.95); }
    for (let i = this.mails.length - 1; i >= 0; i--) { const m = this.mails[i]; m.t += dt / 0.55; const e = Math.min(1, m.t), p = V.at(Math.max(V.camS + 1.6, m.s + (m.s1 - m.s) * e + (this.kidAt ? 0 : (this.sk - m.s) * (1 - e))), m.x + (m.x1 - m.x) * e, m.up + (m.up1 - m.up) * e + Math.sin(e * Math.PI) * 1.1); m.im.setPosition(p.x, p.y).setScale((p.k * 0.5) / 72).setRotation(e * 7).setDepth(4); if (e >= 1) { m.im.destroy(); this.mails.splice(i, 1); m.cb(); } }
    for (let i = this.notes.length - 1; i >= 0; i--) { const n = this.notes[i]; n.t -= dt; const p = n.f(), hw = n.hw; let y = Math.max(HOR * 0.62, p.y); for (let j = i + 1; j < this.notes.length; j++) if (Math.abs(this.notes[j].c.y - y) < 60) y -= 62; n.c.setPosition(cl(p.x, hw, W - hw), dt && n.c.y ? n.c.y + (y - n.c.y) * Math.min(1, dt * 14) : y).setAlpha(Math.min(1, n.t * 4)); if (n.t <= 0) { this.scene.tweens.killTweensOf(n.c); n.c.destroy(); this.notes.splice(i, 1); } }
    this.hud.draw(this, dt); void P;
  }
  private camWas = -1; private showFrom = 0;
  private ropes(K: { x: number; y: number }, D: { x: number; y: number }, sk: number, sD: number, kd: number): void {
    const g = this.g.clear().setDepth(kd - 0.02), T = this.rope.tension, hr = this.kid.root.rotation + this.kid.lean, hd = this.kid.hand, ax = K.x + (hd.x * Math.cos(hr) - hd.y * Math.sin(hr)) * sk, ay = K.y + (hd.x * Math.sin(hr) + hd.y * Math.cos(hr)) * sk, bx = D.x, by = D.y - (this.dog.sitting ? 60 : 106) * sD, sag = (this.kidAt ? 60 : Math.max(0, 1 - T) * 34) + Math.sin(this.t * 31) * Math.max(0, T - 0.75) * 3; if (this.kid.tumbling) return;
    const mx = (ax + bx) / 2, my = (ay + by) / 2 + sag, N = 10; const line = (w0: number, w1: number, c: number, a: number, oy = 0) => { let px = ax, py = ay; for (let i = 1; i <= N; i++) { const t = i / N, q = 1 - t, x = q * q * ax + 2 * q * t * mx + t * t * bx, y = q * q * ay + 2 * q * t * my + t * t * by; g.lineStyle(w0 + (w1 - w0) * t, c, a).lineBetween(px, py + oy, x, y + oy); px = x; py = y; } };
    if (this.flow >= 3) line(17, 8, 0xffc860, 0.1 + this.flow * 0.035); line(7.5, 4, mix(0x7a2a34, this.P.ink, 0.25), 0.9, 2); line(5.5, 2.8, mix(0xe85a5a, this.P.snowDeep, this.P.phase === 'day' ? 0 : 0.12), 1);
  }
  /** what the skis wrote on the snow between you and the camera */
  private tracks(ks: number, kx: number, dt: number): void {
    const tk = this.track, last = tk[tk.length - 1]; if (dt && (!last || ks - last[0] > 0.22)) tk.push([ks, kx, this.alt < 0.03]); while (tk.length && tk[0][0] < this.view.camS + 0.9) tk.shift(); const g = this.tr.clear().setDepth(-ks - 0.3), ice = this.route.o.region === 'river', deep = ice ? this.P.snowLit : mix(this.P.snowDeep, this.P.snowShade, 0.35);
    const V = this.view, n = tk.length; for (const o of [-0.2, 0.2]) { let px = 0, py = 0, pw = 0, ok = false; for (let i = 0; i <= n; i++) { const c = i < n ? tk[i] : ([ks, kx, this.alt < 0.03] as [number, number, boolean]), b = i ? tk[i - 1] : c, p = V.at(c[0], c[1] + o), slip = i ? Math.min(1, Math.abs(c[1] - b[1]) / Math.max(0.05, c[0] - b[0])) : 0, w = p.k * (0.07 + slip * 0.16); if (ok && c[2]) { g.fillStyle(deep, ice ? 0.34 : 0.42).fillPoints([{ x: px - pw, y: py }, { x: p.x - w, y: p.y }, { x: p.x + w, y: p.y }, { x: px + pw, y: py }] as Phaser.Math.Vector2[], true); if (!ice) g.fillStyle(this.P.snowLit, 0.85).fillPoints([{ x: px + pw, y: py }, { x: p.x + w, y: p.y }, { x: p.x + w * 1.5, y: p.y }, { x: px + pw * 1.5, y: py }] as Phaser.Math.Vector2[], true); } px = p.x; py = p.y; pw = w; ok = c[2]; } }
  }

  // ───────────────────────────── autopilot for tests ─────────────────────────────
  private pilot(_dt: number): void {
    const s = this.sk, T = this.route.things, k = this.opts.auto; let goal = this.lane * this.route.lane(s + 6), best = 1e9; this.held = true; this.brake = 0;
    for (let i = this.ti; i < T.length && T[i].s < s + 20; i++) { const t = T[i], d = t.s - s; if (t.done || d < 0.5) continue; if (t.kind === 'cone' && d < best && d > 3 && d < 13) { best = d; goal = t.x; } if (t.kind === 'stop') { goal = t.x - Math.sign(t.x) * 0.5; best = d < 14 ? -1 : best; } if ((t.kind === 'can' || t.kind === 'lantern') && d < best && d < 14) { best = d; goal = t.x; } }
    for (let i = this.ti; i < T.length && T[i].s < s + 13; i++) { const t = T[i], d = t.s - s, q = SOLID[t.kind]; if (!q || d < 0) continue; const px = this.x + this.rope.vx * (d / this.v) * 0.6; if (q.hop < 1 && Math.abs(px - t.x) < t.w + 0.5 && d < this.v * 0.24) this.hopWant = 0.1; else if (Math.abs(px - t.x) < t.w + 0.9 && t.w < 1.6) goal = t.x + (px >= t.x ? 1 : -1) * (t.w + 1.35); }
    if (Math.random() < (1 - k) * 0.05) this.wob = (Math.random() - 0.5) * 5 * (1 - k); this.late.push(cl((goal + this.wob - this.x - this.rope.vx * 0.33) * 0.95 + (this.rope.a * 0.62), -1, 1)); while (this.late.length > 1 + (1 - k) * 55) this.late.shift(); this.u = this.late[0]; // a sloppy rider also reacts late
  }
  private wob = 0; private late: number[] = [];
  info() { return { t: +this.t.toFixed(1), s: Math.round(this.sk), len: this.route.len, x: +this.x.toFixed(2), v: +this.v.toFixed(1), state: this.state, alt: +this.alt.toFixed(2), hit: this.hit, perfect: this.perfect, falls: this.falls, cones: this.cones, laid: this.route.conesLaid, flow: this.flow, mood: this.mood, cargo: this.cargo, cargoV: +this.cargoV.toFixed(2), oil: +this.oil.toFixed(1), swung: +this.swung.toFixed(1), stops: this.stopsPlan().length }; }
  /** for tests: what lies ahead */
  ahead(m = 22): { kind: string; d: number; x: number; w: number; v?: number; hop: number }[] { const s = this.sk; return this.route.things.filter((t) => !t.done && t.s > s && t.s < s + m).map((t) => ({ kind: t.kind, d: +(t.s - s).toFixed(2), x: +t.x.toFixed(2), w: t.w, v: t.v, hop: SOLID[t.kind]?.hop ?? -1 })); }
  get next(): Thing | undefined { return this.route.stops.find((t) => !t.done); }
  get flowN(): number { return this.flow; } get load(): { c: Cargo; v: number } { return { c: this.cargo, v: this.cargoV }; } get oilK(): number { return this.oil / this.oilMax; }
}

/** Top line: who is next, on which side, how far; the parcel's mood; cones. Texts change only when their value does. */
class Hud {
  readonly cone: { x: number; y: number }; private box: Phaser.GameObjects.Container; private face?: Phaser.GameObjects.Image; private who = ''; private name: Phaser.GameObjects.Text; private dist: Phaser.GameObjects.Text; private num: Phaser.GameObjects.Text; private ar: Phaser.GameObjects.Graphics; private bar: Phaser.GameObjects.Graphics; private im: Phaser.GameObjects.Image; private pop = 0; private last = { d: '', n: '', b: '' }; private w: number; private cap: Phaser.GameObjects.Image;
  constructor(scene: Phaser.Scene, private host: Host, private art: Art, private endless: boolean) {
    const R = host.rows, x0 = R.left + 108, w = (this.w = R.right - x0), y = R.top + 38, P = art.P, g = scene.add.graphics(), ink = mix(P.ink, P.snowDeep, 0.22); g.fillStyle(ink, 0.74).fillRoundedRect(0, -42, w, 84, 42).lineStyle(2, mix(P.halo, 0xffffff, 0.2), 0.4).strokeRoundedRect(0, -42, w, 84, 42); const tx = (x: number, yy: number, z: number, c = '#fff4e2') => scene.add.text(x, yy, '', { fontFamily: FONT_UI, fontSize: `${z}px`, fontStyle: 'bold', color: c }).setOrigin(0, 0.5);
    this.name = tx(88, -15, 26); this.dist = tx(88, 16, 24, '#ffd9a0'); this.num = tx(w - 62, 0, 32).setOrigin(0, 0.5); this.im = scene.add.image(w - 86, 0, art.key('cone')).setScale(0.44); this.ar = scene.add.graphics(); this.bar = scene.add.graphics(); this.cap = scene.add.image(38, 56, art.key('parcel')).setScale(0.42).setVisible(false); g.fillStyle(0xffffff, 0.12).fillCircle(42, 0, 34);
    this.box = scene.add.container(x0, y, [g, this.name, this.dist, this.num, this.im, this.ar, this.bar, this.cap]).setBlendMode(Phaser.BlendModes.NORMAL).setDepth(1950); this.cone = { x: x0 + w - 86, y };
  }
  bump(): void { this.pop = 1; }
  draw(r: Ride, dt: number): void {
    const t = r.next, L = this.last; this.pop = Math.max(0, this.pop - dt * 5); this.im.setScale(0.44 + this.pop * 0.14); const n = String(r.cones); if (n !== L.n) { L.n = n; this.num.setText(n); }
    if (t && t.who !== this.who) { this.who = t.who!; this.name.setText(this.host.tt(`w.${this.who}`)); this.face?.destroy(); const k = this.who === 'silent' ? 'mailbox' : `who.${this.who}`; if (this.art.has(k)) { const im = this.box.scene.add.image(42, -2, this.art.key(k)), f = im.frame, h = f.height * (this.who === 'moroz' || this.art.props[`${k}.arm`] ? 0.52 : 0.82); im.setCrop(0, 0, f.width, h).setOrigin(0.5, h / 2 / f.height).setScale(Math.min(62 / h, 74 / f.width)); this.face = im; this.box.add(im); } }
    const d = t ? Math.max(0, Math.round((t.s - r.sk) / 5) * 5) : 0, ds = t ? `${d} ${lang() === 'en' ? 'm' : 'м'}` : ''; if (ds !== L.d) { L.d = ds; this.dist.setText(ds); }
    const a = this.ar.clear(); if (t) { const s = Math.sign(t.x) || 1, near = t.s - r.sk < 60, x = this.dist.x + this.dist.width + 32, q = near ? Math.abs(Math.sin(r.t * 6)) * 7 : 0; a.fillStyle(near ? 0xffc25a : 0xb9cdf4, 1); a.fillTriangle(x + s * (15 + q), 16, x - s * (3 - q), 5, x - s * (3 - q), 27).fillRect(Math.min(x - s * (3 - q), x - s * (17 - q)), 12, 14, 8); }
    const c = r.load, k = this.endless ? r.oilK : c.v, show = this.endless || c.c !== 'letter', key = `${show}|${c.c}|${Math.round(k * 60)}`; if (key !== L.b) { L.b = key; const b = this.bar.clear(), w = this.w - 90; this.cap.setVisible(show && !this.endless); if (show) { b.fillStyle(0x0a1230, 0.55).fillRoundedRect(45, 50, w, 13, 6); b.fillStyle(this.endless ? 0xffb347 : k > 0.5 ? 0x9ce0a0 : k > 0.25 ? 0xffc25a : 0xff7a6a, 1).fillRoundedRect(47, 52, Math.max(9, (w - 4) * k), 9, 4.5); } }
  }
}
