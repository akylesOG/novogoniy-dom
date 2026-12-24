import Phaser from 'phaser';
import { audio } from '../core/audio';
import { debug, markSceneReady } from '../core/debug';
import { registerStrings, scoped, t } from '../core/i18n';
import { uiRows } from '../core/layout';
import { LOOK_TEX, applyCinematicLook } from '../core/look';
import { quality } from '../core/quality';
import { choreKey, placeChores, type ChoreDef } from '../core/registry';
import { store } from '../core/save';
import { H, W } from '../core/style';
import { fadeIn, fadeTo, pill, title } from '../core/ui';
import {
  FOLK, LAMP, PLACE, POSTER_AT, SIZE, STALL, TRINKET, addCarousel, addDog, addFair, addFolk, addFrost, addGiftWindows, addLampGlow, addMirror, addMotes, addPetrushka, addSkaters, addSteam, burstShell, createMoroz, createSnegurochka, flurry,
  lacquerLabel, mix, mortarAt, paintLamp, paintMystery, paintOrnament, paintPoster, paintPryanik, paintStall, paintTrinket, canvas, readLiving, rgba, say, spinWheel, type Carousel, type Fair, type FairLight, type Folk, type Goods, type LivingState, type Moroz, type Snegurochka, type Trinket,
} from '../fair';
import { createKid, preloadKid, type Kid } from '../kid';
import { lightKid } from '../forest';
import strings from './fair/i18n';
import { registerFairMusic } from './fair/music';
import { doneBadge } from './hub/hotspots';

registerStrings('fair', strings);
const tt = scoped('fair');

const KNOWN = ['glass', 'puppets', 'organ', 'moroz', 'carousel', 'fireworks'] as const;
const SPOT_X: Record<string, number> = { glass: 280, puppets: 975, organ: 1262, moroz: 1868, carousel: 2560, fireworks: 3290 };
const FALLBACK_X = [2990, 620, 2210];
const TOP: Record<string, number> = { glass: 470, puppets: 520, organ: 420, moroz: 600, carousel: 610, fireworks: 330 };
const FIR_X = 1560, WORLD = 3600, STAND = 175, MOROZ_STAND = 1925, SEEN = 'cozy-ny-fair-seen';

/** the frozen pond in the foreground: a mirror for the fir */
const ICE = { x: 1580, y: H * 0.925, rx: 325, ry: H * 0.058 };
interface Spot { id: string; def?: ChoreDef; x: number; y: number }

/**
 * FAIR LOBBY (scene 'fair') — the old town square on New Year's Eve, wider than the screen.
 *   arriving: blue dusk → Ded Moroz strikes his staff → the lights wake in a wave, up the fir, to the star (tap = skip; short on later visits)
 *   tap the snow → walk · drag → look around · tap a place → walk there and start it (tap again = skip the walk) · ← / system back → the map
 *   places: placeChores('fair') (?fairAll=1 previews all six) · what the player made in the games lives here: src/fair/living.ts (?fairDemo=1)
 * Test hook: window.__fair = { ready, spots, pos (screen now), world, show(id), at, awake, walking, H, pokes, poked (the last thing that answered a finger) }.
 */
export default class FairScene extends Phaser.Scene {
  private leaving = false; private F!: Fair; private kid!: Kid; private lamp!: { sync(d?: number): void }; private go?: () => void; private walking = false; private goAt = 0; private camTo: number | null = null; private startAt = '';
  private live!: LivingState; private ui: Phaser.GameObjects.GameObject[] = []; private folk: Folk[] = []; private moroz!: Moroz; private sneg!: Snegurochka; private frost!: { run(): void }; private pokes: Record<string, { x: number; y: number }> = {}; private opening = false; private zoomed?: Phaser.Tweens.Tween; private base = 0;
  constructor() { super('fair'); }
  init(d?: { at?: string }): void { this.startAt = d?.at ?? ''; }
  preload(): void { preloadKid(this); }
  private pathY = (x: number): number => H * 0.805 + Math.sin(x / 330) * H * 0.008 + Math.sin(x / 140 + 1) * 4;

  create(): void {
    Object.assign(this, { leaving: false, go: undefined, walking: false, camTo: null, ui: [], folk: [], bubble: undefined, poked: '', pokes: {}, opening: false }); fadeIn(this);
    const q = new URLSearchParams(location.search), all = q.get('fairAll') === '1', defs = placeChores('fair').filter((c) => !c.debugOnly || debug.debug), base = (this.base = H * 0.715); let fb = 0;
    const spots: Spot[] = defs.map((def) => ({ id: def.id, def, x: SPOT_X[def.id] ?? FALLBACK_X[fb++ % 3], y: base })); if (all) for (const id of KNOWN) if (!spots.some((s) => s.id === id)) spots.push({ id, x: SPOT_X[id], y: base }); spots.sort((a, b) => a.x - b.x);
    this.live = readLiving(); registerFairMusic(this.live.organ.tune);
    this.buildSquare(spots); const F = this.F;
    this.buildPlaces(spots); this.buildLife();
    this.cameras.main.setBounds(0, 0, WORLD, H); this.input.on('pointerdown', () => { this.camTo = null; });
    this.buildKid(spots); this.buildLabels(spots); this.wireTouch(); this.buildUi();
    const tick = (_t: number, dt: number) => this.tick(Math.min(dt, 60) / 1000); this.events.on('update', tick); this.events.once('shutdown', () => this.events.off('update', tick));
    audio.playMusic('fair'); applyCinematicLook(this, { phase: F.P.phase, grain: 0.08, vignette: 1.1 });
    let seen = false; try { seen = localStorage.getItem(SEEN) === '1'; localStorage.setItem(SEEN, '1'); } catch { /* private mode */ }
    const mode = q.get('fairOpen'); if (!this.startAt || mode === '1') this.arrive(mode === '1' ? false : mode === '0' ? true : seen, mode === '0');
    this.expose(spots); markSceneReady('fair');
  }
  exitToHub(): void { if (this.leaving) return; this.leaving = true; fadeTo(this, 'map', { at: 'fair' }); }

