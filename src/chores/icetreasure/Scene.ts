import Phaser from 'phaser';
import { ChoreScene } from '../../core/ChoreScene';
import { addLampGlow, addSnowStreaks, applyCinematicLook, ensureLookTextures, LOOK_TEX } from '../../core/look';
import { store } from '../../core/save';
import { FOCAL, FONT_UI, H, W, hex } from '../../core/style';
import { pill, type Pill } from '../../core/ui';
import { bakeItems, bakePatch, bakeScene, blurKey, ITEMS, itemKey, KEYS, PH, PW, sceneKey, WEIGHT, type Item } from './art';

type Img = Phaser.GameObjects.Image;
type St = 'brush' | 'polish' | 'chip' | 'end';
interface Found { found: Partial<Record<Item, number>>; last: Item[] }
interface Slot { item: Item; lx: number; ly: number; blur: Img; sharp: Img; avg: number; ready: boolean; hits: number; done: boolean; rays: number[]; busy: boolean }

const D = { ice: 2, hole: 3, blur: 4, sharp: 5, crack: 6, frost: 7, snow: 8, fx: 12, hammer: 14, fly: 15 } as const;
const TOTAL = 4, CS = 20, GX = PW / CS, GY = PH / CS;
const SPOTS: [number, number][] = [[150, 140], [440, 160], [160, 410], [440, 400]];

/**
 * ICE TREASURES on the pond (room 'pond'). Brush the snow off (swipe) → polish the frost (circles) → items frozen in the
 * ice turn from blurry to sharp → tap a clear item to chip it free with a hammer (3 hits) → it flies to the tray. 4 per run.
 * Saved state = the found collection { found, last }.
 */
export default class IceTreasureScene extends ChoreScene {
  private st: St = 'brush';
  private fast = false;
  private px = 60;
  private py = 300;
  private R = 46;
  private needHits = 3;
  private snowNeed = 0.86;
  private frostNeed = 0.86;
  private seq: Item[] = [];
  private book: Found = { found: {}, last: [] };
  private slots: Slot[] = [];
  private snowCells = new Uint8Array(GX * GY);
  private frostCells = new Float32Array(GX * GY);
  private snowPct = 0;
  private frostPct = 0;
  private snowRT!: Phaser.GameObjects.RenderTexture;
  private frostRT!: Phaser.GameObjects.RenderTexture;
  private brushImg!: Img;
  private crackG!: Phaser.GameObjects.Graphics;
  private holeG!: Phaser.GameObjects.Graphics;
  private flakes!: Phaser.GameObjects.Particles.ParticleEmitter;
  private chips!: Phaser.GameObjects.Particles.ParticleEmitter;
  private count!: Pill;
  private trayY = 0;
  private trayImgs: (Img | undefined)[] = [];
  private found: Item[] = [];
  private misses = 0;
  private lastX = 0;
  private lastY = 0;
  private lastAng = 0;
  private hasLast = false;
  private curl = 0;
  private sndT = 0;
  private dirty = false;
  private hammer!: Img;
  private busy = 0;
  private isNew = false;

  constructor() { super('icetreasure'); }

