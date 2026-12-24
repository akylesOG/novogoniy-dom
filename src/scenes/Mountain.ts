import Phaser from 'phaser';
import { audio } from '../core/audio';
import { debug, markSceneReady } from '../core/debug';
import { lang, registerStrings, scoped, t } from '../core/i18n';
import { uiRows } from '../core/layout';
import { applyCinematicLook } from '../core/look';
import { choreKey, placeChores, type ChoreDef } from '../core/registry';
import { store } from '../core/save';
import { H, W } from '../core/style';
import { fadeIn, fadeTo, pill, title } from '../core/ui';
import { paintTree } from '../forest';
import { lightKid } from '../forest';
import { paintTrinket, TRINKET } from '../fair';
import { createKid, preloadKid, type Kid } from '../kid';
import {
  addChimneySmoke, addChoughs, addClimber, addIbex, addLeopard, addMountain, addRescueDog, addStar, BALLOON, bakeM, blob, breathe, bulbString, CABIN, climb, CLIMBERS, every, flurry, HUT_CHIMNEY, HUT_WINDOW, iceLabel, LAMP_AT, line, MAST, MD, mix, paintBalloon, paintBench, paintCabin, paintCairn,
  paintCaveMouth, paintGift, paintIceCreature, paintIcefall, paintMast, paintPathLamp, paintPeakFir, paintPennants, paintRefuge, paintRope, paintScope, paintStation, paintSteps, paintTinyHut, PEAK_FIR, readLiving, rgba, ROPE_AT, sagging, settle, WHEEL_AT, type Fixture, type LivingState, type Mood, type Mountain, type MountainLight,
} from '../mountain';
import strings from './mountain/i18n';
import { HUTS, KNOWN, LAMPS, PLACES, ROAD, ROPES, sculpt, SPARE, WH, type Place } from './mountain/layout';
import { registerMountainMusic } from './mountain/music';
import { doneBadge } from './hub/hotspots';

registerStrings('mountain', strings);
const tt = scoped('mountain');
interface Spot { id: string; def?: ChoreDef; p: Place }
const SEEN = 'cozy-ny-mountain-seen', S = 0.84, KID = 0.44, ADD = Phaser.BlendModes.ADD;
const ST = { x: PLACES.cablecar.x, y: PLACES.cablecar.y }, MA = { x: 674, y: 3506 };
/** the rope of the cable car, wheel to wheel */
const A = { x: ST.x + ROPE_AT.x * S, y: ST.y + ROPE_AT.y * S }, B = { x: MA.x, y: MA.y - MAST.h * 0.9 };
const rope = (k: number): [number, number] => [A.x + (B.x - A.x) * k, A.y + (B.y - A.y) * k + 34 * 4 * k * (1 - k)];
const STAR = { x: 318, y: 1036 + PEAK_FIR.star * 0.9 };

/**
 * THE MOUNTAIN (lobby). One picture 4500 high: the cable car at the foot, a hut, a cave, cliffs, a balloon, the summit, the living sky.
 * Drag = look, tap a place = the kid walks there by the path (tap again = at once). Data `{ at: id }` = come back to that place.
 * ?mountainAll=1 previews every place, ?mountainDemo=1 fills the living mountain, ?mountainOpen=0|1 skips / forces the long arrival.
 * Test hook: window.__mountain = { ready, spots, pos (screen now), world, show(id), at, walking, awake, pokes, poked, skip() }.
 */
export default class MountainScene extends Phaser.Scene {
  private leaving = false; private M!: Mountain; private kid!: Kid; private lamp!: { sync(d?: number): void }; private live!: LivingState; private startAt = ''; private ui: Phaser.GameObjects.GameObject[] = []; private opening = false; private walking = false; private finishWalk?: () => void; private go?: () => void; private goAt = 0;
  private camTo: number | null = null; private min = 0; private pokes: Record<string, { x: number; y: number }> = {}; private poked = ''; private bubble?: Phaser.GameObjects.Container; private star!: ReturnType<typeof addStar>; private flames: Phaser.GameObjects.Image[] = []; private skipOpening?: () => void; private hint!: Phaser.GameObjects.Container; private isReady = false; private mood = 0; private gusts = 0;
  constructor() { super('mountain'); }
  init(d?: { at?: string }): void { this.startAt = d?.at ?? ''; }
  preload(): void { preloadKid(this); }

