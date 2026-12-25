import Phaser from 'phaser';
import { quality } from '../../core/quality';
import { LOOK_TEX } from '../../core/look';
import { H, W } from '../../core/style';
import { addFolk } from '../../fair/live';
import type { PersonLook } from '../../fair/people';
import { addIbex, bakeM, canvas, CLIMBERS, cloudCols, Guide, iceCols, icicles, LAMP_AT, paintCairn, paintGift, paintMast, paintPathLamp, paintPennants, paintRefuge, paintScope, paintTinyHut, rnd, settle, stoneCols, type Ctx, type Folk, type Mountain } from '../../mountain';
import { warmLight } from '../../forest/paint';
import { paintFir } from '../../fair/fir';
import { bakeSheep, paintBeacon, paintPole, paintValley } from './art';
import { DECK, FIRS, HUTS, LAMPS, PADS, ring, ROCKS, WARM, WH, WW } from './data';

/** Everything that stands in the ring of mountains: carved once, then only shifted so that the nearest copy is on the screen. */
const CELL = 120, TILE = 480, ADD = Phaser.BlendModes.ADD;
/** the kit's paintPeakFir grows a new fir on every call (~70 ms); a fir standing across several tiles was grown again for each. Same picture, grown once. */
const peakFir = (firs: Map<number, ReturnType<typeof paintFir>>, c: Ctx, P: Mountain['P'], x: number, y: number, s: number): void => { const k = s; let f = firs.get(k); if (!f) firs.set(k, (f = paintFir(P, { h: 286 * s, seed: 9, dress: 0.55, snow: 1.25, slots: 0 }))); c.drawImage(f.img, x - f.cx, y - f.base); settle(c, P, x, y + 2, 130 * s); };
type Thing = Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Transform & Phaser.GameObjects.Components.Visible;
export const BD = { valley: -700, deckBack: -600, rock: -500, lit: -499, things: 0, balloon: 100, deckFront: 300, fog: 320 } as const;
export class World {
  private firs = new Map<number, ReturnType<typeof paintFir>>();
  readonly mini: HTMLCanvasElement; private things: { o: Thing; x: number; w: number }[] = []; private tiles: { a: Phaser.GameObjects.Image; b: Phaser.GameObjects.Image; x: number; y: number; w: number; h: number }[] = []; private cells = new Map<string, [string, string]>(); private pool: Phaser.GameObjects.Image[] = [];
  /** where the balloon is: the near cloud banks thin out around it so it never vanishes inside */
  see: { x: number; y: number } | null = null;
  readonly folk: (Folk & { bx: number })[] = []; readonly lampGlow: { im: Phaser.GameObjects.Image; on: number }[] = []; private hutGlow: Phaser.GameObjects.Image[] = []; private panes: Phaser.GameObjects.Image[][] = []; private valley: Phaser.GameObjects.Image[] = []; private sea: Phaser.GameObjects.Image[] = []; private deck: { im: Phaser.GameObjects.Image; x: number; y: number; v: number; front: boolean; a: number }[] = []; private under!: Phaser.GameObjects.Image; private frame = 0; steam!: Phaser.GameObjects.Particles.ParticleEmitter; private cold!: Phaser.GameObjects.Particles.ParticleEmitter; readonly k: number;
  constructor(private s: Phaser.Scene, private M: Mountain, private huts: number[], private lamps: number[]) {
    this.k = quality.level === 2 ? 0.5 : 0.75; const [mv, mc] = canvas(1440, (1440 * WH) / WW); this.mini = mv; const P = M.P, g = new Guide(WW, WH), r = rnd(5);
    M.job(() => { for (const q of ROCKS) { g.rock(q.p); for (let i = 0; i < q.p.length - 4; i += 2) if (r() < 0.4) g.bulge((q.p[i] + q.p[0]) / 2 + 160, q.p[i + 1] + 90, 110, 190, 0.45); } for (const p of PADS) g.snow([p.x0 - 14, p.y, p.x1 + 12, p.y - 1, p.x1 - 6, p.y + 34, p.x0 + 14, p.y + 38]); for (const q of LAMPS) g.snow([q.x - 34, q.y + 26, q.x - 14, q.y + 5, q.x + 14, q.y + 5, q.x + 36, q.y + 28, q.x + 20, q.y + 60, q.x - 20, q.y + 56]); for (const f of FIRS) g.shelf([f.x - 60, f.y + 14, f.x + 46, f.y + 12], 24); g.done(); });
    for (const fs of new Set([...FIRS.map((f) => f.s), 0.42])) M.job(() => { if (!this.firs.has(fs)) this.firs.set(fs, paintFir(P, { h: 286 * fs, seed: 9, dress: 0.55, snow: 1.25, slots: 0 })); });
    ROCKS.forEach((q, qi) => this.rock(q.p, !!q.ice, qi, g, mc)); this.backdrop(P, mc); M.job(() => { this.live(); this.firs.clear(); });
  }
  private rock(p: number[], ice: boolean, qi: number, g: Guide, mc: Ctx): void {
    const M = this.M, P = M.P, k = this.k; let x0 = 1e9, x1 = 0, y0 = 1e9; for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); } const X0 = Math.floor((x0 - 60) / CELL) * CELL, Y0 = Math.floor((y0 - 190) / CELL) * CELL, Y1 = qi ? 3720 : WH, m = WW / 1440;
    for (let y = Y0; y < Y1; y += TILE) for (let x = X0; x < x1 + 60; x += TILE) {
      const w = Math.min(TILE, Math.ceil((x1 + 60 - x) / CELL) * CELL), h = Math.min(TILE, Math.ceil((Y1 - y) / CELL) * CELL); let cv: HTMLCanvasElement, c: Ctx;
      M.job(() => { [cv, c] = canvas(w * k, h * k); M.chisel.paint(c, 'stone', 0, 0, w * k, h * k, { seed: 7 + qi, guide: g, org: [x, y], a: 0.5, b: ice ? 0.85 : 0, cols: ice ? iceCols(P) : stoneCols(P), k }); });
      M.job(() => { c.save(); c.scale(k, k); c.translate(-x, -y); c.lineCap = c.lineJoin = 'round'; this.fixtures(c, x, y, w, h); for (const q of PADS) if (q.y > y - 200 && q.y < y + h + 200 && q.x1 > x - 100 && q.x0 < x + w + 100) { if (q.hut !== undefined) warmLight(c, { x: q.hx, y: q.y - 30, r: 210, power: 0.5 * P.warmth }, 0.6); else warmLight(c, { x: 840, y: q.y - 60, r: 190, power: 0.6 * P.warmth }, 0.62); } c.restore(); mc.drawImage(cv, x / m, y / m, w / m, h / m); });
      M.job(() => { const key = M.texture(`t${qi}.${x}.${y}`, cv), t = this.s.textures.get(key), mk = (d: number) => this.s.add.image(x, y, key, '__BASE').setOrigin(0).setScale(1 / k).setDepth(d).setVisible(false); for (let j = 0; j < h / CELL; j++) for (let i = 0; i < w / CELL; i++) { t.add(`${i}_${j}`, 0, i * CELL * k, j * CELL * k, CELL * k, CELL * k); this.cells.set(`${x / CELL + i},${y / CELL + j}`, [key, `${i}_${j}`]); } this.tiles.push({ a: mk(BD.rock), b: mk(BD.lit).setBlendMode(ADD), x, y, w, h }); cv = null as never; });
    }
  }
  private fixtures(c: Ctx, x: number, y: number, w: number, h: number): void {
    const P = this.M.P, on = (X: number, Y: number, r = 260) => X > x - r && X < x + w + r && Y > y - 20 && Y < y + h + 330;
    HUTS.forEach((q, i) => {
      const p = q.pad, X = p.hx, Y = p.y + 5, lit = this.huts[i] > 0; if (!on(X, Y, 420)) return; const flag = i === 3 ? p.x1 - 26 : p.x0 + 26;
      if (q.id === 'tea') { paintRefuge(c, P, X - 8, Y, 0.42, { guests: lit ? 0.6 : 0.2 }); paintPathLamp(c, P, 1095, Y, 0.8); }
      else if (q.id === 'meteo') { paintTinyHut(c, P, X, Y, 2.7, lit); paintMast(c, P, 2310, Y, 0.62); }
      else if (q.id === 'tuba') { paintTinyHut(c, P, X, Y, 2.5, lit); paintCairn(c, P, 3400, Y, 0.6); }
      else if (q.id === 'goat') { paintTinyHut(c, P, X, Y, 2.8, lit); this.hay(c, 4560, Y); }
      else if (q.id === 'stars') { paintTinyHut(c, P, X, Y, 2.9, lit); paintScope(c, P, 5190, Y, 0.72); }
      else if (q.id === 'twins') { paintTinyHut(c, P, X, Y, 3, lit); paintPennants(c, P, 5930, Y - 116, 6120, Y - 92, 26, 11); }
      else if (q.id === 'radio') { paintTinyHut(c, P, X - 20, Y, 2.6, lit); paintMast(c, P, 412, Y, 0.92); }
      else { paintTinyHut(c, P, X, Y, 2.4, lit); peakFir(this.firs, c, P, 7140, Y, 0.42); }
      if (lit) for (let j = 0; j < Math.min(3, this.huts[i]); j++) paintGift(c, P, X + (j - 1) * 21 + (i === 3 ? 74 : -78), Y + 3, 17, 15 + j * 3, P.bulbs[(i + j) % P.bulbs.length], P.goldLit); if (q.id !== 'twins') paintPole(c, P, flag, Y);
    });
    if (on(690, 3950, 300)) { paintPole(c, P, 526, 3955); paintPathLamp(c, P, 826, 3956, 1); paintGift(c, P, 778, 3957, 30, 26, P.red, P.cream); paintGift(c, P, 804, 3959, 20, 30, 0x4a5ac0, P.goldLit); }
    for (const f of FIRS) if (on(f.x, f.y)) { peakFir(this.firs, c, P, f.x, f.y + 6, f.s); settle(c, P, f.x, f.y + 6, 90); }
    for (const q of LAMPS) if (on(q.x, q.y)) paintBeacon(c, P, q.x, q.y + 12, 1);
    const r = rnd(Math.round(x + y)); for (const p of PADS) if (p.y > y - 60 && p.y < y + h && p.x1 > x && p.x0 < x + w) icicles(c, r, P, [[p.x0 + 8, p.y + 34], [(p.x0 + p.x1) / 2, p.y + 38], [p.x1 - 30, p.y + 32]], 34, 15);
  }
  private hay(c: Ctx, x: number, y: number): void { c.fillStyle = '#b8863c'; c.beginPath(); c.ellipse(x, y - 16, 34, 34, 0, Math.PI, 0); c.fill(); c.fillRect(x - 34, y - 17, 68, 18); c.strokeStyle = 'rgba(255,220,130,0.6)'; c.lineWidth = 2; for (let i = 0; i < 16; i++) { c.beginPath(); c.moveTo(x - 30 + i * 4, y); c.lineTo(x - 24 + i * 3.2, y - 38 + Math.abs(i - 8) * 2.6); c.stroke(); } settle(c, this.M.P, x, y - 44, 44); }
  private backdrop(P: Mountain['P'], mc: Ctx): void {
    const M = this.M, s = this.s; void mc;
    M.job(() => { const K = 0.5, w = 1080, h = 1150, X = 160 * K, [wide, q] = canvas(w * K + X, h * K), [cv, c] = canvas(w * K, h * K), [st, z] = canvas(X, h * K); M.chisel.paint(q, 'sea', 0, 0, w * K + X, h * K, { seed: 14.5, a: 0.36, b: 0, k: K, cols: [P.cloudShade, P.cloud, P.cloudLit, P.farShade, P.farLit, P.haze, P.sky[3], 0xffb050] }); c.drawImage(wide, 0, 0); z.drawImage(wide, -w * K, 0); z.globalCompositeOperation = 'destination-in'; const g = z.createLinearGradient(0, 0, X, 0); g.addColorStop(0, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)'); z.fillStyle = g; z.fillRect(0, 0, X, h * K); c.globalCompositeOperation = 'destination-out'; c.fillStyle = g; c.fillRect(0, 0, X, h * K); c.globalCompositeOperation = 'lighter'; c.drawImage(st, 0, 0); /* the right edge flows into the left */ const key = M.texture('sea', cv); for (let i = 0; i < 3; i++) this.sea.push(s.add.image(0, 0, key).setOrigin(0).setScale(1 / K * 1.004, 1 / K).setScrollFactor(0).setDepth(-900)); this.under = s.add.image(0, 0, 'px').setOrigin(0).setDisplaySize(W, H * 2).setTint(P.cloudShade).setScrollFactor(0).setDepth(-900); });
    M.job(() => { const [cv, c] = canvas(810, 420); c.scale(0.75, 0.75); c.lineCap = c.lineJoin = 'round'; paintValley(c, P, 1080, 560); const key = M.texture('valley', cv); for (let i = 0; i < 3; i++) this.valley.push(s.add.image(0, WH - 540, key).setOrigin(0).setScale(1 / 0.75 * 1.003, 1 / 0.75).setDepth(BD.valley + 1)); });
    M.job(() => { const [cv, c] = canvas(4, 512), g = c.createLinearGradient(0, 0, 0, 512), a = Phaser.Display.Color.IntegerToRGB(P.cloudShade), f = (q: number) => `rgba(${a.r},${a.g},${a.b},${q})`; g.addColorStop(0, f(0)); g.addColorStop(0.28, f(1)); g.addColorStop(0.7, `rgb(${Math.round(a.r * 0.8 + 20)},${Math.round(a.g * 0.8 + 24)},${Math.round(a.b * 0.82 + 30)})`); g.addColorStop(1, f(1)); c.fillStyle = g; c.fillRect(0, 0, 4, 512); s.add.image(0, DECK - 60, M.texture('gloom', cv)).setOrigin(0).setScrollFactor(0, 1).setDisplaySize(W, WH - DECK + 200).setDepth(BD.valley); });
    for (let i = 0; i < 3; i++) M.job(() => { const K = 0.5, w = 900, h = 330, [cv, c] = canvas(w * K, h * K); M.chisel.paint(c, 'cloud', 0, 0, w * K, h * K, { seed: 11 + i * 5, org: [i * 911, i * 377], cols: cloudCols(P), a: 0.3, b: 0.42, c: 0.9, k: K }); M.texture('bank' + i, cv); });
    M.job(() => { const r = rnd(12); for (let i = 0; i < 22; i++) { const front = i % 2 > 0, x = (i / 22) * WW + r() * 120, y = (front ? DECK + 95 : DECK + 10) + r() * 70, im = s.add.image(x, y, M.key('bank' + (i % 3))).setScale(2 * (front ? 1.45 : 1.2)).setFlipX(r() < 0.5).setDepth(front ? BD.deckFront + i : BD.deckBack + i); this.deck.push({ im, x, y, v: (r() - 0.5) * 14, front, a: 1 }); } });
  }
  /** what moves or glows */
  private live(): void {
    const s = this.s, M = this.M, P = M.P, near = P.phase === 'night' ? 0xe4e8fa : 0xf6f4ff, dry = Object.create(M, { sky: { value: null } }) as Mountain, fair = { ...M.fair, tinted: (im: Phaser.GameObjects.Image) => { im.setTint(near); } } as Mountain['fair'], addClimber = (sc: Phaser.Scene, _m: Mountain, look: PersonLook, x: number, y: number, z: number, d: number) => addFolk(sc, fair, look, x, y, z, { depth: d });
    HUTS.forEach((h, i) => { const f = addClimber(s, M, h.look, h.pad.fx, h.pad.y + 4, 0.37, BD.things + 20) as Folk & { bx: number }; f.bx = h.pad.fx; this.folk.push(f); this.add(f, f.bx); if (h.id === 'twins') { const g = addClimber(s, M, { ...h.look, coat: 0x2f7a5a, hat: 'ushanka', hatCol: 0x6a4a38, skirt: false, seed: 216 }, h.pad.fx + 44, h.pad.y + 5, 0.37, 21); this.add(g, h.pad.fx + 44); }
      const g = s.add.image(h.pad.hx, h.pad.y - 34, LOOK_TEX.bloom).setTint(0xffa24a).setBlendMode(ADD).setDisplaySize(300, 300).setDepth(22).setAlpha(this.huts[i] ? 0.42 : 0.12); this.hutGlow.push(g); this.add(g, h.pad.hx); const z = [0, 2.7, 2.5, 2.8, 2.9, 3, 2.6, 2.4][i], hx = h.pad.hx - (h.id === 'radio' ? 20 : 0), w = z && !this.huts[i] ? [-10, 4].map((q) => { const o = s.add.image(hx + (q + 3.5) * z, h.pad.y + 5 - 9 * z, 'px').setTint(0xffdc84).setDisplaySize(7 * z, 8 * z).setDepth(21.5).setAlpha(0); this.add(o, hx + (q + 3.5) * z); return o; }) : []; this.panes.push(w); });
    this.add(addClimber(s, M, CLIMBERS[Object.keys(CLIMBERS)[0]], 575, 3956, 0.37, 20), 575); const hl = s.add.image(826 + LAMP_AT.x, 3956 + LAMP_AT.y, LOOK_TEX.bloom).setTint(0xffa24a).setBlendMode(ADD).setDisplaySize(330, 330).setDepth(22).setAlpha(0.5); this.add(hl, 839);
    const goat = addIbex(s, dry, 4712, 2904, 0.62, { depth: 19, flip: true }); this.add(goat, 4712); s.time.addEvent({ delay: 5200, loop: true, callback: () => { if (goat.visible) goat.hop(0); } });
    LAMPS.forEach((l, i) => { const im = s.add.image(l.x, l.y - 18, LOOK_TEX.bloom).setTint(0xffc060).setBlendMode(ADD).setDepth(24).setDisplaySize(460, 460).setAlpha(0); const o = { im, on: this.lamps.includes(i) ? 1 : 0 }; this.lampGlow.push(o); this.add(im, l.x); const st = s.add.image(l.x, l.y - 17, 'glow').setTint(0xffe8a8).setBlendMode(ADD).setDepth(25).setScale(0.5).setAlpha(0); this.add(st, l.x); im.setData('core', st); });
    const sk = bakeSheep(M, s); [[5180, 0], [5262, 1], [5330, 0], [5420, 1]].forEach(([x, f], i) => this.add(s.add.image(x, WH - 58 - (i % 2) * 14, sk).setFlipX(!!f).setDepth(BD.valley + 6), x)); for (const [a, b] of [[5120, 5480]]) { const fence = bakeM(M, s, 'fence', 380, 70, (c) => { for (let i = 0; i < 9; i++) { c.fillStyle = '#6a4636'; c.fillRect(10 + i * 44, 14, 9, 52); c.fillStyle = '#eef4ff'; c.fillRect(8 + i * 44, 8, 13, 8); } c.fillStyle = '#7e5642'; c.fillRect(0, 26, 380, 7); c.fillRect(0, 44, 380, 7); }); this.add(s.add.image((a + b) / 2, WH - 60, fence).setDepth(BD.valley + 7), (a + b) / 2); }
    this.steam = s.add.particles(0, 0, 'bokeh', { x: { min: -WARM.r * 0.8, max: WARM.r * 0.8 }, y: { min: 0, max: 1200 }, speedY: { min: -210, max: -120 }, scale: { start: 0.5, end: 2 }, alpha: { onEmit: () => 0, onUpdate: (_p: unknown, _k: string, t: number) => Math.sin(t * Math.PI) * 0.3 }, lifespan: 4200, frequency: 60, tint: [0xffd8b8, 0xffc8a0, mix2(P.snowLit)] } as Phaser.Types.GameObjects.Particles.ParticleEmitterConfig).setDepth(60);
    this.cold = s.add.particles(0, 0, 'spark', { x: { min: -200, max: 200 }, y: { min: 0, max: 900 }, speedY: { min: 90, max: 190 }, scale: { min: 0.15, max: 0.4 }, alpha: { onEmit: () => 0, onUpdate: (_p: unknown, _k: string, t: number) => Math.sin(t * Math.PI) * 0.9 }, lifespan: 3000, frequency: 55, tint: [0xbfeaff, 0x8fd0ff], blendMode: 'ADD' } as Phaser.Types.GameObjects.Particles.ParticleEmitterConfig).setDepth(60);
    for (let i = 0; i < 36; i++) this.pool.push(s.add.image(0, 0, '__DEFAULT').setOrigin(0).setBlendMode(ADD).setDepth(BD.lit + 1).setVisible(false));
  }
  /** let the ring carry something: x is its place on the ring */
  add(o: Thing, x: number, w = 260): void { this.things.push({ o, x, w }); }
  /** nearest copy of a place to the camera's middle */
  at(x: number, mid: number): number { return mid + ring(mid, x); }
  hutLit(i: number): void { for (const o of this.panes[i]) this.s.tweens.add({ targets: o, alpha: 1, duration: 700 }); this.s.tweens.add({ targets: this.hutGlow[i], alpha: 0.75, duration: 500, yoyo: true, hold: 300, onComplete: () => this.hutGlow[i].setAlpha(0.42) }); }
  update(dt: number, wind: (y: number) => number): void {
    const cam = this.s.cameras.main, cx = cam.scrollX, cy = cam.scrollY, mid = cx + W / 2, t = this.s.time.now / 1000, f = this.frame++, sky = this.M.sky, q2 = quality.level === 2;
    for (const q of this.things) { const d = ring(mid, q.x), vis = Math.abs(d) < W / 2 + q.w && q.o.y > cy - 330 && q.o.y < cy + H + 330; q.o.setVisible(vis); if (vis) q.o.x = mid + d; }
    const aur = this.M.P.auroraOnSnow * 0.8; for (const q of this.tiles) { const d = ring(mid, q.x + q.w / 2), vis = Math.abs(d) < (W + q.w) / 2 + 10 && q.y < cy + H + 10 && q.y + q.h > cy - 10; q.a.visible = vis; q.b.visible = vis && !!sky && aur > 0 && !q2 && q.y < DECK - 300; if (!vis) continue; q.a.x = q.b.x = mid + d - q.w / 2; if (q.b.visible && f % 3 === 0) { const a = sky!.colorAt(Phaser.Math.Clamp(q.a.x - cx, 0, W)), b = sky!.colorAt(Phaser.Math.Clamp(q.a.x + q.w - cx, 0, W)), k = (y: number) => aur * Phaser.Math.Clamp((DECK - 200 - y) / 900, 0, 1); q.b.setTint(dim(a, k(q.y)), dim(b, k(q.y)), dim(a, k(q.y + q.h)), dim(b, k(q.y + q.h))); } }
    // far sea of clouds: slow in both directions. Under the deck it is gone
    const T = 1080, off = ((cx * 0.12 % T) + T) % T, hy = H * 0.98 - cy * 0.15 - 414; this.sea.forEach((im, i) => im.setPosition(i * T - off, hy)); this.under?.setPosition(0, hy + 1146);
    const vis = cy + H > DECK + 100, n0 = Math.floor(cx / T); this.valley.forEach((im, i) => { im.setVisible(vis); const n = n0 + i; im.x = n * T; im.setFlipX(((n % 2) + 2) % 2 > 0); });
    for (const d of this.deck) { d.x += (d.v + wind(DECK - 60) * 0.12) * dt; const q = ring(mid, d.x), v = Math.abs(q) < W / 2 + 1350 && cy + H > d.y - 500 && cy < d.y + 400; d.im.setVisible(v); if (v) { d.im.setPosition(mid + q, d.y + Math.sin(t * 0.3 + d.v) * 8); if (d.front) { const e = this.see, k = e ? Phaser.Math.Clamp(1.15 - Math.abs(ring(e.x, d.im.x)) / (d.im.displayWidth * 0.42), 0, 1) * Phaser.Math.Clamp(1.2 - Math.abs(e.y - d.im.y) / 300, 0, 1) : 0; d.a += (1 - 0.62 * k - d.a) * Math.min(1, dt * 3); d.im.setAlpha(d.a); } } }
    for (const [i, l] of this.lampGlow.entries()) { l.im.setAlpha(l.on * (0.62 + 0.1 * Math.sin(t * 2.3 + i))); (l.im.getData('core') as Phaser.GameObjects.Image).setAlpha(l.on); }
    const near = (x: number) => Math.abs(ring(mid, x)) < W / 2 + 260; this.steam.emitting = near(WARM.x) && cy < 3400; this.steam.setPosition(0, 0); this.steam.particleX = this.at(WARM.x, mid); this.steam.particleY = Phaser.Math.Clamp(cy + 100, WARM.y0 + 200, 2700); this.cold.emitting = near(4180) && cy < 2700 && cy + H > 1500; this.cold.particleX = this.at(4180, mid); this.cold.particleY = Phaser.Math.Clamp(cy, 1700, 1900);
  }
  /** fire at (x, y): the stone near it takes the light, corner by corner */
  shine(x: number, y: number, p: number): void {
    let n = 0; if (p > 0.02) { const R = 400, gx = Math.floor((((x % WW) + WW) % WW) / CELL), ox = x - (((x % WW) + WW) % WW), gy = Math.floor(y / CELL), c = (X: number, Y: number) => { const d = Math.hypot(X - x, Y - y) / R, v = d < 1 ? Math.pow(1 - d * d, 2) * p : 0; return ((255 * v) << 16) | ((158 * v) << 8) | (62 * v); };
      for (let j = -3; j <= 2; j++) for (let i = -3; i <= 2; i++) { const cell = this.cells.get(`${gx + i},${gy + j}`), im = this.pool[n]; if (!cell || !im) continue; const X = (gx + i) * CELL + ox, Y = (gy + j) * CELL; if (im.texture.key !== cell[0] || im.frame.name !== cell[1]) im.setTexture(cell[0], cell[1]).setScale(1 / this.k); im.setPosition(X, Y).setTint(c(X, Y), c(X + CELL, Y), c(X, Y + CELL), c(X + CELL, Y + CELL)).setVisible(true); n++; } }
    for (; n < this.pool.length && this.pool[n].visible; n++) this.pool[n].setVisible(false);
  }
}
const mix2 = (c: number) => c;
const dim = (c: number, k: number): number => ((((c >> 16) & 255) * k) << 16) | ((((c >> 8) & 255) * k) << 8) | ((c & 255) * k);