  // ───────────── painting ─────────────
  private buildSquare(spots: Spot[]): void {
    const b = this.base, has = (id: string) => spots.some((s) => s.id === id), lights: FairLight[] = [{ x: FIR_X, y: b - 70, r: 560, color: 0xffb050, power: 0.62 }, { x: 625, y: b + 20, r: 290 }, { x: 2205, y: b + 20, r: 290 }, { x: 2985, y: b + 20, r: 270 }];
    if (has('glass')) lights.push({ x: SPOT_X.glass - 80, y: b + 20, r: 380, color: 0xff7a28, power: 0.75 }); if (has('puppets')) lights.push({ x: SPOT_X.puppets, y: b + 20, r: 280 }); if (has('organ')) lights.push({ x: SPOT_X.organ, y: b + 20, r: 240 }); if (has('moroz')) lights.push({ x: SPOT_X.moroz, y: b + 30, r: 330, color: 0x86ccff, power: 0.55 }); if (has('carousel')) lights.push({ x: SPOT_X.carousel, y: b, r: 500, color: 0xffaa48, power: 0.75 }); if (has('fireworks')) lights.push({ x: SPOT_X.fireworks + 150, y: b + 20, r: 280 });
    for (const s of spots) if (!SPOT_X[s.id]) lights.push({ x: s.x, y: b + 20, r: 240 });
    this.F = addFair(this, { id: 'lobby', seed: 6, width: WORLD, path: this.pathY, fir: { x: FIR_X, h: Math.round(H * 0.64) + 14 - (uiRows(this.game).top + 138) }, ice: [ICE], lights, gaps: [{ x: SPOT_X.fireworks - 40, w: 340 }], skyline: { chapels: [600, 900] } });
  }
  private stall(name: string, goods: Goods, x: number, roof: [number, number], vendor: (typeof FOLK)[string]): Folk {
    const s = 0.84, y = this.base + 4, im = this.F.stamp(name, STALL, (c, P, X, Y, z) => paintStall(c, P, X, Y, z, { goods, seed: name.length * 3, roof }), x, y, s, { depth: 20 }), key = im.texture.key, tx = this.textures.get(key), cut = Math.round((STALL.base + STALL.counter - 8) * s); tx.add('counter', 0, 0, cut, tx.source[0].width, tx.source[0].height - cut);
    const f = addFolk(this, this.F, vendor, x, y - 2, s * 0.94, { depth: 20.05 }); this.F.tinted(this.add.image(x, y, key, 'counter').setOrigin(0.5, (STALL.base * s - cut) / (tx.source[0].height - cut)).setDepth(20.08)); return f;
  }
  private buildPlaces(spots: Spot[]): void {
    const F = this.F, b = this.base, L = this.live, P = F.P;
    for (const { id, x } of spots) {
      if (id === 'carousel') { this.carousel = addCarousel(this, F, x, b + 26, 0.93, { figures: L.carousel.figures, lights: L.carousel.lights, depth: 24 }); addLampGlow(this, F, x, b - 230, 420, 0xffb050, 0.3, 26); continue; }
      const p = PLACE[id] ?? { size: { w: 150, h: 150, base: 130 }, paint: paintMystery }; F.stamp(id, p.size, (c, Q, X, Y, z) => { const u = p.paint(c, Q, X, Y, z); if (id === 'puppets') L.puppets.posters.forEach((n, i) => { if (i < 3) paintPoster(c, Q, X + POSTER_AT[i].x * z, Y + POSTER_AT[i].y * z, n, (i - 1) * 0.05); }); return u; }, x, b + (id === 'organ' ? 14 : 0), 1, { depth: id === 'moroz' ? 16 : 22 });
      if (id === 'glass') { addLampGlow(this, F, x - 104, b - 84, 190, 0xff7a20, 0.65, 23); addSteam(this, F, x + 119, b - 466, 1.2); this.poke('furnace', x - 90, b - 90, 130, 150, (px, py) => { flurry(this, px, py, [0xffd070, 0xff8a30], 14, 300, 210); audio.play('fire', { volume: 0.4 }); }, false); }
      if (id === 'puppets') { const pt = addPetrushka(this, F, x, b, 1, 22.5); this.poke('petrushka', x, b - 256, 170, 120, () => { pt.act(); audio.play('giggle', { volume: 0.5 }); this.say(x, b - 330, 'petrushka'); }, false); const n = Math.round(2 + L.puppets.crowd * 5), who = [FOLK.girl, FOLK.boy, { ...FOLK.granny }, FOLK.girl, FOLK.coachman, FOLK.boy, FOLK.lady]; for (let i = 0; i < n; i++) this.folk.push(addFolk(this, F, { ...who[i], coat: mix(who[i].coat, [0x2f6ab0, 0xc8322e, 0x7a3a8a][i % 3], 0.35), back: true, seed: 40 + i, hold: 'none' }, x - 118 + i * 40 + (i % 2) * 6, b + 34 + (i % 2) * 14, 0.8, { depth: 40 + (i % 2) })); }
      if (id === 'fireworks') { addLampGlow(this, F, x + 228, b - 80, 120, 0xffa040, 0.6, 23); this.poke('wheel', x + 178, b - 236, 110, 110, () => { spinWheel(this, x, b, 1, 60); this.say(x + 120, b - 260, 'pyro'); this.shell(); }, false); }
      if (id === 'moroz') { addLampGlow(this, F, x, b - 90, 230, 0xa8dcff, 0.2, 17); addMotes(this, x, b - 60, 360, 420, 18, [0xbfe6ff, 0xffffff, 0x9ad4ff]); }
      if (id === 'organ') { this.organX = x; this.poke('cat', x - 74, b - 226, 90, 80, () => { audio.play('giggle', { volume: 0.25, pitch: 1.5 }); this.say(x - 60, b - 250, 'cat'); }, false); this.time.addEvent({ delay: 1500, loop: true, callback: () => { if (this.nearOrgan) this.note(x - 40 + Math.random() * 40, b - 170); } }); }
    }
    if (!spots.some((s) => s.id === 'moroz')) F.stamp('house', SIZE.moroz, PLACE.moroz.paint, SPOT_X.moroz, b, 1, { depth: 16 }); // his house stands here in any case
    // the players' own glass, hung on the great fir
    const fir = F.fir!; if (L.glass.ornaments.length) { const st = fir.stamp, [cv, c] = canvas(st.img.width, st.img.height * 0.52), oy = st.img.height * 0.48; L.glass.ornaments.forEach((o, i) => { const s = st.slots[i % st.slots.length]; paintOrnament(c, s.x, s.y - oy, s.r, { shape: o.s, col: o.c, col2: o.d, pattern: o.p }); }); F.tinted(this.add.image(fir.x - st.cx, fir.base - st.base + oy, F.texture('mine', cv)).setOrigin(0).setScrollFactor(fir.factor, 1).setDepth(-698)); }
    addGiftWindows(this, F, L.moroz.windows, FIR_X);
    void P;
  }
  private carousel?: Carousel; private organX = -9999; private nearOrgan = false; private skaters!: { spin(): void }; private dog!: ReturnType<typeof addDog>;