  create(): void {
    Object.assign(this, { leaving: false, opening: true, walking: false, go: undefined, finishWalk: undefined, camTo: null, ui: [], pokes: {}, poked: '', bubble: undefined, flames: [], isReady: false, mood: 0 }); fadeIn(this);
    const q = new URLSearchParams(location.search), defs = placeChores('mountain').filter((c) => !c.debugOnly || debug.debug); let fb = 0;
    const spots: Spot[] = defs.map((def) => ({ id: def.id, def, p: PLACES[def.id as (typeof KNOWN)[number]] ?? SPARE[fb++ % SPARE.length] })); if (q.get('mountainAll') === '1') for (const id of KNOWN) if (!spots.some((s) => s.id === id)) spots.push({ id, p: PLACES[id] });
    const has = (id: string) => spots.some((s) => s.id === id); this.live = readLiving(); registerMountainMusic(); this.min = Math.max(0, Math.round(1040 - H * 0.66));
    const range = WH - H - this.min, far = (H * 0.31) / range, L = this.live;
    this.M = addMountain(this, { id: 'lobby', seed: 3, height: WH, sculpt, horizon: H * 0.87 + this.min * far, far, snow: 0.4, hold: true, aurora: { y: H * 0.36, h: H * 0.4 }, clouds: 2, fixtures: this.fixtures(has), lights: this.pools(has) });
    const cam = this.cameras.main; cam.setBounds(0, this.min, W, WH - this.min); const at = spots.find((s) => s.id === this.startAt), stand = at ? at.p.stand : ([ROAD[0], ROAD[1]] as [number, number]); cam.scrollY = this.scrollFor(stand[1]);
    this.buildLife(has); this.buildKid(stand); this.buildLabels(spots); this.buildUi(); this.wireTouch();
    for (const r of L.aurora.ribbons) this.M.sky!.ribbon(Array.from({ length: r.p.length / 2 }, (_, i) => ({ x: r.p[i * 2] * W, y: H * (0.1 + 0.36 * r.p[i * 2 + 1]) })), { mood: r.m, h: H * 0.24 * (r.h ?? 1), alpha: 0.85 }); if (L.aurora.ribbons.length) this.M.sky!.calm = 0.5;
    every(this, (_t, dt) => this.tick(dt)); audio.playMusic('mountain'); applyCinematicLook(this, { phase: this.M.P.phase, grain: 0.08, vignette: 1 });
    let seen = false; try { seen = localStorage.getItem(SEEN) === '1'; } catch { /* private mode */ }
    const mode = q.get('mountainOpen'); this.expose(spots); this.M.sky!.douse(); this.star.light(false);
    this.M.ready(() => { try { localStorage.setItem(SEEN, '1'); } catch { /* private mode */ } if (mode === '0' || (this.startAt && mode !== '1')) { this.opening = false; this.M.sky!.finish(); this.star.light(true); this.M.lift(320); this.showHint(700); } else this.arrive(mode !== '1' && seen); this.isReady = true; markSceneReady('mountain'); });
  }
  exitToHub(): void { if (this.leaving) return; this.leaving = true; fadeTo(this, 'map', { at: 'mountain' }); }