  protected build(): void {
    Object.assign(this, {
      st: 'brush', slots: [], snowCells: new Uint8Array(GX * GY), frostCells: new Float32Array(GX * GY), snowPct: 0, frostPct: 0,
      found: [], misses: 0, hasLast: false, curl: 0, sndT: 0, dirty: false, busy: 0, trayImgs: [], isNew: false,
    });
    const q = new URLSearchParams(location.search);
    this.fast = q.get('iceFast') === '1';
    this.R = this.fast ? 78 : 46;
    this.needHits = this.fast ? 2 : 3;
    this.snowNeed = this.fast ? 0.6 : 0.86;
    this.frostNeed = this.fast ? 0.6 : 0.86;
    this.seq = (q.get('iceSeq') ?? '').split(',').filter((s): s is Item => (ITEMS as string[]).includes(s)).slice(0, TOTAL);
    const saved = store.chore('icetreasure').state as Partial<Found> | undefined;
    this.book = { found: { ...(saved?.found ?? {}) }, last: [] };
    this.px = (W - PW) / 2;
    this.py = Math.round(Math.max(this.rows.top + 230, H * 0.5 - PH / 2 - 60));
    this.trayY = Math.min(this.py + PH + 96, this.rows.bottom - 70);
    const { px, py } = this;

    bakeScene(this, H);
    bakePatch(this);
    bakeItems(this);
    ensureLookTextures(this);
    this.add.image(0, 0, sceneKey(H)).setOrigin(0).setDepth(0);
    // soft shadow + snowy rim around the patch, dusk light on the ice
    const sh = this.add.graphics().setDepth(1);
    sh.fillStyle(0x2b3a78, 0.28); sh.fillRoundedRect(px - 6, py + 10, PW + 12, PH + 12, 52);
    sh.fillStyle(0xf4f8ff, 1); sh.fillRoundedRect(px - 14, py - 14, PW + 28, PH + 28, 58);
    sh.fillStyle(0xcfdcf4, 1); sh.fillRoundedRect(px - 14, py + PH - 6, PW + 28, 20, 12);
    this.add.image(px, py, KEYS.ice).setOrigin(0).setDepth(D.ice);
    addLampGlow(this, px + 70, py + 40, 0xffa646, 260, { depth: D.ice + 0.5, alpha: 0.5 });

    this.holeG = this.add.graphics().setDepth(D.hole);
    this.crackG = this.add.graphics().setDepth(D.crack);
    this.pickItems().forEach((item, i) => this.addSlot(item, i));

    // frost + snow layers (erasable)
    this.frostRT = this.add.renderTexture(px, py, PW, PH).setOrigin(0).setDepth(D.frost);
    this.frostRT.stamp(KEYS.frost, undefined, 0, 0, { originX: 0, originY: 0 }); this.frostRT.render();
    this.snowRT = this.add.renderTexture(px, py, PW, PH).setOrigin(0).setDepth(D.snow);
    this.snowRT.stamp(KEYS.snow, undefined, 0, 0, { originX: 0, originY: 0 }); this.snowRT.render();
    this.brushImg = this.add.image(0, 0, KEYS.brush).setVisible(false);
    this.hammer = this.add.image(0, 0, KEYS.hammer).setOrigin(0.5, 0.92).setDepth(D.hammer).setVisible(false);

    this.flakes = this.add.particles(0, 0, KEYS.flake, {
      speedX: { min: -140, max: 140 }, speedY: { min: -220, max: -60 }, gravityY: 620, lifespan: 750, scale: { start: 0.55, end: 0.1 },
      alpha: { start: 1, end: 0 }, tint: [0xffffff, 0xe4eeff, 0xbfd2f4], emitting: false,
    }).setDepth(D.fx);
    this.chips = this.add.particles(0, 0, KEYS.flake, {
      speedX: { min: -200, max: 200 }, speedY: { min: -320, max: -90 }, gravityY: 800, lifespan: 700, scale: { start: 0.65, end: 0.1 },
      tint: [0xdff6ff, 0x9fe0ee, 0xffffff], emitting: false,
    }).setDepth(D.fx);
    void LOOK_TEX;

    addSnowStreaks(this);
    applyCinematicLook(this);
    this.buildHud();
    this.setHint(this.tt('brush'));

    this.input.on('pointerdown', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (over && over.length) return;
      this.hasLast = false; this.curl = 0;
      if (this.st === 'brush' || this.st === 'polish') this.stroke(p.x, p.y);
      this.tap(p.x, p.y);
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => { if (p.isDown && (this.st === 'brush' || this.st === 'polish')) this.stroke(p.x, p.y); });
    this.input.on('pointerup', () => { this.hasLast = false; });
  }

