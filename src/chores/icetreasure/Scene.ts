import Phaser from 'phaser';
import { ChoreScene } from '../../core/ChoreScene';
import { dayKey } from '../../core/clock';
import { addLampGlow, addSnowStreaks, applyCinematicLook, ensureLookTextures } from '../../core/look';
import { store } from '../../core/save';
import { FOCAL, FONT_UI, H, W, hex, lerpColor } from '../../core/style';
import { label, pill, title, type Pill } from '../../core/ui';
import { createKid, preloadKid, type Kid } from '../../kid';
import { bakeDig, bakeItems, bakePaper, bakePond, itemKey, KEYS, lifeKey, lmKey, MS, PAPER_H } from './art';
import { CX, CY, inIce, ITEMS, makeMap, SETS, setOf, START, STEP, WH, WW, type Book, type Item, type PondMap, type Spot } from './data';
import { Dig } from './dig';

type Img = Phaser.GameObjects.Image;
type Mode = 'map' | 'walk' | 'dig' | 'cut' | 'shelf' | 'end';
interface LiveSpot extends Spot { glint: Img; flag?: Img; seen: boolean; dug: boolean; hinted: boolean; clear: boolean }
interface LiveThin { x: number; y: number; r: number; stress: number; stage: number; img: Img }
interface Peek { x: number; y: number; img: Img; spot?: LiveSpot }

/** Knock reach, hollow radius, magnifier reach (world units). */
const REACH = 170, HOLLOW = 66, LENS_REACH = 340, SPEED = 330;
/** «O Tannenbaum» (traditional): [semitones, beats] */
const TUNE: [number, number][] = [[-5, 1], [0, 0.75], [0, 0.25], [0, 1.5], [2, 0.5], [4, 0.75], [4, 0.25], [4, 1.5], [4, 0.5], [2, 0.5], [4, 0.5], [5, 1], [-1, 1], [2, 1], [0, 1]];

/**
 * ICE TREASURES on the pond (room 'pond'). A seeded daily map with riddles («N steps <dir> from <landmark>») → slide the kid over a scrolling
 * top-down pond → knock (warmer / colder / hollow) or peek with the magnifier → keep off thin ice → dig each find out (dig.ts) → shelf → result.
 * The pond lives in one `world` container that is moved instead of the camera, so the shared UI stays put.
 */
export default class IceTreasureScene extends ChoreScene {
  private mode: Mode = 'map';
  private fast = false;
  private done0 = 0;
  private book: Book = { found: {}, last: [] };
  private map!: PondMap;
  private world!: Phaser.GameObjects.Container;
  private kid!: Kid;
  private kx = START.x;
  private ky = START.y;
  private vx = 0;
  private vy = 0;
  private target: { x: number; y: number } | null = null;
  private spots: LiveSpot[] = [];
  private thin: LiveThin[] = [];
  private peeks: Peek[] = [];
  private rings: Img[] = [];
  private ringI = 0;
  private trail!: Phaser.GameObjects.Particles.ParticleEmitter;
  private trailT = 0;
  private hammer!: Img;
  private dig!: Dig;
  // input
  private press = false;
  private follow = false;
  private pAt = 0;
  private pFrames = 0;
  private p0 = { x: 0, y: 0 };
  private pt = { x: 0, y: 0 };
  private lockT = 0;
  // knocking
  private knockT = 0;
  private lastSpot: LiveSpot | null = null;
  private lastD = 0;
  // magnifier
  private lensOn = false;
  private lens!: Phaser.GameObjects.Container;
  private lensFrost!: Img;
  private lensT = 0;
  private lw = { x: 0, y: 0 };
  // hud + overlays
  private tools: (Phaser.GameObjects.Container | Phaser.GameObjects.Text)[] = [];
  private toolPos: Record<string, { x: number; y: number }> = {};
  private digBtn!: Pill;
  private count!: Pill;
  private overlay?: Phaser.GameObjects.Container;
  private shelfBtn?: Pill;
  private bubble?: Phaser.GameObjects.Container;
  private hintUsed = false;
  private toldFisher = false;
  private slips = 0;
  private dmg = 0;
  private found: Item[] = [];

  constructor() { super('icetreasure'); }
  preload(): void { preloadKid(this); }