  // ───────────── painting ─────────────
  private pools(has: (id: string) => boolean): MountainLight[] {
    const l: MountainLight[] = LAMPS.map(([x, y]) => ({ x: x + LAMP_AT.x, y: y - 20, r: 150, power: 0.6 })); l.push({ x: ST.x, y: ST.y - 40, r: 330, power: 0.6 }, { x: 430, y: 3530, r: 370, power: 0.5 }, { x: STAR.x, y: 1010, r: 330, color: 0xffc060, power: 0.65 });
    if (has('icecave') || this.live.icecave.light > 0) l.push({ x: 190, y: 2915, r: 250, color: 0x5ad0ff, power: 0.25 + 0.2 * this.live.icecave.light }); if (has('balloon')) l.push({ x: 158, y: 1580, r: 250, color: 0xffa040, power: 0.5 }); HUTS.forEach(([x, y], i) => { if (i < this.live.balloon.huts) l.push({ x, y, r: 90, power: 0.7 }); }); return l;
  }
  private fixtures(has: (id: string) => boolean): Fixture[] {
    const L = this.live, F: Fixture[] = [], add = (y0: number, y1: number, paint: Fixture['paint']) => F.push({ y0, y1, paint });
    for (let y = 1000; y < 4200; y += 500) { const a = y - 40, b = y + 540, p: number[] = []; let started = false; for (let i = 0; i < ROAD.length; i += 2) { if (ROAD[i + 1] > a - 140 && ROAD[i + 1] < b + 140) { p.push(ROAD[i], ROAD[i + 1] + 4); started = true; } else if (started) break; } if (p.length > 2) add(y, y + 499, (c, P) => paintSteps(c, P, p)); }
    add(3560, 3760, (c, P) => paintIcefall(c, P, 180, 3566, 90, 190, 2)); add(2900, 3130, (c, P) => paintIcefall(c, P, 590, 2908, 120, 200, 4)); add(1640, 1850, (c, P) => paintIcefall(c, P, 520, 1644, 100, 180, 6)); add(2280, 2420, (c, P) => paintIcefall(c, P, 200, 2276, 70, 130, 7));
    HUTS.forEach(([x, y], i) => add(y - 110, y + 14, (c, P) => paintTinyHut(c, P, x, y, 1.15, i < L.balloon.huts)));
    // firs live only low down: three at the foot, two dwarfs by the hut
    for (const [x, y, h, sd] of [[712, 4152, 330, 3], [18, 4190, 210, 5], [664, 4160, 190, 8], [40, 3486, 150, 9], [6, 3502, 200, 11]]) add(y - h - 10, y + 40, (c, P) => { const tr = paintTree('spruce', P, { h, seed: sd, snow: 1.15 }); c.drawImage(tr.img, x - tr.cx, y - tr.base); settle(c, P, x, y + 2, h * 0.42); });
    add(ST.y - 360, ST.y + 40, (c, P) => { paintStation(c, P, ST.x, ST.y, S); if (L.cablecar.lights > 0) { const n = Math.round(1 + L.cablecar.lights * 2); for (let i = 0; i < n; i++) bulbString(c, P, sagging(ST.x - 142, ST.y - 250 + i * 58, ST.x + 116, ST.y - 250 + i * 58, 22, 16), { r: 4, step: 21 }); } });
    add(B.y - 60, A.y + 60, (c, P) => { const p = Array.from({ length: 31 }, (_, i) => rope(i / 30)).flat(); line(c, p, P.ink, 3.4, 0.8); line(c, p.map((v, i) => (i % 2 ? v - 1.4 : v)), P.rockLit, 1.2, 0.8); if (L.cablecar.lights > 0.5) bulbString(c, P, Array.from({ length: 41 }, (_, i) => rope(i / 40)).map(([x, y]): [number, number] => [x, y + 3]), { r: 2.8, step: 34, wire: false }); });
    add(MA.y - 240, MA.y + 20, (c, P) => paintMast(c, P, MA.x, MA.y, 0.9));
    add(3506 - 320, 3560, (c, P) => { paintRefuge(c, P, PLACES.hut.x, PLACES.hut.y, 0.8, { guests: Math.max(0.3, L.hut.guests / 6), book: has('hut') || L.hut.book.length > 0 }); paintPennants(c, P, 134, 3396, 312, 3288, 26, 12); line(c, [134, 3392, 134, 3492], P.woodDeep, 7); line(c, [135.5, 3392, 135.5, 3492], mix(P.wood, P.snowLit, 0.3), 2); });
    if (has('icecave') || L.icecave.light > 0) add(2868 - 290, 2900, (c, P) => { paintCaveMouth(c, P, PLACES.icecave.x, PLACES.icecave.y, 0.92, L.icecave.light); const at: [number, number, number, number][] = [[66, 2874, 0.86, 0xc0a0ff], [190, 2862, 0.8, 0x7ff0ff], [132, 2866, 0.7, 0xffe08a], [248, 2866, 0.7, 0xff9ad0], [30, 2892, 0.7, 0x9affc8], [440, 2872, 0.86, 0x9affc8], [492, 2874, 0.76, 0xc0a0ff]]; L.icecave.creatures.forEach((k, i) => { const [x, y, s, col] = at[i]; paintIceCreature(c, P, k, x, y, s, col); }); });
    else add(2600, 2900, (c, P) => { c.fillStyle = rgba(P.rockDark); blob(c, 190, 2790, 104, 90); paintIcefall(c, P, 190, 2680, 210, 215, 9); paintIcefall(c, P, 190, 2684, 170, 190, 12); });
    ROPES.forEach(([a, b, d, e]) => add(Math.min(b, e) - 60, Math.max(b, e) + 10, (c, P) => paintRope(c, P, a, b, d, e, 26, 12))); LAMPS.forEach(([x, y]) => add(y - 130, y + 16, (c, P) => paintPathLamp(c, P, x, y, 0.72)));
    add(2110, 2250, (c, P) => { paintCairn(c, P, 330, 2214, 0.7); paintPennants(c, P, 330, 2160, 452, 2116, 18, 11); }); add(1500, 1640, (c, P) => paintCairn(c, P, 508, 1584, 0.75));
    add(3950, 4210, (c, P) => { paintGift(c, P, 520, 4142, 34, 28); paintGift(c, P, 552, 4144, 26, 34, 0x2f8a7a, P.cream); paintGift(c, P, 536, 4152, 30, 20, 0x4a5ac0); });
    if (has('balloon')) add(1590, 1650, (c, P) => { for (const x of [100, 214]) { line(c, [x, 1616, x, 1588], P.woodDeep, 8); c.fillStyle = rgba(P.snowLit); blob(c, x, 1587, 7, 5); } paintGift(c, P, 252, 1612, 30, 26, P.red, P.cream); paintGift(c, P, 276, 1616, 22, 30, 0x4a5ac0); });
    add(740, 1080, (c, P) => { paintPeakFir(c, P, STAR.x, 1036, 0.9); paintGift(c, P, 262, 1046, 28, 24, 0x2f8a7a); paintGift(c, P, 372, 1048, 24, 30, P.red, P.cream); });
    add(960, 1090, (c, P) => { paintBench(c, P, 424, 1056, 0.62); paintScope(c, P, 566, 1050, 0.68); }); return F;
  }