  // ── setup ────────────────────────────────────────────────────────────────────────────────────
  private pickItems(): Item[] {
    const out: Item[] = [...this.seq];
    const n = Math.min(store.chore('icetreasure').timesDone, 10);
    while (out.length < TOTAL) {
      const w = ITEMS.filter((i) => !out.includes(i)).map((i) => {
        const e = WEIGHT[i]; return [i, e.rare > 0 ? e.w * (1 + n * 0.12) + e.rare * n : e.w * Math.max(0.35, 1 - n * 0.06)] as [Item, number];
      });
      let r = Math.random() * w.reduce((s, x) => s + x[1], 0), pick = w[0][0];
      for (const [it, wt] of w) { if ((r -= wt) <= 0) { pick = it; break; } }
      out.push(pick);
    }
    return out;
  }
  private addSlot(item: Item, i: number): void {
    const [bx, by] = SPOTS[i], r = (a: number) => Phaser.Math.Between(-a, a);
    const lx = bx + r(24), ly = by + r(24), rot = Phaser.Math.FloatBetween(-0.35, 0.35);
    const x = this.px + lx, y = this.py + ly;
    const blur = this.add.image(x, y, blurKey(item)).setDepth(D.blur).setRotation(rot).setAlpha(0.95);
    const sharp = this.add.image(x, y, itemKey(item)).setDepth(D.sharp).setRotation(rot).setAlpha(0);
    const rng = new Phaser.Math.RandomDataGenerator([item + i]);
    const rays: number[] = [];
    for (let k = 0; k < 12; k++) rays.push(rng.realInRange(0, Math.PI * 2), rng.realInRange(0.55, 1));
    this.slots.push({ item, lx, ly, blur, sharp, avg: 0, ready: false, hits: 0, done: false, rays, busy: false });
  }
  private buildHud(): void {
    this.count = pill(this, this.rows.right - 70, this.rows.top + 38, `0/${TOTAL}`, undefined, { icon: '🧊', width: 140 });
    const g = this.add.graphics().setDepth(2000), cx = W / 2;
    g.fillStyle(FOCAL.ink, 0.45); g.fillRoundedRect(cx - 290, this.trayY - 54, 580, 108, 40);
    for (let i = 0; i < TOTAL; i++) { g.fillStyle(0x0a1424, 0.5); g.fillCircle(this.slotX(i), this.trayY, 40); g.lineStyle(3, 0x9fc8e8, 0.5); g.strokeCircle(this.slotX(i), this.trayY, 40); }
    this.trayImgs = new Array(TOTAL).fill(undefined);
  }
  private slotX(i: number): number { return W / 2 + (i - 1.5) * 134; }

  // ── input ────────────────────────────────────────────────────────────────────────────────────
  private inPatch(x: number, y: number): boolean { return x > this.px - 10 && x < this.px + PW + 10 && y > this.py - 10 && y < this.py + PH + 10; }

  private stroke(x: number, y: number): void {
    if (!this.inPatch(x, y)) { this.hasLast = false; return; }
    const polish = this.st === 'polish';
    let w = 1;
    if (this.hasLast) {
      const dx = x - this.lastX, dy = y - this.lastY, d = Math.hypot(dx, dy);
      if (d < 3) return;
      const ang = Math.atan2(dy, dx);
      let da = ang - this.lastAng; if (da > Math.PI) da -= Math.PI * 2; else if (da < -Math.PI) da += Math.PI * 2;
      this.curl = this.curl * 0.8 + Math.abs(da);
      this.lastAng = ang;
      if (polish && !this.fast) w = Phaser.Math.Clamp(0.22 + this.curl * 0.9, 0.22, 1);
      const step = this.R * 0.45, n = Math.max(1, Math.ceil(d / step));
      for (let i = 1; i <= n; i++) this.stamp(this.lastX + (dx * i) / n, this.lastY + (dy * i) / n, w);
    } else this.stamp(x, y, w);
    this.lastX = x; this.lastY = y; this.hasLast = true;
    if (this.time.now - this.sndT > (polish ? 170 : 120)) {
      this.sndT = this.time.now;
      if (polish) { this.sfx('sparkle', { pitch: 0.9 + this.frostPct * 0.8, volume: 0.25 }); this.juice.sparkle(x, y, 0xdff6ff, 2); }
      else this.sfx('snowstep', { pitch: 1.1 + Math.random() * 0.3, volume: 0.45 });
    }
  }