  protected build(): void {
    Object.assign(this, {
      mode: 'map', kx: START.x, ky: START.y, vx: 0, vy: 0, target: null, spots: [], thin: [], peeks: [], rings: [], ringI: 0, press: false, follow: false,
      lockT: 0, knockT: 0, lastSpot: null, lastD: 0, lensOn: false, lensT: 0, tools: [], toolPos: {}, overlay: undefined, shelfBtn: undefined, bubble: undefined,
      hintUsed: false, toldFisher: false, slips: 0, dmg: 0, found: [], trailT: 0,
    });
    const q = new URLSearchParams(location.search), rec = store.chore('icetreasure');
    this.fast = q.get('iceFast') === '1';
    this.done0 = rec.timesDone;
    const saved = rec.state as Partial<Book> | undefined;
    this.book = { found: { ...(saved?.found ?? {}) }, last: [], sets: [...(saved?.sets ?? [])], intact: { ...(saved?.intact ?? {}) } };
    const seq = (q.get('iceSeq') ?? '').split(',').filter((s): s is Item => (ITEMS as string[]).includes(s));
    const lg = q.get('iceLegend');
    this.map = makeMap(q.get('iceMap') ?? `${dayKey()}#${this.done0}`, this.done0, this.book, { seq, legend: lg === null ? undefined : lg === '1' });

    bakePond(this); bakeDig(this); bakeItems(this); bakePaper(this);
    ensureLookTextures(this);
    this.buildWorld();
    this.buildLens();
    this.dig = new Dig(this, {
      juice: this.juice, sfx: (n, o) => this.sfx(n, o), tt: (k) => this.tt(k), hint: (s) => this.setHint(s), top: this.rows.top, bottom: this.rows.bottom, fast: this.fast,
    });
    addSnowStreaks(this);
    applyCinematicLook(this);
    this.buildHud();
    this.scroll(1);
    this.openMap();

    this.input.on('pointerdown', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (over?.length || this.time.now < this.lockT) return;
      if (this.mode === 'map') { this.closeMap(); return; }
      this.press = true; this.follow = false; this.pAt = this.time.now; this.pFrames = 0; this.p0 = { x: p.x, y: p.y }; this.pt = { x: p.x, y: p.y };
      if (this.mode === 'dig') this.dig.down(p.x, p.y);
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!this.press) return;
      if (!p.isDown) { this.release(false); return; }
      this.pt.x = p.x; this.pt.y = p.y;
      if (this.mode === 'dig') this.dig.move(p.x, p.y);
      else if (Math.hypot(p.x - this.p0.x, p.y - this.p0.y) > 20) this.follow = true;
    });
    this.input.on('pointerup', () => this.release(true));
    // test hook: computed only when read
    const win = window as unknown as Record<string, unknown>;
    Object.defineProperty(win, '__icetreasure', { configurable: true, get: () => this.expose() });
    this.events.once('shutdown', () => { delete win.__icetreasure; });
  }

  // ── building ─────────────────────────────────────────────────────────────────────────────────
  private put<T extends Phaser.GameObjects.GameObject & { setDepth(d: number): unknown }>(o: T, depth: number): T { o.setDepth(depth); this.world.add(o); return o; }
  private buildWorld(): void {
    const m = this.map;
    this.world = this.add.container(0, 0).setDepth(10);
    this.put(this.add.image(0, 0, KEYS.pond).setOrigin(0), 0);
    for (const c of m.clear) this.put(this.add.image(c.x, c.y, KEYS.clear), 2);
    this.thin = m.thin.map((t) => {
      this.put(this.add.image(t.x, t.y, KEYS.thin).setDisplaySize(t.r * 2.8, t.r * 2), 3);
      return { ...t, stress: 0, stage: 0, img: this.put(this.add.image(t.x, t.y, KEYS.cracks).setAlpha(0), 4) };
    });
    for (const k of m.marks) {
      this.put(this.add.image(k.x, k.y + 10, lmKey(k.id)).setOrigin(0.5, 1), 100 + k.y);
      if (k.id === 'lantern') addLampGlow(this, k.x, k.y - 195, 0xffa646, 330, { alpha: 0.8 }).forEach((g) => this.put(g, 5000));
    }
    const f = this.put(this.add.image(m.fisher.x, m.fisher.y + 20, KEYS.fisher).setOrigin(0.45, 0.94), 100 + m.fisher.y);
    this.tweens.add({ targets: f, scaleY: 1.02, duration: 1500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.spots = m.spots.map((s) => ({
      ...s, seen: false, dug: false, hinted: false, clear: this.inClear(s.x, s.y), glint: this.put(this.add.image(s.x, s.y, 'spark').setAlpha(0).setTint(0xfff0c0), 6),
    }));
    this.rings = [0, 1, 2, 3].map(() => this.put(this.add.image(0, 0, KEYS.ring).setAlpha(0), 8));
    this.trail = this.put(this.add.particles(0, 0, 'dot', { speed: { min: 10, max: 50 }, scale: { start: 0.45, end: 0.1 }, alpha: { start: 0.7, end: 0 }, lifespan: 520, emitting: false }), 9);
    this.kid = createKid(this, this.kx, this.ky, { scale: 0.42 });
    this.put(this.kid, 100 + this.ky);
    this.hammer = this.put(this.add.image(0, 0, KEYS.hammer).setOrigin(0.12, 0.3).setScale(0.5).setVisible(false), 6000);
  }
  private inClear(x: number, y: number): boolean { return this.map.clear.some((c) => ((x - c.x) / 100) ** 2 + ((y - c.y) / 68) ** 2 < 1); }
  private buildLens(): void {
    this.lens = this.add.container(0, 0).setDepth(60).setVisible(false);
    this.lens.add(this.add.image(0, 0, KEYS.lens).setOrigin(155 / 340, 155 / 400));
    const mk = (x: number, y: number, key: string, spot?: LiveSpot) => { const img = this.add.image(0, 0, key).setVisible(false); this.lens.add(img); this.peeks.push({ x, y, img, spot }); };
    for (const c of this.map.clear) if (c.kind >= 0) mk(c.x, c.y, lifeKey(c.kind));
    for (const s of this.spots) if (s.clear) mk(s.x, s.y, itemKey(s.item), s);
    this.lensFrost = this.add.image(0, 0, KEYS.lensFrost); this.lens.add(this.lensFrost);
  }
  private buildHud(): void {
    this.count = pill(this, this.rows.right - 70, this.rows.top + 38, `0/${this.spots.length}`, undefined, { icon: '💎', width: 140 });
    const y = this.rows.bottom - 72;
    const defs: [string, string, () => void][] = [['map', '🗺️', () => this.openMap()], ['lens', '🔍', () => this.toggleLens()], ['knock', '👊', () => this.knock(this.kx, this.ky + 6)], ['shelf', '🏆', () => this.openShelf(false)]];
    defs.forEach(([id, icon, fn], i) => {
      const x = W / 2 + (i - 1.5) * 158;
      const p = pill(this, x, y, icon, () => { if (this.mode === 'walk') fn(); }, { width: 112, height: 100, fontSize: 46 });
      this.toolPos[id] = { x, y };
      this.tools.push(p, label(this, x, y + 68, this.tt('b.' + id), 24).setDepth(2000).setShadow(0, 2, 'rgba(16,20,36,0.7)', 5));
    });
    this.toolPos.dig = { x: W / 2, y: y - 116 };
    this.digBtn = pill(this, W / 2, y - 116, this.tt('dig'), () => this.startDig(), { icon: '⛏️', width: 290, height: 92, fontSize: 36, fill: FOCAL.pine, alpha: 0.95 });
    this.digBtn.setVisible(false);
  }
  private hud(v: boolean): void { this.tools.forEach((t) => t.setVisible(v)); if (!v) this.digBtn.setVisible(false); this.count.setVisible(v || this.mode === 'dig'); }

  // ── map overlay ──────────────────────────────────────────────────────────────────────────────
  private openMap(): void {
    this.setLens(false);
    this.mode = 'map'; this.hud(false); this.stop(); this.setHint(''); this.lockT = this.time.now + 400;
    const top = this.rows.top + 86, k = Math.min(1, (this.rows.bottom + 30 - top) / PAPER_H);
    const box = this.overlay = this.add.container(W / 2, top + (PAPER_H * k) / 2).setDepth(900).setScale(k * 0.9).setAlpha(0);
    const shade = this.add.rectangle(0, 0, W * 2, H * 3, 0x16244e, 0.5); box.add([shade, this.add.image(0, 0, KEYS.paper)]);
    const ink = '#4a2a14', text = (x: number, y: number, s: string, size: number, wrap = 540) => {
      const t = this.add.text(x, y, s, { fontFamily: FONT_UI, fontSize: `${size}px`, fontStyle: 'bold', color: ink, wordWrap: { width: wrap }, lineSpacing: -4 }); box.add(t); return t;
    };
    const X = (x: number) => (x - CX) * MS, Y = (y: number) => 330 - PAPER_H / 2 + (y - CY) * MS;
    box.add(title(this, 0, -PAPER_H / 2 + 50, this.tt('mapTitle'), 52).setColor(ink).setShadow(0, 0, 'rgba(0,0,0,0)', 0));
    const g = this.add.graphics(); box.add(g);
    for (const t of this.map.thin) { // hatched = thin ice
      g.fillStyle(0x24508c, 0.35); g.fillEllipse(X(t.x), Y(t.y), t.r * 2.4 * MS, t.r * 1.7 * MS);
      g.lineStyle(2, 0x1d3f78, 0.8); for (let i = -1; i <= 1; i++) g.lineBetween(X(t.x) + i * 11 - 6, Y(t.y) + 9, X(t.x) + i * 11 + 6, Y(t.y) - 9);
    }
    // ruler: four steps
    const rx = 206, ry = Y(1690) + 6; g.lineStyle(3, 0x4a2a14, 0.9); g.lineBetween(rx, ry, rx + 4 * STEP * MS, ry);
    for (let i = 0; i <= 4; i++) g.lineBetween(rx + i * STEP * MS, ry - 7, rx + i * STEP * MS, ry + 7);
    text(rx + 2 * STEP * MS, ry - 26, this.tt('st.4'), 21).setOrigin(0.5);
    const pic = (key: string, x: number, y: number, h: number) => { const im = this.add.image(X(x), Y(y) + 6, key).setOrigin(0.5, 1); im.setScale(h / im.height); box.add(im); };
    pic(KEYS.fisher, this.map.fisher.x, this.map.fisher.y, 54);
    for (const m of this.map.marks) pic(lmKey(m.id), m.x, m.y, m.id === 'bench' || m.id === 'boat' ? 42 : 68);
    let cy = 552 - PAPER_H / 2;
    this.spots.forEach((s, i) => {
      if (s.dug || s.seen) { g.lineStyle(6, s.dug ? 0x3f7a4c : 0xc22f2a, 0.95); const a = X(s.x), b = Y(s.y); g.lineBetween(a - 11, b - 11, a + 11, b + 11); g.lineBetween(a + 11, b - 11, a - 11, b + 11); }
      else if (s.hinted) { g.lineStyle(5, 0xc22f2a, 0.9); g.strokeCircle(X(s.x), Y(s.y), 30); }
      const t = text(-262, cy, `${s.dug ? '✓' : s.item === 'musicbox' ? '♪' : i + 1 + '.'} ${this.clue(s)}`, 28, 530);
      if (s.dug) t.setAlpha(0.45);
      cy += t.height + 10;
    });
    g.fillStyle(0xc22f2a, 1); g.fillCircle(X(this.kx), Y(this.ky), 9); g.lineStyle(3, 0xfff4dc, 1); g.strokeCircle(X(this.kx), Y(this.ky), 9);
    text(0, PAPER_H / 2 - 40, this.tt('mapTap'), 22).setOrigin(0.5).setAlpha(0.65);
    this.sfx('paper');
    this.tweens.add({ targets: box, alpha: 1, scale: k, duration: 300, ease: 'Back.easeOut' });
  }
  private closeMap(): void {
    this.sfx('paper', { pitch: 1.2 });
    this.dropOverlay();
    this.toWalk();
  }
  private dropOverlay(): void {
    const b = this.overlay; this.overlay = undefined; if (!b) return;
    this.tweens.killTweensOf(b); this.tweens.add({ targets: b, alpha: 0, duration: 180, onComplete: () => b.destroy() });
  }
  private clue(s: Spot): string { return this.tt('cl.' + s.lm, { st: this.tt('st.' + s.n), dir: this.tt('dir.' + s.dir) }); }
  private toWalk(): void {
    this.mode = 'walk'; this.press = false; this.hud(true); this.lockT = this.time.now + 150;
    const next = this.spots.find((s) => s.seen && !s.dug);
    this.setHint(next ? this.tt('hollowHint') : this.tt('move'));
    // a finger already held down (it was sliding, digging…) simply carries on walking
    this.time.delayedCall(160, () => { const p = this.input.activePointer; if (this.mode === 'walk' && !this.press && p.isDown) { this.press = true; this.follow = false; this.pAt = this.time.now; this.pFrames = 0; this.p0 = { x: p.x, y: p.y }; this.pt = { x: p.x, y: p.y }; } });
  }

  // ── walking ──────────────────────────────────────────────────────────────────────────────────
  private wx(sx: number): number { return sx - this.world.x; }
  private wy(sy: number): number { return sy - this.world.y; }
  private stop(): void { this.vx = this.vy = 0; this.target = null; this.press = this.follow = false; this.kid.setAngle(0); }
  private release(tap: boolean): void {
    if (!this.press) return;
    this.press = false;
    if (this.mode === 'dig') { this.dig.up(); return; }
    if (this.follow) { this.follow = false; this.target = null; return; }
    if (tap && this.mode === 'walk' && !this.lensOn) this.tapWorld(this.wx(this.pt.x), this.wy(this.pt.y));
  }
  private tapWorld(x: number, y: number): void {
    const f = this.map.fisher, near = (a: number, b: number) => Math.hypot(this.kx - a, this.ky - b);
    if (Math.abs(x - f.x) < 85 && y < f.y + 40 && y > f.y - 200) {
      if (near(f.x, f.y) < 260) this.talk(); else this.target = { x: f.x + (this.kx < f.x ? -120 : 120), y: f.y + 40 };
      return;
    }
    const s = this.spots.find((q) => q.seen && !q.dug && Math.hypot(q.x - x, q.y - 30 - y) < 80);
    if (s) { if (near(s.x, s.y) < REACH) this.startDig(s); else this.target = { x: s.x, y: s.y + 50 }; return; }
    if (near(x, y - 40) < REACH || near(x, y) < REACH) this.knock(x, y); // the kid's body counts as "near" too
    else this.target = { x, y };
  }
  private walk(dt: number): void {
    let t = this.target;
    if (this.press && !this.lensOn && (this.follow || (this.pFrames > 3 && this.time.now - this.pAt > 230))) { this.follow = true; t = { x: this.wx(this.pt.x), y: this.wy(this.pt.y) }; }
    let gx = 0, gy = 0;
    if (t && !this.lensOn) {
      const dx = t.x - this.kx, dy = t.y - this.ky, d = Math.hypot(dx, dy);
      if (d < 14) this.target = null; else { const v = Math.min(SPEED, d * 3.2); gx = (dx / d) * v; gy = (dy / d) * v; }
    }
    const k = 1 - Math.exp(-(t ? 5 : 2.6) * dt); // lets go → a short glide
    this.vx += (gx - this.vx) * k; this.vy += (gy - this.vy) * k;
    const sp = Math.hypot(this.vx, this.vy);
    if (sp < 4) { this.kid.setAngle(this.kid.angle * 0.85); return; }
    let nx = this.kx + this.vx * dt, ny = this.ky + this.vy * dt;
    if (!inIce(nx, ny, 34)) { // slide along the bank
      if (inIce(nx, this.ky, 34)) { ny = this.ky; this.vy = 0; } else if (inIce(this.kx, ny, 34)) { nx = this.kx; this.vx = 0; } else { nx = this.kx; ny = this.ky; this.vx = this.vy = 0; this.target = null; }
    }
    const f = this.map.fisher, fd = Math.hypot(nx - f.x, ny - f.y);
    if (fd < 88 && fd > 0) { nx = f.x + ((nx - f.x) / fd) * 88; ny = f.y + ((ny - f.y) / fd) * 88; }
    this.kx = nx; this.ky = ny;
    if (Math.abs(this.vx) > 40) this.kid.lookAt(nx + this.vx);
    this.kid.setPosition(nx, ny - Math.abs(Math.sin(this.time.now / 170)) * Math.min(5, sp / 50));
    this.kid.setAngle(Phaser.Math.Linear(this.kid.angle, this.vx * 0.026 + Math.sin(this.time.now / 170) * 2, 0.2));
    this.sortKid();
    if (this.time.now > this.trailT && sp > 90) { this.trailT = this.time.now + 110; this.trail.emitParticleAt(nx - this.vx * 0.05, ny, 1); if (Math.random() < 0.3) this.sfx('scrape', { pitch: 1.5, volume: 0.1 }); }
    if (!this.toldFisher && fd < 280) { this.toldFisher = true; this.setHint(this.tt('fisher0')); }
  }
  private sortKid(): void { this.kid.setDepth(100 + this.ky); this.world.sort('depth'); }
  private scroll(k: number): void {
    const x = Phaser.Math.Clamp(W / 2 - this.kx, W - WW, 0), y = Phaser.Math.Clamp(H * 0.52 - this.ky + 40, H - WH, 0);
    this.world.x += (x - this.world.x) * k; this.world.y += (y - this.world.y) * k;
  }

  // ── thin ice ─────────────────────────────────────────────────────────────────────────────────
  private stepThin(dt: number): void {
    const limit = (1.25 - 0.04 * Math.min(this.done0, 10)) * (this.fast ? 3 : 1);
    for (const t of this.thin) {
      const on = this.mode === 'walk' && ((this.kx - t.x) / (t.r * 1.2)) ** 2 + ((this.ky - t.y) / (t.r * 0.85)) ** 2 < 1;
      if (!on && t.stress === 0) continue;
      t.stress = Phaser.Math.Clamp(t.stress + (on ? dt / limit : -dt / 7), 0, 1);
      t.img.setAlpha(Math.min(1, t.stress * 1.6)).setScale((t.r / 100) * (0.5 + t.stress * 0.55));
      const st = Math.ceil(t.stress * 4);
      if (on && st > t.stage) {
        if (t.stage === 0) this.setHint(this.tt('thin'));
        this.sfx('crackle', { pitch: 0.7 + st * 0.12 }); this.sfx('lid', { pitch: 0.5 + st * 0.08, volume: 0.35 }); // creak
        this.trail.emitParticleAt(this.kx, this.ky, 3);
      }
      t.stage = st;
      if (on && t.stress >= 1) { t.stress = 0.9; this.slip(); return; }
    }
  }
  private slip(): void {
    this.slips++; this.stop(); this.mode = 'cut'; this.setLens(false); this.hud(false);
    this.sfx('crunch', { pitch: 0.8 }); this.sfx('whoosh', { pitch: 0.8 }); this.time.delayedCall(260, () => this.sfx('giggle', { volume: 0.7 }));
    this.setHint(this.tt('slip'));
    this.juice.puff(this.kx + this.world.x, this.ky + this.world.y, 0xe8f6ff, 12);
    const o = { x: this.kx, y: this.ky, a: 0 };
    this.tweens.add({
      targets: o, x: START.x, y: START.y, a: 720, duration: 1300, ease: 'Cubic.easeInOut',
      onUpdate: () => { this.kx = o.x; this.ky = o.y; this.kid.setPosition(o.x, o.y).setAngle(o.a); this.sortKid(); },
      onComplete: () => { this.kid.setAngle(0); this.sfx('thud', { volume: 0.5 }); this.juice.puff(this.kx + this.world.x, this.ky + this.world.y, 0xffffff, 10); this.toWalk(); },
    });
  }

  // ── knock: dull / warmer / colder / hollow ───────────────────────────────────────────────────
  private knock(x: number, y: number): void {
    if (this.time.now < this.knockT || !inIce(x, y)) return;
    this.knockT = this.time.now + 260;
    this.vx *= 0.2; this.vy *= 0.2; this.target = null; this.kid.lookAt(x);
    this.tweens.killTweensOf(this.hammer);
    this.hammer.setPosition(x + 4, y - 6).setAngle(40).setAlpha(1).setVisible(true);
    this.tweens.add({ targets: this.hammer, angle: -4, duration: 90, yoyo: true, ease: 'Cubic.easeIn', onComplete: () => this.hammer.setVisible(false) });
    const left = this.spots.filter((s) => !s.dug && !s.seen);
    let s: LiveSpot | null = null, d = 1e9;
    for (const q of left) { const e = Math.hypot(q.x - x, q.y - y); if (e < d) { d = e; s = q; } }
    const sx = x + this.world.x, sy = y + this.world.y;
    if (s && d < HOLLOW) {
      this.ripple(x, y, FOCAL.gold, 1.5); this.time.delayedCall(140, () => this.ripple(x, y, 0xfff0c0, 1));
      this.sfx('bell', { pitch: 1.1 }); this.sfx('ding', { pitch: 0.75 });
      this.juice.floatText(sx, sy - 40, this.tt('hollow'), FOCAL.gold);
      this.reveal(s);
      return;
    }
    const k = Phaser.Math.Clamp(1 - (d - HOLLOW) / 520, 0, 1), tint = lerpColor(0x7fb8ff, 0xff8a3c, k);
    this.ripple(x, y, tint, 0.5 + k * 0.7);
    this.sfx('thud', { pitch: 0.8 + k * 0.7, volume: 0.8 });
    let key = 'dull';
    if (s && d < 520) {
      this.sfx('ding', { pitch: 0.4 + k * 0.4, volume: 0.15 + k * 0.5 });
      if (d < 150) key = 'hot'; else if (this.lastSpot === s && Math.abs(d - this.lastD) > 12) key = d < this.lastD ? 'warmer' : 'colder'; else if (k > 0.55) key = 'warmer';
    }
    this.lastSpot = s; this.lastD = d;
    this.juice.floatText(sx, sy - 40, this.tt(key), tint);
  }
  private ripple(x: number, y: number, tint: number, size: number): void {
    const r = this.rings[this.ringI++ % this.rings.length];
    this.tweens.killTweensOf(r);
    r.setPosition(x, y).setTint(tint).setAlpha(0.95).setScale(0.12, 0.08);
    this.tweens.add({ targets: r, scaleX: size, scaleY: size * 0.62, alpha: 0, duration: 650, ease: 'Cubic.easeOut' });
  }
  private reveal(s: LiveSpot): void {
    if (s.seen) return;
    s.seen = true; s.glint.setAlpha(0);
    s.flag = this.put(this.add.image(s.x, s.y, KEYS.flag).setOrigin(0.3, 0.95).setScale(0.1), 100 + s.y);
    this.world.sort('depth');
    this.tweens.add({ targets: s.flag, scale: 1, duration: 420, ease: 'Back.easeOut' });
    this.juice.sparkle(s.x + this.world.x, s.y + this.world.y, FOCAL.gold, 12);
    this.setHint(this.tt('hollowHint'));
  }

  // ── magnifier ────────────────────────────────────────────────────────────────────────────────
  private toggleLens(): void { this.setLens(!this.lensOn); if (!this.lensOn) this.setHint(this.tt('move')); }
  private setLens(v: boolean): void {
    if (v === this.lensOn) return;
    this.lensOn = v; this.lens.setVisible(v); this.lensT = 0;
    if (!v) return;
    this.stop(); this.lw = { x: this.kx, y: this.ky - 40 }; this.setHint(this.tt('lensOn')); this.sfx('whoosh', { pitch: 1.4, volume: 0.5 });
  }
  private stepLens(dt: number): void {
    if (this.press) { // the glass floats above the finger, within reach of the kid
      let x = this.wx(this.pt.x), y = this.wy(this.pt.y) - 120;
      const dx = x - this.kx, dy = y - this.ky, d = Math.hypot(dx, dy); if (d > LENS_REACH) { x = this.kx + (dx / d) * LENS_REACH; y = this.ky + (dy / d) * LENS_REACH; }
      const k = 1 - Math.exp(-14 * dt); this.lw.x += (x - this.lw.x) * k; this.lw.y += (y - this.lw.y) * k;
    }
    const { x, y } = this.lw;
    this.lens.setPosition(x + this.world.x, y + this.world.y);
    const clear = this.inClear(x, y);
    this.lensFrost.setAlpha(Phaser.Math.Linear(this.lensFrost.alpha, clear ? 0 : 0.95, 0.18));
    let on: LiveSpot | undefined;
    for (const p of this.peeks) {
      const dx = (p.x - x) * 1.5, dy = (p.y - y) * 1.5, d = Math.hypot(dx, dy), vis = d < 100 && !p.spot?.dug;
      p.img.setVisible(vis);
      if (!vis) continue;
      p.img.setPosition(dx, dy + Math.sin(this.time.now / 500) * 3).setAlpha(Phaser.Math.Clamp((100 - d) / 45, 0, 1)).setScale(0.95);
      if (p.spot && !p.spot.seen && d < 75 && clear) on = p.spot;
    }
    this.lensT = on ? this.lensT + dt : 0;
    if (on && this.lensT > 0.45) { this.sfx('magic'); this.juice.floatText(this.lens.x, this.lens.y - 130, this.tt('seen')); this.reveal(on); }
  }

  // ── fisherman ────────────────────────────────────────────────────────────────────────────────
  private talk(): void {
    this.toldFisher = true; this.stop(); this.kid.lookAt(this.map.fisher.x);
    const s = this.spots.find((q) => !q.seen && !q.dug);
    if (this.hintUsed || !s) { this.say(this.tt('fisher2')); return; }
    this.hintUsed = true; s.hinted = true;
    this.say(this.tt('fisher1', { where: this.tt('at.' + s.lm) }));
    this.kid.wave();
    const glow = this.put(this.add.image(s.x, s.y, 'glow').setTint(0xffc76b).setBlendMode(Phaser.BlendModes.ADD).setScale(2.6).setAlpha(0.2), 5);
    this.world.sort('depth');
    this.tweens.add({ targets: glow, alpha: 0.45, duration: 1100, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }
  private say(text: string): void {
    this.bubble?.destroy(); this.sfx('pop', { pitch: 0.8 });
    const t = this.add.text(0, 0, text, { fontFamily: FONT_UI, fontSize: '28px', fontStyle: 'bold', color: hex(FOCAL.ink), align: 'center', wordWrap: { width: 360 } }).setOrigin(0.5);
    const g = this.add.graphics(), w = t.width + 48, h = t.height + 34;
    g.fillStyle(0xfff8ec, 0.96); g.fillRoundedRect(-w / 2, -h / 2, w, h, 26); g.fillTriangle(-14, h / 2 - 2, 14, h / 2 - 2, 0, h / 2 + 22);
    const c = this.bubble = this.add.container(this.map.fisher.x, this.map.fisher.y - 215 - h / 2, [g, t]).setScale(0.2);
    this.put(c, 7000);
    this.tweens.add({ targets: c, scale: 1, duration: 300, ease: 'Back.easeOut' });
    this.tweens.add({ targets: c, alpha: 0, delay: 5200, duration: 400, onComplete: () => { c.destroy(); if (this.bubble === c) this.bubble = undefined; } });
  }

  // ── digging ──────────────────────────────────────────────────────────────────────────────────
  private nearSpot(): LiveSpot | undefined { return this.spots.find((s) => s.seen && !s.dug && Math.hypot(s.x - this.kx, s.y - this.ky) < REACH + 30); }
  private startDig(s = this.nearSpot()): void {
    if (!s || this.mode !== 'walk') return;
    this.setLens(false); this.stop(); this.mode = 'dig'; this.hud(false);
    this.sfx('whoosh');
    this.dig.open(s.item, (b) => this.unearthed(s, b));
  }
  private unearthed(s: LiveSpot, bumps: number): void {
    const lvl = Math.min(2, bumps), it = s.item, isNew = !this.book.found[it], legend = it === 'musicbox';
    this.dmg += lvl; this.found.push(it);
    this.book.found[it] = (this.book.found[it] ?? 0) + 1;
    if (!lvl) this.book.intact![it] = (this.book.intact![it] ?? 0) + 1;
    this.book.last = [...this.found];
    const set = setOf(it), full = !legend && !this.book.sets!.includes(set.id) && set.items.every((i) => this.book.found[i]);
    if (full) this.book.sets!.push(set.id);
    store.setChoreState('icetreasure', this.book);
    this.count.setLabel(`${this.found.length}/${this.spots.length}`);
    this.sfx('success', { volume: 0.7 });
    const got = set.items.filter((i) => this.book.found[i]).length;
    this.toast(this.tt('it.' + it), [legend ? this.tt('legend') : isNew ? this.tt('newTag') : '', this.tt(['intact', 'chipped', 'cracked'][lvl]), `${this.tt('set.' + set.id)} ${got}/${set.items.length}`], legend ? 5600 : 2100);
    if (legend) { this.playTune(); for (let i = 0; i < 6; i++) this.time.delayedCall(i * 800, () => this.juice.sparkle(this.dig.cx, this.dig.cy, FOCAL.gold, 18)); }
    let wait = legend ? 6200 : 2500;
    if (full) {
      this.time.delayedCall(wait, () => { this.sfx('jingle'); this.sfx('star'); this.toast(this.tt('setDone'), [this.tt('set.' + set.id)], 2300); for (let i = 0; i < 5; i++) this.time.delayedCall(i * 260, () => this.juice.sparkle(140 + i * 110, this.dig.cy - 120 + (i % 2) * 190, [FOCAL.gold, 0xff9ab5, 0x9fe0ee][i % 3], 16)); });
      wait += 2700;
    }
    this.time.delayedCall(wait, () => {
      s.dug = true; s.flag?.destroy();
      this.put(this.add.image(s.x, s.y, KEYS.hole), 5); this.world.sort('depth');
      this.dig.close();
      if (this.spots.every((q) => q.dug)) { this.openShelf(true); return; }
      this.toWalk(); this.kid.cheer();
    });
  }
  private toast(head: string, lines: string[], ms: number): void {
    const ls = lines.filter(Boolean), c = this.add.container(W / 2, this.dig.cy + 170).setDepth(2100).setAlpha(0);
    const mk = (s: string, size: number, col: number, y: number) => this.add.text(0, y, s, { fontFamily: FONT_UI, fontSize: `${size}px`, fontStyle: 'bold', align: 'center', color: hex(col), wordWrap: { width: 560 } }).setOrigin(0.5, 0);
    const t = mk(head, 42, FOCAL.snow, 0), subs: Phaser.GameObjects.Text[] = []; let y = t.height + 4;
    ls.forEach((l, i) => { const s = mk(l, 28, i === 0 && ls.length === 3 ? FOCAL.gold : 0xd6e8ff, y); subs.push(s); y += s.height + 2; });
    const w = Math.max(t.width, ...subs.map((s) => s.width)) + 70, g = this.add.graphics();
    g.fillStyle(FOCAL.ink, 0.72); g.fillRoundedRect(-w / 2, -20, w, y + 38, 36);
    c.add([g, t, ...subs]);
    this.tweens.add({ targets: c, alpha: 1, y: c.y - 14, duration: 320, ease: 'Back.easeOut' });
    this.tweens.add({ targets: c, alpha: 0, duration: 350, delay: ms, onComplete: () => c.destroy() });
  }
  private playTune(): void {
    let t = 250;
    for (const [n, b] of TUNE) { this.time.delayedCall(t, () => this.sfx('ding', { pitch: 0.8 * 2 ** (n / 12), volume: 0.9 })); t += b * 400; }
  }

  // ── display shelf ────────────────────────────────────────────────────────────────────────────
  private openShelf(last: boolean): void {
    this.setLens(false); this.stop(); this.mode = 'shelf'; this.hud(false); this.count.setVisible(false); this.setHint('');
    const top = this.rows.top + 90, k = Math.min(1, (this.rows.bottom - 100 - top) / 900);
    const box = this.overlay = this.add.container(W / 2, top + 450 * k).setDepth(900).setScale(k).setAlpha(0);
    box.add([this.add.rectangle(0, 0, W * 2, H * 3, 0x16244e, 0.6), this.add.image(0, 0, KEYS.shelf), title(this, 0, -398, this.tt('shelfTitle'), 50)]);
    SETS.forEach((s, r) => {
      const y = 188 + r * 134 - 450, full = s.items.every((i) => this.book.found[i]);
      box.add(this.add.text(-296, y - 54, (full ? '★ ' : '') + this.tt('set.' + s.id), { fontFamily: FONT_UI, fontSize: '25px', fontStyle: 'bold', color: hex(full ? FOCAL.gold : FOCAL.cream), wordWrap: { width: 158 } }).setOrigin(0, 0.5));
      s.items.forEach((it, i) => {
        const n = this.book.found[it] ?? 0, x = -78 + i * 112, im = this.add.image(x, y - 48, itemKey(it)).setScale(0.76);
        if (!n) im.setTint(0x140c18).setAlpha(0.45);
        box.add(im);
        if (n > 1) box.add(this.add.text(x + 32, y - 14, `×${n}`, { fontFamily: FONT_UI, fontSize: '22px', fontStyle: 'bold', color: hex(FOCAL.snow), stroke: hex(FOCAL.ink), strokeThickness: 5 }).setOrigin(0.5));
        if (last && this.found.includes(it)) { im.setScale(0.1); this.tweens.add({ targets: im, scale: 0.8, duration: 450, delay: 350 + this.found.indexOf(it) * 260, ease: 'Back.easeOut', onStart: () => this.sfx('pop', { pitch: 1.1 + i * 0.1 }) }); }
        if (it === 'musicbox' && n) im.setInteractive({ useHandCursor: true }).on('pointerup', () => { if (this.time.now > this.lockT) { this.lockT = this.time.now + 6500; this.playTune(); } });
      });
    });
    this.sfx('chime');
    this.tweens.add({ targets: box, alpha: 1, duration: 260 });
    const btn = this.shelfBtn = pill(this, W / 2, this.rows.bottom - 40, this.tt('shelfOk'), () => {
      if (this.mode !== 'shelf') return;
      btn.setVisible(false); this.shelfBtn = undefined; this.lockT = 0;
      this.time.delayedCall(300, () => btn.destroy());
      if (last) { this.mode = 'end'; this.complete({ quality: Math.max(0.3, 1 - 0.1 * this.dmg - 0.07 * this.slips) }, this.book); } else { this.dropOverlay(); this.toWalk(); }
    }, { width: 280, height: 88, fill: FOCAL.pine, alpha: 0.95 });
  }

  // ── loop ─────────────────────────────────────────────────────────────────────────────────────
  update(): void {
    const all = Phaser.Math.Clamp(this.game.loop.rawDelta / 1000, 0.001, 0.25), n = Math.ceil(all / 0.05), dt = all / n; // raw delta + sub-steps: Phaser smooths long frames down to 16 ms, which would make a slow phone crawl
    if (this.mode === 'dig') { this.dig.update(); return; }
    if (this.mode !== 'walk' && this.mode !== 'cut') return;
    if (this.mode === 'walk') {
      this.pFrames++; // a tap that spans one slow frame is still a tap
      for (let i = 0; i < n; i++) this.walk(dt);
      const near = !!this.nearSpot() && !this.lensOn;
      if (near !== this.digBtn.visible) { this.digBtn.setVisible(near); if (near) this.juice.pop(this.digBtn, 0.12); }
      for (const s of this.spots) {
        if (s.seen) continue;
        const d = Math.hypot(s.x - this.kx, s.y - this.ky), a = d < 230 ? 0.75 * (1 - d / 230) * Math.max(0, Math.sin(this.time.now / 420 + s.x)) : 0;
        s.glint.setAlpha(a).setScale(0.5 + a);
      }
    }
    this.stepThin(all);
    this.scroll(1 - Math.exp(-6 * all));
    if (this.lensOn) this.stepLens(all);
  }

  private expose(): unknown {
    const sc = (p: { x: number; y: number }) => ({ x: p.x + this.world.x, y: p.y + this.world.y }), d = this.dig;
    return {
      state: this.mode, done: this.mode === 'end', H, fast: this.fast, kid: { x: this.kx, y: this.ky, ...{ sx: this.kx + this.world.x, sy: this.ky + this.world.y } }, speed: Math.hypot(this.vx, this.vy),
      world: { x: this.world.x, y: this.world.y }, buttons: this.toolPos, shelfBtn: this.shelfBtn ? { x: this.shelfBtn.x, y: this.shelfBtn.y } : null,
      spots: this.spots.map((s) => ({ item: s.item, x: s.x, y: s.y, scr: sc(s), seen: s.seen, dug: s.dug, hinted: s.hinted, clear: s.clear, clue: this.clue(s) })),
      thin: this.thin.map((t) => ({ x: t.x, y: t.y, r: t.r, stress: t.stress })), fisher: { x: this.map.fisher.x, y: this.map.fisher.y }, hintUsed: this.hintUsed, slips: this.slips,
      dig: { st: d.st, tool: d.tool, cx: d.cx, cy: d.cy, x: d.px, y: d.py, snowPct: d.snowPct, frostPct: d.frostPct, bumps: d.bumps, pick: d.btnPos('pick'), chisel: d.btnPos('chisel'), chunks: d.chunks.map((c) => ({ ring: c.ring, gone: c.gone, ...d.chunkPos(c) })) },
      found: this.found.slice(), collection: this.book.found, sets: this.book.sets, lens: this.lensOn,
    };
  }
}