  // ───────────── life ─────────────
  private buildLife(has: (id: string) => boolean): void {
    const M = this.M, P = M.P, L = this.live, s = 0.46;
    // lamps: a flame each, and it answers
    LAMPS.forEach(([x, y], i) => { const fx = x + LAMP_AT.x * 0.72, fy = y + LAMP_AT.y * 0.72, f = M.lamp(fx, fy, 62, 0xffb050, 0.6, MD.light); this.flames.push(f); this.poke(`lamp${i}`, fx, fy + 10, 88, 100, () => { audio.play('chime', { volume: 0.4, pitch: 0.7 * Math.pow(2, [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31, 33][i] / 12) }); this.flare(i); flurry(this, fx, fy, [0xffe0a0, 0xffb050], 9, 1300, 100); }); });
    M.lamp(HUT_WINDOW.x * 0.8 + 446, 3508 + HUT_WINDOW.y * 0.8, 170, 0xffa040, 0.4); M.lamp(ST.x, ST.y - 190, 190, 0xff9a40, 0.28); if (has('icecave') || L.icecave.light) M.lamp(190, 2800, 190, 0x5ad8ff, 0.05 + 0.15 * L.icecave.light);
    // sea of cloud washing the foot
    M.job(() => { [[120, 4486, 2.5], [600, 4500, 2.7]].forEach(([x, y, k], i) => { const im = this.add.image(x, y, M.key('bank' + i)).setScale(k).setDepth(150).setAlpha(0.93); M.sky?.lit(im, 0.25); this.tweens.add({ targets: im, x: x + (i ? -60 : 60), duration: 16000, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }); }); [[60, 3640, 1.5], [660, 3030, 1.6], [90, 2390, 1.5], [640, 1760, 1.6]].forEach(([x, y, k], i) => { const im = this.add.image(x, y, M.key('bank' + (i % 2))).setScale(k, k * 0.62).setDepth(MD.rock - 2).setAlpha(0.8); M.sky?.lit(im, 0.35); this.tweens.add({ targets: im, x: x + (i % 2 ? -90 : 90), duration: 21000, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }); }); });
    // the cable car
    const cabs = L.cablecar.cabins, run = cabs.length > 0, list = run ? cabs : [{ c: P.red, dress: 0, folk: 0 }]; const cabins = list.map((o, i) => { const im = M.stamp('cabin' + i, { w: CABIN.w, h: CABIN.h, base: CABIN.top }, (c, Q, X, _Y, z) => paintCabin(c, Q, X, CABIN.top * z, z, { col: o.c, dress: o.dress, load: 'gifts' in o ? o.gifts : false, folk: o.folk }), 0, 0, 0.62, { depth: 110, lit: 0.25 }); return { im, k: run ? i / list.length : 0.13, d: 1, sw: 0, wait: 0, halo: M.lamp(0, 0, 90, 0xffb050, run ? 0.4 : 0.15, 111) }; });
    every(this, (tm, dt) => cabins.forEach((c, i) => { if (run) { const u = (tm / 34 + i / cabins.length) % 1, k = u < 0.5 ? u * 2 : 2 - u * 2; c.k = 0.08 + 0.84 * (k * k * (3 - 2 * k)); } const [x, y] = rope(c.k); c.sw *= Math.exp(-dt * 0.7); c.im.setPosition(x, y).setAngle(Math.sin(tm * 1.1 + i) * 1.3 + M.wind * 7 + Math.sin(tm * 3.4) * c.sw); c.halo.setPosition(x, y + 60); this.pokes[`cabin${i}`] = { x, y: y + 60 }; }));
    cabins.forEach((c, i) => { const z = this.add.zone(0, 0, 110, 130).setDepth(61).setInteractive(); every(this, () => z.setPosition(c.im.x, c.im.y + 62)); z.on('pointerup', (p: Phaser.Input.Pointer) => { if (!this.free(p)) return; this.poked = `cabin${i}`; c.sw = 13; audio.play('jingle', { volume: 0.4 }); audio.play('giggle', { volume: run ? 0.3 : 0 }); this.say(c.im.x, c.im.y, run ? 'stationRun' : 'station'); }); });
    const wheel = this.add.image(ST.x + WHEEL_AT.x * S, ST.y + WHEEL_AT.y * S, bakeM(M, this, 'wheel', 112, 112, (c) => { c.strokeStyle = rgba(P.redDeep); c.lineWidth = 13; c.beginPath(); c.arc(56, 56, 44, 0, 7); c.stroke(); c.strokeStyle = rgba(P.red); c.lineWidth = 8; c.beginPath(); c.arc(56, 55, 44, 0, 7); c.stroke(); for (let i = 0; i < 6; i++) { const a = i * 1.047; line(c, [56, 56, 56 + Math.cos(a) * 42, 56 + Math.sin(a) * 42], i % 2 ? P.red : 0xf07a58, 5); } c.fillStyle = rgba(P.goldLit); blob(c, 56, 56, 8, 8); })).setDepth(MD.light - 1).setAlpha(run ? 1 : 0); let ws = run ? 34 : 0; every(this, (_t, dt) => { wheel.angle += ws * dt; });
    // the hut
    const smoke = addChimneySmoke(this, M, 446 + HUT_CHIMNEY.x * 0.8, 3508 + HUT_CHIMNEY.y * 0.8, L.hut.guests > 2 ? 1.1 : 0.8, 12); void smoke;
    this.poke('roof', 446, 3300, 260, 70, () => { smoke.puff(); audio.play('thud', { volume: 0.25 }); audio.play('snowstep', { volume: 0.5 }); const e = this.add.particles(0, 0, 'dot', { x: { min: 330, max: 560 }, y: 3390, speedY: { min: 60, max: 240 }, speedX: { min: -30, max: 30 }, gravityY: 420, scale: { min: 0.15, max: 0.5 }, lifespan: 700, tint: P.snowLit, emitting: false }).setDepth(60); e.explode(40); this.time.delayedCall(900, () => e.destroy()); });
    const dog = addRescueDog(this, M, 178, 3532, 0.6, 58); this.poke('dog', 178, 3500, 96, 96, () => { dog.joy(); this.say(180, 3462, 'dog'); this.time.delayedCall(420, () => this.kid.cheer()); });
    let note = -1; if (has('hut') || L.hut.book.length) this.poke('book', 446 - 4, 3476, 74, 74, () => { audio.play('pop', { volume: 0.35 }); const b = L.hut.book; if (!b.length) return this.say(442, 3440, 'book'); note = (note + 1) % b.length; this.sayText(442, 3440, b[b.length - 1 - note][lang()], 3200); });
    const who = [CLIMBERS.porter, CLIMBERS.painter, CLIMBERS.child, CLIMBERS.star, CLIMBERS.guide, { ...CLIMBERS.painter, coat: 0xb84a7a, hatCol: 0xf0e4e0, hold: 'cup' as const, seed: 311 }], where: [number, number][] = [[640, 3548], [560, 3552], [604, 3558], [330, 3546], [226, 3546], [512, 3556]], says = ['porter', 'painter', 'child', 'star', 'guide', 'painter'];
    for (let i = 0; i < Math.max(1, L.hut.guests); i++) { const [x, y] = where[i], f = addClimber(this, M, who[i], x, y, s, 56 + i * 0.1); this.poke(`guest${i}`, x, y - 50, 76, 110, () => { f.hop(); audio.play('giggle', { volume: 0.25, pitch: i % 2 ? 1.1 : 0.8 }); this.say(x, y - 116, says[i]); }); }
    // cave: crystals sing
    if (has('icecave') || L.icecave.light) [94, 286].forEach((x, i) => this.poke(`crystal${i}`, x, 2850, 80, 100, () => { for (let k = 0; k < 4; k++) this.time.delayedCall(k * 110, () => audio.play('chime', { volume: 0.4, pitch: 1.1 + k * 0.28 + i * 0.13 })); flurry(this, x, 2836, [0x9af4ff, 0xc0a0ff, 0xffffff], 16, 1300, 120); }));
    // cliffs: leopard, ibex, choughs
    const leo = addLeopard(this, M, PLACES.leopard.x + 24, 2022, 0.86, { trust: has('leopard') || L.leopard.trust > 0 ? Math.max(0.05, L.leopard.trust) : 0, scarf: L.leopard.scarf ?? undefined, depth: 20 }); every(this, () => leo.look(this.kid.x)); if (!has('leopard')) this.poke('leopard', 545, 1980, 230, 120, () => this.pet(leo)); else this.pokeLeo = () => this.pet(leo);
    const ib = addIbex(this, M, 700, 1818, 0.62, { depth: 21, flip: true }), ib2 = addIbex(this, M, 246, 2508, 0.62, { depth: 21 }); this.poke('ibex', 700, 1780, 100, 100, () => ib.hop()); let side = 1; this.poke('ibex2', 246, 2468, 100, 100, () => { ib2.hop(side * -120); side = -side; });
    const birds = addChoughs(this, M, [[416, 2122], [388, 2140], [358, 2152]], 0.72, 30); this.poke('choughs', 388, 2130, 110, 70, () => birds.fly()); this.poke('cairn', 330, 2190, 80, 60, () => { audio.play('clink', { volume: 0.4, pitch: 0.7 }); this.say(330, 2140, 'cairn'); });
    // the balloon at its ledge, and the player's own one on the wind
    const look = L.balloon.look ?? { c: 0xd8452e, d: 0xfff0d0 }; if (has('balloon') || L.balloon.look) { const im = M.stamp('balloon', BALLOON, (c, Q, X, Y, z) => paintBalloon(c, Q, X, Y, z, look), PLACES.balloon.x, 1590, 0.82, { depth: 24, lit: 0.25 }), fire = M.lamp(158, 1530, 150, 0xffa040, 0.35, 25), lines = this.add.graphics().setDepth(23); every(this, (tm) => { if (Math.abs(this.cameras.main.scrollY + H / 2 - 1450) > H) return; const y = 1584 + Math.sin(tm * 0.8) * 7, a = Math.sin(tm * 0.6) * 1.6 + M.wind * 4; im.setY(y).setAngle(a); fire.setPosition(158, y - 50); lines.clear().lineStyle(2.4, mix(P.wood, P.ink, 0.3), 1).lineBetween(134, y - 6, 100, 1592).lineBetween(182, y - 6, 214, 1592); });
      if (L.balloon.look) { const go = M.stamp('balloon', BALLOON, () => undefined, -200, H * 0.4, 0.82, { depth: MD.clouds + 20, lit: 0.3 }).setScrollFactor(0.12); every(this, (tm) => { const u = (tm / 70 + 0.42) % 1; go.setPosition(-120 + u * 960, H * 0.5 + this.min * 0.12 + Math.sin(tm * 0.4) * 16 + (WH - H) * 0.06).setScale(0.42).setAngle(Math.sin(tm * 0.5) * 2); }); } }
    // the summit
    this.star = addStar(this, M, STAR.x, STAR.y, 21, 60); const moods: Mood[] = ['emerald', 'ice', 'violet', 'rose', 'gold']; this.mood = moods.indexOf(M.sky!.mood);
    const starTap = () => { this.star.flash(1.2); audio.play('magic', { volume: 0.6 }); this.mood = (this.mood + 1) % 5; M.sky!.setMood(moods[this.mood], 1600); M.sky!.pulse(STAR.x, STAR.y - this.cameras.main.scrollY, 1.6); flurry(this, STAR.x, STAR.y, [0xffe6a0, 0xffffff, 0xffc050], 26, 1300, 260); }; this.poke('star', STAR.x, STAR.y, 110, 100, starTap);
    this.poke('scope', 566, 1006, 90, 100, () => { this.say(560, 950, 'scope'); for (let i = 0; i < 3; i++) this.time.delayedCall(200 + i * 420, () => M.shootingStar()); }); this.poke('bench', 412, 1030, 130, 60, () => { audio.play('pour', { volume: 0.35 }); this.say(412, 990, 'bench'); }); addChimneySmoke(this, M, 400, 1018, 0.3, 58);
    const w = addClimber(this, M, { ...CLIMBERS.star, back: true, hold: 'none' }, 226, 1060, s, 59), w2 = addClimber(this, M, { ...CLIMBERS.child, back: true, hold: 'none', seed: 312 }, 198, 1064, s, 59.1); this.poke('watchers', 212, 1010, 90, 110, () => { w.hop(); w2.hop(); this.say(212, 940, 'star'); });
    M.stamp('snowman', TRINKET, (c, Q, X, Y, z) => paintTrinket('snowman')(c, Q, X, Y, z), 470, 1584, 0.62, { depth: 30, lit: 0.3 }); this.poke('snowman', 470, 1546, 80, 90, () => { this.say(470, 1500, 'snowman'); audio.play('pop', { volume: 0.4 }); });
    HUTS.forEach(([x, y], i) => { if (i < L.balloon.huts) this.poke(`tiny${i}`, x, y - 12, 80, 80, () => { audio.play('bell', { volume: 0.25, pitch: 1.2 + i * 0.1 }); flurry(this, x, y - 20, [0xffd890, 0xffb060], 10, 1300, 90); this.say(x, y - 40, 'huts'); }); });
  }
  private pokeLeo?: () => void;
  private pet(leo: ReturnType<typeof addLeopard>): void { const k = leo.trust; if (k < 0.2) { leo.blink(); this.say(545, 1930, 'leo0'); } else if (k < 0.7) { leo.blink(); this.say(545, 1930, 'leo1'); } else { leo.purr(); this.say(545, 1930, 'leo2'); flurry(this, 540, 1950, [0xffb0c0, 0xffffff], 8, 1300, 70); } }
  private flare(i: number): void { const f = this.flames[i], k = f.scaleX; this.tweens.killTweensOf(f); this.tweens.add({ targets: f, scaleX: k * 2.4, scaleY: k * 2.4, duration: 180, yoyo: true, ease: 'Sine.easeOut', onComplete: () => f.setDisplaySize(124, 124) }); }