  private stamp(wx: number, wy: number, w: number): void {
    const lx = wx - this.px, ly = wy - this.py, polish = this.st === 'polish', R = this.R;
    this.brushImg.setDisplaySize(R * 2.3, R * 2.3).setAlpha(polish ? 0.34 * w : 1);
    (polish ? this.frostRT : this.snowRT).erase(this.brushImg, lx, ly);
    this.dirty = true;
    if (!polish) this.flakes.emitParticleAt(wx, wy, 2);
    const x0 = Math.max(0, Math.floor((lx - R) / CS)), x1 = Math.min(GX - 1, Math.floor((lx + R) / CS));
    const y0 = Math.max(0, Math.floor((ly - R) / CS)), y1 = Math.min(GY - 1, Math.floor((ly + R) / CS));
    for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
      const d = Math.hypot(cx * CS + CS / 2 - lx, cy * CS + CS / 2 - ly);
      if (d > R * 0.9) continue;
      const i = cy * GX + cx;
      if (polish) this.frostCells[i] = Math.min(1, this.frostCells[i] + 0.3 * w * (this.fast ? 2.4 : 1) * (1 - d / (R * 1.4)));
      else this.snowCells[i] = 1;
    }
  }

  private tap(wx: number, wy: number): void {
    if (this.st === 'brush' || this.busy) return;
    let hit: Slot | undefined;
    for (const s of this.slots) if (!s.done && Math.hypot(this.px + s.lx - wx, this.py + s.ly - wy) < 62) hit = s;
    if (this.st === 'polish') { if (hit && !hit.ready) this.blurryNudge(hit); return; }
    if (this.st !== 'chip' || !this.inPatch(wx, wy)) return;
    if (!hit) { this.misses++; this.sfx('tap', { pitch: 0.7, volume: 0.4 }); this.juice.puff(wx, wy, 0xdff6ff, 3); return; }
    this.chop(hit);
  }
  private blurryNudge(s: Slot): void {
    this.juice.wobble(s.blur, 8); this.sfx('tap', { pitch: 1.2, volume: 0.35 });
  }

  // ── chip with the hammer ─────────────────────────────────────────────────────────────────────
  private chop(s: Slot): void {
    if (s.busy || !s.ready) return;
    s.busy = true; this.busy++;
    const x = this.px + s.lx, y = this.py + s.ly;
    this.hammer.setPosition(x + 36, y + 150).setAngle(48).setVisible(true).setAlpha(1);
    this.tweens.add({
      targets: this.hammer, angle: -4, duration: 140, ease: 'Cubic.easeIn',
      onComplete: () => {
        s.hits++;
        this.sfx(s.hits >= this.needHits ? 'crunch' : 'clink', { pitch: 0.9 + s.hits * 0.15 });
        this.chips.explode(8 + s.hits * 3, x, y);
        this.cameras.main.shake(90, 0.0025);
        this.juice.squash(s.sharp, 0.12);
        this.drawCracks(s);
        this.tweens.add({
          targets: this.hammer, angle: 30, alpha: 0, duration: 220, delay: 60,
          onComplete: () => { this.hammer.setVisible(false); s.busy = false; this.busy--; if (s.hits >= this.needHits) this.free(s); },
        });
      },
    });
  }
  private drawCracks(s: Slot): void {
    const g = this.crackG; g.clear();
    for (const o of this.slots) {
      if (o.hits <= 0 || o.done) continue;
      const x = this.px + o.lx, y = this.py + o.ly, n = Math.min(12, Math.round((o.hits / this.needHits) * 12));
      for (let k = 0; k < n; k++) {
        const a = o.rays[k * 2], L = 36 + o.rays[k * 2 + 1] * 40 * (1 + o.hits * 0.35);
        const mx = x + Math.cos(a) * L * 0.5 + Math.sin(a) * 6, my = y + Math.sin(a) * L * 0.5 - Math.cos(a) * 6;
        const ex = x + Math.cos(a) * L, ey = y + Math.sin(a) * L;
        g.lineStyle(5, 0x0a2a50, 0.4); g.lineBetween(x + 1.5, y + 2, mx + 1.5, my + 2); g.lineBetween(mx + 1.5, my + 2, ex + 1.5, ey + 2);
        g.lineStyle(2.6, 0xf2fcff, 0.95); g.lineBetween(x, y, mx, my); g.lineBetween(mx, my, ex, ey);
      }
    }
    void s;
  }
  private free(s: Slot): void {
    s.done = true;
    this.drawCracks(s);
    const x = this.px + s.lx, y = this.py + s.ly, idx = this.found.length, tx = this.slotX(idx), ty = this.trayY;
    this.sfx('pop', { pitch: 1.1 }); this.sfx('whoosh', { pitch: 1.3, volume: 0.6 });
    this.chips.explode(22, x, y); this.juice.puff(x, y, 0xffffff, 10); this.juice.sparkle(x, y, 0xdff6ff, 8);
    // a dark chipped pit stays behind
    this.holeG.fillStyle(0x0b2b4e, 0.85); this.holeG.fillEllipse(x, y + 4, 92, 74);
    this.holeG.fillStyle(0x6fc6e0, 0.5); this.holeG.fillEllipse(x - 8, y - 12, 54, 14);
    s.blur.setVisible(false);
    const f = s.sharp.setAlpha(1).setDepth(D.fly);
    const o = { t: 0 }, sx = f.x, sy = f.y, s0 = f.scale, a0 = f.angle;
    this.tweens.add({
      targets: o, t: 1, duration: 750, ease: 'Sine.easeInOut',
      onUpdate: () => { f.x = sx + (tx - sx) * o.t; f.y = sy + (ty - sy) * o.t - Math.sin(Math.PI * o.t) * 150; f.setScale(s0 + (0.55 - s0) * o.t); f.setAngle(a0 + 360 * o.t); },
      onComplete: () => {
        f.setAngle(0); this.trayImgs[idx] = f;
        this.sfx('thud', { volume: 0.6 }); this.juice.pop(f, 0.25); this.juice.sparkle(tx, ty, FOCAL.gold, 8);
        this.found.push(s.item);
        this.isNew = !(this.book.found[s.item] ?? 0);
        this.book.found[s.item] = (this.book.found[s.item] ?? 0) + 1;
        this.book.last = [...this.found];
        store.setChoreState('icetreasure', this.book);
        this.count.setLabel(`${this.found.length}/${TOTAL}`);
        this.toast(s.item, this.isNew);
        if (s.item === 'amber') { this.sfx('sparkle'); this.juice.sparkle(tx, ty, FOCAL.gold, 24); }
        f.setDepth(2001);
        if (this.found.length >= TOTAL) {
          this.st = 'end'; this.setHint('');
          this.time.delayedCall(2200, () => this.complete({ quality: Math.max(0.3, 1 - 0.1 * this.misses) }, this.book));
        }
      },
    });
  }
  private toast(item: Item, isNew: boolean): void {
    const cx = W / 2, cy = this.py + PH / 2;
    const c = this.add.container(cx, cy).setDepth(2100).setAlpha(0);
    const name = this.add.text(0, isNew ? 20 : 0, this.tt('it.' + item), { fontFamily: FONT_UI, fontSize: '44px', fontStyle: 'bold', color: hex(FOCAL.snow), stroke: hex(FOCAL.ink), strokeThickness: 7 }).setOrigin(0.5);
    const g = this.add.graphics(), w = Math.max(name.width + 60, 260), h = isNew ? 130 : 76;
    g.fillStyle(FOCAL.ink, 0.55); g.fillRoundedRect(-w / 2, -h / 2, w, h, 36);
    c.add([g, name]);
    if (isNew) {
      c.add(this.add.text(0, -26, this.tt('newTag'), { fontFamily: FONT_UI, fontSize: '38px', fontStyle: 'bold', color: hex(FOCAL.gold), stroke: hex(FOCAL.ink), strokeThickness: 5 }).setOrigin(0.5));
      this.sfx('chime'); this.juice.sparkle(cx, cy, FOCAL.gold, 12);
    }
    this.tweens.add({ targets: c, alpha: 1, y: cy - 10, duration: 320, ease: 'Back.easeOut' });
    this.tweens.add({ targets: c, alpha: 0, duration: 400, delay: 1400, onComplete: () => c.destroy() });
  }

  // ── phases ───────────────────────────────────────────────────────────────────────────────────
  private clearSnowRest(): void {
    this.st = 'polish'; this.hasLast = false;
    this.sfx('whoosh', { pitch: 1.2 });
    this.tweens.add({ targets: this.snowRT, alpha: 0, duration: 450, onComplete: () => this.snowRT.setVisible(false) });
    this.flakes.explode(30, this.px + PW / 2, this.py + PH / 2);
    this.setHint(this.tt('polish'));
  }
  private clearFrostRest(): void {
    this.st = 'chip'; this.hasLast = false;
    this.frostCells.fill(1);
    this.tweens.add({ targets: this.frostRT, alpha: 0, duration: 450, onComplete: () => this.frostRT.setVisible(false) });
    this.sfx('chime'); this.juice.sparkle(this.px + PW / 2, this.py + PH / 2, 0xdff6ff, 16);
    this.setHint(this.tt('chip'));
  }

  private frac(a: ArrayLike<number>, th: number): number {
    let n = 0; for (let i = 0; i < a.length; i++) if (a[i] >= th) n++;
    return n / a.length;
  }
  private itemAvg(s: Slot): number {
    const x0 = Math.floor((s.lx - 48) / CS), x1 = Math.floor((s.lx + 48) / CS), y0 = Math.floor((s.ly - 48) / CS), y1 = Math.floor((s.ly + 48) / CS);
    let sum = 0, n = 0;
    for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) { if (cx < 0 || cy < 0 || cx >= GX || cy >= GY) continue; sum += this.frostCells[cy * GX + cx]; n++; }
    return n ? sum / n : 0;
  }

  update(_t: number, _d: number): void {
    if (this.dirty) { this.dirty = false; this.snowRT.render(); this.frostRT.render(); }
    if (this.st === 'brush') {
      this.snowPct = this.frac(this.snowCells, 1);
      if (this.snowPct >= this.snowNeed) this.clearSnowRest();
    } else if (this.st === 'polish') {
      this.frostPct = this.frac(this.frostCells, 0.75);
      if (this.frostPct >= this.frostNeed) this.clearFrostRest();
    }
    if (this.st !== 'brush') {
      for (const s of this.slots) {
        if (s.done) continue;
        s.avg = this.st === 'chip' ? 1 : this.itemAvg(s);
        const k = Phaser.Math.Clamp((s.avg - 0.3) / 0.5, 0, 1);
        s.sharp.setAlpha(k); s.blur.setAlpha(0.95 * (1 - k));
        if (!s.ready && s.avg >= 0.7) { s.ready = true; this.sfx('chime', { pitch: 1.3, volume: 0.45 }); this.juice.sparkle(this.px + s.lx, this.py + s.ly, 0xffffff, 8); this.juice.pop(s.sharp, 0.1); }
      }
    }
    this.expose();
  }

  private expose(): void {
    (window as unknown as { __icetreasure?: unknown }).__icetreasure = {
      state: this.st, done: this.st === 'end', H, patch: { x: this.px, y: this.py, w: PW, h: PH }, R: this.R, fast: this.fast,
      snowPct: Math.round(this.snowPct * 100) / 100, frostPct: Math.round(this.frostPct * 100) / 100,
      items: this.slots.map((s) => ({ item: s.item, x: this.px + s.lx, y: this.py + s.ly, avg: Math.round(s.avg * 100) / 100, ready: s.ready, hits: s.hits, done: s.done })),
      found: this.found.slice(), misses: this.misses, collection: this.book.found, isNew: this.isNew, needHits: this.needHits,
    };
  }
}