  private buildLife(): void {
    const F = this.F, P = F.P, b = this.base, fir = F.fir!;
    // the fir and its doubles in the ice
    addMirror(this, F, ICE);
    addMotes(this, fir.x, fir.base, 420, fir.h * 0.9, -690, undefined, fir.factor);
    this.frost = addFrost(this, F, ICE.x, ICE.y, ICE.rx, ICE.ry, 3); this.skaters = addSkaters(this, F, ICE.x, ICE.y, ICE.rx, ICE.ry, 0.78, { depth: 130 });
    // stalls with live vendors
    const baker = this.stall('st.bubliki', 'bubliki', 625, [P.red, P.cream], FOLK.baker), tea = this.stall('st.tea', 'samovar', 2205, [P.teal, P.cream], FOLK.tea), toys = this.stall('st.toys', 'toys', 2985, [P.plum, P.gold], { ...FOLK.merchant, hold: 'none' });
    const st1 = addSteam(this, F, 2205 - 71, b - 192, 0.8, 21);
    this.poke('bublik', 625, b - 110, 230, 220, () => { baker.hop(); this.say(625, b - 210, 'bublik'); this.treat('bublik', 640, b - 120); });
    this.poke('tea', 2205, b - 110, 230, 220, () => { tea.hop(); st1.puff(); audio.play('pour', { volume: 0.4 }); this.say(2205, b - 210, 'tea'); this.treat('cup', 2230, b - 120); });
    this.poke('toys', 2985, b - 110, 230, 220, () => { toys.hop(); audio.play('clink', { volume: 0.4 }); this.say(2985, b - 210, 'toys'); flurry(this, 2985, b - 130, [0xffd070, 0xff8a7a], 12); });
    [625, 2205, 2985].forEach((x, i) => this.poke(`ice${i}`, x, b - 200 - 32, 250, 40, (px, py) => { for (let k = 0; k < 4; k++) this.time.delayedCall(k * 85, () => audio.play('chime', { volume: 0.35, pitch: 1.2 + k * 0.22 + i * 0.08 })); flurry(this, px, py + 10, [0xffffff, 0xcfe6ff], 12, 300, 110); }));
    // little things along the near edge: snow lanterns, firs, presents
    ([['firlet', 60, 0.95], ['icelantern', 420, 0.9], ['gifts', 575, 0.85], ['barrel', 800, 0.9], ['firlet', 1120, 1.05], ['icelantern', 1215, 0.8], ['snowman', 2010, 1], ['firlet', 2130, 0.8], ['icelantern', 2330, 0.9], ['gifts', 2780, 0.9], ['firlet', 2900, 1.05], ['barrel', 3100, 0.85], ['icelantern', 3420, 0.95], ['snowman', 3530, 0.9]] as [Trinket, number, number][]).forEach(([k, x, s], i) => { const y = H * 0.955 + ((i * 37) % 24) - 12, z = Phaser.Math.Clamp(H / 1561, 0.72, 1.05) * s; F.stamp(`tr.${k}`, TRINKET, paintTrinket(k), x, y, 1, { depth: 140 }).setScale(z); if (k !== 'gifts' && k !== 'snowman') addLampGlow(this, F, x, y - 40, 150 * z, 0xffa040, 0.32, 139); });
    // lamps, one with a bell
    for (const [i, x] of [470, 1130, 2055, 2360, 3110].entries()) { F.stamp('lamp', { w: 170, h: 300, base: 288 }, (c, Q, X, Y, z) => paintLamp(c, Q, X, Y, z, 2), x, b + 18, 0.92, { depth: 27 }); for (const q of LAMP) if (i % 2 === 0) addLampGlow(this, F, x + q.x * 0.92, b + 18 + q.y * 0.92, 62, 0xffb050, 0.55, 28); }
    this.bell(2055, b + 18 - 168);
    // townspeople
    const W3: [keyof typeof FOLK, number, number, number][] = [['lady', 380, 860, 48], ['coachman', 760, 1180, 52], ['granny', 2060, 2420, 46], ['merchant', 2330, 2840, 62], ['girl', 2700, 3080, 56], ['boy', 1960, 2300, 60]];
    W3.forEach(([k, a, c, dy], i) => { const f = addFolk(this, F, k === 'merchant' ? { ...FOLK.merchant, coat: 0x2f6a5a, seed: 33 } : FOLK[k], (a + c) / 2, b + dy, 0.84, { depth: 50 + dy / 10 }); f.stroll(a, c, 26 + i * 4); this.folk.push(f); this.pokeOn(`folk${i}`, f, () => { f.hop(); this.say(f.x, f.y - 210, `greet${1 + (i % 5)}`); audio.play('giggle', { volume: 0.25, pitch: k === 'coachman' || k === 'merchant' ? 0.7 : 1.1 }); }); });
    // a family with their backs to us, looking up at the tree: our eyes follow theirs
    ([[1386, { ...FOLK.coachman, coat: 0x6a3040, back: true, seed: 21 }, 0.82], [1428, { ...FOLK.girl, back: true, hold: 'none', seed: 22 }, 0.82], [1468, { ...FOLK.granny, hatCol: 0xd8a03a, coat: 0x2f5a6a, back: true, size: 1, seed: 23 }, 0.8]] as const).forEach(([x, l, s]) => { const f = addFolk(this, F, l, x, b + 34, s, { depth: 48 }); this.folk.push(f); });
    this.poke('family', 1436, b - 40, 130, 150, () => { this.folk.slice(-4).forEach((f) => f.hop()); this.say(1436, b - 150, 'greet4'); });
    // Ded Moroz, Snegurochka and a child on a stool
    this.moroz = createMoroz(this, P, 1706, b + 30, { scale: 0.7 }).setDepth(56); this.moroz.face(-1); this.sneg = createSnegurochka(this, P, 1800, b + 40, { scale: 0.76 }).setDepth(57); this.sneg.face(-1);
    F.onLight(1706, b, (k) => this.shade(this.moroz, k)); F.onLight(1790, b, (k) => this.shade(this.sneg, k));
    const kid = addFolk(this, F, { ...FOLK.boy, coat: 0xc8463a, hatCol: 0x9a7a5a, hold: 'none', seed: 25 }, 1626, b + 26, 0.72, { depth: 55 }); const stool = this.add.image(1626, b + 58, this.stoolTex()).setOrigin(0.5, 1).setDepth(54.9); F.tinted(stool); this.folk.push(kid);
    let mi = 0; const morozAct = () => { mi++; if (mi % 2) { this.moroz.strike(() => { this.frost.run(); const c = this.moroz.crystal(); flurry(this, c.x, c.y, [0xbfe8ff, 0xffffff], 18); }); this.moroz.talk(1700); this.say(1706, b - 232, 'moroz1'); } else { this.moroz.wave(); this.moroz.talk(1900); this.say(1706, b - 232, mi % 4 ? 'moroz2' : 'moroz3'); } };
    this.poke('ded', 1712, b - 80, 92, 220, morozAct); let si = 0;
    this.poke('sneg', 1802, b - 40, 84, 170, () => { if (si++ % 2) { this.sneg.joy(); this.say(1800, b - 175, 'sneg2'); flurry(this, 1800, b - 170, [0xffffff, 0xaedcff], 22); return; } this.sneg.curtsy(() => this.snowTrail()); this.sneg.talk(900); this.say(1800, b - 175, 'sneg1'); });
    let busy = false; this.poke('verse', 1626, b - 50, 72, 170, () => { if (busy) return; busy = true; this.say(1626, b - 236, 'verse', 5200); for (let i = 0; i < 4; i++) this.time.delayedCall(i * 1250, () => { kid.hop(); audio.play('giggle', { volume: 0.2, pitch: 1.35 }); }); this.time.delayedCall(5400, () => { this.moroz.joy(); this.moroz.talk(1500); this.sneg.wave(); this.say(1706, b - 232, 'sweet'); audio.play('success', { volume: 0.4 }); flurry(this, 1626, b - 100, [0xffd070, 0xff8a7a, 0xffffff], 18); busy = false; }); });
    this.poke('skate', ICE.x, ICE.y - 30, 420, 150, () => { this.skaters.spin(); audio.play('scrape', { volume: 0.2, pitch: 1.5 }); audio.play('sparkle', { volume: 0.4 }); });
    this.poke('fir', FIR_X, b - 380, 300, 480, (x, y) => { audio.play('jingle', { volume: 0.4 }); audio.play('sparkle', { volume: 0.4 }); flurry(this, x, y, [0xffd070, 0xffffff, 0xff9a70], 20, 1300, 190); });
    this.dog = addDog(this, F, b + 78, 0.74, 70); this.poke('dog', 760, b + 20, 1, 1, () => this.dogRun()); this.time.addEvent({ delay: 17000, loop: true, callback: () => { if (!this.opening) this.dogRun(); } });
    this.time.addEvent({ delay: 6500, loop: true, callback: () => { if (F.awake && this.live.fireworks.shells.length) this.shell(); } });
    this.time.addEvent({ delay: 9000, loop: true, callback: () => { if (!F.awake) return; const r = Math.random(); if (r < 0.4) this.moroz.wave(); else if (r < 0.75) this.sneg.wave(); else { this.moroz.talk(1600); } } });
  }
  private shade(c: Phaser.GameObjects.Container, k: number): void { const col = mix(this.F.P.asleep, mix(this.F.P.sprite, 0xffffff, 0.75), Math.max(k, 0.22)); const w = (o: Phaser.GameObjects.GameObject) => { if (o instanceof Phaser.GameObjects.Container) o.list.forEach(w); else if (o instanceof Phaser.GameObjects.Image && o.texture.key.startsWith('fair.')) o.setTint(col); }; w(c); }
  private stoolTex(): string { const [cv, c] = canvas(70, 40), P = this.F.P; c.fillStyle = rgba(P.woodDeep); c.fillRect(12, 12, 8, 27); c.fillRect(50, 12, 8, 27); c.fillRect(14, 24, 42, 5); c.fillStyle = rgba(P.red); c.beginPath(); c.roundRect(4, 4, 62, 11, 5); c.fill(); c.fillStyle = rgba(P.gold); c.fillRect(8, 11, 54, 2); return this.F.texture('stool', cv); }
  private bell(x: number, y: number): void {
    const P = this.F.P, [cv, c] = canvas(60, 80); c.strokeStyle = rgba(P.iron); c.lineWidth = 4; c.beginPath(); c.moveTo(30, 0); c.lineTo(30, 18); c.stroke(); const g = c.createLinearGradient(8, 0, 52, 0); g.addColorStop(0, '#8a4a18'); g.addColorStop(0.55, '#ffd878'); g.addColorStop(0.75, '#fff6c8'); g.addColorStop(1, '#c07a28'); c.fillStyle = g; c.beginPath(); c.moveTo(20, 18); c.quadraticCurveTo(30, 10, 40, 18); c.quadraticCurveTo(44, 46, 55, 58); c.lineTo(5, 58); c.quadraticCurveTo(16, 46, 20, 18); c.fill(); c.fillStyle = '#8a4a18'; c.fillRect(6, 52, 48, 3); c.beginPath(); c.arc(30, 64, 6, 0, 7); c.fill();
    const im = this.add.image(x + 30, y, this.F.texture('bell', cv)).setOrigin(0.5, 0).setScale(0.8).setDepth(29); this.F.tinted(im); this.poke('bell', x + 30, y + 30, 92, 100, () => { audio.play('bell', { volume: 0.7 }); this.tweens.killTweensOf(im); im.setAngle(0); this.tweens.chain({ targets: im, tweens: [22, -18, 13, -8, 4, 0].map((a) => ({ angle: a, duration: 190, ease: 'Sine.easeInOut' })) }); flurry(this, x + 30, y + 40, [0xffe6a0, 0xffc050], 9); });
  }
  private note(x: number, y: number): void { const n = this.add.text(x, y, Math.random() < 0.5 ? '♪' : '♫', { fontSize: '34px', color: '#ffe2a0', fontStyle: 'bold' }).setOrigin(0.5).setDepth(300); this.tweens.add({ targets: n, x: x + 40 * (Math.random() - 0.5), y: y - 150, alpha: 0, angle: 20, duration: 2300, ease: 'Sine.easeOut', onComplete: () => n.destroy() }); }
  private treat(kind: 'bublik' | 'cup', x: number, y: number): void {
    const key = `fair.lobby.treat.${kind}`; if (!this.textures.exists(key)) { const [cv, c] = canvas(56, 56); if (kind === 'bublik') { c.lineWidth = 17; c.strokeStyle = '#8a4a1c'; c.beginPath(); c.arc(28, 28, 17, 0, 7); c.stroke(); c.lineWidth = 12; c.strokeStyle = '#e09a48'; c.beginPath(); c.arc(27, 27, 17, 0, 7); c.stroke(); c.fillStyle = '#ffeec0'; for (let i = 0; i < 12; i++) c.fillRect(26 + Math.cos(i * 0.52) * 17, 26 + Math.sin(i * 0.52) * 17, 3, 3); } else { c.fillStyle = '#fff1dc'; c.beginPath(); c.roundRect(10, 14, 32, 30, [3, 3, 14, 14]); c.fill(); c.strokeStyle = '#fff1dc'; c.lineWidth = 5; c.beginPath(); c.arc(43, 26, 8, -1.5, 1.6); c.stroke(); paintPryanik(c, 26, 28, 9, 1); } this.F.texture(`treat.${kind}`, cv); }
    const im = this.add.image(x, y, key).setDepth(200), k = this.kid, sx = x, sy = y, st = { t: 0 }; audio.play('pop', { volume: 0.4 }); this.tweens.add({ targets: st, t: 1, duration: 720, ease: 'Sine.easeInOut', onUpdate: () => { const e = st.t; im.setPosition(sx + (k.x + 34 - sx) * e, sy + (k.y - 90 - sy) * e - Math.sin(e * Math.PI) * 150).setAngle(e * 360); }, onComplete: () => { k.cheer(); flurry(this, im.x, im.y, [0xffe2a0, 0xffffff], 10); this.tweens.add({ targets: im, alpha: 0, scale: 0.4, delay: 500, duration: 250, onComplete: () => im.destroy() }); } });
  }
  private dogRun(): void { if (this.dog.busy) return; const c = this.cameras.main.scrollX, L = Math.random() < 0.5; this.dog.run(L ? c - 90 : c + W + 90, L ? c + W + 90 : c - 90, undefined); this.time.delayedCall(700, () => this.say(this.dog.image.x, this.dog.image.y - 70, 'dog')); audio.play('snowstep', { volume: 0.3, pitch: 1.4 }); }
  private snowTrail(): void { for (let i = 0; i < 9; i++) this.time.delayedCall(i * 90, () => flurry(this, 1800 - i * 34, this.base - 50 - Math.sin(i * 0.5) * 60, [0xffffff, 0xaedcff, 0xd8ecff], 6, 300, 70)); audio.play('sparkle', { volume: 0.5, pitch: 1.3 }); }
  private shell(): void {
    const L = this.live.fireworks.shells, s = L.length ? L[Math.floor(Math.random() * L.length)] : { k: 'peony' as const, c: [0xffc850, 0xff7a4a] }, f = 0.3, c = this.cameras.main.scrollX, x = 110 + Math.random() * 500 + c * f, y = H * (0.17 + Math.random() * 0.13), m = mortarAt(SPOT_X.fireworks, this.base, 1, 1), sx = Phaser.Math.Clamp(m.x - c, 40, W - 40) + c * f; burstShell(this, this.F, s, x, y, { factor: f, r: 118, from: { x: sx, y: this.F.ground - 60 } });
  }
  /** one voice at a time; the dog does not interrupt anybody */
  private bubble?: Phaser.GameObjects.Container;
  private say(x: number, y: number, key: string, ms = 1900): void { if (this.bubble?.active) { if (key === 'dog') return; this.tweens.killTweensOf(this.bubble); this.bubble.destroy(); } const c = this.cameras.main.scrollX; this.bubble = say(this, this.F.P, x, y, tt(key), ms, 1400, [c, c + W]); }