  private free(p: Phaser.Input.Pointer): boolean { return p.getDistance() < 22 && !this.opening && !this.leaving && !(this.walking && this.go); }
  private poke(name: string, x: number, y: number, w: number, h: number, f: (x: number, y: number) => void): void { const z = this.add.zone(x, y, w, h).setDepth(62).setInteractive({ useHandCursor: true }); z.on('pointerup', (p: Phaser.Input.Pointer) => { if (this.free(p)) { this.poked = name; f(p.worldX, p.worldY); } }); this.pokes[name] = { x, y }; }
  private say(x: number, y: number, key: string): void { this.sayText(x, y, tt(key)); }
  private sayText(x: number, y: number, text: string, ms = 2000): void { if (this.bubble?.active) { this.tweens.killTweensOf(this.bubble); this.bubble.destroy(); } this.bubble = breathe(this, x, y, text, ms); }

  // ───────────── kid, labels, ui ─────────────
  private buildKid([x, y]: [number, number]): void {
    this.kid = createKid(this, x, y, { scale: KID }); this.kid.setDepth(100); this.lamp = lightKid(this, { ...this.M.P, sprite: mix(this.M.P.sprite, 0xffe8d0, 0.55) }, this.kid, { lantern: true });
    // the colour of the sky on the snow around the kid
    const g = this.add.image(x, y, 'glow').setBlendMode(ADD).setDepth(98).setDisplaySize(230, 90).setAlpha(0.3); every(this, () => { g.setPosition(this.kid.x, this.kid.y).setTint(this.M.sky!.colorAt(this.kid.x)); });
  }
  private nearest(x: number, y: number): number { let b = 0, d = 1e9; for (let i = 0; i < ROAD.length; i += 2) { const q = Math.hypot(ROAD[i] - x, ROAD[i + 1] - y); if (q < d) { d = q; b = i / 2; } } return b; }
  private buildLabels(spots: Spot[]): void {
    spots.forEach((sp, i) => {
      const { id, def, p } = sp, done = def ? store.isDoneToday(id) : false, lab = iceLabel(this, this.M.P, p.labelX ?? p.x, p.y + p.label, def ? t(`${id}.title`) : tt(id), { size: 28 }).setDepth(901); lab.x = Phaser.Math.Clamp(lab.x, lab.w / 2 + 18, W - lab.w / 2 - 18); const top = p.y - p.top - 6;
      if (!PLACES[id as keyof typeof PLACES]) this.M.stamp('spare', TRINKET, (c, Q, X, Y, z) => paintTrinket('gifts')(c, Q, X, Y, z), p.x, p.y + 4, 1, { depth: 22 });
      if (def && done) { const b = doneBadge(this, def, W / 2, top, i * 200); b.x = p.x; b.setDepth(900); this.ui.push(b); }
      else if (id !== 'aurora') { const g = this.add.image(0, 0, 'glow').setTint(0xffc860).setBlendMode(ADD).setScale(0.8), s1 = this.add.image(0, 0, 'spark').setTint(0xffe9b0).setScale(1.35), d = this.add.image(0, 0, 'dot').setScale(0.36), m = this.add.container(p.x, top, [g, s1, d]).setDepth(900).setBlendMode(Phaser.BlendModes.NORMAL); this.tweens.add({ targets: m, y: top - 12, duration: 1600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: i * 230 }); this.tweens.add({ targets: [g, s1], scale: '*=1.3', duration: 1150, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: i * 230 }); this.ui.push(m); }
      this.ui.push(lab); const act = () => { if (this.leaving || this.opening || (this.walking && this.go)) return; this.tweens.add({ targets: lab, scale: 1.08, duration: 110, yoyo: true }); audio.play('tap'); if (id === 'leopard') this.pokeLeo?.(); this.walkTo(p.stand, () => (def ? this.enter(id) : this.say(p.stand[0], p.stand[1] - 120, 'soon'))); };
      for (const z of [this.add.zone(p.x, p.y - p.h / 2, p.w, p.h).setDepth(40), this.add.zone(lab.x, lab.y, Math.max(lab.w, 160), 96).setDepth(902)]) z.setInteractive({ useHandCursor: true }).setData('choreId', id).on('pointerup', (q: Phaser.Input.Pointer) => { if (q.getDistance() < 22) act(); }); sp.p = { ...p, labelX: lab.x };
    });
  }
  private enter(id: string): void { if (this.leaving) return; this.leaving = true; this.kid.cheer(); this.time.delayedCall(280, () => fadeTo(this, choreKey(id))); }
  private buildUi(): void {
    const rows = uiRows(this.game), back = pill(this, rows.left + 46, rows.top + 38, '', () => this.exitToHub(), { icon: '←', width: 92 }).setScrollFactor(0), star = pill(this, rows.right - 80, rows.top + 38, String(store.get().stars), undefined, { icon: '★', width: 160 }).setScrollFactor(0); this.events.once('shutdown', store.onChange((s) => star.setLabel(String(s.stars))));
    const head = title(this, W / 2, rows.top + 36, tt('title'), 58).setDepth(2000).setScrollFactor(0); this.hint = iceLabel(this, this.M.P, W / 2, rows.bottom - 20, tt('hint'), { size: 24, quiet: true }).setDepth(2000).setScrollFactor(0).setAlpha(0); this.ui.push(star, head, back);
  }
  private showHint(delay: number): void { this.tweens.add({ targets: this.hint, alpha: 1, duration: 600, delay, hold: 3600, yoyo: true }); }

  /** Arriving. First time: the summit in cloud; the clouds part, the star catches, the sky takes fire from it, and we glide down the thread of lamps. */
  private arrive(short: boolean): void {
    const M = this.M, cam = this.cameras.main, foot = this.scrollFor(ROAD[1]), sky = M.sky!; this.ui.forEach((u) => (u as unknown as Phaser.GameObjects.Image).setAlpha(0)); cam.scrollY = short ? foot : this.min; const banks: Phaser.GameObjects.Image[] = [], timers: Phaser.Time.TimerEvent[] = [], at = (ms: number, f: () => void) => timers.push(this.time.delayedCall(ms, f));
    for (let i = 0; i < 8; i++) { const d = i % 2 ? 1 : -1, im = this.add.image(W / 2 + d * (70 + (i % 3) * 60), H * (0.08 + i * 0.13), M.key('bank' + (i % 2))).setScrollFactor(0).setScale(3.4 + (i % 3) * 0.5).setDepth(1500 + i); banks.push(im); this.tweens.add({ targets: im, x: W / 2 + d * 1500, scale: 5, duration: (short ? 800 : 1250) + i * 60, delay: short ? 60 : 180 + i * 25, ease: 'Sine.easeIn', onComplete: () => im.destroy() }); }
    M.lift(short ? 160 : 260); const fire = short ? 380 : 850, glide = 1950, down = 2050; audio.play('whoosh', { volume: 0.3, pitch: 0.5 });
    at(fire, () => { this.star.light(true, 300); this.star.flash(short ? 0.6 : 1.8); audio.play('bell', { volume: 0.4 }); audio.play('magic', { volume: 0.6 }); sky.ignite(short ? 800 : 1500, STAR.x); if (!short) { flurry(this, STAR.x, STAR.y, [0xffe6a0, 0xffffff, 0xffc050], 34, 1300, 330); M.shootingStar(120, H * 0.12); } });
    const finale = () => { if (!this.opening) return; this.opening = false; this.input.off('pointerup', skip); sky.pulse(W / 2, H * 0.36, 0.9); this.kid.wave(); this.tweens.add({ targets: this.ui, alpha: 1, duration: 600 }); this.showHint(800); };
    let last = cam.scrollY; const st = { y: cam.scrollY }; let gl: Phaser.Tweens.Tween | undefined; if (short) at(1150, finale); else at(glide, () => { gl = this.tweens.add({ targets: st, y: foot, duration: down, ease: 'Sine.easeInOut', onUpdate: () => { cam.scrollY = st.y; const a = last + H * 0.6, b = st.y + H * 0.6; LAMPS.forEach(([, y], i) => { if (y > a && y <= b) { this.flare(i); if (i % 2 === 0) audio.play('chime', { volume: 0.22, pitch: 0.75 * Math.pow(2, [24, 21, 19, 16, 14, 12, 9, 7, 4, 2, 0, -3, -5, -8, -10][i] / 12 + 0.6) }); } }); last = st.y; }, onComplete: finale }); });
    const skip = () => { if (!this.opening) return; timers.forEach((q) => q.remove()); gl?.stop(); banks.forEach((b) => { if (b.active) { this.tweens.killTweensOf(b); this.tweens.add({ targets: b, alpha: 0, duration: 200, onComplete: () => b.destroy() }); } }); this.star.light(true, 200); if (sky.glow < 0.2) sky.ignite(400, STAR.x); else sky.finish(); cam.scrollY = foot; finale(); };
    this.time.delayedCall(120, () => { if (this.opening) this.input.on('pointerup', skip); }); this.events.once('shutdown', () => this.input?.off('pointerup', skip)); this.skipOpening = skip;
  }