  // ───────────── touch ─────────────
  /** something that answers a finger. `soft` pokes also let the kid's walk go on */
  private poke(name: string, x: number, y: number, w: number, h: number, f: (x: number, y: number) => void, own = true): void { const z = this.add.zone(x, y, w, h).setDepth(own ? 62 : 58).setInteractive({ useHandCursor: true }); z.on('pointerup', (p: Phaser.Input.Pointer) => { if (p.getDistance() < 22 && !this.opening && !this.leaving && !(this.walking && this.go)) { this.poked = name; f(p.worldX, p.worldY); } }); this.pokes[name] = { x, y }; if (name === 'dog') z.disableInteractive(); }
  private poked = '';
  private pokeOn(name: string, im: Phaser.GameObjects.Image, f: () => void): void { im.setInteractive({ useHandCursor: true }).on('pointerup', (p: Phaser.Input.Pointer) => { if (p.getDistance() < 22 && !this.opening && !(this.walking && this.go)) f(); }); const q = this.pokes; Object.defineProperty(q, name, { enumerable: true, get: () => ({ x: im.x, y: im.y - 100 }) }); }

  private buildKid(spots: Spot[]): void {
    const at = spots.find((s) => s.id === this.startAt), x = at ? this.standAt(at.x) : FIR_X - 215, s = Phaser.Math.Clamp(H / 1561, 0.8, 1.05) * 0.56; this.kid = createKid(this, x, this.pathY(x), { scale: s }); this.kid.setDepth(100); this.lamp = lightKid(this, { ...this.F.P, sprite: mix(this.F.P.sprite, 0xffe8d0, 0.5) }, this.kid);
    const parts: [Phaser.GameObjects.Image, number][] = [], walk = (g: Phaser.GameObjects.GameObject) => { if (g instanceof Phaser.GameObjects.Container) g.list.forEach(walk); else if (g instanceof Phaser.GameObjects.Image) parts.push([g, g.tintTopLeft]); }; walk(this.kid); const A = this.F.P.asleep, mul = (a: number, m: number) => { let o = 0; for (const q of [16, 8, 0]) o |= Math.round((((a >> q) & 255) * ((m >> q) & 255)) / 255) << q; return o; };
    this.F.onLight(x, H * 0.7, (k) => { const m = mix(mix(A, 0xffffff, 0.25), 0xffffff, k); parts.forEach(([g, c]) => g.setTint(mul(c, m))); });
    this.kid.lookAt(x + 100); this.cameras.main.scrollX = at ? this.scrollFor(x) : FIR_X - W / 2;
  }
  private standAt(x: number): number { return x === SPOT_X.moroz ? MOROZ_STAND : Math.max(80, x - STAND); }
  private buildLabels(spots: Spot[]): void {
    const F = this.F, ly = H * 0.805 + 96; let lastR = -999;
    spots.forEach((sp, i) => {
      const { id, def, x, y } = sp, done = def ? store.isDoneToday(id) : false, lab = lacquerLabel(this, F.P, x, ly, def ? t(`${id}.title`) : tt(id), { size: 28 }).setDepth(901); if (x - lab.w / 2 < lastR + 8) lab.y += 62; lastR = x + lab.w / 2; const LY = lab.y; let top = y - (TOP[id] ?? 150) - 8; if (id === 'moroz' || id === 'carousel') top = Math.max(top, 250);
      if (def && done) { const b = doneBadge(this, def, W / 2, top, i * 200); b.x = x; b.setDepth(900); this.ui.push(b); }
      else { const g = this.add.image(0, 0, 'glow').setTint(0xffc860).setBlendMode(Phaser.BlendModes.ADD).setScale(0.9), s1 = this.add.image(0, 0, 'spark').setTint(0xffe9b0).setScale(1.5), d = this.add.image(0, 0, 'dot').setScale(0.4), m = this.add.container(x, top, [g, s1, d]).setDepth(900).setBlendMode(Phaser.BlendModes.NORMAL); this.tweens.add({ targets: m, y: top - 14, duration: 1500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: i * 230 }); this.tweens.add({ targets: [g, s1], scale: '*=1.3', duration: 1100, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: i * 230 }); this.ui.push(m); }
      this.ui.push(lab);
      const act = () => { if (this.leaving || this.opening) return; if (this.walking && this.go) return; this.tweens.add({ targets: lab, scale: 1.08, duration: 110, yoyo: true }); audio.play('tap'); if (id === 'carousel') this.carousel?.boost(); if (def) this.walkTo(this.standAt(x), () => this.enter(id)); else { this.walkTo(this.standAt(x)); this.say(x, LY - 40, 'soon'); } };
      const w = ({ glass: 400, carousel: 480, fireworks: 380, moroz: 300, puppets: 240, organ: 260 } as Record<string, number>)[id] ?? 240, h = Math.min(330, TOP[id] ?? 200);
      for (const z of [this.add.zone(x, y - h / 2 + 10, w, h).setDepth(40), this.add.zone(x, LY, Math.max(lab.w, 150), 92).setDepth(902)]) z.setInteractive({ useHandCursor: true }).setData('choreId', id).on('pointerup', (p: Phaser.Input.Pointer) => { if (p.getDistance() < 22) act(); });
    });
  }
  private enter(id: string): void { if (this.leaving) return; this.leaving = true; this.kid.cheer(); this.time.delayedCall(280, () => fadeTo(this, choreKey(id))); }
  private buildUi(): void {
    const rows = uiRows(this.game), back = pill(this, rows.left + 46, rows.top + 38, '', () => this.exitToHub(), { icon: '←', width: 92 }).setScrollFactor(0), star = pill(this, rows.right - 80, rows.top + 38, String(store.get().stars), undefined, { icon: '★', width: 160 }).setScrollFactor(0); this.events.once('shutdown', store.onChange((s) => star.setLabel(String(s.stars))));
    const head = title(this, W / 2, rows.top + 36, tt('title'), 58).setDepth(2000).setScrollFactor(0); this.hint = lacquerLabel(this, this.F.P, W / 2, rows.bottom - 20, tt('hint'), { size: 24, quiet: true }).setDepth(2000).setScrollFactor(0).setAlpha(0); this.ui.push(star, head, back); if (this.startAt) this.showHint(600);
  }
  private hint!: Phaser.GameObjects.Container;
  private showHint(delay: number): void { this.tweens.add({ targets: this.hint, alpha: 1, duration: 600, delay, hold: 3600, yoyo: true }); }