  // ───────────── touch ─────────────
  private scrollFor(y: number): number { return Phaser.Math.Clamp(y - H * 0.68, this.min, WH - H); }
  private wireTouch(): void {
    const cam = this.cameras.main, lim = (v: number) => Phaser.Math.Clamp(v, this.min, WH - H); let sy = 0, vy = 0; this.input.on('pointerdown', () => { sy = cam.scrollY; vy = 0; this.camTo = null; });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => { if (!p.isDown || this.opening || p.getDistance() < 14 || (this.walking && this.go)) return; cam.scrollY = lim(sy - (p.y - p.downY)); vy = vy * 0.5 + (p.y - p.prevPosition.y) * 0.5; });
    this.input.on('pointerup', (p: Phaser.Input.Pointer, over: unknown[]) => {
      if (this.leaving || this.opening) return; if (this.walking && this.go && this.goAt === this.time.now) return; if (this.walking && this.go) { this.finishWalk?.(); return; } if (p.getDistance() >= 22) { this.camTo = lim(cam.scrollY - vy * 13); return; } if (over.length) return;
      const n = this.nearest(p.worldX, p.worldY); if (Math.hypot(ROAD[n * 2] - p.worldX, ROAD[n * 2 + 1] - p.worldY) < 90) { this.walkTo([ROAD[n * 2], ROAD[n * 2 + 1]]); return; }
      this.poked = 'sky'; this.M.sky!.pulse(p.x, p.y, 1.1); audio.play('sparkle', { volume: 0.3, pitch: 0.7 + (1 - p.y / H) * 0.8 }); flurry(this, p.worldX, p.worldY, [this.M.sky!.colorAt(p.x) | 0x606060, 0xffffff], 7, 1300, 70);
    });
  }
  private walkTo(to: [number, number], then?: () => void): void {
    this.finishWalk?.(); const a = this.nearest(this.kid.x, this.kid.y), b = this.nearest(to[0], to[1]), pts = [this.kid.x, this.kid.y]; if (a !== b) for (let i = a; ; i += b > a ? 1 : -1) { pts.push(ROAD[i * 2], ROAD[i * 2 + 1]); if (i === b) break; } pts.push(to[0], to[1]); let d = 0; for (let i = 2; i < pts.length; i += 2) d += Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1]);
    this.go = then; this.goAt = this.time.now; if (d < 12) { this.go = undefined; then?.(); return; } this.walking = true; let step = 0;
    const end = climb(this, this.kid, pts, Phaser.Math.Clamp(d * 1.9, 260, 2500), () => { this.walking = false; this.finishWalk = undefined; const g = this.go; this.go = undefined; g?.(); }, { onMove: (x, y) => { this.lamp.sync(); if (Math.hypot(x, y) - step > 46 || Math.hypot(x, y) < step - 46) { step = Math.hypot(x, y); audio.play('snowstep', { volume: 0.12, pitch: 1.1 }); } } }); this.finishWalk = end;
  }
  private tick(dt: number): void {
    const cam = this.cameras.main; this.lamp.sync(); if (this.opening) return; if (this.walking) cam.scrollY += (this.scrollFor(this.kid.y) - cam.scrollY) * Math.min(1, dt * 5); else if (this.camTo !== null) { cam.scrollY += (this.camTo - cam.scrollY) * Math.min(1, dt * 4.5); if (Math.abs(this.camTo - cam.scrollY) < 0.5) this.camTo = null; }
    this.gusts += dt; if (this.gusts > 15) { this.gusts = -Math.random() * 12; this.M.gust(); }
  }
  private expose(spots: Spot[]): void {
    const self = this, cam = this.cameras.main, world = Object.fromEntries(spots.map((s) => [s.id, { x: s.p.labelX ?? s.p.x, y: s.p.y + s.p.label }]));
    (window as unknown as { __mountain?: unknown }).__mountain = {
      get ready() { return self.isReady; }, spots: spots.map((s) => s.id), world, H, living: this.live, get pos() { return Object.fromEntries(Object.entries(world).map(([k, p]) => [k, { x: p.x, y: p.y - cam.scrollY }])); }, get pokes() { return Object.fromEntries(Object.entries(self.pokes).map(([k, p]) => [k, { x: p.x, y: p.y - cam.scrollY }])); },
      get walking() { return self.walking; }, get at() { return cam.scrollY; }, get poked() { return self.poked; }, get awake() { return self.isReady && !self.opening; }, get objects() { return self.children.length; }, skip: () => this.skipOpening?.(), sky: () => this.M.sky, gust: (d?: number) => this.M.gust(d),
      show: (id: string | number) => { this.finishWalk?.(); this.go = undefined; this.walking = false; this.camTo = null; const s = spots.find((q) => q.id === id); if (s) { this.tweens.killTweensOf(this.kid); this.kid.setPosition(...s.p.stand); } cam.scrollY = typeof id === 'number' ? Phaser.Math.Clamp(id, this.min, WH - H) : this.scrollFor(s ? s.p.y : 4170); },
    };
  }
}