  /** Arriving: the theatre of the lights. */
  private arrive(short: boolean, none = false): void {
    if (none) { this.showHint(500); return; }
    const F = this.F, cam = this.cameras.main, fir = F.fir!, b = this.base; this.opening = true; F.sleep(); this.ui.forEach((u) => (u as unknown as Phaser.GameObjects.Image).setAlpha(0)); const hit = short ? 260 : 1150, run = short ? 1250 : 2350;
    cam.setZoom(short ? 1.05 : 1.13); this.zoomed = this.tweens.add({ targets: cam, zoom: 1, duration: hit + run, ease: 'Sine.easeInOut' });
    const firTop = fir.star.y, when = (x: number, y: number): number => (Math.abs(x - FIR_X) < 2 && y < F.ground + 20 ? (y < firTop + 6 ? 0.98 : 0.34 + 0.56 * Phaser.Math.Clamp((F.ground - y) / (F.ground - firTop), 0, 1)) : Math.min(0.62, Math.abs(x - 1690) / 900 + (y < F.ground ? 0.12 : 0) + (y < H * 0.45 ? 0.2 : 0)));
    const timers: Phaser.Time.TimerEvent[] = [], at = (ms: number, f: () => void) => timers.push(this.time.delayedCall(ms, f));
    const finale = () => { // the star has caught
      if (!this.opening) return; this.opening = false; this.input.off('pointerup', skip); const sx = fir.x, sy = fir.star.y; for (const [z, d, a] of [[1100, 900, 0.75], [1900, 1500, 0.4]]) { const r = this.add.image(sx, sy, LOOK_TEX.bloom).setScrollFactor(fir.factor, 1).setTint(0xffdc90).setBlendMode(Phaser.BlendModes.ADD).setDepth(1300).setDisplaySize(80, 80).setAlpha(a); this.tweens.add({ targets: r, displayWidth: z, displayHeight: z, alpha: 0, duration: d, ease: 'Cubic.easeOut', onComplete: () => r.destroy() }); }
      const wx = sx + cam.scrollX * (1 - fir.factor); flurry(this, wx, sy, [0xffe6a0, 0xffffff, 0xffc050], quality.level === 2 ? 18 : 40, 1300, 330); audio.play('bell', { volume: 0.5 }); audio.play('magic', { volume: 0.7 }); this.folk.forEach((f, i) => this.time.delayedCall(i * 40, () => f.hop())); this.sneg.joy(); this.moroz.joy(); this.kid.cheer(); this.tweens.add({ targets: this.ui, alpha: 1, duration: 700, delay: 250 }); this.showHint(900);
      if (!short) { this.time.delayedCall(350, () => this.shell()); this.time.delayedCall(800, () => this.shell()); }
    };
    if (!short) at(420, () => this.say(1700, b - 236, 'wake', 1700)); at(Math.max(0, hit - 570), () => { this.moroz.strike(() => { this.frost.run(); const c = this.moroz.crystal(); flurry(this, c.x, c.y, [0xbfe8ff, 0xffffff, 0xffe6a0], 26, 1300, 220); }); if (!short) this.moroz.talk(900); });
    at(hit, () => { F.wake(run, when, finale); const n = short ? 6 : 11, scale = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24]; for (let i = 0; i < n; i++) at((i / n) * run * 0.92, () => audio.play('chime', { volume: 0.22 + i * 0.015, pitch: 0.7 * Math.pow(2, scale[i] / 12) })); });
    // sparks climb round the tree just ahead of the light
    const st = { t: 0 }, e = this.add.particles(0, 0, 'spark', { lifespan: 900, speed: { min: 8, max: 46 }, scale: { start: 0.75, end: 0 }, tint: [0xffe6a0, 0xffffff, 0xffb850], gravityY: 40, blendMode: 'ADD', emitting: false }).setDepth(-690).setScrollFactor(fir.factor, 1); at(hit + run * 0.34, () => { this.tweens.add({ targets: st, t: 1, duration: run * 0.62, onUpdate: () => { const u = st.t, R = fir.h * 0.27 * (1 - u * 0.94); for (const o of [0, Math.PI]) e.emitParticleAt(fir.x + Math.cos(u * 21 + o) * R, fir.base - fir.h * (0.06 + 0.92 * u) + Math.sin(u * 21 + o) * R * 0.2, 2); }, onComplete: () => this.time.delayedCall(1000, () => e.destroy()) }); });
    const skip = () => { if (!this.opening) return; timers.forEach((q) => q.remove()); this.zoomed?.stop(); this.tweens.add({ targets: cam, zoom: 1, duration: 260 }); if (F.awake) finale(); else { F.wake(240, when, finale); } };
    this.time.delayedCall(120, () => { if (this.opening) this.input.on('pointerup', skip); }); this.events.once('shutdown', () => this.input?.off('pointerup', skip)); this.skipOpening = skip;
  }
  private skipOpening?: () => void;

  /** the kid walks at the left of the picture, except at the terem, where the hosts stand on that side */
  private scrollFor(x: number): number { return Phaser.Math.Clamp(x - W * (0.26 + 0.42 * Phaser.Math.Clamp(1.5 - Math.abs(x - MOROZ_STAND) / 90, 0, 1)), 0, WORLD - W); }
  /** drag = look around, tap on snow = walk */
  private wireTouch(): void {
    const cam = this.cameras.main; let sx = 0, vx = 0; this.input.on('pointerdown', () => { sx = cam.scrollX; vx = 0; });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => { if (!p.isDown || this.opening || p.getDistance() < 14 || (this.walking && this.go)) return; cam.scrollX = Phaser.Math.Clamp(sx - (p.x - p.downX), 0, WORLD - W); vx = p.x - p.prevPosition.x; });
    this.input.on('pointerup', (p: Phaser.Input.Pointer, over: unknown[]) => {
      if (this.leaving || this.opening) return; if (p.getDistance() >= 22) { this.camTo = Phaser.Math.Clamp(cam.scrollX - vx * 9, 0, WORLD - W); return; } if (this.walking && this.go && this.goAt === this.time.now) return;
      if (this.walking && this.go) { const g = this.go; this.go = undefined; this.tweens.killTweensOf(this.kid); g(); return; } if (over.length) return;
      if (p.y > this.F.ground) this.walkTo(p.x + cam.scrollX); else if (p.y > 170) flurry(this, p.worldX, p.y, [0xffe2a0, 0xffffff], 6, 1300, 70);
    });
  }
  private walkTo(x: number, then?: () => void): void {
    x = Phaser.Math.Clamp(x, 70, WORLD - 90); const d = Math.abs(x - this.kid.x); this.go = then; this.goAt = this.time.now; this.walking = true; this.lamp.sync(x < this.kid.x ? -1 : 1); if (d > 20) audio.play('snowstep', { volume: 0.2 }); this.tweens.killTweensOf(this.kid);
    this.kid.walkTo(x, () => { this.walking = false; const g = this.go; this.go = undefined; g?.(); }, Math.max(240, d / 2.6));
  }
  private tick(dt: number): void {
    const cam = this.cameras.main, k = this.kid, x0 = (k.getData('px') as number) ?? k.x; k.y = this.pathY(k.x); this.lamp.sync();
    if (this.walking) { cam.scrollX += (this.scrollFor(k.x) - cam.scrollX) * Math.min(1, dt * 3.6); if (Math.floor(k.x / 62) !== Math.floor(x0 / 62)) audio.play('snowstep', { volume: 0.1, pitch: 1.1 }); } else if (this.camTo !== null) { cam.scrollX += (this.camTo - cam.scrollX) * Math.min(1, dt * 5); if (Math.abs(this.camTo - cam.scrollX) < 0.5) this.camTo = null; }
    k.setData('px', k.x); const n = Math.abs(cam.scrollX + W / 2 - this.organX) < (this.nearOrgan ? 330 : 230); if (n !== this.nearOrgan && !this.opening) { this.nearOrgan = n; audio.playMusic(n ? 'fair.organ' : 'fair'); }
  }
  private expose(spots: Spot[]): void {
    const self = this, cam = this.cameras.main, world = Object.fromEntries(spots.map((s) => [s.id, { x: s.x, y: H * 0.805 + 96 }])); (window as unknown as { __fair?: unknown }).__fair = {
      ready: true, spots: spots.map((s) => s.id), world, H, living: this.live, get pos() { return Object.fromEntries(Object.entries(world).map(([k, p]) => [k, { x: p.x - cam.scrollX, y: p.y }])); }, get pokes() { return Object.fromEntries(Object.entries(self.pokes).map(([k, p]) => [k, { x: p.x - cam.scrollX, y: p.y }])); },
      get walking() { return self.walking; }, get at() { return cam.scrollX; }, get poked() { return self.poked; }, get awake() { return self.F.awake && !self.opening; }, skip: () => this.skipOpening?.(), dog: () => this.dogRun(), shell: () => this.shell(),
      show: (id: string | number) => { const x = typeof id === 'number' ? id : this.standAt(world[id].x); this.tweens.killTweensOf(this.kid); this.walking = false; this.go = undefined; this.kid.setPosition(x, this.pathY(x)); this.camTo = null; cam.scrollX = this.scrollFor(x); },
    };
  }
}

